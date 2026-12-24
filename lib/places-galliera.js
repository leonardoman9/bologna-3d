// Porta Galliera in Piazza XX Settembre (the baroque rebuilding of 1661, Bartolomeo Provaglia), with its moat, footbridge,
// the two bronze fountains beyond it and the stumps of the city wall. Outline, footbridge, fences, fountains and ruins are
// from OpenStreetMap; the fronts and the two Latin inscriptions are copied from photographs, the sculpture is simplified.
import * as THREE from 'three';
import { Y0, DECK, deck, span, local, at as on } from './galliera-deck.js';
import { tube, lump, body } from './montagnola-statues.js';
import { BRICK, STONE, MARBLE, PLASTER, GLASS, METAL, DOOR, CONCRETE, FENCE } from './places-kit.js';

const SW = [127.3, -1136.7], SE = [146.4, -1130.6], NE = [151.8, -1147.1], NW = [132.7, -1153.2], W = 20.05, DEEP = 17.36;
const d = [(SE[0]-SW[0])/W, (SE[1]-SW[1])/W], n = [-d[1], d[0]];                     // along the south front, and out of it
const G = (u, w = 0) => [SW[0] + d[0]*u + n[0]*w, SW[1] + d[1]*u + n[1]*w];
const AXIS = 10, HALF = 2.5, P0 = AXIS - HALF, P1 = AXIS + HALF;                      // the passage
const stone = '#c2a170', stoneL = '#cfb383', stoneD = '#a2865e', salmon = '#cc8560', brick = '#c07e55', tufa = '#8f8676', iron = '#2b2f2e';
const FENCES = [
  [[145.8,-1166.1], [138.5,-1168], [124.9,-1171.6], [121.5,-1158.2], [120.5,-1154.5], [118.7,-1148.5], [130.1,-1145.3]],
  [[148.5,-1165.4], [153.4,-1164], [169.2,-1159.6], [165.8,-1144.9], [163.8,-1135.6], [149.3,-1139.4]],
];
const BRIDGE = [[142.4,-1150.1], [147.1,-1165.7]];                                     // its centre line, end to end
function deck2() { const [p, r] = BRIDGE, L = Math.hypot(r[0]-p[0], r[1]-p[1]), s = [-(r[1]-p[1])/L*1.8, (r[0]-p[0])/L*1.8]; return [-1, 1].map(k => [p, r].map(q => [q[0] + s[0]*k, q[1] + s[1]*k])); }
const RUINS = [[[136.8,-1151.9], [137.8,-1155], [142,-1153.8], [141.7,-1152.9], [138.5,-1153.9], [137.8,-1151.6]],
  [[144.6,-1152.1], [147.3,-1151.2], [146.5,-1148.8], [147.4,-1148.5], [148.5,-1151.9], [144.9,-1153]],
  [[137.5,-1162.6], [144.1,-1160.2], [144.5,-1161.4], [139.3,-1163.1], [140,-1165.2], [138.8,-1165.8]],
  [[146.9,-1159.6], [150.8,-1158.6], [152.7,-1163.3], [151.4,-1163.6], [150.3,-1159.8], [147.2,-1160.5]]];
const base = () => Y0 - .02;

