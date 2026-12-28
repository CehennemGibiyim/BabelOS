import { useEffect, useMemo, useRef, useState } from "react";
import pkg from "../../package.json";
import { useOS } from "../os/store";
import { useCustom } from "../os/custom";
import { storageEstimate } from "../os/storageInfo";
import { APPS } from "../os/appmeta";
import { useT } from "../os/i18n";
import { uninstallPackage } from "../os/packages";
import { useExtensions } from "../os/extensions";
import { useTrust } from "../os/trust";
import { takeScreenshot } from "../os/screenshot";
import { apiBase as runtimeApiBase, BABELD_API, babeldFetch } from "../os/babeld";
import { fetchBabeldEvents, type EventLevel, type EventsReport } from "../os/events";
import { connectBluetoothDevice, fetchBabeldBluetooth, setBluetoothPower, type BluetoothReport } from "../os/bluetooth";
import { fetchBabeldAudio, setAudioMuted, setAudioVolume, setDefaultAudio, type AudioEndpoint, type AudioKind, type AudioReport } from "../os/audio";
import { installReadyApp, READY_APPS } from "../os/forge";
import { blockDeviceAction, collectHardwareReport, type HardwareReport } from "../os/hardware";
import { operateDrive } from "../os/hostStorage";
import { WORLD_CITIES, resolveWorldCities } from "../os/worldClock";
import { formatMinutesToTime, parseTimeToMinutes } from "../os/quietHours";
import { Btn, Panel, Segmented } from "../ui/kit";
import { Appearance } from "../ui/Appearance";
import { AppIcon } from "../ui/AppIcon";
import type { WindowState } from "../os/types";


/* Denetim Masası — Windows Control Panel'in dört klasik kategorisi:
   Programlar ve Özellikler (kurulu tüm programlar + kaldırma), Sistem
   (donanım/çevre bilgisi — tarayıcıdan okunabilen gerçek veriler),
   Görünüm (masaüstü seçenekleri) ve Ağ (bağlantı durumu). Her kategori
   web demosunda da birebir görünür. */

type Tab = "programs" | "system" | "devices" | "events" | "appearance" | "ekran" | "a11y" | "datetime" | "network" | "bt" | "ses" | "hws" | "power" | "recovery" | "sec" | "compat";

const SECTION_ICONS: Record<string, string> = {
  system: "🖥️", pci: "🧩", usb: "🔌", block: "💾", network: "🌐", audio: "🔊",
  bluetooth: "🔵", input: "⌨️", media: "📷", gamepad: "🎮", connection: "📶",
};

function sectionTitleKey(id: string): string {
  return id === "system" ? "cp.system" : `cp.hw.${id}`;
}

export function hardware(): { renderer: string } {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    return { renderer };
  } catch {
    return { renderer: "" };
  }
}

export function memoryGB(): number | undefined {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return nav.deviceMemory;
}

function connectionInfo(): { effectiveType: string; downlink?: number; rtt?: number } | null {
  const conn = (navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number; rtt?: number } }).connection;
  if (!conn) return null;
  return { effectiveType: conn.effectiveType ?? "", downlink: conn.downlink, rtt: conn.rtt };
}

/** Web Bluetooth API — tarayıcı destekliyorsa eşleştirme açılabilir. */
function btApi(): boolean {
  return !!(navigator as Navigator & { bluetooth?: { requestDevice(o: { acceptAllDevices: boolean }): Promise<{ name?: string; id: string }> } }).bluetooth;
}

