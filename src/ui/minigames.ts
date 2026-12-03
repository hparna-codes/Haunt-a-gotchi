// Five tiny LCD arcade games, played with the handheld's A / B / C buttons
// (or ← / Enter / → keys). Each game is a pure-ish state machine:
// create() -> step(state, dt, input) -> draw(ctx, state). 160×144 pixels,
// drawn in the two LCD tones so they look like the original screen.

export const W = 160;
export const H = 144;
export const INK = '#26352b';
export const MID = '#6f8556';
export const BG = '#b7c98b';

export interface Input {
  left: boolean; // held
  right: boolean;
  leftPressed: boolean; // pressed this frame
  rightPressed: boolean;
  actionPressed: boolean;
}

export interface GameState {
  t: number;
  score: number;
  over: boolean;
  [k: string]: unknown;
}

export interface MiniGame {
  id: string;
  name: string;
  desc: string;
  controls: string;
  /** Coins earned for a final score (each game is capped per round). */
  coins: (score: number) => number;
  create: () => GameState;
  step: (s: GameState, dt: number, input: Input) => void;
  draw: (g: CanvasRenderingContext2D, s: GameState) => void;
}

/* ---------------- tiny pixel helpers ---------------- */

const GHOST = ['..####..', '.######.', '##.##.##', '########', '########', '########', '#.##.##.', '........'];
const SKULL = ['.####.', '######', '#.##.#', '######', '.#..#.', '.####.'];
const SNACK = ['..##..', '.####.', '######', '######', '.####.', '..##..'];
const BOMB = ['....#.', '...#..', '.####.', '######', '######', '.####.'];
const BAT = ['#......#', '##.##.##', '########', '.######.', '..#..#..'];

function sprite(g: CanvasRenderingContext2D, rows: string[], x: number, y: number, color = INK) {
  g.fillStyle = color;
  rows.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) if (r[i] === '#') g.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1);
  });
}
function clear(g: CanvasRenderingContext2D) {
  g.fillStyle = BG;
  g.fillRect(0, 0, W, H);
}
function hud(g: CanvasRenderingContext2D, text: string) {
  g.fillStyle = INK;
  g.font = '8px "Press Start 2P", monospace';
  g.textBaseline = 'top';
  g.fillText(text, 4, 4);
}
const hit = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) =>
  ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Faller {
  x: number;
  y: number;
  v: number;
  kind: number;
}

/* ---------------- 1. Ghost Dodge ---------------- */

const dodge: MiniGame = {
  id: 'dodge',
  name: 'Ghost Dodge',
  desc: 'Skulls rain from the sky. Dodge them as long as you can!',
  controls: 'A / C to move',
  coins: (s) => Math.min(30, Math.floor(s / 40)),
  create: () => ({ t: 0, score: 0, over: false, x: 76, items: [] as Faller[], spawn: 0 }),
  step(s, dt, inp) {
    if (s.over) return;
    s.t += dt;
    s.score = Math.floor(s.t * 20);
    const sp = 80;
    s.x = Math.max(0, Math.min(W - 8, (s.x as number) + ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * sp * dt));
    const items = s.items as Faller[];
    s.spawn = (s.spawn as number) - dt;
    if ((s.spawn as number) <= 0) {
      items.push({ x: rand(0, W - 6), y: -6, v: rand(40, 60) + s.t * 3, kind: 0 });
      s.spawn = Math.max(0.18, 0.7 - s.t * 0.015);
    }
    for (const it of items) it.y += it.v * dt;
    s.items = items.filter((it) => it.y < H);
    if (items.some((it) => hit(it.x + 1, it.y + 1, 4, 4, (s.x as number) + 1, H - 12, 6, 7))) s.over = true;
  },
  draw(g, s) {
    clear(g);
    g.fillStyle = MID;
    g.fillRect(0, H - 3, W, 3);
    for (const it of s.items as Faller[]) sprite(g, SKULL, it.x, it.y);
    sprite(g, GHOST, s.x as number, H - 12);
    hud(g, `${s.score}`);
  },
};

/* ---------------- 2. Snack Catch ---------------- */

