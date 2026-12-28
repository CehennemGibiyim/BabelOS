import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_WORLD_CITY_IDS, WORLD_CITIES, cityDateString, dayOffsetBetween, formatCityTime, resolveWorldCities } from "../src/os/worldClock.ts";

describe("WORLD_CITIES", () => {
  it("benzersiz kimlikler ve geçerli dilim adları taşır", () => {
    const ids = WORLD_CITIES.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const c of WORLD_CITIES) {
      assert.doesNotThrow(() => new Intl.DateTimeFormat("tr", { timeZone: c.tz }), c.tz);
    }
  });
});

describe("resolveWorldCities", () => {
  it("tanımsız girdide varsayılan sekiz şehri döner", () => {
    assert.deepEqual(resolveWorldCities(undefined).map(c => c.id), DEFAULT_WORLD_CITY_IDS);
  });

  it("kanonik sıraya dizer, bilinmeyen ve yinelenenleri eler", () => {
    const got = resolveWorldCities(["tokyo", "istanbul", "tokyo", "atlantis"]).map(c => c.id);
    assert.deepEqual(got, ["istanbul", "tokyo"]);
  });

  it("boş seçim boş liste döner", () => {
    assert.deepEqual(resolveWorldCities([]), []);
  });
});

describe("formatCityTime", () => {
  it("saat:dakika biçimi üretir", () => {
    const s = formatCityTime("Europe/Istanbul", new Date("2026-01-15T12:30:00Z"), "tr");
    assert.match(s, /\d{1,2}[:.]\d{2}/);
  });

  it("dilime göre farklı saat gösterir", () => {
    const d = new Date("2026-01-15T12:00:00Z");
    const ist = formatCityTime("Europe/Istanbul", d, "en-GB");
    const tok = formatCityTime("Asia/Tokyo", d, "en-GB");
    assert.notEqual(ist, tok);
  });
});

describe("cityDateString", () => {
  it("YYYY-MM-DD döndürür", () => {
    assert.match(cityDateString("Europe/Istanbul", new Date("2026-01-15T12:00:00Z")), /^\d{4}-\d{2}-\d{2}$/);
  });

  it("gece yarısını geçen dilimde tarihi kaydırır", () => {
    // 20:00Z → Tokyo ertesi gün 05:00.
    assert.equal(cityDateString("Asia/Tokyo", new Date("2026-01-15T20:00:00Z")), "2026-01-16");
    assert.equal(cityDateString("Europe/Istanbul", new Date("2026-01-15T20:00:00Z")), "2026-01-15");
  });
});

describe("dayOffsetBetween", () => {
  it("aynı dilimde fark sıfırdır", () => {
    assert.equal(dayOffsetBetween("Europe/Istanbul", "Europe/Istanbul", new Date("2026-01-15T20:00:00Z")), 0);
  });

  it("ileri dilimde yarın olur", () => {
    // 20:00Z: İstanbul 15'i 23:00, Tokyo 16'sı 05:00.
    assert.equal(dayOffsetBetween("Europe/Istanbul", "Asia/Tokyo", new Date("2026-01-15T20:00:00Z")), 1);
  });

  it("geri dilimde dün olur", () => {
    // 02:00Z: İstanbul 15'i 05:00, New York 14'ü 21:00.
    assert.equal(dayOffsetBetween("Europe/Istanbul", "America/New_York", new Date("2026-01-15T02:00:00Z")), -1);
  });

  it("gün ortasında fark sıfırdır", () => {
    assert.equal(dayOffsetBetween("Europe/Istanbul", "America/New_York", new Date("2026-01-15T12:00:00Z")), 0);
  });
});
