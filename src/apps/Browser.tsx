import { useState } from "react";
import { useOS } from "../os/store";
import { Btn } from "../ui/kit";

const LINKS = [
  { label: "Wikipedia", url: "https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2" },
  { label: "Open-Meteo", url: "https://open-meteo.com" },
  { label: "Ollama", url: "https://ollama.com" },
  { label: "Puter.js", url: "https://developer.puter.com" },
  { label: "GitHub", url: "https://github.com" },
];

export function Browser() {
  const { notify } = useOS();
  const [url, setUrl] = useState("https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2");
  const [input, setInput] = useState(url);
  const [mode, setMode] = useState<"frame" | "reader">("frame");
  const [reader, setReader] = useState("");
  const [loading, setLoading] = useState(false);

  const go = (u: string) => {
    const full = /^https?:\/\//.test(u) ? u : `https://${u}`;
    setUrl(full);
    setInput(full);
    setReader("");
    setMode("frame");
  };

  const read = async (u: string) => {
    setLoading(true);
    setMode("reader");
    try {
      const res = await fetch(`https://r.jina.ai/${u}`);
      const text = await res.text();
      setReader(text.slice(0, 40000));
    } catch {
      setReader("# Okuma modu\n\nBu sayfa okuma proxy'siyle alınamadı. Ağ bağlantısını ya da adresi kontrol et.");
      notify("Okuma modu", "İçerik alınamadı", "◍", "warn");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.07] px-3 py-2">
        <Btn size="sm" onClick={() => go(url)}>
          ⟳
        </Btn>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && go(input)}
          className="flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75"
        />
        <Btn size="sm" onClick={() => setMode(mode === "frame" ? "reader" : "frame")} variant={mode === "reader" ? "primary" : "ghost"}>
          {mode === "reader" ? "gömülü görünüm" : "oku"}
        </Btn>
        <Btn size="sm" onClick={() => void read(url)} disabled={loading}>
          {loading ? "◌" : "⤢ oku"}
        </Btn>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 border-b border-white/[0.07] px-3 py-1.5">
        {LINKS.map((l) => (
          <button key={l.url} onClick={() => go(l.url)} className="rounded-md bg-white/[0.05] px-2 py-1 text-[10.5px] text-white/50 hover:bg-white/15 hover:text-white/80">
            {l.label}
          </button>
        ))}
        <span className="ml-auto text-[10px] text-white/25">bazı siteler çerçevelemeyi engeller → “oku” modu metni çeker</span>
      </div>

      <div className="min-h-0 flex-1 bg-black/40">
        {mode === "frame" ? (
          <iframe title="babel-web" src={url} className="h-full w-full" sandbox="allow-scripts allow-forms allow-popups" />
        ) : loading ? (
          <div className="flex h-full items-center justify-center text-white/40">
            <span className="spin-slow mr-2">◌</span> okuma modu yükleniyor...
          </div>
        ) : (
          <pre className="h-full overflow-y-auto whitespace-pre-wrap px-5 py-4 font-sans text-[13px] leading-relaxed text-slate-300">{reader || "“oku” ile sayfa metnini çek."}</pre>
        )}
      </div>
    </div>
  );
}
