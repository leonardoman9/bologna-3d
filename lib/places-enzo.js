// Palazzo Re Enzo (1244-46, restored by Alfonso Rubbiani 1905-13): the tall brick house with triple windows and swallow-tailed
// battlements, the low wall with the gate, the courtyard with its two-storey loggia, covered stair, well and the chapel of
// Santa Maria dei Carcerati, the corner tower of the Lambertini and the four arms of the Voltone del Podesta under the Arengo.
// Plans and collisions come from the same points, so that what stops you is what you see. Heights are read from photographs.
import * as THREE from 'three';
import { C, col, outline, BRICK, STONE, MARBLE, PLASTER, VOID, GLASS, ARCHLETS, TEETH, ZIGZAG, METAL, DOOR, CARVED, SHUTTER } from './places-kit.js';
import { row, len } from './places-common.js';

const BR = '#a47c63', PALE = '#b8917a', RING = '#ad6e52', DARK = '#8b654f', STONEC = '#c4b299', CREAM = '#dcc7a4', IRON = '#221e1a', TILE = C.roof;
const lerp = (a, b, k) => [a[0] + (b[0]-a[0])*k, a[1] + (b[1]-a[1])*k];
const toward = (a, b, d) => lerp(a, b, d / len(a, b));

// ---- the plan, in map metres ----
const NW = [-1.6, -92.5], NE = [26.8, -84.4], SE = [22.3, -68.7], SW = [-6.1, -74.5];                  // the tall block
const O1 = SW, O2 = [-10.1, -53.6], O3 = [-7.9, -46.25], I1 = [-3.2, -73.9], I2 = [-6.6, -53], I3 = [-4.7, -45.55];   // gate wall, outer and courtyard face
const GATE = { u: 13.1, w: 2.9, spring: 3.7, rise: 1.9 };
const P4 = [26.2, -67.7], P5 = [39.5, -64.8], P6 = [37.6, -57.5], P7 = [43.8, -55.9], P8 = [38.9, -38.5], P9 = [38.5, -36.4], P10 = [23.9, -39.5];      // east wing
const T1 = [24.9, -43.6], T2 = [23.1, -36.1], T3 = [14.4, -38.1], T4 = [16.2, -45.6];                  // feet of the Arengo tower
const F0 = [3.3, -43.8], F1 = [9.1, -68.7], LL = len(F0, F1), DEEP = 5;                               // front of the loggia, south and north end
const LN = [(F1[1]-F0[1]) / -LL, (F1[0]-F0[0]) / LL];                                                 // from the front into the loggia (east)
const back = u => { const p = toward(F1, F0, u); return [p[0] + LN[0]*DEEP, p[1] + LN[1]*DEEP]; };      // back wall of the loggia, u from north
const FLOOR = .75, WALLTOP = 18.56, GALLERY = 9;      // GALLERY: the floor of the covered loggia upstairs                                                                                    // the courtyard is a few steps above the square
const zs = x => -74.5 + (x + 6.1)*.204;                                                              // south face of the tall block
const S0 = [-3.1, zs(-3.1) + 1.95], S1 = [9.7, zs(9.7) + 1.95], SL = len(S0, S1);                     // open edge of the stair
const FOOT = 1.5;      // the parapet starts here: the metre and a half before it is the way on from the courtyard
const STAIR = [[0, FLOOR], [FOOT, FLOOR], [5.9, 4.9], [6.6, 4.9], [11.1, 9], [SL, 9]];
const stairY = u => { for (let i = 1; i < STAIR.length; i++) if (u <= STAIR[i][0]) { const [a, ya] = STAIR[i-1], [b, yb] = STAIR[i]; return ya + (yb-ya)*(u-a)/(b-a || 1); } return 9; };
const WELL = [-.6, -61.3];
// Chapel: front to the west, long side on the courtyard
const H1 = [-1.3, -52.3], H2 = [-2.3, -47.8], H3 = [3, -46.6], H4 = [4, -51.1];
// The voltone. Each arm runs from a mouth (b, left and right seen from outside, set back by the thickness of its wall) to a side of the crossing (a)
const AH = { spring: 4.6, rise: 3.1 };
const onEdge = (p, q, c, w) => { const L = len(p, q); return [toward(p, q, c - w/2), toward(p, q, c + w/2), L]; };
function arm(p, q, c, w, thick, tp, tq, tc = len(tp, tq)/2) {            // mouth in the wall p..q (left, right seen from outside); tower side tp..tq
  const L = len(p, q), n = [(q[1]-p[1])/L, -(q[0]-p[0])/L], inw = v => [v[0] + n[0]*thick, v[1] + n[1]*thick], [b0, b1] = onEdge(p, q, c, w);
  const [a0, a1] = onEdge(tp, tq, tc, w); return { p, q, c, w, thick, L, b0: inw(b0), b1: inw(b1), a0, a1, tp, tq };
}
const NORTH = arm(P5, P4, len(P4, P5) - 3.7, 5.6, .6, T1, T4), EAST = arm(P8, P7, 4.1, 4.1, .6, T2, T1, 5.55);      // kept clear of the Podesta's wall, which runs close along its south side
const WEST = (() => { const b0 = back(20.9), b1 = back(25.1), a0 = [16.05, -45.0], a1 = [15.15, -41.3]; return { b0, b1, a0, a1, w: len(b0, b1) }; })();
const SOUTH = { b0: [13.35, -26.95], b1: [19.25, -25.64], a0: [15.55, -37.83], a1: [21.55, -36.45], w: 6.05 };
const ARMS = [NORTH, EAST, WEST, SOUTH];
// Where each arm meets the sides of the crossing, in the order the sides run
const CROSS = [[T4, T1, NORTH.a1, NORTH.a0], [T1, T2, EAST.a1, EAST.a0], [T2, T3, SOUTH.a1, SOUTH.a0], [T3, T4, WEST.a1, WEST.a0]];
const loggiaPillars = [0, 1, 2, 3].map(i => toward(F1, F0, Math.min(LL - .55, Math.max(.55, LL*i/3))));

