// Soft-serve swirl geometry, shared by the phone game (canvas) and the stage / results (SVG).
// World units: the cone's rim is 124 wide and sits at y = 0; y grows upwards, the cone tip is at -CONE_H.
import { ICE_RIM, ICE_RING_H, ICE_ROPE } from '../services/IGameClient';

export const CONE_W = ICE_RIM * 2;
export const CONE_H = 150;
/** drawn ring height: a little taller than the step so neighbouring rings overlap like piped cream */
export const RING_DRAW_H = ICE_RING_H + 12;
/** world y of ring k's centre */
export const ringY = (k: number) => ICE_RING_H * (k + 0.5) + 6;

/** Flavours, picked by ear-tag colour: vanilla, strawberry, matcha, chocolate, taro, mango, soda, peach. */
export const FLAVORS = ['#FAF6EE', '#F7B7C8', '#C5E1A5', '#B98A5E', '#CDB4F0', '#FFD98A', '#BDE0FE', '#FFB4A2'];
export const flavorOf = (tagColor: number) => FLAVORS[((tagColor % FLAVORS.length) + FLAVORS.length) % FLAVORS.length];

export interface Ring { c: number; w: number }
export const ringsOf = (flat: number[]): Ring[] =>
  Array.from({ length: Math.floor(flat.length / 2) }, (_, i) => ({ c: flat[2 * i], w: flat[2 * i + 1] }));

/** support of ring k: the cone rim for the first ring, else the ring below */
export function supportOf(rings: Ring[], k: number): { c: number; half: number } {
  return k === 0 ? { c: 0, half: ICE_RIM } : { c: rings[k - 1].c, half: rings[k - 1].w / 2 };
}
/** the rope only lands within this distance of the support's centre */
export const catchHalf = (half: number) => half + ICE_ROPE / 2;
