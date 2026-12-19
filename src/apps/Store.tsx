import { useMemo, useState } from "react";
import { useOS } from "../os/store";
import { useTrust } from "../os/trust";
import {
  canLoadScriptExtensions,
  installFromExtensionText,
  useExtensions,
} from "../os/extensions";
import {
  clearCatalogCache,
  entryToManifestJson,
  fetchCatalogText,
  normalizeCatalogUrl,
  parseCatalog,
  readCatalogCache,
  trustSets,
  verifyCatalog,
  writeCatalogCache,
  type Catalog,
  type CatalogEntry,
} from "../os/catalog";
import { createExtensionManifest, isNewerPackageVersion, packageVersionOf } from "../os/extensionPackage";
import { scriptConsentText } from "../os/extensionPolicy";
import { detectRuntime, planInstall, type RuntimeDetection, type RuntimePlan } from "../os/runtime";
import { apiBase, crxToBext, fetchCrx } from "../os/crx";
import { installFromTextSigned } from "../os/packages";
import { parsePackage } from "../os/appPackage";
import type { Verification } from "../os/signing";
import { useT } from "../os/i18n";
import { Btn, Panel } from "../ui/kit";
import { EXTERNAL_SOURCES, SOURCE_IDS, type ExternalSourceId } from "../os/storeSources";
import type { WindowState } from "../os/types";

type CatalogState =
  | { kind: "empty" }
  | { kind: "loading" }
  | { kind: "ready"; catalog: Catalog; source: string; verification: Verification }
  | { kind: "error"; message: string };

