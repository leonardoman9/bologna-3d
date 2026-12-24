// Inside Bologna Centrale: the entrance hall (yellow marble, flat white ceiling with long lamps, ticket windows, train
// boards over the doors to the platform) and the waiting room that keeps the memory of 2 August 1980: the breach left
// open in the wall, the plaque with the names beside it and the mark in the floor where the bomb stood.
import * as THREE from 'three';
import { STONE, PLASTER, GLASS, METAL, LEAF, ROUGH, CARVED } from './places-kit.js';
import { WIDTH as W, DEPTH, AXES, HALL, BACK_DOORS, ROOM, ROOMS, HALL_STAIR } from './station-plan.js';
import { face, IRON, STONEC } from './station-model.js';

const OCHRE = '#c9a366', GREEN = '#66756a', WHITE = '#e8e3d6', GREY = '#aaa49a', FLOOR = 45;
// the front edge of a threshold, down into the ground: the floor is level, the pavement outside is not quite
const riser = (K, u0, u1, w, out) => { const P = [[u0, -.6, w], [u1, -.6, w], [u1, .022, w], [u0, .022, w]]; K.quad(...(out > 0 ? P : P.reverse()), STONE, STONEC); };
const box = (K, u0, u1, y0, y1, w0, w1, k, c) => K.box(u0, u1, y0, y1, w0, w1, k, c, { back: true, bottom: true });

