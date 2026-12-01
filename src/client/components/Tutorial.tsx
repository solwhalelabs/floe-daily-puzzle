import type { Board as BoardData, Tile } from '../../shared/floe.ts';
import { Board } from './Board.tsx';
import { Pad } from './Pad.tsx';
import { useControls, useFloe } from '../hooks/useFloe.ts';

// A tiny hand-made floe: right (grab the fish, stop at the edge), up (stop at
// the rock), left (into the hole). Teaches every rule in three slides.
const ROWS = ['.....', '....#', '.o...', '.....', 'S.f..'];

const tutorialBoard = (): BoardData => {
  const tiles: Tile[] = [];
  ROWS.forEach((row) =>
    [...row].forEach((ch) => tiles.push(ch === '#' || ch === 'o' ? ch : '.'))
  );
  return {
    size: 5,
    tiles,
    start: { x: 0, y: 4 },
    hole: { x: 1, y: 2 },
    fish: [{ x: 2, y: 4 }],
  };
};

const TUTORIAL_BOARD = tutorialBoard();

export const Tutorial = ({ onDone }: { onDone: () => void }) => {
  const board = TUTORIAL_BOARD;
  const play = useFloe(board);
  const ref = useControls(play.move, !play.won);

  let hint =
    'Swipe or tap an arrow. Pip keeps sliding until something stops him.';
  if (play.won)
    hint =
      'Home! Every day brings a new floe. Par is the fewest slides possible.';
  else if (play.mask && play.pos.y === 2)
    hint = 'Rocks stop Pip too. Now slide into the ice hole.';
  else if (play.mask)
    hint =
      'Got it! Fish are collected as Pip slides over them. Try sliding up.';
  else if (play.moves.length > 0)
    hint = 'Pip stops at the edge. Grab the fish, then dive into the hole.';

  return (
    <div className="screen tutorial">
      <header className="topbar">
        <span className="brand">Floe</span>
        <button className="link" onClick={onDone}>
          Skip
        </button>
      </header>
      <p className="hint" aria-live="polite">
        {hint}
      </p>
      <div ref={ref} className="board-wrap">
        <Board
          board={board}
          pip={play.pos}
          mask={play.mask}
          fishDelays={play.fishDelays}
          slideMs={play.slideMs}
          bump={play.bump}
          diving={play.won}
          label="Practice floe"
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {play.announce}
      </p>
      {play.won ? (
        <button className="cta" onClick={onDone}>
          Play today's floe
        </button>
      ) : (
        <Pad
          onDir={play.move}
          onUndo={play.undo}
          onRestart={play.restart}
          canUndo={play.moves.length > 0}
        />
      )}
    </div>
  );
};
