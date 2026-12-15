import { useState } from "react";
import { buildKit, download, downloadKitZip } from "../os/buildkit";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { Copy, Panel } from "../ui/kit";

const STEPS = [
  {
    t: "iso.step.1",
    c: `# Deneysel kaynaklar: ISO veya kurulum doğrulanmış değildir.
# İndirdiğin ZIP içeriğini sanal makinede incele.`,
  },
  {
    t: "iso.step.2",
    c: `# Depo Settings → Pages → Source: GitHub Actions
# Web sürümü ISO'dan bağımsızdır.`,
  },
  {
    t: "iso.step.3",
    c: `# archiso, paketler ve önyükleme henüz uçtan uca doğrulanmadı.
# Sadece yedekli ve izole bir sanal makinede araştır.
# Gerçek diskte babel-install çalıştırma: veri kaybına yol açabilir.`,
  },
];

export function IsoStudio() {
  const t = useT();
  const settings = useOS((s) => s.settings);
  const files = buildKit(settings.kbLayout);
  const [sel, setSel] = useState(files[0].path);
  const current = files.find((f) => f.path === sel) ?? files[0];

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-white/[0.07] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-white/90">⌸ {t("iso.title")}</h2>
            <p className="text-[12px] text-white/45">{t("iso.about")}</p>
          </div>
          <div className="ml-auto flex gap-2">
            <button onClick={() => void downloadKitZip(settings.kbLayout)} className="rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 px-4 py-2 text-[12.5px] font-semibold text-white shadow-lg shadow-violet-900/40 hover:brightness-110">
              {t("iso.downloadKit")}
            </button>
          </div>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-4 lg:grid-cols-[280px_1fr]">
        <div className="space-y-2">
          <Panel title={t("iso.kit", { count: files.length })}>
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
          <Panel title={t("iso.whats.panel")}>
            <ul className="space-y-1.5 text-[11.5px] leading-snug text-white/45">
              <li>• <b className="text-white/70">babelos-profile/</b> — {t("iso.item.1")}</li>
              <li>• <b className="text-white/70">babeld/babeld.py</b> — {t("iso.item.2")}</li>
              <li>• <b className="text-white/70">babel-install</b> — {t("iso.item.3")}</li>
              <li>• <b className="text-white/70">.github/workflows/</b> — {t("iso.item.4")}</li>
              <li>• <b className="text-white/70">shell/hyprland.conf</b> — {t("iso.item.5")}</li>
              <li>• <b className="text-white/70">docs/</b> — {t("iso.item.6")}</li>
            </ul>
          </Panel>
        </div>

        <div className="min-w-0 space-y-3">
          <Panel
            title={current.path}
            right={
              <div className="flex gap-1.5">
                <Copy text={current.content} label={t("iso.copy")} />
                <button onClick={() => download(current.path.split("/").pop() ?? "dosya", current.content)} className="rounded-xl bg-white/[0.07] px-2.5 py-1.5 text-xs text-white/75 hover:bg-white/15">
                  {t("ui.download")}
                </button>
              </div>
            }
          >
            <pre className="max-h-72 overflow-auto rounded-xl bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-slate-300">{current.content}</pre>
          </Panel>

          <Panel title={t("iso.pipeline")}>
            <div className="space-y-2.5">
              {STEPS.map((s) => (
                <div key={s.t} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-white/80">{t(s.t)}</span>
                    <Copy text={s.c} label="" />
                  </div>
                  <pre className="overflow-x-auto rounded-lg bg-black/50 p-2.5 font-mono text-[11px] leading-relaxed text-emerald-100/80">{s.c}</pre>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title={t("iso.free.panel")}>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ["GitHub Pages", t("iso.infra.1")],
                ["GitHub Actions", t("iso.infra.2")],
                ["Canvas 2D", t("iso.infra.3")],
                ["Ollama", t("iso.infra.4")],
                ["Open-Meteo", t("iso.infra.5")],
                ["r.jina.ai", t("iso.infra.6")],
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
