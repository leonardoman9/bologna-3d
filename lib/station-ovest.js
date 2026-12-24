// Piazzale Ovest of Bologna Centrale, after photographs of the square and of the hall: a low hall of five arched doors under
// an iron shelter, departure boards in their fanlights, a coffered ceiling and lanterns inside; behind it the covered
// forecourt with cast iron columns and a glazed lantern on the roof, on the way to the western platforms.
import { STONE, PLASTER, GLASS, METAL, CONCRETE, col } from './places-kit.js';
import { OVEST as O, GALLERY as G } from './station-plan.js';
import { OVEST_STAIR } from './binari-plan.js';
import { face, surround, YELLOW, TRIM, STONEC, IRON } from './station-model.js';

const CREAM = '#e6dcc6', DARK = '#6f5b46';
const door = (u, w = 2.4, h = 5) => ({ u, y: 0, w, h, t: 'r', open: true });
// the four walls seen from outside (skin) and from the hall (lining): [u0, d0, u1, d1, holes]
const sides = () => {
  const L = O.d1 - O.d0, W = O.u1 - O.u0, five = O.doors.map(d => door(d - O.d0));
  const west = [1, 2, 3].map(i => door(3.8 * (i + .5), 2.6));
  return {
    east: [O.u1, O.d0, O.u1, O.d1, five], west: [O.u0, O.d1, O.u0, O.d0, west],
    northOut: [-51.6, O.d1, O.u0, O.d1, [door(-51.6 - O.side)]],
    north: [O.u0, O.d1, O.u1, O.d1, [door(O.side - O.u0), ...O.bar.map(u => door(u - O.u0, 2.3, 4.3))]],
    south: [O.u1, O.d0, O.u0, O.d0, []], L, W,
  };
};
function canopy(K, L, n, y = 4.6) {
  K.shed(.15, L - .15, 0, 3.1, y, y + .45, '#3b4044', METAL);
  K.box(.15, L - .15, y - .28, y + .02, 3.0, 3.14, METAL, IRON, { bottom: true, back: true });
  K.quad([.15, y + .43, 0], [.15, y - .02, 3.08], [L - .15, y - .02, 3.08], [L - .15, y + .43, 0], METAL, '#2f3336');
  for (let i = 0; i <= n; i++) { const u = Math.max(.25, Math.min(L - .25, L * i / n));
    K.rod([u, y + .05, 0], [u, y - .05, 3.05], .06, .05, METAL, IRON, 5); K.rod([u, y - 1.5, .04], [u, y + .1, .04], .05, .05, METAL, IRON, 5);
    let prev = [u, y - 1.4, .06]; for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2, p = [u, y - 1.4 + Math.sin(a) * 1.33, .06 + (1 - Math.cos(a)) * 2.4]; K.rod(prev, p, .045, .045, METAL, IRON, 4); prev = p; } }
}
const globe = (K, u, y, w) => { K.rod([u, y + .2, 0], [u, y, w], .03, .03, METAL, IRON, 4); K.ball(u, y, w, .2, GLASS, '#fdf6dc', 8); };
const inside = (u, d) => [Math.min(O.u1 - .45, Math.max(O.u0 + .45, u)), Math.min(O.d1 - .45, Math.max(O.d0 + .45, d))];

export function* ovestOutside(K) {
  const S = sides(), h = O.h;
  for (const [key, pitch] of [['east', 3.8], ['west', 3.8], ['northOut', 0]]) {
    const [u0, d0, u1, d1, lows] = S[key], L = face(K, u0, d0, u1, d1), tops = [];
    for (let u = pitch / 2 || 1.6; u < L - 1; u += pitch || 3.2) tops.push({ u, y: 6.15, w: 1.25, h: .9, t: 'q', fill: GLASS, d: .22, f: [.12, .06, TRIM, PLASTER] });
    K.wall(0, L, -.9, h - .9, 0, { k: STONE, c: '#d8c393', holes: [...lows, ...tops], thick: .4, back: [STONE, STONEC] });
    K.wall(0, L, h - .9, h, 0, { k: PLASTER, c: CREAM });
    for (const q of lows) surround(K, q.u, q.w, q.h, true);
    K.mould(0, L, 5.5, 5.75, .1, TRIM); K.box(-.05, L + .05, h - .2, h + .06, -.1, .35, PLASTER, TRIM, { bottom: true });
    if (key === 'east') {
      canopy(K, L, 5, 5.05);
      for (const u of [3.8, 11.4, 15.2]) globe(K, u, 3.7, .45);
      // the leaves of the doors, folded back against the jambs
      for (const q of lows) for (const s of [-1, 1]) K.box(q.u + s * 1.2 - .03, q.u + s * 1.2 + .03, 0, 3.4, .02, .7, METAL, IRON, { back: true });
    }
    K.world(); yield;
  }
  face(K, O.u0, O.d0, O.u1, O.d0);
  const W = S.W, D = S.L;
  K.quad([0, h - .05, 0], [W, h - .05, 0], [W, h - .05, -D], [0, h - .05, -D], CONCRETE, '#9a8f82');
  K.world(); yield;
}

