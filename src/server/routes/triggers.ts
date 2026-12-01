import { Hono } from 'hono';
import { createDailyPost } from '../core/post.ts';

export const triggers = new Hono();

// On install and on every upgrade, make sure today's floe post exists (idempotent).
const ensureTodayPost = async (source: string) => {
  try {
    const post = await createDailyPost();
    return {
      status: 'success',
      message: `${source}: floe post ${post.id} (created: ${post.created})`,
    };
  } catch (error) {
    console.error(`[floe] ${source}: error creating post: ${error}`);
    return { status: 'error', message: 'Failed to create post' };
  }
};

triggers.post('/on-app-install', async (c) => {
  const res = await ensureTodayPost('install');
  return c.json(res, res.status === 'success' ? 200 : 400);
});

triggers.post('/on-app-upgrade', async (c) => {
  const res = await ensureTodayPost('upgrade');
  return c.json(res, res.status === 'success' ? 200 : 400);
});
