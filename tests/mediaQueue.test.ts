import test from "node:test";
import assert from "node:assert/strict";
import { queueStep } from "../src/os/mediaQueue";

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