export function* ovestInside(K) {
  const S = sides(), H = 7.6;
  for (const key of ['east', 'west', 'north', 'south']) {
    let [u0, d0, u1, d1, lows] = S[key];
    const len = Math.abs(u1 - u0) + Math.abs(d1 - d0), pts = [inside(u0, d0), inside(u1, d1)], L = face(K, ...pts[0], ...pts[1]), cut = (len - L) / 2;
    // the lining is shorter than the wall by its thickness at both ends; east and west are seen from the other side here
    const flip = key === 'east' || key === 'west', holes = lows.map(q => ({ ...q, u: (flip ? len - q.u : q.u) - cut }));
    const tops = []; for (let u = 1.9 - (key === 'east' || key === 'west' ? cut : 0); u < L - 1; u += 3.8) if (u > 1) tops.push({ u, y: 6.1, w: 1.3, h: .95, t: 'q', fill: GLASS, d: .15, f: [.1, .05, TRIM, PLASTER] });
    K.wall(0, L, 0, H, 0, { k: PLASTER, c: CREAM, holes: [...holes, ...tops], thick: .05 });
    for (const q of holes) K.ring({ u: q.u, y: 0, w: q.w, h: q.h, t: 'r' }, .16, .08, TRIM, PLASTER, 0, true);
    for (let i = 0; i <= Math.round(L / 3.8); i++) { const u = Math.max(.2, Math.min(L - .2, i * 3.8 + (flip ? 3.8 - cut : 0))); if (holes.some(q => Math.abs(q.u - u) < q.w / 2 + .3)) continue; K.box(u - .2, u + .2, 0, H - .5, 0, .14, PLASTER, '#efe7d4'); K.box(u - .28, u + .28, H - .8, H - .5, 0, .2, PLASTER, TRIM, { bottom: true }); }
    K.box(0, L, 5.5, 5.75, 0, .2, PLASTER, TRIM, { bottom: true }); K.box(0, L, H - .4, H, 0, .35, PLASTER, TRIM, { bottom: true });
    if (key === 'south') for (let u = 4; u < L - 3; u += 7.6) {             // shop fronts
      K.box(u - 1.6, u + 1.6, 0, 3.3, .02, .14, METAL, '#1d1b1a'); K.quad([u - 1.35, .25, .15], [u + 1.35, .25, .15], [u + 1.35, 2.6, .15], [u - 1.35, 2.6, .15], GLASS, '#8a6a48'); for (const x of [-.45, .45]) K.box(u + x - .03, u + x + .03, .25, 2.6, .15, .18, METAL, IRON); }
    K.world(); yield;
  }
  // coffered ceiling
  face(K, O.u0, O.d0, O.u1, O.d0);
  const W = S.W, D = S.L;
  K.quad([0, H, -D], [W, H, -D], [W, H, 0], [0, H, 0], PLASTER, '#e9e0cb');
  for (let u = 0; u <= W + .1; u += W / 6) K.box(Math.max(0, u - .22), Math.min(W, u + .22), H - .42, H, -D, 0, PLASTER, '#d8ccb0', { bottom: true, back: true });
  for (let v = 0; v <= D + .1; v += D / 4) K.box(0, W, H - .36, H, -Math.min(D, v + .2), -Math.max(0, v - .2), PLASTER, '#d8ccb0', { bottom: true, back: true });
  // three bronze lanterns on their chains
  for (const u of [W * .2, W * .5, W * .8]) { const w = -D / 2; K.rod([u, H, w], [u, H - 1.1, w], .025, .025, METAL, '#5a4526', 4); K.box(u - .45, u + .45, H - 1.25, H - 1.1, w - .45, w + .45, METAL, '#7a5c2e', { bottom: true, back: true }); K.ball(u, H - 1.45, w, .34, GLASS, '#ffedc0', 10); K.box(u - .2, u + .2, H - 1.85, H - 1.75, w - .2, w + .2, METAL, '#7a5c2e', { bottom: true, back: true }); }
  // the marble floor: pale slabs, dark bands
  const floor = (a, b, c, e, color, y) => K.quad([a, y, -e], [a, y, -c], [b, y, -c], [b, y, -e], PLASTER, color);
  floor(0, W, 0, D, '#d9d2c4', .012);
  for (let u = 2.4; u < W - 1; u += 3.6) floor(u, u + .24, .5, D - .5, DARK, .018);
  for (let v = 2.6; v < D - 1; v += 3.6) floor(.5, W - .5, v, v + .24, DARK, .019);
  // the black iron railing round the stair to the underpass (its hole is opened by the underground layer)
  { const S = OVEST_STAIR, a = S.a0 - O.u0, b = S.a1 - O.u0, v0 = S.b0 - O.d0, v1 = S.b1 - O.d0;
    const rail = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / .45);
      for (let i = 0; i <= n; i++) { const x = p[0] + (q[0] - p[0]) * i / n, v = p[1] + (q[1] - p[1]) * i / n; K.rod([x, 0, -v], [x, 1.02, -v], .025, .025, METAL, IRON, 5); }
      K.rod([p[0], 1.04, -p[1]], [q[0], 1.04, -q[1]], .05, .05, METAL, IRON, 6); K.rod([p[0], .14, -p[1]], [q[0], .14, -q[1]], .03, .03, METAL, IRON, 4); };
    rail([a, v0], [b, v0]); rail([a, v1], [b, v1]); rail([a, v0], [a, v1]); }
  K.world(); yield;
}

