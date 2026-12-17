import { useEffect } from "react";
import { useOS } from "../os/store";
import { useT } from "../os/i18n";

/** Uyku modu: tam karartma + hafif ipucu. Herhangi bir tıklama/klavye ile uyan.
 *  Pencere state'i korunur (faz sadece render'ı değiştirir) — masaüstü gibi. */
export function SleepScreen() {
  const t = useT();
  const setPhase = useOS((s) => s.setPhase);

  useEffect(() => {
    const wake = () => setPhase("desktop");
    window.addEventListener("keydown", wake);
    return () => window.removeEventListener("keydown", wake);
  }, [setPhase]);

  return (
    <button
      type="button"
      onClick={() => setPhase("desktop")}
      aria-label={t("power.wake")}
      data-testid="sleep-screen"
      className="fixed inset-0 z-[400] flex cursor-pointer flex-col items-center justify-center gap-3 bg-black text-white/40"
    >
      <span className="text-5xl font-light tabular-nums" data-testid="sleep-clock">
        {new Date().toLocaleTimeString()}
      </span>
      <span className="animate-pulse text-[12px]">{t("power.sleepHint")}</span>
    </button>
  );
}
