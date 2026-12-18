// Props for the newer games: soft-serve cone, wizard hat, wand, spark. Same paper-cut style:
// flat fills, thick ink outlines.
import { memo, useId } from 'react';

const INK = 'var(--c-ink)';

/**
 * Soft-serve on a waffle cone. fill: 0 = empty cone, 1 = brim of the swirl, up to 1.3 spills.
 * target (0–1) draws the dashed goal line.
 */
export const IceCreamCone = memo(function IceCreamCone({ fill, target, flavor = 'var(--c-paper)', className }: {
  fill: number; target?: number; flavor?: string; className?: string;
}) {
  const clip = useId();
  const H = 200, base = 250;
  const f = Math.max(0, Math.min(1.3, fill));
  const top = base - f * H;
  const tiers = [0, 1, 2, 3, 4, 5].map(i => ({ cy: base - 16 - i * 34, rx: 70 - i * 9 }));
  const spill = f > 1;
  return (
    <svg viewBox="0 -40 200 440" className={className} aria-hidden preserveAspectRatio="xMidYMax meet">
      <defs>
        <clipPath id={clip}><rect x="-20" y={top} width="240" height={base - top + 30} /></clipPath>
      </defs>
      {/* cone */}
      <path d={`M30 ${base} L170 ${base} L100 396 Z`} fill="var(--c-kraft)" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <g stroke="var(--c-kraft-dk)" strokeWidth="4">
        {[0, 1, 2, 3].map(i => <path key={'a' + i} d={`M${48 + i * 32} ${base} L${78 + i * 10} ${base + 100 - i * 18}`} />)}
        {[0, 1, 2, 3].map(i => <path key={'b' + i} d={`M${152 - i * 32} ${base} L${122 - i * 10} ${base + 100 - i * 18}`} />)}
      </g>
      <rect x="22" y={base - 8} width="156" height="18" rx="9" fill="var(--c-kraft)" stroke={INK} strokeWidth="5" />
      {/* swirl, revealed from the bottom up */}
      <g clipPath={`url(#${clip})`}>
        {tiers.map((t, i) => (
          <ellipse key={i} cx={100 + (i % 2 ? 4 : -4)} cy={t.cy} rx={t.rx} ry="24" fill={flavor} stroke={INK} strokeWidth="5" />
        ))}
        <path d={`M100 ${base - 16 - 6 * 34 + 8} q-6 -26 14 -34`} fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      </g>
      {spill && (
        <g fill={flavor} stroke={INK} strokeWidth="4">
          <path d={`M34 ${base - 4} q-10 30 4 46 q12 -6 6 -46 Z`} />
          <path d={`M166 ${base - 4} q12 40 -4 58 q-12 -10 -6 -58 Z`} />
        </g>
      )}
      {target !== undefined && (
        <g>
          <line x1="-10" x2="210" y1={base - target * H} y2={base - target * H} stroke="var(--c-wolf)" strokeWidth="6" strokeDasharray="14 10" />
        </g>
      )}
    </svg>
  );
});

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
