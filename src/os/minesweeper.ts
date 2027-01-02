/** Mayın Tarlası — saf oyun mantığı: mayınlar ilk açılışta (tıklanan kare
 *  ve komşuları güvenli kalacak şekilde) yerleştirilir, sıfır komşulu
 *  kareler sel gibi açılır. Bileşen yalnız durumu basar. */

export interface MsCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

export type MsStatus = "ready" | "playing" | "won" | "lost";

export interface MsGame {
  rows: number;
  cols: number;
  mines: number;
  cells: MsCell[];
  status: MsStatus;
  revealedCount: number;
  placed: boolean;
}

export const MS_DIFFICULTIES = {
  beginner: { rows: 9, cols: 9, mines: 10 },
  intermediate: { rows: 12, cols: 12, mines: 24 },
} as const;

export type MsDifficulty = keyof typeof MS_DIFFICULTIES;

/** Tohumlanabilir PRNG (testlerde belirli tahtalar için). */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(rows: number, cols: number, mines: number): MsGame {
  return {
    rows,
    cols,
    mines,
    cells: Array.from({ length: rows * cols }, () => ({ mine: false, revealed: false, flagged: false, adjacent: 0 })),
    status: "ready",
    revealedCount: 0,
    placed: false,
  };
}

/** Bir karenin sekiz komşusunun indeksleri. */
export function neighborsOf(index: number, rows: number, cols: number): number[] {
  const r = Math.floor(index / cols);
  const c = index % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
    }
  }
  return out;
}

/** Komşu mayın sayılarını yeniden hesaplar (yeni dizi döner). */
export function computeAdjacents(cells: MsCell[], rows: number, cols: number): MsCell[] {
  return cells.map((cell, i) =>
    cell.mine
      ? cell
      : { ...cell, adjacent: neighborsOf(i, rows, cols).reduce((n, j) => n + (cells[j].mine ? 1 : 0), 0) },
  );
}

/** Mayınları güvenli bölge (tıklanan + komşuları) dışında rastgele yerleştirir.
 *  Mayın sayısı bölge dışına sığmazsa yalnız tıklanan kare güvenli kalır. */
function placeMines(game: MsGame, safeIndex: number, rng: () => number): MsCell[] {
  const { rows, cols, mines } = game;
  const total = rows * cols;
  let excluded = new Set([safeIndex, ...neighborsOf(safeIndex, rows, cols)]);
  if (mines > total - excluded.size) excluded = new Set([safeIndex]);
  const want = Math.min(mines, total - excluded.size);
  const mineSet = new Set<number>();
  while (mineSet.size < want) {
    const i = Math.floor(rng() * total);
    if (!excluded.has(i)) mineSet.add(i);
  }
  const cells = game.cells.map((cell, i) => (mineSet.has(i) ? { ...cell, mine: true } : cell));
  return computeAdjacents(cells, rows, cols);
}

const clone = (cells: MsCell[]): MsCell[] => cells.map((c) => ({ ...c }));

/** Kareyi açar: ilk tıklamada mayınlar güvenli bölgeyle yerleşir; mayına
 *  basmak oyunu bitirir (tüm mayınlar açılır), sıfır komşulu kareler sele
 *  açılır; tüm güvenli kareler açılınca oyun kazanılır (mayınlar işaretlenir). */
export function reveal(game: MsGame, index: number, rng: () => number = Math.random): MsGame {
  if (game.status === "won" || game.status === "lost") return game;
  const target = game.cells[index];
  if (!target || target.revealed || target.flagged) return game;

  let cells = game.placed ? clone(game.cells) : placeMines(game, index, rng);
  const placed = true;

  if (cells[index].mine) {
    cells = cells.map((c) => (c.mine ? { ...c, revealed: true } : c));
    return { ...game, cells, placed, status: "lost" };
  }

  let revealedCount = game.revealedCount;
  const stack = [index];
  while (stack.length) {
    const i = stack.pop()!;
    const cell = cells[i];
    if (cell.revealed || cell.flagged || cell.mine) continue;
    cells[i] = { ...cell, revealed: true };
    revealedCount++;
    if (cell.adjacent === 0) {
      for (const j of neighborsOf(i, game.rows, game.cols)) {
        if (!cells[j].revealed && !cells[j].flagged && !cells[j].mine) stack.push(j);
      }
    }
  }

  const safeTotal = game.rows * game.cols - game.mines;
  if (revealedCount >= safeTotal) {
    cells = cells.map((c) => (c.mine ? { ...c, flagged: true } : c));
    return { ...game, cells, placed, status: "won", revealedCount };
  }
  return { ...game, cells, placed, status: "playing", revealedCount };
}

/** Bayrak işaretini çevirir; açılmış kare ya da bitmiş oyunda dokunulmaz. */
export function toggleFlag(game: MsGame, index: number): MsGame {
  if (game.status === "won" || game.status === "lost") return game;
  const target = game.cells[index];
  if (!target || target.revealed) return game;
  const cells = clone(game.cells);
  cells[index] = { ...cells[index], flagged: !cells[index].flagged };
  return { ...game, cells };
}

/** Kalan mayın sayacı için: toplam mayın − işaretler. */
export function minesLeft(game: MsGame): number {
  return game.mines - game.cells.reduce((n, c) => n + (c.flagged ? 1 : 0), 0);
}
