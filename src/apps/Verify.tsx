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
import { en as EN, needsTopUp, PACKS, STRINGS, useT } from "../os/i18n";
import { ROWS } from "../os/desktopStrings";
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
  const t = useT();
  const os = useOS();
  const custom = useCustom((s) => s.apps);
  const [states, setStates] = useState<Record<string, { s: Status; ms: number; detail: string }>>({});
  const [runningAll, setRunningAll] = useState(false);

  const setStatus = (id: string, s: Status, ms = 0, detail = "") => setStates((p) => ({ ...p, [id]: { s, ms, detail } }));

  const tests: Test[] = [
    {
      id: "wallpaper",
      name: t("verify.t.wallpaper.n"),
      desc: t("verify.t.wallpaper.d"),
      fn: async () => {
        // Use a separate surface so the test respects paused and reduced-motion desktops.
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = 300;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error(t("verify.wall.noCanvas"));
        const sample = () => ctx.getImageData(0, 0, 480, 300).data;
        for (const id of Object.keys(LIVE_SCENES) as LiveSceneId[]) {
          const image = new Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error(t("verify.wall.imgFail", { id })));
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
          if (changed < (isBrandScene(id) ? 10 : 300)) throw new Error(t("verify.wall.noMotion", { id }));
        }
        return t("verify.wall.ok", { count: Object.keys(LIVE_SCENES).length });
      },
    },
    {
      id: "kernel",
      name: t("verify.t.kernel.n"),
      desc: t("verify.t.kernel.d"),
      fn: async () => {
        const before = os.processes.length;
        const id = os.openApp("monitor");
        const after = useOS.getState().processes.length;
        useOS.getState().closeWindow(id);
        if (after !== before + 1) throw new Error(t("verify.kernel.err"));
        return t("verify.kernel.ok", { before, after });
      },
    },
    {
      id: "fs",
      name: t("verify.t.fs.n"),
      desc: t("verify.t.fs.d"),
      fn: async () => {
        const p = `/home/babel/.verify-${Date.now().toString().slice(-6)}.txt`;
        const payload = `babel-vfs test ${new Date().toISOString()}`;
        if (!os.writePath(p, payload)) throw new Error(t("verify.fs.err1"));
        const node = getNode(useOS.getState().fs, p);
        if (node?.content !== payload) throw new Error(t("verify.fs.err2"));
        if (!os.deletePaths([p], { trash: false })) throw new Error(t("verify.fs.err3", { path: p }));
        return t("verify.fs.ok", { path: p, bytes: payload.length });
      },
    },
    {
      id: "sandbox",
      name: t("verify.t.sandbox.n"),
      desc: t("verify.t.sandbox.d"),
      fn: async () => {
        const res = await runJS(`const r = [1,2,3,4].reduce((a,b)=>a+b,0); console.log("toplam:", r); r * 10;`);
        const out = res.output.map((o) => o.text).join(" | ");
        if (!res.ok) throw new Error(res.error ?? t("verify.sandbox.err"));
        return t("verify.sandbox.ok", { ms: res.ms, out });
      },
    },
    {
      id: "ai",
      name: t("verify.t.ai.n"),
      desc: t("verify.t.ai.d"),
      fn: async () => {
        const res = await chatOnce(os.settings.ai, [
          { role: "system", content: "Tek cümle yanıt ver." },
          { role: "user", content: "Kendi adına 'çalışıyorum' de ve hangi model olduğunu söyle." },
        ]);
        if (res.error) throw new Error(res.error);
        if (!res.text.trim()) throw new Error(t("verify.ai.empty"));
        return `${providerLabel(res.provider)} · ${res.model} · ${res.ms} ms · "${res.text.slice(0, 70)}"`;
      },
    },
    {
      id: "img",
      name: t("verify.t.img.n"),
      desc: t("verify.t.img.d"),
      fn: async () => {
        const { url, provider } = await generateImage(os.settings.ai, "babelos test görseli, minimalist");
        if (!url || url.length < 40) throw new Error(t("verify.img.bad"));
        return t("verify.img.ok", { provider, kb: Math.round(url.length / 1024) });
      },
    },
    {
      id: "net",
      name: t("verify.t.net.n"),
      desc: t("verify.t.net.d"),
      fn: async () => {
        const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=41.0&longitude=29.0&current=temperature_2m");
        const j = (await r.json()) as { current?: { temperature_2m?: number } };
        return t("verify.net.ok", { status: r.status, temp: j.current?.temperature_2m ?? "?" });
      },
    },
    {
      id: "persist",
      name: t("verify.t.persist.n"),
      desc: t("verify.t.persist.d"),
      fn: async () => {
        const k = "babelos.verify";
        localStorage.setItem(k, "ok-" + Date.now());
        const v = localStorage.getItem(k);
        localStorage.removeItem(k);
        if (!v) throw new Error(t("verify.persist.err"));
        return t("verify.persist.ok", { kb: (JSON.stringify(useOS.getState().fs).length / 1024).toFixed(1) });
      },
    },
    {
      id: "speech",
      name: t("verify.t.speech.n"),
      desc: t("verify.t.speech.d"),
      fn: async () => {
        const tts = "speechSynthesis" in window;
        const stt = !!((window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);
        if (!tts && !stt) throw new Error(t("verify.speech.err"));
        if (tts) window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
        return t("verify.speech.ok", { tts: tts ? t("verify.yes") : t("verify.no"), stt: stt ? t("verify.yes") : t("verify.no") });
      },
    },
    {
      id: "forge",
      name: t("verify.t.forge.n"),
      desc: t("verify.t.forge.d"),
      heavy: true,
      fn: async () => {
        const { forgeApp } = await import("../os/forge");
        const res = await forgeApp("basit sayaç uygulaması", os.settings.ai);
        if (!res.diskSaved) throw new Error(t("verify.forge.err"));
        return t("verify.forge.ok", { name: res.name, provider: res.provider, kb: Math.round(res.html.length / 1024) });
      },
    },
    {
      id: "i18n",
      name: t("verify.t.i18n.n"),
      desc: t("verify.t.i18n.d"),
      fn: async () => {
        const problems: string[] = [];
        const trKeys = Object.keys(STRINGS);
        const enKeys = new Set(Object.keys(EN));
        for (const k of trKeys) if (!enKeys.has(k)) problems.push(`en eksik: ${k}`);
        for (const k of enKeys) if (!(k in STRINGS)) problems.push(`en fazla: ${k}`);
        for (const k of trKeys) if (!String(STRINGS[k]).trim()) problems.push(`tr boş: ${k}`);
        for (const [loc, pack] of Object.entries(PACKS)) {
          for (const [k, v] of Object.entries(pack)) {
            if (!(k in STRINGS)) problems.push(`${loc} yetim: ${k}`);
            else if (!String(v).trim()) problems.push(`${loc} boş: ${k}`);
          }
        }
        const core = Object.keys(PACKS.de);
        for (const [loc, pack] of Object.entries(PACKS)) {
          for (const k of core) if (!(k in pack)) problems.push(`${loc} çekirdek eksik: ${k}`);
        }
        if (needsTopUp("tr") || needsTopUp("en")) problems.push("needsTopUp(tr/en) beklenmedik şekilde true");
        for (const rows of Object.values(ROWS)) {
          if (rows.length !== 11 || rows.some((c) => !c.trim())) problems.push("desktopStrings: 11 dolu sütun gerekli");
        }
        if (problems.length) throw new Error(problems.slice(0, 6).join(" · "));
        return t("verify.i18n.ok", { count: trKeys.length, packs: Object.keys(PACKS).length });
      },
    },
  ];

  const run = async (test: Test) => {
    setStatus(test.id, "run");
    const t0 = performance.now();
    try {
      const detail = await test.fn();
      setStatus(test.id, "pass", Math.round(performance.now() - t0), detail);
    } catch (e) {
      setStatus(test.id, "fail", Math.round(performance.now() - t0), e instanceof Error ? e.message : String(e));
    }
  };

  const runAll = async () => {
    setRunningAll(true);
    for (const test of tests) {
      await run(test);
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
            <h2 className="text-[15px] font-semibold text-white/90">✔ {t("verify.title")}</h2>
            <p className="text-[11.5px] text-white/45">{t("verify.sub")}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-300">{t("verify.passed", { count: done })}</span>
            <span className="rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] text-red-300">{t("verify.failed", { count: failed })}</span>
            <Btn variant="primary" onClick={() => void runAll()} disabled={runningAll}>
              {runningAll ? t("verify.running") : t("verify.runAll")}
            </Btn>
          </div>
        </div>
      </div>

      <div className="space-y-2 p-4">
        {tests.map((test) => {
          const st = states[test.id] ?? { s: "idle" as Status, ms: 0, detail: "" };
          return (
            <div key={test.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[12px] ${badge(st.s)}`}>
                {st.s === "pass" ? "✓" : st.s === "fail" ? "✕" : st.s === "run" ? "◌" : st.s === "warn" ? "!" : "·"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-white/85">
                  {test.name} {test.heavy && <span className="ml-1 text-[10px] text-white/30">{t("verify.heavy")}</span>}
                </div>
                <div className="text-[11.5px] text-white/40">{test.desc}</div>
                {st.detail && <div className="mt-1 truncate font-mono text-[11px] text-emerald-200/70">{st.detail}</div>}
              </div>
              {st.ms > 0 && <span className="shrink-0 text-[11px] tabular-nums text-white/35">{st.ms} ms</span>}
              <Btn size="sm" onClick={() => void run(test)} disabled={runningAll || st.s === "run"}>
                {t("verify.run")}
              </Btn>
            </div>
          );
        })}

        <Panel title={t("forge.installed.panel")}>
          <div className="text-[12px] text-white/50">
            {custom.length ? t("verify.installed", { count: custom.length, names: custom.map((a) => a.name).join(", ") }) : t("verify.installed.empty")}
          </div>
        </Panel>
      </div>
    </div>
  );
}
