// The Autostazione building, modelled on photographs: the long west front (ribbon glazing with white fins, gold
// STAZIONE AUTOLINEE, upper floor cantilevered over the shops), the yard front (brick panels, white windows, yellow
// AUTOSTAZIONE DI BOLOGNA), the ground-floor hall with its shops, ticket counters and bar, and what stands on the roof.
// Kit frame here: u north along the front, y up, d (the Kit's w) east into the building. See autostazione-plan.js.
import { col, PLASTER, BRICK, STONE, METAL, CONCRETE } from './places-kit.js';
import { at, W, D, REC, CEIL, TOP, SHOPS, DOORS_W, DOORS_E, BAR, TICKETS } from './autostazione-plan.js';

const CREAM = '#ded8c2', PALE = '#cfccc0', WHITE = '#eeece4', DARK = '#2c3033', GREEN = '#557565', BRICKC = '#b5764f', FLOOR = '#7c4238', FRAME = '#e9e8e2', TURQ = '#3f9a9a', STEEL = '#8b9096', BLUE = '#2d4874';
export const building = K => K.edge(at(0, 0), at(1, 0));       // selects the building frame
// a box with every face, so that nothing is ever seen hollow
export const B = (K, u0, u1, y0, y1, d0, d1, c = PALE, k = PLASTER) => K.box(u0, u1, y0, y1, d0, d1, k, c, { bottom: true, back: true });
// a wall along d = const (or u = const) with gaps [centre, width, head height]
function wallU(K, d0, d1, u0, u1, y0, y1, gaps, c, k) {
  let u = u0; for (const [g, w, h] of gaps.slice().sort((a, b) => a[0] - b[0])) { if (g - w/2 > u) B(K, u, g - w/2, y0, y1, d0, d1, c, k); if (h < y1) B(K, g - w/2, g + w/2, h, y1, d0, d1, c, k); u = g + w/2; }
  if (u1 > u) B(K, u, u1, y0, y1, d0, d1, c, k);
}

