import assert from "node:assert/strict";
import test from "node:test";
import { filterSettingsSearch, foldSettingsQuery, settingsTextMatches } from "../src/os/settingsSearch";

test("foldSettingsQuery: Türkçe harfler ve aksanlar sadeleşir", () => {
  assert.equal(foldSettingsQuery("Vurgu Rengi"), "vurgu rengi");
  assert.equal(foldSettingsQuery("Yapay Zekâ"), "yapay zeka");
  assert.equal(foldSettingsQuery("IŞIK"), "isik");
  assert.equal(foldSettingsQuery("Güncelleştirme"), "guncellestirme");
  assert.equal(foldSettingsQuery("  Çok   Boşluk  "), "cok bosluk");
});

test("settingsTextMatches: boş sorgu her şeyi, sözcükler sırayla her yerde eşleştirir", () => {
  assert.equal(settingsTextMatches("Tema", ""), true);
  assert.equal(settingsTextMatches("Tema", "tema"), true);
  assert.equal(settingsTextMatches("Vurgu rengi", "RENGİ"), true);
  assert.equal(settingsTextMatches("Ana bilgisayar paketleri", "ana bilgisayar"), true);
  assert.equal(settingsTextMatches("Ana bilgisayar paketleri", "bilgisayar ana"), true);
  assert.equal(settingsTextMatches("Tema", "vurgu"), false);
});

const ENTRIES = [
  { id: "theme", label: "Tema", keywords: "karanlık dark açık light" },
  { id: "accent", label: "Vurgu rengi", keywords: "renk accent color" },
  { id: "ai", label: "Yapay zekâ sağlayıcısı", keywords: "provider ollama" },
  { id: "host", label: "Ana bilgisayar paketleri", keywords: "timer sıklık frequency" },
];

test("filterSettingsSearch: aksansız sorgu etiket ve anahtar sözcüğü bulur", () => {
  assert.deepEqual(filterSettingsSearch(ENTRIES, "zeka").map((e) => e.id), ["ai"]);
  assert.deepEqual(filterSettingsSearch(ENTRIES, "dark").map((e) => e.id), ["theme"]);
  assert.deepEqual(filterSettingsSearch(ENTRIES, "ANA BİLGİSAYAR").map((e) => e.id), ["host"]);
  assert.deepEqual(filterSettingsSearch(ENTRIES, "yokboyle"), []);
});

test("filterSettingsSearch: boş sorgu sonuç döndürmez, limit uygulanır", () => {
  assert.deepEqual(filterSettingsSearch(ENTRIES, "   "), []);
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, label: `Renk ${i}` }));
  assert.equal(filterSettingsSearch(many, "renk").length, 8);
  assert.equal(filterSettingsSearch(many, "renk", 3).length, 3);
});
