// The underground station: underpasses, Kiss&Ride street, Alta Velocita hall and platforms. Zones are built apart so
// that only the levels near the walker are drawn.
import { Bake } from './binari-kit.js';
import * as P from './binari-plan.js';
const { LEVEL, STAIRS, CORRIDORS, UNDER_H, KISS, HALL, AV, footprint, span, stairY } = P;
const { under: U, kiss: K, hall: H, av: A, pit: PIT } = LEVEL;

// steps, the slope under them, side walls up to `wall` above each step and a handrail
export function flight(B, S, lining, wallTo) {
  const along = S.axis === 'u', rise = S.y1 - S.y0, run = S.a1 - S.a0, n = Math.round(Math.abs(rise) / .17);
  const pt = (a, y, b) => along ? [a, y, b] : [b, y, a];
  const wall = (b, a0, a1, y0a, y0b, y1a, y1b, col) => B.quad(lining, pt(a0, y0a, b), pt(a1, y0b, b), pt(a1, y1b, b), pt(a0, y1a, b), col);
  for (let i = 0; i < n; i++) {
    const a = S.a0 + run * i / n, b = S.a0 + run * (i + 1) / n, y = S.y0 + rise * (i + 1) / n, yl = S.y0 + rise * i / n;
    B.quad('step', pt(a, y, S.b0), pt(b, y, S.b0), pt(b, y, S.b1), pt(a, y, S.b1), '#d8d5cc');
    B.quad('step', pt(a, yl, S.b0), pt(a, y, S.b0), pt(a, y, S.b1), pt(a, yl, S.b1), '#8e8b84');
    B.quad('plain', pt(a, y + .004, S.b0), pt(a + (b - a) * .18, y + .004, S.b0), pt(a + (b - a) * .18, y + .004, S.b1), pt(a, y + .004, S.b1), '#e8c22a');
  }
  // over the corridor mouth the stairwell is closed up to the platform
  if (S.platform || S.indoor) B.quad('wall', pt(S.a0, U + UNDER_H, S.b0), pt(S.a0, U + UNDER_H, S.b1), pt(S.a0, S.y1, S.b1), pt(S.a0, S.y1, S.b0), '#dfe1de');
  for (const [b, s] of [[S.b0, 1], [S.b1, -1]]) {
    if (wallTo === 'free') {                     // a flight standing in a hall: solid below, glass balustrade above
      wall(b, S.a0, S.a1, S.y0, S.y0, S.y0, S.y1, '#dfe1de');
      B.quad('glass', pt(S.a0, S.y0 + .1, b), pt(S.a1, S.y1 + .1, b), pt(S.a1, S.y1 + .95, b), pt(S.a0, S.y0 + .95, b), '#cfe0e2');
    } else wall(b, S.a0, S.a1, S.y0, S.y1, wallTo ?? S.y0 + 2.7, wallTo ?? S.y1 + 2.7, '#dfe1de');
    B.rod('plain', pt(S.a0, S.y0 + .99, b + s * .08), pt(S.a1, S.y1 + .99, b + s * .08), .07, '#8b9096');
  }
  if (wallTo === 'free') B.quad('wall', pt(S.a1, S.y0, S.b0), pt(S.a1, S.y0, S.b1), pt(S.a1, S.y1, S.b1), pt(S.a1, S.y1, S.b0), '#d4d6d2');
}
// the thickness of the slab a flight climbs through, between the ceiling below and the floor above
function shaft(B, S, from) {
  const [u0, u1, d0, d1] = footprint(S);
  for (const d of [d0, d1]) B.wallU('wall', u0, u1, d, from, S.y1, '#cdd0cb');
  for (const u of [u0, u1]) B.wallD('wall', u, d0, d1, from, S.y1, '#cdd0cb');
}