// a star of iron, the finial of the Chigi arms
function star(K, u, y, w, r) { for (let i = 0; i < 8; i++) { const a = i*Math.PI/4, l = i % 2 ? r*.6 : r; K.rod([u, y, w], [u + Math.cos(a)*l, y + Math.sin(a)*l, w], .07, .005, METAL, '#20221f', 5); } }
// the six mounds, three, two and one
function mounds(K, u, y, w) { for (const [row, n] of [[0, 3], [1, 2], [2, 1]]) for (let i = 0; i < n; i++) { const x = u + (i - (n - 1)/2)*.46, b = y + row*.5; K.lathe(x, w, [[.23, b], [.23, b+.42], [.17, b+.58], [0, b+.66]], STONE, stoneL, { n: 8 }); } }
// a cartouche with its shield, and a cardinal's hat or the papal tiara with the keys
function arms(K, u, y, s, pope = false) {
  const P = (a, b) => [u + a*s, y + b*s], shield = [[0, -.85], [.34, -.62], [.55, -.2], [.56, .42], [.34, .62], [0, .52], [-.34, .62], [-.56, .42], [-.55, -.2], [-.34, -.62]].map(q => P(...q));
  const slab = (pts, w, c) => { K.poly(pts.map(p => [p[0], p[1], w]), STONE, c); for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i+1)%pts.length]; K.quad([a[0], a[1], w - .22], [b[0], b[1], w - .22], [b[0], b[1], w], [a[0], a[1], w], STONE, stoneD); } };
  slab(shield, .34, '#c9b99a'); slab(shield.map(([a, b]) => [u + (a - u)*.68, y + (b - y)*.68]), .42, '#ded2b8');
  for (const q of [-1, 1]) { K.ball(u + q*.6*s, y + .15*s, .2, .17*s, STONE, '#c9b99a', 7); K.ball(u + q*.5*s, y - .42*s, .2, .13*s, STONE, '#c9b99a', 6); }
  if (pope) { K.lathe(u, .34, [[.34*s, y+.72*s], [.36*s, y+.86*s], [.3*s, y+.9*s], [.34*s, y+1.04*s], [.26*s, y+1.1*s], [.29*s, y+1.24*s], [.12*s, y+1.46*s], [0, y+1.52*s]], STONE, '#e1d7c0', { n: 10, sq: .7 }); K.ball(u, y + 1.62*s, .34, .09*s, STONE, '#e1d7c0', 6);
    for (const q of [-1, 1]) { K.rod([u - q*1.05*s, y + .55*s, .36], [u + q*1.05*s, y + 1.05*s, .36], .07*s, .07*s, STONE, '#d2c6ac', 6); K.ball(u + q*1.15*s, y + 1.08*s, .36, .17*s, STONE, '#d2c6ac', 8); K.box(u - q*1.05*s - .08, u - q*1.05*s + .08, y + .34*s, y + .56*s, .3, .42, STONE, '#d2c6ac'); } }
  else { K.lathe(u, .34, [[.46*s, y+.68*s], [.44*s, y+.76*s], [.2*s, y+.8*s], [.18*s, y+.96*s], [0, y+1*s]], STONE, '#d2c6ac', { n: 10, sq: .6 }); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) K.ball(u + q*(.5 + i*.07)*s, y + (.48 - i*.24)*s, .36, .08*s, STONE, '#d2c6ac', 5); }
}
// rusticated blocks up a pilaster or column
const rustic = (K, u, half, y0, y1, out) => { for (let y = y0; y + .42 < y1; y += .78) K.box(u - half, u + half, y, y + .44, 0, out, STONE, stoneL, { bottom: true }); };
const triangle = (K, a, b, c, w, kind, cl) => K.poly([[...a, w], [...b, w], [...c, w]], kind, cl);
// a sloping or curved cornice along points [u, y]
const sweep = (K, pts, t, w0, w1, c = stone) => { for (let i = 1; i < pts.length; i++) { const a = pts[i-1], b = pts[i];
  K.quad([a[0], a[1], w1], [b[0], b[1], w1], [b[0], b[1]+t, w1], [a[0], a[1]+t, w1], STONE, c); K.quad([a[0], a[1]+t, w1], [b[0], b[1]+t, w1], [b[0], b[1]+t, w0], [a[0], a[1]+t, w0], STONE, stoneL); K.quad([a[0], a[1], w0], [b[0], b[1], w0], [b[0], b[1], w1], [a[0], a[1], w1], STONE, stoneD);
  K.quad([b[0], b[1], w0], [a[0], a[1], w0], [a[0], a[1]+t, w0], [b[0], b[1]+t, w0], STONE, stoneD); } };

