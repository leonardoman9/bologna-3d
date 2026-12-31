// The measures of the glass that lib/facade.js paints on a house front, in one place for whoever needs them without the
// shader (the fist, lib/punch-hit.js; the panes, lib/panes.js; the marks, layers/destruction.js). The GLSL there is the
// reference: test/glass.mjs compares these numbers with its text. Metres; no imports.

// kind 9, one bay of a portico's inner wall, `w` wide: a shop window when seed < .5
export const BAY = { below: .5, side: .42, max: 1.45, lo: .5, hi: 2.93 };
// kinds 1, 2 and 12, the ground floor of a painted wall: a shop when r > .45
export const SHOP = { above: .45, share: .36, max: 1.05, lo: 0, hi: 2.6, door: .62 };

// the number the shader picks a bay's ground floor by (seed 0..1)
export const shopPick = (bay, seed) => ((bay * 37 + Math.floor(seed * 1000 + .5) * 17 + (bay * bay % 29) * 11) % 97) / 97;

// The shop window of one bay: { hw: half width, lo, hi: heights }, or null where that bay has none.
// `kind` aInfo.y, `seed` aInfo.z, `w` aInfo.w, `bay` the whole part of aUv.x
export function shopWindow(kind, seed, w, bay = 0) {
  if (kind === 9) return seed < BAY.below ? { hw: Math.min(w * .5 - BAY.side, BAY.max), lo: BAY.lo, hi: BAY.hi } : null;
  if (kind !== 1 && kind !== 2 && kind !== 12) return null;
  return shopPick(bay, seed) > SHOP.above ? { hw: Math.min(SHOP.max, w * SHOP.share), lo: SHOP.lo, hi: SHOP.hi } : null;
}
