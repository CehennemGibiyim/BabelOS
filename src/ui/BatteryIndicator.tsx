import { useEffect, useState } from "react";
import { Battery, BatteryCharging, BatteryWarning } from "lucide-react";
import { useT } from "../os/i18n";

type BatteryManagerLike = {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  addEventListener(type: string, cb: () => void): void;
  removeEventListener(type: string, cb: () => void): void;
};

function getBattery(): Promise<BatteryManagerLike> | null {
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
  return nav.getBattery ? nav.getBattery() : null;
}

/** Pil durumu hook'u — Battery API yoksa null (dürüst sessizlik). */
export function useBattery(): BatteryManagerLike | null {
  const [batt, setBatt] = useState<BatteryManagerLike | null>(null);

  useEffect(() => {
    let manager: BatteryManagerLike | null = null;
    let alive = true;
    const p = getBattery();
    if (p) {
      p.then((m) => {
        if (!alive) return;
        manager = m;
        setBatt(m);
        const update = () => setBatt({ ...m });
        m.addEventListener("levelchange", update);
        m.addEventListener("chargingchange", update);
      }).catch(() => undefined);
    }
    return () => {
      alive = false;
      if (manager) {
        manager.removeEventListener("levelchange", () => undefined);
        manager.removeEventListener("chargingchange", () => undefined);
      }
    };
  }, []);

  return batt;
}

/** Tepsi pil göstergesi — Battery API varsa canlı (Chrome/Edge); yoksa hiç render edilmez (dürüst sessizlik). */
export function BatteryIndicator() {
  const t = useT();
  const batt = useBattery();
  if (!batt) return null;
  const pct = Math.round(batt.level * 100);
  const low = pct <= 15 && !batt.charging;
  const Icon = batt.charging ? BatteryCharging : low ? BatteryWarning : Battery;
  return (
    <span
      className="tray-button pointer-events-none"
      data-testid="battery-indicator"
      data-level={pct}
      data-charging={batt.charging}
      title={t("power.batteryTitle", { pct, state: batt.charging ? t("power.charging") : t("power.onBattery") })}
      aria-label={t("power.batteryTitle", { pct, state: batt.charging ? t("power.charging") : t("power.onBattery") })}
    >
      <Icon size={16} className={low ? "text-red-400" : batt.charging ? "text-emerald-400" : ""} />
      <span className="text-[10.5px] tabular-nums">{pct}%</span>
    </span>
  );
}