function* gate(K, Gr, byId, ctx) {
  const y = base(), near = !K.far;
  // what carries the gate where the moat bites into it
  for (const [p, r] of [[SW, SE], [SE, NE], [NE, NW], [NW, SW]]) { const L = K.edge(p, r, y); K.wall(0, L, -5.6, -.45, 0, { k: BRICK, c: '#9d6a4a' }); }
  // ---------------- the front towards the city: the baroque one
  K.edge(SW, SE, y);
  const passage = { u: AXIS, y: 0, w: HALF*2, h: 8.5, t: 'r', open: true };
  K.wall(0, W, -.5, 11, 0, { k: PLASTER, c: salmon, holes: [{ ...passage, y: -.5, h: 9 }, ...[4.45, 15.55].map(u => ({ u, y: 1.9, w: 1.7, h: 3.5, t: 'r', d: .45, fill: PLASTER, c: '#b98f66', f: [.18, .06, stone, STONE] }))], thick: .9, inner: [STONE, stoneD] });
  if (near) K.ring({ ...passage }, .75, .14, stone, STONE, 0, true);
  for (const [a, b] of [[0, P0 - .75], [P1 + .75, W]]) { K.box(a - (a ? 0 : .2), b + (a ? .2 : 0), -.5, 1.15, 0, .42, STONE, stone); K.box(a - (a ? 0 : .25), b + (a ? .25 : 0), 1.15, 1.35, 0, .5, STONE, stoneL); }
  // corner pilasters in pairs, columns beside the arch
  for (const u of [.6, 2.25, W - 2.25, W - .6]) { K.box(u - .52, u + .52, 1.35, 9.3, 0, .26, STONE, stone); rustic(K, u, .66, 1.45, 5.4, .38); K.box(u - .62, u + .62, 8.9, 9.3, 0, .42, STONE, stoneL); K.box(u - .6, u + .6, 1.35, 1.75, 0, .4, STONE, stoneL); }
  for (const u of [6.3, 13.7]) { K.box(u - .85, u + .85, -.5, 1.35, 0, .95, STONE, stone); K.column(u, .45, 7.95, .5, { y: 1.35, c: stone, cap: stoneL }); if (near) for (let q = 1.85; q < 5.3; q += .78) K.box(u - .66, u + .66, q, q + .44, .1, 1.08, STONE, stoneL, { bottom: true }); }
  for (const u of [4.45, 15.55]) { K.mould(u - 1.15, u + 1.15, 6.4, 9.0, .1, '#c3744f', PLASTER); if (near) for (const [a, b, c, e] of [[-1.15, 1.15, 6.3, 6.4], [-1.15, 1.15, 9, 9.1], [-1.25, -1.15, 6.3, 9.1], [1.15, 1.25, 6.3, 9.1]]) K.box(u + a, u + b, c, e, 0, .16, STONE, stone, { bottom: true }); }
  K.mould(0, P0 - .75, 5.7, 5.95, .2, stone, STONE); K.mould(P1 + .75, W, 5.7, 5.95, .2, stone, STONE);
  // entablature, breaking forward over the columns and the corners
  for (const [a, b, p] of [[-.1, 3, .45], [3, 5.4, .22], [5.4, 7.2, 1.0], [7.2, 12.8, .22], [12.8, 14.6, 1.0], [14.6, 17, .22], [17, W + .1, .45]]) { K.box(a, b, 9.3, 9.75, 0, p, STONE, stone, { bottom: true }); K.box(a, b, 9.75, 10.55, 0, p - .12, STONE, stoneL); K.box(a - .12, b + .12, 10.55, 10.8, 0, p + .28, STONE, stone, { bottom: true }); K.box(a - .2, b + .2, 10.8, 11.02, 0, p + .42, STONE, stoneL, { bottom: true }); }
  yield;
  // the segmental pediment over the arch, the arms under it
  { const arc = []; for (let i = 0; i <= (near ? 16 : 6); i++) { const t = i/(near ? 16 : 6)*2 - 1; arc.push([AXIS + t*4.9, 11 + 2.35*(1 - t*t*.92)]); }
    K.poly([[AXIS - 4.9, 11, .12], [AXIS + 4.9, 11, .12], ...arc.slice().reverse().map(p => [p[0], p[1], .12])], PLASTER, '#bd7452'); sweep(K, arc, .42, .1, .95);
    if (near) K.sub(0, 0, .6, 0, () => { arms(K, AXIS, 10.95, 1.1, true); arms(K, AXIS - 1.7, 9.5, .85); arms(K, AXIS + 1.7, 9.5, .85); arms(K, AXIS - 3.0, 8.35, .62); arms(K, AXIS + 3.0, 8.35, .62); });
    else { K.box(AXIS - 1.3, AXIS + 1.3, 9, 12, 0, .35, STONE, '#cbbd9f'); } }
  yield;
  // attic: brick panels between stone, the pedestals with the mounds and stars at the two ends
  K.wall(0, W, 11, 13, 0, { k: BRICK, c: brick, thick: .3 }); K.mould(0, 4.2, 11.55, 11.8, .2, stone, STONE); K.mould(W - 4.2, W, 11.55, 11.8, .2, stone, STONE); K.box(-.15, 6, 12.85, 13.1, -.3, .3, STONE, stoneL, { bottom: true, back: true }); K.box(14, W + .15, 12.85, 13.1, -.3, .3, STONE, stoneL, { bottom: true, back: true });
  for (const u of [1.35, W - 1.35]) { K.box(u - 1.2, u + 1.2, 11.02, 12, -.9, .55, STONE, stone, { back: true }); K.box(u - 1.3, u + 1.3, 12, 12.2, -1, .65, STONE, stoneL, { bottom: true, back: true }); K.box(u - .9, u + .9, 12.2, 13.55, -.75, .35, STONE, stone, { back: true }); K.box(u - 1, u + 1, 13.55, 13.75, -.85, .45, STONE, stoneL, { bottom: true, back: true }); mounds(K, u, 13.75, -.2); if (near) { K.rod([u, 14.95, -.2], [u, 15.75, -.2], .04, .04, METAL, '#20221f', 5); star(K, u, 15.95, -.2, .55); } }
  // the upper storey with the inscription, its volutes and triangular pediment
  K.wall(5.9, 14.1, 11, 17.9, .05, { k: BRICK, c: salmon });
  for (const u of [6.45, 13.55]) { K.box(u - .45, u + .45, 12.6, 17.5, 0, .3, STONE, stone); K.box(u - .55, u + .55, 17.2, 17.5, 0, .42, STONE, stoneL, { bottom: true }); }
  for (const q of [-1, 1]) { const u0 = AXIS + q*4.1, curve = [0, .2, .4, .6, .8, 1].map(t => [u0 + q*2.1*(1 - t)*(1 - t), 13.05 + 3.0*t]); for (let i = 1; i < curve.length; i++) { const a = curve[i-1], b = curve[i], face = [[u0, a[1], .06], [a[0], a[1], .06], [b[0], b[1], .06], [u0, b[1], .06]]; K.poly(q > 0 ? face : face.reverse(), BRICK, brick); } sweep(K, q > 0 ? curve.slice().reverse() : curve, .2, -.35, .3, stoneL); }
  for (const [a, b, c, p] of [[5.75, 14.25, 17.5, .35], [5.6, 14.4, 17.9, .55], [5.45, 14.55, 18.15, .7]]) K.box(a, b, c, c + (c === 17.5 ? .4 : .25), -.3, p, STONE, c === 17.9 ? stoneL : stone, { bottom: true, back: true });
  triangle(K, [5.7, 18.4], [14.3, 18.4], [AXIS, 20.3], .2, PLASTER, salmon); sweep(K, [[5.45, 18.4], [AXIS, 20.4]], .3, -.3, .75); sweep(K, [[AXIS, 20.4], [14.55, 18.4]], .3, -.3, .75);
  K.box(7.55, 12.45, 13.95, 16.75, 0, .16, STONE, stone);
  yield;
  // the block behind the upper storey, with its windows and roof
  for (const [u, q] of [[5.9, -1], [14.1, 1]]) { const p = G(u, q < 0 ? -9.3 : 0), r = G(u, q < 0 ? 0 : -9.3); K.edge(p, r, y); K.wall(0, 9.3, 10.5, 17.9, 0, { k: PLASTER, c: '#c59a6e', holes: [3, 6.2].map(a => ({ u: a, y: 14.6, w: .8, h: 1.7, t: 'q', d: .25, fill: GLASS, f: [.1, .05, stone] })) }); K.box(0, 9.3, 17.9, 18.25, 0, .35, STONE, stoneD, { bottom: true }); }
  K.edge(G(14.1, -9.3), G(5.9, -9.3), y);                                             // its north side, seen over the battlements
  K.wall(0, 8.2, 10.5, 17.9, 0, { k: BRICK, c: brick }); K.box(1.75, 6.45, 14.45, 16.75, 0, .1, STONE, stoneD); if (near) for (let u = .6; u < 8; u += .75) K.box(u, u + .36, 16.85, 17.4, 0, .06, PLASTER, '#3b2a20'); K.box(-.2, 8.4, 17.5, 17.9, -.1, .35, STONE, stone, { bottom: true, back: true });
  K.edge(SW, SE, y); K.gable(5.7, 14.3, -9.6, -.3, 18.2, 19.9);
  triangle(K, [5.9, 17.9], [14.1, 17.9], [AXIS, 19.75], -.35, BRICK, brick); K.poly([[14.1, 17.9, -9.3], [5.9, 17.9, -9.3], [AXIS, 19.75, -9.3]], BRICK, brick);
  yield;
  // ---------------- the flanks: plain brick, two rows of windows, a tiled eave; the north end is battlemented
  for (const [p, r, back] of [[G(W, 0), G(W, -DEEP), false], [G(0, -DEEP), G(0, 0), true]]) {
    K.edge(p, r, y); const north = back ? [0, 5] : [DEEP - 5, DEEP], mid = back ? [5, DEEP - 1.4] : [1.4, DEEP - 5];
    const rows = [1.9, 6.1].flatMap(h => [.14, .39, .64, .88].map(f => ({ u: mid[0] + (mid[1] - mid[0])*f, y: h, w: .85, h: 1.9, t: 'q', d: .25, fill: GLASS, f: [.14, .06, stoneD], sill: .12 })));
    K.wall(mid[0], mid[1], -.5, 10.1, 0, { k: BRICK, c: '#b47a58', holes: rows }); K.box(mid[0], mid[1], 10.1, 10.45, 0, .45, STONE, stoneD, { bottom: true });
    K.wall(back ? DEEP - 1.4 : 0, back ? DEEP : 1.4, -.5, 11, 0, { k: PLASTER, c: salmon });                            // the return of the baroque front
    { const c = back ? DEEP - .7 : .7; K.box(c - .55, c + .55, 1.35, 9.3, 0, .2, STONE, stone); rustic(K, c, .65, 1.45, 5.4, .3); K.box(back ? DEEP - 1.4 : 0, back ? DEEP : 1.4, 9.3, 11.02, 0, .35, STONE, stone, { bottom: true }); K.box(back ? DEEP - 1.4 : 0, back ? DEEP : 1.4, -.5, 1.2, 0, .3, STONE, stone); }
    K.wall(north[0], north[1], -.5, 11.4, .12, { k: BRICK, c: '#b87650', holes: [3.4, 7.4].map(h => ({ u: (north[0] + north[1])/2, y: h, w: .7, h: 1.3, t: 'q', d: .25, fill: GLASS, f: [.1, .04, stoneD] })) }); K.box(north[0], north[1], 11.1, 11.4, 0, .4, STONE, tufa, { bottom: true });
    if (near) { for (let u = north[0]; u < north[1] - .6; u += 1.15) K.box(u + .1, u + .85, 11.4, 12.1, -.35, .35, STONE, tufa, { back: true });
      for (const u of [mid[0] + .35, mid[1] - (mid[1] - mid[0])*.25]) K.rod([u, .1, .12], [u, 10.1, .12], .07, .07, METAL, '#453c33', 6); }
    for (let h = .2; h < 10.6; h += .9) K.box(back ? 0 : DEEP - .7, back ? .7 : DEEP, h, h + .45, 0, .25, STONE, stone, { bottom: true });      // quoins of the north corner
  }
  // the low tiled roofs of the two wings, and the terrace behind the battlements
  for (const [a, b] of [[0, 5.9], [14.1, W]]) { K.edge(SW, SE, y); const low = a ? b + .35 : a - .35, high = a ? a : b, roof = [[low, 10.45, -12.4], [low, 10.45, -.9], [high, 12, -.9], [high, 12, -12.4]]; K.poly(a ? [roof[0], roof[3], roof[2], roof[1]] : [roof[0], roof[1], roof[2], roof[3]], 0, '#a9664a'); triangle(K, [a, 10.4], [b, 10.4], [high, 12], -12.4, BRICK, brick); }
  K.world(); K.lid([G(0, -.9), G(W, -.9), G(W, -DEEP + .3), G(0, -DEEP + .3)], y + 10.4, CONCRETE, '#8c8478', 1);
  yield;
  // ---------------- the north front: older brickwork with stone strips, battlements, the arms in their niche
  K.edge(NE, NW, y);                                                                   // u runs from east to west
  const A = W - AXIS, door = { u: A, y: -.5, w: 4.2, h: 6, t: 's', rise: .9, open: true };
  K.wall(0, W, -.5, 10.4, 0, { k: BRICK, c: brick, holes: [door, ...[A - 6, A + 6].map(u => ({ u, y: .9, w: 1.4, h: 2.9, t: 'p', d: .2, fill: BRICK, c: '#8d5a40', f: [.3, .1, stone, STONE] }))], thick: .8, inner: [STONE, stoneD] });
  if (near) K.ring({ ...door, y: 0, h: 5.5 }, .55, .14, stone, STONE, 0, true);
  for (const u of [.55, A - 3.6, A + 3.6, W - .55]) { K.box(u - .55, u + .55, -.5, 9.8, 0, .28, BRICK, '#ab6c49'); for (let h = .1; h < 9.4; h += 1.15) K.box(u - .58, u + .58, h, h + .42, 0, .34, STONE, stoneD, { bottom: true }); K.box(u - .68, u + .68, 8.5, 8.85, 0, .42, STONE, stone, { bottom: true }); }
  for (const [a, b] of [[0, A - 2.7], [A + 2.7, W]]) { K.box(a, b, 5.5, 5.8, 0, .2, STONE, stone, { bottom: true }); K.box(a, b, -.5, .9, 0, .3, STONE, stoneD); K.mould(a + 1.5, b - 1.5, 6.4, 8.6, .08, '#a5684a', BRICK); }
  K.box(-.2, W + .2, 9.75, 10.1, 0, .4, STONE, stone, { bottom: true }); K.box(-.3, W + .3, 10.4, 10.7, -.45, .55, STONE, stoneL, { bottom: true, back: true });
  for (let u = -.1; u < W - .5; u += 1.25) { if (Math.abs(u + .4 - A) < .5) continue; K.box(u + .08, u + .9, 10.7, 11.55, -.4, .4, STONE, tufa, { back: true }); K.box(u + .03, u + .95, 11.55, 11.72, -.45, .45, STONE, '#7f776a', { back: true, bottom: true }); }
  K.box(A - 1.9, A + 1.9, 5.9, 9.5, 0, .14, STONE, stone); K.box(A - 1.6, A + 1.6, 6.2, 9.2, 0, .18, PLASTER, '#4d5535'); if (near) arms(K, A, 7.15, 1.05, true);
  for (let i = -2; i <= 2; i++) K.box(A + i*.62 - .28, A + i*.62 + .28, 5.3 - Math.abs(i)*.22, 6.05 - Math.abs(i)*.1, 0, .3 - Math.abs(i)*.02, STONE, stoneL);
  yield;
  // ---------------- inside the passage
  for (const [p, r] of [[G(P0, -.9), G(P0, -DEEP + .8)], [G(P1, -DEEP + .8), G(P1, -.9)]]) { const L = K.edge(p, r, y); K.wall(0, L, -.3, 6, 0, { k: PLASTER, c: '#c9a270' }); K.box(0, L, -.3, .7, 0, .08, STONE, stoneD); K.box(0, L, 5.75, 6, 0, .14, STONE, stone, { bottom: true });
    if (near) { K.box(L*.45 - .5, L*.45 + .5, 1.9, 2.55, 0, .05, MARBLE, '#bfb7a6'); K.box(L*.7 - .55, L*.7 + .55, -.1, 2.5, 0, .05, DOOR, '#3a2a1e'); } }
  K.edge(SW, SE, y); { const N = near ? 14 : 6; for (let i = 0; i < N; i++) { const a = i/N*Math.PI, b = (i+1)/N*Math.PI, p = t => [AXIS - Math.cos(t)*HALF, 6 + Math.sin(t)*HALF], [u0, y0] = p(a), [u1, y1] = p(b); K.quad([u0, y0, -.9], [u0, y0, -DEEP + .8], [u1, y1, -DEEP + .8], [u1, y1, -.9], PLASTER, '#bb9668'); }
    K.wall(P0, P1, 4.5, 8.6, -DEEP + .8, { k: PLASTER, c: '#bb9668' }); }
  if (near) for (const [u, w] of [[P0 + .12, -.55], [P1 - .12, -.55]]) { for (let h = 0; h < 12; h++) K.rod([u + (u < AXIS ? h*.02 : -h*.02), .1, w - .5 - h*.17], [u + (u < AXIS ? h*.02 : -h*.02), 2.6, w - .5 - h*.17], .03, .03, METAL, iron, 5); for (const hh of [.3, 2.35]) K.rod([u, hh, w - .45], [u, hh, w - 2.45], .035, .035, METAL, iron, 5); }      // the iron leaves, standing open against the walls
  // the paved way through and out to the footbridge
  paving(K, ctx.geo, DECK.south, DECK.door, '#aaa397');
}
// the floor one walks on: laid at the very height layers/galliera.js gives to people and vehicles
function paving(K, geo, from, to, c) {
  K.world(); const H = (u, w) => { const [x, z] = on(u, w); return [x, Math.max(deck(w), geo.height(x, z)) + .035, z]; };
  for (let w = from; w > to + .01; w -= .5) { const v = Math.max(to, w - .5), [a, b] = span((w + v)/2), m = (a + b)/2;
    for (const [p, q] of [[a, m], [m, b]]) K.quad(H(p, w), H(q, w), H(q, v), H(p, v), STONE, c); }
}

