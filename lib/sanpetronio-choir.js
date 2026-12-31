// Everything from the steps of the presbytery to the apse, and the furniture of the nave that never moves: balustrade,
// Vignola's canopy over the high altar, the gilded crucifix, choir stalls, the two organs, the pulpit, the statue of
// the patron on its pier and Cassini's meridian line.
import { M, D0, BAY, NAVE, LINE, H, pierD, arch, norm, rgb } from './sanpetronio-kit.js';
import { C, figure, vault, APSE } from './sanpetronio-arch.js';

export const STEPS = 83.4, TREAD = .4, RISE = .22, DECK = 1.1, EDGE = 8.7;
export const deck = (u, d) => d > STEPS && Math.abs(u - M) < EDGE ? Math.min(DECK, Math.ceil((d - STEPS) / TREAD) * RISE) : 0;
export const MERIDIAN = { a: [M - 3.8, 2.2], b: [M - 17.2, 64], hole: 27 };          // winter end by the door, foot of the sun hole
const WHITE = '#e4ddcd';

function baluster(K, u, y, d, h) { K.lathe('marble', u, d, [[.09, y], [.055, y + h * .2], [.13, y + h * .42], [.05, y + h * .72], [.085, y + h]], WHITE, 6); }
function balustrade(K, a, b, y, h = 1.0, balls = true) {
  const du = b[0] - a[0], dd = b[1] - a[1], L = Math.hypot(du, dd), n = Math.max(1, Math.round(L / .42));
  K.rod('marble', [a[0], y + .09, a[1]], [b[0], y + .09, b[1]], .14, .14, WHITE, 4);
  for (let i = 0; i < n; i++) { const t = (i + .5) / n; baluster(K, a[0] + du * t, y + .15, a[1] + dd * t, h - .25); }
  K.rod('marble', [a[0], y + h, a[1]], [b[0], y + h, b[1]], .16, .16, WHITE, 4);
  if (balls) for (const p of [a, b]) { K.box('marble', p[0] - .24, p[0] + .24, y, y + h + .16, p[1] - .24, p[1] + .24, WHITE); K.ball('marble', p[0], y + h + .4, p[1], .24, WHITE, 8); }
}
function wings(K, u, y, d, s, side) { K.tri('stone', [u, y, d], [u + side * s * .9, y + s * .55, d + .05], [u + side * s * .55, y - s * .25, d], C.stonePale, [0, 0, -1]); }
function angel(K, u, y, d, h, side) { figure(K, u, y, d, h, WHITE, 'marble'); wings(K, u, y + h * .7, d + .1, h * .75, side); }

