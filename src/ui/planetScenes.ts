import type { PlanetSceneId } from "../os/appmeta";

// These are artistic visualisations, not a simulation of a real computer or planet.
// A softly masked planetary layer, orbital scans and moving data packets are
// painted locally over each image. The shared clock owns pause and speed.
const W = 1600, H = 1000, CX = W / 2, CY = H / 2;
const TAU = Math.PI * 2;

export function planetRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement, id: PlanetSceneId) {
  const ctx = canvas.getContext("2d")!;
  const radius = id === "aetherPlanet" ? 115 : 112;
  const layer = document.createElement("canvas");
  layer.width = layer.height = radius * 2 + 20;
  const l = layer.getContext("2d")!;
  const center = layer.width / 2;
  l.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight, center - CX, center - CY, W, H);
  l.globalCompositeOperation = "destination-in";
  const mask = l.createRadialGradient(center, center, radius - 14, center, center, radius + 4);
  mask.addColorStop(0, "white"); mask.addColorStop(1, "transparent");
  l.fillStyle = mask; l.fillRect(0, 0, layer.width, layer.height);

  const color = id === "singularityPlanet" ? "160,119,255" : "85,225,255";
  const strands = Array.from({ length: 18 }, (_, i) => ({
    angle: i * TAU / 18,
    speed: .10 + (i % 4) * .035,
    phase: (i * .61803398875) % 1,
    length: 300 + (i % 3) * 42,
  }));

  return (time: number, pulse: number) => {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.drawImage(image, 0, 0, W, H);
    ctx.save(); ctx.translate(CX, CY);
    // Slow axial drift of the image layer keeps the existing globe recognizable.
    ctx.save(); ctx.rotate(.045 * Math.sin(time * .16));
    ctx.drawImage(layer, -center, -center); ctx.restore();
    ctx.globalCompositeOperation = "screen";
    ctx.shadowColor = `rgb(${color})`; ctx.shadowBlur = 12;
    for (let i = 0; i < 3; i++) {
      const angle = time * (.14 + i * .03) * (i % 2 ? -1 : 1) + i * 2.1;
      ctx.save(); ctx.rotate(i * .55 - .55);
      ctx.strokeStyle = `rgba(${color},${.28 + .12 * Math.sin(time + i)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 0, 145 + i * 14, 45 + i * 18, 0, angle, angle + 1.2); ctx.stroke();
      ctx.restore();
    }
    for (const strand of strands) {
      const p = (strand.phase + time * strand.speed) % 1;
      const d = 140 + p * strand.length;
      const a = strand.angle + .12 * Math.sin(time * .3 + strand.angle);
      const x = Math.cos(a) * d, y = Math.sin(a) * d * .68;
      const fade = Math.sin(p * Math.PI);
      ctx.fillStyle = `rgba(${color},${.7 * fade})`;
      ctx.beginPath(); ctx.arc(x, y, 2.2 + fade, 0, TAU); ctx.fill();
    }
    const pulseAlpha = Math.exp(-pulse * 2);
    if (pulseAlpha > .01) {
      ctx.lineWidth = 2; ctx.strokeStyle = `rgba(190,240,255,${pulseAlpha * .8})`;
      ctx.beginPath(); ctx.arc(0, 0, radius + (1 - pulseAlpha) * 200, 0, TAU); ctx.stroke();
    }
    ctx.restore(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
}
