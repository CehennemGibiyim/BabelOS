import type { BrandSceneId } from "../os/appmeta";

// Artwork is a static plate; transparent, feathered crops of its actual core
// rotate over it. All motion is driven by Wallpaper's shared clock, so pausing,
// speed changes, reduced motion and background-tab suspension work as before.
const WIDTH = 1600, HEIGHT = 1000, CX = WIDTH / 2, CY = HEIGHT / 2;
const TAU = Math.PI * 2;

function coreLayer(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 440; canvas.height = 440;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight, -CX + 220, -CY + 220, WIDTH, HEIGHT);
  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createRadialGradient(220, 220, 150, 220, 220, 220);
  mask.addColorStop(0, "#fff");
  mask.addColorStop(.72, "#fff");
  mask.addColorStop(1, "transparent");
  ctx.fillStyle = mask; ctx.fillRect(0, 0, 440, 440);
  return canvas;
}

export function brandRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement, id: BrandSceneId) {
  const ctx = canvas.getContext("2d")!;
  const core = coreLayer(image);
  const color = id === "horizon2027" ? "102,232,255" : id === "constellation2027" ? "172,152,255" : "128,215,255";
  const particles = Array.from({ length: 34 }, (_, i) => ({
    angle: i * 2.39996,
    radius: 245 + ((i * 83) % 330),
    speed: .08 + (i % 5) * .012,
    phase: i * 1.73,
  }));

  return (time: number, pulse: number) => {
    const w = canvas.width, h = canvas.height;
    ctx.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);

    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(time * (id === "gateway2027" ? -.025 : .035));
    ctx.drawImage(core, -220, -220);
    ctx.restore();

    ctx.save();
    ctx.translate(CX, CY);
    ctx.globalCompositeOperation = "screen";
    const energy = .10 + .045 * (1 + Math.sin(time * 1.3)) + .22 * Math.exp(-pulse * 2);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 210);
    glow.addColorStop(0, `rgba(214,247,255,${energy})`);
    glow.addColorStop(.35, `rgba(${color},${energy * .6})`);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(-210, -210, 420, 420);
    for (const p of particles) {
      const a = p.angle + time * p.speed;
      const x = Math.cos(a) * p.radius;
      const y = Math.sin(a) * p.radius * (id === "constellation2027" ? .68 : .92);
      const flicker = .25 + .6 * (1 + Math.sin(time * 2 + p.phase)) / 2;
      ctx.fillStyle = `rgba(${color},${flicker})`;
      ctx.shadowColor = `rgb(${color})`;
      ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(x, y, 1.5 + flicker * 1.3, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
}
