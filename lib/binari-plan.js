// Bologna Centrale beyond the station building: platforms, underpasses, the Kiss&Ride street and the Alta Velocita
// station. Positions come from the indoor mapping of OpenStreetMap, levels from RFI's description (Kiss&Ride -7 m, hall
// -15 m, tracks -23 m). Everything is in the frame of lib/station-plan.js: u east along the facade, d north across the
// tracks, y up from the level of the street.
import { at, local, HALL_STAIR } from './station-plan.js';
export { at, local };

export const LEVEL = { top: .75, under: -4.2, kiss: -7.5, hall: -15, av: -23, pit: -24.1 };
const { top: TOP, under: U, kiss: K, hall: H, av: A, pit: PIT } = LEVEL;

// ---- platforms on the surface: [name, centre d, width, u0, u1, label]
export const ISLANDS = [
  { c: 42.7, w: 8.4, u0: -243, u1: 130, tracks: '3 · 4' }, { c: 62.2, w: 8.4, u0: -243, u1: 72, tracks: '6 · 7' },
  { c: 78.2, w: 8.4, u0: -243, u1: 72, tracks: '8 · 9' }, { c: 94.3, w: 8.4, u0: -240, u1: 75, tracks: '10 · 11' },
];
export const WEST = [ { c: 6.9, w: 8, u0: -360, u1: -118, tracks: '2 · 3 Ovest' }, { c: -9.1, w: 8, u0: -345, u1: -120, tracks: '4 · 5 Ovest' }, { c: -23, w: 4.6, u0: -330, u1: -135, tracks: '6 · 7 Ovest' } ];
export const EAST = [ { c: 14.6, w: 8, u0: 262, u1: 450, tracks: '1 · 2 Est' }, { c: -.3, w: 4, u0: 296, u1: 440, tracks: '3 · 4 Est' } ];
export const FIRST = { c: 23, w: 8, u0: -230, u1: 200, tracks: '1' };           // platform 1, behind the station building

// ---- the edges of the platforms, [u, d0, d1], 1.65 m clear of the real tracks on either side (data/rail.json): the
// stubs splay and slant, and here and there a through track comes closer than the plan above
const EDGES = {
  '3 · 4': [[-246,38.5,46.9],[-91,38.41,46.81],[-31,38.4,46.67],[124,38.96,47.2],[133,39,47.11]],
  '6 · 7': [[-246,57.99,66.39],[-31,57.87,66.18],[14,58,66.4],[75,58.17,66.55]],
  '8 · 9': [[-246,73.87,82.27],[44,74.08,82.48],[69,74.18,82.49],[75,74.21,82.1]],
  '2 · 3 Ovest': [[-363,5.35,10.98],[-328,3.53,11.23],[-318,3.09,11.09],[-313,2.9,10.9],[-115,2.9,10.9]],
  '4 · 5 Ovest': [[-348,-9.26,-3.5],[-323,-10.97,-4.6],[-288,-12.96,-5.13],[-278,-13.14,-5.14],[-188,-13.36,-5.43],[-133,-13.27,-5.55],[-128,-13.1,-5.1],[-117,-13.1,-5.1]],
  '6 · 7 Ovest': [[-333,-21.77,-18.34],[-303,-23.74,-20.11],[-288,-24.55,-20.72],[-273,-25.14,-20.96],[-248,-25.52,-20.99],[-183,-25.53,-20.93],[-132,-25.45,-20.85]],
  '1 · 2 Est': [[259,12.85,22.01],[369,8.44,16.93],[424,5.66,13.05],[453,4.07,10.49]],
  '3 · 4 Est': [[293,.17,4.5],[388,-3.82,-.14],[443,-5.97,-2.61]],
};
for (const p of [...ISLANDS, ...WEST, ...EAST]) p.e = EDGES[p.tracks];
const edge = (p, u, k) => { const e = p.e; if (!e) return p.c + (k - 1.5) * p.w; let i = 1; while (i < e.length - 1 && e[i][0] < u) i++; const a = e[i - 1], b = e[i], f = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0]))); return a[k] + (b[k] - a[k]) * f; };
export const edge0 = (p, u) => edge(p, u, 1), edge1 = (p, u) => edge(p, u, 2), mid = (p, u) => (edge(p, u, 1) + edge(p, u, 2)) / 2;

