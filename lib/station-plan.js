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
  { id: 'edicola', sign: 'EDICOLA · LIBRERIA', u0: WIDTH + WING_STEP, u1: WIDTH + WING_STEP * 5, d0: 4.45, d1: 19, h: 4.9, front: [eastBay(1), eastBay(3)], back: [eastBay(2), eastBay(4)], west: [], east: [] },
];
// the stair from the entrance hall down to the underpass, through a door at the back of the west wall
export const HALL_STAIR = { d0: 16.25, d1: 18.15, a0: -9, a1: .6 };
export const PLATFORM = { d0: 19, d1: 27, roof: 5.25, u0: -230, u1: 200 };

// Generic buildings of the map this model replaces: centre of the outline's bounding box
export const REPLACED = [[27.3, -1342.1], [-7, -1350.75], [62.35, -1337.95], [-34.45, -1344.85], [86.25, -1322.45], [26, -1329.2], [-71.8, -1374], [-65.35, -1329.5]];

// The collision map is built from the city's data before any layer can change it: take out of it (walls, shop fronts and
// all) the blocks that this station draws for itself
export function unbuild(geo, match) {
  const out = new Set(), each = (grid, keep) => { for (const [key, list] of grid.m) grid.m.set(key, list.filter(keep)); };
  each(geo.solid, b => { const xs = b.p[0].map(q => q[0]), zs = b.p[0].map(q => q[1]);
    if (!match((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2)) return true; out.add(b); return false; });
  if (out.size) { each(geo.walls, w => !out.has(w.building)); each(geo.fronts, f => !out.has(f.building)); }
  return out.size;
}