export function* hall(K) {
  const a = .6, b = W - .6, d0 = .62, d1 = DEPTH - .62;
  face(K, 0, 0, W, 0);                                         // from here on (u, y, -d)
  K.lid([[a, -d0], [b, -d0], [b, -d1], [a, -d1]], .02, FLOOR, '#857d72', 1);
  // the darker red border of the pavement and the thresholds
  for (const [p, q, r, s] of [[a, b, -d0 - 1.1, -d0], [a, b, -d1, -d1 + 1.1], [a, a + 1.1, -d1 + 1.1, -d0 - 1.1], [b - 1.1, b, -d1 + 1.1, -d0 - 1.1]]) K.lid([[p, r], [q, r], [q, s], [p, s]], .032, FLOOR, '#6f4038', 1);
  for (const [doors, w, p, q] of [[AXES.slice(1, 8), 2.7, .14, -d0], [BACK_DOORS, 2.6, -d1, -(DEPTH + .1)]]) for (const u of doors) K.lid([[u - w/2, p], [u + w/2, p], [u + w/2, q], [u - w/2, q]], .022, FLOOR, '#8d8578', 1);
  for (const u of AXES.slice(1, 8)) riser(K, u - 1.35, u + 1.35, .14, 1);
  for (const u of BACK_DOORS) riser(K, u - 1.3, u + 1.3, -(DEPTH + .1), -1);
  K.lid([[a, -d0], [b, -d0], [b, -d1], [a, -d1]], HALL, PLASTER, WHITE, -1);
  for (let i = 0; i < 4; i++) { const u = 6 + i*8.8; box(K, u, u + 1.1, HALL - .08, HALL, -16.5, -3, METAL, '#8d8a82'); K.lid([[u + .1, -3.1], [u + 1, -3.1], [u + 1, -16.4], [u + .1, -16.4]], HALL - .09, 44, '#d9d3bf', -1); }
  yield;
  // ---- walls, drawn from inside: front and back with their doors
  const wall = (L, holes) => K.wall(0, L, 0, HALL, 0, { k: PLASTER, c: OCHRE, holes, thick: .01 });
  const joints = (L, skip = []) => { for (let u = 0; u <= L; u += 1.7) if (!skip.some(([x, r]) => Math.abs(u - x) < r)) K.box(u - .008, u + .008, 0, HALL, 0, .006, STONE, '#8f7247'); for (const y of [1.6, 3.4, 5.2]) { let p = 0; for (const [x, r] of skip.filter(s => s[2] > y).sort((s, t) => s[0] - t[0])) { K.box(p, x - r, y, y + .016, 0, .006, STONE, '#8f7247'); p = x + r; } K.box(p, L, y, y + .016, 0, .006, STONE, '#8f7247'); } };
  const jambs = (holes) => { for (const h of holes) { const r = h.w/2; for (const s of [-1, 1]) box(K, h.u + s*(r + .16) - .14, h.u + s*(r + .16) + .14, 0, h.h - r, 0, .12, PLASTER, GREEN); K.ring({ ...h, t: 'r' }, .3, .12, GREEN, PLASTER, 0, true); } };
  {
    const L = face(K, b, d0, a, d0), m = u => b - u;
    const doors = AXES.slice(1, 8).map(u => ({ u: m(u), y: 0, w: 2.7, h: 5.9, t: 'r', open: true }));
    const bars = [AXES[0], AXES[8]].map(u => ({ u: m(u), y: 1.2, w: 2.5, h: 4.7, t: 'r', fill: GLASS, d: .01 }));
    wall(L, [...doors, ...bars]); jambs(doors); joints(L, [...doors, ...bars].map(h => [h.u, h.w/2 + .34, h.h + h.y])); yield;
  }
  {
    const L = face(K, a, d1, b, d1), doors = BACK_DOORS.map(u => ({ u: u - a, y: 0, w: 2.6, h: 4.7, t: 'r', open: true }));
    const rest = AXES.filter(u => !BACK_DOORS.includes(u)).map(u => ({ u: u - a, y: 1.2, w: 2.2, h: 3.5, t: 'r', fill: GLASS, d: .01 }));
    wall(L, [...doors, ...rest]); jambs(doors); joints(L, [...doors, ...rest].map(h => [h.u, h.w/2 + .34, h.h + h.y]));
    // the black housing of the boards above the doors
    box(K, W/2 - a - 9.6, W/2 - a + 9.6, 5.02, 6.95, 0, .16, METAL, '#1c1d20'); yield;
  }
  {  // west wall: the ticket office, a run of windows in dark green marble
    const L = face(K, a, d0, a, d1);
    const door = { u: (HALL_STAIR.d0 + HALL_STAIR.d1)/2 - d0, y: 0, w: HALL_STAIR.d1 - HALL_STAIR.d0, h: 3, t: 'q', open: true };
    wall(L, [door]); joints(L, [[door.u, door.w/2 + .2, 3]]);
    for (const s of [-1, 1]) box(K, door.u + s*(door.w/2 + .08) - .08, door.u + s*(door.w/2 + .08) + .08, 0, 3.08, 0, .1, PLASTER, GREEN);
    box(K, door.u - door.w/2 - .16, door.u + door.w/2 + .16, 3, 3.16, 0, .1, PLASTER, GREEN);
    box(K, 2.4, L - 2.4, 0, 3.5, 0, .35, PLASTER, '#3f4b43');
    for (let i = 0; i < 6; i++) {
      const u = 3.1 + i*(L - 6.2)/6, w = (L - 6.2)/6 - .5;
      K.poly([[u, 1.15, .36], [u + w, 1.15, .36], [u + w, 2.55, .36], [u, 2.55, .36]], GLASS, '#56646c', { sd: .9 });
      box(K, u - .08, u + w + .08, 1.02, 1.14, .35, .62, STONE, STONEC); box(K, u + w/2 - .02, u + w/2 + .02, 1.15, 2.55, .36, .39, METAL, '#b9b6ae');
      for (const x of [u - .3, u + w + .25]) K.rod([x, 0, 1.9], [x, 1.0, 1.9], .035, .035, METAL, '#c4c2bb', 6);
    }
    yield;
  }
  {  // east wall: red ticket machines
    const L = face(K, b, d1, b, d0);
    wall(L, []); joints(L);
    for (let i = 0; i < 5; i++) { const u = 3 + i*2.7; box(K, u, u + .95, 0, 1.95, .05, .6, METAL, '#a32d2a'); box(K, u - .02, u + .97, 1.95, 2.25, .05, .64, METAL, '#d8d4ca'); K.poly([[u + .14, 1.2, .61], [u + .81, 1.2, .61], [u + .81, 1.75, .61], [u + .14, 1.75, .61]], 44, '#3c5d78'); box(K, u + .25, u + .7, .82, .98, .6, .68, METAL, '#c9c6bd'); }
    yield;
  }
  face(K, 0, 0, W, 0);
  {  // beyond the door in the west wall: the head of the stair down to the underpass
    const { d0: s0, d1: s1, a0 } = HALL_STAIR, inner = '#d9d6cc';
    face(K, 0, 0, W, 0);
    for (const [p, q] of [[[a0, s0], [a, s0]], [[a, s1], [a0, s1]], [[a0, s1], [a0, s0]]]) { const L = face(K, p[0], p[1], q[0], q[1]); K.wall(0, L, 0, 3, 0, { k: PLASTER, c: inner, thick: .01 }); }
    face(K, 0, 0, W, 0); K.lid([[a0, -s0], [a, -s0], [a, -s1], [a0, -s1]], 3, PLASTER, inner, -1);
  }
  face(K, 0, 0, W, 0);
  // two square pillars carry the ceiling, with benches round them
  for (const u of [W/2 - 7.9, W/2 + 7.9]) {
    box(K, u - .5, u + .5, 0, HALL, -10, -9, PLASTER, '#8d9488'); box(K, u - .62, u + .62, 0, .35, -10.12, -8.88, STONE, STONEC);
    for (const [w0, w1] of [[-11, -10.45], [-8.55, -8]]) { box(K, u - 1.2, u + 1.2, .42, .5, w0, w1, METAL, '#7d8288'); for (const x of [u - 1, u + 1]) box(K, x - .04, x + .04, 0, .42, w0 + .2, w1 - .2, METAL, IRON); }
  }
  K.world();
}

