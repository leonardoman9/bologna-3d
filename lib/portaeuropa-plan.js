// Porta Europa, the Unipol gate-building over via Stalingrado: plan and levels. Local frame: u metres along the road northwards from
// the south mouth of the underpass, w metres to the right (east). From OpenStreetMap: two carriageways at w = -7 and +6.8 pass for
// 96 m under a raised square (piazza Vieira de Mello) closed by a curved building to the south and by the tall portal to the north,
// with office wings and stone towers on both sides. Heights are estimates from photographs.
const O = [1129.2, -1948], D = [.3355, -.942], R = [.942, .3355];
export const DECK_LAMPS = [9, 13.8, 13.5, -7];      // the strip lights under the deck (layers/portaeuropa.js): steps, one of them
export const H = 6.2, SOFFIT = 5.3;                                     // the square, and the ceiling over the road
export const at = (u, w = 0) => [O[0] + D[0]*u + R[0]*w, O[1] + D[1]*u + R[1]*w];
export const local = (x, z) => { const a = x - O[0], b = z - O[1]; return [a*D[0] + b*D[1], a*R[0] + b*R[1]]; };
export const UW = (...p) => p.map(q => at(q[0], q[1]));

// ---- the curved building at the south end, on the deck
export const PAVILION = [[-.3,-26.8], [-1.4,-22.3], [-2,-18.3], [-2.5,-12.9], [-2.4,-7], [-1.6,-2.1], [-.7,1.1], [.4,3.5], [2.3,6.9], [3.2,9.4], [3.6,11.3], [3.7,14.5], [3.4,17], [2.6,20.5], [-1.2,23.8], [21.3,24.6], [21.7,14.9], [19.5,.2], [19.4,-1.4], [15.1,-29.2]];
export const PASSAGE = { w0: 17, w1: 20.5 };                            // the walk through it, at the level of the square
export function southEdge(w) { for (let i = 1; i < 15; i++) { const a = PAVILION[i-1], b = PAVILION[i]; if (w >= a[1] && w <= b[1]) return a[0] + (b[0]-a[0])*(w-a[1])/(b[1]-a[1] || 1); } return w < 0 ? -.3 : -1.2; }

// ---- the two CUBO rooms (here CUBBO) on the ground floor of the wings, level with the square: [u0, u1, w0, w1], door [u0, u1]
export const ARTE = { u0: 42, u1: 66, w0: 25, w1: 37, door: [50, 53.4], face: 25, in: 1 };
export const STUDIO = { u0: 44, u1: 70, w0: -53, w1: -42, door: [55, 58.4], face: -42, in: -1 };

