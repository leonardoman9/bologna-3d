// The architecture of the Cortile d'Onore and of the galleries round it (lib/galleria-plan.js): octagonal brick columns with
// stone capitals, arches, cross vaults and iron tie rods on the west, north and east; the pink Renaissance front with its two
// doors and clock on the south; above them brick walls with red blinds. Drawn after published photographs; the carvings,
// frescoes and coats of arms are our own simple shapes and the stone slabs are left blank.
import { C, BRICK, STONE, MARBLE, PLASTER, GLASS, METAL, DOOR, CLOTH, CARVED, FENCE, FACE } from './places-kit.js';
import * as P from './galleria-plan.js';

const BR = '#ad7457', BRD = '#96583f', PINK = '#cc927c', ST = '#d5c5a8', CREAM = '#e3d3a6', OCHRE = '#c9996f', RED = '#94332a', WOOD = '#6a4a30', CAP = '#cbbda2';
const { at, HU, HV, UW, UE, VN, VS, SPRING, RISE, CEIL, H_OLD, H_PALACE } = P;
const rect = (u0, u1, v0, v1) => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
// The four sides, each seen from the courtyard, u running left to right; d: depth of the gallery behind it
const DW = -UW - HU, DE = UE - HU, DN = -VN - HV, DS = VS - HV;
export const SIDES = {
  n: { p: at(-HU, -HV), q: at(HU, -HV), L: 2*HU, d: DN, before: DW, after: DE, h: H_OLD, bays: 5 },
  e: { p: at(HU, -HV), q: at(HU, HV), L: 2*HV, d: DE, before: DN, after: DS, h: H_PALACE, bays: 6 },
  s: { p: at(HU, HV), q: at(-HU, HV), L: 2*HU, d: DS, before: DE, after: DW, h: H_PALACE, bays: 5 },
  w: { p: at(-HU, HV), q: at(-HU, -HV), L: 2*HV, d: DW, before: DS, after: DN, h: H_OLD, bays: 6 },
};
// doorways through the outer walls, in the side's own u: [u0, u1, height]
export const DOORS = {
  n: [],
  e: [[P.NORTHDOOR.v0 + HV, P.NORTHDOOR.v1 + HV, 3.9], [P.PORTAL.v0 + HV, P.PORTAL.v1 + HV, 4.4], [P.SOUTH.v0 + HV, P.SOUTH.v1 + HV, 4.1]],
  s: [[HU - (P.URP.u + 1), HU - (P.URP.u - 1), 3]],
  w: [[HV - P.WESTDOOR.v1, HV - P.WESTDOOR.v0, 3.6], [HV - P.NWDOOR.v1, HV - P.NWDOOR.v0, 3.4]],
};
const DECOR = {
  n: { win: [4, 14, 18.4], portal: [8.6], slab: [11.6, 21.8], lunette: [8.6] },
  e: { win: [2.4, 10, 17], portal: [6, 14], slab: [8.2, 12], lunette: [14] },
  s: { win: [1.4, 9.4, 13], portal: [18], slab: [11.2, 22], lunette: [] },
  w: { win: [4.4, 8, 17, 21], portal: [12.4, 25.4], slab: [2, 14.8, 19], lunette: [12.4] },
};
export const SDOORS = [HU - 1.35, HU + 1.35];      // the two doors of the south front, in its own u

function frameOn(K, S) { K.edge(S.p, S.q); return K; }

