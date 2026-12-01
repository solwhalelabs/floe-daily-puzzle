import {
  applySolve,
  fromRankValue,
  generate,
  liveStreak,
  rankValue,
  replay,
  shareText,
  stars,
  type Puzzle,
  type Streak,
} from '../../shared/floe.ts';
import type {
  DaySummary,
  FinishResponse,
  MyResult,
  StateResponse,
} from '../../shared/api.ts';

/** The subset of the Devvit Redis client that Floe uses (kept small so it can be faked in tests). */
export type RedisLike = {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<string>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hDel(key: string, fields: string[]): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  zAdd(
    key: string,
    ...members: { member: string; score: number }[]
  ): Promise<number>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options?: { by: 'rank' }
  ): Promise<{ member: string; score: number }[]>;
  zRank(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
};

const K = {
  post: (day: string) => `floe:post:${day}`,
  start: (day: string) => `floe:start:${day}`,
  result: (day: string) => `floe:result:${day}`,
  lb: (day: string) => `floe:lb:${day}`,
  dist: (day: string) => `floe:dist:${day}`,
  heat: (day: string) => `floe:heat:${day}`,
  stats: (day: string) => `floe:stats:${day}`,
  commented: (day: string) => `floe:commented:${day}`,
  commentChecked: (day: string) => `floe:commentchecked:${day}`,
  user: (name: string) => `floe:user:${name}`,
};

const MAX_SECONDS = 99_999;
const TOP_N = 5;

const readStreak = (h: Record<string, string>): Streak => ({
  current: Number(h.streak ?? 0) || 0,
  best: Number(h.bestStreak ?? 0) || 0,
  last: h.lastSolve ?? null,
});

const parseResult = (raw: string | undefined): MyResult | null => {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { moves?: unknown; seconds?: unknown };
    return typeof v.moves === 'number' && typeof v.seconds === 'number'
      ? { moves: v.moves, seconds: v.seconds }
      : null;
  } catch {
    return null;
  }
};

export const postIdFor = (r: RedisLike, day: string) => r.get(K.post(day));
export const rememberPost = (r: RedisLike, day: string, postId: string) =>
  r.set(K.post(day), postId);

export const summary = async (
  r: RedisLike,
  p: Puzzle,
  user: string | null
): Promise<DaySummary> => {
  const day = p.dateKey;
  const [stats, topRaw, dist, heatRaw, rank] = await Promise.all([
    r.hGetAll(K.stats(day)),
    r.zRange(K.lb(day), 0, TOP_N - 1, { by: 'rank' }),
    r.hGetAll(K.dist(day)),
    r.hGetAll(K.heat(day)),
    user ? r.zRank(K.lb(day), user) : Promise.resolve(undefined),
  ]);
  const heat = Array.from(
    { length: p.size * p.size },
    (_, i) => Number(heatRaw[String(i)] ?? 0) || 0
  );
  const distOut: Record<string, number> = {};
  for (const [k, v] of Object.entries(dist)) distOut[k] = Number(v) || 0;
  return {
    dateKey: day,
    solvers: Number(stats.solvers ?? 0) || 0,
    perfect: Number(stats.perfect ?? 0) || 0,
    top: topRaw.map((row) => ({
      user: row.member,
      ...fromRankValue(row.score),
    })),
    rank: rank === undefined ? null : rank + 1,
    dist: distOut,
    heat,
  };
};

export const getState = async (
  r: RedisLike,
  p: Puzzle,
  today: string,
  user: string | null
): Promise<StateResponse> => {
  const [userHash, mineRaw, stats, commented] = await Promise.all([
    user
      ? r.hGetAll(K.user(user))
      : Promise.resolve({} as Record<string, string>),
    user ? r.hGet(K.result(p.dateKey), user) : Promise.resolve(undefined),
    r.hGetAll(K.stats(p.dateKey)),
    user ? r.hGet(K.commented(p.dateKey), user) : Promise.resolve(undefined),
  ]);
  const streak = readStreak(userHash);
  const mine = parseResult(mineRaw);
  return {
    type: 'state',
    dateKey: p.dateKey,
    today,
    username: user,
    tutorialSeen: userHash.tutorial === '1',
    streak: liveStreak(streak, today),
    bestStreak: streak.best,
    mine,
    commented: commented !== undefined,
    solvers: Number(stats.solvers ?? 0) || 0,
    summary: mine ? await summary(r, p, user) : null,
  };
};

/** Records when a signed-in player first opened this floe, so times come from the server clock. */
export const markStart = async (
  r: RedisLike,
  day: string,
  user: string,
  nowMs: number
) => {
  await r.hSetNX(K.start(day), user, String(nowMs));
};

export const markTutorialSeen = async (r: RedisLike, user: string) => {
  await r.hSet(K.user(user), { tutorial: '1' });
};

export type FinishError = { error: string };

