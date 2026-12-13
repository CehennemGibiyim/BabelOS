import type { BrandSceneId } from "../os/appmeta";

// Procedural scenes share the actual Babel emblem, but have independent palettes
// and geometry. Time is supplied by Wallpaper so pause and speed work uniformly.
export function brandRenderer(canvas: HTMLCanvasElement, emblem: HTMLImageElement, id: BrandSceneId) {
  const ctx = canvas.getContext("2d")!;
  const palettes = {
    horizon2027: ["#030817", "#0f4860", "#71eee2", "#ffbe6d"],
    constellation2027: ["#07051a", "#30265e", "#ab9cff", "#68e5e1"],
    gateway2027: ["#080b17", "#45304c", "#ffba76", "#70d9e7"],
  } as const;
  const [dark, mid, primary, secondary] = palettes[id];
  const stars = Array.from({ length: 90 }, (_, i) => ({
    x: ((i * 137.508) % 100) / 100, y: ((i * 73.73 + 13) % 100) / 100,
    r: i % 7 === 0 ? 2 : 1, phase: i * 2.4,
  }));
  return (time: number, pulse: number) => {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w / 2, h * .48, 0, w / 2, h / 2, w * .65);
    bg.addColorStop(0, mid); bg.addColorStop(1, dark);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    for (const star of stars) {
      ctx.globalAlpha = .2 + .45 * (1 + Math.sin(time * .8 + star.phase)) / 2;
      ctx.fillStyle = star.phase % 2 > 1 ? primary : secondary;
      ctx.beginPath(); ctx.arc(star.x * w, star.y * h, star.r * w / 1600, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(w / 2, h * .5);
    ctx.strokeStyle = primary; ctx.lineWidth = w / 1200;
    ctx.shadowColor = primary; ctx.shadowBlur = w * .012;
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = .12 + i * .06;
      ctx.save(); ctx.rotate(id === "gateway2027" ? time * .06 * (i % 2 ? 1 : -1) + i * .32 : 0);
      ctx.beginPath();
      if (id === "gateway2027") {
        const r = w * (.18 + i * .035); ctx.rect(-r, -r, r * 2, r * 2);
      } else {
        ctx.ellipse(0, id === "horizon2027" ? h * .22 : 0, w * (.18 + i * .045), h * (id === "horizon2027" ? .035 + i * .018 : .22 + i * .025), time * .025 * (i % 2 ? 1 : -1), 0, Math.PI * 2);
      }
      ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    // The image has a dark background; screen blending retains the luminous emblem.
    ctx.globalAlpha = .96; ctx.globalCompositeOperation = "screen";
    const size = h * .95 * (1 + .02 * Math.exp(-pulse * 2));
    ctx.drawImage(emblem, (w - size) / 2, (h - size) / 2, size, size);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = .8; ctx.textAlign = "center"; ctx.fillStyle = secondary;
    ctx.font = `${Math.round(w * .012)}px sans-serif`;
    ctx.letterSpacing = `${w * .006}px`;
    ctx.fillText("B A B E L O S   /   2 0 2 7", w / 2, h * .9);
    ctx.globalAlpha = 1;
  };
}