// a painted lunette gone pale: sky, hills and two figures, in washes (our own, no real work is copied)
function lunette(K, u, y, r, w) {
  const half = (cx, cy, rr, ry, n = 12) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(i*Math.PI/n)*rr, cy + Math.sin(i*Math.PI/n)*ry, w]);
  K.poly(half(u, y, r + .1, r*.8 + .1), STONE, ST);
  const flat = (pts, c, k) => K.poly(pts.map(p => [p[0], p[1], w + .006*k]), PLASTER, c);
  flat(half(u, y + .02, r, r*.8), '#8e9da3', 1); flat(half(u, y + .02, r*.98, r*.34), '#9a8a68', 2); flat(half(u - r*.35, y + .02, r*.55, r*.46), '#7d7a58', 3);
  for (const [dx, c, h] of [[-.28, '#8f4a3a', .42], [.22, '#4f5f76', .5], [.02, '#c3a270', .3]]) { flat([[u + dx*r - .13*r, y + .03], [u + dx*r + .13*r, y + .03], [u + dx*r + .05*r, y + h*r], [u + dx*r - .05*r, y + h*r]], c, 4); flat(half(u + dx*r, y + h*r, .06*r, .08*r, 8), '#c59a7c', 5); }
}
function portal(K, u, w, big) {      // a shut stone doorway with its wooden leaves
  K.box(u - .72, u + .72, 0, 2.7, w, w + .04, DOOR, WOOD); K.box(u - .02, u + .02, 0, 2.7, w + .04, w + .06, METAL, '#2a241e');
  for (const s of [-1, 1]) { K.box(u + s*.92 - .17, u + s*.92 + .17, 0, 2.75, w, w + .16, STONE, ST); K.box(u + s*.92 - .23, u + s*.92 + .23, 0, .3, w, w + .2, STONE, ST); K.ball(u + s*.14, 1.15, w + .09, .035, METAL, '#b08d46', 6); }
  K.box(u - 1.2, u + 1.2, 2.75, 3.02, w, w + .22, STONE, ST, { bottom: true });
  if (big) K.poly([[u - 1.15, 3.02, w + .1], [u + 1.15, 3.02, w + .1], [u + .55, 3.42, w + .1], [u - .55, 3.42, w + .1]], CARVED, ST);
}
function barred(K, u, w) {       // a window behind an iron grille
  K.quad([u - .55, 1.15, w + .02], [u + .55, 1.15, w + .02], [u + .55, 2.75, w + .02], [u - .55, 2.75, w + .02], GLASS, '#3a3f42');
  for (let i = -3; i <= 3; i++) K.box(u + i*.16 - .012, u + i*.16 + .012, 1.12, 2.78, w + .07, w + .095, METAL, '#24211d'); for (const y of [1.3, 1.95, 2.6]) K.box(u - .56, u + .56, y, y + .025, w + .075, w + .1, METAL, '#24211d');
  for (const [a, b, y0, y1] of [[-.72, -.55, 1, 2.92], [.55, .72, 1, 2.92], [-.72, .72, 2.75, 2.92], [-.72, .72, .98, 1.15]]) K.box(u + a, u + b, y0, y1, w, w + .11, STONE, ST, { bottom: true });
}
function lantern(K, u, w, top, drop) {
  const y = top - drop; K.rod([u, top, w], [u, y + .32, w], .012, .012, METAL, '#1f1c19', 5);
  K.box(u - .13, u + .13, y - .16, y + .2, w - .13, w + .13, FACE, '#8a7446', { back: true, bottom: true });
  for (const du of [-.14, .14]) for (const dw of [-.14, .14]) K.box(u + du - .016, u + du + .016, y - .18, y + .22, w + dw - .016, w + dw + .016, METAL, '#1f1c19', { back: true });
  K.lathe(u, w, [[.21, y + .2], [.1, y + .3], [0, y + .42]], METAL, '#1f1c19', { n: 8 }); K.lathe(u, w, [[0, y - .28], [.09, y - .2], [.17, y - .17]], METAL, '#1f1c19', { n: 8 });
}

