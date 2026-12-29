import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowUpRight, LayoutGrid, LockKeyhole, Monitor, Power, RotateCw, Search, X } from "lucide-react";
import { APPS } from "../os/appmeta";
import { useCustom } from "../os/custom";
import { removeApp } from "../os/forge";
import { useT } from "../os/i18n";
import { hostSearchEntries, searchHostFiles } from "../os/hostSearch";
import { buildFileEntries, fileOpenPath, hostOpenDir, searchEntries, type SearchEntry } from "../os/searchIndex";
import { useOS } from "../os/store";
import { AppIcon } from "./AppIcon";
import { prepareWindowClone, thumbnailScale } from "./windowThumbnail";
import { MAX_RECENT_APPS } from "../os/recentApps";
import { movePinnedApp, resolvePinnedApps, resolveStartPinned, togglePinnedApp, toggleStartPin } from "../os/startPins";
import { aggregateRecentItems, jumpListFor } from "../os/jumpLists";
import { workspaceDisplayName } from "../os/workspaceCards";
import { nearestIconInDirection, type IconDirection } from "../os/desktopSelection";
import type { WindowState } from "../os/types";

export const DESKTOP_SHORTCUTS = ["computer", "files", "assistant", "terminal", "forge", "store", "control"] as const;
const EMPTY_SHORTCUT_NAMES: Record<string, string> = {};
const NO_HIDDEN_SHORTCUTS: string[] = [];
const NO_EXTRA_SHORTCUTS: string[] = [];
const NO_ICON_ORDER: string[] = [];
const utilities = ["monitor", "settings"];

export function DesktopIcons({ sortBy = "default", autoArrange = true, selected, onToggleSelect, onActivate }: {
  sortBy?: "default" | "name"; autoArrange?: boolean;
  selected?: ReadonlySet<string>;
  onToggleSelect?: (id: string) => void;
  onActivate?: () => void;
}) {
  const t = useT();
  const open = useOS(s => s.openApp);
  const iconSize = useOS(s => s.settings.iconSize) ?? "medium";
  const shortcutNames = useOS(s => s.settings.desktopShortcutNames ?? EMPTY_SHORTCUT_NAMES);
  const hiddenShortcuts = useOS(s => s.settings.hiddenDesktopShortcuts ?? NO_HIDDEN_SHORTCUTS);
  const extraShortcuts = useOS(s => s.settings.desktopExtraShortcuts ?? NO_EXTRA_SHORTCUTS);
  const iconOrder = useOS(s => s.settings.desktopIconOrder ?? NO_ICON_ORDER);
  const effects = useOS(s => s.settings.effects);
  const custom = useCustom(s => s.apps);
  // Kurulu paketler kısayolu kapatmadıkça masaüstünde kalır (Windows masaüstü gibi).
  const installed = custom.filter(app => app.shortcut !== false);
  const apps: { id: string; name: string }[] = [
    ...DESKTOP_SHORTCUTS.map(id => ({ id, name: id === "computer" ? t("files.nav.computer") : t(`app.${id}`) })),
    ...installed.slice(0, 6).map(app => ({ id: `custom:${app.id}`, name: app.name })),
  ];
  // Çekirdek'ten masaüstüne sürüklenen ek simgeler (var olanlar atlanır).
  for (const id of extraShortcuts) {
    if (apps.some(a => a.id === id)) continue;
    if (id.startsWith("custom:")) {
      const found = custom.find(a => `custom:${a.id}` === id);
      if (found) apps.push({ id, name: found.name });
    } else {
      apps.push({ id, name: id === "computer" ? t("files.nav.computer") : t(`app.${id}`) });
    }
  }
  const hidden = installed.length - Math.min(installed.length, 6);
  const visibleApps = apps.filter(app => !hiddenShortcuts.includes(app.id));
  const orderedApps = autoArrange
    ? sortBy === "name" ? [...visibleApps].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })) : visibleApps
    : [...visibleApps].sort((a, b) => {
      const ai = iconOrder.indexOf(a.id), bi = iconOrder.indexOf(b.id);
      return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
    });
  const reorderShortcut = (source: string, target: string) => {
    if (!source || source === target || !visibleApps.some(app => app.id === source)) return;
    const allIds = [...apps.map(app => app.id)];
    const current = [...iconOrder.filter(id => allIds.includes(id)), ...allIds.filter(id => !iconOrder.includes(id))];
    const from = current.indexOf(source), to = current.indexOf(target);
    if (from < 0 || to < 0) return;
    current.splice(to, 0, current.splice(from, 1)[0]);
    useOS.getState().patchSettings({ desktopIconOrder: current });
  };
  return (
    <nav className="desktop-icons" data-iconsize={iconSize} data-effects={effects ? "on" : "off"} data-sort={sortBy} data-auto-arrange={autoArrange ? "on" : "off"}>
      {orderedApps.map(app => {
        const label = shortcutNames[app.id]?.trim() || app.name;
        return <button key={app.id} className="desktop-shortcut" title={label} data-app={app.id} draggable={!autoArrange}
          data-selected={selected?.has(app.id) ? "true" : undefined} aria-pressed={selected?.has(app.id) ?? false}
          onDragStart={e => { if (!autoArrange) { e.dataTransfer.setData("application/x-babelos-shortcut", app.id); e.dataTransfer.effectAllowed = "move"; } }}
          onDragOver={e => { if (e.dataTransfer.types.includes("application/x-babelos-shortcut")) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } }}
          onDrop={e => { const source = e.dataTransfer.getData("application/x-babelos-shortcut"); if (source) { e.preventDefault(); e.stopPropagation(); reorderShortcut(source, app.id); } }}
          onClick={e => {
            // Ctrl/Cmd+tık çoklu seçimi değiştirir; sıradan tık eskisi gibi açar.
            if ((e.metaKey || e.ctrlKey) && onToggleSelect) { e.preventDefault(); onToggleSelect(app.id); return; }
            onActivate?.();
            if (app.id === "computer") open("files", { path: "/" }); else open(app.id);
          }}
          onKeyDown={e => {
            // Ok tuşları geometrik komşuya odak taşır; Home/End ilk/son simge.
            const nodes = [...(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(".desktop-shortcut") ?? [])];
            if (e.key === "Home" || e.key === "End") {
              e.preventDefault();
              (e.key === "Home" ? nodes[0] : nodes[nodes.length - 1])?.focus();
              return;
            }
            const dirs: Record<string, IconDirection> = { ArrowDown: "down", ArrowUp: "up", ArrowLeft: "left", ArrowRight: "right" };
            const dir = dirs[e.key];
            if (!dir) return;
            e.preventDefault();
            const items = nodes.map(n => { const r = n.getBoundingClientRect(); return { id: n.dataset.app ?? "", cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; }).filter(it => it.id);
            const nextId = nearestIconInDirection(items, app.id, dir);
            if (nextId) nodes.find(n => n.dataset.app === nextId)?.focus();
          }}>
          <AppIcon id={app.id} />
          <span className="shortcut-text">{label}</span>
        </button>;
      })}
      {hidden > 0 && (
        <button className="desktop-shortcut" title={t("desk.more", { count: hidden })}
          onClick={() => useOS.setState({ launcher: true })}>
          <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-[13px]">⋯</span>
          <span className="shortcut-text">{t("desk.apps", { count: hidden })}</span>
        </button>
      )}
    </nav>
  );
}

