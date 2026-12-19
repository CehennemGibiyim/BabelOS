import test from "node:test";
import assert from "node:assert/strict";
import { detectRuntime, planInstall } from "../src/os/runtime";

const bytes = (...parts: (Uint8Array | number[])[]) => {
  const arr = parts.flatMap((p) => (p instanceof Uint8Array ? Array.from(p) : p));
  return new Uint8Array(arr);
};

test("runtime: sihirli baytlar biçimi ve hedefi belirler", () => {
  // Windows PE → wine
  const pe = detectRuntime({ name: "oyun.exe", bytes: bytes([0x4d, 0x5a, 0x90, 0x00], [0, 0, 0, 0]) });
  assert.equal(pe.format, "pe");
  assert.equal(pe.target, "wine");
  assert.equal(pe.supported, false);
  assert.equal(pe.reasonKey, "runtime.reason.wineDisabled");

  // ELF → linux (native)
  const elf = detectRuntime({ name: "araç", bytes: bytes([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]) });
  assert.equal(elf.format, "elf");
  assert.equal(elf.target, "linux");

  // ELF + .AppImage uzantısı → appimage
  const ai = detectRuntime({ name: "studio.AppImage", bytes: bytes([0x7f, 0x45, 0x4c, 0x46]) });
  assert.equal(ai.format, "appimage");
  assert.equal(ai.target, "linux");

  // Debian deb (ar + debian-binary) → dönüştürme
  const deb = detectRuntime({
    name: "paket.deb",
    bytes: bytes([0x21, 0x3c, 0x61, 0x72, 0x63, 0x68, 0x3e, 0x0a], Array.from("debian-binary").map((c) => c.charCodeAt(0))),
  });
  assert.equal(deb.format, "deb");
  assert.equal(deb.target, "convert");

  // RPM → dönüştürme
  const rpm = detectRuntime({ name: "paket.rpm", bytes: bytes([0xed, 0xab, 0xee, 0xdb]) });
  assert.equal(rpm.format, "rpm");
  assert.equal(rpm.target, "convert");

  // MSI (OLE) → wine
  const msi = detectRuntime({ name: "kurulum.msi", bytes: bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) });
  assert.equal(msi.format, "msi");
  assert.equal(msi.target, "wine");
  assert.equal(msi.supported, false);
  assert.equal(msi.reasonKey, "runtime.reason.wineDisabled");
});

test("runtime: zip içinde AndroidManifest.xml → apk (uzantı bağımsız)", () => {
  const marker = Array.from("AndroidManifest.xml").map((c) => c.charCodeAt(0));
  const apk = detectRuntime({ name: "surdurulebilir.bin", bytes: bytes([0x50, 0x4b, 0x03, 0x04], marker) });
  assert.equal(apk.format, "apk");
  assert.equal(apk.target, "waydroid");
  assert.equal(apk.supported, true);

  // Uzantı .apk ise içerik marker'ı olmadan da apk sayılır.
  const byExt = detectRuntime({ name: "uygulama.apk", bytes: bytes([0x50, 0x4b, 0x03, 0x04]) });
  assert.equal(byExt.format, "apk");
});

test("runtime: iOS/macOS ve bilinmeyen biçimler dürüstçe desteklenmez", () => {
  // IPA (zip + Payload) → apple kilidi
  const payload = Array.from("Payload/App.app/").map((c) => c.charCodeAt(0));
  const ipa = detectRuntime({ name: "uygulama.ipa", bytes: bytes([0x50, 0x4b, 0x03, 0x04], payload) });
  assert.equal(ipa.format, "ipa");
  assert.equal(ipa.supported, false);
  assert.equal(ipa.reasonKey, "runtime.reason.apple");

  // Mach-O → apple kilidi
  const macho = detectRuntime({ name: "uygulama", bytes: bytes([0xfe, 0xed, 0xfa, 0xcf]) });
  assert.equal(macho.format, "macho");
  assert.equal(macho.supported, false);
  assert.equal(macho.reasonKey, "runtime.reason.apple");

  // Bilinmeyen ikili → dürüst ret
  const junk = detectRuntime({ name: "garip.bin", bytes: bytes([0x13, 0x37, 0x42, 0x99]) });
  assert.equal(junk.format, "unknown");
  assert.equal(junk.supported, false);
  assert.equal(junk.reasonKey, "runtime.reason.unknown");

  // Düz zip → arşiv, içerik tanınmadı
  const zip = detectRuntime({ name: "arsiv.zip", bytes: bytes([0x50, 0x4b, 0x03, 0x04]) });
  assert.equal(zip.format, "zip");
  assert.equal(zip.supported, false);
  assert.equal(zip.reasonKey, "runtime.reason.archive");
});