// ---- the arcade of one side and the walls above it
function arcade(K, S) {
  frameOn(K, S); const n = S.bays, W = S.L/n, arches = Array.from({ length: n }, (_, i) => ({ u: W*(i + .5), y: SPRING, w: W - .56, h: RISE, t: 'p', rise: RISE, open: true }));
  const win = arches.map(a => ({ u: a.u, y: 7.5, w: 1.25, h: 2.6, t: 'q', fill: CLOTH, c: RED, d: .22, f: [.16, .09, ST, STONE], sill: .16 }));
  const small = arches.map(a => ({ u: a.u, y: S.h > 15 ? 12.7 : 11.7, w: 1.05, h: S.h > 15 ? 1.8 : 1.3, fill: CLOTH, c: RED, d: .2, f: [.14, .08, ST, STONE], sill: .12 }));
  K.wall(0, S.L, SPRING, S.h, 0, { c: BR, holes: [...arches, ...win, ...small], thick: .6, back: [PLASTER, CREAM], inner: [BRICK, BRD] });
  for (const a of arches) { K.ring(a, .3, .07, BRD, BRICK, 0); K.ring({ u: a.u, y: 7.5, w: 1.85, h: 3.95, t: 'p', rise: 1.15 }, .17, .1, BRD, BRICK, 0, true); }
  for (let i = 0; i <= n; i++) {
    const u = W*i; if (i && i < n) {
      K.column(u, -.3, SPRING, .29, { c: '#a86048', k: BRICK, cap: CAP, capH: .46, base: .36, n: 8 });
      K.rod([u, SPRING + .08, -.3], [u, SPRING + .08, -S.d], .022, .022, METAL, '#24201c', 5);
      // carved shields and plain slabs between the windows
      if (i % 2) { K.poly([[u - .42, 12, .05], [u - .3, 11.35, .05], [u, 11.1, .05], [u + .3, 11.35, .05], [u + .42, 12, .05], [u, 12.2, .05]], CARVED, ST); K.ball(u, 11.7, .06, .16, CARVED, ST, 8); }
      else K.box(u - .5, u + .5, 10.9, 12.3, 0, .07, MARBLE, '#d8cfbd', { bottom: true });
    }
    if (i < n) K.rod([u + .25, SPRING + .08, -.3], [u + W - .25, SPRING + .08, -.3], .022, .022, METAL, '#24201c', 5);
  }
  K.mould(0, S.L, 6.35, 6.6, .14, ST); K.mould(0, S.L, S.h - .4, S.h, .35, OCHRE);
  K.box(-.6, 0, 0, S.h, -.6, 0, BRICK, BR, { back: true });      // the corner pier
  K.box(-.68, .08, SPRING - .22, SPRING, -.68, .08, STONE, CAP, { back: true, bottom: true });
}