/** Dock önizleme satırındaki canlı pencere küçük resmi (DOM klonu). */
const DOCK_THUMB_W = 96;
function DockWindowThumb({ win }: { win: WindowState }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { id, title, w: ww, h: wh, minimized } = win;
  useEffect(() => {
    const host = ref.current;
    if (!host || minimized) return;
    const src = document.querySelector<HTMLElement>(`[data-window-id="${CSS.escape(id)}"]`);
    if (!src) return;
    const naturalW = src.clientWidth || ww;
    const naturalH = src.clientHeight || wh;
    const scale = thumbnailScale(DOCK_THUMB_W, naturalW);
    if (!(scale > 0)) return;
    const clone = prepareWindowClone(src, title);
    clone.dataset.thumbFor = id;
    const wrap = document.createElement("div");
    wrap.className = "ws-thumb-scale";
    wrap.style.width = `${naturalW}px`;
    wrap.style.height = `${naturalH}px`;
    wrap.style.transform = `scale(${scale})`;
    wrap.appendChild(clone);
    host.replaceChildren(wrap);
    return () => { host.replaceChildren(); };
  }, [id, title, ww, wh, minimized]);
  if (minimized) return null;
  return <span className="dock-preview-thumb" style={{ aspectRatio: `${ww} / ${wh}` }} aria-hidden="true" inert ref={ref} />;
}