// ---- outside: masonry. `glass` is a second Kit for the windows (lit at night by its own material)
export function exterior(K, glass, S) {
  building(K); building(glass);
  const pane = (u0, u1, y0, y1, d, n, c = '#44606e') => glass.quad([u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d], 0, c);
  const paneU = (u, d0, d1, y0, y1, c = '#44606e') => glass.quad([u, y0, d0], [u, y0, d1], [u, y1, d1], [u, y1, d0], 0, c);
  // floor slabs, roof and coping
  B(K, 0, W, CEIL, 4.1, 0, D, PALE, CONCRETE);
  B(K, 0, W, 9.55, 9.95, 0, D, '#8e8a80', CONCRETE);
  for (const [u0, u1, d0, d1] of [[-.18, W + .18, -.18, .2], [-.18, W + .18, D - .2, D + .18], [-.18, .2, .2, D - .2], [W - .2, W + .18, .2, D - .2]]) B(K, u0, u1, 9.95, TOP, d0, d1, GREEN, METAL);
  // ---- west front, upper floor: pale spandrel, two rows of panes, white fins, the band that carries the letters
  B(K, 0, W, 4.1, 5.3, 0, .35, PALE, CONCRETE);
  B(K, 0, W, 8.45, 9.55, 0, .35, PALE, CONCRETE);
  pane(0, W, 5.3, 8.45, .24);
  B(K, 0, W, 6.28, 6.42, .14, .26, FRAME, METAL); B(K, 0, W, 7.36, 7.46, .16, .26, FRAME, METAL);
  const bays = 27, p = W/bays;
  for (let i = 0; i <= bays; i++) {
    const u = Math.min(W - .1, Math.max(.1, i*p)); B(K, u - .09, u + .09, 4.55, 8.5, -.3, .25, WHITE, METAL);
    if (i < bays) B(K, u + p/2 - .025, u + p/2 + .025, 5.3, 8.45, .17, .25, FRAME, METAL);
  }
  // ---- yard front, upper floor: cream render, brick panels under white four-light windows, a narrow one between
  const M = W/7;
  B(K, 0, W, 4.1, 4.95, D - .3, D, CREAM); B(K, 0, W, 8.15, 9.55, D - .3, D, CREAM);
  B(K, 0, W, 9.0, 9.08, D, D + .12, '#c6c0aa');
  for (let i = 0; i < 7; i++) {
    const u = i*M, a = u + .45, b = a + 6.4;
    B(K, u, a, 4.95, 8.15, D - .3, D, CREAM); B(K, a, b, 4.95, 6.2, D - .3, D - .06, BRICKC, BRICK); B(K, b, b + .55, 4.95, 8.15, D - .3, D, CREAM);
    B(K, b + 1.4, u + M, 4.95, 8.15, D - .3, D, CREAM); B(K, b + .55, b + 1.4, 4.95, 5.5, D - .3, D, CREAM);
    pane(a, b, 6.2, 8.15, D - .18); pane(b + .55, b + 1.4, 5.5, 8.15, D - .18);
    for (let k = 0; k <= 4; k++) B(K, a + k*1.6 - .04, a + k*1.6 + .04, 6.2, 8.15, D - .2, D - .08, FRAME, METAL);
    for (const y of [6.2, 7.5, 8.09]) B(K, a, b, y, y + .06, D - .2, D - .08, FRAME, METAL);
    B(K, a - .1, b + .1, 6.1, 6.2, D - .2, D + .08, WHITE);
  }
  // ---- the two ends
  for (const [u0, u1, s] of [[0, .3, -1], [W - .3, W, 1]]) {
    B(K, u0, u1, 4.1, 5.6, .35, D - .3, CREAM); B(K, u0, u1, 7.8, 9.55, .35, D - .3, CREAM);
    paneU(s < 0 ? .16 : W - .16, .35, D - .3, 5.6, 7.8);
    for (let d = .35; d < D - 1; d += 4.4) B(K, u0, u1, 5.6, 7.8, d, d + 1.6, CREAM);
    B(K, u0, u1, 5.6, 7.8, D - 1.4, D - .3, CREAM);
  }
  // ---- ground floor: west wall set back, east wall on the face, plain ends
  const gw = DOORS_W.map(u => [u, 2.2, 2.85]), ge = DOORS_E.map(([u, w]) => [u, w, 2.75]);
  wallU(K, REC, REC + .25, 0, W, 0, CEIL, gw, '#b9b4a6', PLASTER);
  wallU(K, D - .25, D, 0, W, 0, CEIL, ge, CREAM, PLASTER);
  B(K, 0, .25, 0, CEIL, REC + .25, D - .25, CREAM); B(K, W - .25, W, 0, CEIL, REC + .25, D - .25, CREAM);
  // door frames; the leaves stand open, folded back against the reveal
  for (const [list, d] of [[gw, REC + .12], [ge, D - .12]]) for (const [u, w, h] of list) {
    for (const s of [-1, 1]) B(K, u + s*w/2 - .05, u + s*w/2 + .05, 0, h, d - .18, d + .18, STEEL, METAL);
    B(K, u - w/2, u + w/2, h - .08, h + .04, d - .18, d + .18, STEEL, METAL);
    for (const s of [-1, 1]) for (const y of [.08, 1.05, h - .25]) B(K, u + s*(w/2 - .08) - .03, u + s*(w/2 - .08) + .03, y, y + .07, d + (d < 10 ? .18 : -.18 - w/2), d + (d < 10 ? .18 + w/2 : -.18), STEEL, METAL);
  }
  // slim piers under the cantilever and the thin canopy over the yard doors
  for (const u of [.35, 10.3, 18.6, 26.9, 35.2, 45.6, 53.9, W - .35]) { K.lathe(u, 1.1, [[.2, 0], [.18, .12], [.16, .2], [.16, CEIL]], CONCRETE, '#a7a59c', { n: 10 }); }
  B(K, 0, 52, 3.45, 3.68, D, D + 1.35, '#cfc8ae', CONCRETE); B(K, 0, 52, 3.36, 3.45, D + 1.25, D + 1.35, DARK, METAL);
  // ---- the steel stair at the north end of the yard front, turquoise, from the yard up to a first-floor door
  const n = 22, ya = .06, yb = 4.1;
  for (let i = 0; i < n; i++) { const u = 62.6 - (i + 1)*.33, y = ya + (yb - ya)*(i + 1)/n; B(K, u, u + .36, y - .07, y, D + .15, D + 1.45, STEEL, METAL); }
  for (const d of [D + .18, D + 1.42]) {
    K.rod([62.6, .1, d], [55.3, 4.05, d], .09, .09, METAL, TURQ, 6); K.rod([62.6, 1.15, d], [55.3, 5.1, d], .04, .04, METAL, TURQ, 6);
    for (let i = 0; i <= 7; i++) { const u = 62.6 - i*1.043, y = .1 + i*.564; K.rod([u, y, d], [u, y + 1.05, d], .03, .03, METAL, TURQ, 5); }
    K.rod([52.8, 5.1, d], [55.3, 5.1, d], .04, .04, METAL, TURQ, 6);
    for (const u of [52.9, 55.2]) K.rod([u, 0, d], [u, 5.1, d], .06, .06, METAL, TURQ, 6);
    K.rod([58.9, 0, d], [58.9, 2.1, d], .06, .06, METAL, TURQ, 6);
  }
  B(K, 52.8, 55.35, 4.0, 4.1, D, D + 1.45, STEEL, METAL);
  B(K, 53.3, 54.5, 4.1, 6.3, D - .02, D + .06, '#54686a', METAL);
  // ---- on the roof: two hoardings on lattice legs, the lift room, ducts, skylight boxes, aerials
  for (const [u0, u1] of S.hoardings) {
    for (let u = u0 + .4; u < u1; u += (u1 - u0 - .8)/3) { K.rod([u, TOP - .3, 2.4], [u, 14.3, 2.4], .06, .06, METAL, DARK, 5); K.rod([u, TOP - .3, 3.9], [u, 13.2, 2.4], .05, .05, METAL, DARK, 5); K.rod([u, 14.1, 2.4], [u, 14.5, 1.7], .03, .03, METAL, DARK, 4); B(K, u - .14, u + .14, 14.42, 14.56, 1.55, 1.85, DARK, METAL); }
    B(K, u0, u1, 11.3, 14.1, 2.25, 2.35, '#d6d6d0', METAL);
  }
  B(K, 7, 15, 9.95, 12.4, 9, 17, '#c9c5b6', CONCRETE); B(K, 6.8, 15.2, 12.4, 12.55, 8.8, 17.2, '#8e8a80', CONCRETE);
  for (let u = 4; u < W - 6; u += 8.6) { B(K, u, u + 4.6, 9.95, 10.75, D - 9, D - 6, '#bcb9ae', CONCRETE); B(K, u - .1, u + 4.7, 10.75, 10.86, D - 9.1, D - 5.9, '#d3d1c8', METAL); }
  for (const [u, d] of [[20, D - 3], [33, D - 4], [52, D - 2.5]]) { K.rod([u, 9.9, d], [u, 11.1, d], .35, .35, METAL, '#b8bab8', 10); K.rod([u, 11.1, d], [u + 1.5, 11.1, d], .35, .35, METAL, '#b8bab8', 10); K.lid([[u + 1.5, d - .3], [u + 1.56, d - .3], [u + 1.56, d + .3]], 11.1, METAL, col('#777'), 1); }
  for (const [u, d] of [[25, 6], [47, 12], [58, 30]]) { K.rod([u, 9.9, d], [u, 13.6, d], .035, .02, METAL, DARK, 4); for (const y of [12.6, 13, 13.4]) K.rod([u - .4, y, d], [u + .4, y, d], .015, .015, METAL, DARK, 4); }
}

