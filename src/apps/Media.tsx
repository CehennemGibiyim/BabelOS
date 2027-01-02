import { useEffect, useMemo, useRef, useState } from "react";
import { getNode } from "../os/fs";
import type { FSNode } from "../os/types";
import { useOS } from "../os/store";
import { useT } from "../os/i18n";
import { queueShuffle, queueStep } from "../os/mediaQueue";

/* Medya Merkezi — resim görüntüleyici + ses/video oynatıcı.
   fs'teki medya dosyalarını toplar; örnek galeri ve demo ses üretimi
   tamamen kendi kodumuzla yapılır (harici asset yok). */

const SAMPLES = "/home/babel/Örnekler";

type MediaFile = { path: string; name: string; content: string };
type AvFile = MediaFile & { kind: "audio" | "video" };

function walk(node: FSNode, base: string, out: MediaFile[]): void {
  const path = base === "/" ? `/${node.name}` : `${base}/${node.name}`;
  if (node.type === "file" && typeof node.content === "string") {
    out.push({ path, name: node.name, content: node.content });
  }
  if (node.children) for (const child of Object.values(node.children)) walk(child, path, out);
}

function collect(root: FSNode): MediaFile[] {
  const out: MediaFile[] = [];
  if (root.children) for (const child of Object.values(root.children)) walk(child, "", out);
  return out;
}

