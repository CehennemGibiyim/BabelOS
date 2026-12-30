import test from "node:test";
import assert from "node:assert/strict";
import { evaluateExpression, formatResult, initialCalcState, pressKey, type CalcState } from "../src/os/calculator";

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
  assert.deepEqual(press("7×8="), { expr: "56", evaluated: true });
  assert.deepEqual(press("12+7="), { expr: "19", evaluated: true });
  assert.deepEqual(press("5÷0="), { expr: "5÷0", evaluated: false });
});

test("eşitleme sonrası rakam taze başlar, işleç sonuçtan sürer", () => {
  const afterEq = press("7×8=");
  assert.deepEqual(press("3", afterEq), { expr: "3", evaluated: false });
  assert.deepEqual(press("+2=", afterEq), { expr: "58", evaluated: true });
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
  assert.deepEqual(press("7×8=⌫"), { expr: "", evaluated: false });
  assert.deepEqual(press("99C"), { expr: "", evaluated: false });
});
