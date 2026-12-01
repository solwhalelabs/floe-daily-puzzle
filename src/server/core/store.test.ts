import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../shared/floe.ts';
import {
  backfillCommented,
  commentOnce,
  finish,
  getState,
  markStart,
  markTutorialSeen,
  type RedisLike,
} from './store.ts';

const fakeRedis = (): RedisLike => {
  const str = new Map<string, string>();
  const hash = new Map<string, Map<string, string>>();
  const zset = new Map<string, Map<string, number>>();
  const h = (k: string) => hash.get(k) ?? hash.set(k, new Map()).get(k)!;
  const z = (k: string) => zset.get(k) ?? zset.set(k, new Map()).get(k)!;
  const sorted = (k: string) =>
    [...z(k).entries()]
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => a.score - b.score || a.member.localeCompare(b.member));
  return {
    get: async (k) => str.get(k),
    set: async (k, v) => (str.set(k, v), 'OK'),
    hGet: async (k, f) => h(k).get(f),
    hSet: async (k, fv) => {
      for (const [f, v] of Object.entries(fv)) h(k).set(f, v);
      return Object.keys(fv).length;
    },
    hSetNX: async (k, f, v) => (h(k).has(f) ? 0 : (h(k).set(f, v), 1)),
    hGetAll: async (k) => Object.fromEntries(h(k)),
    hDel: async (k, fs) => fs.filter((f) => h(k).delete(f)).length,
    hIncrBy: async (k, f, by) => {
      const n = Number(h(k).get(f) ?? 0) + by;
      h(k).set(f, String(n));
      return n;
    },
    zAdd: async (k, ...ms) => {
      for (const m of ms) z(k).set(m.member, m.score);
      return ms.length;
    },
    zRange: async (k, start, stop) => sorted(k).slice(start, stop + 1),
    zRank: async (k, m) => {
      const i = sorted(k).findIndex((r) => r.member === m);
      return i < 0 ? undefined : i;
    },
    zCard: async (k) => z(k).size,
  };
};

const DAY = '2026-12-02';
const p = generate(DAY);
const best = p.solution.join('');

void test('a signed-in solve is saved once, ranked, and counted in the trail map', async () => {
  const r = fakeRedis();
  await markStart(r, DAY, 'alice', 1_000_000);
  const res = await finish(r, p, 'alice', best, 5, 1_000_000 + 42_000, DAY);
  assert.ok(!('error' in res));
  assert.equal(res.saved, true);
  assert.deepEqual(res.mine, { moves: p.par, seconds: 42 }); // server clock wins over the client value
  assert.equal(res.streak, 1);
  assert.equal(res.summary.solvers, 1);
  assert.equal(res.summary.perfect, 1);
  assert.equal(res.summary.rank, 1);
  assert.equal(res.summary.dist[String(p.par)], 1);
  assert.ok(res.summary.heat[p.start.y * p.size + p.start.x]! >= 1);

  const again = await finish(r, p, 'alice', best, 1, 1_000_000 + 99_000, DAY);
  assert.ok(!('error' in again));
  assert.equal(again.saved, false);
  assert.equal(again.mine.seconds, 42, 'first result stands');
  assert.equal(again.summary.solvers, 1);
});

void test('leaderboard orders by slides, then time', async () => {
  const r = fakeRedis();
  await finish(r, p, 'slow', best, 90, 0, DAY);
  await finish(r, p, 'fast', best, 30, 0, DAY);
  const state = await getState(r, p, DAY, 'slow');
  assert.deepEqual(
    state.summary?.top.map((t) => t.user),
    ['fast', 'slow']
  );
  assert.equal(state.summary?.rank, 2);
  assert.equal(state.solvers, 2);
});

void test('bad routes are rejected and signed-out solves are not stored', async () => {
  const r = fakeRedis();
  const bad = await finish(r, p, 'bob', 'U', 10, 0, DAY);
  assert.ok('error' in bad);
  const anon = await finish(r, p, null, best, 10, 0, DAY);
  assert.ok(!('error' in anon));
  assert.equal(anon.saved, false);
  assert.equal(anon.summary.solvers, 0);
});