function imageUrl(f: MediaFile): string | null {
  if (f.content.startsWith("data:image/")) return f.content;
  if (f.name.toLowerCase().endsWith(".svg") && f.content.includes("<svg")) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(f.content)}`;
  }
  return null;
}

const isAudio = (n: string, c: string) => c.startsWith("data:audio/") || /\.(mp3|wav|ogg|m4a|flac)$/i.test(n);
const isVideo = (n: string, c: string) => c.startsWith("data:video/") || /\.(mp4|webm|ogv|mov)$/i.test(n);

/**1.2 sn'lik demo ses — saf JS ile üretilmiş WAV (C5 arpej). */
function demoWav(): string {
  const rate = 16000;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const dur = 0.3;
  const n = Math.floor(rate * dur * notes.length);
  const bytes = new Uint8Array(44 + n * 2);
  const dv = new DataView(bytes.buffer);
  const wstr = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i);
  };
  wstr(0, "RIFF");
  dv.setUint32(4, 36 + n * 2, true);
  wstr(8, "WAVE");
  wstr(12, "fmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  wstr(36, "data");
  dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const noteIdx = Math.min(notes.length - 1, Math.floor(t / dur));
    const local = t - noteIdx * dur;
    const env = Math.min(1, local / 0.02, (dur - local) / 0.08);
    const v = Math.sin(2 * Math.PI * notes[noteIdx] * t) * 0.38 * Math.max(0, env);
    dv.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

const SAMPLE_SVGS: [string, string][] = [
  [
    "babel-logo.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><rect width="320" height="200" rx="16" fill="#0b1224"/><circle cx="160" cy="100" r="58" fill="url(#g)"/><path d="M132 132 L160 62 L188 132 Z" fill="#fff" opacity="0.92"/><text x="160" y="176" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#94a3b8">BabelOS</text></svg>`,
  ],
  [
    "geometri.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="#111827"/><circle cx="70" cy="70" r="44" fill="#f87171"/><rect x="130" y="30" width="80" height="80" rx="10" fill="#facc15"/><polygon points="250,26 296,110 204,110" fill="#4ade80"/><rect x="30" y="140" width="260" height="18" rx="9" fill="#60a5fa"/><rect x="30" y="168" width="180" height="18" rx="9" fill="#a78bfa"/></svg>`,
  ],
  [
    "ufuk.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#0f172a"/></linearGradient></defs><rect width="320" height="200" fill="url(#s)"/><circle cx="240" cy="60" r="26" fill="#fde68a"/><rect y="120" width="320" height="80" fill="#065f46"/><path d="M0 140 Q80 110 160 140 T320 136 V200 H0 Z" fill="#047857"/><path d="M0 164 Q100 140 200 166 T320 160 V200 H0 Z" fill="#064e3b"/></svg>`,
  ],
];

export function Media() {
  const t = useT();
  const fs = useOS((s) => s.fs);
  const writePath = useOS((s) => s.writePath);
  const makeDir = useOS((s) => s.makeDir);
  const notify = useOS((s) => s.notify);
  const [tab, setTab] = useState<"image" | "av">("image");
  const [selected, setSelected] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [avCurrent, setAvCurrent] = useState<string | null>(null);
  const [shuffle, setShuffle] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Örnek galeri — ilk açılışta fs'e yazılır.
  useEffect(() => {
    if (getNode(useOS.getState().fs, `${SAMPLES}/babel-logo.svg`)) return;
    makeDir(SAMPLES);
    for (const [name, svg] of SAMPLE_SVGS) writePath(`${SAMPLES}/${name}`, svg);
  }, [makeDir, writePath]);

  const all = useMemo(() => collect(fs), [fs]);
  const images = useMemo(() => all.map((f) => ({ f, url: imageUrl(f) })).filter((x) => x.url), [all]);
  const audios = useMemo(() => all.filter((f) => isAudio(f.name, f.content)), [all]);
  const videos = useMemo(() => all.filter((f) => isVideo(f.name, f.content)), [all]);
  // Birleşik oynatma kuyruğu: önce sesler, sonra videolar (toplanma sırasıyla).
  const queue = useMemo<AvFile[]>(
    () => [...audios.map((f) => ({ ...f, kind: "audio" as const })), ...videos.map((f) => ({ ...f, kind: "video" as const }))],
    [audios, videos],
  );
  const avFile = queue.find((x) => x.path === avCurrent) ?? null;
  const avStep = (dir: 1 | -1) => {
    const paths = queue.map((x) => x.path);
    // Karıştırma açıksa ileri rastgele (farklı) öğe, geri her zaman doğrusal.
    const next = dir === 1 && shuffle ? queueShuffle(paths, avFile?.path ?? null) : queueStep(paths, avFile?.path ?? null, dir);
    if (next) setAvCurrent(next);
  };
  // Parça bitince kuyruktakine geç; tek öğeli kuyrukta oynatıcı kapanır.
  const avEnded = () => {
    if (!avFile) return;
    if (queue.length < 2) {
      setAvCurrent(null);
      return;
    }
    const paths = queue.map((x) => x.path);
    const next = shuffle ? queueShuffle(paths, avFile.path) : queueStep(paths, avFile.path, 1);
    if (next) setAvCurrent(next);
  };

  const current = images.find((x) => x.f.path === selected) ?? images[0] ?? null;
  const step = (dir: -1 | 1) => {
    if (!images.length) return;
    const idx = Math.max(0, images.findIndex((x) => x.f.path === current?.f.path));
    const next = (idx + dir + images.length) % images.length;
    setSelected(images[next].f.path);
  };

  // Slayt gösterisi: görüntü sekmesindeyken 3 saniyede bir sonrakine geçer.
  useEffect(() => {
    if (!playing || tab !== "image" || images.length < 2) return;
    const id = window.setTimeout(() => step(1), 3000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, tab, current?.f.path, images.length]);

  const makeDemo = () => {
    makeDir(SAMPLES);
    writePath(`${SAMPLES}/demo-ses.wav`, demoWav());
    notify(t("media.demo.ok"), `${SAMPLES}/demo-ses.wav`, "🎵", "ok");
  };

  const addFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      makeDir(SAMPLES);
      writePath(`${SAMPLES}/${file.name}`, String(reader.result));
      notify(t("media.add.ok", { name: file.name }), `${SAMPLES}/${file.name}`, "🎬", "ok");
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex h-full flex-col bg-gradient-to-br from-slate-950 to-slate-900 text-white">
      <div className="flex shrink-0 items-center gap-1.5 border-b border-white/10 px-3 py-2">
        {([
          ["image", t("media.tab.images")],
          ["av", t("media.tab.av")],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`rounded-lg px-3 py-1.5 text-[12px] ${tab === id ? "bg-white/15 font-semibold" : "text-white/60 hover:bg-white/[0.07]"}`}
            data-testid={`media-tab-${id}`}
          >
            {label}
          </button>
        ))}
        <div className="ms-auto flex gap-1.5">
          <button
            onClick={() => fileInput.current?.click()}
            className="rounded-lg border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[11.5px] hover:bg-white/[0.12]"
            data-testid="media-add"
          >
            {t("media.add")}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*,audio/*,video/*"
            className="sr-only"
            aria-label={t("media.add")}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) addFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {tab === "image" && (
        <div className="flex min-h-0 flex-1">
          {/* Galeri şeridi */}
          <div className="w-36 shrink-0 space-y-1.5 overflow-y-auto border-r border-white/10 p-2" data-testid="media-gallery">
            {images.map(({ f, url }) => (
              <button
                key={f.path}
                onClick={() => setSelected(f.path)}
                className={`block w-full overflow-hidden rounded-lg border ${current?.f.path === f.path ? "border-sky-400" : "border-white/10"}`}
              >
                <img src={url!} alt={f.name} className="h-16 w-full object-cover" />
                <span className="block truncate px-1 py-0.5 text-[10px] text-white/55">{f.name}</span>
              </button>
            ))}
            {!images.length && <div className="px-1 text-[11px] text-white/40">{t("media.noImages")}</div>}
          </div>
          {/* Görüntüleyici */}
          <div
            className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-4 outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
            data-testid="media-viewer"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                step(-1);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                step(1);
              }
            }}
          >
            {current ? (
              <>
                <img src={current.url!} alt={current.f.name} className="max-h-[65%] max-w-full rounded-xl border border-white/10 shadow-2xl" data-testid="media-current" />
                <div className="flex items-center gap-3">
                  <button onClick={() => step(-1)} className="rounded-lg bg-white/10 px-3 py-1.5 text-white/80 hover:bg-white/20" aria-label={t("media.prev")}>←</button>
                  <span className="text-[12px] text-white/70" data-testid="media-name">{current.f.name}</span>
                  <button onClick={() => step(1)} className="rounded-lg bg-white/10 px-3 py-1.5 text-white/80 hover:bg-white/20" aria-label={t("media.next")}>→</button>
                  <button onClick={() => setPlaying((p) => !p)} aria-pressed={playing} data-testid="media-slideshow" aria-label={t("media.slideshow")} title={t("media.slideshow")}
                    className={`rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/20 ${playing ? "bg-sky-500/30" : "bg-white/10"}`}>{playing ? "⏸" : "▶"}</button>
                </div>
              </>
            ) : (
              <div className="text-[12.5px] text-white/45">{t("media.noImages")}</div>
            )}
          </div>
        </div>
      )}

      {tab === "av" && (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <div className="flex items-center gap-2">
            <button
              onClick={makeDemo}
              className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-[11.5px] font-medium text-emerald-200 hover:bg-emerald-500/25"
              data-testid="media-demo"
            >
              {t("media.demo")}
            </button>
            <span className="text-[11px] text-white/45">{t("media.demo.hint")}</span>
          </div>

          {avFile && (
            <section data-testid="media-player" className="rounded-xl border border-sky-400/40 bg-sky-500/10 p-2.5">
              <div className="mb-1.5 flex items-center gap-2">
                <span className="min-w-0 truncate text-[12px] text-sky-100">
                  {t("media.nowPlaying")}: {avFile.name}
                </span>
                <span className="ms-auto flex shrink-0 gap-1.5">
                  <button onClick={() => setShuffle((s) => !s)} data-testid="media-shuffle" aria-pressed={shuffle} aria-label={t("media.shuffle")} title={t("media.shuffle")}
                    className={`rounded-lg px-3 py-1 text-white/80 ${shuffle ? "bg-sky-500/70 text-white" : "bg-white/10 hover:bg-white/20"}`}>🔀</button>
                  <button onClick={() => avStep(-1)} data-testid="media-player-prev" aria-label={t("media.prev")}
                    className="rounded-lg bg-white/10 px-3 py-1 text-white/80 hover:bg-white/20">←</button>
                  <button onClick={() => avStep(1)} data-testid="media-player-next" aria-label={t("media.next")}
                    className="rounded-lg bg-white/10 px-3 py-1 text-white/80 hover:bg-white/20">→</button>
                </span>
              </div>
              {avFile.kind === "audio" ? (
                <audio key={avFile.path} controls autoPlay src={avFile.content} className="w-full" data-testid="media-player-el" onEnded={avEnded} />
              ) : (
                <video key={avFile.path} controls autoPlay src={avFile.content} className="max-h-56 w-full" data-testid="media-player-el" onEnded={avEnded} />
              )}
            </section>
          )}

          <section>
            <h3 className="mb-1.5 text-[11px] uppercase tracking-wide text-white/45">{t("media.audio")}</h3>
            <div className="space-y-2" data-testid="media-audio-list">
              {!audios.length && <p className="text-[12px] text-white/40">{t("media.noAudio")}</p>}
              {audios.map((f) => (
                <div key={f.path} className={`rounded-xl border ${avCurrent === f.path ? "border-sky-400/60" : "border-white/10"} bg-white/[0.04] p-2.5`}>
                  <div className="mb-1 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[12px] text-white/75">🎵 {f.name}</span>
                    <button onClick={() => setAvCurrent(f.path)} data-testid={`media-play-${f.name}`} aria-label={t("media.play")}
                      className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/20">▶ {t("media.play")}</button>
                  </div>
                  <audio controls src={f.content} className="w-full" data-testid={`media-audio-${f.name}`} />
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-1.5 text-[11px] uppercase tracking-wide text-white/45">{t("media.video")}</h3>
            <div className="space-y-2" data-testid="media-video-list">
              {!videos.length && <p className="text-[12px] text-white/40">{t("media.noVideo")}</p>}
              {videos.map((f) => (
                <div key={f.path} className={`rounded-xl border ${avCurrent === f.path ? "border-sky-400/60" : "border-white/10"} bg-white/[0.04] p-2.5`}>
                  <div className="mb-1 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[12px] text-white/75">🎬 {f.name}</span>
                    <button onClick={() => setAvCurrent(f.path)} data-testid={`media-play-${f.name}`} aria-label={t("media.play")}
                      className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/20">▶ {t("media.play")}</button>
                  </div>
                  <video controls src={f.content} className="max-h-56 w-full" />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
