import { useEffect, useState } from 'react';
import {
  formatTime,
  msUntilNextDay,
  stars,
  type Puzzle,
} from '../../shared/floe.ts';
import type { DaySummary, MyResult } from '../../shared/api.ts';
import { Board } from './Board.tsx';
import { PipArt } from './Art.tsx';

const TITLES = ['', 'Pip made it home', 'Smooth sliding', 'Perfect floe'];

const useCountdown = () => {
  const [ms, setMs] = useState(() => msUntilNextDay(new Date()));
  useEffect(() => {
    const t = window.setInterval(
      () => setMs(msUntilNextDay(new Date())),
      30_000
    );
    return () => window.clearInterval(t);
  }, []);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${String(m).padStart(2, '0')}m`;
};

export type ResultProps = {
  puzzle: Puzzle;
  mine: MyResult;
  summary: DaySummary | null;
  streak: number;
  bestStreak: number;
  signedIn: boolean;
  isToday: boolean;
  saved: boolean;
  onShare: () => void;
  onComment: () => void;
  onSignIn: () => void;
  onReplay: () => void;
  commentState: 'idle' | 'sending' | 'done';
};

export const Result = (props: ResultProps) => {
  const { puzzle, mine, summary } = props;
  const s = stars(mine.moves, puzzle.par);
  const countdown = useCountdown();
  const distEntries = summary
    ? Object.entries(summary.dist)
        .map(([k, v]) => ({ moves: Number(k), count: v }))
        .sort((a, b) => a.moves - b.moves)
    : [];
  const distMax = Math.max(1, ...distEntries.map((d) => d.count));
  const hasTrail = summary !== null && summary.heat.some((h) => h > 0);

  return (
    <div className="screen result">
      <div className="result-head">
        <div className="result-pip">
          <PipArt />
        </div>
        <div>
          <p className="eyebrow">
            Floe #{puzzle.number} · {puzzle.level.name}
          </p>
          <h1 className="result-title">{TITLES[s]}</h1>
          <p className="stars" aria-label={`${s} of 3 stars`}>
            {'★'.repeat(s)}
            <span className="dim">{'★'.repeat(3 - s)}</span>
          </p>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat">
          <b>{mine.moves}</b>
          <span>slides</span>
        </div>
        <div className="stat">
          <b>{puzzle.par}</b>
          <span>par</span>
        </div>
        <div className="stat">
          <b>{formatTime(mine.seconds)}</b>
          <span>time</span>
        </div>
        {props.signedIn && props.isToday && (
          <div className="stat">
            <b>{props.streak}</b>
            <span>day streak</span>
          </div>
        )}
      </div>

      {summary && summary.solvers > 0 && (
        <p className="rank-line">
          {summary.rank
            ? `#${summary.rank} of ${summary.solvers}`
            : `${summary.solvers} players`}{' '}
          on this floe · {summary.perfect} hit par
        </p>
      )}

      <div className="actions">
        <button className="cta" onClick={props.onShare}>
          Share result
        </button>
        {props.signedIn ? (
          <button
            className="cta ghost"
            onClick={props.onComment}
            disabled={props.commentState !== 'idle' || !props.saved}
          >
            {props.commentState === 'done' ? 'Commented' : 'Comment my result'}
          </button>
        ) : (
          <button className="cta ghost" onClick={props.onSignIn}>
            Sign in to keep your streak
          </button>
        )}
      </div>

      {hasTrail && (
        <section className="panel">
          <h2>Today's trail</h2>
          <p className="muted">Warmer tiles = more players slid across them.</p>
          <Board
            board={puzzle}
            heat={summary.heat}
            className="mini"
            label="Trail map of everyone's routes"
          />
        </section>
      )}

      {distEntries.length > 0 && (
        <section className="panel">
          <h2>How everyone did</h2>
          <div className="dist">
            {distEntries.map((d) => (
              <div
                key={d.moves}
                className={`dist-row ${d.moves === mine.moves ? 'me' : ''}`}
              >
                <span className="dist-label">{d.moves}</span>
                <span
                  className="dist-bar"
                  style={{
                    width: `${Math.max(6, (d.count / distMax) * 100)}%`,
                  }}
                >
                  {d.count}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {summary && summary.top.length > 0 && (
        <section className="panel">
          <h2>Fastest floes</h2>
          <ol className="top">
            {summary.top.map((t, i) => (
              <li key={t.user}>
                <span className="top-rank">{i + 1}</span>
                <span className="top-user">u/{t.user}</span>
                <span className="top-val">
                  {t.moves} · {formatTime(t.seconds)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <footer className="result-foot">
        <span>Next floe in {countdown}</span>
        <button className="link" onClick={props.onReplay}>
          Slide it again
        </button>
      </footer>
    </div>
  );
};
