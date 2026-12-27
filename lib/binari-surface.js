// The platforms in the open: decks, canopies on their row of columns, signs, departure boards, benches and the heads of
// the stairs that lead down. Heights are over the ground, which the terrain lifts.
import { Bake } from './binari-kit.js';
import { bench } from './binari-under.js';
import * as P from './binari-plan.js';
const { ISLANDS, WEST, EAST, FIRST, STAIRS, footprint, span, edge0, edge1, mid } = P;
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
  if (p.w > 6) for (let u = p.u0 + 16; u < p.u1 - 12; u += 24) if (!inWell(u - 2, mid(p, u), 2.5) && !inWell(u + 2, mid(p, u), 2.5) && !atLift(u, mid(p, u))) BENCHES.push({ u, d: mid(p, u), y: TOP, both: true });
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
  for (const p of PLATFORMS) for (let u = p.u0 + 6; u < p.u1 - 4; u += 12) if (!inWell(u, mid(p, u), 1) && !atLift(u, mid(p, u))) geo.addPost(...at(u, mid(p, u)), .2);
  for (const b of BENCHES) for (const s of [-.8, 0, .8]) geo.addPost(...at(b.u + s, b.d - .3), .35);
}

// how high one stands at (u, d) up here
export function platformY(u, d) {
  for (const p of PLATFORMS) if (d > edge0(p, u) && d < edge1(p, u)) { const over = Math.max(p.u0 - u, u - p.u1); if (over < RAMP) return TOP * Math.min(1, 1 - over / RAMP); }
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
    // cut every 10 m and where an edge bends, so that each piece has straight edges
    const cuts = [...new Set([p.u0, p.u1, ...Array.from({ length: Math.ceil((p.u1 - p.u0) / 10) }, (_, i) => p.u0 + i * 10), ...(p.e || []).map(q => q[0]).filter(u => u > p.u0 && u < p.u1)])].sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      const u = cuts[i - 1], e = cuts[i], a = [edge0(p, u), edge1(p, u)], b = [edge0(p, e), edge1(p, e)];
      if (wells.map(footprint).some(f => f[0] < e && f[1] > u && f[2] < Math.max(a[1], b[1]) && f[3] > Math.min(a[0], b[0]))) slab(u, e, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      else B.quad('speck', [u, TOP, a[0]], [e, TOP, b[0]], [e, TOP, b[1]], [u, TOP, a[1]], '#a9a59d', { lit: true });
      for (const [k, s] of [[0, 1], [1, -1]]) {
        const band = (key, from, to, y, col) => B.quad(key, [u, y, a[k] + s * from], [e, y, b[k] + s * from], [e, y, b[k] + s * to], [u, y, a[k] + s * to], col);
        B.quad('speck', [u, 0, a[k]], [e, 0, b[k]], [e, TOP, b[k]], [u, TOP, a[k]], '#8d8a83'); B.quad('plain', [u, TOP - .12, a[k]], [e, TOP - .12, b[k]], [e, TOP, b[k]], [u, TOP, a[k]], '#c9c6bf');
        band('plain', 0, .2, TOP + .004, '#e6e4dc'); band('plain', .65, .95, TOP + .005, '#e0b626');
      }
    }
    for (const [u, s] of [[p.u0, -1], [p.u1, 1]]) { const d0 = edge0(p, u), d1 = edge1(p, u); B.quad('speck', [u, TOP, d0], [u + s * RAMP, 0, d0], [u + s * RAMP, 0, d1], [u, TOP, d1], '#9d998f', { lit: true });
      for (const d of [d0, d1]) B.quad('speck', [u, 0, d], [u + s * RAMP, 0, d], [u, TOP, d], [u, TOP, d], '#8d8a83'); }
    // canopy: a gently folded roof on one row of steel columns
    const c0 = p.u0 + (p.u1 - p.u0) * .04, c1 = p.u1 - (p.u1 - p.u0) * .04;
    for (let u = c0; u < c1; u += 10) {
      const e = Math.min(c1, u + 10), m = mid(p, u), n = mid(p, e), hm = m - edge0(p, u) - .7, hn = n - edge0(p, e) - .7;
      for (const s of [-1, 1]) {
        L.quad('speck', [u, 4.15, m], [e, 4.15, n], [e, 4.6, n + s * hn], [u, 4.6, m + s * hm], s > 0 ? '#c4c2ba' : '#b4b2aa', { glow: true });
        B.quad('plain', [u, 4.3, m], [e, 4.3, n], [e, 4.75, n + s * hn], [u, 4.75, m + s * hm], '#b7b3a9');
        B.quad('plain', [u, 4.52, m + s * hm], [e, 4.52, n + s * hn], [e, 4.8, n + s * hn], [u, 4.8, m + s * hm], p.u0 > 200 ? '#5a4238' : '#e8e6df');
      }
      const l = mid(p, u + 5); L.floor('plain', u + 4, u + 6, l - .12, l + .12, 4.12, '#fff6dc', { glow: true }); L.prop(u + 4, u + 6, 4.11, 4.13, l - .12, l + .12, { mass: 4 });
    }
    for (let u = p.u0 + 6; u < p.u1 - 4; u += 12) { const c = mid(p, u); if (!inWell(u, c, 1) && !atLift(u, c)) { B.box('plain', u - .11, u + .11, TOP, 4.2, c - .11, c + .11, '#56616b', { open: true }); B.box('plain', u - .2, u + .2, .3, .55, c - .2, c + .2, '#4a525a'); } }
    for (let u = c0 + 8; u < c1 - 4; u += 40) { const c = mid(p, u); signs.place(B, u, 3.45, c, 'd', .55, p.tracks, { bg: '#143c8c', w: 384, h: 96, font: 56, upto: 4.15 }); B.rod('plain', [u, 3.7, c], [u, 4.15, c], .04, '#55595e'); }
    for (let u = c0 + 30; u < c1 - 10; u += 80) { const c = mid(p, u); signs.place(B, u, 3.0, c, 'u', .42, 'Bologna Centrale', { bg: '#f2f2ee', fg: '#14306e', upto: 4.15, half: .92 }); for (const s of [-.9, .9]) B.rod('plain', [u + s, 3.2, c], [u + s, 4.15, c], .03, '#55595e'); }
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
  for (const [u, list] of [[-116, [17.2, 13, .8, -3.3, -14.9, -19.1, -27]], [261.2, [23.55]], [259.6, [27.5]], [285.6, [10.1]], [298.6, [5.85, -1.75]]]) for (const d of list) { B.prop(u - .92, u + .92, 0, 1.2, d - 1.32, d + 1.32, { mass: 600 }); B.box('speck', u - .9, u + .9, 0, .75, d - 1.3, d + 1.3, '#b5b0a5'); B.box('speck', u - .5, u + .5, .75, 1.2, d - 1.1, d + 1.1, '#a8a398'); for (const s of [-.75, .75]) B.box('plain', u - .98, u + .98, .5, .72, d + s - .16, d + s + .16, '#c12a2a'); }
  // the concourse heads of the western and eastern platforms, with their names
  for (const [u, title, sub] of [[-112, 'PIAZZALE OVEST', 'Binari 1–7 Ovest'], [254, 'PIAZZALE EST', 'Binari 1–4 Est']]) {
    const dd = u < 0 ? [-27, -13, 1, 11] : [-4, 4, 13, 20];
    for (const d of dd) B.box('plain', u - .2, u + .2, 0, 5, d - .2, d + .2, '#4a525a', { open: true });
    B.box('plain', u - 1.6, u + 1.6, 5, 5.35, dd[0] - 1, dd[dd.length - 1] + 1, '#9a9d9f', { bottom: true });
    const mid = (dd[0] + dd[dd.length - 1]) / 2;
    signs.place(B, u, 4.45, mid, 'd', .8, title, { bg: '#143c8c', w: 640, h: 96, font: 64 }); signs.place(B, u, 3.8, mid, 'd', .45, sub, { bg: '#f2f2ee', fg: '#14306e' });
  }
  return [B, L];
}