// Outline of the broken edge: x offset from the straight edge at each height, irregular but always the same
const JAG = [[0, .05], [.45, -.12], [.9, .1], [1.3, .02], [1.75, .28], [2.2, .06], [2.6, .22], [3.05, -.08], [3.5, .12], [3.95, -.14], [4.35, .04], [4.75, -.05]];
const TOP = JAG[JAG.length - 1][0];
export function* waitingRoom(K) {
  const R = ROOM, a = R.u0 + .12, b = R.u1 - .12, d0 = R.d0 + .42, d1 = R.d1 - .42, H = R.h;
  face(K, 0, 0, W, 0);
  K.lid([[a, -d0], [b, -d0], [b, -d1], [a, -d1]], .02, FLOOR, '#5e342d', 1);
  for (const [u, p, q] of [[R.front, -(R.d0 - .14), -d0], [R.back, -d1, -(R.d1 + .1)], [(R.breach[0] + R.breach[1])/2, -d1, -(R.d1 + .02)]]) K.lid([[u - 1.1, p], [u + 1.1, p], [u + 1.1, q], [u - 1.1, q]], .022, FLOOR, '#6b5a50', 1);
  riser(K, R.front - 1.1, R.front + 1.1, -(R.d0 - .14), 1); riser(K, R.back - 1.1, R.back + 1.1, -(R.d1 + .1), -1);
  K.lid([[a, -d0], [b, -d0], [b, -d1], [a, -d1]], H, PLASTER, WHITE, -1);
  for (let u = a + 2.2; u < b - 1; u += 4.2) { box(K, u, u + .5, H - .07, H, -(d1 - 2), -(d0 + 2), METAL, '#8d8a82'); K.lid([[u + .06, -(d0 + 2.1)], [u + .44, -(d0 + 2.1)], [u + .44, -(d1 - 2.1)], [u + .06, -(d1 - 2.1)]], H - .08, 44, '#d9d3bf', -1); }
  yield;
  // grey veined marble to head height and a ribbed beige band above, on the three plain walls
  const lined = (L, holes) => {
    K.wall(0, L, 0, 3.7, 0, { k: PLASTER, c: GREY, holes, thick: .01 });
    K.wall(0, L, 3.7, H, 0, { k: PLASTER, c: '#c6bca6', holes: holes.filter(h => h.y + h.h > 3.7), thick: .01 });
    for (let u = .12; u < L; u += .14) if (!holes.some(h => Math.abs(u - h.u) < h.w/2 + .1 && h.y + h.h > 3.7)) K.box(u, u + .05, 3.78, H - .1, 0, .025, PLASTER, '#b4aa95');
    for (let u = 1.6; u < L - .5; u += 1.6) if (!holes.some(h => Math.abs(u - h.u) < h.w/2 + .1)) K.box(u - .007, u + .007, 0, 3.7, 0, .006, STONE, '#7f796f');
  };
  { const L = face(K, b, d0, a, d0), m = u => b - u; lined(L, [{ u: m(R.front), y: 0, w: 2.3, h: 3.6, t: 'r', open: true }, ...R.windows.map(u => ({ u: m(u), y: 1.0, w: 2.0, h: 3.1, t: 'r', fill: GLASS, d: .01 }))]); yield; }
  { const L = face(K, a, d0, a, d1); lined(L, []); yield; }
  { const L = face(K, b, d1, b, d0); lined(L, []); yield; }
  // ---- the wall towards the platform, with the breach. Seen from inside: u - a to the right
  {
    const L = face(K, a, d1, b, d1), [g0, g1] = [R.breach[0] - a, R.breach[1] - a], door = { u: R.back - a, y: 0, w: 2.1, h: 3.9, t: 'r', open: true };
    const left = JAG.map(([y, x]) => [g0 + x, y]), right = JAG.map(([y, x]) => [g1 - x*.8 + .05*Math.sin(y*7), y]);
    // left of the breach (with the door), right of it, and above
    K.wall(0, g0 - .45, 0, H, 0, { k: PLASTER, c: GREY, holes: [door], thick: .01 });
    for (let i = 1; i < left.length; i++) K.quad([g0 - .45, left[i-1][1], 0], [left[i-1][0], left[i-1][1], 0], [left[i][0], left[i][1], 0], [g0 - .45, left[i][1], 0], PLASTER, GREY);
    for (let i = 1; i < right.length; i++) K.quad([right[i-1][0], right[i-1][1], 0], [g1 + .45, right[i-1][1], 0], [g1 + .45, right[i][1], 0], [right[i][0], right[i][1], 0], PLASTER, GREY);
    K.wall(g1 + .45, L, 0, H, 0, { k: PLASTER, c: GREY, holes: [], thick: .01 });
    // the lintel: one piece whose lower edge is as ragged as the sides
    const lo = left[left.length-1], ro = right[right.length-1], lintel = [lo, [g0 + .55, TOP + .2], [g0 + 1.15, TOP + .04], [g1 - .45, TOP + .3], ro];
    K.poly([[g0 - .45, TOP, 0], ...lintel.map(p => [p[0], p[1], 0]), [g1 + .45, TOP, 0], [g1 + .45, H, 0], [g0 - .45, H, 0]], PLASTER, GREY, { tri: THREE.ShapeUtils.triangulateShape([[g0 - .45, TOP], ...lintel, [g1 + .45, TOP], [g1 + .45, H], [g0 - .45, H]].map(p => new THREE.Vector2(...p)), []) });
    // the thickness of the broken wall, down to the outer face: bare stone, as it was left
    const Z = -.425, reveal = (pts, flip) => { for (let i = 1; i < pts.length; i++) { const p = pts[i-1], q = pts[i], P = [[p[0], p[1], 0], [p[0], p[1], Z], [q[0], q[1], Z], [q[0], q[1], 0]]; K.quad(...(flip ? P.reverse() : P), ROUGH, '#9b9488'); } };
    reveal(left, true); reveal(right, false);
    reveal(lintel, true);
    // outer face of the breach, towards platform 1: the plaster round the ragged opening
    const outer = (p, q) => K.quad(p, q, [q[0], q[1], Z], [p[0], p[1], Z], STONE, '#cdaa70');
    for (let i = 1; i < left.length; i++) K.quad([left[i-1][0], left[i-1][1], Z], [g0 - .35, left[i-1][1], Z], [g0 - .35, left[i][1], Z], [left[i][0], left[i][1], Z], STONE, '#cdaa70');
    for (let i = 1; i < right.length; i++) K.quad([g1 + .35, right[i-1][1], Z], [right[i-1][0], right[i-1][1], Z], [right[i][0], right[i][1], Z], [g1 + .35, right[i][1], Z], STONE, '#cdaa70');
    const head = [[g0 - .35, TOP], ...lintel, [g1 + .35, TOP], [g1 + .35, 5.07], [g0 - .35, 5.07]].reverse();      // the same ragged edge, seen from the platform
    K.poly(head.map(p => [p[0], p[1], Z]), STONE, '#cdaa70', { tri: THREE.ShapeUtils.triangulateShape(head.map(p => new THREE.Vector2(...p)), []) });
    yield;
    // the plaque is hung here (painted by the layer); a marble frame round its place
    const p = R.plaque - a; box(K, p - 1.16, p + 1.16, 1.14, 3.62, 0, .03, STONE, '#b8ae98');
    // ---- the mark in the floor: a square of the old mosaic, the grey patch, a steel rail round it
    const lid = (u0, u1, w0, w1, y, c, k = FLOOR) => K.lid([[u0, w0], [u1, w0], [u1, w1], [u0, w1]], y, k, c, 1);
    const cu = R.plaque + .75 - a;
    lid(cu - 1.15, cu + 1.15, .08, 2.1, .045, '#cfc4a8');
    lid(cu - .95, cu - .65, .08, 2.1, .05, '#9a5c46');
    K.lid([[-.55, .65], [-.2, .42], [.38, .5], [.72, .85], [.66, 1.35], [.25, 1.68], [-.3, 1.6], [-.66, 1.15]].map(([x, z]) => [cu + x, z]), .058, PLASTER, '#77736c', 1);
    const posts = [[cu - 1.35, .1], [cu - 1.35, 2.3], [cu + 1.35, 2.3], [cu + 1.35, .1]];
    for (const [u, w] of posts) { K.rod([u, 0, w], [u, 1.0, w], .035, .035, METAL, '#c4c7c8', 8); K.lathe(u, w, [[.09, 0], [.09, .04], [0, .06]], METAL, '#c4c7c8', { n: 8 }); }
    for (let i = 1; i < posts.length; i++) K.rod([posts[i-1][0], 1.0, posts[i-1][1]], [posts[i][0], 1.0, posts[i][1]], .035, .035, METAL, '#d0d3d4', 8);
    // fresh flowers laid at the foot of the wall
    for (const [x, c] of [[-.75, '#d8872c'], [-.55, '#e3c53d'], [-.63, '#b8352c'], [-.43, '#ece6da'], [-.7, '#e8b02f']]) { K.rod([cu - .55 + x*.1, .06, .55], [cu + x, .52, .2], .015, .015, LEAF, '#4d6b35', 4); K.ball(cu + x, .56, .2, .075, CARVED, c, 7); }
    for (let i = 0; i < 6; i++) K.ball(cu - .72 + i*.07, .36 + (i % 2)*.08, .22, .09, LEAF, '#4d6b35', 6);
    yield;
  }
  // ---- rows of red seats along the two side walls
  face(K, 0, 0, W, 0);
  for (const [u, s] of [[a + .55, 1], [b - .55, -1]]) for (let d = d0 + 2; d < d1 - 3.6; d += .68) {
    box(K, u - .26, u + .26, .42, .48, -d - .58, -d, METAL, '#8e2f2b'); box(K, u - s*.3 - .04, u - s*.3 + .04, .5, .98, -d - .58, -d, METAL, '#8e2f2b');
    for (const e of [-d - .6, -d]) box(K, u - .26, u + .26, .62, .66, e - .02, e + .02, METAL, '#9ea2a5');
    K.rod([u, 0, -d - .29], [u, .42, -d - .29], .03, .03, METAL, IRON, 5);
  }
  K.world();
}