export function Dock({ active, overviewOpen, onToggleOverview }: { active?: string; overviewOpen?: boolean; onToggleOverview?: () => void }) {
  const t = useT();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [dockMenu, setDockMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);
  const windows = useOS(s => s.windows);
  const activeWorkspace = useOS(s => s.activeWorkspace);
  const workspaces = useOS(s => s.settings.workspaces);
  const workspaceNames = useOS(s => s.settings.workspaceNames);
  const startMenu = useOS(s => s.startMenu);
  const dockAlignment = useOS(s => s.settings.dockAlignment ?? "center");
  const dockAutoHide = useOS(s => s.settings.dockAutoHide ?? false);
  const dockPinnedSetting = useOS(s => s.settings.dockPinnedApps);
  const fs = useOS(s => s.fs);
  const favoriteFolders = useOS(s => s.settings.favoriteFolders);
  const recentFiles = useOS(s => s.settings.recentFiles);
  const custom = useCustom(s => s.apps);
  const installed = custom.map(a => `custom:${a.id}`);
  const dockPins = resolvePinnedApps(dockPinnedSetting, [...APPS.map(a => a.id), ...installed]);
  const running = [...new Set(windows.map(w => w.appId))];
  const extra = running.filter(id => !dockPins.includes(id) && !utilities.includes(id));
  for (const id of installed.slice(-3)) {
    if (!extra.includes(id)) extra.push(id);
  }

  /* Önizleme satırına tıklamak pencereye geçirir (dock düğmesinin
     kendi tıklama davranışına karışmaz). */
  const activatePreviewWindow = (w: WindowState) => {
    const os = useOS.getState();
    setPreviewId(null);
    os.setActiveWorkspace(w.workspace ?? 1);
    os.focusWindow(w.id);
  };

  function icon(id: string) {
    const name = id.startsWith("custom:") ? custom.find(a => `custom:${a.id}` === id)?.name : t(`app.${id}`);
    const win = windows.filter(w => w.appId === id).sort((a, b) => b.z - a.z)[0];
    const activate = () => {
      setPreviewId(null);
      const os = useOS.getState();
      if (!win) os.openApp(id);
      else if (win.id === active) os.minimizeWindow(win.id);
      else os.focusWindow(win.id);
    };
    const openWins = windows.filter((w) => w.appId === id);
    return (
      <button key={id} className={`dock-button${dropId === id ? " is-drop-target" : ""}`} data-app={id} data-running={!!win}
        data-active={win && win.id === active} aria-label={name} onClick={activate}
        draggable={dockPins.includes(id)}
        onDragStart={e => { e.dataTransfer.setData("application/x-babelos-dock-pin", id); e.dataTransfer.effectAllowed = "move"; }}
        onDragOver={e => { if (e.dataTransfer.types.includes("application/x-babelos-dock-pin")) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDropId(id); } }}
        onDragLeave={() => setDropId(cur => (cur === id ? null : cur))}
        onDrop={e => {
          e.preventDefault();
          const source = e.dataTransfer.getData("application/x-babelos-dock-pin");
          setDropId(null);
          if (source && source !== id) useOS.getState().patchSettings({ dockPinnedApps: movePinnedApp(dockPins, source, id) });
        }}
        onDragEnd={() => setDropId(null)}
        onContextMenu={e => {
          e.preventDefault(); e.stopPropagation();
          setDockMenu({ id, x: Math.max(8, Math.min(e.clientX, window.innerWidth - 248)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 460)) });
        }}
        onMouseEnter={() => setPreviewId(id)} onMouseLeave={() => setPreviewId((p) => (p === id ? null : p))}
        onFocus={() => setPreviewId(id)} onBlur={() => setPreviewId((p) => (p === id ? null : p))}>
        <AppIcon id={id} />
        <span className="dock-tip">{name}</span>
        {previewId === id && openWins.length > 0 && (
          <div className="dock-preview" role="tooltip" data-dock-preview>
            <div className="dock-preview-head">
              <AppIcon id={id} className="dock-preview-icon" />
              <span className="dock-preview-title">{name}</span>
            </div>
            <ul className="dock-preview-list">
              {openWins.map((w) => (
                <li key={w.id} className={w.id === active ? "is-active" : undefined}
                  onClick={(e) => { e.stopPropagation(); activatePreviewWindow(w); }}>
                  {w.minimized
                    ? <span className="dock-preview-min-icon" aria-hidden="true">{w.icon}</span>
                    : <DockWindowThumb win={w} />}
                  <span className="dock-preview-win-title">{w.title || name}</span>
                  {w.minimized
                    ? <span className="dock-preview-badge">{t("overview.minimized")}</span>
                    : w.id === active && <span className="dock-preview-badge">{t("dock.active")}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </button>
    );
  }

  return (
    <>
    {dockAutoHide && <button type="button" className="dock-reveal" aria-label={t("set.taskbar.reveal")} title={t("set.taskbar.reveal")} onClick={() => useOS.getState().patchSettings({ dockAutoHide: false })} />}
    <nav className={`dock ${extra.length > 2 ? "dock-overflow" : ""}`} data-alignment={dockAlignment} data-autohide={dockAutoHide} data-babel-bar aria-label={t("set.taskbar.title")}>
      <button className="dock-button start-button" data-start-button aria-label={t("start.title")}
        aria-expanded={startMenu}
        onClick={() => useOS.setState({ startMenu: !startMenu, launcher: false, spotlight: false })}>
        <span className="babel-orb-core" aria-hidden="true">B</span>
        <span className="dock-tip">{t("start.title")}</span>
      </button>
      {workspaces > 1 && (
        <div className="dock-ws" role="group" aria-label={t("dock.ws.group")}>
          {Array.from({ length: workspaces }, (_, i) => {
            const wsName = workspaceDisplayName(workspaceNames, i + 1);
            const wsLabel = wsName ?? t("dock.ws", { n: i + 1 });
            return (
              <button key={i} type="button" className={`dock-ws-dot${activeWorkspace === i + 1 ? " on" : ""}${wsName ? " has-name" : ""}`}
                aria-label={wsLabel} title={wsLabel}
                aria-current={activeWorkspace === i + 1 ? "true" : undefined}
                onClick={() => useOS.getState().setActiveWorkspace(i + 1)}>
                <span className="dock-ws-num" aria-hidden="true">{i + 1}</span>
                {wsName && <span className="dock-ws-label">{wsName}</span>}
              </button>
            );
          })}
        </div>
      )}
      <button className="dock-button launcher-button" aria-label={t("menu.apps")}
        onClick={() => useOS.getState().setLauncher(true)}>
        <span className="launcher-glyph" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => <span key={i} />)}
        </span>
        <span className="dock-tip">{t("menu.apps")}</span>
      </button>
      <button className="dock-button" data-overview-button aria-label={t("overview.title")} aria-expanded={!!overviewOpen}
        onClick={onToggleOverview}>
        <LayoutGrid size={22} />
        <span className="dock-tip">{t("overview.title")}</span>
      </button>
      <span className="dock-divider" />
      {dockPins.map(icon)}
      {extra.map(icon)}
      <span className="dock-divider dock-utilities" />
      {utilities.filter(id => !dockPins.includes(id)).map(icon)}
    </nav>
    {dockMenu && (() => {
      const menuId = dockMenu.id;
      const jumps = jumpListFor(menuId, { favoriteFolders, recentFiles, fs });
      const taskJumps = jumps.filter(i => i.section !== "recent");
      const recentJumps = jumps.filter(i => i.section === "recent");
      const wins = windows.filter(w => w.appId === menuId);
      const menuName = menuId.startsWith("custom:") ? custom.find(a => `custom:${a.id}` === menuId)?.name : t(`app.${menuId}`);
      const act = (fn: () => void) => () => { setDockMenu(null); fn(); };
      return (
        <div className="menu-dismiss" style={{ position: "fixed" }} onClick={() => setDockMenu(null)}
          onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setDockMenu(null); }}>
          <div className="tray-popup context-popup" style={{ left: dockMenu.x, top: dockMenu.y }} onClick={e => e.stopPropagation()} role="menu" aria-label={menuName ?? menuId} data-dock-menu>
            <button className="menu-option" role="menuitem" onClick={act(() => {
              const os = useOS.getState();
              const top = [...wins].sort((a, b) => b.z - a.z)[0];
              if (!top) os.openApp(menuId); else os.focusWindow(top.id);
            })}><AppIcon id={menuId} />{t("ctx.open")}</button>
            {taskJumps.length > 0 && (
              <>
                <hr />
                <div className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-widest text-white/40">{t("jump.title")}</div>
                {taskJumps.map(item => (
                  <button key={item.id} className="menu-option" role="menuitem" data-jump-item={item.id}
                    onClick={act(() => useOS.getState().openApp(item.appId, item.props))}>
                    {item.labelKey ? t(item.labelKey) : item.label}
                  </button>
                ))}
              </>
            )}
            {recentJumps.length > 0 && (
              <>
                <hr />
                <div className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-widest text-white/40">{t("jump.recent")}</div>
                {recentJumps.map(item => (
                  <button key={item.id} className="menu-option" role="menuitem" data-jump-item={item.id}
                    onClick={act(() => useOS.getState().openApp(item.appId, item.props))}>
                    {item.labelKey ? t(item.labelKey) : item.label}
                  </button>
                ))}
              </>
            )}
            {wins.length > 0 && (
              <button className="menu-option" role="menuitem" onClick={act(() => {
                const os = useOS.getState();
                for (const w of wins) os.closeWindow(w.id);
              })}><X size={16} />{t(wins.length > 1 ? "ctx.closeAllWindows" : "ctx.closeWindow")}</button>
            )}
            <button className="menu-option" role="menuitem" data-dock-pin-toggle onClick={act(() => {
              useOS.getState().patchSettings({ dockPinnedApps: togglePinnedApp(dockPins, menuId) });
            })}>{dockPins.includes(menuId) ? t("dock.unpin") : t("dock.pin")}</button>
          </div>
        </div>
      );
    })()}
    </>
  );
}