export function underpasses(T, signs) {
  const B = new Bake(T);
  for (const C of CORRIDORS) {
    const l = C.u - C.half, r = C.u + C.half, top = U + UNDER_H;
    B.floor('floor', l, r, C.d0, C.d1, U, '#d9d6cf');
    B.floor('ceil', l, r, C.d0, C.d1, top, '#c9cbc8');
    for (const u of [l, r]) {
      // the lining, open where a stair leaves the corridor
      const gaps = STAIRS.filter(S => S.surf && S.axis === 'u' && Math.abs(S.a0 - u) < .1).map(S => [S.b0, S.b1]).sort((a, b) => a[0] - b[0]);
      let d = C.d0;
      for (const [a, b] of [...gaps, [C.d1, C.d1]]) { if (a > d) { B.wallD('tile', u, d, a, U, U + 2.3, '#e4e0d2'); B.wallD('plain', u, d, a, U + 2.3, top, '#8f9496'); B.wallD('plain', u + (u === l ? .01 : -.01), d, a, U + 1.02, U + 1.14, '#b3242c'); } d = Math.max(d, b); }
      for (const [a] of gaps) B.wallD('plain', u, a, a + 2.6, top - .25, top, '#8f9496');
    }
    B.wallU('tile', l, r, C.d0, U, top, '#e4e0d2');
    for (const S of STAIRS) if (S.surf && S.corridor !== undefined && CORRIDORS[S.corridor] === C) {
      const s = Math.sign(S.a1 - S.a0), d = (S.b0 + S.b1) / 2, p = S.platform;
      signs.place(B, S.a0 - s * .08, U + 2.62, d, 'd', .34, `Binari ${p.tracks}  ▲`, { one: false });
    }
    for (let d = C.d0 + 9; d < C.d1 - 4; d += 24) { signs.place(B, C.u, U + 2.6, d, 'u', .4, C.d1 - d > 40 ? 'Alta Velocità · Kiss&Ride ▲' : '▲ AV · Taxi   Uscita ▼', { bg: '#143c8c', to: U + UNDER_H });
      // advertising hoardings, lit
      for (const [u, f] of [[l + .02, 1], [r - .02, -1]]) if (!STAIRS.some(S => S.surf && Math.abs(S.a0 - (f > 0 ? l : r)) < .1 && Math.abs((S.b0 + S.b1) / 2 - d - 7) < 3)) B.wallD('plain', u, d + 6, d + 8, U + .85, U + 2.15, ['#3a7d6a', '#c4633a', '#41558c'][Math.abs(Math.round(d)) % 3], { glow: true }); }
  }
  for (const S of STAIRS) if (S.surf && !S.street) flight(B, S, 'tile', S.indoor ? 3 : S.platform && S.y1);
  // the flight from the hall runs inside the west wing: its ceiling, and the way shown at the bottom
  { const S = P.FROM_HALL; B.quad('wall', [S.a0, 3, S.b0], [S.a1, 3, S.b0], [S.a1, 3, S.b1], [S.a0, 3, S.b1], '#e4e6e2'); signs.place(B, S.a0 - .08, U + 2.62, (S.b0 + S.b1) / 2, 'd', .34, 'Atrio · Uscita  ▲');
    B.quad('plain', [S.a1 + 1.5, 0, S.b0 - .6], [S.a1 + 1.5, 0, S.b1 + .6], [S.a1 + 1.5, 3, S.b1 + .6], [S.a1 + 1.5, 3, S.b0 - .6], '#c9a366'); }      // what one sees of the hall from below
  for (const S of P.DOWN) {
    flight(B, S, 'wall', U + UNDER_H);
    B.quad('ceil', [S.b0, U + UNDER_H, S.a1], [S.b1, U + UNDER_H, S.a1], [S.b1, K + P.KISS.h, S.a0], [S.b0, K + P.KISS.h, S.a0], '#c9cbc8');
    for (const u of [S.b0 - 1, S.b1]) B.wallU('tile', u, u + 1, S.a1, U, U + UNDER_H, '#e4e0d2');
  }
  return B;
}

