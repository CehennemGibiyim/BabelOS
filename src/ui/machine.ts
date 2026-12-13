import type { EngineId } from "../os/appmeta";

// The art shares a centered optical axis; scale each plate into 3200 x 2000.
// All radii, contact positions and fibre paths below are in those local units.
const CX = 1600;
const CY = 1000;
const TAU = Math.PI * 2;
const blue = "70, 176, 255";
const violet = "159, 101, 255";

function surface(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas.getContext("2d")!;
}

// Sample each moving part only once. Feathering the edges keeps the original
// reflections on the stationary housing, even at fractional display scales.
function rotor(source: HTMLImageElement, inner: number, outer: number, feather: number) {
  const c = surface(outer * 2);
  c.drawImage(source, 0, 0, source.naturalWidth, source.naturalHeight, outer - CX, outer - CY, CX * 2, CY * 2);
  c.globalCompositeOperation = "destination-in";
  const mask = c.createRadialGradient(outer, outer, inner, outer, outer, outer);
  const edge = feather / (outer - inner);
  if (inner > 0) {
    mask.addColorStop(0, "transparent");
    mask.addColorStop(edge, "black");
  }
  mask.addColorStop(1 - edge, "black");
  mask.addColorStop(1, "transparent");
  c.fillStyle = mask;
  c.fillRect(0, 0, outer * 2, outer * 2);
  return c.canvas;
}

function glow(rgb: string) {
  const c = surface(128);
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "white");
  g.addColorStop(.085, `rgba(${rgb}, .96)`);
  g.addColorStop(.23, `rgba(${rgb}, .55)`);
  g.addColorStop(.49, `rgba(${rgb}, .16)`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return c.canvas;
}

type Fibre = [number, number, number, number, number, number, number, number];

const conduits: Record<EngineId, Fibre[]> = {
  machine: [
    [439, -331, 585, -489, 762, -309, 965, -752],
    [530, -13, 748, -13, 891, -8, 1320, -8],
    [449, 323, 579, 460, 823, 345, 1056, 504],
  ],
  infinityEngine: [
    [439, -331, 585, -489, 762, -309, 965, -752],
    [530, -13, 748, -13, 891, -8, 1320, -8],
    [449, 323, 579, 460, 823, 345, 1056, 504],
  ],
  pulseEngine: [
    [439, -331, 585, -489, 762, -309, 965, -752],
    [530, -13, 748, -13, 891, -8, 1320, -8],
    [449, 323, 579, 460, 823, 345, 1056, 504],
  ],
  prismEngine: [
    [546, 35, 795, 73, 878, -14, 1330, -27],
    [544, -17, 806, 24, 901, -78, 1330, -92],
  ],
  hypercore: [
    [546, 35, 795, 73, 878, -14, 1330, -27],
    [544, -17, 806, 24, 901, -78, 1330, -92],
  ],
};

