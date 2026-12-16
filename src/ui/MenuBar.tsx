import { useEffect, useRef, useState } from "react";
import {
  Check, ChevronDown, Globe, LoaderCircle, LockKeyhole, Monitor, Power, RotateCw,
  Search, Settings2, SlidersHorizontal, Wifi, WifiOff,
} from "lucide-react";
import { CURATED, isLearned, learnLocale, LOCALES, needsTopUp, useT } from "../os/i18n";
import { useOS } from "../os/store";
import { Appearance } from "./Appearance";
import { AppIcon } from "./AppIcon";

function LanguageMenu({ close }: { close: () => void }) {
  const locale = useOS(s => s.settings.locale);
  const [query, setQuery] = useState("");
  const [learning, setLearning] = useState("");
  const t = useT();
  const visible = LOCALES.filter(l => `${l.name} ${l.code}`.toLowerCase().includes(query.trim().toLowerCase()));

  async function select(code: string) {
    if (needsTopUp(code)) {
      setLearning(code);
      const learned = await learnLocale(code);
      setLearning("");
      if (!learned) useOS.getState().notify("Babel Core", t("l.offline"), "", "warn");
    }
    useOS.getState().patchSettings({ locale: code });
    close();
  }

  return (
    <section className="tray-popup language-popup" aria-label={t("set.lang")}>
      <label className="popup-search">
        <Search size={16} />
        <input value={query} autoFocus placeholder={t("l.search")} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && visible[0] && !learning) void select(visible[0].code); }} />
      </label>
      <div className="max-h-[min(46dvh,350px)] overflow-y-auto">
        {visible.map(({ name, code }) => (
          <button key={code} className="menu-option" disabled={!!learning} onClick={() => void select(code)}>
            <span lang={code} dir="auto">{name}</span>
            {learning === code ? <LoaderCircle className="ms-auto animate-spin" size={16} /> :
              locale === code ? <Check className="ms-auto text-sky-300" size={16} /> :
              <small>{CURATED.includes(code) || isLearned(code) ? code.toUpperCase() : t("l.ai")}</small>}
          </button>
        ))}
        {!visible.length && <button className="menu-option" onClick={() => setQuery("")}>{t("l.title")}</button>}
      </div>
    </section>
  );
}

function ConnectionStatus() {
  const t = useT();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return (
    <span role="status" className="connection-icon" title={t(online ? "menu.online" : "menu.offline")}>
      {online ? <Wifi /> : <WifiOff />}
    </span>
  );
}

type Panel = "view" | "system" | "language" | "power";

export function MenuBar() {
  const t = useT();
  const bar = useRef<HTMLElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const openApp = useOS(s => s.openApp);
  const locale = useOS(s => s.settings.locale);
  const windows = useOS(s => s.windows);
  const close = () => setPanel(null);
  const toggle = (id: Panel) => setPanel(prev => prev === id ? null : id);
  const launch = (id: string, tab?: string) => {
    close();
    openApp(id, tab ? { tab } : undefined);
  };

  useEffect(() => {
    if (!panel) return;
    const outside = (e: PointerEvent) => { if (!bar.current?.contains(e.target as Node)) close(); };
    const keys = (e: KeyboardEvent) => { if (e.key === "Escape" || e.metaKey || e.ctrlKey) close(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keys);
    };
  }, [panel]);

  const power = (action: "lock" | "restart" | "shutdown") => {
    close();
    const os = useOS.getState();
    if (action === "lock") {
      os.setPhase("login");
      return;
    }
    useOS.setState({ windows: [], notifications: [], processes: os.processes.filter(p => p.pid < 100) });
    os.setPower(action);
    os.setPhase("off");
  };

  return (
    <header ref={bar} className="system-bar">
      <button className="brand-button" onClick={() => launch("settings", "hakkinda")}>
        <AppIcon id="babel" /> BabelOS
      </button>
      <span className="divider bar-brand-divider" />
      <nav className="app-navigation">
        <button className="nav-button nav-apps" onClick={() => { close(); useOS.getState().setLauncher(true); }}>
          {t("menu.apps")}
        </button>
        <div className="bar-item bar-view">
          <button className="nav-button" aria-expanded={panel === "view"} aria-label={t("menu.view")} onClick={() => toggle("view")}>
            <span>{t("menu.view")}</span><SlidersHorizontal size={18} className="mobile-view-icon" />
          </button>
          {panel === "view" && <div className="tray-popup appearance-popup"><Appearance /></div>}
        </div>
        <div className="bar-item bar-system">
          <button className="nav-button" aria-expanded={panel === "system"} onClick={() => toggle("system")}>{t("menu.system")}</button>
          {panel === "system" && (
            <div className="tray-popup">
              {["settings", "monitor", "verify", "iso"].map(id => (
                <button className="menu-option" key={id} onClick={() => launch(id)}>
                  <AppIcon id={id} />{t(`app.${id}`)}
                </button>
              ))}
              {windows.length > 0 && <>
                <hr />
                <button className="menu-option" onClick={() => {
                  close();
                  useOS.setState({ windows: windows.map(w => ({ ...w, minimized: true })) });
                }}><Monitor />{t("menu.desktop")}</button>
                {windows.map(w => (
                  <button className="menu-option" key={w.id} onClick={() => { close(); useOS.getState().focusWindow(w.id); }}>
                    <AppIcon id={w.appId} /> <span className="truncate">{w.title}</span>
                  </button>
                ))}
              </>}
            </div>
          )}
        </div>
        <button className="nav-button nav-help" onClick={() => launch("docs")}>{t("menu.help")}</button>
      </nav>

      <div className="system-tray">
        <button className="tray-button" title={`${t("menu.search")} (Ctrl+K)`} aria-label={t("menu.search")}
          onClick={() => { close(); useOS.getState().setSpotlight(true); }}><Search /></button>
        <div className="bar-item">
          <button className="tray-button tray-language" title={`${t("set.lang")} ${locale.toUpperCase()}`} aria-label={`${t("set.lang")} ${locale.toUpperCase()}`} aria-expanded={panel === "language"}
            onClick={() => toggle("language")}>
            <Globe />{locale.toUpperCase()}<ChevronDown size={13} />
          </button>
          {panel === "language" && <LanguageMenu close={close} />}
        </div>
        <span className="divider tray-mid-divider" />
        <ConnectionStatus />
        <button className="tray-button tray-settings" title={t("app.settings")} aria-label={t("app.settings")}
          onClick={() => launch("settings")}><Settings2 /></button>
        <span className="divider" />
        <div className="bar-item">
          <button title={t("p.shutdown")} className="tray-button power-button" aria-label={t("p.shutdown")}
            aria-expanded={panel === "power"} onClick={() => toggle("power")}><Power /></button>
          {panel === "power" && (
            <div className="tray-popup power-popup">
              <button className="menu-option" onClick={() => power("lock")}><LockKeyhole />{t("p.lock")}</button>
              <button className="menu-option" onClick={() => power("restart")}><RotateCw />{t("p.restart")}</button>
              <hr />
              <button className="menu-option danger" onClick={() => power("shutdown")}><Power />{t("p.shutdown")}</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}