import { useEffect, useState } from "react";
import { useOS } from "../os/store";
import { WorldClock } from "../ui/WorldClock";
import { TrayTimer } from "../ui/TrayTimer";

/* Saat — saat baloncuğundaki dünya saatleri + sayaçların bağımsız
   uygulama hali: canlı yerel saat başlığı, seçili şehirlerin saatleri,
   geri sayım ve kronometre aynı bileşenleri paylaşır. */
export function Clock() {
  const locale = useOS((s) => s.settings.locale);
  const clock24 = useOS((s) => s.settings.clock24);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: clock24 ? "h23" : "h12",
  });
  const date = now.toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-br from-slate-950 to-slate-900 p-4 text-white">
      <div className="mx-auto w-full max-w-sm">
        <div className="px-2 pb-3 text-center" data-clock-local>
          <div dir="ltr" data-testid="clock-local-time" className="font-mono text-4xl font-semibold tabular-nums">
            {time}
          </div>
          <div className="mt-1 text-[12px] text-white/55">{date}</div>
        </div>
        <WorldClock />
        <TrayTimer />
      </div>
    </div>
  );
}
