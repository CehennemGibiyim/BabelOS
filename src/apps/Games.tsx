import { useEffect, useMemo, useState } from "react";
import { useOS } from "../os/store";
import { tt } from "../os/i18n";
import { Segmented } from "../ui/kit";
import {
  createGame,
  minesLeft as msMinesLeft,
  MS_DIFFICULTIES,
  reveal as revealMs,
  toggleFlag as toggleFlagMs,
  type MsDifficulty,
  type MsGame,
} from "../os/minesweeper";

/* ── 2048 ─────────────────────────────────────────────────── */

type Grid = number[][];
const emptyGrid = (): Grid => Array.from({ length: 4 }, () => [0, 0, 0, 0]);

function slideRow(row: number[]): [number[], number] {
  const a = row.filter((v) => v);
  let gained = 0;
  for (let i = 0; i < a.length - 1; i++) {
    if (a[i] === a[i + 1]) {
      a[i] *= 2;
      gained += a[i];
      a.splice(i + 1, 1);
    }
  }
  while (a.length < 4) a.push(0);
  return [a, gained];
}

function moveGrid(g: Grid, dir: "left" | "right" | "up" | "down"): { grid: Grid; gained: number; moved: boolean } {
  const out = emptyGrid();
  let gained = 0;
  const grab = (i: number): number[] => (dir === "left" || dir === "right" ? [...g[i]] : g.map((r) => r[i]));
  const put = (i: number, row: number[]) => {
    if (dir === "left" || dir === "right") out[i] = row;
    else row.forEach((v, j) => (out[j][i] = v));
  };
  const flip = (row: number[]) => (dir === "right" || dir === "down" ? [...row].reverse() : row);
  for (let i = 0; i < 4; i++) {
    const [slid, g2] = slideRow(flip(grab(i)));
    gained += g2;
    put(i, flip(slid));
  }
  const moved = JSON.stringify(out) !== JSON.stringify(g);
  return { grid: out, gained, moved };
}

function spawn(g: Grid): Grid {
  const free: [number, number][] = [];
  g.forEach((row, i) => row.forEach((v, j) => v === 0 && free.push([i, j])));
  if (!free.length) return g;
  const [i, j] = free[Math.floor(Math.random() * free.length)];
  const next = g.map((r) => [...r]);
  next[i][j] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function hasMove(g: Grid): boolean {
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (g[i][j] === 0) return true;
      if (j < 3 && g[i][j] === g[i][j + 1]) return true;
      if (i < 3 && g[i][j] === g[i + 1][j]) return true;
    }
  }
  return false;
}

const TILE: Record<number, string> = {
  0: "bg-white/[0.06]",
  2: "bg-amber-50/95 text-slate-700",
  4: "bg-amber-100 text-slate-700",
  8: "bg-orange-300 text-white",
  16: "bg-orange-400 text-white",
  32: "bg-orange-500 text-white",
  64: "bg-red-500 text-white",
  128: "bg-amber-400 text-white",
  256: "bg-amber-500 text-white",
  512: "bg-yellow-500 text-white",
  1024: "bg-yellow-400 text-white",
  2048: "bg-gradient-to-br from-yellow-300 to-amber-500 text-white",
};

