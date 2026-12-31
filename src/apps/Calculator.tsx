import { useMemo, useState } from "react";
import type { KeyboardEvent } from "react";
import { evaluateExpression, formatResult, initialCalcState, pressKey } from "../os/calculator";
import { useT } from "../os/i18n";

/* Hesap Makinesi — dört işlem, yüzde, işaret; klavyeyle de kullanılabilir.
   Hesap saf mantıkta (os/calculator) çalışır, bileşen yalnız tuşları basar. */

const KEYS: { key: string; label: string; testId: string; kind: "num" | "op" | "eq" | "fn" }[] = [
  { key: "C", label: "C", testId: "clear", kind: "fn" },
  { key: "⌫", label: "⌫", testId: "back", kind: "fn" },
  { key: "%", label: "%", testId: "percent", kind: "fn" },
  { key: "÷", label: "÷", testId: "divide", kind: "op" },
  { key: "7", label: "7", testId: "7", kind: "num" },
  { key: "8", label: "8", testId: "8", kind: "num" },
  { key: "9", label: "9", testId: "9", kind: "num" },
  { key: "×", label: "×", testId: "times", kind: "op" },
  { key: "4", label: "4", testId: "4", kind: "num" },
  { key: "5", label: "5", testId: "5", kind: "num" },
  { key: "6", label: "6", testId: "6", kind: "num" },
  { key: "−", label: "−", testId: "minus", kind: "op" },
  { key: "1", label: "1", testId: "1", kind: "num" },
  { key: "2", label: "2", testId: "2", kind: "num" },
  { key: "3", label: "3", testId: "3", kind: "num" },
  { key: "+", label: "+", testId: "plus", kind: "op" },
  { key: "±", label: "±", testId: "negate", kind: "fn" },
  { key: "0", label: "0", testId: "0", kind: "num" },
  { key: ",", label: ",", testId: "comma", kind: "num" },
  { key: "=", label: "=", testId: "equals", kind: "eq" },
];

const KEY_MAP: Record<string, string> = {
  Enter: "=",
  "=": "=",
  Escape: "C",
  Backspace: "⌫",
  ".": ",",
  ",": ",",
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
  "%": "%",
};

export function Calculator() {
  const t = useT();
  const [state, setState] = useState(initialCalcState);

  const preview = useMemo(() => {
    if (state.evaluated || !state.expr) return null;
    const v = evaluateExpression(state.expr);
    if (v === null) return null;
    const f = formatResult(v);
    return f && f !== state.expr ? f : null;
  }, [state]);

  const press = (key: string) => setState((s) => pressKey(s, key));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const mapped = KEY_MAP[e.key] ?? (/^[0-9]$/.test(e.key) ? e.key : null);
    if (!mapped) return;
    e.preventDefault();
    press(mapped);
  };

  return (
    <div
      className="flex h-full flex-col bg-gradient-to-br from-slate-950 to-slate-900 p-3 text-white outline-none"
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-testid="calculator"
    >
      <div className="mb-3 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-right">
        <div
          className="min-h-[2.2rem] truncate text-[26px] font-semibold text-white"
          data-testid="calc-display"
          role="status"
          aria-live="polite"
          aria-label={t("calc.result")}
        >
          {state.expr || "0"}
        </div>
        <div className="min-h-[1.1rem] truncate text-[13px] text-sky-300/80" data-testid="calc-preview">
          {preview ? `= ${preview}` : ""}
        </div>
      </div>
      <div className="grid flex-1 grid-cols-4 gap-1.5">
        {KEYS.map(({ key, label, testId, kind }) => (
          <button
            key={testId}
            type="button"
            onClick={() => press(key)}
            data-testid={`calc-key-${testId}`}
            className={`rounded-xl text-[17px] font-medium transition-colors ${
              kind === "eq"
                ? "bg-sky-500/70 text-white hover:bg-sky-500/90"
                : kind === "op"
                  ? "bg-sky-500/20 text-sky-100 hover:bg-sky-500/35"
                  : kind === "fn"
                    ? "bg-white/[0.07] text-white/70 hover:bg-white/[0.14]"
                    : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
