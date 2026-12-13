import { Check, Pause, Play } from "lucide-react";
import { LIVE_SCENES, isBrandScene, isExtraEngine, isEngine, wallpaperStyle, WALLPAPERS } from "../os/appmeta";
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
    const brandLabels: Record<string, string> = { horizon2027: "Babel Horizon · 2027", constellation2027: "Babel Constellation · 2027", gateway2027: "Babel Gateway · 2027", aetherPlanet: "Babel Aether · Dünya Çekirdeği", nexusPlanet: "Babel Nexus · Dünya Ağı", singularityPlanet: "Babel Singularity · Gezegen İşlemcisi", infinityEngine: "Babel Infinity · Sonsuz Çekirdek", prismEngine: "Babel Prism · Kristal Çekirdek", pulseEngine: "Babel Pulse · Plazma Motoru" };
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