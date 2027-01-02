/** Hesap Makinesi — güvenli ifade değerlendirici (eval yok) + tuş durum makinesi.
 *  İfadeler ekrandaki gliflerle tutulur: rakamlar, ',' ondalık ayırıcı,
 *  '+', '−', '×', '÷' ve parantez (klavye/ileride tuşlar için).
 *  '%' tuşu sondaki sayıyı 100'e bölen bir dönüştürmedir (Windows davranışı);
 *  ifade içinde işleç olarak kullanılmaz. */

export interface CalcHistoryEntry {
  expr: string;
  result: string;
}

export type CalcState = { expr: string; evaluated: boolean; history: CalcHistoryEntry[]; memory: number };

/** Geçmiş şeridinde tutulan en fazla kayıt (en yeni başta). */
export const MAX_CALC_HISTORY = 20;

export const initialCalcState: CalcState = { expr: "", evaluated: false, history: [], memory: 0 };

const OP_GLYPHS = ["+", "−", "×", "÷"];
const isDigit = (c: string) => c >= "0" && c <= "9";
const isOp = (c: string) => OP_GLYPHS.includes(c);

/** Sonucu ekran biçimine çevirir: en fazla 12 anlamlı basamak, ondalık virgül. */
export function formatResult(n: number): string {
  if (!Number.isFinite(n)) return "";
  const rounded = parseFloat(n.toPrecision(12));
  return String(rounded).replace(".", ",").replace("-", "−");
}

type Token = { t: "num"; v: number } | { t: "op"; v: string } | { t: "lp" } | { t: "rp" };

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const c = expr[i];
    if (c === " " || c === "\t") {
      i++;
      continue;
    }
    if (isDigit(c) || c === "." || c === ",") {
      let j = i;
      let seenSep = false;
      while (j < expr.length) {
        const d = expr[j];
        if (isDigit(d)) {
          j++;
        } else if ((d === "," || d === ".") && !seenSep) {
          seenSep = true;
          j++;
        } else break;
      }
      // Üstel gösterim (formatResult çıktısının yeniden kullanılabilmesi için)
      if (expr[j] === "e" || expr[j] === "E") {
        let k = j + 1;
        if (expr[k] === "+" || expr[k] === "−" || expr[k] === "-") k++;
        if (k < expr.length && isDigit(expr[k])) {
          while (k < expr.length && isDigit(expr[k])) k++;
          j = k;
        }
      }
      const raw = expr.slice(i, j).replace("−", "-").replace(",", ".");
      const v = Number(raw);
      if (!Number.isFinite(v)) return null;
      tokens.push({ t: "num", v });
      i = j;
      continue;
    }
    if (c === "+" || c === "−" || c === "-" || c === "×" || c === "*" || c === "÷" || c === "/") {
      const v = c === "−" || c === "-" ? "-" : c === "×" || c === "*" ? "*" : c === "÷" || c === "/" ? "/" : "+";
      tokens.push({ t: "op", v });
      i++;
      continue;
    }
    if (c === "(") {
      tokens.push({ t: "lp" });
      i++;
      continue;
    }
    if (c === ")") {
      tokens.push({ t: "rp" });
      i++;
      continue;
    }
    return null;
  }
  return tokens;
}

