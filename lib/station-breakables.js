// What can be knocked off the station building and its outbuildings, drawn merged with the masonry: each box takes the
// triangles wholly inside it (lib/indoor.js carveProps), in station coordinates and heights over that group's floor.
// What stays is what holds something up (walls, columns, roofs, canopies, rails) and the places of memory.
import { carveProps } from './indoor.js';
import { at, ROT, AXES, WIDTH as W, DEPTH, PORCH, HALL, ROOMS, PLATFORM, OVEST, GALLERY } from './station-plan.js';
import { EST } from './station-est.js';
import { registerProp } from './indoor.js';
import { FRONT_MACHINES, BOOTHS } from './station-inside.js';

const spec = (u0, u1, y0, y1, d0, d1, mass, o = {}) => ({ at: at((u0 + u1) / 2, (d0 + d1) / 2), yaw: ROT, y: [y0, y1], half: [(u1 - u0) / 2, (d1 - d0) / 2], mass, floor: 0, ...o });

// the front, platform 1: after the painted panels are in place (the digital clock goes with its housing)
export function facade(ctx, group, { base, H, hands, roof }) {
  const s = [];
  // the terrace over the entrance holds what stands on it
  s.push({ solid: true, at: at(W / 2, -PORCH / 2), yaw: ROT, y: [7.65, 7.95], half: [W / 2, PORCH / 2 + .2], level: base });
  s.push({ solid: true, at: at(W / 2, .3), yaw: ROT, y: [5.6, 17], half: [W / 2, .35], level: base });      // and the wall behind it stops what is thrown: nothing flies into the upper floors and down into the hall
  s.push(spec(W / 2 - 2.33, W / 2 + 2.33, 7.94, 10.75, -PORCH - .16, -PORCH + .52, 130));      // the clock and the emblem over it
  for (let i = 1; i < 7; i++) { const u = (AXES[i] + AXES[i + 1]) / 2; s.push(spec(u - .23, u + .23, 3.3, 4.36, -.66, .02, 14)); }      // lanterns
  for (let a = .35, u = a + .2; u < W - a - 1.4; u += 1.55) if (!(u + 1.3 > W / 2 - 2.4 && u < W / 2 + 2.4)) s.push(spec(u - .08, u + 1.38, 7.94, 8.9, -PORCH - .4, -PORCH + .5, 60));      // planters
  // the eastern clock (the western one stands stopped for good)
  s.push(spec(W + .12 - .87, W + .12 + .87, 12.1, 15, -.92, .02, 80, { onMove: () => hands.stop = true, onReset: () => hands.stop = false }));
  // the café tables before the wing
  for (let u = 45; u < 58; u += 3.2) { const y = H(...at(u, 20.6)) + .3 - base;
    s.push(spec(u - .42, u + .42, y - .02, y + .82, 20.15, 21.05, 14, { floor: y }));
    for (const k of [-1, 1]) s.push(spec(u + k * .72 - .24, u + k * .72 + .24, y - .02, y + .98, 20.35, 20.85, 6, { floor: y })); }
  // the lamps under the platform canopy
  for (let u = PLATFORM.u0; u < PLATFORM.u1 - .1; u += 10) s.push(spec(u + 4.18, u + 7.22, roof - .13, roof - .01, PLATFORM.d0 + 3.33, PLATFORM.d0 + 3.62, 4));
  carveProps(ctx, group, s);
}

// the lamps in the ceilings of the open rooms, the bookshop's counter and shelves
function shopFittings(list) {
  const s = [], T = .5;
  for (const R of list) {
    const a = R.u0 + T, b = R.u1 - T, c = R.d0 + T, e = R.d1 - T;
    for (let u = a + 2; u < b - 2; u += 4.2) for (let d = c + 2; d < e - 1.5; d += 4) s.push(spec(u - .02, u + 1.42, R.h - .05, R.h - .005, d - .02, d + .52, 3));
    if (R.id === 'edicola') { s.push(spec(b - 2.35, b - 1.25, 0, 1.45, c + 2.85, e - 2.85, 200)); s.push(spec(b - .37, b - .005, .45, 2.75, c + .95, e - .95, 90)); }
  }
  return s;
}

