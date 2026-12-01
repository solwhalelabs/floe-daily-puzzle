import './index.css';

import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { dateKeyOf, generate, prettyDate, stars } from '../shared/floe.ts';
import type { StateResponse } from '../shared/api.ts';
import { fetchState } from './api.ts';
import { Board } from './components/Board.tsx';

export const Splash = () => {
  const [state, setState] = useState<StateResponse | null>(null);
  useEffect(() => {
    fetchState()
      .then(setState)
      .catch(() => undefined);
  }, []);
  const dateKey = state?.dateKey ?? dateKeyOf(new Date());
  const puzzle = useMemo(() => generate(dateKey), [dateKey]);
  const mine = state?.mine ?? null;
  const archive = state !== null && state.dateKey !== state.today;

  return (
    <div className="splash">
      <div className="splash-board" aria-hidden="true">
        <Board board={puzzle} pip={puzzle.start} label="" className="preview" />
      </div>
      <div className="splash-text">
        <p className="eyebrow">
          #{puzzle.number} · {prettyDate(dateKey)}
          {archive ? ' · archive' : ''}
        </p>
        <h1 className="brand big">Floe</h1>
        <p className="tagline">
          Slide Pip across the ice. Catch every fish. Dive home in as few slides
          as you can.
        </p>
        <p className="level">
          {puzzle.level.name} · {puzzle.fish.length} fish · par {puzzle.par}
        </p>
        {mine ? (
          <p className="mine">
            You: {mine.moves} slides {'★'.repeat(stars(mine.moves, puzzle.par))}
            {state && state.streak > 1 ? ` · ${state.streak}-day streak` : ''}
          </p>
        ) : (
          state &&
          state.solvers > 0 && (
            <p className="muted">{state.solvers} players have slid this floe</p>
          )
        )}
        <button
          className="cta"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          {mine ? 'See results' : 'Play'}
        </button>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
