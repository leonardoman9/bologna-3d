// Bologna Centrale beyond the station building: platforms, underpasses, the Kiss&Ride street and the Alta Velocita
// station. Positions come from the indoor mapping of OpenStreetMap, levels from RFI's description (Kiss&Ride -7 m, hall
// -15 m, tracks -23 m). Everything is in the frame of lib/station-plan.js: u east along the facade, d north across the
// tracks, y up from the level of the street.
import { at, local, HALL_STAIR } from './station-plan.js';
export { at, local };

export const LEVEL = { top: .3, under: -4.2, kiss: -7.5, hall: -15, av: -23, pit: -24.1 };
const { top: TOP, under: U, kiss: K, hall: H, av: A, pit: PIT } = LEVEL;

// ---- platforms on the surface: [name, centre d, width, u0, u1, label]
export const ISLANDS = [
  { c: 42.7, w: 8.4, u0: -243, u1: 130, tracks: '3 · 4' }, { c: 62.2, w: 8.4, u0: -243, u1: 72, tracks: '6 · 7' },
  { c: 78.2, w: 8.4, u0: -243, u1: 72, tracks: '8 · 9' }, { c: 94.3, w: 8.4, u0: -240, u1: 75, tracks: '10 · 11' },
];
export const WEST = [ { c: 6.9, w: 8, u0: -360, u1: -118, tracks: '2 · 3 Ovest' }, { c: -9.1, w: 8, u0: -345, u1: -120, tracks: '4 · 5 Ovest' }, { c: -23, w: 4.6, u0: -330, u1: -135, tracks: '6 · 7 Ovest' } ];
export const EAST = [ { c: 14.5, w: 7.6, u0: 262, u1: 450, tracks: '1 · 2 Est' }, { c: .6, w: 4.4, u0: 296, u1: 440, tracks: '3 · 4 Est' } ];
export const FIRST = { c: 23, w: 8, u0: -230, u1: 200, tracks: '1' };           // platform 1, behind the station building

// ---- underpasses: corridor centre, extent along d
export const CORRIDORS = [ { id: 'est', u: -12, d0: 14.5, d1: 106, half: 3 }, { id: 'centro', u: -97, d0: -29, d1: 106, half: 3 }, { id: 'ovest', u: -177, d0: -30, d1: 100, half: 3 } ];
export const UNDER_H = 2.9;

// ---- stairs. axis 'u' or 'd'; from the low end (a0, y0) to the high end (a1, y1); b0..b1 across; surf: opens in a platform
export const STAIRS = [];
const stair = o => (STAIRS.push(o), o);
const platforms = [FIRST, ...ISLANDS];
// each corridor climbs to each island (and to platform 1) by one stair running along the platform
for (const [ci, side] of [[0, -1], [1, -1], [2, 1]]) {
  const C = CORRIDORS[ci], list = ci === 2 ? [...platforms, WEST[0], WEST[1]] : platforms;
  for (const p of list) {
    const c = p === FIRST ? (ci === 2 ? 22.2 : 23.4) : p.c, from = C.u + side * C.half;
    stair({ axis: 'u', a0: from, a1: from + side * 10.5, b0: c - 1.3, b1: c + 1.3, y0: U, y1: TOP, surf: true, corridor: ci, platform: p });
  }
}
// and one straight from the entrance hall
export const FROM_HALL = stair({ axis: 'u', a0: HALL_STAIR.a0, a1: HALL_STAIR.a1, b0: HALL_STAIR.d0, b1: HALL_STAIR.d1, y0: U, y1: 0, surf: true, indoor: true });
// Piazzale Ovest: the stair down from the middle of its hall (OSM way 322432084) and the passage that runs from its foot
// west to the central underpass (ways 322432083, 447915604)
export const OVEST_STAIR = stair({ axis: 'u', a0: -50, a1: -41.9, b0: -29.12, b1: -23.88, y0: U, y1: 0, surf: true, indoor: true });
export const PASSAGE = { u0: -94.5, u1: -50, d0: -29, d1: -24 };
// underpasses to the Kiss&Ride street
export const DOWN = CORRIDORS.map(C => stair({ axis: 'd', a0: 112, a1: C.d1, b0: C.u - 2, b1: C.u + 2, y0: K, y1: U, corridor: C.id }));
// Kiss&Ride to the Alta Velocita hall, hall to the trains
export const TO_HALL = [ stair({ axis: 'u', a0: -46, a1: -30, b0: 115, b1: 119.4, y0: H, y1: K, upper: 'kiss', lower: 'hall' }), stair({ axis: 'u', a0: -120, a1: -136, b0: 115, b1: 119.4, y0: H, y1: K, upper: 'kiss', lower: 'hall' }) ];
export const TO_TRAINS = [];
for (const c of [124, 138.5]) { TO_TRAINS.push(stair({ axis: 'u', a0: -39, a1: -22, b0: c - 1.6, b1: c + 1.6, y0: A, y1: H, upper: 'hall', lower: 'av' })); TO_TRAINS.push(stair({ axis: 'u', a0: -83, a1: -100, b0: c - 1.6, b1: c + 1.6, y0: A, y1: H, upper: 'hall', lower: 'av' })); }
// and up to via de' Carracci, on the north side of the tracks
export const CARRACCI = stair({ axis: 'd', a0: 142.5, a1: 155.5, b0: -43, b1: -37, y0: K, y1: 0, surf: true, lower: 'kiss', street: true });

