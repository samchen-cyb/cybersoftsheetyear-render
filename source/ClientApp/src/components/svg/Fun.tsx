// Props for the newer games: ice-cream tower, wizard hat, wand, spark, circle doodle. Same paper-cut style:
// flat fills, thick ink outlines.
import { memo } from 'react';
import { CONE_H, CONE_W, RING_DRAW_H, flavorOf, ringY, ringsOf } from '../../lib/softServe';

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

/**
 * A soft-serve swirl (rings as [c0, w0, c1, w1, …]) on its waffle cone, piped rings with a curl on top.
 * minRings keeps short swirls from being drawn huge next to tall ones.
 */
export const SoftServe = memo(function SoftServe({ rings: flat, tagColor = 1, minRings = 8, className }: {
  rings: number[]; tagColor?: number; minRings?: number; className?: string;
}) {
  const rings = ringsOf(flat);
  const n = rings.length;
  const flavor = flavorOf(tagColor);
  const minX = Math.min(-CONE_W / 2, ...rings.map(r => r.c - r.w / 2)) - 12;
  const maxX = Math.max(CONE_W / 2, ...rings.map(r => r.c + r.w / 2)) + 12;
  const top = ringY(Math.max(n, minRings) - 1) + RING_DRAW_H / 2 + 34;
  return (
    <svg viewBox={`${minX} ${-top} ${maxX - minX} ${top + CONE_H + 10}`} className={className} aria-hidden preserveAspectRatio="xMidYMax meet">
      <path d={`M${-CONE_W / 2} 0 L${CONE_W / 2} 0 L0 ${CONE_H} Z`} fill="var(--c-kraft)" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <g stroke="var(--c-kraft-dk)" strokeWidth="5">
        {[-1, 0, 1].map(i => <path key={'a' + i} d={`M${i * 30 - 20} 4 L${i * 10 + 8} ${CONE_H - 30}`} />)}
        {[-1, 0, 1].map(i => <path key={'b' + i} d={`M${i * 30 + 20} 4 L${i * 10 - 8} ${CONE_H - 30}`} />)}
      </g>
      <rect x={-CONE_W / 2 - 6} y="-9" width={CONE_W + 12} height="18" rx="9" fill="var(--c-kraft)" stroke={INK} strokeWidth="6" />
      {rings.map((r, k) => {
        const y = -ringY(k);
        return (
          <g key={k}>
            <rect x={r.c - r.w / 2} y={y - RING_DRAW_H / 2} width={r.w} height={RING_DRAW_H} rx={RING_DRAW_H / 2} fill={flavor} stroke={INK} strokeWidth="5" />
            {/* a slanted crease makes the stacked rings read as one piped spiral */}
            <path d={`M${r.c - r.w / 2 + 8} ${y + 6} Q${r.c} ${y - 2} ${r.c + r.w / 2 - 6} ${y - 8}`} fill="none" stroke={INK} strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" />
            <path d={`M${r.c - r.w / 2 + 10} ${y - 5} q${Math.min(18, r.w / 4)} -6 ${Math.min(34, r.w / 2.4)} -4`} fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      })}
      {n > 0 && (
        <path d={`M${rings[n - 1].c - 10} ${-ringY(n - 1) - RING_DRAW_H / 2 + 6} q2 -22 22 -26 q-4 14 6 22 Z`} fill={flavor} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      )}
    </svg>
  );
});
