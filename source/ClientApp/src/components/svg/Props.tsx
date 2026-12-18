import { memo, type CSSProperties, type ReactElement } from 'react';
import { cloudPath, TAG_VAR } from './shapes';

/** Scissors around a pivot; open 0 (closed) → 1 (wide open). */
export const Scissors = memo(function Scissors({ open = 1, className }: { open?: number; className?: string }) {
  const a = 6 + open * 22;
  const blade = 'M100 100 L188 86 L196 96 L104 112 Z';
  const handle = (
    <>
      <path d="M100 100 L60 120" stroke="var(--c-ink)" strokeWidth="14" strokeLinecap="round" />
      <ellipse cx="44" cy="130" rx="26" ry="20" fill="var(--c-q-tri)" stroke="var(--c-ink)" strokeWidth="4" />
      <ellipse cx="44" cy="130" rx="12" ry="8" fill="var(--c-paper)" stroke="var(--c-ink)" strokeWidth="3" />
    </>
  );
  return (
    <svg viewBox="0 0 210 210" className={className} aria-hidden>
      <g style={{ transform: `rotate(${-a}deg)`, transformOrigin: '100px 105px', transition: 'transform 60ms ease-out' }}>
        <path d={blade} fill="var(--c-steel)" stroke="var(--c-ink)" strokeWidth="4" strokeLinejoin="round" />
        {handle}
      </g>
      <g style={{ transform: `scaleY(-1) rotate(${-a}deg)`, transformOrigin: '100px 105px', transition: 'transform 60ms ease-out' }}>
        <path d={blade} fill="var(--c-steel)" stroke="var(--c-ink)" strokeWidth="4" strokeLinejoin="round" />
        {handle}
      </g>
      <circle cx="100" cy="105" r="7" fill="var(--c-gold)" stroke="var(--c-ink)" strokeWidth="3" />
    </svg>
  );
});

/** Wooden fence the sheep jump over (count game). */
export const Fence = memo(function Fence({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 150" className={className} aria-hidden preserveAspectRatio="xMidYMax meet">
      <g transform="translate(5 5)" fill="var(--c-ink)">
        <rect x="18" y="14" width="22" height="136" rx="4" /><rect x="120" y="14" width="22" height="136" rx="4" />
        <rect x="0" y="40" width="160" height="22" rx="4" /><rect x="0" y="92" width="160" height="22" rx="4" />
      </g>
      <g fill="var(--c-kraft)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round">
        <path d="M18 18 L29 6 L40 18 V150 H18 Z" /><path d="M120 18 L131 6 L142 18 V150 H120 Z" />
        <rect x="0" y="40" width="160" height="22" rx="4" /><rect x="0" y="92" width="160" height="22" rx="4" />
      </g>
      <path d="M8 48 H70 M90 100 H150" stroke="var(--c-kraft-dk)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
});

/** Round pen made of fence posts; render `back` behind the flock and `front` over it. */
export const RoundPen = memo(function RoundPen({ part, className }: { part: 'back' | 'front'; className?: string }) {
  const posts: ReactElement[] = [];
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const y = Math.sin(a);
    if ((part === 'back') !== (y < 0)) continue;
    const x = 500 + Math.cos(a) * 470;
    const yy = 300 + y * 230;
    const h = 70 + y * 14;
    posts.push(
      <g key={i}>
        <rect x={x - 10} y={yy - h + 8} width="20" height={h} rx="4" fill="var(--c-ink)" transform="translate(4 4)" />
        <rect x={x - 10} y={yy - h + 8} width="20" height={h} rx="4" fill="var(--c-kraft)" stroke="var(--c-ink)" strokeWidth="3" />
      </g>,
    );
  }
  const railBack = 'M30 300 A470 230 0 0 1 970 300';
  const railFront = 'M30 300 A470 230 0 0 0 970 300';
  return (
    <svg viewBox="0 0 1000 600" className={className} preserveAspectRatio="none" aria-hidden>
      {part === 'back' && <ellipse cx="500" cy="300" rx="470" ry="230" fill="var(--c-grass-3)" stroke="var(--c-ink)" strokeWidth="4" />}
      <path d={part === 'back' ? railBack : railFront} fill="none" stroke="var(--c-ink)" strokeWidth="18" transform="translate(0 -28)" />
      <path d={part === 'back' ? railBack : railFront} fill="none" stroke="var(--c-kraft)" strokeWidth="11" transform="translate(0 -28)" />
      {posts}
    </svg>
  );
});

export const Bush = memo(function Bush({ className }: { className?: string }) {
  const a = cloudPath(120, 110, 110, 70, 11, 3, 0.2);
  const b = cloudPath(130, 120, 80, 50, 9, 8, 0.2);
  return (
    <svg viewBox="0 0 250 200" className={className} aria-hidden>
      <path d={a} transform="translate(6 6)" fill="var(--c-ink)" />
      <path d={a} fill="var(--c-grass-2)" stroke="var(--c-ink)" strokeWidth="3.5" />
      <path d={b} fill="var(--c-grass-3)" stroke="var(--c-ink)" strokeWidth="3" />
    </svg>
  );
});

