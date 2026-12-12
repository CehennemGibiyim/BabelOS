import { CloudSun, LayoutGrid } from "lucide-react";

const icons = import.meta.glob<string>("../assets/apps/*.webp", { eager: true, import: "default" });

export function AppIcon({ id, className = "" }: { id: string; className?: string }) {
  const name = id.startsWith("custom:") ? "forge" : id;
  const url = icons[`../assets/apps/${name}.webp`];
  return (
    <span aria-hidden="true" className={`app-icon icon-${name} ${className}`}>
      {url ? <img src={url} draggable={false} alt="" /> : id === "weather" ? (
        <CloudSun size="74%" strokeWidth={1.8} />
      ) : <LayoutGrid size="82%" strokeWidth={2.2} />}
    </span>
  );
}