import { CloudSun, LayoutGrid } from "lucide-react";
import { useCustom } from "../os/custom";

const icons = import.meta.glob<string>("../assets/apps/*.webp", { eager: true, import: "default" });

export function AppIcon({ id, className = "" }: { id: string; className?: string }) {
  const customApps = useCustom((s) => s.apps);
  const custom = id.startsWith("custom:") ? customApps.find((a) => `custom:${a.id}` === id) : undefined;
  const name = id.startsWith("custom:") ? "forge" : id;
  const url = icons[`../assets/apps/${name}.webp`];
  // Hazır içerik ikonları data-URI SVG'dir; emoji gelen paket ikonları Glyph mantığıyla korunur.
  const dataIcon = custom?.icon.startsWith("data:image/") ? custom.icon : undefined;
  const src = dataIcon ?? url;
  return (
    <span aria-hidden="true" className={`app-icon icon-${name} ${className}`}>
      {src ? <img src={src} draggable={false} alt="" /> : id === "weather" ? (
        <CloudSun size="74%" strokeWidth={1.8} />
      ) : <LayoutGrid size="82%" strokeWidth={2.2} />}
    </span>
  );
}
