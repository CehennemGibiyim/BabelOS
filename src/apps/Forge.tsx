import { useEffect, useState } from "react";
import { providerLabel } from "../os/ai";
import { useCustom } from "../os/custom";
import { forgeApp, removeApp } from "../os/forge";
import { packageForgeApp } from "../os/packages";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Btn, Panel } from "../ui/kit";

const IDEAS = [
  "Yapılacaklar listesi uygulaması (kategoriler, localStorage)",
  "Odak sayaç — 25 dakika pomodoro",
  "Birim dönüştürücü: metre, kilo, sıcaklık",
  "Renk paleti üretici ve kopyalanabilir kodlar",
  "Çizim tahtası — fırça boyutu ve renk seçimi",
  "Fatura/kdv hesaplayıcı",
  "Flash kart çalışma uygulaması",
  "Markdown not defteri",
];

export function Forge({ win }: { win: WindowState }) {
  const { settings, notify, openApp, addLog } = useOS();
  const apps = useCustom((s) => s.apps);
  const [prompt, setPrompt] = useState((win.props?.seed as string) ?? "");
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [result, setResult] = useState<{ id: string; name: string; html: string; provider: string; diskSaved: boolean; ms: number } | null>(null);

  const stepTexts = ["istek analiz ediliyor", "arayüz planı çıkarılıyor", "kod yazılıyor", "sandbox'ta derleniyor", "sisteme kuruluyor"];

  useEffect(() => {
    const seed = (win.props?.seed as string) ?? "";
    if (seed && !busy) setPrompt(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const build = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setResult(null);
    setSteps([]);
    let i = 0;
    const t = setInterval(() => {
      if (i < stepTexts.length) setSteps((s) => [...s, stepTexts[i++]]);
    }, 620);
    try {
      const res = await forgeApp(prompt, settings.ai);
      clearInterval(t);
      setSteps(stepTexts);
      setResult(res);
      notify(res.diskSaved ? "Uygulama kuruldu" : "Uygulama kısmen kuruldu", res.diskSaved ? `${res.name} · dock’a eklendi` : `${res.name} uygulama listesinde, ancak kaynak sanal diske kaydedilemedi.`, "⚗", res.diskSaved ? "ok" : "warn");
      addLog("ai", `fabrika: ${res.name} (${res.provider}, ${res.ms} ms)`);
    } catch (e) {
      clearInterval(t);
      notify("Fabrika hatası", e instanceof Error ? e.message : "bilinmeyen hata", "⚠", "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b border-white/[0.07] px-4 py-3">
        <h2 className="text-[15px] font-semibold text-white/90">⚗ Uygulama Fabrikası</h2>
        <p className="mt-0.5 text-[12px] text-white/45">
          Yazılım kurmaya gerek yok. Ne istediğini yaz; sistem tek dosyalık çalışan uygulamayı üretir, <b className="text-white/70">/apps</b> dizinine kurar ve dock'a ekler.
        </p>
      </div>

      <div className="space-y-3 p-4">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void build();
          }}
          rows={3}
          placeholder="Örn: kategorili yapılacaklar uygulaması, veriler tarayıcıda kalsın"
          className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[13.5px] text-white placeholder-white/25 focus:border-fuchsia-400/60"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Btn variant="primary" onClick={() => void build()} disabled={busy || !prompt.trim()}>
            {busy ? "◌ üretiliyor..." : "⚗ Üret ve kur"}
          </Btn>
          {busy && <span className="text-[12px] text-fuchsia-300">{steps[steps.length - 1] ?? "hazırlanıyor"}</span>}
          {!busy && <span className="text-[11px] text-white/35">Ctrl+Enter ile kısayol</span>}
        </div>

        {busy && (
          <div className="space-y-1.5 rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/[0.06] p-3">
            {steps.map((s, i) => (
              <div key={i} className="flex items-center gap-2 text-[12px] text-white/70">
                <span className="text-emerald-300">✓</span> {s}
              </div>
            ))}
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-gradient-to-r from-fuchsia-500 to-violet-500 transition-all" style={{ width: `${(steps.length / stepTexts.length) * 100}%` }} />
            </div>
          </div>
        )}

        {result && (
          <Panel className="border-emerald-400/25">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-emerald-300">✓</span>
              <b className="text-[13px] text-white/90">{result.name}</b>
              <span className="text-[11px] text-white/40">
                {providerLabel(result.provider) === "Otomatik" ? result.provider : result.provider} · {result.ms} ms · {Math.round(result.html.length / 1024)} KB
              </span>
              <div className="ml-auto flex gap-1.5">
                <Btn size="sm" variant="primary" onClick={() => openApp(`custom:${result.id}`)}>
                  Başlat
                </Btn>
                <Btn size="sm" disabled={!result.diskSaved} onClick={() => openApp("code", { path: `/apps/${result.id}.html`, mode: "preview" })}>
                  Kaynağı aç
                </Btn>
                <Btn size="sm" onClick={() => {
                  const pkg = packageForgeApp({ id: result.id, name: result.name, icon: "⚗", html: result.html, desc: "BabelOS Fabrikası ile üretildi", provider: result.provider });
                  if (!pkg.ok) notify("Paketlenemedi", pkg.error?.message ?? "", "err");
                  else notify("Paket indirildi", ".bapp dosyası başka bir BabelOS kopyasında kurulabilir.", "📦", "ok");
                }}>
                  .bapp indir
                </Btn>
              </div>
            </div>
            {!result.diskSaved && <p role="status" className="mb-2 text-xs text-amber-200">Kaynak dosyası sanal diske kaydedilemedi; uygulama ayrı uygulama listesinde bulunuyor.</p>}
            <iframe title="önizleme" sandbox="allow-scripts allow-modals" srcDoc={result.html} className="h-64 w-full rounded-xl border border-white/10 bg-black/40" />
          </Panel>
        )}

        <Panel title="Kurulu fabrika uygulamaları">
          {!apps.length && <div className="text-[12px] text-white/35">Henüz kurulan uygulama yok. Yukarıdaki fikirlerden birini seç.</div>}
          <div className="grid gap-2 sm:grid-cols-2">
            {apps.map((a) => (
              <div key={a.id} className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-fuchsia-500 to-pink-600 text-base">{a.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-medium text-white/85">{a.name}</div>
                  <div className="truncate text-[10.5px] text-white/35">
                    {a.provider} · {Math.round(a.html.length / 1024)} KB
                  </div>
                </div>
                <Btn size="sm" onClick={() => openApp(`custom:${a.id}`)}>
                  ▶
                </Btn>
                <Btn size="sm" variant="danger" onClick={() => removeApp(a.id)}>
                  ✕
                </Btn>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Hazır istekler">
          <div className="flex flex-wrap gap-2">
            {IDEAS.map((i) => (
              <button key={i} onClick={() => setPrompt(i)} className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] text-white/55 hover:border-fuchsia-400/40 hover:text-white/90">
                {i}
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
