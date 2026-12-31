import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { convertTemp, formatTemp, hourLabel, nextHours, tempFraction } from "../src/os/weatherHourly.ts";

const pad2 = (n: number) => String(n).padStart(2, "0");
const series = (start: Date, count: number) => {
  const times: string[] = [];
  const temps: number[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate(), start.getHours() + i);
    times.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:00`);
    temps.push(10 + i);
  }
  return { times, temps };
};

describe("nextHours", () => {
  it("verilen saatten (dahil) itibaren seçer, gün sınırını aşar", () => {
    const { times, temps } = series(new Date(2026, 11, 30, 22), 6);
    const out = nextHours(times, temps, new Date(2026, 11, 30, 23, 45));
    assert.deepEqual(out.map((h) => h.hour), [23, 0, 1, 2, 3]);
    assert.deepEqual(out.map((h) => h.temp), [11, 12, 13, 14, 15]);
  });

  it("count ile sınırlar", () => {
    const { times, temps } = series(new Date(2026, 11, 30, 0), 48);
    assert.equal(nextHours(times, temps, new Date(2026, 11, 30, 5)).length, 24);
    assert.equal(nextHours(times, temps, new Date(2026, 11, 30, 5), 3).length, 3);
  });

  it("sayısal olmayan sıcaklıkları atlar, dizi boyu farkını tolere eder", () => {
    const times = ["2026-12-30T10:00", "2026-12-30T11:00", "2026-12-30T12:00"];
    assert.deepEqual(nextHours(times, ["12", "x"], new Date(2026, 11, 30, 10)).map((h) => h.temp), [12]);
    assert.deepEqual(nextHours([], [], new Date()), []);
  });
});

describe("tempFraction", () => {
  it("aralığa orantılar ve kıskaçlar", () => {
    assert.equal(tempFraction(10, 10, 20), 0);
    assert.equal(tempFraction(20, 10, 20), 1);
    assert.equal(tempFraction(15, 10, 20), 0.5);
    assert.equal(tempFraction(99, 10, 20), 1);
    assert.equal(tempFraction(-5, 10, 20), 0);
  });

  it("aralık yoksa 0,5 döner", () => {
    assert.equal(tempFraction(10, 10, 10), 0.5);
    assert.equal(tempFraction(10, 20, 10), 0.5);
  });
});

describe("hourLabel", () => {
  it("SS:00 biçiminde gösterir", () => {
    assert.equal(hourLabel(0), "00:00");
    assert.equal(hourLabel(9), "09:00");
    assert.equal(hourLabel(23), "23:00");
  });
});

describe("convertTemp / formatTemp", () => {
  it("Celsius kimliktir, Fahrenheit bilinen noktaları verir", () => {
    assert.equal(convertTemp(21.5, "C"), 21.5);
    assert.equal(convertTemp(0, "F"), 32);
    assert.equal(convertTemp(100, "F"), 212);
    assert.equal(convertTemp(-40, "F"), -40);
  });

  it("ekran biçimi yuvarlar ve derece işareti ekler", () => {
    assert.equal(formatTemp(23.4, "C"), "23°");
    assert.equal(formatTemp(23.4, "F"), "74°");
    assert.equal(formatTemp(0, "F"), "32°");
    assert.equal(formatTemp(-0.4, "C"), "0°");
  });
});
