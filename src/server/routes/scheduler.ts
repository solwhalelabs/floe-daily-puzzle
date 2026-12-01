import { Hono } from 'hono';
import { createDailyPost } from '../core/post.ts';

export const scheduler = new Hono();

// Runs every day at 00:05 UTC (see devvit.json) and posts the new floe.
scheduler.post('/daily-floe', async (c) => {
  try {
    const post = await createDailyPost();
    console.log(`Daily floe post ${post.id} (created: ${post.created})`);
  } catch (error) {
    console.error(`Daily floe post failed: ${error}`);
  }
  return c.json({ status: 'ok' }, 200);
});
