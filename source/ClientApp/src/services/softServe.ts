// 擠冰淇淋大賽: a soft-serve rope piped from one fixed nozzle onto a cone the player steers.
// Not a fluid solver: the rope is a trail of beads, each laid on whatever is under the nozzle.
// Shared by the phone (the real thing), the mock bots and the stage previews.
// World units: the cone's rim has radius 1 and sits at y = 0; the tip is at y = -CONE_DEPTH.
// Heights are reported in centimetres: 1 world unit = 10 cm.

export const ROPE_R = 0.2;           // radius of the piped rope
export const CONE_DEPTH = 2.35;
export const BEAD_MS = 45;           // the machine lays one bead every 45 ms
export const MAX_BEADS = 1100;
export const PIECE_MS = 45_000;      // one ice cream takes at most 45 s
export const SPILL_R = 1.22;         // a bead this far from the cone's axis misses it
export const PAD_RANGE = 1.25;       // how far the cone can be steered from under the nozzle

const SPREAD = ROPE_R * 1.85;        // how far sideways a bead props up the next one
const FILL_LIFT = 0.14;              // inside the cone the cream fills fast…
const PILE_LIFT = 0.012;             // …on top of cream it climbs slowly as the rope coils
const COLUMN_NEAR = ROPE_R * 1.35;   // beads this close form one column
const BRACE_FAR = ROPE_R * 3.1;      // a lower ring this close braces the column
const COLUMN_MAX = 0.85;             // a column taller than this sags…
const SAG_AT = 0.25, FALL_AT = 1;    // …warns at this stress and falls at this
const LEAN_HIGH = 1.25, LEAN_R = 0.91, LEAN_MAX = 12;

export interface Bead { x: number; y: number; z: number }
export type BeadResult = 'ok' | 'spill' | 'collapse' | 'slide' | 'full';

/** Height of the cone's inside wall under a rope at distance r from the axis (−∞ past the rim). */
function coneFloor(r: number) {
  if (r >= 0.94) return -Infinity;
  return Math.min(0.18, -CONE_DEPTH + (r + ROPE_R * 1.25) * 2.4);
}

/** Where a bead dropped at (x, z) comes to rest. */
export function restingHeight(beads: Bead[], x: number, z: number) {
  let y = coneFloor(Math.sqrt(x * x + z * z));
  for (const b of beads) {
    const dx = b.x - x, dz = b.z - z, d2 = dx * dx + dz * dz;
    if (d2 >= SPREAD * SPREAD) continue;
    y = Math.max(y, b.y + Math.sqrt(SPREAD * SPREAD - d2) * (b.y < -0.03 ? FILL_LIFT : PILE_LIFT));
  }
  return y;
}

/** How tall a free-standing column the rope is building at (x, z), and where it starts. */
function column(beads: Bead[], x: number, z: number, y: number) {
  let base = Math.max(0, y);
  // follow the rope back while it stayed on this spot
  for (let i = beads.length - 1; i >= 0; i--) {
    const b = beads[i], dx = b.x - x, dz = b.z - z;
    if (dx * dx + dz * dz > COLUMN_NEAR * COLUMN_NEAR) break;
    base = Math.min(base, Math.max(0, b.y));
  }
  // a ring around it, lower down, holds it up to that ring's height
  let brace = 0;
  for (const b of beads) {
    const dx = b.x - x, dz = b.z - z, d2 = dx * dx + dz * dz;
    if (d2 >= COLUMN_NEAR * COLUMN_NEAR && d2 < BRACE_FAR * BRACE_FAR && b.y < y - 0.12) brace = Math.max(brace, b.y);
  }
  base = Math.max(base, brace);
  return { height: Math.max(0, y - base), base };
}

/** One ice cream being piped. */
export class Swirl {
  beads: Bead[] = [];
  peak = 0;
  stress = 0;       // a too-thin column builds this up
  lean = 0;         // piping high up near the edge builds this up
  pivot = 0;        // where a column that fell broke off

  /** height in cm, one decimal */
  get cm() { return Math.round(this.peak * 100) / 10; }
  /** the column is sagging: tell the player to move */
  get sagging() { return this.stress > SAG_AT; }

