import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeAdjacents,
  createGame,
  createSeededRng,
  MS_DIFFICULTIES,
  minesLeft,
  neighborsOf,
  reveal,
  toggleFlag,
  type MsCell,
  type MsGame,
} from "../src/os/minesweeper.ts";

/** Mayınları elle yerleştirilmiş küçük tahta kurar. */
function rigged(rows: number, cols: number, mineIndexes: number[]): MsGame {
  const cells: MsCell[] = Array.from({ length: rows * cols }, (_, i) => ({
    mine: mineIndexes.includes(i),
    revealed: false,
    flagged: false,
    adjacent: 0,
  }));
  return {
    rows,
    cols,
    mines: mineIndexes.length,
    cells: computeAdjacents(cells, rows, cols),
    status: "playing",
    revealedCount: 0,
    placed: true,
  };
}

describe("createGame + ilk tıklama güvenliği", () => {
  it("başlangıçta mayınsız hazır tahta; ilk açılış güvenli bölgeyle yerleştirir", () => {
    const { rows, cols, mines } = MS_DIFFICULTIES.beginner;
    const g = createGame(rows, cols, mines);
    assert.equal(g.cells.length, rows * cols);
    assert.equal(g.status, "ready");
    assert.ok(g.cells.every((c) => !c.mine));

    const rng = createSeededRng(42);
    const after = reveal(g, 40, rng);
    assert.equal(after.placed, true);
    assert.equal(after.cells.filter((c) => c.mine).length, mines);
    assert.equal(after.cells[40].mine, false);
    for (const j of neighborsOf(40, rows, cols)) assert.equal(after.cells[j].mine, false);
    assert.ok(after.revealedCount >= 1);
    assert.equal(after.status, "playing");
  });

  it("aynı tohum aynı tahtayı üretir", () => {
    const a = reveal(createGame(9, 9, 10), 12, createSeededRng(7));
    const b = reveal(createGame(9, 9, 10), 12, createSeededRng(7));
    assert.deepEqual(a.cells, b.cells);
  });
});

describe("reveal", () => {
  it("sıfır komşulu kareler sel gibi açılır", () => {
    // 4×4, köşede tek mayın: uzak köşeden açılış neredeyse her yeri açar.
    const g = rigged(4, 4, [0]);
    const after = reveal(g, 15);
    assert.ok(after.revealedCount >= 10);
    assert.equal(after.cells[0].revealed, false);
  });

  it("mayın açmak oyunu kaybettirir ve tüm mayınları gösterir", () => {
    const g = rigged(3, 3, [4]);
    const after = reveal(g, 4);
    assert.equal(after.status, "lost");
    assert.equal(after.cells[4].revealed, true);
  });

  it("tüm güvenli kareler açılınca oyun kazanılır, mayınlar işaretlenir", () => {
    let g = rigged(2, 2, [3]);
    g = reveal(reveal(reveal(g, 0), 1), 2);
    assert.equal(g.status, "won");
    assert.equal(g.cells[3].flagged, true);
    assert.equal(minesLeft(g), 0);
  });

  it("işaretli ya da açılmış kare yeniden açılamaz; bitmiş oyuna dokunulmaz", () => {
    let g = rigged(3, 3, [4]);
    g = toggleFlag(g, 0);
    assert.equal(reveal(g, 0).revealedCount, 0);
    const opened = reveal(g, 8);
    assert.equal(reveal(opened, 8).revealedCount, opened.revealedCount);
    const lost = reveal(g, 4);
    assert.deepEqual(reveal(lost, 0), lost);
    assert.deepEqual(toggleFlag(lost, 1), lost);
  });
});

describe("toggleFlag + neighborsOf", () => {
  it("bayrak açılıp kapatılabilir, açılmış kare işaretlenemez", () => {
    let g = rigged(3, 3, [4]);
    g = toggleFlag(g, 2);
    assert.equal(g.cells[2].flagged, true);
    assert.equal(minesLeft(g), 0);
    g = toggleFlag(g, 2);
    assert.equal(g.cells[2].flagged, false);
    const opened = reveal(g, 0);
    assert.equal(toggleFlag(opened, 0).cells[0].flagged, false);
  });

  it("komşular kenarlarda kırpılır", () => {
    assert.equal(neighborsOf(0, 9, 9).length, 3);
    assert.equal(neighborsOf(40, 9, 9).length, 8);
    assert.equal(neighborsOf(8, 9, 9).length, 3);
  });
});
