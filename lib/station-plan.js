// Plan of Bologna Centrale, in the frame of its front: u runs east along the facade from the west corner of the central
// block, d goes in (north, towards the tracks), y is height above the station floor. Outlines follow OpenStreetMap
// (ways 149899620, 149899913, 149900085, 149900230, 149899553); heights and bays are measured on photographs.
export const O = [6.6, -1336.3];
const C = .9830, S = .1832;
export const at = (u, d) => [O[0] + u*C + d*S, O[1] + u*S - d*C];
export const local = (x, z) => [(x - O[0])*C + (z - O[1])*S, (x - O[0])*S - (z - O[1])*C];
export const ROT = -Math.atan2(S, C);                 // rotation.y that turns local x onto +u (local z then points out, towards the square)
export const YAW = -Math.atan2(S, C);                 // player yaw looking straight at the facade

export const WIDTH = 38.55, DEPTH = 19;               // central block
export const AXES = Array.from({ length: 9 }, (_, i) => WIDTH/2 + (i - 4)*3.95);      // nine window axes, seven doors below
export const COLUMNS = [.95, 6.2, 11.45, 16.7, 21.85, 27.1, 32.35, 37.6];
export const PORCH = 5.2;                             // depth of the entrance canopy
export const HALL = 7.2;                              // ceiling of the entrance hall
export const BACK_DOORS = [2, 3, 4, 5, 6].map(i => AXES[i]);
export const WINGS = { west: [-32, 0], east: [WIDTH, 70.5], d: 4.45, h: 8.6 };
export const PAVILIONS = [[-51.6, -32], [70.5, 90]], PAV = { d0: -17, d1: 19, h: 14.8 };
// The second class waiting room, in the west wing, where the bomb went off on 2 August 1980
export const ROOM = { u0: -24.6, u1: -11, d0: 4.45, d1: 19, h: 5.6, front: -12.9, windows: [-17.8, -20.4, -23], back: -23.2, breach: [-19.3, -17.3], plaque: -21.05 };
// The ground-floor rooms one can walk into: outer faces, and the bays that are doors (u on the front and back, d on the sides)
export const PAV_BAYS = [0, 1, 2, 3, 4].map(i => (i + .5) * 19.6 / 5);            // offsets from a pavilion's west corner
export const WING_STEP = 31.95 / 8, eastBay = i => WIDTH + WING_STEP * (i + .5);
export const ROOMS = [
  { id: 'bar-ovest', sign: 'BAR · CAFFÈ', u0: -51.6, u1: -32, d0: -17, d1: -2.6, h: 4.9, front: [-51.6 + PAV_BAYS[1], -51.6 + PAV_BAYS[3]], back: [], west: [], east: [-8] },
  { id: 'bar-est', sign: 'CAFFETTERIA', u0: 70.5, u1: 90, d0: -17, d1: -2.6, h: 4.9, front: [70.5 + PAV_BAYS[1], 70.5 + PAV_BAYS[3]], back: [], west: [-8], east: [] },
  // the two pavilions that reach out to the bus side of the square, and the ground floor of the western palace
  { id: 'caffe-piazzale', sign: 'CAFFÈ DEL PIAZZALE', u0: -51.8, u1: -32, d0: -56.4, d1: -36.4, h: 4.9, front: [-45.9, -38], back: [], west: [], east: [-46.4], kind: 'bar' },
  { id: 'burger', sign: 'BURGER KONG', u0: 70.7, u1: 90.5, d0: -57.6, d1: -36.6, h: 4.9, front: [76.6, 84.6], back: [], west: [-47.1], east: [], kind: 'burger' },
  { id: 'atrio-ovest', sign: 'ATRIO OVEST · BIGLIETTI', u0: -100.6, u1: -64.5, d0: -16, d1: -8.3, h: 4.9, front: [-92.8, -82.55, -72.3], back: [-82.55], west: [-12.1], east: [-12.1], kind: 'atrio' },
  { id: 'polfer', sign: 'POLIZIA FERROVIARIA', u0: -100.6, u1: -92.3, d0: -8.3, d1: 11.7, h: 4.9, front: [], back: [], west: [1.7], east: [1.7], kind: 'polfer' },
  { id: 'servizi', sign: 'BAGNI · DEPOSITO BAGAGLI', u0: -72.8, u1: -64.5, d0: -8.3, d1: 11.7, h: 4.9, front: [], back: [], west: [1.7], east: [1.7], kind: 'servizi' },
  { id: 'sala-ovest', sign: 'SALA D\'ATTESA OVEST', u0: -100.6, u1: -64.5, d0: 11.7, d1: 19.4, h: 4.9, front: [-82.55], back: [-92.8, -72.3], west: [15.5], east: [15.5], kind: 'sala' },
  { id: 'edicola', sign: 'EDICOLA · LIBRERIA', u0: WIDTH + WING_STEP, u1: WIDTH + WING_STEP * 5, d0: 4.45, d1: 19, h: 4.9, front: [eastBay(1), eastBay(3)], back: [eastBay(2), eastBay(4)], west: [], east: [] },
];
// The shops one walks into under the shelter of the west wing, as the real ones: the café beside the central block (two
// arches; it is shallow, the stair to the underpass runs behind it) and the cosmetics shop towards the pavilion
export const ARCADE = [
  { id: 'caffe-ala', sign: 'B-CAFÉ', u0: -9.1, u1: .1, d0: WINGS.d, d1: 7.6, h: 4.6, front: [-6, -2], back: [], west: [], east: [], kind: 'banco', arcade: true },
  { id: 'kika', sign: 'KIKA', u0: -32, u1: -24.5, d0: WINGS.d, d1: 12.5, h: 4.6, front: [-30, -26], back: [], west: [], east: [], kind: 'profumeria', arcade: true },
];
// the stair from the entrance hall down to the underpass, through the steel frame in the middle of the west wall
export const HALL_STAIR = { d0: 7.2, d1: 10.6, a0: -9, a1: .6 };
export const PLATFORM = { d0: 19, d1: 27, roof: 5.25, u0: -230, u1: 200 };

