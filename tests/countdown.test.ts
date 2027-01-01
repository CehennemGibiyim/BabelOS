import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampTimerMinutes, formatCountdown, formatElapsed, lapDurations, remainingMs, TIMER_PRESETS } from "../src/os/countdown.ts";

describe("remainingMs", () => {
  it("farkı döndürür, geçmiş hedefte 0'a kıskaçlar", () => {
    assert.equal(remainingMs(10_000, 4_000), 6_000);
    assert.equal(remainingMs(4_000, 10_000), 0);
    assert.equal(remainingMs(5_000, 5_000), 0);
  });
});

describe("clampTimerMinutes", () => {
  it("1–999 aralığına kıskaçlar, kırpar", () => {
    assert.equal(clampTimerMinutes(5), 5);
    assert.equal(clampTimerMinutes(1), 1);
    assert.equal(clampTimerMinutes(0), 1);
    assert.equal(clampTimerMinutes(-3), 1);
    assert.equal(clampTimerMinutes(5000), 999);
    assert.equal(clampTimerMinutes(2.9), 2);
  });

  it("sonlu olmayan değerde 5'e düşer", () => {
    assert.equal(clampTimerMinutes(Number.NaN), 5);
    assert.equal(clampTimerMinutes(Number.POSITIVE_INFINITY), 5);
  });
});

describe("formatCountdown", () => {
  it("SS:dd biçiminde gösterir, saniyeyi yukarı yuvarlar", () => {
    assert.equal(formatCountdown(0), "00:00");
    assert.equal(formatCountdown(1), "00:01");
    assert.equal(formatCountdown(59_000), "00:59");
    assert.equal(formatCountdown(59_001), "01:00");
    assert.equal(formatCountdown(60_000), "01:00");
    assert.equal(formatCountdown(61_000), "01:01");
    assert.equal(formatCountdown(600_000), "10:00");
  });

  it("bir saatten uzunda saat ekler", () => {
    assert.equal(formatCountdown(3_600_000), "1:00:00");
    assert.equal(formatCountdown(3_661_000), "1:01:01");
    assert.equal(formatCountdown(36_000_000), "10:00:00");
  });

  it("negatif süreyi 00:00 gösterir", () => {
    assert.equal(formatCountdown(-5_000), "00:00");
  });
});

describe("formatElapsed", () => {
  it("saniyeyi aşağı yuvarlar", () => {
    assert.equal(formatElapsed(0), "00:00");
    assert.equal(formatElapsed(999), "00:00");
    assert.equal(formatElapsed(1_000), "00:01");
    assert.equal(formatElapsed(59_999), "00:59");
    assert.equal(formatElapsed(60_000), "01:00");
  });

  it("bir saatten uzunda saat ekler, negatifi kıskaçlar", () => {
    assert.equal(formatElapsed(3_661_999), "1:01:01");
    assert.equal(formatElapsed(-1_000), "00:00");
  });
});

describe("lapDurations", () => {
  it("tur sürelerini ardışık farklardan çıkarır", () => {
    assert.deepEqual(lapDurations([]), []);
    assert.deepEqual(lapDurations([5_000]), [5_000]);
    assert.deepEqual(lapDurations([5_000, 12_000, 20_000]), [5_000, 7_000, 8_000]);
  });

  it("eşit/azalan değerleri 0'a kıskaçlar", () => {
    assert.deepEqual(lapDurations([5_000, 5_000]), [5_000, 0]);
    assert.deepEqual(lapDurations([5_000, 3_000]), [5_000, 0]);
  });
});

describe("TIMER_PRESETS", () => {
  it("tek tık hazır süreleri kıskaç aralığında artan listedir", () => {
    assert.deepEqual([...TIMER_PRESETS], [1, 5, 10, 15]);
    for (const m of TIMER_PRESETS) assert.equal(clampTimerMinutes(m), m);
  });
});
