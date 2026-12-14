import { createElement, useEffect, useRef, useState } from "react";
import type { WebviewTag, DidNavigateEvent, DidNavigateInPageEvent, DidFailLoadEvent } from "electron";
import { parseWebAddress, youtubeVideoEmbed } from "../os/webAddress";
import { useExtensions } from "../os/extensions";
import { useTrust } from "../os/trust";
import { activeRuleExtensions } from "../os/extensionPolicy";
import { rulesForAddress } from "../os/extensionPackage";
import { Btn } from "../ui/kit";

const LINKS = [
  { label: "Wikipedia", url: "https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2" },
  { label: "Open-Meteo", url: "https://open-meteo.com" },
  { label: "Ollama", url: "https://ollama.com" },
  { label: "GitHub", url: "https://github.com" },
];

export function Browser() {
  const [url, setUrl] = useState("https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2");
  const [input, setInput] = useState(url);
  const [mode, setMode] = useState<"frame" | "reader">("frame");
  const [reader, setReader] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [currentUrl, setCurrentUrl] = useState(url);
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
      if (event.isMainFrame && event.errorCode !== -3) setError("Sayfa yüklenemedi. Adresi ve internet bağlantısını kontrol edin.");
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
    } catch (e) { setError(e instanceof Error ? e.message : "Geçersiz adres."); }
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
      if (activeRead.current === controller && !controller.signal.aborted) setError("Okuma servisi yanıt vermedi veya sayfayı getiremedi. Normal tarayıcıda açmayı deneyin.");
    } finally {
      if (activeRead.current === controller) { activeRead.current = null; setLoading(false); }
    }
  };

  return (
    <div className="flex h-full flex-col">
      <form onSubmit={e => { e.preventDefault(); go(input); }} className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] px-3 py-2">
        {native && <><Btn size="sm" onClick={() => nativeView.current?.goBack()} disabled={mode !== "frame" || !canBack} title="Geri">← Geri</Btn><Btn size="sm" onClick={() => nativeView.current?.goForward()} disabled={mode !== "frame" || !canForward} title="İleri">İleri →</Btn></>}
        <input aria-label="Web adresi" value={input} onChange={e => { editingAddress.current = true; setInput(e.target.value); setError(""); }} placeholder="https://ornek.com" className="min-w-[12rem] flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
        <button type="submit" className="rounded-xl bg-violet-600 px-3 py-1.5 text-xs text-white hover:bg-violet-500">Git</button>
        <Btn size="sm" onClick={() => { if (native && mode === "frame" && nativeReady.current) nativeView.current?.reload(); else go(currentUrl); }} title="Geçerli adresi yeniden yükle">⟳ Yenile</Btn>
        {!native && (externalAddress ? <a href={externalAddress} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-cyan-300/30 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-100 hover:bg-cyan-500/25">Normal tarayıcıda aç ↗</a> : <span aria-disabled="true" className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-white/40">Normal tarayıcıda aç ↗</span>)}
      </form>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/[0.07] px-3 py-1.5">
        {LINKS.map(l => <button key={l.url} onClick={() => go(l.url)} className="rounded-md bg-white/[0.05] px-2 py-1 text-[10.5px] text-white/60 hover:bg-white/15">{l.label}</button>)}
        {mode === "reader" && <Btn size="sm" onClick={() => { cancelRead(); if (native) { setUrl(currentUrl); setRevision(n => n + 1); } setMode("frame"); setError(""); }}>Gömülü görünüme dön</Btn>}
        <Btn size="sm" onClick={() => void read()} disabled={loading}>{loading ? "Metin alınıyor…" : "Metni getir (adres üçüncü tarafa gider)"}</Btn>
      </div>
      <details className="shrink-0 border-b border-white/[0.07] px-3 py-1 text-[11px] leading-relaxed text-white/65">
        <summary className="cursor-pointer">Bilgi ve gizlilik</summary>
        <p>{native ? "Yerel görünümde açılır pencereler ve site izinleri kapalıdır. İndirmeler kaydetme onayı ister; dosyalar otomatik çalıştırılmaz." : "Web demosunda siteler çerçevelemeyi engelleyebilir; yerel masaüstü uygulaması ayrı çalışır. Gömülü sayfa adresi her zaman güncellenmez."}</p>
        <p>Metin getirme, son gidilen adresin tamamını üçüncü taraf r.jina.ai servisine gönderir; gizli bağlantılarda kullanmayın.</p>
      </details>
      {(pageRules.length > 0 || !native) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] px-3 py-1 text-[10.5px] text-white/45">
          <span className="capitalize">🧩 {extensions.filter((e) => e.enabled).length} eklenti etkin</span>
          {pageRules.length > 0 && <span className="text-cyan-200/80">{pageRules.length} kural bu sayfaya uygulandı: {pageRules.map(({ rule }) => rule.label).join(", ")}</span>}
          {!native && <span className="text-white/30">Kurallar gömülü görünümde çalışır; betik eklentileri yerel kabuk ister.</span>}
        </div>
      )}
      {native && pageLoading && <div role="status" className="shrink-0 px-3 text-xs text-white/60">Sayfa yükleniyor…</div>}
      {error && <div role="alert" className="shrink-0 px-3 py-2 text-xs text-amber-300">{error}</div>}
      <div className="min-h-0 flex-1 bg-black/40">
        {mode === "frame" ? (
          native ? createElement("webview", { key: revision, ref: nativeView, src: url, title: "babel-web-native", className: "h-full w-full" }) :
          <iframe key={revision} title="babel-web" src={videoEmbed ?? url} className="h-full w-full" sandbox="allow-scripts allow-forms allow-popups allow-presentation" allow={videoEmbed ? "encrypted-media; picture-in-picture; fullscreen" : undefined} allowFullScreen={!!videoEmbed} referrerPolicy={videoEmbed ? "strict-origin-when-cross-origin" : "no-referrer"} />
        ) : loading ? (
          <div role="status" className="flex h-full items-center justify-center text-white/60">Metin alınıyor…</div>
        ) : (
          <pre className="h-full overflow-y-auto whitespace-pre-wrap px-5 py-4 font-sans text-[13px] leading-relaxed text-slate-300">{reader || "İçerik gösterilemiyor."}</pre>
        )}
      </div>
    </div>
  );
}
