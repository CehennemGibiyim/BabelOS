import { create } from "zustand";
import { APPS, appMeta } from "./appmeta";
import { useCustom } from "./custom";
import { appPolicyReason } from "./extensionPolicy";
import { useTrust } from "./trust";

const customApps = () => {
  try {
    return useCustom.getState().apps;
  } catch {
    return [];
  }
};
import { createDiskSession, seedDisk, writeFile, mkdir, remove as fsRemove, rename as fsRename, getNode, insertAt, parentOf, copyInto, moveInto } from "./fs";
import { layoutFor } from "./kbLayout";
import type { AISettings, ChatMessage, FSNode, FsSnapshot, TrashItem, Notification, Phase, PowerMode, ProcessInfo, Settings, WindowState } from "./types";

interface LogEntry {
  at: number;
  level: "info" | "ok" | "warn" | "err" | "ai";
  msg: string;
}

interface OSState {
  phase: Phase;
  powerMode: PowerMode;
  bootLines: string[];
  windows: WindowState[];
  activeWorkspace: number;
  processes: ProcessInfo[];
  notifications: Notification[];
  /** Bildirim merkezi geçmişi (kapak100 — aktif toast'lardan bağımsız). */
  notifHistory: Notification[];
  log: LogEntry[];
  fs: FSNode;
  /** Sağ tık menüsünden kopyalanan/taşınan öğe (Kopyala/Yapıştır). */
  fsClipboard: { paths: string[]; cut: boolean } | null;
  /** Son geri alınabilir fs anı (tek seviye — sil/taşı/yeniden adlandır öncesi). */
  fsUndo: { root: FSNode } | null;
  trash: TrashItem[];
  snapshots: FsSnapshot[];
  /** OS geneli metin panosu (Ctrl+C/X — uygulamalar arası taşıma). */
  sysClipboard: string;
  diskConflict: boolean;
  diskStatus: "ready" | "damaged" | "unavailable";
  damagedDiskRaw: string | null;
  settings: Settings;
  nextPid: number;
  topZ: number;
  spotlight: boolean;
  launcher: boolean;
  /** Başlat menüsü (dock'taki logo düğmesi) — launcher/spotlight gibi anlık katman. */
  startMenu: boolean;
  aiHistory: ChatMessage[];

  setPhase: (p: Phase) => void;
  setPower: (m: PowerMode) => void;
  pushBoot: (l: string) => void;
  openApp: (appId: string, props?: Record<string, unknown>) => string;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  toggleMaximize: (id: string) => void;
  setBounds: (id: string, b: Partial<Pick<WindowState, "x" | "y" | "w" | "h">>) => void;
  setActiveWorkspace: (n: number) => void;
  moveToWorkspace: (id: string, n: number) => void;
  setWindowTitle: (id: string, title: string) => void;
  kill: (pid: number) => void;
  notify: (title: string, body?: string, icon?: string, tone?: Notification["tone"]) => void;
  dismissNotice: (id: string) => void;
  clearNotifHistory: () => void;
  dismissNotifHistory: (id: string) => void;
  setSysClipboard: (text: string) => void;
  addLog: (level: LogEntry["level"], msg: string) => void;
  writePath: (path: string, content: string) => boolean;
  makeDir: (path: string) => boolean;
  deletePath: (path: string) => boolean;
  trashRestore: (id: string) => boolean;
  trashEmpty: () => void;
  takeSnapshot: (label: string) => boolean;
  restoreSnapshot: (id: string) => boolean;
  deleteSnapshot: (id: string) => void;
  setFsClipboard: (clip: { paths: string[]; cut: boolean } | null) => void;
  pasteInto: (destDir: string) => boolean;
  movePath: (srcPath: string, destDir: string) => boolean;
  undoFs: () => boolean;
  renamePath: (path: string, name: string) => boolean;
  setFs: (root: FSNode) => boolean;
  checkExternalDisk: () => void;
  patchSettings: (p: Partial<Settings>) => void;
  patchAI: (p: Partial<AISettings>) => void;
  setSpotlight: (v: boolean) => void;
  setLauncher: (v: boolean) => void;
  pushAI: (m: ChatMessage) => void;
  clearAI: () => void;
  hardReset: () => void;
  runFile: (path: string) => void;
}