// ---- the south front: rusticated doorway with its two arches, barred windows in blind arches, two floors with red blinds
function southFront(K) {
  const S = SIDES.s, L = S.L, M = L/2; frameOn(K, S);
  const doors = SDOORS.map(u => ({ u, y: 0, w: 1.9, h: 3.7, open: true })), side = [M - 6.4, M + 6.4];
  K.wall(0, L, 0, 7, 0, { c: PINK, k: PLASTER, thick: .7, back: [PLASTER, CREAM], inner: [STONE, ST], holes: [...doors, ...side.map(u => ({ u, y: 1.2, w: 1.5, h: 2.3, t: 'q', fill: GLASS, c: '#3a3f42', d: .3, f: [.22, .14, ST, STONE], sill: .2 }))] });
  const first = [-6.6, -2.3, 2.3, 6.6].map(d => ({ u: M + d, y: 8.3, w: 1.45, h: 3, t: 'q', fill: CLOTH, c: RED, d: .22, f: [.22, .12, ST, STONE], sill: .22 }));
  const second = [-6.6, -2.3, 2.3, 6.6].map(d => ({ u: M + d, y: 13.9, w: 1.3, h: 2.2, fill: CLOTH, c: RED, d: .2, f: [.2, .1, ST, STONE], sill: .18 }));
  K.wall(0, L, 7, S.h, 0, { c: PINK, k: PLASTER, holes: [...first, ...second], thick: .6, back: [PLASTER, CREAM] });
  for (const d of doors) { K.ring(d, .28, .2, ST, STONE, 0); for (let i = -1; i <= 1; i++) K.box(d.u + i*.45 - .012, d.u + i*.45 + .012, 2.75, 3.55, -.32, -.3, METAL, '#24201c', { back: true }); K.box(d.u - .95, d.u + .95, 2.72, 2.8, -.36, -.28, DOOR, WOOD, { back: true, bottom: true }); }
  K.ring({ u: M, y: 0, w: 5.3, h: 6 }, .55, .26, ST, STONE, 0);
  // rustication each side of the doorway and between the two arches
  for (let y = 0; y < 3.3; y += .47) for (const u of [M, M - 2.62, M + 2.62]) K.box(u - .36, u + .36, y + .03, y + .46, 0, .2, STONE, ST);
  // the cartouche over the doorway: a shield, two scrolls and a crown
  K.poly([[M - .6, 5.4, .3], [M - .42, 4.5, .3], [M, 4.2, .3], [M + .42, 4.5, .3], [M + .6, 5.4, .3], [M, 5.62, .3]], CARVED, ST); K.ball(M, 5, .3, .25, CARVED, ST, 10);
  for (const s of [-1, 1]) { K.rod([M + s*.55, 5.35, .24], [M + s*1.35, 4.75, .24], .17, .1, CARVED, ST); K.ball(M + s*1.4, 4.7, .24, .17, CARVED, ST, 8); } K.lathe(M, .24, [[.4, 5.62], [.34, 5.8], [.46, 6], [0, 6.1]], CARVED, ST, { n: 8 });
  for (const u of side) { K.ring({ u, y: 0, w: 2.9, h: 5.4 }, .34, .12, BRD, BRICK, 0); K.box(u - 1, u + 1, 3.95, 4.15, 0, .24, STONE, ST, { bottom: true }); for (let i = -3; i <= 3; i++) K.box(u + i*.2 - .014, u + i*.2 + .014, 1.2, 3.5, -.08, -.055, METAL, '#24201c'); for (const y of [1.75, 2.35, 2.95]) K.box(u - .76, u + .76, y, y + .026, -.075, -.05, METAL, '#24201c'); }
  for (const u of [.35, M - 4.4, M - 9, M + 4.4, M + 9, L - .35]) { if (u < .3 || u > L - .3) continue; for (const [y0, y1] of [[7.4, 12.3], [13, 17.3]]) { K.box(u - .26, u + .26, y0, y1, 0, .13, STONE, ST); K.box(u - .34, u + .34, y1 - .24, y1, 0, .2, STONE, ST, { bottom: true }); K.box(u - .34, u + .34, y0, y0 + .24, 0, .2, STONE, ST); } }
  for (const w of first) { K.box(w.u - 1.1, w.u + 1.1, 11.6, 11.78, 0, .3, STONE, ST, { bottom: true }); K.poly([[w.u - 1.1, 11.78, .2], [w.u + 1.1, 11.78, .2], [w.u, 12.3, .2]], CARVED, ST); }
  for (const [y0, y1, p] of [[6.55, 7.1, .34], [12.45, 12.85, .28], [17.4, 17.75, .24], [S.h - .45, S.h, .5]]) K.mould(0, L, y0, y1, p, ST, STONE);
  // the clock face (its hands are added by the layer)
  const ring = (r, d, c, k = STONE) => K.poly(Array.from({ length: 24 }, (_, i) => [M + Math.cos(i*Math.PI/12)*r, 18.75 + Math.sin(i*Math.PI/12)*r, d]), k, c);
  ring(.95, .1, ST); ring(.76, .13, '#ece5d2', PLASTER); for (let i = 0; i < 12; i++) { const a = i*Math.PI/6, x = M + Math.sin(a)*.62, y = 18.75 + Math.cos(a)*.62; K.box(x - .025, x + .025, y - .045, y + .045, .13, .145, METAL, '#24201c'); }
  K.box(-.6, 0, 0, S.h, -.7, 0, BRICK, BR, { back: true }); K.box(L, L + .6, 0, S.h, -.7, 0, BRICK, BR, { back: true });
}

