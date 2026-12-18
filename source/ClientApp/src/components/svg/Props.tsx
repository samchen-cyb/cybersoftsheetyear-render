import { memo } from 'react';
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
