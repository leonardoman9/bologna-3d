// Plan of the Autostazione, Piazza XX Settembre (the long-distance bus station, opened 1967; Vignali and Riguzzi).
// Everything comes from OpenStreetMap: the building (relation 19201185), its ground-floor rooms (indoor=room ways),
// the three canopies (building=roof), the 23 bay platforms and the coach lanes. Heights are read off photographs.
//
// Building frame: u runs north along the west front from its south corner, d goes in (east, towards the coach yard).
export const O = [236.2, -1122.6];
const C = .3040, S = .9527;
export const at = (u, d) => [O[0] + u*C + d*S, O[1] - u*S + d*C];
export const local = (x, z) => [(x - O[0])*C - (z - O[1])*S, (x - O[0])*S + (z - O[1])*C];
export const W = 66.45, D = 44.65;          // length of the fronts, depth of the building
export const REC = 5.4;                     // the west ground floor stands back under the cantilevered upper floor
export const HALL_LAMPS = [5, 3.6, 13.15, 26.1];      // the ceiling tubes of the middle of the hall (lib/autostazione-model.js): steps, one of them
export const CEIL = 3.5, TOP = 10.2;        // ground-floor ceiling, roof coping

// The yard is one level terrace (it really is: a wall holds it above Viale Masini and the Montagnola stands over it).
export const Y0 = -16.2;                     // about the level of Viale Masini and the west forecourt
// South edge of the terrace: the foot of the old city wall (OSM way 149876516)
export const WALL = [[298, -1096], [335.8, -1088], [363.8, -1082.3], [444, -1065.7], [470, -1064]];
const TERRACE = [at(-1, -7), at(W + 2, -7), [298.9, -1175], [384.4, -1146], [419, -1131], [460, -1108], [472, -1099], [470, -1064],
  [444, -1065.7], [363.8, -1082.3], [335.8, -1088], [298, -1096], [280, -1107], at(-1.5, 45)];
export function inRing(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0])*(z - p[i][1])/(p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}
export const onTerrace = (x, z) => inRing(x, z, TERRACE);
// lib/terrain.js flattens the 5 m ground grid with this before anything is built
export function level(g) {
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const x = g.x0 + i*g.s, z = g.z0 + j*g.s; if (onTerrace(x, z)) g.v[j*g.w + i] = Y0; }
}

// ---- ground-floor rooms in (u, d): [u0, u1, d0, d1, side the front faces, sign]
export const SHOPS = [
  { u0: 22.1, u1: 33.7, d0: REC, d1: 16.3, face: '+u', name: 'BANCA', kind: 'office', tint: '#2f6b57' },
  { u0: 24.8, u1: 33.7, d0: 16.3, d1: 23.1, face: '+u', name: 'EDICOLA · TABACCHI', kind: 'news', tint: '#27466b' },
  { u0: 20.8, u1: 24.8, d0: 16.4, d1: 23.1, face: '+d', name: 'SERVIZI', kind: 'shutter', tint: '#6c6a66' },
  { u0: 10, u1: 20.8, d0: 16.4, d1: 23.1, face: '+d', name: 'BIGLIETTI PULLMAN', kind: 'office', tint: '#8c2f2a' },
  { u0: 17.3, u1: 21.8, d0: 36.45, d1: D, face: '-d', name: 'GELATERIA', kind: 'shutter', tint: '#b0698a' },
  { u0: 21.8, u1: 28.5, d0: 36.45, d1: D, face: '-d', name: 'DEPOSITO BAGAGLI · LEFT LUGGAGE', kind: 'luggage', tint: '#3c7a3a' },
  { u0: 28.5, u1: 32.8, d0: 36.45, d1: D, face: '-d', name: 'BUS TICKETS', kind: 'office', tint: '#2f6f8f' },
  { u0: 32.8, u1: 36.9, d0: 36.45, d1: D, face: '-d', name: 'TICKET BUS', kind: 'office', tint: '#c25a22' },
  { u0: 36.9, u1: 40.9, d0: 36.45, d1: D, face: '-d', name: 'LINEE INTERNAZIONALI', kind: 'office', tint: '#27466b' },
  { u0: 43, u1: 49.2, d0: 36.45, d1: D, face: '-d', name: 'BUSCA VIAGGI', kind: 'office', tint: '#7a4a86' },
];
export const DOORS_W = [37.4, 40.4, 43.4];                 // glass doors of the main entrance (2.2 m each)
export const DOORS_E = [[41.95, 1.7], [11, 2.2], [14.5, 2.2]];   // to the yard: [u, width]
export const BAR = { u0: 49.2, u1: 59.1, d0: 13.2, d1: 37.2, door: [26, 32] };
export const TICKETS = { u1: 9.9, d0: 23.2, d1: 36.4 };    // TPER ticket counters face north up the hall