/** Three cut-paper grass layers for the bottom of a scene. */
export const GrassLayers = memo(function GrassLayers({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1600 200" preserveAspectRatio="none" className={className} aria-hidden>
      <path d="M0 70 Q120 30 260 64 T560 58 T880 70 T1200 50 T1600 66 V200 H0Z" fill="var(--c-grass-1)" stroke="var(--c-ink)" strokeWidth="3" />
      <path d="M0 110 Q160 70 340 104 T720 96 T1080 112 T1400 92 T1600 104 V200 H0Z" fill="var(--c-grass-2)" stroke="var(--c-ink)" strokeWidth="3" />
      <path d="M0 150 Q200 118 420 146 T860 140 T1260 152 T1600 136 V200 H0Z" fill="var(--c-grass-3)" stroke="var(--c-ink)" strokeWidth="3" />
    </svg>
  );
});

export const FinishRibbon = memo(function FinishRibbon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 400" preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <pattern id="ribbon-check" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill="var(--c-paper)" /><rect width="10" height="10" fill="var(--c-ink)" /><rect x="10" y="10" width="10" height="10" fill="var(--c-ink)" />
        </pattern>
      </defs>
      <rect x="10" y="0" width="20" height="400" fill="url(#ribbon-check)" stroke="var(--c-ink)" strokeWidth="3" />
    </svg>
  );
});

export const QuizShape = memo(function QuizShape({ kind, className, mono }: { kind: 0 | 1 | 2 | 3; className?: string; mono?: boolean }) {
  const fill = mono ? 'var(--c-paper)' : ['var(--c-q-tri)', 'var(--c-q-dia)', 'var(--c-q-cir)', 'var(--c-q-sqr)'][kind];
  const shapes = [
    <path key="t" d="M50 8 L94 88 L6 88 Z" />,
    <path key="d" d="M50 4 L96 50 L50 96 L4 50 Z" />,
    <circle key="c" cx="50" cy="50" r="44" />,
    <rect key="s" x="8" y="8" width="84" height="84" rx="6" />,
  ];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <g transform="translate(4 4)" fill="var(--c-ink)">{shapes[kind]}</g>
      <g fill={fill} stroke="var(--c-ink)" strokeWidth="5" strokeLinejoin="round">{shapes[kind]}</g>
    </svg>
  );
});

export const EarTag = memo(function EarTag({ color, no, className }: { color: number; no?: number; className?: string }) {
  return (
    <svg viewBox="0 0 44 36" className={className} aria-hidden>
      <path d="M6 4 H38 a4 4 0 0 1 4 4 V26 L32 34 H6 a4 4 0 0 1 -4 -4 V8 a4 4 0 0 1 4 -4Z" fill={TAG_VAR(color)} stroke="var(--c-ink)" strokeWidth="3" />
      <circle cx="11" cy="11" r="3" fill="var(--c-ink)" />
      {no !== undefined && <text x="25" y="26" textAnchor="middle" fontSize="14" fontWeight="700" fontFamily="var(--f-mono)" fill="var(--c-ink)">{no}</text>}
    </svg>
  );
});

/** Spotlight cone for the lottery draw. */
export const Spotlight = memo(function Spotlight({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 400 600" preserveAspectRatio="none" className={className} style={style} aria-hidden>
      <defs>
        <linearGradient id="spot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF4C2" stopOpacity=".05" /><stop offset="1" stopColor="#FFF4C2" stopOpacity=".55" />
        </linearGradient>
      </defs>
      <path d="M170 0 H230 L400 600 H0 Z" fill="url(#spot)" />
    </svg>
  );
});

/** Red wax seal for the winner card. */
export const WaxSeal = memo(function WaxSeal({ className, label = '賀' }: { className?: string; label?: string }) {
  const blob = cloudPath(60, 60, 50, 50, 14, 21, 0.12);
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <path d={blob} transform="translate(3 4)" fill="rgba(60,8,12,.45)" />
      <path d={blob} fill="var(--seal)" />
      <circle cx="60" cy="60" r="36" fill="none" stroke="#7A1219" strokeWidth="5" />
      <circle cx="60" cy="60" r="29" fill="none" stroke="#C2414B" strokeWidth="2.5" strokeDasharray="4 5" />
      <text x="60" y="74" textAnchor="middle" fontSize="40" fontFamily="var(--f-display)" fontWeight="900" fill="#F3E7CE">{label}</text>
    </svg>
  );
});

/** Crossed chains + padlock laid over an eliminated player's sheep. */
export const Chains = memo(function Chains({ className }: { className?: string }) {
  const links = (x1: number, y1: number, x2: number, y2: number) => {
    const n = 9, out: ReactElement[] = [];
    const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
      // alternate open / edge-on links so it reads as a chain
      const h = i % 2 ? 5 : 14;
      out.push(<rect key={`${x1}-${i}`} x={x - 13} y={y - h / 2} width="26" height={h} rx={h / 2} transform={`rotate(${ang} ${x} ${y})`}
        fill={i % 2 ? '#8B93A3' : 'none'} stroke="#8B93A3" strokeWidth="5" />);
    }
    return out;
  };
  return (
    <svg viewBox="0 0 220 180" className={className} aria-hidden>
      <g>{links(10, 20, 210, 160)}</g>
      <g>{links(210, 20, 10, 160)}</g>
      <g transform="translate(110 92)">
        <path d="M-16 -8 v-12 a16 16 0 0 1 32 0 v12" fill="none" stroke="#8B93A3" strokeWidth="7" />
        <rect x="-26" y="-10" width="52" height="40" rx="7" fill="#4B5263" stroke="#18181B" strokeWidth="3" />
        <circle cx="0" cy="8" r="5" fill="#18181B" /><rect x="-2" y="8" width="4" height="12" fill="#18181B" />
      </g>
    </svg>
  );
});
