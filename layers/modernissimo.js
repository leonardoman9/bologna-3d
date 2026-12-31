// Cinema Modernissimo, the 1915 underground hall below Palazzo Ronzani restored by the Cineteca di Bologna: Mario
// Nanni's canopy in Piazza Re Enzo, the stair along the red wall, the gallery with its posters, the bar, the foyer and
// the Liberty hall with stalls, gallery and curtain. Modelled and painted from published photos and the floor plan.
//
// Below ground there is no city: while you are inside, this layer drives the walker itself (ctx.driver) on its own
// floors, one above the other (stalls under the gallery), so nothing else in the city has to know about depth.
// Chairs, tables, stools and the like are separate objects handed to lib/indoor.js, which makes them loose.
// Everything here is in local metres: u along the hall towards the screen (about east), w towards the south, y up.
import { sitting } from '../lib/sit.js';
import * as THREE from 'three';
import { addLightRoom, bakedRoom } from '../lib/rooms.js';
import { art } from '../lib/modernissimo-art.js';
import { addPit } from '../lib/pits.js';
import { Geo } from '../lib/geo.js';
import { Bake, seatGeometry, HALL_LAMPS, HALL_GRID } from '../lib/modernissimo-kit.js';
import { makeFilm } from '../lib/modernissimo-film.js';
import { addGround, portalDepthReset } from '../lib/interior.js';
import { closed } from '../lib/places-common.js';
import { cinemaPeople } from '../lib/modernissimo-people.js';
import { registerProp } from '../lib/indoor.js';
import { canopyBreak, bayOf, NEED } from '../lib/canopy-break.js';
import { STEP } from '../lib/geo.js';

// canopy centre: on the palace side of Piazza Re Enzo, where OpenStreetMap has the customers' stair (way 572205224, from
// 49.4,-69.7 to 50.9,-76.6), clear of the carriageway the buses of line A take down the other side of the square
export const PLACE = [51.6, -73.3];
const PHI = .19, CP = Math.cos(PHI), SP = Math.sin(PHI);   // the street grid of Palazzo Ronzani
const world = (u, w) => [PLACE[0] + u * CP - w * SP, PLACE[1] + u * SP + w * CP];
const local = (x, z) => { const dx = x - PLACE[0], dz = z - PLACE[1]; return [dx * CP + dz * SP, -dx * SP + dz * CP]; };
const MID = -6, LOW = -10, STAGE = -9.2, TOP = -.8, WC = 2;      // gallery and foyer level, stalls, stage, hall ceiling, hall axis
const EYE = 1.7, R = .26;

// ---- where one can stand: [u0, u1, w0, w1, height or function]
const stairY = (u, w) => w >= 5.5 ? 0 : MID * (5.5 - w) / 10, downY = u => MID + (LOW - MID) * Math.max(0, Math.min(1, (u - 28) / 6));
const AREAS = [
  [-2.9, -.3, 5.4, 7, 0], [-2.9, -.3, -4.5, 5.4, stairY], [-2.9, 0, -7, -4.5, MID],        // canopy mouth, stair, landing
  [-.2, 13.2, -7, -4.5, MID], [13, 27.2, -8.5, -4, MID],                                  // gallery corridor, bar
  [27, 35.6, -9, 4.4, MID], [27, 28.1, 4.2, 6.8, MID],                                    // foyer
  [28, 34, 4.4, 6.8, downY], [33.9, 36.7, 4.4, 6.8, LOW],                                 // stair to the stalls
  [35.3, 36.7, -6.6, -5, MID], [36.4, 42, -7, 11, MID], [41.8, 56, -7, -4.6, MID], [41.8, 56, 8.6, 11, MID],   // gallery
  [36.4, 56, -7, 11, LOW],                                                               // stalls
];
// ---- furniture in the way: [u0, u1, w0, w1, level]
const BLOCKS = [
  [39.7, 54, -3.1, 7.1, LOW], [37.5, 41, -3.2, 7.2, MID], [42.6, 54.6, -5.5, -4.6, MID], [42.6, 54.6, 8.6, 9.5, MID],
  [15, 25, -8.5, -7.3, MID], [34.6, 35.6, -3.6, 1.6, MID],
  ...[41.9, 49, 56].flatMap(u => [-4.6, 8.6].map(w => [u - .3, u + .3, w - .3, w + .3, LOW])),
];
const TABLES = [[18, -4.7], [21.5, -4.7], [25, -4.7]];
const yOf = (a, u, w) => typeof a[4] === 'function' ? a[4](u, w) : a[4];
function floorAt(u, w, near) {
  let best = null;
  for (const a of AREAS) if (u >= a[0] && u <= a[1] && w >= a[2] && w <= a[3]) { const y = yOf(a, u, w); if (Math.abs(y - near) < .75 && (best === null || Math.abs(y - near) < Math.abs(best - near))) best = y; }
  return best;
}
function canStand(u, w, y) {
  for (const [du, dw] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R], [R * .7, R * .7], [-R * .7, R * .7], [R * .7, -R * .7], [-R * .7, -R * .7]]) if (floorAt(u + du, w + dw, y) === null) return false;
  for (const b of BLOCKS) if (Math.abs(b[4] - y) < 1 && u > b[0] - R && u < b[1] + R && w > b[2] - R && w < b[3] + R) return false;
  return true;
}

// ---- seats: [u, floor, w]; all of them face the screen (+u)
const SEATS = [];
for (let i = 0; i < 15; i++) for (let j = 0; j < 17; j++) SEATS.push([40.4 + i * .92, LOW, -2.5 + j * .565]);
for (let i = 0; i < 4; i++) for (let j = 0; j < 17; j++) SEATS.push([38 + i * .85, MID, -2.55 + j * .57]);
for (let i = 0; i < 14; i++) for (const w of [-5.05, 9.05]) SEATS.push([43.2 + i * .8, MID, w]);