void test('archive solves do not touch the streak; tutorial flag sticks', async () => {
  const r = fakeRedis();
  const res = await finish(r, p, 'carol', best, 10, 0, '2026-12-05');
  assert.ok(!('error' in res));
  assert.equal(res.saved, true);
  assert.equal(res.streak, 0);
  await markTutorialSeen(r, 'carol');
  const state = await getState(r, p, '2026-12-05', 'carol');
  assert.equal(state.tutorialSeen, true);
  assert.deepEqual(state.mine, { moves: p.par, seconds: 10 });
});

void test('a player can comment their result only once per floe, even after a reload', async () => {
  const r = fakeRedis();
  const posted: string[] = [];
  const poster = async (text: string) => {
    posted.push(text);
    return `t1_${posted.length}`;
  };
  assert.equal(await commentOnce(r, p, 'dana', DAY, poster), 'no-result');
  await finish(r, p, 'dana', best, 30, 0, DAY);
  assert.equal((await getState(r, p, DAY, 'dana')).commented, false);
  assert.equal(await commentOnce(r, p, 'dana', DAY, poster), 'posted');
  assert.equal(
    (await getState(r, p, DAY, 'dana')).commented,
    true,
    'state survives a reload'
  );
  assert.equal(await commentOnce(r, p, 'dana', DAY, poster), 'already');
  const twice = await Promise.all([
    commentOnce(r, p, 'erin', DAY, poster),
    finish(r, p, 'erin', best, 30, 0, DAY),
  ]);
  assert.ok(twice[0] === 'no-result' || twice[0] === 'posted');
  const race = await Promise.all([
    commentOnce(r, p, 'erin', DAY, poster),
    commentOnce(r, p, 'erin', DAY, poster),
  ]);
  assert.ok(
    race.filter((o) => o === 'posted').length <= 1,
    'parallel taps post at most one comment'
  );
  assert.equal(
    posted.filter((t) => t.startsWith('Floe')).length,
    posted.length
  );
  assert.equal(
    posted.length,
    1 +
      (twice[0] === 'posted' ? 1 : 0) +
      race.filter((o) => o === 'posted').length
  );
});

void test('a failed comment releases the claim so the player can retry', async () => {
  const r = fakeRedis();
  await finish(r, p, 'finn', best, 30, 0, DAY);
  const failing = async () => {
    throw new Error('network');
  };
  assert.equal(await commentOnce(r, p, 'finn', DAY, failing), 'failed');
  assert.equal((await getState(r, p, DAY, 'finn')).commented, false);
  assert.equal(
    await commentOnce(r, p, 'finn', DAY, async () => 't1_ok'),
    'posted'
  );
});

void test('a result comment posted before the record existed is found once and remembered', async () => {
  const r = fakeRedis();
  await finish(r, p, 'gus', best, 30, 0, DAY);
  let lookups = 0;
  const legacy = async () => {
    lookups++;
    return 't1_legacy';
  };
  assert.equal(await backfillCommented(r, DAY, 'gus', legacy), true);
  assert.equal((await getState(r, p, DAY, 'gus')).commented, true);
  assert.equal(await backfillCommented(r, DAY, 'gus', legacy), true);
  assert.equal(lookups, 1, 'thread is read only once');
  const posted: string[] = [];
  const out = await commentOnce(
    r,
    p,
    'gus',
    DAY,
    async (t) => (posted.push(t), 't1_new'),
    legacy
  );
  assert.equal(out, 'already');
  assert.equal(posted.length, 0, 'no duplicate after a reload');
});

void test('no earlier comment: checked once, then commenting works', async () => {
  const r = fakeRedis();
  await finish(r, p, 'hana', best, 30, 0, DAY);
  let lookups = 0;
  const none = async () => {
    lookups++;
    return null;
  };
  assert.equal(await backfillCommented(r, DAY, 'hana', none), false);
  assert.equal(await backfillCommented(r, DAY, 'hana', none), false);
  assert.equal(lookups, 1);
  assert.equal(
    await commentOnce(r, p, 'hana', DAY, async () => 't1_x', none),
    'posted'
  );
  assert.equal((await getState(r, p, DAY, 'hana')).commented, true);
  const broken = async () => {
    throw new Error('api down');
  };
  assert.equal(
    await backfillCommented(r, DAY, 'ivy', broken),
    false,
    'read errors are not cached'
  );
});
