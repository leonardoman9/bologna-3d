// Piazzale Est of Bologna Centrale, after a photograph of the entrance on via Iacopo Barozzi (Wikimedia Commons,
// "Staz Bologna Cle piazz Est ingresso") and OpenStreetMap (ways 149900345 and 1390948305): a single storey in dark
// brick under a flat concrete roof, barred windows, a glazed entrance, a brick chimney; behind it the old water tower.
import { BRICK, PLASTER, GLASS, METAL, CONCRETE, TILES } from './places-kit.js';
import { face, IRON } from './station-model.js';

export const EST = { u0: 255.5, u1: 288, d0: -21, d1: -5, h: 4.6, front: [279.5, 4], back: [[266, 3], [279.5, 3]] };
export const TOWER = { u: 260, d: 5.7, r: 3.3 };
// The ground climbs more than two metres from the platforms to via Barozzi: the hall is at street level and a broad flight
// (the 14 steps of OSM way 448004033) goes down from its back doors to the platforms
export const STEPS = { u0: 264, u1: 283, d0: -5, d1: .8, n: 14 };
export const estLevel = (H, at) => { let y = -1e9; for (let u = EST.u0; u <= EST.u1 + .01; u += (EST.u1 - EST.u0) / 16) for (let d = EST.d0; d <= EST.d1 + .01; d += 2) y = Math.max(y, H(...at(u, d))); return y; };
const RED = '#7a4436', DEEP = '#633629', CONC = '#b9b4a8', INNER = '#e4ded0';
const door = (u, w) => ({ u, y: 0, w, h: 3.2, t: 'q', open: true, d: .3 });
const pane = (u, w, y = .9, h = 2.3) => ({ u, y, w, h, t: 'q', fill: GLASS, d: .18, f: [.09, .03, '#d8d4c8', PLASTER] });
function sides() {
  const L = EST.u1 - EST.u0, D = EST.d1 - EST.d0, f = EST.front[0] - EST.u0;
  return [
    // [u0, d0, u1, d1, openings, barred]
    [EST.u0, EST.d0, EST.u1, EST.d0, [pane(3.2, 2.6), pane(7.4, 2.6), pane(11.8, 1.6, .4, 2.8), pane(16.2, 2.6), pane(f - 3.3, 2.2, .1, 3.1), door(f, EST.front[1]), pane(f + 3.3, 2.2, .1, 3.1)], 4],
    [EST.u1, EST.d0, EST.u1, EST.d1, [pane(3.5, 2), pane(8, 2), pane(12.5, 2)], 0],
    [EST.u1, EST.d1, EST.u0, EST.d1, [...EST.back.map(([u, w]) => door(EST.u1 - u, w)), pane(3.6, 2), pane(15.5, 2.6), pane(19, 2.6), pane(28.5, 2)], 0],
    [EST.u0, EST.d1, EST.u0, EST.d0, [pane(4, 2), pane(D - 4, 2)], 0],
  ];
}
export function* estOutside(K, drop) {       // drop: how far the platforms lie below the floor of the hall
  const h = EST.h;
  for (const [u0, d0, u1, d1, holes, barred] of sides()) {
    const L = face(K, u0, d0, u1, d1);
    K.wall(0, L, -drop - .9, h - .5, 0, { k: BRICK, c: RED, holes, thick: .35, back: [PLASTER, INNER] });
    for (const q of holes.slice(0, barred)) for (let x = q.u - q.w / 2 + .25; x < q.u + q.w / 2; x += .3) K.rod([x, q.y, .06], [x, q.y + q.h, .06], .02, .02, METAL, IRON, 4);
    for (const q of holes.filter(q => q.open)) for (const s of [-1, 1]) K.box(q.u + s * q.w / 2 - .06, q.u + s * q.w / 2 + .06, 0, q.h, -.1, .06, METAL, '#8d9196', { back: true });
    // the flat roof sails out over the walls
    K.box(-.7, L + .7, h - .5, h, -.2, .8, CONCRETE, CONC, { bottom: true, back: true });
    K.world(); yield;
  }
  // the flight down to the platforms, with a parapet on either side
  { const S = STEPS, run = S.d1 - S.d0, W = S.u1 - S.u0; face(K, S.u0, S.d0, S.u1, S.d0);
    for (let i = 0; i < S.n; i++) { const a = run * i / S.n, b = run * (i + 1) / S.n, y = -drop * (i + 1) / S.n, top = -drop * i / S.n;
      K.quad([0, y, -a], [W, y, -a], [W, y, -b], [0, y, -b], CONCRETE, i % 2 ? '#bdb8ac' : '#b2ada1'); K.quad([0, y, -a], [W, y, -a], [W, top, -a], [0, top, -a], CONCRETE, '#87827a'); }
    for (const u of [0, W - .25]) { const x0 = u, x1 = u + .25, y1 = 1, y0 = -drop + 1;
      for (const x of [x0, x1]) { K.quad([x, -drop - .9, -run], [x, -drop - .9, 0], [x, y1, 0], [x, y0, -run], BRICK, RED); K.quad([x, -drop - .9, 0], [x, -drop - .9, -run], [x, y0, -run], [x, y1, 0], BRICK, RED); }
      K.quad([x0, y1, 0], [x1, y1, 0], [x1, y0, -run], [x0, y0, -run], CONCRETE, CONC); } }
  K.world(); yield;
  face(K, EST.u0, EST.d0, EST.u1, EST.d0);
  const W = EST.u1 - EST.u0, D = EST.d1 - EST.d0;
  K.quad([0, h - .02, 0], [W, h - .02, 0], [W, h - .02, -D], [0, h - .02, -D], CONCRETE, '#8f8a80');
  K.box(26.2, 27, h, h + 3.4, -4.4, -3.6, BRICK, '#9a4a34', { back: true }); K.box(26.1, 27.1, h + 3.4, h + 3.65, -4.5, -3.5, CONCRETE, '#4a3a32', { back: true, bottom: true });
  K.world(); yield;
}
export function* estInside(K) {
  const W = EST.u1 - EST.u0, D = EST.d1 - EST.d0;
  face(K, EST.u0, EST.d0, EST.u1, EST.d0);
  for (let u = 0; u < W - .01; u += 2.5) { const e = Math.min(W, u + 2.5); for (let w = 0; w < D - .01; w += 2) { const f = Math.min(D, w + 2);
    K.quad([u, .015, -w], [e, .015, -w], [e, .015, -f], [u, .015, -f], TILES, (Math.floor(u / 2.5) + Math.floor(w / 2)) % 2 ? '#b9b3a6' : '#a8a196'); } }
  K.quad([0, 3.85, -D], [W, 3.85, -D], [W, 3.85, 0], [0, 3.85, 0], PLASTER, '#efece4');
  for (let u = 3; u < W - 2; u += 5) for (const w of [-4, -11.5]) K.quad([u - .7, 3.84, w - .12], [u + .7, 3.84, w - .12], [u + .7, 3.84, w + .12], [u - .7, 3.84, w + .12], PLASTER, '#fff6dc');
  // the ticket counter across the west end, with its glass
  K.box(2.4, 3.2, 0, 1.08, -12.5, -3.5, BRICK, DEEP, { back: true }); K.box(2.3, 3.35, 1.08, 1.16, -12.6, -3.4, CONCRETE, '#d8d2c4', { back: true });
  K.box(2.78, 2.84, 1.16, 2.4, -12.5, -3.5, GLASS, '#cfe0e2', { back: true });
  for (const w of [-3.5, -6.5, -9.5, -12.5]) K.box(2.74, 2.88, 1.16, 2.5, w - .04, w + .04, METAL, IRON, { back: true });
  K.world(); yield;
}
export function* waterTower(K) {
  face(K, TOWER.u, TOWER.d, TOWER.u + 1, TOWER.d);
  const tube = (y0, y1, r0, r1, c) => K.rod([0, y0, 0], [0, y1, 0], r0, r1, CONCRETE, c, 24);
  tube(-.8, 10.2, TOWER.r, TOWER.r - .25, '#c3bda6');
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, x = Math.cos(a) * (TOWER.r - .2), w = Math.sin(a) * (TOWER.r - .2); K.box(x - .35, x + .35, 8.2, 9.3, w - .35, w + .35, GLASS, '#4a5660', { back: true, bottom: true }); }
  tube(10.2, 10.6, 3.6, 3.6, '#9d988a'); tube(10.6, 12, 3.3, 5.2, '#aaa595'); tube(12, 17.2, 5.2, 5.2, '#b3ae9e'); tube(17.2, 17.7, 5.5, 5.5, '#99948a'); tube(17.7, 18.3, 5.5, .15, '#8d887e');
  K.rod([0, 18.2, 0], [0, 23, 0], .06, .03, METAL, IRON, 4);
  K.world(); yield;
}
