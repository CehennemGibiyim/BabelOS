import { LIVE_SCENES, WALLPAPERS, appMeta } from "../os/appmeta";
import { nextWallpaper } from "../os/wallpaperRotate";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, ChevronRight, ClipboardPaste, Eye, FilePlus, FolderPlus, LayoutGrid, Maximize, Minimize, Monitor, Pause, Play, Plug, RefreshCw, SkipForward, Trash2, Wallpaper as Picture, X } from "lucide-react";
import { renderApp } from "../apps";
import { isRtl, useT } from "../os/i18n";
import { useOS } from "../os/store";
import { removeApp } from "../os/forge";
import { checkUpdate } from "../os/update";
import { apiBase as runtimeApiBase, BABELD_API } from "../os/babeld";
import { fetchBabeldUpdate, markNotifiedCheckedAt, readNotifiedCheckedAt, shouldNotifyUpdate } from "../os/hostUpdate";
import { takeScreenshot } from "../os/screenshot";
import pkg from "../../package.json";
import { APP_ICON_IDS, AppIcon } from "./AppIcon";
import { DesktopIcons, Dock, Launcher, StartMenu } from "./DesktopApps";
import { WorkspaceOverview } from "./WorkspaceOverview";
import { WindowSwitcher } from "./WindowSwitcher";
import { ShortcutHelp } from "./ShortcutHelp";
import { switcherStartIndex, switcherWindowIds } from "../os/windowSwitcher";
import { idsInRubber, rubberRect, toggleInSet, type RubberRect } from "../os/desktopSelection";
import { moveNavIndex, workspaceDigitFromCode } from "../os/workspaceCards";
import { MenuBar } from "./MenuBar";
import { Wallpaper } from "./Wallpaper";
import { WindowFrame } from "./WindowFrame";
import "./desktop.css";
import "./themes.css";

function Clock() {
  const [now, setNow] = useState(() => new Date());
  const locale = useOS(s => s.settings.locale);
  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setTimeout(update, 60000 - Date.now() % 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [now]);

  return (
    <time className="desktop-clock" dateTime={now.toISOString()}>
      <span dir="ltr">{now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: useOS.getState().settings.clock24 ? "h23" : "h12" })}</span>
      {now.toLocaleDateString(locale, { day: "numeric", month: "long", weekday: "long" })}
    </time>
  );
}

function toggleMotion() {
  const os = useOS.getState();
  os.patchSettings({ effects: !os.settings.effects });
}

function SceneControls({ immersive, toggleView }: { immersive: boolean; toggleView: () => void }) {
  const playing = useOS(s => s.settings.effects);
  const t = useT();
  const playLabel = t(playing ? "wall.pause" : "wall.play");
  const screenLabel = t(immersive ? "wall.exit" : "wall.expand");
  const next = () => {
    const os = useOS.getState();
    const scenes = Object.keys(LIVE_SCENES);
    os.patchSettings({ wallpaper: scenes[(scenes.indexOf(os.settings.wallpaper) + 1) % scenes.length] });
  };
  return (
    <div className="scene-controls" role="group" aria-label={t("wall.title")} dir="ltr">
      <button title={playLabel} aria-label={playLabel} onClick={toggleMotion}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <button title={t("wall.next")} aria-label={t("wall.next")} onClick={next}>
        <SkipForward fill="currentColor" />
      </button>
      <button title={screenLabel} aria-label={screenLabel} onClick={toggleView}>
        {immersive ? <Minimize /> : <Maximize />}
      </button>
    </div>
  );
}

