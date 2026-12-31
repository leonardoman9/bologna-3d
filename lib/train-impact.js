// What a train (or a tram) meets on its way: by its weight and by how fast the two close on each other it is shoved,
// takes some way off the train, or throws it off the rails.

// ---- the thresholds, all here: closing speed (m/s) above which the rails do not hold
export const DERAIL_OVER = {
  rail: 4,      // another train or a tram
  heavy: 8,     // a lorry or a bus
  rubble: 4,    // the heap of a fallen building across the track
};
export const BLAST_OVER = 2;      // m/s from which a blast on the flank throws a moving train off; below, it takes two on one car
export const OFF_THE_END = 8;     // m/s at the end of the track
export const CURVE_OVER = 2.5;    // m/s² sideways in a bend, held half a second, when driven (switches are not counted)
export const CURVE_WARN = 1.8;    // from here the flanges scream
export const BROKEN_OVER = 3;     // m/s over a broken rail
export const HARD_BRAKE = 1.7;    // m/s²: what stops a train before a broken rail, if there is room
export const HEAVY = 5000;      // kg on the road from which it counts as a lorry or a bus; lighter things never derail a train
export const BUS_MASS = 14000, TRAM_MASS = 37000;
const RUBBLE_HIGH = .25;        // metres of rubble over the rails that stop a wheel

// a train of M kg meets m kg, closing at `closing` m/s: what is left of its speed, and whether it leaves the rails
export function meet(M, m, closing, kind = m >= HEAVY ? 'heavy' : 'light') {
  return { keep: M / (M + m), derail: closing > (DERAIL_OVER[kind] ?? Infinity) };
}
// two trains on one track, speeds signed the same way: the speed they go on with together
export const together = (M, v, m, w) => (M * v + m * w) / (M + m);

// metres along the track to the first rubble within `far`, else Infinity. at(d) gives the point d metres ahead.
export function rubbleAhead(ctx, at, far, step = 1.5) {
  const heap = ctx.towers?.fall?.heap; if (!heap?.h.size) return Infinity;
  for (let d = 0; d <= far; d += step) { const p = at(d); if (heap.at(p.x, p.z) > RUBBLE_HIGH) return d; }
  return Infinity;
}