// ---- lifts, where OpenStreetMap has highway=elevator (lib/station-lifts.js draws and works them). Centre of the cabin,
// the floors from the top one down: y, the side the door looks to ('+u' '-u' '+d' '-d'), surface: in the open
export const CAB = { half: 1.15, wall: .1, door: .6, high: 2.4 };
export const LIFTS = [
  { u: -.55, d: 13.05, stops: [{ y: 0, dir: '+u', name: 'Atrio', surface: 'atrium' }, { y: U, dir: '-u', name: 'Sottopassaggio' }] },
  ...ISLANDS.map(p => ({ u: -7.6, d: p.c, stops: [{ y: TOP, dir: '+u', name: `Binari ${p.tracks}`, surface: 'platform' }, { y: U, dir: '-u', name: 'Sottopassaggio' }] })),
  { u: -52.5, d: 150.5, stops: [{ y: 0, dir: '-d', name: 'via de\' Carracci', surface: 'street' }, { y: K, dir: '-d', name: 'Kiss & Ride' }, { y: H, dir: '-d', name: 'Sala Alta Velocità' }] },
  ...[124, 138.5].map(d => ({ u: -46.6, d, stops: [{ y: H, dir: '+u', name: 'Sala Alta Velocità' }, { y: A, dir: '+u', name: 'Binari 16–19' }] })),
];
// where the lining of an underpass opens for the way to a lift: the corridor wall at u, from d0 to d1
export const LIFT_GAPS = [{ u: -9, d0: 11.9, d1: 14.2 }, ...ISLANDS.map(p => ({ u: -9, d0: p.c - CAB.half, d1: p.c + CAB.half }))];

// ---- underpasses: corridor centre, extent along d
export const CORRIDORS = [ { id: 'est', u: -12, d0: 5.5, d1: 106, half: 3 }, { id: 'centro', u: -97, d0: -29, d1: 106, half: 3 }, { id: 'ovest', u: -177, d0: -30, d1: 100, half: 3 } ];
export const UNDER_H = 2.9;

