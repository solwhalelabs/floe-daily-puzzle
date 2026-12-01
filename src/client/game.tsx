import './index.css';

import {
  StrictMode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  context,
  showLoginPrompt,
  showShareSheet,
  showToast,
} from '@devvit/web/client';
import {
  dateKeyOf,
  generate,
  prettyDate,
  shareText,
  type Dir,
  type Puzzle,
} from '../shared/floe.ts';
import type { DaySummary, MyResult, StateResponse } from '../shared/api.ts';
import {
  fetchState,
  localTutorialSeen,
  savePending,
  sendComment,
  sendFinish,
  sendStart,
  sendTutorialSeen,
  setLocalTutorialSeen,
  takePending,
} from './api.ts';
import { Board } from './components/Board.tsx';
import { Pad } from './components/Pad.tsx';
import { Result } from './components/Result.tsx';
import { Tutorial } from './components/Tutorial.tsx';
import { useControls, useFloe } from './hooks/useFloe.ts';

type Phase = 'loading' | 'tutorial' | 'play' | 'result';

type Outcome = {
  mine: MyResult;
  summary: DaySummary | null;
  streak: number;
  bestStreak: number;
  saved: boolean;
};

const Pips = ({ n }: { n: number }) => (
  <span className="pips" aria-label={`Difficulty ${n} of 5`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <i key={i} className={i <= n ? 'on' : ''} />
    ))}
  </span>
);

// The Devvit client context only exists inside Reddit; outside it (local preview) we play offline.
const contextUsername = (): string | undefined => {
  try {
    return context.username;
  } catch {
    return undefined;
  }
};

const toast = (text: string) => {
  try {
    showToast(text);
  } catch {
    /* outside Reddit there is no toast host */
  }
};

const Play = ({
  puzzle,
  practice,
  onFinish,
}: {
  puzzle: Puzzle;
  practice: boolean;
  onFinish: (moves: Dir[], seconds: number) => void;
}) => {
  const started = useRef(0);
  useEffect(() => {
    started.current = Date.now();
  }, []);
  const onWin = useCallback(
    (moves: Dir[]) => {
      const seconds = (Date.now() - started.current) / 1000;
      window.setTimeout(() => onFinish(moves, seconds), 650);
    },
    [onFinish]
  );
  const play = useFloe(puzzle, onWin);
  const ref = useControls(play.move, !play.won);
  const got = puzzle.fish.filter((_, i) => play.mask & (1 << i)).length;
  const allFish = got === puzzle.fish.length;

  return (
    <div className="screen play">
      <header className="topbar">
        <span className="brand">Floe</span>
        <span className="meta">
          #{puzzle.number} · {prettyDate(puzzle.dateKey)}{' '}
          {practice && '· practice'}
        </span>
        <Pips n={puzzle.level.pips} />
      </header>
      <div className="status" aria-live="polite">
        <span className={`chip ${allFish ? 'good' : ''}`}>
          Fish {got}/{puzzle.fish.length}
        </span>
        <span className="chip">Slides {play.moves.length}</span>
        <span className="chip">Par {puzzle.par}</span>
      </div>
      <div ref={ref} className="board-wrap">
        <Board
          board={puzzle}
          pip={play.pos}
          mask={play.mask}
          fishDelays={play.fishDelays}
          slideMs={play.slideMs}
          bump={play.bump}
          diving={play.won}
          label={`Floe ${puzzle.number}, ${puzzle.size} by ${puzzle.size}`}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {play.announce}
      </p>
      <p className="hint small">
        {allFish
          ? 'All fish caught. Slide into the ice hole.'
          : 'Collect every fish, then dive into the hole.'}
      </p>
      <Pad
        onDir={play.move}
        onUndo={play.undo}
        onRestart={play.restart}
        canUndo={play.moves.length > 0}
      />
    </div>
  );
};

