// Floe: shared puzzle logic. Runs on the client (to draw and play the board)
// and on the server (to replay and check submitted solutions).

export type Dir = 'U' | 'D' | 'L' | 'R';
export type Pos = { x: number; y: number };

// '.' ice, '#' rock, '*' snowdrift (stops a slide), 'o' ice hole (goal)
export type Tile = '.' | '#' | '*' | 'o';

export type Puzzle = {
  dateKey: string;
  number: number;
  level: Level;
  size: number;
  tiles: Tile[]; // row-major, size * size
  start: Pos;
  hole: Pos;
  fish: Pos[];
  par: number;
  solution: Dir[];
};

export type Level = {
  name: string;
  pips: number; // 1..5 for the difficulty dots
  size: number;
  fish: number;
  rocks: [number, number];
  snow: number;
  par: [number, number];
};

export const DIRS: Dir[] = ['U', 'D', 'L', 'R'];
const DELTA: Record<Dir, Pos> = {
  U: { x: 0, y: -1 },
  D: { x: 0, y: 1 },
  L: { x: -1, y: 0 },
  R: { x: 1, y: 0 },
};

// Monday (index 0) is the gentlest floe, Sunday (index 6) the toughest.
export const LEVELS: Level[] = [
  {
    name: 'Calm',
    pips: 1,
    size: 6,
    fish: 1,
    rocks: [5, 7],
    snow: 0,
    par: [4, 5],
  },
  {
    name: 'Calm',
    pips: 1,
    size: 6,
    fish: 1,
    rocks: [5, 8],
    snow: 1,
    par: [5, 6],
  },
  {
    name: 'Brisk',
    pips: 2,
    size: 7,
    fish: 2,
    rocks: [7, 10],
    snow: 1,
    par: [6, 8],
  },
  {
    name: 'Brisk',
    pips: 3,
    size: 7,
    fish: 2,
    rocks: [7, 10],
    snow: 2,
    par: [7, 9],
  },
  {
    name: 'Chilly',
    pips: 3,
    size: 7,
    fish: 2,
    rocks: [8, 11],
    snow: 2,
    par: [8, 10],
  },
  {
    name: 'Frosty',
    pips: 4,
    size: 8,
    fish: 3,
    rocks: [9, 12],
    snow: 2,
    par: [9, 12],
  },
  {
    name: 'Blizzard',
    pips: 5,
    size: 8,
    fish: 3,
    rocks: [10, 13],
    snow: 3,
    par: [10, 14],
  },
];

export const MAX_MOVES = 300;
const EPOCH_UTC = Date.UTC(2026, 10, 30); // 30 Nov 2026 is floe #1
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// ---------- dates ----------

export const dateKeyOf = (d: Date): string => d.toISOString().slice(0, 10);

export const isDateKey = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(parseKey(s));

const parseKey = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
};

export const addDays = (key: string, days: number): string =>
  dateKeyOf(new Date(parseKey(key) + days * DAY_MS));

export const puzzleNumber = (key: string): number =>
  Math.round((parseKey(key) - EPOCH_UTC) / DAY_MS) + 1;

export const weekdayIndex = (key: string): number =>
  (new Date(parseKey(key)).getUTCDay() + 6) % 7;

export const prettyDate = (key: string): string => {
  const d = new Date(parseKey(key));
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

export const msUntilNextDay = (now: Date): number => {
  const next = parseKey(dateKeyOf(now)) + DAY_MS;
  return next - now.getTime();
};

// ---------- seeded randomness ----------

export const hashString = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---------- board mechanics ----------

export type Board = Pick<Puzzle, 'size' | 'tiles' | 'start' | 'hole' | 'fish'>;

export const idx = (size: number, p: Pos): number => p.y * size + p.x;
export const samePos = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;

export const tileAt = (b: Board, p: Pos): Tile | undefined =>
  p.x < 0 || p.y < 0 || p.x >= b.size || p.y >= b.size
    ? undefined
    : b.tiles[idx(b.size, p)];

export const allFishMask = (b: Board): number => (1 << b.fish.length) - 1;

export type SlideResult = {
  pos: Pos;
  path: Pos[];
  mask: number;
  moved: boolean;
  won: boolean;
};

/** Pip slides from `from` in `dir` until a rock, the edge, a snowdrift or the ice hole stops it. */
export const slide = (
  b: Board,
  from: Pos,
  dir: Dir,
  mask: number
): SlideResult => {
  const d = DELTA[dir];
  let cur = from;
  let m = mask;
  const path: Pos[] = [];
  for (;;) {
    const next = { x: cur.x + d.x, y: cur.y + d.y };
    const t = tileAt(b, next);
    if (t === undefined || t === '#') break;
    cur = next;
    path.push(cur);
    const f = b.fish.findIndex((fp) => samePos(fp, cur));
    if (f >= 0) m |= 1 << f;
    if (t === '*' || t === 'o') break;
  }
  const won = samePos(cur, b.hole) && m === allFishMask(b);
  return { pos: cur, path, mask: m, moved: path.length > 0, won };
};

/** Breadth-first search for the fewest slides. Returns null when unsolvable. */
export const solve = (b: Board): Dir[] | null => {
  const full = allFishMask(b);
  const key = (p: Pos, m: number) => idx(b.size, p) * 16 + m;
  const startKey = key(b.start, 0);
  const prev = new Map<number, { from: number; dir: Dir } | null>([
    [startKey, null],
  ]);
  let frontier: { p: Pos; m: number; k: number }[] = [
    { p: b.start, m: 0, k: startKey },
  ];
  while (frontier.length > 0) {
    const next: typeof frontier = [];
    for (const s of frontier) {
      for (const dir of DIRS) {
        const r = slide(b, s.p, dir, s.m);
        if (!r.moved) continue;
        const k = key(r.pos, r.mask);
        if (prev.has(k)) continue;
        prev.set(k, { from: s.k, dir });
        if (r.won && r.mask === full) {
          const out: Dir[] = [];
          let cur: number | undefined = k;
          while (cur !== undefined) {
            const step = prev.get(cur);
            if (!step) break;
            out.push(step.dir);
            cur = step.from;
          }
          return out.reverse();
        }
        next.push({ p: r.pos, m: r.mask, k });
      }
    }
    frontier = next;
  }
  return null;
};

// ---------- generation ----------

const shuffleTake = (
  rng: () => number,
  cells: number[],
  n: number
): number[] => {
  const a = [...cells];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i]!;
    a[i] = a[j]!;
    a[j] = tmp;
  }
  return a.slice(0, n);
};

