import type { CSSProperties, ReactNode } from 'react';
import type { Board as BoardData, Pos } from '../../shared/floe.ts';
import { FishArt, HoleArt, PipArt, RockArt, SnowArt } from './Art.tsx';

export type BoardProps = {
  board: BoardData;
  pip?: Pos | undefined;
  mask?: number;
  fishDelays?: Record<number, number>;
  slideMs?: number;
  bump?: number; // changes when Pip bumps into something
  diving?: boolean;
  heat?: number[] | undefined; // trail map mode
  className?: string;
  label: string;
  children?: ReactNode;
};

export const Board = ({
  board,
  pip,
  mask = 0,
  fishDelays = {},
  slideMs = 0,
  bump = 0,
  diving = false,
  heat,
  className = '',
  label,
  children,
}: BoardProps) => {
  const { size } = board;
  const maxHeat = heat ? Math.max(1, ...heat) : 1;
  const cell = 100 / size;
  const place = (p: Pos): CSSProperties => ({
    width: `${cell}%`,
    height: `${cell}%`,
    transform: `translate(${p.x * 100}%, ${p.y * 100}%)`,
  });

  return (
    <div className={`board ${className}`} role="img" aria-label={label}>
      {board.tiles.map((t, i) => {
        const p = { x: i % size, y: Math.floor(i / size) };
        const h = heat ? (heat[i] ?? 0) / maxHeat : 0;
        return (
          <div
            key={i}
            className={`tile ${(p.x + p.y) % 2 ? 'tile-b' : 'tile-a'}`}
            style={place(p)}
          >
            {heat && t !== '#' && h > 0 && (
              <span className="heat" style={{ opacity: 0.15 + h * 0.85 }} />
            )}
            {t === '#' && <RockArt />}
            {t === '*' && <SnowArt />}
            {t === 'o' && <HoleArt />}
          </div>
        );
      })}
      {!heat &&
        board.fish.map((f, i) => (
          <div
            key={`f${i}`}
            className={`piece fish ${mask & (1 << i) ? 'eaten' : ''}`}
            style={{ ...place(f), transitionDelay: `${fishDelays[i] ?? 0}ms` }}
          >
            <FishArt />
          </div>
        ))}
      {pip && (
        <div
          className={`piece pip ${diving ? 'diving' : ''}`}
          style={{ ...place(pip), transitionDuration: `${slideMs}ms` }}
        >
          <div key={bump} className={bump ? 'bump' : ''}>
            <PipArt />
          </div>
        </div>
      )}
      {children}
    </div>
  );
};
