import { Hono } from 'hono';
import { context, reddit, redis, type Comment } from '@devvit/web/server';
import { isT1, isT3 } from '@devvit/web/shared';
import { dateKeyOf, isDateKey, isMoveString } from '../../shared/floe.ts';
import type {
  CommentResponse,
  ErrorResponse,
  FinishRequest,
} from '../../shared/api.ts';
import {
  backfillCommented,
  commentOnce,
  finish,
  getState,
  markStart,
  markTutorialSeen,
  puzzleFor,
} from '../core/store.ts';
import { resultsThreadFor } from '../core/post.ts';

export const api = new Hono();

const postDay = (): string | undefined => {
  const d = context.postData?.dateKey;
  return isDateKey(d) ? d : undefined;
};

/** Finds a reply by `user` under the pinned results thread that holds a Floe #N result. */
const existingResultComment =
  (postId: string, user: string, number: number) =>
  async (): Promise<string | null> => {
    const threadId = await resultsThreadFor(postId);
    if (!isT3(postId) || !isT1(threadId)) return null;
    const me = user.toLowerCase();
    const isMine = (c: Comment) =>
      c.authorName.toLowerCase() === me &&
      c.body.trimStart().startsWith(`Floe #${number} `);
    const listed = await reddit
      .getComments({ postId, commentId: threadId, depth: 2, limit: 500 })
      .all();
    for (const c of listed) {
      if (c.id === threadId) {
        const mine = (await c.replies.all()).find(isMine);
        if (mine) return mine.id;
      } else if (c.parentId === threadId && isMine(c)) {
        return c.id;
      }
    }
    return null;
  };

const fail = (message: string) =>
  ({ status: 'error', message }) satisfies ErrorResponse;

api.get('/state', async (c) => {
  try {
    const today = dateKeyOf(new Date());
    const p = puzzleFor(postDay(), today);
    const user = context.username ?? null;
    const state = await getState(redis, p, today, user);
    if (user && state.mine && !state.commented && context.postId) {
      state.commented = await backfillCommented(
        redis,
        p.dateKey,
        user,
        existingResultComment(context.postId, user, p.number)
      );
    }
    return c.json(state);
  } catch (error) {
    console.error(`state failed: ${error}`);
    return c.json(fail('Could not load the floe'), 500);
  }
});

api.post('/start', async (c) => {
  const user = context.username;
  if (user) {
    const p = puzzleFor(postDay(), dateKeyOf(new Date()));
    await markStart(redis, p.dateKey, user, Date.now());
  }
  return c.json({ ok: true });
});

api.post('/tutorial', async (c) => {
  if (context.username) await markTutorialSeen(redis, context.username);
  return c.json({ ok: true });
});

api.post('/finish', async (c) => {
  let body: Partial<FinishRequest>;
  try {
    body = await c.req.json<Partial<FinishRequest>>();
  } catch {
    return c.json(fail('Bad request'), 400);
  }
  if (!isMoveString(body.moves)) return c.json(fail('Bad route'), 400);
  const today = dateKeyOf(new Date());
  const p = puzzleFor(postDay(), today);
  if (body.dateKey !== p.dateKey)
    return c.json(fail('This post holds a different floe'), 400);
  const res = await finish(
    redis,
    p,
    context.username ?? null,
    body.moves,
    Number(body.seconds) || 1,
    Date.now(),
    today
  );
  if ('error' in res) return c.json(fail(res.error), 400);
  return c.json(res);
});

// Posts the player's saved result as a reply to the pinned results thread, as the player.
api.post('/comment', async (c) => {
  const user = context.username;
  const { postId } = context;
  if (!user || !postId) return c.json(fail('Sign in to comment'), 401);
  const today = dateKeyOf(new Date());
  const p = puzzleFor(postDay(), today);
  const threadId = await resultsThreadFor(postId);
  const outcome = await commentOnce(
    redis,
    p,
    user,
    today,
    async (text) => {
      const comment = await reddit.submitComment({
        id: isT1(threadId) ? threadId : postId,
        text: text.replace(/\n/g, '  \n'),
        runAs: 'USER',
      });
      return comment.id;
    },
    existingResultComment(postId, user, p.number)
  );
  if (outcome === 'no-result')
    return c.json(fail('Finish the floe first'), 400);
  if (outcome === 'failed')
    return c.json(fail('Could not post the comment'), 500);
  return c.json<CommentResponse>({
    ok: true,
    alreadyCommented: outcome === 'already',
  });
});
