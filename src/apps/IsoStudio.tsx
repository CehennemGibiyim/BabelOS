import { useState } from "react";
import { buildKit, download, downloadKitZip } from "../os/buildkit";
import { Copy, Panel } from "../ui/kit";

const STEPS = [
  {
    t: "1 · Depoyu hazırla",
    c: `git init babelos && cd babelos
# ZIP içindeki klasörleri deponun köküne kopyala
npm install && npm run build`,
  },
  {
    t: "2 · Web demosunu GitHub Pages'e koy",
    c: `# Actions sekmesi → "Deploy BabelOS Web" otomatik çalışır.
# Settings → Pages → Source: GitHub Actions seç.
# Repo alt dizinine yayınlanıyorsa değişken ekle:
gh variable set PAGES_BASE --body "/babelos"`,
  },
  {
    t: "3 · ISO'yu CI ile derle (bedava)",
    c: `# Actions → "Build BabelOS ISO" → Run workflow
# ~15-25 dk içinde artifact olarak .iso düşer.
# Halka açık depolarda dakikalar ücretsizdir.`,
  },
  {
    t: "4 · Kendi makinede derle",
    c: `sudo ./build.sh            # archiso profili → out/*.iso
make qemu                  # sanal makinede dene
sudo babel-install /dev/nvme0n1   # gerçek kurulum`,
  },
  {
    t: "5 · Zekayı ücretsiz besle",
    c: `# Yerel (en ucuz, anahtar yok):
curl -fsSL https://ollama.com/install.sh | sh
ollama pull llama3.2

# Masaüstü animasyonu ve Nucleus için kurulum gerekmez.`,
  },
];

export function IsoStudio() {
  const files = buildKit();
  const [sel, setSel] = useState(files[0].path);
  const current = files.find((f) => f.path === sel) ?? files[0];

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-white/[0.07] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-white/90">⌸ ISO &amp; Paket Stüdyosu</h2>
            <p className="text-[12px] text-white/45">Gerçek Linux tabanlı kurulum medyası: archiso profili, babeld daemon, disk kurulum betiği ve CI iş akışları.</p>
          </div>
          <div className="ml-auto flex gap-2">
            <button onClick={() => void downloadKitZip()} className="rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 px-4 py-2 text-[12.5px] font-semibold text-white shadow-lg shadow-violet-900/40 hover:brightness-110">
              ⤓ Derleme kitini indir (.zip)
            </button>
          </div>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-4 lg:grid-cols-[280px_1fr]">
        <div className="space-y-2">
          <Panel title={`Kit içeriği (${files.length} dosya)`}>
            <div className="space-y-0.5">
              {files.map((f) => (
                <button
                  key={f.path}
                  onClick={() => setSel(f.path)}
                  className={`w-full truncate rounded-lg px-2 py-1.5 text-left font-mono text-[11px] transition ${sel === f.path ? "bg-violet-500/25 text-white" : "text-white/50 hover:bg-white/[0.07]"}`}
                >
                  {f.path}
                </button>
              ))}
            </div>
          </Panel>
          <Panel title="Neler var">
            <ul className="space-y-1.5 text-[11.5px] leading-snug text-white/45">
              <li>• <b className="text-white/70">babelos-profile/</b> — archiso profili, paket listesi, systemd servisi</li>
              <li>• <b className="text-white/70">babeld/babeld.py</b> — Python stdlib daemon (bağımlılık yok)</li>
              <li>• <b className="text-white/70">babel-install</b> — 8 adımda tam disk kurulumu</li>
              <li>• <b className="text-white/70">.github/workflows/</b> — Pages dağıtımı + ISO derleme CI</li>
              <li>• <b className="text-white/70">shell/hyprland.conf</b> — Wayland kabuk yapılandırması</li>
              <li>• <b className="text-white/70">docs/</b> — mimari, kurulum, ücretsiz sağlayıcı rehberi</li>
            </ul>
          </Panel>
        </div>

        <div className="min-w-0 space-y-3">
          <Panel
            title={current.path}
            right={
              <div className="flex gap-1.5">
                <Copy text={current.content} label="kopyala" />
                <button onClick={() => download(current.path.split("/").pop() ?? "dosya", current.content)} className="rounded-xl bg-white/[0.07] px-2.5 py-1.5 text-xs text-white/75 hover:bg-white/15">
                  ⤓ indir
                </button>
              </div>
            }
          >
            <pre className="max-h-72 overflow-auto rounded-xl bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-slate-300">{current.content}</pre>
          </Panel>

          <Panel title="Kurulum hattı">
            <div className="space-y-2.5">
              {STEPS.map((s) => (
                <div key={s.t} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-white/80">{s.t}</span>
                    <Copy text={s.c} label="" />
                  </div>
                  <pre className="overflow-x-auto rounded-lg bg-black/50 p-2.5 font-mono text-[11px] leading-relaxed text-emerald-100/80">{s.c}</pre>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Ücretsiz altyapı">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ["GitHub Pages", "Web demosu için statik hosting — ücretsiz, limitsiz"],
                ["GitHub Actions", "ISO derleme ve sürüm yayını — halka açık depoda ücretsiz"],
                ["Canvas 2D", "Hareketli masaüstü doğrudan tarayıcıda çizilir."],
                ["Ollama", "Yerel çıkarım — ücretsiz, çevrimdışı, 2 GB model"],
                ["Open-Meteo", "Hava durumu verisi — anahtar yok, ücretsiz"],
                ["r.jina.ai", "Okuma modu metin proxy'si — ücretsiz"],
              ].map(([a, b]) => (
                <div key={a} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                  <div className="text-[12.5px] font-medium text-white/80">{a}</div>
                  <div className="text-[11px] text-white/40">{b}</div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