function ContextMenu({ x, y, close, targetApp, onProps, sortBy, setSortBy, autoArrange, setAutoArrange, refresh, selected, onClearSelection }: {
  x: number; y: number; close: () => void;
  targetApp: { id: string; name: string } | null;
  onProps: (app: { id: string; name: string }) => void;
  sortBy: "default" | "name"; setSortBy: (value: "default" | "name") => void;
  autoArrange: boolean; setAutoArrange: (value: boolean) => void; refresh: () => void;
  selected?: ReadonlySet<string>; onClearSelection?: () => void;
}) {
  const t = useT();
  const [folder, setFolder] = useState(false);
  const [fileForm, setFileForm] = useState(false);
  const [submenu, setSubmenu] = useState<"view" | "sort" | null>(null);
  const fsClipboard = useOS(s => s.fsClipboard);
  const playing = useOS(s => s.settings.effects);
  const showIcons = useOS(s => s.settings.showIcons);
  const extraShortcuts = useOS(s => s.settings.desktopExtraShortcuts);
  const iconSize = useOS(s => s.settings.iconSize ?? "medium");
  const setIconSize = (value: "small" | "medium" | "large") => useOS.getState().patchSettings({ iconSize: value });
  function launch(id: string, props?: Record<string, string>) {
    close();
    useOS.getState().openApp(id, props);
  }
  const submenuToggle = (id: "view" | "sort", label: string, icon: ReactNode) => (
    <button className="menu-option" aria-expanded={submenu === id} onClick={() => setSubmenu(submenu === id ? null : id)}>
      {icon}{label}<small><ChevronRight size={15} /></small>
    </button>
  );
  const sizeRow = (value: "small" | "medium" | "large", label: string, size: string) => (
    <button className="menu-option context-suboption" key={value} aria-pressed={iconSize === value} onClick={() => setIconSize(value)}>
      <span className="context-size-glyph" style={{ fontSize: size }}>▦</span>{label}{iconSize === value && <Check className="context-check" size={15} />}
    </button>
  );

  return (
    <div className="menu-dismiss" onClick={close} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); close(); }}>
      <div className="tray-popup context-popup" style={{ left: x, top: y }} onClick={e => e.stopPropagation()} role="menu">
        {submenuToggle("view", t("desk.view"), <LayoutGrid />)}
        {submenu === "view" && <div className="context-submenu-inline" role="group" aria-label={t("desk.view")}>
          {sizeRow("large", t("desk.large"), "17px")}
          {sizeRow("medium", t("desk.medium"), "14px")}
          {sizeRow("small", t("desk.small"), "11px")}
          <button className="menu-option context-suboption" role="menuitemcheckbox" aria-checked={showIcons}
            onClick={() => useOS.getState().patchSettings({ showIcons: !showIcons })}>
            <Eye size={16} />{t("desk.showIcons")}{showIcons && <Check className="context-check" size={15} />}
          </button>
        </div>}
        {submenuToggle("sort", t("desk.sort"), <ChevronRight />)}
        {submenu === "sort" && <div className="context-submenu-inline" role="group" aria-label={t("desk.sort")}>
          <button className="menu-option context-suboption" role="menuitemcheckbox" aria-checked={autoArrange}
            onClick={() => setAutoArrange(!autoArrange)}>
            <LayoutGrid size={16} />{t("desk.autoArrange")}{autoArrange && <Check className="context-check" size={15} />}
          </button>
          {(["default", "name"] as const).map(value => <button key={value} className="menu-option context-suboption"
            aria-pressed={sortBy === value} onClick={() => setSortBy(value)}>
            {value === "name" ? "A↕Z" : <LayoutGrid size={16} />}{t(value === "name" ? "desk.sortName" : "desk.sortDefault")}
            {sortBy === value && <Check className="context-check" size={15} />}
          </button>)}
        </div>}
        <button className="menu-option" onClick={refresh}><RefreshCw />{t("disk.reload")}</button>
        <hr />
        <button className="menu-option" onClick={() => launch("settings", { tab: "gorunum" })}><Picture />{t("m.wall")}</button>
        {folder ? (
          <form className="popup-search" onSubmit={e => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name")).trim();
            const path = "/home/babel";
            if (name && name !== "." && name !== ".." && !name.includes("/") && useOS.getState().makeDir(`${path}/${name}`)) launch("files", { path });
          }}>
            <input name="name" required autoFocus placeholder={t("m.folder")} pattern="[^/]+" />
            <button aria-label={t("m.folder")}><ArrowRight size={17} /></button>
          </form>
        ) : <button className="menu-option" onClick={() => setFolder(true)}><FolderPlus />{t("m.folder")}</button>}
        {fileForm ? (
          <form className="popup-search" onSubmit={e => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name")).trim();
            const path = "/home/babel";
            if (name && name !== "." && name !== ".." && !name.includes("/") && useOS.getState().writePath(`${path}/${name}`, "")) launch("files", { path });
          }}>
            <input name="name" required autoFocus placeholder={t("ctx.newFile")} pattern="[^/]+" />
            <button aria-label={t("ctx.newFile")}><ArrowRight size={17} /></button>
          </form>
        ) : <button className="menu-option" onClick={() => setFileForm(true)}><FilePlus />{t("ctx.newFile")}</button>}
        {fsClipboard && (
          <button className="menu-option" onClick={() => {
            const pasted = useOS.getState().pasteInto("/home/babel");
            close();
            if (pasted) useOS.getState().notify(t("files.copied", { n: fsClipboard.paths.length }), "", "📋", "ok");
          }}><ClipboardPaste />{t("files.paste")}</button>
        )}
        <button className="menu-option" onClick={() => launch("control", { tab: "ekran" })}><Monitor />{t("desk.display")}</button>
        <button className="menu-option" onClick={() => launch("settings", { tab: "gorunum" })}><Picture />{t("desk.personalize")}</button>
        <button className="menu-option" onClick={() => launch("extensions")}><Plug />{t("desk.extensions")}</button>
        <hr />
        {([['assistant', 'm.ask'], ['terminal', 'm.term'], ['forge', 'm.forge']] as const).map(([id, label]) => (
          <button className="menu-option" key={id} onClick={() => launch(id)}><AppIcon id={id} />{t(label)}</button>
        ))}
        <button className="menu-option" onClick={() => { toggleMotion(); close(); }}>
          {playing ? <Pause /> : <Play />}{t(playing ? "wall.pause" : "wall.play")}
        </button>
        {targetApp && <>
          <hr />
          <button className="menu-option" onClick={() => {
            close();
            if (targetApp.id === "computer") useOS.getState().openApp("files", { path: "/" });
            else useOS.getState().openApp(targetApp.id);
          }}><AppIcon id={targetApp.id} />{t("ctx.open")}</button>
          <button className="menu-option" data-menu-props onClick={() => { onProps(targetApp); close(); }}>{t("m.props")}</button>
          {(extraShortcuts ?? []).includes(targetApp.id) && (
            <button className="menu-option" data-remove-shortcut onClick={() => {
              close();
              const os = useOS.getState();
              os.patchSettings({ desktopExtraShortcuts: (os.settings.desktopExtraShortcuts ?? []).filter(id => id !== targetApp.id) });
            }}><Trash2 />{t("desk.removeShortcut")}</button>
          )}
          {selected && selected.size > 1 && selected.has(targetApp.id) && (() => {
            const removable = [...selected].filter(id => (extraShortcuts ?? []).includes(id));
            return removable.length > 1 ? (
              <button className="menu-option" data-remove-many onClick={() => {
                close();
                const os = useOS.getState();
                os.patchSettings({ desktopExtraShortcuts: (os.settings.desktopExtraShortcuts ?? []).filter(id => !selected.has(id)) });
                onClearSelection?.();
              }}><Trash2 />{t("desk.removeMany", { n: removable.length })}</button>
            ) : null;
          })()}
          {targetApp.id.startsWith("custom:") && (
            <button className="menu-option" onClick={() => {
              if (!window.confirm(t("ctx.uninstallConfirm", { name: targetApp.name }))) return;
              close();
              void removeApp(targetApp.id.slice(7));
            }}><Trash2 />{t("ctx.uninstall")}</button>
          )}
        </>}
      </div>
    </div>
  );
}

