import { useEffect, useState } from "react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { clampTimerMinutes, formatCountdown, remainingMs } from "../os/countdown";

/**
 * Geri sayım sayacı: dakika girilir, başlatılır; süre dolunca masaüstü
 * bildirimi çıkar. Durum yalnız hedef zamandan türetilir (yenileme yok).
 */
export function TrayTimer() {
  const t = useT();
  const notify = useOS((s) => s.notify);
  const [minutes, setMinutes] = useState("5");
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!endsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const remaining = endsAt ? remainingMs(endsAt, now) : 0;

  useEffect(() => {
    if (endsAt && remainingMs(endsAt, Date.now()) === 0) {
      setEndsAt(null);
      notify(t("timer.doneTitle"), t("timer.doneBody"), "⏱", "info");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  const start = () => {
    const mins = clampTimerMinutes(Number(minutes));
    setMinutes(String(mins));
    setNow(Date.now());
    setEndsAt(Date.now() + mins * 60000);
  };

  return (
    <div className="mt-1 border-t border-white/10 px-2 pb-2 pt-2" data-tray-timer>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-white/45">{t("timer.title")}</span>
        {endsAt ? (
          <>
            <span data-timer-remaining className="font-mono text-[16px] tabular-nums text-white/90">{formatCountdown(remaining)}</span>
            <button type="button" data-timer-cancel onClick={() => setEndsAt(null)}
              className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15">
              {t("timer.cancel")}
            </button>
          </>
        ) : (
          <>
            <input data-timer-minutes type="number" min={1} max={999} value={minutes}
              onChange={(e) => setMinutes(e.target.value)} aria-label={t("timer.minutes")}
              className="w-16 rounded-lg border border-white/10 bg-white/[0.06] px-2 py-1 text-center font-mono text-[12px] tabular-nums text-white/85 focus:border-white/25 focus:outline-none" />
            <button type="button" data-timer-start onClick={start}
              className="rounded-lg bg-[var(--accent,#7c5cff)] px-2.5 py-1 text-[11px] font-medium text-white hover:brightness-110">
              {t("timer.start")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