// ---- what can be walked on at deck level (polygons in u, w)
export const DECK = [[16,-42], [82,-42], [82,-25.5], [81.5,-25.5], [81.5,-16.5], [92,-16.5], [92,16.5], [81.5,16.5], [81.5,25], [21.3,25], [21.7,14.9], [19.5,.2], [15.1,-29.2], [16,-29.3]];
export const PYLON = { u0: 81.5, u1: 96, w0: 16.5, w1: 25.5, pass: [19, 22.5] };
// the plinth at street level on each side of the road: solid, its faces are walls
export const BLOCKS = [
  [[0,-17.5], [0,-29], [16,-29], [16,-42], [37,-42], [37,-57.5], [96,-55], [96,-25.5], [96,-17.5]],
  [[0,17.5], [0,25], [21,25], [21,41], [33,41], [92.5,41], [92.5,25.5], [96,25.5], [96,17.5]],
];
// stairs from the street: [u, w] at the foot, [u, w] at the top, half width
export const STAIRS = [
  { a: [111, 20.75], b: [96, 20.75], hw: 1.6 }, { a: [111, -20.75], b: [96, -20.75], hw: 1.6 },
  { a: [-14, 18.75], b: [-1.2, 18.75], hw: 1.6 }, { a: [18.5, -56], b: [18.5, -42], hw: 1.6 },
];
// planters of the hanging gardens (OpenStreetMap leisure=garden on the deck)
export const GARDENS = [
  [[62.8,2.9], [46.8,2.7], [44.3,-14], [49.9,-16.8], [53.6,-21.3], [57.8,-29], [63.3,-32.6]],
  [[64.9,3], [77.9,3.7], [79.2,-22.4], [76.3,-28.9], [72.3,-32.1], [66.4,-33.1]],
  [[35.5,20.9], [45.4,22.3], [42.7,4.8], [33,4.4], [32.6,18.4]],
  [[32.9,2.2], [42.3,2.6], [40,-12.6], [35.3,-13], [32.9,-13.5]],
  [[47,4.9], [62.6,5.3], [62,22.6], [49.6,22.4]],
  [[64.9,5.3], [77.8,6], [76.8,15.3], [72.7,20.5], [65.9,22.6]],
  [[38.3,-40], [43.8,-33.8], [64.5,-37.2], [64.5,-40]],
  [[67.2,-41.6], [80.1,-41.6], [80.1,-37.5], [67.1,-37.5]],
  [[44.4,-29.2], [43.1,-27], [41.8,-25.8], [42.9,-18.5], [47,-20.6], [50.1,-24.2], [51.3,-30.7]],
  [[35.6,-35.9], [32.8,-32.1], [26,-30.2], [26.6,-36.2], [30.1,-41], [34.3,-41.6]],
  [[33.5,-27.8], [37.1,-25.1], [38,-17.9], [32.9,-19.3], [28.6,-23], [26.9,-25.9]],
  [[28.8,-14.9], [25.8,-18.7], [23.4,-20.8], [26.2,-.7], [28.5,-.7]],
];

export const inside = (u, w, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > w) !== (p[j][1] > w) && u < (p[j][0]-p[i][0])*(w-p[i][1])/(p[j][1]-p[i][1]) + p[i][0]) c = !c; return c; };
export const near = (x, z, m = 0) => { const [u, w] = local(x, z); return u > -24 - m && u < 122 + m && w > -66 - m && w < 46 + m; };
const inRect = (u, w, r) => u > r.u0 && u < r.u1 && w > Math.min(r.w0, r.w1) - .6 && w < Math.max(r.w0, r.w1) + .6;
export function onDeck(u, w) {
  if (inside(u, w, DECK) || inRect(u, w, ARTE) || inRect(u, w, STUDIO)) return true;
  if (w > PASSAGE.w0 && w < PASSAGE.w1 && u >= -1.2 && u < 23) return true;
  return u >= 81 && u <= 96 && Math.abs(w) > PYLON.pass[0] && Math.abs(w) < PYLON.pass[1];
}
// height of a stair at (u, w), or null when not on one
export function stairAt(u, w) {
  for (const { a, b, hw } of STAIRS) { const du = b[0]-a[0], dw = b[1]-a[1], L = Math.hypot(du, dw), s = ((u-a[0])*du + (w-a[1])*dw)/L, t = Math.abs((u-a[0])*dw - (w-a[1])*du)/L;
    if (t <= hw && s >= 0 && s <= L + .5) return H*Math.min(1, s/(L - .6)); }
  return null;
}
export function gardenRise(u, w) { for (const g of GARDENS) if (inside(u, w, g)) return .3; return 0; }

// Whoever comes onto the plan of the square at street level passes under it; whoever arrives by a stair is on it. Each body keeps
// its own answer in o.pe; `walker`: put somewhere from the map, the player is up on the square, not under it.
export function height(o, x, z, walker = false) {
  const [u, w] = local(x, z), s = o.pe || (o.pe = { up: false, h: 0, x, z, fresh: true });
  if (!s.fresh && (x-s.x)**2 + (z-s.z)**2 > 64) s.fresh = true;
  const st = stairAt(u, w), deck = st === null && onDeck(u, w);
  if (st !== null) { s.h = st; s.up = st > H - 1.6; }
  else if (!deck) { s.h = 0; s.up = false; }
  else { if (s.fresh) s.up = walker; else if (s.h > H - 1.6) s.up = true; s.h = s.up ? H + gardenRise(u, w) : 0; }
  s.x = x; s.z = z; s.fresh = false; return s.h;
}
export const isUp = o => !!o?.pe?.up;