// moat railings with their stone posts, the footbridge, the two fountains, the ruins in the moat and the stumps of the wall
function* around(K, Gr, byId, ctx) {
  const near = !K.far, Hg = ctx.geo.height; K.world();
  const post = (x, z, y = Hg(x, z), h = 1.35) => { K.world(); K.box(x - .24, x + .24, y - .5, y + h, z - .24, z + .24, STONE, '#c9c0ae', { back: true }); K.box(x - .3, x + .3, y + h, y + h + .14, z - .3, z + .3, STONE, '#ddd5c4', { back: true, bottom: true }); };
  // an iron railing that follows the floor under it
  const rail = (p, r, h, floor = Hg) => { K.world(); if (!near) return; const L = Math.hypot(r[0]-p[0], r[1]-p[1]), V = (u, up) => { const x = p[0] + (r[0]-p[0])*u/L, z = p[1] + (r[1]-p[1])*u/L; return [x, floor(x, z) + up, z]; };
    for (let u = .1; u < L; u += .28) K.rod(V(u, -.05), V(u, h), .018, .018, METAL, iron, 4);
    for (let u = 0; u < L - .01; u += 1.5) for (const q of [.18, h - .09]) K.rod(V(u, q), V(Math.min(L, u + 1.5), q), .03, .03, METAL, iron, 4); };
  for (const line of FENCES) for (let i = 1; i < line.length; i++) { const p = line[i-1], r = line[i], L = Math.hypot(r[0]-p[0], r[1]-p[1]), m = Math.ceil(L/5.5); for (let k = 0; k < m; k++) { const a = [p[0] + (r[0]-p[0])*k/m, p[1] + (r[1]-p[1])*k/m], b = [p[0] + (r[0]-p[0])*(k+1)/m, p[1] + (r[1]-p[1])*(k+1)/m]; post(...a); rail(a, b, 1.15); } post(...r); yield; }
  // the footbridge: its paving, a girder under each edge and two piers in the moat
  { const top = (x, z) => Math.max(deck(local(x, z)[1]), Hg(x, z)) + .035;
    paving(K, ctx.geo, DECK.door, DECK.end, '#b3a58d');
    const [a, b] = DECK.bridge, V = (u, w, up) => { const [x, z] = on(u, w); return [x, deck(w) + up, z]; };
    for (const [u, side] of [[a, -1], [b, 1]]) for (let w = DECK.door; w > DECK.far + .01; w -= 2) { const v = Math.max(DECK.far, w - 2), f = [V(u, w, -.45), V(u, v, -.45), V(u, v, .04), V(u, w, .04)]; K.quad(...(side > 0 ? f : [f[1], f[0], f[3], f[2]]), STONE, '#9a9184'); }
    for (const w of [-22.5, -28.5]) { const [x, z] = on((a + b)/2, w), g = Hg(x, z); K.world(); K.box(x - 1.3, x + 1.3, g - .6, deck(w) - .1, z - .55, z + .55, BRICK, '#97654a', { back: true }); }
    for (const [p, q] of deck2()) { rail(p, q, 1.05, top); post(...p, deck(DECK.door), 1.2); post(...q, deck(DECK.far), 1.2); } yield; }
  // the fountains: a stone tablet with a bronze group of a faun over its basin
  for (const [p, r] of [[[145.0,-1166.35], [140.0,-1167.65]], [[153.3,-1164.05], [148.7,-1165.35]]]) {
    const L = K.edge(p, r, Math.max(Hg((p[0]+r[0])/2, (p[1]+r[1])/2), Hg(...p), Hg(...r)) - .02), c = L/2, arc = []; for (let i = 0; i <= 10; i++) { const t = i/10; arc.push([.35 + (L - .7)*t, 2.55 + Math.sin(t*Math.PI)*.75]); }
    const slab = (w, front) => { const pts = [[.35, .5], [L - .35, .5], ...arc.slice().reverse()]; K.poly((front ? pts : pts.slice().reverse()).map(q => [q[0], q[1], w]), STONE, '#c4bdac'); };
    slab(.02, true); slab(-.5, false); for (let i = 1; i < arc.length; i++) K.quad([arc[i-1][0], arc[i-1][1], .02], [arc[i][0], arc[i][1], .02], [arc[i][0], arc[i][1], -.5], [arc[i-1][0], arc[i-1][1], -.5], STONE, '#d6d0c0');
    for (const u of [.35, L - .35]) K.box(u - .22, u + .22, -1.2, 2.55, -.55, .12, STONE, '#cfc7b5', { back: true });
    K.box(.6, L - .6, .9, 2.45, 0, .08, MARBLE, '#2f3b34');
    K.box(0, L, -1.2, .5, -.6, 1.35, STONE, '#c4bdac', { back: true }); K.box(-.05, L + .05, .5, .66, 1.1, 1.45, STONE, '#dcd5c6', { bottom: true, back: true }); K.box(.25, L - .25, .5, .52, .05, 1.1, MARBLE, '#6f8f8c');
    if (near) { const green = '#64796a', dk = '#3d4c43', X = u => c + u;
      for (let i = 0; i < 9; i++) lump(K, X(-1.7 + i*.42), .82 + (i % 3)*.06, .2, .34, .22, .26, MARBLE, dk, { rough: .35, seed: i + 2 });      // the rock they rest on
      // one faun sitting, one reclining, turned to each other
      body(K, { hip: [X(-1.1), 1.05, .34], chest: [X(-.92), 1.62, .32], neck: [X(-.83), 1.9, .34], head: [X(-.74), 2.11, .42],
        arms: [[[X(-1.2), 1.77, .3], [X(-1.45), 1.35, .42], [X(-1.2), 1.05, .62]], [[X(-.66), 1.76, .42], [X(-.38), 1.5, .62], [X(-.06), 1.62, .58]]],
        legs: [[[X(-1.0), 1.05, .42], [X(-.52), 1.22, .76], [X(-.66), .76, .8], [X(-.5), .68, .9]], [[X(-1.18), 1.03, .3], [X(-1.58), 1.18, .58], [X(-1.55), .74, .52], [X(-1.72), .68, .62]]] }, 2, MARBLE, green);
      body(K, { hip: [X(.55), 1.05, .38], chest: [X(1.08), 1.38, .34], neck: [X(1.27), 1.6, .38], head: [X(1.35), 1.84, .44],
        arms: [[[X(.92), 1.58, .5], [X(.56), 1.32, .72], [X(.2), 1.45, .66]], [[X(1.34), 1.5, .2], [X(1.7), 1.25, .32], [X(1.66), .92, .48]]],
        legs: [[[X(.55), 1.05, .48], [X(.08), 1.3, .72], [X(-.16), .82, .74], [X(-.38), .76, .84]], [[X(.62), 1.03, .26], [X(.2), .86, .58], [X(-.1), .72, .4], [X(-.3), .68, .5]]] }, 2, MARBLE, green);
      for (const [hx, hy] of [[-.74, 2.11], [1.35, 1.84]]) for (const q of [-1, 1]) tube(K, [[X(hx + q*.07), hy + .11, .42, .035], [X(hx + q*.13), hy + .22, .4, .02], [X(hx + q*.11), hy + .29, .4, .008]], MARBLE, dk, { n: 6 });
      lump(K, X(.02), .86, .66, .2, .12, .16, MARBLE, green, { rough: .2, seed: 4 }); for (const q of [-1, 1]) lump(K, X(.02 + q*.09), .97, .72, .05, .045, .05, MARBLE, green);      // the toad, or a snail
      // vine leaves climbing behind them
      for (const [from, to] of [[-2.0, -1.2], [2.0, 1.1]]) tube(K, [[X(from), .9, .1, .05], [X(from*.95), 1.7, .12, .04], [X((from + to)/2), 2.2, .12, .03], [X(to*.3), 2.3, .1, .015]], MARBLE, dk, { n: 6 });
      for (let i = 0; i < 34; i++) { const u = -1.95 + (i*.618 % 1)*3.9, h = 1.75 + (i*.414 % 1)*.62 - Math.abs(u)*.04; lump(K, X(u), h, .1, .13, .09, .045, MARBLE, i % 3 ? dk : '#4c5f52', { n: 6, m: 4, rough: .3, seed: i }); } }
    K.world(); yield; }
  for (const [i, r] of RUINS.entries()) { K.world(); const hs = r.map(q => Hg(...q)); K.prism(r, Math.min(...hs) - .4, Math.max(...hs) + (i < 2 ? .75 : .6), BRICK, '#97654a'); }
  // stumps of the city wall on both sides, broken off
  for (const [p, r, hs] of [[[151.6,-1146.5], [165.3,-1142.4], [3.5, 3.1, 3.3, 2.2, 2.5, 1.7, 1.8, 1.1, .6]], [[121.1,-1156.8], [132.6,-1153.2], [.5, 1.2, 1.1, 1.9, 2.6, 2.2, 2.9, 3.1, 3.5]]]) {
    const L = Math.hypot(r[0]-p[0], r[1]-p[1]), o = [-(r[1]-p[1])/L, (r[0]-p[0])/L], m = hs.length - 1;
    const V = (i, t, up) => { const x = p[0] + (r[0]-p[0])*i/m + o[0]*t, z = p[1] + (r[1]-p[1])*i/m + o[1]*t; return [x, Hg(x, z) + up, z]; };
    K.world(); const F = .2, B = -.8;
    for (let i = 0; i < m; i++) { const a = hs[i], b = hs[i+1];
      K.quad(V(i, F, -.5), V(i+1, F, -.5), V(i+1, F, b), V(i, F, a), BRICK, '#a3694c'); K.quad(V(i+1, B, -.5), V(i, B, -.5), V(i, B, a), V(i+1, B, b), BRICK, '#9a6247'); K.quad(V(i, F, a), V(i+1, F, b), V(i+1, B, b), V(i, B, a), BRICK, '#85563f'); }
    K.quad(V(0, B, -.5), V(0, F, -.5), V(0, F, hs[0]), V(0, B, hs[0]), BRICK, '#94603f'); K.quad(V(m, F, -.5), V(m, B, -.5), V(m, B, hs[m]), V(m, F, hs[m]), BRICK, '#94603f'); }
}