test("runtime: .bapp hem uzantı hem içerikle tanınır → native kurulum", () => {
  const json = Array.from('{"format":"babelos.app","version":1}').map((c) => c.charCodeAt(0));
  const byExt = detectRuntime({ name: "araç.bapp", bytes: bytes(json) });
  assert.equal(byExt.format, "bapp");
  assert.equal(byExt.target, "native");
  assert.equal(byExt.supported, true);

  // Uzantı .txt olsa da içerik işaretini yakalar.
  const byContent = detectRuntime({ name: "paket.txt", bytes: bytes(json) });
  assert.equal(byContent.format, "bapp");
});

test("runtime: flatpakref metni tanınır", () => {
  const text = Array.from("[Flatpak Ref]\nName=ornek").map((c) => c.charCodeAt(0));
  const ref = detectRuntime({ name: "ornek.flatpakref", bytes: bytes(text) });
  assert.equal(ref.format, "flatpakref");
  assert.equal(ref.target, "flatpak");
  assert.equal(ref.supported, true);
});

test("runtime: planInstall her hedef için komut adımları üretir, desteklenmeyene plan vermez", () => {
  const wine = planInstall(detectRuntime({ name: "a.exe", bytes: bytes([0x4d, 0x5a]) }), "a.exe");
  assert.equal(wine, null, "Windows EXE must not get a direct Wine execution command while the sandbox gate is closed");

  const msi = planInstall(detectRuntime({ name: "b.msi", bytes: bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) }), "b.msi");
  assert.equal(msi, null, "MSI must not get a direct Wine execution command while the sandbox gate is closed");

  const apk = planInstall(
    detectRuntime({ name: "c.apk", bytes: bytes([0x50, 0x4b, 0x03, 0x04]) }),
    "c.apk",
  );
  assert.deepEqual(apk?.steps, ["waydroid app install 'c.apk'"]);
  const apkWithSpaces = planInstall(
    detectRuntime({ name: "game.apk", bytes: bytes([0x50, 0x4b, 0x03, 0x04]) }),
    "/home/user/Android apps/game.apk",
  );
  assert.deepEqual(apkWithSpaces?.steps, ["waydroid app install '/home/user/Android apps/game.apk'"]);
  const injected = planInstall(
    detectRuntime({ name: "c.apk", bytes: bytes([0x50, 0x4b, 0x03, 0x04]) }),
    "x.apk'; touch /tmp/babelos-pwned; echo '",
  );
  assert.deepEqual(injected?.steps, [String.raw`waydroid app install 'x.apk'\''; touch /tmp/babelos-pwned; echo '\'''`]);

  const deb = planInstall(
    detectRuntime({ name: "d.deb", bytes: bytes([0x21, 0x3c, 0x61, 0x72, 0x63, 0x68, 0x3e, 0x0a], Array.from("debian-binary").map((c) => c.charCodeAt(0))) }),
    "d.deb",
  );
  assert.deepEqual(deb?.steps, ["debtap 'd.deb'"]);

  const flatpak = planInstall(
    detectRuntime({ name: "e.flatpakref", bytes: bytes(Array.from("[Flatpak Ref]").map((c) => c.charCodeAt(0))) }),
    "e.flatpakref",
  );
  assert.deepEqual(flatpak?.steps, ["flatpak install --user 'e.flatpakref'"]);

  const elf = planInstall(detectRuntime({ name: "f", bytes: bytes([0x7f, 0x45, 0x4c, 0x46]) }), "f");
  assert.deepEqual(elf?.steps, ["chmod +x 'f'", "./'f'"]);

  // Desteklenmeyen / native hedeflerde plan yok.
  const ipa = planInstall(detectRuntime({ name: "g.ipa", bytes: bytes([0x50, 0x4b, 0x03, 0x04], Array.from("Payload/").map((c) => c.charCodeAt(0))) }), "g.ipa");
  assert.equal(ipa, null);
  const bapp = planInstall(detectRuntime({ name: "h.bapp", bytes: bytes([0x7b]) }), "h.bapp");
  assert.equal(bapp, null);
});
