import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatMinutesToTime, isQuietNow, isWithinQuietHours, parseTimeToMinutes } from "../src/os/quietHours.ts";

const at = (h: number, min = 0) => new Date(2026, 0, 15, h, min);

describe("parseTimeToMinutes", () => {
  it("HH:MM dizgisini dakikaya çevirir", () => {
    assert.equal(parseTimeToMinutes("22:30"), 1350);
    assert.equal(parseTimeToMinutes("7:05"), 425);
    assert.equal(parseTimeToMinutes("00:00"), 0);
  });

  it("geçersiz dizgilerde null döner", () => {
    assert.equal(parseTimeToMinutes("24:00"), null);
    assert.equal(parseTimeToMinutes("12:60"), null);
    assert.equal(parseTimeToMinutes("abc"), null);
    assert.equal(parseTimeToMinutes(""), null);
  });
});

describe("formatMinutesToTime", () => {
  it("dakikayı HH:MM yapar ve sarar", () => {
    assert.equal(formatMinutesToTime(1350), "22:30");
    assert.equal(formatMinutesToTime(0), "00:00");
    assert.equal(formatMinutesToTime(1440), "00:00");
    assert.equal(formatMinutesToTime(-30), "23:30");
  });

  it("parse ile tersine işler", () => {
    assert.equal(parseTimeToMinutes(formatMinutesToTime(754)), 754);
  });
});

describe("isWithinQuietHours", () => {
  it("gün içi aralıkta başlangıç dahil bitiş hariçtir", () => {
    assert.equal(isWithinQuietHours(9 * 60, 17 * 60, at(9)), true);
    assert.equal(isWithinQuietHours(9 * 60, 17 * 60, at(16, 59)), true);
    assert.equal(isWithinQuietHours(9 * 60, 17 * 60, at(17)), false);
    assert.equal(isWithinQuietHours(9 * 60, 17 * 60, at(8, 59)), false);
  });

  it("gece yarısını aşan aralık çalışır", () => {
    const s = 22 * 60, e = 7 * 60;
    assert.equal(isWithinQuietHours(s, e, at(22)), true);
    assert.equal(isWithinQuietHours(s, e, at(23, 59)), true);
    assert.equal(isWithinQuietHours(s, e, at(0)), true);
    assert.equal(isWithinQuietHours(s, e, at(6, 59)), true);
    assert.equal(isWithinQuietHours(s, e, at(7)), false);
    assert.equal(isWithinQuietHours(s, e, at(12)), false);
  });

  it("başlangıç bitişe eşitse aralık kapalıdır", () => {
    assert.equal(isWithinQuietHours(600, 600, at(10)), false);
    assert.equal(isWithinQuietHours(600, 600, at(0)), false);
  });
});

describe("isQuietNow", () => {
  it("manuel bayrak her zaman sessizdir", () => {
    assert.equal(isQuietNow({ quietNotifications: true }, at(12)), true);
  });

  it("sessiz saatler kapalıyken aralık dışıdır", () => {
    assert.equal(isQuietNow({ quietHoursEnabled: false, quietStartMin: 0, quietEndMin: 1439 }, at(12)), false);
    assert.equal(isQuietNow({}, at(23)), false);
  });

  it("etkin aralıkta sessiz, dışında değildir", () => {
    const s = { quietHoursEnabled: true, quietStartMin: 22 * 60, quietEndMin: 7 * 60 };
    assert.equal(isQuietNow(s, at(23)), true);
    assert.equal(isQuietNow(s, at(12)), false);
  });

  it("varsayılan aralık 22:00–07:00'dır", () => {
    assert.equal(isQuietNow({ quietHoursEnabled: true }, at(23)), true);
    assert.equal(isQuietNow({ quietHoursEnabled: true }, at(3)), true);
    assert.equal(isQuietNow({ quietHoursEnabled: true }, at(12)), false);
  });

  it("manuel bayrak aralığı ezer (kapalı aralıkta bile sessiz)", () => {
    const s = { quietNotifications: true, quietHoursEnabled: true, quietStartMin: 600, quietEndMin: 600 };
    assert.equal(isQuietNow(s, at(12)), true);
  });
});