export function kissAndRide(T, signs) {
  const B = new Bake(T), { u0, u1, d0, d1, road, h } = KISS, top = K + h;
  const holes = [...P.TO_HALL.map(footprint), footprint(P.CARRACCI)];
  B.pierced('floor', u0, u1, d0, road[0], K, holes, '#c9c6bf'); B.pierced('floor', u0, u1, road[1], d1, K, holes, '#c9c6bf');
  B.floor('road', u0, u1, road[0], road[1], K + .02, '#ffffff');
  for (let u = u0 + 2; u < u1 - 2; u += 6) { B.floor('plain', u, u + 3, (road[0] + road[1]) / 2 - .08, (road[0] + road[1]) / 2 + .08, K + .03, '#e8e8e4'); }
  for (const d of [road[0], road[1]]) B.floor('plain', u0, u1, d - .15, d + .15, K + .035, '#e2c23a');
  for (const u of [-139, -60]) for (let d = road[0] + .5; d < road[1] - .5; d += 1.2) B.floor('plain', u - 2, u + 2, d, d + .6, K + .04, '#eeeeea');     // crossings
  B.pierced('ceil', u0, u1, d0, d1, top, [footprint(P.CARRACCI), ...P.DOWN.map(footprint)], '#aeb0ad');
  for (const u of [u0, u1]) B.wallD('wall', u, d0, d1, K, top, '#c8cac6');
  // the two long sides, open where the stairs from the underpasses arrive
  const gaps = P.DOWN.map(S => [S.b0, S.b1]).sort((a, b) => a[0] - b[0]); let u = u0;
  for (const [a, b] of [...gaps, [u1, u1]]) { if (a > u) { B.wallU('glass', u, a, d0, K, K + 2.8, '#c9d6d6'); B.wallU('wall', u, a, d0, K + 2.8, top, '#e4e6e2'); } u = b; }
  B.wallU('glass', u0, u1, d1, K, K + 2.8, '#b9c6c6'); B.wallU('wall', u0, u1, d1, K + 2.8, top, '#e4e6e2');
  for (let x = u0 + 6; x < u1 - 2; x += 12) for (const d of [road[0] - 1.1, road[1] + 1.1]) if (!holes.some(f => x > f[0] - 1 && x < f[1] + 1 && d > f[2] - 1 && d < f[3] + 1)) { B.box('speck', x - .3, x + .3, K, top, d - .3, d + .3, '#cfd1cc'); P.block(x, d, .6, .6, K); }
  for (let x = u0 + 14; x < u1 - 8; x += 32) {
    signs.place(B, x, top - .55, road[0] - .2, 'u', .55, 'KISS & RIDE  ·  sosta breve', { bg: '#143c8c', to: top });
    signs.place(B, x + 14, top - .55, road[1] + .2, 'u', .55, 'TAXI', { bg: '#f2c500', fg: '#111', to: top });
  }
  for (const S of P.DOWN) signs.place(B, (S.b0 + S.b1) / 2, top - .4, S.a0 + .2, 'u', .42, '▲ Binari 1–11 · Piazza Medaglie d\'Oro', { to: top });
  for (const S of P.TO_HALL) { signs.place(B, S.a1 + (S.a1 > S.a0 ? .6 : -.6), K + 2.7, (S.b0 + S.b1) / 2, 'd', .45, '▼ Alta Velocità · binari 16–19', { bg: '#a51c24', to: top }); parapet(B, S, K); flight(B, S, 'wall', 'free'); }
  signs.place(B, -40, top - .45, 150.5, 'u', .45, '▲ Uscita via de\' Carracci · Bolognina', { bg: '#1c6b3c', to: top });
  for (const [x, d, f] of P.TAXIS) car(B, x, d, f, d === 128 && x > -100 || d === 143 && x > -70 ? '#f1f1ee' : ['#7b1f24', '#23324d', '#9aa0a6', '#1d1f22'][Math.abs(Math.round(x)) % 4], signs);
  flight(B, P.CARRACCI, 'wall'); parapet(B, P.CARRACCI, K);
  return B;
}

// rails round a stairwell, open at the end where the stair leaves the floor at level y
function parapet(B, S, y) {
  const [u0, u1, d0, d1] = footprint(S), along = S.axis === 'u';
  const at = (end) => (end === 'top') === (S.a1 > S.a0);
  const openLevel = Math.abs(S.y1 - y) < .1 ? 'top' : 'foot', openHigh = at(openLevel);
  const side = (a, b) => { B.quad('glass', [a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + 1, b[1]], [a[0], y + 1, a[1]], '#d4e2e2'); B.rod('plain', [a[0], y + 1.04, a[1]], [b[0], y + 1.04, b[1]], .08, '#6d7278'); };
  if (along) { side([u0, d0], [u1, d0]); side([u0, d1], [u1, d1]); side([openHigh ? u0 : u1, d0], [openHigh ? u0 : u1, d1]); }
  else { side([u0, d0], [u0, d1]); side([u1, d0], [u1, d1]); side([u0, openHigh ? d0 : d1], [u1, openHigh ? d0 : d1]); }
}