const snack: MiniGame = {
  id: 'snack',
  name: 'Snack Catch',
  desc: 'Catch the snacks, dodge the bombs. Miss 3 snacks and it is over.',
  controls: 'A / C to move',
  coins: (s) => Math.min(30, s * 2),
  create: () => ({ t: 0, score: 0, over: false, x: 76, items: [] as Faller[], spawn: 0, lives: 3 }),
  step(s, dt, inp) {
    if (s.over) return;
    s.t += dt;
    s.x = Math.max(0, Math.min(W - 8, (s.x as number) + ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * 90 * dt));
    const items = s.items as Faller[];
    s.spawn = (s.spawn as number) - dt;
    if ((s.spawn as number) <= 0) {
      items.push({ x: rand(0, W - 6), y: -6, v: rand(35, 50) + s.t * 2, kind: Math.random() < 0.25 + Math.min(0.2, s.t * 0.005) ? 1 : 0 });
      s.spawn = Math.max(0.35, 0.9 - s.t * 0.01);
    }
    const keep: Faller[] = [];
    for (const it of items) {
      it.y += it.v * dt;
      if (hit(it.x, it.y, 6, 6, s.x as number, H - 12, 8, 8)) {
        if (it.kind === 0) s.score += 1;
        else s.over = true;
        continue;
      }
      if (it.y > H) {
        if (it.kind === 0) s.lives = (s.lives as number) - 1;
        continue;
      }
      keep.push(it);
    }
    s.items = keep;
    if ((s.lives as number) <= 0) s.over = true;
  },
  draw(g, s) {
    clear(g);
    for (const it of s.items as Faller[]) sprite(g, it.kind ? BOMB : SNACK, it.x, it.y, it.kind ? INK : MID);
    sprite(g, GHOST, s.x as number, H - 12);
    hud(g, `${s.score}  ${'♥'.repeat(Math.max(0, s.lives as number))}`);
  },
};

/* ---------------- 3. Lane Rush ---------------- */

const LANE_X = [28, 76, 124];
const lanes: MiniGame = {
  id: 'lanes',
  name: 'Lane Rush',
  desc: 'Three lanes, falling walls. Switch lanes to slip through the gaps.',
  controls: 'A / C to switch lane',
  coins: (s) => Math.min(30, Math.floor(s * 1.5)),
  create: () => ({ t: 0, score: 0, over: false, lane: 1, rows: [] as { y: number; gap: number }[], spawn: 0.5 }),
  step(s, dt, inp) {
    if (s.over) return;
    s.t += dt;
    if (inp.leftPressed) s.lane = Math.max(0, (s.lane as number) - 1);
    if (inp.rightPressed) s.lane = Math.min(2, (s.lane as number) + 1);
    const speed = 45 + s.t * 4;
    const rows = s.rows as { y: number; gap: number }[];
    s.spawn = (s.spawn as number) - dt;
    if ((s.spawn as number) <= 0) {
      rows.push({ y: -6, gap: Math.floor(Math.random() * 3) });
      s.spawn = Math.max(0.6, 1.3 - s.t * 0.02);
    }
    for (const r of rows) r.y += speed * dt;
    const py = H - 14;
    for (const r of rows) if (r.y + 6 > py && r.y < py + 8 && r.gap !== s.lane) s.over = true;
    const before = rows.length;
    s.rows = rows.filter((r) => r.y < H);
    s.score += before - (s.rows as unknown[]).length;
  },
  draw(g, s) {
    clear(g);
    g.fillStyle = MID;
    for (const x of [52, 100]) for (let y = 0; y < H; y += 8) g.fillRect(x, y + ((s.t * 40) % 8), 1, 4);
    g.fillStyle = INK;
    for (const r of s.rows as { y: number; gap: number }[])
      for (let l = 0; l < 3; l++) if (l !== r.gap) g.fillRect(LANE_X[l]! - 20, Math.round(r.y), 48, 6);
    sprite(g, GHOST, LANE_X[s.lane as number]!, H - 14);
    hud(g, `${s.score}`);
  },
};

/* ---------------- 4. Bat Bounce ---------------- */

