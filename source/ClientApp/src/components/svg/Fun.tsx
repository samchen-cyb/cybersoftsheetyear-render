// Props for the newer games: ice-cream tower, wizard hat, wand, spark, circle doodle. Same paper-cut style:
// flat fills, thick ink outlines.
import { memo } from 'react';
import { CONE_H, CONE_W, SCOOP_H, conePath, flavorOf, scoopPath, scoopY, towerXs } from '../../lib/iceTower';

const INK = 'var(--c-ink)';

/** Pointed wizard hat with a star; generic storybook style. */
export const WizardHat = memo(function WizardHat({ color = 'var(--c-q-cir)', className }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 140 130" className={className} aria-hidden>
      <path d="M70 6 C64 40 44 70 34 104 L106 104 C98 72 86 46 92 22 Z" fill={color} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <ellipse cx="70" cy="108" rx="64" ry="14" fill={color} stroke={INK} strokeWidth="5" />
      <path d="M38 96 Q70 106 102 96" fill="none" stroke="var(--c-gold)" strokeWidth="8" />
      <path d="M70 52 l5 10 11 2 -8 8 2 11 -10 -5 -10 5 2 -11 -8 -8 11 -2 Z" fill="var(--c-gold)" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
});

/** A wand with a glowing tip. */
export const Wand = memo(function Wand({ glow = 'var(--c-gold)', className }: { glow?: string; className?: string }) {
  return (
    <svg viewBox="0 0 160 40" className={className} aria-hidden>
      <rect x="4" y="14" width="130" height="12" rx="6" fill="var(--c-kraft-dk)" stroke={INK} strokeWidth="4" />
      <rect x="4" y="14" width="34" height="12" rx="6" fill="var(--c-ink)" />
      <circle cx="142" cy="20" r="12" fill={glow} stroke={INK} strokeWidth="4" />
    </svg>
  );
});

/** Star-burst where the two spells meet. */
export const Spark = memo(function Spark({ className, color = 'var(--c-paper)' }: { className?: string; color?: string }) {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2, r = i % 2 ? 22 : 48;
    return `${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`;
  }).join(' ');
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <polygon points={pts} fill={color} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
});

/** A finished circle drawing (flat [x0, y0, …] on a 0–1000 grid), fitted to its own box. */
export const Doodle = memo(function Doodle({ points, className, color = 'var(--c-ink)' }: { points: number[]; className?: string; color?: string }) {
  if (points.length < 4) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
    minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1]);
  }
  const pad = 40, size = Math.max(maxX - minX, maxY - minY) + pad * 2;
  const ox = minX - pad - (size - (maxX - minX) - pad * 2) / 2, oy = minY - pad - (size - (maxY - minY) - pad * 2) / 2;
  let d = '';
  for (let i = 0; i < points.length; i += 2) d += `${i ? 'L' : 'M'}${points[i] - ox} ${points[i + 1] - oy}`;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={size / 45} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
});

const SCOOP_D = scoopPath();
const CONE_D = conePath();

/**
 * A stacked ice-cream tower (offsets as in IcecreamState), cone at the bottom, cherry on top.
 * minScoops keeps short towers from being drawn huge next to tall ones.
 */
export const IceTower = memo(function IceTower({ offs, seed = 0, minScoops = 6, className }: {
  offs: number[]; seed?: number; minScoops?: number; className?: string;
}) {
  const xs = towerXs(offs);
  const n = xs.length;
  const minX = Math.min(-CONE_W / 2, ...xs.map(x => x - 56)) - 8;
  const maxX = Math.max(CONE_W / 2, ...xs.map(x => x + 56)) + 8;
  const top = scoopY(Math.max(n, minScoops) - 1) + SCOOP_H / 2 + 34;
  const w = maxX - minX;
  return (
    <svg viewBox={`${minX} ${-top} ${w} ${top + 10}`} className={className} aria-hidden preserveAspectRatio="xMidYMax meet">
      <path d={CONE_D} fill="var(--c-kraft)" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <g stroke="var(--c-kraft-dk)" strokeWidth="5">
        {[-1, 0, 1].map(i => <path key={'a' + i} d={`M${i * 30 - 20} ${-CONE_H} L${i * 10 + 8} ${-30}`} />)}
        {[-1, 0, 1].map(i => <path key={'b' + i} d={`M${i * 30 + 20} ${-CONE_H} L${i * 10 - 8} ${-30}`} />)}
      </g>
      <rect x={-CONE_W / 2 - 6} y={-CONE_H - 9} width={CONE_W + 12} height="18" rx="9" fill="var(--c-kraft)" stroke={INK} strokeWidth="6" />
      {xs.map((x, i) => (
        <g key={i} transform={`translate(${x} ${-scoopY(i)})`}>
          <path d={SCOOP_D} fill={flavorOf(seed, i)} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
          <path d="M-26 -14 q10 -10 24 -12" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="6" strokeLinecap="round" />
        </g>
      ))}
      {n > 0 && (
        <g transform={`translate(${xs[n - 1]} ${-scoopY(n - 1) - SCOOP_H / 2 - 6})`}>
          <path d="M0 -6 q6 -18 20 -22" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          <circle r="13" fill="var(--c-wolf)" stroke={INK} strokeWidth="5" />
        </g>
      )}
    </svg>
  );
});