// ---- the glass pavilion at the south-east corner (toilets below, offices above), red-edged roof
export function pavilion(K, glass) {
  building(K); building(glass);
  const d0 = D, d1 = 63.5, u0 = .2, u1 = 6;
  B(K, u0, u1, 0, 1.1, d0, d1, '#9ea3a6', METAL); B(K, u0, u1, 2.7, 3.3, d0, d1, '#aeb2b4', METAL);
  for (const [a, b] of [[u0, u0 + .12], [u1 - .12, u1]]) {
    glass.quad([a, 1.1, d0], [a, 1.1, d1], [a, 2.7, d1], [a, 2.7, d0], 0, '#5a7884'); glass.quad([b, 3.3, d0], [b, 3.3, d1], [b, 5.3, d1], [b, 5.3, d0], 0, '#5a7884'); glass.quad([a, 3.3, d0], [a, 3.3, d1], [a, 5.3, d1], [a, 5.3, d0], 0, '#5a7884');
    for (let d = d0; d <= d1 + .01; d += (d1 - d0)/8) B(K, a, b, 0, 5.3, d - .05, d + .05, STEEL, METAL);
    B(K, a, b, 4.2, 4.28, d0, d1, STEEL, METAL);
  }
  for (const [a, b] of [[d1 - .12, d1]]) { glass.quad([u0, 1.1, b], [u1, 1.1, b], [u1, 2.7, b], [u0, 2.7, b], 0, '#5a7884'); glass.quad([u0, 3.3, b], [u1, 3.3, b], [u1, 5.3, b], [u0, 5.3, b], 0, '#5a7884'); for (let u = u0; u <= u1 + .01; u += (u1 - u0)/3) B(K, u - .05, u + .05, 0, 5.3, a, b + .02, STEEL, METAL); }
  B(K, u1 - .04, u1 + .04, 0, 2.2, 49, 50.1, '#3a4448', METAL);      // the door
  B(K, u0 - .5, u1 + .6, 5.3, 5.5, d0, d1 + .6, '#e8e6de', METAL); B(K, u0 - .55, u1 + .65, 5.5, 5.82, d0, d1 + .65, '#9d2b34', METAL); B(K, u0 - .35, u1 + .45, 5.82, 5.9, d0, d1 + .45, '#8c8e8c', METAL);
}