const bounce: MiniGame = {
  id: 'bounce',
  name: 'Bat Bounce',
  desc: 'Keep the bouncing pumpkin in the air with your bat paddle.',
  controls: 'A / C to move',
  coins: (s) => Math.min(30, s * 2),
  create: () => ({ t: 0, score: 0, over: false, x: 64, bx: 80, by: 40, vx: 45, vy: 55 }),
  step(s, dt, inp) {
    if (s.over) return;
    s.t += dt;
    s.x = Math.max(0, Math.min(W - 32, (s.x as number) + ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * 110 * dt));
    let bx = (s.bx as number) + (s.vx as number) * dt;
    let by = (s.by as number) + (s.vy as number) * dt;
    if (bx < 0 || bx > W - 6) {
      s.vx = -(s.vx as number);
      bx = Math.max(0, Math.min(W - 6, bx));
    }
    if (by < 12) {
      s.vy = Math.abs(s.vy as number);
      by = 12;
    }
    const py = H - 10;
    if ((s.vy as number) > 0 && by + 6 >= py && by + 6 <= py + 4 && bx + 6 > (s.x as number) && bx < (s.x as number) + 32) {
      s.score += 1;
      const off = (bx + 3 - ((s.x as number) + 16)) / 16;
      const speed = Math.min(150, Math.hypot(s.vx as number, s.vy as number) * 1.06);
      s.vx = off * speed * 0.8;
      s.vy = -Math.sqrt(Math.max(400, speed * speed - (s.vx as number) ** 2));
      by = py - 6;
    }
    if (by > H) s.over = true;
    s.bx = bx;
    s.by = by;
  },
  draw(g, s) {
    clear(g);
    g.fillStyle = INK;
    g.fillRect(s.x as number, H - 10, 32, 3);
    sprite(g, BAT, (s.x as number) + 12, H - 7, MID);
    sprite(g, ['.##.', '####', '####', '.##.'].map((r) => r + '..'), s.bx as number, s.by as number);
    hud(g, `${s.score}`);
  },
};

/* ---------------- 5. Lantern Lighter (timing) ---------------- */

const timing: MiniGame = {
  id: 'timing',
  name: 'Lantern Lighter',
  desc: 'Press B when the spark is inside the lantern. The lantern shrinks each time!',
  controls: 'B (or A / C) to strike',
  coins: (s) => Math.min(30, s * 3),
  create: () => ({ t: 0, score: 0, over: false, pos: 0, dir: 1, zone: 40, zx: 60, flash: 0 }),
  step(s, dt, inp) {
    if (s.over) return;
    s.t += dt;
    const speed = 90 + (s.score as number) * 12;
    let pos = (s.pos as number) + (s.dir as number) * speed * dt;
    if (pos > 150) (pos = 150), (s.dir = -1);
    if (pos < 10) (pos = 10), (s.dir = 1);
    s.pos = pos;
    s.flash = Math.max(0, (s.flash as number) - dt);
    if (inp.actionPressed || inp.leftPressed || inp.rightPressed) {
      const zx = s.zx as number;
      const zone = s.zone as number;
      if (pos >= zx && pos <= zx + zone) {
        s.score += 1;
        s.zone = Math.max(8, zone - 4);
        s.zx = 10 + Math.random() * (140 - (s.zone as number));
        s.flash = 0.25;
      } else s.over = true;
    }
  },
  draw(g, s) {
    clear(g);
    g.fillStyle = MID;
    g.fillRect(10, 70, 140, 6);
    g.fillStyle = (s.flash as number) > 0 ? BG : INK;
    g.fillRect(s.zx as number, 64, s.zone as number, 18);
    g.fillStyle = INK;
    g.strokeStyle = INK;
    g.strokeRect((s.zx as number) - 1, 63, (s.zone as number) + 2, 20);
    g.fillRect(Math.round(s.pos as number) - 1, 56, 3, 34);
    hud(g, `${s.score}`);
  },
};

export const GAMES: MiniGame[] = [dodge, snack, lanes, bounce, timing];

/** Coins a player can earn from minigames per day (keeps the main loop about habits). */
export const DAILY_GAME_COIN_CAP = 120;
