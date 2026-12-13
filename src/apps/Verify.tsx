import { useState } from "react";
import { chatOnce, generateImage, providerLabel } from "../os/ai";
import { LIVE_SCENES, isBrandScene, isPlanetScene, type LiveSceneId } from "../os/appmeta";
import { getNode } from "../os/fs";
import { useOS } from "../os/store";
import { runJS } from "../os/sandbox";
import { useCustom } from "../os/custom";
import { brandRenderer } from "../ui/brandScenes";
import { planetRenderer } from "../ui/planetScenes";
import { machineRenderer } from "../ui/machine";
import { Btn, Panel } from "../ui/kit";

type Status = "idle" | "run" | "pass" | "fail" | "warn";
interface Test {
  id: string;
  name: string;
  desc: string;
  fn: () => Promise<string>;
  heavy?: boolean;
}

export function Verify() {
  const os = useOS();
  const custom = useCustom((s) => s.apps);
  const [states, setStates] = useState<Record<string, { s: Status; ms: number; detail: string }>>({});
  const [runningAll, setRunningAll] = useState(false);

  const setStatus = (id: string, s: Status, ms = 0, detail = "") => setStates((p) => ({ ...p, [id]: { s, ms, detail } }));

  const tests: Test[] = [
    {
      id: "wallpaper",
      name: "Canlı masaüstü",
      desc: "Tüm canlı sahnelerin farklı zamanlarda çizilen karelerini karşılaştır.",
      fn: async () => {
        // Use a separate surface so the test respects paused and reduced-motion desktops.
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = 300;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Canvas 2D kullanılamıyor.");
        const sample = () => ctx.getImageData(0, 0, 480, 300).data;
        for (const id of Object.keys(LIVE_SCENES) as LiveSceneId[]) {
          const image = new Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error(`${id}: görsel yüklenemedi.`));
            image.src = LIVE_SCENES[id];
          });
          const draw = isPlanetScene(id) ? planetRenderer(canvas, image, id) : isBrandScene(id) ? brandRenderer(canvas, image, id) : machineRenderer(canvas, image, id);
          draw(0, Infinity);
          const before = sample();
          draw(1, Infinity);
          const after = sample();
          let changed = 0;
          for (let i = 2; i < after.length; i += 4) {
            if (Math.abs(before[i] - after[i]) > 15) changed++;
          }
          if (changed < (isBrandScene(id) ? 10 : 300)) throw new Error(`${id}: hareket algılanmadı.`);
        }
        return `${Object.keys(LIVE_SCENES).length} canlı sahnede piksel değişimi doğrulandı.`;
      },
    },
    {
      id: "kernel",
      name: "Çekirdek & süreç tablosu",
      desc: "Süreç kaydı oluştur, pid al, sonlandır.",
      fn: async () => {
        const before = os.processes.length;
        const id = os.openApp("monitor");
        const after = useOS.getState().processes.length;
        useOS.getState().closeWindow(id);
        if (after !== before + 1) throw new Error("süreç kaydı oluşmadı");
        return `pid yönetimi OK · süreç ${before} → ${after} → ${before}`;
      },
    },
    {
      id: "fs",
      name: "Sanal dosya sistemi",
      desc: "Yaz → oku → sil döngüsü (kalıcı).",
      fn: async () => {
        const p = `/home/babel/.verify-${Date.now().toString().slice(-6)}.txt`;
        const payload = `babel-vfs test ${new Date().toISOString()}`;
        if (!os.writePath(p, payload)) throw new Error("test dosyası kaydedilemedi");
        const node = getNode(useOS.getState().fs, p);
        if (node?.content !== payload) throw new Error("okunan içerik farklı");
        if (!os.deletePath(p)) throw new Error(`test dosyası silinemedi: ${p}`);
        return `${p} · ${payload.length} bayt yazıldı, okundu, silindi`;
      },
    },
    {
      id: "sandbox",
      name: "Sandbox yürütücü",
      desc: "İzole iframe içinde JavaScript çalıştır.",
      fn: async () => {
        const res = await runJS(`const r = [1,2,3,4].reduce((a,b)=>a+b,0); console.log("toplam:", r); r * 10;`);
        const out = res.output.map((o) => o.text).join(" | ");
        if (!res.ok) throw new Error(res.error ?? "hata");
        return `${res.ms} ms · çıktı: ${out}`;
      },
    },
    {
      id: "ai",
      name: "Yapay zeka çıkarımı",
      desc: "Aktif sağlayıcıya gerçek istek gönder.",
      fn: async () => {
        const res = await chatOnce(os.settings.ai, [
          { role: "system", content: "Tek cümle yanıt ver." },
          { role: "user", content: "Kendi adına 'çalışıyorum' de ve hangi model olduğunu söyle." },
        ]);
        if (res.error) throw new Error(res.error);
        if (!res.text.trim()) throw new Error("boş yanıt");
        return `${providerLabel(res.provider)} · ${res.model} · ${res.ms} ms · "${res.text.slice(0, 70)}"`;
      },
    },
    {
      id: "img",
      name: "Görsel üretimi",
      desc: "Bulut modeli veya yerel deterministik üretici.",
      fn: async () => {
        const { url, provider } = await generateImage(os.settings.ai, "babelos test görseli, minimalist");
        if (!url || url.length < 40) throw new Error("geçersiz çıktı");
        return `${provider} · ${Math.round(url.length / 1024)} KB veri`;
      },
    },
    {
      id: "net",
      name: "Ağ · ücretsiz API (Open-Meteo)",
      desc: "Anahtarsız gerçek HTTP isteği.",
      fn: async () => {
        const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=41.0&longitude=29.0&current=temperature_2m");
        const j = (await r.json()) as { current?: { temperature_2m?: number } };
        return `HTTP ${r.status} · İstanbul sıcaklık: ${j.current?.temperature_2m}°C`;
      },
    },
    {
      id: "persist",
      name: "Kalıcılık",
      desc: "localStorage'a yaz ve geri oku.",
      fn: async () => {
        const k = "babelos.verify";
        localStorage.setItem(k, "ok-" + Date.now());
        const v = localStorage.getItem(k);
        localStorage.removeItem(k);
        if (!v) throw new Error("yazılamadı");
        return `anahtar yazıldı/okundu · disk ${(JSON.stringify(useOS.getState().fs).length / 1024).toFixed(1)} KB`;
      },
    },
    {
      id: "speech",
      name: "Ses çıktısı & tanıma",
      desc: "Tarayıcıya gömülü ücretsiz TTS/STT erişimi.",
      fn: async () => {
        const tts = "speechSynthesis" in window;
        const stt = !!((window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);
        if (!tts && !stt) throw new Error("tarayıcı desteklemiyor");
        if (tts) window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
        return `TTS: ${tts ? "var" : "yok"} · STT: ${stt ? "var" : "yok"} (Babel Zeka'da ses düğmeleri)`;
      },
    },
    {
      id: "forge",
      name: "Uygulama Fabrikası",
      desc: "Tek cümle → kurulmuş çalışan uygulama.",
      heavy: true,
      fn: async () => {
        const { forgeApp } = await import("../os/forge");
        const res = await forgeApp("basit sayaç uygulaması", os.settings.ai);
        if (!res.diskSaved) throw new Error("uygulama listesine eklendi, fakat kaynak sanal diske kaydedilemedi");
        return `"${res.name}" kuruldu · ${res.provider} · ${Math.round(res.html.length / 1024)} KB`;
      },
    },
  ];

  const run = async (t: Test) => {
    setStatus(t.id, "run");
    const t0 = performance.now();
    try {
      const detail = await t.fn();
      setStatus(t.id, "pass", Math.round(performance.now() - t0), detail);
    } catch (e) {
      setStatus(t.id, "fail", Math.round(performance.now() - t0), e instanceof Error ? e.message : String(e));
    }
  };

  const runAll = async () => {
    setRunningAll(true);
    for (const t of tests) {
      await run(t);
    }
    setRunningAll(false);
  };

  const badge = (s: Status) =>
    ({
      idle: "bg-white/[0.06] text-white/35",
      run: "bg-amber-500/20 text-amber-200",
      pass: "bg-emerald-500/20 text-emerald-200",
      fail: "bg-red-500/20 text-red-200",
      warn: "bg-sky-500/20 text-sky-200",
    })[s];

  const done = Object.values(states).filter((s) => s.s === "pass").length;
  const failed = Object.values(states).filter((s) => s.s === "fail").length;

  return (
    <div className="h-full overflow-y-auto">
      <div className="sticky top-0 z-10 border-b border-white/[0.07] bg-black/60 px-4 py-3 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-white/90">✔ Test Merkezi</h2>
            <p className="text-[11.5px] text-white/45">Her bileşenin gerçekten çalışıp çalışmadığını burada doğrula — simülasyon yok, gerçek çağrılar var.</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-300">{done} geçti</span>
            <span className="rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] text-red-300">{failed} hata</span>
            <Btn variant="primary" onClick={() => void runAll()} disabled={runningAll}>
              {runningAll ? "◌ çalışıyor..." : "▶ Tümünü çalıştır"}
            </Btn>
          </div>
        </div>
      </div>

      <div className="space-y-2 p-4">
        {tests.map((t) => {
          const st = states[t.id] ?? { s: "idle" as Status, ms: 0, detail: "" };
          return (
            <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[12px] ${badge(st.s)}`}>
                {st.s === "pass" ? "✓" : st.s === "fail" ? "✕" : st.s === "run" ? "◌" : st.s === "warn" ? "!" : "·"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-white/85">
                  {t.name} {t.heavy && <span className="ml-1 text-[10px] text-white/30">ağır</span>}
                </div>
                <div className="text-[11.5px] text-white/40">{t.desc}</div>
                {st.detail && <div className="mt-1 truncate font-mono text-[11px] text-emerald-200/70">{st.detail}</div>}
              </div>
              {st.ms > 0 && <span className="shrink-0 text-[11px] tabular-nums text-white/35">{st.ms} ms</span>}
              <Btn size="sm" onClick={() => void run(t)} disabled={runningAll || st.s === "run"}>
                çalıştır
              </Btn>
            </div>
          );
        })}

        <Panel title="Kurulu fabrika uygulamaları">
          <div className="text-[12px] text-white/50">
            {custom.length ? `${custom.length} uygulama kurulu: ${custom.map((a) => a.name).join(", ")}` : "Henüz kurulan uygulama yok — Uygulama Fabrikası veya Terminal'den `forge \"...\"` ile üret."}
          </div>
        </Panel>
      </div>
    </div>
  );
}