// the glazed entrance hall on via de' Carracci, on the footprint of the map's block that it replaces
// its front stops at the pavement of via de' Carracci (the real building, OSM way 447910981, reaches d 162; the game's
// street is wider than the real one)
export const ENTRANCE = { u0: -96, u1: 4, d0: 141.5, d1: 159, h: 4.6, doors: [-70, -40, -12] };
export const KISS = { u0: -190, u1: 40, d0: 112, d1: 158, road: [124, 140], h: 3.6 };
export const HALL = { u0: -150, u1: 10, d0: 114, d1: 156, h: 5.2 };
export const AV = { u0: -260, u1: 92, platforms: [[120, 128], [134, 143]], pits: [[113.5, 120], [128, 134], [143, 149.5]], tracks: [118.35, 129.65, 132.35, 144.65], h: 6 };

// ---- where one can stand underground: [u0, u1, d0, d1, y or function, holes]
const AREAS = [];
const rect = (u0, u1, d0, d1, y, holes) => AREAS.push({ u0: Math.min(u0, u1), u1: Math.max(u0, u1), d0: Math.min(d0, d1), d1: Math.max(d0, d1), y, holes });
for (const C of CORRIDORS) rect(C.u - C.half, C.u + C.half, C.d0, C.d1, U);
rect(PASSAGE.u0, PASSAGE.u1, PASSAGE.d0, PASSAGE.d1, U);
export const span = S => [Math.min(S.a0, S.a1), Math.max(S.a0, S.a1)];
export const footprint = S => S.axis === 'u' ? [...span(S), S.b0, S.b1] : [S.b0, S.b1, ...span(S)];
export const stairY = (S, a) => S.y0 + (S.y1 - S.y0) * Math.max(0, Math.min(1, (a - S.a0) / (S.a1 - S.a0)));
for (const S of STAIRS) {
  const [p, q] = span(S), up = Math.sign(S.a1 - S.a0);
  // the flight plus a short flat landing at each end, so that one can step off it
  const lo = Math.min(p, S.a0 - up * .6), hi = Math.max(q, S.a0 - up * .6);
  const f = S.axis === 'u' ? (u => stairY(S, u)) : ((u, d) => stairY(S, d));
  if (S.axis === 'u') rect(lo, hi, S.b0 + .12, S.b1 - .12, f); else rect(S.b0 + .12, S.b1 - .12, lo, hi, f);
  if (S.surf) { const e0 = S.a1 - up * .1, e1 = S.a1 + up * 1.4; if (S.axis === 'u') rect(e0, e1, S.b0 + .12, S.b1 - .12, () => S.y1); else rect(S.b0 + .12, S.b1 - .12, e0, e1, () => S.y1); }
}
// a flight takes up room on both floors it joins: the upper one is open only at the top of it, the lower one at its foot
const cut = (S, end) => { const r = footprint(S), i = S.axis === 'u' ? 0 : 2, up = S.a1 > S.a0; if ((end === 'top') === up) r[i + 1] -= .5; else r[i] += .5; return r; };
const holesOf = (upper, lower) => [...STAIRS.filter(S => S.upper === upper).map(S => cut(S, 'top')), ...STAIRS.filter(S => S.lower === lower).map(S => cut(S, 'foot'))];
rect(KISS.u0, KISS.u1, KISS.d0, KISS.d1, K, holesOf('kiss', 'kiss'));
rect(HALL.u0, HALL.u1, HALL.d0, HALL.d1, H, holesOf('hall', 'hall'));
for (const [d0, d1] of AV.platforms) rect(AV.u0, AV.u1, d0, d1, A, holesOf(null, 'av'));
// one can get down on the tracks and climb back: an edge one cannot cross, with nothing standing there, is an invisible wall.
// The trains standing there make their own holes in these floors
export const PIT_HOLES = [];
for (const [d0, d1] of AV.pits) rect(AV.u0 - 30, AV.u1 + 30, d0, d1, PIT, PIT_HOLES);
for (const [d0, d1] of AV.platforms) for (const [u0, u1] of [[AV.u0 - 30, AV.u0], [AV.u1, AV.u1 + 30]]) rect(u0, u1, d0, d1, PIT);