// ---- the bays: 23 kerbed islands, coaches nose in from the lane
export const BAYS = 23;
export const AXIS = [.4376, .8992];                        // heading of a coach nosing into a bay
export const SIDE = [.8992, -.4376];                       // across the bay, towards the next one up the row
export const bay = n => [299.65 + 6.286*(n - 1), -1116.85 + 1.682*(n - 1)];
export const along = (p, a, s = 0) => [p[0] + AXIS[0]*a + SIDE[0]*s, p[1] + AXIS[1]*a + SIDE[1]*s];

// ---- south canopy over the bays: front (yard) and back edges, and its column line
export const SOUTH = { front: [[284, -1125.5], [446, -1087.5]], back: [[279.5, -1109.4], [445, -1069]], y: 5.2 };
export const CENTRAL = [[343.3, -1130.8], [347.3, -1134.2], [413.6, -1113.2], [414.8, -1108.3]];
export const NORTH = {                                      // arrivals canopy along Viale Masini: x increases eastwards
  front: [[298.9, -1167], [308.7, -1163.3], [391.9, -1134.9], [402, -1130.3], [413.9, -1124.5], [457.1, -1100]],
  back: [[298.9, -1172.4], [384.4, -1143.7], [394, -1140.4], [407.7, -1134.6], [419, -1128.8], [460, -1105]] };
export const zAt = (line, x) => { let i = 1; while (i < line.length - 1 && x > line[i][0]) i++; const [a, b] = [line[i-1], line[i]]; return a[1] + (b[1] - a[1])*(x - a[0])/(b[0] - a[0]); };
// Coach lane round the yard (OSM service ways): in along the bays heading east, round the east end, back along the arrivals side
export const LOOP = [[316.5, -1133.3], [341.9, -1126.2], [367.2, -1119.2], [392.7, -1111.6], [412, -1105.4], [431, -1099], [441, -1095.5], [445.5, -1099], [443, -1104.5],
  [434, -1108], [420.4, -1117], [402.8, -1126.5], [380, -1134.5], [346.6, -1146.4], [325, -1150.8], [309.8, -1152.7], [303.5, -1149.8], [301.4, -1143.5], [304.8, -1137.1]];
// The map's generic roofs that these canopies replace (centres of their bounding boxes)
export const ROOFS = [[378.65, -1136.2], [379.05, -1121.25], [363.4, -1097.1]];

// Where the coaches drive: the yard east of the building, except the apron along its wall, the bay platforms behind the
// coaches' noses, the arrivals pavement, the middle island and the marked walkway. People keep off it (nothing stops the
// player, who may walk anywhere).
const PLATFORM = [...Array.from({ length: BAYS }, (_, i) => along(bay(i + 1), 1.8)), [446, -1087.5], [445, -1069], [279.5, -1109.4], [284, -1125.5]];
const ARRIVALS = [...NORTH.front.map(([x, z]) => [x, z + .2]), ...NORTH.back.slice().reverse().map(([x, z]) => [x, z - 6])];
const MIDDLE = [[343.3, -1130.8], [347.3, -1134.2], [413.6, -1113.2], [414.8, -1108.3]];      // under the central canopy
const near = (x, z, [ax, az], [bx, bz], r) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax)*dx + (z - az)*dz)/(dx*dx + dz*dz))); return Math.hypot(x - ax - t*dx, z - az - t*dz) < r; };
export function roadway(x, z, walkway) {
  if (!onTerrace(x, z) || x > 447) return false;
  const [u, d] = local(x, z);
  if (d < D + 3 || u < 8 && d < 65) return false;
  return !(inRing(x, z, PLATFORM) || inRing(x, z, ARRIVALS) || inRing(x, z, MIDDLE) || walkway && near(x, z, walkway[0], walkway[1], 2));
}