// ---- collisions and floor heights ----
export function enzoSolid(geo, B) {
  const reenzo = B.get(149040903), pod = B.get(149040794), tower = B.get(1173957347), chap = B.get(149041187), own = new Set([reenzo, tower, chap]);
  const wall = (a, b, bld = reenzo) => geo.addWall(a, b, 3, bld), chain = (...p) => { for (let i = 1; i < p.length; i++) wall(p[i-1], p[i]); };
  // the generic outlines of these footprints are replaced by the ones below; so is the narrow passage of the Podesta south of the tower
  const old = q => q[0] > 14 && q[0] < 21 && q[1] > -38 && q[1] < -27;
  for (const set of geo.walls.m.values()) for (const w of set) if (own.has(w.building) || (w.building === pod && w.kind === 3 && old(w.a) && old(w.b))) w.off = true;
  chain(NW, SW, SE, NE, NW);                                                                              // tall block
  const g = (p, d) => toward(p[0], p[1], d), gn = g([O1, O2], GATE.u - GATE.w/2), gs = g([O1, O2], GATE.u + GATE.w/2), inner = v => { const u = [(I2[0]-I1[0])/len(I1, I2), (I2[1]-I1[1])/len(I1, I2)], t = (v[0]-I1[0])*u[0] + (v[1]-I1[1])*u[1]; return [I1[0] + u[0]*t, I1[1] + u[1]*t]; }, gni = inner(gn), gsi = inner(gs);
  chain(O1, gn, gni, I1); chain(gsi, gs, O2, O3); chain(gsi, I2, I3); wall(O3, I3); wall(I1, O1);
  chain(H1, H2, H3, H4, H1);
  chain(F1, back(0), back(20.9)); wall(back(25.1), back(LL));
  chain(P4, NORTH.p === P5 ? toward(P4, P5, NORTH.L - NORTH.c - NORTH.w/2) : P4); chain(toward(P4, P5, NORTH.L - NORTH.c + NORTH.w/2), P5, P6, P7, toward(P7, P8, EAST.L - EAST.c - EAST.w/2)); chain(toward(P7, P8, EAST.L - EAST.c + EAST.w/2), P8, P9);
  chain(SE, P4);
  for (const a of ARMS) { wall(a.b0, a.a0); wall(a.b1, a.a1); }
  chain(toward(P4, P5, NORTH.L - NORTH.c - NORTH.w/2), NORTH.b1); chain(toward(P4, P5, NORTH.L - NORTH.c + NORTH.w/2), NORTH.b0);
  chain(toward(P7, P8, EAST.L - EAST.c - EAST.w/2), EAST.b1); chain(toward(P7, P8, EAST.L - EAST.c + EAST.w/2), EAST.b0);
  for (const [p, q, l, r] of CROSS) { wall(p, l); wall(r, q); const m = lerp(T1, T3, .5); for (const c of [p]) geo.addPost(...toward(c, m, .75), .55); }
  for (const p of loggiaPillars) geo.addPost(...p, .62);
  geo.addPost(...WELL, 1.3);
  wall(toward(S0, S1, FOOT), S1); wall(S1, [S1[0], zs(S1[0])]);                                              // side of the stair, open at the foot
  // inBuilding reads these: what is solid at street level, and the covered passages
  reenzo.gf = { d: 3.6, f: [], o: [], i: [],
    g: [[[NW, NE, SE, SW]], [[O1, gn, gni, I1]], [[gs, O2, O3, I3, I2, gsi]], [[H1, H2, H3, H4]],
      [[F1, [9.4, zs(9.4)], SE, P4, NORTH.b1, NORTH.a1, WEST.a0, WEST.b0, back(0)]], [[NORTH.b0, P5, P6, P7, EAST.b1, EAST.a1, NORTH.a0]], [[EAST.b0, P8, P9, P10, EAST.a0]]],
    q: [...ARMS.map(a => [[a.b0, a.b1, a.a1, a.a0]]), [[T1, T2, T3, T4]], [[F1, back(0), back(LL), F0]]] };
  tower.gf = { d: 3.6, g: [], f: [], o: [], i: [], q: [[[T1, T2, T3, T4]]] };
  chap.gf = { d: 3.6, g: [[[H1, H2, H3, H4]]], f: [], o: [], i: [], q: [] };
  // the Podesta: the same building with the wide south arm of the voltone instead of a corridor
  const W0 = [-11.02, -33.99], A = [13.7, -28.62], Bq = [19.6, -27.33];
  // The shop fronts along the old corridor's two long sides go on as far as the mouth of the arm: without them the
  // palace was open (and yet solid) behind its porticoes, and one looked straight through it from the square.
  const front1 = [...W0, ...A, 1], front2 = [...Bq, 45.09, -21.73, 1];
  const gone = pod.gf.i.filter(e => e[4] === 1), same = (p, q) => Math.abs(p[0] - q[0]) < .01 && Math.abs(p[1] - q[1]) < .01;
  for (const set of geo.walls.m.values()) for (const w of set) if (w.building === pod && gone.some(([x0, z0, x1, z1]) => same(w.a, [x1, z1]) && same(w.b, [x0, z0]))) w.off = true;
  for (const [x0, z0, x1, z1] of [front1, front2]) geo.addWall([x1, z1], [x0, z0], 3, pod);
  pod.gf = { ...pod.gf,
    g: [[[T3, SOUTH.a0, A, W0, [-8.99, -42.8], [14.31, -37.59]]], [[SOUTH.a1, T2, P10, [47.78, -34.45], [45.09, -21.73], Bq]]],
    q: [[[[-11.38, -32.43], W0, A, [13.35, -26.95]]], [[Bq, [45.09, -21.73], [44.73, -20], [19.25, -25.64]]]],
    i: [...pod.gf.i.filter(([x0, z0, , , t]) => t !== 1 && !(t === 3 && x0 < -11.3 && z0 < -32)), [-11.38, -32.43, 13.35, -26.95, 3], [19.25, -25.64, 44.73, -20, 3], front1, front2] };
  geo.addWall(SOUTH.a0, SOUTH.b0, 3, pod); geo.addWall(SOUTH.a1, SOUTH.b1, 3, pod);
  // ---- floor heights
  const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1]) + p[i][0]) c = !c; return c; };
  const court = courtRing(), passage = [gn, gs, gsi, gni];
  geo.addSurface((x, z) => (x > -8 && x < 15 && z > -75 && z < -42 && inPoly(x, z, court)) || inPoly(x, z, passage) ? FLOOR : 0);
  const frame = (p, q) => { const L = len(p, q), c = (q[0]-p[0])/L, s = (q[1]-p[1])/L; return (x, z) => [(x-p[0])*c + (z-p[1])*s, -(x-p[0])*s + (z-p[1])*c]; };
  const front = frame(O1, O2);                                                                             // steps outside the gate
  geo.addSurface((x, z) => { const [u, w] = front(x, z); if (w < -.1 || w > 2.4) return 0; const e = Math.abs(u - GATE.u) - 2.1; return Math.min(FLOOR, Math.max(0, Math.min(3 - Math.floor(w / .8 + 1e-6), 3 - Math.floor(Math.max(0, e) / .5)) * .25)); });
  const st = frame(S0, S1); geo.addSurface((x, z) => { const [u, w] = st(x, z); return u > -.2 && u < SL && w < .05 && w > -2.1 ? stairY(u) : 0; });
  const ws = WESTSTEPS(); geo.addSurface((x, z) => { if (!inPoly(x, z, ws.ring)) return 0; const k = (x - ws.x(z)) / .55; return Math.max(0, FLOOR - .25*Math.max(1, Math.ceil(k))); });
}
const courtRing = () => [I1, I2, I3, F0, back(LL), back(0), F1, [9.4, zs(9.4)]];
// Three steps from the raised loggia down into the west arm of the voltone
const WESTSTEPS = () => { const a = WEST.b1, b = WEST.b0, x = z => a[0] + (b[0]-a[0])*(z-a[1])/(b[1]-a[1]); return { ring: [WEST.b1, WEST.b0, lerp(WEST.b0, WEST.a0, .3), lerp(WEST.b1, WEST.a1, .3)], x }; };

