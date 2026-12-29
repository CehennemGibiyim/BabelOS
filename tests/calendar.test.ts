import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addDays,
  addMonths,
  addYearsClamped,
  calendarNavTarget,
  isSameDay,
  monthGrid,
  weekRange,
  weekStartForLocale,
} from "../src/os/calendar.ts";

const days = (grid: ReturnType<typeof monthGrid>) => grid.flat().map((c) => c?.d ?? null);

describe("monthGrid", () => {
  it("Aralık 2026, Pazartesi başlangıç: 1 Aralık Salı -> tek boş hücre", () => {
    const grid = monthGrid(2026, 11, 1);
    assert.equal(grid.length, 5);
    assert.ok(grid.every((w) => w.length === 7));
    assert.deepEqual(days(grid).slice(0, 7), [null, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(days(grid).slice(-7), [28, 29, 30, 31, null, null, null]);
  });

  it("Aralık 2026, Pazar başlangıç: iki boş hücre", () => {
    const grid = monthGrid(2026, 11, 0);
    assert.deepEqual(days(grid).slice(0, 7), [null, null, 1, 2, 3, 4, 5]);
    assert.equal(grid.flat().filter(Boolean).length, 31);
  });

  it("Şubat 2024 artık yıl 29 gün; Şubat 2026 28 gün", () => {
    assert.equal(monthGrid(2024, 1, 1).flat().filter(Boolean).length, 29);
    assert.equal(monthGrid(2026, 1, 0).flat().filter(Boolean).length, 28);
    // 1 Şub 2026 Pazar: Pazar başlangıçta ilk hücre 1 olur.
    assert.equal(days(monthGrid(2026, 1, 0))[0], 1);
    // Pazartesi başlangıçta 6 boş hücreyle başlar.
    assert.deepEqual(days(monthGrid(2026, 1, 1)).slice(0, 7), [null, null, null, null, null, null, 1]);
  });

  it("her ayın günleri tam ve sıralı", () => {
    for (let m = 0; m < 12; m++) {
      const expected = new Date(2026, m + 1, 0).getDate();
      const got = days(monthGrid(2026, m, 1)).filter((d) => d !== null);
      assert.deepEqual(got, Array.from({ length: expected }, (_, i) => i + 1), `ay ${m}`);
    }
  });
});

describe("addMonths", () => {
  it("yıl taşmalarını yönetir", () => {
    assert.deepEqual(addMonths(2026, 11, 1), { year: 2027, month: 0 });
    assert.deepEqual(addMonths(2026, 0, -1), { year: 2025, month: 11 });
    assert.deepEqual(addMonths(2026, 5, -13), { year: 2025, month: 4 });
    assert.deepEqual(addMonths(2026, 5, 0), { year: 2026, month: 5 });
    assert.deepEqual(addMonths(2026, 5, 25), { year: 2028, month: 6 });
  });
});

describe("weekStartForLocale", () => {
  it("bilinen dillerde doğru haftabaşını verir", () => {
    assert.equal(weekStartForLocale("tr"), 1); // Pazartesi
    assert.equal(weekStartForLocale("de"), 1); // Pazartesi
    assert.equal(weekStartForLocale("en-US"), 0); // Pazar
    assert.equal(weekStartForLocale("ar"), 6); // Cumartesi
  });

  it("bilinmeyen/bozuk dilde Pazartesi'ye düşer", () => {
    assert.equal(weekStartForLocale("xx"), 1);
    assert.equal(weekStartForLocale(""), 1);
  });
});

describe("addDays", () => {
  it("ay ve yıl sınırlarını aşar", () => {
    assert.deepEqual(addDays({ y: 2026, m: 0, d: 31 }, 1), { y: 2026, m: 1, d: 1 });
    assert.deepEqual(addDays({ y: 2026, m: 0, d: 1 }, -1), { y: 2025, m: 11, d: 31 });
    assert.deepEqual(addDays({ y: 2026, m: 5, d: 15 }, 7), { y: 2026, m: 5, d: 22 });
  });
});

describe("weekRange", () => {
  it("7 gün döner ve haftabaşıyla başlar", () => {
    // 15 Ocak 2026 Perşembe; Pazartesi başlangıçlı hafta 12 Ocak'ta başlar.
    const r = weekRange({ y: 2026, m: 0, d: 15 }, 1);
    assert.equal(r.length, 7);
    assert.deepEqual(r[0], { y: 2026, m: 0, d: 12 });
    assert.deepEqual(r[6], { y: 2026, m: 0, d: 18 });
  });

  it("ay sınırını aşan haftada komşu aydan günler içerir", () => {
    // 1 Şubat 2026 Pazar; Pazartesi başlangıçlı hafta 26 Ocak'ta başlar.
    const r = weekRange({ y: 2026, m: 1, d: 1 }, 1);
    assert.deepEqual(r[0], { y: 2026, m: 0, d: 26 });
    assert.deepEqual(r[6], { y: 2026, m: 1, d: 1 });
  });

  it("yıl sınırını aşar", () => {
    const r = weekRange({ y: 2026, m: 0, d: 1 }, 1);
    assert.deepEqual(r[0], { y: 2025, m: 11, d: 29 });
    assert.deepEqual(r[6], { y: 2026, m: 0, d: 4 });
  });

  it("Pazar başlangıçlı haftayı destekler", () => {
    // 15 Ocak 2026 Perşembe; Pazar başlangıcı 11 Ocak.
    const r = weekRange({ y: 2026, m: 0, d: 15 }, 0);
    assert.deepEqual(r[0], { y: 2026, m: 0, d: 11 });
    assert.deepEqual(r[6], { y: 2026, m: 0, d: 17 });
  });
});

describe("addYearsClamped", () => {
  it("yılı kaydırır, ay ve günü korur", () => {
    assert.deepEqual(addYearsClamped({ y: 2026, m: 5, d: 15 }, 1), { y: 2027, m: 5, d: 15 });
    assert.deepEqual(addYearsClamped({ y: 2026, m: 11, d: 31 }, -1), { y: 2025, m: 11, d: 31 });
  });

  it("29 Şubat'ı artık olmayan yılda 28 Şubat'a kıskaçlar", () => {
    assert.deepEqual(addYearsClamped({ y: 2024, m: 1, d: 29 }, 1), { y: 2025, m: 1, d: 28 });
    assert.deepEqual(addYearsClamped({ y: 2024, m: 1, d: 29 }, 4), { y: 2028, m: 1, d: 29 });
  });
});

describe("calendarNavTarget", () => {
  const cell = { y: 2026, m: 0, d: 15 }; // 15 Ocak 2026 Perşembe

  it("ok tuşları gün ve hafta gezdirir", () => {
    assert.deepEqual(calendarNavTarget(cell, "ArrowRight", 1), { y: 2026, m: 0, d: 16 });
    assert.deepEqual(calendarNavTarget(cell, "ArrowLeft", 1), { y: 2026, m: 0, d: 14 });
    assert.deepEqual(calendarNavTarget(cell, "ArrowDown", 1), { y: 2026, m: 0, d: 22 });
    assert.deepEqual(calendarNavTarget(cell, "ArrowUp", 1), { y: 2026, m: 0, d: 8 });
  });

  it("Home/End hafta başı ve sonuna gider", () => {
    assert.deepEqual(calendarNavTarget(cell, "Home", 1), { y: 2026, m: 0, d: 12 });
    assert.deepEqual(calendarNavTarget(cell, "End", 1), { y: 2026, m: 0, d: 18 });
    assert.deepEqual(calendarNavTarget(cell, "Home", 0), { y: 2026, m: 0, d: 11 });
    assert.deepEqual(calendarNavTarget(cell, "End", 0), { y: 2026, m: 0, d: 17 });
  });

  it("PageUp/PageDown ayı kaydırır, kısa ayda son güne kıskaçlanır", () => {
    assert.deepEqual(calendarNavTarget(cell, "PageDown", 1), { y: 2026, m: 1, d: 15 });
    assert.deepEqual(calendarNavTarget(cell, "PageUp", 1), { y: 2025, m: 11, d: 15 });
    assert.deepEqual(calendarNavTarget({ y: 2026, m: 0, d: 31 }, "PageDown", 1), { y: 2026, m: 1, d: 28 });
    assert.deepEqual(calendarNavTarget({ y: 2026, m: 2, d: 31 }, "PageUp", 1), { y: 2026, m: 1, d: 28 });
  });

  it("tanınmayan tuş null döner", () => {
    assert.equal(calendarNavTarget(cell, "Enter", 1), null);
    assert.equal(calendarNavTarget(cell, "a", 1), null);
    assert.equal(calendarNavTarget(cell, "", 1), null);
  });
});

describe("isSameDay", () => {
  it("aynı gün eşleşir, ertesi gün eşleşmez", () => {
    const cell = { y: 2026, m: 11, d: 26 };
    assert.equal(isSameDay(cell, new Date(2026, 11, 26, 23, 59)), true);
    assert.equal(isSameDay(cell, new Date(2026, 11, 27)), false);
    assert.equal(isSameDay(cell, new Date(2025, 11, 26)), false);
  });
});