export function machineRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement, id: EngineId) {
  const ctx = canvas.getContext("2d")!;
  const cube = id === "hypercore" || id === "prismEngine";
  const core = rotor(image, 0, cube ? 193 : 220, cube ? 24 : 12);
  const inner = cube ? rotor(image, 171, 312, 16) : rotor(image, 249, 333, 10);
  const outer = cube ? rotor(image, 316, 456, 11) : rotor(image, 340, 446, 13);
  const lights = [glow(blue), glow(violet)];
  const dust = Array.from({ length: 135 }, () => ({
    x: (Math.random() - .5) * 2810,
    y: (Math.random() - .5) * 1480,
    depth: .25 + Math.random() * .75,
    phase: Math.random() * TAU,
  }));

  function light(x: number, y: number, radius: number, alpha: number, height = radius) {
    ctx.globalAlpha = Math.min(1, Math.max(0, alpha));
    ctx.drawImage(lights[x > 0 ? 1 : 0], x - radius, y - height, radius * 2, height * 2);
  }

  function spin(part: HTMLCanvasElement, angle: number, size = 1) {
    const r = part.width * .5 * size;
    ctx.save();
    ctx.rotate(angle);
    ctx.drawImage(part, -r, -r, r * 2, r * 2);
    ctx.restore();
  }

  function bearing(radius: number, angle: number, direction: number) {
    const start = angle - direction * .32;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
    const color = x < 0 ? blue : violet;
    light(x, y, 47, .83);
    light(x, y, 9, 1);
    const trail = ctx.createLinearGradient(Math.cos(start) * radius, Math.sin(start) * radius, x, y);
    trail.addColorStop(0, `rgba(${color}, 0)`);
    trail.addColorStop(.82, `rgba(${color}, .6)`);
    trail.addColorStop(1, "white");
    ctx.strokeStyle = trail;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius, start, angle, direction < 0);
    ctx.stroke();
  }

  function transmit([x0, y0, x1, y1, x2, y2, x3, y3]: Fibre, side: number, progress: number) {
    const t = progress % 1, u = 1 - t;
    const x = side * (x0*u*u*u + 3*x1*u*u*t + 3*x2*u*t*t + x3*t*t*t);
    const y = y0*u*u*u + 3*y1*u*u*t + 3*y2*u*t*t + y3*t*t*t;
    const dx = side * ((x1-x0)*u*u + 2*(x2-x1)*u*t + (x3-x2)*t*t);
    const dy = (y1-y0)*u*u + 2*(y2-y1)*u*t + (y3-y2)*t*t;
    const power = Math.sin(t * Math.PI);
    light(x, y, 95, .32 * power);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.globalAlpha = power;
    ctx.drawImage(lights[side < 0 ? 0 : 1], -80, -6, 160, 12);
    ctx.restore();
  }

  function filament(angle: number, time: number, intensity: number) {
    ctx.save();
    ctx.rotate(angle);
    ctx.globalAlpha = intensity;
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = `rgb(${Math.cos(angle) < 0 ? blue : violet})`;
    ctx.beginPath();
    const radius = cube ? 292 : 207;
    for (let i = 0; i <= 35; i++) {
      const t = i / 35;
      const noise = Math.sin(i * .48 + time) * 10 + Math.sin(i * 1.2 - time * 1.4) * 4 + Math.sin(i * 13.9 + time * 2) * 6;
      ctx.lineTo(radius + t * 78, noise * Math.sin(t * Math.PI));
    }
    ctx.stroke();
    ctx.restore();
  }

  return (time: number, pulseAge: number) => {
    const scale = canvas.width / (CX * 2);
    const power = Math.exp(-pulseAge * 2.7);
    const breath = (Math.sin(time * 1.85) + 1) / 2;
    ctx.setTransform(scale, 0, 0, scale, canvas.width * .5, canvas.height * .5);
    ctx.clearRect(-CX, -CY, CX * 2, CY * 2);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    spin(outer, time * .107);
    spin(inner, -time * .18);
    spin(core, time * (cube ? .19 : .32), 1 + .015 * breath + power * .06);

    ctx.globalCompositeOperation = "lighter";
    if (!cube) {
      ctx.globalAlpha = .05 + breath * .06;
      spin(core, -.52 * time, .88 + breath * .09);
    }
    light(0, 0, 136 + breath * 73, .16 + breath * .17 + power);
    light(0, 0, 430 + breath * 220, .35 + breath * .35, 3.2 + power * 45);

    for (let i = 0; i < 3; i++) {
      bearing(cube ? 349 : 388, time * .53 + i * TAU / 3, 1);
      bearing(cube ? 475 : 474, -time * .36 + i * TAU / 3 + .7, -1);
    }
    for (let i = 0; i < 8; i++) {
      const angle = i * TAU / 8 - time * (cube ? .09 : .18);
      const flash = Math.pow(.5 + .5 * Math.sin(time * 3.75 + i * 2.52), 3);
      filament(angle, time * 9 + i, .24 + .52 * flash + .22 * power);
      const r = cube ? 358 : 289;
      light(Math.cos(angle) * r, Math.sin(angle) * r, 33, .2 + flash * .8);
    }
    conduits[id].forEach((cable, i) => {
      transmit(cable, -1, time * .46 + i * .35);
      transmit(cable, 1, time * .46 + i * .35 + .12);
    });
    for (const p of dust) {
      const x = p.x + Math.sin(p.phase + time * .28) * 40 * p.depth;
      const y = p.y - Math.sin(p.phase * 2 + time * .17) * 94 * p.depth;
      const strength = (.51 + .48 * Math.sin(time * p.depth + p.phase)) * p.depth;
      light(x, y, 8.8 * p.depth, strength * .76);
      if (p.depth > .75) light(x, y, 19 * p.depth, strength * .21);
    }

    if (pulseAge < 1.8) {
      const r = 20 + pulseAge * 634;
      const wave = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      wave.addColorStop(.52, "transparent");
      wave.addColorStop(.93, `rgba(${violet},.1)`);
      wave.addColorStop(.977, `rgba(${blue},.5)`);
      wave.addColorStop(.986, "#ceeeff");
      wave.addColorStop(1, "transparent");
      ctx.globalAlpha = .8 * (1 - pulseAge / 1.8) ** 2;
      ctx.fillStyle = wave;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      light(0, 0, 900, power * .75);
    }
  };
}