/** babeld host dosya araması: 250 ms gecikme, iptal edilebilir; kapalıyken/kısa sorguda boş. */
function useHostSearchEntries(query: string, enabled: boolean): SearchEntry[] {
  const [hits, setHits] = useState<SearchEntry[]>([]);
  useEffect(() => {
    if (!enabled || query.trim().length < 2) { setHits([]); return; }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      void searchHostFiles(query, ctrl.signal).then(found => {
        if (!ctrl.signal.aborted) setHits(hostSearchEntries(found));
      });
    }, 250);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [query, enabled]);
  return hits;
}

export function Launcher({ quick }: { quick: boolean }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const openedApp = useRef(false);
  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    search.current?.focus();
    return () => {
      // Let React remove inert from the background before restoring focus.
      if (!openedApp.current && previous) requestAnimationFrame(() => {
        if (previous.isConnected && !document.querySelector(".app-launcher")) previous.focus();
      });
    };
  }, []);
  const custom = useCustom(s => s.apps);
  const text = query.trim();
  const term = text.replace(/^[>!]\s*/, "").toLocaleLowerCase();
  const all = [
    ...APPS.map(a => ({ id: a.id, name: t(`app.${a.id}`), desc: t(`app.desc.${a.id}`) })),
    ...custom.map(a => ({ id: `custom:${a.id}`, name: a.name, desc: a.desc })),
  ];
  const results = all.filter(a => `${a.name} ${a.id}`.toLocaleLowerCase().includes(term));
  const fsRoot = useOS(s => s.fs);
  const fileEntries = useMemo(() => (quick && term ? buildFileEntries(fsRoot) : []), [quick, term, fsRoot]);
  const hostEntries = useHostSearchEntries(query, quick);
  const searchHits = useMemo(() => {
    if (!term || !quick) return null;
    const entries: SearchEntry[] = [
      ...fileEntries,
      ...hostEntries,
      ...CP_SEARCH_TABS.map(tab => ({ kind: "setting" as const, id: tab.id, title: t(tab.key), hint: t("app.control") })),
    ];
    return searchEntries(entries, text.replace(/^[>!]\s*/, ""), { app: 0, file: 4, setting: 3 });
  }, [term, quick, text, fileEntries, hostEntries, t]);
  const close = () => useOS.setState({ launcher: false, spotlight: false });
  const open = (id: string, seed?: string) => {
    openedApp.current = true;
    close();
    useOS.getState().openApp(id, seed ? { seed } : undefined);
  };
  const openSearchEntry = (entry: SearchEntry) => {
    openedApp.current = true;
    close();
    if (entry.kind === "file" && entry.host) useOS.getState().openApp("files", { hostPath: hostOpenDir(entry) });
    else if (entry.kind === "file") useOS.getState().openApp("files", { path: fileOpenPath(entry) });
    else useOS.getState().openApp("control", { tab: entry.id });
  };
  const submit = () => {
    if (results.length) open(results[0].id);
    else if (text) open("assistant", text);
  };

  return (
    <div className="launch-backdrop" onClick={close}>
      <section role="dialog" aria-label={t(quick ? "menu.search" : "menu.apps")} aria-modal="true"
        className={`app-launcher ${quick ? "is-quick" : ""}`} onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key !== "Tab") return;
          const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'))
            .filter(el => !el.closest("[inert]") && el.getClientRects().length > 0);
          if (!items.length) { e.preventDefault(); return; }
          const first = items[0], last = items[items.length - 1];
          if (e.shiftKey && (document.activeElement === first || !e.currentTarget.contains(document.activeElement))) {
            e.preventDefault(); last.focus();
          } else if (!e.shiftKey && (document.activeElement === last || !e.currentTarget.contains(document.activeElement))) {
            e.preventDefault(); first.focus();
          }
        }}>
        <div className="launcher-search">
          <Search size={20} />
          <input ref={search} aria-label={t("menu.search")} value={query} onChange={e => setQuery(e.target.value)}
            placeholder={t(quick ? "spot.ph" : "launcher.ph")}
            onKeyDown={e => { if (e.key === "Enter") submit(); }} />
          <button onClick={close} aria-label={t("menu.close")}><X size={18} /></button>
        </div>
        <div className="launcher-results">
          {(quick ? results.slice(0, 6) : results).map(app => (
            <div key={app.id} className="launcher-entry">
              <button className="launcher-app" onClick={() => open(app.id)} title={app.desc}>
                <AppIcon id={app.id} /><span>{app.name}</span>
              </button>
              {!quick && app.id.startsWith("custom:") && (
                <button className="uninstall" aria-label={`${app.name} - ${t("menu.close")}`}
                  onClick={() => void removeApp(app.id.slice(7))}><X size={14} /></button>
              )}
            </div>
          ))}
          {quick && (searchHits?.file.length ?? 0) > 0 && (
            <div className="launcher-search-group" data-search-group="files">
              <div className="start-section-label">{t("search.files.title")}</div>
              {searchHits!.file.map(entry => (
                <div key={entry.id} className="launcher-entry">
                  <button className="launcher-app" onClick={() => openSearchEntry(entry)} title={entry.hint} data-host-file={entry.host || undefined}>
                    <Search size={16} aria-hidden="true" /><span>{entry.title}</span>{entry.host && <span className="start-search-host">{t("search.host")}</span>}
                  </button>
                </div>
              ))}
            </div>
          )}
          {quick && (searchHits?.setting.length ?? 0) > 0 && (
            <div className="launcher-search-group" data-search-group="settings">
              <div className="start-section-label">{t("search.settings.title")}</div>
              {searchHits!.setting.map(entry => (
                <div key={entry.id} className="launcher-entry">
                  <button className="launcher-app" onClick={() => openSearchEntry(entry)} title={entry.hint}>
                    <span>{entry.title}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        {text && <button className="ask-result" onClick={() => open("assistant", text)}>
          <AppIcon id="assistant" /> <span className="truncate">{t("app.assistant")}: {text}</span><ArrowUpRight size={17} />
        </button>}
      </section>
    </div>
  );
}
/** Denetim Masası sekmeleri (arama indeksi). */
const CP_SEARCH_TABS = [
  { id: "programs", key: "cp.programs" },
  { id: "system", key: "cp.system" },
  { id: "appearance", key: "cp.appearance" },
  { id: "ekran", key: "cp.screen" },
  { id: "a11y", key: "cp.a11y" },
  { id: "datetime", key: "cp.datetime" },
  { id: "network", key: "cp.network" },
  { id: "bt", key: "cp.bt" },
  { id: "ses", key: "cp.sound" },
  { id: "hws", key: "cp.hardware" },
  { id: "power", key: "cp.power" },
  { id: "recovery", key: "cp.recovery" },
  { id: "sec", key: "cp.security" },
  { id: "compat", key: "cp.compatibility" },
  { id: "devices", key: "cp.devices" },
  { id: "events", key: "cp.events" },
] as const;

/** Başlat menüsü: arama, sabit uygulamalar, tüm uygulamalar, kullanıcı ve güç.
 *  Dock'taki logo düğmesi açar; arka plan tıklaması veya Esc kapatır. */
export function StartMenu() {
  const t = useT();
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [powerOpen, setPowerOpen] = useState(false);
  const [pinMenu, setPinMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [dropTileId, setDropTileId] = useState<string | null>(null);
  const settings = useOS(s => s.settings);
  const custom = useCustom(s => s.apps);
  const close = () => useOS.setState({ startMenu: false });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const all = [
    ...APPS.map(a => ({ id: a.id, name: t(`app.${a.id}`) })),
    ...custom.map(a => ({ id: `custom:${a.id}`, name: a.name })),
  ];
  const nameById = new Map(all.map(a => [a.id, a.name]));
  const pinList = resolveStartPinned(settings.startPinnedApps, nameById.keys());
  const dockPinList = resolvePinnedApps(settings.dockPinnedApps, nameById.keys());
  const term = q.trim().toLocaleLowerCase();
  const fsRoot = useOS(s => s.fs);
  const fileEntries = useMemo(() => buildFileEntries(fsRoot), [fsRoot]);
  const hostEntries = useHostSearchEntries(q, true);
  const searchResult = useMemo(() => {
    if (!term) return null;
    const entries: SearchEntry[] = [
      ...all.map(a => ({ kind: "app" as const, id: a.id, title: a.name, hint: a.id })),
      ...fileEntries,
      ...hostEntries,
      ...CP_SEARCH_TABS.map(tab => ({ kind: "setting" as const, id: tab.id, title: t(tab.key), hint: t("app.control") })),
    ];
    return searchEntries(entries, q, { app: 6, file: 6, setting: 5 });
  }, [term, q, all, fileEntries, hostEntries, t]);
  const shown = term
    ? (searchResult?.app ?? []).map(a => ({ id: a.id, name: a.title }))
    : showAll
      ? [...all].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
      : pinList.map(id => ({ id, name: nameById.get(id) ?? id }));
  const open = (id: string) => { close(); useOS.getState().openApp(id); };
  const openSearchEntry = (entry: SearchEntry) => {
    close();
    if (entry.kind === "app") useOS.getState().openApp(entry.id);
    else if (entry.kind === "file" && entry.host) useOS.getState().openApp("files", { hostPath: hostOpenDir(entry) });
    else if (entry.kind === "file") useOS.getState().openApp("files", { path: fileOpenPath(entry) });
    else useOS.getState().openApp("control", { tab: entry.id });
  };
  /* Son kullanılanlar: MRU listesindeki bilinen uygulamalar; satıra
     tıklamak açık pencereye odaklanır ya da uygulamayı açar. */
  const recentShown = (settings.recentApps ?? [])
    .filter(id => nameById.has(id))
    .slice(0, MAX_RECENT_APPS)
    .map(id => ({ id, name: nameById.get(id) as string }));
  const openRecent = (id: string) => {
    const os = useOS.getState();
    const win = os.windows.filter(w => w.appId === id).sort((a, b) => b.z - a.z)[0];
    close();
    if (win) { os.setActiveWorkspace(win.workspace ?? 1); os.focusWindow(win.id); }
    else os.openApp(id);
  };
  /* Son kullanılan öğeler (dosya/klasör/adres): hedefi yeni pencerede açar;
     kayıt dock atlama listeleriyle ortaktır (recentFiles ayarı). */
  const recentFileItems = aggregateRecentItems({ favoriteFolders: settings.favoriteFolders, recentFiles: settings.recentFiles, fs: fsRoot });
  const openRecentItem = (item: (typeof recentFileItems)[number]) => {
    close();
    useOS.getState().openApp(item.appId, item.props);
  };
  /* Sağ tık: Başlat'a sabitle/kaldır menüsü (dock bağlam menüsü deseni). */
  const openPinMenu = (e: ReactMouseEvent, id: string) => {
    e.preventDefault(); e.stopPropagation();
    setPinMenu({ id, x: Math.max(8, Math.min(e.clientX, window.innerWidth - 268)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 132)) });
  };
  const togglePin = (id: string) => {
    setPinMenu(null);
    useOS.getState().patchSettings({ startPinnedApps: toggleStartPin(pinList, id) });
  };
  /* Karoyu masaüstüne bırakmak kalıcı masaüstü simgesi oluşturur (gizliyse gösterir). */
  const addDesktopShortcut = (id: string) => {
    const os = useOS.getState();
    const extras = os.settings.desktopExtraShortcuts ?? [];
    // Zaten varsayılan görünen simgeler için ek listeye gerek yok (yalnızca gizlilik kalkar).
    const alreadyDefault = (DESKTOP_SHORTCUTS as readonly string[]).includes(id)
      || custom.slice(0, 6).some(a => `custom:${a.id}` === id);
    os.patchSettings({
      desktopExtraShortcuts: alreadyDefault || extras.includes(id) ? extras : [...extras, id],
      hiddenDesktopShortcuts: (os.settings.hiddenDesktopShortcuts ?? []).filter(h => h !== id),
    });
  };
  const toggleDockPin = (id: string) => {
    setPinMenu(null);
    useOS.getState().patchSettings({ dockPinnedApps: togglePinnedApp(dockPinList, id) });
  };
  /* Klavye gezinmesi: son kullanılanlar -> karolar -> dosya/ayar sonuçları sırası. */
  const navItems: { key: string; run: () => void }[] = [];
  if (!term) {
    for (const app of recentShown) navItems.push({ key: `recent:${app.id}`, run: () => openRecent(app.id) });
    for (const item of recentFileItems) navItems.push({ key: `recentfile:${item.id}`, run: () => openRecentItem(item) });
  }
  for (const app of shown) navItems.push({ key: `app:${app.id}`, run: () => open(app.id) });
  if (term) {
    for (const entry of searchResult?.file ?? []) navItems.push({ key: `file:${entry.id}`, run: () => openSearchEntry(entry) });
    for (const entry of searchResult?.setting ?? []) navItems.push({ key: `setting:${entry.id}`, run: () => openSearchEntry(entry) });
  }
  useEffect(() => { setFocusedKey(null); }, [term, showAll]);
  useEffect(() => {
    if (!focusedKey) return;
    document.querySelector(`[data-nav-key="${focusedKey}"]`)?.scrollIntoView({ block: "nearest" });
  }, [focusedKey]);
  const moveFocus = (dir: 1 | -1) => {
    if (!navItems.length) return;
    const cur = navItems.findIndex(n => n.key === focusedKey);
    const next = cur < 0 ? (dir > 0 ? 0 : navItems.length - 1) : (cur + dir + navItems.length) % navItems.length;
    setFocusedKey(navItems[next].key);
  };
  const onSearchKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      (navItems.find(n => n.key === focusedKey) ?? navItems[0])?.run();
    } else if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); moveFocus(1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); moveFocus(-1); }
    else if (e.key === "Home") { e.preventDefault(); if (navItems[0]) setFocusedKey(navItems[0].key); }
    else if (e.key === "End") { e.preventDefault(); const last = navItems[navItems.length - 1]; if (last) setFocusedKey(last.key); }
  };
  const power = (action: "lock" | "sleep" | "restart" | "shutdown") => {
    close();
    const os = useOS.getState();
    if (action === "lock") { os.setPhase("login"); return; }
    if (action === "sleep") { os.setPhase("sleep"); return; }
    useOS.setState({ windows: [], notifications: [], processes: os.processes.filter(p => p.pid < 100) });
    os.setPower(action);
    os.setPhase("off");
  };
  return (
    <div className="start-backdrop" onClick={close}
      onDragOver={e => { if (e.dataTransfer.types.includes("application/x-babelos-app")) e.preventDefault(); }}
      onDrop={e => {
        const appId = e.dataTransfer.getData("application/x-babelos-app");
        if (!appId) return;
        e.preventDefault();
        setDropTileId(null);
        addDesktopShortcut(appId);
        close();
      }}>
      <div className="start-menu babel-core" role="dialog" aria-label={t("start.title")} data-start-menu data-babel-core
        onClick={e => e.stopPropagation()}>
        <div className="babel-core-head">
          <span className="babel-orb-core is-mini" aria-hidden="true">B</span>
          <span className="babel-core-brand"><b>BABEL</b><small>{t("start.coreTagline")}</small></span>
          <span className="babel-core-title">{t("start.core")}</span>
        </div>
        <label className="start-search">
          <Search size={15} aria-hidden="true" />
          <input autoFocus value={q} aria-label={t("menu.search")} placeholder={t("menu.search")}
            onChange={e => setQ(e.target.value)}
            onKeyDown={onSearchKeyDown} />
        </label>
        <div className="babel-core-body">
          <div className="babel-core-main">
        <div className="start-section-head">
          <div className="start-section-label">{term ? t("menu.search") : showAll ? t("start.all") : t("start.pinned")}</div>
          {!term && <button className="start-view-all" aria-pressed={showAll} onClick={() => setShowAll(value => !value)}>
            {showAll ? t("start.backPinned") : t("start.all")}
          </button>}
        </div>
        <div className="start-grid" data-view={showAll && !term ? "all" : "pinned"}>
          {shown.map(app => (
            <button key={app.id} className={`start-app${focusedKey === `app:${app.id}` ? " is-kbd-focus" : ""}${dropTileId === app.id ? " is-drop-target" : ""}`} data-start-app={app.id} data-nav-key={`app:${app.id}`} onMouseEnter={() => setFocusedKey(`app:${app.id}`)} onClick={() => open(app.id)} onContextMenu={e => openPinMenu(e, app.id)}
              draggable
              onDragStart={e => { e.dataTransfer.setData("application/x-babelos-start-pin", app.id); e.dataTransfer.setData("application/x-babelos-app", app.id); e.dataTransfer.effectAllowed = "move"; }}
              onDragOver={e => { if (!term && !showAll && e.dataTransfer.types.includes("application/x-babelos-start-pin")) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDropTileId(app.id); } }}
              onDragLeave={() => setDropTileId(cur => (cur === app.id ? null : cur))}
              onDrop={e => {
                if (term || showAll) return; // diğer görünümlerde bırakma arka plana kabarcıklanır (masaüstü simgesi)
                e.preventDefault(); e.stopPropagation();
                const source = e.dataTransfer.getData("application/x-babelos-start-pin");
                setDropTileId(null);
                if (source && source !== app.id) useOS.getState().patchSettings({ startPinnedApps: movePinnedApp(pinList, source, app.id) });
              }}
              onDragEnd={() => setDropTileId(null)}>
              <AppIcon id={app.id} />
              <span className="truncate">{app.name}</span>
            </button>
          ))}
          {term && !shown.length && !(searchResult?.file.length || searchResult?.setting.length) && <div className="start-empty">{t("store.noMatch")}</div>}
        </div>
        {term && (searchResult?.file.length ?? 0) > 0 && (
          <div className="start-search-group" data-search-group="files">
            <div className="start-section-label">{t("search.files.title")}</div>
            {searchResult!.file.map(entry => (
              <button key={entry.id} type="button" className={`start-search-row${focusedKey === `file:${entry.id}` ? " is-kbd-focus" : ""}`} data-nav-key={`file:${entry.id}`} data-host-file={entry.host || undefined} onMouseEnter={() => setFocusedKey(`file:${entry.id}`)} onClick={() => openSearchEntry(entry)}>
                <Search size={14} aria-hidden="true" />
                <span className="truncate">{entry.title}</span>
                {entry.host && <span className="start-search-host">{t("search.host")}</span>}
                <span className="start-search-hint truncate">{entry.hint}</span>
              </button>
            ))}
          </div>
        )}
        {term && (searchResult?.setting.length ?? 0) > 0 && (
          <div className="start-search-group" data-search-group="settings">
            <div className="start-section-label">{t("search.settings.title")}</div>
            {searchResult!.setting.map(entry => (
              <button key={entry.id} type="button" className={`start-search-row${focusedKey === `setting:${entry.id}` ? " is-kbd-focus" : ""}`} data-nav-key={`setting:${entry.id}`} onMouseEnter={() => setFocusedKey(`setting:${entry.id}`)} onClick={() => openSearchEntry(entry)}>
                <span className="truncate">{entry.title}</span>
                <span className="start-search-hint truncate">{entry.hint}</span>
              </button>
            ))}
          </div>
        )}
        {pinMenu && (
          <div className="menu-dismiss" style={{ position: "fixed" }} onClick={() => setPinMenu(null)}
            onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setPinMenu(null); }}>
            <div className="tray-popup context-popup" style={{ left: pinMenu.x, top: pinMenu.y }} onClick={e => e.stopPropagation()}
              role="menu" aria-label={nameById.get(pinMenu.id) ?? pinMenu.id} data-start-pin-menu>
              <button type="button" className="menu-option" role="menuitem" data-start-pin-toggle onClick={() => togglePin(pinMenu.id)}>
                {pinList.includes(pinMenu.id) ? t("start.unpin") : t("start.pin")}
              </button>
              <button type="button" className="menu-option" role="menuitem" data-dock-pin-toggle onClick={() => toggleDockPin(pinMenu.id)}>
                {dockPinList.includes(pinMenu.id) ? t("dock.unpin") : t("dock.pin")}
              </button>
            </div>
          </div>
        )}
        <button className="start-all" onClick={() => { close(); useOS.getState().setLauncher(true); }}>
          {t("menu.apps")} <ArrowUpRight size={14} aria-hidden="true" />
        </button>
          </div>
        {!term && (recentShown.length > 0 || recentFileItems.length > 0) && (
          <aside className="start-recent babel-core-side" data-start-recent>
            <div className="start-section-label">{t("start.recent")}</div>
            {recentShown.map(app => (
              <button key={app.id} type="button" className={`start-search-row${focusedKey === `recent:${app.id}` ? " is-kbd-focus" : ""}`} data-recent-app={app.id} data-nav-key={`recent:${app.id}`} onMouseEnter={() => setFocusedKey(`recent:${app.id}`)} onClick={() => openRecent(app.id)} onContextMenu={e => openPinMenu(e, app.id)}>
                <AppIcon id={app.id} className="start-recent-icon" />
                <span className="truncate">{app.name}</span>
              </button>
            ))}
            {recentFileItems.map(item => (
              <button key={item.id} type="button" className={`start-search-row${focusedKey === `recentfile:${item.id}` ? " is-kbd-focus" : ""}`} data-start-recent-file={item.id} data-nav-key={`recentfile:${item.id}`} onMouseEnter={() => setFocusedKey(`recentfile:${item.id}`)} onClick={() => openRecentItem(item)}>
                <AppIcon id={item.appId} className="start-recent-icon" />
                <span className="truncate">{item.labelKey ? t(item.labelKey) : item.label}</span>
                <span className="start-search-hint truncate">{t(`app.${item.appId}`)}</span>
              </button>
            ))}
          </aside>
        )}
        </div>
        <div className="start-footer">
          <button className="start-user" title={t("set.user.name")}
            onClick={() => { close(); useOS.getState().openApp("settings", { tab: "kullanici" }); }}>
            <span className="start-avatar" aria-hidden="true">{(settings.user || "b").slice(0, 1).toUpperCase()}</span>
            <span className="truncate">{settings.user || "babel"}</span>
          </button>
          <div className="start-actions">
            <button className="start-action" aria-label={t("app.files")} title={t("app.files")} onClick={() => open("files")}>
              <AppIcon id="files" />
            </button>
            <button className="start-action" aria-label={t("app.settings")} title={t("app.settings")} onClick={() => open("settings")}>
              <AppIcon id="settings" />
            </button>
            <div className="start-power">
              <button className="start-action" aria-label={t("p.shutdown")} aria-expanded={powerOpen} data-start-power
                onClick={() => setPowerOpen(v => !v)}><Power size={16} /></button>
              {powerOpen && (
                <div className="start-power-menu" role="menu" aria-label={t("p.shutdown")}>
                  <button role="menuitem" onClick={() => power("lock")}><LockKeyhole size={14} aria-hidden="true" />{t("p.lock")}</button>
                  <button role="menuitem" data-testid="start-sleep" onClick={() => power("sleep")}><Monitor size={14} aria-hidden="true" />{t("p.sleep")}</button>
                  <button role="menuitem" onClick={() => power("restart")}><RotateCw size={14} aria-hidden="true" />{t("p.restart")}</button>
                  <hr />
                  <button role="menuitem" className="danger" onClick={() => power("shutdown")}><Power size={14} aria-hidden="true" />{t("p.shutdown")}</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
