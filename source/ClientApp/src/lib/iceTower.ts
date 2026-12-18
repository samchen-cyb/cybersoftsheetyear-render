// Geometry shared by the phone game (canvas) and the stage / results (SVG).
// World units: a scoop is 100 wide, so tower offsets (hundredths of a scoop) are plain units.

export const SCOOP_W = 100;
export const SCOOP_H = 64;
/** vertical distance between two stacked scoops (they overlap a little) */
export const SCOOP_STEP = 44;
export const CONE_W = 124;
export const CONE_H = 150;
/** world y of scoop i's centre (cone tip at y = 0, y grows upwards) */
export const scoopY = (i: number) => CONE_H + 18 + i * SCOOP_STEP;

/** Flavours: strawberry, matcha, vanilla, chocolate, taro, mango, soda, peach. */
export const FLAVORS = ['#F7B7C8', '#C5E1A5', '#FAF6EE', '#B98A5E', '#CDB4F0', '#FFD98A', '#BDE0FE', '#FFB4A2'];
export const flavorOf = (seed: number, i: number) => FLAVORS[(seed + i * 3) % FLAVORS.length];

/** x of every scoop relative to the cone. */
export function towerXs(offs: number[]): number[] {
  const xs: number[] = [];
  let x = 0;
  for (const d of offs) { x += d; xs.push(x); }
  return xs;
}

/**
 * A soft-serve scoop centred at (0, 0) in SVG / canvas coordinates (y down): a domed top with a
 * scalloped, drippy bottom edge.
 */
export function scoopPath(w = SCOOP_W, h = SCOOP_H): string {
  const hw = w / 2, hh = h / 2;
  return `M${-hw} ${hh * 0.25}`
    + ` C${-hw} ${-hh * 1.1} ${hw} ${-hh * 1.1} ${hw} ${hh * 0.25}`
    + ` Q${hw * 0.92} ${hh * 0.95} ${hw * 0.62} ${hh * 0.62}`
    + ` Q${hw * 0.42} ${hh * 1.25} ${hw * 0.2} ${hh * 0.62}`
    + ` Q${0} ${hh * 0.95} ${-hw * 0.22} ${hh * 0.62}`
    + ` Q${-hw * 0.45} ${hh * 1.3} ${-hw * 0.66} ${hh * 0.62}`
    + ` Q${-hw * 0.95} ${hh * 0.95} ${-hw} ${hh * 0.25} Z`;
}

/** Waffle cone, tip at (0, 0), rim at y = -CONE_H (SVG coordinates, y down). */
export function conePath(): string {
  return `M${-CONE_W / 2} ${-CONE_H} L${CONE_W / 2} ${-CONE_H} L0 0 Z`;
}