// Generic buildings of the map this model replaces: centre of the outline's bounding box
export const REPLACED = [[27.3, -1342.1], [-7, -1350.75], [62.35, -1337.95], [-34.45, -1344.85], [86.25, -1322.45], [26, -1329.2], [-71.8, -1374], [-65.35, -1329.5],
  [271.42, -1273.6], [263.23, -1294.29]];      // Piazzale Est: its entrance building and the water tower (lib/station-est.js)

// The collision map is built from the city's data before any layer can change it: take out of it (walls, shop fronts and
// all) the blocks that this station draws for itself
export function unbuild(geo, match) {
  const out = new Set(), each = (grid, keep) => { for (const [key, list] of grid.m) grid.m.set(key, list.filter(keep)); };
  each(geo.solid, b => { const xs = b.p[0].map(q => q[0]), zs = b.p[0].map(q => q[1]);
    if (!match((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2)) return true; out.add(b); return false; });
  if (out.size) { each(geo.walls, w => !out.has(w.building)); each(geo.fronts, f => !out.has(f.building)); }
  return out.size;
}

// The western part of the station and the two front pavilions (OSM ways 149900093, 149899858, relations 2020096,
// 2020099, 2020104): outlines squared up. `doors` lists the rooms whose doors are in that house's outer walls
export const PALACE = { u0: -100.6, u1: -64.5, d0: -16, d1: 19.4, h: 12.4, court: [-92.3, -72.8, -8.3, 11.7] };
export const HOUSES = [
  { u0: -51.8, u1: -32, d0: -56.4, d1: -36.4, h: 14.8, room: 'caffe-piazzale' },
  { u0: 70.7, u1: 90.5, d0: -57.6, d1: -36.6, h: 14.8, room: 'burger' },
  { u0: -85.3, u1: -64.5, d0: -54.8, d1: -36.4, h: 8.6 },
  { u0: -124, u1: -101, d0: -55, d1: -36.6, h: 11.4 },
  { u0: -164, u1: -124, d0: -55, d1: -37, h: 8.6 },
  { u0: -101, u1: -64.5, d0: -31, d1: -22.3, h: 6.6, open: true },      // the glazed lantern of the covered forecourt (station-ovest)
];
// Piazzale Ovest: the low hall between the two western pavilions, its five doors to the square (OSM way 149899646, entrance
// at u -32), and the covered forecourt behind it that leads to the western platforms
export const OVEST = { u0: -64.5, u1: -32, d0: -36.4, d1: -17.4, h: 8.6, doors: [0, 1, 2, 3, 4].map(i => -36.4 + 3.8 * (i + .5)), bar: [-45.7, -37.9], side: -58 };
export const GALLERY = { u0: -101, u1: -64.5, d0: -36.4, d1: -16, lantern: [-31, -22.3] };
export const OVEST_EXT = { u0: -64.4, u1: -51.8, d0: -54.7, d1: -36.4, h: 14.8 };
// does a block of the map (by the centre of its box) stand where the western part is rebuilt
export const rebuilt = (x, z) => { const [u, d] = local(x, z); return [...HOUSES, PALACE, OVEST, OVEST_EXT].some(H => u > H.u0 - 1.5 && u < H.u1 + 1.5 && d > H.d0 - 1.5 && d < H.d1 + 1.5); };

// East of the taxi exit on via de' Carracci the elevation model has a mound some 5 m high that the street does not have:
// lib/terrain.js puts in its place an even slope between the ground on either side, before anything is built.
export function level(G) {
  const U0 = 138, U1 = 290, D0 = 100, D1 = 182, FADE = 12, old = Float32Array.from(G.v);
  const sample = (x, z) => { const u = Math.max(0, Math.min(G.w - 1.001, (x - G.x0) / G.s)), v = Math.max(0, Math.min(G.h - 1.001, (z - G.z0) / G.s)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * G.w + i;
    return (old[k] * (1 - a) + old[k + 1] * a) * (1 - b) + (old[k + G.w] * (1 - a) + old[k + G.w + 1] * a) * b; };
  for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) {
    const [u, d] = local(G.x0 + i * G.s, G.z0 + j * G.s); if (u <= U0 || u >= U1 || d <= D0 - FADE || d >= D1 + FADE) continue;
    const west = sample(...at(U0, d)), east = sample(...at(U1, d)), flat = west + (east - west) * (u - U0) / (U1 - U0);
    const k = Math.max(0, Math.min(1, (d - D0 + FADE) / FADE, (D1 + FADE - d) / FADE)), n = j * G.w + i;
    G.v[n] = old[n] + (flat - old[n]) * k;
  }
}
