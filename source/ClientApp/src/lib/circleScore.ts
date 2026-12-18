// "Draw a circle" scoring, shared by the phone (instant feedback) and the mock engine.
// Server/Game/CircleScore.cs is a line-for-line port: keep the two in step.

export const CIRCLE_POINTS = 64;
export const CIRCLE_GRID = 1000;

/** Resample a stroke to n points evenly spaced along its length, scaled onto a 0–1000 grid. */
export function resample(stroke: { x: number; y: number }[], box: { w: number; h: number }, n = CIRCLE_POINTS): number[] {
  if (stroke.length < 2) return [];
  const k = CIRCLE_GRID / Math.max(box.w, box.h);
  const pts = stroke.map(p => ({ x: p.x * k, y: p.y * k }));
  const seg: number[] = [0];
  for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = seg[seg.length - 1];
  if (total < 1) return [];
  const out: number[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const d = (total * i) / (n - 1);
    while (j < seg.length - 1 && seg[j] < d) j++;
    const t = seg[j] === seg[j - 1] ? 0 : (d - seg[j - 1]) / (seg[j] - seg[j - 1]);
    out.push(Math.round(pts[j - 1].x + (pts[j].x - pts[j - 1].x) * t), Math.round(pts[j - 1].y + (pts[j].y - pts[j - 1].y) * t));
  }
  return out;
}

/** 0–100 (one decimal). Rewards an even radius, a full lap, and a closed loop. */
export function circleScore(flat: number[]): number {
  const n = Math.floor(flat.length / 2);
  if (n < 16) return 0;
  const [cx, cy] = fitCenter(flat, n);
  const r: number[] = [];
  for (let i = 0; i < n; i++) r.push(Math.hypot(flat[2 * i] - cx, flat[2 * i + 1] - cy));
  const mean = r.reduce((a, b) => a + b, 0) / n;
  if (mean < 60) return 0; // too small to judge
  const sd = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  let swept = 0;
  for (let i = 1; i < n; i++) {
    let d = Math.atan2(flat[2 * i + 1] - cy, flat[2 * i] - cx) - Math.atan2(flat[2 * i - 1] - cy, flat[2 * i - 2] - cx);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    swept += d;
  }
  const laps = Math.abs(swept) / (2 * Math.PI);
  const gap = Math.hypot(flat[0] - flat[2 * n - 2], flat[1] - flat[2 * n - 1]) / mean;
  const roundness = Math.max(0, 1 - (sd / mean) * 3.2);
  const lap = laps < 1 ? laps ** 3 : Math.max(0.5, 1 - Math.max(0, laps - 1.15));
  const closed = laps >= 1 ? 1 : Math.max(0, 1 - Math.max(0, gap - 0.15) * 0.6); // an overshoot already closes the loop
  return Math.round(Math.min(100, Math.max(0, 100 * roundness * lap * closed)) * 10) / 10;
}

/** Least-squares (Kåsa) circle centre: robust to an over-drawn tail, unlike the plain centroid. */
function fitCenter(flat: number[], n: number): [number, number] {
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += flat[2 * i]; my += flat[2 * i + 1]; }
  mx /= n; my /= n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (let i = 0; i < n; i++) {
    const u = flat[2 * i] - mx, v = flat[2 * i + 1] - my;
    suu += u * u; svv += v * v; suv += u * v;
    suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9) return [mx, my];
  const b1 = (suuu + suvv) / 2, b2 = (svvv + svuu) / 2;
  return [mx + (b1 * svv - b2 * suv) / det, my + (b2 * suu - b1 * suv) / det];
}