// a parked saloon, f = +1 pointing east
function car(B, u, d, f, col, signs) {
  const y = K + .02, P2 = (du, h) => [u + du * f, y + h];
  const side = [P2(-2.2, .35), P2(2.2, .35), P2(2.25, .75), P2(1.2, .92), P2(.45, 1.45), P2(-1.15, 1.45), P2(-1.75, .98), P2(-2.22, .9)];
  for (let i = 0; i < side.length; i++) { const a = side[i], b = side[(i + 1) % side.length], glass = i === 3 || i === 5; B.quad(glass ? 'glass' : 'plain', [a[0], a[1], d - .9], [b[0], b[1], d - .9], [b[0], b[1], d + .9], [a[0], a[1], d + .9], glass ? '#8fa0a8' : col); }
  for (const s of [-.9, .9]) {
    for (const q of [[0, 1, 2, 7], [7, 2, 3, 6], [6, 3, 4, 5]]) B.quad('plain', ...q.map(i => [side[i][0], side[i][1], d + s]), col);
    B.quad('glass', [u - 1.45 * f, y + 1.02, d + s * 1.005], [u + .9 * f, y + 1.0, d + s * 1.005], [u + .4 * f, y + 1.38, d + s * 1.005], [u - 1.1 * f, y + 1.38, d + s * 1.005], '#5c6e78');
    for (const w of [-1.4, 1.4]) { for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, b = (k + 1) / 8 * 6.283, cx = u + w * f, z = d + s * 1.02; B.quad('plain', [cx, y + .34, z], [cx + Math.cos(a) * .34, y + .34 + Math.sin(a) * .34, z], [cx + Math.cos(b) * .34, y + .34 + Math.sin(b) * .34, z], [cx, y + .34, z], '#151515'); } }
  }
  B.box('plain', u + 2.2 * f - .04, u + 2.2 * f + .04, y + .55, y + .72, d - .75, d + .75, '#fff4c8', { glow: true }); B.box('plain', u - 2.22 * f - .04, u - 2.22 * f + .04, y + .6, y + .82, d - .8, d + .8, '#c0202a', { glow: true });
  if (col === '#f1f1ee') signs.place(B, u - .35 * f, y + 1.62, d, 'u', .26, 'TAXI', { bg: '#f2c500', fg: '#111', w: 192, h: 96, font: 60 });
}

export function hall(T, signs) {
  const B = new Bake(T), { u0, u1, d0, d1, h } = HALL, top = H + h;
  B.pierced('floor', u0, u1, d0, d1, H, P.TO_TRAINS.map(footprint), '#d6d2ca');
  B.pierced('ceil', u0, u1, d0, d1, top, P.TO_HALL.map(footprint), '#bfc1be');
  // glass walls, the "cathedral" of tall white piers and dark beams
  for (const d of [d0, d1]) { B.wallU('glass', u0, u1, d, H, H + 3.4, '#cfdede'); B.wallU('wall', u0, u1, d, H + 3.4, top, '#e6e8e4'); }
  for (const u of [u0, u1]) B.wallD('wall', u, d0, d1, H, top, '#dcdeda');
  for (let u = u0 + 10; u < u1 - 5; u += 14) { for (const d of [d0 + .4, d1 - .4]) B.box('wall', u - .5, u + .5, H, top, d - .5, d + .5, '#eef0ec'); B.box('speck', u - .35, u + .35, top - .7, top - .02, d0, d1, '#8d908d', { bottom: true }); }
  for (const S of P.TO_TRAINS) { parapet(B, S, H); flight(B, S, 'wall', 'free'); const k = (S.b0 + S.b1) / 2 < 131; signs.place(B, S.a1 + (S.a1 > S.a0 ? .7 : -.7), H + 2.9, (S.b0 + S.b1) / 2, 'd', .5, k ? '▼ 16 · 17   Roma · Napoli' : '▼ 18 · 19   Milano · Venezia', { bg: '#143c8c', to: top }); }
  for (const S of P.TO_HALL) shaft(B, S, top);
  for (const [u, d, w, t, name] of P.HALL_COUNTERS) {
    B.box('speck', u - w / 2, u + w / 2, H, H + 1.05, d - t / 2, d + t / 2, '#7d8288'); B.box('plain', u - w / 2 - .1, u + w / 2 + .1, H + 1.05, H + 1.12, d - t / 2 - .1, d + t / 2 + .1, '#e9e7e2');
    signs.place(B, u, H + 2.75, d, 'u', .5, name, { bg: name === 'BAR' ? '#7a1f1f' : name === 'EDICOLA' ? '#245c3a' : '#143c8c' });
    for (const s of [-w / 2 + .1, w / 2 - .1]) B.rod('plain', [u + s, H + 3, d], [u + s, top, d], .03, '#55595e');
  }
  // self-service ticket machines
  for (let u = -48; u <= -36; u += 2) { B.box('plain', u - .45, u + .45, H, H + 1.8, d1 - 1.3, d1 - .6, '#a51c24'); B.wallU('plain', u - .3, u + .3, d1 - 1.32, H + 1.05, H + 1.5, '#8fd0f0', { glow: true }); P.block(u, d1 - .95, .9, .7, H); }
  for (const [u, d] of P.HALL_BENCHES) bench(B, u, d, H, 1, true);
  return B;
}

