import { test } from "node:test";
import assert from "node:assert/strict";
import { compareSemver } from "../src/os/update";

test("compareSemver: sürüm sıralaması", () => {
  assert.equal(compareSemver("0.12.0", "0.11.0"), 1);
  assert.equal(compareSemver("0.11.0", "0.11.0"), 0);
  assert.equal(compareSemver("0.10.9", "0.11.0"), -1);
  assert.equal(compareSemver("1.0.0", "0.99.99"), 1);
  // büyük sürüm atlama
  assert.equal(compareSemver("1.0.0", "0.11.0"), 1);
  assert.equal(compareSemver("0.11.0", "1.0.0"), -1);
});

test("compareSemver: v öneki ve eksik parçalar tolere edilir", () => {
  assert.equal(compareSemver("v0.12.0", "0.11.0"), 1);
  assert.equal(compareSemver("0.12", "0.11.0"), 1);
  assert.equal(compareSemver("0.11.0", "0.11"), 0);
  assert.equal(compareSemver("0.11.0.1", "0.11.0"), 1);
  // sayısal olmayan parça 0 sayılır
  assert.equal(compareSemver("0.11.0-rc1", "0.11.0"), 0);
});

test("compareSemver: aynı ana sürümde patch sırası", () => {
  const versions = ["0.11.0", "0.12.0", "0.11.1", "0.9.0"];
  const sorted = [...versions].sort((a, b) => compareSemver(a, b));
  assert.deepEqual(sorted, ["0.9.0", "0.11.0", "0.11.1", "0.12.0"]);
});