/** İfadeyi değerlendirir; geçersiz girişte, sıfıra bölmede ya da taşmada null. */
export function evaluateExpression(expr: string): number | null {
  const tokens = tokenize(expr);
  if (!tokens || !tokens.length) return null;
  let pos = 0;
  const peek = () => tokens[pos];

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    for (;;) {
      const tk = peek();
      if (!tk || tk.t !== "op" || (tk.v !== "+" && tk.v !== "-")) break;
      pos++;
      const right = parseTerm();
      if (right === null) return null;
      left = tk.v === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    for (;;) {
      const tk = peek();
      if (!tk || tk.t !== "op" || (tk.v !== "*" && tk.v !== "/")) break;
      pos++;
      const right = parseFactor();
      if (right === null) return null;
      if (tk.v === "/" && right === 0) return null;
      left = tk.v === "*" ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number | null {
    const tk = peek();
    if (tk && tk.t === "op" && (tk.v === "-" || tk.v === "+")) {
      pos++;
      const v = parseFactor();
      if (v === null) return null;
      return tk.v === "-" ? -v : v;
    }
    return parsePrimary();
  }

  function parsePrimary(): number | null {
    const tk = peek();
    if (!tk) return null;
    if (tk.t === "num") {
      pos++;
      return tk.v;
    }
    if (tk.t === "lp") {
      pos++;
      const v = parseExpr();
      if (v === null) return null;
      if (!peek() || peek().t !== "rp") return null;
      pos++;
      return v;
    }
    return null;
  }

  const result = parseExpr();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

/** İfadenin sonundaki sayı parçası (işaret hariç). */
function trailingSegment(expr: string): { start: number; text: string } | null {
  const m = /(\d[\d,]*(?:[eE][+-]?\d+)?)$/.exec(expr);
  if (!m) return null;
  return { start: expr.length - m[1].length, text: m[1] };
}

const parseSegment = (text: string) => Number(text.replace(",", "."));

/** Bellek tuşlarının temel aldığı güncel değer: tam ifade değerlendirilir,
 *  olmazsa sondaki sayı parçası alınır; boş ekranda null. */
function currentValue(state: CalcState): number | null {
  if (!state.expr) return null;
  const v = evaluateExpression(state.expr);
  if (v !== null) return v;
  const seg = trailingSegment(state.expr);
  if (!seg) return null;
  const sv = parseSegment(seg.text);
  return Number.isFinite(sv) ? sv : null;
}

/** Bir tuş basışını saf durum makinesiyle işler. C ve ⌫ geçmişi korur;
 *  başarılı "=" hesabı geçmişe en yeni başta kaydedilir. Bellek tuşları
 *  (MC/MR/M+/M−) ifadeyi yalnız MR'da değiştirir. */
export function pressKey(state: CalcState, key: string): CalcState {
  const { expr, evaluated } = state;

  if (key === "MC") return { ...state, memory: 0 };
  if (key === "M+") {
    const v = currentValue(state);
    if (v === null) return state;
    const memory = state.memory + v;
    return Number.isFinite(memory) ? { ...state, memory } : state;
  }
  if (key === "M−") {
    const v = currentValue(state);
    if (v === null) return state;
    const memory = state.memory - v;
    return Number.isFinite(memory) ? { ...state, memory } : state;
  }
  if (key === "MR") {
    const text = formatResult(state.memory);
    if (evaluated || !expr) return { ...state, expr: text, evaluated: true };
    const seg = trailingSegment(expr);
    if (seg) return { ...state, expr: expr.slice(0, seg.start) + text, evaluated: false };
    const last = expr[expr.length - 1];
    if (isOp(last) || last === "(") return { ...state, expr: expr + text, evaluated: false };
    return { ...state, expr: expr + "×" + text, evaluated: false };
  }

  if (key === "C") return { ...state, expr: "", evaluated: false };
  if (key === "⌫") {
    if (evaluated) return { ...state, expr: "", evaluated: false };
    return { ...state, expr: expr.slice(0, -1), evaluated: false };
  }
  if (key === "=") {
    if (!expr) return state;
    const v = evaluateExpression(expr);
    if (v === null) return { ...state, evaluated: false };
    const result = formatResult(v);
    if (result === expr) return { ...state, evaluated: true };
    return {
      ...state,
      expr: result,
      evaluated: true,
      history: [{ expr, result }, ...state.history].slice(0, MAX_CALC_HISTORY),
    };
  }

  if (key === "%") {
    const seg = trailingSegment(expr);
    if (!seg) return state;
    const v = parseSegment(seg.text);
    if (!Number.isFinite(v)) return state;
    return { ...state, expr: expr.slice(0, seg.start) + formatResult(v / 100) };
  }

  if (key === "±") {
    const seg = trailingSegment(expr);
    if (!seg) return state;
    const before = seg.start > 0 ? expr[seg.start - 1] : "";
    if (before === "−") {
      const beforeMinus = seg.start > 1 ? expr[seg.start - 2] : "";
      if (seg.start === 1 || isOp(beforeMinus) || beforeMinus === "(") {
        return { ...state, expr: expr.slice(0, seg.start - 1) + expr.slice(seg.start) };
      }
    }
    return { ...state, expr: expr.slice(0, seg.start) + "−" + expr.slice(seg.start) };
  }

  if (isDigit(key)) {
    if (evaluated) return { ...state, expr: key, evaluated: false };
    const seg = trailingSegment(expr);
    if (seg && seg.text === "0") {
      return { ...state, expr: expr.slice(0, seg.start) + key + expr.slice(seg.start + 1), evaluated: false };
    }
    return { ...state, expr: expr + key, evaluated: false };
  }

  if (key === ",") {
    if (evaluated) return { ...state, expr: "0,", evaluated: false };
    const seg = trailingSegment(expr);
    if (seg) {
      if (seg.text.includes(",") || seg.text.includes("e") || seg.text.includes("E")) return state;
      return { ...state, expr: expr + ",", evaluated: false };
    }
    return { ...state, expr: expr + "0,", evaluated: false };
  }

  if (isOp(key)) {
    if (evaluated) return { ...state, expr: expr + key, evaluated: false };
    if (!expr) return key === "−" ? { ...state, expr: "−", evaluated: false } : state;
    const last = expr[expr.length - 1];
    if (last === "(") return key === "−" ? { ...state, expr: expr + key, evaluated: false } : state;
    if (isOp(last)) {
      // Ardışık işleç: sonuncusunu değiştir; unary eksi eklemeye izin ver.
      if (key === "−" && last !== "−") return { ...state, expr: expr + key, evaluated: false };
      return { ...state, expr: expr.slice(0, -1) + key, evaluated: false };
    }
    return { ...state, expr: expr + key, evaluated: false };
  }

  return state;
}

/** Geçmiş kaydının sonucunu ekrana geri yükler (sonuç durumda: işleç sürer, rakam tazeler). */
export function applyHistoryEntry(state: CalcState, result: string): CalcState {
  return { ...state, expr: result, evaluated: true };
}

/** Geçmiş şeridini boşaltır; ekran ve durum aynen kalır. */
export function clearCalcHistory(state: CalcState): CalcState {
  return { ...state, history: [] };
}

/** Kalıcı kayıttan gelen geçmişi doğrular: yalnız gerçek hesap kayıtları kalır.
 *  İfade yeniden değerlendirilip sonuçla karşılaştırılır; bozuk/uydurma girdiler atılır. */
export function sanitizeCalcHistory(raw: unknown): CalcHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: CalcHistoryEntry[] = [];
  for (const item of raw) {
    if (out.length >= MAX_CALC_HISTORY) break;
    const e = item as Partial<CalcHistoryEntry> | null;
    if (!e || typeof e.expr !== "string" || typeof e.result !== "string") continue;
    const expr = e.expr.trim();
    const result = e.result.trim();
    if (!expr || !result || expr.length > 200 || result.length > 200 || expr === result) continue;
    const v = evaluateExpression(expr);
    if (v === null || formatResult(v) !== result) continue;
    out.push({ expr, result });
  }
  return out;
}

/** Kalıcı kayıttan gelen bellek değerini doğrular: yalnız sonlu sayı kalır. */
export function sanitizeCalcMemory(raw: unknown): number {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
}