const ATTEMPTS = 4000;

export const generate = (dateKey: string): Puzzle => {
  const level = LEVELS[weekdayIndex(dateKey)]!;
  const rng = mulberry32(hashString(`floe:${dateKey}`));
  const { size } = level;
  const n = size * size;
  let best: { board: Board; sol: Dir[]; gap: number } | null = null;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const tiles: Tile[] = Array.from({ length: n }, () => '.');
    const rockCount =
      level.rocks[0] +
      Math.floor(rng() * (level.rocks[1] - level.rocks[0] + 1));
    const picks = shuffleTake(
      rng,
      [...Array(n).keys()],
      rockCount + level.snow + 2 + level.fish
    );
    let i = 0;
    for (let r = 0; r < rockCount; r++) tiles[picks[i++]!] = '#';
    for (let s = 0; s < level.snow; s++) tiles[picks[i++]!] = '*';
    const at = (k: number): Pos => ({ x: k % size, y: Math.floor(k / size) });
    const start = at(picks[i++]!);
    const holeIdx = picks[i++]!;
    tiles[holeIdx] = 'o';
    const hole = at(holeIdx);
    const fish: Pos[] = [];
    for (let f = 0; f < level.fish; f++) fish.push(at(picks[i++]!));

    const board: Board = { size, tiles, start, hole, fish };
    const sol = solve(board);
    if (!sol) continue;
    const [lo, hi] = level.par;
    const gap =
      sol.length < lo ? lo - sol.length : sol.length > hi ? sol.length - hi : 0;
    if (gap === 0) {
      best = { board, sol, gap };
      break;
    }
    if (!best || gap < best.gap) best = { board, sol, gap };
  }
  if (!best) throw new Error(`no solvable floe for ${dateKey}`);
  return {
    dateKey,
    number: puzzleNumber(dateKey),
    level,
    ...best.board,
    par: best.sol.length,
    solution: best.sol,
  };
};

// ---------- replay and results ----------

export type Replay = {
  valid: boolean;
  won: boolean;
  moves: number;
  visited: number[];
};

export const isMoveString = (s: unknown): s is string =>
  typeof s === 'string' &&
  s.length > 0 &&
  s.length <= MAX_MOVES &&
  /^[UDLR]+$/.test(s);

/** Replays a move string. Valid only if every move slides Pip and the last move wins. */
export const replay = (b: Board, moves: string): Replay => {
  const visited = new Set<number>([idx(b.size, b.start)]);
  let pos = b.start;
  let mask = 0;
  let won = false;
  for (let i = 0; i < moves.length; i++) {
    if (won) return { valid: false, won: false, moves: i, visited: [] };
    const r = slide(b, pos, moves[i] as Dir, mask);
    if (!r.moved) return { valid: false, won: false, moves: i, visited: [] };
    for (const p of r.path) visited.add(idx(b.size, p));
    pos = r.pos;
    mask = r.mask;
    won = r.won;
  }
  return {
    valid: won,
    won,
    moves: moves.length,
    visited: [...visited].sort((a, c) => a - c),
  };
};

export const stars = (moves: number, par: number): 1 | 2 | 3 =>
  moves <= par ? 3 : moves <= par + 2 ? 2 : 1;

export const formatTime = (seconds: number): string => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const shareText = (
  p: Puzzle,
  moves: number,
  seconds: number,
  streak: number
): string => {
  const st = stars(moves, p.par);
  const starLine = '★'.repeat(st) + '☆'.repeat(3 - st);
  const lines = [
    `Floe #${p.number} · ${prettyDate(p.dateKey)} · ${p.level.name}`,
    `${'🐟'.repeat(p.fish.length)} ${moves} slides (par ${p.par}) ${starLine}`,
    `⏱ ${formatTime(seconds)}${streak > 1 ? ` · 🔥 ${streak}-day streak` : ''}`,
  ];
  return lines.join('\n');
};

/** Leaderboard rank value: fewer slides first, then faster time. */
export const rankValue = (moves: number, seconds: number): number =>
  moves * 100_000 + Math.min(99_999, Math.max(0, Math.round(seconds)));

export const fromRankValue = (
  v: number
): { moves: number; seconds: number } => ({
  moves: Math.floor(v / 100_000),
  seconds: v % 100_000,
});

// ---------- streaks ----------

export type Streak = { current: number; best: number; last: string | null };

/** Applies a same-day solve on `day` to a streak. Solving the same day twice changes nothing. */
export const applySolve = (s: Streak, day: string): Streak => {
  if (s.last === day) return s;
  const current =
    s.last !== null && addDays(s.last, 1) === day ? s.current + 1 : 1;
  return { current, best: Math.max(s.best, current), last: day };
};

/** The streak to show today: it lapses once a whole day is missed. */
export const liveStreak = (s: Streak, today: string): number =>
  s.last === today || (s.last !== null && addDays(s.last, 1) === today)
    ? s.current
    : 0;
