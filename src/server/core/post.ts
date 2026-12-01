import { media, reddit, redis } from '@devvit/web/server';
import { isT3 } from '@devvit/web/shared';
import { dateKeyOf, generate, prettyDate } from '../../shared/floe.ts';
import { postIdFor, rememberPost } from './store.ts';
import { SHARE_CARD_DATA_URL } from './shareCard.ts';

const threadKey = (postId: string) => `floe:thread:${postId}`;
const styledKey = (postId: string) => `floe:styled:${postId}`;
const SHARE_IMAGE_KEY = 'floe:shareImageUrl';
const NIGHT = '#0D2233FF';

/** Uploads the share card to Reddit once and caches its URL. */
const shareImageUrl = async (): Promise<string | undefined> => {
  const cached = await redis.get(SHARE_IMAGE_KEY);
  if (cached) return cached;
  try {
    const uploaded = await media.upload({
      url: SHARE_CARD_DATA_URL,
      type: 'image',
    });
    await redis.set(SHARE_IMAGE_KEY, uploaded.mediaUrl);
    console.log(`[floe] uploaded share card: ${uploaded.mediaUrl}`);
    return uploaded.mediaUrl;
  } catch (error) {
    console.error(`[floe] share card upload failed: ${error}`);
    return undefined;
  }
};

const postStyles = async () => {
  const url = await shareImageUrl();
  return {
    backgroundColor: NIGHT,
    backgroundColorDark: NIGHT,
    ...(url ? { shareImageUrl: url } : {}),
  };
};

/** Gives posts made before the share card existed the same styles (once). */
const restylePost = async (postId: string) => {
  if (!isT3(postId) || (await redis.get(styledKey(postId)))) return;
  try {
    const styles = await postStyles();
    const post = await reddit.getPostById(postId);
    await post.setCustomPostStyles(styles);
    if (styles.shareImageUrl) await redis.set(styledKey(postId), '1');
    console.log(`[floe] restyled ${postId}`);
  } catch (error) {
    console.error(`[floe] could not restyle ${postId}: ${error}`);
  }
};

export const resultsThreadFor = (postId: string) =>
  redis.get(threadKey(postId));

/** Posts and pins the results thread (app account). Safe to retry. */
const pinResultsThread = async (postId: string, number: number) => {
  if (!isT3(postId)) return;
  const existing = await redis.get(threadKey(postId));
  if (existing) {
    console.log(`[floe] results thread for ${postId}: ${existing}`);
    return;
  }
  try {
    const thread = await reddit.submitComment({
      id: postId,
      text: `Floe #${number} results thread. Reply here with your result, or use "Comment my result" at the end of the game. Please keep routes out of top-level comments so nobody gets spoiled.`,
    });
    await thread.distinguish(true);
    await redis.set(threadKey(postId), thread.id);
    console.log(`[floe] pinned results thread ${thread.id} on ${postId}`);
  } catch (error) {
    console.error(
      `[floe] could not pin the results thread on ${postId}: ${error}`
    );
  }
};

/** Creates the floe post for `day` (once per day) with a pinned results thread. */
export const createDailyPost = async (day: string = dateKeyOf(new Date())) => {
  const existing = await postIdFor(redis, day);
  if (existing) {
    console.log(`[floe] post for ${day} already exists: ${existing}`);
    await pinResultsThread(existing, generate(day).number);
    await restylePost(existing);
    return { id: existing, created: false };
  }

  const p = generate(day);
  const styles = await postStyles();
  const post = await reddit.submitCustomPost({
    title: `Floe #${p.number} · ${prettyDate(day)} · ${p.level.name}`,
    postData: { dateKey: day },
    styles,
    textFallback: {
      text: `Floe #${p.number}: slide Pip across the ice, collect every fish and dive into the hole. Open this post in the Reddit app or on reddit.com to play.`,
    },
  });
  await rememberPost(redis, day, post.id);
  if (styles.shareImageUrl) await redis.set(styledKey(post.id), '1');
  console.log(`[floe] created post ${post.id} for ${day}: ${post.permalink}`);

  await pinResultsThread(post.id, p.number);
  return { id: post.id, created: true };
};
