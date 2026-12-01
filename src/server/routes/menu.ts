import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post.ts';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createDailyPost();
    return c.json<UiResponse>(
      post.created
        ? {
            navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
          }
        : { showToast: "Today's floe is already posted" },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      { showToast: 'Could not create the floe post' },
      400
    );
  }
});
