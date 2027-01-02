import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyHistoryEntry, clearCalcHistory, evaluateExpression, formatResult, initialCalcState, MAX_CALC_HISTORY, pressKey, sanitizeCalcHistory, sanitizeCalcMemory, type CalcState } from "../src/os/calculator";

const press = (seq: string, from: CalcState = initialCalcState): CalcState => {
  let s = from;
  for (const k of seq) s = pressKey(s, k === " " ? "" : k);
  return s;
};

test("işlem önceliği ve parantez", () => {
  assert.equal(evaluateExpression("2+3×4"), 14);
  assert.equal(evaluateExpression("(2+3)×4"), 20);
  assert.equal(evaluateExpression("10÷4"), 2.5);
  assert.equal(evaluateExpression("−7+2"), -5);
  assert.equal(evaluateExpression("3×−2"), -6);
});

test("ondalık virgül ve biçimlendirme kayan nokta gürültüsünü temizler", () => {
  assert.equal(evaluateExpression("1,5+2,25"), 3.75);
  assert.equal(formatResult(0.1 + 0.2), "0,3");
  assert.equal(formatResult(1 / 3), "0,333333333333");
  assert.equal(formatResult(-0), "0");
  assert.equal(formatResult(56), "56");
});

test("geçersiz ifadeler ve sıfıra bölme null döner", () => {
  for (const bad of ["", "5+", "×3", "5÷0", "2++", "(2+3", "2a3", "÷"]) {
    assert.equal(evaluateExpression(bad), null, bad);
  }
});

test("tuş dizisi dört işlemi ve eşitlemeyi uygular", () => {
  assert.deepEqual(press("7×8="), { expr: "56", evaluated: true, history: [{ expr: "7×8", result: "56" }], memory: 0 });
  assert.deepEqual(press("12+7="), { expr: "19", evaluated: true, history: [{ expr: "12+7", result: "19" }], memory: 0 });
  assert.deepEqual(press("5÷0="), { expr: "5÷0", evaluated: false, history: [], memory: 0 });
});

test("eşitleme sonrası rakam taze başlar, işleç sonuçtan sürer", () => {
  const afterEq = press("7×8=");
  assert.deepEqual(press("3", afterEq), { expr: "3", evaluated: false, history: [{ expr: "7×8", result: "56" }], memory: 0 });
  assert.deepEqual(press("+2=", afterEq), {
    expr: "58",
    evaluated: true,
    history: [
      { expr: "56+2", result: "58" },
      { expr: "7×8", result: "56" },
    ],
    memory: 0,
  });
});

test("ondalık kuralları: başta 0, ve ikinci virgül yok", () => {
  assert.equal(press(",").expr, "0,");
  assert.equal(press("1,,5").expr, "1,5");
  assert.equal(press("5+,").expr, "5+0,");
});

test("başta tek başına sıfır sonraki rakamla değişir", () => {
  assert.equal(press("007").expr, "7");
  assert.equal(press("5+03").expr, "5+3");
});

test("ardışık işleç sonuncuyla değişir; unary eksi eklenebilir", () => {
  assert.equal(press("5+×").expr, "5×");
  assert.equal(press("5×−3=").expr, "−15");
  assert.equal(press("+").expr, "");
  assert.equal(press("−5").expr, "−5");
});

test("% sondaki sayıyı yüze böler, ± işareti çevirir", () => {
  assert.equal(press("50%").expr, "0,5");
  assert.equal(press("200+10%").expr, "200+0,1");
  assert.equal(press("4±").expr, "−4");
  assert.equal(press("4±±").expr, "4");
  assert.equal(press("5+4±").expr, "5+−4");
  assert.equal(press("5−4±").expr, "5−−4");
});

test("geri al ve temizle", () => {
  assert.equal(press("12⌫").expr, "1");
  assert.deepEqual(press("7×8=⌫"), { expr: "", evaluated: false, history: [{ expr: "7×8", result: "56" }], memory: 0 });
  assert.deepEqual(press("99C"), { expr: "", evaluated: false, history: [], memory: 0 });
});