// ---- drawing helpers ----
const face = (K, pts, towards, kind, c) => {          // a polygon whose front looks at the point `towards`
  const [a, b, d] = pts, u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [d[0]-a[0], d[1]-a[1], d[2]-a[2]], n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  K.poly((towards[0]-a[0])*n[0] + (towards[1]-a[1])*n[1] + (towards[2]-a[2])*n[2] < 0 ? pts.slice().reverse() : pts, kind, c);
};
// Outline of a pointed passage: [share of the width, height], from the right foot over the arch to the left foot
function profile(K, W, y, h, rise) { const o = outline({ u: 0, y, w: W, h, t: 'p', rise }, K.n); return [...o.slice(1), o[0]].map(([u, v]) => [(u + W/2) / W, v]); }
// Walls and pointed vault of one arm, lofted between its two ends: exactly the outline of the arch cut in the walls, so no gaps
function tube(K, a) {
  if (K.far) return; const N = 4, A = profile(K, len(a.a0, a.a1), 0, AH.spring + AH.rise, AH.rise), B = profile(K, len(a.b0, a.b1), 0, AH.spring + AH.rise, AH.rise);
  const at = (s, y, k) => { const p = lerp(lerp(a.b0, a.b1, s), lerp(a.a0, a.a1, s), k); return [p[0], y, p[1]]; }, pt = (i, k) => at(B[i][0] + (A[i][0]-B[i][0])*k, B[i][1] + (A[i][1]-B[i][1])*k, k);
  for (let j = 0; j < N; j++) for (let i = 1; i < B.length; i++) { const side = B[i-1][1] < AH.spring + .01 && B[i][1] < AH.spring + .01, mid = at(.5, 3.5, (j+.5)/N);
    face(K, [pt(i-1, j/N), pt(i, j/N), pt(i, (j+1)/N), pt(i-1, (j+1)/N)], mid, side ? BRICK : PLASTER, side ? BR : CREAM); }
  for (const s of [0, 1]) for (const k of [0, .5, 1]) { const p = at(s, AH.spring, k), q = at(.5, AH.spring, k), d = len([p[0], p[2]], [q[0], q[2]]), x = p[0] + (q[0]-p[0])*.14/d, z = p[2] + (q[2]-p[2])*.14/d; K.box(x-.22, x+.22, AH.spring-.3, AH.spring, z-.22, z+.22, STONE, STONEC, { back: true, bottom: true }); }
}
// Cross vault over any four-sided room
function crossVault(K, q, spring, rise, c) {
  const N = K.far ? 2 : 10, P = (i, j) => { const s = i/N*2-1, t = j/N*2-1, p = lerp(lerp(q[0], q[1], i/N), lerp(q[3], q[2], i/N), j/N); return [p[0], spring + rise*Math.max(Math.sqrt(Math.max(0, 1-s*s)), Math.sqrt(Math.max(0, 1-t*t))), p[1]]; };
  const m = lerp(q[0], q[2], .5);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = P(i, j), b = P(i+1, j), d = P(i+1, j+1), e = P(i, j+1); for (const t of ((i < N/2) === (j < N/2) ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]])) face(K, t, [m[0], 0, m[1]], PLASTER, c); }
}
// Swallow-tailed battlements along the current wall, following its top
function merlons(K, L, yOf, o = {}) {
  const { w = 1.15, gap = 1, h = 2.2, c = BR } = o, f = [K.o, K.c, K.s], n = Math.max(2, Math.floor((L + gap) / (w + gap))), s = (L - n*w) / (n - 1), pts = [];
  for (let i = 0; i < n; i++) { const u = i*(w+s); pts.push([K.toWorld(u, 0), K.toWorld(u + w, 0), Math.min(yOf(u), yOf(u + w))]); }
  for (const [p, q, y] of pts) { K.line(p, q, y - .02, { c, w, gap, h: h + .02, t: .55 }); [K.o, K.c, K.s] = f; }
}
// The great windows: a pointed relieving arch with a round eye over three (or two) arched lights on marble colonnettes
function trifora(K, u, y, w, n = 3) {
  const h = w*1.12, hole = { u, y, w, h, t: 'p', rise: w*.62 };
  if (K.far) return;
  K.ring(hole, .26, .1, RING, BRICK, 0); K.ring(hole, .16, .16, '#97604a', BRICK, 0, false, .27);
  const p = (w - .16) / n, lh = h*.56;
  for (let i = 0; i < n; i++) { const o = { u: u - w/2 + .08 + p*(i+.5), y: y + .03, w: p - .2, h: lh, t: 'r' }; K.fill({ ...o, fill: GLASS, c: '#4d555c' }, outline(o, K.n), -.26); K.ring(o, .15, .08, RING, BRICK, -.3); K.box(o.u - .025, o.u + .025, y + .03, y + lh - (p-.2)/2, -.26, -.23, PLASTER, '#5d5248'); K.box(o.u - o.w/2, o.u + o.w/2, y + lh - (p-.2)/2 - .04, y + lh - (p-.2)/2 + .02, -.26, -.23, PLASTER, '#5d5248'); }
  for (let i = 1; i < n; i++) { const x = u - w/2 + .08 + p*i; K.lathe(x, -.14, [[.13, y], [.13, y+.1], [.075, y+.18], [.065, y+lh - p*.45], [.13, y+lh - p*.45 + .18], [.16, y+lh - p*.45 + .26], [0, y+lh - p*.45 + .28]], MARBLE, C.marble, { n: 8 }); }
  const ey = y + h - w*.3; K.fill({ u, y: ey - w*.08, w: w*.16, h: w*.16, fill: VOID, c: '#2e261f' }, outline({ u, y: ey - w*.08, w: w*.16, t: 'o' }, K.n), -.26); K.ring({ u, y: ey - w*.08, w: w*.16, t: 'o' }, .1, .08, RING, BRICK, -.3, 'all');
  K.box(u - w/2 - .35, u + w/2 + .35, y - .18, y, -.3, .14, STONE, STONEC, { bottom: true });
}
const triHole = (u, y, w) => ({ u, y, w, h: w*1.12, t: 'p', rise: w*.62, d: .32, fill: BRICK, c: PALE });
const arched = (u, y, w, h, extra = {}) => ({ u, y, w, h, t: 'r', d: .32, fill: GLASS, c: '#3d3f42', f: [.22, .05, RING, BRICK], ...extra });
const square = (u, y, w, h) => ({ u, y, w, h, t: 'q', d: .3, fill: GLASS, c: '#34302c', f: [.14, .05, STONEC, STONE] });
// Square holes left by the scaffolding, all over the old brick
function putlogs(K, L, y0, y1, holes, seed) {
  if (K.far) return; let s = seed; for (let y = y0, r = 0; y < y1; y += 1.55, r++) for (let u = 1 + (r % 2)*.9; u < L - .7; u += 2.3) { s = s*16807 % 2147483647; if (s % 5 === 0) continue;
    if (holes.some(h => Math.abs(u - h.u) < h.w/2 + .5 && y > h.y - .6 && y < h.y + h.h + .7)) continue; K.box(u - .09, u + .09, y, y + .16, -.02, .02, VOID, '#3a2a20'); }
}
// Shop front with its frame, set just proud of the wall
function shop(K, u, w, h, round = false) {
  if (K.far) return; const o = { u, y: .02, w, h, t: round ? 'r' : 'q' };
  K.fill({ ...o, fill: GLASS, c: '#46423a' }, outline(o, K.n), .03); K.ring(o, .16, .1, round ? RING : '#2f3a33', round ? BRICK : PLASTER, 0);
  K.box(u - .03, u + .03, .02, h - (round ? w/2 : 0), .03, .07, PLASTER, '#2b2a24'); K.box(u - w/2, u + w/2, 2.25, 2.33, .03, .075, PLASTER, '#2b2a24'); K.box(u - w/2, u + w/2, .02, .45, .03, .09, STONE, '#8d8070');
}
function awning(K, u0, u1) {
  if (K.far) return K.box(u0, u1, 3.5, 4.2, 0, 1.6, METAL, '#4f665a');
  const a = 4.35, b = 3.6, d = 1.9;
  K.quad([u0, b, d], [u1, b, d], [u1, a, 0], [u0, a, 0], METAL, '#557060'); K.quad([u0, a-.05, 0], [u1, a-.05, 0], [u1, b-.05, d], [u0, b-.05, d], METAL, '#32403a');
  K.box(u0, u1, b-.22, b, d-.06, d, METAL, '#3c4d43', { back: true, bottom: true });
  for (let u = u0 + .1; u < u1; u += 2.4) K.rod([u, 3.0, .02], [u, b - .1, d - .3], .035, .035, METAL, IRON, 5);
}