// the two inscriptions, lettered on a canvas and set on their slabs
function inscriptions(ctx) {
  const y = base();
  const make = (lines, a, b, y0, y1) => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024*(y1 - y0)/Math.hypot(b[0]-a[0], b[1]-a[1])); const x = cv.getContext('2d');
    x.fillStyle = '#ddc9a2'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#4a3826'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const total = lines.reduce((s, l) => s + l[1], 0); let h = 24;
    for (const [text, size] of lines) { const lh = (cv.height - 48)*size/total; x.font = `${Math.round(lh*.8)}px "Times New Roman", Georgia, serif`; x.fillText(text, 512, h + lh/2, 970); h += lh; }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], y+y0, a[1], b[0], y+y0, b[1], b[0], y+y1, b[1], a[0], y+y1, a[1]], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 1,0, 1,1, 0,1], 2)); g.setAttribute('aGround', new THREE.Float32BufferAttribute([4096, 4096, 4096, 4096], 1)); g.setIndex([0,1,2, 0,2,3]); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex })); m.name = 'Iscrizione di Porta Galliera'; ctx.scene.add(m);
  };
  make([['ALEXANDRO VII. PONT. MAX.', 1.35], ['PORTAM ET ADIECTA MOENIA', 1], ['CLANDESTINO AQVARVM ATTRITV', 1], ['FVNDITVS COLLAPSA', 1], ['HIERONYMI CARDINALIS FARNESII', 1.15], ['QVARTO LEGATIONIS ANNO', .9], ['S. P. Q. B.', 1], ['IN AVGVSTIOREM FORMAM EXCITANDA CVRAVIT', .9], ['ANNO DOMINI MDCLXI', 1]], G(7.75, .18), G(12.25, .18), 14.1, 16.6);
  make([['D.  O.  M.', 1.6], ['FELSINA ROMANAE FVIT ANTE', 1], ['COLONIA GENTIS', 1], ['NVNC VRBS ROMANO DEDITA', 1], ['PONTIFICI EST', 1]], G(12, -9.42), G(8, -9.42), 14.55, 16.65);
}

