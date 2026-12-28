import { useEffect, useState } from "react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { WORLD_CITIES, dayOffsetBetween, formatCityTime } from "../os/worldClock";

/**
 * Tepsi takviminin altında dünya saatleri: ön tanımlı şehirlerde
 * yerel saat; gün sınırı aşılmışsa "yarın"/"dün" etiketiyle.
 * Baloncuğun canlı görünmesi için dakikada bir yenilenir.
 */
export function WorldClock() {
  const t = useT();
  const locale = useOS((s) => s.settings.locale);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <div data-world-clock className="border-t border-white/10 px-2 pb-2 pt-2">
      <div className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">{t("tray.world.title")}</div>
      <ul>
        {WORLD_CITIES.map((city) => {
          const offset = dayOffsetBetween(localTz, city.tz, now);
          return (
            <li key={city.id} data-city={city.id} className="flex items-baseline justify-between rounded px-1 py-0.5 text-[13px] hover:bg-white/5">
              <span className="text-white/80">{t(`tray.world.${city.id}`)}</span>
              <span className="flex items-baseline gap-2">
                {offset !== 0 && (
                  <span className="text-[11px] text-white/50">
                    {t(offset > 0 ? "tray.world.tomorrow" : "tray.world.yesterday")}
                  </span>
                )}
                <span className="font-medium tabular-nums text-white/95">{formatCityTime(city.tz, now, locale)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
