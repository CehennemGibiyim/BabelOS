import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { addDays, addMonths, addYearsClamped, calendarNavTarget, isSameDay, monthGrid, weekRange, weekStartForLocale, type CalCell } from "../os/calendar";
import { WorldClock } from "./WorldClock";
import { TrayTimer } from "./TrayTimer";

/** Tepsi saat baloncuğu takvimi: ay ızgarası, önceki/sonraki ay, bugün.
 *  `embedded` — bağımsız Takvim uygulamasında kullanılır; dünya saati ve
 *  sayaç (baloncuğa özgü) gösterilmez. */
export function TrayCalendar({ embedded = false }: { embedded?: boolean } = {}) {
  const t = useT();
  const locale = useOS((s) => s.settings.locale);
  const now = new Date();
  const today: CalCell = { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
  const [view, setView] = useState({ y: today.y, m: today.m });
  const [selected, setSelected] = useState<CalCell>(today);
  const [mode, setMode] = useState<"month" | "week" | "year">("month");
  const weekStart = weekStartForLocale(locale);
  const weeks = useMemo(() => monthGrid(view.y, view.m, weekStart), [view.y, view.m, weekStart]);
  const week = useMemo(() => weekRange(selected, weekStart), [selected, weekStart]);
  const fmtDay = (c: CalCell, withYear: boolean) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", ...(withYear ? { year: "numeric" as const } : {}) })
      .format(new Date(c.y, c.m, c.d));
  const weekTitle = `${fmtDay(week[0], week[0].y !== week[6].y)} – ${fmtDay(week[6], true)}`;
  const title = mode === "year"
    ? new Intl.DateTimeFormat(locale, { year: "numeric" }).format(new Date(view.y, 0, 1))
    : mode === "week" ? weekTitle
    : new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(view.y, view.m, 1));
  // 2026-01-04 bir Pazar; haftabaşı gününden başlayarak 7 günün kısa adı.
  const weekdayLabels = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(2026, 0, 4 + ((weekStart + i) % 7)))),
    [locale, weekStart],
  );
  const move = (delta: number) => {
    if (mode === "week") {
      setSelected((s) => addDays(s, delta * 7));
      return;
    }
    if (mode === "year") {
      const next = addYearsClamped(selected, delta);
      setSelected(next);
      setView({ y: next.y, m: next.m });
      return;
    }
    setView((v) => { const n = addMonths(v.y, v.m, delta); return { y: n.year, m: n.month }; });
  };
  const goToday = () => {
    setView({ y: today.y, m: today.m });
    setSelected(today);
  };
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<string | null>(null);
  const isoOf = (c: CalCell) => `${c.y}-${String(c.m + 1).padStart(2, "0")}-${String(c.d).padStart(2, "0")}`;
  /* Ok tuşları gün/hafta, Home/End haftabaşı/sonu, PageUp/PageDown ay
     gezdirir; odak yeni seçili güne taşınır. Ay görünümünde görünüm
     seçili ayın arkasından gider. Odak, DOM commit'i sonrası effect ile
     taşınır: ay geçişinde ızgara yeniden kurulurken rAF erken davranıp
     odağı gövdeye düşürebiliyor (webkit). */
  const onKeyDown = (e: ReactKeyboardEvent) => {
    const next = calendarNavTarget(selected, e.key, weekStart);
    if (!next) return;
    e.preventDefault();
    pendingFocusRef.current = isoOf(next);
    setSelected(next);
    if (mode !== "week") setView({ y: next.y, m: next.m });
  };
  useEffect(() => {
    const iso = pendingFocusRef.current;
    if (!iso) return;
    pendingFocusRef.current = null;
    rootRef.current?.querySelector<HTMLElement>(`[data-day="${iso}"]`)?.focus();
  }, [selected, view, mode]);
  const selectedFullDate = new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(selected.y, selected.m, selected.d));
  const cellClass = (isToday: boolean, isSelected: boolean) =>
    `grid h-8 place-items-center rounded text-[12px] transition ${
      isToday
        ? "bg-[var(--accent,#7c5cff)] font-bold text-white"
        : isSelected
          ? "bg-white/20 font-semibold text-white"
          : "text-white/75 hover:bg-white/10 hover:text-white"
    }`;
  return (
    <div ref={rootRef} onKeyDown={onKeyDown}>
      <div className="mb-1 flex items-center justify-between px-1">
        <button type="button" className="grid size-7 place-items-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          aria-label={t(mode === "week" ? "tray.calendar.prevWeek" : mode === "year" ? "tray.calendar.prevYear" : "tray.calendar.prev")} onClick={() => move(-1)}><ChevronLeft size={16} /></button>
        <button type="button" className="rounded px-2 py-1 text-[13px] font-semibold text-white/90 hover:bg-white/10"
          data-calendar-title aria-label={t("tray.calendar.today")} title={t("tray.calendar.today")} onClick={goToday}>{title}</button>
        <button type="button" className="grid size-7 place-items-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          aria-label={t(mode === "week" ? "tray.calendar.nextWeek" : mode === "year" ? "tray.calendar.nextYear" : "tray.calendar.next")} onClick={() => move(1)}><ChevronRight size={16} /></button>
      </div>
      <div className="mb-1 flex justify-end gap-1 px-1" role="group" aria-label={t("tray.calendar.mode")}>
        {(["month", "week", "year"] as const).map((m) => (
          <button key={m} type="button" data-cal-mode={m} aria-pressed={mode === m}
            className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${mode === m ? "bg-[var(--accent,#7c5cff)] text-white" : "text-white/60 hover:bg-white/10 hover:text-white"}`}
            onClick={() => setMode(m)}>
            {t(m === "month" ? "tray.calendar.monthView" : m === "week" ? "tray.calendar.weekView" : "tray.calendar.yearView")}
          </button>
        ))}
      </div>
      {mode !== "year" && (
        <div className="grid grid-cols-7 gap-0.5 px-1" aria-hidden="true">
          {weekdayLabels.map((label, i) => (
            <span key={i} className="grid h-6 place-items-center text-[10px] font-medium text-white/40">{label}</span>
          ))}
        </div>
      )}
      {mode === "year" ? (
        <div className="grid max-h-[308px] grid-cols-3 gap-x-2 gap-y-3 overflow-y-auto px-1 pb-1" data-year-grid>
          {Array.from({ length: 12 }, (_, m) => (
            <div key={m} data-month={m}>
              <div className="mb-0.5 text-center text-[10px] font-semibold text-white/60">
                {new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(view.y, m, 1))}
              </div>
              <div className="grid grid-cols-7 gap-px">
                {monthGrid(view.y, m, weekStart).flatMap((weekRow, wi) =>
                  weekRow.map((cell, ci) => {
                    if (!cell) return <span key={`${wi}-${ci}`} aria-hidden="true" className="h-5" />;
                    const isToday = isSameDay(cell, now);
                    const isSelected = cell.y === selected.y && cell.m === selected.m && cell.d === selected.d;
                    const iso = isoOf(cell);
                    return (
                      <button key={iso} type="button" data-day={iso} data-today={isToday || undefined} data-selected={isSelected || undefined}
                        aria-current={isToday ? "date" : undefined}
                        aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(cell.y, cell.m, cell.d))}
                        className={`grid h-5 place-items-center rounded-sm text-[10px] transition ${
                          isToday
                            ? "bg-[var(--accent,#7c5cff)] font-bold text-white"
                            : isSelected
                              ? "bg-white/20 font-semibold text-white"
                              : "text-white/75 hover:bg-white/10 hover:text-white"
                        }`}
                        onFocus={() => setSelected(cell)}
                        onClick={() => { setSelected(cell); setView({ y: cell.y, m: cell.m }); setMode("month"); }}>{cell.d}</button>
                    );
                  }),
                )}
              </div>
            </div>
          ))}
        </div>
      ) : mode === "week" ? (
        <div className="grid grid-cols-7 gap-0.5 px-1 pb-1" data-week-grid>
          {week.map((cell) => {
            const isToday = isSameDay(cell, now);
            const isSelected = cell.y === selected.y && cell.m === selected.m && cell.d === selected.d;
            const iso = `${cell.y}-${String(cell.m + 1).padStart(2, "0")}-${String(cell.d).padStart(2, "0")}`;
            const outsideMonth = cell.y !== selected.y || cell.m !== selected.m;
            return (
              <button key={iso} type="button" data-day={iso} data-today={isToday || undefined} data-selected={isSelected || undefined}
                aria-current={isToday ? "date" : undefined}
                aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(cell.y, cell.m, cell.d))}
                className={`${cellClass(isToday, isSelected)}${outsideMonth && !isToday && !isSelected ? " opacity-40" : ""}`} onFocus={() => setSelected(cell)} onClick={() => setSelected(cell)}>{cell.d}</button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-0.5 px-1 pb-1">
          {weeks.flatMap((weekRow, wi) =>
            weekRow.map((cell, ci) => {
              if (!cell) return <span key={`${wi}-${ci}`} aria-hidden="true" className="h-8" />;
              const isToday = isSameDay(cell, now);
              const isSelected = cell.y === selected.y && cell.m === selected.m && cell.d === selected.d;
              const iso = `${cell.y}-${String(cell.m + 1).padStart(2, "0")}-${String(cell.d).padStart(2, "0")}`;
              return (
                <button key={iso} type="button" data-day={iso} data-today={isToday || undefined} data-selected={isSelected || undefined}
                  aria-current={isToday ? "date" : undefined}
                  aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(cell.y, cell.m, cell.d))}
                  className={cellClass(isToday, isSelected)} onFocus={() => setSelected(cell)} onClick={() => setSelected(cell)}>{cell.d}</button>
              );
            }),
          )}
        </div>
      )}
      <div className="px-2 pb-2 pt-1 text-center text-[12px] font-medium text-white/75" data-selected-date aria-live="polite">
        {selectedFullDate}
      </div>
      {mode !== "year" && !embedded && <WorldClock />}
      {mode !== "year" && !embedded && <TrayTimer />}
    </div>
  );
}