// ---- furniture in the way: [u0, u1, d0, d1, y]
export const BLOCKS = [];
export const block = (u, d, w, t, y) => BLOCKS.push([u - w / 2, u + w / 2, d - t / 2, d + t / 2, y]);
// the walls that close the two platforms at their ends, seen from the platform and from the ballast below
for (const [d0, d1] of AV.platforms) for (const u of [AV.u0, AV.u1]) for (const y of [A, PIT]) block(u, (d0 + d1) / 2, .3, d1 - d0, y);
export const AV_COLUMNS = [];
for (let u = AV.u0 + 14; u < AV.u1 - 4; u += 14) if (!TO_TRAINS.some(S => { const [p, q] = span(S); return u > p - 2.5 && u < q + 2.5; })) for (const c of [124, 138.5]) { AV_COLUMNS.push([u, c]); block(u, c, 1.1, 1.1, A); }
export const AV_BENCHES = [];
for (let u = AV.u0 + 21; u < AV.u1 - 10; u += 28) for (const [c, f] of [[124, 1], [138.5, -1]]) if (!TO_TRAINS.some(S => { const [p, q] = span(S); return u > p - 3 && u < q + 3; })) { AV_BENCHES.push([u, c, f]); block(u, c, 2.4, .8, A); }
// the white piers down the two long sides of the Alta Velocita hall
export const HALL_PIERS = [];
for (let u = HALL.u0 + 10; u < HALL.u1 - 5; u += 14) for (const d of [HALL.d0 + .4, HALL.d1 - .4]) { HALL_PIERS.push([u, d]); block(u, d, 1, 1, H); }
export const HALL_COUNTERS = [[-62, 150, 14, 2.2, 'BIGLIETTERIA · TICKETS'], [-112, 150, 7, 3, 'BAR'], [-14, 150, 7, 3, 'EDICOLA'], [-75, 134, 3, 1, 'INFORMAZIONI']];
for (const [u, d, w, t] of HALL_COUNTERS) block(u, d, w, t, H);
export const HALL_BENCHES = [[-90, 144], [-82, 144], [-60, 124], [-52, 124], [-20, 134], [-128, 134]];
for (const [u, d] of HALL_BENCHES) block(u, d, 3, 1.1, H);
// Taxi rank on the south side of the lane and cars left on the other one, all heading east as the one-way lane does.
// They are real vehicles of the game (layers/binari.js puts them there), so they block whoever walks as vehicles do
export const TAXIS = [], PARKED = [];
for (let u = -168; u < 24; u += 7.4) if (u > -96 || u < -128) TAXIS.push([u, 126.4]);
for (const u of [-150, -112, -74, -20, 6]) PARKED.push([u, 137.6]);

