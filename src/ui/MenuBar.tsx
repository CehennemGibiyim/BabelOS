import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import {
  Bell, BellOff, Check, ChevronDown, ChevronUp, Globe, LoaderCircle, LockKeyhole, Monitor, Power, RotateCw, X,
  Search, Settings2, SlidersHorizontal, Wifi, WifiOff,
} from "lucide-react";
import { CURATED, isLearned, learnLocale, LOCALES, needsTopUp, useT } from "../os/i18n";
import { useOS } from "../os/store";
import { apiBase, BABELD_API } from "../os/babeld";
import { Appearance } from "./Appearance";
import { AppIcon } from "./AppIcon";
import { BatteryIndicator, useBattery } from "./BatteryIndicator";
import { TrayCalendar } from "./TrayCalendar";
import { isQuietNow } from "../os/quietHours";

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

type Panel = "view" | "system" | "language" | "power" | "notif" | "quick" | "tray" | "calendar";

type DaemonState = "checking" | "up" | "down";

/** babeld sağlık durumu: yalnız yerel kabukta yoklanır; web demosunda dürüstçe "web" sayılır. */
function useBabeldStatus(): { local: boolean; daemon: DaemonState; recheck: () => void } {
  const local = apiBase() === BABELD_API;
  const [daemon, setDaemon] = useState<DaemonState>("checking");
  const checkRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!local) return;
    let cancelled = false;
    const check = () => {
      fetch(BABELD_API.replace(/\/api$/, "/health"), { signal: AbortSignal.timeout(2000) })
        .then((r) => { if (!cancelled) setDaemon(r.ok ? "up" : "down"); })
        .catch(() => { if (!cancelled) setDaemon("down"); });
    };
    checkRef.current = check;
    check();
    const id = setInterval(check, 30000);
    return () => { cancelled = true; clearInterval(id); };
  }, [local]);
  return { local, daemon, recheck: () => checkRef.current() };
}

function BabeldStatus({ local, daemon }: { local: boolean; daemon: DaemonState }) {
  const t = useT();
  const word = local ? t(`mon.daemon.${daemon}`) : t("mon.daemon.web");
  const dot = !local ? "bg-slate-400" : daemon === "up" ? "bg-emerald-400" : daemon === "down" ? "bg-red-400" : "bg-amber-300 animate-pulse";
  return (
    <span
      role="img"
      className="tray-button pointer-events-none"
      data-babeld-tray
      data-state={local ? daemon : "web"}
      title={`${t("mon.babeld")} · ${word}`}
      aria-label={`${t("mon.babeld")} · ${word}`}
    >
      <span className={`size-2 rounded-full ${dot}`} />
    </span>
  );
}

/**
 * Tepsi saati düğmesi — yalnız saat:dakika metni görünür; tıklamak
 * takvim baloncuğunu açar. Erişilebilir ad görünür metni içerdiği için
 * aynı `now` durumundan üretilir (label-content-name-mismatch yok).
 */
function TrayClock({ expanded, onToggle, onContextMenu }: { expanded: boolean; onToggle: () => void; onContextMenu: (e: ReactMouseEvent) => void }) {
  const t = useT();
  const locale = useOS((s) => s.settings.locale);
  const clock24 = useOS((s) => s.settings.clock24);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setTimeout(update, 60000 - (Date.now() % 60000));
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [now]);
  const timeText = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: clock24 ? "h23" : "h12" });
  const label = `${timeText} · ${t("tray.calendar.title")}`;
  return (
    <button type="button" className="tray-button" data-clock-button data-tray-indicator="clock"
      aria-label={label} title={label} aria-expanded={expanded}
      onClick={onToggle} onContextMenu={onContextMenu}>
      <time className="tray-clock" dateTime={now.toISOString()} dir="ltr">{timeText}</time>
    </button>
  );
}

