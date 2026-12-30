import { createElement, useEffect, useRef, useState } from "react";
import type { WebviewTag, DidNavigateEvent, DidNavigateInPageEvent, DidFailLoadEvent } from "electron";
import { parseWebAddress, youtubeVideoEmbed } from "../os/webAddress";
import { useExtensions } from "../os/extensions";
import { useTrust } from "../os/trust";
import { activeRuleExtensions } from "../os/extensionPolicy";
import { rulesForAddress } from "../os/extensionPackage";
import { useT } from "../os/i18n";
import { BROWSER_HOME_URL } from "../os/jumpLists";
import { pushRecentFile } from "../os/recentFiles";
import { isBookmarked, toggleBookmark } from "../os/bookmarks";
import { useOS } from "../os/store";
import { Btn } from "../ui/kit";

const LINKS = [
  { label: "Wikipedia", url: "https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2" },
  { label: "Open-Meteo", url: "https://open-meteo.com" },
  { label: "Ollama", url: "https://ollama.com" },
  { label: "GitHub", url: "https://github.com" },
];

export function Browser({ win }: { win?: { props?: Record<string, unknown> } }) {
  const t = useT();
  const bookmarks = useOS((s) => s.settings.bookmarks);
  const patchSettings = useOS((s) => s.patchSettings);
  const initial = typeof win?.props?.url === "string" ? (win.props.url as string) : BROWSER_HOME_URL;
  const [url, setUrl] = useState(initial);
  const [input, setInput] = useState(url);
  const [mode, setMode] = useState<"frame" | "reader">("frame");
  const [reader, setReader] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [currentUrl, setCurrentUrl] = useState(url);

  /* Son kullanılan adresler (dock atlama listesi): gezilen sayfayı kaydet. */
  useEffect(() => {
    if (!/^https?:\/\//i.test(currentUrl)) return;
    const s = useOS.getState();
    const next = pushRecentFile(s.settings.recentFiles, "browser", currentUrl);
    if (next !== s.settings.recentFiles) s.patchSettings({ recentFiles: next });
  }, [currentUrl]);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const nativeView = useRef<WebviewTag | null>(null);
  const nativeReady = useRef(false);
  const editingAddress = useRef(false);
  const videoEmbed = youtubeVideoEmbed(url);
  const native = (window as Window & { babelNative?: { webview?: boolean } }).babelNative?.webview === true;
  const activeRead = useRef<AbortController | null>(null);
  const injectedCssId = useRef<string | null>(null);
  const injectCssQueue = useRef<Promise<void>>(Promise.resolve());
  const extensions = useExtensions((s) => s.extensions);
  const revokedKeys = useTrust((s) => s.revoked);
  // Rule extensions are the part that works in the web demo: inject their CSS into the embedded page document.
  // Revoking a publisher key must also stop extensions that were installed before the revocation.
  const revokedKeyIds = new Set(revokedKeys.map((entry) => entry.keyId));
  const runnableExtensions = activeRuleExtensions(extensions, revokedKeyIds);
  const pageRules = currentUrl === url ? rulesForAddress(runnableExtensions, url) : [];
  const injectedCss = pageRules.flatMap(({ rule }) => [
    ...(rule.hide ?? []).length ? [`${rule.hide!.join(", ")} { display: none !important; }`] : [],
    ...(rule.css ? [rule.css] : []),
  ]).join("\n");
  let externalAddress: string | null = null;
  try { externalAddress = parseWebAddress(input); } catch { /* wait for a valid address */ }
  useEffect(() => () => activeRead.current?.abort(), []);
  useEffect(() => {
    const view = nativeView.current;
    if (!native || mode !== "frame" || !view) return;
    nativeReady.current = false;
    const updateHistory = () => {
      try { setCanBack(view.canGoBack()); setCanForward(view.canGoForward()); } catch { /* guest not ready */ }
    };
    const ready = () => { nativeReady.current = true; updateHistory(); };
    const navigated = (event: DidNavigateEvent | DidNavigateInPageEvent) => {
      if ("isMainFrame" in event && !event.isMainFrame) return;
      try {
        const current = parseWebAddress(event.url);
        setCurrentUrl(current);
        if (!editingAddress.current) setInput(current);
        setError("");
      } catch { /* ignore non-web pages */ }
      updateHistory();
    };
    const failed = (event: DidFailLoadEvent) => {
      if (event.isMainFrame && event.errorCode !== -3) setError(t("br.loadFail"));
    };
    const start = () => setPageLoading(true);
    const stop = () => { setPageLoading(false); updateHistory(); };
    // Kuyruk, kaldır-ekle işlemlerini sıraya sokar: iptal gibi değişiklikler
    // sayfa açıkken de anında uygulanır, çift enjeksiyon olmaz.
    const injectRules = () => {
      injectCssQueue.current = injectCssQueue.current
        .then(async () => {
          const previous = injectedCssId.current;
          injectedCssId.current = null;
          if (previous) {
            try { await view.removeInsertedCSS(previous); } catch { /* sayfa yenilendi */ }
          }
          if (!injectedCss) return;
          try { injectedCssId.current = await view.insertCSS(injectedCss); } catch { /* sayfa henüz hazır değil */ }
        })
        .catch(() => undefined);
    };
    view.addEventListener("dom-ready", ready);
    view.addEventListener("dom-ready", injectRules);
    view.addEventListener("did-navigate", navigated);
    view.addEventListener("did-navigate-in-page", navigated);
    view.addEventListener("did-fail-load", failed);
    view.addEventListener("did-start-loading", start);
    view.addEventListener("did-stop-loading", stop);
    // Koşul değiştiğinde (ör. yayıncı anahtarı iptal edildi) açık sayfaya hemen uygula.
    injectRules();
    return () => {
      nativeReady.current = false;
      view.removeEventListener("dom-ready", ready);
      view.removeEventListener("dom-ready", injectRules);
      view.removeEventListener("did-navigate", navigated);
      view.removeEventListener("did-navigate-in-page", navigated);
      view.removeEventListener("did-fail-load", failed);
      view.removeEventListener("did-start-loading", start);
      view.removeEventListener("did-stop-loading", stop);
    };
  }, [native, mode, revision, injectedCss]);

  const cancelRead = () => {
    activeRead.current?.abort();
    activeRead.current = null;
    setLoading(false);
  };
  const go = (value: string) => {
    try {
      const address = parseWebAddress(value);
      cancelRead();
      editingAddress.current = false;
      setInput(address);
      setError("");
      setReader("");
      setUrl(address);
      setCurrentUrl(address);
      setMode("frame");
      setRevision(n => n + 1);
    } catch (e) { setError(e instanceof Error ? e.message : t("br.invalid")); }
  };

  const read = async () => {
    cancelRead();
    const controller = new AbortController();
    activeRead.current = controller;
    setLoading(true);
    setMode("reader");
    setReader("");
    setError("");
    try {
      // This opt-in request sends the full address to a third party.
      const res = await fetch(`https://r.jina.ai/${currentUrl}`, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!text.trim()) throw new Error("Boş yanıt");
      if (activeRead.current === controller) setReader(text.slice(0, 40000));
    } catch {
      if (activeRead.current === controller && !controller.signal.aborted) setError(t("br.readFail"));
    } finally {
      if (activeRead.current === controller) { activeRead.current = null; setLoading(false); }
    }
  };

  return (
    <div className="flex h-full flex-col">
      <form onSubmit={e => { e.preventDefault(); go(input); }} className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] px-3 py-2">
        {native && <><Btn size="sm" onClick={() => nativeView.current?.goBack()} disabled={mode !== "frame" || !canBack} title={t("br.back")}>{t("br.backBtn")}</Btn><Btn size="sm" onClick={() => nativeView.current?.goForward()} disabled={mode !== "frame" || !canForward} title={t("br.forward")}>{t("br.forwardBtn")}</Btn></>}
        <input aria-label={t("br.address")} value={input} onChange={e => { editingAddress.current = true; setInput(e.target.value); setError(""); }} placeholder="https://ornek.com" className="min-w-[12rem] flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
        <button type="submit" className="rounded-xl bg-violet-600 px-3 py-1.5 text-xs text-white hover:bg-violet-500">{t("br.go")}</button>
        <Btn size="sm" onClick={() => { if (native && mode === "frame" && nativeReady.current) nativeView.current?.reload(); else go(currentUrl); }} title={t("br.reloadTitle")}>{t("br.reload")}</Btn>
        {!native && (externalAddress ? <a href={externalAddress} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-cyan-300/30 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-100 hover:bg-cyan-500/25">{t("br.openExternal")}</a> : <span aria-disabled="true" className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-white/40">{t("br.openExternal")}</span>)}
        <button type="button" data-bookmark-toggle aria-pressed={isBookmarked(bookmarks, currentUrl)} aria-label={t("br.bookmark")} title={t("br.bookmark")}
          disabled={!/^https?:\/\//i.test(currentUrl)}
          onClick={() => patchSettings({ bookmarks: toggleBookmark(bookmarks, currentUrl) })}
          className={`rounded-xl border px-3 py-1.5 text-xs disabled:cursor-default disabled:opacity-35 ${isBookmarked(bookmarks, currentUrl) ? "border-amber-300/40 bg-amber-400/15 text-amber-200" : "border-white/10 text-white/70 hover:bg-white/[0.07]"}`}>
          {isBookmarked(bookmarks, currentUrl) ? "★" : "☆"}
        </button>
      </form>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/[0.07] px-3 py-1.5">
        {LINKS.map(l => <button key={l.url} onClick={() => go(l.url)} className="rounded-md bg-white/[0.05] px-2 py-1 text-[10.5px] text-white/60 hover:bg-white/15">{l.label}</button>)}
        {(bookmarks ?? []).map((b) => (
          <span key={b} data-bookmark-chip={b} className="flex items-center gap-0.5 rounded-md bg-amber-400/10 py-0.5 pl-2 pr-0.5 text-[10.5px] text-amber-100/80">
            <button type="button" onClick={() => go(b)} title={b} className="max-w-44 truncate hover:underline">{b}</button>
            <button type="button" aria-label={t("br.bookmarkRemove")} onClick={() => patchSettings({ bookmarks: toggleBookmark(bookmarks, b) })} className="rounded px-1 hover:bg-white/10">×</button>
          </span>
        ))}
        {mode === "reader" && <Btn size="sm" onClick={() => { cancelRead(); if (native) { setUrl(currentUrl); setRevision(n => n + 1); } setMode("frame"); setError(""); }}>{t("br.backToFrame")}</Btn>}
        <Btn size="sm" onClick={() => void read()} disabled={loading}>{loading ? t("br.fetching") : t("br.fetchText")}</Btn>
      </div>
      <details className="shrink-0 border-b border-white/[0.07] px-3 py-1 text-[11px] leading-relaxed text-white/65">
        <summary className="cursor-pointer">{t("br.info")}</summary>
        <p>{native ? t("br.privacy.native") : t("br.privacy.web")}</p>
        <p>{t("br.privacy.reader")}</p>
      </details>
      {(pageRules.length > 0 || !native) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] px-3 py-1 text-[10.5px] text-white/45">
          <span className="capitalize">🧩 {t("br.extCount", { count: extensions.filter((e) => e.enabled).length })}</span>
          {pageRules.length > 0 && <span className="text-cyan-200/80">{t("br.rulesApplied", { count: pageRules.length, labels: pageRules.map(({ rule }) => rule.label).join(", ") })}</span>}
          {!native && <span className="text-white/30">{t("br.rulesNote")}</span>}
        </div>
      )}
      {native && pageLoading && <div role="status" className="shrink-0 px-3 text-xs text-white/60">{t("br.loading")}</div>}
      {error && <div role="alert" className="shrink-0 px-3 py-2 text-xs text-amber-300">{error}</div>}
      <div className="min-h-0 flex-1 bg-black/40">
        {mode === "frame" ? (
          native ? createElement("webview", { key: revision, ref: nativeView, src: url, title: "babel-web-native", className: "h-full w-full" }) :
          <iframe key={revision} title="babel-web" src={videoEmbed ?? url} className="h-full w-full" sandbox="allow-scripts allow-forms allow-popups allow-presentation" allow={videoEmbed ? "encrypted-media; picture-in-picture; fullscreen" : undefined} allowFullScreen={!!videoEmbed} referrerPolicy={videoEmbed ? "strict-origin-when-cross-origin" : "no-referrer"} />
        ) : loading ? (
          <div role="status" className="flex h-full items-center justify-center text-white/60">{t("br.fetching")}</div>
        ) : (
          <pre className="h-full overflow-y-auto whitespace-pre-wrap px-5 py-4 font-sans text-[13px] leading-relaxed text-slate-300">{reader || t("br.noContent")}</pre>
        )}
      </div>
    </div>
  );
}
