import { useCallback, useEffect, useRef, useState } from "react";
import { useOS } from "../os/store";
import { tt } from "../os/i18n";
import { WASM_BYTES_B64 } from "../wasm/babelGame";

/* WASM Arcade — Breakout.
   Mantık tamamen WebAssembly'de (assembly/game.ts → public/babel-game.wasm):
   JS sadece girdi toplar, canvas çizer ve step() çağırır. */

type WasmApi = {
  reset: () => void;
  launch: () => void;
  setPaddle: (x: number) => void;
  step: (dt: number) => number;
  get: (key: number) => number;
  brickAt: (i: number) => number;
};

const W = 480;
const H = 360;
const COLS = 8;
const ROWS = 5;
const BRICK_W = 54;
const BRICK_H = 18;
const BRICK_X0 = 18;
const BRICK_Y0 = 42;
const ROW_COLORS = ["#f87171", "#fb923c", "#facc15", "#4ade80", "#60a5fa"];

function loadGame(): Promise<WasmApi> {
  // Modül base64 olarak kod gövdesinde gömülü (scripts/wasm-inline.mjs) —
  // tek dosya (vite-plugin-singlefile) mimarisinde fetch/sunucu bağımlılığı yok.
  const bin = atob(WASM_BYTES_B64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return WebAssembly.instantiate(bytes.buffer, {
    env: {
      abort: () => {
        throw new Error("wasm abort");
      },
      seed: () => Date.now(),
    },
  }).then((r) => r.instance.exports as unknown as WasmApi);
}

export function WasmArcade() {
  const locale = useOS((s) => s.settings.locale);
  const t = (key: string, vars?: Record<string, string | number>) => tt(locale, key, vars);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<WasmApi | null>(null);
  const paddleRef = useRef(W / 2);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [hud, setHud] = useState({ score: 0, lives: 3, bricks: 40, frame: 0 });
  const [paused, setPaused] = useState(false);

  const draw = useCallback((api: WasmApi) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = canvas.width / W;
    ctx.save();
    ctx.scale(scale, scale);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0b1224");
    grad.addColorStop(1, "#111827");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // bricks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!api.brickAt(r * COLS + c)) continue;
        ctx.fillStyle = ROW_COLORS[r];
        const x = BRICK_X0 + c * BRICK_W;
        const y = BRICK_Y0 + r * BRICK_H;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, BRICK_W - 4, BRICK_H - 4, 3);
        ctx.fill();
      }
    }

    // paddle
    const px = api.get(4);
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.roundRect(px - 42, 342, 84, 12, 6);
    ctx.fill();

    // ball
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(api.get(0), api.get(1), 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }, []);

  useEffect(() => {
    let raf = 0;
    let alive = true;
    let last = performance.now();
    let acc = 0;
    loadGame()
      .then((api) => {
        if (!alive) return;
        gameRef.current = api;
        api.reset();
        setStatus("ready");
        const loop = (now: number) => {
          if (!alive || !gameRef.current) return;
          const dt = Math.min((now - last) / 1000, 0.05);
          last = now;
          if (!paused) {
            acc += dt;
            while (acc >= 1 / 60) {
              api.setPaddle(paddleRef.current);
              const code = api.step(1 / 60);
              if (code === 2) api.reset();
              acc -= 1 / 60;
            }
            draw(api);
            setHud({
              score: api.get(8),
              lives: api.get(5),
              bricks: api.get(7),
              frame: api.get(6),
            });
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch(() => alive && setStatus("error"));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [paused, draw]);

  const movePaddle = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    paddleRef.current = ((clientX - rect.left) / rect.width) * W;
  };

  const keyPaddle = (dir: -1 | 1) => {
    paddleRef.current = Math.max(42, Math.min(W - 42, paddleRef.current + dir * 28));
    gameRef.current?.setPaddle(paddleRef.current);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        keyPaddle(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        keyPaddle(1);
      } else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        gameRef.current?.launch();
      } else if (e.key.toLowerCase() === "p") {
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-full flex-col items-center gap-2 bg-gradient-to-br from-slate-950 to-slate-900 p-3">
      <div className="flex w-full max-w-[520px] items-center justify-between text-[11px]">
        <span className="rounded bg-amber-400/15 px-2 py-0.5 font-semibold text-amber-300">
          ⚡ {t("wasm.badge")}
        </span>
        <span className="text-white/70">
          {t("wasm.score")}: <b className="tabular-nums text-amber-300" data-testid="wasm-score">{hud.score}</b>
        </span>
        <span className="text-white/70">
          {t("wasm.lives")}: <b className="tabular-nums text-red-300" data-testid="wasm-lives">{"♥".repeat(Math.max(0, hud.lives))}</b>
        </span>
        <span className="text-white/70">
          {t("wasm.bricks")}: <b className="tabular-nums text-white" data-testid="wasm-bricks">{hud.bricks}</b>
        </span>
        <button
          onClick={() => setPaused((p) => !p)}
          className="rounded bg-white/10 px-2 py-0.5 text-white/80 hover:bg-white/20"
        >
          {paused ? "▶" : "❚❚"}
        </button>
      </div>

      <div
        className="relative overflow-hidden rounded-lg border border-white/10 shadow-2xl"
        data-wasm-status={status}
        data-frame={hud.frame}
      >
        <canvas
          ref={canvasRef}
          width={960}
          height={720}
          className="block h-auto w-full max-w-[520px] cursor-none touch-none"
          onMouseMove={(e) => movePaddle(e.clientX)}
          onMouseDown={() => gameRef.current?.launch()}
          onTouchMove={(e) => movePaddle(e.touches[0].clientX)}
          onTouchStart={() => gameRef.current?.launch()}
          data-testid="wasm-canvas"
        />
        {status === "loading" && (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/80 text-xs text-white/60">
            {t("wasm.loading")}
          </div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/90 text-xs text-red-300">
            {t("wasm.error")}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 text-[10.5px] text-white/45">
        <span>{t("wasm.hint")}</span>
        <button
          onClick={() => gameRef.current?.launch()}
          className="rounded bg-white/10 px-2 py-0.5 text-white/70 hover:bg-white/20"
          data-testid="wasm-launch"
        >
          {t("wasm.launch")}
        </button>
      </div>
    </div>
  );
}
