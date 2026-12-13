import { memo, useEffect, useRef } from "react";
import babelLogo from "../assets/apps/babel.webp";
import { LIVE_SCENES, isBrandScene, isPlanetScene, isExtraEngine, isEngine, WALLPAPERS, wallpaperStyle, type LiveSceneId } from "../os/appmeta";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { brandRenderer } from "./brandScenes";
import { planetRenderer } from "./planetScenes";
import { machineRenderer } from "./machine";
import "./wallpaper.css";

function Engine({ id }: { id: LiveSceneId }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plate = useRef<HTMLImageElement>(null);
  const pulse = useRef(Infinity);
  const playing = useOS(s => s.settings.effects);
  const t = useT();

  useEffect(() => {
    const image = plate.current!;
    const surface = canvas.current!;
    const frame = surface.parentElement!;
    let paint: ReturnType<typeof machineRenderer> | undefined;
    let raf = 0, previous = 0, time = 0;
    let x = 0, y = 0, targetX = 0, targetY = 0;

    function step(now: number) {
      const dt = previous ? Math.min(.05, (now - previous) / 1000) : 0;
      previous = now;
      pulse.current += dt;
      time += dt * (useOS.getState().settings.motionSpeed + 4 * Math.exp(-pulse.current * 2.7));
      paint?.(time, pulse.current);
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > .04) {
        x += (targetX - x) * dt * 3;
        y += (targetY - y) * dt * 3;
        frame.style.transform = `translate3d(${x}px,${y}px,0)`;
      }
      raf = requestAnimationFrame(step);
    }

    // Freeze instead of resetting the bearings on pause or on tab switches.
    function sync() {
      cancelAnimationFrame(raf);
      previous = 0;
      if (paint && !document.hidden && useOS.getState().settings.effects) {
        raf = requestAnimationFrame(step);
      }
    }

    function resize() {
      const width = Math.min(2200, Math.ceil(frame.clientWidth * window.devicePixelRatio));
      surface.width = width;
      surface.height = Math.round(width * 5 / 8);
      paint?.(time, pulse.current);
    }

    function init() {
      if (paint || !image.naturalWidth || !surface.getContext("2d")) return;
      paint = isPlanetScene(id) ? planetRenderer(surface, image, id) : isBrandScene(id) ? brandRenderer(surface, image, id) : machineRenderer(surface, image, id);
      resize();
      sync();
    }

    function aim(e: PointerEvent) {
      if (e.pointerType !== "mouse") return;
      targetX = (e.clientX / window.innerWidth - .5) * -14;
      targetY = (e.clientY / window.innerHeight - .5) * -10;
    }

    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    const unsubscribe = useOS.subscribe((next, last) => {
      if (next.settings.effects !== last.settings.effects) sync();
    });
    window.addEventListener("pointermove", aim, { passive: true });
    document.addEventListener("visibilitychange", sync);
    image.addEventListener("load", init);
    if (image.complete) init();
    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
      observer.disconnect();
      window.removeEventListener("pointermove", aim);
      document.removeEventListener("visibilitychange", sync);
      image.removeEventListener("load", init);
    };
  }, [id]);

  return (
    <div className={`engine engine-${id}`}>
      <img ref={plate} src={LIVE_SCENES[id]} alt="" draggable={false} fetchPriority="high" />
      <canvas ref={canvas} aria-hidden="true" />
      {(isBrandScene(id) || isExtraEngine(id)) && <span className={`brand-core ${isPlanetScene(id) ? "planet-mark" : isExtraEngine(id) ? "engine-mark" : ""}`} aria-hidden="true"><img src={babelLogo} alt="" draggable={false} /></span>}
      {playing && (
        <button type="button" className="core-trigger" aria-label={t("wall.pulse")}
          onClick={() => { pulse.current = 0; }} />
      )}
    </div>
  );
}

export const Wallpaper = memo(function Wallpaper() {
  const id = useOS(s => s.settings.wallpaper);
  const playing = useOS(s => s.settings.effects);
  return (
    <div className="wallpaper" data-motion={playing ? "on" : "off"}>
      {isEngine(id) ? <Engine key={id} id={id} /> : (
        <div className="absolute inset-0" style={wallpaperStyle(WALLPAPERS[id] || WALLPAPERS.nebula)}>
          <div className="aurora" />
          <div className="grid-overlay" />
        </div>
      )}
    </div>
  );
});