// ---- the inner side of the galleries: outer walls with their doorways, vaults, lanterns
function gallery(K, key) {
  const S = SIDES[key], n = S.bays, W = S.L/n, D = S.d, w = -D; frameOn(K, S);
  const holes = DOORS[key].map(([u0, u1, h]) => ({ u: (u0 + u1)/2, y: 0, w: u1 - u0, h, open: true, f: [.24, .12, ST, STONE] }));
  K.wall(-S.before, S.L + S.after, 0, CEIL + .05, w, { c: CREAM, k: PLASTER, holes, thick: .35, back: [PLASTER, CREAM], inner: [STONE, ST] });
  // a base course and the springing moulding, broken at the doors
  let u = -S.before; for (const [u0, u1] of [...DOORS[key], [S.L + S.after, S.L + S.after]].sort((a, b) => a[0] - b[0])) { if (u0 - u > .1) K.box(u, u0, 0, .42, w, w + .07, STONE, '#b3a58c'); u = Math.max(u, u1); }
  const Q = DECOR[key];
  for (const q of Q.win) barred(K, q, w); for (const q of Q.portal) portal(K, q, w, Q.lunette.includes(q)); for (const q of Q.lunette) lunette(K, q, 3.5, 1.35, w + .03);
  for (const q of Q.slab) K.box(q - .45, q + .45, 1.6, 2.9, w, w + .05, MARBLE, '#d9d1c0', { bottom: true });
  for (let i = 0; i < n; i++) {
    const a = W*i, z = a + W; K.vault(a + .04, z - .04, -D, -.5, SPRING, RISE - .07, CREAM);
    lantern(K, a + W/2, -D/2 - .25, SPRING + RISE - .1, .95);
    if (i) K.box(a - .2, a + .2, SPRING - .25, SPRING, w, w + .2, STONE, CAP, { bottom: true });      // corbel facing the column
  }
  K.vault(S.L + .04, S.L + S.after, -D, 0, SPRING, RISE - .07, CREAM); lantern(K, S.L + S.after/2, -D/2, SPRING + RISE - .1, .95);
}

// a plain passage between two points of the plan: walls on both sides and a barrel over it. a, b: left and right wall as
// seen walking in, each [from, to] in map coordinates running the way K.edge wants (seen from inside the passage)
function passage(K, left, right, width, { h = 3.3, rise = .9, c = CREAM } = {}) {
  for (const [p, q] of [left, right]) { const L = K.edge(p, q); K.wall(0, L, 0, h + .05, 0, { c, k: PLASTER }); K.box(0, L, 0, .4, 0, .06, STONE, '#b3a58c'); K.mould(0, L, h - .12, h, .09, ST); }
  const L = K.edge(left[0], left[1]), N = 8, pt = i => [h + Math.sin(i*Math.PI/N)*rise, width/2 - Math.cos(i*Math.PI/N)*width/2];
  for (let i = 0; i < N; i++) { const [ya, wa] = pt(i), [yb, wb] = pt(i + 1); K.quad([0, ya, wa], [L, ya, wa], [L, yb, wb], [0, yb, wb], PLASTER, c); }
  for (let u = 1.6; u < L - .8; u += 3.4) lantern(K, u, width/2, h + rise - .03, .55);
}

