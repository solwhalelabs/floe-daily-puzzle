// Hand-drawn SVG pieces so the game has its own look and needs no image files.

export const PipArt = ({ mood = 'happy' }: { mood?: 'happy' | 'oops' }) => (
  <svg viewBox="0 0 100 100" className="art" aria-hidden="true">
    <ellipse cx="50" cy="88" rx="30" ry="6" fill="#0d2233" opacity="0.18" />
    <path
      d="M18 70 Q14 40 40 26 Q64 14 80 34 Q92 50 84 70 Q76 86 50 86 Q24 86 18 70 Z"
      fill="#6f8799"
    />
    <path
      d="M30 72 Q34 56 52 54 Q70 56 74 72 Q66 82 50 82 Q36 82 30 72 Z"
      fill="#dfe9ef"
    />
    <path d="M16 74 Q6 80 10 88 Q20 86 26 78 Z" fill="#5a7182" />
    <path d="M84 74 Q94 80 90 88 Q80 86 74 78 Z" fill="#5a7182" />
    <circle cx="40" cy="42" r="6.5" fill="#0d2233" />
    <circle cx="64" cy="42" r="6.5" fill="#0d2233" />
    <circle cx="42" cy="40" r="2.2" fill="#fff" />
    <circle cx="66" cy="40" r="2.2" fill="#fff" />
    <ellipse cx="52" cy="52" rx="5" ry="3.6" fill="#0d2233" />
    {mood === 'happy' ? (
      <path
        d="M46 58 Q52 63 58 58"
        stroke="#0d2233"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />
    ) : (
      <path
        d="M46 61 Q52 57 58 61"
        stroke="#0d2233"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />
    )}
    <path
      d="M34 50 L22 48 M34 54 L22 56 M70 50 L82 48 M70 54 L82 56"
      stroke="#0d2233"
      strokeWidth="1.4"
      opacity="0.55"
    />
  </svg>
);

export const FishArt = () => (
  <svg viewBox="0 0 100 100" className="art" aria-hidden="true">
    <path
      d="M20 50 Q40 26 66 38 L84 26 L80 50 L84 74 L66 62 Q40 74 20 50 Z"
      fill="#ff8b3d"
    />
    <path
      d="M44 38 Q50 50 44 62"
      stroke="#c75a12"
      strokeWidth="3"
      fill="none"
    />
    <circle cx="32" cy="47" r="3.6" fill="#3b1a06" />
  </svg>
);

export const HoleArt = () => (
  <svg viewBox="0 0 100 100" className="art" aria-hidden="true">
    <ellipse cx="50" cy="52" rx="38" ry="32" fill="#b5dbea" />
    <ellipse cx="50" cy="54" rx="31" ry="25" fill="#0e3b52" />
    <path
      d="M30 56 Q40 50 50 56 Q60 62 70 56"
      stroke="#2f6f8f"
      strokeWidth="3"
      fill="none"
    />
  </svg>
);

export const RockArt = () => (
  <svg viewBox="0 0 100 100" className="art" aria-hidden="true">
    <path
      d="M14 78 Q10 50 30 30 Q50 14 72 26 Q92 40 88 70 Q84 88 52 88 Q20 88 14 78 Z"
      fill="#4a5a6a"
    />
    <path d="M30 34 Q50 20 70 30 Q56 30 44 40 Z" fill="#6c7d8d" />
    <path
      d="M24 72 Q50 82 82 70"
      stroke="#36434f"
      strokeWidth="3"
      fill="none"
    />
  </svg>
);

export const SnowArt = () => (
  <svg viewBox="0 0 100 100" className="art" aria-hidden="true">
    <path d="M10 80 Q18 52 40 56 Q50 34 68 48 Q90 46 90 80 Z" fill="#ffffff" />
    <path d="M18 80 Q30 66 46 70 Q60 62 82 80 Z" fill="#e3eef4" />
    <circle cx="36" cy="64" r="2" fill="#b5dbea" />
    <circle cx="62" cy="58" r="2" fill="#b5dbea" />
  </svg>
);
