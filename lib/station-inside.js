// Inside Bologna Centrale: the entrance hall (yellow marble, flat white ceiling with long lamps, ticket windows, train
// boards over the doors to the platform) and the waiting room that keeps the memory of 2 August 1980: the breach left
// open in the wall, the plaque with the names beside it and the mark in the floor where the bomb stood.
import * as THREE from 'three';
import { STONE, MARBLE, PLASTER, GLASS, METAL, LEAF, DOOR, ROUGH, CARVED } from './places-kit.js';
import { WIDTH as W, DEPTH, AXES, HALL, BACK_DOORS, ROOM, ROOMS, HALL_STAIR } from './station-plan.js';
import { face, IRON, STONEC } from './station-model.js';

const GREEN = '#56705f', WHITE = '#e8e3d6', GREY = '#aaa49a', FLOOR = 45;
// the front edge of a threshold, down into the ground: the floor is level, the pavement outside is not quite
const riser = (K, u0, u1, w, out) => { const P = [[u0, -.6, w], [u1, -.6, w], [u1, .022, w], [u0, .022, w]]; K.quad(...(out > 0 ? P : P.reverse()), STONE, STONEC); };
const box = (K, u0, u1, y0, y1, w0, w1, k, c) => K.box(u0, u1, y0, y1, w0, w1, k, c, { back: true, bottom: true });

