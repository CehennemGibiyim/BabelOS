import test from "node:test";
import assert from "node:assert/strict";
import { queueShuffle, queueStep } from "../src/os/mediaQueue";

const q = ["/a.wav", "/b.mp4", "/c.wav"];

test("boş kuyruk her yönde null döner", () => {
  assert.equal(queueStep([], "/a.wav", 1), null);
  assert.equal(queueStep([], null, -1), null);
});

test("tek öğeli kuyrukta aynı öğe döner", () => {
  assert.equal(queueStep(["/a.wav"], "/a.wav", 1), "/a.wav");
  assert.equal(queueStep(["/a.wav"], "/a.wav", -1), "/a.wav");
});

test("ileri ve geri birer adım ilerler", () => {
  assert.equal(queueStep(q, "/a.wav", 1), "/b.mp4");
  assert.equal(queueStep(q, "/b.mp4", 1), "/c.wav");
  assert.equal(queueStep(q, "/c.wav", -1), "/b.mp4");
  assert.equal(queueStep(q, "/b.mp4", -1), "/a.wav");
});

test("uçlarda başa/sona sarar", () => {
  assert.equal(queueStep(q, "/c.wav", 1), "/a.wav");
  assert.equal(queueStep(q, "/a.wav", -1), "/c.wav");
});

test("seçim yoksa ya da kuyrukta değilse ileri ilk, geri son öğeyi verir", () => {
  assert.equal(queueStep(q, null, 1), "/a.wav");
  assert.equal(queueStep(q, null, -1), "/c.wav");
  assert.equal(queueStep(q, "/kaldırılan.wav", 1), "/a.wav");
  assert.equal(queueStep(q, "/kaldırılan.wav", -1), "/c.wav");
});

test("karıştırma boş kuyrukta null, tek öğede aynı öğeyi döner", () => {
  assert.equal(queueShuffle([], "/a.wav"), null);
  assert.equal(queueShuffle(["/a.wav"], "/a.wav"), "/a.wav");
});

test("karıştırma güncel öğeyi seçmez (aynı indeks bir sonrakine kayar)", () => {
  // rng hep 0 → ilk öğe seçilir; güncel /a.wav ise /b.mp4'e kayar.
  assert.equal(queueShuffle(q, "/a.wav", () => 0), "/b.mp4");
  assert.equal(queueShuffle(q, "/b.mp4", () => 0), "/a.wav");
  // rng üst sınıra yakın → son öğe; güncel son öğeyse başa sarar.
  assert.equal(queueShuffle(q, "/c.wav", () => 0.999), "/a.wav");
});

test("karıştırma güncel öğe yokken kuyruktaki bir öğeyi döner", () => {
  const picked = queueShuffle(q, null, () => 0.5);
  assert.equal(picked, "/b.mp4");
  assert.ok(q.includes(queueShuffle(q, "/kaldırılan.wav") as string));
});