export function bench(B, u, d, y, face, both = false, len = 2.4) {
  B.box('plain', u - len / 2, u + len / 2, y + .41, y + .47, d - .25, d + .25, '#5b6f86', { bottom: true });
  B.box('plain', u - len / 2, u + len / 2, y + .5, y + .95, d - face * .3 - .03, d - face * .3 + .03, '#5b6f86', { bottom: true });
  if (both) B.box('plain', u - len / 2, u + len / 2, y + .41, y + .47, d - .85, d - .35, '#5b6f86', { bottom: true });
  for (const s of [-len / 2 + .15, len / 2 - .15]) B.box('plain', u + s - .04, u + s + .04, y, y + .42, d - .2, d + .2, '#3c4046');
}

export function altaVelocita(T, signs) {
  const B = new Bake(T), { u0, u1, platforms, pits, tracks, h } = AV, top = A + h, d0 = pits[0][0], d1 = pits[2][1];
  platforms.forEach(([p0, p1], i) => {
    B.floor('paving', u0, u1, p0, p1, A, '#ffffff');
    for (const [edge, s] of [[p0, 1], [p1, -1]]) {
      B.floor('plain', u0, u1, edge, edge + s * .22, A + .005, '#e8e6e0'); B.floor('plain', u0, u1, edge + s * .75, edge + s * 1.15, A + .006, '#e3b92c');
      B.wallU('speck', u0, u1, edge, PIT, A, '#a7a49d');
    }
    for (let u = u0 + 24; u < u1 - 10; u += 40) { const c = (p0 + p1) / 2;
      for (const [s, num] of [[-1, i ? 18 : 16], [1, i ? 19 : 17]]) { signs.place(B, u, A + 3.1, c + s * 1.6, 'd', .75, String(num), { w: 128, h: 128, font: 80 }); B.rod('plain', [u, A + 3.5, c + s * 1.6], [u, top, c + s * 1.6], .04, '#55595e'); } }
  });
  for (const [a, b] of pits) B.floor('ballast', u0 - 30, u1 + 30, a, b, PIT, '#ffffff');
  for (const t of tracks) {
    for (const s of [-.72, .72]) B.box('plain', u0 - 30, u1 + 30, PIT + .12, PIT + .28, t + s - .035, t + s + .035, '#8a7a6c');
    for (let u = u0 - 20; u < u1 + 20; u += 1.3) B.floor('speck', u, u + .26, t - 1.25, t + 1.25, PIT + .12, '#9a958c');
  }
  // the two outer walls in white panels, the roof with its deep cross beams and lamps
  for (const d of [d0, d1]) { B.wallU('wall', u0, u1, d, PIT, A + 3.6, '#dfe1dd'); B.wallU('plain', u0, u1, d + (d === d0 ? .01 : -.01), A + 3.6, top, '#77797a'); }
  B.pierced('wall', u0, u1, d0, d1, top, P.TO_TRAINS.map(footprint), '#a2a4a1');
  for (let u = u0 + 5; u < u1; u += 9) { if (!P.TO_TRAINS.some(S => { const [a, b] = span(S); return u > a - 1 && u < b + 1; })) B.box('plain', u - .45, u + .45, top - .8, top - .01, d0, d1, '#bfc1bc', { bottom: true });
    for (const d of [121, 127, 135, 142]) B.floor('plain', u + 4.2, u + 4.8, d - .3, d + .3, top - .03, '#f8f4ff', { glow: true }); }
  // the slanting white fascia above each platform edge
  for (const [a, b] of [[127.6, 128.4], [134.6, 133.8]]) B.quad('wall', [u0, A + 4, a], [u1, A + 4, a], [u1, A + 5.3, b], [u0, A + 5.3, b], '#d9dbd6');
  // where the trains go off into the tunnel
  for (const u of [u0 - 30, u1 + 30]) B.wallD('plain', u, d0, d1, PIT, top, '#050506', { glow: true });
  for (const u of [u0, u1]) { for (const [p0, p1] of platforms) B.box('wall', u - .15, u + .15, A, top, p0, p1, '#dfe1dd'); for (const d of [d0, d1]) B.wallD('plain', u, d, d + (d === d0 ? .2 : -.2), PIT, top, '#77797a'); }
  for (const [u, c] of P.AV_COLUMNS) { B.box('wall', u - .55, u + .55, A, top, c - .55, c + .55, '#eceee9'); if (Math.round(u) % 3 === 0) signs.place(B, u, A + 2.6, c - .6, 'u', .4, 'Bologna Centrale AV', { one: true }); }
  for (const [u, c, f] of P.AV_BENCHES) bench(B, u, c, A, f);
  for (const S of P.TO_TRAINS) { flight(B, S, 'wall', 'free'); shaft(B, S, top); }
  train(B, -205, 146.2, 8);
  return B;
}

