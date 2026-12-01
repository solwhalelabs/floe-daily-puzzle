import type {
  CommentResponse,
  ErrorResponse,
  FinishRequest,
  FinishResponse,
  StateResponse,
} from '../shared/api.ts';

const isError = (v: unknown): v is ErrorResponse =>
  typeof v === 'object' && v !== null && 'status' in v && v.status === 'error';

const call = async <T>(path: string, body?: unknown): Promise<T> => {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data: unknown = await res.json();
  if (!res.ok || isError(data)) {
    throw new Error(isError(data) ? data.message : `HTTP ${res.status}`);
  }
  return data as T;
};

export const fetchState = () => call<StateResponse>('/api/state');
export const sendStart = () => call<{ ok: boolean }>('/api/start', {});
export const sendTutorialSeen = () =>
  call<{ ok: boolean }>('/api/tutorial', {});
export const sendFinish = (req: FinishRequest) =>
  call<FinishResponse>('/api/finish', req);
export const sendComment = () => call<CommentResponse>('/api/comment', {});

// A signed-out player's finished route, kept so it can be saved after they sign in.
const pendingKey = (day: string) => `floe:pending:${day}`;
export const savePending = (day: string, moves: string, seconds: number) => {
  try {
    localStorage.setItem(pendingKey(day), JSON.stringify({ moves, seconds }));
  } catch {
    /* storage can be unavailable in some webviews */
  }
};
export const takePending = (
  day: string
): { moves: string; seconds: number } | null => {
  try {
    const raw = localStorage.getItem(pendingKey(day));
    if (!raw) return null;
    localStorage.removeItem(pendingKey(day));
    const v: unknown = JSON.parse(raw);
    if (
      typeof v === 'object' &&
      v !== null &&
      'moves' in v &&
      'seconds' in v &&
      typeof v.moves === 'string' &&
      typeof v.seconds === 'number'
    ) {
      return { moves: v.moves, seconds: v.seconds };
    }
  } catch {
    /* ignore */
  }
  return null;
};

export const localTutorialSeen = (): boolean => {
  try {
    return localStorage.getItem('floe:tutorial') === '1';
  } catch {
    return false;
  }
};
export const setLocalTutorialSeen = () => {
  try {
    localStorage.setItem('floe:tutorial', '1');
  } catch {
    /* ignore */
  }
};
