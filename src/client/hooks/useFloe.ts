import { useCallback, useEffect, useRef, useState } from 'react';
import { slide, type Board, type Dir, type Pos } from '../../shared/floe.ts';

const STEP_MS = 70;
const DIR_WORD: Record<Dir, string> = {
  U: 'up',
  D: 'down',
  L: 'left',
  R: 'right',
};

type Snapshot = { pos: Pos; mask: number };

export type FloePlay = {
  pos: Pos;
  mask: number;
  moves: Dir[];
  won: boolean;
  busy: boolean;
  slideMs: number;
  bump: number;
  fishDelays: Record<number, number>;
  announce: string; // screen reader description of the last action
  move: (d: Dir) => void;
  undo: () => void;
  restart: () => void;
};

/** Local play state for one board: sliding, undo, restart and win detection. */
export const useFloe = (
  board: Board,
  onWin?: (moves: Dir[]) => void
): FloePlay => {
  const [pos, setPos] = useState<Pos>(board.start);
  const [mask, setMask] = useState(0);
  const [moves, setMoves] = useState<Dir[]>([]);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [won, setWon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slideMs, setSlideMs] = useState(0);
  const [bump, setBump] = useState(0);
  const [fishDelays, setFishDelays] = useState<Record<number, number>>({});
  const [announce, setAnnounce] = useState('');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const move = useCallback(
    (d: Dir) => {
      if (busy || won) return;
      const r = slide(board, pos, d, mask);
      if (!r.moved) {
        setBump((b) => b + 1);
        setAnnounce(`Pip can't slide ${DIR_WORD[d]}, something is in the way.`);
        return;
      }
      const delays: Record<number, number> = {};
      board.fish.forEach((f, i) => {
        if (mask & (1 << i)) return;
        const step = r.path.findIndex((p) => p.x === f.x && p.y === f.y);
        if (step >= 0) delays[i] = (step + 1) * STEP_MS;
      });
      const ms = r.path.length * STEP_MS + 40;
      const caught = Object.keys(delays).length;
      const tiles = r.path.length === 1 ? '1 tile' : `${r.path.length} tiles`;
      setAnnounce(
        r.won
          ? 'Pip dove into the ice hole. Floe complete!'
          : `Slid ${DIR_WORD[d]} ${tiles}${caught ? `, caught ${caught === 1 ? 'a fish' : `${caught} fish`}` : ''}.`
      );
      const nextMoves = [...moves, d];
      setFishDelays(delays);
      setSlideMs(ms);
      setHistory((h) => [...h, { pos, mask }]);
      setPos(r.pos);
      setMask(r.mask);
      setMoves(nextMoves);
      setBusy(true);
      timer.current = window.setTimeout(() => {
        setBusy(false);
        if (r.won) {
          setWon(true);
          onWin?.(nextMoves);
        }
      }, ms);
    },
    [board, busy, mask, moves, onWin, pos, won]
  );

  const undo = useCallback(() => {
    if (busy || won || history.length === 0) return;
    const last = history[history.length - 1]!;
    setSlideMs(120);
    setFishDelays({});
    setPos(last.pos);
    setMask(last.mask);
    setHistory((h) => h.slice(0, -1));
    setMoves((m) => m.slice(0, -1));
    setAnnounce('Undid the last slide.');
  }, [busy, history, won]);

  const restart = useCallback(() => {
    if (busy || won) return;
    setSlideMs(160);
    setFishDelays({});
    setPos(board.start);
    setMask(0);
    setHistory([]);
    setMoves([]);
    setAnnounce('Started over.');
  }, [board.start, busy, won]);

  return {
    pos,
    mask,
    moves,
    won,
    busy,
    slideMs,
    bump,
    fishDelays,
    announce,
    move,
    undo,
    restart,
  };
};

/** Arrow keys / WASD and swipes on a target element. */
export const useControls = (onDir: (d: Dir) => void, enabled: boolean) => {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const keys: Record<string, Dir> = {
      ArrowUp: 'U',
      ArrowDown: 'D',
      ArrowLeft: 'L',
      ArrowRight: 'R',
      w: 'U',
      s: 'D',
      a: 'L',
      d: 'R',
    };
    const onKey = (e: KeyboardEvent) => {
      const d = keys[e.key];
      if (d) {
        e.preventDefault();
        onDir(d);
      }
    };
    window.addEventListener('keydown', onKey);
    const el = ref.current;
    let start: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      onDir(
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U'
      );
    };
    el?.addEventListener('pointerdown', down);
    el?.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('keydown', onKey);
      el?.removeEventListener('pointerdown', down);
      el?.removeEventListener('pointerup', up);
    };
  }, [enabled, onDir]);
  return ref;
};