export async function add(ctx) {
  const below = { floor: -6, day: [.60, .49, .39], night: [.60, .49, .39], lamp: [2.1, 2.1], gap: 4.4, glow: .5 };
  addLightRoom(world, -3.2, 36, -9.6, 11.6, -12, -.35, 'under', below);
  // past its back wall the hall, where the pools fall under the octagonal lamps
  addLightRoom(world, 36, 56.5, -9.6, 11.6, -12, -.35, 'under', { ...below, lamp: [2.8, 2.8], grid: HALL_GRID });
  const { scene, geo, camera } = ctx, H0 = geo.height?.(...PLACE) ?? 0, T = art(), film = makeFilm();
  const root = new THREE.Group(); root.position.set(PLACE[0], 0, PLACE[1]); root.rotation.y = -PHI; root.name = 'modernissimo'; scene.add(root);
  const group = name => { const g = new THREE.Group(); g.name = name; root.add(g); return g; };
  // (the hall paints its own light; bakedRoom lays the pools of the lamps and the shade of the corners over it)
  const basic = o => bakedRoom(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false, ...o }), 1.45, .38, 1.08);
  const dimmed = [];                                    // hall materials that go dark during the show: [material, how far]
  const maker = (dim) => (key, map) => {
    const kind = key.split(':')[0], cut = ['rail', 'cinema', 'pathe'].includes(kind);
    const m = basic({ map, ...(cut ? { alphaTest: .4 } : {}) }); if (dim && !key.endsWith(':lit')) dimmed.push([m, key.endsWith(':lamp') ? .12 : .24]); else if (dim) dimmed.push([m, .5]); return m;
  };
  const put = (B, g, dim = false) => { for (const m of B.meshes(H0, maker(dim))) { m.renderOrder = 812; m.updateMatrix(); g.add(m); } };

  // ------------------------------------------------------------ the stair, the landing and the gallery corridor
  const stairG = group('stair');
  {
    const B = new Bake(T, [[-1.6, 2.6, 1, .7, 3], [-1.5, -3.3, -5.8, .9, 3], [4, -3.2, -5.8, .7, 3], [9, -3.2, -5.8, .7, 3], [-.5, -1.5, 0, .5, 2.5]], .5);
    for (let k = 0; k < 34; k++) { const w1 = 5.5 - k * 10 / 34, w0 = w1 - 10 / 34, y = -6 * (k + 1) / 34;
      B.flat('marble', -2.9, 0, w0, w1, y, true, { col: '#e9e6e0', su: 2, sv: 1 }); B.quad('plain', [-2.9, y, w1], [0, y, w1], [0, y + 6 / 34, w1], [-2.9, y + 6 / 34, w1], { n: [0, 0, 1], col: '#8f8c88' }); }
    B.flat('marble', -2.9, 0, 5.5, 5.9, 0.012, true, { col: '#e9e6e0' });
    // bare concrete on the west side, the red wall with its round window on the east side
    B.wall('concrete', -2.9, 7, -2.9, -7, MID - .05, .02, { col: '#8a7566', n: [1, 0, 0] });
    const H = [0, -2.7], RR = 1.05, red = { col: '#d0102a', n: [-1, 0, 0], su: 2, sv: 2 };      // porthole: centre (w, y), radius
    const redWall = (w0, w1, y0, y1) => B.quad('plain', [0, y0, w0], [0, y0, w1], [0, y1, w1], [0, y1, w0], red);
    redWall(-4.5, H[0] - RR, MID, .02); redWall(H[0] + RR, 5.5, MID, .02); redWall(H[0] - RR, H[0] + RR, MID, H[1] - RR); redWall(H[0] - RR, H[0] + RR, H[1] + RR, .02);
    for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, b = (i + 1) / 32 * Math.PI * 2, P = t => [0, H[1] + Math.sin(t) * RR, H[0] + Math.cos(t) * RR], sq = t => { const c = Math.cos(t), s = Math.sin(t), k = RR / Math.max(Math.abs(c), Math.abs(s)); return [0, H[1] + s * k, H[0] + c * k]; }, Q = (t, u) => [u, P(t)[1], P(t)[2]];
      B.quad('plain', P(a), P(b), sq(b), sq(a), { ...red, su: 1, sv: 1 }); B.quad('plain', Q(a, 0), Q(b, 0), Q(b, .5), Q(a, .5), { col: '#a80c22', n: [0, -Math.sin(a), -Math.cos(a)], su: 1, sv: 1 });
      B.quad('plain', [.5, H[1], H[0]], Q(a, .5), Q(b, .5), [.5, H[1], H[0]], { col: '#3a3432', glow: true, su: 1, sv: 1 }); }
    // handrails, and the bulbs hanging along the red wall
    for (const u of [-2.8, -.12]) B.rod('plain', [u, .89, 5.5], [u, MID + .89, -4.5], .012, { col: '#fff1d0', glow: true });
    for (const u of [-2.78, -.14]) { B.rod('plain', [u, .95, 5.5], [u, MID + .95, -4.5], .042, { col: '#7a3f22' }); for (let k = 0; k <= 5; k++) B.rod('plain', [u, stairY(u, 5.5 - k * 2), 5.5 - k * 2], [u, stairY(u, 5.5 - k * 2) + .95, 5.5 - k * 2], .02, { col: '#6b5560' }); }
    for (let k = 0; k < 14; k++) { const w = 4.8 - k * .66, y = stairY(0, w) + 2.5; if (y > -.1) continue; B.rod('plain', [-.22, -.05, w], [-.22, y, w], .006, { col: '#222222' }); B.turn('plain', -.22, w, [[0, y - .13], [.055, y - .07], [.035, y], [0, y + .02]], { col: '#fff2c8', glow: true, n: 6 }); }
    // landing and corridor, after the photographs: cream terrazzo with rectangles of terracotta Greek key, tan ceiling
    // panels, posters lit from inside deep wooden frames that glow on the wall around them
    for (let a = -2.9; a < 13.1; a += 3.22) B.quad('mosaic', [a, MID, -4.5], [a + 3.22, MID, -4.5], [a + 3.22, MID, -7], [a, MID, -7], { n: [0, 1, 0], uv: [0, 0, 1, 1], su: 3, sv: 3 });
    B.flat('tiles', -2.9, 13.2, -7, -4.45, -2.9, false, { k: 1.2 });
    const cream = '#e8d6b6';
    B.wall('plaster', -2.9, -7, 13.2, -7, MID, -2.9, { col: cream });
    B.wall('plaster', 13.2, -4.5, 0, -4.5, MID, -2.9, { col: cream });
    for (const [w, n] of [[-6.985, 1], [-4.515, -1]]) B.box('plain', n > 0 ? -2.9 : 0, 13.2, MID, MID + .09, w - .012, w + .012, { col: '#d9d0bc' });
    B.quad('plaster', [0, -2.9, -4.5], [-2.9, -2.9, -4.5], [-2.9, TOP * 0, -4.5], [0, 0, -4.5], { n: [0, 0, -1], col: '#2d2b2c' });   // head of the stair well
    B.quad('cinema', [-2.2, -2.3, -4.47], [-.7, -2.3, -4.47], [-.7, -1.92, -4.47], [-2.2, -1.92, -4.47], { uv: [0, 0, 1, 1], glow: true, su: 1, sv: 1 });
    const poster = (u, w, i, face) => { const q = .25 * i, y0 = MID + .55, y1 = MID + 2.65, o = [u - .78, u + .78, y0, y1], g = [u - .6, u + .6, y0 + .17, y1 - .17], d = .13 * face;
      // the halo on the wall, then the four bevelled sides of the frame
      for (const [a, b, c, e] of [[o[0] - .07, o[1] + .07, o[2] - .07, o[2]], [o[0] - .07, o[1] + .07, o[3], o[3] + .07], [o[0] - .07, o[0], o[2], o[3]], [o[1], o[1] + .07, o[2], o[3]]]) B.quad('plain', [a, c, w + .012 * face], [b, c, w + .012 * face], [b, e, w + .012 * face], [a, e, w + .012 * face], { col: '#ffd690', glow: true, su: 1, sv: 1 });
      const F = (x, y) => [x, y, w + d], G = (x, y) => [x, y, w + .02 * face];
      const O = [[o[0], o[2]], [o[1], o[2]], [o[1], o[3]], [o[0], o[3]]], I = [[g[0], g[2]], [g[1], g[2]], [g[1], g[3]], [g[0], g[3]]];
      for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; B.quad('plain', F(...O[k]), F(...O[j]), G(...I[j]), G(...I[k]), { n: [0, 0, face], col: ['#8a5a30', '#9d6a39', '#b07c46', '#96632f'][k], glow: true, su: 1, sv: 1 });
        B.quad('plain', [...O[k], w], [...O[j], w], F(...O[j]), F(...O[k]), { col: '#6a4526', su: 1, sv: 1 }); }
      B.quad('posters:lit', [u - .6 * face, g[2], w + .022 * face], [u + .6 * face, g[2], w + .022 * face], [u + .6 * face, g[3], w + .022 * face], [u - .6 * face, g[3], w + .022 * face], { uv: [q, 0, q + .25, 1], glow: true, su: 1, sv: 1 }); };
    poster(3.2, -6.99, 0, 1); poster(6.6, -6.99, 1, 1); poster(10, -6.99, 2, 1); poster(8.3, -4.51, 3, -1); poster(11.4, -4.51, 0, -1);
    B.box('plain', 13.15, 13.19, -3.62, -2.9, -6.7, -4.8, { col: '#1c1a19' });
    for (const [at, a, b] of [[13.14, -6.6, -4.9], [13.2, -4.9, -6.6]]) B.quad('cinema', [at, -3.55, a], [at, -3.55, b], [at, -3.05, b], [at, -3.05, a], { uv: [0, 0, 1, 1], glow: true, su: 1, sv: 1 });
    put(B, stairG);
  }

  // ------------------------------------------------------------ bar: black and white floor, mirrors overhead
  const barG = group('bar');
  {
    const B = new Bake(T, [[16, -3.4, -6, .7, 3], [20, -3.4, -6, .7, 3], [24, -3.4, -6, .7, 3]], .5);
    B.flat('checker', 13.2, 27, -8.5, -4, MID, true, { k: 3.6 });
    // the mirrored panels of the ceiling, two slopes meeting in the middle
    for (let k = 0; k < 10; k++) { const a = 13.2 + k * 1.38, c = ['#4a4744', '#77716a', '#59544e'][k % 3];
      B.quad('plain', [a, -2.7, -8.5], [a + 1.3, -2.7, -8.5], [a + 1.3, -3.05, -6.25], [a, -3.05, -6.25], { col: c, n: [0, -1, 0], su: 1, sv: 2 });
      B.quad('plain', [a, -3.05, -6.25], [a + 1.3, -3.05, -6.25], [a + 1.3, -2.7, -4], [a, -2.7, -4], { col: ['#6a645e', '#46423f', '#807a72'][k % 3], n: [0, -1, 0], su: 1, sv: 2 }); }
    B.flat('plain', 13.2, 27, -8.55, -3.95, -2.68, false, { col: '#1c1a19' });
    B.rod('plain', [13.2, -3.08, -6.25], [27, -3.08, -6.25], .05, { col: '#141414' });
    B.wall('plaster', 13.2, -8.5, 27, -8.5, MID, -2.68, { col: '#8d8478' }); B.wall('plaster', 27, -4, 13.2, -4, MID, -2.68, { col: '#ece6da' });
    B.wall('plaster', 13.2, -7, 13.2, -8.5, MID, -2.68, { col: '#ece6da' }); B.wall('plaster', 13.2, -4, 13.2, -4.5, MID, -2.68, { col: '#ece6da' });
    B.wall('plaster', 13.2, -4.5, 13.2, -7, -3, -2.68, { col: '#37322f' });
    // the dark beams that cross the mirrors on the slant
    for (let a = 13.4; a < 25.5; a += 2.7) { B.rod('plain', [a, -2.74, -8.45], [a + .75, -3.1, -6.25], .09, { col: '#161514' }); B.rod('plain', [a + .75, -3.1, -6.25], [a + 1.5, -2.74, -4.05], .09, { col: '#161514' }); }
    // the counter: patchwork front, rounded wooden top, light under the foot, the foot rail
    B.box('concrete', 15, 25, MID + .1, MID + 1.05, -7.75, -7.37, { col: '#55575d' });
    B.quad('patch', [15, MID + .1, -7.36], [25, MID + .1, -7.36], [25, MID + 1.05, -7.36], [15, MID + 1.05, -7.36], { uv: [0, 0, 2.6, 1], n: [0, 0, 1], su: 8, sv: 2 });
    B.box('plain', 15.05, 24.95, MID + .02, MID + .09, -7.55, -7.4, { col: '#fff0cc', glow: true });
    B.box('wood', 14.9, 25.1, MID + 1.05, MID + 1.13, -7.85, -7.28, { col: '#d6a266' }); B.rod('wood', [14.9, MID + 1.09, -7.27], [25.1, MID + 1.09, -7.27], .05, { col: '#d6a266' });
    B.rod('plain', [15, MID + .24, -7.2], [25, MID + .24, -7.2], .028, { col: '#b9bcc0' });
    // the wall behind: two black shelves of bottles, glasses, the coffee machine, the till, pastries under glass
    B.quad('bottles:lit', [16.6, MID + 1.45, -8.46], [23.4, MID + 1.45, -8.46], [23.4, MID + 2.75, -8.46], [16.6, MID + 2.75, -8.46], { uv: [0, 0, 1.5, 1], glow: true });
    for (const y of [MID + 1.45, MID + 2.09]) B.box('plain', 16.55, 23.45, y, y + .05, -8.49, -8.3, { col: '#121011' });
    B.box('concrete', 15, 25, MID, MID + .92, -8.5, -8.2, { col: '#3b3c40' });
    B.box('plain', 16.1, 17.1, MID + .92, MID + 1.36, -8.45, -8.12, { col: '#c6c9cd' }); B.box('plain', 16.15, 17.05, MID + 1.36, MID + 1.42, -8.4, -8.16, { col: '#35353a' });
    for (const u of [16.35, 16.85]) B.rod('plain', [u, MID + 1.12, -8.1], [u, MID + 1.0, -8.04], .022, { col: '#1d1d20' });
    for (let k = 0; k < 9; k++) B.turn('plain', 18 + k * .14, -8.3, [[.04, MID + .92], [.052, MID + 1.02], [0, MID + 1.02]], { col: '#f2efe8', n: 8 });
    B.box('plain', 23.7, 24.25, MID + 1.13, MID + 1.36, -7.75, -7.45, { col: '#232326' }); B.quad('plain', [23.76, MID + 1.2, -7.755], [24.19, MID + 1.2, -7.755], [24.19, MID + 1.33, -7.755], [23.76, MID + 1.33, -7.755], { col: '#9fd8ff', glow: true, n: [0, 0, -1], su: 1, sv: 1 });
    for (let k = 0; k < 6; k++) B.turn('wood', 20.3 + k * .17, -7.55, [[.07, MID + 1.13], [.06, MID + 1.18], [0, MID + 1.2]], { col: ['#e0a45a', '#c88a3e', '#e8bb70'][k % 3], n: 7 });
    for (const [a, b] of [[20.18, -7.7], [21.3, -7.7], [20.18, -7.4], [21.3, -7.4]]) B.rod('plain', [a, MID + 1.13, b], [a, MID + 1.4, b], .006, { col: '#d8dde2' });
    B.box('plain', 20.18, 21.3, MID + 1.39, MID + 1.4, -7.7, -7.4, { col: '#e8f0f4' });
    // glasses hanging from a rail over the counter
    B.rod('plain', [17, -3.62, -7.5], [23, -3.62, -7.5], .012, { col: '#b9bcc0' }); for (const u of [17, 20, 23]) B.rod('plain', [u, -2.72, -7.5], [u, -3.62, -7.5], .008, { col: '#77787c' });
    for (let u = 17.2; u < 23; u += .19) B.turn('plain', u, -7.5, [[0, -3.63], [.008, -3.72], [.045, -3.78], [.04, -3.84]], { col: '#cfe2ea', n: 6 });
    // the yellow bubble of the Caffè Pathé behind the counter and at the entrance of the bar
    B.quad('pathe', [23.55, MID + 1.55, -8.47], [24.9, MID + 1.55, -8.47], [24.9, MID + 2.39, -8.47], [23.55, MID + 2.39, -8.47], { uv: [0, 0, 1, 1], glow: true, n: [0, 0, 1], su: 1, sv: 1 });
    B.quad('pathe', [13.45, MID + 1.3, -8.47], [15.9, MID + 1.3, -8.47], [15.9, MID + 2.83, -8.47], [13.45, MID + 2.83, -8.47], { uv: [0, 0, 1, 1], glow: true, n: [0, 0, 1], su: 1, sv: 1 });
    // a shelf along the other wall, under the lit posters
    B.box('wood', 15.5, 25.5, MID + 1.08, MID + 1.13, -4.22, -4.01, { col: '#c89060' });
    for (const [u, i] of [[16.5, 1], [19.6, 2], [23, 0]]) { B.box('plain', u - 1.05, u + 1.05, MID + 1.35, MID + 2.45, -4.04, -4.01, { col: '#fff0cc', glow: true });
      for (const d of [-.5, .5]) { const q = ((i + (d > 0 ? 1 : 0)) % 4) / 4; B.quad('posters:lit', [u + d + .36, MID + 1.42, -4.05], [u + d - .36, MID + 1.42, -4.05], [u + d - .36, MID + 2.38, -4.05], [u + d + .36, MID + 2.38, -4.05], { uv: [q, 0, q + .25, 1], glow: true, su: 1, sv: 1 }); } }
    B.box('plain', 15.5, 25.5, -3.48, -3.44, -4.04, -4.01, { col: '#ffe2b0', glow: true });
    put(B, barG);
  }

  // a light bentwood chair facing yaw (0 = +u)
  function chair(B, u, w, y, yaw, col, striped) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (a, h, b) => [u + a * c - b * s, y + h, w + a * s + b * c], o = { col };
    for (const [a, b] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) B.rod('plain', P(a, 0, b), P(a, .46, b), .022, o);
    B.quad('plain', P(-.23, .47, -.23), P(.23, .47, -.23), P(.23, .47, .23), P(-.23, .47, .23), { col: striped ? '#d8ccae' : col, n: [0, 1, 0], su: 1, sv: 1 });
    for (const b of [-.21, .21]) B.rod('plain', P(-.2, .46, b), P(-.25, .98, b), .025, o);
    for (const h of [.93, .66]) B.rod('plain', P(-.24, h, -.21), P(-.24, h, .21), .025, o);
    for (let b = -.13; b < .15; b += .087) B.rod('plain', P(-.215, .66, b), P(-.24, .93, b), striped ? .03 : .012, { col: striped ? '#d8ccae' : col });
  }

  // ------------------------------------------------------------ foyer: red carpet, the cabinet of old cameras
  const foyerG = group('foyer');
  {
    const B = new Bake(T, [[29, -2.4, -6, .7, 3], [33.5, -2.4, -5.5, .7, 3], [30, -2.4, 1, .8, 3.5], [35, -4, -1, .8, 2], [31, -7.5, 5.6, .7, 3], [35.4, -7.5, 5.6, .7, 2.5]], .42);
    const cream = '#dcc3a2';
    B.flat('carpet', 27, 35.6, -9, 4.4, MID, true, { k: 1.4 }); B.flat('carpet', 27, 28, 4.4, 6.8, MID, true, { k: 1.4 });
    B.flat('coffer', 27, 35.6, -9, 6.8, -1.9, false, { uv: [0, 0, 2, 3], su: 6, sv: 10 });
    B.wall('band', 27, -8.96, 35.6, -8.96, -2.4, -1.9, { uv: [0, 0, 1, 14] });
    B.wall('band', 35.56, -9, 35.56, 6.8, -2.3, -1.9, { uv: [0, 0, 1, 26] }); B.wall('band', 27.04, 6.8, 27.04, -9, -2.3, -1.9, { uv: [0, 0, 1, 26] });
    B.wall('plaster', 27, -9, 35.6, -9, MID, -1.9, { col: cream });
    B.wall('plaster', 27, -8.5, 27, -9, MID, -1.9, { col: cream }); B.wall('plaster', 27, -4, 27, -8.5, -2.68, -1.9, { col: cream }); B.wall('plaster', 27, 6.8, 27, -4, MID, -1.9, { col: cream });
    B.wall('plaster', 35.6, -9, 35.6, -6.6, MID, -1.9, { col: cream }); B.wall('plaster', 35.6, -5, 35.6, 4.4, MID, -1.9, { col: cream }); B.wall('plaster', 35.6, -6.6, 35.6, -5, -3.5, -1.9, { col: cream });
    B.flat('wood', 35.6, 36.4, -6.6, -5, MID, true, { col: '#c89060' }); B.flat('plaster', 35.6, 36.4, -6.6, -5, -3.5, false, { col: cream });
    for (const w of [-6.6, -5]) B.wall('wood', 35.6, w, 36.4, w, MID, -3.5, { col: '#8a5230' });
    B.box('wood', 35.5, 35.66, -3.5, -3.3, -6.8, -4.8, { col: '#8a5230' });
    // the stair down to the stalls, with its brass balustrade
    for (let k = 0; k < 22; k++) { const u = 28 + k * 6 / 22, y = MID - 4 * (k + 1) / 22; B.flat('marble', u, u + 6 / 22, 4.4, 6.8, y, true, { su: 1, sv: 2 }); B.wall('marble', u, 6.8, u, 4.4, y, y + 4 / 22, { col: '#b8aa94' }); }
    B.flat('marble', 34, 36, 4.4, 6.8, LOW, true);
    B.wall('plaster', 27, 6.8, 28, 6.8, MID, -1.9, { col: cream }); B.flat('plaster', 35.6, 36, 4.4, 6.8, -1.9, false, { col: cream });
    B.wall('plaster', 36, 4.4, 28, 4.4, LOW, MID, { col: cream }); B.wall('plaster', 28, 6.8, 36, 6.8, LOW, -1.9, { col: cream });
    B.wall('plaster', 35.6, 4.4, 36, 4.4, MID, -1.9, { col: cream }); B.wall('plaster', 35.98, 4.4, 35.98, 6.8, -7.2, -1.9, { col: cream });   // just inside the hall's back wall, not on it
    B.quad('rail', [28, MID, 4.4], [35.6, MID, 4.4], [35.6, MID + 1, 4.4], [28, MID + 1, 4.4], { uv: [0, 0, 7, 1], n: [0, 0, -1] }); B.rod('wood', [28, MID + 1.02, 4.4], [35.6, MID + 1.02, 4.4], .04, { col: '#8a5230' });
    B.quad('rail', [28, MID, 6.72], [34, LOW, 6.72], [34, LOW + 1, 6.72], [28, MID + 1, 6.72], { uv: [0, 0, 6, 1], n: [0, 0, -1] }); B.rod('wood', [28, MID + 1.02, 6.72], [34, LOW + 1.02, 6.72], .04, { col: '#8a5230' });
    // cabinet with the collection of projectors and cameras, lit from behind
    B.box('plaster', 35.42, 35.6, MID + .35, -2.3, -3.6, 1.6, { col: '#fff1d6', glow: true, skip: 'e' });
    B.box('wood', 34.75, 35.6, MID, MID + .35, -3.65, 1.65, { col: '#6a2b22' });
    for (let k = 0; k <= 6; k++) B.box('plain', 34.8, 34.86, MID + .35, -2.3, -3.6 + k * 5.2 / 6 - .02, -3.6 + k * 5.2 / 6 + .02, { col: '#b9b4aa' });
    for (let r = 0; r < 4; r++) { const y = MID + .35 + r * .82; B.box('plain', 34.82, 35.42, y + .78, y + .81, -3.6, 1.6, { col: '#e9e6de' });
      for (let k = 0; k < 9; k++) { const w = -3.25 + k * .57 + (r & 1) * .14, c = ['#1b1b1d', '#5a3a22', '#b8892f', '#2c3c44', '#6a6a6e'][(k + r * 2) % 5];
        if ((k + r) % 3 === 0) { B.turn('plain', 35.1, w, [[.11, y], [.11, y + .05], [.03, y + .1], [.03, y + .22], [.09, y + .25], [.09, y + .32], [0, y + .33]], { col: c, n: 8 }); }
        else { B.box('plain', 34.98, 35.2, y, y + .2 + (k % 2) * .08, w - .14, w + .14, { col: c }); B.rod('plain', [34.98, y + .11, w], [34.86, y + .11, w], .055, { col: '#111113' }); if ((k + r) % 3 === 1) for (const d of [-.08, .09]) B.turn('plain', 35.08, w + d, [[0, y + .28], [.09, y + .3], [.09, y + .37], [0, y + .39]], { col: c, n: 8 }); } } }
    // tall mirror and framed posters
    B.box('plain', 29.6, 31.2, MID + .45, -2.7, -9, -8.94, { col: '#8e9a8c' });
    B.quad('plain', [29.7, MID + .55, -8.92], [31.1, MID + .55, -8.92], [31.1, -2.8, -8.92], [29.7, -2.8, -8.92], { col: '#8d7a66', glow: true, su: 1, sv: 1 });
    B.quad('plain', [29.85, MID + .55, -8.91], [30.25, MID + .55, -8.91], [30.9, -2.8, -8.91], [30.5, -2.8, -8.91], { col: '#b6a288', glow: true, su: 1, sv: 1 });
    for (const [u, i] of [[32.4, 2], [34.1, 1]]) { B.box('plain', u - .68, u + .68, MID + 1.0, MID + 3.0, -9, -8.95, { col: '#efe8d8' }); B.quad('posters', [u - .6, MID + 1.08, -8.93], [u + .6, MID + 1.08, -8.93], [u + .6, MID + 2.92, -8.93], [u - .6, MID + 2.92, -8.93], { uv: [i / 4, 0, i / 4 + .25, 1], su: 1, sv: 1 }); }
    // the giant footprints on the carpet
    const foot = (u, w, side) => { const oval = (cu, cw, a, b) => { for (let i = 0; i < 10; i++) { const p = i / 10 * 6.283, q = (i + 1) / 10 * 6.283; B.quad('plain', [cu, MID + .006, cw], [cu + Math.cos(p) * a, MID + .006, cw + Math.sin(p) * b], [cu + Math.cos(q) * a, MID + .006, cw + Math.sin(q) * b], [cu, MID + .006, cw], { n: [0, 1, 0], col: '#1a0b0c', su: 1, sv: 1 }); } };
      oval(u, w, .34, .19); for (let i = 0; i < 4; i++) oval(u + .44 - Math.abs(i - 1) * .04, w + side * (.17 - i * .11), .07, .05); };
    foot(28.6, -3.6, 1); foot(29.7, -2.8, -1);
    put(B, foyerG);
  }

  // ------------------------------------------------------------ the hall
  const hallG = group('hall');
  const lampsAt = HALL_LAMPS;
  const curtains = [];
  {
    const B = new Bake(T, [...lampsAt.map(([u, w]) => [u, -2.2, w, .42, 3.6]), [57, -3.6, 2, .55, 3.5], [38.5, -2.2, 2, .5, 3],
      ...[44, 52].flatMap(u => [[u, -6.6, -5.9, .42, 2], [u, -6.6, 9.9, .42, 2], [u, -3, -5.8, .4, 2.2], [u, -3, 9.8, .4, 2.2]]), [39, -6.7, 2, .35, 3]], .36);
    const gold = '#e3b874', wall = '#a07560', U0 = 36.4, U1 = 57;
    // floors and outer walls
    B.flat('wood', 36, U1, -7, 11, LOW, true, { k: 3, su: 14, sv: 12 });
    for (const [w, n] of [[-7, 1], [11, -1]]) { const flat = (key, y0, y1, o) => B.quad(key, [36, y0, w], [U1, y0, w], [U1, y1, w], [36, y1, w], { n: [0, 0, n], uv: [0, 0, (U1 - 36) / 2, (y1 - y0) / 2], ...o });
      flat('plaster', LOW, MID, { col: wall }); flat('plaster', MID, -3.55, { col: wall }); flat('plaster', -3.55, -2.6, { col: '#e8d2a4' });
      for (const u of [41.6, 50.2]) B.quad('ronzani', [u, -3.42, w + n * .02], [u + 3.6, -3.42, w + n * .02], [u + 3.6, -2.74, w + n * .02], [u, -2.74, w + n * .02], { n: [0, 0, n], uv: n > 0 ? [0, 0, 1, 1] : [1, 0, 0, 1], su: 3, sv: 1 });
      // strip light at the foot of the wall and under the gallery
      for (const [y, c] of [[LOW + .02, '#fff0d0'], [-2.62, '#ffd990']]) B.box('plain:lamp', 36.4, U1, y, y + .07, w + n * .02 - .02, w + n * .02 + .02, { col: c, glow: true });
      // doors behind red velvet, downstairs and in the gallery
      for (const u of [40, 45.5, 52.5]) { drape(B, u, w + n * .09, LOW, LOW + 2.7, 1.5, n); drape(B, u, w + n * .09, MID, MID + 2.15, 1.3, n); } }
    // back wall: the projection booth under the gallery
    B.wall('plaster', 36, 4.4, 36, -7, LOW, MID - .35, { col: '#5d4438' }); B.wall('plaster', 36, 11, 36, 6.8, LOW, MID - .35, { col: '#5d4438' }); B.wall('plaster', 36, 6.8, 36, 4.4, -7.2, MID - .35, { col: '#5d4438' });
    for (const w of [-.2, 1.5, 3.2]) { B.box('plain', 36, 36.06, -8.1, -7.4, w, w + 1.2, { col: '#1a1614' }); B.box('plain:lamp', 36.06, 36.07, -8, -7.5, w + .1, w + 1.1, { col: '#8fa8c8', glow: true }); }
    B.wall('plaster', 36, -6.6, 36, -7, MID, -2.6, { col: wall }); B.wall('plaster', 36, 11, 36, -5, MID, -2.6, { col: wall }); B.wall('plaster', 36, -5, 36, -6.6, -3.5, -2.6, { col: wall });
    B.wall('plaster', 36, 11, 36, -7, -2.6, TOP, { col: '#d9be8c' });
    // gallery floors, their undersides and the painted fascia
    const slab = (u0, u1, w0, w1) => { B.flat('wood', u0, u1, w0, w1, MID, true, { k: 3 }); B.flat('plaster', u0, u1, w0, w1, MID - .35, false, { col: '#c9a878' }); };
    slab(36, 42, -7, 11); slab(42, U1, -7, -4.6); slab(42, U1, 8.6, 11);
    for (let u = 37; u < 42; u += 1.5) B.box('plaster', u, u + .25, MID - .6, MID - .35, -7, 11, { col: '#c9a878' });
    for (let u = 43.5; u < 56; u += 1.8) for (const [a, b] of [[-7, -4.7], [8.7, 11]]) B.box('plaster', u, u + .25, MID - .55, MID - .35, a, b, { col: '#c9a878' });
    const edge = (a, b, n) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), P = (p, y, off = 0) => [p[0] + n[0] * off, y, p[1] + n[1] * off], N = [n[0], 0, n[1]];
      B.quad('frieze', P(a, MID - .45, .02), P(b, MID - .45, .02), P(b, MID + .08, .02), P(a, MID + .08, .02), { n: N, uv: [0, 0, L / .6, 1] });
      B.flat('plaster', Math.min(a[0], b[0]) - .03, Math.max(a[0], b[0]) + .03, Math.min(a[1], b[1]) - .03, Math.max(a[1], b[1]) + .03, MID - .45, false, { col: gold });
      B.quad('rail', P(a, MID + .08), P(b, MID + .08), P(b, MID + 1.02), P(a, MID + 1.02), { n: N, uv: [0, 0, L / 1.1, 1] }); B.rod('wood', P(a, MID + 1.04), P(b, MID + 1.04), .045, { col: '#9a5a30' }); };
    edge([42, -4.6], [42, 8.6], [1, 0]); edge([42, -4.6], [U1, -4.6], [0, 1]); edge([42, 8.6], [U1, 8.6], [0, -1]);
    B.box('plaster', 42, 42.1, MID - .6, MID + .06, -.6, 4.6, { col: gold }); B.quad('plaque', [42.12, MID - .55, -.4], [42.12, MID - .55, 4.4], [42.12, MID + .03, 4.4], [42.12, MID - .55 + .58, -.4], { n: [1, 0, 0], uv: [1, 0, 0, 1], su: 3, sv: 1 });
    // square pillars with their diamond bands, up to the springing of the arches
    for (const u of [41.9, 49, 56]) for (const w of [-4.6, 8.6]) { const y0 = LOW, y1 = -3;
      B.box('plaster', u - .26, u + .26, y0, y1, w - .26, w + .26, { col: '#e2bf88' });
      for (const [a, b, c, d, n] of [[u - .13, w + .265, u + .13, w + .265, [0, 0, 1]], [u + .13, w - .265, u - .13, w - .265, [0, 0, -1]], [u + .265, w + .13, u + .265, w - .13, [1, 0, 0]], [u - .265, w - .13, u - .265, w + .13, [-1, 0, 0]]])
        for (const [p, q] of [[y0 + .4, MID - .5], [MID + .15, y1 - .25]]) B.quad('band', [a, p, b], [c, p, d], [c, q, d], [a, q, b], { n, uv: [0, 0, 1, (q - p) / .34] });
      for (const [y, h, s] of [[y0, .3, .34], [y1 - .2, .12, .34], [y1 - .08, .14, .42]]) B.box('plaster', u - s, u + s, y, y + h, w - s, w + s, { col: gold }); }
    // ceiling: painted flat with the lit coffers in the middle
    B.flat('ceiling', 40, 55.4, -4.1, 8.1, TOP, false, { uv: [0, 0, 1, 1], su: 12, sv: 10 });
    B.quad('skylight:lamp', [43.4, TOP - .02, -1.4], [52.6, TOP - .02, -1.4], [52.6, TOP - .02, 5.4], [43.4, TOP - .02, 5.4], { uv: [0, 0, 1, 1], glow: true, su: 1, sv: 1 });
    for (const [a, b, c, d] of [[43.2, 52.8, -1.6, -1.4], [43.2, 52.8, 5.4, 5.6], [43.2, 43.4, -1.4, 5.4], [52.6, 52.8, -1.4, 5.4]]) B.box('plaster', a, b, TOP - .1, TOP, c, d, { col: gold });
    // coves of peacock feathers above the side galleries and over both ends
    const cove = (from, to, a, b, horizontal, key = 'feathers') => { const N = 8, pt = (k, s) => { const t = k / N * Math.PI / 2, c = a + (b - a) * (1 - Math.cos(t)), y = -2.6 + (TOP + 2.6) * Math.sin(t); return horizontal ? [s, y, c] : [c, y, s]; };
      for (let k = 0; k < N; k++) { const n = horizontal ? [0, -Math.cos(k / N * 1.5), Math.sign(b - a) * Math.sin(k / N * 1.5)] : [Math.sign(b - a) * Math.sin(k / N * 1.5), -Math.cos(k / N * 1.5), 0];
        B.quad(key, pt(k, from), pt(k, to), pt(k + 1, to), pt(k + 1, from), { n, uv: [0, 1 - k / N, Math.abs(to - from) / 2.4, 1 - (k + 1) / N], sv: 1, su: Math.ceil(Math.abs(to - from) / 1.6) });
        if (!horizontal) for (const s of [from, to]) { const p = pt(k, s), q = pt(k + 1, s); B.quad('plaster', p, q, [q[0], TOP, s], [p[0], TOP, s], { n: [0, 0, s < WC ? 1 : -1], col: '#e8cd95', su: 1, sv: 1 }); } } };
    cove(36, U1, -7, -4.1, true); cove(36, U1, 11, 8.1, true); cove(-4.1, 8.1, 36, 40, false); cove(-4.1, 8.1, U1, 55.4, false);
    for (const [a, b] of [[36, 40], [55.4, U1]]) for (const [c, d] of [[-7, -4.1], [8.1, 11]]) B.flat('plaster', a, b, c, d, TOP - .03, false, { col: '#e8cd95' });
    // arches: transverse ones spanning the hall, smaller ones between the pillars
    const arch = (p0, p1, rise, spring, t = .34, d = .4) => { const du = p1[0] - p0[0], dw = p1[1] - p0[1], L = Math.hypot(du, dw), e = [du / L, dw / L], n = [-e[1], e[0]], r = Math.min(1.5, L / 2);
      const pts = [], inner = k => { const s = k < 8 ? r * (1 - Math.cos(k / 8 * Math.PI / 2)) : L - r * (1 - Math.cos((16 - k) / 8 * Math.PI / 2)), h = k < 8 ? Math.sin(k / 8 * Math.PI / 2) : Math.sin((16 - k) / 8 * Math.PI / 2); return [s, spring + rise * (k === 8 ? 1 : h)]; };
      for (let k = 0; k <= 16; k++) if (k !== 8) pts.push(inner(k)); const P = ([s, y], side) => [p0[0] + e[0] * s + n[0] * side * d / 2, y, p0[1] + e[1] * s + n[1] * side * d / 2];
      let run = 0; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], len = Math.hypot(b[0] - a[0], b[1] - a[1]), at = [a[0], a[1] + t], bt = [b[0], b[1] + t];
        for (const side of [-1, 1]) B.quad('band', P(a, side), P(at, side), P(bt, side), P(b, side), { n: [n[0] * side, 0, n[1] * side], uv: [0, run / .34, 1, (run + len) / .34], su: 1, sv: 1 });
        B.quad('plaster', P(a, -1), P(b, -1), P(b, 1), P(a, 1), { n: [0, -1, 0], col: gold, su: 1, sv: 1 });
        B.quad('plaster', P(at, -1), P(bt, -1), P([b[0], Math.max(bt[1], TOP)], -1), P([a[0], Math.max(at[1], TOP)], -1), { n: [-n[0], 0, -n[1]], col: '#ecd29c', su: 1, sv: 1 });
        B.quad('plaster', P(at, 1), P(bt, 1), P([b[0], Math.max(bt[1], TOP)], 1), P([a[0], Math.max(at[1], TOP)], 1), { n: [n[0], 0, n[1]], col: '#ecd29c', su: 1, sv: 1 }); run += len; } };
    for (const u of [41.9, 56]) arch([u, -4.4], [u, 8.4], 1.55, -3);
    for (const w of [-4.6, 8.6]) { arch([42.2, w], [48.7, w], 1.4, -3); arch([49.3, w], [55.7, w], 1.4, -3); arch([36.2, w], [41.6, w], 1.4, -3); }
    for (const u of [41.9, 49, 56]) for (const w of [-4.6, 8.6]) B.box('plaster', u - .2, u + .2, -3, TOP, w - .2, w + .2, { col: '#e8c98e' });
    // the octagonal lamps: a plate on the ceiling, thin rods strung with red beads, a stepped bowl with its white dome
    for (const [u, w] of lampsAt) { const y = -2.2;
      B.turn('plain', u, w, [[.62, TOP - .02], [.62, TOP - .08], [.54, TOP - .12]], { col: '#9a744c', n: 8 }); B.turn('plain:lamp', u, w, [[.54, TOP - .12], [0, TOP - .13]], { col: '#ffeecb', glow: true, n: 8 });
      for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * Math.PI * 2, x = u + Math.cos(a) * .34, z = w + Math.sin(a) * .34, bead = y + .5 + (k % 3) * .17;
        B.rod('plain', [x, TOP - .12, z], [x, y + .36, z], .006, { col: '#c9b48a' }); B.turn('plain:lamp', x, z, [[0, bead - .04], [.038, bead], [0, bead + .04]], { col: '#c01830', glow: true, n: 6 }); }
      B.turn('plain', u, w, [[0, y + .36], [.54, y + .36], [.56, y + .2], [.47, y + .2], [.47, y + .08], [.4, y + .08], [.4, y], [.34, y]], { col: '#a98458', n: 8 });
      for (const [r, h] of [[.56, .36], [.47, .2]]) B.turn('plain:lamp', u, w, [[r + .004, y + h], [r + .004, y + h - .025]], { col: '#f4dfae', glow: true, n: 8 });
      B.turn('plain:lamp', u, w, [[.36, y], [.31, y - .11], [.18, y - .19], [0, y - .22]], { col: '#fff7e2', glow: true, n: 8 }); }
    // proscenium: a deep golden frame around the curtain
    const o0 = -3.3, o1 = 7.3, head = -3.3;
    B.wall('plaster', U1, 11, U1, o1, LOW, TOP, { col: '#d3a86c' }); B.wall('plaster', U1, o0, U1, -7, LOW, TOP, { col: '#d3a86c' }); B.wall('plaster', U1, o1, U1, o0, head, TOP, { col: '#d3a86c' });
    for (const [t, d, c] of [[0, .42, gold], [.42, .2, '#c28a48']]) { const a = o0 - .22 - t, b = o1 + .22 + t, y = head + t;
      B.box('plaster', U1 - d, U1, LOW, y + .1, a - .2, a + .04, { col: c }); B.box('plaster', U1 - d, U1, LOW, y + .1, b - .04, b + .2, { col: c }); B.box('plaster', U1 - d, U1, y, y + .24, a - .2, b + .2, { col: c }); }
    B.quad('band', [U1 - .44, head + .02, o0], [U1 - .44, head + .02, o1], [U1 - .44, head + .22, o1], [U1 - .44, head + .22, o0], { n: [-1, 0, 0], uv: [0, 0, 1, 1], col: '#e8d4a8' });
    // stage floor and the dark box behind the curtain
    B.flat('wood', 56, 62, o0, o1, STAGE, true, { k: 3, col: '#e8b888' }); B.wall('wood', 56, o0, 56, o1, LOW, STAGE, { col: '#9a6a40', n: [-1, 0, 0] });
    for (const w of [o0, o1]) B.wall('plain', U1, w, 62, w, STAGE, head, { col: '#0c0807', glow: true });
    B.flat('plain', U1, 62, o0, o1, head, false, { col: '#0c0807', glow: true }); B.wall('plain', 62, o1, 62, o0, STAGE, head, { col: '#0c0807', glow: true });
    for (const w of [o0, o1]) B.wall('wood', 56, w, U1, w, LOW, STAGE, { col: '#9a6a40' });   // the sides of the stage platform
    // the painted band of feathers high above the proscenium
    B.quad('feathers', [U1 - .03, -2.55, -4.1], [U1 - .03, -2.55, 8.1], [U1 - .03, -1.6, 8.1], [U1 - .03, -1.6, -4.1], { n: [-1, 0, 0], uv: [0, .1, 7, .9] });
    // loudspeakers on the pillars
    for (const w of [-4.25, 8.25]) for (const y of [-4.6, -4.1]) B.box('plain', 55.5, 55.95, y, y + .36, w - .18, w + .18, { col: '#141214' });
    put(B, hallG, true);

    // the curtain: two halves of deep pleats with a golden fringe, drawn aside for the show
    for (const side of [-1, 1]) { const C = new Bake(T, [[55, -3.6, 2, .6, 4], [56, -8.6, 2, .5, 3]], .42), w0 = 0, wid = (o1 - o0) / 2 + .15, N = 44;
      const at = i => { const t = i / N; return [U1 + .22 + .13 * Math.sin(t * Math.PI * 15), side * (w0 + wid * t)]; };
      for (let i = 0; i < N; i++) { const [a, p] = at(i), [b, q] = at(i + 1), n = [-1, 0, side * (b - a) * 3], l = Math.hypot(n[0], n[2]); n[0] /= l; n[2] /= l;
        C.quad('curtain', [a, STAGE + .3, p], [b, STAGE + .3, q], [b, head, q], [a, head, p], { n, uv: [i / N * 2, 0, (i + 1) / N * 2, 1], su: 1, sv: 5 });
        C.quad('fringe', [a, STAGE + .02, p], [b, STAGE + .02, q], [b, STAGE + .3, q], [a, STAGE + .3, p], { n, uv: [i / N * 4, 0, (i + 1) / N * 4, 1], su: 1, sv: 1 }); }
      const g = new THREE.Group(); g.position.z = WC; put(C, g, true); hallG.add(g); curtains.push({ g, side }); }
  }
  function drape(B, u, w, y0, y1, width, n) {
    const N = 14; for (let i = 0; i < N; i++) { const t = i / N, q = (i + 1) / N, P = (s, y) => [u - width / 2 + width * s, y, w + n * .06 * Math.sin(s * Math.PI * 9)];
      B.quad('curtain', P(t, y0), P(q, y0), P(q, y1), P(t, y1), { n: [0, 0, n], uv: [t, .1, q, 1], su: 1, sv: 2 }); }
    B.box('curtain', u - width / 2 - .1, u + width / 2 + .1, y1 - .12, y1 + .18, w - .12, w + .12, { col: '#e8c0c0' }); B.box('plain', u - width / 2 - .1, u + width / 2 + .1, y1 - .17, y1 - .12, w - .13, w + .13, { col: '#d9a62e' });
    B.box('plain:lamp', u - .22, u + .22, y1 + .26, y1 + .44, w - .03, w + .03, { col: '#3fd07a', glow: true });
  }
  // the armchairs, one instanced mesh per level
  {
    const sg = seatGeometry(), map = T.velvet, m4 = new THREE.Matrix4(), c = new THREE.Color();
    for (const level of [LOW, MID]) {
      const list = SEATS.filter(s => s[1] === level), mat = basic({ map }); dimmed.push([mat, .28]);
      const g = sg.clone(), mesh = new THREE.InstancedMesh(g, mat, list.length); addGround(mesh, H0);
      list.forEach(([u, y, w], i) => { mesh.setMatrixAt(i, m4.makeTranslation(u, y, w));
        let l = .72; for (const [a, b] of lampsAt) l += .34 / (1 + ((u - a) ** 2 + (w - b) ** 2) / 9); if (level === MID && u < 42) l += .1;
        mesh.setColorAt(i, c.set('#c4101e').multiplyScalar(l * (.93 + .07 * ((i * 7) % 3) / 2))); });
      mesh.computeBoundingSphere(); mesh.renderOrder = 812; hallG.add(mesh);
    }
    sg.dispose();
  }
  // screen and projector beam
  const screenMat = new THREE.MeshBasicMaterial({ map: film.texture, fog: false, toneMapped: false });
  const screen = new THREE.Mesh(addGround(new THREE.Mesh(new THREE.PlaneGeometry(9.6, 5.4)), H0).geometry, screenMat);
  screen.position.set(58.6, -6.25, WC); screen.rotation.y = -Math.PI / 2; screen.renderOrder = 812; hallG.add(screen);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#cfd8ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  {
    const from = [36.2, -7.7, WC], to = [[58.5, -3.55, WC - 4.8], [58.5, -3.55, WC + 4.8], [58.5, -8.95, WC + 4.8], [58.5, -8.95, WC - 4.8]], p = [];
    for (let i = 0; i < 4; i++) p.push(...from, ...to[i], ...to[(i + 1) % 4]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const beam = new THREE.Mesh(g, beamMat); addGround(beam, H0); beam.renderOrder = 813; beam.visible = false; hallG.add(beam); beamMat.userData.mesh = beam;
  }

  // ------------------------------------------------------------ Mario Nanni's canopy in the square
  const canopy = group('canopy'), bulbs = [], pieces = new Map();
  {
    const lam = (color, o) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...o });
    const steel = lam('#4a3d33'), red = lam('#c10f24', { emissive: '#3a0308' }), glass = new THREE.MeshPhongMaterial({ color: '#bcd8dc', transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide, shininess: 90, specular: '#ffffff' });
    // every part belongs to a named piece that can break off (lib/canopy-break.js); 'kerb' never does
    let tag = 'kerb';
    const lists = new Map(), add = (mat, g) => { let l = lists.get(mat); if (!l) lists.set(mat, l = []); const q = g.index ? g.toNonIndexed() : g; q.userData.tag = tag; l.push(q); };
    const bays = [[-7.1, -2.4], [-2.4, 2.4], [2.4, 7.1]];
    const box = (mat, x0, x1, y0, y1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); add(mat, g); };
    const rod = (mat, a, b, s, s2 = s) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), g = new THREE.BoxGeometry(s, D.length(), s2); g.translate(0, D.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())); g.translate(A.x, A.y, A.z); add(mat, g); };
    const quad = (mat, a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); g.computeVertexNormals(); add(mat, g); };
    // sides lean inwards; the roof sags in the middle like a sail
    const side = y => 3.35 - .17 * y, roofY = u => 3.95 + .85 * (u / 2.55) ** 2, zs = [-7, -2.4, 2.4, 7];
    for (const s of [-1, 1]) {
      zs.forEach((z, i) => { tag = `post${s}${i}`; rod(steel, [s * 3.15, 0, z], [s * side(roofY(2.55)), roofY(2.55), z], .17, .22); });
      bays.forEach(([a, b], k) => { tag = `rail${s}|${k}`; for (const y of [3.35, roofY(2.55)]) rod(steel, [s * side(y), y, a], [s * side(y), y, b], .11); });
      for (let z = -7; z <= 7.01; z += .5) { tag = `rail${s}|${bayOf(z)}`; rod(steel, [s * side(3.35), 3.35, z], [s * side(roofY(2.55)), roofY(2.55), z], .05); }
      bays.forEach(([a, b], k) => { const z0 = Math.max(a, -7), z1 = Math.min(b, s < 0 ? 7 : 1.5); if (z1 <= z0) return; tag = `glass${s}|${k}`; quad(glass, [s * 3.17, .12, z0], [s * 3.17, .12, z1], [s * side(3.3), 3.3, z1], [s * side(3.3), 3.3, z0]); });
      for (let z = -4.7; z < 7; z += 4.7) if (s < 0) { tag = `glass${s}|${bayOf(z)}`; rod(steel, [s * 3.17, .05, z], [s * side(3.35), 3.35, z], .035); }
    }
    // curved ribs under a glazed roof
    for (let z = -7; z <= 7.01; z += .875) { tag = `rib${Math.round(z * 1000)}|${bayOf(z)}`; for (let i = 0; i < 12; i++) { const a = -2.55 + i * .425, b = a + .425; rod(steel, [a, roofY(a) - .06, z], [b, roofY(b) - .06, z], .26, .05); } }
    bays.forEach(([za, zb], k) => { tag = `roofglass${k}`; for (let i = 0; i < 12; i++) { const a = -2.6 + i * .4333, b = a + .4333; quad(glass, [a, roofY(a) + .1, za], [b, roofY(b) + .1, za], [b, roofY(b) + .1, zb], [a, roofY(a) + .1, zb]); } });
    for (const z of [-7, 7]) { tag = `end|${bayOf(z)}`; rod(steel, [-side(3.1), 3.1, z], [side(3.1), 3.1, z], .08); for (const u of [.6, 2]) rod(steel, [u, 0, z], [u, roofY(u), z], .08); }
    tag = 'endglass|0'; quad(glass, [-3.15, .1, -7], [3.15, .1, -7], [side(3.1), 3.1, -7], [-side(3.1), 3.1, -7]);
    // the low kerb and rail between the red wall and the stair: they stay when the wall is gone
    tag = 'kerb'; for (const y of [.06, 1.02]) rod(steel, [-.2, y, -4.6], [-.2, y, 5.5], y < .5 ? .14 : .05);
    tag = 'redwall';
    // the red wall that carries the name and lines the stair
    box(red, .02, .34, 0, 2.55, -4.5, 5.5);
    // lift: a steel drum with its doors, and the dark column behind it
    tag = 'lift'; const drum = new THREE.CylinderGeometry(1.1, 1.1, 2.35, 28, 1, false); drum.translate(1.75, 1.175, 3.9); add(lam('#b8bcc0'), drum);
    for (const [y, h] of [[0, .1], [2.35, .12]]) { const g = new THREE.CylinderGeometry(1.17, 1.17, h, 28); g.translate(1.75, y + h / 2, 3.9); add(steel, g); }
    for (const a of [-.34, 0, .34]) box(steel, 1.75 + Math.sin(a) * 1.11 - .015, 1.75 + Math.sin(a) * 1.11 + .015, .1, 2.25, 3.9 + Math.cos(a) * 1.11 - .015, 3.9 + Math.cos(a) * 1.11 + .015);
    tag = 'column'; const column = new THREE.CylinderGeometry(.45, .45, 3.9, 16); column.translate(1.3, 1.95, 2.2); add(lam('#111013'), column);
    // kerb and handrail around the stair opening
    tag = 'kerb';
    for (const [a, b] of [[[-3, 5.5], [-3, -4.6]], [[-3, -4.6], [0, -4.6]]]) { rod(steel, [a[0], .06, a[1]], [b[0], .06, b[1]], .14); rod(steel, [a[0], 1.02, a[1]], [b[0], 1.02, b[1]], .06); const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.4); for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; rod(steel, [x, 0, z], [x, 1.02, z], .045); } }
    // bulbs on their wires along the red wall
    tag = 'redwall';
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe8b0', toneMapped: false }); bulbs.push(bulbMat);
    for (let z = -4; z < 5.2; z += .66) { rod(steel, [-.22, 3.75, z], [-.22, 2.75, z], .012); const g = new THREE.SphereGeometry(.065, 8, 6); g.translate(-.22, 2.7, z); add(bulbMat, g); }
    // brass lettering on both faces of the wall
    const gold = new THREE.MeshBasicMaterial({ map: T.gold, transparent: false, alphaTest: .25, color: '#e8d0a8' }), white = new THREE.MeshBasicMaterial({ map: T.cinema, alphaTest: .4 }); bulbs.push(gold, white);
    for (const s of [-1, 1]) { const x = .18 + s * .19, a = s < 0 ? -4.3 : 5.3, b = s < 0 ? 5.3 : -4.3;
      quad(gold, [x, 2.5, a], [x, 2.5, b], [x, 3.6, b], [x, 3.6, a]); quad(white, [x + s * .002, 1.55, a * .3 + b * .7 - (b - a) * .18], [x + s * .002, 1.55, a * .3 + b * .7 + (b - a) * .02], [x + s * .002, 1.9, a * .3 + b * .7 + (b - a) * .02], [x + s * .002, 1.9, a * .3 + b * .7 - (b - a) * .18]); }
    for (const [mat, list] of lists) {
      const n = list.reduce((s, g) => s + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let at = 0;
      const ranges = []; for (const g of list) { const last = ranges.at(-1), count = g.attributes.position.count; if (last?.tag === g.userData.tag) last.count += count; else ranges.push({ tag: g.userData.tag, start: at, count }); P.set(g.attributes.position.array, at * 3); N.set(g.attributes.normal.array, at * 3); U.set(g.attributes.uv.array, at * 2); at += g.attributes.position.count; g.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      const m = new THREE.Mesh(g, mat); addGround(m, H0); m.castShadow = !mat.transparent && !mat.map; m.receiveShadow = !mat.map; canopy.add(m);
      for (const q of ranges) if (q.tag !== 'kerb') (pieces.get(q.tag) || pieces.set(q.tag, []).get(q.tag)).push({ mesh: m, start: q.start, count: q.count });
    }
  }
  ctx.shadowsDirty = true;

  // ------------------------------------------------------------ everything that can be knocked about: one object each
  const loose = group('loose');
  root.updateWorldMatrix(true, true);
  const room = (x, z, f) => canStand(...local(x, z), f - H0);
  const prop = (u, w, y, mass, build, { lamps = [[u, y + 2.6, w, .55, 3]], amb = .5, dim = false } = {}) => {
    const B = new Bake(T, lamps, amb), o = new THREE.Group(); o.position.set(u, y, w); build(B);
    for (const m of B.meshes(H0, maker(dim))) { m.geometry.translate(-u, -y, -w); m.geometry.computeBoundingSphere(); m.renderOrder = 812; m.updateMatrix(); o.add(m); }
    loose.add(o); registerProp(ctx, o, { mass, walls: false, room }); return o;
  };
  const barLight = u => [[u, -3.4, -6, .7, 3], [u + 3.5, -3.4, -6, .6, 3]];
  // the bar: square tables of light wood with bentwood chairs, black stools at the counter, the programme stand, a plant
  for (const [u, w] of TABLES) {
    prop(u, w, MID, 12, B => { B.box('wood', u - .34, u + .34, MID + .72, MID + .76, w - .34, w + .34, { col: '#f0cd95' }); for (const [a, b] of [[-.28, -.28], [.28, -.28], [-.28, .28], [.28, .28]]) B.rod('wood', [u + a, MID, w + b], [u + a, MID + .72, w + b], .025, { col: '#d9ad74' }); }, { lamps: barLight(u) });
    for (const side of [-1, 1]) prop(u + side * .62, w, MID, 5, B => chair(B, u + side * .62, w, MID, side < 0 ? 0 : Math.PI, '#e0b47a'), { lamps: barLight(u) });
  }
  for (let u = 15.8; u < 24.6; u += 1.25) prop(u, -6.85, MID, 6, B => { B.turn('plain', u, -6.85, [[.19, MID + .76], [.19, MID + .81], [0, MID + .82]], { col: '#2b2724', n: 9 }); for (const [a, b] of [[-.16, -.16], [.16, -.16], [-.16, .16], [.16, .16]]) B.rod('plain', [u + a, MID, -6.85 + b], [u + a * .6, MID + .76, -6.85 + b * .6], .018, { col: '#77797e' }); B.rod('plain', [u - .13, MID + .3, -6.98], [u + .13, MID + .3, -6.98], .012, { col: '#77797e' }); }, { lamps: barLight(u) });
  prop(14.1, -7.9, MID, 9, B => { for (const d of [-.3, .3]) B.rod('plain', [14.1 + d, MID, -7.9], [14.1 + d, MID + 1.45, -7.9], .018, { col: '#151416' }); B.box('plain', 13.8, 14.4, MID + .45, MID + 1.35, -7.92, -7.88, { col: '#d9a62e', glow: true }); B.box('plain', 13.84, 14.36, MID + .49, MID + 1.31, -7.875, -7.87, { col: '#f4efe2', glow: true }); for (let k = 0; k < 12; k++) B.box('plain', 13.9, 14.3 - (k % 3) * .06, MID + 1.18 - k * .055, MID + 1.2 - k * .055, -7.868, -7.866, { col: '#55504a', glow: true }); }, { lamps: barLight(14) });
  prop(26.3, -8.05, MID, 18, B => { B.turn('plain', 26.3, -8.05, [[0, MID], [.19, MID], [.25, MID + .5], [0, MID + .48]], { col: '#3a3b3f', n: 10 }); for (let k = 0; k < 14; k++) { const a = k * 2.4, r = .12 + (k % 4) * .06, h = .8 + (k % 5) * .13; B.rod('plain', [26.3, MID + .45, -8.05], [26.3 + Math.cos(a) * r, MID + h, -8.05 + Math.sin(a) * r], .012, { col: '#3d5a32' }); B.turn('plain', 26.3 + Math.cos(a) * r, -8.05 + Math.sin(a) * r, [[0, MID + h - .1], [.09, MID + h], [0, MID + h + .14]], { col: k % 2 ? '#3f6b3a' : '#547d46', n: 5 }); } }, { lamps: barLight(24) });
  // the foyer: the black chairs and the red little tables
  const foyerLight = [[30, -2.4, 1, .8, 3.5], [33.5, -2.4, -5.5, .7, 3], [29, -2.4, -6, .7, 3]];
  for (const [u, w, yaw] of [[31.2, -4.5, 0], [31.2, -2.5, 0], [32.9, -4.4, Math.PI], [32.9, -3.3, Math.PI], [32.9, -2.2, Math.PI]]) prop(u, w, MID, 5, B => chair(B, u, w, MID, yaw, '#17120f', true), { lamps: foyerLight, amb: .42 });
  for (const [u, w] of [[32.05, -3.9], [32.05, -2.6]]) prop(u, w, MID, 8, B => { B.box('wood', u - .28, u + .28, MID + .62, MID + .67, w - .3, w + .3, { col: '#b0522c' }); for (const [a, b] of [[-.22, -.24], [.22, -.24], [-.22, .24], [.22, .24]]) B.rod('plain', [u + a, MID, w + b], [u + a, MID + .62, w + b], .02, { col: '#4a1c10' }); }, { lamps: foyerLight, amb: .42 });
  // the grand piano beside the stage, and its stool
  prop(55.1, -5.05, LOW, 220, B => {
    B.box('plain', 54.5, 55.9, LOW + .7, LOW + .98, -5.8, -4.3, { col: '#0d0c0e' }); B.box('plain', 54.25, 54.5, LOW + .72, LOW + .82, -5.75, -4.35, { col: '#e8e4da' });
    B.quad('plain', [54.6, LOW + .99, -5.8], [55.9, LOW + .99, -5.8], [55.9, LOW + 1.75, -4.6], [54.6, LOW + 1.75, -4.6], { col: '#17161a' });
    for (const [u, w] of [[54.65, -5.65], [54.65, -4.45], [55.75, -5.05]]) B.rod('plain', [u, LOW, w], [u, LOW + .7, w], .06, { col: '#0d0c0e' });
  }, { lamps: lampsAt.map(([u, w]) => [u, -2.2, w, .42, 3.6]), dim: true });
  prop(53.8, -5.05, LOW, 7, B => { B.box('plain', 53.62, 53.98, LOW + .42, LOW + .5, -5.4, -4.7, { col: '#2a1214' }); for (const [a, b] of [[-.14, -.3], [.14, -.3], [-.14, .3], [.14, .3]]) B.rod('plain', [53.8 + a, LOW, -5.05 + b], [53.8 + a, LOW + .42, -5.05 + b], .018, { col: '#0d0c0e' }); }, { lamps: lampsAt.map(([u, w]) => [u, -2.2, w, .42, 3.6]), dim: true });

  // ------------------------------------------------------------ people: the barista, customers and somebody strolling
  const people = cinemaPeople(ctx, H0, world,
    [{ u: 19.4, y: MID, w: -8.0, face: [0, 1], pose: 'push' }, { u: 22.2, y: MID, w: -6.55, face: [-.2, -1], pose: 'drink' }, { u: 16.6, y: MID, w: -6.5, face: [.4, -1], pose: 'pockets' },
      { u: 26.0, y: MID, w: -6.0, face: [-1, -.4], pose: 'phone' }, { u: 40.4 + 4 * .92, y: LOW, w: -2.5 + 6 * .565, face: [1, 0], pose: 'sit' }, { u: 40.4 + 4 * .92, y: LOW, w: -2.5 + 7 * .565, face: [1, 0], pose: 'sit' }, { u: 40.4 + 9 * .92, y: LOW, w: -2.5 + 11 * .565, face: [1, 0], pose: 'sit' }],
    [{ y: MID, speed: .9, path: [[2, -5.3], [13.5, -5.6], [26.4, -5.6], [29.5, -3], [29.5, 2]] }, { y: MID, speed: .75, path: [[34, 2.6], [29, 2.6], [29, -7.5], [33.6, -7.5]] },
      { y: MID, speed: .7, path: [[38, -5.8], [53.5, -5.8]] }, { y: LOW, speed: .65, path: [[39, 9.6], [52, 9.6], [52, 7.8]] }]);

  // ------------------------------------------------------------ the counter of the Caffè Pathé
  const MENU = [['Caffè', 1.4, 'caffe'], ['Acqua', 1.5, 'acqua'], ['Spritz', 6, 'spritz'], ['Vino della casa', 5.5, 'vino'], ['Birra artigianale', 5.5, 'birra'], ['Gin tonic', 8, 'gintonic'], ['Panino', 6, 'panino'], ['Tagliere', 10, 'tagliere']];
  const bar = document.createElement('div'); bar.id = 'cinema-bar'; bar.hidden = true; document.body.append(bar); bar.addEventListener('pointerdown', e => e.stopPropagation());
  let order = '';
  const money = () => { const m = ctx.tobacco?.state?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; };
  const closeBar = () => { bar.hidden = true; };
  function drawBar() {
    bar.innerHTML = `<h2>Caffè Pathé</h2><p>Il bar del Modernissimo · portafoglio: <b>${money()}</b></p>
      ${MENU.map(([n, price], i) => `<div class="cb-row"><span>${n}<small>€${price.toFixed(2).replace('.', ',')}</small></span><button data-o="${i}">Ordina</button></div>`).join('')}
      <p class="cb-msg">${order}</p><div class="cb-row"><small>Quello che ordini finisce anche nello zaino (I). B per bere o mangiare.</small><button data-x>Chiudi</button></div>`;
    for (const b of bar.querySelectorAll('[data-o]')) b.onclick = () => {
      const [n, price, id] = MENU[b.dataset.o], broke = Number.isFinite(ctx.tobacco?.state?.money) && ctx.tobacco.state.money + 1e-6 < price;
      order = ctx.food?.buy(id, price) || 'Il banco è chiuso.'; ctx.audio?.play?.('door', .2);
      if (!broke && ctx.food) { closeBar(); ctx.food.hold(id); ctx.tobacco?.say?.(`${n}: ecco a te.`); } else drawBar();
    };
    bar.querySelector('[data-x]').onclick = closeBar;
  }
  const openBar = () => { order = ''; drawBar(); bar.hidden = false; document.exitPointerLock?.(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !bar.hidden) { e.stopPropagation(); closeBar(); } });

  // street level: the opening and the canopy are obstacles for everybody else
  const wall = (a, b) => geo.addWall(world(...a), world(...b));
  wall([-3, -4.6], [-3, 5.4]); wall([-.2, -4.6], [-.2, 5.4]); wall([-3, -4.6], [.4, -4.6]); wall([-3, 5.4], [-.2, 5.4]);
  // the canopy breaks: its posts, glass, red wall and lift (lib/canopy-break.js)
  const broken = canopyBreak(ctx, { canopy, pieces, world, yaw: -PHI, H0 });
  for (const s of [-1, 1]) [-7, -2.4, 2.4, 7].forEach((z, i) => broken.post(`post${s}${i}`, s * 3.1, z, .14, NEED.post));
  [[-7, -2.4], [-2.4, 2.4], [2.4, 7]].forEach(([a, b], k) => { broken.wall(`glass-1|${k}`, [-3.15, a], [-3.15, b]); if (a < 1.5) broken.wall(`glass1|${k}`, [3.15, a], [3.15, Math.min(b, 1.5)]); });
  broken.wall('endglass|0', [-3.15, -7], [3.15, -7]);
  broken.wall('redwall', [.36, -4.5], [.36, 5.5], NEED.redwall); broken.wall('redwall', [-.2, 5.5], [.36, 5.5], NEED.redwall);
  broken.post('lift', 1.75, 3.9, 1.15, NEED.lift); broken.post('column', 1.3, 2.2, .5, NEED.column);
  closed(geo, [[-2.9, -4.6], [.3, -4.6], [.3, 5.35], [-2.9, 5.35]].map(q => world(...q)));      // passers-by are never put down over the stair
  addPit(geo, [[-2.9, -4.6], [-.2, -4.6], [-.2, 5.4], [-2.9, 5.4]].map(q => world(...q)));
  // the cinema as the engine sees it (lib/geo.js): its floors by height, the stair cut into the square
  geo.addStorey?.({
    name: 'modernissimo',
    has(x, z) { const dx = x - PLACE[0], dz = z - PLACE[1]; return dx > -20 && dx < 62 && dz > -20 && dz < 30; },
    floor(x, z, y) {
      const [u, w] = local(x, z), up = H0 - (geo.height?.(x, z) ?? 0); let best = null;
      for (let i = 0; i < AREAS.length; i++) { const a = AREAS[i]; if (u < a[0] || u > a[1] || w < a[2] || w > a[3]) continue; const f = yOf(a, u, w) + up; if (f <= y + STEP && (best === null || f > best)) best = f; }
      return best;
    },
    cut(x, z) { const [u, w] = local(x, z); return u > -2.85 && u < -.25 && w > -4.55 && w < 5.35; },
    hit(x, y, z) { const f = this.floor(x, z, y - STEP + .2), [u] = local(x, z); return f === null || y < f + .04 || u > 1 && y > TOP + H0 - (geo.height?.(x, z) ?? 0) ? { kind: 'room' } : null; },
  });
  // warm light on the square at night
  const lamps = () => { if (!ctx.lights) return; for (const [u, w] of [[-1.4, -2], [-1.4, 3.5], [1.8, -3]]) { const [x, z] = world(u, w); ctx.lights.add({ x, y: 2.8, z, color: '#ffd9a0', intensity: 1.1, radius: 9, night: true }); } };

  // ------------------------------------------------------------ the hole in the ground
  // Seen from the street, the stair is drawn through a stencil cut in the paving; from inside, the interior draws over
  // whatever the city left behind the walls. The city's depth is only forgotten where the interior must win: from above,
  // where the eye looks down into the opening; from below, everywhere but up through it. So the canopy, the passers-by
  // and their shadows are never painted over by the rooms, nor seen through them.
  const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 3, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  const hole = new THREE.PlaneGeometry(2.9, 10); hole.rotateX(-Math.PI / 2); hole.translate(-1.45, .03, .5);
  const mask = new THREE.Mesh(hole, maskMat); addGround(mask, H0); mask.renderOrder = 810; root.add(mask);
  const reset = portalDepthReset(scene); reset.material.stencilRef = 3; reset.visible = false; reset.renderOrder = 811;
  reset.material.uniforms = { uGround: { value: H0 + .03 }, uPlace: { value: new THREE.Vector2(...PLACE) }, uTurn: { value: new THREE.Vector2(CP, SP) } };
  reset.material.vertexShader = `varying vec3 ray;
    void main(){ vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); ray = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, 1.0, 1.0); }`;
  reset.material.fragmentShader = `uniform float uGround; uniform vec2 uPlace, uTurn; varying vec3 ray;
    void main(){ float h = cameraPosition.y - uGround, t = -h / ray.y; bool opening = false;
      if (t > 0.0) { vec2 q = cameraPosition.xz + ray.xz * t - uPlace; float u = dot(q, uTurn), w = q.y * uTurn.x - q.x * uTurn.y; opening = u > -2.9 && u < 0.0 && w > -4.5 && w < 5.5; }
      if (opening != (h > 0.0)) discard; gl_FragColor = vec4(0.0); }`;
  for (const g of [stairG, barG, foyerG, hallG, loose]) g.visible = false;

  // ------------------------------------------------------------ walking inside, sitting down, the show
  const css = document.createElement('style'); css.textContent = `#cinema-act { position: fixed; left: 50%; bottom: calc(92px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 3; background: var(--paper, #f6ecda); color: var(--ink, #2b1d16); border: 0; border-radius: 9px; padding: 9px 16px; font: 600 15px/1.2 inherit; box-shadow: 0 2px 14px #0006; white-space: nowrap; cursor: pointer; }
#cinema-act[hidden] { display: none; } body.in-cinema #act, body.map-open #cinema-act { display: none !important; }
#cinema-bar { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(390px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(82vh / var(--ui, 1)); overflow: auto; padding: 16px 18px 14px; }
#cinema-bar[hidden] { display: none; } #cinema-bar h2 { margin: 0; font-size: 21px; color: #8a2a1e; } #cinema-bar p { margin: 4px 0 8px; font-size: 13px; color: #6b5748; } #cinema-bar .cb-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; } #cinema-bar small { color: #8a6f5c; margin-left: 6px; }
#cinema-bar button { border: 0; border-radius: 6px; padding: 6px 11px; background: #8a2a1e; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; }`; document.head.append(css);
  const button = document.createElement('button'); button.id = 'cinema-act'; button.type = 'button'; button.hidden = true; document.body.append(button);
  let u = 0, w = 0, y = 0, inside = false, far = camera.far, dark = 0, open = 0, clock = 0, frame = 0, sounding = false, bob = 0;
  const setLabel = text => { if (button.dataset.t === text) return; button.dataset.t = text; button.textContent = text ? (ctx.touch ? text : `E · ${text}`) : ''; button.hidden = !text; };
  const nearSeat = () => {                     // the middle of the row you are standing beside, or the chair in reach upstairs
    let best = null, bd = 1e9; for (const s of SEATS) { if (Math.abs(s[1] - y) > .5) continue; const du = Math.abs(s[0] - u), dw = Math.abs(s[2] - w); if (du > 1.3 || dw > 7) continue; const d = du * 4 + Math.min(dw, 2.5) + Math.abs(s[2] - WC) * .6; if (d < bd) { bd = d; best = s; } } return best; };
  // ---- seats for the walker (lib/sit.js): the bar, the stools, the foyer, and the armchairs of the hall
  const S = sitting(ctx), CAFE = S.venue({ name: 'Caffè Pathé', paper: true, menu: MENU }), COUNTER = { ...CAFE, service: 'banco' }, FILM = S.venue({ name: 'Cinema Modernissimo' });
  const chairs = [];
  const addChair = (cu, cw, tu, tw, extra) => { const [x, z] = world(cu, cw), [tx, tz] = world(tu, tw); chairs.push({ u: cu, w: cw, q: { x, z, h: .48, yaw: Math.atan2(x - tx, z - tz), floor: H0 + MID, venue: CAFE, table: { x: tx, z: tz, top: .76 }, ...extra } }); };
  for (const [tu, tw] of TABLES) for (const side of [-1, 1]) addChair(tu + side * .62, tw, tu, tw);
  for (let cu = 15.8; cu < 24.6; cu += 1.25) addChair(cu, -6.85, cu, -7.4, { h: .82, venue: COUNTER, table: (([tx, tz]) => ({ x: tx, z: tz, top: 1.1 }))(world(cu, -7.4)) });
  for (const [cu, cw, tw] of [[31.2, -4.5, -3.9], [31.2, -2.5, -2.6], [32.9, -4.4, -3.9], [32.9, -3.3, -3.9], [32.9, -2.2, -2.6]]) addChair(cu, cw, 32.05, tw);
  S.add((px, pz, feet, push) => { if (!inside || Math.abs(y - MID) > .5) return; for (const c of chairs) if (Math.abs(c.u - u) < 3.5 && Math.abs(c.w - w) < 3.5) push(c.q); });
  const armchairs = new Map();
  const armchair = s => { let q = armchairs.get(s); if (!q) { const [x, z] = world(s[0], s[2]); armchairs.set(s, q = { x, z, h: .48, eye: 1.36, forward: .3, film: true, pitch: s[1] === LOW ? .1 : -.08, yaw: Math.atan2(-CP, -SP), floor: H0 + s[1], venue: FILM }); } return q; };
  function toggleSeat() { const s = nearSeat(); if (s && S.sit(armchair(s))) clock = 0; }
  const atBar = () => Math.abs(y - MID) < .3 && u > 14.6 && u < 25.4 && w < -5.9 && w > -7.4;
  const use = () => { if (atBar()) openBar(); else toggleSeat(); };
  button.addEventListener('click', e => { e.stopPropagation(); use(); });
  const driver = {
    kind: 'walk', leave, key: code => { if (code === 'KeyE') use(); },
    update(dt, input) {
      const P = ctx.player;
      {
        const c = Math.cos(input.yaw), s = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y)), v = (input.speed ?? (input.run ? 9.5 : 5.2)) * dt / l;     // as fast as in the street
        const mx = (input.x * c - input.y * s) * v, mz = (-input.y * c - input.x * s) * v, du = mx * CP + mz * SP, dw = -mx * SP + mz * CP;
        const steps = Math.max(1, Math.ceil(Math.hypot(du, dw) / .12));
        for (let i = 0; i < steps; i++) { const a = du / steps, b = dw / steps;
          for (const [p, q] of [[a, b], [a, 0], [0, b]]) if ((p || q) && canStand(u + p, w + q, y)) { u += p; w += q; y = floorAt(u, w, y) ?? y; bob += Math.hypot(p, q) * 2.1; break; } }
        if (w > 6.6 && y > -.05) return leave();
      }
      const [x, z] = world(u, w); P.speed = Math.hypot(x - P.x, z - P.z) / (dt || 1); P.x = x; P.z = z; P.yaw = input.yaw; P.floor = y; P.lift = 0;
      const eye = y + EYE + Math.sin(bob) * .02, [ex, ez] = world(u, w);
      camera.position.set(ex, H0 - (geo.height?.(ex, ez) ?? 0) + eye, ez); camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      // deep down, nothing farther than the walls can be seen: a short view range saves drawing the city
      const want = eye < -3 && u > 3 ? 90 : far; if (camera.far !== want) { camera.far = want; camera.updateProjectionMatrix(); }
      setLabel(!bar.hidden ? '' : atBar() ? 'Ordina al bar' : nearSeat() ? 'Siediti e guarda il film' : '');
      if (!bar.hidden && !atBar()) closeBar();
    },
  };
  function enter() {
    if (ctx.driver || ctx.mode !== 'walk') return;
    [u, w] = local(ctx.player.x, ctx.player.z); u = Math.max(-2.55, Math.min(-.65, u)); w = Math.min(w, 5.45); y = floorAt(u, w, 0) ?? 0;
    inside = true; far = camera.far; ctx.driver = driver; document.body.classList.add('in-cinema'); setLabel('');
  }
  function leave() {
    if (!inside) return;
    inside = false; closeBar(); if (ctx.driver === driver) ctx.driver = null; document.body.classList.remove('in-cinema'); setLabel('');
    camera.far = far; camera.updateProjectionMatrix();
    ctx.placePlayer?.(...world(-1.6, 7.1), ctx.player.yaw);
  }
  // whatever the player drives goes down the stair too, and on below stays where a person could stand
  { const flights = new Geo(); flights.inBuilding = (x, z) => { const v = ctx.traffic?.driving.v; if (!v?.cinema) return false; const [a, b] = local(x, z); if (b > 5.6 && v.cy > -.1) return false; return !canStand(a, b, v.cy, Math.min(.4, v.hw * .6)); };   // (still on the square)
    const under0 = geo.under, vfloor0 = geo.vfloor.bind(geo), below0 = ctx.below;
    geo.under = v => {
      if (v && v.x !== undefined && (v.cinema || v === ctx.traffic?.driving.v && !v.deep)) {
        const [a, b] = local(v.x, v.z), hw = v.hw || .4;
        if (!v.cinema && hw < 1.2 && a > -2.75 && a < -.45 && b > 5 && b < 5.6 + (v.hl || 1) + .5 && -(v.vx || 0) * SP + (v.vz || 0) * CP < -.3) { v.cinema = true; v.deep = true; v.cy = 0; const D = ctx.traffic.driving; v.seen = !!D.first; D.first = true; }   // too tight for a camera behind: from the saddle
        if (v.cinema) { const y = floorAt(a, b, v.cy); if (y !== null) v.cy = y; if (v.wheelie < -.15) v.wheelie = -.15;   // no standing on the front wheel under a ceiling
          if (b > 5.8 + (v.hl || 1) + .5 && v.cy > -.1) { v.cinema = v.deep = false; if (v === ctx.traffic?.driving.v) ctx.traffic.driving.first = v.seen; return null; } return flights; }
      }
      return under0?.(v) ?? null;
    };
    // (a point beyond a wall takes the level the vehicle is on: no cliff there)
    geo.vfloor = (v, x, z) => { if (!v?.cinema) return vfloor0(v, x, z); let y = floorAt(...local(x, z), v.cy); if (y === null || y === undefined || Math.abs(y - v.cy) > 1.7) y = v.cy; return y + H0 - (geo.height?.(x, z) ?? 0); };
    ctx.below = (x, z, yaw, v) => { if (!v?.cinema) return below0?.(x, z, yaw, v); if (ctx.driver || ctx.mode !== 'walk') return; [u, w] = local(x, z); y = v.cy; if (!canStand(u, w, y)) [u, w] = local(v.x, v.z); inside = true; far = camera.far; ctx.driver = driver; document.body.classList.add('in-cinema'); setLabel(''); if (w < -4) { const [x0, z0] = world(0, 0), [x1, z1] = world(1, 0); ctx.look?.(Math.atan2(-(x1 - x0), -(z1 - z0)), 0); } };
  }
  ctx.modernissimo = { world, local, enter, leave, get state() { return { inside, u, w, y, seated: !!ctx.sit?.current, dark, open, audio: film.audio }; }, set: (a, b, c) => { u = a; w = b; y = c; }, canStand, floorAt };

  // Rain and snow (the weather layer comes after this one): the glazed canopy is a roof in the weather's roof map, so
  // nothing falls through it or down the stair, and underground the storm is only a murmur.
  function shelter() {
    const W = ctx.weather, roof = [[-3.2, -7.1], [3.2, -7.1], [3.2, 7.1], [-3.2, 7.1]].map(q => world(...q)), paint = W.roofs.update.bind(W.roofs), sound = W.audio.set.bind(W.audio);
    W.roofs.update = (x, z, t) => {
      if (!paint(x, z, t)) return false;
      const R = W.roofs, g = R.g; g.fillStyle = 'rgb(8,8,8)'; g.beginPath(); roof.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.fill();   // the map holds metres x 2
      R.data = g.getImageData(0, 0, g.canvas.width, g.canvas.height).data; return true;
    };
    W.roofs.x = 1e9;
    W.audio.set = (rain, wind, snow, covered, car, high, time) => {
      const down = inside && ctx.mode === 'walk' ? Math.max(0, Math.min(1, -y / 4)) : 0;
      sound(rain * (1 - .92 * down), wind * (1 - .95 * down), snow, covered || down > 0, car, high, time);
    };
  }

  let lit = false, sheltered = false;
  return dt => {
    broken.update(dt);
    if (!lit) { lit = true; lamps(); }
    if (!sheltered && ctx.weather) { sheltered = true; shelter(); }
    const walking = ctx.mode === 'walk';
    // walking into the mouth of the stair takes you down
    if (!inside && walking && !ctx.driver && ctx.player.lift < .6 && ctx.player.speed > .15) {
      const [a, b] = local(ctx.player.x, ctx.player.z), hx = -Math.sin(ctx.player.yaw), hz = -Math.cos(ctx.player.yaw);
      if (a > -2.8 && a < -.4 && b > 5.3 && b < 6.4 && -hx * SP + hz * CP < -.3) enter();
    }
    if (inside && ctx.driver !== driver && ctx.driver?.kind !== 'seat') { inside = false; closeBar(); document.body.classList.remove('in-cinema'); setLabel(''); camera.far = far; camera.updateProjectionMatrix(); }
    // (the map can be opened from inside: then the view is above the city again, and the walker waits below)
    // at the wheel: inside once the eye is below the paving
    const ride = !!ctx.traffic?.driving.v?.cinema;
    const under = inside && walking || ride && camera.position.y < H0 - (geo.height?.(camera.position.x, camera.position.z) ?? 0) - .15, d = Math.hypot(camera.position.x - PLACE[0], camera.position.z - PLACE[1]), near = under || d < 120;
    if (!under && camera.far !== far && inside) { camera.far = far; camera.updateProjectionMatrix(); }
    // the handlebars and dashboard of whoever rides down are drawn with the rooms, after the city has been forgotten
    if (ride) for (const c of scene.children) if (c.userData.cockpit && c.visible) c.traverse(o => { if (o.isMesh) o.renderOrder = 815; });
    canopy.visible = under || d < 450; mask.visible = !under && d < 120; reset.visible = near;
    reset.material.stencilFunc = under ? THREE.AlwaysStencilFunc : THREE.EqualStencilFunc;
    stairG.visible = near; barG.visible = foyerG.visible = hallG.visible = loose.visible = under || ride;
    people.update(dt, under || ride);
    for (const m of bulbs) m.color.setScalar(.75 + .25 * ctx.uniforms.uNight.value);
    // the show: lights down, curtain aside, picture on
    if (ctx.driver?.kind === 'seat') setLabel('');
    const show = under && !!ctx.sit?.current?.seat.film; if (show) clock += dt;
    const toward = (v, to, rate) => v + Math.max(-rate * dt, Math.min(rate * dt, to - v));
    dark = toward(dark, show ? 1 : 0, .55); open = toward(open, show && clock > .9 ? 1 : 0, .4);
    for (const [m, low] of dimmed) m.color.setScalar(1 - (1 - low) * dark);
    const k = open * open * (3 - 2 * open);
    for (const c of curtains) { c.g.scale.z = 1 - .82 * k; c.g.position.z = WC + c.side * 5.45 * .82 * k; }
    screenMat.color.setScalar(.14 + .86 * open); beamMat.opacity = .05 * open; beamMat.userData.mesh.visible = open > .05;
    if (hallG.visible && open > .3 && (frame += dt) > .05) { frame = 0; film.draw(Math.max(0, clock - 2.5)); }
    const wantSound = show && open > .5 && ctx.audio?.enabled !== false && !document.hidden; if (wantSound || sounding) { film.sound(wantSound, ctx.audioMix?.own); sounding = wantSound; } if (wantSound) ctx.audioMix?.venue('film', 1);
  };
}