export function* hall(K) {
  const a = .6, b = W - .6, d0 = .62, d1 = DEPTH - .62, S = HALL_STAIR, O = OFFICE;
  HALL_LOOSE.length = 0;
  face(K, 0, 0, W, 0);                                         // from here on (u, y, -d)
  const cube = (u0, u1, y0, y1, p, q, k, c) => box(K, u0, u1, y0, y1, -q, -p, k, c);
  const loose = (u0, u1, y0, y1, p, q, mass, o) => HALL_LOOSE.push([u0, u1, y0, y1, p, q, mass, o]);
  const lid = (u0, u1, p, q, y, c) => K.lid([[u0, -p], [u1, -p], [u1, -q], [u0, -q]], y, FLOOR, c, 1);
  lid(a, b, d0, d1, .02, '#8f8c85');
  // the wide dark red bands of the terrazzo, and the thresholds
  for (const [u0, u1, p, q] of [[1.6, 3.8, 1.6, 17.4], [3.8, 31.2, 1.6, 3.6], [3.8, 31.2, 15.4, 17.4], [31.2, 33.2, 1.6, 17.4]]) lid(u0, u1, p, q, .028, '#6f4038');
  for (const [doors, w, p, q] of [[AXES.slice(1, 8), 2.7, -.14, d0], [BACK_DOORS, 2.6, d1, DEPTH + .1]]) for (const u of doors) lid(u - w/2, u + w/2, p, q, .022, '#8d8578');
  for (const u of AXES.slice(1, 8)) riser(K, u - 1.35, u + 1.35, .14, 1);
  for (const u of BACK_DOORS) riser(K, u - 1.3, u + 1.3, -(DEPTH + .1), -1);
  K.lid([[a, -d0], [b, -d0], [b, -d1], [a, -d1]], HALL, PLASTER, '#dcd8cc', -1);
  // the long recessed lamps of the ceiling, with their louvres: each in three lengths, so that a blast brings down pieces
  // and not one beam fourteen metres long that stays propped across the hall
  for (const u of LAMPS) for (const [p, q] of [[2.6, 7.2], [7.2, 11.8], [11.8, 16.4]]) {
    const a0 = Math.max(p, 2.75), a1 = Math.min(q, 16.25);
    cube(u, u + 1.4, HALL - .09, HALL, p, q, METAL, '#5d5a52'); K.lid([[u + .14, -a0], [u + 1.26, -a0], [u + 1.26, -a1], [u + .14, -a1]], HALL - .1, 44, '#eee8d4', -1);
    for (let d = 3; d < 16.2; d += .34) if (d >= p && d < q) cube(u + .14, u + 1.26, HALL - .13, HALL - .1, d, d + .03, METAL, '#8d8a82');
    cube(u + .68, u + .72, HALL - .13, HALL - .1, a0, a1, METAL, '#8d8a82'); loose(u - .02, u + 1.42, HALL - .14, HALL + .01, p - .02, q + .02, 10);
  }
  yield;
  // ---- walls, drawn from inside: front and back with their doors, all in slabs of veined yellow marble
  const wall = (L, holes) => K.wall(0, L, 0, HALL, 0, { k: 22, c: '#cfae74', holes, thick: .01 });
  const slabs = (L, skip) => { let n = 0;
    for (let y = 0, row = 0; y < HALL - .05; y += 1.05, row++) for (let u = row % 2 ? -.62 : 0; u < L; u += 1.25) {
      const u0 = Math.max(0, u + .008), u1 = Math.min(L, u + 1.242), y0 = y + .008, y1 = Math.min(HALL, y + 1.042); n++;
      let parts = [[u0, u1]]; for (const [s0, s1, t0, t1] of skip) if (t1 > y0 + .02 && t0 < y1 - .02) parts = parts.flatMap(([p, q]) => q <= s0 || p >= s1 ? [[p, q]] : [[p, s0], [s1, q]].filter(r => r[1] - r[0] > .05));
      const c = SLABS[(n * 7 + row * 3) % SLABS.length];
      for (const [p, q] of parts) { K.quad([p, y0, .006], [q, y0, .006], [q, y1, .006], [p, y1, .006], 22, c);
        const h = y1 - y0, w = q - p; if (w < .5 || h < .5) continue;
        for (let k = 0; k < 2; k++) { const s = ((n * 13 + k * 29) % 17) / 17, t = ((n * 5 + k * 11) % 13) / 13, x = p + w * (.05 + .45 * s), z = y0 + h * (.1 + .3 * t), x1 = x + w * (.25 + .2 * t), z1 = z + h * (.25 + .3 * s), tint = VEINS[(n + k) % 2];
          K.quad([x, z, .008], [x + .025, z, .008], [x1 + .02, z1, .008], [x1, z1, .008], 22, tint); } } } };
  // a door or window in its square portal of green marble, black metal between the arch and the portal
  const portal = (h, transom) => { const u = h.u, r = h.w/2, top = h.y + h.h, spring = top - r, edge = r + .32;
    for (const s of [-1, 1]) { box(K, u + (s < 0 ? -edge : r), u + (s < 0 ? -r : edge), 0, top + .06, 0, .14, MARBLE, GREEN);
      for (let i = 0; i < 8; i++) { const t = i/16*Math.PI, v = (i + 1)/16*Math.PI, A = [u + s*r*Math.cos(t), spring + r*Math.sin(t), .02], B = [u + s*r*Math.cos(v), spring + r*Math.sin(v), .02], C = [u + s*r, top, .02], P = s > 0 ? [C, B, A] : [C, A, B]; K.poly(P, METAL, '#15171a'); } }
    if (h.y) box(K, u - r, u + r, 0, h.y, 0, .07, MARBLE, GREEN);
    box(K, u - edge - .06, u + edge + .06, top, top + .36, 0, .16, MARBLE, GREEN);
    if (transom) { box(K, u - r, u + r, transom, transom + .42, 0, .08, METAL, '#17191c');
      for (const x of [-r/2.6, r/2.6]) box(K, u + x - .03, u + x + .03, transom + .42, spring + Math.sqrt(r*r - x*x), 0, .05, METAL, '#22252a'); } };
  const frameOf = h => [h.u - h.w/2 - .38, h.u + h.w/2 + .38, 0, h.y + h.h + .36];
  {
    const L = face(K, b, d0, a, d0), m = u => b - u;
    const doors = AXES.slice(1, 8).map(u => ({ u: m(u), y: 0, w: 2.7, h: 5.9, t: 'r', open: true }));
    const bars = [AXES[0], AXES[8]].map(u => ({ u: m(u), y: 1.2, w: 2.5, h: 4.7, t: 'r', fill: GLASS, d: .01 }));
    wall(L, [...doors, ...bars]); slabs(L, [...doors, ...bars].map(frameOf)); for (const h of doors) portal(h, 3.45); for (const h of bars) portal(h); yield;
  }
  {
    const L = face(K, a, d1, b, d1), doors = BACK_DOORS.map(u => ({ u: u - a, y: 0, w: 2.6, h: 4.7, t: 'r', open: true }));
    const rest = AXES.filter(u => !BACK_DOORS.includes(u) && u < O.u).map(u => ({ u: u - a, y: 1.2, w: 2.2, h: 3.5, t: 'r', fill: GLASS, d: .01 }));
    wall(L, [...doors, ...rest]); slabs(L, [...doors, ...rest].map(frameOf)); for (const h of doors) portal(h, 2.95); for (const h of rest) portal(h);
    // the black housing of the boards, right across the wall
    box(K, .1, O.u - a - .1, 5.05, 7.12, 0, .16, METAL, '#141519'); yield;
  }
  {  // west wall, with the opening of the stair to the underpass
    const L = face(K, a, d0, a, d1), door = { u: (S.d0 + S.d1)/2 - d0, y: 0, w: S.d1 - S.d0, h: 3, t: 'q', open: true };
    const lift = { u: 13.05 - d0, y: 0, w: 1.22, h: 2.43, t: 'q', open: true };
    wall(L, [door, lift]); slabs(L, [[door.u - door.w/2 - .02, door.u + door.w/2 + .02, 0, 3.04], [lift.u - .61, lift.u + .61, 0, 2.43]]); yield;
  }
  {
    const L = face(K, b, d1, b, d0); wall(L, []); slabs(L, []); yield;
  }
  face(K, 0, 0, W, 0);
  // ---- beyond the opening in the west wall: the head of the stair, lined with grey veined marble, under its chandelier
  { const { d0: s0, d1: s1, a0 } = S, inner = '#cfccc2';
    for (const [p, q] of [[[a0, s0], [a, s0]], [[a, s1], [a0, s1]], [[a0, s1], [a0, s0]]]) { const L = face(K, p[0], p[1], q[0], q[1]); K.wall(0, L, 0, 3, 0, { k: MARBLE, c: inner, thick: .01 });
      for (let y = .55, row = 0; y < 3; y += .55, row++) { box(K, 0, L, y, y + .012, 0, .004, STONE, '#8f8b80'); for (let x = row % 2 ? .45 : .9; x < L; x += .9) box(K, x, x + .012, y - .55, y, 0, .004, STONE, '#8f8b80'); }
      for (let x = .2, n = 0; x < L - .1; x += .23, n++) box(K, x, x + .02 + (n % 3) * .012, (n % 5) * .1, 3 - (n % 4) * .2, 0, .002, MARBLE, n % 2 ? '#aaa79c' : '#bdbab0'); }
    face(K, 0, 0, W, 0); K.lid([[a0, -s0], [a, -s0], [a, -s1], [a0, -s1]], 3, PLASTER, '#e4e0d4', -1);
    const u = -2.3, w = -(s0 + s1)/2;
    K.lathe(u, w, [[0, 2.62], [.5, 2.62], [.5, 2.98], [.1, 3]], 44, '#f7efd8', { n: 14 });
    K.lathe(u, w, [[0, 2.34], [.38, 2.34], [.38, 2.6], [0, 2.6]], 44, '#f3e9cf', { n: 14 });
    K.lathe(u, w, [[0, 1.72], [.1, 1.74], [.2, 1.95], [.22, 2.14], [.27, 2.16], [.28, 2.33], [0, 2.33]], 44, '#efe4c6', { n: 12 });
    for (let i = 0; i < 28; i++) { const t = i/28*Math.PI*2; K.rod([u + Math.cos(t)*.52, 2.6, w + Math.sin(t)*.52], [u + Math.cos(t)*.52, 2.96, w + Math.sin(t)*.52], .012, .012, METAL, '#d9d3bf', 4); }
    // handrails down both sides
    for (const [p, out] of [[s0 + .12, 1], [s1 - .12, -1]]) for (const h of [.78, 1.02]) { const slope = v => h + (v - a) * 4.2 / 9.6; K.rod([a + .1, h, -p], [a - .1, h, -p], .028, .028, METAL, '#c9ccd0', 6); K.rod([a - .1, h, -p], [-6.5, slope(-6.5), -p], .028, .028, METAL, '#c9ccd0', 6); K.rod([a - 1.6, slope(a - 1.6), -p], [a - 1.6, slope(a - 1.6), -p + out * .1], .012, .012, METAL, '#9a9da2', 4); }
    yield;
  }
  face(K, 0, 0, W, 0);
  { // the grey steel frame of the stair's folding gates
    const top = 3.02; for (const [p, q] of [[S.d0 - .34, S.d0 + .02], [S.d1 - .02, S.d1 + .34]]) { cube(a, a + .16, 0, top, p, q, METAL, '#9fa3a8'); for (let d = p + .06; d < q - .03; d += .07) cube(a + .16, a + .18, .05, top - .05, d, d + .02, METAL, '#c8cbce'); loose(a - .01, a + .19, 0, top, p - .01, q + .01, 45); }
    cube(a, a + .2, top, top + .2, S.d0 - .34, S.d1 + .34, METAL, '#a9adb2'); loose(a - .01, a + .21, top - .01, top + .21, S.d0 - .36, S.d1 + .36, 35);
    lid(a, a + .75, S.d0 + .2, S.d1 - .2, .045, '#d8ac2e'); for (let x = a + .1; x < a + .7; x += .12) for (let d = S.d0 + .3; d < S.d1 - .25; d += .12) cube(x, x + .05, .045, .055, d, d + .05, STONE, '#b98f1e'); }
  // ---- the wooden door south of the stair, with its glazed light
  { const p = 2.4, q = 5.2; cube(a, a + .08, 0, 4, p - .14, q + .14, METAL, '#26231f'); cube(a + .08, a + .12, 0, 3.05, p, q, DOOR, '#6b4a30');
    for (let d = p + .05; d < q - .05; d += .12) cube(a + .12, a + .14, .05, 3, d, d + .055, DOOR, '#8a6844');
    cube(a + .14, a + .16, .06, 2.3, p + .9, p + .93, METAL, '#26231f'); cube(a + .14, a + .2, 1.02, 1.08, p + .72, p + .86, METAL, '#c4c2bb');
    cube(a + .08, a + .1, 3.2, 3.85, p, q, GLASS, '#8fa6ae'); for (let d = p; d <= q; d += (q - p)/4) cube(a + .1, a + .13, 3.15, 3.9, d - .025, d + .025, METAL, '#26231f');
    loose(a - .01, a + .22, 0, 4.02, p - .16, q + .16, 80); }
  // the defibrillator and the two notices beside it
  cube(a, a + .22, 1.05, 1.62, 6.16, 6.6, METAL, '#e9ece8'); cube(a + .22, a + .24, 1.12, 1.55, 6.21, 6.55, METAL, '#1f7a55'); cube(a + .24, a + .25, 1.27, 1.4, 6.29, 6.47, METAL, '#e9ece8'); loose(a - .01, a + .26, 1.03, 1.64, 6.14, 6.62, 6);
  // the red extinguisher cabinet north of the stair
  cube(a, a + .2, .95, 2.05, 11.02, 11.66, METAL, '#b3242c'); cube(a + .2, a + .21, 1.05, 1.95, 11.11, 11.57, GLASS, '#7d5a55'); cube(a + .21, a + .24, 1.12, 1.75, 11.27, 11.41, METAL, '#c4201a'); loose(a - .01, a + .25, .93, 2.07, 11, 11.68, 18);
  // ---- the portal of the lift, in green marble (the cabin and its doors are lib/station-lifts.js)
  { const p = 12.1, q = 14; cube(a, a + .14, 0, 2.95, p - .2, p, MARBLE, GREEN); cube(a, a + .14, 0, 2.95, q, q + .2, MARBLE, GREEN); cube(a, a + .16, 2.55, 2.95, p, q, METAL, '#b9bbb8');
    cube(a + .14, a + .17, 1.05, 1.25, p - .15, p - .05, METAL, '#2c2e31'); }
  yield;
  // ---- the tobacconist in the north-west corner: shelves, counter, drink fridges
  { const p = 14.45, q = 18.3; cube(a, a + .12, 0, 3.2, p, q, METAL, '#1d1b19');
    for (let k = 0; k < 5; k++) { const y = .9 + k*.36; cube(a + .12, a + .34, y, y + .025, p + .1, q - .1, METAL, '#c9c6bd'); for (let d = p + .15, n = k; d < q - .2; d += .15, n++) cube(a + .14, a + .3, y + .025, y + .14 + (n * 7 % 5)*.03, d, d + .11, PLASTER, GOODS[n % GOODS.length]); }
    loose(a - .01, a + .35, 0, 3.22, p - .01, q + .01, 120);
    cube(a + 1.05, a + 1.55, 0, 1.02, p + .15, 16.5, METAL, '#20304a'); cube(a + 1, a + 1.62, 1.02, 1.08, p + .1, 16.55, STONE, '#d8d2c4');
    for (let d = p + .2, n = 0; d < 16.3; d += .22, n++) cube(a + 1.2, a + 1.45, 1.08, 1.14 + (n % 3)*.05, d, d + .16, PLASTER, GOODS[(n + 2) % GOODS.length]);
    loose(a + .99, a + 1.63, 0, 1.3, p + .09, 16.57, 90);
    for (const [s, t] of [[16.75, 17.5], [17.55, 18.3]]) { cube(a + .9, a + 1.5, 0, 2.05, s, t, METAL, '#24262b'); cube(a + 1.5, a + 1.52, .25, 1.85, s + .08, t - .08, 44, '#cfe4ea');
      for (let y = .35; y < 1.7; y += .34) for (let d = s + .12, n = 0; d < t - .14; d += .13, n++) cube(a + 1.52, a + 1.54, y, y + .24, d, d + .08, PLASTER, GOODS[(n + Math.round(y*3)) % GOODS.length]);
      loose(a + .89, a + 1.55, 0, 2.07, s - .01, t + .01, 110); } }
  // a camera up in the corner
  cube(a, a + .3, 4.9, 4.98, 2, 2.08, METAL, '#e4e2da'); K.ball(a + .36, 4.86, -2.04, .14, METAL, '#e4e2da', 8); loose(a - .01, a + .52, 4.7, 5.02, 1.88, 2.2, 3);
  yield;
  // ---- the glazed ticket office down the east side: thin steel posts to the ceiling, red fascia, glass over the counters
  { const u = O.u;
    for (const d of O.posts) { cube(u - .06, u + .06, 0, HALL - .02, d - .06, d + .06, METAL, '#c3c7cb'); for (let y = 3.6; y < HALL - .3; y += 1.15) cube(u - .09, u + .09, y, y + .08, d - .09, d + .09, METAL, '#8d9196'); }
    cube(u - .14, u + .1, 2.72, 3.34, d0, d1, METAL, '#b51a1f'); for (let i = 1; i < O.posts.length; i++) loose(u - .16, u + .12, 2.7, 3.36, i > 1 ? O.posts[i-1] : d0 - .01, i < O.posts.length - 1 ? O.posts[i] : d1 + .01, 25);
    for (const [p, q] of O.panes) { const n = Math.max(1, Math.round((q - p)/1.3)), w = (q - p)/n;
      for (let i = 0; i < n; i++) { const s = p + i*w + .07, t = p + (i + 1)*w - .07;
        cube(u - .02, u + .02, 1.08, 2.62, s, t, GLASS, '#9fb4bc'); cube(u - .03, u + .03, 2.62, 2.7, s, t, METAL, '#c3c7cb'); cube(u - .035, u - .02, 1.55, 1.75, s + .2, t - .2, PLASTER, '#f4f1e8');
        loose(u - .05, u + .05, 1.075, 2.705, s - .01, t + .01, 14, { mat: 'glass' });
        cube(u - .12, u + .3, 0, 1.0, s - .06, t + .06, METAL, '#8e8f8c'); cube(u - .2, u + .38, 1.0, 1.07, s - .07, t + .07, STONE, '#d8d4ca'); loose(u - .22, u + .4, 0, 1.074, s - .072, t + .072, 70); }
      // a departure screen hung under the fascia
      const m = (p + q)/2; cube(u - .2, u - .14, 1.85, 2.65, m - .5, m + .5, METAL, '#1b1d21'); cube(u - .215, u - .2, 1.91, 2.59, m - .44, m + .44, 44, '#31506e'); for (let y = 2; y < 2.55; y += .11) cube(u - .225, u - .215, y, y + .035, m - .38, m + .38 - (Math.round(y*9) % 3)*.14, 44, '#e8e6df');
      loose(u - .23, u - .13, 1.84, 2.66, m - .52, m + .52, 12); }
    // the white gateway of the first entrance
    const [e0, e1] = O.entries[0]; for (const d of [e0 + .12, e1 - .12]) { cube(u - .75, u - .55, 0, 2.6, d - .1, d + .1, METAL, '#eceae4'); loose(u - .77, u - .53, 0, 2.6, d - .12, d + .12, 35); }
    cube(u - .77, u - .53, 2.6, 2.95, e0, e1, METAL, '#eceae4'); loose(u - .79, u - .51, 2.59, 2.97, e0 - .02, e1 + .02, 25);
    // inside: desks, screens, chairs
    for (const d of O.desks) { cube(35.3, 36.1, .72, .78, d - .75, d + .75, METAL, '#b98a5a'); cube(35.35, 36.05, 0, .72, d - .75, d - .69, METAL, '#6d6f72'); cube(35.35, 36.05, 0, .72, d + .69, d + .75, METAL, '#6d6f72'); cube(35.7, 35.76, .78, 1.2, d - .3, d + .3, METAL, '#1d1f22'); cube(35.695, 35.7, .84, 1.16, d - .26, d + .26, 44, '#6f93b5');
      loose(35.28, 36.12, 0, 1.22, d - .77, d + .77, 45); }
    for (let d = 1.6; d < 17.6; d += 1.1) { cube(37.35, 37.93, 0, 2.1, d, d + 1.02, METAL, '#7b8085'); cube(37.34, 37.35, .2, 1.9, d + .5, d + .52, METAL, '#2c2e31'); loose(37.33, 37.96, 0, 2.12, d - .01, d + 1.03, 70); }
    yield;
  }
  // ---- red ticket machines against the piers of both long walls
  for (const [list, w, f] of [[FRONT_MACHINES, d0, 1], [BACK_MACHINES, d1, -1]]) for (const u of list) { const at = (p, q) => f > 0 ? [w + p, w + q] : [w - q, w - p];
    cube(u - .36, u + .36, 0, 1.85, ...at(.14, .56), METAL, '#b32a2c'); cube(u - .38, u + .38, 1.85, 2.12, ...at(.14, .6), METAL, '#c4232a'); cube(u - .3, u + .3, 1.92, 2.04, ...at(.6, .61), PLASTER, '#f4f1e8');
    cube(u - .24, u + .24, 1.2, 1.66, ...at(.56, .58), 44, '#3c5d78'); cube(u - .2, u + .2, .82, 1.02, ...at(.56, .6), METAL, '#c4c2bb'); cube(u - .14, u + .14, .45, .6, ...at(.56, .575), METAL, '#1d1f22');
    loose(u - .39, u + .39, 0, 2.13, ...at(.13, .62), 90); }
  // ---- the Itallo desk: four thin posts, a red fascia all round, the counter on three sides
  { const [u0, u1, p, q] = ITALO, red = '#a3102f';
    for (const [u, d] of [[u0, p], [u1, p], [u1, q], [u0, q]]) cube(u - .04, u + .04, 0, 2.3, d - .04, d + .04, METAL, '#c3c7cb');
    for (const [x0, x1, y0, y1] of [[u0, u1, p, p + .08], [u0, u1, q - .08, q], [u0, u0 + .08, p + .08, q - .08], [u1 - .08, u1, p + .08, q - .08]]) { cube(x0 - .02, x1 + .02, 2.3, 2.78, y0 - .02, y1 + .02, METAL, red); loose(x0 - .05, x1 + .05, 2.29, 2.8, y0 - .05, y1 + .05, 18); }
    for (const [x0, x1, y0, y1] of [[u0 + .06, u1 - .06, p - .02, p + .4], [u0 - .02, u0 + .4, p + .42, q - .3], [u1 - .4, u1 + .02, p + .42, q - .3]]) { cube(x0, x1, 0, 1.05, y0, y1, METAL, red); cube(x0 - .02, x1 + .02, 1.05, 1.11, y0 - .02, y1 + .02, STONE, '#e8e4da'); cube((x0 + x1)/2 - .12, (x0 + x1)/2 + .12, 1.11, 1.45, (y0 + y1)/2 - .03, (y0 + y1)/2 + .03, METAL, '#1d1f22'); loose(x0 - .03, x1 + .03, 0, 1.47, y0 - .03, y1 + .03, 80); }
    for (const [u, d] of [[u0, p], [u1, p], [u1, q], [u0, q]]) loose(u - .05, u + .05, 0, 2.29, d - .05, d + .05, 12); }
  // ---- the blue totem of directions, and the advertising stand by the south-west corner
  { const [u, d] = TOTEM; cube(u - .45, u + .45, 0, .06, d - .2, d + .2, METAL, '#8d9196'); cube(u - .42, u + .42, .06, 2.5, d - .06, d + .06, METAL, '#1c4fa8'); loose(u - .48, u + .48, 0, 2.52, d - .22, d + .22, 40); }
  { const [u, d] = PROMO; cube(u - .5, u + .5, 0, .05, d - .2, d + .2, METAL, '#4a4e52'); cube(u - .46, u + .46, .05, 2.05, d - .05, d + .05, METAL, '#3a3f46'); loose(u - .52, u + .52, 0, 2.07, d - .22, d + .22, 30); }
  // the yellow ribbed path for the blind: between the middle doors, and from the stair to the ticket office
  for (const [u0, u1, p, q] of PATHS) { lid(u0, u1, p, q, .04, '#d8ac2e'); const along = u1 - u0 > q - p; for (let k = .07; k < .34; k += .08) along ? cube(u0, u1, .04, .048, p + k, p + k + .025, STONE, '#c2981f') : cube(u0 + k, u0 + k + .025, .04, .048, p, q, STONE, '#c2981f'); }
  K.world();
}