// The shops and cafés on the ground floor of the wing and the pavilions: walls with the same doors as outside, a counter,
// tables or bookstands, lamps in the ceiling
export function* shops(K) {
  const T = .5;
  for (const R of ROOMS) {
    const a = R.u0 + T, b = R.u1 - T, c = R.d0 + T, e = R.d1 - T, H = R.h;
    face(K, 0, 0, W, 0);
    K.lid([[a, -c], [b, -c], [b, -e], [a, -e]], .025, FLOOR, '#8a7d6e', 1);
    K.lid([[a, -c], [b, -c], [b, -e], [a, -e]], H, PLASTER, WHITE, -1);
    for (let u = a + 2; u < b - 2; u += 4.2) for (let d = c + 2; d < e - 1.5; d += 4) K.lid([[u, -d], [u + 1.4, -d], [u + 1.4, -d - .5], [u, -d - .5]], H - .02, 44, '#f3ead2', -1);
    // thresholds through the thickness of the outer wall
    for (const u of R.front) { K.lid([[u - 1.15, -R.d0 + .14], [u + 1.15, -R.d0 + .14], [u + 1.15, -c], [u - 1.15, -c]], .028, FLOOR, '#8d8578', 1); riser(K, u - 1.15, u + 1.15, -R.d0 + .14, 1); }
    for (const u of R.back) { K.lid([[u - 1.15, -e], [u + 1.15, -e], [u + 1.15, -R.d1 - .14], [u - 1.15, -R.d1 - .14]], .028, FLOOR, '#8d8578', 1); riser(K, u - 1.15, u + 1.15, -R.d1 - .14, -1); }
    for (const [list, x0, x1] of [[R.west, R.u0 - .14, a], [R.east, b, R.u1 + .14]]) for (const d of list) K.lid([[x0, -d + 1.15], [x1, -d + 1.15], [x1, -d - 1.15], [x0, -d - 1.15]], .028, FLOOR, '#8d8578', 1);
    for (const [from, to, doors, loc] of [[[b, c], [a, c], R.front, u => b - u], [[a, e], [b, e], R.back, u => u - a], [[a, c], [a, e], R.west, d => d - c], [[b, e], [b, c], R.east, d => e - d]]) {
      const L = face(K, from[0], from[1], to[0], to[1]), holes = doors.map(v => ({ u: loc(v), y: 0, w: 2.3, h: 4.3, t: 'r', open: true }));
      K.wall(0, L, 0, H, 0, { k: PLASTER, c: '#d9c49a', holes, thick: .01 });
      let v = 0; for (const h of [...holes].sort((p, q) => p.u - q.u)) { box(K, v, h.u - 1.2, 0, 1.15, 0, .05, PLASTER, '#6d4a34'); v = h.u + 1.2; } box(K, v, L, 0, 1.15, 0, .05, PLASTER, '#6d4a34');
    }
    face(K, 0, 0, W, 0);
    const mu = (a + b)/2, shop = R.id === 'edicola';
    // the counter, with what stands behind it
    if (shop) { box(K, b - 2.2, b - 1.4, 0, 1.05, -(e - 3), -(c + 3), METAL, '#5a3f2e'); box(K, b - 2.3, b - 1.3, 1.05, 1.13, -(e - 2.9), -(c + 2.9), STONE, '#d8d2c4');
      for (let k = 0; k < 4; k++) { const y = .5 + k*.55; box(K, b - .35, b - .02, y, y + .05, -(e - 1), -(c + 1), METAL, '#7a5a3c'); for (let d = c + 1.2; d < e - 1.3; d += .34) box(K, b - .3, b - .08, y + .05, y + .36 + (d*7 % .12), -d - .24, -d, PLASTER, ['#a8432a', '#2f5d8c', '#d9a62e', '#3f7a52', '#e8e2d2'][Math.floor(d*3) % 5]); }
      for (let u = a + 3; u < b - 4; u += 3.6) { box(K, u - .9, u + .9, 0, .9, -(c + e)/2 - .45, -(c + e)/2 + .45, METAL, '#6b4f38'); for (let i = 0; i < 5; i++) box(K, u - .82 + i*.34, u - .54 + i*.34, .9, .98 + (i % 3)*.05, -(c + e)/2 - .35, -(c + e)/2 + .3, PLASTER, ['#c4633a', '#41558c', '#e8e2d2', '#3a7d6a', '#b3242c'][(i + Math.abs(Math.floor(u))) % 5]); } }
    else { box(K, mu - 3.6, mu + 3.6, 0, 1.08, -e + 1.05, -e + 1.75, PLASTER, '#4a2f22'); box(K, mu - 3.7, mu + 3.7, 1.08, 1.16, -e + .98, -e + 1.88, STONE, '#d8d2c4');
      for (let k = 0; k < 3; k++) { const y = 1.3 + k*.55; box(K, mu - 3, mu + 3, y, y + .04, -e + .02, -e + .3, METAL, '#8a6a44'); for (let u = mu - 2.8; u < mu + 2.8; u += .33) box(K, u, u + .11, y + .04, y + .3 + (Math.abs(u*9) % .12), -e + .08, -e + .19, GLASS, ['#2f6b3a', '#7a2b22', '#c9a43a', '#2b4a6b'][Math.floor(Math.abs(u*5)) % 4]); }
      for (const [u, d] of [[a + 2.4, c + 2.6], [a + 2.4, c + 6.2], [b - 2.4, c + 2.6], [b - 2.4, c + 6.2]]) { K.rod([u, 0, -d], [u, .74, -d], .05, .05, METAL, IRON, 6); box(K, u - .45, u + .45, .74, .79, -d - .45, -d + .45, METAL, '#b98a5a');
        for (const s of [-1, 1]) { box(K, u + s*.75 - .22, u + s*.75 + .22, .44, .48, -d - .22, -d + .22, METAL, '#26211d'); box(K, u + s*.96 - .03, u + s*.96 + .03, .48, .95, -d - .22, -d + .22, METAL, '#26211d'); for (const x of [-.18, .18]) for (const z of [-.18, .18]) K.rod([u + s*.75 + x, 0, -d + z], [u + s*.75 + x, .46, -d + z], .02, .02, METAL, IRON, 4); } } }
    K.world(); yield;
  }
}
// where the furniture of those rooms stands, as circles [u, d, r] for whoever walks among it
export const shopPosts = () => ROOMS.flatMap(R => { const T = .5, a = R.u0 + T, b = R.u1 - T, c = R.d0 + T, e = R.d1 - T, mu = (a + b)/2, out = [];
  if (R.id === 'edicola') { for (let d = c + 3.3; d < e - 3; d += .8) out.push([b - 1.8, d, .5]); for (let u = a + 3; u < b - 4; u += 3.6) for (const x of [-.5, .5]) out.push([u + x, (c + e)/2, .5]); }
  else { for (let u = mu - 3.3; u <= mu + 3.3; u += .7) out.push([u, e - 1.4, .45]); for (const [u, d] of [[a + 2.4, c + 2.6], [a + 2.4, c + 6.2], [b - 2.4, c + 2.6], [b - 2.4, c + 6.2]]) for (const x of [-.75, 0, .75]) out.push([u + x, d, .35]); }
  return out; });
