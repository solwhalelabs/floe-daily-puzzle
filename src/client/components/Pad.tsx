import type { Dir } from '../../shared/floe.ts';

const ARROWS: { d: Dir; label: string; glyph: string }[] = [
  { d: 'L', label: 'Slide left', glyph: '←' },
  { d: 'U', label: 'Slide up', glyph: '↑' },
  { d: 'D', label: 'Slide down', glyph: '↓' },
  { d: 'R', label: 'Slide right', glyph: '→' },
];

export const Pad = ({
  onDir,
  onUndo,
  onRestart,
  canUndo,
}: {
  onDir: (d: Dir) => void;
  onUndo?: () => void;
  onRestart?: () => void;
  canUndo: boolean;
}) => (
  <div className="pad">
    {onUndo && (
      <button
        className="pad-btn soft"
        onClick={onUndo}
        disabled={!canUndo}
        aria-label="Undo last slide"
      >
        ↶
      </button>
    )}
    {ARROWS.map((a) => (
      <button
        key={a.d}
        className="pad-btn"
        onClick={() => onDir(a.d)}
        aria-label={a.label}
      >
        {a.glyph}
      </button>
    ))}
    {onRestart && (
      <button
        className="pad-btn soft"
        onClick={onRestart}
        disabled={!canUndo}
        aria-label="Start over"
      >
        ⟲
      </button>
    )}
  </div>
);
