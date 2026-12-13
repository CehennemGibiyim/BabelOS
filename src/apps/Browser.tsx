import { createElement, useEffect, useRef, useState } from "react";
import { parseWebAddress, youtubeVideoEmbed } from "../os/webAddress";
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
  const videoEmbed = youtubeVideoEmbed(url);
  const native = (window as Window & { babelNative?: { webview?: boolean } }).babelNative?.webview === true;
  const activeRead = useRef<AbortController | null>(null);
  let externalAddress: string | null = null;
  try { externalAddress = parseWebAddress(input); } catch { /* wait for a valid address */ }
  useEffect(() => () => activeRead.current?.abort(), []);

  const cancelRead = () => {
    activeRead.current?.abort();
    activeRead.current = null;
    setLoading(false);
  };
  const go = (value: string) => {
    try {
      const address = parseWebAddress(value);
      cancelRead();
      setUrl(address);
      setInput(address);
      setError("");
      setReader("");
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
      const res = await fetch(`https://r.jina.ai/${url}`, { signal: controller.signal });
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
        <input aria-label="Web adresi" value={input} onChange={e => { setInput(e.target.value); setError(""); }} placeholder="https://ornek.com" className="min-w-[12rem] flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
        <button type="submit" className="rounded-xl bg-violet-600 px-3 py-1.5 text-xs text-white hover:bg-violet-500">Git</button>
        <Btn size="sm" onClick={() => go(url)} title="Geçerli adresi yeniden yükle">⟳ Yenile</Btn>
        {!native && (externalAddress ? <a href={externalAddress} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-cyan-300/30 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-100 hover:bg-cyan-500/25">Normal tarayıcıda aç ↗</a> : <span aria-disabled="true" className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-white/40">Normal tarayıcıda aç ↗</span>)}
      </form>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/[0.07] px-3 py-1.5">
        {LINKS.map(l => <button key={l.url} onClick={() => go(l.url)} className="rounded-md bg-white/[0.05] px-2 py-1 text-[10.5px] text-white/60 hover:bg-white/15">{l.label}</button>)}
        {mode === "reader" && <Btn size="sm" onClick={() => { cancelRead(); setMode("frame"); setError(""); }}>Gömülü görünüme dön</Btn>}
        <Btn size="sm" onClick={() => void read()} disabled={loading}>{loading ? "Metin alınıyor…" : "Metni getir (üçüncü taraf)"}</Btn>
      </div>
      <div className="shrink-0 border-b border-white/[0.07] px-3 py-2 text-[11px] leading-relaxed text-white/65">
        {native ? "Yerel tarayıcı görünümü: sayfa bağlantıları adres çubuğunu henüz güncellemez. Açılır pencereler, izinler ve indirmeler güvenlik için kapalıdır; bazı siteler veya oturum açma çalışmayabilir." : "Web demosunda bazı siteler çerçevelemeyi engeller. Bunları sistem içinde açmak için yerel BabelOS uygulaması gerekir. Gömülü sayfanın bağlantıları adres çubuğunu güncellemeyebilir."}
        {!native && <><br />YouTube video bağlantıları, video sahibi izin verirse gömülü oynatıcıyla açılır; YouTube ana sayfası ve bazı videolar desteklenmeyebilir.</>}
        <br />Metin getirme, son gidilen adresin tamamını üçüncü taraf r.jina.ai servisine gönderir; özel veya gizli bağlantılarda kullanmayın. Sayfa her zaman getirilemeyebilir.
      </div>
      {error && <div role="alert" className="shrink-0 px-3 py-2 text-xs text-amber-300">{error}</div>}
      <div className="min-h-0 flex-1 bg-black/40">
        {mode === "frame" ? (
          native ? createElement("webview", { key: revision, src: url, title: "babel-web-native", className: "h-full w-full" }) :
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
