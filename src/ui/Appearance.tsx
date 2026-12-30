import { Check, Pause, Play } from "lucide-react";
import { LIVE_SCENES, isBrandScene, isExtraEngine, isEngine, wallpaperStyle, WALLPAPERS } from "../os/appmeta";
import { WALLPAPER_ROTATE_MINUTES } from "../os/wallpaperRotate";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";

const classics: Record<string, string> = {
  babel: "Babel", ember: "Ember", nebula: "Nebula", forest: "Forest", mono: "Mono",
};

export function Appearance() {
  const settings = useOS(s => s.settings);
  const patch = useOS(s => s.patchSettings);
  const t = useT();

  const option = (id: string) => {
    const selected = settings.wallpaper === id;
    const brandLabels: Record<string, string> = { horizon2027: "Babel Horizon · 2027", constellation2027: "Babel Constellation · 2027", gateway2027: "Babel Gateway · 2027", aetherPlanet: t("wall.aether"), nexusPlanet: t("wall.nexus"), singularityPlanet: t("wall.singularity"), infinityEngine: t("wall.infinity"), prismEngine: t("wall.prism"), pulseEngine: t("wall.plasma") };
    const label = (isBrandScene(id) || isExtraEngine(id)) ? brandLabels[id] : isEngine(id) ? t(`wall.${id}`) : classics[id];
    return (
      <button key={id} type="button" className="wall-option" title={label} aria-label={label}
        aria-pressed={selected} onClick={() => patch({ wallpaper: id })}>
        <span className="wall-option-image" style={wallpaperStyle(WALLPAPERS[id])}>
          {selected && <span className="wall-selected"><Check size={13} strokeWidth={3} /></span>}
        </span>
        {isEngine(id) && <span>{label}</span>}
      </button>
    );
  };

  return (
    <div className="wall-options">
      <div className="flex items-center justify-between gap-4">
        <h3>{t("wall.title")}</h3>
        <button className="motion-toggle" title={t(settings.effects ? "wall.pause" : "wall.play")}
          aria-label={t(settings.effects ? "wall.pause" : "wall.play")}
          onClick={() => patch({ effects: !settings.effects })}>
          {settings.effects ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">{Object.keys(LIVE_SCENES).map(option)}</div>
      <div className="grid grid-cols-5 gap-2">{Object.keys(classics).map(option)}</div>
      {isEngine(settings.wallpaper) && (
        <label className="wall-speed">
          <span className="flex justify-between gap-2">
            {t("wall.speed")}<output className="tabular-nums text-sky-200">{settings.motionSpeed.toLocaleString(settings.locale)}x</output>
          </span>
          <input type="range" min="0.5" max="2" step="0.25" value={settings.motionSpeed}
            aria-label={t("wall.speed")} onChange={e => patch({ motionSpeed: e.currentTarget.valueAsNumber })} />
        </label>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[12px] text-white/70">{t("wall.slideshow")}</span>
        <select data-wallpaper-rotate aria-label={t("wall.slideshow")} value={String(settings.wallpaperRotateMin ?? 0)}
          onChange={e => patch({ wallpaperRotateMin: Number(e.target.value) })}
          className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[12px] text-white/85 focus:border-white/25 focus:outline-none">
          {WALLPAPER_ROTATE_MINUTES.map((m) => (
            <option key={m} value={m}>
              {m === 0 ? t("wall.slideshow.off") : m === 60 ? t("wall.slideshow.hour") : t("wall.slideshow.min", { n: m })}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 border-t border-white/10 pt-4">
        {([['showIcons', 'wall.icons'], ['showClock', 'wall.clock']] as const).map(([key, label]) => (
          <label key={key} className={`flex cursor-pointer items-center justify-between gap-3 ${key === "showIcons" ? "icon-switch" : ""}`}>
            {t(label)}
            <input type="checkbox" role="switch" checked={settings[key]} className="desktop-switch"
              onChange={e => patch({ [key]: e.target.checked })} />
          </label>
        ))}
      </div>
    </div>
  );
}