import { useEffect, useState } from "react";
import { generateImage } from "../os/ai";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Btn, Panel } from "../ui/kit";

const STYLES = ["sinematik ışık", "izometrik 3B", "aquarell suluboya", "neon cyberpunk", "minimal line-art", "retro pixel-art"];

export function ImageStudio({ win }: { win: WindowState }) {
  const { settings, notify } = useOS();
  const [prompt, setPrompt] = useState((win.props?.prompt as string) ?? "yapay zeka çekirdeğinin içinde parlayan bir sistem, koyu arka plan, ışık ipleri");
  const [style, setStyle] = useState("");
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [provider, setProvider] = useState("");
  const [ms, setMs] = useState(0);

  useEffect(() => {
    if ((win.props?.prompt as string) && !url) void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setUrl("");
    const t0 = performance.now();
    try {
      const full = style ? `${prompt}, ${style}, yüksek detay` : prompt;
      const res = await generateImage(settings.ai, full);
      setUrl(res.url);
      setProvider(res.provider);
      setMs(Math.round(performance.now() - t0));
      notify("Görsel üretildi", `${res.provider} · /home/babel/Gorseller`, "✦", "ok");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-white/[0.07] px-4 py-3">
        <h2 className="text-[15px] font-semibold text-white/90">✦ Görüntü Stüdyosu</h2>
        <p className="text-[12px] text-white/45">Nucleus, metninden yerel olarak SVG oluşturur. İsteğe bağlı bulut üretimi ücretli olabilir.</p>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[13px] text-white placeholder-white/25 focus:border-sky-400/60"
            placeholder="Ne görmek istiyorsun?"
          />
          <div className="flex flex-wrap gap-1.5">
            {STYLES.map((s) => (
              <button
                key={s}
                onClick={() => setStyle(style === s ? "" : s)}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition ${style === s ? "border-sky-400/60 bg-sky-500/20 text-white" : "border-white/10 bg-white/[0.04] text-white/50 hover:text-white/80"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Btn variant="primary" onClick={() => void generate()} disabled={busy}>
              {busy ? "◌ üretiliyor..." : "✦ Üret"}
            </Btn>
            {url && (
              <Btn
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "babel-art.svg";
                  a.click();
                }}
              >
                ⤓ indir
              </Btn>
            )}
            {url && (
              <Btn onClick={() => setUrl(url)} title="Galeride saklandı">
                💾 diske yazıldı
              </Btn>
            )}
          </div>
          {provider && (
            <div className="text-[11px] text-white/40">
              {provider} · {ms} ms · kayıt: /home/babel/Gorseller
            </div>
          )}
          <Panel title="Nasıl çalışır">
            <ul className="space-y-1.5 text-[12px] text-white/50">
              <li>• **Puter Cloud** bağlıysa gerçek üretken görsel modeli kullanılır (anahtar gerekmez).</li>
              <li>• Ağ yoksa **Nucleus** prompt'tan türetilen deterministik SVG üretir — sistem her koşulda çalışır.</li>
              <li>• Üretilen görsel sanal diske yazılır; Dosyalar uygulamasından ulaşılır.</li>
            </ul>
          </Panel>
        </div>

        <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-white/10 bg-black/40 p-3">
          {busy ? (
            <div className="text-center text-white/45">
              <div className="spin-slow mx-auto mb-3 h-8 w-8 rounded-full border-2 border-white/20 border-t-sky-400" />
              görsel sentezleniyor...
            </div>
          ) : url ? (
            <img src={url} alt="üretilen görsel" className="max-h-full max-w-full rounded-xl shadow-2xl" />
          ) : (
            <div className="text-center text-white/30">
              <div className="mb-2 text-4xl opacity-40">✦</div>
              henüz görsel yok
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