export function* drawGalleria(K, G) {
  K.world();
  southFront(K); yield; for (const k of ['w', 'n', 'e']) { arcade(K, SIDES[k]); yield; }
  for (const k of ['n', 'e', 's', 'w']) { gallery(K, k); yield; }
  // above the vaults, a lid; past the arcade it must not cover the courtyard
  K.world(); K.lid(rect(UW, UE, VN, VS), CEIL, PLASTER, '#b9a77f', -1, [rect(-HU - .6, HU + .6, -HV - .6, HV + .6)]);
  // ways out: the main doorway and the north one to the square, the vestibule to the portico, the passage to the west
  { const f = v => P.front(v) - .5, door = (R, o) => { const w = R.v1 - R.v0; passage(K, [at(UE + .35, R.v0), at(f(R.v0), R.v0)], [at(f(R.v1), R.v1), at(UE + .35, R.v1)], w, o); };
    door(P.PORTAL, { h: 3.7, rise: 1 }); door(P.NORTHDOOR, { h: 3.2, rise: .75 });
    // the leaves of the great doorway, folded back against the walls, studded
    for (const [v, s] of [[P.PORTAL.v0, 1], [P.PORTAL.v1, -1]]) { const L = K.edge(at(f(v) - 1.75, v), at(f(v) - .05, v)); K.box(0, L, .05, 4.2, s > 0 ? 0 : -.09, s > 0 ? .09 : 0, DOOR, '#5a3c28', { back: true }); for (let a = .25; a < L - .1; a += .45) for (let y = .5; y < 4; y += .6) K.ball(a, y, s*.1, .03, METAL, '#3a332c', 5); } }
  { const R = P.SOUTH, wall = (p, q, h = 4.2) => { const L = K.edge(p, q); K.wall(0, L, 0, h, 0, { c: CREAM, k: PLASTER }); K.box(0, L, 0, .4, 0, .06, STONE, '#b3a58c'); };
    wall(at(UE + .35, R.v0), at(R.u1, R.v0)); wall(at(R.u1, R.v0), at(R.u1, R.v1)); wall(at(P.porticoBack(R.v1), R.v1), at(UE + .35, R.v1));
    K.world(); K.lid(rect(UE, R.u1, R.v0, R.v1 + .05), 4.2, PLASTER, CREAM, -1); K.edge(at(UE, (R.v0 + R.v1)/2), at(R.u1, (R.v0 + R.v1)/2)); lantern(K, 2.4, 0, 4.2, .5);
    // the back wall of the portico on the square, with the pharmacy's door
    const vEnd = 25.4, L = K.edge(at(P.porticoBack(vEnd), vEnd), at(P.porticoBack(R.v1), R.v1)), d = vEnd - P.FARM.v;
    K.wall(0, L, 0, 5, 0, { c: OCHRE, k: PLASTER, thick: .35, back: [PLASTER, '#e9e6dc'], inner: [STONE, ST], holes: [{ u: d, y: 0, w: 1.6, h: 3, t: 'q', open: true, f: [.16, .08, ST, STONE] }, { u: d - 2.05, y: .9, w: 1.5, h: 1.8, t: 'q', fill: GLASS, c: '#9fb9b4', d: .1, f: [.14, .07, '#2f4a3c', PLASTER] }] });
    K.box(0, d - .96, 0, .45, 0, .06, STONE, '#b3a58c'); K.box(d + .96, L, 0, .45, 0, .06, STONE, '#b3a58c'); }
  { const z0 = P.WEST_PASS.z0, z1 = P.WEST_PASS.z1, x0 = P.WEST_PASS.x0; passage(K, [[x0, z0], [-85.45, z0]], [[-85.95, z1], [x0, z1]], z1 - z0, { h: 3.2, rise: .8, c: OCHRE }); }
  // the short link to the passage towards the Cortile del Pozzo, from the north-west corner
  { const N = P.NWDOOR, link = [[[-78.7, -46.8], at(UW - .35, N.v0)], [at(UW - .35, N.v1), [-80.4, -45]]];
    for (const [p, q] of link) { const L = K.edge(q, p); K.wall(0, L, 0, 4, 0, { c: CREAM, k: PLASTER }); }
    K.world(); K.lid([[-80.4, -45], [-78.7, -46.8], at(UW, N.v0), at(UW, N.v1)], 3.95, PLASTER, CREAM, -1); G.turn(0, 0, 0); }
  yield;
  // ---- paving: big grey slabs in the court, smaller and warmer ones under the galleries
  const court = rect(-HU - .3, HU + .3, -HV - .3, HV + .3);
  G.turn(P.CENTRE[0], P.CENTRE[1], .1989); G.poly(court, 3, '#9d968a'); G.poly([rect(UW - .1, UE + .1, VN - .1, VS + .1), court], 1, '#b09a80');
  for (const R of [P.PORTAL, P.NORTHDOOR]) G.poly(rect(UE, P.front((R.v0 + R.v1)/2) + .25, R.v0, R.v1), 8, '#9b8b78');
  G.poly(rect(UE, P.SOUTH.u1, P.SOUTH.v0, P.SOUTH.v1), 1, '#b09a80'); G.poly(rect(16.3, P.SOUTH.u1, P.SOUTH.v1, 17.5), 1, '#b09a80');
  G.turn(0, 0, 0); G.poly([[-80.5, -44.95], [-78.75, -46.85], at(UW + .1, P.NWDOOR.v0), at(UW + .1, P.NWDOOR.v1)], 8, '#9b8b78'); G.poly([[P.WEST_PASS.x0, P.WEST_PASS.z0], [-85.4, P.WEST_PASS.z0], [-85.9, P.WEST_PASS.z1], [P.WEST_PASS.x0, P.WEST_PASS.z1]], 8, '#9b8b78');
  // a drain in the middle of the court, and the channels to it
  G.disc(...P.CENTRE, .5, 9, '#5d584f', 16); G.strip([at(-HU, 0), at(-.5, 0)], .28, 8, '#7d766a'); G.strip([at(.5, 0), at(HU, 0)], .28, 8, '#7d766a');
  for (const u of P.SOUTH ? [-1.35, 1.35] : []) G.poly(rect(u - .95, u + .95, HV, HV + .7), 1, '#c2b59c');
}