function Notices() {
  const notifications = useOS(s => s.notifications);
  return (
    <div className="notice-stack" aria-live="polite">
      {notifications.map(n => (
        <button key={n.id} onClick={() => useOS.getState().dismissNotice(n.id)} className="desktop-notice" data-tone={n.tone}>
          <AppIcon id="babel" />
          <span className="min-w-0 flex-1 break-words">
            <b className="font-semibold">{n.title}</b>
            {n.body && <span className="mt-1 line-clamp-2 text-xs text-white/70">{n.body}</span>}
          </span>
          <X size={15} />
        </button>
      ))}
    </div>
  );
}

/** Otomatik güncelleme kontrolü — oturumda bir kez, masaüstü açıldıktan sonra. */
let updateNoticeDone = false;

export function Desktop() {
  const t = useT();
  const notify = useOS(s => s.notify);
  const windows = useOS(s => s.windows);
  const activeWorkspace = useOS(s => s.activeWorkspace);
  const settings = useOS(s => s.settings);
  const diskConflict = useOS(s => s.diskConflict);
  const diskStatus = useOS(s => s.diskStatus);
  const damagedDiskRaw = useOS(s => s.damagedDiskRaw);
  const launcher = useOS(s => s.launcher);
  const spotlight = useOS(s => s.spotlight);
  const startMenu = useOS(s => s.startMenu);
  const [immersive, setImmersive] = useState(false);
  const [overview, setOverview] = useState(false);
  /* Alt+Tab hızlı geçişi: açıkken seçili pencere kimliği, kapalıyken null. */
  const [switchId, setSwitchId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [shortcutHelp, setShortcutHelp] = useState(false);
  /* Masaüstü simge çoklu seçimi (rubber-band + Ctrl/Cmd+tık). */
  const [deskSel, setDeskSel] = useState<ReadonlySet<string>>(() => new Set());
  const [rubber, setRubber] = useState<RubberRect | null>(null);
  const [desktopSort, setDesktopSort] = useState<"default" | "name">(() => settings.desktopSort ?? "default");
  const [autoArrange, setAutoArrange] = useState(() => settings.autoArrangeIcons ?? true);
  const [desktopRefresh, setDesktopRefresh] = useState(0);
  const [menuTargetApp, setMenuTargetApp] = useState<{ id: string; name: string } | null>(null);
  const [appProps, setAppProps] = useState<{ id: string; name: string } | null>(null);
  const active = windows.filter(w => !w.minimized && (w.workspace ?? 1) === activeWorkspace).sort((a, b) => b.z - a.z)[0];

  const toggleView = () => {
    if (immersive) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      setImmersive(false);
    } else {
      // Embedded previews may not grant fullscreen. Still show just the scene.
      setImmersive(true);
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  /* Hızlı geçiş seçimini uygula: pencerenin masaüstüne geç + odakla
     (focusWindow küçültülmüş pencereyi de geri yükler). */
  const activateSwitcherWindow = (id: string) => {
    const os = useOS.getState();
    const w = os.windows.find((x) => x.id === id);
    setSwitchId(null);
    if (!w) return;
    os.setActiveWorkspace(w.workspace ?? 1);
    os.focusWindow(id);
  };

  useEffect(() => {
    const exit = () => { if (!document.fullscreenElement) setImmersive(false); };
    const onKey = (e: KeyboardEvent) => {
      const os = useOS.getState();
      if (e.key === "Escape") {
        /* Hızlı geçiş açıkken Escape geçişi iptal eder (pencere değişmez). */
        if (switchId) { e.preventDefault(); setSwitchId(null); return; }
        if (immersive && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        setImmersive(false);
        setMenu(null);
        setShortcutHelp(false);
        useOS.setState({ launcher: false, spotlight: false });
      }
      /* Hızlı geçiş açıkken Tab/ok tuşları seçimi gezdirir, Enter anında
         geçer; diğer kısayollar bastırılır (Super+Tab dahil). */
      if (switchId) {
        const ids = switcherWindowIds(os.windows);
        const cycle = (dir: number) => {
          const next = moveNavIndex(ids.indexOf(switchId), ids.length, dir);
          if (next >= 0) setSwitchId(ids[next]);
        };
        if (e.key === "Tab" && !e.metaKey) { e.preventDefault(); cycle(e.shiftKey ? -1 : 1); }
        else if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); cycle(1); }
        else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); cycle(-1); }
        else if (e.key === "Enter") { e.preventDefault(); activateSwitcherWindow(switchId); }
        return;
      }
      if (e.metaKey && e.key === "Tab") {
        e.preventDefault();
        setOverview((o) => !o);
        return;
      }
      if (overview) return;
      if (e.code === "Space" && e.target === document.body && !os.launcher && !os.spotlight) {
        e.preventDefault();
        if (!e.repeat) toggleMotion();
      }
      if (e.ctrlKey && e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        const max = Math.max(1, os.settings.workspaces || 1);
        const dir = e.key === "ArrowRight" ? 1 : -1;
        if (e.shiftKey) {
          const top = os.windows
            .filter((w) => (w.workspace ?? 1) === os.activeWorkspace && !w.minimized)
            .sort((a, b) => b.z - a.z)[0];
          if (top) os.moveToWorkspace(top.id, Math.min(max, Math.max(1, (top.workspace ?? 1) + dir)));
        } else {
          os.setActiveWorkspace(os.activeWorkspace + dir);
        }
        return;
      }
      if (immersive) return;
      /* Alt+Tab: hızlı geçişi aç; ilk seçim bir önceki pencere olur,
         Alt bırakılınca geçiş tamamlanır (keyup işleyicisi). */
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === "Tab") {
        const ids = switcherWindowIds(os.windows);
        e.preventDefault();
        const start = switcherStartIndex(ids.length, e.shiftKey ? -1 : 1);
        if (start >= 0) setSwitchId(ids[start]);
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing = !!target?.closest("input, textarea, select, [contenteditable=true]");
      /* Super+/: kısayol yardımcısı panelini aç/kapat. */
      if (e.metaKey && e.code === "Slash" && !typing) {
        e.preventDefault();
        setShortcutHelp((v) => !v);
        return;
      }
      /* Super+D: masaüstünü göster (aç/kapat). */
      if (e.metaKey && e.code === "KeyD" && !e.ctrlKey && !e.altKey && !e.repeat) {
        e.preventDefault();
        os.toggleShowDesktop();
        return;
      }
      /* Super+rakam: doğrudan masaüstü seçimi (alan sayısını aşamaz);
         Super+Shift+rakam etkin alandaki en üst pencereyi taşır. */
      const wsDigit = workspaceDigitFromCode(e.code);
      if (wsDigit !== null && e.metaKey && !e.ctrlKey && !e.altKey) {
        const maxWs = Math.max(1, os.settings.workspaces || 1);
        if (wsDigit <= maxWs) {
          e.preventDefault();
          if (e.shiftKey) {
            const top = os.windows
              .filter((w) => (w.workspace ?? 1) === os.activeWorkspace && !w.minimized)
              .sort((a, b) => b.z - a.z)[0];
            if (top && wsDigit !== os.activeWorkspace) os.moveToWorkspace(top.id, wsDigit);
          } else {
            os.setActiveWorkspace(wsDigit);
          }
        }
        return;
      }
      if (e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !typing && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        const win = os.windows.filter(w => (w.workspace ?? 1) === os.activeWorkspace && !w.minimized).sort((a, b) => b.z - a.z)[0];
        if (win) {
          e.preventDefault();
          const desktop = document.querySelector<HTMLElement>(".desktop");
          const dock = desktop?.querySelector<HTMLElement>(".dock");
          const width = desktop?.clientWidth ?? window.innerWidth;
          const top = Number.parseFloat(desktop ? getComputedStyle(desktop).getPropertyValue("--bar-h") : "48") || 48;
          const dockTop = dock && desktop ? dock.getBoundingClientRect().top - desktop.getBoundingClientRect().top : window.innerHeight - 70;
          const height = Math.max(260, Math.floor(dockTop - top - 18));
          const half = Math.floor((width - 20) / 2);
          if (e.key === "ArrowUp") {
            if (!win.maximized) useOS.setState(state => ({ windows: state.windows.map(w => w.id === win.id ? { ...w, maximized: true } : w) }));
          } else if (e.key === "ArrowDown") {
            if (win.maximized) useOS.setState(state => ({ windows: state.windows.map(w => w.id === win.id ? { ...w, maximized: false } : w) }));
          } else {
            useOS.setState(state => ({ windows: state.windows.map(w => w.id === win.id ? { ...w, maximized: false, x: e.key === "ArrowLeft" ? 6 : half + 14, y: top + 8, w: half, h: height } : w) }));
          }
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenu(null);
        useOS.setState({ spotlight: !os.spotlight, launcher: false });
      }
      if (e.ctrlKey && e.altKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        setMenu(null);
        useOS.setState({ spotlight: false, launcher: false });
        os.openApp("terminal");
      }
    };
    /* Alt bırakılınca seçim uygulanır; pencere odağı giderse iptal. */
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Alt" && switchId) activateSwitcherWindow(switchId);
    };
    const onBlur = () => setSwitchId(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", exit);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", exit);
    };
  }, [immersive, overview, switchId]);

  // Çalışma alanı geçiş animasyonu (masaüstü içeriği hafifçe kayarak girer).
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".desktop-windows");
    if (!el) return;
    el.classList.remove("ws-anim");
    void el.offsetWidth;
    el.classList.add("ws-anim");
  }, [activeWorkspace]);

  // Erişilebilirlik ölçeği (Büyük metin — Denetim Masası → Erişilebilirlik).
  useEffect(() => {
    document.documentElement.style.zoom = String(settings.uiScale || 1);
  }, [settings.uiScale]);

  // Duvar kağıdı slayt gösterisi: seçili aralıkla sıradaki duvar kağıdına geçer.
  useEffect(() => {
    const rotateMin = settings.wallpaperRotateMin || 0;
    if (!rotateMin) return;
    const ids = Object.keys(WALLPAPERS);
    const timer = window.setInterval(() => {
      const os = useOS.getState();
      const next = nextWallpaper(ids, os.settings.wallpaper);
      if (next) os.patchSettings({ wallpaper: next });
    }, rotateMin * 60000);
    return () => window.clearInterval(timer);
  }, [settings.wallpaperRotateMin]);

  // Tema: dark/light/system — document'e data-theme + sistem tercihi dinleyicisi.
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const mode = useOS.getState().settings.theme;
      const resolved = mode === "system" ? (media.matches ? "light" : "dark") : mode;
      root.dataset.theme = resolved;
    };
    apply();
    media.addEventListener("change", apply);
    const unsub = useOS.subscribe(apply);
    return () => {
      media.removeEventListener("change", apply);
      unsub();
    };
  }, []);

  // OS geneli pano: input dışında Ctrl+C/X seçimi sysClipboard'a + tarayıcı
  // panosuna yazar; Ctrl+V tarayıcı davranışıyla kalır (hedef input'ta).
  useEffect(() => {
    const onCopyCut = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k !== "c" && k !== "x") return;
      if (e.defaultPrevented) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const sel = window.getSelection()?.toString();
      if (!sel) return;
      e.preventDefault();
      useOS.getState().setSysClipboard(sel);
      void navigator.clipboard?.writeText(sel).catch(() => { /* izin yok — iç pano yeterli */ });
      if (k === "x") {
        const s = window.getSelection();
        if (s && s.rangeCount) s.deleteFromDocument();
      }
    };
    window.addEventListener("keydown", onCopyCut);
    return () => window.removeEventListener("keydown", onCopyCut);
  }, []);

  // Ekran görüntüsü: PrintScreen ya da Ctrl+Shift+S (tarayıcı onayıyla).
  useEffect(() => {
    const onShot = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "PrintScreen" || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "s")) {
        e.preventDefault();
        void takeScreenshot();
      }
    };
    window.addEventListener("keydown", onShot);
    return () => window.removeEventListener("keydown", onShot);
  }, []);

  useEffect(() => {
    if (updateNoticeDone) return;
    updateNoticeDone = true;
    const timer = window.setTimeout(() => {
      void checkUpdate(pkg.version).then((info) => {
        if (info) notify(t("set.update.notifyT"), t("set.update.notifyB", { version: info.version }), "🔔", "info");
      });
    }, 8000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Ana bilgisayar paket bildirimi: zamanlanmış denetim yeni sonuç
     ürettiyse ve bekleyen paket varsa denetim başına bir kez bildirir.
     Yalnız yerel kabukta (babeld) çalışır; web demosunda sessizdir. */
  useEffect(() => {
    if (runtimeApiBase() !== BABELD_API) return;
    let cancelled = false;
    const poll = async () => {
      const report = await fetchBabeldUpdate();
      if (cancelled || !report.available || report.checkedAt == null) return;
      const seen = readNotifiedCheckedAt();
      if (shouldNotifyUpdate(report, seen)) {
        markNotifiedCheckedAt(report.checkedAt);
        notify(t("update.hostNotifyT"), t("update.hostNotifyB", { n: report.upgradable ?? 0 }), "⬆️", "info");
      } else if (report.checkedAt > seen) {
        markNotifiedCheckedAt(report.checkedAt);
      }
    };
    const initial = window.setTimeout(() => void poll(), 4000);
    const interval = window.setInterval(() => void poll(), 10 * 60 * 1000);
    const onFocus = () => void poll();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearTimeout(initial);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className={`desktop ${immersive ? "immersive" : ""} ${active ? "has-windows" : ""}`} dir={isRtl(settings.locale) ? "rtl" : "ltr"}
      style={{ "--accent": settings.accent } as CSSProperties}
      onPointerDown={e => {
        // Boş masaüstü alanında sürükleme = rubber-band çoklu seçim; düz tıklama seçimi temizler.
        if (immersive || launcher || spotlight || startMenu || overview || e.button !== 0) return;
        const el = e.target as Element;
        if (el.closest(".os-window, .system-bar, .dock, .desktop-shortcut, .menu-dismiss, .tray-popup, .scene-controls, button, a, input, textarea, select, [contenteditable]")) return;
        const sx = e.clientX, sy = e.clientY;
        let moved = false;
        const items = () => [...document.querySelectorAll<HTMLElement>(".desktop-shortcut")].map((n) => {
          const r = n.getBoundingClientRect();
          return { id: n.dataset.app ?? "", rect: { x: r.x, y: r.y, w: r.width, h: r.height } };
        }).filter(it => it.id);
        const move = (ev: PointerEvent) => {
          if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) <= 4) return;
          moved = true;
          const rect = rubberRect(sx, sy, ev.clientX, ev.clientY);
          setRubber(rect);
          setDeskSel(new Set(idsInRubber(items(), rect)));
        };
        const up = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          setRubber(null);
          if (!moved) setDeskSel(new Set());
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
      onContextMenu={e => {
        if (immersive || launcher || spotlight || startMenu || (e.target as Element).closest(".os-window, .system-bar, .dock, .scene-controls")) return;
        e.preventDefault();
        const shortcut = (e.target as Element).closest(".desktop-shortcut") as HTMLElement | null;
        setMenuTargetApp(shortcut ? { id: shortcut.dataset.app ?? "", name: shortcut.title } : null);
        setMenu({ x: Math.max(8, Math.min(e.clientX, window.innerWidth - 278)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 530)) });
      }}>
      <Wallpaper />
      <div className="desktop-ui" inert={immersive}>
        <div className="desktop-background" inert={launcher || spotlight || startMenu || overview}>
        <MenuBar />
        {!diskConflict && diskStatus !== "ready" && <div className="disk-conflict" role="alert">
          <span><strong>{diskStatus === "damaged" ? t("disk.damaged.t") : t("disk.unavailable.t")}</strong> {diskStatus === "damaged" ? t("disk.damaged.b") : t("disk.unavailable.b")}</span>
          {damagedDiskRaw !== null && <button type="button" onClick={() => {
            const url = URL.createObjectURL(new Blob([damagedDiskRaw], { type: "application/json" }));
            const a = document.createElement("a"); a.href = url; a.download = "babel-disk-ham-veri.json"; a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          }}>{t("disk.raw")}</button>}
        </div>}
        {diskConflict && <div className="disk-conflict" role="alert">
          <span><strong>{t("disk.conflict.t")}</strong> {t("disk.conflict.b")}</span>
          <button type="button" onClick={() => {
            if (window.confirm(t("disk.confirm"))) window.location.reload();
          }}>{t("disk.reload")}</button>
        </div>}
        {settings.brightness < 1 && (
          <div data-bright-overlay aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[9999] bg-black"
            style={{ opacity: 1 - settings.brightness }} />
        )}
        {settings.showClock && <Clock />}
        {settings.showIcons && <DesktopIcons key={desktopRefresh} sortBy={desktopSort} autoArrange={autoArrange} selected={deskSel}
          onToggleSelect={(id) => setDeskSel(prev => toggleInSet(prev, id))}
          onActivate={() => setDeskSel(prev => prev.size ? new Set() : prev)} />}
        {rubber && <div className="desktop-rubber" data-desktop-rubber style={{ left: rubber.left, top: rubber.top, width: rubber.right - rubber.left, height: rubber.bottom - rubber.top }} />}
        {shortcutHelp && <ShortcutHelp onClose={() => setShortcutHelp(false)} />}
        <div className="desktop-windows">
          {windows.map(w => (
            <WindowFrame key={w.id} win={w} active={active?.id === w.id} hidden={(w.workspace ?? 1) !== activeWorkspace}>{renderApp(w)}</WindowFrame>
          ))}
        </div>
        <Dock active={active?.id} overviewOpen={overview} onToggleOverview={() => setOverview((o) => !o)} />
        {menu && <ContextMenu {...menu} targetApp={menuTargetApp} onProps={setAppProps} sortBy={desktopSort}
          setSortBy={value => { setDesktopSort(value); useOS.getState().patchSettings({ desktopSort: value }); }}
          autoArrange={autoArrange} setAutoArrange={value => { setAutoArrange(value); useOS.getState().patchSettings({ autoArrangeIcons: value }); }}
          refresh={() => setDesktopRefresh(value => value + 1)} close={() => setMenu(null)} selected={deskSel} onClearSelection={() => setDeskSel(new Set())} />}
        {appProps && (() => {
          const meta = appMeta(appProps.id);
          const defaultShortcutName = appProps.id === "computer" ? t("files.nav.computer") : appProps.id.startsWith("custom:") ? appProps.name : t(`app.${appProps.id}`);
          return (
            <div className="menu-dismiss" onClick={() => setAppProps(null)} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setAppProps(null); }}>
              <div className="tray-popup context-popup" style={{ left: "50%", top: "45%", transform: "translate(-50%, -50%)" }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("m.props")} data-app-props>
                <div className="flex items-center gap-3 px-3 pt-1 pb-2">
                  <AppIcon id={appProps.id} className="h-9 w-9" />
                  <div>
                    <div className="text-[13px] font-semibold">{appProps.name}</div>
                    <div className="text-[11px] text-white/50">{meta.category}</div>
                  </div>
                </div>
                <label className="mx-3 mb-3 block text-[11px] text-white/55">
                  <span className="mb-1 block">{t("m.renameShortcut")}</span>
                  <input aria-label={t("m.renameShortcut")} value={settings.desktopShortcutNames?.[appProps.id] ?? ""} placeholder={defaultShortcutName}
                    maxLength={40} onChange={e => {
                      const value = e.target.value;
                      const names = { ...(settings.desktopShortcutNames ?? {}) };
                      if (!value.trim()) delete names[appProps.id]; else names[appProps.id] = value;
                      useOS.getState().patchSettings({ desktopShortcutNames: names });
                      setAppProps({ ...appProps, name: value.trim() || defaultShortcutName });
                    }} className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-2 text-xs text-white" />
                </label>
                <dl className="space-y-1 px-3 pb-2 text-[11.5px]">
                  <div className="flex gap-2"><dt className="w-20 shrink-0 text-white/45">{t("m.propsId")}</dt><dd className="font-mono text-white/85">{appProps.id}</dd></div>
                  <div className="flex gap-2"><dt className="w-20 shrink-0 text-white/45">{t("m.propsDesc")}</dt><dd className="text-white/85">{meta.desc}</dd></div>
                </dl>
                <label className="mx-3 mb-3 block text-[11px] text-white/55">
                  <span className="mb-1 block">{t("m.icon")}</span>
                  <select aria-label={t("m.icon")} value={settings.appIconOverrides?.[appProps.id] ?? appProps.id}
                    onChange={e => {
                      const overrides = { ...(settings.appIconOverrides ?? {}) };
                      if (e.target.value === appProps.id) delete overrides[appProps.id]; else overrides[appProps.id] = e.target.value;
                      useOS.getState().patchSettings({ appIconOverrides: overrides });
                    }} className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-2 text-xs text-white">
                    <option value={appProps.id}>{t("m.iconDefault")}</option>
                    {APP_ICON_IDS.filter(iconId => iconId !== appProps.id).map(iconId => <option key={iconId} value={iconId}>{iconId}</option>)}
                  </select>
                </label>
                <div className="flex justify-between gap-2 px-3 pb-1">
                  <button className="menu-option text-rose-300 hover:text-rose-200" onClick={() => {
                    const hidden = new Set(settings.hiddenDesktopShortcuts ?? []);
                    hidden.add(appProps.id);
                    useOS.getState().patchSettings({ hiddenDesktopShortcuts: [...hidden] });
                    setAppProps(null);
                  }}>{t("m.removeShortcut")}</button>
                  <button className="menu-option" onClick={() => setAppProps(null)}>{t("m.propsClose")}</button>
                </div>
              </div>
            </div>
          );
        })()}
        <Notices />
        </div>
        {overview && <WorkspaceOverview onClose={() => setOverview(false)} />}
        {switchId && <WindowSwitcher selectedId={switchId} onPick={(id) => activateSwitcherWindow(id)} />}
        {(launcher || spotlight) && <Launcher quick={spotlight} />}
        {startMenu && <StartMenu />}
      </div>
      <div className="desktop-background" inert={launcher || spotlight || startMenu}><SceneControls immersive={immersive} toggleView={toggleView} /></div>
    </main>
  );
}