// ---- the plan of the entrance hall, from the photographs: front doors at d .62, platform doors at d 18.38, the stair to
// the underpass, the lift and the tobacconist on the west wall (south to north), the ticket office down the east side
export const OFFICE = { u: 33.4, posts: [.9, 3.5, 6, 8.5, 11.7, 14.3, 18.1], entries: [[6, 8.5], [11.7, 14.3]], panes: [[.68, 3.44], [3.56, 5.94], [8.56, 11.64], [14.36, 18.32]], desks: [2.2, 4.8, 10, 16.3] };
export const LAMPS = [5.5, 13.5, 21.5, 29];
export const FRONT_MACHINES = [1, 2, 3, 4, 5, 6].map(i => (AXES[i] + AXES[i + 1]) / 2);
export const BACK_MACHINES = [1, 2, 3, 4, 5, 6].map(i => (AXES[i] + AXES[i + 1]) / 2);
export const ITALO = [13.6, 16.4, 11, 13.2];
export const TOTEM = [23.6, 10.6], PROMO = [3.4, 2.6];
export const PATHS = [[19.1, 19.5, .7, 18.3], [1.4, 19.1, 8.7, 9.1], [19.5, 32.8, 7.05, 7.45]];
const SLABS = ['#d6b985', '#c9a46a', '#dfc696', '#cfae74', '#c4a474'], VEINS = ['#b5854a', '#e8d6ae'];
const GOODS = ['#a8432a', '#2f5d8c', '#d9a62e', '#3f7a52', '#e8e2d2', '#7a3a6a'];
// what of the hall can be knocked off, filled as it is drawn (lib/station-breakables.js): [u0, u1, y0, y1, d0, d1, mass]
export const HALL_LOOSE = [];
// Outline of the broken edge: x offset from the straight edge at each height, irregular but always the same
const JAG = [[0, .05], [.45, -.12], [.9, .1], [1.3, .02], [1.75, .28], [2.2, .06], [2.6, .22], [3.05, -.08], [3.5, .12], [3.95, -.14], [4.35, .04], [4.75, -.05]];
const TOP = JAG[JAG.length - 1][0];
export function* waitingRoom(K) {
  const R = ROOM, a = R.u0 + .12, b = R.u1 - .12, d0 = R.d0 + .42, d1 = R.d1 - .42, H = R.h;
  face(K, 0, 0, W, 0);
  K.lid([[a, -d0], [b, -d0], [b, -d1], [a, -d1]], .02, FLOOR, '#5e342d', 1);
  for (const [u, p, q] of [[R.front, -(R.d0 - .14), -d0], [R.back, -d1, -(R.d1 + .1)], [(R.breach[0] + R.breach[1])/2, -d1, -(R.d1 + .02)]]) K.lid([[u - 1.1, p], [u + 1.1, p], [u + 1.1, q], [u - 1.1, q]], .022, FLOOR, '#6b5a50', 1);
  riser(K, R.front - 1.1, R.front + 1.1, -(R.d0 - .14), 1); riser(K, R.back - 1.1, R.back + 1.1, -(R.d1 + .1), -1);
  K.lid([[a, -d0], [b, -d0], [b, -d1], [a, -d1]], H, PLASTER, WHITE, -1);
  for (let u = a + 2.2; u < b - 1; u += 4.2) { box(K, u, u + .5, H - .07, H, -(d1 - 2), -(d0 + 2), METAL, '#8d8a82'); K.lid([[u + .06, -(d0 + 2.1)], [u + .44, -(d0 + 2.1)], [u + .44, -(d1 - 2.1)], [u + .06, -(d1 - 2.1)]], H - .08, 44, '#d9d3bf', -1); }
  yield;
  // grey veined marble to head height and a ribbed beige band above, on the three plain walls
  const lined = (L, holes) => {
    K.wall(0, L, 0, 3.7, 0, { k: PLASTER, c: GREY, holes, thick: .01 });
    K.wall(0, L, 3.7, H, 0, { k: PLASTER, c: '#c6bca6', holes: holes.filter(h => h.y + h.h > 3.7), thick: .01 });
    for (let u = .12; u < L; u += .14) if (!holes.some(h => Math.abs(u - h.u) < h.w/2 + .1 && h.y + h.h > 3.7)) K.box(u, u + .05, 3.78, H - .1, 0, .025, PLASTER, '#b4aa95');
    for (let u = 1.6; u < L - .5; u += 1.6) if (!holes.some(h => Math.abs(u - h.u) < h.w/2 + .1)) K.box(u - .007, u + .007, 0, 3.7, 0, .006, STONE, '#7f796f');
  };
  { const L = face(K, b, d0, a, d0), m = u => b - u; lined(L, [{ u: m(R.front), y: 0, w: 2.3, h: 3.6, t: 'r', open: true }, ...R.windows.map(u => ({ u: m(u), y: 1.0, w: 2.0, h: 3.1, t: 'r', fill: GLASS, d: .01 }))]); yield; }
  { const L = face(K, a, d0, a, d1); lined(L, []); yield; }
  { const L = face(K, b, d1, b, d0); lined(L, []); yield; }
  // ---- the wall towards the platform, with the breach. Seen from inside: u - a to the right
  {
    const L = face(K, a, d1, b, d1), [g0, g1] = [R.breach[0] - a, R.breach[1] - a], door = { u: R.back - a, y: 0, w: 2.1, h: 3.9, t: 'r', open: true };
    const left = JAG.map(([y, x]) => [g0 + x, y]), right = JAG.map(([y, x]) => [g1 - x*.8 + .05*Math.sin(y*7), y]);
    // left of the breach (with the door), right of it, and above
    K.wall(0, g0 - .45, 0, H, 0, { k: PLASTER, c: GREY, holes: [door], thick: .01 });
    for (let i = 1; i < left.length; i++) K.quad([g0 - .45, left[i-1][1], 0], [left[i-1][0], left[i-1][1], 0], [left[i][0], left[i][1], 0], [g0 - .45, left[i][1], 0], PLASTER, GREY);
    for (let i = 1; i < right.length; i++) K.quad([right[i-1][0], right[i-1][1], 0], [g1 + .45, right[i-1][1], 0], [g1 + .45, right[i][1], 0], [right[i][0], right[i][1], 0], PLASTER, GREY);
    K.wall(g1 + .45, L, 0, H, 0, { k: PLASTER, c: GREY, holes: [], thick: .01 });
    // the lintel: one piece whose lower edge is as ragged as the sides
    const lo = left[left.length-1], ro = right[right.length-1], lintel = [lo, [g0 + .55, TOP + .2], [g0 + 1.15, TOP + .04], [g1 - .45, TOP + .3], ro];
    K.poly([[g0 - .45, TOP, 0], ...lintel.map(p => [p[0], p[1], 0]), [g1 + .45, TOP, 0], [g1 + .45, H, 0], [g0 - .45, H, 0]], PLASTER, GREY, { tri: THREE.ShapeUtils.triangulateShape([[g0 - .45, TOP], ...lintel, [g1 + .45, TOP], [g1 + .45, H], [g0 - .45, H]].map(p => new THREE.Vector2(...p)), []) });
    // the thickness of the broken wall, down to the outer face: bare stone, as it was left
    const Z = -.425, reveal = (pts, flip) => { for (let i = 1; i < pts.length; i++) { const p = pts[i-1], q = pts[i], P = [[p[0], p[1], 0], [p[0], p[1], Z], [q[0], q[1], Z], [q[0], q[1], 0]]; K.quad(...(flip ? P.reverse() : P), ROUGH, '#9b9488'); } };
    reveal(left, true); reveal(right, false);
    reveal(lintel, true);
    // outer face of the breach, towards platform 1: the plaster round the ragged opening
    const outer = (p, q) => K.quad(p, q, [q[0], q[1], Z], [p[0], p[1], Z], STONE, '#cdaa70');
    for (let i = 1; i < left.length; i++) K.quad([left[i-1][0], left[i-1][1], Z], [g0 - .35, left[i-1][1], Z], [g0 - .35, left[i][1], Z], [left[i][0], left[i][1], Z], STONE, '#cdaa70');
    for (let i = 1; i < right.length; i++) K.quad([g1 + .35, right[i-1][1], Z], [right[i-1][0], right[i-1][1], Z], [right[i][0], right[i][1], Z], [g1 + .35, right[i][1], Z], STONE, '#cdaa70');
    const head = [[g0 - .35, TOP], ...lintel, [g1 + .35, TOP], [g1 + .35, 5.07], [g0 - .35, 5.07]].reverse();      // the same ragged edge, seen from the platform
    K.poly(head.map(p => [p[0], p[1], Z]), STONE, '#cdaa70', { tri: THREE.ShapeUtils.triangulateShape(head.map(p => new THREE.Vector2(...p)), []) });
    yield;
    // the plaque is hung here (painted by the layer); a marble frame round its place
    const p = R.plaque - a; box(K, p - 1.16, p + 1.16, 1.14, 3.62, 0, .03, STONE, '#b8ae98');
    // ---- the mark in the floor: a square of the old mosaic, the grey patch, a steel rail round it
    const lid = (u0, u1, w0, w1, y, c, k = FLOOR) => K.lid([[u0, w0], [u1, w0], [u1, w1], [u0, w1]], y, k, c, 1);
    const cu = R.plaque + .75 - a;
    lid(cu - 1.15, cu + 1.15, .08, 2.1, .045, '#cfc4a8');
    lid(cu - .95, cu - .65, .08, 2.1, .05, '#9a5c46');
    K.lid([[-.55, .65], [-.2, .42], [.38, .5], [.72, .85], [.66, 1.35], [.25, 1.68], [-.3, 1.6], [-.66, 1.15]].map(([x, z]) => [cu + x, z]), .058, PLASTER, '#77736c', 1);
    const posts = [[cu - 1.35, .1], [cu - 1.35, 2.3], [cu + 1.35, 2.3], [cu + 1.35, .1]];
    for (const [u, w] of posts) { K.rod([u, 0, w], [u, 1.0, w], .035, .035, METAL, '#c4c7c8', 8); K.lathe(u, w, [[.09, 0], [.09, .04], [0, .06]], METAL, '#c4c7c8', { n: 8 }); }
    for (let i = 1; i < posts.length; i++) K.rod([posts[i-1][0], 1.0, posts[i-1][1]], [posts[i][0], 1.0, posts[i][1]], .035, .035, METAL, '#d0d3d4', 8);
    // fresh flowers laid at the foot of the wall
    for (const [x, c] of [[-.75, '#d8872c'], [-.55, '#e3c53d'], [-.63, '#b8352c'], [-.43, '#ece6da'], [-.7, '#e8b02f']]) { K.rod([cu - .55 + x*.1, .06, .55], [cu + x, .52, .2], .015, .015, LEAF, '#4d6b35', 4); K.ball(cu + x, .56, .2, .075, CARVED, c, 7); }
    for (let i = 0; i < 6; i++) K.ball(cu - .72 + i*.07, .36 + (i % 2)*.08, .22, .09, LEAF, '#4d6b35', 6);
    yield;
  }
  // ---- rows of red seats along the two side walls
  face(K, 0, 0, W, 0);
  for (const [u, s] of [[a + .55, 1], [b - .55, -1]]) for (let d = d0 + 2; d < d1 - 3.6; d += .68) {
    box(K, u - .26, u + .26, .42, .48, -d - .58, -d, METAL, '#8e2f2b'); box(K, u - s*.3 - .04, u - s*.3 + .04, .5, .98, -d - .58, -d, METAL, '#8e2f2b');
    for (const e of [-d - .6, -d]) box(K, u - .26, u + .26, .62, .66, e - .02, e + .02, METAL, '#9ea2a5');
    K.rod([u, 0, -d - .29], [u, .42, -d - .29], .03, .03, METAL, IRON, 5);
  }
  K.world();
}

