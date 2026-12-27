// Square of the Memoriale della Shoah in the coordinates of the Matteotti bridge (u along the road, w across it), read off the architects' plan at 17.7 pixels a metre.
import { at as bridgeAt, local as bridgeLocal, deck as bridgeDeck } from './bridge-plan.js';
const deck = u => bridgeDeck(166.8 + (u - 166.8) * .9);
// The square is 47.6 m from the station side to via de' Carracci in the plan. The game draws that street wider than it
// is, so the plan is drawn in by a tenth along the bridge: its far edge and wall corner stay off the roadway.
const U0 = 166.8, K = .9, real = u => U0 + (u - U0) * K;
export const at = (u, w) => bridgeAt(real(u), w);
const local = (x, z) => { const [u, w] = bridgeLocal(x, z); return [U0 + (u - U0) / K, w]; };
const U = y => 166.8 + (1115-y)/17.7, W = x => -59 + (x-373)/17.7, pt = (x, y) => [U(y), W(x)], top = -15.75, tread = .347, tread2 = .424, rise = .155, BED = -20.6;
const pavement = w => -17.05 - 1.55*Math.max(0, Math.min(1, (-15-w)/42));                    // Via de' Carracci falls towards the west
// level of the paving: the square, seven steps round its corner, a landing at road level, twelve more steps that run out against the sloping pavement
export function square(u, w) {
  const d = Math.max(u-202.4, w+24.7); if (d <= 0) return top; const road = Math.min(top, deck(u));
  if (u <= 207.76) return d < 7*tread ? Math.max(road, top - Math.ceil(d/tread - 1e-6)*rise) : Math.min(road, top);
  const land = deck(207.76); if (u < 207.76 + 12*tread2) return Math.max(pavement(w) + (212.85-u)*.03, land - Math.ceil((u-207.76)/tread2 - 1e-6)*rise); return Math.min(land, pavement(w));
}
const c = at(...pt(702.5, 693)), a = at(...pt(635, 750)), b = at(...pt(770.5, 635.5)), L = Math.hypot(b[0]-a[0], b[1]-a[1]), axis = [(b[0]-a[0])/L, (b[1]-a[1])/L];
const mem = (l, s) => [c[0] + axis[0]*(l-5) - axis[1]*s, c[1] + axis[1]*(l-5) + axis[0]*s];
const wp = (p, q, u, w) => { const A = at(...p), B = at(...q), n = Math.hypot(B[0]-A[0], B[1]-A[1]), x = (B[0]-A[0])/n, z = (B[1]-A[1])/n; return [A[0]+x*u-z*w, A[1]+z*u+x*w]; };
export const SQUARE = { top, tread, tread2, axis, mem, wp, local, thick: 2.5, walls: [[pt(608, 546), pt(380, 274)], [pt(1059, 1085), pt(832, 812)]], screens: [[pt(373, 1110), pt(373, 465)], [pt(1159, 1113), pt(373, 1113)]] };
// The ground under it is lowered a little: walkers stand on the paving, not on the coarse grid. Along the station side and the
// west it is taken right down, or the grid would lean a sand bank against the retaining walls
export function level(g) { for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const [u, w] = local(g.x0+i*g.s, g.z0+j*g.s); if (u > 162 && u < 218 && w > -63 && w < -16.5) g.v[j*g.w+i] = Math.min(g.v[j*g.w+i], square(Math.max(167, Math.min(216, u)), Math.max(-58.9, w)) - (u > 209 ? .08 : .4), u < 204 && (u < 172 || w < -53.5) ? BED : 1e9); } }