  /** Lay the next bead with the nozzle over cone-relative (x, z). */
  lay(x: number, z: number): BeadResult {
    // beads sit on a 0.001 grid so what the server is sent is exactly what was played
    x = Math.round(x * 1000) / 1000; z = Math.round(z * 1000) / 1000;
    if (Math.sqrt(x * x + z * z) > SPILL_R) return 'spill';
    const y = Math.round(restingHeight(this.beads, x, z) * 1000) / 1000;
    if (!Number.isFinite(y)) return 'spill';
    this.lean = Math.max(0, this.lean + (y > LEAN_HIGH && Math.sqrt(x * x + z * z) > LEAN_R ? 1 : -0.7));
    const col = column(this.beads, x, z, y);
    this.stress = Math.max(0, this.stress + (col.height > COLUMN_MAX ? 0.085 : -0.015));
    if (this.stress > SAG_AT) {
      // the unsupported top droops sideways before it gives way
      for (const b of this.beads) { const up = Math.max(0, b.y - col.base); b.x += up * up * 0.007 * this.stress; b.y -= up * 0.003 * this.stress; }
    }
    if (this.stress > FALL_AT) { this.pivot = col.base; return 'collapse'; }
    if (this.lean > LEAN_MAX || y > 7.5) return 'slide';
    this.beads.push({ x, y, z });
    this.peak = Math.max(this.peak, y + ROPE_R);
    return this.beads.length >= MAX_BEADS ? 'full' : 'ok';
  }
}

export const FALL_REASON: Record<Exclude<BeadResult, 'ok' | 'full'>, string> = {
  spill: '奶油溢出蛋筒了',
  collapse: '奶油柱失去支撐，塌下來了',
  slide: '堆得太歪，奶油滑下來了',
};

// ───────── wire format ─────────
/** Beads as ints (× 1000): [x0, y0, z0, x1, …]. */
export const BEAD_SCALE = 1000;
export const packBeads = (beads: Bead[]) => beads.flatMap(b => [Math.round(b.x * BEAD_SCALE), Math.round(b.y * BEAD_SCALE), Math.round(b.z * BEAD_SCALE)]);
export const unpackBeads = (flat: number[], from = 0): Bead[] => {
  const out: Bead[] = [];
  for (let i = from; i + 2 < flat.length; i += 3) out.push({ x: flat[i] / BEAD_SCALE, y: flat[i + 1] / BEAD_SCALE, z: flat[i + 2] / BEAD_SCALE });
  return out;
};
/** A finished ice cream as art: [flavour, x0, y0, z0, …] (every few beads, enough to draw it). */
export function artOf(flavor: number, flatBeads: number[], maxBeads = 260) {
  const n = flatBeads.length / 3, step = Math.max(1, Math.ceil(n / maxBeads)), out = [flavor];
  for (let i = 0; i < n; i += step) out.push(flatBeads[3 * i], flatBeads[3 * i + 1], flatBeads[3 * i + 2]);
  if (n > 0 && (n - 1) % step) out.push(flatBeads[3 * n - 3], flatBeads[3 * n - 2], flatBeads[3 * n - 1]);
  return out;
}

/** Vanilla, strawberry, chocolate. */
export const FLAVORS = [
  { name: '香草', color: '#F5E8C5' },
  { name: '草莓', color: '#E8A3A7' },
  { name: '巧克力', color: '#855844' },
] as const;

// ───────── simulated players (mock bots, stage demos) ─────────
/**
 * A player who circles wide to lay a base, then spirals in. skill 0.5–1: sloppier players drift,
 * shrink too fast and sometimes build a column that falls. Returns the nozzle position (cone-relative)
 * for time t seconds into the piece.
 */
export function botAim(t: number, skill: number, seed: number) {
  const tighten = 0.018 + (1 - skill) * 0.03;
  const r = Math.max(0.05, 0.78 - t * tighten) + Math.sin(t * 0.7 + seed) * (1.05 - skill) * 0.12;
  const a = t * (2.4 + seed % 0.8);
  return { x: r * Math.cos(a), z: r * Math.sin(a) };
}
