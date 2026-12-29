import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHORTCUT_GROUPS, allShortcuts } from "../src/os/shortcuts.ts";

describe("SHORTCUT_GROUPS", () => {
  it("üç grup ve dolu içerik taşır", () => {
    assert.equal(SHORTCUT_GROUPS.length, 3);
    for (const g of SHORTCUT_GROUPS) {
      assert.ok(g.titleKey.startsWith("sc."));
      assert.ok(g.items.length > 0, g.titleKey);
    }
  });

  it("her kısayol dizgesi tek kez tanımlanır", () => {
    const keys = allShortcuts().map(s => s.keys);
    assert.equal(new Set(keys).size, keys.length);
  });

  it("her öğe tuş ve etiket anahtarı taşır", () => {
    for (const s of allShortcuts()) {
      assert.ok(s.keys.length > 0);
      assert.ok(s.labelKey.startsWith("sc."));
    }
  });

  it("yardım panelinin kendisinin kısayolu listede var", () => {
    assert.ok(allShortcuts().some(s => s.keys === "Super+/"));
  });
});
