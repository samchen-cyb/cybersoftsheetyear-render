// How a simulated player pipes the next ring of a soft-serve swirl (mock bots; the load-test script has a copy).
import { ICE_FLOW, ICE_RIM, ICE_ROPE, iceRopeFor, iceStands } from './IGameClient';

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** The swirl with one more ring, how long that ring took to pipe, or that it fell. */
export function botNextRing(rings: number[], skill: number): { rings: number[]; ms: number; fallen: boolean } {
  const n = rings.length / 2;
  const supC = n ? rings[2 * n - 2] : 0, supHalf = n ? rings[2 * n - 1] / 2 : ICE_RIM;
  const prevW = n ? rings[2 * n - 1] : 0;
  // aim: a wide base, then a few units narrower each ring; sloppier players narrow unevenly and drift
  const wantW = n === 0 ? 120 + Math.random() * 40 : prevW - (2 + Math.random() * 7) * (1.4 - skill) * 1.6;
  const w = Math.round(Math.max(ICE_ROPE, Math.min(wantW, 2 * supHalf + 2 * ICE_ROPE)));
  const drift = gauss() * (1.3 - skill) * 14;
  const c = Math.round(Math.max(supC - supHalf, Math.min(supC + supHalf, supC + drift)));
  const next = [...rings, c, w];
  const ms = (iceRopeFor(w) / ICE_FLOW) * 1000 * (1.15 + Math.random() * 0.4);
  return iceStands(next) ? { rings: next, ms, fallen: false } : { rings, ms, fallen: true };
}