// what stops people: the piers of the gate, the passage walls, railings, fountains, ruins
function solid(geo) {
  const line = (...p) => { for (let i = 1; i < p.length; i++) geo.addWall(p[i-1], p[i]); };
  line(G(P0, .3), G(0, .3), G(0, -DEEP - .2), G(AXIS - 2.1, -DEEP - .2), G(AXIS - 2.1, -DEEP + .8), G(P0, -DEEP + .8), G(P0, .3));
  line(G(P1, .3), G(W, .3), G(W, -DEEP - .2), G(AXIS + 2.1, -DEEP - .2), G(AXIS + 2.1, -DEEP + .8), G(P1, -DEEP + .8), G(P1, .3));
  for (const u of [6.3, 13.7]) geo.addPost(...G(u, .55), .7);
  for (const f of FENCES) line(...f);
  for (const edge of deck2()) line(...edge);
  for (const [a, b] of [[[145.0,-1166.35], [140.0,-1167.65]], [[153.3,-1164.05], [148.7,-1165.35]]]) { const L = Math.hypot(b[0]-a[0], b[1]-a[1]), o = [(b[1]-a[1])/L, -(b[0]-a[0])/L], front = o[1] < 0 ? o : [-o[0], -o[1]]; line(a, b, [b[0] + front[0]*1.4, b[1] + front[1]*1.4], [a[0] + front[0]*1.4, a[1] + front[1]*1.4], a); }
  for (const r of RUINS) line(...r, r[0]);
  line([151.6,-1146.5], [165.3,-1142.4]); line([121.1,-1156.8], [132.6,-1153.2]);
}

export default [
  { name: 'Porta Galliera', x: 139.5, z: -1142, r: 14, reach: 1.8, abs: true, build: gate, solid, extra: ctx => { inscriptions(ctx); ctx.lights?.add?.({ x: G(AXIS, -8)[0], y: 6.5, z: G(AXIS, -8)[1], color: '#ffc27a', intensity: 1.2, radius: 9, night: true, glow: .8 }); return () => {}; } },
  { name: 'Fossato di Porta Galliera', x: 144, z: -1155, r: 28, abs: true, build: around },
];