/** Mağaza: imzalı katalogtan tek tıkla kurulum. Katalog "öneri"dir; imza/güven/iptal yine uygulanır. */
export function Store({ win }: { win: WindowState }) {
  const t = useT();
  const installed = useExtensions((s) => s.extensions);
  const trusted = useTrust((s) => s.trusted);
  const revoked = useTrust((s) => s.revoked);
  const notify = useOS((s) => s.notify);
  const locale = useOS((s) => s.settings.locale);
  const addLog = useOS((s) => s.addLog);
  const [state, setState] = useState<CatalogState>({ kind: "empty" });
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [source, setSource] = useState<"local" | ExternalSourceId>("local");
  const native = canLoadScriptExtensions();

  const installedById = new Map(installed.map((entry) => [entry.id, entry]));
  const { trustedKeys, revokedKeys } = trustSets(trusted, revoked);
  const filtered = useMemo(() => {
    if (state.kind !== "ready") return [];
    const term = query.trim().toLocaleLowerCase("tr");
    if (!term) return state.catalog.entries;
    return state.catalog.entries.filter((entry) =>
      `${entry.manifest.name} ${entry.manifest.desc} ${entry.blurb ?? ""} ${(entry.tags ?? []).join(" ")}`.toLocaleLowerCase("tr").includes(term),
    );
  }, [state, query]);

  /** Yerleşik örnek katalog: gerçek kurulum ve imza akışını ağ olmadan gösterir. */
  const loadBuiltin = async () => {
    setState({ kind: "loading" });
    const entries: CatalogEntry[] = [0, 1, 2].map((index) => {
      const manifest = createExtensionManifest({
        id: ["temiz-oku", "koyu-mod", "video-odak"][index],
        name: ["Temiz Oku", "Koyu Mod", "Video Odak"][index],
        icon: ["📖", "🌙", "▶"][index],
        desc: [
          "Reklam ve çerez afişlerini gizler, okunabilir tek sütun sağlar.",
          "Açık temalı siteleri koyu moda çeker.",
          "Video sayfalarında öneri sütununu ve yorumları gizler.",
        ][index],
        rules: [{
          id: "ana",
          label: ["Temiz okuma", "Koyu tema", "Video odak"][index],
          urls: [["example.com", "news.example.org"], ["example.com", "example.net"], ["youtube.com", "youtube-nocookie.com"]][index]
            .map((value) => ({ type: "domain" as const, value })),
          hide: [["aside", ".cookie-banner"], [], ["#secondary", "#comments"]][index] as string[],
          css: [
            "article, main { max-width: 72ch; margin: 0 auto; line-height: 1.7; }",
            "html { filter: invert(1) hue-rotate(180deg); }",
            "ytd-watch-flexy #primary { max-width: 1100px !important; }",
          ][index],
        }],
        provider: "BabelOS Örnek Mağazası",
      });
      return {
        id: `ornek-${manifest.id}`,
        tags: ["örnek", "kural"],
        manifest,
        blurb: "Ağ bağlantısı gerektirmeyen yerleşik örnek kayıt.",
      };
    });
    const text = JSON.stringify({ format: "babelos.catalog", version: 1, name: "BabelOS Örnek Mağazası", publisher: "BabelOS", entries });
    const parsed = parseCatalog(text);
    if (!parsed.ok) {
      setState({ kind: "error", message: parsed.error.message });
      return;
    }
    const verification = await verifyCatalog(text, trustedKeys, revokedKeys);
    setState({ kind: "ready", catalog: parsed.catalog, source: t("store.src.builtin"), verification });
    void verifyEntries(parsed.catalog);
  };

  const importCatalog = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".bcatalog,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      // Clear any previously loaded catalog so a rejected file cannot leave stale entries visible.
      setState({ kind: "loading" });
      setEntryVerifications({});
      void file.text().then(async (text) => {
        if (text.length > 1024 * 1024) {
          setState({ kind: "error", message: t("store.err.size") });
          return;
        }
        const parsed = parseCatalog(text);
        if (!parsed.ok) {
          setState({ kind: "error", message: parsed.error.message });
          addLog("err", `katalog reddedildi: ${parsed.error.code}`);
          return;
        }
        const verification = await verifyCatalog(text, trustedKeys, revokedKeys);
        if (verification.status === "invalid") {
          // A catalog carrying a signature block must verify; otherwise it is refused.
          // Never show entries from a tampered catalog.
          setState({ kind: "error", message: t("store.err.sigInvalid", { reason: verification.reason ?? t("store.err.tampered") }) });
          addLog("err", "katalog imzası geçersiz");
          return;
        }
        if (verification.status === "revoked") {
          setState({ kind: "error", message: t("store.err.revoked") });
          return;
        }
        setState({ kind: "ready", catalog: parsed.catalog, source: file.name, verification });
        void verifyEntries(parsed.catalog);
        notify(t("store.loaded.t"), t("store.loaded.b", { count: parsed.catalog.entries.length, status: entryLabel(verification) }), "🛍", "ok");
      });
    });
    input.click();
  };

  const [entryVerifications, setEntryVerifications] = useState<Record<string, Verification>>({});
  const [catalogUrl, setCatalogUrl] = useState("");
  const [online, setOnline] = useState<"idle" | "loading" | "ok" | "offline">("idle");
  const [onlineMessage, setOnlineMessage] = useState("");

  /** Evrensel kur: uzantıya bakılmaz, ilk baytlardan biçim bulunur ve yönlendirilir. */
  const [uni, setUni] = useState<{ name: string; detection: RuntimeDetection; plan: RuntimePlan | null; scanInfo?: { state: "clean" | "detected" | "error" | "unavailable" | "tooLarge"; message?: string } } | null>(null);

  const pickUniversal = () => {
    const input = document.createElement("input");
    input.type = "file";
    // Tüm uzantılar açık: evrensel yönlendiricinin amacı her dosyayı almaktır.
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.slice(0, 8192).arrayBuffer().then(async (buffer) => {
        const detection = detectRuntime({ name: file.name, bytes: new Uint8Array(buffer) });
        if (detection.format === "bapp" && file.size > 1024 * 1024) {
          notify(t("store.uni.tooBig"), "", "🌍", "err");
          return;
        }
        let scanInfo: { state: "clean" | "detected" | "error" | "unavailable" | "tooLarge"; message?: string };
        if (file.size > 20 * 1024 * 1024) {
          scanInfo = { state: "tooLarge" };
        } else {
          try {
            const api = window.location.protocol === "file:" ? "http://127.0.0.1:1777/api" : "/babelapi";
            const response = await fetch(`${api}/runtime/clamav/scan-upload`, {
              method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file,
            });
            if (response.status === 404) scanInfo = { state: "unavailable" };
            else {
              const data = await response.json() as { state?: "clean" | "detected" | "error"; error?: string };
              scanInfo = response.ok && data.state ? { state: data.state, message: data.error }
                : { state: "error", message: data.error ?? `HTTP ${response.status}` };
            }
          } catch {
            // Web demo/static hosting has no host scanner. Signed .bapp checks remain active.
            scanInfo = { state: "unavailable" };
          }
        }
        if (detection.format === "bapp") {
          setUni({ name: file.name, detection, plan: null, scanInfo });
          if (scanInfo.state === "detected" || scanInfo.state === "error") {
            notify(t("store.uni.scanBlocked"), scanInfo.message ?? "", "🛡", "err");
            return;
          }
          // .bapp still passes signed store trust/revocation validation after a clean or unavailable scan.
          void file.text().then(async (text) => {
            const { installedId } = await installFromTextSigned(text);
            if (!installedId) {
              const parsed = parsePackage(text);
              if (!parsed.ok) notify(t("store.uni.fail"), parsed.error?.message ?? "", "err");
            }
          });
          return;
        }
        // Yabancı biçimler tarayıcıda çalıştırılmaz; scan result is informational beside the plan.
        setUni({ name: file.name, detection, plan: planInstall(detection, file.name), scanInfo });
      });
    });
    input.click();
  };

  /** Ağdan/önbellekten gelen kataloğu doğrular; imza geçersizse hiçbir şey göstermez. */
  const acceptCatalogText = async (text: string, source: string, cacheMeta?: { url: string; etag?: string }) => {
    const parsed = parseCatalog(text);
    if (!parsed.ok) {
      setState({ kind: "error", message: parsed.error.message });
      addLog("err", `katalog reddedildi: ${parsed.error.code}`);
      return false;
    }
    const verification = await verifyCatalog(text, trustedKeys, revokedKeys);
    if (verification.status === "invalid" || verification.status === "revoked") {
      setState({ kind: "error", message: verification.status === "revoked"
        ? t("store.err.revokedSig", { reason: verification.reason ?? t("store.err.tampered") })
        : t("store.err.sigInvalid", { reason: verification.reason ?? t("store.err.tampered") }) });
      addLog("err", `katalog imzası ${verification.status}`);
      return false;
    }
    setState({ kind: "ready", catalog: parsed.catalog, source, verification });
    void verifyEntries(parsed.catalog);
    if (cacheMeta) {
      writeCatalogCache({ url: cacheMeta.url, text, fetchedAt: Date.now(), status: verification.status, signer: verification.signer, etag: cacheMeta.etag });
    }
    return true;
  };

  const loadFromUrl = async (url: string, useCacheOnFailure = true) => {
    setState({ kind: "loading" });
    setEntryVerifications({});
    let normalized: string;
    try { normalized = normalizeCatalogUrl(url); } catch (error) {
      setState({ kind: "error", message: error instanceof Error ? error.message : t("store.err.url") });
      return;
    }
    setOnline("loading");
    setOnlineMessage("");
    const cached = readCatalogCache();
    const result = await fetchCatalogText(normalized, { etag: cached?.url === normalized ? cached.etag : undefined });
    if (!result.ok) {
      setOnline("offline");
      setOnlineMessage(result.message);
      if (useCacheOnFailure && cached && cached.url === normalized) {
        const accepted = await acceptCatalogText(cached.text, `${t("store.src.cache")} · ${new Date(cached.fetchedAt).toLocaleString(locale)}`);
        if (accepted) {
          setOnlineMessage(`${result.message} ${t("store.cacheShown")}`);
          return;
        }
      }
      setState({ kind: "error", message: result.message });
      return;
    }
    setOnline("ok");
    setOnlineMessage(t("store.fetched"));
    await acceptCatalogText(result.text, `${t("store.src.net")} · ${normalized}`, { url: normalized, etag: result.etag });
  };

  const openCache = async () => {
    const cached = readCatalogCache();
    if (!cached) {
      setState({ kind: "error", message: t("store.err.noCache") });
      return;
    }
    setCatalogUrl(cached.url);
    setState({ kind: "loading" });
    setEntryVerifications({});
    const accepted = await acceptCatalogText(cached.text, `${t("store.src.cache")} · ${new Date(cached.fetchedAt).toLocaleString(locale)}`);
    if (accepted) setOnlineMessage(t("store.cacheRevalidated"));
  };

  /** Kaydın kendi imzasını doğrular (katalog imzasından bağımsız). */
  const verifyEntries = async (catalog: Catalog) => {
    const { verifyEntry } = await import("../os/catalog");
    const result: Record<string, Verification> = {};
    for (const entry of catalog.entries) {
      result[entry.id] = await verifyEntry(entry, trustedKeys, revokedKeys).catch(() => ({ status: "unsigned" as const }));
    }
    setEntryVerifications(result);
  };

  const install = async (entry: CatalogEntry) => {
    // A script extension from a catalog is still a script extension: show the same
    // explicit consent text as the manual .bext picker before anything is loaded.
    if (entry.manifest.kind === "script") {
      const note = entry.manifest.permissionNote ?? "Bu eklenti sayfalara kod enjekte eder.";
      if (!window.confirm(scriptConsentText(entry.manifest.name, note))) {
        notify(t("store.cancelled.t"), t("store.cancelled.b"), "🧩", "warn");
        return;
      }
    }
    setBusyId(entry.id);
    try {
      // Route through the same verifier as a manually picked file.
      // installFromExtensionText already reports success/failure; only add store context on failure.
      const outcome = await installFromExtensionText(entryToManifestJson(entry), entry.manifest.kind === "script");
      if (!outcome.installed && !outcome.rejected) {
        notify(t("store.failed.t"), t("store.failed.b"), "🧩", "err");
      }
    } finally {
      setBusyId(null);
    }
  };

  const entryLabel = (verification: Verification) =>
    verification.status === "trusted" ? t("store.v.trusted", { signer: verification.signer ?? "?" })
      : verification.status === "valid" ? t("store.v.valid", { signer: verification.signer ?? "?" })
      : verification.status === "revoked" ? t("store.v.revoked")
      : verification.status === "invalid" ? t("store.v.invalid")
      : t("store.v.unsigned");

  const statusBadge = (verification: Verification) => {
    const tone = verification.status === "trusted"
      ? "bg-emerald-500/15 text-emerald-200"
      : verification.status === "valid"
        ? "bg-amber-500/15 text-amber-200"
        : verification.status === "unsigned"
          ? "bg-white/[0.06] text-white/45"
          : "bg-red-500/15 text-red-200";
    return <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${tone}`}>{entryLabel(verification)}</span>;
  };

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="store-sources" role="tablist" aria-label={t("store.src.aria")}>
          <button type="button" role="tab" aria-selected={source === "local"} className={`store-source${source === "local" ? " on" : ""}`}
            onClick={() => setSource("local")}>{t("store.src.local")}</button>
          {SOURCE_IDS.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={source === id} className={`store-source${source === id ? " on" : ""}`}
              onClick={() => setSource(id)}>{t(`store.src.${id}`)}</button>
          ))}
        </div>

        {source !== "local" && <ExternalStoreView id={source} />}

        {source === "local" && (
          <>
        <Panel title={t("store.panel")}>
          <p className="text-[12px] leading-relaxed text-white/55">{t("store.intro")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input aria-label={t("store.url")} value={catalogUrl} onChange={(e) => setCatalogUrl(e.target.value)} placeholder="https://ornek.com/katalog.bcatalog"
              className="min-w-[14rem] flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
            <Btn variant="primary" onClick={() => void loadFromUrl(catalogUrl)} disabled={state.kind === "loading" || !catalogUrl.trim()}>
              {online === "loading" ? t("store.fetching") : t("store.fetch")}
            </Btn>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn onClick={() => void loadBuiltin()} disabled={state.kind === "loading"}>{t("store.builtin")}</Btn>
            <Btn onClick={importCatalog} disabled={state.kind === "loading"}>{t("store.import")}</Btn>
            <Btn onClick={() => void openCache()} disabled={state.kind === "loading"}>{t("store.cache")}</Btn>
            <Btn variant="ghost" onClick={() => { clearCatalogCache(); notify(t("store.cleared.t"), t("store.cleared.b"), "🛍", "warn"); }}>{t("store.clearCache")}</Btn>
            <Btn onClick={() => {
              if (state.kind !== "ready") return;
              const blob = new Blob([JSON.stringify(state.catalog, null, 2)], { type: "application/json" });
              const href = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = href;
              a.download = "babelos-ornek.bcatalog";
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(href), 4000);
              notify(t("store.exported.t"), t("store.exported.b"), "🛍", "ok");
            }} disabled={state.kind !== "ready"}>{t("store.export")}</Btn>
          </div>
          {onlineMessage && (
            <div role="status" className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] ${online === "offline" ? "bg-amber-500/10 text-amber-200" : "bg-white/[0.05] text-white/50"}`}>
              {onlineMessage}
            </div>
          )}
          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-[11.5px] text-white/45">
            {state.kind === "empty" && t("store.empty")}
            {state.kind === "loading" && t("store.loading")}
            {state.kind === "error" && <span role="alert" className="text-red-200">{state.message}</span>}
            {state.kind === "ready" && (
              <span className="flex flex-wrap items-center gap-2">
                <b className="text-white/70">{state.catalog.name}</b>
                <span>{t("store.records", { count: state.catalog.entries.length, source: state.source })}</span>
                {statusBadge(state.verification)}
                {!native && <span className="text-amber-200/80">{t("store.scriptLocal")}</span>}
              </span>
            )}
          </div>
        </Panel>

        {/* Evrensel çalıştırıcı: uzantı/ilk-bayt algılayıcı → tek yönlendirme. */}
        <Panel title={t("store.uni.panel")}>
          <p className="text-[11.5px] leading-relaxed text-white/55">{t("store.uni.intro")}</p>
          <div className="mt-2">
            <Btn variant="primary" onClick={pickUniversal}>{t("store.uni.pick")}</Btn>
          </div>
          {uni && (
            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-white/80">{uni.name}</b>
                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-white/50">{t(uni.detection.labelKey)}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] ${uni.detection.supported ? "bg-cyan-500/15 text-cyan-200" : "bg-red-500/15 text-red-200"}`}>
                  {uni.detection.supported
                    ? t(`runtime.target.${uni.detection.target}`)
                    : t("store.uni.unsupported", { reason: t(uni.detection.reasonKey ?? "runtime.reason.unknown") })}
                </span>
              </div>
              {uni.scanInfo && (
                <div className={`mt-1.5 rounded-lg px-2 py-1.5 text-[10.5px] ${uni.scanInfo.state === "clean" ? "bg-emerald-500/10 text-emerald-200" : uni.scanInfo.state === "detected" || uni.scanInfo.state === "error" ? "bg-red-500/10 text-red-200" : "bg-amber-500/10 text-amber-200"}`} role="status">
                  {t(`store.uni.scan.${uni.scanInfo.state}`)}{uni.scanInfo.message ? ` — ${uni.scanInfo.message}` : ""}
                </div>
              )}
              {uni.detection.format === "bapp" && (
                <div className="mt-1.5 text-white/55">{t("store.uni.bappRouted")}</div>
              )}
              {uni.plan && (
                <div className="mt-2">
                  <div className="text-white/50">{t("store.uni.plan")}:</div>
                  <ol className="mt-1 list-inside list-decimal font-mono text-[10.5px] text-white/70">
                    {uni.plan.steps.map((step, i) => <li key={i}>{step}</li>)}
                  </ol>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-amber-200/75">{t("store.uni.note")}</p>
                </div>
              )}
              {!uni.detection.supported && (
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-amber-200/75">{t("store.uni.note")}</p>
              )}
            </div>
          )}
        </Panel>

        {state.kind === "ready" && (
          <Panel title={t("store.entries", { shown: filtered.length, total: state.catalog.entries.length })} right={
            <input aria-label={t("store.search")} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("store.search")}
              className="w-40 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11.5px] text-white/75" />
          }>
            {!filtered.length && <div className="text-[12px] text-white/40">{t("store.noMatch")}</div>}
            <div className="space-y-2">
              {filtered.map((entry) => {
                const { manifest } = entry;
                const current = installedById.get(manifest.id);
                const installedVersion = current ? packageVersionOf(current) : null;
                const availableVersion = packageVersionOf(manifest);
                // Yükseltme yalnızca katalogdaki sürüm gerçekten daha yeniyse önerilir.
                const updateAvailable = Boolean(current && installedVersion && isNewerPackageVersion(availableVersion, installedVersion));
                const scriptBlocked = manifest.kind === "script" && !native;
                const busy = busyId === entry.id;
                return (
                  <article key={entry.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-[16px]">{manifest.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[12.5px] font-semibold text-white/90">{manifest.name}</span>
                          <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-white/45">{manifest.kind === "script" ? t("store.kind.script") : t("store.kind.rule")}</span>
                          {(entry.tags ?? []).map((tag) => <span key={tag} className="rounded-full bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-200/70">{tag}</span>)}
                        </div>
                        <div className="truncate text-[10.5px] text-white/40">{entry.blurb ?? manifest.desc} · {manifest.provider ?? t("store.unknown")}</div>
                      </div>
                      <Btn size="sm" variant={updateAvailable ? "primary" : current ? "ghost" : "primary"}
                        disabled={scriptBlocked || busy || Boolean(current && !updateAvailable)}
                        title={updateAvailable ? `v${installedVersion} → v${availableVersion}` : scriptBlocked ? t("store.needShell.title") : undefined}
                        onClick={() => void install(entry)}>
                        {scriptBlocked ? t("store.needShell") : busy ? (updateAvailable ? t("store.updating") : t("store.installing")) : updateAvailable ? t("store.update") : current ? t("store.installed") : t("store.install")}
                      </Btn>
                    </div>
                    {manifest.desc && <p className="mt-1 text-[11px] leading-snug text-white/45">{manifest.desc}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-white/30">
                      <span className="font-mono">{manifest.id}</span>
                      <span className={updateAvailable ? "text-amber-200/80" : "text-white/40"}>
                        {current
                          ? `v${installedVersion}${updateAvailable ? ` → v${availableVersion}` : ""}`
                          : `v${availableVersion}`}
                      </span>
                      <span>{t("store.asExtension")}</span>
                      {entryVerifications[entry.id] && <span className={entryVerifications[entry.id].status === "trusted" ? "text-emerald-200/80" : entryVerifications[entry.id].status === "invalid" || entryVerifications[entry.id].status === "revoked" ? "text-red-200/80" : "text-white/40"}>
                        {entryLabel(entryVerifications[entry.id])}
                      </span>}
                    </div>
                  </article>
                );
              })}
            </div>
          </Panel>
        )}

        <div className="px-1 text-[10.5px] leading-relaxed text-white/30">
          {t("store.footer", { update: t("store.update") })}
          {win.props?.seed ? ` ${t("store.lastAction", { seed: String(win.props.seed) })}` : ""}
        </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Harici mağaza: canlı web arayüzü (çerçeve politikası engellerse boş kalır) + çevrimdışı katalog aynası. */
function ExternalStoreView({ id }: { id: ExternalSourceId }) {
  const t = useT();
  const src = EXTERNAL_SOURCES[id];
  const [frameKey, setFrameKey] = useState(0);
  const [twaPkg, setTwaPkg] = useState("");
  const [twaKey, setTwaKey] = useState("");
  const [proxy, setProxy] = useState<{ ok: boolean; title?: string; error?: string; status?: number } | null>(null);
  const [proxyBusy, setProxyBusy] = useState(false);
  const [crxBusy, setCrxBusy] = useState<string | null>(null);

  /** Sunucu proxy'si (vite dev/preview + babeld): mağaza sayfasının başlığını çeker.
   *  apiBase(): ISO'da web kabuğu file:// ile açılır → babeld mutlak adresle. */
  const probeProxy = async () => {
    setProxyBusy(true);
    try {
      const r = await fetch(`${apiBase()}/store-proxy?url=${encodeURIComponent(src.home)}`);
      const data = (await r.json()) as { ok: boolean; title?: string; error?: string; status?: number };
      setProxy(data);
    } catch {
      setProxy({ ok: false, error: "proxy uç noktası yok (yalnızca dev/preview/ISO)" });
    } finally {
      setProxyBusy(false);
    }
  };

  /** Chrome Web Store indir → dönüştür → imzalı kurulum zincirinden kur. */
  const crxInstall = async (name: string, extId: string) => {
    setCrxBusy(extId);
    try {
      const buf = await fetchCrx(extId);
      const { text, notes } = await crxToBext(buf, extId);
      const parsed = JSON.parse(text) as { kind?: string; name?: string; permissionNote?: string };
      if (parsed.kind === "script") {
        // Betik modu web demosunda çalışmaz (dürüst sınır); ISO kabuğunda izin ister.
        if (!canLoadScriptExtensions()) {
          useOS.getState().notify(t("store.crx.scriptWeb.t"), t("store.crx.scriptWeb.b"), "🧩", "warn");
          return;
        }
        if (!window.confirm(scriptConsentText(parsed.name ?? name, parsed.permissionNote ?? ""))) {
          useOS.getState().notify(t("store.cancelled.t"), t("store.cancelled.b"), "🧩", "warn");
          return;
        }
      }
      const outcome = await installFromExtensionText(text, true);
      if (outcome.installed) {
        // Başarı bildirimi installFromExtensionText içinden gelir (tek bildirim);
        // dönüşüm kapsamı log'a yazılır.
        if (notes.length) useOS.getState().addLog("ok", `CRX dönüşümü (${name}): ${notes.join(" · ")}`);
      } else if (outcome.verification.status !== "revoked" && outcome.verification.status !== "invalid") {
        // Reddedilen/iptal yolları zaten kendi bildirimini yazdı.
        useOS.getState().notify(t("store.crx.fail.t"), outcome.rejected ?? outcome.result.error?.message ?? t("store.crx.fail.b"), "🧩", "err");
      }
    } catch (e) {
      useOS.getState().notify(t("store.crx.fail.t"), e instanceof Error ? e.message : t("store.crx.fail.b"), "🧩", "err");
    } finally {
      setCrxBusy(null);
    }
  };
  const pkgOk = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(twaPkg.trim());
  const keyOk = /^[0-9a-f]{2}(:[0-9a-f]{2}){19}$/i.test(twaKey.trim());
  const twaReady = pkgOk && keyOk;
  const assetlinks = twaReady
    ? JSON.stringify([{
        relation: ["delegate_permission/common.handle_all_urls"],
        target: { namespace: "android_app", package_name: twaPkg.trim(), sha256_cert_fingerprints: [twaKey.trim().toUpperCase()] },
      }], null, 2)
    : "";
  return (
    <div className="space-y-3" data-store-source={id}>
      <Panel title={t(`store.src.${id}`)}>
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" onClick={() => window.open(src.home, "_blank", "noopener")}>{t("store.src.openNew")}</Btn>
          <Btn size="sm" variant="ghost" onClick={() => setFrameKey((k) => k + 1)}>{t("store.src.reload")}</Btn>
          <span className="text-[10.5px] leading-relaxed text-white/40">{t("store.src.liveNote")}</span>
        </div>
        <div className="store-frame-wrap mt-2.5">
          <iframe key={frameKey} src={src.home} title={t(`store.src.${id}`)} className="store-frame"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" />
        </div>
      </Panel>
      <Panel title={t("store.src.proxy")}>
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" onClick={() => void probeProxy()} disabled={proxyBusy} data-testid={`store-proxy-probe-${id}`}>
            {proxyBusy ? "…" : t("store.src.proxyProbe")}
          </Btn>
          {proxy && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10.5px] ${proxy.ok ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-200"}`}
              data-testid={`store-proxy-status-${id}`}
              data-ok={proxy.ok}
            >
              {proxy.ok ? t("store.src.proxyLive") : t("store.src.proxyFallback")}
            </span>
          )}
          {proxy?.ok && proxy.title && (
            <span className="truncate text-[11px] text-white/60" data-testid={`store-proxy-title-${id}`}>“{proxy.title}”</span>
          )}
          {proxy && !proxy.ok && (
            <span className="text-[11px] text-amber-200/80">{proxy.error}</span>
          )}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">{t("store.src.proxyNote")}</p>
      </Panel>
      <Panel title={t("store.src.mirror")}>
        <p className="text-[11px] leading-relaxed text-white/45">{t("store.src.mirrorNote")}</p>
        {id === "cws" && <p className="mt-1 text-[11px] leading-relaxed text-cyan-100/70" data-crx-note>{t("store.crx.note")}</p>}
        <ul className="mt-2 space-y-2">
          {src.apps.map((app) => {
            const extId = id === "cws" ? app.page.match(/\/([a-p]{32})(?:[/?#]|$)/)?.[1] ?? null : null;
            return (
            <li key={app.name} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5" data-mirror-app>
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[12.5px] font-semibold text-white/90">{app.name}</span>
                {app.web && <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-200">{t("store.src.webBadge")}</span>}
                {app.web && <span className="rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-200" data-twa-candidate>TWA</span>}
                <div className="ms-auto flex flex-wrap gap-1.5">
                  {app.web && (
                    <Btn size="sm" variant="primary" onClick={() => window.location.protocol === "file:"
                    ? useOS.getState().openApp("browser", { url: app.web })
                    : window.open(app.web, "_blank", "noopener,noreferrer")}>{t("store.src.run")}</Btn>
                  )}
                  {extId && (
                    <Btn size="sm" variant="primary" data-testid={`crx-install-${extId}`} disabled={crxBusy === extId}
                      onClick={() => void crxInstall(app.name, extId)}>
                      {crxBusy === extId ? "…" : t("store.crx.install")}
                    </Btn>
                  )}
                  <Btn size="sm" variant="ghost" onClick={() => window.open(app.page, "_blank", "noopener")}>{t("store.src.page")}</Btn>
                </div>
              </div>
              <p className="mt-0.5 text-[11px] text-white/45">{app.desc}</p>
            </li>
            );
          })}
        </ul>
      </Panel>

      {id === "ms" && (
        <div data-win-compat>
          <Panel title={t("store.wc.panel")}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10.5px] text-red-200">{t("store.wc.state.off")}</span>
              <span className="text-[11.5px] text-white/70">{t("store.wc.head")}</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-white/45">{t("store.wc.body")}</p>
            <div className="mt-2.5 grid gap-1.5 text-[11px] text-white/55">
              <div className="flex gap-2"><span className="w-24 shrink-0 text-white/40">{t("store.wc.web")}</span><span className="text-emerald-200/90">{t("store.wc.web.v")}</span></div>
              <div className="flex gap-2"><span className="w-24 shrink-0 text-white/40">{t("store.wc.iso")}</span><span className="text-amber-200/90">{t("store.wc.iso.v")}</span></div>
              <div className="flex gap-2"><span className="w-24 shrink-0 text-white/40">{t("store.wc.plan")}</span><span className="text-white/75">Wine + DXVK/VKD3D (Proton)</span></div>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-white/35">{t("store.wc.limit")}</p>
          </Panel>
        </div>
      )}

      {id === "play" && (
        <div data-android-runtime>
        <Panel title={t("store.art.panel")}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10.5px] text-red-200">{t("store.art.state.off")}</span>
            <span className="text-[11.5px] text-white/70">{t("store.art.head")}</span>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-white/45">{t("store.art.body")}</p>
          <div className="mt-2.5 grid gap-1.5 text-[11px] text-white/55">
            <div className="flex gap-2"><span className="w-24 shrink-0 text-white/40">{t("store.art.web")}</span><span className="text-emerald-200/90">{t("store.art.web.v")}</span></div>
            <div className="flex gap-2"><span className="w-24 shrink-0 text-white/40">{t("store.art.iso")}</span><span className="text-amber-200/90">{t("store.art.iso.v")}</span></div>
            <div className="flex gap-2"><span className="w-24 shrink-0 text-white/40">{t("store.art.plan")}</span><span className="text-white/75">Waydroid (LXC + binder + Wayland)</span></div>
          </div>
        </Panel>
        </div>
      )}

      {id === "play" && (
        <Panel title={t("store.twa.panel")}>
          <p className="text-[11px] leading-relaxed text-white/45">{t("store.twa.intro")}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] text-white/55">{t("store.twa.pkg")}</span>
              <input aria-label={t("store.twa.pkg")} value={twaPkg} onChange={(e) => setTwaPkg(e.target.value)}
                placeholder="com.ornek.uygulama"
                className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-white/55">{t("store.twa.key")}</span>
              <input aria-label={t("store.twa.key")} value={twaKey} onChange={(e) => setTwaKey(e.target.value)}
                placeholder="AA:BB:CC:...:FF"
                className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
            </label>
          </div>
          {twaPkg && !pkgOk && <p className="mt-1 text-[10.5px] text-amber-200" role="status">{t("store.twa.pkgBad")}</p>}
          {twaKey && !keyOk && <p className="mt-1 text-[10.5px] text-amber-200" role="status">{t("store.twa.keyBad")}</p>}
          {twaReady && (
            <div className="mt-2.5" data-twa-ready>
              <pre className="max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/50 p-2.5 font-mono text-[10.5px] leading-relaxed text-emerald-100/90">{assetlinks}</pre>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Btn size="sm" variant="primary" onClick={() => {
                  const blob = new Blob([assetlinks], { type: "application/json" });
                  const href = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = href; a.download = "assetlinks.json";
                  document.body.appendChild(a); a.click(); a.remove();
                  setTimeout(() => URL.revokeObjectURL(href), 4000);
                }}>{t("store.twa.download")}</Btn>
                <Btn size="sm" variant="ghost" onClick={() => window.open("https://www.pwabuilder.com/", "_blank", "noopener")}>PWABuilder</Btn>
                <span className="text-[10.5px] text-white/40">{t("store.twa.note")}</span>
              </div>
            </div>
          )}
          <p className="mt-2 text-[10.5px] leading-relaxed text-white/35">{t("store.twa.cmd")}</p>
        </Panel>
      )}
    </div>
  );
}
