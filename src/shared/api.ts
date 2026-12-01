export type LeaderRow = { user: string; moves: number; seconds: number };

export type MyResult = { moves: number; seconds: number };

export type DaySummary = {
  dateKey: string;
  solvers: number;
  perfect: number;
  top: LeaderRow[];
  rank: number | null; // 1-based, null when not on the board
  dist: Record<string, number>; // slides -> players
  heat: number[]; // per tile, how many players' routes crossed it
};

export type StateResponse = {
  type: 'state';
  dateKey: string;
  today: string;
  username: string | null;
  tutorialSeen: boolean;
  streak: number;
  bestStreak: number;
  mine: MyResult | null;
  commented: boolean; // this player already posted their result comment for this floe
  solvers: number;
  summary: DaySummary | null; // present once the player has finished this floe
};

export type FinishRequest = { dateKey: string; moves: string; seconds: number };

export type FinishResponse = {
  type: 'finish';
  saved: boolean; // false for signed-out players or repeat solves
  firstSolve: boolean;
  mine: MyResult;
  streak: number;
  bestStreak: number;
  summary: DaySummary;
};

export type ErrorResponse = { status: 'error'; message: string };

export type CommentResponse = { ok: true; alreadyCommented: boolean };