type WineRuntime = { state: "checking" | "ready" | "missing" | "unavailable"; packages?: string[]; available?: boolean };
type WineTask = { id: string; state: "authorizing" | "installing" | "succeeded" | "cancelled" | "failed"; log: string[] };
type GuardRuntime = { runtime: "clamav"; installed: boolean; version: string; database: boolean; databaseAgeSeconds: number | null; fresh: boolean; timerEnabled: boolean; ready: boolean };
type GuardScan = { state: "clean" | "detected" | "error" | "quarantined" | "restored"; output?: string; error?: string; exitCode?: number; id?: string; name?: string; warning?: boolean };
type GuardQuarantineItem = { id: string; name: string; storedAt: string; size: number };
/* Ses aygıtı satırı: ad, ses düzeyi kaydırıcısı, sessiz düğmesi, varsayılan. */
function SoundRow({ kind, ep, isDefault, busy, onVolume, onMute, onDefault }: {
  kind: AudioKind;
  ep: AudioEndpoint;
  isDefault: boolean;
  busy: boolean;
  onVolume: (kind: AudioKind, name: string, volume: number) => void;
  onMute: (kind: AudioKind, name: string, muted: boolean) => void;
  onDefault: (kind: AudioKind, name: string) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(ep.volume ?? 0);
  useEffect(() => { setDraft(ep.volume ?? 0); }, [ep.volume]);
  const commit = () => { if (ep.volume !== null && draft !== ep.volume) onVolume(kind, ep.name, draft); };
  return (
    <li className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px]" data-sound-row={ep.name}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 break-all text-white/85">{ep.name}</span>
        {isDefault && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200">{t("cp.sound.default")}</span>}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          type="range" min={0} max={150} step={1} value={draft}
          disabled={busy || ep.volume === null}
          aria-label={`${t("cp.sound.volume")}: ${ep.name}`}
          onChange={(e) => setDraft(Number(e.target.value))}
          onPointerUp={commit}
          onBlur={commit}
          className="min-w-[140px] flex-1 accent-teal-400"
        />
        <span className="w-10 text-right text-white/60" aria-hidden="true">{ep.volume === null ? "—" : `${draft}%`}</span>
        <Btn size="sm" disabled={busy || ep.muted === null} onClick={() => onMute(kind, ep.name, !(ep.muted ?? false))}>
          {ep.muted ? t("cp.sound.unmute") : t("cp.sound.mute")}
        </Btn>
        {!isDefault && (
          <Btn size="sm" disabled={busy} onClick={() => onDefault(kind, ep.name)}>{t("cp.sound.makeDefault")}</Btn>
        )}
      </div>
    </li>
  );
}

export default function ControlPanel({ win }: { win: WindowState }) {
  const t = useT();
  const initial = String(win.props?.tab ?? "programs") as Tab;
  const [tab, setTab] = useState<Tab>(["programs", "system", "appearance", "ekran", "a11y", "datetime", "network", "bt", "ses", "hws", "power", "recovery", "sec", "compat", "devices", "events"].includes(initial) ? initial : "programs");
  const [wineRuntime, setWineRuntime] = useState<WineRuntime>({ state: "checking" });
  const [wineTask, setWineTask] = useState<WineTask | null>(null);
  const [wineInstallError, setWineInstallError] = useState("");
  const [wineRequesting, setWineRequesting] = useState(false);
  const [guardRuntime, setGuardRuntime] = useState<GuardRuntime | null>(null);
  const [guardPath, setGuardPath] = useState("");
  const [guardScan, setGuardScan] = useState<GuardScan | null>(null);
  const [guardScanning, setGuardScanning] = useState(false);
  const [guardError, setGuardError] = useState("");
  const [guardQuarantine, setGuardQuarantine] = useState<GuardQuarantineItem[]>([]);
  useEffect(() => {
    if (tab !== "compat") return;
    const controller = new AbortController();
    const endpoint = `${runtimeApiBase()}/runtime/wine`;
    babeldFetch(endpoint, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("runtime API unavailable");
        return res.json() as Promise<{ available?: boolean; ready?: boolean; installed?: Record<string, boolean> }>;
      })
      .then((data) => {
        const missing = Object.entries(data.installed ?? {}).filter(([, installed]) => !installed).map(([name]) => name);
        setWineRuntime({ state: data.ready ? "ready" : "missing", packages: missing, available: !!data.available });
      })
      .catch(() => { if (!controller.signal.aborted) setWineRuntime({ state: "unavailable" }); });
    return () => controller.abort();
  }, [tab, wineTask?.state === "succeeded"]);
  useEffect(() => {
    if (tab !== "sec") return;
    const controller = new AbortController();
    Promise.all([
      babeldFetch(`${runtimeApiBase()}/runtime/clamav`, { signal: controller.signal }).then(async (res) => {
        if (!res.ok) throw new Error("runtime status unavailable");
        return res.json() as Promise<GuardRuntime>;
      }),
      babeldFetch(`${runtimeApiBase()}/runtime/clamav/quarantine`, { signal: controller.signal }).then(async (res) => {
        if (!res.ok) return { items: [] as GuardQuarantineItem[] };
        return res.json() as Promise<{ items: GuardQuarantineItem[] }>;
      }),
    ]).then(([runtime, quarantine]) => {
      setGuardRuntime(runtime);
      setGuardQuarantine(quarantine.items);
    }).catch(() => { if (!controller.signal.aborted) setGuardRuntime(null); });
    return () => controller.abort();
  }, [tab]);
  useEffect(() => {
    if (!wineTask?.id || !["authorizing", "installing"].includes(wineTask.state)) return;
    let active = true;
    let inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await babeldFetch(`${runtimeApiBase()}/runtime/wine/tasks/${wineTask.id}`);
        if (!res.ok) throw new Error("task status unavailable");
        const data = await res.json() as WineTask;
        if (active) setWineTask(data);
      } catch {
        // Keep last known state; transient polling errors should not erase progress.
      } finally { inFlight = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 1200);
    return () => { active = false; window.clearInterval(timer); };
  }, [wineTask?.id, wineTask?.state]);
  // Ekran paneli: pencere boyutu (çözünürlük seçiminin girdisi).
  const [screenView, setScreenView] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setScreenView({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [battery, setBattery] = useState<{ level: number; charging: boolean; dischargingTime: number } | null>(null);
  const snapshots = useOS((st) => st.snapshots);
  const [snapLabel, setSnapLabel] = useState("");
  const [storageEst, setStorageEst] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    let alive = true;
    storageEstimate().then((e) => alive && setStorageEst(e));
    return () => { alive = false; };
  }, []);
  const [wakeLock, setWakeLock] = useState<WakeLockSentinel | null>(null);
  const [wakeLockBusy, setWakeLockBusy] = useState(false);
  const wakeLockSupported = typeof navigator !== "undefined" && "wakeLock" in navigator;

  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?(): Promise<{ level: number; charging: boolean; dischargingTime: number; addEventListener(t: string, cb: () => void): void }> };
    if (!nav.getBattery) return;
    let alive = true;
    nav.getBattery().then((b) => {
      if (!alive) return;
      const sync = () => setBattery({ level: b.level, charging: b.charging, dischargingTime: b.dischargingTime });
      sync();
      b.addEventListener("levelchange", sync);
      b.addEventListener("chargingchange", sync);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const toggleWakeLock = async () => {
    setWakeLockBusy(true);
    try {
      if (wakeLock) {
        await wakeLock.release();
        setWakeLock(null);
      } else {
        const sent = await navigator.wakeLock.request("screen");
        sent.addEventListener("release", () => setWakeLock(null));
        setWakeLock(sent);
      }
    } catch {
      useOS.getState().notify(t("cp.power.lockDenied"), "", "⚠", "warn");
    } finally {
      setWakeLockBusy(false);
    }
  };

  const powerAction = (action: "sleep" | "restart" | "shutdown") => {
    const os = useOS.getState();
    if (action === "sleep") {
      os.setPhase("sleep");
      return;
    }
    useOS.setState({ windows: [], notifications: [], processes: os.processes.filter((p) => p.pid < 100) });
    os.setPower(action);
    os.setPhase("off");
  };
  const settings = useOS((s) => s.settings);
  const patchSettings = useOS((s) => s.patchSettings);
  const customApps = useCustom((s) => s.apps);
  const uninstall = useCustom((s) => s.uninstall);
  const [query, setQuery] = useState("");
  const [gpu] = useState(hardware);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [net, setNet] = useState<{ ok: boolean; checked: boolean }>({ ok: navigator.onLine, checked: false });
  const [btResult, setBtResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [audioDevs, setAudioDevs] = useState<{ kind: string; label: string }[] | null>(null);
  const [devices, setDevices] = useState<HardwareReport | null>(null);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const devicesTried = useRef(false);
  const [events, setEvents] = useState<EventsReport | null>(null);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventLevel, setEventLevel] = useState<"all" | EventLevel>("all");
  const [eventQuery, setEventQuery] = useState("");
  const eventsTried = useRef(false);
  const eventsLocal = runtimeApiBase() === BABELD_API;
  const [btReport, setBtReport] = useState<BluetoothReport | null>(null);
  const [btLoading, setBtLoading] = useState(false);
  const [btBusy, setBtBusy] = useState<string | null>(null);
  const [btError, setBtError] = useState<string | null>(null);
  const btTried = useRef(false);
  const [soundReport, setSoundReport] = useState<AudioReport | null>(null);
  const [soundLoading, setSoundLoading] = useState(false);
  const [soundBusy, setSoundBusy] = useState<string | null>(null);
  const [soundError, setSoundError] = useState<string | null>(null);
  const soundTried = useRef(false);

  const refreshDevices = () => {
    setDevicesLoading(true);
    void collectHardwareReport().then(setDevices).finally(() => setDevicesLoading(false));
  };

  const refreshEvents = () => {
    setEventsLoading(true);
    void fetchBabeldEvents().then(setEvents).finally(() => setEventsLoading(false));
  };

  const refreshBt = () => {
    setBtLoading(true);
    void fetchBabeldBluetooth().then(setBtReport).finally(() => setBtLoading(false));
  };

  const refreshSound = () => {
    setSoundLoading(true);
    void fetchBabeldAudio().then(setSoundReport).finally(() => setSoundLoading(false));
  };

  const runBtAction = async (key: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    if (btBusy) return;
    setBtBusy(key);
    setBtError(null);
    try {
      const result = await fn();
      if (!result.ok) setBtError(result.error || "error");
      else refreshBt();
    } finally {
      setBtBusy(null);
    }
  };

  const runSoundAction = async (key: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    if (soundBusy) return;
    setSoundBusy(key);
    setSoundError(null);
    try {
      const result = await fn();
      if (!result.ok) setSoundError(result.error || "error");
      else refreshSound();
    } finally {
      setSoundBusy(null);
    }
  };

  const runDeviceAction = async (path: string, action: "mount" | "unmount") => {
    if (deviceBusy) return;
    if (!confirm(t(action === "mount" ? "files.drives.mountConfirm" : "files.drives.unmountConfirm", { device: path }))) return;
    setDeviceBusy(path);
    setDeviceError(null);
    try {
      const result = await operateDrive(action, path);
      if (!result.ok) {
        setDeviceError(result.error || t("files.drives.operationFailed"));
      } else {
        useOS.getState().notify(t(action === "mount" ? "files.drives.mounted" : "files.drives.unmounted"), result.mountpoint || path, "💽", "ok");
        refreshDevices();
      }
    } finally {
      setDeviceBusy(null);
    }
  };

  useEffect(() => {
    if (tab !== "devices" || devicesTried.current) return;
    devicesTried.current = true;
    refreshDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (tab !== "events" || eventsTried.current || !eventsLocal) return;
    eventsTried.current = true;
    refreshEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, eventsLocal]);

  useEffect(() => {
    if (tab !== "bt" || btTried.current || !eventsLocal) return;
    btTried.current = true;
    refreshBt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, eventsLocal]);

  useEffect(() => {
    if (tab !== "ses" || soundTried.current || !eventsLocal) return;
    soundTried.current = true;
    refreshSound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, eventsLocal]);
  const extensions = useExtensions((s) => s.extensions);
  const trust = useTrust();

  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setStorage({ usage: e.usage ?? 0, quota: e.quota ?? 0 }));
  }, []);

  /* Programlar ve Özellikler: yerleşik (sistem) + kurulmuş (paket/fabrika)
     tek ada göre sıralı listede — Windows Add/Remove Programs gibi. */
  const rows = useMemo(() => {
    const all = [
      ...APPS.map((a) => ({
        id: a.id, name: a.name, desc: a.desc, core: true as const,
        source: t("cp.core"), remove: null as null | (() => void), install: null as null | (() => void),
      })),
      ...READY_APPS.filter((r) => !customApps.some((a) => a.id === r.id)).map((r) => ({
        id: r.id, name: r.name, desc: r.desc, core: false as const,
        source: t("cp.ready"), remove: null as null | (() => void),
        install: () => installReadyApp(r),
      })),
      ...customApps.map((a) => ({
        id: `custom:${a.id}`, name: a.name, desc: a.desc, core: false as const,
        source: a.source === "package" ? t("set.apps.source.package") : t("set.apps.source.factory"),
        remove: () => {
          if (!confirm(t("ext.removeConfirm", { name: a.name }))) return;
          uninstall(a.id);
          uninstallPackage(a.id);
        },
        install: null as null | (() => void),
      })),
    ];
    const q = query.trim().toLowerCase();
    return q
      ? all.filter((r) => r.name.toLowerCase().includes(q) || r.source.toLowerCase().includes(q))
      : all;
  }, [customApps, query, t, uninstall]);

  async function pairBt() {
    try {
      const bt = (navigator as Navigator & { bluetooth?: { requestDevice(o: { acceptAllDevices: boolean }): Promise<{ name?: string; id: string }> } }).bluetooth;
      if (!bt) { setBtResult({ ok: false, text: t("cp.bt.cancelled") }); return; }
      const device = await bt.requestDevice({ acceptAllDevices: true });
      setBtResult({ ok: true, text: device.name || device.id });
    } catch {
      setBtResult({ ok: false, text: t("cp.bt.cancelled") });
    }
  }

  async function scanAudio() {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      setAudioDevs(devs.map((d) => ({ kind: d.kind, label: d.label })));
    } catch {
      setAudioDevs([]);
    }
  }

  async function testConnection() {
    try {
      const res = await fetch(window.location.pathname, { method: "HEAD", cache: "no-store" });
      setNet({ ok: res.ok || res.type === "basic", checked: true });
    } catch {
      setNet({ ok: false, checked: true });
    }
  }

  async function installWineRuntime() {
    if (!window.confirm(t("cp.compat.runtime.confirm"))) return;
    setWineInstallError("");
    setWineRequesting(true);
    try {
      const res = await babeldFetch(`${runtimeApiBase()}/runtime/wine/install`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      const data = await res.json() as { id?: string; state?: WineTask["state"]; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error || `HTTP ${res.status}`);
      setWineTask({ id: data.id, state: data.state ?? "authorizing", log: [t("cp.compat.runtime.waiting")] });
    } catch (error) {
      setWineInstallError(error instanceof Error ? error.message : t("cp.compat.runtime.startFailed"));
    } finally {
      setWineRequesting(false);
    }
  }

  const fmtBytes = (n: number) =>
    n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : `${Math.max(1, Math.round(n / (1 << 20)))} MB`;

  const scanWithGuard = async () => {
    const path = guardPath.trim();
    if (!path) return;
    setGuardScanning(true);
    setGuardError("");
    setGuardScan(null);
    try {
      const res = await babeldFetch(`${runtimeApiBase()}/runtime/clamav/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
      });
      const data = await res.json() as GuardScan & { error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setGuardScan(data);
      if (data.state === "error") setGuardError(data.output || t("cp.guard.scanError"));
    } catch (error) {
      setGuardError(error instanceof Error ? error.message : t("cp.guard.unavailable"));
    } finally { setGuardScanning(false); }
  };

  const refreshGuardQuarantine = async () => {
    try {
      const res = await babeldFetch(`${runtimeApiBase()}/runtime/clamav/quarantine`);
      if (!res.ok) return;
      const data = await res.json() as { items?: GuardQuarantineItem[] };
      setGuardQuarantine(Array.isArray(data.items) ? data.items : []);
    } catch { /* keep current list on transient errors */ }
  };

  const quarantineGuardFile = async () => {
    const path = guardPath.trim();
    if (!path || guardScan?.state !== "detected" || !window.confirm(t("cp.guard.quarantine.confirm"))) return;
    setGuardScanning(true);
    setGuardError("");
    try {
      const res = await babeldFetch(`${runtimeApiBase()}/runtime/clamav/quarantine`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, confirm: true }),
      });
      const data = await res.json() as GuardScan & { error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setGuardScan(data);
      if (data.state === "quarantined") await refreshGuardQuarantine();
      else setGuardError(data.state === "clean" ? t("cp.guard.quarantine.noLongerDetected") : data.error || t("cp.guard.scanError"));
    } catch (error) {
      setGuardError(error instanceof Error ? error.message : t("cp.guard.scanError"));
    } finally { setGuardScanning(false); }
  };

  const restoreGuardFile = async (item: GuardQuarantineItem) => {
    if (!window.confirm(t("cp.guard.restore.confirm", { name: item.name }))) return;
    setGuardError("");
    try {
      const res = await babeldFetch(`${runtimeApiBase()}/runtime/clamav/quarantine/${item.id}/restore`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }),
      });
      const data = await res.json() as GuardScan & { error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setGuardScan(data);
      await refreshGuardQuarantine();
      if (data.warning) setGuardError(t("cp.guard.restore.warning"));
    } catch (error) {
      setGuardError(error instanceof Error ? error.message : t("cp.guard.scanError"));
    }
  };

  const visibleEvents =
    events && events.available
      ? events.events.filter(
          (ev) =>
            (eventLevel === "all" || ev.level === eventLevel) &&
            (!eventQuery.trim() || `${ev.unit} ${ev.message}`.toLowerCase().includes(eventQuery.trim().toLowerCase())),
        )
      : [];
  const eventBadgeClass: Record<EventLevel, string> = {
    err: "bg-red-500/20 text-red-200",
    warn: "bg-amber-500/20 text-amber-200",
    info: "bg-sky-500/20 text-sky-200",
    debug: "bg-white/10 text-white/50",
  };

  return (
    <div className="control-panel flex h-full text-white/90">
      <nav className="cp-nav w-44 shrink-0 border-r border-white/10 bg-black/25 p-2 space-y-1" aria-label={t("cp.title")}>
        {([
          ["programs", t("cp.programs")],
          ["system", t("cp.system")],
          ["devices", t("cp.devices")],
          ["events", t("cp.events")],
          ["appearance", t("cp.appearance")],
          ["ekran", t("cp.display")],
          ["a11y", t("cp.a11y")],
          ["datetime", t("cp.datetime")],
          ["network", t("cp.network")],
          ["bt", t("cp.bt")],
          ["ses", t("cp.sound")],
          ["hws", t("cp.hws")],
          ["power", t("cp.power")],
          ["recovery", t("cp.recovery")],
          ["sec", t("cp.sec")],
          ["compat", t("cp.compat")],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            className={`cp-nav-item w-full rounded-lg px-3 py-2 text-left text-[12.5px] transition ${tab === id ? "bg-white/15 font-semibold text-white" : "text-white/70 hover:bg-white/[0.07]"}`}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        {tab === "programs" && (
          <Panel title={t("cp.programs")} right={<span className="text-[11px] text-white/50">{t("cp.count", { n: rows.length })}</span>}>
            <input
              className="mb-3 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-1.5 text-[12.5px] outline-none focus:border-white/25"
              placeholder={t("cp.search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t("cp.search")}
            />
            {!rows.length && <div className="py-6 text-center text-[12px] text-white/45">{t("cp.empty")}</div>}
            <ul className="space-y-1.5" data-program-list>
              {rows.map((r) => (
                <li key={r.id} data-program={r.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                  <AppIcon id={r.id.startsWith("custom:") ? (r.id.startsWith("custom:ready:") ? r.id.replace("custom:ready:", "custom:") : r.id) : r.id} className="h-8 w-8 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold text-white/90">{r.name}</div>
                    <div className="truncate text-[10.5px] text-white/45">{r.source}{r.desc ? ` · ${r.desc}` : ""}</div>
                  </div>
                  {r.core && <Btn size="sm" variant="ghost" onClick={() => useOS.getState().openApp(r.id)}>{t("set.apps.open")}</Btn>}
                  {r.remove && (
                    <Btn size="sm" variant="danger" onClick={r.remove}>{t("ext.remove")}</Btn>
                  )}
                  {"install" in r && r.install && (
                    <Btn size="sm" variant="primary" onClick={() => r.install?.()}>{t("set.ready.install")}</Btn>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-white/55">
              {t("cp.programs.note")}
            </div>
          </Panel>
        )}

        {tab === "system" && (
          <Panel title={t("cp.system")}>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-system-info>
              {[
                [t("cp.os"), `BabelOS ${pkg.version}`],
                [t("cp.cpu"), navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency}` : t("cp.unknown")],
                [t("cp.memory"), memoryGB() ? `${memoryGB()} GB` : t("cp.unknown")],
                [t("cp.gpu"), gpu.renderer || t("cp.unknown")],
                [t("cp.screen"), `${screen.width}×${screen.height} @${window.devicePixelRatio}x`],
                [t("cp.storage"), storage ? `${fmtBytes(storage.usage)} / ${fmtBytes(storage.quota)}` : t("cp.unknown")],
                [t("cp.lang"), navigator.language],
                [t("cp.browser"), navigator.userAgent.replace(/^Mozilla\//, "")],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <dt className="text-[10.5px] uppercase tracking-wide text-white/45">{k}</dt>
                  <dd className="mt-0.5 break-words text-[12.5px] text-white/90">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Btn variant="primary" onClick={() => void takeScreenshot()}>{t("cp.shot")}</Btn>
              <span className="text-[11px] text-white/50">{t("cp.shot.hint")}</span>
            </div>
            <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-[11px] leading-relaxed text-amber-100/90">
              {t("cp.system.note")}
            </div>
          </Panel>
        )}

        {tab === "devices" && (
          <div className="space-y-4" data-devices-panel>
            <Panel
              title={t("cp.devices")}
              right={
                <span className="flex items-center gap-2">
                  {devices && <span className="text-[11px] text-white/50">{t("cp.hws.count", { n: devices.total })}</span>}
                  <Btn variant="primary" onClick={refreshDevices} disabled={devicesLoading}>
                    {devicesLoading ? t("cp.devices.loading") : t("cp.devices.refresh")}
                  </Btn>
                </span>
              }
            >
              <p className="text-[11.5px] text-white/55">
                {devices ? (devices.fromBabeld ? t("cp.devices.sourceBabeld") : t("cp.devices.sourceBrowser")) : t("cp.devices.loading")}
              </p>
              {deviceError && (
                <p role="alert" className="mt-2 text-[12px] text-amber-200">
                  {deviceError}
                </p>
              )}
              {devices && devices.sections.length === 0 && (
                <p className="mt-2 text-[12px] text-white/60">{t("cp.devices.emptyAll")}</p>
              )}
            </Panel>
            {devices?.sections.map((sec) => (
              <Panel key={sec.id + sec.source} title={`${SECTION_ICONS[sec.id] ?? "🔧"} ${t(sectionTitleKey(sec.id))}`}>
                {sec.items.length === 0 ? (
                  <p className="text-[12px] text-white/55">{sec.available ? t("cp.devices.none") : t("cp.devices.unavailable")}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {sec.items.map((it, i) => {
                      const action = sec.id === "block" ? blockDeviceAction(it) : null;
                      return (
                        <li key={i} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px]">
                          <span className="min-w-0 truncate text-white/85">{it.name}</span>
                          {it.detail && <span className="ml-auto shrink-0 text-[10.5px] text-white/40">{it.detail}</span>}
                          {action && it.devicePath && (
                            <Btn size="sm" disabled={deviceBusy === it.devicePath} onClick={() => void runDeviceAction(it.devicePath!, action)}>
                              {t(action === "mount" ? "files.drives.mount" : "files.drives.unmount")}
                            </Btn>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            ))}
          </div>
        )}

        {tab === "events" && (
          <div className="space-y-4" data-events-panel>
            <Panel
              title={t("cp.events")}
              right={
                <Btn variant="primary" onClick={refreshEvents} disabled={!eventsLocal || eventsLoading}>
                  {eventsLoading ? t("cp.events.loading") : t("cp.events.refresh")}
                </Btn>
              }
            >
              {!eventsLocal ? (
                <p role="status" className="text-[12px] text-white/60">
                  {t("cp.events.webDemo")}
                </p>
              ) : eventsLoading && !events ? (
                <p className="text-[12px] text-white/55">{t("cp.events.loading")}</p>
              ) : events && !events.available ? (
                <p role="alert" className="text-[12px] text-amber-200">
                  {t("cp.events.unavailable", { error: events.error || "" })}
                </p>
              ) : events ? (
                <>
                  <p className="text-[11.5px] text-white/55">{t("cp.events.source")}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {(
                      [
                        ["all", t("cp.events.level.all")],
                        ["err", t("cp.events.level.err")],
                        ["warn", t("cp.events.level.warn")],
                        ["info", t("cp.events.level.info")],
                        ["debug", t("cp.events.level.debug")],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        aria-pressed={eventLevel === id}
                        onClick={() => setEventLevel(id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                          eventLevel === id ? "border-teal-400/60 bg-teal-500/15 text-teal-100" : "border-white/10 bg-white/[0.04] text-white/55 hover:bg-white/[0.08]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                    <input
                      value={eventQuery}
                      onChange={(e) => setEventQuery(e.target.value)}
                      placeholder={t("cp.events.searchPh")}
                      aria-label={t("cp.events.searchPh")}
                      className="min-w-[180px] flex-1 rounded-lg border border-white/12 bg-black/40 px-3 py-1.5 text-[12px] text-white placeholder-white/30 focus:border-teal-400/60"
                    />
                  </div>
                  <p className="mt-2 text-[11px] text-white/40">{t("cp.events.shown", { shown: visibleEvents.length, total: events.events.length })}</p>
                  {events.events.length === 0 ? (
                    <p className="mt-2 text-[12px] text-white/55">{t("cp.events.empty")}</p>
                  ) : visibleEvents.length === 0 ? (
                    <p className="mt-2 text-[12px] text-white/55">{t("cp.events.noMatch")}</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {visibleEvents.map((ev, i) => (
                        <li key={i} data-event-row className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px]">
                          <span className="shrink-0 font-mono text-[10.5px] text-white/40">
                            {ev.ts ? new Date(ev.ts).toLocaleString(settings.locale, { hour12: false }) : "—"}
                          </span>
                          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${eventBadgeClass[ev.level]}`}>
                            {t(`cp.events.level.${ev.level}`)}
                          </span>
                          <span className="min-w-0 flex-1">
                            {ev.unit && <span className="mr-2 font-mono text-[10.5px] text-sky-200/70">{ev.unit}</span>}
                            <span className="break-words text-white/80">{ev.message}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : null}
            </Panel>
          </div>
        )}

        {tab === "appearance" && (
          <Panel title={t("cp.appearance")}>
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12.5px]">{t("set.theme.panel")}</span>
                <Segmented
                  value={settings.theme}
                  onChange={(v) => patchSettings({ theme: v })}
                  options={[
                    { value: "dark", label: t("set.theme.dark") },
                    { value: "light", label: t("set.theme.light") },
                    { value: "system", label: t("set.theme.system") },
                  ]}
                />
              </div>
              {([
                ["showIcons", t("cp.icons")],
                ["showClock", t("cp.clock")],
                ["effects", t("cp.motion")],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <span className="text-[12.5px]">{label}</span>
                  <input
                    type="checkbox"
                    checked={settings[key]}
                    onChange={(e) => patchSettings({ [key]: e.target.checked })}
                  />
                </label>
              ))}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-quiet-hours>
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <span className="text-[12.5px] font-semibold">{t("cp.quietHours")}</span>
                  <input
                    type="checkbox"
                    data-quiet-hours-enabled
                    checked={settings.quietHoursEnabled === true}
                    onChange={(e) => patchSettings({ quietHoursEnabled: e.target.checked })}
                  />
                </label>
                <div className="mt-2 flex items-center gap-2 text-[12.5px]">
                  <span>{t("cp.quietStart")}</span>
                  <input
                    type="time"
                    data-quiet-start
                    disabled={settings.quietHoursEnabled !== true}
                    value={formatMinutesToTime(settings.quietStartMin ?? 22 * 60)}
                    onChange={(e) => { const m = parseTimeToMinutes(e.target.value); if (m !== null) patchSettings({ quietStartMin: m }); }}
                  />
                  <span>{t("cp.quietEnd")}</span>
                  <input
                    type="time"
                    data-quiet-end
                    disabled={settings.quietHoursEnabled !== true}
                    value={formatMinutesToTime(settings.quietEndMin ?? 7 * 60)}
                    onChange={(e) => { const m = parseTimeToMinutes(e.target.value); if (m !== null) patchSettings({ quietEndMin: m }); }}
                  />
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-world-city-picker>
                <div className="mb-2 text-[12.5px] font-semibold">{t("tray.world.title")}</div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {WORLD_CITIES.map((city) => {
                    const checked = resolveWorldCities(settings.worldClockCities).some(c => c.id === city.id);
                    return (
                      <label key={city.id} className="flex cursor-pointer items-center justify-between gap-2 text-[12.5px]">
                        <span>{t(`tray.world.${city.id}`)}</span>
                        <input
                          type="checkbox"
                          data-world-city={city.id}
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? (settings.worldClockCities ?? []).filter(id => id !== city.id)
                              : [...resolveWorldCities(settings.worldClockCities).map(c => c.id), city.id];
                            patchSettings({ worldClockCities: resolveWorldCities(next).map(c => c.id) });
                          }}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="mb-2 text-[12.5px] font-semibold">{t("cp.wallpaper")}</div>
                <Appearance />
              </div>
            </div>
          </Panel>
        )}

        {tab === "ekran" && (() => {
          const uiScale = settings.uiScale || 1;
          const presets = [
            { id: "fhd", w: 1920, h: 1080 },
            { id: "hdplus", w: 1600, h: 900 },
            { id: "wxga", w: 1366, h: 768 },
            { id: "hd", w: 1280, h: 720 },
          ];
          const native = Math.abs(uiScale - 1) < 0.01;
          const matched = presets.find(p => Math.abs(uiScale - screenView.w / p.w) < 0.012);
          const choice: string = native ? "native" : matched ? matched.id : "";
          const eff = { w: Math.round(screenView.w / uiScale), h: Math.round(screenView.h / uiScale) };
          const applyRes = (v: string) => {
            if (v === "native") { patchSettings({ uiScale: 1 }); return; }
            const p = presets.find(x => x.id === v);
            if (!p) return;
            // Pencere genişliği / hedef genişlik = düzen ölçeği; 1280'lik pencerede
            // 1920×1080 seçimi %67 ölçek → masaüstü tam 1920×1080 CSS px döşenir.
            patchSettings({ uiScale: Math.min(2, Math.max(0.5, screenView.w / p.w)) });
          };
          return (
          <div className="grid items-start gap-7 p-1 md:grid-cols-[1.3fr_1fr]">
            <Panel title={t("cp.screen.res")}>
              <div className="mb-2.5 flex flex-wrap items-center gap-2 text-[12.5px] text-white/75">
                <span className="text-white/45">{t("cp.screen.window")}</span>
                <b className="font-mono" data-screen-window-size>{screenView.w}×{screenView.h}</b>
              </div>
              <Segmented
                value={choice}
                onChange={applyRes}
                options={[
                  ...presets.map(p => ({ value: p.id, label: `${p.w}×${p.h}` })),
                  { value: "native", label: t("cp.screen.native") },
                ]}
              />
              <div className="mt-2.5 text-[12.5px]" data-screen-effective>
                <span className="text-white/45">{t("cp.screen.effective")}: </span>
                <b className="font-mono">{eff.w}×{eff.h}</b>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-white/55">{t("cp.screen.res.note")}</p>
            </Panel>
            <Panel title={t("cp.screen.scale")}>
              <label className="flex items-center gap-3">
                <input type="range" min={0.5} max={2} step={0.05} value={uiScale} data-screen-scale-slider
                  aria-label={t("cp.screen.scale")} className="flex-1"
                  onChange={(e) => patchSettings({ uiScale: Number(e.target.value) })} />
                <output data-screen-scale className="w-12 text-right text-[12.5px] font-mono">{Math.round(uiScale * 100)}%</output>
              </label>
              <p className="mt-2.5 text-[11px] leading-relaxed text-white/55">{t("cp.screen.scale.note")}</p>
            </Panel>
            <Panel title={t("cp.screen.icons")}>
              <Segmented
                value={settings.iconSize ?? "medium"}
                onChange={(v) => patchSettings({ iconSize: v })}
                options={[
                  { value: "small" as const, label: t("cp.screen.icon.s") },
                  { value: "medium" as const, label: t("cp.screen.icon.m") },
                  { value: "large" as const, label: t("cp.screen.icon.l") },
                ]}
              />
              <p className="mt-2.5 text-[11px] leading-relaxed text-white/55">{t("cp.screen.icons.note")}</p>
            </Panel>
          </div>
          );
        })()}
        {tab === "a11y" && (
          <Panel title={t("cp.a11y")}>
            <div className="space-y-3" data-a11y-panel>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                <div>
                  <div className="text-[12.5px]">{t("cp.a11y.scale")}</div>
                  <div className="text-[11px] text-white/50">{t("cp.a11y.scale.note")}</div>
                </div>
                <Segmented
                  value={String(settings.uiScale || 1)}
                  onChange={(v) => patchSettings({ uiScale: Number(v) })}
                  options={[
                    { value: "0.8", label: "80%" },
                    { value: "1", label: "100%" },
                    { value: "1.25", label: "125%" },
                    { value: "1.5", label: "150%" },
                  ]}
                />
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                <div>
                  <div className="text-[12.5px]">{t("cp.a11y.motion")}</div>
                  <div className="text-[11px] text-white/50">{t("cp.a11y.motion.note")}</div>
                </div>
                <input type="checkbox" checked={!settings.effects} onChange={(e) => patchSettings({ effects: !e.target.checked })} />
              </label>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                {t("cp.a11y.note")}
              </div>
            </div>
          </Panel>
        )}

        {tab === "datetime" && (
          <Panel title={t("cp.datetime")}>
            <div className="space-y-3" data-datetime-panel>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                <span className="text-[12.5px]">{t("cp.datetime.24h")}</span>
                <input type="checkbox" checked={settings.clock24} onChange={(e) => patchSettings({ clock24: e.target.checked })} />
              </label>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-[11px] uppercase tracking-wide text-white/45">{t("cp.datetime.preview")}</div>
                <div className="mt-1 text-[22px] font-semibold tabular-nums" data-clock-preview>
                  {new Date().toLocaleTimeString(settings.locale, {
                    hour: "2-digit", minute: "2-digit", second: "2-digit",
                    hourCycle: settings.clock24 ? "h23" : "h12",
                  })}
                </div>
                <div className="mt-0.5 text-[12px] text-white/60">
                  {new Date().toLocaleDateString(settings.locale, { day: "numeric", month: "long", year: "numeric", weekday: "long" })}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                {t("cp.datetime.note")}
              </div>
            </div>
          </Panel>
        )}

        {tab === "network" && (
          <Panel title={t("cp.network")}>
            <div className="space-y-3" data-network>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${navigator.onLine ? "bg-emerald-400" : "bg-red-400"}`} />
                <div className="flex-1">
                  <div className="text-[12.5px] font-semibold">
                    {navigator.onLine ? t("cp.online") : t("cp.offline")}
                  </div>
                  <div className="text-[11px] text-white/50">
                    {(() => {
                      const c = connectionInfo();
                      if (!c) return t("cp.conn.unknown");
                      return [
                        c.effectiveType && c.effectiveType.toUpperCase(),
                        c.downlink != null ? `${c.downlink} Mbps` : null,
                        c.rtt != null ? `${c.rtt} ms` : null,
                      ].filter(Boolean).join(" · ") || t("cp.conn.unknown");
                    })()}
                  </div>
                </div>
                <Btn size="sm" onClick={() => void testConnection()}>{t("cp.test")}</Btn>
              </div>
              {net.checked && (
                <div role="status" className={`rounded-xl border p-3 text-[12px] ${net.ok ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-100" : "border-red-400/25 bg-red-400/10 text-red-100"}`}>
                  {net.ok ? t("cp.ok") : t("cp.fail")}
                </div>
              )}
              {/* Ağ servisleri — ISO'da kurulu ve etkin; web'de köprü yok (dürüst sınır). */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid="net-services">
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-white/90">{t("cp.netServices.title")}</span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] text-emerald-200">{t("cp.netServices.isoReady")}</span>
                </div>
                <div className="space-y-2">
                  {([
                    { k: "smbd", port: "445/TCP", name: t("cp.netServices.smb"), body: t("cp.netServices.smb.body") },
                    { k: "sshd", port: "22/TCP", name: t("cp.netServices.ssh"), body: t("cp.netServices.ssh.body") },
                  ]).map((row) => (
                    <div key={row.k} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2" data-testid={`net-service-${row.k}`}>
                      <span className="font-mono text-[12px] font-semibold text-white/90">{row.k}</span>
                      <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[10.5px] tabular-nums text-white/60">{row.port}</span>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] text-emerald-200">{t("cp.netServices.running")}</span>
                      <span className="text-[11px] text-white/55">{row.name}</span>
                      <a className="ms-auto text-[11px] text-sky-300 underline-offset-2 hover:underline"
                        href="https://github.com/CehennemGibiyim/BabelOS/blob/main/docs/NET-SERVICES.md"
                        target="_blank" rel="noreferrer noopener">{t("cp.netServices.doc")}</a>
                      <div className="w-full text-[11px] leading-relaxed text-white/50">{row.body}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-white/40">{t("cp.netServices.webNote")}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                {t("cp.network.note")}
              </div>
            </div>
          </Panel>
        )}

        {tab === "bt" && (
          <Panel title={t("cp.bt")} right={
            <Btn variant="primary" onClick={refreshBt} disabled={!eventsLocal || btLoading}>
              {btLoading ? t("cp.media.loading") : t("cp.media.refresh")}
            </Btn>
          }>
            <div className="space-y-3" data-bt-panel>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[12.5px]">
                <span className={btApi() ? "text-emerald-300" : "text-white/60"}>
                  {btApi() ? "✓ Web Bluetooth" : "— Web Bluetooth"}
                </span>
                <Btn size="sm" variant="primary" disabled={!btApi()} onClick={() => void pairBt()}>
                  {t("cp.bt.pair")}
                </Btn>
                {btResult && (
                  <span role="status" className={btResult.ok ? "text-emerald-300" : "text-amber-200"}>
                    {btResult.text}
                  </span>
                )}
              </div>
              <section aria-label={t("cp.bt.host")} className="rounded-xl border border-white/10 bg-white/[0.03] p-3" data-bt-host>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="text-[12.5px] font-semibold text-white/90">{t("cp.bt.host")}</h3>
                  {btReport?.available && btReport.controller && (
                    <Btn size="sm" disabled={!!btBusy} onClick={() => {
                      const c = btReport.controller;
                      if (c) void runBtAction("power", () => setBluetoothPower(!c.powered));
                    }}>
                      {btReport.controller.powered ? t("cp.bt.powerOff") : t("cp.bt.powerOn")}
                    </Btn>
                  )}
                </div>
                {!eventsLocal ? (
                  <p role="status" className="text-[12px] text-white/60">{t("cp.bt.hostWeb")}</p>
                ) : btLoading && !btReport ? (
                  <p className="text-[12px] text-white/55">{t("cp.media.loading")}</p>
                ) : btReport && !btReport.available ? (
                  <p role="alert" className="text-[12px] text-amber-200">{t("cp.bt.unavailable", { error: btReport.error || "" })}</p>
                ) : btReport?.controller ? (
                  <>
                    <p className="text-[11.5px] text-white/55">
                      {t("cp.bt.controller")}: {btReport.controller.name || btReport.controller.address} · {btReport.controller.address} · {btReport.controller.powered ? t("cp.bt.powered") : t("cp.bt.notPowered")}
                    </p>
                    {btReport.devices.length === 0 ? (
                      <p className="mt-2 text-[12px] text-white/55">{t("cp.bt.none")}</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5" data-bt-devices>
                        {btReport.devices.map((d) => (
                          <li key={d.address} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px]" data-bt-device={d.address}>
                            <span className="min-w-0 flex-1 truncate text-white/85">{d.name || d.address}</span>
                            <span className="text-[10.5px] text-white/40">{d.address}</span>
                            {d.paired && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{t("cp.bt.paired")}</span>}
                            {d.connected && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200">{t("cp.bt.connected")}</span>}
                            <Btn size="sm" disabled={!!btBusy} onClick={() => void runBtAction(d.address, () => connectBluetoothDevice(d.address, !d.connected))}>
                              {d.connected ? t("cp.bt.disconnect") : t("cp.bt.connect")}
                            </Btn>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : null}
                {btError && <p role="alert" className="mt-2 text-[12px] text-amber-200">{btError}</p>}
              </section>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                {t("cp.bt.note")}
              </div>
            </div>
          </Panel>
        )}

        {tab === "ses" && (
          <Panel title={t("cp.sound")} right={
            <Btn variant="primary" onClick={refreshSound} disabled={!eventsLocal || soundLoading}>
              {soundLoading ? t("cp.media.loading") : t("cp.media.refresh")}
            </Btn>
          }>
            <div className="space-y-4" data-sound-panel>
              {!eventsLocal ? (
                <p role="status" className="text-[12px] text-white/60">{t("cp.sound.webDemo")}</p>
              ) : soundLoading && !soundReport ? (
                <p className="text-[12px] text-white/55">{t("cp.media.loading")}</p>
              ) : soundReport && !soundReport.available ? (
                <p role="alert" className="text-[12px] text-amber-200">{t("cp.sound.unavailable", { error: soundReport.error || "" })}</p>
              ) : soundReport ? (
                <>
                  {soundError && <p role="alert" className="text-[12px] text-amber-200">{soundError}</p>}
                  <section aria-label={t("cp.sound.sinks")}>
                    <h3 className="text-[12.5px] font-semibold text-white/90">{t("cp.sound.sinks")}</h3>
                    {soundReport.sinks.length === 0 ? (
                      <p className="mt-2 text-[12px] text-white/55">{t("cp.sound.none")}</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {soundReport.sinks.map((ep) => (
                          <SoundRow key={`sink:${ep.name}`} kind="sink" ep={ep} isDefault={ep.name === soundReport.defaultSink} busy={!!soundBusy}
                            onVolume={(k, n, v) => void runSoundAction(`vol:${k}:${n}`, () => setAudioVolume(k, n, v))}
                            onMute={(k, n, m) => void runSoundAction(`mute:${k}:${n}`, () => setAudioMuted(k, n, m))}
                            onDefault={(k, n) => void runSoundAction(`def:${k}:${n}`, () => setDefaultAudio(k, n))} />
                        ))}
                      </ul>
                    )}
                  </section>
                  <section aria-label={t("cp.sound.sources")}>
                    <h3 className="text-[12.5px] font-semibold text-white/90">{t("cp.sound.sources")}</h3>
                    {soundReport.sources.length === 0 ? (
                      <p className="mt-2 text-[12px] text-white/55">{t("cp.sound.none")}</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {soundReport.sources.map((ep) => (
                          <SoundRow key={`source:${ep.name}`} kind="source" ep={ep} isDefault={ep.name === soundReport.defaultSource} busy={!!soundBusy}
                            onVolume={(k, n, v) => void runSoundAction(`vol:${k}:${n}`, () => setAudioVolume(k, n, v))}
                            onMute={(k, n, m) => void runSoundAction(`mute:${k}:${n}`, () => setAudioMuted(k, n, m))}
                            onDefault={(k, n) => void runSoundAction(`def:${k}:${n}`, () => setDefaultAudio(k, n))} />
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              ) : null}
            </div>
          </Panel>
        )}

        {tab === "hws" && (
          <Panel title={t("cp.hws")}>
            <div className="space-y-3" data-hws-panel>
              <div className="flex items-center gap-3">
                <Btn variant="primary" onClick={() => void scanAudio()}>{t("cp.hws.scan")}</Btn>
                {audioDevs && <span className="text-[12px] text-white/60">{t("cp.hws.count", { n: audioDevs.length })}</span>}
              </div>
              {audioDevs && (
                <ul className="space-y-1.5" data-audio-devices>
                  {audioDevs.map((d, i) => (
                    <li key={i} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px]">
                      <span aria-hidden>{d.kind === "audioinput" ? "🎤" : d.kind === "audiooutput" ? "🎧" : "📷"}</span>
                      <span className="text-white/85">{d.label || t("cp.hws.unlabeled")}</span>
                      <span className="ml-auto text-[10.5px] text-white/40">{d.kind}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                {t("cp.hws.note")}
              </div>
            </div>
          </Panel>
        )}

        {tab === "sec" && (
          <Panel title={t("cp.sec")}>
            <div className="space-y-2" data-sec-panel>
              {[
                [t("cp.sec.csp"), t("cp.sec.csp.v")],
                [t("cp.sec.sandbox"), t("cp.sec.sandbox.v")],
                [t("cp.sec.signed"), `${extensions.filter((e) => e.signatureState === "valid" || e.signatureState === "trusted").length} / ${extensions.length}`],
                [t("cp.sec.keys"), String(trust.trusted.length)],
                [t("cp.sec.revoked"), String(trust.revoked.length)],
                [t("cp.sec.identity"), trust.identity ? trust.identity.name : t("cp.sec.identity.none")],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <span className="text-[12.5px] text-white/70">{k}</span>
                  <span className="text-[12.5px] text-white/90" data-sec-value>{v}</span>
                </div>
              ))}
              {/* Güvenlik duvarı — ISO nftables; web'de dürüst sınır. */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid="sec-firewall">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-white/90">{t("cp.sec.fw")}</span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] text-emerald-200">{t("cp.sec.fw.iso")}</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] text-white/55">nftables</span>
                </div>
                <ul className="mt-1.5 space-y-1 text-[11.5px] text-white/60">
                  <li>{t("cp.sec.fw.policy")}</li>
                  <li>{t("cp.sec.fw.ports")}</li>
                  <li>{t("cp.sec.fw.permit")}</li>
                </ul>
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/40">{t("cp.sec.fw.note")}</p>
              </div>
              <section className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.05] p-3" data-testid="babel-guard-panel">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-white/90">{t("cp.guard.title")}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${guardRuntime?.ready ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-200"}`}>
                    {guardRuntime ? (guardRuntime.ready ? t("cp.guard.ready") : t("cp.guard.notReady")) : t("cp.guard.unavailable")}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-white/55">{t("cp.guard.note")}</p>
                <div className="mt-2 space-y-1 text-[10.5px] text-white/60" aria-live="polite">
                  <div>{t("cp.guard.engine")}: {guardRuntime?.version || (guardRuntime?.installed ? t("cp.guard.unknown") : t("cp.guard.missing"))}</div>
                  <div>{t("cp.guard.signatures")}: {guardRuntime?.databaseAgeSeconds == null ? t("cp.guard.missing") : t("cp.guard.age", { days: (guardRuntime.databaseAgeSeconds / 86400).toFixed(1) })}</div>
                  <div>{t("cp.guard.timer")}: {guardRuntime?.timerEnabled ? t("cp.guard.enabled") : t("cp.guard.disabled")}</div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <input value={guardPath} onChange={(e) => setGuardPath(e.target.value)} placeholder={t("cp.guard.pathPlaceholder")}
                    aria-label={t("cp.guard.pathLabel")} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11px] text-white/85" />
                  <button type="button" onClick={() => void scanWithGuard()} disabled={!guardRuntime?.ready || guardScanning || !guardPath.trim()}
                    className="rounded-lg bg-cyan-500/20 px-3 py-1.5 text-[11px] text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-40">
                    {guardScanning ? t("cp.guard.scanning") : t("cp.guard.scan")}
                  </button>
                </div>
                {guardError && <p role="alert" className="mt-2 break-words text-[10.5px] text-amber-200">{guardError}</p>}
                {guardScan && <div role="status" className={`mt-2 rounded-lg p-2 text-[10.5px] ${guardScan.state === "clean" ? "bg-emerald-500/10 text-emerald-100" : guardScan.state === "detected" ? "bg-red-500/10 text-red-100" : "bg-amber-500/10 text-amber-100"}`}>
                  <b>{t(`cp.guard.result.${guardScan.state}`)}</b>
                  {guardScan.output && <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-all font-mono">{guardScan.output}</pre>}
                </div>}
                {guardScan?.state === "detected" && (
                  <button type="button" onClick={() => void quarantineGuardFile()} disabled={guardScanning}
                    className="mt-2 rounded-lg border border-red-300/20 bg-red-500/15 px-3 py-1.5 text-[11px] text-red-100 hover:bg-red-500/25 disabled:opacity-40">
                    {t("cp.guard.quarantine.button")}
                  </button>
                )}
                <div className="mt-3 border-t border-white/10 pt-2">
                  <div className="mb-1 text-[10.5px] font-semibold text-white/70">{t("cp.guard.quarantine.title")} ({guardQuarantine.length})</div>
                  {!guardQuarantine.length && <div className="text-[10px] text-white/40">{t("cp.guard.quarantine.empty")}</div>}
                  {guardQuarantine.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-md bg-black/20 px-2 py-1.5 text-[10px]">
                    <span className="min-w-0 flex-1 truncate text-white/75">{item.name}</span>
                    <span className="text-white/40">{fmtBytes(item.size)}</span>
                    <button type="button" onClick={() => void restoreGuardFile(item)} className="rounded bg-amber-500/15 px-2 py-1 text-amber-100 hover:bg-amber-500/25">{t("cp.guard.restore.button")}</button>
                  </div>)}
                </div>
              </section>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                {t("cp.sec.note")}
              </div>
            </div>
          </Panel>
        )}

        {tab === "recovery" && (
          <Panel title={t("cp.recovery")}>
            <div className="space-y-3" data-recovery-panel>
              {/* Geri yükleme noktaları */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid="recovery-snapshots">
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-white/90">{t("cp.rec.snapshots")}</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] text-white/55">{snapshots.length}/5</span>
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={snapLabel}
                    onChange={(e) => setSnapLabel(e.target.value)}
                    placeholder={t("cp.rec.labelPh")}
                    aria-label={t("cp.rec.labelPh")}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[12px] text-white/85"
                    data-testid="recovery-label"
                  />
                  <button
                    onClick={() => {
                      const label = snapLabel.trim() || new Date().toLocaleString(settings.locale);
                      if (useOS.getState().takeSnapshot(label)) setSnapLabel("");
                    }}
                    className="rounded-lg bg-sky-500/20 px-3 py-1.5 text-[11.5px] font-medium text-sky-200 hover:bg-sky-500/30"
                    data-testid="recovery-take"
                  >
                    {t("cp.rec.take")}
                  </button>
                </div>
                <ul className="mt-2 space-y-1.5" data-testid="recovery-list">
                  {!snapshots.length && <li className="text-[11.5px] text-white/45">{t("cp.rec.empty")}</li>}
                  {[...snapshots].reverse().map((sn) => (
                    <li key={sn.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5">
                      <span className="text-[12px] text-white/85">{sn.label}</span>
                      <span className="text-[10.5px] tabular-nums text-white/40">
                        {new Date(sn.at).toLocaleString(settings.locale)}
                      </span>
                      <div className="ms-auto flex gap-1.5">
                        <button
                          onClick={() => useOS.getState().restoreSnapshot(sn.id)}
                          className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10.5px] text-emerald-200 hover:bg-emerald-500/25"
                          data-testid={`recovery-restore-${sn.label}`}
                        >
                          {t("cp.rec.restore")}
                        </button>
                        <button
                          onClick={() => useOS.getState().deleteSnapshot(sn.id)}
                          className="rounded bg-white/[0.07] px-2 py-0.5 text-[10.5px] text-white/60 hover:bg-white/15"
                        >
                          {t("cp.rec.delete")}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[10.5px] leading-relaxed text-white/40">{t("cp.rec.note")}</p>
              </div>

              {/* Disk sağlığı */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid="recovery-health">
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-white/90">{t("cp.rec.health")}</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] text-white/55">{t("cp.rec.smart")}</span>
                </div>
                {storageEst ? (
                  <div className="text-[11.5px] text-white/65" data-testid="recovery-storage">
                    {t("cp.rec.storage", {
                      usage: (storageEst.usage / 1048576).toFixed(1),
                      quota: (storageEst.quota / 1048576).toFixed(0),
                    })}
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                        style={{ width: `${Math.min(100, Math.round((storageEst.usage / Math.max(1, storageEst.quota)) * 100))}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="text-[11.5px] text-white/55">{t("cp.rec.storageNone")}</div>
                )}
                <div className="mt-2 flex items-center gap-2 text-[11px]">
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-200">ISO</span>
                  <span className="text-white/55">
                    {t("cp.rec.smartIso")}
                  </span>
                  <a className="ms-auto text-sky-300 underline-offset-2 hover:underline"
                    href="https://github.com/CehennemGibiyim/BabelOS/blob/main/docs/NET-SERVICES.md"
                    target="_blank" rel="noreferrer noopener">{t("cp.netServices.doc")}</a>
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-white/40">{t("cp.rec.smartNote")}</p>
              </div>
            </div>
          </Panel>
        )}
        {tab === "power" && (
          <Panel title={t("cp.power")}>
            <div className="space-y-3" data-power-panel>
              {/* Pil durumu — Battery API varsa canlı, yoksa dürüst sınır. */}
              {battery ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid="cp-battery">
                  <div className="flex items-center gap-2 text-[12.5px] font-semibold text-white/90">
                    <span>{t("cp.power.battery")}</span>
                    <span className="ms-auto tabular-nums text-lg" data-testid="cp-battery-level">
                      %{Math.round(battery.level * 100)}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${battery.charging ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-white/70"}`}>
                      {battery.charging ? t("cp.power.charging") : t("cp.power.onBattery")}
                    </span>
                  </div>
                  {!battery.charging && Number.isFinite(battery.dischargingTime) && battery.dischargingTime > 0 && (
                    <div className="mt-1 text-[11.5px] text-white/55">
                      {t("cp.power.eta")}: {Math.round(battery.dischargingTime / 60)} {t("cp.power.min")}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid="cp-battery-unavailable">
                  <div className="flex items-center gap-2 text-[12.5px] font-semibold text-white/90">
                    <span>{t("cp.power.battery")}</span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] text-white/60">{t("cp.power.webOnly")}</span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/55">{t("cp.power.batteryBody")}</p>
                </div>
              )}

              {/* Ekran kilidi (wakeLock) — sunum/modu için tarayıcı destekliyse. */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-white/90">{t("cp.power.wakelock")}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${wakeLock ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-white/60"}`}>
                    {wakeLock ? t("cp.power.lockOn") : t("cp.power.lockOff")}
                  </span>
                  <button
                    onClick={toggleWakeLock}
                    disabled={wakeLockBusy || !wakeLockSupported}
                    className="ms-auto rounded-lg border border-white/10 bg-white/[0.07] px-3 py-1 text-[11.5px] text-white/85 hover:bg-white/[0.12] disabled:opacity-40"
                    data-testid="cp-wakelock-toggle"
                  >
                    {wakeLock ? t("cp.power.lockRelease") : t("cp.power.lockRequest")}
                  </button>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/55">
                  {wakeLockSupported ? t("cp.power.wakelockBody") : t("cp.power.wakelockUnsupported")}
                </p>
              </div>

              {/* Güç eylemleri */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => powerAction("sleep")}
                  className="rounded-lg border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[11.5px] text-white/85 hover:bg-white/[0.12]"
                  data-testid="cp-sleep"
                >
                  {t("p.sleep")}
                </button>
                <button
                  onClick={() => powerAction("restart")}
                  className="rounded-lg border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[11.5px] text-white/85 hover:bg-white/[0.12]"
                >
                  {t("p.restart")}
                </button>
                <button
                  onClick={() => powerAction("shutdown")}
                  className="rounded-lg border border-red-400/20 bg-red-500/10 px-3 py-1.5 text-[11.5px] text-red-200 hover:bg-red-500/20"
                >
                  {t("p.shutdown")}
                </button>
              </div>

              {/* ISO planı — dürüst kart */}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                <b className="text-white/75">{t("cp.power.isoTitle")}</b> — {t("cp.power.isoBody")}
              </div>
            </div>
          </Panel>
        )}
        {tab === "compat" && (
          <Panel title={t("cp.compat")}>
            <div className="space-y-3" data-compat-panel>
              {([
                { k: t("cp.compat.win"), plan: "Wine + DXVK/VKD3D (Proton)", doc: "WINE-COMPAT.md",
                  body: t("cp.compat.win.body"), limit: t("cp.compat.win.limit") },
                { k: t("cp.compat.droid"), plan: "Waydroid (LXC + binder + Wayland)", doc: "ANDROID-RUNTIME.md",
                  body: t("cp.compat.droid.body"), limit: t("cp.compat.droid.limit") },
                { k: t("cp.compat.stores"), plan: "TWA + çevrimdışı katalog aynası", doc: "TWA-BRIDGE.md",
                  body: t("cp.compat.stores.body"), limit: t("cp.compat.stores.limit") },
              ]).map((row) => (
                <div key={row.k} className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-compat-card>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-white/90">{row.k}</span>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] text-amber-200">{t("cp.compat.off")}</span>
                    <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10.5px] text-cyan-200">{t("cp.compat.iso")}</span>
                    <a className="ms-auto text-[11px] text-sky-300 underline-offset-2 hover:underline"
                      href={`https://github.com/CehennemGibiyim/BabelOS/blob/main/docs/${row.doc}`}
                      target="_blank" rel="noreferrer noopener">{t("cp.compat.doc")}</a>
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/55">{row.body}</p>
                  {row.doc === "WINE-COMPAT.md" && (
                    <div className="mt-2 rounded-lg border border-white/10 bg-black/15 p-2 text-[11px]" data-wine-runtime-status>
                      <b className="text-white/75">{t("cp.compat.runtime.status")}: </b>
                      <span role="status" className={wineRuntime.state === "ready" ? "text-emerald-300" : "text-amber-200"}>
                        {t(`cp.compat.runtime.${wineRuntime.state}`)}
                      </span>
                      {wineRuntime.state === "missing" && (
                        <>
                          <p className="mt-1 text-white/55">{t("cp.compat.runtime.missingPackages")}: {wineRuntime.packages?.join(", ") || "—"}</p>
                          {wineRuntime.available ? (
                            <button type="button" onClick={() => void installWineRuntime()} disabled={wineRequesting || !!wineTask && ["authorizing", "installing"].includes(wineTask.state)}
                              className="mt-2 rounded-lg border border-sky-400/25 bg-sky-500/15 px-3 py-1.5 text-[11px] text-sky-100 hover:bg-sky-500/25 disabled:opacity-50" data-wine-install>
                              {wineRequesting ? t("cp.compat.runtime.starting") : t("cp.compat.runtime.installButton")}
                            </button>
                          ) : <p className="mt-1 text-amber-200/75">{t("cp.compat.runtime.installUnavailable")}</p>}
                          <code className="mt-1 block text-white/40">CLI: sudo babel-runtime-wine install</code>
                        </>
                      )}
                      {wineRuntime.state === "unavailable" && <p className="mt-1 text-white/50">{t("cp.compat.runtime.isoOnly")}</p>}
                      {wineInstallError && <p role="alert" className="mt-2 text-red-300">{t("cp.compat.runtime.startFailed")}: {wineInstallError}</p>}
                      {wineTask && (
                        <div className="mt-2 rounded border border-white/10 p-2" data-wine-install-task>
                          <p className="font-medium text-white/75">{t(`cp.compat.runtime.${wineTask.state}`)}</p>
                          <pre role="log" aria-live="polite" className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap text-[10px] text-white/55">{wineTask.log.slice(-8).join("\n")}</pre>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                    <span className="text-white/75"><b className="text-white/45">{t("cp.compat.plan")}:</b> {row.plan}</span>
                    <span className="text-amber-200/80">{row.limit}</span>
                  </div>
                </div>
              ))}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
                {t("cp.compat.road")}
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
