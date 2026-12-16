/* BabelOS WASM Arcade — Breakout çekirdeği.
   Bu dosya AssemblyScript ile derlenir (npm run asbuild → public/babel-game.wasm).
   Tüm oyun mantığı (fizik, çarpışma, skor) linear memory'de yaşar;
   JS tarafı sadece girdi toplar ve canvas çizer. */

// — sabitler —
const W: f32 = 480;
const H: f32 = 360;
const COLS = 8;
const ROWS = 5;
const BRICK_W: f32 = 54;
const BRICK_H: f32 = 18;
const BRICK_X0: f32 = 18;
const BRICK_Y0: f32 = 42;
const PADDLE_W: f32 = 84;
const PADDLE_Y: f32 = 342;
const BALL_R: f32 = 5;

// — durum —
let bx: f32 = W / 2;
let by: f32 = H - 60;
let vx: f32 = 150;
let vy: f32 = -170;
let paddle: f32 = W / 2;
let score: i32 = 0;
let lives: i32 = 3;
let started: i32 = 0;
let frames: i32 = 0;
const bricks = new Uint8Array(COLS * ROWS);

function fillBricks(): void {
  for (let i = 0; i < COLS * ROWS; i++) bricks[i] = 1;
}

function serveBall(): void {
  bx = W / 2;
  by = H - 60;
  vx = 150 * (Math.random() < 0.5 ? -1 : 1);
  vy = -170;
}

/** Yeni oyun. */
export function reset(): void {
  fillBricks();
  score = 0;
  lives = 3;
  started = 0;
  frames = 0;
  serveBall();
  paddle = W / 2;
}

/** Paddle merkezini kaydır (JS girdisi). */
export function setPaddle(x: f32): void {
  const half = PADDLE_W / 2;
  paddle = x < half ? half : (x > W - half ? W - half : x);
}

/** Bir fizik adımı. Dönüş: 0 devam, 1 can gitti, 2 oyun bitti, 3 seviye tamam. */
export function step(dt: f32): i32 {
  frames++;
  if (started == 0) {
    bx = paddle;
    by = PADDLE_Y - BALL_R - 1;
    return 0;
  }
  bx += vx * dt;
  by += vy * dt;

  if (bx < BALL_R) { bx = BALL_R; vx = vx < 0 ? -vx : vx; }
  if (bx > W - BALL_R) { bx = W - BALL_R; vx = vx > 0 ? -vx : vx; }
  if (by < BALL_R) { by = BALL_R; vy = vy < 0 ? -vy : vy; }

  // paddle
  if (vy > 0 && by + BALL_R >= PADDLE_Y && by + BALL_R <= PADDLE_Y + 12 &&
      bx >= paddle - PADDLE_W / 2 - BALL_R && bx <= paddle + PADDLE_W / 2 + BALL_R) {
    by = PADDLE_Y - BALL_R;
    vy = vy > 0 ? -vy : vy;
    const off = (bx - paddle) / (PADDLE_W / 2);
    vx = off * <f32>220;
    if (vx > -40 && vx < 40) vx = vx < 0 ? -40 : 40;
  }

  // bricks
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const idx = r * COLS + c;
      if (bricks[idx] == 0) continue;
      const x0 = BRICK_X0 + <f32>c * BRICK_W;
      const y0 = BRICK_Y0 + <f32>r * BRICK_H;
      if (bx + BALL_R > x0 && bx - BALL_R < x0 + BRICK_W &&
          by + BALL_R > y0 && by - BALL_R < y0 + BRICK_H) {
        bricks[idx] = 0;
        score += 10;
        vy = -vy;
        // en yakın kenardan sekme
        let dx1 = bx - x0; if (dx1 < 0) dx1 = -dx1;
        let dx2 = bx - (x0 + BRICK_W); if (dx2 < 0) dx2 = -dx2;
        let dy1 = by - y0; if (dy1 < 0) dy1 = -dy1;
        let dy2 = by - (y0 + BRICK_H); if (dy2 < 0) dy2 = -dy2;
        let m = dx1 < dx2 ? dx1 : dx2; const my = dy1 < dy2 ? dy1 : dy2; if (my < m) m = my;
        if (m == dy1 || m == dy2) vy = -vy;
        else { vx = -vx; vy = -vy; }
        let alive = 0;
        for (let i = 0; i < COLS * ROWS; i++) alive += bricks[i];
        if (alive == 0) {
          fillBricks();
          return 3;
        }
        return 0;
      }
    }
  }

  // can gitti
  if (by > H + 20) {
    lives--;
    if (lives <= 0) return 2;
    serveBall();
    started = 0;
    return 1;
  }
  return 0;
}

/** Topu oyuna sür (can sonrası / ilk başlangıç). */
export function launch(): void {
  started = 1;
}

/** Durum okuma anahtarı: 0 bx, 1 by, 2 vx, 3 vy, 4 paddle, 5 can, 6 kare, 7 hedef sayısı */
export function get(key: i32): f32 {
  if (key == 0) return bx;
  if (key == 1) return by;
  if (key == 2) return vx;
  if (key == 3) return vy;
  if (key == 4) return paddle;
  if (key == 5) return <f32>lives;
  if (key == 6) return <f32>frames;
  if (key == 7) {
    let alive = 0;
    for (let i = 0; i < COLS * ROWS; i++) alive += bricks[i];
    return <f32>alive;
  }
  if (key == 8) return <f32>score;
  return 0;
}

/** Tuğla durumu (0/1). */
export function brickAt(i: i32): u8 {
  return i >= 0 && i < COLS * ROWS ? bricks[i] : 0;
}

reset();
