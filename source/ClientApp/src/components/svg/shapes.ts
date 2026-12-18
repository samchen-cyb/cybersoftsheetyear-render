// Geometry helpers for the paper-cut look: scalloped wool clouds with a little hand-cut irregularity.

/** Deterministic pseudo-random in [0,1) so the same seed always cuts the same paper. */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/** Scalloped ellipse: n bumps around (cx,cy). jitter 0..1 makes it look hand-cut. */
export function cloudPath(cx: number, cy: number, rx: number, ry: number, n: number, seed = 7, jitter = 0.12): string {
  const rnd = seeded(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
    const k = 1 + (rnd() - 0.5) * jitter;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const r = (Math.hypot(x2 - x1, y2 - y1) / 2) * (1.05 + rnd() * 0.25);
    d += ` A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return d + 'Z';
}

export const TAG_VAR = (c: number) => `var(--tag-${c})`;