function G2048() {
  const locale = useOS((s) => s.settings.locale);
  const t = (key: string, vars?: Record<string, string | number>) => tt(locale, key, vars);
  const [grid, setGrid] = useState<Grid>(() => spawn(spawn(emptyGrid())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [won, setWon] = useState(false);
  const [dead, setDead] = useState(false);
  // Tek adımlık geri alma: son başarılı hamleden önceki tahta + skor.
  const [prev, setPrev] = useState<{ grid: Grid; score: number } | null>(null);

  const play = (dir: "left" | "right" | "up" | "down") => {
    if (dead) return;
    const { grid: next, gained, moved } = moveGrid(grid, dir);
    if (!moved) return;
    setPrev({ grid: grid.map((r) => [...r]), score });
    const withNew = spawn(next);
    setGrid(withNew);
    if (gained) {
      setScore((s) => {
        const total = s + gained;
        setBest((b) => Math.max(b, total));
        return total;
      });
    }
    if (!won && withNew.some((r) => r.includes(2048))) setWon(true);
    if (!hasMove(withNew)) setDead(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
        return;
      }
      const map: Record<string, "left" | "right" | "up" | "down"> = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
      };
      const dir = map[e.key];
      if (dir) {
        e.preventDefault();
        play(dir);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const undo = () => {
    if (!prev) return;
    setGrid(prev.grid);
    setScore(prev.score);
    setPrev(null);
    setWon(false);
    setDead(false);
  };

  const restart = () => {
    setGrid(spawn(spawn(emptyGrid())));
    setScore(0);
    setWon(false);
    setDead(false);
    setPrev(null);
  };

  return (
    <div className="flex h-full flex-col items-center gap-3 bg-gradient-to-br from-slate-900 to-slate-800 p-4">
      <div className="flex w-full max-w-[440px] items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-white/45">2048</div>
          <div className="text-2xl font-bold tabular-nums text-amber-300" data-testid="g2048-score">
            {score}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-white/45">{t("games.best")}</div>
          <div className="text-lg font-semibold tabular-nums text-white/80">{best}</div>
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={undo}
            disabled={!prev}
            data-testid="g2048-undo"
            className="rounded-md bg-white/10 px-3 py-1.5 text-[11px] text-white/80 hover:bg-white/20 disabled:opacity-35 disabled:hover:bg-white/10"
          >
            {t("games.undo")}
          </button>
          <button
            onClick={restart}
            className="rounded-md bg-white/10 px-3 py-1.5 text-[11px] text-white/80 hover:bg-white/20"
          >
            {t("games.new")}
          </button>
        </div>
      </div>

      <div className="relative grid grid-cols-4 gap-2 rounded-xl bg-black/30 p-2" data-testid="g2048-board">
        {grid.flatMap((row, i) =>
          row.map((v, j) => (
            <div
              key={`${i}-${j}`}
              className={`grid h-[84px] w-[84px] place-items-center rounded-lg text-xl font-bold tabular-nums transition-colors ${
                TILE[v] ?? "bg-fuchsia-500 text-white"
              }`}
              data-testid={`g2048-cell-${i}-${j}`}
            >
              {v || ""}
            </div>
          )),
        )}
        {(dead || won) && (
          <div className="absolute inset-0 grid place-items-center rounded-xl bg-black/70 text-center">
            <div>
              <div className="text-lg font-bold text-white">{won ? t("games.won") : t("games.over")}</div>
              <div className="mt-1 text-xs text-white/60">{t("games.score")}: {score}</div>
              <button
                onClick={restart}
                className="mt-3 rounded-md bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-900 hover:bg-amber-300"
              >
                {t("games.new")}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 md:hidden">
        <span />
        <button onClick={() => play("up")} className="rounded bg-white/10 px-4 py-2 text-white">↑</button>
        <span />
        <button onClick={() => play("left")} className="rounded bg-white/10 px-4 py-2 text-white">←</button>
        <button onClick={() => play("down")} className="rounded bg-white/10 px-4 py-2 text-white">↓</button>
        <button onClick={() => play("right")} className="rounded bg-white/10 px-4 py-2 text-white">→</button>
      </div>
      <div className="text-[10px] text-white/35">{t("games.hint2048")}</div>
    </div>
  );
}

/* ── Solitaire (Klondike) ──────────────────────────────────── */

type Suit = "S" | "H" | "D" | "C";
type Card = { r: number; s: Suit; up: boolean };
type Board = { stock: Card[]; waste: Card[]; found: Card[][]; cols: Card[][] };
type Sel = { from: "waste" | "col" | "found"; idx: number; n: number } | null;

const SUITS: Suit[] = ["S", "H", "D", "C"];
const isRed = (s: Suit) => s === "H" || s === "D";
const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUIT_GLYPH: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };

function deal(): Board {
  const deck: Card[] = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) deck.push({ r, s, up: false });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const cols: Card[][] = [];
  let k = 0;
  for (let i = 0; i < 7; i++) {
    const col: Card[] = [];
    for (let j = 0; j <= i; j++) {
      const c = deck[k++];
      c.up = j === i;
      col.push(c);
    }
    cols.push(col);
  }
  return { stock: deck.slice(k), waste: [], found: [[], [], [], []], cols };
}

function canDropCol(col: Card[], moving: Card): boolean {
  if (!col.length) return moving.r === 13;
  const last = col[col.length - 1];
  return last.up && last.r === moving.r + 1 && isRed(last.s) !== isRed(moving.s);
}

function canDropFound(found: Card[], moving: Card, n: number): boolean {
  if (n !== 1) return false;
  if (!found.length) return moving.r === 1;
  const last = found[found.length - 1];
  return last.s === moving.s && last.r + 1 === moving.r;
}

function Solitaire() {
  const locale = useOS((s) => s.settings.locale);
  const t = (key: string, vars?: Record<string, string | number>) => tt(locale, key, vars);
  const [board, setBoard] = useState<Board>(deal);
  const [sel, setSel] = useState<Sel>(null);
  const moves = useMemo(() => board.found.reduce((a, f) => a + f.length, 0), [board.found]);
  const won = moves === 52;

  const takeFrom = (sel: Sel): Card[] => {
    if (!sel) return [];
    if (sel.from === "waste") return board.waste.slice(-1);
    if (sel.from === "found") return board.found[sel.idx].slice(-1);
    return board.cols[sel.idx].slice(-sel.n);
  };

  const dropOnCol = (ci: number) => {
    if (!sel) return;
    const moving = takeFrom(sel)[0];
    if (!moving || !canDropCol(board.cols[ci], moving)) {
      setSel(null);
      return;
    }
    const next: Board = {
      ...board,
      cols: board.cols.map((c, i) => {
        if (i === ci) return [...c, ...takeFrom(sel!)];
        if (i === sel!.idx && sel!.from === "col") {
          const rest = c.slice(0, c.length - sel!.n);
          if (rest.length) rest[rest.length - 1] = { ...rest[rest.length - 1], up: true };
          return rest;
        }
        return c;
      }),
      waste: sel.from === "waste" ? board.waste.slice(0, -1) : board.waste,
      found: sel.from === "found" ? board.found.map((f, i) => (i === sel!.idx ? f.slice(0, -1) : f)) : board.found,
    };
    setBoard(next);
    setSel(null);
  };

  const dropOnFound = (fi: number) => {
    if (!sel) return;
    if (sel.from === "found" && sel.idx === fi) {
      setSel(null);
      return;
    }
    const moving = takeFrom(sel)[0];
    if (!moving || !canDropFound(board.found[fi], moving, sel.n)) {
      setSel(null);
      return;
    }
    setBoard({
      ...board,
      found: board.found.map((f, i) => {
        let out = f;
        if (i === fi) out = [...f, ...takeFrom(sel!)];
        if (sel!.from === "found" && i === sel!.idx) out = out.slice(0, -1);
        return out;
      }),
      waste: sel.from === "waste" ? board.waste.slice(0, -1) : board.waste,
      cols: sel.from === "col"
        ? board.cols.map((c, i) => {
            if (i !== sel!.idx) return c;
            const rest = c.slice(0, c.length - sel!.n);
            if (rest.length) rest[rest.length - 1] = { ...rest[rest.length - 1], up: true };
            return rest;
          })
        : board.cols,
    });
    setSel(null);
  };

  const drawStock = () => {
    setSel(null);
    if (board.stock.length) {
      const [top, ...rest] = board.stock;
      setBoard({ ...board, stock: rest, waste: [...board.waste, { ...top, up: true }] });
    } else if (board.waste.length) {
      setBoard({
        ...board,
        stock: [...board.waste].reverse().map((c) => ({ ...c, up: false })),
        waste: [],
      });
    }
  };

  const clickWaste = () => {
    if (!board.waste.length) return;
    setSel(sel?.from === "waste" ? null : { from: "waste", idx: 0, n: 1 });
  };

  const clickCol = (ci: number) => {
    const col = board.cols[ci];
    if (sel && sel.from !== "col") {
      dropOnCol(ci);
      return;
    }
    if (sel && sel.from === "col" && sel.idx === ci) {
      setSel(null);
      return;
    }
    // seçili kartın başlangıcını bul (yüzük açık kartlar)
    let start = -1;
    for (let i = 0; i < col.length; i++) if (col[i].up) { start = i; break; }
    if (start === -1) return;
    const clicked = col.length ? col.length - 1 : -1;
    // en son açık karta tıklanınca grubu al; daha derine tıklanırsa o karttan sonrakiler
    const idx = sel?.from === "col" && sel.idx === ci ? sel.idx : clicked;
    if (idx < start) return;
    setSel({ from: "col", idx, n: col.length - idx });
  };

  const clickFound = (fi: number) => {
    if (sel && sel.from !== "found") {
      dropOnFound(fi);
      return;
    }
    if (!board.found[fi].length) return;
    setSel(sel?.from === "found" && sel.idx === fi ? null : { from: "found", idx: fi, n: 1 });
  };

  const selectedCards = sel ? takeFrom(sel) : [];

  const CardView = ({ c, selected, onClick, small }: { c: Card; selected?: boolean; onClick?: () => void; small?: boolean }) =>
    c.up ? (
      <button
        onClick={onClick}
        className={`absolute flex h-[92px] w-[64px] flex-col justify-between rounded-md border p-1 text-left transition-shadow ${
          isRed(c.s) ? "border-red-200 bg-red-50 text-red-600" : "border-slate-300 bg-slate-50 text-slate-800"
        } ${selected ? "ring-2 ring-amber-400 shadow-lg" : "shadow"} ${small ? "h-[80px] w-[56px]" : ""}`}
        data-testid="sol-card"
      >
        <span className="text-[13px] font-bold leading-none">
          {RANKS[c.r]}
          {SUIT_GLYPH[c.s]}
        </span>
        <span className="self-center text-2xl leading-none">{SUIT_GLYPH[c.s]}</span>
        <span className="rotate-180 self-end text-[13px] font-bold leading-none">
          {RANKS[c.r]}
          {SUIT_GLYPH[c.s]}
        </span>
      </button>
    ) : (
      <div
        className="absolute h-[92px] w-[64px] rounded-md border border-slate-600 bg-gradient-to-br from-blue-800 to-blue-950 shadow"
        data-testid="sol-card-back"
      >
        <div className="m-1 h-[84px] rounded border border-blue-400/30 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(255,255,255,0.08)_4px,rgba(255,255,255,0.08)_8px)]" />
      </div>
    );

  return (
    <div className="flex h-full flex-col bg-gradient-to-br from-green-900 to-green-950 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] text-white/60">
          {t("games.moves")}: {moves}/52
        </span>
        <button
          onClick={() => {
            setBoard(deal());
            setSel(null);
          }}
          className="rounded-md bg-white/15 px-3 py-1 text-[11px] text-white hover:bg-white/25"
          data-testid="sol-new"
        >
          {t("games.new")}
        </button>
      </div>

      <div className="flex gap-3">
        <button
          onClick={drawStock}
          className="relative h-[92px] w-[64px] rounded-md border border-white/20 bg-black/20"
          data-testid="sol-stock"
          aria-label={t("games.stock")}
        >
          {board.stock.length > 0 && <CardView c={{ r: 1, s: "S", up: false }} />}
          {!board.stock.length && board.waste.length > 0 && (
            <span className="grid h-full place-items-center text-xs text-white/50">↺</span>
          )}
        </button>
        <button
          onClick={clickWaste}
          className="relative h-[92px] w-[64px] rounded-md border border-white/10"
          data-testid="sol-waste"
        >
          {board.waste.length > 0 && (
            <CardView c={board.waste[board.waste.length - 1]} selected={sel?.from === "waste"} onClick={clickWaste} />
          )}
        </button>
        <div className="flex-1" />
        <div className="flex gap-2" data-testid="sol-foundations">
          {board.found.map((f, fi) => (
            <button
              key={fi}
              onClick={() => clickFound(fi)}
              className="relative h-[92px] w-[64px] rounded-md border border-dashed border-white/25 bg-black/10"
              data-testid={`sol-found-${fi}`}
            >
              {f.length > 0 && <CardView c={f[f.length - 1]} selected={sel?.from === "found" && sel.idx === fi} />}
              {!f.length && <span className="grid h-full place-items-center text-xl text-white/20">{SUIT_GLYPH[SUITS[fi]]}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto" data-testid="sol-columns">
        {board.cols.map((col, ci) => (
          <div
            key={ci}
            onClick={() => clickCol(ci)}
            className="relative h-[400px] w-[64px] shrink-0 rounded-md border border-white/10 bg-black/10"
            data-testid={`sol-col-${ci}`}
          >
            {col.length === 0 && <span className="grid h-full place-items-center text-2xl text-white/15">◇</span>}
            {col.map((c, i) => (
              <div key={i} style={{ top: i * 26 }}>
                <CardView
                  c={c}
                  selected={
                    sel?.from === "col" &&
                    sel.idx === ci &&
                    i >= sel.idx
                  }
                />
              </div>
            ))}
          </div>
        ))}
      </div>

      {selectedCards.length > 0 && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] text-white/80">
          {RANKS[selectedCards[0].r]}
          {SUIT_GLYPH[selectedCards[0].s]}
          {selectedCards.length > 1 ? ` +${selectedCards.length - 1}` : ""}
        </div>
      )}

      {won && (
        <div className="absolute inset-0 grid place-items-center bg-black/70">
          <div className="text-center">
            <div className="text-2xl font-bold text-white">🎉</div>
            <div className="mt-1 text-lg font-semibold text-white">{t("games.won")}</div>
            <button
              onClick={() => {
                setBoard(deal());
                setSel(null);
              }}
              className="mt-3 rounded-md bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-900"
            >
              {t("games.new")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Mayın Tarlası ─────────────────────────────────────────── */

const MS_NUM_COLORS = ["", "text-sky-400", "text-emerald-400", "text-red-400", "text-indigo-300", "text-rose-300", "text-cyan-300", "text-white", "text-white/50"];

function Minesweeper() {
  const locale = useOS((s) => s.settings.locale);
  const t = (key: string, vars?: Record<string, string | number>) => tt(locale, key, vars);
  const [difficulty, setDifficulty] = useState<MsDifficulty>("beginner");
  const [game, setGame] = useState<MsGame>(() => {
    const d = MS_DIFFICULTIES.beginner;
    return createGame(d.rows, d.cols, d.mines);
  });
  const [flagMode, setFlagMode] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (game.status !== "playing") return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [game.status]);

  const reset = (d: MsDifficulty) => {
    const cfg = MS_DIFFICULTIES[d];
    setDifficulty(d);
    setGame(createGame(cfg.rows, cfg.cols, cfg.mines));
    setStartedAt(null);
    setNow(Date.now());
  };

  const press = (i: number) => {
    if (flagMode) {
      setGame(toggleFlagMs(game, i));
      return;
    }
    const next = revealMs(game, i);
    if (next === game) return;
    if (game.status === "ready") setStartedAt(Date.now());
    setGame(next);
  };

  const elapsed = startedAt !== null && game.status !== "ready" ? Math.min(999, Math.floor((now - startedAt) / 1000)) : 0;
  const face = game.status === "won" ? "😎" : game.status === "lost" ? "💀" : "🙂";

  return (
    <div className="flex h-full flex-col items-center gap-3 overflow-y-auto bg-gradient-to-br from-slate-950 to-slate-900 p-4 text-white">
      <div className="flex w-full max-w-[520px] items-center justify-between gap-2">
        <span data-testid="ms-mines-left" className="min-w-16 font-mono text-sm tabular-nums text-white/80">
          💣 {msMinesLeft(game)}
        </span>
        <button
          type="button"
          data-testid="ms-restart"
          aria-label={t("games.new")}
          title={t("games.new")}
          onClick={() => reset(difficulty)}
          className="rounded-full bg-white/10 px-2.5 py-1 text-lg transition hover:bg-white/20"
        >
          {face}
        </button>
        <span data-testid="ms-timer" className="min-w-16 text-right font-mono text-sm tabular-nums text-white/80">
          ⏱ {elapsed}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Segmented
          value={difficulty}
          onChange={(v) => reset(v)}
          options={[
            { value: "beginner", label: t("games.ms.beginner") },
            { value: "intermediate", label: t("games.ms.intermediate") },
          ]}
        />
        <button
          type="button"
          data-testid="ms-flag-mode"
          aria-pressed={flagMode}
          onClick={() => setFlagMode((f) => !f)}
          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${flagMode ? "bg-[var(--accent,#7c5cff)] text-white" : "bg-white/[0.07] text-white/65 hover:bg-white/[0.14] hover:text-white"}`}
        >
          🚩 {t("games.ms.flag")}
        </button>
      </div>
      {(game.status === "won" || game.status === "lost") && (
        <div className="text-sm font-semibold text-white/90" data-testid="ms-status">
          {game.status === "won" ? t("games.won") : t("games.over")}
        </div>
      )}
      <div
        className="grid w-full max-w-[520px] gap-1"
        style={{ gridTemplateColumns: `repeat(${game.cols}, minmax(0, 1fr))` }}
        data-testid="ms-board"
      >
        {game.cells.map((cell, i) => (
          <button
            key={i}
            type="button"
            data-testid={`ms-cell-${i}`}
            data-revealed={cell.revealed ? "true" : "false"}
            data-flagged={cell.flagged ? "true" : "false"}
            data-mine={cell.mine ? "true" : "false"}
            onClick={() => press(i)}
            onContextMenu={(e) => {
              e.preventDefault();
              setGame(toggleFlagMs(game, i));
            }}
            className={`aspect-square rounded-md text-[15px] font-semibold transition ${
              cell.revealed
                ? cell.mine
                  ? "bg-red-500/40"
                  : "bg-white/[0.04]"
                : "bg-white/[0.1] hover:bg-white/[0.18]"
            } ${cell.revealed && !cell.mine ? MS_NUM_COLORS[cell.adjacent] : ""}`}
          >
            {cell.flagged && !cell.revealed ? "🚩" : cell.revealed ? (cell.mine ? "💣" : cell.adjacent > 0 ? cell.adjacent : "") : ""}
          </button>
        ))}
      </div>
    </div>
  );
}

export { G2048, Solitaire, Minesweeper };