test("geçmiş en yeni başta birikir; tekrar '=' yinelenen kayıt yazmaz", () => {
  const s = press("7×8==");
  assert.equal(s.history.length, 1);
  const s2 = press("2+3=", s);
  assert.deepEqual(s2.history, [
    { expr: "2+3", result: "5" },
    { expr: "7×8", result: "56" },
  ]);
});

test("geçmiş MAX_CALC_HISTORY ile sınırlıdır", () => {
  let s = initialCalcState;
  for (let i = 1; i <= MAX_CALC_HISTORY + 5; i++) s = press(`${i}+1=`, s);
  assert.equal(s.history.length, MAX_CALC_HISTORY);
  assert.deepEqual(s.history[0], { expr: "25+1", result: "26" });
});

test("geçmiş kaydı sonucu geri yükler; temizleme yalnız geçmişi boşaltır", () => {
  const s = press("7×8=2+3=");
  const restored = applyHistoryEntry(s, "56");
  assert.equal(restored.expr, "56");
  assert.equal(restored.evaluated, true);
  assert.equal(restored.history.length, 2);
  assert.equal(press("×4=", restored).expr, "224");

  const cleared = clearCalcHistory(s);
  assert.deepEqual(cleared.history, []);
  assert.equal(cleared.expr, s.expr);
});

test("sanitizeCalcHistory yalnız doğrulanmış gerçek kayıtları tutar", () => {
  assert.deepEqual(sanitizeCalcHistory(undefined), []);
  assert.deepEqual(sanitizeCalcHistory("bozuk"), []);
  assert.deepEqual(
    sanitizeCalcHistory([
      { expr: "7×8", result: "56" },
      { expr: "7×8", result: "999" },
      { expr: "5÷0", result: "0" },
      { expr: "", result: "1" },
      { expr: "1+1", result: 2 },
      null,
      "metin",
      { expr: " 12+7 ", result: " 19 " },
    ]),
    [
      { expr: "7×8", result: "56" },
      { expr: "12+7", result: "19" },
    ],
  );
});

test("sanitizeCalcHistory üst sınırı uygular", () => {
  const many = Array.from({ length: MAX_CALC_HISTORY + 5 }, (_, i) => ({ expr: `${i}+1`, result: String(i + 1) }));
  const out = sanitizeCalcHistory(many);
  assert.equal(out.length, MAX_CALC_HISTORY);
  assert.deepEqual(out[0], { expr: "0+1", result: "1" });
});

describe("bellek tuşları (MC/MR/M+/M−)", () => {
  const seq = (keys: string[]) => keys.reduce((st, k) => pressKey(st, k), initialCalcState);

  it("M+ güncel değeri belleğe yazar, C belleği silmez, MR geri çağırır", () => {
    const st = seq(["5", "M+", "C", "MR"]);
    assert.equal(st.memory, 5);
    assert.equal(st.expr, "5");
    assert.equal(st.evaluated, true);
  });

  it("M− çıkarır, MC sıfırlar; MR ifade ortasında sondaki sayıyı değiştirir", () => {
    const st = seq(["1", "0", "M+", "C", "3", "M−", "C", "7", "+", "2", "MR"]);
    assert.equal(st.memory, 7);
    assert.equal(st.expr, "7+7");
    assert.equal(pressKey({ ...st, memory: 4 }, "MC").memory, 0);
  });

  it("boş ekranda M+/M− belleği değiştirmez", () => {
    const st = seq(["9", "M+", "C", "M−", "MR"]);
    assert.equal(st.memory, 9);
    assert.equal(st.expr, "9");
  });

  it("sanitizeCalcMemory yalnız sonlu sayıyı kabul eder", () => {
    assert.equal(sanitizeCalcMemory(12.5), 12.5);
    assert.equal(sanitizeCalcMemory("5"), 0);
    assert.equal(sanitizeCalcMemory(Number.NaN), 0);
    assert.equal(sanitizeCalcMemory(Number.POSITIVE_INFINITY), 0);
    assert.equal(sanitizeCalcMemory(undefined), 0);
  });
});
