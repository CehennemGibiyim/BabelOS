import { CloudSun } from "lucide-react";
import { appMeta } from "../os/appmeta";
import { useCustom } from "../os/custom";
import { useOS } from "../os/store";

const icons = import.meta.glob<string>("../assets/apps/*.webp", { eager: true, import: "default" });
export const APP_ICON_IDS = Object.keys(icons).map(path => path.split("/").pop()!.replace(/\.webp$/, "")).sort();

export function AppIcon({ id, className = "" }: { id: string; className?: string }) {
  const customApps = useCustom((s) => s.apps);
  const override = useOS((s) => s.settings.appIconOverrides?.[id]);
  const custom = id.startsWith("custom:") ? customApps.find((a) => `custom:${a.id}` === id) : undefined;
  const name = id.startsWith("custom:") ? "forge" : id;
  const visual = override && icons[`../assets/apps/${override}.webp`] ? override : name;
  const url = icons[`../assets/apps/${visual}.webp`];
  const meta = appMeta(visual);
  // Hazır içerik ikonları data-URI SVG'dir; her uygulamanın yerleşik ikonu da kendine özgü glyph ile çizilir.
  const dataIcon = custom?.icon.startsWith("data:image/") ? custom.icon : undefined;
  const src = dataIcon ?? url;
  return (
    <span aria-hidden="true" className={`app-icon icon-${name} ${className}`}>
      {src ? <img src={src} draggable={false} alt="" /> : id === "weather" ? (
        <CloudSun size="74%" strokeWidth={1.8} />
      ) : <span className="app-icon-glyph">{meta.icon}</span>}
    </span>
  );
}
