// Plan of Làbas, Vicolo Bolognetti 2: the cloister of the former convent of Santi Leonardo e Orsola.
// Local frame: u east along the north arcade, v south, from the north-west column of the courtyard (metres, footprint of
// OpenStreetMap way 149638098 and its neighbours). The courtyard is a rectangle of 5 x 6 arches.
import { frameAt } from './verdi-kit.js';

export const O = [912.1, 16.3];
export const F = frameAt(O, -.2437, .9699);                       // +x of the frame is u, +z is v
export const W = 24.1, D = 30.3;                                  // the courtyard, column line to column line
export const DEPTH = { n: 5.3, e: 5.2, s: 4.5, w: 4.6 };          // the galleries behind the columns
export const WING = -9.4;                                         // the front on Vicolo Bolognetti
export const PASS = { v0: 11.2, v1: 14.0 };                       // the way in from the alley
export const BAR = { u0: -9.05, u1: -4.9, v0: 14.45, v1: 23.8, h: 3.6, door: [17.2, 18.8] };
export const BLOCK = { u0: WING, u1: W + DEPTH.e, v0: -DEPTH.n, v1: D + DEPTH.s };
export const EAVE = 9.9, RIDGE = 11.2;

export const inCourt = (u, v) => u > 0 && u < W && v > 0 && v < D;
export const inBar = (u, v, e = 0) => u > BAR.u0 - e && u < BAR.u1 + e && v > BAR.v0 - e && v < BAR.v1 + e;
export const inBlock = (u, v) => u > BLOCK.u0 && u < BLOCK.u1 && v > BLOCK.v0 && v < BLOCK.v1;
// free height under the roofs
export function ceilingAt(x, z) {
  const [u, v] = F.to(x, z); if (!inBlock(u, v) || inCourt(u, v)) return null;
  if (u < -DEPTH.w) return inBar(u, v, .1) ? BAR.h : 4.2;
  return 5.1;
}

// The map's three blocks that this place draws itself (data/t): the U round the courtyard goes, the block to the south
// starts behind the south gallery, the block on the alley gives up its front.
const is = (b, r, x, z) => Math.abs(b.r - r) < 1e-6 && Math.abs(b.p[0][0][0] - x) < .3 && Math.abs(b.p[0][0][1] - z) < .3;
export function siftTile(b) {
  if (is(b, .535, 900.4, 48.1)) return null;
  if (is(b, .081, 904.1, 54.3)) { const back = [F.at(25.9, BLOCK.v1 + .02), F.at(1.5, BLOCK.v1 + .02)]; return { ...b, h: 13, p: [[[904.1, 54.3], back[1], back[0], [927.9, 60.2]]], w: ['2222'] }; }
  if (is(b, .678, 891.4, 4.7)) {
    const ring = b.p[0], cut = [904.07, 8.8], same = (p, q) => Math.abs(p[0] - q[0]) < .2 && Math.abs(p[1] - q[1]) < .2;
    const i = ring.findIndex(p => same(p, [909.5, 10])); if (i < 0 || !same(ring[i + 2], [895, 46.7])) return b;
    const clip = r => { const j = r.findIndex(p => same(p, [909.5, 10])); return j < 0 ? r : [...r.slice(0, j), cut, ...r.slice(j + 3)]; };
    const w = [b.w[0].slice(0, i) + '2' + b.w[0].slice(i + 3), ...b.w.slice(1)];
    const gf = b.gf && { ...b.gf, g: b.gf.g.map(rings => rings.map(clip)), o: b.gf.o.map(o => o[0] === 0 && o[1] > i + 2 ? [o[0], o[1] - 2, ...o.slice(2)] : o) };
    return { ...b, p: [clip(ring), ...b.p.slice(1)], w, gf };
  }
  return b;
}