function ciborium(K, dc) {
  const pink = '#c59a8c', veined = '#8f9a92', gold = '#a8874a', y0 = DECK, hw = 3.05, hd = 2.7, f = dc - hd, b = dc + hd;
  for (const s of [-1, 1]) for (const d of [f, b]) { const u = M + s * hw;
    K.box('marble', u - .62, u + .62, y0, y0 + 1.7, d - .62, d + .62, '#a5543f'); K.box('marble', u - .72, u + .72, y0 + 1.7, y0 + 2.0, d - .72, d + .72, C.stone);
    K.lathe('marble', u, d, [[.52, y0 + 2], [.55, y0 + 2.2], [.42, y0 + 2.45], [.4, 5], [.36, 9.4], [.44, 9.55]], pink, 12);
    K.lathe('stone', u, d, [[.38, 9.55], [.46, 9.9], [.44, 10], [.62, 10.4], [.68, 10.55]], C.stonePale, 10); K.box('marble', u - .66, u + .66, 10.55, 10.75, d - .66, d + .66, C.stonePale); }
  // four arches with their spandrels and archivolts
  for (const [axis, at, half, out] of [['u', f, hw, -1], ['u', b, hw, 1], ['d', M - hw, hd, -1], ['d', M + hw, hd, 1]]) {
    const c = axis === 'u' ? M : dc, P = axis === 'u' ? (x, y, o = 0) => [x, y, at + out * o] : (x, y, o = 0) => [at + out * o, y, x], n = axis === 'u' ? [0, 0, out] : [out, 0, 0], r = half - .3;
    for (const o of [.32, -.32]) K.band('marble', (x, y) => P(x, y, o), c - half, c + half, x => 10.75 + arch(x - c, r, r), () => 14.0, '#d5c6b0', o > 0 ? n : [-n[0], 0, -n[2]], [], { dx: .3 });
    const curve = (e, o) => Array.from({ length: 21 }, (_, i) => { const a = i / 20 * Math.PI; return P(c - Math.cos(a) * (r + e), 10.75 + Math.sin(a) * (r + e), o); });
    K.rib('marble', curve(.1, .34), .28, .16, C.stonePale, n); K.rib('gold', curve(-.04, .34), .1, .12, gold, n);
    K.surf('gold', 20, 1, (s, t) => curve(0, .32 - .64 * t)[Math.round(s * 20)], '#8a7350', s => { const a = s * Math.PI; return axis === 'u' ? [Math.cos(a), -Math.sin(a), 0] : [0, -Math.sin(a), Math.cos(a)]; });
  }
  // entablature of grey-green marble with gilded cornices, and a pediment on each face
  const slab = (mat, y1, y2, e, c) => K.box(mat, M - hw - e, M + hw + e, y1, y2, f - e, b + e, c);
  slab('marble', 14.0, 14.3, .5, C.stonePale); slab('marble', 14.3, 15.0, .38, veined); slab('gold', 15.0, 15.18, .55, gold); slab('marble', 15.18, 15.4, .75, '#8b7560');
  for (const [at, s] of [[f - .7, -1], [b + .7, 1]]) { K.tri('marble', [M - 2.9, 15.4, at], [M + 2.9, 15.4, at], [M, 16.9, at], veined, [0, 0, s]); for (const x of [-1, 1]) K.rod('gold', [M + x * 3.05, 15.45, at], [M, 17.05, at], .14, .14, gold, 4); }
  K.lathe('marble', M, f - .45, [[.05, 13.2], [1.0, 13.3], [1.05, 14.0], [1.0, 14.6], [.05, 14.7]], C.stonePale, 14, .2);   // the roundel over the front arch
  angel(K, M - 1.7, 12.6, f - .5, 1.7, -1); angel(K, M + 1.7, 12.6, f - .5, 1.7, 1); angel(K, M - 3.1, 11.0, f - .55, 2.0, -1); angel(K, M + 3.1, 11.0, f - .55, 2.0, 1);
  // saints on pedestals at the corners, drum, lead dome, lantern and the white cross
  for (const s of [-1, 1]) for (const d of [f + .1, b - .1]) { const u = M + s * (hw - .15); K.box('marble', u - .55, u + .55, 15.4, 16.5, d - .55, d + .55, veined); figure(K, u, 16.5, d, 2.9, WHITE, 'marble'); }
  K.lathe('marble', M, dc, [[2.55, 15.4], [2.45, 15.8], [2.4, 18.2], [2.75, 18.45], [2.75, 18.75]], '#b7a58c', 8);
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832, x = Math.cos(a), z = Math.sin(a); K.ball('plain', M + x * 2.15, 17.1, dc + z * 2.15, .42, '#3b342c', 7); K.lathe('marble', M + x * 2.55, dc + z * 2.55, [[.2, 18.75], [.28, 19.1], [.12, 19.3], [.2, 19.5], [.02, 19.85]], WHITE, 6); }
  K.lathe('plain', M, dc, [[2.45, 18.75], [2.35, 19.5], [2.0, 20.6], [1.4, 21.6], [.8, 22.2], [.75, 22.35]], '#66707c', 16);
  K.lathe('marble', M, dc, [[1.05, 22.3], [1.0, 22.6]], '#8b7560', 8);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; K.lathe('marble', M + Math.cos(a) * .8, dc + Math.sin(a) * .8, [[.11, 22.6], [.09, 24.1]], '#c9bfa8', 5); }
  K.lathe('marble', M, dc, [[1.05, 24.1], [1.05, 24.4], [.7, 24.5]], '#8b7560', 8); K.lathe('plain', M, dc, [[.9, 24.45], [.75, 24.95], [.35, 25.35], [.12, 25.5]], '#66707c', 12);
  K.box('marble', M - .14, M + .14, 25.5, 29.2, dc - .1, dc + .1, '#f2eee4'); K.box('marble', M - 1.0, M + 1.0, 27.7, 27.98, dc - .1, dc + .1, '#f2eee4');
  angel(K, M - .5, 25.45, dc - .2, 1.1, -1); angel(K, M + .5, 25.45, dc - .2, 1.1, 1);
}
// the great gilded cross that hangs in the front arch
function crucifix(K, d) {
  const g = '#d5a83c', cx = M, cy = 8.3;
  const disc = (x, y, r, c, mat = 'gold', o = 0) => { for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832, b = (i + 1) / 14 * 6.2832; K.tri(mat, [x, y, d - o - .06], [x + Math.cos(a) * r, y + Math.sin(a) * r, d - o], [x + Math.cos(b) * r, y + Math.sin(b) * r, d - o], c, [Math.cos((a + b) / 2) * .35, Math.sin((a + b) / 2) * .35, -1]); } };
  K.box('gold', cx - .28, cx + .28, cy - 2.6, cy + 1.7, d - .1, d + .1, g); K.box('gold', cx - 1.7, cx + 1.7, cy - .1, cy + .46, d - .1, d + .1, g);
  for (const [x, y] of [[-1.75, .18], [1.75, .18], [0, 1.85], [0, -2.75]]) for (const [dx, dy] of [[0, 0], [.34, .34], [-.34, .34], [.34, -.34], [-.34, -.34]]) disc(cx + x + dx, cy + y + dy, dx || dy ? .26 : .42, g, 'gold', dx || dy ? 0 : .08);
  for (const [x, y] of [[-1.75, .18], [1.75, .18], [0, 1.85], [0, -2.75]]) disc(cx + x, cy + y, .2, '#8c3a28', 'gold', .16);
  K.rod('gold', [cx, cy + .3, d - .2], [cx, cy - 1.0, d - .24], .15, .1, '#b98f68'); for (const s of [-1, 1]) K.rod('gold', [cx, cy + .2, d - .2], [cx + s * 1.25, cy + .42, d - .18], .07, .05, '#b98f68'); K.ball('gold', cx + .06, cy + .62, d - .22, .18, '#a87d55', 8);
  for (const [r, y0, y1] of [[.72, DECK, DECK + .25], [.52, DECK + .25, DECK + .55], [.34, DECK + .55, DECK + 1.0]]) K.box('marble', cx - r, cx + r, y0, y1, d - r, d + r, '#8a5a4a');
  K.lathe('gold', cx, d, [[.3, DECK + 1.0], [.14, DECK + 1.3], [.24, DECK + 1.6], [.11, DECK + 1.95], [.11, 4.2], [.22, 4.45], [.13, 4.7], [.13, cy - 3.0], [.26, cy - 2.55]], '#b8903c', 10);
}
function presbytery(K, wall, post) {
  // five dark steps the whole way across, red carpet up the middle
  for (let i = 0; i < 5; i++) { const d = STEPS + i * TREAD, y = i * RISE; K.box('marble', M - EDGE, M + EDGE, 0, y + RISE, d, i === 4 ? 112.2 : d + TREAD, i === 4 ? '#8a5a4a' : '#5a4038', { skip: 'b', step: 1.8 }); K.box('plaster', M - 1.9, M + 1.9, y + RISE, y + RISE + .012, d, d + TREAD, '#8e1f1c', { skip: 'b' }); K.box('plaster', M - 1.9, M + 1.9, y, y + RISE, d - .012, d, '#7d1b19', { skip: 'b' }); }
  K.box('plaster', M - 1.9, M + 1.9, DECK, DECK + .012, STEPS + 5 * TREAD, 88.5, '#8e1f1c', { skip: 'b' });
  K.box('marble', M - 9.3, M + 9.3, 0, DECK - .002, 112.2, 120.5, '#8a5a4a', { skip: 'b' });
  const gap = 2.4, d = 86.2;
  for (const s of [-1, 1]) {
    balustrade(K, [M + s * gap, d], [M + s * 8.2, d], DECK, 1.15); wall([M + s * gap, d], [M + s * 8.2, d]);
    balustrade(K, [M + s * 8.3, d], [M + s * 8.3, 92], DECK, 1.15, false); wall([M + s * 8.3, d], [M + s * 8.3, 112]);
    // carved leaves of the middle gate, standing open
    K.box('wood', M + s * gap - .06, M + s * gap + .06, DECK + .15, DECK + 1.15, d + .1, d + 1.9, '#3a271c'); wall([M + s * gap, d], [M + s * gap, d + 1.9]);
    const u = M + s * 8.45; K.box('marble', u - .5, u + .5, DECK, DECK + 1.9, d - 1.0, d - .1, WHITE); figure(K, u, DECK + 1.9, d - .55, 2.3, WHITE, 'marble'); post(u, d - .55, .6);
  }
}
function altarTable(K, dc, wall) {
  for (let i = 0; i < 3; i++) K.box('marble', M - 3.0 + i * .35, M + 3.0 - i * .35, DECK + i * .25, DECK + (i + 1) * .25, dc - 1.8 + i * .35, dc + 1.8 - i * .35, i % 2 ? '#8e1f1c' : '#7c2a22');
  const y = DECK + .75; K.box('marble', M - 2.0, M + 2.0, y, y + 1.05, dc - .55, dc + .55, '#c9b49c'); for (const x of [-1.5, -.5, .5, 1.5]) K.box('marble', M + x - .32, M + x + .32, y + .18, y + .88, dc - .58, dc - .55, x % 1 ? '#8d6a58' : '#6f7868');
  K.box('plaster', M - 2.1, M + 2.1, y + 1.05, y + 1.13, dc - .65, dc + .65, '#f1ede2'); K.box('plaster', M - 2.1, M + 2.1, y + .8, y + 1.08, dc - .67, dc - .65, '#f1ede2');
  for (const x of [-1.7, -1.25, -.8, .8, 1.25, 1.7]) { const u = M + x, b = y + 1.13; K.lathe('gold', u, dc + .2, [[.16, b], [.05, b + .2], [.04, b + .9], [.09, b + .95]], C.gold, 7); K.lathe('plaster', u, dc + .2, [[.035, b + .95], [.03, b + 1.55]], '#f1ead6', 5); K.lathe('flame', u, dc + .2, [[.035, b + 1.55], [.05, b + 1.63], [.002, b + 1.75]], '#ffd27a', 5); K.flames.push([u, b + 1.62, dc + .2, 'altar']); }
  for (const s of [-1, 1]) { const u = M + s * 2.6; K.lathe('plain', u, dc - 1.2, [[.3, DECK + .5], [.38, DECK + .95], [.34, DECK + 1]], '#8a6a3a', 8); for (let i = 0; i < 14; i++) K.ball('plain', u + Math.sin(i * 2.4) * .4, DECK + 1.15 + (i % 4) * .12, dc - 1.2 + Math.cos(i * 2.4) * .35, .14, i % 3 ? '#e9e4d2' : '#4e6b36', 5); }
  wall([M - 3, dc - 1.8], [M + 3, dc - 1.8]); wall([M - 3, dc + 1.8], [M + 3, dc + 1.8]); wall([M - 3, dc - 1.8], [M - 3, dc + 1.8]); wall([M + 3, dc - 1.8], [M + 3, dc + 1.8]);
}
// two rows of walnut stalls along a line, white balustrade on top
function stalls(K, a, b, inward) {
  const du = b[0] - a[0], dd = b[1] - a[1], L = Math.hypot(du, dd), n = Math.max(1, Math.round(L / .85)), at = (t, o) => [a[0] + du * t + inward[0] * o, a[1] + dd * t + inward[1] * o];
  const plank = (o, y0, y1, c, t0 = 0, t1 = 1) => { const p = at(t0, o), q = at(t1, o); K.quad('wood', [p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], c, [inward[0], 0, inward[1]]); };
  const top = (o0, o1, y, c) => { const p = at(0, o0), q = at(1, o0), r = at(1, o1), s = at(0, o1); K.quad('wood', [p[0], y, p[1]], [q[0], y, q[1]], [r[0], y, r[1]], [s[0], y, s[1]], c, [0, 1, 0]); };
  plank(0, DECK, 4.6, '#47301f'); plank(1.05, DECK, DECK + .55, '#3c281b'); top(0, 1.05, DECK + .55, '#5a3d28'); plank(.55, DECK + .55, DECK + 1.25, '#4a3121'); top(.55, .7, DECK + 1.25, '#6a4a30'); top(0, .5, 4.6, '#6a4a30');
  for (let i = 0; i <= n; i++) { const p = at(i / n, .18); K.lathe('wood', p[0], p[1], [[.09, DECK + .55], [.07, 2.4], [.1, 2.55], [.06, 2.8], [.06, 3.9], [.11, 4.1]], '#59392a', 6);
    if (i < n) { plank(.03, 2.6, 3.8, '#6a4530', (i + .18) / n, (i + .82) / n); plank(.05, 3.0, 3.5, '#35231a', (i + .32) / n, (i + .68) / n); const q = at((i + .5) / n, .9); K.box('wood', q[0] - .05, q[0] + .05, DECK + .55, DECK + 1.2, q[1] - .05, q[1] + .05, '#3c281b'); } }
  plank(.3, 4.25, 4.7, '#3a261a');
  balustrade(K, at(0, .25), at(1, .25), 4.75, 1.0, false);
  for (let t = .08; t < 1; t += .12) { const p = at(t, .25); K.lathe('plaster', p[0], p[1], [[.025, 5.8], [.022, 6.6]], '#efe8d6', 4); }
}
// organ on its gallery, facing across the choir: s = side
function organ(K, s, d0, d1) {
  const u = M + s * 8.7, n = [-s, 0, 0], dc = (d0 + d1) / 2, w = (d1 - d0) / 2, cream = '#ddd2bb', gold = '#b39048';
  const box = (mat, out, y0, y1, a, b, c) => K.box(mat, Math.min(u, u - s * out), Math.max(u, u - s * out), y0, y1, a, b, c);
  K.box('wood', u + (s > 0 ? 0 : -1.4), u + (s > 0 ? 1.4 : 0), 4.6, 17, d0, d1, '#4a3424');
  for (let d = d0 + .5; d < d1 - 1.5; d += 2.4) for (const [y0, y1] of [[5.4, 10.6], [11.2, 16.2]]) K.box('wood', u + s * 1.4 - .05, u + s * 1.4 + .05, y0, y1, d, d + 1.8, '#634733');   // panelled back, seen from the aisle
  K.box('marble', u + s * 1.4 - .25, u + s * 1.4 + .25, 17, 17.4, d0 - .2, d1 + .2, cream);
  box('marble', .9, 4.6, 5.0, d0 - .4, d1 + .4, cream); box('marble', .5, 5.6, 6.6, d0, d1, cream);
  for (const o of [-w + .45, -w + 1.7, w - 1.7, w - .45]) { box('marble', .35, 6.6, 7.2, dc + o - .42, dc + o + .42, cream); K.lathe('marble', u - s * .35, dc + o, [[.34, 7.2], [.28, 7.5], [.24, 12.8], [.4, 13.5]], cream, 8); }
  box('gold', .03, 6.6, 13.6, dc - w + 2.2, dc + w - 2.2, '#2e2118');
  // the pipes, in five towers
  const span = w - 2.4;
  for (let i = 0; i < 31; i++) { const t = i / 30 * 2 - 1, h = 3.4 + 1.6 * Math.abs(Math.cos(t * Math.PI * 2)) + (Math.abs(t) < .15 ? .9 : 0); K.lathe('plain', u - s * .28, dc + t * span, [[.05, 7.1], [.1, 7.7], [.095, 7.75 + h], [.02, 7.8 + h]], '#a9a99f', 6); }
  box('gold', .45, 6.7, 7.15, dc - span - .2, dc + span + .2, gold);
  const hood = Array.from({ length: 21 }, (_, i) => { const t = i / 20 * 2 - 1; return [u - s * .4, 12.4 + arch(t * (span + .2), span + .2, 1.9), dc + t * (span + .2)]; }); K.rib('gold', hood, .42, .24, gold, n);
  box('marble', .75, 13.6, 14.1, d0 - .1, d1 + .1, cream); box('gold', .6, 14.1, 14.35, d0, d1, gold); box('marble', .7, 14.35, 14.7, d0 - .2, d1 + .2, cream);
  for (const e of [-1, 1]) { K.rod('marble', [u - s * .5, 14.75, dc + e * w * .85], [u - s * .5, 16.6, dc + e * w * .2], .2, .2, cream, 5); figure(K, u - s * .55, 15.6, dc + e * w * .42, 1.9, WHITE, 'marble'); K.lathe('marble', u - s * .45, dc + e * (w - .4), [[.3, 14.7], [.5, 15.3], [.2, 15.6], [.34, 15.9], [.05, 16.4]], cream, 7); figure(K, u - s * .7, 7.2, dc + e * (w - 1.05), 2.6, WHITE, 'marble'); }
  figure(K, u - s * .5, 16.4, dc, 2.2, WHITE, 'marble');
}
function pulpit(K, u, d, post) {
  const dark = '#31201a', oct = (mat, rows, c) => K.lathe(mat, u, d, rows, c, 8);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { K.lathe('wood', u + x * .9, d + z * .9, [[.2, 0], [.12, .3], [.09, 1.2], [.14, 1.6], [.11, 2.5]], dark, 6); post(u + x * .9, d + z * .9, .2); }
  for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) K.rib('wood', Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [u + (a[0] + (b[0] - a[0]) * t) * .9, 2.0 + Math.sin(t * Math.PI) * .5, d + (a[1] + (b[1] - a[1]) * t) * .9]; }), .18, .14, dark, [0, -1, 0]);
  oct('wood', [[1.5, 2.55], [1.55, 2.75], [1.3, 2.9], [1.25, 4.6], [1.45, 4.75], [1.4, 4.9]], '#3d281d');
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832; K.box('wood', u + Math.cos(a) * 1.2 - .28, u + Math.cos(a) * 1.2 + .28, 3.1, 4.4, d + Math.sin(a) * 1.2 - .08, d + Math.sin(a) * 1.2 + .08, '#4c3223'); }
  for (const x of [-1, 1]) K.rod('wood', [u + x * .9, 4.9, d + .9], [u + x * .9, 7.4, d + .9], .07, .07, dark);
  K.box('plaster', u - 1.45, u + 1.45, 7.4, 7.55, d - 1.45, d + 1.45, '#5d6b34'); for (const [a, b, c, e] of [[-1.5, 1.5, -1.5, -1.42], [-1.5, 1.5, 1.42, 1.5], [-1.5, -1.42, -1.5, 1.5], [1.42, 1.5, -1.5, 1.5]]) K.box('plaster', u + a, u + b, 6.95, 7.55, d + c, d + e, '#55632f'), K.box('gold', u + a, u + b, 6.88, 6.97, d + c, d + e, C.gold);
}
function patron(K, u, d, post) {                  // Petronius against his pier under red and yellow hangings, seen from the door
  const n = [0, 0, -1];
  for (let i = 0; i < 9; i++) { const t0 = i / 9 * 2 - 1, t1 = (i + 1) / 9 * 2 - 1, c = i % 2 ? '#c4922e' : '#9c1f20', top = x => [u + x * .55, 9.2, d + .5], low = x => [u + x * 2.0, 1.4, d - .25 - (i % 2) * .14];
    K.quad('plaster', low(t0), low(t1), top(t1), top(t0), c, norm([(t0 + t1) * .2, .15, -1])); }
  K.lathe('plaster', u, d + .5, [[.7, 9.2], [.85, 9.6], [.4, 10.1], [.1, 10.5]], '#9c1f20', 10, .6);
  K.box('plaster', u - 1.5, u + 1.5, 0, 1.55, d - 1.25, d + .2, '#7c1d22'); for (const x of [-.7, .7]) K.lathe('gold', u + x, d - 1.27, [[.02, .95], [.2, 1], [.02, 1.05]], C.gold, 10, .2);
  for (let i = 0; i < 60; i++) K.ball('plain', u - 1.35 + (i % 15) * .19, 1.62 + ((i * 7) % 5) * .08, d - 1.15 + ((i * 3) % 4) * .1, .11, ['#e8e4da', '#c8453a', '#e8e4da', '#4f6b39', '#d9a337'][i % 5], 5);
  figure(K, u, 1.75, d - .45, 3.4, '#b99440', 'gold'); K.ball('plain', u, 4.72, d - .63, .24, '#6e4a36', 8);
  K.lathe('plain', u, d - .82, [[.02, 4.2], [.13, 4.42], [.18, 4.6], [.06, 4.66]], '#2b221d', 7, .6);          // beard
  for (const [x, w] of [[-.42, .03], [-.22, .05], [.22, .05], [.42, .03]]) K.rod('gold', [u + x * .5, 4.1, d - .82], [u + x * 1.1, 1.9, d - .88], w, w, x < 0 ? '#8d6c2c' : '#d9bb66', 4);          // folds of the cope
  K.box('gold', u - .09, u + .09, 2.0, 4.2, d - .9, d - .84, '#d3c08a'); K.box('gold', u - .2, u + .2, 3.7, 3.82, d - .93, d - .9, '#e0d5b0'); K.lathe('plaster', u, d - .55, [[.22, 4.82], [.2, 5.05], [.02, 5.35]], '#d9c37a', 8, .6);
  K.rod('gold', [u + .62, 1.75, d - .65], [u + .62, 5.5, d - .65], .045, .045, C.gold); K.rib('gold', Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 1.5; return [u + .62 - .2 + Math.cos(a) * .2, 5.5 + Math.sin(a) * .2, d - .65]; }), .09, .07, C.gold, n);
  post(u - .9, d - .7, .75); post(u + .9, d - .7, .75);
}
function meridian(K, zodiacUV) {
  const [au, ad] = MERIDIAN.a, [bu, bd] = MERIDIAN.b, du = au - bu, dd = ad - bd, L = Math.hypot(du, dd), t = [du / L, dd / L], s = [-t[1], t[0]];
  const P = (along, off, y) => [bu + t[0] * along + s[0] * off, y, bd + t[1] * along + s[1] * off];
  const strip = (mat, a0, a1, o0, o1, y, c, uv = null) => K.quad(mat, P(a0, o0, y), P(a0, o1, y), P(a1, o1, y), P(a1, o0, y), c, [0, 1, 0], uv);
  const n = Math.ceil(L / 1.6);
  for (let i = 0; i < n; i++) { const a = L * i / n, b = L * (i + 1) / n; strip('marble', a, b, -.34, .34, .012, i % 2 ? '#e8e3d8' : '#ded8ca'); strip('gold', a, b, -.035, .035, .017, '#c29a45'); }
  for (let a = 1; a < L; a += 1.35) strip('gold', a, a + .025, -.3, .3, .016, '#8f7440');
  // the signs: where the noon sun falls when it enters each of them, H tan(latitude - declination) from the foot
  [23.44, 20.15, 11.47, 0, -11.47, -20.15, -23.44].forEach((dec, i) => { const along = MERIDIAN.hole * Math.tan((44.49 - dec) * Math.PI / 180); if (along > L - .6) return;
    const signs = [[3], [4, 2], [5, 1], [6, 0], [7, 11], [8, 10], [9]][i];
    signs.forEach((z, j) => { const o = (j ? -1 : 1) * .85, a0 = zodiacUV(z); strip('zodiac', along - .42, along + .42, o - .42, o + .42, .019, '#ffffff', [[a0[0], 0], [a0[1], 0], [a0[1], 1], [a0[0], 1]]); }); });
  // the hole in the vault above the other end, in the middle of its painted sun
  const hu = bu, hd = bd, hy = 27.15;
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, b = (i + 1) / 24 * 6.2832, r = i % 2 ? 1.25 : .8; K.tri('gold', [hu, hy, hd], [hu + Math.cos(a) * r, hy, hd + Math.sin(a) * r], [hu + Math.cos(b) * .45, hy, hd + Math.sin(b) * .45], i % 2 ? '#a8622c' : '#8c4a24', [0, -1, 0]); }
  K.lathe('flame', hu, hd, [[.01, hy - .03], [.13, hy - .02]], '#fff6d0', 10);
}
export function choir(K, { wall, post, zodiacUV }) {
  presbytery(K, wall, post); const dc = 92.2;
  ciborium(K, dc); crucifix(K, dc - 2.7); post(M, dc - 2.7, .75); altarTable(K, dc + .4, wall);
  for (const s of [-1, 1]) { for (const d of [dc - 2.7, dc + 2.7]) post(M + s * 3.05, d, .75); stalls(K, [M + s * 8.5, 95.2], [M + s * 8.5, 111.8], [-s, 0]); organ(K, s, 97, 109.6);
    const u = M + s * 8.55, v = M + s * 10.1, x0 = Math.min(u, v), x1 = Math.max(u, v); K.box('wood', x0, x1, 0, 4.62, 97, 109.6, '#3f2c1f'); K.box('marble', x0 - .08, x1 + .08, 0, .5, 96.92, 109.68, C.stone); K.box('marble', x0 - .08, x1 + .08, 4.3, 4.62, 96.92, 109.68, '#ddd2bb');
    for (let d = 97.7; d < 108; d += 2.4) K.box('wood', v - .06 + s * .02, v + .06 + s * .02, 1.0, 3.8, d, d + 1.7, '#634733');
    wall([v + s * .15, 97], [v + s * .15, 109.6]); wall([u, 97], [v + s * .15, 97]); wall([u, 109.6], [v + s * .15, 109.6]); }
  // the choir goes on round the apse, up to the painted altar
  const q = i => { const a = i / 7 * Math.PI; return [M - Math.cos(a) * (APSE.r - .5), APSE.d + Math.sin(a) * (APSE.r - .5)]; };
  for (let i = 0; i < 7; i++) { const a = q(i), b = q(i + 1), mu = (a[0] + b[0]) / 2 - M, md = (a[1] + b[1]) / 2 - APSE.d, l = Math.hypot(mu, md); stalls(K, a, b, [-mu / l, -md / l]); }
  for (let i = 0; i < 7; i++) { const a = q(i), b = q(i + 1); wall([M + (a[0] - M) * .87, APSE.d + (a[1] - APSE.d) * .87], [M + (b[0] - M) * .87, APSE.d + (b[1] - APSE.d) * .87]); }
  pulpit(K, M - 6.5, pierD(3) - 3.1, post);
  patron(K, M - NAVE + .3, pierD(2) - 2.45, post);
  meridian(K, zodiacUV);
}