// ---- stairs. axis 'u' or 'd'; from the low end (a0, y0) to the high end (a1, y1); b0..b1 across; surf: opens in a platform
export const STAIRS = [];
const stair = o => (STAIRS.push(o), o);
const platforms = [FIRST, ...ISLANDS];
// each corridor climbs to each island (and to platform 1) by one stair running along the platform
for (const [ci, side] of [[0, -1], [1, -1], [2, 1]]) {
  const C = CORRIDORS[ci], list = ci === 2 ? [...platforms, WEST[0], WEST[1]] : platforms;
  for (const p of list) {
    const c = p === FIRST ? (ci === 2 ? 22.2 : 23.1) : p.c, from = C.u + side * C.half;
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

// ---- escalators, where OpenStreetMap has steps with conveying=*: the two sides of a flight move (up on the right of whoever
// climbs), what is left between them is a fixed stair. S.esc: [b0, b1, 1 up | -1 down]
export const BELT = .75;                      // m/s, added to whoever stands or walks on it
export const ESCALATORS = [], RAILS = [];
const escalate = (S, w) => { const up = Math.sign(S.a1 - S.a0), right = S.axis === 'u' ? -up : up, low = [S.b0, S.b0 + w], high = [S.b1 - w, S.b1];
  S.esc = [[...(right > 0 ? high : low), 1], [...(right > 0 ? low : high), -1]]; ESCALATORS.push(S);
  const [p, q] = [Math.min(S.a0, S.a1) + .4, Math.max(S.a0, S.a1) - .4], n = Math.ceil((q - p) / 1.5);      // the balustrades, in pieces that can be blown away
  for (const b of new Set(S.esc.flatMap(l => [l[0], l[1]]).filter(b => b > S.b0 + .05 && b < S.b1 - .05).map(b => Math.round(b * 100) / 100)))
    for (let k = 0; k < n; k++) RAILS.push({ S, b, lo: p + (q - p) * k / n, hi: p + (q - p) * (k + 1) / n, off: false }); };
for (const S of STAIRS) if (S.surf && S.corridor === 1 && ISLANDS.includes(S.platform)) escalate(S, 1.3);
for (const S of TO_HALL) escalate(S, 1.25);
for (const S of TO_TRAINS) escalate(S, 1.15);
escalate(CARRACCI, 1.4);
for (const S of DOWN) if (S.corridor !== 'ovest') escalate(S, 1.2);
// the speed (along u, along d) the escalator under (u, d, y) gives, or null; the same array every time
const carried = [0, 0];
export function belt(u, d, y) {
  for (let i = 0; i < ESCALATORS.length; i++) { const S = ESCALATORS[i], along = S.axis === 'u' ? u : d, across = S.axis === 'u' ? d : u, up = Math.sign(S.a1 - S.a0), s = (along - S.a0) * up;
    if (across < S.b0 || across > S.b1 || s < -.5 || s > Math.abs(S.a1 - S.a0) + (S.surf ? .9 : .5) || Math.abs(stairY(S, along) - y) > .35) continue;
    for (let k = 0; k < S.esc.length; k++) { const l = S.esc[k]; if (across > l[0] && across < l[1]) { const v = BELT * l[2] * up; carried[0] = S.axis === 'u' ? v : 0; carried[1] = S.axis === 'u' ? 0 : v; return carried; } }
  }
  return null;
}
// is a balustrade there for somebody of radius r
function railed(u, d, y, r) {
  for (let i = 0; i < RAILS.length; i++) { const R = RAILS[i], S = R.S, along = S.axis === 'u' ? u : d, across = S.axis === 'u' ? d : u;
    if (!R.off && along > R.lo && along < R.hi && Math.abs(across - R.b) < r && Math.abs(stairY(S, along) - y) < 1) return true; }
  return false;
}
export function breakRails(u, d, y, r) {
  let n = 0;
  for (const R of RAILS) { const S = R.S, along = S.axis === 'u' ? u : d, across = S.axis === 'u' ? d : u;
    if (!R.off && Math.abs(across - R.b) < r && along > R.lo - r && along < R.hi + r && Math.abs(stairY(S, along) + .5 - y) < r + .6) { R.off = true; n++; } }
  return n;
}

// the glazed entrance hall on via de' Carracci (lib/station-carracci.js), on the footprint of the map's block that it
// replaces (OSM way 447910981, u -97 to 6, doors at u -67, -45 and -14). Its front stops at the pavement: the real one
// reaches d 162, but the game's street is wider than the real one
export const ENTRANCE = { u0: -97, u1: 6, d0: 141.5, d1: 159, doors: [-70, -45, -14] };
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
// ---- machines and street furniture of the lower levels (lib/station-av-fit.js draws them): [kind, u, d, y, side the
// front looks to]. SIZE: width of the front, depth, height
export const SIZE = { tvm: [.95, .7, 1.85], itv: [.95, .7, 1.85], val: [.32, .26, 1.4], bin: [1.3, .45, 1.05], vend: [1.15, .8, 1.95], totem: [.75, .22, 2.3], sos: [.42, .3, 1.6], cassa: [.8, .5, 1.7] };
export const FITTINGS = [];
const fit = (kind, u, d, y, face) => { const [w, t] = SIZE[kind]; FITTINGS.push([kind, u, d, y, face]); if (face[1] === 'u') block(u, d, t, w, y); else block(u, d, w, t, y); };
// hall: machines along the north side, stampers at the heads of the ways down to the trains
for (const u of [-48, -46.6, -45.2, -43.8, -42.4]) fit('tvm', u, 155, H, '-d');
for (const u of [-40.4, -39]) fit('itv', u, 155, H, '-d');
for (const [u, d] of [[-20.3, 121.4], [-20.3, 141.4], [-101.7, 121.4], [-101.7, 141.4]]) fit('val', u, d, H, u > -60 ? '+u' : '-u');
for (const [u, d] of [[-86, 144], [-56, 124], [-24, 134], [-124, 134], [-70, 141]]) fit('bin', u, d, H, '-d');
for (const u of [-92, -90.6]) fit('vend', u, 154.6, H, '-d');
fit('totem', -70, 131, H, '+u'); fit('totem', -28, 128, H, '-u'); fit('sos', -96, 155.2, H, '-d');
// platforms: beside the benches and between the columns
for (const [c, f] of [[124, 1], [138.5, -1]]) {
  for (const [u, i] of AV_BENCHES.filter(b => b[1] === c).map((b, i) => [b[0], i])) if (i % 2 === 0 && !TO_TRAINS.some(S => { const [p, q] = span(S); return u > p - 6 && u < q + 6; })) fit('bin', u + 2.4, c, A, f > 0 ? '+d' : '-d');
  for (const u of [-143, 38]) { fit('vend', u, c, A, f > 0 ? '+d' : '-d'); fit('sos', u + 1.4, c, A, f > 0 ? '+d' : '-d'); }
  fit('val', -12, c - 1.2, A, '+u'); fit('val', -110, c + 1.2, A, '-u'); fit('totem', -62, c, A, '+u');
}
// underpasses: against the walls, where no stair, lift or hoarding is
{ const KINDS = ['tvm', 'vend', 'bin', 'val', 'tvm', 'sos', 'bin', 'vend']; let k = 0;
  for (const C of CORRIDORS) for (let d = C.d0 + 9 + 15; d < C.d1 - 6; d += 24) for (const side of [-1, 1]) {
    const wall = C.u + side * C.half;
    if (STAIRS.some(S => S.surf && S.axis === 'u' && Math.abs(S.a0 - wall) < .1 && Math.abs((S.b0 + S.b1) / 2 - d) < 3.2) || LIFT_GAPS.some(G => Math.abs(G.u - wall) < .1 && G.d0 < d + 2 && G.d1 > d - 2)) continue;
    const kind = KINDS[k++ % KINDS.length], n = kind === 'tvm' ? 2 : 1;
    for (let i = 0; i < n; i++) fit(kind, wall - side * (SIZE[kind][1] / 2 + .03), d + i * 1.1, U, side > 0 ? '-u' : '+u');
  } }
// Kiss&Ride: the machines of the car park at the foot of the ways from the underpasses, and a few bins
for (const S of DOWN) fit('cassa', S.b1 + 1.4, 112.4, K, '+d');
for (const u of [-150, -78, -18]) fit('bin', u, 120.5, K, '+d');
// the shops of the hall along its south side: [u0, u1, which]; the counter stands in the way, one walks round its ends
export const HALL_SHOPS = [[-110.5, -99.5, 'chef'], [-82, -72, 'club'], [-12.5, -1.5, 'lounge']];
for (const [a, b] of HALL_SHOPS) block((a + b) / 2, 116.6, b - a - 3, .7, H);

// Taxi rank on the south side of the lane and cars left on the other one, all heading east as the one-way lane does.
// They are real vehicles of the game (layers/binari.js puts them there), so they block whoever walks as vehicles do
export const PARKED = [];
for (const u of [-150, -112, -74, -20, 6]) PARKED.push([u, 137.6]);

// ---- the ways in and out for vehicles, as OpenStreetMap maps them. In: from via Domenico Svampa (ways 316680826,
// 377463336, 377463335) and by the two ramps of the north-south axis (447910993, 447910999, 447911003, 447910996), one
// from the Bovi Campeggi side and one from via de' Carracci. Out: private cars go east in a tunnel past the car park and
// come up beside via Sebastiano Serlio (447911002, 148808937, 148808938); taxis and hired cars have their own ramp up to
// via de' Carracci (447910997, 447910990). A branch is a list of points [u, d, depth (0 ground, 1 Kiss&Ride level), open to
// the sky on the stretch that ends here]; each becomes segments [from, to, depth from, depth to, half width, open] with
// the branch in `g`. Branches part and meet only at full depth, so there is never a doubt about the height.
const branch = (g, pts, w = 3.6) => pts.slice(1).map((p, i) => { const a = pts[i]; return Object.assign([[a[0], a[1]], [p[0], p[1]], a[2], p[2], w, !!p[3]], { g }); });
export const BRANCHES = [
  branch('west', [[-368.4, 261, 0], [-366.1, 256.4, .048, 1], [-362.5, 252.7, .096, 1], [-355.9, 250.7, .16, 1], [-346.5, 250.2, .248, 1], [-312, 250.4, .569, 1], [-301, 249.3, .672, 1], [-292, 245.4, .763, 1], [-286.8, 238.6, .843, 1], [-284.6, 230, .925, 1], [-284, 222, 1, 1],
    [-284, 142, 1], [-282.7, 137, 1], [-279, 133.3, 1], [-274, 132, 1], [-190, 132, 1]]),
  branch('ns-south', [[-487, -85, 0], [-480, -73, .1, 1], [-475, -58, .24, 1], [-472, -45, .38, 1], [-471, -21, .62, 1], [-469, 20, .9], [-469, 40, 1], [-469, 110, 1], [-468, 126, 1], [-464, 129, 1], [-457, 131, 1], [-449, 132, 1], [-360, 132, 1], [-274, 132, 1]]),
  branch('ns-north', [[-451, 269, 0], [-460, 234, .31, 1], [-469, 198, .62, 1], [-469, 181, .8], [-469, 160, 1], [-469, 140, 1], [-468, 138, 1], [-466, 136, 1], [-464, 134, 1], [-460, 133, 1], [-449, 132, 1]]),
  branch('taxi', [[40, 132, 1], [44, 132, 1], [68, 141, 1], [94, 145.5, .65, 1], [110, 147.5, .4, 1], [124, 149, .2, 1], [137, 153.5, 0, 1]]),
  branch('serlio', [[44, 132, 1], [144, 131, 1], [245, 131, 1], [267, 137, 1], [308, 152, 1], [402, 154, .92], [490, 162, .8], [550, 178, .7], [575, 190, .6], [596, 206, .48, 1], [615, 232, .28, 1], [628, 264, .08, 1], [631, 289, 0, 1]]),
];
export const DRIVE = BRANCHES.flat();
export function segment(s, u, d) {             // where (u, d) lies along a segment: [distance to its axis, fraction]
  const [[au, ad], [bu, bd]] = s, x = bu - au, y = bd - ad, l = x * x + y * y, f = Math.max(0, Math.min(1, ((u - au) * x + (d - ad) * y) / l));
  return [Math.hypot(u - au - f * x, d - ad - f * y), f];
}
export const driveAt = (u, d, m = 0) => { let best = null, bd = 1e9; for (const s of DRIVE) { const [q, f] = segment(s, u, d); if (q < s[4] + m && q < bd) { bd = q; best = { s, f, t: s[2] + (s[3] - s[2]) * f }; } } return best; };
export const inKiss = (u, d) => u > KISS.u0 && u < KISS.u1 && d > KISS.d0 && d < KISS.d1;
export const GROUND = new Map();              // height of the ground over each end of an open ramp, set by the layer
export const rampY = q => { const top = GROUND.get(q.s.g) ?? 0; return top + (K - top) * q.t; };
// is (x, z) of the world in one of the open trenches: nothing of the street (traffic, parked cars, lamps) stands there
export const trench = (x, z, m = .5) => { const [u, d] = local(x, z); return !!driveAt(u, d, m)?.s[5]; };
// From how far the top of a way up is in sight. Read by layers/binari.js to draw what is above, and by test/piani.mjs
export const SIGHT = 12;
export const seesUp = (S, u, d, y) => { if (!S.surf && !S.street) return false; const f = footprint(S); return u > f[0] - SIGHT && u < f[1] + SIGHT && d > f[2] - SIGHT && d < f[3] + SIGHT && y > S.y0 - .8 && y < S.y1 + .8; };
export const trenchNear = (u, d) => DRIVE.some(s => s[5] && segment(s, u, d)[0] < s[4] + SIGHT);
// the ramps are walkable too. The height is that of the nearest line: taken segment by segment, the flat end of one would
// hold the walker up for a few metres past it and then drop them
for (const s of DRIVE) { const [[au, ad], [bu, bd]] = s, w = s[4]; AREAS.push({ u0: Math.min(au, bu) - w, u1: Math.max(au, bu) + w, d0: Math.min(ad, bd) - w, d1: Math.max(ad, bd) + w, inside: (u, d) => segment(s, u, d)[0] < w, y: (u, d) => rampY(driveAt(u, d)) }); }

// floors added by other layers (the door sills of the trains underground); what comes back can be moved or put away
export const floorArea = (u0, u1, d0, d1, y) => { rect(u0, u1, d0, d1, y); return AREAS[AREAS.length - 1]; };
const inHole = (a, u, d) => a.holes?.some(h => u > h[0] && u < h[1] && d > h[2] && d < h[3]);
export function floorAt(u, d, near) {
  // between a platform and its tracks one steps a little over a metre; anywhere else only what a stair asks
  const down = near > PIT - .2 && near < A + .2;
  let best = null, gap = 1e9;
  for (const a of AREAS) if (u >= a.u0 && u <= a.u1 && d >= a.d0 && d <= a.d1) { if (inHole(a, u, d) || a.inside && !a.inside(u, d)) continue; const y = typeof a.y === 'function' ? a.y(u, d) : a.y, g = Math.abs(y - near);
    if (g < gap && g < (down && (y === PIT || y === A) ? 1.2 : .75)) { gap = g; best = y; } }
  return best;
}
// is there a floor (or a stair) at about this height here, edges included: what holds people is never broken
export function floorNear(u, d, y, tol = .3) {
  for (const a of AREAS) if (u >= a.u0 - .2 && u <= a.u1 + .2 && d >= a.d0 - .2 && d <= a.d1 + .2 && !inHole(a, u, d) && Math.abs((typeof a.y === 'function' ? a.y(u, d) : a.y) - y) < tol) return true;
  return false;
}
// the floor something falling from (u, d, y) lands on, or null
export function floorBelow(u, d, y) {
  let floor = null;
  for (const a of AREAS) if (u >= a.u0 && u <= a.u1 && d >= a.d0 && d <= a.d1) { if (inHole(a, u, d) || a.inside && !a.inside(u, d)) continue; const f = typeof a.y === 'function' ? a.y(u, d) : a.y; if (f <= y + .2 && (floor === null || f > floor)) floor = f; }
  return floor;
}
// for what flies down below (rockets): is (u, d, y) free air? The floor under it, or null in a wall, a pillar, a floor or a roof
export function airAt(u, d, y) {
  let floor = -1e9;
  for (const a of AREAS) if (u >= a.u0 && u <= a.u1 && d >= a.d0 && d <= a.d1) { if (inHole(a, u, d) || a.inside && !a.inside(u, d)) continue; const f = typeof a.y === 'function' ? a.y(u, d) : a.y; if (f <= y + .2 && f > floor) floor = f; }
  if (y < floor + .04 || y - floor > (floor < -20 ? 8 : floor < -12 ? 7 : 3.8) && !driveAt(u, d, .5)?.s[5]) return null;
  for (const b of BLOCKS) if (Math.abs(b[4] - floor) < 1 && y - b[4] < 3 && u > b[0] && u < b[1] && d > b[2] && d < b[3]) return null;
  return floor;
}
export function canStand(u, d, y, r = .28, rails = true) {
  if (rails && railed(u, d, y, r)) return false;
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