const pidOfSystem: ProcessInfo[] = [
  { pid: 1, appId: "kernel", title: "babel-kernel", icon: "⚙", startedAt: Date.now(), cpu: 1.2, mem: 42, kind: "system" },
  { pid: 2, appId: "babeld", title: "babeld · ai-daemon", icon: "🜁", startedAt: Date.now(), cpu: 3.4, mem: 188, kind: "ai" },
  { pid: 3, appId: "nucleus", title: "nucleus · local-mind", icon: "◈", startedAt: Date.now(), cpu: 0.6, mem: 96, kind: "ai" },
  { pid: 4, appId: "shell", title: "babel-shell", icon: "▣", startedAt: Date.now(), cpu: 2.1, mem: 154, kind: "system" },
  { pid: 5, appId: "vfs", title: "vfsd · sanal disk", icon: "🗂", startedAt: Date.now(), cpu: 0.3, mem: 64, kind: "system" },
];

const SETTINGS_KEY = "babelos.settings.v1";
const SNAP_KEY = "babelos.snapshots.v1";

function loadSnapshots(): FsSnapshot[] {
  try {
    const raw = localStorage.getItem(SNAP_KEY);
    if (raw) {
      const arr = JSON.parse(raw) as FsSnapshot[];
      if (Array.isArray(arr)) return arr.filter((x) => x && typeof x.id === "string" && x.fs);
    }
  } catch {
    /* yoksay */
  }
  return [];
}

function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, ai: { ...settings.ai, apiKey: "" } }));
  } catch {
    // Embedded or private sessions can still change the desktop in memory.
  }
}

function loadSettings(): Settings {
  const base: Settings = {
    user: "babel",
    wallpaper: "machine",
    accent: "#7c5cff",
    effects: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    motionSpeed: 1,
    showIcons: true,
    showClock: true,
    quietNotifications: false,
    startMenuPosition: "left",
    dockAlignment: "center",
    clock24: true,
    uiScale: 1,
    iconSize: "medium",
    theme: "dark",
    brightness: 1,
    workspaces: 1,
    locale: "tr",
    kbLayout: "tr",
    ai: {
      provider: "auto",
      puterModel: "gpt-5.4-nano",
      ollamaUrl: "http://localhost:11434",
      ollamaModel: "llama3.2",
      openaiModel: "",
      baseUrl: "",
      apiKey: "",
      temperature: 0.7,
      tts: false,
    },
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Settings;
      // Upgrade the old default once, without changing other wallpaper choices.
      if (s.motionSpeed == null && s.wallpaper === "babel") s.wallpaper = base.wallpaper;
      if (!base.effects) s.effects = false;
      if (!Number.isFinite(s.motionSpeed) || s.motionSpeed < .5 || s.motionSpeed > 2) s.motionSpeed = 1;
      // Klavye düzeni: eksik/bozuk kayıtta dil haritasından yeniden türet.
      if (typeof s.kbLayout !== "string" || !/^[a-z]{2,10}$/.test(s.kbLayout)) s.kbLayout = layoutFor(s.locale || "tr");
      // Migrate the previously shared model field and remove any persisted secret.
      const ai = { ...base.ai, ...(s.ai || {}) };
      if (!ai.openaiModel && s.ai?.provider === "openai") ai.openaiModel = s.ai.ollamaModel;
      const restored = { ...base, ...s, ai };
      if (ai.apiKey) saveSettings(restored);
      return restored;
    }
  } catch {
    /* yoksay */
  }
  return base;
}

let cascade = 0;
// Access to localStorage itself can throw in restricted browser contexts.
const diskSession = createDiskSession({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});