// ---- the palace ----
export function* enzo(K, G) {
  const H = 23.6, wallP = (p, q, y0, y1, opts) => { K.world(); const L = K.edge(p, q); K.wall(0, L, y0, y1, 0, { c: BR, ...opts }); return L; };
  // ---- West front on the Piazza del Nettuno: two triple windows, the stepped gable of merlons
  {
    const L = len(NW, SW), top = u => H + 2.4*(1 - Math.abs(u/L*2 - 1));
    const tri = [triHole(L*.335, 16.3, 3.5), triHole(L*.7, 16.3, 3.5)];
    const holes = [...tri, ...[.26, .61, .81].map(k => arched(L*k, 10.3, 1.05, 2.4)), arched(L*.22, 5.4, 1.15, 2.1), square(L*.47, 5.6, .95, 1.5), arched(L*.69, 5.4, 1.15, 2.1), square(L*.82, 5.6, .9, 1.4)];
    wallP(NW, SW, 0, H, { holes, top: [[L, H], [L/2, H + 2.4], [0, H]] });
    for (const t of tri) trifora(K, t.u, t.y, t.w);
    putlogs(K, L, 5, H - 1, holes, 11); merlons(K, L, top);
    for (const [k, w] of [[.13, 2.6], [.45, 3], [.8, 3]]) shop(K, L*k + .4, w, 3.2); awning(K, .9, L - .5);
    if (!K.far) { K.box(-.03, .9, 0, 3.6, -.02, .2, STONE, '#b9a78d'); K.box(-.04, 1, 3.6, 3.85, -.02, .27, STONE, STONEC, { bottom: true });
      K.rod([.55, 5.6, 0], [.3, 5.9, 1.1], .06, .045, METAL, IRON); K.rod([.55, 4.6, 0], [.3, 5.9, 1.1], .04, .04, METAL, IRON); K.lathe(.3, 1.1, [[.05, 5.15], [.22, 5.35], [.27, 5.85], [.05, 5.95]], METAL, '#c9b075', { n: 6 }); K.lathe(.3, 1.1, [[.34, 5.85], [0, 6.2]], METAL, IRON, { n: 6 }); }
  }
  yield;
  // ---- North front on Via Rizzoli: four great windows, terracotta band under the battlements
  {
    const L = len(NE, NW), tri = [.15, .385, .62, .855].map(k => triHole(L*k, 16.2, 3.3));
    const holes = [...tri, ...row(6, .5, L - .5, {}).map(o => arched(o.u, 10.3, 1.1, 2.5)), ...row(8, 1.5, L - .5, {}).map(o => arched(o.u, 5.5, 1.05, 2))];
    wallP(NE, NW, 0, H, { holes }); for (const t of tri) trifora(K, t.u, t.y, t.w);
    putlogs(K, L, 5, H - 2, holes, 23); K.band(0, L, H - 1.2, H - .45, 0, ZIGZAG, '#b27b5c', .5, .05); K.mould(0, L, H - .45, H - .2, .16, RING, BRICK); merlons(K, L, () => H);
    for (let i = 0; i < 7; i++) shop(K, 3 + i*(L - 4)/7 + 1.2, 2.5, 3.2); awning(K, 2.2, L - .2);
    if (!K.far) { K.box(.35, 1.75, .9, 3.5, 0, .14, STONE, '#cbbfa8'); K.poly([[.25, 3.5, .15], [1.85, 3.5, .15], [1.05, 4.15, .15]], CARVED, '#cbbfa8'); K.box(.55, 1.55, 1.3, 3, .14, .16, CARVED, '#b7aa93'); }
  }
  yield;
  // ---- East front on Piazza Re Enzo
  {
    const L = len(SE, NE), top = u => H + 2.4*(1 - Math.abs(u/L*2 - 1)), tri = triHole(L*.5, 16.3, 3.3);
    const holes = [tri, ...[.2, .48, .76].flatMap(k => [arched(L*k, 10.3, 1.05, 2.4), arched(L*k, 5.5, 1, 2)]), arched(L*.14, 16.6, 1, 2.2), arched(L*.86, 16.6, 1, 2.2)];
    wallP(SE, NE, 0, H, { holes, top: [[L, H], [L/2, H + 2.4], [0, H]] }); trifora(K, tri.u, tri.y, tri.w);
    putlogs(K, L, 5, H - 1, holes, 37); merlons(K, L, top);
    for (const k of [.2, .48, .76]) shop(K, L*k, 2.6, 3.9, true);
  }
  // ---- South front, over the courtyard
  {
    const L = len(SW, SE), tri = [triHole(L*.2, 16.2, 3.2), triHole(L*.52, 16.2, 3.2)];
    const holes = [...tri, ...row(5, 1, L - 1, {}).map(o => arched(o.u, 11.2, 1.05, 2.2))];
    wallP(SW, SE, 0, H, { holes }); for (const t of tri) trifora(K, t.u, t.y, t.w); merlons(K, L, () => H);
  }
  // Roof inside the battlements, ridge from west to east
  { K.world(); const c = lerp(lerp(NW, SW, .5), lerp(NE, SE, .5), .5), in_ = p => toward(p, c, .7), a = in_(NW), b = in_(NE), d = in_(SE), e = in_(SW), rw = lerp(a, e, .5), re = lerp(b, d, .5), y = H - .5, r = H + 1.5, P = (p, h) => [p[0], h, p[1]];
    face(K, [P(a, y), P(b, y), P(re, r), P(rw, r)], [c[0], 60, c[1]], 0, TILE); face(K, [P(e, y), P(d, y), P(re, r), P(rw, r)], [c[0], 60, c[1]], 0, TILE);
    for (const [p, q, m] of [[a, e, rw], [b, d, re]]) face(K, [P(p, y), P(q, y), P(m, r)], [c[0], y, c[1]], BRICK, DARK);
    K.lid([NW, NE, SE, SW], H - .55, 0, col(TILE, .8));
  }
  yield;
  // ---- The wall with the gate
  {
    const L = len(O1, O2), g = GATE, gh = g.spring + g.rise - FLOOR;
    wallP(O1, O2, 0, 7.4, { thick: .7, holes: [{ u: g.u, y: 0, w: g.w, h: g.spring + g.rise, t: 'p', rise: g.rise, open: true, f: [.3, .1, RING, BRICK] }, square(2.4, 4.6, .8, 1), square(19.4, 4.6, .8, 1)] });
    K.ring({ u: g.u, y: 0, w: g.w, h: g.spring + g.rise, t: 'p', rise: g.rise }, .22, .18, '#97604a', BRICK, 0, false, .32);
    K.mould(0, L, 7.15, 7.4, .18, RING, BRICK); K.mould(0, L, 7.4, 7.55, .24, STONEC, STONE);
    if (!K.far) { putlogs(K, L, 1.6, 6.6, [{ u: g.u, y: 0, w: 7, h: 7 }, { u: 6, y: 1.5, w: 4.4, h: 5 }, { u: 17.6, y: 1.5, w: 4, h: 5 }], 41);
      for (const s of [-1, 1]) { const u = g.u + s*2.55; K.box(u - .3, u + .3, 4.45, 4.65, 0, .42, STONE, STONEC, { bottom: true }); K.lathe(u, .2, [[.24, 4.65], [.3, 4.9], [.16, 5.05]], CARVED, STONEC, { n: 8 }); K.ball(u, 5.27, .22, .2, CARVED, STONEC, 8); }
      // the arms of the podesta over the left tablet, a cornice over the right ones
      K.box(3.9, 8.2, 4.55, 5.95, 0, .08, STONE, '#b9a890'); K.box(3.75, 8.35, 5.95, 6.15, 0, .22, STONE, STONEC, { bottom: true }); for (let i = 0; i < 4; i++) K.poly([[4.25 + i*.95, 5.75, .1], [4.25 + i*.95, 5.15, .1], [4.55 + i*.95, 4.8, .1], [4.85 + i*.95, 5.15, .1], [4.85 + i*.95, 5.75, .1]], CARVED, '#cbb9a0');
      K.box(15.9, 19.4, 4.9, 5.1, 0, .2, STONE, STONEC, { bottom: true }); }
    // fan of three steps down to the square
    for (let i = 0; i < (K.far ? 1 : 3); i++) { const y = K.far ? .4 : FLOOR - i*.25, e = 2.1 + i*.5; K.box(g.u - e, g.u + e, 0, y, 0, .8*(i+1), STONE, '#cdc6b8'); }
    const L2 = wallP(O2, O3, 0, 7.4, { holes: [square(len(O2, O3)/2, 3.2, 1, 1.3)] }); K.mould(0, L2, 7.15, 7.4, .18, RING, BRICK); K.mould(0, L2, 7.4, 7.55, .24, STONEC, STONE);
    // courtyard face, gate passage, flat terrace
    const iL = len(I2, I1), along = p => ((p[0]-I2[0])*(I1[0]-I2[0]) + (p[1]-I2[1])*(I1[1]-I2[1])) / iL;
    const gn = toward(O1, O2, g.u - g.w/2), gs = toward(O1, O2, g.u + g.w/2), u0 = along(gs), u1 = along(gn);
    wallP(I2, I1, FLOOR, 7.4, { thick: .25, holes: [{ u: (u0+u1)/2, y: FLOOR, w: u1-u0, h: gh, t: 'p', rise: g.rise, open: true, f: [.25, .08, RING, BRICK] }, { u: 2.6, y: FLOOR, w: 1.5, h: 2.7, t: 'r', d: .2, fill: DOOR, c: '#4d3526' }, square(5, 3.4, .9, 1.1)] });
    const L3 = wallP(I3, I2, FLOOR, 7.4, { holes: [{ u: 3.6, y: FLOOR, w: 2.3, h: 3.4, t: 'q', d: .2, fill: DOOR, c: '#4a3425' }] }); K.mould(0, L3, 7.2, 7.4, .14, RING, BRICK);
    K.world(); const nI = toward(I2, I1, u1), sI = toward(I2, I1, u0);
    tube_gate(K, gs, gn, sI, nI, O1, O2);
    K.lid([O1, O2, O3, I3, I2, I1], 7.35, STONE, '#9a8a76');
    K.lid([gn, gs, sI, nI], FLOOR, STONE, '#a49a8c');
    if (!K.far) { K.fence(toward(I1, I2, .4), toward(I1, I2, iL - .3), 1.05, 7.35); K.fence(I2, I3, 1.05, 7.35);
      // the iron leaves of the gate, open against the sides of the passage
      for (const [a, b] of [[gs, sI], [gn, nI]]) { const m = toward(a, lerp(gs, gn, .5), .1), n = toward(b, lerp(sI, nI, .5), .1); K.fence(toward(m, n, .9), toward(m, n, 2.35), 3.3, FLOOR); } }
  }
  yield;
  // ---- Courtyard: paving, the two-storey loggia on the east
  K.world(); K.lid(courtRing(), FLOOR, STONE, '#a49a8c');
  {
    K.world(); const L = K.edge(F1, F0), P = L/3, ground = [], upper = [];
    for (let i = 0; i < 3; i++) { ground.push({ u: P*(i+.5), y: FLOOR, w: P - 1.1, h: 8.1 - FLOOR, t: 's', rise: 3, open: true, f: [.34, .07, RING, BRICK] }); upper.push({ u: P*(i+.5), y: 10.15, w: P - 1.05, h: 15.9 - 10.15, t: 's', rise: 2.7, open: true, f: [.3, .06, RING, BRICK] }); }
    K.wall(0, L, FLOOR, 10.15, 0, { c: PALE, thick: .8, holes: ground }); K.wall(0, L, 10.15, 18.2, 0, { c: PALE, thick: .7, holes: upper }); K.wall(0, L, 18.2, WALLTOP, -.03, { c: PALE });      // no slit of sky under the roof
    K.mould(0, L, 10.02, 10.24, .12, STONEC, STONE); K.band(0, L, 17, 17.6, 0, ARCHLETS, RING, .7, .16); K.mould(0, L, 17.95, 18.25, .26, RING, BRICK); merlons(K, L, () => 18.25, { c: PALE, h: 1.9, w: 1.05, gap: .95 });
    if (!K.far) { for (let i = 0; i <= 3; i++) { const u = Math.min(L - .55, Math.max(.55, P*i)); for (const [y, r] of [[5.1, .7], [13.2, .6]]) K.box(u - r, u + r, y - .28, y, -.9, .1, STONE, STONEC, { bottom: true, back: true }); K.box(u - .66, u + .66, FLOOR, FLOOR + .28, -.88, .08, STONE, STONEC, { back: true }); }
      for (let i = 0; i < 3; i++) { K.rod([P*i + .5, 5.7, -.4], [P*(i+1) - .5, 5.7, -.4], .035, .035, METAL, IRON, 5); K.rod([P*i + .5, 13.6, -.35], [P*(i+1) - .5, 13.6, -.35], .03, .03, METAL, IRON, 5); } }
    // inside: floor of the upper gallery, vaults, back wall
    if (!K.far) { for (let i = 0; i < 3; i++) { K.vault(P*i, P*(i+1), -DEEP, -.75, 5.1, 3.05, CREAM); K.vault(P*i, P*(i+1), -DEEP, -.65, 13.2, 2.85, CREAM); }
      K.quad([0, 9, -.6], [L, 9, -.6], [L, 9, -DEEP], [0, 9, -DEEP], BRICK, '#a8614a');
      // stone corbels on the back wall: the vaults come down on something instead of hanging in points
      for (let i = 0; i <= 3; i++) for (const y of [5.1, 13.2]) { const u = Math.min(L - .3, Math.max(.3, P*i)); K.box(u - .3, u + .3, y - .12, y + .08, -DEEP, -DEEP + .42, STONE, STONEC, { bottom: true, back: true }); K.box(u - .18, u + .18, y - .48, y - .12, -DEEP, -DEEP + .22, STONE, STONEC, { bottom: true, back: true }); }
      for (const u of [.02, L - .02]) { const s = u < 1 ? 1 : -1; for (const [y0, y1] of [[FLOOR, 9], [s > 0 ? 13.2 : 9, 17]]) K.quad(...(s > 0 ? [[u, y0, -.7], [u, y0, -DEEP], [u, y1, -DEEP], [u, y1, -.7]] : [[u, y0, -DEEP], [u, y0, -.7], [u, y1, -.7], [u, y1, -DEEP]]), BRICK, DARK); } }
    const door = (u, w = 1.7, y = FLOOR, h = 2.9) => ({ u, y, w, h, t: 'r', d: .25, fill: DOOR, c: '#3f3328', f: [.25, .07, RING, BRICK] });
    K.wall(0, WEST_U0(), FLOOR, 9, -DEEP, { c: DARK, holes: [door(P*.62), door(P*1.5), door(P*2.2, 1.5)] });
    K.wall(WEST_U0(), L, FLOOR, 9, -DEEP + .02, { c: DARK, thick: .02, holes: [{ u: (WEST_U0() + L - .45)/2 + .02, y: FLOOR, w: L - .45 - WEST_U0(), h: AH.spring + AH.rise - FLOOR, t: 'p', rise: AH.rise, open: true }] });
    K.wall(0, L, 9, WALLTOP, -DEEP, { c: DARK, holes: [arched(P*.5, 10.6, 1.5, 3), { u: P*1.5, y: 9, w: 2, h: 3.6, t: 'q', d: .25, fill: DOOR, c: '#3f3328', f: [.35, .12, STONEC, STONE] }, arched(P*2.5, 10.6, 1.5, 3)] });
    if (!K.far) K.poly([[P*1.5 - 1.3, 12.75, -DEEP + .14], [P*1.5 + 1.3, 12.75, -DEEP + .14], [P*1.5, 13.7, -DEEP + .14]], CARVED, STONEC);
  }
  yield;
  // ---- The corner between the tall block, the loggia and the east wing. It is solid on the plan (nobody can stand there) but
  // nothing was built over it: from the top of the stair, and over the gate wall from the fountain, one saw through the palace.
  { K.world(); const N = [9.4, zs(9.4)], H = 18.55, ROOF = 13.2, ring = [F1, back(0), SE, N], E = [14.4, zs(14.4)];
    const side = (p, q, y0, y1, towards, o = {}) => { K.world(); let L = K.edge(p, q); if ((len(K.toWorld(L/2, 1), towards) < len(K.toWorld(L/2, -1), towards)) === false) K.edge(q, p); K.wall(0, L, y0, y1, 0, { c: PALE, ...o }); return L; };
    const mid = [(F1[0] + back(0)[0] + SE[0] + N[0])/4, (F1[1] + back(0)[1] + SE[1] + N[1])/4], out = p => [2*p[0] - mid[0], 2*p[1] - mid[1]];
    // the outer faces: full height except where one walks through, above the floor of the loggia
    for (const [p, q, open] of [[N, F1, true], [F1, back(0), true], [back(0), SE], [SE, N]]) { const towards = out(lerp(p, q, .5));
      if (!open) { side(p, q, FLOOR, H, towards); continue; }
      side(p, q, FLOOR, GALLERY, towards); const L = side(p, q, ROOF, H, towards);
      if (p === N) { K.mould(0, L, ROOF, ROOF + .24, .1, STONEC, STONE); K.mould(0, L, H - .3, H, .16, RING, BRICK); merlons(K, L, () => H, { c: PALE, h: 1.9, w: .8, gap: .6 }); } }
    // the vestibule at the head of the stair: brick floor, east wall, plaster ceiling, and the bit of parapet by the loggia's corner
    const inside = [11, -69.5], foot = toward(S0, S1, 12.55);
    K.world(); K.lid([foot, F1, back(0), E, [S1[0], zs(S1[0]) - .05]], GALLERY + .012, STONE, '#a8614a');
    { K.world(); K.edge(F1, back(0)); K.box(-.02, .85, GALLERY - .2, ROOF, -.12, .12, BRICK, PALE, { back: true }); }      // closes the end of the loggia's thick front wall
    // (its far wall has the shut door towards the stair of the Sala degli Atti, as on the plan of the first floor)
    side(back(0), E, GALLERY, ROOF, inside, { holes: [{ u: len(back(0), E)/2, y: GALLERY, w: 1.5, h: 2.8, t: 'r', d: .25, fill: DOOR, c: '#3f3328', f: [.25, .07, RING, BRICK] }] }); { K.world(); const M = K.edge(foot, F1); K.box(-.14, M, GALLERY - .2, GALLERY + .95, -.14, .14, BRICK, PALE, { back: true }); K.box(-.18, M, GALLERY + .95, GALLERY + 1.05, -.18, .18, STONE, STONEC, { back: true, bottom: true }); }
    K.world(); K.lid([N, F1, back(0), E], ROOF, PLASTER, CREAM, -1); }
  // ---- The covered stair along the north side of the courtyard
  stair(K);
  yield;
  // ---- The end of the loggia: the marble portal of the Salone del Podesta, up its three steps (the door is shut)
  { K.world(); const p = back(LL - .03), q = [F0[0] + (F1[0]-F0[0])*.03/LL, F0[1] + (F1[1]-F0[1])*.03/LL]; let L = K.edge(p, q); if (len(K.toWorld(L/2, 1), F1) > len(K.toWorld(L/2, -1), F1)) L = K.edge(q, p);
    const m = L/2, y = GALLERY + .45, door = { u: m, y, w: 1.6, h: 2.9, t: 'r' };
    for (let i = 0; i < 3; i++) K.box(m - 1.7 + i*.18, m + 1.7 - i*.18, GALLERY + i*.15, GALLERY + (i+1)*.15, 0, .9 - i*.28, STONE, '#c9c2b4', { back: true });
    K.fill(door, outline(door, K.n), .02); K.quad([m - .8, y, .03], [m + .8, y, .03], [m + .8, y + 2.9, .03], [m - .8, y + 2.9, .03], PLASTER, '#4a3020'); K.box(m - .015, m + .015, y, y + 2.9, .02, .05, PLASTER, '#241a12');
    for (const d of [-1.05, 1.05]) { K.box(m + d - .16, m + d + .16, y, y + 3.05, .02, .2, STONE, '#cfc8ba', { back: true }); K.box(m + d - .23, m + d + .23, y + 3.05, y + 3.3, .02, .26, STONE, '#ddd6c8', { back: true }); }
    K.box(m - 1.35, m + 1.35, y + 3.3, y + 3.75, .02, .24, STONE, '#cfc8ba', { back: true, bottom: true }); K.box(m - 1.5, m + 1.5, y + 3.75, y + 3.92, .02, .34, STONE, '#ddd6c8', { back: true, bottom: true });
    K.poly([[m - 1.4, y + 3.92, .2], [m + 1.4, y + 3.92, .2], [m, y + 4.65, .2]], CARVED, '#d8d1c2'); K.box(m - .25, m + .25, y + 4.55, y + 5.15, .05, .25, STONE, '#cfc8ba', { back: true }); }
  yield;
  // ---- Well
  { K.world(); const [x, z] = WELL, oct = r => Array.from({ length: 8 }, (_, i) => [x + Math.cos((i+.5)*Math.PI/4)*r, z + Math.sin((i+.5)*Math.PI/4)*r]);
    K.prism(oct(1.35), FLOOR, FLOOR + .2, STONE, '#8f877a');
    K.lathe(x, z, [[.98, FLOOR+.2], [.92, FLOOR+.34], [.82, FLOOR+.42], [.82, FLOOR+1.16], [.92, FLOOR+1.2], [.92, FLOOR+1.36], [.66, FLOOR+1.36], [.66, FLOOR+1.1]], STONE, '#8d8578', { n: 20 }); K.lathe(x, z, [[.66, FLOOR+1.1], [0, FLOOR+1.1]], VOID, '#1c1a17', { n: 20 });
    if (!K.far) { for (const s of [-1, 1]) { K.box(x + s*.82 - .04, x + s*.82 + .04, FLOOR+.62, FLOOR+1.06, z - .22, z + .22, CARVED, '#a59c8c', { back: true, bottom: true }); }
      const pts = [[x, -.78], [x, -.78], [x, -.62], [x, -.34], [x, 0], [x, .34], [x, .62], [x, .78], [x, .78]].map(([, k], i) => [x, FLOOR + [1.36, 2.9, 3.25, 3.52, 3.62, 3.52, 3.25, 2.9, 1.36][i], z + k]);
      for (let i = 1; i < pts.length; i++) K.rod(pts[i-1], pts[i], .04, .04, PLASTER, IRON, 5);
      K.rod([x, FLOOR+3.6, z], [x, FLOOR+4.05, z], .06, .02, PLASTER, IRON, 5); K.ball(x, FLOOR+3.78, z, .12, PLASTER, IRON, 6);
      for (let i = 0; i < 12; i++) { const a = i*Math.PI/6, b = a + Math.PI/6; K.rod([x, FLOOR+3.15 + Math.sin(a)*.22, z + Math.cos(a)*.22], [x, FLOOR+3.15 + Math.sin(b)*.22, z + Math.cos(b)*.22], .03, .03, PLASTER, IRON, 4); }
      K.rod([x, FLOOR+3.6, z], [x, FLOOR+3.37, z], .025, .025, PLASTER, IRON, 4); K.rod([x, FLOOR+2.93, z], [x, FLOOR+1.4, z], .018, .018, PLASTER, '#4a423a', 4); } }
  chapel(K);
  yield;
  // ---- East wing: the outer faces towards Piazza Re Enzo, with the mouths of the voltone
  {
    const WH = 19, mouth = a => ({ u: a.c, y: 0, w: a.w, h: AH.spring + AH.rise, t: 'p', rise: AH.rise, open: true, f: [.45, .12, RING, BRICK] });
    { const L = len(P5, P4), holes = [mouth(NORTH), ...[9.6, 12.9, 16.1].flatMap(y => [.15, .42, .7].map(k => arched(L*k, y, 1.05, 2.1))), arched(L*.14, 3.2, 1, 1.9)];
      wallP(P5, P4, 0, WH, { holes, thick: NORTH.thick }); putlogs(K, L, 9, WH - 1, holes, 51); K.mould(0, L, WH - .3, WH, .2, RING, BRICK); merlons(K, L, () => WH, { h: 2.1 }); }
    { const L = len(P8, P7), holes = [mouth(EAST), ...[10, 13.3, 16.2].flatMap(y => [.2, .55, .83].map(k => arched(L*k, y, 1.05, 2.1))), arched(L*.55, 5.4, 1.2, 2.3), arched(L*.83, 5.4, 1.2, 2.3), { u: L*.55, y: 0, w: 1.6, h: 3.3, t: 'r', d: .3, fill: DOOR, c: '#3f3328', f: [.3, .08, RING, BRICK] }];
      wallP(P8, P7, 0, WH, { holes, thick: EAST.thick }); putlogs(K, L, 9, WH - 1, holes, 61); K.mould(0, L, WH - .3, WH, .2, RING, BRICK); merlons(K, L, () => WH, { h: 2.1 }); }
    wallP(P4, SE, 0, WH, {});
    for (const [p, q] of [[P9, P8], [P6, P5]]) { const L = wallP(p, q, 0, WH, {}); K.mould(0, L, WH - .3, WH, .2, RING, BRICK); }
    K.world(); K.hip([F1, [9.4, zs(9.4)], SE, P4, P5, P6, P7, P8, P9, P10, T1, T4, [15.1, -41.1], back(LL), F0], WH - .45, .16, 0);      // the roof covers the west arm too: it was left open to the sky
  }
  // ---- Torre dei Lambertini: brick shaft and an open belvedere under a tiled roof
  { K.world(); const t = [P6, P7, [45.7, -63.2], P5], h = 25.4;
    for (let i = 0; i < 4; i++) { let p = t[i], q = t[(i+1)%4]; const m = lerp(t[0], t[2], .5), L = len(p, q), n = [(q[1]-p[1])/L, -(q[0]-p[0])/L], mid = lerp(p, q, .5); if ((mid[0]-m[0])*-n[0] + (mid[1]-m[1])*-n[1] < 0) [p, q] = [q, p];
      const outer = i === 0 || i === 1 || i === 2, holes = outer ? [arched(L/2, 9.5, .9, 1.9), arched(L/2, 13.8, .9, 1.9), arched(L/2, 18.2, .9, 1.9), arched(L/2, 22.3, .8, 1.6), ...(i === 1 ? [{ u: L/2, y: 0, w: 1.9, h: 4, t: 'p', d: .35, fill: DOOR, c: '#3f3328', f: [.35, .1, RING, BRICK] }] : [arched(L/2, 5, .9, 1.8)])] : [];
      wallP(p, q, 0, h, { holes }); if (outer) putlogs(K, L, 6, h - 1, holes, 71 + i); K.mould(0, L, h - .35, h, .28, RING, BRICK);
      // piers and arches of the belvedere
      K.wall(0, L, h, h + 3.6, -.05, { c: BR, thick: .55, holes: [{ u: L/2, y: h, w: L - 2, h: 3.3, t: 's', rise: .5, open: true }] }); K.mould(.9, L - .9, h + .9, h + 1.05, .02, STONEC, STONE); if (!K.far) K.box(L/2 - .2, L/2 + .2, h, h + 3.3, -.5, -.2, BRICK, BR, { back: true }); }
    K.world(); K.lid(t, h + .02, STONE, '#8a7a68'); K.hip(t, h + 3.6, .5, .85); }
  yield;
  // ---- The voltone: four arms and the crossing under the Arengo tower, with the patron saints of Alfonso Lombardi on its piers
  K.world(); for (const a of ARMS) tube(K, a);
    // above the south mouth the lintels of the portico stop: close the spandrels, or one sees the sky over the vault
    if (!K.far) { const m = SOUTH, o = profile(K, len(m.b0, m.b1), 0, AH.spring + AH.rise, AH.rise), c = lerp(m.b0, m.b1, .5), x = lerp(m.a0, m.a1, .5), out = [2*c[0] - x[0], 8, 2*c[1] - x[1]], at = (t, y) => { const q = lerp(m.b0, m.b1, t); return [q[0], y, q[1]]; };
      for (let i = 1; i < o.length; i++) { const [a, ya] = o[i-1], [b, yb] = o[i]; if (Math.min(ya, yb) < AH.spring - .01 || Math.abs(a - b) < 1e-4) continue; face(K, [at(a, ya), at(b, yb), at(b, 9.4), at(a, 9.4)], out, PLASTER, '#c4a07c'); } }
  if (!K.far) {
    for (const [p, q, l, r] of CROSS) { K.world(); const L = K.edge(p, q), u0 = len(p, l), u1 = len(p, r);      // seen from inside the crossing
      K.wall(0, L, 0, 9.05, .02, { c: BR, thick: .02, holes: [{ u: (u0+u1)/2, y: 0, w: u1-u0, h: AH.spring + AH.rise, t: 'p', rise: AH.rise, open: true, f: [.3, .1, RING, BRICK] }] }); }
    K.world(); crossVault(K, [T4, T1, T2, T3], 7.1, 1.85, CREAM);
    const m = lerp(T1, T3, .5);
    for (const c of [T1, T2, T3, T4]) { const p = toward(c, m, .62), yaw = Math.atan2(m[0]-p[0], m[1]-p[1]); K.frame(p[0], p[1], yaw);
      K.box(-.55, .55, 0, 1.1, -.45, .35, STONE, STONEC, { back: true }); K.box(-.45, .45, 1.1, 3.4, -.45, .12, BRICK, PALE, { back: true }); K.box(-.55, .55, 3.4, 3.65, -.45, .35, STONE, STONEC, { back: true, bottom: true });
      K.figure(0, .02, 3.65, 2.1, '#a96a48', CARVED, { arm: .6 }); K.box(-.6, .6, 6.2, 6.4, -.45, .3, STONE, STONEC, { back: true, bottom: true }); }
    K.world();
    // shops along the arms, on the side walls, facing into the passage
    for (const a of [NORTH, EAST, SOUTH]) { const mid = lerp(lerp(a.b0, a.b1, .5), lerp(a.a0, a.a1, .5), .5);
      for (const [p, q] of [[a.b0, a.a0], [a.a1, a.b1]]) { K.world(); let L = K.edge(p, q); if (L < 6) continue; if (len(K.toWorld(L/2, 1), mid) > len(K.toWorld(L/2, -1), mid)) K.edge(q, p);
        for (let i = 0, n = Math.floor(L / 4.2); i < n; i++) shop(K, L*(i+.5)/n, 2.2, 3, i % 2 === 0); } }
    K.world();
  }
  // Steps from the raised loggia down into the west arm
  if (!K.far) { K.world(); const a = WEST.b1, b = WEST.b0; for (let i = 0; i < 2; i++) { const y = FLOOR - .25*(i+1), d = [(WEST.a0[0] + WEST.a1[0] - a[0] - b[0])/2, (WEST.a0[1] + WEST.a1[1] - a[1] - b[1])/2], l = Math.hypot(...d), s = (i*.55)/l, e = ((i+1)*.55)/l;
      const q = (p, to, k) => [p[0] + (to[0]-p[0])*k, p[1] + (to[1]-p[1])*k], a0 = q(a, WEST.a1, s), b0 = q(b, WEST.a0, s), a1 = q(a, WEST.a1, e), b1 = q(b, WEST.a0, e);
      face(K, [[a0[0], y, a0[1]], [b0[0], y, b0[1]], [b1[0], y, b1[1]], [a1[0], y, a1[1]]], [a0[0], 10, a0[1]], STONE, '#b3aa9a'); face(K, [[a1[0], 0, a1[1]], [b1[0], 0, b1[1]], [b1[0], y, b1[1]], [a1[0], y, a1[1]]], [WEST.a0[0], 1, WEST.a0[1]], STONE, '#968d7f'); }
    face(K, [[a[0], FLOOR - .25, a[1]], [b[0], FLOOR - .25, b[1]], [b[0], FLOOR, b[1]], [a[0], FLOOR, a[1]]], [WEST.a0[0], 1, WEST.a0[1]], STONE, '#968d7f'); }
  if (G) { G.turn(0, 0, -.2075); for (const a of ARMS) G.poly([a.b0, a.b1, a.a1, a.a0], 3, '#8b8174'); G.poly([T1, T2, T3, T4], 3, '#978c7e'); }
  K.world();
}
const WEST_U0 = () => 20.9;
// Passage through the gate wall: same pointed outline as the arches at both ends
function tube_gate(K, gs, gn, sI, nI) {
  if (K.far) return; const g = GATE, W = g.w;
  const n = [(gs[0]-gn[0])/W, (gs[1]-gn[1])/W], back_ = [-n[1], n[0]];                                  // from the outer face into the wall
  const s = Math.sign((sI[0]-gs[0])*back_[0] + (sI[1]-gs[1])*back_[1]), b = d => p => [p[0] + back_[0]*s*d, p[1] + back_[1]*s*d], a0 = b(.7)(gs), a1 = b(.7)(gn);
  const depthS = len(gs, sI), depthN = len(gn, nI), e0 = lerp(sI, gs, .25/depthS), e1 = lerp(nI, gn, .25/depthN);
  const at = (t, y, k) => { const p = lerp(lerp(a0, a1, t), lerp(e0, e1, t), k); return [p[0], y, p[1]]; };
  const A = profile(K, len(a0, a1), FLOOR, g.spring + g.rise - FLOOR, g.rise), B = profile(K, len(e0, e1), FLOOR, g.spring + g.rise - FLOOR, g.rise);
  for (let i = 1; i < A.length; i++) face(K, [at(A[i-1][0], A[i-1][1], 0), at(A[i][0], A[i][1], 0), at(B[i][0], B[i][1], 1), at(B[i-1][0], B[i-1][1], 1)], at(.5, 2.5, .5), BRICK, PALE);
}
function stair(K) {
  K.world(); K.edge(S0, S1); const L = SL, w = 1.95, hole = (u, w_, h) => ({ u, y: FLOOR, w: w_, h, t: 's', rise: h*.45, d: .6, fill: BRICK, c: '#6a4a38', f: [.28, .06, RING, BRICK] });
  const rail = .95, END = 12.55, top = [[END, 9 + rail], [11.1, 9 + rail], [6.6, 4.9 + rail], [5.9, 4.9 + rail], [FOOT, FLOOR + rail], [FOOT, FLOOR]];
  // the wall that carries the flight and is its parapet
  K.wall(FOOT, END, FLOOR, 9 + rail, 0, { c: PALE, holes: [hole(4.9, 2.4, 2.6), hole(8.8, 3.4, 4.6)], top: top.slice(0, -1) }); K.wall(END, L, FLOOR, 9, 0, { c: PALE });
  if (!K.far) { for (let i = 1; i < top.length - 1; i++) { const [a, ya] = top[i-1], [b, yb] = top[i];
      K.quad([b, yb, 0], [a, ya, 0], [a, ya, -.28], [b, yb, -.28], STONE, STONEC);
      K.quad([a, Math.max(FLOOR, ya - rail), -.28], [b, Math.max(FLOOR, yb - rail), -.28], [b, yb, -.28], [a, ya, -.28], BRICK, PALE, { uv: [[a, 0], [b, 0], [b, rail], [a, rail]] });
      K.quad([b, yb - .1, .001], [a, ya - .1, .001], [a, ya, .07], [b, yb, .07], STONE, STONEC); K.quad([b, yb, .07], [a, ya, .07], [a, ya, 0], [b, yb, 0], STONE, STONEC);
      if (b - a !== 0) { const k = [(a+b)/2, (ya+yb)/2 - .5]; if (Math.abs(a - b) > 1.5) for (const t of [.3, .7]) { const u = a + (b-a)*t, y = ya + (yb-ya)*t - .52; K.ring({ u, y: y - .2, w: .4, t: 'o' }, .09, .06, STONEC, STONE, 0, 'all'); } } }
    // treads and risers
    for (let i = 0; i < STAIR.length - 1; i++) { const [a, ya] = STAIR[i], [b, yb] = STAIR[i+1]; if (yb === ya) { if (b - a > .2 && ya > FLOOR) K.quad([a, ya, -.28], [b, ya, -.28], [b, ya, -w], [a, ya, -w], STONE, '#a89e8e'); continue; }
      const n = Math.round((yb - ya) / .2), du = (b - a)/n, dy = (yb - ya)/n; for (let j = 0; j < n; j++) { const u = a + du*j, y = ya + dy*(j+1); K.quad([u, y - dy, -w], [u, y - dy, -.28], [u, y, -.28], [u, y, -w], STONE, '#8f8577'); K.quad([u, y, -.28], [u + du, y, -.28], [u + du, y, -w], [u, y, -w], STONE, '#b3a998'); } }
    K.quad([FOOT, FLOOR, -.28], [FOOT, FLOOR, 0], [FOOT, FLOOR + rail, 0], [FOOT, FLOOR + rail, -.28], BRICK, PALE);
    // under the end of the landing, and the door into the Sala degli Atti
    K.quad([L, FLOOR, 0], [L, FLOOR, -w], [L, 9, -w], [L, 9, 0], BRICK, PALE);
    K.fill({ u: 11.2, y: 9, w: 1.4, h: 2.6, fill: DOOR, c: '#3f3328' }, outline({ u: 11.2, y: 9, w: 1.4, h: 2.6 }, K.n), -w + .03); K.ring({ u: 11.2, y: 9, w: 1.4, h: 2.6 }, .28, .1, RING, BRICK, -w);
    // wooden balcony and posts carrying the roof
    for (const [u, y] of [[3, stairY(3) + rail], [6.25, 4.9 + rail], [8.6, stairY(8.6) + rail], [11.2, 9 + rail]]) { K.box(u - .09, u + .09, y, stairY(u) + 3.5, -.26, -.08, PLASTER, '#5a3d29', { back: true }); K.box(u - .16, u + .16, y - .02, y + .18, -.33, -.01, STONE, STONEC, { back: true }); }
  }
  // the roof of boards and tiles, following the flight
  const roof = [[2.4, stairY(2.4) + 3.5], [5.9, 4.9 + 3.7], [6.6, 4.9 + 3.7], [11.1, 12.5], [L, 12.5]];
  for (let i = 1; i < roof.length; i++) { const [a, ya] = roof[i-1], [b, yb] = roof[i]; K.quad([a, ya, .45], [b, yb, .45], [b, yb + 1.5, -w], [a, ya + 1.5, -w], 0, TILE); K.quad([b, yb - .1, .45], [a, ya - .1, .45], [a, ya + 1.4, -w], [b, yb + 1.4, -w], PLASTER, '#8a6440'); K.quad([a, ya - .1, .45], [b, yb - .1, .45], [b, yb, .45], [a, ya, .45], PLASTER, '#4c3323'); }
  // rafters and a purlin under the boards, so that from the steps it reads as a timber roof
  if (!K.far) { const at = u => { let i = 1; while (i < roof.length - 1 && u > roof[i][0]) i++; const [a, ya] = roof[i-1], [b, yb] = roof[i]; return ya + (yb - ya) * (u - a) / (b - a); };
    for (let u = 2.6; u < L; u += .8) K.rod([u, at(u) - .17, .45], [u, at(u) + 1.33, -w], .055, .055, PLASTER, '#4c3323', 4);
    for (let i = 1; i < roof.length; i++) K.rod([roof[i-1][0], roof[i-1][1] + .52, -.75], [roof[i][0], roof[i][1] + .52, -.75], .08, .08, PLASTER, '#4c3323', 4); }
  K.world();
}
// Santa Maria dei Carcerati: a small gabled chapel with a round window, leaning into the courtyard
function chapel(K) {
  K.world(); const eave = 5.9, ridge = 7.5;
  { const Lw = K.edge(H1, H2); K.wall(0, Lw, FLOOR, eave, 0, { c: PALE, top: [[Lw, eave], [Lw/2, ridge], [0, eave]], holes: [{ u: Lw/2, y: FLOOR, w: 1.3, h: 3.4, t: 'p', rise: 1, d: .3, fill: DOOR, c: '#4a2f22', f: [.28, .1, RING, BRICK] }, { u: Lw/2, y: 4.9, w: 1.1, h: 1.1, t: 'o', d: .25, fill: GLASS, c: '#56616a', f: [.22, .1, RING, BRICK] }] });
    for (const u of [.3, Lw - .3]) K.box(u - .28, u + .28, FLOOR, eave, 0, .14, BRICK, BR); K.slope([0, eave + .02], [Lw/2, ridge + .02], .3, 0, TEETH, RING, .3, .1); K.slope([Lw/2, ridge + .02], [Lw, eave + .02], .3, 0, TEETH, RING, .3, .1); }
  for (const [p, q, win] of [[H4, H1, true], [H2, H3, false], [H3, H4, false]]) { K.world(); const L = K.edge(p, q), end = p === H3, o = win ? [{ u: L*.55, y: 2.4, w: .8, h: 2.4, t: 'p', d: .25, fill: GLASS, c: '#4c4438', f: [.22, .08, RING, BRICK] }] : []; K.wall(0, L, FLOOR, eave, 0, { c: PALE, holes: o, ...(end ? { top: [[L, eave], [L/2, ridge], [0, eave]] } : {}) }); if (!end) K.band(0, L, eave - .45, eave, 0, TEETH, RING, .3, .12); }
  K.world(); const rw = lerp(H1, H2, .5), re = lerp(H4, H3, .5), out = (p, c) => toward(p, c, -.25), c = lerp(H1, H3, .5), P = (p, y) => [p[0], y, p[1]];
  face(K, [P(out(H1, c), eave), P(out(H4, c), eave), P(re, ridge + .06), P(rw, ridge + .06)], [c[0], 40, c[1]], 0, TILE); face(K, [P(out(H2, c), eave), P(out(H3, c), eave), P(re, ridge + .06), P(rw, ridge + .06)], [c[0], 40, c[1]], 0, TILE);
  if (!K.far) { const x = rw[0] + .25, z = rw[1]; K.rod([x, ridge, z], [x, ridge + .8, z], .03, .03, METAL, IRON, 4); K.rod([x, ridge + .55, z - .2], [x, ridge + .55, z + .2], .025, .025, METAL, IRON, 4); }
}

