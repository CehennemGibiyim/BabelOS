import test from "node:test";
import assert from "node:assert/strict";
import {
  blockDeviceAction,
  collectBrowserHardware,
  collectHardwareReport,
  normalizeBabeldHardware,
  type HardwareItem,
} from "../src/os/hardware";

const babeldSample = {
  runtime: "babeld-hardware",
  sections: {
    pci: {
      available: true,
      source: "lspci -nn",
      items: [{ address: "00:02.0", class: "VGA compatible controller", name: "Intel UHD Graphics" }],
    },
    usb: {
      available: true,
      source: "lsusb",
      items: [{ bus: "001", device: "002", id: "046d:c52b", name: "Logitech USB Receiver" }],
    },
    block: {
      available: true,
      source: "lsblk",
      items: [{ path: "/dev/sda", type: "disk", size: 512110190592, model: "Samsung SSD", mountpoints: ["/"] }],
    },
    network: { available: false, source: "ip -brief link", items: [] },
  },
};

test("hardware: babeld envanteri bölümlere çevrilir", () => {
  const sections = normalizeBabeldHardware(babeldSample);
  assert.deepEqual(sections.map((s) => s.id), ["pci", "usb", "block", "network"]);

  const pci = sections[0];
  assert.equal(pci.source, "babeld");
  assert.equal(pci.available, true);
  assert.equal(pci.items[0].name, "Intel UHD Graphics");
  assert.match(pci.items[0].detail ?? "", /VGA compatible controller/);
  assert.match(pci.items[0].detail ?? "", /00:02\.0/);

  const usb = sections[1];
  assert.match(usb.items[0].detail ?? "", /046d:c52b/);

  const block = sections[2];
  assert.equal(block.items[0].name, "Samsung SSD");
  assert.match(block.items[0].detail ?? "", /\/dev\/sda/);
  assert.match(block.items[0].detail ?? "", /GB/);
  assert.equal(block.items[0].devicePath, "/dev/sda");
  assert.equal(block.items[0].deviceType, "disk");
  assert.deepEqual(block.items[0].mountpoints, ["/"]);

  const network = sections[3];
  assert.equal(network.available, false);
  assert.deepEqual(network.items, []);
});

test("hardware: bozuk babeld yanıtı boş bölüm listesi döner", () => {
  assert.deepEqual(normalizeBabeldHardware(null), []);
  assert.deepEqual(normalizeBabeldHardware({}), []);
  assert.deepEqual(normalizeBabeldHardware({ sections: { pci: { items: "yok" } } })[0].items, []);
});

const fakeNavigator = {
  userAgent: "BabelOSTest/1.0",
  language: "tr-TR",
  platform: "Linux",
  onLine: true,
  hardwareConcurrency: 8,
  deviceMemory: 16,
  maxTouchPoints: 0,
  mediaDevices: {
    enumerateDevices: async () => [
      { kind: "audioinput", label: "Test Microphone" },
      { kind: "videoinput", label: "" },
    ],
  },
  getGamepads: () => [null, { id: "Test Pad" }],
  bluetooth: { getAvailability: async () => true },
  usb: { getDevices: async () => [{ vendorId: 0x046d, productId: 0xc52b }] },
  connection: { effectiveType: "4g", downlink: 50, rtt: 15 },
};

async function withFakeEnv<T>(run: () => Promise<T>): Promise<T> {
  const saved: Array<[string, PropertyDescriptor | undefined]> = [];
  const patch = (key: string, value: unknown) => {
    saved.push([key, Object.getOwnPropertyDescriptor(globalThis, key)]);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  patch("navigator", fakeNavigator);
  patch("screen", { width: 1920, height: 1080 });
  patch("document", { createElement: () => ({ getContext: () => null }) });
  try {
    return await run();
  } finally {
    for (const [key, desc] of saved.reverse()) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete (globalThis as Record<string, unknown>)[key];
    }
  }
}

test("hardware: tarayıcı aygıtları sahte ortamda okunur", async () => {
  await withFakeEnv(async () => {
    const sections = await collectBrowserHardware();
    const byId = (id: string) => sections.find((s) => s.id === id);

    const system = byId("system");
    assert.ok(system, "sistem bölümü yok");
    assert.ok(system.items.some((i) => i.detail === "8 çekirdek"));
    assert.ok(system.items.some((i) => i.name.startsWith("Ekran") && i.detail === "1920×1080"));

    const media = byId("media");
    assert.ok(media, "medya bölümü yok");
    assert.ok(media.items.some((i) => i.name.includes("Test Microphone")));
    assert.ok(media.items.some((i) => i.name === "Kamera"));

    assert.equal(byId("gamepad")?.items[0]?.name, "Test Pad");
    assert.equal(byId("bluetooth")?.items[0]?.detail, "kullanılabilir");
    assert.match(byId("usb")?.items[0]?.detail ?? "", /046d:c52b/);
    assert.ok(byId("connection")?.items.some((i) => i.detail === "4g"));
  });
});

test("hardware: birleşik rapor babeld + tarayıcıyı birleştirir", async () => {
  await withFakeEnv(async () => {
    const original = globalThis.fetch;
    try {
      globalThis.fetch = (async () => ({
        ok: true,
        status: 200,
        json: async () => babeldSample,
      })) as unknown as typeof fetch;
      const report = await collectHardwareReport(1000);
      assert.equal(report.fromBabeld, true);
      assert.ok(report.sections.some((s) => s.id === "pci" && s.source === "babeld"));
      assert.ok(report.sections.some((s) => s.id === "system" && s.source === "browser"));
      assert.ok(report.total >= 3);

      globalThis.fetch = (async () => {
        throw new Error("bağlantı yok");
      }) as unknown as typeof fetch;
      const localOnly = await collectHardwareReport(1000);
      assert.equal(localOnly.fromBabeld, false);
      assert.ok(localOnly.sections.every((s) => s.source === "browser"));
    } finally {
      globalThis.fetch = original;
    }
  });
});

test("hardware: blok aygıt işlemi sunucu kurallarını yansıtır", () => {
  const item = (patch: Partial<HardwareItem>): HardwareItem => ({ name: "x", ...patch });
  assert.equal(blockDeviceAction(item({ devicePath: "/dev/sdb1", deviceType: "part", mountpoints: [] })), "mount");
  assert.equal(blockDeviceAction(item({ devicePath: "/dev/sdb1", deviceType: "part", mountpoints: ["/run/media/test/USB"] })), "unmount");
  assert.equal(blockDeviceAction(item({ devicePath: "/dev/sda1", deviceType: "part", mountpoints: ["/"] })), null);
  assert.equal(blockDeviceAction(item({ devicePath: "/dev/sda1", deviceType: "part", mountpoints: ["/home"] })), null);
  assert.equal(blockDeviceAction(item({ devicePath: "/dev/sda", deviceType: "disk", mountpoints: [] })), null);
  assert.equal(blockDeviceAction(item({ devicePath: "C:", deviceType: "part", mountpoints: [] })), null);
  assert.equal(blockDeviceAction(item({})), null);
});