// ---- inside: the hall, its shop fronts, counters, bar, stair and furniture. Lamps go into `lamp` (self-lit)
export function interior(K, lamp) {
  building(K); building(lamp);
  const floor = (u0, u1, d0, d1, y, c, k = BRICK) => K.quad([u0, y, d0], [u0, y, d1], [u1, y, d1], [u1, y, d0], k, c);
  // maroon tiles inside and under the cantilever, the yellow guide strip from the door to the counters
  floor(0, W, 0, D, .025, FLOOR);
  for (const [u0, u1, d0, d1] of [[40.2, 40.55, .4, 22.4], [33, 40.55, 29.6, 29.95], [40.2, 40.55, 22.4, 29.95], [10.4, 33, 29.6, 29.95]]) floor(u0, u1, d0, d1, .034, '#c9a22c', PLASTER);
  // ceiling with rows of long fluorescent fittings
  K.quad([0, 3.44, REC], [W, 3.44, REC], [W, 3.44, D], [0, 3.44, D], PLASTER, '#dcd9d0');
  K.quad([0, 3.45, 0], [W, 3.45, 0], [W, 3.45, REC], [0, 3.45, REC], PLASTER, '#bdb8aa');
  const tube = (u0, u1, d0, d1) => { B(lamp, u0, u1, 3.36, 3.43, d0, d1, '#fff8e8'); };
  for (let u = 13; u < 48; u += 5) for (let d = 25; d < 36; d += 3.6) tube(u, u + .3, d, d + 2.2);
  for (let d = 8; d < 22; d += 4) for (const u of [36.8, 43.6]) tube(u, u + 2.2, d, d + .3);
  for (const u of [4, 16, 28, 48, 58]) tube(u, u + 1.6, 2.4, 2.7);
  for (const u of [2, 5.5]) for (let d = 25; d < 36; d += 3.6) tube(u, u + .3, d, d + 2.2);
  for (let u = 51; u < 59; u += 3) for (let d = 16; d < 36; d += 5) tube(u, u + 1.2, d, d + 1.2);
  // ---- shop fronts: plinth, posts, display behind (textured quads are added by the layer), sign band above
  for (const s of SHOPS) {
    const flat = s.face[1] === 'u', line = flat ? (s.face === '+u' ? s.u1 : s.u0) : (s.face === '+d' ? s.d1 : s.d0), a = flat ? s.d0 : s.u0, b = flat ? s.d1 : s.u1, n = s.face[0] === '+' ? 1 : -1;
    const bar = (t0, t1, y0, y1, depth, c, k = METAL) => { const q0 = Math.min(line, line - n*depth), q1 = Math.max(line, line - n*depth); flat ? B(K, q0, q1, y0, y1, t0, t1, c, k) : B(K, t0, t1, y0, y1, q0, q1, c, k); };
    bar(a, b, 0, .35, .2, '#54534f', STONE); bar(a, b, 2.5, 2.62, .2, STEEL); bar(a, b, 2.62, 3.44, .14, s.tint, PLASTER);
    const m = Math.max(2, Math.round((b - a)/1.8)); for (let i = 0; i <= m; i++) { const t = a + (b - a)*i/m; bar(Math.max(a, t - .05), Math.min(b, t + .05), .35, 2.5, .12, STEEL); }
    const behind = line - n*.34; flat ? B(K, behind - .03, behind + .03, 0, 3.44, a, b, '#cbc6b8') : B(K, a, b, 0, 3.44, behind - .03, behind + .03, '#cbc6b8');
    // party walls, so that no shop is open at the side
    for (const t of [a, b]) { const q0 = Math.min(line, line - n*.36), q1 = Math.max(line, line - n*.36); flat ? B(K, q0, q1, 0, 3.44, t - .04, t + .04, '#b9b4a6') : B(K, t - .04, t + .04, 0, 3.44, q0, q1, '#b9b4a6'); }
  }
  // blue band over the fronts that close the hall
  const wall = (u0, u1, d0, d1, c = '#d5d0c2') => { B(K, u0, u1, 0, 3.44, d0, d1, c); B(K, u0 - .015, u1 + .015, 2.95, 3.3, d0 - .015, d1 + .015, BLUE); };
  wall(49.1, 49.3, REC + .25, 13.2);
  wall(8.1, 8.3, TICKETS.d1, D - .25); wall(8.3, 10, TICKETS.d1 - .1, TICKETS.d1 + .1); wall(17.2, 17.4, 36.45, D - .25);
  wall(40.8, 41, 36.45, D - .25); wall(42.9, 43.05, 36.45, D - .25); wall(21.75, 21.85, 36.45, D - .25);
  wall(20.7, 20.85, REC + .25, 16.4); wall(33.6, 33.8, REC + .25, 16.4);
  // ---- TPER-style ticket hall at the south end: counter, glass screen, stations, the back wall
  const t = TICKETS.u1;
  B(K, t - .75, t, 0, 1.05, TICKETS.d0 + .1, TICKETS.d1 - .1, '#d7d3c8'); B(K, t - .85, t + .12, 1.05, 1.13, TICKETS.d0 + .1, TICKETS.d1 - .1, '#4a4c4e', STONE);
  B(K, t - .02, t + .02, .25, .85, TICKETS.d0 + .1, TICKETS.d1 - .1, '#a23b35');
  for (let d = TICKETS.d0 + .1; d <= TICKETS.d1; d += 2.6) { B(K, t - .42, t - .36, 1.13, 2.5, d - .04, d + .04, STEEL, METAL); }
  B(K, t - .45, t - .33, 2.45, 2.6, TICKETS.d0 + .1, TICKETS.d1 - .1, STEEL, METAL);
  for (let d = TICKETS.d0 + 1.4; d < TICKETS.d1; d += 2.6) { B(K, t - .7, t - .62, 1.13, 1.5, d - .25, d + .25, DARK, METAL); B(K, t - 1.9, t - 1.4, 0, .5, d - .25, d + .25, '#35383b'); B(K, t - 2, t - 1.9, 0, 1.1, d - .25, d + .25, '#35383b'); }
  B(K, 5.9, 6.1, 0, 3.44, TICKETS.d0, TICKETS.d1, '#e1ddd2');
  wall(6.1, t + .1, TICKETS.d0 - .12, TICKETS.d0 + .05, '#d5d0c2');
  B(K, t - .5, t - .3, 2.6, 3.44, TICKETS.d0 + .1, TICKETS.d1 - .1, '#d9d6cc');
  // ---- the bar: glazed front towards the hall, counter with green base and white top, tables
  for (const [a, b] of [[13.2, BAR.door[0]], [BAR.door[1], 36.45]]) {
    B(K, 49.14, 49.26, 0, .12, a, b, '#54534f'); B(K, 49.14, 49.26, 2.55, 2.66, a, b, STEEL, METAL);
    for (let d = a; d <= b + .01; d += (b - a)/Math.ceil((b - a)/2)) B(K, 49.16, 49.24, 0, 2.6, d - .04, d + .04, STEEL, METAL);
  }
  B(K, 49.1, 49.3, 2.66, 3.44, 13.2, 36.45, '#e8e5da');
  wall(49.3, BAR.u1, BAR.d0 - .2, BAR.d0); wall(BAR.u1, BAR.u1 + .2, BAR.d0, BAR.d1); wall(49.3, BAR.u1, BAR.d1, BAR.d1 + .2);
  wall(49.1, 49.3, 36.45, D - .25);
  B(K, 54.6, 55.5, 0, .95, 16, 27, '#7db52f'); B(K, 54.45, 55.65, .95, 1.08, 15.8, 27.2, WHITE, STONE); B(K, 54.6, 55.5, 0, .12, 16, 27, DARK);
  B(K, 57.9, 58.7, 0, 1.1, 16, 27, '#8a5c36'); for (const y of [1.55, 2.0]) B(K, 58.5, 58.9, y, y + .05, 16.5, 26.5, '#8a5c36');
  for (let d = 16.8; d < 26.4; d += .32) B(K, 58.6, 58.72, (d*7 % 2 < 1 ? 1.6 : 2.05), (d*7 % 2 < 1 ? 1.6 : 2.05) + .26 + (d*13 % 1)*.08, d, d + .11, ['#3f6b3a', '#7a3326', '#b8892f', '#32475c'][Math.floor(d*5) % 4]);
  B(K, 54.8, 55.2, 1.08, 1.5, 19, 19.9, STEEL, METAL); B(K, 54.8, 55.2, 1.08, 1.5, 23, 23.9, STEEL, METAL);
  for (let d = 17; d < 27; d += 2.4) { K.rod([54.9, 3.44, d], [54.9, 2.5, d], .006, .006, METAL, DARK, 4); K.rod([54.9, 2.5, d], [54.9, 2.15, d], .06, .06, METAL, '#cfd2d4', 8); }
  // green columns, as in the hall
  for (const [u, d] of [[17, 33.6], [30, 33.6], [44, 33.6], [17, 26], [30, 26], [44, 26]]) K.lathe(u, d, [[.24, 0], [.24, .1], [.19, .14], [.19, 3.44]], METAL, '#3d7a5e', { n: 12 });
  // stair up at the north side of the entrance corridor, roped off
  for (let i = 0; i < 12; i++) B(K, 44.1, 46, 0, (i + 1)*.22, 15.2 + i*.4, 15.6 + i*.4, '#a59e90', STONE);
  wall(46, 46.2, 15.2, 23.2);
  for (const d of [15.2, 17.8, 20.4]) K.rod([44.12, (d - 15.2)*.55, d], [44.12, (d - 15.2)*.55 + 1.1, d], .03, .03, METAL, STEEL, 5);
  K.rod([44.12, 1.1, 15.2], [44.12, 3.4, 19.4], .035, .035, METAL, STEEL, 5);
  wall(44, 46.2, 20, 23.2, '#c9c4b5');
  // departure boards hang from the ceiling on two rods each (the screens themselves are textured quads)
  for (const [u, d] of [[35.2, 29.8], [40.4, 9.5]]) for (const s of [-1.1, 1.1]) K.rod(d > 20 ? [u, 3.44, d + s] : [u + s, 3.44, d], d > 20 ? [u, 3.1, d + s] : [u + s, 3.1, d], .02, .02, METAL, DARK, 4);
  B(K, 35.14, 35.26, 1.98, 3.1, 28.4, 31.2, DARK, METAL); B(K, 39, 41.8, 1.98, 3.1, 9.44, 9.56, DARK, METAL);
}
export function bench(K, u, d, s, y = 0) {          // three perforated-steel seats; s: which way the sitter looks (along d)
  for (let i = -1; i <= 1; i++) { B(K, u + i*.62 - .27, u + i*.62 + .27, y + .42, y + .46, d - .22, d + .22, '#8f969b', METAL); B(K, u + i*.62 - .27, u + i*.62 + .27, y + .5, y + .92, d - s*.27 - .025, d - s*.27 + .025, '#8f969b', METAL); }
  B(K, u - .95, u + .95, y + .36, y + .42, d - .05, d + .05, '#5c6266', METAL);
  for (const a of [-.9, .9]) { B(K, u + a - .03, u + a + .03, y, y + .42, d - .2, d + .2, '#5c6266', METAL); B(K, u + a - .02, u + a + .02, y + .42, y + .6, d - s*.27 - .02, d - s*.27 + .02, '#5c6266', METAL); }
}