export const App = () => {
  const [phase, setPhase] = useState<Phase>('loading');
  const [state, setState] = useState<StateResponse | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [practice, setPractice] = useState(false);
  const [round, setRound] = useState(0);
  const [commentState, setCommentState] = useState<'idle' | 'sending' | 'done'>(
    'idle'
  );

  const dateKey = state?.dateKey ?? dateKeyOf(new Date());
  const puzzle = useMemo(() => generate(dateKey), [dateKey]);
  const signedIn = Boolean(state?.username ?? contextUsername());
  const isToday = dateKey === (state?.today ?? dateKeyOf(new Date()));

  const showResult = (o: Outcome) => {
    setOutcome(o);
    setPhase('result');
  };

  useEffect(() => {
    const load = async () => {
      try {
        const s = await fetchState();
        setState(s);
        const pending = s.username && !s.mine ? takePending(s.dateKey) : null;
        if (pending) {
          const res = await sendFinish({ dateKey: s.dateKey, ...pending });
          showResult({ ...res, saved: res.saved });
          return;
        }
        if (s.commented) setCommentState('done');
        if (s.mine) {
          showResult({
            mine: s.mine,
            summary: s.summary,
            streak: s.streak,
            bestStreak: s.bestStreak,
            saved: true,
          });
          return;
        }
        setPhase(s.tutorialSeen || localTutorialSeen() ? 'play' : 'tutorial');
      } catch (err) {
        console.error('Could not reach the server; playing offline', err);
        setPhase(localTutorialSeen() ? 'play' : 'tutorial');
      }
    };
    void load();
  }, []);

  useEffect(() => {
    if (phase === 'play' && !practice && signedIn)
      void sendStart().catch(() => undefined);
  }, [phase, practice, signedIn]);

  const finishTutorial = () => {
    setLocalTutorialSeen();
    if (signedIn) void sendTutorialSeen().catch(() => undefined);
    setPhase('play');
  };

  const onFinish = useCallback(
    async (moves: Dir[], seconds: number) => {
      const route = moves.join('');
      const local: MyResult = {
        moves: moves.length,
        seconds: Math.max(1, Math.round(seconds)),
      };
      if (practice && outcome) {
        toast(`Practice run: ${local.moves} slides (par ${puzzle.par})`);
        setPhase('result');
        return;
      }
      if (!signedIn) savePending(dateKey, route, local.seconds);
      try {
        const res = await sendFinish({ dateKey, moves: route, seconds });
        showResult({
          mine: res.mine,
          summary: res.summary,
          streak: res.streak,
          bestStreak: res.bestStreak,
          saved: res.saved,
        });
      } catch (err) {
        console.error('finish failed', err);
        showResult({
          mine: local,
          summary: null,
          streak: 0,
          bestStreak: 0,
          saved: false,
        });
      }
    },
    [dateKey, outcome, practice, puzzle.par, signedIn]
  );

  const share = async () => {
    if (!outcome) return;
    const text = shareText(
      puzzle,
      outcome.mine.moves,
      outcome.mine.seconds,
      outcome.streak
    );
    try {
      await showShareSheet({ title: `Floe #${puzzle.number}`, text });
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        toast('Result copied');
      } catch {
        toast('Could not open sharing');
      }
    }
  };

  const comment = async () => {
    setCommentState('sending');
    try {
      const res = await sendComment();
      setCommentState('done');
      toast(
        res.alreadyCommented
          ? 'You already shared this floe in the thread'
          : 'Result posted in the results thread'
      );
    } catch (err) {
      console.error(err);
      setCommentState('idle');
      toast('Could not post the comment');
    }
  };

  if (phase === 'loading') {
    return (
      <div className="screen center">
        <span className="brand big">Floe</span>
      </div>
    );
  }
  if (phase === 'tutorial') return <Tutorial onDone={finishTutorial} />;
  if (phase === 'result' && outcome) {
    return (
      <Result
        puzzle={puzzle}
        mine={outcome.mine}
        summary={outcome.summary}
        streak={outcome.streak}
        bestStreak={outcome.bestStreak}
        signedIn={signedIn}
        isToday={isToday}
        saved={outcome.saved || Boolean(state?.mine)}
        onShare={() => void share()}
        onComment={() => void comment()}
        onSignIn={() => {
          try {
            showLoginPrompt();
          } catch {
            toast('Sign in on Reddit to keep your streak');
          }
        }}
        onReplay={() => {
          setPractice(true);
          setRound((r) => r + 1);
          setPhase('play');
        }}
        commentState={commentState}
      />
    );
  }
  return (
    <Play
      key={round}
      puzzle={puzzle}
      practice={practice}
      onFinish={(m, s) => void onFinish(m, s)}
    />
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