// ---- what stops you: walls of the plan and the columns
export function solidGalleria(geo) {
  const line = (p, q) => geo.addWall(p, q);
  // the outer walls, between the doorways
  for (const [k, S] of Object.entries(SIDES)) {
    const ux = (S.q[0] - S.p[0])/S.L, uz = (S.q[1] - S.p[1])/S.L, pt = (u, w) => [S.p[0] + ux*u - uz*w, S.p[1] + uz*u + ux*w];
    let u = -S.before; for (const [a, b] of [...DOORS[k], [S.L + S.after, S.L + S.after]].sort((x, y) => x[0] - y[0])) { if (a - u > .05) line(pt(u, -S.d), pt(a, -S.d)); u = Math.max(u, b); }
    for (const [a, b] of DOORS[k]) for (const e of [a, b]) line(pt(e, -S.d), pt(e, -S.d - .35));
    if (k !== 's') for (let i = 0; i <= S.bays; i++) { const [x, z] = pt(S.L*i/S.bays, -.3); if (i && i < S.bays) geo.addPost(x, z, .4); }
  }
  for (const su of [-1, 1]) for (const sv of [-1, 1]) geo.addPost(...at(su*(HU + .3), sv*(HV + .3)), .45);
  // the south front, both faces and the jambs of its two doors
  { const S = SIDES.s, cuts = [0, SDOORS[0] - .95, SDOORS[0] + .95, SDOORS[1] - .95, SDOORS[1] + .95, S.L];
    const pt = (u, d) => at(HU - u, HV + d); for (const d of [0, .7]) for (let i = 0; i < cuts.length; i += 2) line(pt(cuts[i], d), pt(cuts[i+1], d)); for (const u of cuts.slice(1, -1)) line(pt(u, 0), pt(u, .7)); }
  for (const R of [P.PORTAL, P.NORTHDOOR]) for (const v of [R.v0, R.v1]) line(at(UE + .35, v), at(P.front(v), v));
  { const R = P.SOUTH; line(at(UE + .35, R.v0), at(R.u1, R.v0)); line(at(R.u1, R.v0), at(R.u1, R.v1)); line(at(UE + .35, R.v1), at(P.porticoBack(R.v1), R.v1)); }
  { const b = v => at(P.porticoBack(v), v); line(b(P.SOUTH.v1), b(P.FARM.v - .8)); line(b(P.FARM.v + .8), b(25.4)); }
  line([-78.7, -46.8], at(UW - .35, P.NWDOOR.v0)); line([-80.4, -45], at(UW - .35, P.NWDOOR.v1));
  { const { x0, z0, z1 } = P.WEST_PASS; line([x0, z0], [-85.45, z0]); line([-85.95, z1], [x0, z1]); }
}

// the map's own walls that run through the galleries: kept only where they are outside them
export function clearGeneric(geo, ids) {
  const found = new Set(); for (const set of geo.walls.m.values()) for (const w of set) if (!w.off && w.building && ids.has(w.building.id)) found.add(w);
  for (const w of found) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), n = Math.max(1, Math.ceil(L/.1)), pt = i => [w.a[0] + (w.b[0] - w.a[0])*i/n, w.a[1] + (w.b[1] - w.a[1])*i/n];
    let from = null, cut = false; const keep = [];
    for (let i = 0; i <= n; i++) { const q = pt(i), inside = P.inArea(...q); if (inside) cut = true; if (!inside && from === null) from = q; if ((inside || i === n) && from !== null) { const to = inside ? pt(i - 1) : q; if (Math.hypot(to[0] - from[0], to[1] - from[1]) > .05) keep.push([from, to]); from = null; } }
    if (!cut) continue; w.off = true; for (const [a, b] of keep) geo.addWall(a, b, w.kind, w.building);
  }
}
