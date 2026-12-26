// The platforms in the open: decks, canopies on their row of columns, signs, departure boards, benches and the heads of
// the stairs that lead down. Heights are over the ground, which the terrain lifts.
import { Bake } from './binari-kit.js';
import { bench } from './binari-under.js';
import * as P from './binari-plan.js';
const { ISLANDS, WEST, EAST, FIRST, STAIRS, footprint, span } = P;
// The platforms stand well over the rails, like the real ones: one walks on to them by the ramps at their ends
export const TOP = P.LEVEL.top, RAMP = 2.6;
// platform 1 is the station's own floor, and only its edge along the track is raised, up a ramp from the building
export const FIRST_EDGE = { d0: 24.4, flat: 25.9, d1: 27, u0: -230, u1: 200 };

export const PLATFORMS = [...ISLANDS, ...WEST, ...EAST];
const wells = STAIRS.filter(S => S.surf && !S.street && !S.indoor);
const inWell = (u, d, m = 0) => wells.some(S => { const f = footprint(S); return u > f[0] - m && u < f[1] + m && d > f[2] - m && d < f[3] + m; });
export const BENCHES = [], BOARDS = [], LAMPS = [];
// no column or bench where a lift comes up (lib/station-lifts.js)
const atLift = (u, d) => P.LIFTS.some(L => Math.abs(u - L.u) < 2.8 && Math.abs(d - L.d) < .5);
for (const p of PLATFORMS) {
  if (p.w > 6) for (let u = p.u0 + 16; u < p.u1 - 12; u += 24) if (!inWell(u - 2, p.c, 2.5) && !inWell(u + 2, p.c, 2.5) && !atLift(u, p.c)) BENCHES.push({ u, d: p.c, y: TOP, both: true });
  for (let u = p.u0 + 40; u < p.u1 - 20; u += 90) BOARDS.push({ u, p });
}
for (const S of wells) if (S.platform && S.platform !== FIRST && S.corridor < 2) { const u = S.a1 + Math.sign(S.a1 - S.a0) * 4;
  for (let i = BOARDS.length - 1; i >= 0; i--) if (BOARDS[i].p === S.platform && Math.abs(BOARDS[i].u - u) < 25) BOARDS.splice(i, 1);      // one board, not two hung one behind the other
  BOARDS.push({ u, p: S.platform }); }

// what the walker meets up here
export function solids(geo, at) {
  const wall = (u0, d0, u1, d1) => geo.addWall(at(u0, d0), at(u1, d1));
  for (const S of STAIRS.filter(S => S.surf && !S.indoor)) {
    const [u0, u1, d0, d1] = footprint(S), up = S.a1 > S.a0;
    if (S.axis === 'u') { wall(u0, d0, u1, d0); wall(u0, d1, u1, d1); wall(up ? u0 : u1, d0, up ? u0 : u1, d1); }
    else { wall(u0, d0, u0, d1); wall(u1, d0, u1, d1); wall(u0, up ? d0 : d1, u1, up ? d0 : d1); }
  }
  for (const p of PLATFORMS) for (let u = p.u0 + 6; u < p.u1 - 4; u += 12) if (!inWell(u, p.c, 1) && !atLift(u, p.c)) geo.addPost(...at(u, p.c), .2);
  // the entrance on via de' Carracci: glass walls, broken only by the doors towards the street
  { const E = P.ENTRANCE; wall(E.u0, E.d0, E.u1, E.d0); wall(E.u0, E.d0, E.u0, E.d1); wall(E.u1, E.d0, E.u1, E.d1); let u = E.u0; for (const c of E.doors) { wall(u, E.d1, c - 2, E.d1); u = c + 2; } wall(u, E.d1, E.u1, E.d1); }
  for (const b of BENCHES) for (const s of [-.8, 0, .8]) geo.addPost(...at(b.u + s, b.d - .3), .35);
}