export const useOS = create<OSState>((set, get) => ({
  phase: location.hash === "#boot" ? "bios" : "desktop",
  powerMode: "shutdown",
  bootLines: [],
  windows: [],
  activeWorkspace: 1,
  processes: pidOfSystem,
  notifications: [],
  notifHistory: [],
  log: [{ at: Date.now(), level: "ok", msg: "babel-kernel 0.11.0-lts çekirdeği yüklendi" }],
  fs: diskSession.initial.root,
  fsClipboard: null,
  fsUndo: null,
  trash: [],
  snapshots: loadSnapshots(),
  sysClipboard: "",
  diskConflict: false,
  diskStatus: diskSession.initial.state,
  damagedDiskRaw: diskSession.initial.raw,
  settings: loadSettings(),
  nextPid: 100,
  topZ: 10,
  spotlight: false,
  launcher: false,
  startMenu: false,
  aiHistory: [],

  setPhase: (p) => set({ phase: p }),
  setPower: (m) => set({ powerMode: m }),
  pushBoot: (l) => set((s) => ({ bootLines: [...s.bootLines, l] })),

  openApp: (appId, props) => {
    let meta = appMeta(appId);
    if (appId.startsWith("custom:")) {
      const c = customApps().find((a) => a.id === appId.replace("custom:", ""));
      if (c) meta = { ...meta, name: c.name, icon: c.icon };
      // Revoking a publisher key must also stop the apps it signed, not only future installs.
      if (c) {
        const reason = appPolicyReason(c, new Set(useTrust.getState().revoked.map((entry) => entry.keyId)));
        if (reason) {
          get().notify(
            `${c.name} açılamadı`,
            reason === "key-revoked"
              ? "Bu uygulamayı imzalayan yayıncı anahtarı iptal edildi. Kaldırıp yeniden kurabilirsin."
              : "İmzalı olarak kurulmuş ama anahtar parmak izi kayıtlı değil. Kaldırıp yeniden kur.",
            "📦",
            "err",
          );
          get().addLog("err", `açılış engellendi (imza politikası): ${c.name}`);
          return "";
        }
      }
    }
    const state = get();
    const existing = state.windows.find((w) => w.appId === appId && !props);
    if (existing) {
      if ((existing.workspace ?? 1) !== state.activeWorkspace) get().setActiveWorkspace(existing.workspace ?? 1);
      set({ windows: state.windows.map((w) => (w.id === existing.id ? { ...w, minimized: false, z: state.topZ + 1 } : w)), topZ: state.topZ + 1 });
      return existing.id;
    }
    const pid = state.nextPid;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(meta.w ?? 860, vw - 40);
    const h = Math.min(meta.h ?? 560, vh - 164);
    const id = `${appId}-${pid}`;
    cascade = (cascade + 1) % 6;
    const win: WindowState = {
      id,
      pid,
      appId,
      title: meta.name,
      icon: meta.icon,
      x: Math.max(12, Math.min(vw - w - 12, (vw - w) / 2 + (cascade - 1) * 25)),
      y: Math.max(54, Math.min(vh - 108 - h, (vh - h) / 2 + (cascade - 1) * 20 - 20)),
      w,
      h,
      z: state.topZ + 1,
      minimized: false,
      workspace: get().activeWorkspace,
      maximized: false,
      props,
    };
    const proc: ProcessInfo = {
      pid,
      appId,
      title: meta.name,
      icon: meta.icon,
      startedAt: Date.now(),
      cpu: 0.4 + Math.random() * 2.4,
      mem: 60 + Math.round(Math.random() * 180),
      kind: appId === "forge" || appId === "assistant" || appId === "image" ? "ai" : "user",
    };
    set({
      windows: [...state.windows, win],
      processes: [...state.processes, proc],
      nextPid: pid + 1,
      topZ: state.topZ + 1,
    });
    get().addLog("info", `${meta.name} başlatıldı (pid ${pid})`);
    return id;
  },

  closeWindow: (id) => {
    const w = get().windows.find((x) => x.id === id);
    set((s) => ({
      windows: s.windows.filter((x) => x.id !== id),
      processes: s.processes.filter((p) => !w || p.pid !== w.pid),
    }));
    get().addLog("warn", `süreç sonlandırıldı: ${id}`);
  },

  focusWindow: (id) =>
    set((s) => ({ topZ: s.topZ + 1, windows: s.windows.map((w) => (w.id === id ? { ...w, z: s.topZ + 1, minimized: false } : w)) })),

  minimizeWindow: (id) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, minimized: !w.minimized } : w)) })),

  toggleMaximize: (id) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, maximized: !w.maximized } : w)) })),

  setActiveWorkspace: (n) => set((s) => ({ activeWorkspace: Math.min(Math.max(1, n), Math.max(1, s.settings.workspaces || 1)) })),
  moveToWorkspace: (id, n) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, workspace: Math.max(1, n) } : w)) })),
  setBounds: (id, b) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, ...b } : w)) })),

  setWindowTitle: (id, title) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, title } : w)) })),

  kill: (pid) =>
    set((s) => ({
      windows: s.windows.filter((w) => w.pid !== pid),
      processes: s.processes.filter((p) => p.pid !== pid),
    })),

  notify: (title, body = "", icon = "🜁", tone = "info") => {
    const n: Notification = { id: Math.random().toString(36).slice(2), title, body, icon, tone, at: Date.now() };
    const quiet = get().settings.quietNotifications === true;
    set((s) => ({
      notifications: quiet ? s.notifications : [n, ...s.notifications].slice(0, 5),
      notifHistory: [n, ...(s.notifHistory ?? [])].slice(0, 100),
    }));
    get().addLog(tone === "err" ? "err" : tone === "warn" ? "warn" : "ok", `${title}${body ? " — " + body : ""}`);
    if (!quiet) setTimeout(() => get().dismissNotice(n.id), 5200);
  },
  dismissNotice: (id) => set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),
  clearNotifHistory: () => set({ notifHistory: [] }),
  dismissNotifHistory: (id) => set((s) => ({ notifHistory: (s.notifHistory ?? []).filter((n) => n.id !== id) })),
  setSysClipboard: (text) => set({ sysClipboard: text }),

  addLog: (level, msg) => set((s) => ({ log: [...s.log, { at: Date.now(), level, msg }].slice(-260) })),

  writePath: (path, content) => {
    const res = writeFile(get().fs, path, content);
    if (res.ok) {
      const result = diskSession.save(res.root);
      if (result !== "ok") {
        if (result === "conflict") { set({ diskConflict: true }); get().notify("Disk başka sekmede değişti", "Açık düzenlemelerinizi kopyalayın ve sayfayı yenileyin.", "⚠", "err"); }
        else if (result === "invalid") get().notify("Disk sınırı aşıldı", "Değişiklik kaydedilmedi; dosya sayısını ve klasör derinliğini azaltın.", "⚠", "err");
        else if (result === "damaged") get().notify("Disk korunuyor", "Önce ham veriyi indirin veya geçerli bir yedeği geri yükleyin.", "⚠", "err");
        else get().notify("Disk kaydedilemedi", "Depolama kotasını ve tarayıcı izinlerini kontrol edin; değişiklik uygulanmadı.", "⚠", "err");
        return false;
      }
      set({ fs: res.root });
      get().addLog("ok", `yazıldı: ${path}`);
      return true;
    }
    get().addLog("err", `yazılamadı: ${path} (${res.error})`);
    return false;
  },

  makeDir: (path) => {
    const res = mkdir(get().fs, path);
    if (res.ok) {
      const result = diskSession.save(res.root);
      if (result !== "ok") {
        if (result === "conflict") { set({ diskConflict: true }); get().notify("Disk başka sekmede değişti", "Açık düzenlemelerinizi kopyalayın ve sayfayı yenileyin.", "⚠", "err"); }
        else if (result === "invalid") get().notify("Disk sınırı aşıldı", "Değişiklik kaydedilmedi; dosya sayısını ve klasör derinliğini azaltın.", "⚠", "err");
        else if (result === "damaged") get().notify("Disk korunuyor", "Önce ham veriyi indirin veya geçerli bir yedeği geri yükleyin.", "⚠", "err");
        else get().notify("Disk kaydedilemedi", "Depolama kotasını ve tarayıcı izinlerini kontrol edin; değişiklik uygulanmadı.", "⚠", "err");
        return false;
      }
      set({ fs: res.root });
      get().addLog("ok", `dizin oluşturuldu: ${path}`);
      return true;
    }
    get().addLog("err", `dizin oluşturulamadı: ${path}`);
    return false;
  },

  setFsClipboard: (clip) => set({ fsClipboard: clip }),

  movePath: (srcPath, destDir) => {
    const res = moveInto(get().fs, srcPath, destDir);
    if (!res.ok) {
      get().notify("Taşınamadı", res.error, "⚠", "err");
      return false;
    }
    const before = get().fs;
    const result = diskSession.save(res.root);
    if (result !== "ok") {
      if (result === "conflict") { set({ diskConflict: true }); get().notify("Disk başka sekmede değişti", "Açık düzenlemelerinizi kopyalayın ve sayfayı yenileyin.", "⚠", "err"); }
      else get().notify("Disk kaydedilemedi", "Değişiklik uygulanmadı.", "⚠", "err");
      return false;
    }
    set({ fs: res.root, fsUndo: { root: before } });
    get().addLog("warn", `taşındı: ${srcPath} → ${destDir}`);
    return true;
  },

  undoFs: () => {
    const undo = get().fsUndo;
    if (!undo) return false;
    const result = diskSession.save(undo.root);
    if (result !== "ok") {
      get().notify("Geri alınamadı", "Disk kaydedilemedi.", "⚠", "err");
      return false;
    }
    set({ fs: undo.root, fsUndo: null });
    get().addLog("warn", "son işlem geri alındı");
    return true;
  },

  pasteInto: (destDir) => {
    const clip = get().fsClipboard;
    if (!clip || !clip.paths.length) return false;
    let root = get().fs;
    for (const p of clip.paths) {
      const res = clip.cut ? moveInto(root, p, destDir) : copyInto(root, p, destDir);
      if (!res.ok) {
        get().notify("Yapıştırılamadı", `${p}: ${res.error}`, "⚠", "err");
        return false;
      }
      root = res.root;
    }
    const res = { root, ok: true as const };
    const result = diskSession.save(res.root);
    if (result !== "ok") {
      if (result === "conflict") { set({ diskConflict: true }); get().notify("Disk başka sekmede değişti", "Açık düzenlemelerinizi kopyalayın ve sayfayı yenileyin.", "⚠", "err"); }
      else if (result === "invalid") get().notify("Disk sınırı aşıldı", "Değişiklik kaydedilmedi; dosya sayısını ve klasör derinliğini azaltın.", "⚠", "err");
      else if (result === "damaged") get().notify("Disk korunuyor", "Önce ham veriyi indirin veya geçerli bir yedeği geri yükleyin.", "⚠", "err");
      else get().notify("Disk kaydedilemedi", "Depolama kotasını ve tarayıcı izinlerini kontrol edin; değişiklik uygulanmadı.", "⚠", "err");
      return false;
    }
    set(clip.cut ? { fs: res.root, fsUndo: { root: get().fs }, fsClipboard: null } : { fs: res.root, fsUndo: { root: get().fs } });
    get().addLog("warn", `${clip.cut ? "taşındı" : "kopyalandı"}: ${clip.paths.join(", ")} → ${destDir}`);
    return true;
  },

  deletePath: (path) => {
    const removed = getNode(get().fs, path);
    const res = fsRemove(get().fs, path);
    if (res.ok) {
      const result = diskSession.save(res.root);
      if (result !== "ok") {
        if (result === "conflict") { set({ diskConflict: true }); get().notify("Disk başka sekmede değişti", "Açık düzenlemelerinizi kopyalayın ve sayfayı yenileyin.", "⚠", "err"); }
        else if (result === "invalid") get().notify("Disk sınırı aşıldı", "Değişiklik kaydedilmedi; dosya sayısını ve klasör derinliğini azaltın.", "⚠", "err");
        else if (result === "damaged") get().notify("Disk korunuyor", "Önce ham veriyi indirin veya geçerli bir yedeği geri yükleyin.", "⚠", "err");
        else get().notify("Disk kaydedilemedi", "Depolama kotasını ve tarayıcı izinlerini kontrol edin; değişiklik uygulanmadı.", "⚠", "err");
        return false;
      }
      const trashItem: TrashItem = {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        node: removed ?? { name: path.split("/").pop() ?? path, type: "file", modified: Date.now() },
        origin: parentOf(path),
        at: Date.now(),
      };
      set({ fs: res.root, fsUndo: { root: get().fs }, trash: [trashItem, ...get().trash].slice(0, 200) });
      get().addLog("warn", `silindi: ${path}`);
      return true;
    }
    return false;
  },

  trashRestore: (id) => {
    const s = get();
    const item = s.trash.find((t) => t.id === id);
    if (!item) return false;
    // Orijinal ad çakışıyorsa numaralandır.
    let name = item.node.name;
    const dest = () => `${item.origin}/${name}`;
    let k = 1;
    while (getNode(s.fs, dest())) {
      const dot = name.lastIndexOf(".");
      name = dot > 0 ? `${name.slice(0, dot)} (${k})${name.slice(dot)}` : `${name} (${k})`;
      k += 1;
      if (k > 50) return false;
    }
    const res = insertAt(s.fs, item.origin, { ...item.node, name });
    if (!res.ok) return false;
    const saved = diskSession.save(res.root);
    if (saved !== "ok") return false;
    set({ fs: res.root, fsUndo: { root: s.fs }, trash: s.trash.filter((t) => t.id !== id) });
    get().addLog("ok", `geri yüklendi: ${dest()}`);
    return true;
  },

  trashEmpty: () => {
    set({ trash: [] });
    get().addLog("warn", "çöp boşaltıldı");
  },
  takeSnapshot: (label) => {
    const fs = get().fs;
    const snap: FsSnapshot = { id: `snap-${Date.now()}-${Math.floor(Math.random() * 1e4)}`, at: Date.now(), label, fs: structuredClone(fs) };
    const next = [...get().snapshots, snap].slice(-5);
    try {
      localStorage.setItem(SNAP_KEY, JSON.stringify(next));
    } catch {
      get().notify("Kurtarma", "Anlık görüntü kaydedilemedi — depolama dolu olabilir.", "⚠", "warn");
      return false;
    }
    set({ snapshots: next });
    get().addLog("info", `geri yükleme noktası: ${label}`);
    return true;
  },
  restoreSnapshot: (id) => {
    const snap = get().snapshots.find((x) => x.id === id);
    if (!snap) return false;
    set({ fs: structuredClone(snap.fs), diskStatus: "ready" });
    get().notify("Kurtarma", `“${snap.label}” geri yüklendi`, "↩", "ok");
    get().addLog("warn", `geri yükleme uygulandı: ${snap.label}`);
    return true;
  },
  deleteSnapshot: (id) => {
    const next = get().snapshots.filter((x) => x.id !== id);
    try { localStorage.setItem(SNAP_KEY, JSON.stringify(next)); } catch { /* yoksay */ }
    set({ snapshots: next });
  },

  renamePath: (path, name) => {
    const res = fsRename(get().fs, path, name);
    if (res.ok) {
      const result = diskSession.save(res.root);
      if (result !== "ok") {
        if (result === "conflict") { set({ diskConflict: true }); get().notify("Disk başka sekmede değişti", "Açık düzenlemelerinizi kopyalayın ve sayfayı yenileyin.", "⚠", "err"); }
        else if (result === "invalid") get().notify("Disk sınırı aşıldı", "Değişiklik kaydedilmedi; dosya sayısını ve klasör derinliğini azaltın.", "⚠", "err");
        else if (result === "damaged") get().notify("Disk korunuyor", "Önce ham veriyi indirin veya geçerli bir yedeği geri yükleyin.", "⚠", "err");
        else get().notify("Disk kaydedilemedi", "Depolama kotasını ve tarayıcı izinlerini kontrol edin; değişiklik uygulanmadı.", "⚠", "err");
        return false;
      }
      set({ fs: res.root, fsUndo: { root: get().fs } });
      return true;
    }
    get().notify("Yeniden adlandırılamadı", res.error, "⚠", "err");
    return false;
  },

  setFs: (root) => {
    const result = diskSession.restore(root);
    if (result !== "ok") {
      if (result === "conflict") { set({ diskConflict: true }); get().notify("Disk başka sekmede değişti", "Açık düzenlemelerinizi kopyalayın ve sayfayı yenileyin.", "⚠", "err"); }
      else if (result === "invalid") get().notify("Yedek geçersiz", "Disk yapısı desteklenen sınırları aşıyor; mevcut disk korunuyor.", "⚠", "err");
      else get().notify("Disk kaydedilemedi", "Depolama kotasını ve tarayıcı izinlerini kontrol edin; mevcut disk korunuyor.", "⚠", "err");
      return false;
    }
    set({ fs: root, diskStatus: "ready", damagedDiskRaw: null });
    return true;
  },
  checkExternalDisk: () => {
    if (diskSession.changed()) set({ diskConflict: true });
  },

  patchSettings: (p) =>
    set((s) => {
      let next = { ...s.settings, ...p };
      // Dil değişince klavye düzeni de haritadan otomatik güncellensin
      // (aynı yamada verilen açık kbLayout bu otomatik değeri ezer).
      if (p.locale && p.locale !== s.settings.locale && p.kbLayout == null) {
        next = { ...next, kbLayout: layoutFor(p.locale) };
      }
      saveSettings(next);
      return { settings: next };
    }),

  patchAI: (p) =>
    set((s) => {
      const next = { ...s.settings, ai: { ...s.settings.ai, ...p } };
      saveSettings(next);
      return { settings: next };
    }),

  setSpotlight: (v) => set({ spotlight: v }),
  setLauncher: (v) => set({ launcher: v }),

  pushAI: (m) => set((s) => ({ aiHistory: [...s.aiHistory, m].slice(-80) })),
  clearAI: () => set({ aiHistory: [] }),

  hardReset: () => {
    const root = seedDisk();
    const result = diskSession.save(root);
    if (result !== "ok") {
      if (result === "conflict") set({ diskConflict: true });
      get().notify("Sıfırlama başarısız", result === "conflict" ? "Disk başka sekmede değişti; yenilemeden sıfırlanamaz." : "Disk kaydedilemedi; mevcut dosyalar korunuyor.", "⚠", "err");
      return;
    }
    try { localStorage.removeItem(SETTINGS_KEY); } catch { /* tarayıcı depolaması engellenmiş */ }
    set({ fs: root, settings: loadSettings(), windows: [], activeWorkspace: 1, processes: pidOfSystem, aiHistory: [], log: [{ at: Date.now(), level: "ok", msg: "sistem sıfırlandı" }] });
  },

  runFile: (path) => {
    const node = getNode(get().fs, path);
    if (!node) {
      get().notify("Dosya bulunamadı", path, "⚠", "err");
      return;
    }
    if (path.endsWith(".html")) get().openApp("code", { path, mode: "preview" });
    else get().openApp("code", { path, mode: "run" });
  },
}));

export const SYSTEM_APPS = APPS;