// ---- The covered loggia upstairs, where the stair leads. It lies over the ground-floor loggia and the map has one floor, so
// (like the other places with storeys) the walker is driven here: from the landing, through the vestibule, along the loggia.
function loggiaWalk(ctx) {
  const stairU = [(S1[0]-S0[0])/SL, (S1[1]-S0[1])/SL], stairAt = (x, z) => [(x-S0[0])*stairU[0] + (z-S0[1])*stairU[1], -(x-S0[0])*stairU[1] + (z-S0[1])*stairU[0]];      // [u, w]
  const along = [(F0[0]-F1[0])/LL, (F0[1]-F1[1])/LL], galleryAt = (x, z) => [(x-F1[0])*along[0] + (z-F1[1])*along[1], (x-F1[0])*LN[0] + (z-F1[1])*LN[1]];                 // [a, b]
  const landing = (u, w) => u > 10.2 && u < 13.2 && w > -1.55 && w < -.5;
  // the walkable floor, already shrunk by the walker's size: landing, vestibule (past the end of the stair's parapet),
  // loggia up to the steps of the portal
  const canStand = (x, z) => { const [u, w] = stairAt(x, z), [a, b] = galleryAt(x, z);
    return landing(u, w) || (u > 12.95 && w > -1.55 && b < DEEP - .35 && a < .5 && (a < -.5 || b > 1.2)) || (a >= 0 && a < LL - 1.25 && b > 1.2 && b < DEEP - .35); };
  const heightAt = (x, z) => { const [u, w] = stairAt(x, z); return w < 0 && u < 11.1 ? stairY(u) : GALLERY; };
  let x = 0, z = 0, bob = 0, inside = false;
  const leave = () => { inside = false; if (ctx.driver === driver) ctx.driver = null; };
  const driver = {
    kind: 'walk', leave, key() {},
    update(dt, input) {
      const P = ctx.player, c = Math.cos(input.yaw), s = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y)), v = (input.speed ?? (input.run ? 9.5 : 5.2)) * dt / l;
      const mx = (input.x * c - input.y * s) * v, mz = (-input.y * c - input.x * s) * v, n = Math.max(1, Math.ceil(Math.hypot(mx, mz) / .15));
      for (let i = 0; i < n; i++) for (const [p, q] of [[mx/n, mz/n], [mx/n, 0], [0, mz/n]]) if ((p || q) && canStand(x + p, z + q)) { x += p; z += q; bob += Math.hypot(p, q) * 2.1; break; }
      const y = heightAt(x, z), [u, w] = stairAt(x, z);
      P.speed = Math.hypot(x - P.x, z - P.z) / (dt || 1); P.x = x; P.z = z; P.yaw = input.yaw; P.floor = y; P.lift = 0;
      ctx.camera.position.set(x, y + 1.7 + Math.sin(bob) * .025, z); ctx.camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      if (landing(u, w) && u < 10.5) leave();      // back on the flight: the street walker takes over
    },
  };
  ctx.reenzoLoggia = { canStand, stairAt, galleryAt, get inside() { return inside && ctx.driver === driver; } };
  return () => {
    if (inside && ctx.driver !== driver) inside = false;
    const P = ctx.player; if (inside || ctx.driver || ctx.mode !== 'walk' || (P.floor ?? 0) < 8.2 || P.lift > .2) return;
    const [u, w] = stairAt(P.x, P.z); if (u < 10.8 || u > 13.2 || w < -2 || w > 0) return;
    [x, z] = [P.x, P.z]; const clamp = Math.max(-1.54, Math.min(-.61, w)); x += -stairU[1] * (clamp - w); z += stairU[0] * (clamp - w);
    inside = true; ctx.driver = driver;
  };
}

