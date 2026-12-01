import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  applySolve,
  dateKeyOf,
  fromRankValue,
  generate,
  isDateKey,
  isMoveString,
  LEVELS,
  liveStreak,
  msUntilNextDay,
  prettyDate,
  puzzleNumber,
  rankValue,
  replay,
  shareText,
  slide,
  solve,
  stars,
  weekdayIndex,
  type Board,
  type Tile,
} from './floe.ts';

const board = (rows: string[]): Board => {
  const size = rows.length;
  const tiles: Tile[] = [];
  const fish: Board['fish'] = [];
  let start = { x: 0, y: 0 };
  let hole = { x: 0, y: 0 };
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === 'S') start = { x, y };
      if (ch === 'f') fish.push({ x, y });
      if (ch === 'o') hole = { x, y };
      tiles.push(ch === '#' || ch === '*' || ch === 'o' ? ch : '.');
    })
  );
  return { size, tiles, start, hole, fish };
};

void test('dates: keys, numbering, weekdays and labels', () => {
  assert.equal(
    dateKeyOf(new Date(Date.UTC(2026, 11, 1, 23, 59))),
    '2026-12-01'
  );
  assert.equal(puzzleNumber('2026-11-30'), 1);
  assert.equal(puzzleNumber('2026-12-07'), 8);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(weekdayIndex('2026-11-30'), 0); // Monday
  assert.equal(weekdayIndex('2026-12-06'), 6); // Sunday
  assert.equal(prettyDate('2026-12-01'), 'Tue 1 Dec');
  assert.ok(isDateKey('2026-12-01'));
  assert.ok(!isDateKey('2026-12-1'));
  assert.ok(!isDateKey(42));
  assert.equal(
    msUntilNextDay(new Date(Date.UTC(2026, 11, 1, 23, 0))),
    3_600_000
  );
});

void test('slide stops at rocks, edges, snowdrifts and the hole, and collects fish on the way', () => {
  const b = board(['S.f.#.', '......', '..*...', '......', '......', '..o...']);
  const r = slide(b, b.start, 'R', 0);
  assert.deepEqual(r.pos, { x: 3, y: 0 });
  assert.equal(r.mask, 1);
  assert.equal(r.path.length, 3);
  assert.equal(slide(b, b.start, 'U', 0).moved, false);
  assert.equal(slide(b, b.start, 'L', 0).moved, false);
  // snowdrift stops the slide on the drift
  assert.deepEqual(slide(b, { x: 2, y: 0 }, 'D', 1).pos, { x: 2, y: 2 });
  // the hole stops a slide and wins only with every fish
  const fromSnow = slide(b, { x: 2, y: 3 }, 'D', 0);
  assert.deepEqual(fromSnow.pos, { x: 2, y: 5 });
  assert.equal(fromSnow.won, false);
  assert.equal(slide(b, { x: 2, y: 3 }, 'D', 1).won, true);
});

void test('solver finds the fewest slides and reports unsolvable boards', () => {
  const b = board(['S.f.#.', '......', '..*...', '......', '......', '..o...']);
  // R (to x3, fish), L... the solver must find an optimal route; check it replays.
  const sol = solve(b);
  assert.ok(sol);
  assert.ok(replay(b, sol.join('')).valid);
  const blocked = board([
    'S#....',
    '##....',
    '......',
    '......',
    '.f....',
    '.....o',
  ]);
  assert.equal(solve(blocked), null);
});

void test('replay checks every move and rejects moves after the win', () => {
  const b = board(['S....o', '......', '......', '......', '......', '......']);
  assert.deepEqual(replay(b, 'R').valid, true);
  assert.equal(replay(b, 'R').moves, 1);
  assert.equal(replay(b, 'RL').valid, false); // move after the win
  assert.equal(replay(b, 'U').valid, false); // no-op move
  assert.equal(replay(b, 'D').valid, false); // never reaches the hole
  assert.deepEqual(replay(b, 'R').visited, [0, 1, 2, 3, 4, 5]);
  assert.ok(isMoveString('UDLR'));
  assert.ok(!isMoveString(''));
  assert.ok(!isMoveString('UX'));
  assert.ok(!isMoveString('U'.repeat(301)));
});

void test('daily generation is deterministic, solvable and on the weekly difficulty curve', () => {
  let key = '2026-11-30';
  for (let i = 0; i < 120; i++) {
    const a = generate(key);
    const b = generate(key);
    assert.deepEqual(a, b, `same puzzle for everyone on ${key}`);
    const level = LEVELS[weekdayIndex(key)]!;
    assert.equal(a.size, level.size);
    assert.equal(a.fish.length, level.fish);
    assert.ok(
      a.par >= level.par[0] && a.par <= level.par[1],
      `par in range on ${key}`
    );
    const r = replay(a, a.solution.join(''));
    assert.ok(r.valid, `solution replays on ${key}`);
    assert.equal(solve(a)?.length, a.par, 'par is optimal');
    key = addDays(key, 1);
  }
  assert.notDeepEqual(
    generate('2026-12-01').tiles,
    generate('2026-12-08').tiles
  );
});

void test('stars, rank values and share text', () => {
  assert.equal(stars(7, 7), 3);
  assert.equal(stars(9, 7), 2);
  assert.equal(stars(10, 7), 1);
  const v = rankValue(8, 75);
  assert.deepEqual(fromRankValue(v), { moves: 8, seconds: 75 });
  assert.ok(
    rankValue(8, 999) < rankValue(9, 1),
    'fewer slides always rank first'
  );
  const p = generate('2026-12-02');
  const text = shareText(p, p.par, 72, 4);
  assert.match(text, /^Floe #3 · Wed 2 Dec/);
  assert.match(text, /★★★/);
  assert.match(text, /4-day streak/);
  assert.ok(!/[UDLR]{3,}/.test(text), 'no route spoilers');
});

void test('streaks grow on consecutive days and lapse after a missed day', () => {
  let s = { current: 0, best: 0, last: null as string | null };
  s = applySolve(s, '2026-12-01');
  s = applySolve(s, '2026-12-02');
  s = applySolve(s, '2026-12-02');
  assert.deepEqual(s, { current: 2, best: 2, last: '2026-12-02' });
  assert.equal(liveStreak(s, '2026-12-03'), 2);
  assert.equal(liveStreak(s, '2026-12-04'), 0);
  s = applySolve(s, '2026-12-05');
  assert.deepEqual(s, { current: 1, best: 2, last: '2026-12-05' });
});

void test('every week ramps from calm Monday to blizzard Sunday', () => {
  const pars: number[][] = [[], [], [], [], [], [], []];
  for (let w = 0; w < 26; w++) {
    let prevSize = 0;
    let prevFish = 0;
    for (let d = 0; d < 7; d++) {
      const p = generate(addDays('2026-11-30', w * 7 + d));
      assert.ok(
        p.size >= prevSize && p.fish.length >= prevFish,
        'board never shrinks within a week'
      );
      prevSize = p.size;
      prevFish = p.fish.length;
      pars[d]!.push(p.par);
    }
  }
  const avg = pars.map((xs) => xs.reduce((a, b) => a + b, 0) / xs.length);
  for (let d = 1; d < 7; d++)
    assert.ok(avg[d]! > avg[d - 1]!, `average par rises on weekday ${d}`);
});