// The shops and cafés on the ground floor of the wing and the pavilions: walls with the same doors as outside, a counter,
// tables or bookstands, lamps in the ceiling
export function* shops(K, list = ROOMS) {
  const T = .5;
  for (const R of list) {
    const a = R.u0 + T, b = R.u1 - T, c = R.d0 + T, e = R.d1 - T, H = R.h;
    face(K, 0, 0, W, 0);
    K.lid([[a, -c], [b, -c], [b, -e], [a, -e]], .025, FLOOR, '#8a7d6e', 1);
    K.lid([[a, -c], [b, -c], [b, -e], [a, -e]], H, PLASTER, WHITE, -1);
    for (let u = a + 2; u < b - 2; u += 4.2) for (let d = c + 2; d < e - 1.5; d += 4) K.lid([[u, -d], [u + 1.4, -d], [u + 1.4, -d - .5], [u, -d - .5]], H - .02, 44, '#f3ead2', -1);
    // thresholds through the thickness of the outer wall
    for (const u of R.front) { K.lid([[u - 1.15, -R.d0 + .14], [u + 1.15, -R.d0 + .14], [u + 1.15, -c], [u - 1.15, -c]], .028, FLOOR, '#8d8578', 1); riser(K, u - 1.15, u + 1.15, -R.d0 + .14, 1); }
    for (const u of R.back) { K.lid([[u - 1.15, -e], [u + 1.15, -e], [u + 1.15, -R.d1 - .14], [u - 1.15, -R.d1 - .14]], .028, FLOOR, '#8d8578', 1); riser(K, u - 1.15, u + 1.15, -R.d1 - .14, -1); }
    for (const [list, x0, x1] of [[R.west, R.u0 - .14, a], [R.east, b, R.u1 + .14]]) for (const d of list) K.lid([[x0, -d + 1.15], [x1, -d + 1.15], [x1, -d - 1.15], [x0, -d - 1.15]], .028, FLOOR, '#8d8578', 1);
    for (const [from, to, doors, loc] of [[[b, c], [a, c], R.front, u => b - u], [[a, e], [b, e], R.back, u => u - a], [[a, c], [a, e], R.west, d => d - c], [[b, e], [b, c], R.east, d => e - d]]) {
      const L = face(K, from[0], from[1], to[0], to[1]), holes = doors.map(v => ({ u: loc(v), y: 0, w: 2.3, h: 4.3, t: 'r', open: true }));
      K.wall(0, L, 0, H, 0, { k: PLASTER, c: '#d9c49a', holes, thick: .01 });
      let v = 0; for (const h of [...holes].sort((p, q) => p.u - q.u)) { box(K, v, h.u - 1.2, 0, 1.15, 0, .05, PLASTER, '#6d4a34'); v = h.u + 1.2; } box(K, v, L, 0, 1.15, 0, .05, PLASTER, '#6d4a34');
    }
    face(K, 0, 0, W, 0);
    const mu = (a + b)/2, shop = R.id === 'edicola';
    // the counter, with what stands behind it
    if (shop) { box(K, b - 2.2, b - 1.4, 0, 1.05, -(e - 3), -(c + 3), METAL, '#5a3f2e'); box(K, b - 2.3, b - 1.3, 1.05, 1.13, -(e - 2.9), -(c + 2.9), STONE, '#d8d2c4');
      for (let k = 0; k < 4; k++) { const y = .5 + k*.55; box(K, b - .35, b - .02, y, y + .05, -(e - 1), -(c + 1), METAL, '#7a5a3c'); for (let d = c + 1.2; d < e - 1.3; d += .34) box(K, b - .3, b - .08, y + .05, y + .36 + (d*7 % .12), -d - .24, -d, PLASTER, ['#a8432a', '#2f5d8c', '#d9a62e', '#3f7a52', '#e8e2d2'][Math.floor(d*3) % 5]); }
      for (let u = a + 3; u < b - 4; u += 3.6) { box(K, u - .9, u + .9, 0, .9, -(c + e)/2 - .45, -(c + e)/2 + .45, METAL, '#6b4f38'); for (let i = 0; i < 5; i++) box(K, u - .82 + i*.34, u - .54 + i*.34, .9, .98 + (i % 3)*.05, -(c + e)/2 - .35, -(c + e)/2 + .3, PLASTER, ['#c4633a', '#41558c', '#e8e2d2', '#3a7d6a', '#b3242c'][(i + Math.abs(Math.floor(u))) % 5]); } }
    K.world(); yield;
  }
}
// where the furniture of those rooms stands, as circles [u, d, r] for whoever walks among it
export const shopPosts = () => ROOMS.filter(R => R.id === 'edicola').flatMap(R => { const T = .5, a = R.u0 + T, b = R.u1 - T, c = R.d0 + T, e = R.d1 - T, out = [];
  for (let d = c + 3.3; d < e - 3; d += .8) out.push([b - 1.8, d, .5]); for (let u = a + 3; u < b - 4; u += 3.6) for (const x of [-.5, .5]) out.push([u + x, (c + e)/2, .5]);
  return out; });