export const finish = async (
  r: RedisLike,
  p: Puzzle,
  user: string | null,
  moves: string,
  clientSeconds: number,
  nowMs: number,
  today: string
): Promise<FinishResponse | FinishError> => {
  const result = replay(p, moves);
  if (!result.valid) return { error: 'That route does not finish this floe.' };

  let seconds = Math.min(
    MAX_SECONDS,
    Math.max(1, Math.round(Number(clientSeconds) || 1))
  );
  if (user) {
    const started = Number(await r.hGet(K.start(p.dateKey), user));
    if (started > 0 && nowMs >= started) {
      seconds = Math.min(
        MAX_SECONDS,
        Math.max(1, Math.round((nowMs - started) / 1000))
      );
    }
  }
  const mine: MyResult = { moves: result.moves, seconds };

  if (!user) {
    return {
      type: 'finish',
      saved: false,
      firstSolve: false,
      mine,
      streak: 0,
      bestStreak: 0,
      summary: await summary(r, p, null),
    };
  }

  const first =
    (await r.hSetNX(K.result(p.dateKey), user, JSON.stringify(mine))) === 1;
  let streak = readStreak(await r.hGetAll(K.user(user)));
  let recorded = mine;
  if (first) {
    const perfect = stars(mine.moves, p.par) === 3;
    const writes: Promise<unknown>[] = [
      r.zAdd(K.lb(p.dateKey), {
        member: user,
        score: rankValue(mine.moves, mine.seconds),
      }),
      r.hIncrBy(K.dist(p.dateKey), String(mine.moves), 1),
      r.hIncrBy(K.stats(p.dateKey), 'solvers', 1),
      r.hIncrBy(K.user(user), 'solved', 1),
      ...result.visited.map((cell) =>
        r.hIncrBy(K.heat(p.dateKey), String(cell), 1)
      ),
    ];
    if (perfect) {
      writes.push(r.hIncrBy(K.stats(p.dateKey), 'perfect', 1));
      writes.push(r.hIncrBy(K.user(user), 'perfect', 1));
    }
    if (p.dateKey === today) {
      streak = applySolve(streak, today);
      writes.push(
        r.hSet(K.user(user), {
          streak: String(streak.current),
          bestStreak: String(streak.best),
          lastSolve: today,
        })
      );
    }
    await Promise.all(writes);
  } else {
    recorded = parseResult(await r.hGet(K.result(p.dateKey), user)) ?? mine;
  }

  return {
    type: 'finish',
    saved: first,
    firstSolve: first,
    mine: recorded,
    streak: liveStreak(streak, today),
    bestStreak: streak.best,
    summary: await summary(r, p, user),
  };
};

/** Puzzle for a post: the post's own date when known, otherwise today's floe. */
export const puzzleFor = (
  postDateKey: string | undefined,
  today: string
): Puzzle => generate(postDateKey ?? today);

/**
 * Claims the one result comment a player may post per floe. Returns false when
 * this player already commented (or a comment is in flight) for this day.
 */
export const claimComment = async (
  r: RedisLike,
  day: string,
  user: string
): Promise<boolean> =>
  (await r.hSetNX(K.commented(day), user, 'pending')) === 1;

/** Records the posted comment id, or releases the claim when posting failed. */
export const settleComment = async (
  r: RedisLike,
  day: string,
  user: string,
  commentId: string | null
) => {
  if (commentId) await r.hSet(K.commented(day), { [user]: commentId });
  else await r.hDel(K.commented(day), [user]);
};

/** Looks for a result comment this player already left in the thread; returns its id. */
export type FindExistingComment = () => Promise<string | null>;

/**
 * Makes sure a result comment posted before the per-player record existed (or
 * by hand) is remembered. Looks in the thread at most once per player per floe.
 * Returns true when the player has a result comment for this floe.
 */
export const backfillCommented = async (
  r: RedisLike,
  day: string,
  user: string,
  findExisting: FindExistingComment
): Promise<boolean> => {
  if ((await r.hGet(K.commented(day), user)) !== undefined) return true;
  if ((await r.hGet(K.commentChecked(day), user)) !== undefined) return false;
  let found: string | null;
  try {
    found = await findExisting();
  } catch (error) {
    console.error(`[floe] could not read the results thread: ${error}`);
    return false; // try again next time
  }
  if (found) {
    console.log(
      `[floe] remembered an earlier result comment ${found} for ${day}`
    );
    await r.hSetNX(K.commented(day), user, found);
    return true;
  }
  await r.hSet(K.commentChecked(day), { [user]: '1' });
  return false;
};

export type CommentOutcome = 'posted' | 'already' | 'no-result' | 'failed';

/**
 * Posts a player's result comment at most once per floe. `post` receives the
 * comment text and returns the new comment id (or throws).
 */
export const commentOnce = async (
  r: RedisLike,
  p: Puzzle,
  user: string,
  today: string,
  post: (text: string) => Promise<string>,
  findExisting?: FindExistingComment
): Promise<CommentOutcome> => {
  const state = await getState(r, p, today, user);
  if (!state.mine) return 'no-result';
  if (state.commented) return 'already';
  if (
    findExisting &&
    (await backfillCommented(r, p.dateKey, user, findExisting))
  )
    return 'already';
  if (!(await claimComment(r, p.dateKey, user))) return 'already';
  try {
    const id = await post(
      shareText(p, state.mine.moves, state.mine.seconds, state.streak)
    );
    await settleComment(r, p.dateKey, user, id);
    return 'posted';
  } catch (error) {
    console.error(`[floe] comment failed: ${error}`);
    await settleComment(r, p.dateKey, user, null);
    return 'failed';
  }
};