// ---- the way in and out for vehicles, as OpenStreetMap maps it (ways 316680826, 377463336, 377463335, 447911001-4, 447910997,
// 447910990): in from via Domenico Svampa, down a curving ramp behind the new town hall, south under via de' Carracci in a
// tunnel, east through the Kiss&Ride, and up again to via de' Carracci east of the station. The other real entrance, from the
// north-south axis, is not drawn. Segments [from, to, depth at from, depth at to (0 ground, 1 Kiss&Ride level), half width,
// open to the sky]
export const WEST_IN = [
  [[-368.4, 261], [-366.1, 256.4], 0.000, 0.048, 3.6, true],
  [[-366.1, 256.4], [-362.5, 252.7], 0.048, 0.096, 3.6, true],
  [[-362.5, 252.7], [-355.9, 250.7], 0.096, 0.160, 3.6, true],
  [[-355.9, 250.7], [-346.5, 250.2], 0.160, 0.248, 3.6, true],
  [[-346.5, 250.2], [-312, 250.4], 0.248, 0.569, 3.6, true],
  [[-312, 250.4], [-301, 249.3], 0.569, 0.672, 3.6, true],
  [[-301, 249.3], [-292, 245.4], 0.672, 0.763, 3.6, true],
  [[-292, 245.4], [-286.8, 238.6], 0.763, 0.843, 3.6, true],
  [[-286.8, 238.6], [-284.6, 230], 0.843, 0.925, 3.6, true],
  [[-284.6, 230], [-284, 222], 0.925, 1.000, 3.6, true],
  [[-284, 222], [-284, 142], 1, 1, 3.6, false],
  [[-284, 142], [-282.7, 137], 1, 1, 3.6, false],
  [[-282.7, 137], [-279, 133.3], 1, 1, 3.6, false],
  [[-279, 133.3], [-274, 132], 1, 1, 3.6, false],
  [[-274, 132], [-190, 132], 1, 1, 3.6, false],
];
export const DRIVE = [
  ...WEST_IN,
  [[40, 132], [60, 132], 1, 1, 3.6, false], [[60, 132], [88, 143], 1, .62, 3.5, true], [[88, 143], [108, 146], .62, .37, 3.5, true],
  [[108, 146], [124, 149], .37, .17, 3.5, true], [[124, 149], [137, 153.5], .17, 0, 3.5, true],
];
export const WEST_OPEN = WEST_IN.filter(s => s[5]).length;
export function segment(s, u, d) {             // where (u, d) lies along a segment: [distance to its axis, fraction]
  const [[au, ad], [bu, bd]] = s, x = bu - au, y = bd - ad, l = x * x + y * y, f = Math.max(0, Math.min(1, ((u - au) * x + (d - ad) * y) / l));
  return [Math.hypot(u - au - f * x, d - ad - f * y), f];
}
export const driveAt = (u, d, m = 0) => { let best = null, bd = 1e9; for (const s of DRIVE) { const [q, f] = segment(s, u, d); if (q < s[4] + m && q < bd) { bd = q; best = { s, f, t: s[2] + (s[3] - s[2]) * f }; } } return best; };
export const inKiss = (u, d) => u > KISS.u0 && u < KISS.u1 && d > KISS.d0 && d < KISS.d1;
export const GROUND = new Map();              // height of the ground over each end of an open ramp, set by the layer
export const rampY = q => { const top = GROUND.get(q.s[0][0] < 0 ? 'west' : 'east') ?? 0; return top + (K - top) * q.t; };
// the ramps are walkable too
for (const s of DRIVE) { const [[au, ad], [bu, bd]] = s, w = s[4]; AREAS.push({ u0: Math.min(au, bu) - w, u1: Math.max(au, bu) + w, d0: Math.min(ad, bd) - w, d1: Math.max(ad, bd) + w, inside: (u, d) => segment(s, u, d)[0] < w, y: (u, d) => rampY({ s, t: s[2] + (s[3] - s[2]) * segment(s, u, d)[1] }) }); }

// floors added by other layers (the trains standing underground)
export const floorArea = (u0, u1, d0, d1, y) => rect(u0, u1, d0, d1, y);
const inHole = (a, u, d) => a.holes?.some(h => u > h[0] && u < h[1] && d > h[2] && d < h[3]);
export function floorAt(u, d, near) {
  // between a platform and its tracks one steps a little over a metre; anywhere else only what a stair asks
  const down = near > PIT - .2 && near < A + .2;
  let best = null, gap = 1e9;
  for (const a of AREAS) if (u >= a.u0 && u <= a.u1 && d >= a.d0 && d <= a.d1) { if (inHole(a, u, d) || a.inside && !a.inside(u, d)) continue; const y = typeof a.y === 'function' ? a.y(u, d) : a.y, g = Math.abs(y - near);
    if (g < gap && g < (down && (y === PIT || y === A) ? 1.2 : .75)) { gap = g; best = y; } }
  return best;
}
export function canStand(u, d, y, r = .28) {
  for (const [du, dd] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * .7, r * .7], [-r * .7, r * .7], [r * .7, -r * .7], [-r * .7, -r * .7]]) if (floorAt(u + du, d + dd, y) === null) return false;
  for (const b of BLOCKS) if (Math.abs(b[4] - y) < 1 && u > b[0] - r && u < b[1] + r && d > b[2] - r && d < b[3] + r) return false;
  return true;
}

// Somebody who ended up touching an edge (walked in at the side of a stair mouth, say) is put on the nearest spot where
// one can stand: canStand asks for room all round, so from a spot without it no step in any direction would ever pass
export function settle(u, d, y, reach = 1.5) {
  if (canStand(u, d, y)) return [u, d];
  for (let r = .05; r <= reach; r += .05) for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, U = u + Math.cos(a) * r, D = d + Math.sin(a) * r; if (canStand(U, D, y)) return [U, D]; }
  return [u, d];
}