export function MenuBar() {
  const t = useT();
  const notifHistory = useOS(s => s.notifHistory);
  const settings = useOS(s => s.settings);
  const clearNotifHistory = useOS(s => s.clearNotifHistory);
  const dismissNotifHistory = useOS(s => s.dismissNotifHistory);
  const markNotifsRead = useOS(s => s.markNotifsRead);
  const unreadNotifs = notifHistory.filter((n) => !n.read).length;
  // Sessiz saat aralığı sınırında zil simgesinin canlı güncellenmesi için.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setTimeout(update, 60000 - (Date.now() % 60000));
    return () => window.clearTimeout(timer);
  }, [now]);
  const quietNow = isQuietNow(settings, now);
  const bar = useRef<HTMLElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  /** Tepsi göstergesi sağ tık menüsü (her göstergenin kendi öğeleri var). */
  type TrayCtxKind = "babeld" | "battery" | "network" | "clock";
  const [trayCtx, setTrayCtx] = useState<{ kind: TrayCtxKind; x: number; y: number } | null>(null);
  const openTrayMenu = (kind: TrayCtxKind) => (e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPanel(null);
    setTrayCtx({
      kind,
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 274)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 180)),
    });
  };
  useEffect(() => {
    if (!trayCtx) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setTrayCtx(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trayCtx]);
  const openApp = useOS(s => s.openApp);
  const locale = useOS(s => s.settings.locale);
  const windows = useOS(s => s.windows);
  const activeWorkspace = useOS(s => s.activeWorkspace);
  const close = () => setPanel(null);
  const toggle = (id: Panel) => setPanel(prev => prev === id ? null : id);
  const babeld = useBabeldStatus();
  const batt = useBattery();
  const babeldWord = babeld.local ? t(`mon.daemon.${babeld.daemon}`) : t("mon.daemon.web");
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

  const power = (action: "lock" | "sleep" | "restart" | "shutdown") => {
    close();
    const os = useOS.getState();
    if (action === "lock") {
      os.setPhase("login");
      return;
    }
    if (action === "sleep") {
      // Uyku: pencere state'i korunur, sadece ekran kararır.
      os.setPhase("sleep");
      return;
    }
    useOS.setState({ windows: [], notifications: [], processes: os.processes.filter(p => p.pid < 100) });
    os.setPower(action);
    os.setPhase("off");
  };

  return (
    <header ref={bar} className="system-bar">
      <button className="brand-button" data-effects={settings.effects ? "on" : "off"} onClick={() => launch("settings", "hakkinda")}>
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
                {windows.filter(w => (w.workspace ?? 1) === activeWorkspace).map(w => (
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
        <button
          className="tray-button tray-quick"
          title={t("quick.title")}
          aria-label={t("quick.title")}
          aria-expanded={panel === "quick"}
          onClick={() => toggle("quick")}
          data-quick-button
        >
          <SlidersHorizontal size={15} />
        </button>
        <button
          className="tray-button tray-notif"
          title={quietNow ? `${t("notif.center")} · ${t("quick.quiet")}` : t("notif.center")}
          aria-label={quietNow ? `${t("notif.center")} · ${t("quick.quiet")}` : t("notif.center")}
          aria-expanded={panel === "notif"}
          onClick={() => { const opening = panel !== "notif"; toggle("notif"); if (opening) markNotifsRead(); }}
          data-notif-button
          data-notif-unread={unreadNotifs}
        >
          {quietNow ? <BellOff size={15} /> : <Bell size={15} />}
          {!quietNow && unreadNotifs > 0 && <span className="tray-badge" aria-hidden="true">{Math.min(unreadNotifs, 9)}</span>}
        </button>
        {panel === "quick" && (
          <div className="tray-popup quick-popup" role="dialog" aria-label={t("quick.title")} data-quick-panel>
            <div className="quick-row">
              <label className="quick-slider">
                <span>☀ {t("quick.bright")}</span>
                <input type="range" min={0.4} max={1} step={0.05} value={settings.brightness}
                  aria-label={t("quick.bright")}
                  onChange={(e) => useOS.getState().patchSettings({ brightness: Number(e.target.value) })} />
                <output data-bright-value>{Math.round(settings.brightness * 100)}</output>
              </label>
              <label className="quick-slider">
                <span>Aa {t("quick.textsize")}</span>
                <input type="range" min={0.9} max={1.35} step={0.05} value={settings.uiScale}
                  aria-label={t("quick.textsize")}
                  onChange={(e) => useOS.getState().patchSettings({ uiScale: Number(e.target.value) })} />
                <output>{Math.round(settings.uiScale * 100)}</output>
              </label>
            </div>
            <div className="quick-toggles">
              {([
                ["effects", t("quick.effects")],
                ["showIcons", t("quick.icons")],
                ["showClock", t("quick.clock")],
                ["clock24", t("quick.clock24")],
                ["quietNotifications", t("quick.quiet")],
                ["quietHoursEnabled", t("quick.quietHours")],
              ] as const).map(([key, label]) => (
                <button key={key} type="button" className={`quick-toggle${settings[key] ? " on" : ""}`}
                  aria-pressed={settings[key]} data-quick-toggle={key}
                  onClick={() => useOS.getState().patchSettings({ [key]: !settings[key] } as Partial<typeof settings>)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="quick-status">
              <span className={navigator.onLine ? "text-emerald-300" : "text-amber-300"} data-quick-net>
                {navigator.onLine ? t("quick.online") : t("quick.offline")}
              </span>
              <span className="text-white/45">{t("quick.hint")}</span>
            </div>
          </div>
        )}
        {panel === "notif" && (
          <div className="tray-popup notif-popup" role="dialog" aria-label={t("notif.center")} data-notif-center>
            <div className="flex items-center justify-between px-3 pt-1 pb-2">
              <span className="text-[12.5px] font-semibold">{t("notif.center")}</span>
              {notifHistory.length > 0 && (
                <button className="text-[11px] text-white/55 hover:text-white" onClick={() => clearNotifHistory()}>
                  {t("notif.clear")}
                </button>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto px-2 pb-2">
              {!notifHistory.length && <div className="px-2 py-6 text-center text-[12px] text-white/40">{t("notif.empty")}</div>}
              {notifHistory.map((n) => (
                <div key={n.id + n.at} className={`mb-1.5 rounded-lg border px-2.5 py-2 ${n.read ? "border-white/10 bg-white/[0.05]" : "border-white/20 bg-white/[0.09]"}`} data-notif-item data-notif-read={n.read ? "true" : "false"}>
                  <div className="flex items-center gap-2 text-[12px]">
                    <span aria-hidden>{n.icon}</span>
                    <span className={n.read ? "font-medium text-white/75" : "font-semibold text-white"}>{n.title}</span>
                    <span className="ml-auto text-[10px] text-white/45">{new Date(n.at).toLocaleTimeString(useOS.getState().settings.locale, { hour: "2-digit", minute: "2-digit" })}</span>
                    <button aria-label={t("notif.dismiss")} title={t("notif.dismiss")} onClick={() => dismissNotifHistory(n.id)} className="grid size-6 shrink-0 place-items-center rounded text-white/65 hover:bg-white/10 hover:text-white"><X size={13} /></button>
                  </div>
                  {n.body && <div className="mt-0.5 text-[11px] text-white/55">{n.body}</div>}
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="bar-item">
          <div className="tray-cluster" data-tray>
            <button
              className="tray-button tray-expand"
              data-tray-toggle
              title={t("tray.show")}
              aria-label={t("tray.show")}
              aria-expanded={panel === "tray"}
              onClick={() => toggle("tray")}
            >
              <ChevronUp size={15} />
            </button>
            <span onContextMenu={openTrayMenu("babeld")} data-tray-indicator="babeld"><BabeldStatus local={babeld.local} daemon={babeld.daemon} /></span>
            <span onContextMenu={openTrayMenu("battery")} data-tray-indicator="battery"><BatteryIndicator /></span>
            <span onContextMenu={openTrayMenu("network")} data-tray-indicator="network"><ConnectionStatus /></span>
            {settings.showClock && (
              <TrayClock expanded={panel === "calendar"} onToggle={() => toggle("calendar")} onContextMenu={openTrayMenu("clock")} />
            )}
          </div>
          {panel === "tray" && (
            <div className="tray-popup tray-detail-popup" role="dialog" aria-label={t("tray.area")} data-tray-popover>
              <div className="tray-detail-row" data-tray-babeld>
                <span>{t("mon.babeld")}</span>
                <b>{babeldWord}</b>
              </div>
              <div className="tray-detail-row">
                <span>{t("tray.clock")}</span>
                <b>
                  {new Date().toLocaleString(locale, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: settings.clock24 ? "h23" : "h12",
                  })}
                </b>
              </div>
              <div className="tray-detail-row">
                <span>{t("tray.battery")}</span>
                <b>
                  {batt
                    ? `${Math.round(batt.level * 100)}% · ${batt.charging ? t("power.charging") : t("power.onBattery")}`
                    : t("tray.batteryUnknown")}
                </b>
              </div>
              <div className="tray-detail-row">
                <span>{t("tray.network")}</span>
                <b>{navigator.onLine ? t("menu.online") : t("menu.offline")}</b>
              </div>
            </div>
          )}
          {panel === "calendar" && (
            <div className="tray-popup calendar-popup" role="dialog" aria-label={t("tray.calendar.title")} data-calendar>
              <TrayCalendar />
            </div>
          )}
        </div>
        <button className="tray-button tray-settings" title={t("app.settings")} aria-label={t("app.settings")}
          onClick={() => launch("settings")}><Settings2 /></button>
        <span className="divider" />
        <div className="bar-item">
          <button title={t("p.shutdown")} className="tray-button power-button" aria-label={t("p.shutdown")}
            aria-expanded={panel === "power"} onClick={() => toggle("power")}><Power /></button>
          {panel === "power" && (
            <div className="tray-popup power-popup">
              <button className="menu-option" onClick={() => power("lock")}><LockKeyhole />{t("p.lock")}</button>
              <button className="menu-option" onClick={() => power("sleep")} data-testid="power-sleep"><Monitor />{t("p.sleep")}</button>
              <button className="menu-option" onClick={() => power("restart")}><RotateCw />{t("p.restart")}</button>
              <hr />
              <button className="menu-option danger" onClick={() => power("shutdown")}><Power />{t("p.shutdown")}</button>
            </div>
          )}
        </div>
      </div>
      {trayCtx && (
        <div className="menu-dismiss" style={{ position: "fixed" }} onClick={() => setTrayCtx(null)}
          onContextMenu={e => { e.preventDefault(); setTrayCtx(null); }}>
          <div className="tray-popup context-popup" role="menu" aria-label={t("tray.area")} data-tray-menu={trayCtx.kind}
            style={{ left: trayCtx.x, top: trayCtx.y }} onClick={e => e.stopPropagation()}>
            {trayCtx.kind === "babeld" && <>
              <div className="tray-detail-row"><span>{t("mon.babeld")}</span><b>{babeldWord}</b></div>
              <button type="button" className="menu-option" role="menuitem" onClick={() => { setTrayCtx(null); babeld.recheck(); }}>{t("tray.menu.recheck")}</button>
              <button type="button" className="menu-option" role="menuitem" onClick={() => { setTrayCtx(null); launch("monitor"); }}>{t("tray.menu.monitor")}</button>
            </>}
            {trayCtx.kind === "battery" && <>
              <div className="tray-detail-row"><span>{t("tray.battery")}</span><b>{batt ? `${Math.round(batt.level * 100)}% · ${batt.charging ? t("power.charging") : t("power.onBattery")}` : t("tray.batteryUnknown")}</b></div>
              <button type="button" className="menu-option" role="menuitem" onClick={() => { setTrayCtx(null); launch("control", "power"); }}>{t("tray.menu.power")}</button>
            </>}
            {trayCtx.kind === "network" && <>
              <div className="tray-detail-row"><span>{t("tray.network")}</span><b>{navigator.onLine ? t("menu.online") : t("menu.offline")}</b></div>
              <button type="button" className="menu-option" role="menuitem" onClick={() => { setTrayCtx(null); launch("control", "network"); }}>{t("tray.menu.network")}</button>
            </>}
            {trayCtx.kind === "clock" && <>
              <button type="button" className="menu-option" role="menuitem" onClick={() => { setTrayCtx(null); launch("control", "datetime"); }}>{t("tray.menu.datetime")}</button>
              <button type="button" className="menu-option" role="menuitem" onClick={() => { setTrayCtx(null); useOS.getState().patchSettings({ showClock: !settings.showClock }); }}>{settings.showClock ? t("tray.menu.hideClock") : t("tray.menu.showClock")}</button>
            </>}
          </div>
        </div>
      )}
    </header>
  );
}