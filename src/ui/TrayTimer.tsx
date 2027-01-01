import { useEffect, useState } from "react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { clampTimerMinutes, formatCountdown, formatElapsed, lapDurations, remainingMs, TIMER_PRESETS } from "../os/countdown";

/**
 * Geri sayım + kronometre (tepsi saat baloncuğu).
 * Geri sayım: dakika girilir, başlatılır; süre dolunca masaüstü bildirimi çıkar.
 * Kronometre: başlat/duraklat ve sıfırla. Durum zaman damgalarından türetilir.
 */
export function TrayTimer() {
  const t = useT();
  const notify = useOS((s) => s.notify);
  const [mode, setMode] = useState<"countdown" | "stopwatch">("countdown");
  const [minutes, setMinutes] = useState("5");
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [swAccum, setSwAccum] = useState(0);
  const [swStartAt, setSwStartAt] = useState<number | null>(null);
  const [laps, setLaps] = useState<number[]>([]);
  const [now, setNow] = useState(() => Date.now());

  const swRunning = swStartAt !== null;
  const swElapsed = swAccum + (swStartAt ? now - swStartAt : 0);

  useEffect(() => {
    if (!endsAt && !swRunning) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endsAt, swRunning]);

  const remaining = endsAt ? remainingMs(endsAt, now) : 0;
  const durations = lapDurations(laps);

  useEffect(() => {
    if (endsAt && remainingMs(endsAt, Date.now()) === 0) {
      setEndsAt(null);
      notify(t("timer.doneTitle"), t("timer.doneBody"), "⏱", "info");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  const startWithMinutes = (value: number) => {
    const mins = clampTimerMinutes(value);
    setMinutes(String(mins));
    setNow(Date.now());
    setEndsAt(Date.now() + mins * 60000);
  };

  const startCountdown = () => startWithMinutes(Number(minutes));

  const toggleStopwatch = () => {
    if (swRunning) {
      setSwAccum(swElapsed);
      setSwStartAt(null);
    } else {
      setNow(Date.now());
      setSwStartAt(Date.now());
    }
  };

  const resetStopwatch = () => {
    setSwAccum(0);
    setSwStartAt(null);
    setLaps([]);
  };

  const tabClass = (active: boolean) =>
    `rounded px-2 py-0.5 text-[11px] font-medium transition ${active ? "bg-[var(--accent,#7c5cff)] text-white" : "text-white/60 hover:bg-white/10 hover:text-white"}`;

  return (
    <div className="mt-1 border-t border-white/10 px-2 pb-2 pt-2" data-tray-timer>
      <div className="mb-1.5 flex justify-end gap-1" role="group" aria-label={t("timer.title")}>
        <button type="button" data-timer-mode="countdown" aria-pressed={mode === "countdown"}
          className={tabClass(mode === "countdown")} onClick={() => setMode("countdown")}>
          {t("timer.title")}
        </button>
        <button type="button" data-timer-mode="stopwatch" aria-pressed={mode === "stopwatch"}
          className={tabClass(mode === "stopwatch")} onClick={() => setMode("stopwatch")}>
          {t("timer.stopwatch")}
        </button>
      </div>
      {mode === "countdown" ? (
        <div className="flex items-center justify-between gap-2">
          {endsAt ? (
            <>
              <span data-timer-remaining className="font-mono text-[16px] tabular-nums text-white/90">{formatCountdown(remaining)}</span>
              <button type="button" data-timer-cancel onClick={() => setEndsAt(null)}
                className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15">
                {t("timer.cancel")}
              </button>
            </>
          ) : (
            <div className="w-full">
              <div className="flex items-center justify-between gap-2">
                <input data-timer-minutes type="number" min={1} max={999} value={minutes}
                  onChange={(e) => setMinutes(e.target.value)} aria-label={t("timer.minutes")}
                  className="w-16 rounded-lg border border-white/10 bg-white/[0.06] px-2 py-1 text-center font-mono text-[12px] tabular-nums text-white/85 focus:border-white/25 focus:outline-none" />
                <button type="button" data-timer-start onClick={startCountdown}
                  className="rounded-lg bg-[var(--accent,#7c5cff)] px-2.5 py-1 text-[11px] font-medium text-white hover:brightness-110">
                  {t("timer.start")}
                </button>
              </div>
              <div className="mt-1.5 flex gap-1" role="group" aria-label={t("timer.presets")}>
                {TIMER_PRESETS.map((m) => (
                  <button key={m} type="button" data-timer-preset={m} aria-label={t("timer.presetMin", { min: m })}
                    onClick={() => startWithMinutes(m)}
                    className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] tabular-nums text-white/70 hover:bg-white/[0.12] hover:text-white">
                    {t("timer.presetShort", { min: m })}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span data-stopwatch-elapsed className="font-mono text-[16px] tabular-nums text-white/90">{formatElapsed(swElapsed)}</span>
            <span className="flex gap-1.5">
              <button type="button" data-stopwatch-reset onClick={resetStopwatch} disabled={swElapsed === 0 && !swRunning}
                className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15 disabled:opacity-35">
                {t("timer.reset")}
              </button>
              <button type="button" data-stopwatch-lap onClick={() => setLaps((l) => [...l, swElapsed])} disabled={!swRunning}
                className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15 disabled:opacity-35">
                {t("timer.lap")}
              </button>
              <button type="button" data-stopwatch-toggle onClick={toggleStopwatch}
                className="rounded-lg bg-[var(--accent,#7c5cff)] px-2.5 py-1 text-[11px] font-medium text-white hover:brightness-110">
                {swRunning ? t("timer.pause") : t("timer.start")}
              </button>
            </span>
          </div>
          {laps.length > 0 && (
            <ol data-stopwatch-laps className="mt-1.5 space-y-0.5 text-[11px] text-white/65">
              {laps.map((lap, i) => (
                <li key={i} data-stopwatch-lap-row className="flex justify-between gap-2">
                  <span>{t("timer.lap")} {i + 1}</span>
                  <span className="font-mono tabular-nums">{formatElapsed(durations[i])}</span>
                  <span className="text-white/40">({t("timer.lapTotal", { total: formatElapsed(lap) })})</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
