import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import "./settingsWindows.css";
import { Accessibility, Bluetooth, Blocks, Gamepad2, Globe2, Languages, Monitor, Paintbrush, Search, Shield, Smartphone, UserRound, RefreshCw, type LucideIcon } from "lucide-react";
import { chatOnce, getPuter, listOllamaModels, ollamaAlive, providerLabel } from "../os/ai";
import { APPS } from "../os/appmeta";
import { Appearance } from "../ui/Appearance";
import { CURATED, isLearned, LOCALES, useT } from "../os/i18n";
import { diskUsage, formatBytes, MAX_DISK_BACKUP_BYTES, parseDiskBackup } from "../os/fs";
import { KB_LAYOUT_CHOICES } from "../os/kbLayout";
import { useOS } from "../os/store";
import { checkUpdate, type UpdateInfo } from "../os/update";
import { fetchBabeldUpdate, markNotifiedCheckedAt, readNotifiedCheckedAt, runBabeldUpdateCheck, setBabeldUpdateFrequency, shouldNotifyUpdate, type HostUpdateReport, type UpdateFrequency } from "../os/hostUpdate";
import { filterSettingsSearch, settingsTextMatches } from "../os/settingsSearch";
import { apiBase as runtimeApiBase, BABELD_API } from "../os/babeld";
import pkg from "../../package.json";
import { persistenceStatus, requestPersistence, storageEstimate, type PersistenceStatus } from "../os/storageInfo";
import type { WindowState } from "../os/types";
import { Btn, Field, Glyph, Panel, Segmented } from "../ui/kit";
import { APP_ICON_IDS } from "../ui/AppIcon";
import { DESKTOP_SHORTCUTS } from "../ui/DesktopApps";
import { useCustom } from "../os/custom";
import { hardware, memoryGB } from "./ControlPanel";
import { installReadyApp, READY_APPS } from "../os/forge";
import { pickPackageFile, uninstallPackage, downloadPackage, signAndDownload } from "../os/packages";
import { createPackage } from "../os/appPackage";
import {
  createRevocationFile,
  downloadPublisherKey,
  downloadRevocationFile,
  importRevocationFile,
  importTrustedKey,
  signRevocationFile,
  useTrust,
} from "../os/trust";

type Tab = "home" | "gorunum" | "ai" | "uygulamalar" | "kullanici" | "depo" | "update" | "hakkinda";
type SettingsCategory = { id: string; titleKey: string; descKey: string; Icon: LucideIcon; tab?: Tab; control?: string; app?: string };
const ACCENT_COLORS = [
  { value: "#0078d4", labelKey: "set.accent.blue" },
  { value: "#7c5cff", labelKey: "set.accent.violet" },
  { value: "#00a884", labelKey: "set.accent.green" },
  { value: "#e7a500", labelKey: "set.accent.amber" },
  { value: "#d83b75", labelKey: "set.accent.rose" },
  { value: "#00a6c7", labelKey: "set.accent.cyan" },
] as const;

const SETTINGS_CATEGORIES: SettingsCategory[] = [
  { id: "system", titleKey: "win.settings.system", descKey: "win.settings.system.d", Icon: Monitor, tab: "hakkinda" },
  { id: "devices", titleKey: "win.settings.devices", descKey: "win.settings.devices.d", Icon: Bluetooth, control: "bt" },
  { id: "mobile", titleKey: "win.settings.mobile", descKey: "win.settings.mobile.d", Icon: Smartphone, control: "compat" },
  { id: "network", titleKey: "win.settings.network", descKey: "win.settings.network.d", Icon: Globe2, control: "network" },
  { id: "personal", titleKey: "win.settings.personal", descKey: "win.settings.personal.d", Icon: Paintbrush, tab: "gorunum" },
  { id: "apps", titleKey: "win.settings.apps", descKey: "win.settings.apps.d", Icon: Blocks, tab: "uygulamalar" },
  { id: "accounts", titleKey: "win.settings.accounts", descKey: "win.settings.accounts.d", Icon: UserRound, tab: "kullanici" },
  { id: "language", titleKey: "win.settings.language", descKey: "win.settings.language.d", Icon: Languages, control: "datetime" },
  { id: "gaming", titleKey: "win.settings.gaming", descKey: "win.settings.gaming.d", Icon: Gamepad2, app: "arcade" },
  { id: "accessibility", titleKey: "win.settings.accessibility", descKey: "win.settings.accessibility.d", Icon: Accessibility, control: "a11y" },
  { id: "search", titleKey: "win.settings.search.cat", descKey: "win.settings.search.d", Icon: Search, app: "spotlight" },
  { id: "privacy", titleKey: "win.settings.privacy", descKey: "win.settings.privacy.d", Icon: Shield, control: "sec" },
  { id: "update", titleKey: "win.settings.update", descKey: "win.settings.update.d", Icon: RefreshCw, tab: "update" },
];

/** Arama dizini: panel/alan başlığı -> sekme + hedef panel kimliği (data-settings-target). */
type SettingsSearchMeta = { id: string; tab: Tab; labelKey: string; keywords: string };
const SETTINGS_SEARCH_INDEX: SettingsSearchMeta[] = [
  { id: "theme", tab: "gorunum", labelKey: "set.theme.panel", keywords: "tema görünüm karanlık dark açık light koyu" },
  { id: "accent", tab: "gorunum", labelKey: "set.accent.title", keywords: "vurgu renk accent color" },
  { id: "taskbar", tab: "gorunum", labelKey: "set.taskbar.title", keywords: "görev çubuğu taskbar dock hizalama gizle" },
  { id: "workspaces", tab: "gorunum", labelKey: "set.ws.panel", keywords: "masaüstü çalışma alanı workspace sanal çoklu" },
  { id: "shortcuts", tab: "gorunum", labelKey: "set.shortcuts.title", keywords: "kısayol masaüstü shortcuts simgeleri" },
  { id: "icons", tab: "gorunum", labelKey: "set.icons.title", keywords: "simge ikon icons uygulama simgeleri" },
  { id: "language", tab: "gorunum", labelKey: "set.lang", keywords: "dil language çeviri locale arayüz dili" },
  { id: "user", tab: "kullanici", labelKey: "set.user.panel", keywords: "kullanıcı user isim ad" },
  { id: "keyboard", tab: "kullanici", labelKey: "set.kb.label", keywords: "klavye keyboard düzen layout tuş" },
  { id: "ai", tab: "ai", labelKey: "set.ai.panel", keywords: "yapay zeka ai sağlayıcı provider ollama openai puter" },
  { id: "models", tab: "ai", labelKey: "set.ai.models.panel", keywords: "model modeller endpoints uç nokta ollama" },
  { id: "storage", tab: "depo", labelKey: "set.disk.panel", keywords: "depolama disk storage yedek backup kalıcı" },
  { id: "app-install", tab: "uygulamalar", labelKey: "set.app.panel", keywords: "uygulama kur install paket package bapp ekle" },
  { id: "signing", tab: "uygulamalar", labelKey: "set.sign.panel", keywords: "imza yayıncı güven anahtar key sign trust" },
  { id: "ready-apps", tab: "uygulamalar", labelKey: "set.ready.panel", keywords: "hazır uygulamalar ready örnek mağaza" },
  { id: "installed-apps", tab: "uygulamalar", labelKey: "set.apps.panel", keywords: "kurulu uygulamalar installed kaldır uninstall" },
  { id: "update", tab: "update", labelKey: "set.update.panel", keywords: "güncelleme update sürüm version yükseltme" },
  { id: "host-update", tab: "update", labelKey: "set.update.hostTitle", keywords: "ana bilgisayar host paket packages zamanlanmış timer sıklık frequency denetim" },
  { id: "about", tab: "hakkinda", labelKey: "win.settings.system", keywords: "hakkında about sürüm version sistem system künye nebula" },
];
const SETTINGS_TAB_LABEL_KEYS: Record<Tab, string> = {
  home: "win.settings.title",
  gorunum: "set.tab.view",
  ai: "set.tab.ai",
  uygulamalar: "set.tab.apps",
  kullanici: "set.tab.user",
  depo: "set.tab.storage",
  update: "set.tab.update",
  hakkinda: "set.tab.about",
};