// ---- what can be pushed about inside: each thing is built around its own foot (u = d = 0) and becomes an object of its own
export function furniture() {
  const out = [], add = (u, d, mass, key, draw) => out.push({ u, d, mass, key, draw });
  // metal benches back to back down the hall, bins, vending machines
  for (const u of [14.5, 21, 27.5]) for (const [d, s] of [[33.2, -1], [34.0, 1]]) add(u, d, 60, 'bench' + s, K => bench(K, 0, 0, s));
  for (const [u, d] of [[12, 35.6], [33.5, 23.7], [47.5, 36], [34.4, 10]]) add(u, d, 18, 'bin', K => K.lathe(0, 0, [[.2, 0], [.24, .06], [.24, .8], [.26, .82], [.2, .9]], METAL, '#4b5358', { n: 10 }));
  for (const [u, c] of [[45.7, '#a8323a'], [46.9, '#2e5f8a']]) add(u, 35.98, 240, 'vending' + c, K => { B(K, -.5, .5, 0, 1.95, -.43, .42, c, METAL); B(K, -.42, .2, .65, 1.75, -.48, -.42, '#27343c', METAL); });
  // suitcases waiting at the left-luggage window
  for (let i = 0; i < 6; i++) { const c = ['#3a3f46', '#7a2f36', '#2f5466', '#54603a'][i % 4], h = (i % 3)*.08; add(22.61 + i*.62, 36.1, 11, 'case' + i, K => { B(K, -.21, .21, .02, .62 + h, -.17, .18, c); B(K, -.11, .11, .62 + h, .7 + h, -.02, .04, DARK); }); }
  // queue posts, each carrying the ribbon to the next
  for (let d = 25; d <= 34.5; d += 1.9) add(TICKETS.u1 + 1.6, d, 9, d < 34 ? 'queue' : 'queue-end', K => { K.lathe(0, 0, [[.17, 0], [.17, .03], [.03, .06], [.03, .98], [.05, 1]], METAL, STEEL, { n: 8 }); if (d < 34) B(K, -.01, .01, .9, .96, 0, 1.75, '#a23b35'); });
  // café tables and chairs
  for (const [u, d] of [[51.4, 16], [51.4, 20], [51.4, 24], [52, 34], [55.5, 34], [56.5, 31]]) {
    add(u, d, 12, 'table', K => K.lathe(0, 0, [[.24, 0], [.04, .04], [.04, .72], [.4, .73], [.4, .76], [0, .76]], METAL, WHITE, { n: 12 }));
    for (const s of [-.62, .62]) add(u, d + s, 5, 'chair' + s, K => { B(K, -.2, .2, .42, .47, -.2, .2, WHITE); B(K, -.2, .2, .47, .88, s*.3 - .03, s*.3 + .03, WHITE); for (const [a, b] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) B(K, a - .02, a + .02, 0, .42, b - .02, b + .02, STEEL, METAL); });
  }
  return out;
}