// how high one stands at (u, d) up here
export function platformY(u, d) {
  for (const p of PLATFORMS) if (Math.abs(d - p.c) < p.w / 2) { const over = Math.max(p.u0 - u, u - p.u1); if (over < RAMP) return TOP * Math.min(1, 1 - over / RAMP); }
  const E = FIRST_EDGE;
  if (d > E.d0 && d < E.d1) { const over = Math.max(E.u0 - u, u - E.u1); if (over < RAMP) return TOP * Math.min(1, 1 - over / RAMP, (d - E.d0) / (E.flat - E.d0)); }
  return 0;
}

export function build(T, signs) {
  const B = new Bake(T), L = new Bake(T);              // L: what stays lit at night
  B.floorY = L.floorY = platformY;
  const slab = (u0, u1, d0, d1) => {
    // a deck with the stairwells left open
    const holes = wells.map(footprint).filter(f => f[0] < u1 && f[1] > u0 && f[2] < d1 && f[3] > d0);
    B.pierced('speck', u0, u1, d0, d1, TOP, holes, '#a9a59d', { lit: true });
  };
  for (const p of PLATFORMS) {
    const d0 = p.c - p.w / 2, d1 = p.c + p.w / 2;
    for (let u = p.u0; u < p.u1; u += 10) {
      const e = Math.min(p.u1, u + 10);
      slab(u, e, d0, d1);
      for (const [d, s] of [[d0, 1], [d1, -1]]) {
        B.wallU('speck', u, e, d, 0, TOP, '#8d8a83'); B.wallU('plain', u, e, d, TOP - .12, TOP, '#c9c6bf');
        B.floor('plain', u, e, d, d + s * .2, TOP + .004, '#e6e4dc'); B.floor('plain', u, e, d + s * .65, d + s * .95, TOP + .005, '#e0b626');
      }
    }
    for (const [u, s] of [[p.u0, -1], [p.u1, 1]]) { B.quad('speck', [u, TOP, d0], [u + s * RAMP, 0, d0], [u + s * RAMP, 0, d1], [u, TOP, d1], '#9d998f', { lit: true });
      for (const d of [d0, d1]) B.quad('speck', [u, 0, d], [u + s * RAMP, 0, d], [u, TOP, d], [u, TOP, d], '#8d8a83'); }
    // canopy: a gently folded roof on one row of steel columns
    const half = p.w / 2 - .7, c0 = p.u0 + (p.u1 - p.u0) * .04, c1 = p.u1 - (p.u1 - p.u0) * .04;
    for (let u = c0; u < c1; u += 10) {
      const e = Math.min(c1, u + 10);
      for (const s of [-1, 1]) {
        L.quad('speck', [u, 4.15, p.c], [e, 4.15, p.c], [e, 4.6, p.c + s * half], [u, 4.6, p.c + s * half], s > 0 ? '#c4c2ba' : '#b4b2aa', { glow: true });
        B.quad('plain', [u, 4.3, p.c], [e, 4.3, p.c], [e, 4.75, p.c + s * half], [u, 4.75, p.c + s * half], '#b7b3a9');
        B.wallU('plain', u, e, p.c + s * half, 4.52, 4.8, p.u0 > 200 ? '#5a4238' : '#e8e6df');
      }
      L.floor('plain', u + 4, u + 6, p.c - .12, p.c + .12, 4.12, '#fff6dc', { glow: true }); L.prop(u + 4, u + 6, 4.11, 4.13, p.c - .12, p.c + .12, { mass: 4 });
    }
    for (let u = p.u0 + 6; u < p.u1 - 4; u += 12) if (!inWell(u, p.c, 1) && !atLift(u, p.c)) { B.box('plain', u - .11, u + .11, TOP, 4.2, p.c - .11, p.c + .11, '#56616b', { open: true }); B.box('plain', u - .2, u + .2, .3, .55, p.c - .2, p.c + .2, '#4a525a'); }
    for (let u = c0 + 8; u < c1 - 4; u += 40) { signs.place(B, u, 3.45, p.c, 'd', .55, p.tracks, { bg: '#143c8c', w: 384, h: 96, font: 56, upto: 4.15 }); B.rod('plain', [u, 3.7, p.c], [u, 4.15, p.c], .04, '#55595e'); }
    for (let u = c0 + 30; u < c1 - 10; u += 80) { signs.place(B, u, 3.0, p.c, 'u', .42, 'Bologna Centrale', { bg: '#f2f2ee', fg: '#14306e', upto: 4.15, half: .92 }); for (const s of [-.9, .9]) B.rod('plain', [u + s, 3.2, p.c], [u + s, 4.15, p.c], .03, '#55595e'); }
  }
  // the raised edge of platform 1
  { const E = FIRST_EDGE, m = (E.u0 + E.u1) / 2;
    for (let u = E.u0; u < E.u1; u += 10) { const e = Math.min(E.u1, u + 10);
      B.quad('speck', [u, .012, E.d0], [e, .012, E.d0], [e, TOP, E.flat], [u, TOP, E.flat], '#9d998f', { lit: true });
      B.floor('speck', u, e, E.flat, E.d1, TOP, '#a9a59d'); B.floor('plain', u, e, E.d1 - .2, E.d1, TOP + .004, '#e6e4dc'); B.floor('plain', u, e, E.d1 - .95, E.d1 - .65, TOP + .005, '#e0b626');
      B.wallU('speck', u, e, E.d1, 0, TOP, '#8d8a83'); }
    for (const [u, s] of [[E.u0, -1], [E.u1, 1]]) { B.quad('speck', [u, TOP, E.flat], [u + s * RAMP, 0, E.flat], [u + s * RAMP, 0, E.d1], [u, TOP, E.d1], '#9d998f', { lit: true });
      B.quad('speck', [u, .012, E.d0], [u + s * RAMP, .012, E.d0], [u + s * RAMP, .014, E.flat], [u, TOP, E.flat], '#9d998f', { lit: true }); } }
  for (const b of BENCHES) bench(B, b.u, b.d, b.y, 1, true);
  // heads of the stairs: glass parapets on three sides and the sign over the mouth
  for (const S of wells) {
    const [u0, u1, d0, d1] = footprint(S), y = S.platform === FIRST ? 0 : TOP, low = S.a1 > S.a0 ? u0 : u1;
    for (const d of [d0, d1]) { B.quad('glass', [u0, y, d], [u1, y, d], [u1, y + 1, d], [u0, y + 1, d], '#dbe8e8'); B.rod('plain', [u0, y + 1.05, d], [u1, y + 1.05, d], .09, '#5f656b'); }
    B.wallD('glass', low, d0, d1, y, y + 1, '#dbe8e8'); B.rod('plain', [low, y + 1.05, d0], [low, y + 1.05, d1], .09, '#5f656b');
    for (const d of [d0, d1]) B.box('plain', S.a1 - .06, S.a1 + .06, y, y + 2.75, d - .06, d + .06, '#56616b');
    { const half = Math.max((d1 - d0) / 2 + .07, 1.15), m = (d0 + d1) / 2; B.prop(S.a1 - .07, S.a1 + .07, y, y + 2.79, m - half, m + half, { mass: 45, floor: y, arch: true }); }      // the two posts and the sign they carry
    signs.place(B, S.a1, y + 2.55, (d0 + d1) / 2, 'd', .42, S.corridor === 0 ? '▼ Sottopassaggio · Uscita' : S.corridor === 1 ? '▼ Sottopassaggio · AV' : '▼ Sottopassaggio Ovest', { bg: '#143c8c' });
  }
  // buffer stops where the stub tracks end
  for (const [u, list] of [[-116, [17.2, 13, .8, -3.3, -14.9, -19.1, -27]], [260, [20.4]], [264.6, [8.4]], [294, [4.3, -3.1]]]) for (const d of list) { B.prop(u - .92, u + .92, 0, 1.2, d - 1.32, d + 1.32, { mass: 600 }); B.box('speck', u - .9, u + .9, 0, .75, d - 1.3, d + 1.3, '#b5b0a5'); B.box('speck', u - .5, u + .5, .75, 1.2, d - 1.1, d + 1.1, '#a8a398'); for (const s of [-.75, .75]) B.box('plain', u - .98, u + .98, .5, .72, d + s - .16, d + s + .16, '#c12a2a'); }
  // the concourse heads of the western and eastern platforms, with their names
  for (const [u, title, sub] of [[-112, 'PIAZZALE OVEST', 'Binari 1–7 Ovest'], [254, 'PIAZZALE EST', 'Binari 1–4 Est']]) {
    const dd = u < 0 ? [-27, -13, 1, 11] : [-4, 4, 13, 20];
    for (const d of dd) B.box('plain', u - .2, u + .2, 0, 5, d - .2, d + .2, '#4a525a', { open: true });
    B.box('plain', u - 1.6, u + 1.6, 5, 5.35, dd[0] - 1, dd[dd.length - 1] + 1, '#9a9d9f', { bottom: true });
    const mid = (dd[0] + dd[dd.length - 1]) / 2;
    signs.place(B, u, 4.45, mid, 'd', .8, title, { bg: '#143c8c', w: 640, h: 96, font: 64 }); signs.place(B, u, 3.8, mid, 'd', .45, sub, { bg: '#f2f2ee', fg: '#14306e' });
  }
  // the way in from via de' Carracci: a long low glass hall with the stair down to the Kiss&Ride inside
  { const E = P.ENTRANCE, S = P.CARRACCI, hole = footprint(S);
    for (let u = E.u0; u < E.u1; u += 10) B.pierced('speck', u, Math.min(E.u1, u + 10), E.d0, E.d1, .02, [hole], '#c9c6bf', { lit: true });
    const pane = (a, b, d) => { for (let u = a; u < b; u += 5) { const e = Math.min(b, u + 5); B.quad('glass', [u, 0, d], [e, 0, d], [e, 3.6, d], [u, 3.6, d], '#c4dada'); B.box('plain', u - .08, u + .08, 0, E.h, d - .1, d + .1, '#56616b'); B.wallU('plain', u, e, d, 3.6, E.h, '#e2e4e0'); } };
    let u = E.u0; for (const c of E.doors) { pane(u, c - 2, E.d1); B.wallU('plain', c - 2, c + 2, E.d1, 3.1, E.h, '#e2e4e0'); for (const s of [-2, 2]) B.box('plain', c + s - .1, c + s + .1, 0, 3.1, E.d1 - .12, E.d1 + .12, '#56616b');
      signs.place(B, c, 3.45, E.d1 + .2, 'u', .5, 'Bologna Centrale AV · Kiss&Ride', { bg: '#a51c24' }); u = c + 2; }
    pane(u, E.u1, E.d1); pane(E.u0, E.u1, E.d0);
    for (const x of [E.u0, E.u1]) { B.quad('glass', [x, 0, E.d0], [x, 0, E.d1], [x, 3.6, E.d1], [x, 3.6, E.d0], '#c4dada'); B.wallD('plain', x, E.d0, E.d1, 3.6, E.h, '#e2e4e0'); }
    for (let x = E.u0; x < E.u1; x += 10) B.box('plain', x, Math.min(E.u1, x + 10), E.h, E.h + .45, E.d0 - .6, E.d1 + 1.4, '#cfd2ce', { bottom: true });
    for (let x = E.u0 + 6; x < E.u1 - 4; x += 8) { L.floor('plain', x, x + 2, E.d1 - 4, E.d1 - 3.6, E.h - .02, '#fff6dc', { glow: true }); L.prop(x, x + 2, E.h - .03, E.h - .01, E.d1 - 4, E.d1 - 3.6, { mass: 4 }); }
    for (const x of [hole[0], hole[1]]) { B.quad('glass', [x, 0, hole[2]], [x, 0, hole[3]], [x, 1.05, hole[3]], [x, 1.05, hole[2]], '#dbe8e8'); B.rod('plain', [x, 1.08, hole[2]], [x, 1.08, hole[3]], .08, '#5f656b'); }
    B.quad('glass', [hole[0], 0, hole[2]], [hole[1], 0, hole[2]], [hole[1], 1.05, hole[2]], [hole[0], 1.05, hole[2]], '#dbe8e8');
    signs.place(B, -40, 2.9, S.a1 + .4, 'u', .5, '▼ Kiss&Ride · Taxi · Alta Velocità', { bg: '#143c8c', to: E.h }); }
  return [B, L];
}