export function Settings({ win }: { win: WindowState }) {
  const t = useT();
  const { settings, patchAI, patchSettings, hardReset, notify, setFs } = useOS();
  const [tab, setTab] = useState<Tab>((win.props?.tab as Tab) ?? "home");
  const [homeQuery, setHomeQuery] = useState("");
  const [pendingJump, setPendingJump] = useState<{ tab: Tab; id: string } | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [upd, setUpd] = useState<{ status: "idle" | "checking" | "latest" | "available" | "offline"; info?: UpdateInfo }>({ status: "idle" });

  async function runUpdateCheck() {
    setUpd({ status: "checking" });
    const info = await checkUpdate(pkg.version);
    setUpd(info ? { status: "available", info } : { status: "offline" });
  }

  /* Ana bilgisayar paket denetimi (zamanlanmış timer + elle denetim) */
  const hostLocal = runtimeApiBase() === BABELD_API;
  const [hostUpd, setHostUpd] = useState<HostUpdateReport | null>(null);
  const [hostLoading, setHostLoading] = useState(false);
  const [hostChecking, setHostChecking] = useState(false);
  const [hostError, setHostError] = useState<string | null>(null);
  const hostTried = useRef(false);
  const refreshHostUpd = () => {
    setHostLoading(true);
    void fetchBabeldUpdate().then(setHostUpd).finally(() => setHostLoading(false));
  };
  useEffect(() => {
    if (tab !== "update" || hostTried.current || !hostLocal) return;
    hostTried.current = true;
    refreshHostUpd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, hostLocal]);
  async function runHostCheckNow() {
    if (hostChecking) return;
    setHostChecking(true);
    setHostError(null);
    try {
      const r = await runBabeldUpdateCheck();
      if (!r.ok) setHostError(r.error || "error");
      else if (r.report) {
        setHostUpd(r.report);
        if (shouldNotifyUpdate(r.report, readNotifiedCheckedAt())) {
          markNotifiedCheckedAt(r.report.checkedAt!);
          notify(t("update.hostNotifyT"), t("update.hostNotifyB", { n: r.report.upgradable ?? 0 }), "⬆️", "info");
        }
      }
    } finally {
      setHostChecking(false);
    }
  }
  const [hostFreqBusy, setHostFreqBusy] = useState(false);
  async function setHostFrequency(freq: UpdateFrequency) {
    if (hostFreqBusy || freq === hostUpd?.frequency) return;
    setHostFreqBusy(true);
    setHostError(null);
    try {
      const r = await setBabeldUpdateFrequency(freq);
      if (!r.ok) setHostError(r.error || "error");
      else if (r.report) setHostUpd(r.report);
    } finally {
      setHostFreqBusy(false);
    }
  }
  const [test, setTest] = useState<string>("");
  const [testing, setTesting] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelsStatus, setModelsStatus] = useState("");
  const [modelsBusy, setModelsBusy] = useState(false);
  const modelRequest = useRef(0);
  const [ollamaOk, setOllamaOk] = useState<boolean | null>(null);
  const [persistence, setPersistence] = useState<PersistenceStatus | "loading">("loading");
  const [requestingStorage, setRequestingStorage] = useState(false);
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const fs = useOS((s) => s.fs);
  const customApps = useCustom((s) => s.apps);
  const setShortcut = useCustom((s) => s.setShortcut);
  const identity = useTrust((s) => s.identity);
  const trusted = useTrust((s) => s.trusted);
  const revoked = useTrust((s) => s.revoked);
  const [publisherName, setPublisherName] = useState("");
  const [signingBusy, setSigningBusy] = useState(false);
  const importKey = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".bkey,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then(async (text) => {
        const result = await importTrustedKey(text);
        notify(result.ok ? t("set.sign.added.t") : t("set.sign.addFail"), result.message, result.ok ? "ok" : "err");
      });
    });
    input.click();
  };
  const diskStatus = useOS((s) => s.diskStatus);
  const usage = diskUsage(fs);
  let storedSize = 0;
  try { storedSize = (localStorage.getItem("babelos.fs.v1") ?? "").length; } catch { /* depolama erişimi engellenmiş */ }

  useEffect(() => {
    if (tab === "ai") void ollamaAlive(settings.ai).then(setOllamaOk);
  }, [settings.ai, tab]);

  useEffect(() => {
    if (tab !== "depo") return;
    let cancelled = false;
    setPersistence("loading");
    void persistenceStatus(navigator.storage).then(value => { if (!cancelled) setPersistence(value); });
    void storageEstimate(navigator.storage).then(value => { if (!cancelled) setEstimate(value); });
    return () => { cancelled = true; };
  }, [tab]);

  useEffect(() => {
    modelRequest.current++;
    setModels([]);
    setModelsStatus("");
    setModelsBusy(false);
  }, [settings.ai.ollamaUrl]);

  const discoverModels = async () => {
    const id = ++modelRequest.current;
    setModelsBusy(true);
    setModelsStatus("");
    try {
      const result = await listOllamaModels(settings.ai);
      if (id !== modelRequest.current) return;
      setModels(result);
      setModelsStatus(result.length ? t("set.models.count", { count: result.length }) : t("set.models.none"));
    } catch {
      if (id !== modelRequest.current) return;
      setModels([]);
      setModelsStatus(t("set.models.err"));
    } finally {
      if (id === modelRequest.current) setModelsBusy(false);
    }
  };

  const requestStorage = async () => {
    setRequestingStorage(true);
    setPersistence(await requestPersistence(navigator.storage));
    setRequestingStorage(false);
  };

  const runTest = async () => {
    setTesting(true);
    setTest("");
    const res = await chatOnce(settings.ai, [{ role: "user", content: "Tek cümle: BabelOS çalışıyor mu? Türkçe yanıtla." }]);
    setTest(`${res.error ? "⚠ " + res.error + "\n" : "✓ "}${providerLabel(res.provider)} · ${res.model} · ${res.ms} ms\n\n${res.text}`);
    notify(t("set.ai.test.t"), res.error || t("set.ai.test.b", { provider: providerLabel(res.provider) }), "🜁", res.error ? "warn" : "ok");
    setTesting(false);
  };

  /* Ayarlar araması: eşleşen panel/alanları çöz; tıklamada doğru sekmeye + panele atla. */
  const searchResults = filterSettingsSearch(
    SETTINGS_SEARCH_INDEX.map((e) => ({ ...e, label: e.id === "installed-apps" ? t(e.labelKey, { count: customApps.length }) : t(e.labelKey) })),
    homeQuery,
  );
  const jumpToEntry = (entry: (typeof searchResults)[number]) => {
    setPendingJump({ tab: entry.tab, id: entry.id });
    setTab(entry.tab);
    setHomeQuery("");
  };
  useEffect(() => {
    if (!pendingJump || pendingJump.tab !== tab) return;
    const target = document.querySelector<HTMLElement>(`[data-settings-target="${pendingJump.id}"]`);
    setPendingJump(null);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    target.classList.add("settings-jump-flash");
    window.setTimeout(() => target.classList.remove("settings-jump-flash"), 1700);
  }, [pendingJump, tab]);
  const searchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchResults[0]) { e.preventDefault(); jumpToEntry(searchResults[0]); }
    else if (e.key === "Escape") setHomeQuery("");
  };
  const renderSearchResults = (dropdown: boolean) => (homeQuery.trim() ? (
    <div className={`win-settings-results${dropdown ? " is-dropdown" : ""}`} data-settings-results role="listbox" aria-label={t("win.settings.search.results")}>
      <div className="win-settings-results-title">{t("win.settings.search.results")}</div>
      {searchResults.length === 0 ? (
        <div className="win-settings-results-none">{t("win.settings.search.none")}</div>
      ) : searchResults.map((e) => (
        <button key={e.id} type="button" data-settings-result={e.id} onMouseDown={(ev) => ev.preventDefault()} onClick={() => jumpToEntry(e)}>
          <span>{e.label}</span><small>{t(SETTINGS_TAB_LABEL_KEYS[e.tab])}</small>
        </button>
      ))}
    </div>
  ) : null);

  const chooseCategory = (category: SettingsCategory) => {
    if (category.tab) { setTab(category.tab); return; }
    if (category.control) { useOS.getState().openApp("control", { tab: category.control }); return; }
    if (category.app === "spotlight") { useOS.setState({ spotlight: true }); return; }
    if (category.app) useOS.getState().openApp(category.app);
  };

  return (
    <div className="win-settings-shell h-full">
      {tab === "home" ? (
        <section className="win-settings-home" aria-label={t("win.settings.title")}>
          <h1>{t("win.settings.title")}</h1>
          <label className="win-settings-search"><Search aria-hidden="true" size={18} /><input aria-label={t("win.settings.search")} placeholder={t("win.settings.search")} value={homeQuery} onChange={(e) => setHomeQuery(e.target.value)} onKeyDown={searchKeyDown} /></label>
          {renderSearchResults(false)}
          <div className="win-settings-grid">
            {SETTINGS_CATEGORIES.filter(({ titleKey, descKey }) => settingsTextMatches(`${t(titleKey)} ${t(descKey)}`, homeQuery)).map(({ id, titleKey, descKey, Icon, ...rest }) => (
              <button key={id} className="win-settings-category" onClick={() => chooseCategory({ id, titleKey, descKey, Icon, ...rest })}>
                <Icon aria-hidden="true" className="win-settings-icon" strokeWidth={1.7} />
                <span><b>{t(titleKey)}</b><small>{t(descKey)}</small></span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="win-settings-detail-shell">
          <header className="win-settings-detail-head">
            <button aria-label={t("win.settings.back")} onClick={() => setTab("home")}><span aria-hidden="true">←</span> {t("win.settings.back")}</button>
            <h1>{t("win.settings.title")}</h1>
            <div className="win-settings-search-wrap"><label className="win-settings-search"><Search aria-hidden="true" size={17} /><input aria-label={t("win.settings.search")} placeholder={t("win.settings.search")} value={homeQuery} onChange={(e) => setHomeQuery(e.target.value)} onKeyDown={searchKeyDown} onFocus={() => setSearchFocused(true)} onBlur={() => window.setTimeout(() => setSearchFocused(false), 140)} /></label>{searchFocused && renderSearchResults(true)}</div>
          </header>
          <div className="win-settings-detail">
            <nav className="win-settings-side" aria-label={t("win.settings.categories")}>
              {SETTINGS_CATEGORIES.filter(c => (c.tab || c.control) && settingsTextMatches(`${t(c.titleKey)} ${t(c.descKey)}`, homeQuery)).map(({ id, titleKey, descKey, Icon, ...rest }) => (
                <button key={id} aria-label={t(titleKey)} onClick={() => chooseCategory({ id, titleKey, descKey, Icon, ...rest })}>
                  <Icon aria-hidden="true" size={17} /><span>{t(titleKey)}</span>
                </button>
              ))}
              {settingsTextMatches(t("set.tab.ai"), homeQuery) && <button aria-label={t("set.tab.ai")} onClick={() => setTab("ai")}><Shield size={17}/><span>{t("set.tab.ai")}</span></button>}
              {settingsTextMatches(t("set.tab.storage"), homeQuery) && <button aria-label={t("set.tab.storage")} onClick={() => setTab("depo")}><Monitor size={17}/><span>{t("set.tab.storage")}</span></button>}
            </nav>
            <main className="win-settings-content">
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {tab === "ai" && (
          <>
            <div data-settings-target="ai"><Panel title={t("set.ai.panel")}>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { id: "auto", title: t("set.prov.auto.t"), desc: t("set.prov.auto.d") },
                  { id: "ollama", title: t("set.prov.ollama.t"), desc: t("set.prov.ollama.d") },
                  { id: "local", title: t("set.prov.local.t"), desc: t("set.prov.local.d") },
                  { id: "puter", title: t("set.prov.puter.t"), desc: t("set.prov.puter.d") },
                  { id: "openai", title: t("set.prov.openai.t"), desc: t("set.prov.openai.d") },
                ].map((p) => (
                  <button
                    key={p.id}
                    disabled={Boolean(settings.ai.localOnly && ["puter", "openai"].includes(p.id))}
                    onClick={() => patchAI({ provider: p.id as typeof settings.ai.provider })}
                    className={`rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-35 ${settings.ai.provider === p.id ? "border-violet-400/60 bg-violet-500/15" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]"}`}
                  >
                    <div className="text-[13px] font-semibold text-white/90">{p.title}</div>
                    <div className="mt-1 text-[11.5px] leading-snug text-white/45">{p.desc}</div>
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Btn variant="primary" onClick={() => void runTest()} disabled={testing}>
                  {testing ? t("set.test.busy") : t("set.test")}
                </Btn>
                <span className={`rounded-full px-2.5 py-1 text-[11px] ${ollamaOk ? "bg-emerald-500/15 text-emerald-300" : "bg-white/[0.06] text-white/40"}`}>
                  {t("set.ollama", { state: ollamaOk ? t("set.ollama.ok") : t("set.ollama.off") })}
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] ${getPuter()?.ai ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                  {t("set.puter", { state: getPuter()?.ai ? t("set.puter.on") : t("set.puter.off") })}
                </span>
              </div>
              <label className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.05] p-3 text-[11.5px] text-white/75">
                <input type="checkbox" checked={settings.ai.localOnly ?? false} onChange={(e) => patchAI({ localOnly: e.target.checked })} />
                <span><b>{t("set.ai.localOnly")}</b><span className="mt-1 block text-white/45">{t("set.ai.localOnlyHint")}</span></span>
              </label>
              {test && <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] p-3 font-mono text-[11.5px] text-emerald-100/80">{test}</pre>}
            </Panel></div>

            <div data-settings-target="models"><Panel title={t("set.ai.models.panel")}>
              <div className="grid gap-3 sm:grid-cols-2">
                {settings.ai.provider === "puter" && <Field label={t("set.f.puterModel")} value={settings.ai.puterModel} onChange={(v) => patchAI({ puterModel: v })} mono />}
                {settings.ai.provider === "ollama" && (
                  <>
                    <Field label={t("set.f.ollamaUrl")} value={settings.ai.ollamaUrl} onChange={(v) => patchAI({ ollamaUrl: v })} mono />
                    <Field label={t("set.f.ollamaModel")} value={settings.ai.ollamaModel} onChange={(v) => patchAI({ ollamaModel: v })} mono />
                    <div className="sm:col-span-2 space-y-2">
                      <Btn size="sm" onClick={() => void discoverModels()} disabled={modelsBusy}>{modelsBusy ? t("set.models.busy") : t("set.models.list")}</Btn>
                      <div role="status" className="text-xs text-white/60">{modelsStatus}</div>
                      {models.length > 0 && <label className="block text-xs text-white/70">{t("set.models.pick")}
                        <select aria-label={t("set.models.pick")} value={models.includes(settings.ai.ollamaModel) ? settings.ai.ollamaModel : ""} onChange={e => { if (e.target.value) patchAI({ ollamaModel: e.target.value }); }} className="mt-1 block w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-white">
                          <option value="">{t("set.models.choose")}</option>
                          {models.map(model => <option key={model} value={model}>{model}</option>)}
                        </select>
                      </label>}
                      <p className="text-xs text-white/50">{t("set.models.hint")}</p>
                    </div>
                  </>
                )}
                {settings.ai.provider === "openai" && (
                  <>
                    <Field label={t("set.f.endpoint")} value={settings.ai.baseUrl} onChange={(v) => patchAI({ baseUrl: v })} mono placeholder="https://api.groq.com/openai/v1" />
                    <Field label={t("set.f.model")} value={settings.ai.openaiModel} onChange={(v) => patchAI({ openaiModel: v })} mono placeholder={t("set.f.modelId.ph")} />
                    <Field label={t("set.f.key")} value={settings.ai.apiKey} onChange={(v) => patchAI({ apiKey: v })} type="password" mono />
                  </>
                )}
                <Field label={t("set.f.temp")} value={String(settings.ai.temperature)} onChange={(v) => patchAI({ temperature: Number(v) || 0.7 })} />
                <label className="flex items-center gap-2 self-end rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[12.5px] text-white/70">
                  <input type="checkbox" checked={settings.ai.tts} onChange={(e) => patchAI({ tts: e.target.checked })} />
                  {t("set.tts")}
                </label>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-white/35">{t("set.ai.footer")}</p>
            </Panel></div>
          </>
        )}

        {tab === "gorunum" && (
          <div className="grid items-start gap-7 p-1 md:grid-cols-[1.3fr_1fr]">
            <div data-settings-target="theme"><Panel title={t("set.theme.panel")}>
              <Segmented
                value={settings.theme}
                onChange={(v) => patchSettings({ theme: v })}
                options={[
                  { value: "dark", label: t("set.theme.dark") },
                  { value: "light", label: t("set.theme.light") },
                  { value: "system", label: t("set.theme.system") },
                ]}
              />
              <p className="mt-2.5 text-[11px] leading-relaxed text-white/55">{t("set.theme.note")}</p>
            </Panel></div>
            <div data-settings-target="accent"><Panel title={t("set.accent.title")}>
              <div role="group" aria-label={t("set.accent.title")} className="flex flex-wrap gap-2">
                {ACCENT_COLORS.map(({ value, labelKey }) => <button key={value} type="button" title={t(labelKey)} aria-label={t(labelKey)} aria-pressed={settings.accent === value}
                  onClick={() => patchSettings({ accent: value })}
                  className="grid size-9 place-items-center rounded-full border-2 border-white/25 transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  style={{ backgroundColor: value, outline: settings.accent === value ? `2px solid ${value}` : undefined, outlineOffset: 3 }}>
                  {settings.accent === value && <span aria-hidden="true" className="text-sm font-bold text-white">✓</span>}
                </button>)}
              </div>
              <label className="mt-4 flex items-center justify-between gap-3 text-xs text-white/75">
                {t("set.accent.custom")}
                <input type="color" aria-label={t("set.accent.custom")} value={/^#[\da-f]{6}$/i.test(settings.accent) ? settings.accent : "#7c5cff"}
                  onChange={e => patchSettings({ accent: e.target.value })} className="size-9 cursor-pointer rounded-md border border-white/20 bg-transparent p-0.5" />
              </label>
              <p className="mt-3 text-[11px] leading-relaxed text-white/55">{t("set.accent.hint")}</p>
            </Panel></div>
            <div data-settings-target="taskbar"><Panel title={t("set.taskbar.title")}>
              <Segmented
                value={settings.dockAlignment ?? "center"}
                onChange={(v) => patchSettings({ dockAlignment: v as "left" | "center" })}
                options={[
                  { value: "left", label: t("set.taskbar.left") },
                  { value: "center", label: t("set.taskbar.center") },
                ]}
              />
              <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 text-sm">
                {t("set.taskbar.autohide")}
                <input type="checkbox" role="switch" className="desktop-switch" checked={settings.dockAutoHide ?? false}
                  onChange={e => patchSettings({ dockAutoHide: e.target.checked })} />
              </label>
              <p className="mt-2.5 text-[11px] leading-relaxed text-white/55">{t("set.taskbar.hint")}</p>
            </Panel></div>
            <div data-settings-target="workspaces"><Panel title={t("set.ws.panel")}>
              <Segmented
                value={String(settings.workspaces ?? 1)}
                onChange={(v) => patchSettings({ workspaces: Number(v) })}
                options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))}
              />
              <p className="mt-2.5 text-[11px] leading-relaxed text-white/55">{t("set.ws.note")}</p>
            </Panel></div>
            <Appearance />
            <div data-settings-target="shortcuts"><Panel title={t("set.shortcuts.title")}>
              <p className="mb-3 text-[11px] leading-relaxed text-white/55">{t("set.shortcuts.hint")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[...DESKTOP_SHORTCUTS.map(id => ({ id, name: id === "computer" ? t("files.nav.computer") : t(`app.${id}`) })),
                  ...customApps.map(app => ({ id: `custom:${app.id}`, name: app.name }))].map(shortcut => {
                  const hidden = (settings.hiddenDesktopShortcuts ?? []).includes(shortcut.id);
                  return <label key={shortcut.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-2.5 text-xs">
                    <span className="min-w-0 truncate">{shortcut.name}</span>
                    <input type="checkbox" role="switch" aria-label={t("set.shortcuts.visible", { name: shortcut.name })} className="desktop-switch" checked={!hidden}
                      onChange={e => {
                        const next = new Set(settings.hiddenDesktopShortcuts ?? []);
                        if (e.target.checked) next.delete(shortcut.id); else next.add(shortcut.id);
                        patchSettings({ hiddenDesktopShortcuts: [...next] });
                      }} />
                  </label>;
                })}
              </div>
            </Panel></div>
            <div data-settings-target="icons"><Panel title={t("set.icons.title")}>
              <p className="mb-3 text-[11px] leading-relaxed text-white/55">{t("set.icons.hint")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {APPS.map(app => {
                  const selected = settings.appIconOverrides?.[app.id] ?? app.id;
                  return <label key={app.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.025] p-2">
                    <span className="min-w-0 flex-1 truncate text-xs">{t(`app.${app.id}`)}</span>
                    <select aria-label={t("set.icons.for", { name: t(`app.${app.id}`) })} value={selected}
                      onChange={e => {
                        const next = { ...(settings.appIconOverrides ?? {}) };
                        if (e.target.value === app.id) delete next[app.id]; else next[app.id] = e.target.value;
                        patchSettings({ appIconOverrides: next });
                      }} className="max-w-[55%] rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white">
                      <option value={app.id}>{t("set.icons.default")}</option>
                      {APP_ICON_IDS.filter(iconId => iconId !== app.id).map(iconId => <option key={iconId} value={iconId}>{iconId}</option>)}
                    </select>
                  </label>;
                })}
              </div>
            </Panel></div>
            <div data-settings-target="language"><label className="block">
              <span className="mb-3 block text-[15px] font-semibold">{t("set.lang")}</span>
              <select
                value={settings.locale}
                onChange={(e) => patchSettings({ locale: e.target.value })}
                className="w-full max-w-sm rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-sm text-slate-100"
              >
                {LOCALES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.code}) {CURATED.includes(l.code) ? `· ${t("l.curated")}` : isLearned(l.code) ? `· ${t("l.learned")}` : ""}
                  </option>
                ))}
              </select>
              <span className="mt-2.5 block text-xs leading-relaxed text-white/60">{t("set.lang.hint")}</span>
            </label></div>
          </div>
        )}

        {tab === "kullanici" && (
          <div data-settings-target="user"><Panel title={t("set.user.panel")}>
            <Field label={t("set.user.name")} value={settings.user} onChange={(v) => patchSettings({ user: v })} />
            <div data-settings-target="keyboard"><label className="mt-4 block">
              <span className="mb-3 block text-[15px] font-semibold">{t("set.kb.label")}</span>
              <select
                value={settings.kbLayout}
                onChange={(e) => patchSettings({ kbLayout: e.target.value })}
                className="w-full max-w-sm rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-sm text-slate-100"
              >
                {!KB_LAYOUT_CHOICES.some((c) => c.code === settings.kbLayout) && (
                  <option value={settings.kbLayout}>{settings.kbLayout}</option>
                )}
                {KB_LAYOUT_CHOICES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label} ({c.code})
                  </option>
                ))}
              </select>
              <span className="mt-2.5 block text-xs leading-relaxed text-white/60">{t("set.kb.hint")}</span>
            </label></div>
            <div className="mt-3 text-[12px] text-white/45">{t("set.user.hint")}</div>
          </Panel></div>
        )}

        {tab === "depo" && (
          <>
            <div data-settings-target="storage"><Panel title={t("set.disk.panel")}>
              <div className="space-y-1.5 text-[12.5px] text-white/60">
                {diskStatus !== "ready" && <div role="note">{t("set.disk.temporary")}</div>}
                <div>{t("set.disk.usage", { files: usage.files ?? 0, dirs: usage.dirs ?? 0, bytes: formatBytes(usage.bytes ?? 0) })}</div>
                <div>{t("set.disk.json", { chars: storedSize.toLocaleString() })}</div>
                <div>{t("set.disk.backupInfo")}</div>
              </div>
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-relaxed text-white/70">
                <div role="status">{t("set.persist", { state: { loading: t("set.persist.checking"), persistent: t("set.persist.granted"), "best-effort": t("set.persist.besteffort"), unsupported: t("set.persist.unsupported"), error: t("set.persist.error") }[persistence] })}</div>
                <div>{estimate ? t("set.disk.estimate", { usage: formatBytes(estimate.usage), quota: formatBytes(estimate.quota) }) : t("set.disk.estimateNone")}</div>
                <p className="mt-1">{t("set.disk.estimateNote")}</p>
                <Btn size="sm" onClick={() => void requestStorage()} disabled={persistence === "loading" || persistence === "persistent" || requestingStorage}>
                  {requestingStorage ? t("set.disk.askBusy") : t("set.disk.ask")}
                </Btn>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn
                  disabled={diskStatus !== "ready"}
                  onClick={() => {
                    const dump = JSON.stringify(fs, null, 2);
                    const blob = new Blob([dump], { type: "application/json" });
                    if (blob.size > MAX_DISK_BACKUP_BYTES) notify(t("set.disk.big.t"), t("set.disk.big.b"), "⚠", "warn");
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(blob);
                    a.download = "babel-disk.json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
                  }}
                >
                  {t("set.disk.backup")}
                </Btn>
                <label className="inline-flex cursor-pointer items-center rounded-xl border border-white/10 bg-white/[0.07] px-3 py-2 text-xs text-white/80 hover:bg-white/10">
                  {t("set.disk.restore")}
                  <input type="file" accept=".json,application/json" className="sr-only" aria-label={t("set.disk.restore")} onChange={async e => {
                    const input = e.currentTarget;
                    const file = input.files?.[0];
                    input.value = "";
                    if (!file) return;
                    try {
                      if (file.size > MAX_DISK_BACKUP_BYTES) throw new Error(t("set.disk.tooBig"));
                      const root = parseDiskBackup(await file.text());
                      if (!confirm(t("set.disk.restoreConfirm"))) return;
                      if (setFs(root)) notify(t("set.disk.restored.t"), t("set.disk.restored.b"), "💾", "ok");
                    } catch (error) {
                      notify(t("set.disk.restoreFail.t"), error instanceof Error ? error.message : t("set.disk.restoreFail.b"), "⚠", "err");
                    }
                  }} />
                </label>
                <Btn
                  variant="danger"
                  disabled={diskStatus !== "ready"}
                  onClick={() => {
                    if (confirm(t("set.disk.resetConfirm"))) hardReset();
                  }}
                >
                  {t("set.disk.reset")}
                </Btn>
              </div>
            </Panel></div>
          </>
        )}

        {tab === "uygulamalar" && (
          <>
            <div data-settings-target="app-install"><Panel title={t("set.app.panel")}>
              <p className="mb-3 text-[12px] leading-snug text-white/50">{t("set.app.intro")}</p>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={() => pickPackageFile()}>{t("set.app.pick")}</Btn>
                <Btn onClick={() => pickPackageFile()}>{t("set.app.open")}</Btn>
                <Btn onClick={() => {
                  const demo = createPackage({
                    id: "ornek-not-defteri",
                    name: "Örnek Not Defteri",
                    icon: "📝",
                    desc: "Kurulumu denemek için üretilmiş örnek BabelOS uygulaması.",
                    html: `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Örnek Not Defteri</title><style>body{font-family:system-ui,sans-serif;background:#0c1020;color:#e8ebf7;padding:20px}textarea{width:100%;height:60vh;background:#0008;color:inherit;border:1px solid #ffffff22;border-radius:12px;padding:12px;font:inherit}</style></head><body><h1>📝 Not Defteri</h1><p>Yazdıkların bu uygulamanın kendi alanında saklanır.</p><textarea id="n" placeholder="Bir şeyler yaz..."></textarea><script>const n=document.getElementById("n");n.value=localStorage.getItem("demo.note")||"";n.oninput=()=>localStorage.setItem("demo.note",n.value);</script></body></html>`,
                    shortcut: true,
                    provider: "BabelOS örnek paketi",
                  });
                  if (demo.ok && demo.app) downloadPackage(demo.app);
                  else notify(t("set.app.demoFail"), demo.error?.message ?? "", "err");
                }}>{t("set.app.demoDl")}</Btn>
              </div>
            </Panel></div>

            <div data-settings-target="signing"><Panel title={t("set.sign.panel")}>
              <p className="mb-3 text-[12px] leading-snug text-white/50">{t("set.sign.intro")}</p>
              {!identity ? (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[11px] text-white/55">{t("set.sign.name")}
                    <input aria-label={t("set.sign.name")} value={publisherName} onChange={(e) => setPublisherName(e.target.value)} placeholder="ör. Babel Studios"
                      className="mt-1 block w-48 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-[12px] text-white/80" />
                  </label>
                  <Btn variant="primary" disabled={signingBusy || !publisherName.trim()} onClick={() => {
                    setSigningBusy(true);
                    void useTrust.getState().createIdentity(publisherName).then((id) => {
                      notify(t("set.sign.created.t"), `${id.name} · ${id.keyId.slice(0, 16)}…`, "🔏", "ok");
                      setPublisherName("");
                    }).catch((e: unknown) => notify(t("set.sign.createFail.t"), e instanceof Error ? e.message : t("set.sign.createFail.b"), "err"))
                      .finally(() => setSigningBusy(false));
                  }}>{signingBusy ? t("set.sign.creating") : t("set.sign.create")}</Btn>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5">
                  <span aria-hidden="true">🔏</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-emerald-100">{identity.name}</div>
                    <div className="truncate font-mono text-[10.5px] text-emerald-200/60">{identity.keyId}</div>
                  </div>
                  <Btn size="sm" onClick={() => { downloadPublisherKey(identity); notify(t("set.sign.keyDl.t"), t("set.sign.keyDl.b"), "🔏", "ok"); }}>{t("set.sign.downloadPub")}</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => useTrust.getState().forgetIdentity()}>{t("set.sign.forget")}</Btn>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Btn size="sm" onClick={importKey}>{t("set.sign.addTrusted")}</Btn>
                <span className="text-[11px] text-white/35">{t("set.sign.trustedCount", { count: trusted.length })}</span>
              </div>
              {trusted.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {trusted.map((key) => (
                    <li key={key.keyId} className="flex items-center gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] text-white/60">
                      <span className="flex-1 truncate">{key.name} <span className="font-mono text-white/30">{key.keyId.slice(0, 16)}…</span></span>
                      <Btn size="sm" variant="ghost" onClick={() => useTrust.getState().revoke(key.keyId)}>{t("set.sign.untrust")}</Btn>
                      <Btn size="sm" variant="danger" onClick={() => {
                        if (!confirm(t("set.sign.revokeConfirm", { name: key.name }))) return;
                        const result = useTrust.getState().revokeKey(key);
                        notify(result.ok ? t("set.sign.revoked.t") : t("set.sign.revokeFail"), result.message, result.ok ? "warn" : "err");
                      }}>{t("set.sign.revoke")}</Btn>
                    </li>
                  ))}
                </ul>
              )}
            </Panel></div>

            <Panel title={t("set.revoke.panel", { count: revoked.length })}>
              <p className="mb-2 text-[12px] leading-snug text-white/50">{t("set.revoke.intro")}</p>
              {!revoked.length && <div className="text-[11.5px] text-white/35">{t("set.revoke.none")}</div>}
              <ul className="space-y-1">
                {revoked.map((entry) => (
                  <li key={entry.keyId} className="flex flex-wrap items-center gap-2 rounded-lg border border-red-400/25 bg-red-500/10 px-2 py-1 text-[11px] text-red-100">
                    <span className="flex-1 truncate">{entry.name} <span className="font-mono text-red-200/50">{entry.keyId.slice(0, 16)}…</span></span>
                    <span className="text-red-200/50">{entry.source === "imported" ? t("set.revoke.imported") : t("set.revoke.local")}</span>
                    <Btn size="sm" variant="ghost" onClick={() => useTrust.getState().unrevoke(entry.keyId)}>{t("set.revoke.undo")}</Btn>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                {identity && revoked.length > 0 && (
                  <Btn size="sm" onClick={() => {
                    const keys = revoked.map((entry) => ({ keyId: entry.keyId, name: entry.name }));
                    void signRevocationFile(createRevocationFile(identity, keys), identity)
                      .then((file) => { downloadRevocationFile(file); notify(t("set.revoke.dl.t"), t("set.revoke.dl.b", { count: file.keys.length }), "🚫", "ok"); })
                      .catch(() => notify(t("set.revoke.dlFail.t"), t("set.revoke.dlFail.b"), "err"));
                  }}>{t("set.revoke.download")}</Btn>
                )}
                <Btn size="sm" onClick={() => {
                  const input = document.createElement("input");
                  input.type = "file";
                  input.accept = ".brev,application/json";
                  input.addEventListener("change", () => {
                    const file = input.files?.[0];
                    if (!file) return;
                    void file.text().then(async (text) => {
                      if (!confirm(t("set.revoke.importConfirm"))) return;
                      const result = await importRevocationFile(text);
                      notify(result.ok ? t("set.revoke.processed.t") : t("set.revoke.rejected.t"), result.message, result.ok ? (result.added ? "warn" : "ok") : "err");
                    });
                  });
                  input.click();
                }}>{t("set.revoke.importBtn")}</Btn>
                {identity && !revoked.some((entry) => entry.keyId === identity.keyId) && (
                  <Btn size="sm" variant="danger" onClick={() => {
                    if (!confirm(t("set.revoke.selfConfirm", { name: identity.name }))) return;
                    const result = useTrust.getState().revokeKey({ keyId: identity.keyId, name: identity.name });
                    if (result.ok) useTrust.getState().forgetIdentity();
                    notify(result.ok ? t("set.revoke.selfRevoked.t") : t("set.sign.revokeFail"), result.message, result.ok ? "warn" : "err");
                  }}>{t("set.revoke.self")}</Btn>
                )}
              </div>
            </Panel>

            <div data-settings-target="ready-apps"><Panel title={t("set.ready.panel")}>
              <p className="mb-3 text-[12px] leading-snug text-white/50">{t("set.ready.intro")}</p>
              <div className="space-y-2">
                {READY_APPS.map((app) => {
                  const already = customApps.some((a) => a.id === app.id);
                  return (
                    <div key={app.id} data-ready-app={app.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                      <Glyph icon={app.icon} className="h-8 w-8 shrink-0 rounded-lg bg-white/10 text-[15px]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] font-semibold text-white/90">{app.name}</div>
                        <div className="truncate text-[10.5px] text-white/40">{app.desc}</div>
                      </div>
                      {already ? (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-200">{t("store.installed")}</span>
                      ) : (
                        <Btn size="sm" variant="primary" onClick={() => {
                          const saved = installReadyApp(app);
                          notify(saved ? t("forge.installed.t") : t("forge.partial.t"),
                            saved ? t("forge.installed.b", { name: app.name }) : t("forge.partial.b", { name: app.name }),
                            "⚗", saved ? "ok" : "warn");
                        }}>{t("set.ready.install")}</Btn>
                      )}
                    </div>
                  );
                })}
              </div>
            </Panel></div>

            <div data-settings-target="installed-apps"><Panel title={t("set.apps.panel", { count: customApps.length })}>
              {!customApps.length && <div className="text-[12px] text-white/40">{t("set.apps.empty")}</div>}
              <div className="space-y-2">
                {customApps.map((app) => (
                  <div key={app.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                    <Glyph icon={app.icon} className="h-8 w-8 shrink-0 rounded-lg bg-white/10 text-[15px]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-semibold text-white/90">{app.name}</div>
                      <div className="truncate text-[10.5px] text-white/40">
                        {app.source === "package" ? t("set.apps.source.package") : t("set.apps.source.factory")} · {app.provider} · /apps/{app.id}.html
                        {app.signature === "trusted" ? ` · ${t("ext.sig.trusted", { signer: app.signer ?? "?" })}` : app.signature === "valid" ? ` · ${t("ext.sig.valid", { signer: app.signer ?? "?" })}` : ""}
                      </div>
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-white/55">
                      <input type="checkbox" checked={app.shortcut !== false} onChange={(e) => setShortcut(app.id, e.target.checked)} />
                      {t("set.apps.shortcut")}
                    </label>
                    <Btn size="sm" variant="ghost" onClick={() => useOS.getState().openApp(`custom:${app.id}`)}>{t("set.apps.open")}</Btn>
                    <Btn size="sm" title={t("set.apps.share.title")} onClick={() => {
                      const pkg = createPackage({ id: app.id, name: app.name, icon: app.icon, html: app.html, desc: app.desc, provider: app.provider });
                      if (!pkg.ok || !pkg.app) { notify(t("set.apps.packFail"), pkg.error?.message ?? "", "err"); return; }
                      downloadPackage(pkg.app);
                      notify(t("forge.pkgDl.t"), t("forge.pkgDl.b"), "📦", "ok");
                    }}>{t("set.apps.share")}</Btn>
                    {identity && (
                      <Btn size="sm" title={t("set.apps.sign.title")} onClick={() => {
                        const pkg = createPackage({ id: app.id, name: app.name, icon: app.icon, html: app.html, desc: app.desc, provider: app.provider });
                        if (!pkg.ok || !pkg.app) { notify(t("set.apps.packFail"), pkg.error?.message ?? "", "err"); return; }
                        void signAndDownload(pkg.app, identity).then((signed) => {
                          notify(signed.ok ? t("set.apps.signed.t") : t("ext.signFailed.t"), signed.ok ? `${app.name} · ${identity.name}` : signed.error?.message ?? "", "🔏", signed.ok ? "ok" : "err");
                        });
                      }}>{t("set.apps.sign")}</Btn>
                    )}
                    <Btn size="sm" variant="danger" onClick={() => { if (confirm(t("ext.removeConfirm", { name: app.name }))) uninstallPackage(app.id); }}>{t("ext.remove")}</Btn>
                  </div>
                ))}
              </div>
            </Panel></div>
          </>
        )}

        {tab === "update" && (
          <div data-settings-target="update"><Panel title={t("set.update.panel")}>
            <div className="space-y-3" data-update-panel>
              <div className="flex items-center gap-2 text-[12.5px]">
                <span className="text-white/55">{t("set.update.current")}</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 font-mono text-[11.5px]">v{pkg.version}</span>
              </div>
              <div className="flex items-center gap-2">
                <Btn variant="primary" disabled={upd.status === "checking"} onClick={() => void runUpdateCheck()}>
                  {upd.status === "checking" ? t("set.update.checking") : t("set.update.check")}
                </Btn>
                {upd.status === "latest" && <span className="text-[12px] text-emerald-300">{t("set.update.latest")}</span>}
              </div>
              {upd.status === "offline" && (
                <div role="status" className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[12px] text-white/60">
                  {t("set.update.offline")}
                </div>
              )}
              {upd.status === "available" && upd.info && (
                <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3 text-[12px]" data-update-available>
                  <div className="font-semibold text-emerald-100">{t("set.update.available", { version: upd.info.version })}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <a className="underline hover:text-white" href={upd.info.url} target="_blank" rel="noreferrer">
                      {t("set.update.release")}
                    </a>
                    <button
                      className="underline hover:text-white"
                      onClick={() => { window.location.href = window.location.pathname + "?updated=" + Date.now(); }}
                    >
                      {t("set.update.reload")}
                    </button>
                  </div>
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-white/45">{t("set.update.note")}</p>
              <div data-settings-target="host-update"><div className="rounded-xl border border-white/10 bg-white/[0.04] p-3" data-host-update>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-white/90">{t("set.update.hostTitle")}</span>
                  <Btn size="sm" disabled={!hostLocal || hostChecking} onClick={() => void runHostCheckNow()}>
                    {hostChecking ? t("set.update.checking") : t("set.update.hostCheckNow")}
                  </Btn>
                </div>
                {!hostLocal ? (
                  <p role="status" className="mt-2 text-[12px] text-white/60">{t("set.update.hostWeb")}</p>
                ) : hostLoading && !hostUpd ? (
                  <p className="mt-2 text-[12px] text-white/55">{t("set.update.checking")}</p>
                ) : hostUpd && !hostUpd.available ? (
                  <p role="alert" className="mt-2 text-[12px] text-amber-200">{t("set.update.hostUnavailable")}</p>
                ) : hostUpd ? (
                  <div className="mt-2 space-y-1.5 text-[12px] text-white/70">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-white/50">{t("set.update.hostLast")}:</span>
                      <span>{hostUpd.checkedAt ? new Date(hostUpd.checkedAt * 1000).toLocaleString(settings.locale) : t("set.update.hostNever")}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] ${hostUpd.timerEnabled ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-white/60"}`}>
                        {hostUpd.timerEnabled ? t("set.update.hostTimerOn") : t("set.update.hostTimerOff")}
                      </span>
                    </div>
                    <p role="status" className={hostUpd.upgradable === null ? "text-white/55" : hostUpd.upgradable === 0 ? "text-emerald-300" : "text-amber-200"}>
                      {hostUpd.upgradable === null
                        ? t("set.update.hostUnknown")
                        : hostUpd.upgradable === 0
                          ? t("set.update.hostUpToDate")
                          : t("set.update.hostPending", { n: hostUpd.upgradable })}
                    </p>
                  </div>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={t("set.update.hostFreq")}>
                  <span className="text-white/50">{t("set.update.hostFreq")}:</span>
                  {(["off", "6h", "daily", "weekly"] as const).map((f) => (
                    <button key={f} type="button" disabled={!hostLocal || hostFreqBusy || !hostUpd?.available}
                      aria-pressed={hostUpd?.frequency === f}
                      onClick={() => void setHostFrequency(f)}
                      className={`rounded-full px-2.5 py-1 text-[11px] ${hostUpd?.frequency === f ? "bg-violet-500/30 text-white" : "bg-white/10 text-white/65 hover:bg-white/15"}`}>
                      {t(f === "off" ? "set.update.hostFreqOff" : f === "6h" ? "set.update.hostFreq6h" : f === "daily" ? "set.update.hostFreqDaily" : "set.update.hostFreqWeekly")}
                    </button>
                  ))}
                  {hostFreqBusy && <span className="text-white/45">{t("set.update.checking")}</span>}
                </div>
                {hostError && <p role="alert" className="mt-2 text-[12px] text-amber-200">{hostError}</p>}
              </div></div>
            </div>
          </Panel></div>
        )}

        {tab === "hakkinda" && (
          <div data-settings-target="about"><Panel title={`BabelOS ${pkg.version} — Nebula`}>
            <div className="space-y-2 text-[12.5px] text-white/55">
              <div>{t("set.about.tagline")}</div>
              <div>{t("set.about.stats", { count: APPS.length })}</div>
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 font-mono text-[11.5px] text-white/50" data-testid="about-build">
                babel-kernel {pkg.version}-lts
                <br />
                babeld 1.0.0 (HTTP + WS akış · araç çağrısı · dosya bağlamı)
                <br />
                babel-shell {pkg.version} (wayland uyumlu profil)
                <br />
                derleme: web-demo · ISO: archiso (archlinux:base-devel)
              </div>
              {/* Donanım künyesi — tarayıcıdan okunan gerçek veriler. */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 font-mono text-[11.5px] text-white/50" data-testid="about-hardware">
                cpu: {navigator.hardwareConcurrency || "?"} çekirdek
                <br />
                bellek: {memoryGB() ? `${memoryGB()} GB (tarayıcı tahmini)` : "bilinmiyor"}
                <br />
                gpu: {hardware().renderer || "bilinmiyor"}
                <br />
                platform: {(navigator as Navigator & { userAgentData?: { platform: string } }).userAgentData?.platform || navigator.platform || "?"}
              </div>
            </div>
          </Panel></div>
        )}
              </div>
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
