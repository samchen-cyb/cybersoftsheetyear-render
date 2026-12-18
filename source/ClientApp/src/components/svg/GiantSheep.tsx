import { memo, useMemo } from 'react';
import { cloudPath, seeded } from './shapes';

/** Big shearing-stage sheep: 24 tufts fall off one by one as `shorn` goes 0 → 1, then a new fleece grows. */
const TUFTS = (() => {
  const rnd = seeded(42);
  const out: { d: string; cx: number; cy: number; dx: number; rot: number }[] = [];
  // outer ring then inner ring, so the silhouette slims from the edges inward
  const rings = [{ n: 15, rx: 150, ry: 92 }, { n: 9, rx: 82, ry: 46 }];
  for (const r of rings) {
    for (let i = 0; i < r.n; i++) {
      const a = (i / r.n) * Math.PI * 2 + rnd() * 0.2;
      const cx = 200 + Math.cos(a) * r.rx;
      const cy = 175 + Math.sin(a) * r.ry;
      const size = 34 + rnd() * 12;
      out.push({ d: cloudPath(cx, cy, size, size * 0.8, 7, 100 + out.length, 0.18), cx, cy, dx: (rnd() - 0.5) * 30, rot: (rnd() - 0.5) * 260 });
    }
  }
  return out;
})();

// fall order: alternate around the outer ring so it looks like real shearing passes
const ORDER = (() => {
  const idx = TUFTS.map((_, i) => i);
  const outer = idx.slice(0, 15), inner = idx.slice(15);
  const o: number[] = [];
  for (let i = 0; i < 15; i++) o.push(outer[(i * 7) % 15]);
  return [...o, ...inner];
})();

export const GiantSheep = memo(function GiantSheep({ shorn, cycle, className }: { shorn: number; cycle: number; className?: string }) {
  const gone = Math.floor(Math.max(0, Math.min(1, shorn)) * TUFTS.length);
  const goneSet = useMemo(() => new Set(ORDER.slice(0, gone)), [gone]);
  return (
    <svg viewBox="0 0 440 360" className={className} aria-hidden>
      {/* legs */}
      <g fill="var(--c-ink)">
        <rect x="112" y="238" width="26" height="86" rx="12" /><rect x="160" y="244" width="26" height="80" rx="12" />
        <rect x="236" y="244" width="26" height="80" rx="12" /><rect x="282" y="238" width="26" height="86" rx="12" />
      </g>
      {/* bare skin underneath */}
      <ellipse cx="206" cy="181" rx="122" ry="76" fill="var(--c-ink)" />
      <ellipse cx="200" cy="175" rx="122" ry="76" fill="var(--c-skin)" stroke="var(--c-ink)" strokeWidth="4" />
      <path d="M130 170 q20 -14 40 0 M220 150 q20 -14 40 0 M180 205 q20 -14 40 0" fill="none" stroke="#E5A992" strokeWidth="5" strokeLinecap="round" />
      {/* fleece: key on cycle so a new fleece pops in after each fully shorn sheep */}
      <g key={cycle} className="giant-fleece">
        {TUFTS.map((t, i) => (
          <g key={i} className={goneSet.has(i) ? 'tuft tuft--gone' : 'tuft'}
            style={{ ['--dx' as string]: `${t.dx}px`, ['--rot' as string]: `${t.rot}deg`, transformOrigin: `${t.cx}px ${t.cy}px` }}>
            <path d={t.d} transform="translate(5 5)" fill="var(--c-ink)" />
            <path d={t.d} fill="var(--c-paper)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
          </g>
        ))}
      </g>
      {/* head */}
      <ellipse cx="372" cy="150" rx="44" ry="56" transform="rotate(-14 372 150)" fill="var(--c-ink)" />
      <ellipse cx="334" cy="118" rx="30" ry="12" transform="rotate(-28 334 118)" fill="var(--c-ink)" />
      <path d={cloudPath(372, 96, 26, 16, 7, 9, 0.1)} fill="var(--c-paper)" stroke="var(--c-ink)" strokeWidth="3.5" />
      <circle cx="386" cy="142" r={8 + (gone > 18 ? 3 : 0)} fill="var(--c-paper)" />
      <circle cx="388" cy="142" r="4" fill="var(--c-ink)" />
      <path d="M396 184 q8 5 15 -2" fill="none" stroke="var(--c-paper-2)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
});
