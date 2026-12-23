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
export const PAVILIONS = [[-51.6, -32], [70.5, 90]], PAV = { d0: -17, d1: 19, h: 11.4 };
// The second class waiting room, in the west wing, where the bomb went off on 2 August 1980
export const ROOM = { u0: -24.6, u1: -11, d0: 4.45, d1: 19, h: 5.6, front: -12.9, windows: [-17.8, -20.4, -23], back: -23.2, breach: [-19.3, -17.3], plaque: -21.05 };
export const PLATFORM = { d0: 19, d1: 27, roof: 5.25, u0: -230, u1: 200 };

// Generic buildings of the map this model replaces: centre of the outline's bounding box
export const REPLACED = [[27.3, -1342.1], [-7, -1350.75], [62.35, -1337.95], [-34.45, -1344.85], [86.25, -1322.45], [26, -1329.2], [-71.8, -1374]];