// platform 1: the shop fronts (one mesh, `group` holds only it), and the lanterns and post boxes on the walls
export function shopfronts(ctx, group, list) { carveProps(ctx, group, list.map(([u, d, y]) => spec(u - 1.13, u + 1.13, y - .02, y + 3.14, d - .01, d + .09, 40))); }
export function platformWalls(ctx, group, lamps, boxes) {
  carveProps(ctx, group, [...lamps.map(([u, d]) => spec(u - .23, u + .23, 3.3, 4.36, d - .02, d + .66, 14)), ...boxes.map(([u, d]) => spec(u - .28, u + .28, .93, 1.7, d, d + .34, 30))]);
}

// the entrance hall and the rooms of the wing
export function inside(ctx, rooms) {
  const s = shopFittings(ROOMS.filter(R => !R.kind)), a = .6, b = W - .6, d0 = .62, d1 = DEPTH - .62;
  for (let i = 0; i < 4; i++) { const u = 6 + i * 8.8; s.push(spec(u - .02, u + 1.12, HALL - .12, HALL + .01, 3, 16.5, 30)); }      // long lamps
  for (let i = 0; i < 5; i++) { const x = 3 + i * 2.7; s.push(spec(b - .67, b - .03, 0, 2.27, d1 - x - .99, d1 - x + .04, 90)); }      // ticket machines
  { const L = d1 - d0; for (let i = 0; i < 6; i++) { const x = 3.1 + i * (L - 6.2) / 6, w = (L - 6.2) / 6 - .5; for (const v of [x - .3, x + w + .25]) s.push(spec(a + 1.83, a + 1.97, 0, 1.03, d0 + v - .07, d0 + v + .07, 8)); } }      // queue posts
  for (const u of FRONT_MACHINES) s.push(spec(u - .41, u + .41, 0, 2.09, .61, 1.13, 90));
  for (const [u0, u1, c, e] of BOOTHS) s.push(spec(u0 - .11, u1 + .11, 0, 2.76, c - .11, e + .11, 250));
  carveProps(ctx, rooms, s);
}

// the rooms of the western houses, each at its own floor level (one mesh per house)
export function shops(ctx, group, list) { carveProps(ctx, group, shopFittings(list)); }

// Piazzale Ovest: the lanterns, the door leaves, the stall and the planters of the forecourt
export function ovest(ctx, west) {
  const s = [], Wd = OVEST.u1 - OVEST.u0, D = OVEST.d1 - OVEST.d0;
  for (const x of [3.8, 11.4, 15.2]) s.push(spec(OVEST.u1 - .05, OVEST.u1 + .75, 3.42, 3.95, OVEST.d0 + x - .25, OVEST.d0 + x + .25, 5));
  for (const d of OVEST.doors) for (const k of [-1.2, 1.2]) s.push(spec(OVEST.u1 - .02, OVEST.u1 + .74, -.01, 3.42, d + k - .045, d + k + .045, 40));
  for (const k of [.2, .5, .8]) s.push(spec(OVEST.u0 + Wd * k - .55, OVEST.u0 + Wd * k + .55, 5.3, 7.61, OVEST.d0 + D / 2 - .55, OVEST.d0 + D / 2 + .55, 25));
  for (let u = GALLERY.u0; u < GALLERY.u1 - .1; u += 6.08) { const m = u + Math.min(GALLERY.u1 - u, 6.08) / 2; s.push(spec(m - .25, m + .25, 3.38, 3.85, GALLERY.d0 - .05, GALLERY.d0 + .7, 5)); }
  s.push(spec(-76.25, -72.4, -.05, 3.95, -28.45, -25.4, 260));
  for (const u of [-93, -83]) s.push(spec(u - .14, u + 3.34, -.05, 1.25, -26.36, -25.15, 150));
  carveProps(ctx, west, s);
}

// Piazzale Est: the ticket counter and the lamps of the hall
export function est(ctx, east) {
  const s = [spec(EST.u0 + 2.28, EST.u0 + 3.37, -.01, 2.52, EST.d0 + 3.35, EST.d0 + 12.65, 220)];
  for (let u = 3; u < EST.u1 - EST.u0 - 2; u += 5) for (const w of [4, 11.5]) s.push(spec(EST.u0 + u - .72, EST.u0 + u + .72, 3.82, 3.86, EST.d0 + w - .14, EST.d0 + w + .14, 3));
  carveProps(ctx, east, s);
}

// painted boards and signs: each a mesh of its own already, resting on the floor its heights count from
export function panels(ctx, list) {
  for (const mesh of list) {
    const G = mesh.geometry.attributes.aGround;
    registerProp(ctx, mesh, { mass: 7, floor: G ? G.getX(0) - 4096 : 0 });
  }
}