// ---- inscriptions, painted on a canvas (one texture, one mesh), and the lamps of the voltone and courtyard
export function enzoExtra(ctx) {
  const tablets = [      // [wall from, to, u, y, w, h, lines]
    [O1, O2, 6.05, 1.9, 3.2, 2.3, ['BOLOGNESI', '', 'in questo palazzo del Comune', 'Re Enzo figlio di Federico II', 'preso alla Fossalta', 'visse prigioniero', 'MCCXLIX — MCCLXXII']],
    [O1, O2, 17.6, 3.2, 3.1, 1.5, ['PALATIVM NOVVM', 'COMVNIS BONONIE', 'MCCXLIV — MCCXLVI']],
    [O1, O2, 17.1, 1.9, 1.3, .8, ['CORTILE', 'DI RE ENZO']], [O1, O2, 19, 1.9, 1.2, .9, ['CAPPELLA', 'DEI CARCERATI']],
    [NW, SW, 1.6, 9.4, 2.4, 1.5, ['PALAZZO', 'DI RE ENZO', 'RESTAVRATO MCMV — MCMXIII']],
  ];
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256*tablets.length; const x = cv.getContext('2d');
  const pos = [], uv = [], nor = [], idx = [];
  tablets.forEach(([p, q, u, y, w, h, lines], i) => {
    const W = 1024, Hh = 256, sx = W / w, sy = Hh / h; x.save(); x.translate(0, i*Hh); x.fillStyle = '#d9d1c0'; x.fillRect(0, 0, W, Hh);
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(90,75,55,${(k % 7)*.012})`; x.fillRect((k*397) % W, (k*131) % Hh, 3 + k % 5, 2 + k % 3); }
    x.strokeStyle = '#8c7d66'; x.lineWidth = 8; x.strokeRect(8, 8, W - 16, Hh - 16); x.fillStyle = '#3a3026'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.scale(sx / sy, 1); const lh = (Hh - 36) / lines.length; lines.forEach((l, k) => { x.font = `${k ? 400 : 700} ${Math.min(lh*.82, 56)}px Georgia, "Times New Roman", serif`; x.fillText(l, W*sy/sx/2, 18 + lh*(k + .5), W*sy/sx - 30); }); x.restore();
    const L = len(p, q), c = (q[0]-p[0])/L, s = (q[1]-p[1])/L, b = pos.length / 3, at = (du, dy, v, t) => { pos.push(p[0] + c*(u + du) - s*.11, y + dy, p[1] + s*(u + du) + c*.11); nor.push(-s, 0, c); uv.push(v, 1 - (i + 1 - t) / tablets.length); };
    at(-w/2, 0, 0, 0); at(w/2, 0, 1, 0); at(w/2, h, 1, 1); at(-w/2, h, 0, 1); idx.push(b, b+1, b+2, b, b+2, b+3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const a = new Float32Array(pos.length / 3 * 2); for (let i = 0; i < a.length; i += 2) { a[i] = 14; a[i+1] = -68; } g.setAttribute('aAnchor', new THREE.BufferAttribute(a, 2));      // same ground as the walls
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex })); m.receiveShadow = true; ctx.scene.add(m);
  const lamps = [[lerp(T1, T3, .5), 6.4, 1.3, 11], [lerp(NORTH.b0, NORTH.a1, .35), 6, 1, 9], [lerp(EAST.b0, EAST.a1, .4), 6, 1, 9], [lerp(SOUTH.b0, SOUTH.a1, .5), 6, 1, 9], [lerp(WEST.b0, WEST.a1, .5), 6, .8, 7], [toward(F1, F0, 6), 7, .9, 9], [toward(F1, F0, 19), 7, .9, 9], [WELL, 5, .5, 10]];
  const upstairs = loggiaWalk(ctx);
  lamps.push([[toward(F1, F0, 5)[0] + LN[0]*2.6, toward(F1, F0, 5)[1] + LN[1]*2.6], 12.4, .8, 8], [[toward(F1, F0, 19)[0] + LN[0]*2.6, toward(F1, F0, 19)[1] + LN[1]*2.6], 12.4, .8, 8]);
  let added = false;
  return () => { upstairs(); if (!added && ctx.lights) { added = true; for (const [p, y, i, r] of lamps) ctx.lights.add({ x: p[0], y, z: p[1], color: '#ffc27a', intensity: i, radius: r, night: true }); } m.visible = ctx.camera.position.distanceToSquared({ x: 0, y: 3, z: -68 }) < 160000; };
}