// a high speed train standing at the platform: red, with the dark window band and a long nose at each end
export function train(B, u0, d, cars, base = PIT + .28, col = '#b3121b') {
  const L = 25, sec = [[-1.4, .25, col], [-1.48, 1.1, '#e6e6e6'], [-1.48, 1.35, col], [-1.46, 2.0, '#14161a'], [-1.4, 2.75, col], [-1.15, 3.5, '#9a9ea4'], [-.6, 3.95, '#9a9ea4'], [.6, 3.95, '#9a9ea4'], [1.15, 3.5, col], [1.4, 2.75, '#14161a'], [1.46, 2.0, col], [1.48, 1.35, '#e6e6e6'], [1.48, 1.1, col], [1.4, .25, '#222']];
  const ring = (u, k, drop = 0) => sec.map(([z, y]) => [u, base + .25 + (y - .25) * (y > 1.3 ? k : 1) - drop, d + z * (.35 + .65 * k)]);
  const skin = (a, b) => { for (let i = 0; i < sec.length; i++) { const j = (i + 1) % sec.length; B.quad('plain', a[i], b[i], b[j], a[j], sec[i][2]); } };
  const cap = a => { for (let i = 0; i < sec.length / 2 - 1; i++) B.quad('plain', a[i], a[i + 1], a[sec.length - 2 - i], a[sec.length - 1 - i], '#0f1114'); };
  for (let c = 0; c < cars; c++) {
    let a = u0 + c * (L + .7), b = a + L; const first = c === 0, last = c === cars - 1;
    if (first) { const n = [ring(a, .25), ring(a + 2.5, .55), ring(a + 7, 1)]; cap(n[0]); skin(n[0], n[1]); skin(n[1], n[2]); a += 7; }
    if (last) { const n = [ring(b - 7, 1), ring(b - 2.5, .55), ring(b, .25)]; skin(n[0], n[1]); skin(n[1], n[2]); cap(n[2]); b -= 7; }
    const A0 = ring(a, 1), B0 = ring(b, 1); skin(A0, B0); if (!first) cap(A0); if (!last) cap(B0);
    for (const w of [u0 + c * (L + .7) + 4, u0 + c * (L + .7) + L - 4]) B.box('plain', w - 1.7, w + 1.7, base - .05, base + .45, d - 1.1, d + 1.1, '#17181a');
  }
}
