// Props for the newer games: circle doodle. Same paper-cut style:
// flat fills, thick ink outlines.
import { memo } from 'react';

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

