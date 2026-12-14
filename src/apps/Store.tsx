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
  entryStatusLabel,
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
import type { Verification } from "../os/signing";
import { useT } from "../os/i18n";
import { Btn, Panel } from "../ui/kit";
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
  const addLog = useOS((s) => s.addLog);
  const [state, setState] = useState<CatalogState>({ kind: "empty" });
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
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
    setState({ kind: "ready", catalog: parsed.catalog, source: "yerleşik", verification });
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
          setState({ kind: "error", message: "Katalog 1 MB sınırını aşıyor." });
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
          setState({ kind: "error", message: `Katalog imzası geçersiz: ${verification.reason ?? "içerik değiştirilmiş."}` });
          addLog("err", "katalog imzası geçersiz");
          return;
        }
        if (verification.status === "revoked") {
          setState({ kind: "error", message: "Katalog, iptal edilmiş bir anahtarla imzalanmış." });
          return;
        }
        setState({ kind: "ready", catalog: parsed.catalog, source: file.name, verification });
        void verifyEntries(parsed.catalog);
        notify("Katalog yüklendi", `${parsed.catalog.entries.length} eklenti · ${entryStatusLabel(verification)}`, "🛍", "ok");
      });
    });
    input.click();
  };

  const [entryVerifications, setEntryVerifications] = useState<Record<string, Verification>>({});
  const [catalogUrl, setCatalogUrl] = useState("");
  const [online, setOnline] = useState<"idle" | "loading" | "ok" | "offline">("idle");
  const [onlineMessage, setOnlineMessage] = useState("");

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
      setState({ kind: "error", message: `Katalog imzası ${verification.status === "revoked" ? "iptal edilmiş bir anahtara ait" : "geçersiz"}: ${verification.reason ?? "içerik değiştirilmiş."}` });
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
      setState({ kind: "error", message: error instanceof Error ? error.message : "Geçersiz adres." });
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
        const accepted = await acceptCatalogText(cached.text, `önbellek · ${new Date(cached.fetchedAt).toLocaleString("tr-TR")}`);
        if (accepted) {
          setOnlineMessage(`${result.message} Son doğrulanmış katalog önbellekten gösteriliyor.`);
          return;
        }
      }
      setState({ kind: "error", message: result.message });
      return;
    }
    setOnline("ok");
    setOnlineMessage("Katalog getirildi.");
    await acceptCatalogText(result.text, `ağ · ${normalized}`, { url: normalized, etag: result.etag });
  };

  const openCache = async () => {
    const cached = readCatalogCache();
    if (!cached) {
      setState({ kind: "error", message: "Önbellekte katalog yok." });
      return;
    }
    setCatalogUrl(cached.url);
    setState({ kind: "loading" });
    setEntryVerifications({});
    const accepted = await acceptCatalogText(cached.text, `önbellek · ${new Date(cached.fetchedAt).toLocaleString("tr-TR")}`);
    if (accepted) setOnlineMessage("Önbellekteki katalog yeniden doğrulandı.");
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
        notify("Kurulum iptal edildi", "Betik eklentisi için izin verilmedi.", "🧩", "warn");
        return;
      }
    }
    setBusyId(entry.id);
    try {
      // Route through the same verifier as a manually picked file.
      // installFromExtensionText already reports success/failure; only add store context on failure.
      const outcome = await installFromExtensionText(entryToManifestJson(entry), entry.manifest.kind === "script");
      if (!outcome.installed && !outcome.rejected) {
        notify("Eklenti kurulamadı", "Kurulum tamamlanmadı.", "🧩", "err");
      }
    } finally {
      setBusyId(null);
    }
  };

  const statusBadge = (verification: Verification) => {
    const tone = verification.status === "trusted"
      ? "bg-emerald-500/15 text-emerald-200"
      : verification.status === "valid"
        ? "bg-amber-500/15 text-amber-200"
        : verification.status === "unsigned"
          ? "bg-white/[0.06] text-white/45"
          : "bg-red-500/15 text-red-200";
    return <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${tone}`}>{entryStatusLabel(verification)}</span>;
  };

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mx-auto max-w-3xl space-y-3">
        <Panel title="Eklenti Mağazası">
          <p className="text-[12px] leading-relaxed text-white/55">
            Mağaza bir <b className="text-white/80">katalog dosyasıdır</b> (`.bcatalog`). Kayıtlar yalnızca öneridir: kurulumda her eklentinin
            <b className="text-white/80"> kendi imzası, güven durumu ve iptal kaydı</b> yeniden kontrol edilir. İmzası geçersiz ya da anahtarı iptal edilmiş
            kayıtlar kurulmaz; güvenilmeyen yayıncı için onay istenir.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input aria-label="Katalog adresi" value={catalogUrl} onChange={(e) => setCatalogUrl(e.target.value)} placeholder="https://ornek.com/katalog.bcatalog"
              className="min-w-[14rem] flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
            <Btn variant="primary" onClick={() => void loadFromUrl(catalogUrl)} disabled={state.kind === "loading" || !catalogUrl.trim()}>
              {online === "loading" ? "Getiriliyor…" : "🌐 Katalog adresinden getir"}
            </Btn>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn onClick={() => void loadBuiltin()} disabled={state.kind === "loading"}>🏪 Yerleşik mağazayı aç</Btn>
            <Btn onClick={importCatalog} disabled={state.kind === "loading"}>📥 Katalog dosyası yükle (.bcatalog)</Btn>
            <Btn onClick={() => void openCache()} disabled={state.kind === "loading"}>🕘 Önbellekteki kataloğu aç</Btn>
            <Btn variant="ghost" onClick={() => { clearCatalogCache(); notify("Önbellek temizlendi", "İndirilmiş katalog metni silindi.", "🛍", "warn"); }}>Önbelleği temizle</Btn>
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
              notify("Katalog indirildi", "İmzasız örnek katalog.", "🛍", "ok");
            }} disabled={state.kind !== "ready"}>Kataloğu dışa aktar</Btn>
          </div>
          {onlineMessage && (
            <div role="status" className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] ${online === "offline" ? "bg-amber-500/10 text-amber-200" : "bg-white/[0.05] text-white/50"}`}>
              {onlineMessage}
            </div>
          )}
          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-[11.5px] text-white/45">
            {state.kind === "empty" && "Katalog yüklenmedi. Yerleşik mağaza ağ olmadan çalışır."}
            {state.kind === "loading" && "Katalog hazırlanıyor…"}
            {state.kind === "error" && <span role="alert" className="text-red-200">{state.message}</span>}
            {state.kind === "ready" && (
              <span className="flex flex-wrap items-center gap-2">
                <b className="text-white/70">{state.catalog.name}</b>
                <span>· {state.catalog.entries.length} kayıt · kaynak: {state.source}</span>
                {statusBadge(state.verification)}
                {!native && <span className="text-amber-200/80">Betik eklentileri yalnızca yerel kabukta kurulur.</span>}
              </span>
            )}
          </div>
        </Panel>

        {state.kind === "ready" && (
          <Panel title={`Kayıtlar · ${filtered.length}/${state.catalog.entries.length}`} right={
            <input aria-label={t("store.search")} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("store.search")}
              className="w-40 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11.5px] text-white/75" />
          }>
            {!filtered.length && <div className="text-[12px] text-white/40">Aramayla eşleşen kayıt yok.</div>}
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
                          <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-white/45">{manifest.kind === "script" ? "betik" : "kural"}</span>
                          {(entry.tags ?? []).map((tag) => <span key={tag} className="rounded-full bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-200/70">{tag}</span>)}
                        </div>
                        <div className="truncate text-[10.5px] text-white/40">{entry.blurb ?? manifest.desc} · {manifest.provider ?? "bilinmiyor"}</div>
                      </div>
                      <Btn size="sm" variant={updateAvailable ? "primary" : current ? "ghost" : "primary"}
                        disabled={scriptBlocked || busy || Boolean(current && !updateAvailable)}
                        title={updateAvailable ? `v${installedVersion} → v${availableVersion}` : scriptBlocked ? "Betik eklentileri yalnızca yerel BabelOS kabuğunda kurulur" : undefined}
                        onClick={() => void install(entry)}>
                        {scriptBlocked ? "Yerel kabuk gerekir" : busy ? (updateAvailable ? "Güncelleniyor…" : "Kuruluyor…") : updateAvailable ? "Güncelle" : current ? "Kurulu" : "Kur"}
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
                      <span>· eklenti olarak kurulur</span>
                      {entryVerifications[entry.id] && <span className={entryVerifications[entry.id].status === "trusted" ? "text-emerald-200/80" : entryVerifications[entry.id].status === "invalid" || entryVerifications[entry.id].status === "revoked" ? "text-red-200/80" : "text-white/40"}>
                        {entryStatusLabel(entryVerifications[entry.id])}
                      </span>}
                    </div>
                  </article>
                );
              })}
            </div>
          </Panel>
        )}

        <div className="px-1 text-[10.5px] leading-relaxed text-white/30">
          Mağaza çevrimiçi bir sunucu değildir: katalog dosyasını sen sağlarsın. Katalog imzasızsa kayıtlar yine kendi imzalarıyla değerlendirilir.
          Bir yayıncı anahtarı iptal edilirse, o anahtarla imzalanmış kurulu eklentiler de çalışmayı durdurur.
          Güncelleme kendiliğinden olmaz: katalogda kurulu sürümden yeni bir <span className="font-mono">packageVersion</span> göründüğünde <b className="text-white/50">Güncelle</b> çıkar, eski sürüm önerilmez.
          {win.props?.seed ? ` Son eylem: ${String(win.props.seed)}` : ""}
        </div>
      </div>
    </div>
  );
}
