import { useEffect, useState } from "react";
import { generateImage } from "../os/ai";
import { useT } from "../os/i18n";
import { getNode } from "../os/fs";
import { localSvgForDisk } from "../os/imageStorage";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Btn, Panel } from "../ui/kit";

const STYLE_KEYS = ["img.style.1", "img.style.2", "img.style.3", "img.style.4", "img.style.5", "img.style.6"] as const;

export function ImageStudio({ win }: { win: WindowState }) {
  const t = useT();
  const { settings, notify } = useOS();
  const [prompt, setPrompt] = useState((win.props?.prompt as string) ?? "yapay zeka çekirdeğinin içinde parlayan bir sistem, koyu arka plan, ışık ipleri");
  const [style, setStyle] = useState("");
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [provider, setProvider] = useState("");
  const [ms, setMs] = useState(0);
  const [savedPath, setSavedPath] = useState("");

  useEffect(() => {
    if ((win.props?.prompt as string) && !url) void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setUrl("");
    setSavedPath("");
    setProvider("");
    const t0 = performance.now();
    try {
      const full = style ? `${prompt}, ${style}, ${t("img.detail")}` : prompt;
      const res = await generateImage(settings.ai, full);
      setUrl(res.url);
      setProvider(res.provider);
      setMs(Math.round(performance.now() - t0));
      notify(t("img.generated.t"), `${res.provider} · ${t("img.generated.b")}`, "✦", "info");
    } finally {
      setBusy(false);
    }
  };

  const svg = localSvgForDisk(url, provider);
  const saveToDisk = async () => {
    if (!svg && !url) return;
    const os = useOS.getState();
    const folder = "/home/babel/Gorseller";
    if (!os.makeDir(folder)) {
      notify(t("img.saveFail.t"), t("img.saveFail.b1"), "⚠", "err");
      return;
    }
    // Yerel SVG doğrudan yazılır; bulut/data URL indirilir (CORS engeli
    // varsa sağlayıcı sayfasından indirme önerilir — dürüst hata).
    let content = svg ?? url;
    let ext = svg ? "svg" : "png";
    if (!svg && !url.startsWith("data:")) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        content = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(new Error("read"));
          r.readAsDataURL(blob);
        });
        ext = blob.type.includes("svg") ? "svg" : blob.type.includes("jpeg") ? "jpg" : "png";
      } catch {
        notify(t("img.saveFail.t"), t("img.cloudFail"), "⚠", "err");
        return;
      }
    } else if (!svg && url.startsWith("data:image/")) {
      ext = url.includes("svg") ? "svg" : url.includes("jpeg") || url.includes("jpg") ? "jpg" : "png";
    }
    const stamp = Date.now();
    let path = `${folder}/babel-art-${stamp}.${ext}`;
    let suffix = 0;
    while (getNode(useOS.getState().fs, path) && suffix < 1000) path = `${folder}/babel-art-${stamp}-${++suffix}.${ext}`;
    if (getNode(useOS.getState().fs, path) || !os.writePath(path, content)) {
      notify(t("img.saveFail.t"), t("img.saveFail.b2"), "⚠", "err");
      return;
    }
    setSavedPath(path);
    notify(t("img.saved.t"), path, "✦", "ok");
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-white/[0.07] px-4 py-3">
        <h2 className="text-[15px] font-semibold text-white/90">✦ {t("app.image")}</h2>
        <p className="text-[12px] text-white/45">{t("img.about")}</p>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[13px] text-white placeholder-white/25 focus:border-sky-400/60"
            placeholder={t("img.prompt.ph")}
          />
          <div className="flex flex-wrap gap-1.5">
            {STYLE_KEYS.map((key) => {
              const s = t(key);
              return (
              <button
                key={key}
                onClick={() => setStyle(style === s ? "" : s)}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition ${style === s ? "border-sky-400/60 bg-sky-500/20 text-white" : "border-white/10 bg-white/[0.04] text-white/50 hover:text-white/80"}`}
              >
                {s}
              </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <Btn variant="primary" onClick={() => void generate()} disabled={busy}>
              {busy ? t("img.busy") : t("img.generate")}
            </Btn>
            {(svg || url) && <Btn onClick={() => void saveToDisk()}>{t("img.save")}</Btn>}
            {url && (
              <Btn
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = url.startsWith("data:image/svg+xml") ? "babel-art.svg" : "babel-art";
                  a.click();
                }}
              >
                {t("ui.download")}
              </Btn>
            )}
          </div>
          {provider && (
            <div role="status" className="text-[11px] text-white/60">
              {provider} · {ms} ms · {savedPath ? t("img.savedPath", { path: savedPath }) : t("img.previewOnly")}
              {!svg && ` · ${t("img.cloudNote")}`}
            </div>
          )}
          <Panel title={t("how.panel")}>
            <ul className="space-y-1.5 text-[12px] text-white/50">
              <li>{t("img.how.1")}</li>
              <li>{t("img.how.2")}</li>
              <li>{t("img.how.3")}</li>
            </ul>
          </Panel>
        </div>

        <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-white/10 bg-black/40 p-3">
          {busy ? (
            <div className="text-center text-white/45">
              <div className="spin-slow mx-auto mb-3 h-8 w-8 rounded-full border-2 border-white/20 border-t-sky-400" />
              {t("img.synth")}
            </div>
          ) : url ? (
            <img src={url} alt={t("img.alt")} className="max-h-full max-w-full rounded-xl shadow-2xl" />
          ) : (
            <div className="text-center text-white/30">
              <div className="mb-2 text-4xl opacity-40">✦</div>
              {t("img.none")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
