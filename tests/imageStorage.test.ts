import test from "node:test";
import assert from "node:assert/strict";
import { localArt } from "../src/os/ai";
import { localSvgForDisk } from "../src/os/imageStorage";

const provider = "nucleus-art (yerel, deterministik)";
test("only local SVG data is decoded for virtual-disk storage", () => {
  const svg = localSvgForDisk(localArt("deneme"), provider);
  assert.match(svg!, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg!, /deneme/);
  assert.equal(localSvgForDisk("https://example.invalid/picture.png", provider), null);
  assert.equal(localSvgForDisk(localArt("deneme"), "puter.ai.txt2img"), null);
  assert.equal(localSvgForDisk("data:image/svg+xml;utf8,%ZZ", provider), null);
  assert.equal(localSvgForDisk("data:image/svg+xml;utf8,not-svg", provider), null);
});