// the covered forecourt: columns in two rows, lean-to roofs either side and the lantern over the middle. Cut every few
// metres so that it follows the ground
export function* gallery(K) {
  const { u0, u1, d0, d1, lantern: [a, b] } = G, eave = 4.7, top = 7.2;
  K.world();
  for (let u = u0; u < u1 - .1; u += 6.08) {
    const e = Math.min(u1, u + 6.08); face(K, u, d0, e, d0); const L = e - u, A = a - d0, B = b - d0, D = d1 - d0;
    const roof = (v0, v1, y0, y1, c) => { K.quad([0, y0, -v0], [L, y0, -v0], [L, y1, -v1], [0, y1, -v1], METAL, c); K.quad([0, y1 - .02, -v1], [L, y1 - .02, -v1], [L, y0 - .02, -v0], [0, y0 - .02, -v0], PLASTER, '#8d8376'); };
    roof(.1, A, eave + .5, eave, '#4a4f53'); roof(B, D - .1, eave, eave + .5, '#4a4f53');
    for (const v of [A, B]) {
      K.rod([.2, -.5, -v], [.2, eave, -v], .11, .09, METAL, IRON, 8); K.box(0, .4, 0, .45, -v - .2, -v + .2, METAL, IRON, { back: true });
      K.box(0, L, eave - .12, eave + .1, -v - .07, -v + .07, METAL, IRON, { back: true, bottom: true }); K.box(0, L, top - .15, top + .05, -v - .07, -v + .07, METAL, IRON, { back: true, bottom: true });
      for (let i = 0; i < 4; i++) { const x = L * i / 4; K.rod([x, eave, -v], [x, top, -v], .035, .035, METAL, IRON, 4); K.rod([x, eave + 1.05, -v], [x + L / 4, eave + 1.05, -v], .025, .025, METAL, IRON, 4); }
      K.rod([.2, eave - 1.1, -v], [1.5, eave - .1, -v], .04, .04, METAL, IRON, 4); K.rod([L - .2, eave - .1, -v], [Math.max(.3, L - 1.5), eave - .1, -v], .03, .03, METAL, IRON, 4);
    }
    K.rod([.2, eave, -A], [.2, eave + .5, -.1], .05, .05, METAL, IRON, 4); K.rod([.2, eave, -B], [.2, eave + .5, -D + .1], .05, .05, METAL, IRON, 4);
    // the ridge of the lantern: glazing bars under a pale glass
    const mid = (A + B) / 2;
    for (const [v0, v1, y0, y1] of [[A, mid, top, top + 1.2], [mid, B, top + 1.2, top]]) {
      K.quad([0, y1 - .02, -v1], [L, y1 - .02, -v1], [L, y0 - .02, -v0], [0, y0 - .02, -v0], GLASS, '#b9d3c8');
      K.quad([0, y0, -v0], [L, y0, -v0], [L, y1, -v1], [0, y1, -v1], METAL, '#5a6a66');
      for (let x = 0; x <= L; x += 1.2) K.rod([x, y0 - .05, -v0], [x, y1 - .05, -v1], .03, .03, METAL, IRON, 4);
    }
    globe(K, L / 2, 3.6, -.45);
    K.world(); yield;
  }
  // the ice cream stall under the lantern, and two long planters
  face(K, -76, -28.2, -72.6, -28.2);
  K.box(0, 3.4, -.3, 1.05, -2.6, 0, PLASTER, '#f1ece0', { back: true }); K.box(-.05, 3.45, 1.05, 1.12, -2.65, .05, METAL, '#8b9096', { back: true, bottom: true });
  for (const x of [.08, 3.32]) for (const w of [-.08, -2.52]) K.rod([x, 1.1, w], [x, 2.7, w], .04, .04, METAL, '#c9c6bd', 6);
  K.box(-.15, 3.55, 2.7, 3.15, -2.75, .15, PLASTER, '#c8102e', { back: true, bottom: true }); K.ball(1.7, 3.15, -1.3, .7, PLASTER, '#c8102e', 10);
  K.world(); yield;
  for (const u of [-93, -83]) { face(K, u, -26.2, u + 3.2, -26.2); K.box(0, 3.2, -.3, .55, -.9, 0, CONCRETE, '#cfc7b6', { back: true }); for (let i = 0; i < 9; i++) K.ball(.25 + i * .34, .72 + (i % 2) * .08, -.45, .27, PLASTER, '#4d7d40', 6); K.world(); yield; }
}
