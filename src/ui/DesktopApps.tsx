import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";
import { APPS } from "../os/appmeta";
import { useCustom } from "../os/custom";
import { removeApp } from "../os/forge";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { AppIcon } from "./AppIcon";

const shortcuts = ["computer", "files", "assistant", "terminal", "forge", "store", "control"];
const pinned = ["assistant", "files", "browser", "store", "extensions", "terminal", "code", "forge", "writer", "image"];
const utilities = ["monitor", "settings"];

export function DesktopIcons() {
  const t = useT();
  const open = useOS(s => s.openApp);
  const custom = useCustom(s => s.apps);
  // Kurulu paketler kısayolu kapatmadıkça masaüstünde kalır (Windows masaüstü gibi).
  const installed = custom.filter(app => app.shortcut !== false);
  const apps = shortcuts.map(id => ({ id, name: t(`app.${id}`) })).concat(
    installed.slice(0, 6).map(app => ({ id: `custom:${app.id}`, name: app.name })),
  );
  const hidden = installed.length - Math.min(installed.length, 6);
  return (
    <nav className="desktop-icons">
      {apps.map(app => (
        <button key={app.id} className="desktop-shortcut" title={app.name} data-app={app.id}
          onClick={() => app.id === "computer" ? open("files", { path: "/" }) : open(app.id)}>
          <AppIcon id={app.id} />
          <span className="shortcut-text">{app.name}</span>
        </button>
      ))}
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

export function Dock({ active }: { active?: string }) {
  const t = useT();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const windows = useOS(s => s.windows);
  const activeWorkspace = useOS(s => s.activeWorkspace);
  const workspaces = useOS(s => s.settings.workspaces);
  const custom = useCustom(s => s.apps);
  const installed = custom.map(a => `custom:${a.id}`);
  const running = [...new Set(windows.map(w => w.appId))];
  const extra = running.filter(id => !pinned.includes(id) && !utilities.includes(id));
  for (const id of installed.slice(-3)) {
    if (!extra.includes(id)) extra.push(id);
  }

  function icon(id: string) {
    const name = id.startsWith("custom:") ? custom.find(a => `custom:${a.id}` === id)?.name : t(`app.${id}`);
    const win = windows.filter(w => w.appId === id).sort((a, b) => b.z - a.z)[0];
    const activate = () => {
      const os = useOS.getState();
      if (!win) os.openApp(id);
      else if (win.id === active) os.minimizeWindow(win.id);
      else os.focusWindow(win.id);
    };
    const openWins = windows.filter((w) => w.appId === id);
    return (
      <button key={id} className="dock-button" data-app={id} data-running={!!win}
        data-active={win && win.id === active} aria-label={name} onClick={activate}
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
                <li key={w.id} className={w.id === active ? "is-active" : undefined}>
                  <span className="dock-preview-win-title">{w.title || name}</span>
                  {w.id === active && <span className="dock-preview-badge">{t("dock.active")}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </button>
    );
  }

  return (
    <nav className={`dock ${extra.length > 2 ? "dock-overflow" : ""}`} aria-label="Dock">
      {workspaces > 1 && (
        <div className="dock-ws" role="group" aria-label={t("dock.ws.group")}>
          {Array.from({ length: workspaces }, (_, i) => (
            <button key={i} type="button" className={`dock-ws-dot${activeWorkspace === i + 1 ? " on" : ""}`}
              aria-label={t("dock.ws", { n: i + 1 })}
              aria-current={activeWorkspace === i + 1 ? "true" : undefined}
              onClick={() => useOS.getState().setActiveWorkspace(i + 1)}>{i + 1}</button>
          ))}
        </div>
      )}
      <button className="dock-button launcher-button" aria-label={t("menu.apps")}
        onClick={() => useOS.getState().setLauncher(true)}>
        <span className="launcher-glyph" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => <span key={i} />)}
        </span>
        <span className="dock-tip">{t("menu.apps")}</span>
      </button>
      <span className="dock-divider" />
      {pinned.map(icon)}
      {extra.map(icon)}
      <span className="dock-divider dock-utilities" />
      {utilities.map(icon)}
    </nav>
  );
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
  const close = () => useOS.setState({ launcher: false, spotlight: false });
  const open = (id: string, seed?: string) => {
    openedApp.current = true;
    close();
    useOS.getState().openApp(id, seed ? { seed } : undefined);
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
        </div>
        {text && <button className="ask-result" onClick={() => open("assistant", text)}>
          <AppIcon id="assistant" /> <span className="truncate">{t("app.assistant")}: {text}</span><ArrowUpRight size={17} />
        </button>}
      </section>
    </div>
  );
}