import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PERF_HISTORY_MAX,
  perfSeriesPath,
  perfStats,
  pushPerfSample,
  type PerfSample,
} from "../src/os/perfHistory.ts";

const sample = (at: number, cpu: number | null, mem: number | null): PerfSample => ({ at, cpu, mem });

describe("pushPerfSample", () => {
  it("sırayı korur, üst sınıra taşınca en eskiyi düşürür, girdiyi değiştirmez", () => {
    const first = [sample(1, 10, 20)];
    const grown = pushPerfSample(pushPerfSample(first, sample(2, 30, 40)), sample(3, 50, 60), 2);
    assert.deepEqual(grown.map(s => s.at), [2, 3]);
    assert.deepEqual(first.map(s => s.at), [1], "girdi dizisi değişmemeli");
    assert.equal(PERF_HISTORY_MAX, 60);
  });

  it("yüzdeleri 0–100 arasına kenetler, sonlu olmayanı null yapar", () => {
    const out = pushPerfSample([], sample(1, 140, Number.NaN));
    assert.equal(out[0].cpu, 100);
    assert.equal(out[0].mem, null);
    const neg = pushPerfSample([], sample(2, -3, 55));
    assert.equal(neg[0].cpu, 0);
    assert.equal(neg[0].mem, 55);
  });
});

describe("perfStats", () => {
  it("boş geçmişte tüm alanlar null", () => {
    assert.deepEqual(perfStats([]), { cpuNow: null, memNow: null, cpuAvg: null, cpuMax: null, memAvg: null, memMax: null });
  });

  it("son değer, ortalama ve en yükseği yalnız dolu değerlerden hesaplar", () => {
    const stats = perfStats([
      sample(1, 10, 40),
      sample(2, null, 60),
      sample(3, 30, null),
      sample(4, 20, 80),
    ]);
    assert.equal(stats.cpuNow, 20);
    assert.equal(stats.memNow, 80);
    assert.equal(stats.cpuAvg, 20);
    assert.equal(stats.cpuMax, 30);
    assert.equal(stats.memAvg, 60);
    assert.equal(stats.memMax, 80);
  });
});

describe("perfSeriesPath", () => {
  it("iki noktadan az geçerli değerde boş yol döner", () => {
    assert.deepEqual(perfSeriesPath([], "cpu", 600, 150), { line: "", area: "" });
    assert.deepEqual(perfSeriesPath([sample(1, 10, null)], "cpu", 600, 150), { line: "", area: "" });
    assert.deepEqual(perfSeriesPath([sample(1, null, 10), sample(2, null, 20)], "cpu", 600, 150), { line: "", area: "" });
  });

  it("çizgi ve alan yolunu üretir: x eşit aralıklı, y ters (100 tepede)", () => {
    const { line, area } = perfSeriesPath([sample(1, 0, null), sample(2, 100, null), sample(3, 50, null)], "cpu", 600, 150);
    assert.equal(line, "M0.0,150.0 L300.0,0.0 L600.0,75.0");
    assert.equal(area, `${line} L600.0,150 L0.0,150 Z`);
  });

  it("null ara değerler atlanır, iki seri birbirinden bağımsız çizilir", () => {
    const samples = [sample(1, 10, 90), sample(2, null, 80), sample(3, 30, null)];
    const cpu = perfSeriesPath(samples, "cpu", 600, 150);
    assert.equal(cpu.line, "M0.0,135.0 L600.0,105.0");
    const mem = perfSeriesPath(samples, "mem", 600, 150);
    assert.equal(mem.line, "M0.0,15.0 L300.0,30.0");
  });
});
