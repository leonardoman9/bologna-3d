// The twenty-two chapels, eleven a side: cross vault, tall glazed windows, altar and altarpiece, hanging lamp and, on
// the aisle, the marble screen, balustrade or railing with its gate. Most gates stand open and can be walked through.
import { M, D0, BAY, NAVE, LINE, BACK, H, pierD, prof, arch, round, lancet, norm } from './sanpetronio-kit.js';
import { C, vault, oculus, pilaster, figure } from './sanpetronio-arch.js';

export const CHAPEL = 9.2, COUNT = 11;
const HALF = 3.7, spring = 12.2, rise = 6.4;
const FRONTALS = ['#8d4a3c', '#3f5a6e', '#6b6a4a', '#b39a7c', '#7a5260'];

// glass in a pointed light, cut in upright strips
function light(K, u, side, d, half, y0, ys, y1, cell, tint = .93) {
  const [a0, b0, a1, b1] = cell, U = x => a0 + (a1 - a0) * (side > 0 ? half - x : x + half) / (half * 2), V = y => b0 + (b1 - b0) * (y - y0) / (y1 - y0);
  for (let i = 0; i < 8; i++) { const x0 = -half + half * i / 4, x1 = x0 + half / 4, t0 = ys + arch(x0, half, y1 - ys) + .16, t1 = ys + arch(x1, half, y1 - ys) + .16;
    K.quad('glass', [u, y0, d + x0], [u, y0, d + x1], [u, t1, d + x1], [u, t0, d + x0], [tint, tint, tint], [-side, 0, 0], [[U(x0), b0], [U(x1), b0], [U(x1), V(t1)], [U(x0), V(t0)]]); }
}
function frame(K, u, side, d, half, y0, ys, y1) {
  const pts = e => [[u, y0, d - half - e], ...Array.from({ length: 17 }, (_, i) => { const x = -(half + e) + (half + e) * 2 * i / 16; return [u, ys + arch(x, half + e, y1 - ys + e), d + x]; }), [u, y0, d + half + e]];
  K.rib('brick', pts(.16), .34, .22, C.brickDeep, [-side, 0, 0]); K.rib('stone', pts(-.04), .12, .16, C.stone, [-side, 0, 0]);
}
function window_(K, side, dc, type, glass, k) {
  const u = M + side * (BACK + .05), f = M + side * (BACK - .05), coloured = type % 3 !== 2;
  const cell = i => coloured ? glass.saint[(k * 3 + i + (side > 0 ? 4 : 0)) % 8] : glass.pale;
  if (type % 2) {                                       // two lancets, each of two lights, and a round one above
    for (const o of [-1.62, 1.62]) { for (const e of [-.62, .62]) light(K, u, side, dc + o + e, .64, 7.8, 14.0, 15.0, cell(o > 0 ? (e > 0 ? 1 : 0) : (e > 0 ? 3 : 2)));
      frame(K, f, side, dc + o, 1.22, 7.8, 14.1, 16.0); K.rod('stone', [f, 7.8, dc + o], [f, 14.8, dc + o], .09, .09, C.stone); }
    return { holes: [lancet(dc - 1.62, 1.22, 7.8, 14.1, 16.0), lancet(dc + 1.62, 1.22, 7.8, 14.1, 16.0), round(dc, 17.1, .72)], rose: [dc, 17.1, .72] };
  }
  for (let i = 0; i < 4; i++) light(K, u, side, dc - 2.03 + i * 1.353, .76, 7.6, 13.2, 14.6, cell(i));   // one broad traceried window
  frame(K, f, side, dc, 2.75, 7.6, 13.2, 17.4); for (let i = 1; i < 4; i++) K.rod('stone', [f, 7.6, dc - 2.7 + i * 1.35], [f, 14.4, dc - 2.7 + i * 1.35], .1, .1, C.stone);
  return { holes: [lancet(dc, 2.75, 7.6, 13.2, 17.4)], rose: [dc, 15.7, .85], under: true };
}
function candle(K, u, y, d, h = .7) { K.lathe('gold', u, d, [[.13, y], [.1, y + .06], [.035, y + .14], [.03, y + h * .7], [.07, y + h * .72]], C.gold, 6); K.lathe('plaster', u, d, [[.028, y + h * .72], [.026, y + h]], '#efe8d6', 5); K.lathe('flame', u, d, [[.03, y + h], [.04, y + h + .06], [.002, y + h + .15]], '#ffd27a', 5); K.flames.push([u, y + h + .07, d, 'candle']); }
function altar(K, side, dc, k, paint, col) {
  const u = a => M + side * a, box = (mat, a0, a1, y0, y1, d0, d1, c) => K.box(mat, Math.min(u(a0), u(a1)), Math.max(u(a0), u(a1)), y0, y1, d0, d1, c);
  box('marble', BACK - 2.7, BACK, 0, .18, dc - 2.9, dc + 2.9, C.stone); box('marble', BACK - 2.1, BACK, .18, .36, dc - 2.3, dc + 2.3, C.stonePale);
  box('marble', BACK - 1.45, BACK - .5, .36, 1.35, dc - 1.55, dc + 1.55, '#cfc3ae'); box('marble', BACK - 1.49, BACK - 1.45, .52, 1.2, dc - 1.3, dc + 1.3, col);
  box('plaster', BACK - 1.55, BACK - .45, 1.35, 1.43, dc - 1.7, dc + 1.7, '#f0ece0');
  for (const o of [-1.35, -.95, -.55, .55, .95, 1.35]) candle(K, u(BACK - .72), 1.43, dc + o, .62 + .2 * (1 - Math.abs(o) / 1.4));
  box('gold', BACK - .85, BACK - .5, 1.43, 2.15, dc - .32, dc + .32, C.gold); K.lathe('gold', u(BACK - .68), dc, [[.3, 2.15], [.2, 2.35], [.05, 2.5]], C.gold, 8);
  // the altarpiece in its aedicule: columns, entablature and pediment
  const x = u(BACK - .14), n = [-side, 0, 0], [a0, b0, a1, b1] = paint, d0 = dc - side * 1.55, d1 = dc + side * 1.55;
  K.quad('paint', [x, 2.25, d0], [x, 2.25, d1], [x, 6.75, d1], [x, 6.75, d0], '#ffffff', n, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
  for (const s of [-1, 1]) { const d = dc + s * 1.95; box('marble', BACK - .75, BACK - .05, 1.35, 2.2, d - .34, d + .34, '#b8a58e');
    K.lathe('marble', u(BACK - .4), d, [[.28, 2.2], [.2, 2.35], [.19, 4], [.17, 6.5], [.28, 6.95]], k % 2 ? '#b98274' : '#d8ccb6', 8);
    K.box('gold', u(BACK - .14) - .05, u(BACK - .14) + .05, 2.2, 6.8, dc + s * 1.55, dc + s * 1.55 + s * .14, C.gold); }
  box('marble', BACK - .85, BACK - .05, 6.95, 7.4, dc - 2.35, dc + 2.35, C.stonePale); box('gold', BACK - .2, BACK - .06, 6.78, 6.95, dc - 1.7, dc + 1.7, C.gold);
  const t = u(BACK - .45); K.tri('marble', [t, 7.4, dc - 1.7], [t, 7.4, dc + 1.7], [t, 8.35, dc], C.stonePale, n);
  K.rod('marble', [t, 7.4, dc - 1.8], [t, 8.45, dc], .12, .12, C.stone); K.rod('marble', [t, 8.45, dc], [t, 7.4, dc + 1.8], .12, .12, C.stone);
}
function lamp(K, u, d, top) {
  K.rod('plain', [u, top, d], [u, 6.1, d], .015, .015, C.iron, 4); for (const a of [0, 2.1, 4.2]) K.rod('gold', [u, 6.1, d], [u + Math.cos(a) * .3, 5.45, d + Math.sin(a) * .3], .012, .012, '#9a9488', 4);
  K.lathe('gold', u, d, [[.03, 4.95], [.18, 5.05], [.34, 5.3], [.36, 5.45], [.26, 5.5]], '#a49c8c', 8); K.lathe('flame', u, d, [[.07, 5.5], [.09, 5.6], [.01, 5.72]], '#ff9a5a', 6);
  K.flames.push([u, 5.6, d, 'lamp']);
}
// screen across the mouth of the chapel; open: the gate leaves are swung inwards
function screen(K, side, dc, type, open, wall) {
  const x = M + side * (LINE + .2), n = [-side, 0, 0], gate = 1.15;
  const grille = (name, d0, d1, y0, y1) => { K.quad(name, [x, y0, d0], [x, y0, d1], [x, y1, d1], [x, y1, d0], '#3a342e', n, [[d0, y0], [d1, y0], [d1, y1], [d0, y1]]); };
  const post = (d, h, c = C.stonePale, w = .24) => K.box('marble', x - .2, x + .2, 0, h, d - w, d + w, c);
  if (type === 0) {                                  // a marble screen of three bays with lattices, as before the eighth chapel
    for (const d of [dc - 3.55, dc - 1.4, dc + 1.4, dc + 3.55]) { post(d, 4.2); K.box('stone', x - .24, x + .24, .9, 3.6, d - .13, d + .13, C.stone); }
    for (const s of [-1, 1]) { const a = dc + s * 1.64, b = dc + s * 3.31, d0 = Math.min(a, b), d1 = Math.max(a, b); K.box('marble', x - .16, x + .16, 0, .9, d0, d1, C.stone); grille('lattice', d0, d1, .9, 4.0); }
    K.box('marble', x - .22, x + .22, 4.2, 4.75, dc - 3.8, dc + 3.8, C.stonePale); K.box('marble', x - .2, x + .2, 4.75, 5.1, dc - 3.75, dc + 3.75, '#a9a294'); K.box('marble', x - .34, x + .34, 5.1, 5.35, dc - 3.9, dc + 3.9, C.stonePale);
    for (const s of [-1, 1]) { K.lathe('stone', x, dc + s * 1.1, [[.4, 5.35], [.36, 5.8], [.22, 6.1], [.2, 6.3]], C.stone, 7, .7); K.ball('stone', x, 6.5, dc + s * .95, .3, C.stone, 6); }
    K.box('stone', x - .1, x + .1, 5.35, 6.7, dc - .5, dc + .5, C.stone);
  } else if (type === 1) {                           // marble balustrade with an iron railing on it
    for (const s of [-1, 1]) { const d0 = dc + (s < 0 ? -3.6 : gate + .2), d1 = dc + (s < 0 ? -gate - .2 : 3.6);
      K.box('marble', x - .2, x + .2, 0, .25, d0, d1, C.stone); for (let d = d0 + .22; d < d1 - .1; d += .34) K.lathe('marble', x, d, [[.07, .25], [.1, .42], [.05, .62], [.07, 1.05]], '#d9cdbd', 6); K.box('marble', x - .22, x + .22, 1.05, 1.22, d0, d1, '#cf9f92'); grille('bars', d0, d1, 1.22, 3.3); }
    for (const d of [dc - 3.6, dc - gate - .1, dc + gate + .1, dc + 3.6]) { post(d, 1.5, C.stonePale, .18); K.ball('marble', x, 1.66, d, .17, C.stonePale, 7); }
  } else {                                           // tall railing with gilded points
    for (const s of [-1, 1]) { const d0 = dc + (s < 0 ? -3.65 : gate), d1 = dc + (s < 0 ? -gate : 3.65); K.box('marble', x - .2, x + .2, 0, .4, d0, d1, C.stone); grille('bars', d0, d1, .4, 3.7);
      for (const y of [1.2, 3.55]) K.box('plain', x - .04, x + .04, y, y + .07, d0, d1, C.iron); for (let d = d0 + .2; d < d1; d += .4) K.lathe('gold', x, d, [[.035, 3.7], [.06, 3.8], [.002, 3.98]], C.gold, 5); }
    for (const d of [dc - gate, dc + gate]) { post(d, 4.0, '#3a342e', .07); K.ball('gold', x, 4.14, d, .13, C.gold, 7); }
  }
  const top = type === 0 ? 4.0 : type === 1 ? 3.3 : 3.7;
  for (const s of [-1, 1]) {                         // the two leaves of the gate
    const hinge = [x, dc + s * gate], end = open ? [x + side * gate * .96, dc + s * (gate - .16)] : [x, dc];
    K.quad('bars', [hinge[0], .12, hinge[1]], [end[0], .12, end[1]], [end[0], top, end[1]], [hinge[0], top, hinge[1]], '#3a342e', open ? [0, 0, -s] : n, [[0, .12], [gate, .12], [gate, top], [0, top]]);
    for (const y of [.12, 1.3, top - .1]) K.rod('plain', [hinge[0], y, hinge[1]], [end[0], y, end[1]], .035, .035, C.iron, 4);
    if (open) wall(hinge, end);
  }
  if (open) { wall([x, dc - 3.8], [x, dc - gate]); wall([x, dc + gate], [x, dc + 3.8]); } else wall([x, dc - 3.8], [x, dc + 3.8]);
}
export function chapels(K, glass, paint, wall) {
  for (const side of [-1, 1]) {
    for (let k = 0; k < COUNT; k++) {
      const d0 = D0 + CHAPEL * k, dc = d0 + CHAPEL / 2, bay = Math.floor(k / 2), bc = pierD(bay) + BAY / 2, type = k % 3 === 0 ? 0 : (k + (side > 0)) % 3 === 1 ? 1 : 2;
      const bolognini = side < 0 && k === 3, frescoed = bolognini || (side > 0 && k === 8) || (side < 0 && k === 7) || (side > 0 && k === 2);
      const vy = d => spring + rise * prof((d - dc) / (CHAPEL / 2 - .5));
      // the wall between aisle and chapel, with its pointed mouth and, above, half of the bay's oculus
      const low = d => H.chapel + arch(d - dc, HALF, H.chapelTop - H.chapel), top = d => H.spring + H.aisleRise * prof((d - bc) / (BAY / 2));
      for (const [a, b, lo] of [[d0, dc - HALF, null], [dc - HALF, dc + HALF, low], [dc + HALF, d0 + CHAPEL, null]]) {
        K.band('plaster', (d, y) => [M + side * LINE, y, d], a, b, lo || (() => 0), top, C.plaster, [-side, 0, 0], k < 12 ? [round(bc, 22.4, 2.2)] : []);
        K.band('plaster', (d, y) => [M + side * (LINE + .9), y, d], Math.max(a, d0 + .5), Math.min(b, d0 + CHAPEL - .5), lo || (() => 0), d => Math.max(vy(d), (lo || (() => 0))(d)), C.plaster, [side, 0, 0], []);
      }
      const mouth = x => Array.from({ length: 25 }, (_, i) => { const d = dc - HALF + HALF * 2 * i / 24; return [x, H.chapel + arch(d - dc, HALF, H.chapelTop - H.chapel), d]; });
      K.surf('brick', 24, 1, (s, t) => { const p = mouth(0)[Math.round(s * 24)]; return [M + side * (LINE + .9 * t), p[1], p[2]]; }, C.brickDeep, s => norm([0, -1, (.5 - s) * 2]));
      K.rib('brick', mouth(M + side * (LINE - .02)), .5, .2, C.brick, [-side, 0, 0]);
      for (const s of [-1, 1]) K.box('brick', M + side * LINE - .18, M + side * LINE + .18, 0, H.chapel, dc + s * HALF - .2, dc + s * HALF + .2, C.brick);
      // the two side walls
      const um = M + side * (LINE + BACK) / 2, hw = (BACK - LINE) / 2, vu = u => spring + rise * prof((u - um) / hw);
      for (const [d, n] of [[d0 + .5, 1], [d0 + CHAPEL - .5, -1]]) {
        K.band('plaster', (u, y) => [u, y, d], Math.min(M + side * (LINE + .9), M + side * BACK), Math.max(M + side * (LINE + .9), M + side * BACK), () => 0, vu, C.plaster, [0, 0, n], []);
        K.box('stone', um - hw + .9, um + hw - .1, 8.4, 8.75, Math.min(d, d + n * .18), Math.max(d, d + n * .18), C.stone);
        if (frescoed) { const [a0, b0, a1, b1] = paint.wall[(k + (n > 0 ? 0 : 1)) % 4]; K.rect('paint', [um - 3.6, 1.6, d + n * .03], [7.2, 0, 0], [0, 10.6, 0], '#ffffff', [0, 0, n], 2.5, [a0, b0, a1, b1]); }
        else if (n > 0) {                             // a framed canvas or a funeral monument on one wall
          if (k % 2) { const [a0, b0, a1, b1] = paint.alt[(k * 5 + side + 9) % 16]; K.rect('paint', [um - 1.4, 2.6, d + .06], [2.8, 0, 0], [0, 4.2, 0], '#ffffff', [0, 0, 1], 3, [a0, b0, a1, b1]); for (const y of [2.45, 6.8]) K.box('gold', um - 1.55, um + 1.55, y, y + .15, d, d + .12, C.gold); for (const x of [-1.55, 1.4]) K.box('gold', um + x, um + x + .15, 2.45, 6.95, d, d + .12, C.gold); }
          else { K.box('marble', um - 1.7, um + 1.7, 1.2, 1.7, d, d + .5, C.stonePale); K.box('marble', um - 1.3, um + 1.3, 1.7, 4.4, d, d + .22, '#a99c8a'); K.box('marble', um - 1.6, um + 1.6, 4.4, 4.9, d, d + .45, C.stonePale); K.box('marble', um - .9, um + .9, 2.0, 2.7, d + .2, d + .75, '#8d6a5c'); figure(K, um, 2.7, d + .5, 1.5, C.stonePale, 'marble'); } }
      }
      vault(K, Math.min(M + side * (LINE + .9), M + side * BACK), Math.max(M + side * (LINE + .9), M + side * BACK), d0 + .5, d0 + CHAPEL - .5, spring, rise, { ribW: .24, bands: false, walls: true, seg: 7, rings: 5 });
      // the back wall with its window
      const w = window_(K, side, dc, k + (side > 0 ? 1 : 0), glass, k);
      K.band('plaster', (d, y) => [M + side * BACK, y, d], d0 + .5, d0 + CHAPEL - .5, () => 0, vy, bolognini ? '#c9ab78' : C.plaster, [-side, 0, 0], w.holes);
      oculus(K, M + side * (BACK - (w.under ? .02 : -.02)), w.rose[1], w.rose[0], w.rose[2], -side, glass.rose[(k + (side > 0 ? 2 : 0)) % 4], .06);
      if (frescoed) for (const s of [-1, 1]) { const [a0, b0, a1, b1] = paint.wall[(k + 2 + (s > 0 ? 0 : 1)) % 4]; K.rect('paint', [M + side * (BACK - .03), 7.4, dc + s * 3.0 - .55], [0, 0, 1.1], [0, 6.6, 0], '#ffffff', [-side, 0, 0], 2.5, [a0, b0, a1, b1]); }
      altar(K, side, dc, k, paint.alt[(k + (side > 0 ? 11 : 0)) % 16], FRONTALS[(k + (side > 0)) % 5]);
      lamp(K, M + side * (LINE + 4.2), dc, vy(dc) - .8);
      screen(K, side, dc, type, (k * 3 + (side > 0)) % 4 !== 1, wall);
      oculusTrim(K, side, dc);
    }
    // round windows of the aisle, one to a bay
    for (let b = 0; b < 6; b++) oculus(K, M + side * (LINE + .05), 22.4, pierD(b) + BAY / 2, 2.2, -side, glass.rose[b % 4], .4);
    // half piers where bays meet, slighter ones between the two chapels of a bay
    for (let b = 0; b <= 6; b++) pilaster(K, M + side * (LINE - .1), pierD(b) + (b === 0 ? .15 : 0), H.cap, true);
    for (let b = 0; b < 6; b++) pilaster(K, M + side * (LINE - .05), pierD(b) + BAY / 2, 9.4, false);
    // beyond the last chapel: sacristy wall with its door, under the last half bay
    const s0 = D0 + CHAPEL * COUNT, s1 = pierD(6), bc = pierD(5) + BAY / 2;
    K.band('plaster', (d, y) => [M + side * LINE, y, d], s0, s1, () => 0, d => H.spring + H.aisleRise * prof((d - bc) / (BAY / 2)), C.plaster, [-side, 0, 0], [round(bc, 22.4, 2.2)]);
    K.box('wood', M + side * LINE - .1, M + side * LINE + .1, 0, 4.4, s0 + 3.2, s0 + 6, '#3a2a1e'); K.box('marble', M + side * LINE - .3, M + side * LINE + .3, 4.4, 5.1, s0 + 2.8, s0 + 6.4, C.stonePale);
    for (const e of [3.0, 6.2]) K.box('marble', M + side * LINE - .28, M + side * LINE + .28, 0, 4.4, s0 + e - .22, s0 + e + .22, C.stonePale);
    wall([M + side * (LINE - .1), s0], [M + side * (LINE - .1), s1]);
    // collisions of the partitions, back walls and altars
    for (let k = 0; k <= COUNT; k++) wall([M + side * (LINE + .2), D0 + CHAPEL * k], [M + side * BACK, D0 + CHAPEL * k]);
    for (let k = 0; k < COUNT; k++) { const dc = D0 + CHAPEL * k + CHAPEL / 2, a = M + side * (BACK - 2.1), b = M + side * BACK; wall([a, dc - 2.3], [a, dc + 2.3]); wall([a, dc - 2.3], [b, dc - 2.3]); wall([a, dc + 2.3], [b, dc + 2.3]); }
    wall([M + side * BACK, D0], [M + side * BACK, D0 + CHAPEL * COUNT]);
  }
}
// the red springers in the corners of each chapel mouth
function oculusTrim(K, side, dc) {
  for (const s of [-1, 1]) K.lathe('stone', M + side * (LINE + 1.0), dc + s * 3.95, [[.06, 10.9], [.2, 11.3], [.34, 11.9], [.3, 12.2]], C.stone, 6);
}
