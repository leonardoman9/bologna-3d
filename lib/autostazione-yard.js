// The coach yard of the Autostazione: the folded steel canopy over the 23 bays, the narrow canopy of bay 25, the
// concrete arrivals canopy along Viale Masini, islands, barriers, the wall under the Montagnola and the garage end.
// Kit frame here is the world's own (x east, y up, z south).
import { col, PLASTER, BRICK, STONE, METAL, CONCRETE } from './places-kit.js';
import { Y0, WALL, at, D, BAYS, AXIS, bay, along, SOUTH, CENTRAL, NORTH, zAt } from './autostazione-plan.js';
import { part } from './autostazione-poles.js';

const RED = '#a22b33', REDDARK = '#7e2a30', ROOF = '#9c9e9c', SOFFIT = '#b9b7b0', STEEL = '#8b9096', DARK = '#2d3034', CREAM = '#d8c99a', CONC = '#bdb8a8', YELLOW = '#e0b52e', WHITE = '#ece9e0';
// a box lying along the line p -> q, t wide, centred on it
export function beam(K, p, q, t, y0, y1, c, k = METAL) { const L = K.edge(p, q); K.box(0, L, y0, y1, -t/2, t/2, k, c, { bottom: true, back: true }); K.world(); return L; }
const block = (K, x0, x1, y0, y1, z0, z1, c, k = PLASTER) => K.box(x0, x1, y0, y1, z0, z1, k, c, { bottom: true, back: true });
const post = (K, x, z, y1, r, c, y0 = 0, n = 8) => K.rod([x, y0, z], [x, y1, z], r, r, METAL, c, n);

// ---- helpers for the things that can be knocked down (lib/autostazione-poles.js)
const upright = (x, z, h, r, dx = 0, dz = 0) => part(dx - r, 0, dz - r, dx + r, h, dz + r);
// a box along p -> q seen from (x, z), t thick
const slab = (x, z, p, q, t, y0, y1) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), cx = (p[0] + q[0])/2 - x, cz = (p[1] + q[1])/2 - z; return part(cx - L/2, y0, cz - t/2, cx + L/2, y1, cz + t/2, Math.atan2(-(q[1] - p[1]), q[0] - p[0])); };
const row = (p, q, step, r) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L/step)); return Array.from({ length: n + 1 }, (_, i) => [p[0] + (q[0] - p[0])*i/n, p[1] + (q[1] - p[1])*i/n, r]); };

// where the columns of the bay canopy stand (also used for collisions)
export const southColumns = Array.from({ length: 12 }, (_, i) => { const n = 1 + i*2; return along(bay(n), 5.6); });
const colT = x => .55 + .2*Math.max(0, Math.min(1, (x - 302)/138));       // position of the column line between front (0) and back (1)
export function southEdges(x) { const zf = zAt(SOUTH.front, x), zb = zAt(SOUTH.back, x), t = colT(x); return { zf, zb, zc: zf + (zb - zf)*t }; }
export const SOUTH_X = [298.6, 446];

export function southCanopy(K, lamp, B) {
  K.world();
  const [x0, x1] = SOUTH_X, n = 46, dx = (x1 - x0)/n, Yf = SOUTH.y, Yc = 4.45, Yb = 4.95, th = .2;
  const section = x => { const e = southEdges(x); return [[e.zf, Yf], [e.zc, Yc], [e.zb, Yb]]; };
  for (let i = 0; i < n; i++) {
    const a = x0 + i*dx, b = a + dx, A = section(a), B = section(b);
    for (let j = 0; j < 2; j++) {
      const [z0, y0] = A[j], [z1, y1] = A[j+1], [w0, v0] = B[j], [w1, v1] = B[j+1];
      K.quad([a, y0 + th, z0], [a, y1 + th, z1], [b, v1 + th, w1], [b, v0 + th, w0], METAL, ROOF);
      K.quad([a, y0, z0], [b, v0, w0], [b, v1, w1], [a, y1, z1], PLASTER, SOFFIT);
    }
    // red fascia with a white drip along the front, plain one behind
    for (const [j, hi, c] of [[0, .3, RED], [2, .24, ROOF]]) {
      const [z, y] = A[j], [w, v] = B[j];
      K.quad([a, y - .06, z], [b, v - .06, w], [b, v + hi - .06, w], [a, y + hi - .06, z], METAL, c);
      if (!j) K.quad([a, y + hi - .06, z - .02], [b, v + hi - .06, w - .02], [b, v + hi + .03, w - .02], [a, y + hi + .03, z - .02], METAL, WHITE);
    }
  }
  for (const x of [x0, x1]) { const s = section(x); for (let j = 0; j < 2; j++) K.quad([x, s[j][1] - .06, s[j][0]], [x, s[j+1][1] - .06, s[j+1][0]], [x, s[j+1][1] + .26, s[j+1][0]], [x, s[j][1] + .26, s[j][0]], METAL, RED); }
  // radial red beams under the roof: tapered from the column line to both edges
  const rib = (x, deep) => { const s = section(x);
    for (const j of [0, 2]) { const [z0, y0] = s[1], [z1, y1] = s[j]; for (const sx of [-.11, .11]) K.quad([x + sx, y0 - deep, z0], [x + sx, y1 - .1, z1], [x + sx, y1, z1], [x + sx, y0, z0], METAL, REDDARK); K.quad([x - .11, y0 - deep, z0], [x + .11, y0 - deep, z0], [x + .11, y1 - .1, z1], [x - .11, y1 - .1, z1], METAL, RED); K.quad([x - .11, y1 - .1, z1], [x + .11, y1 - .1, z1], [x + .11, y1, z1], [x - .11, y1, z1], METAL, RED); } };
  for (let x = x0 + .2; x < x1; x += 6.3) rib(x, .24);
  for (const [x, z] of southColumns) {
    const s = southEdges(x); rib(x, .5);
    B.item({ x, z: s.zc, need: 9000, mass: 220, posts: [[x, s.zc, .22]], parts: [upright(x, s.zc, Yc, .2)] }, K => { post(K, x, s.zc, Yc, .2, REDDARK, 0, 12); post(K, x, s.zc, .35, .28, '#4a4c50', 0, 12); });
    if (Math.abs(z - s.zc) > 1.2) B.item({ x, z, need: 4800, mass: 60, posts: [[x, z, .1]], parts: [upright(x, z, Yc + .5, .09)] }, K => post(K, x, z, Yc + .5, .09, REDDARK));
  }
  K.world();
  // lamp strips hung under the front
  for (let x = x0 + 4; x < x1 - 2; x += 6.3) { const e = southEdges(x), z = e.zf + 1.4, y = Yf + (Yc - Yf)*1.4/(e.zc - e.zf); block(K, x - .65, x + .65, y - .1, y + .02, z - .14, z + .14, DARK, METAL); block(lamp.world(), x - .58, x + .58, y - .14, y - .1, z - .08, z + .08, '#fff6dc'); }
  // grey screen along the back, on posts; the old wall stands behind it
  for (let x = 300; x < x1 - 3; x += 3) {
    const za = zAt(SOUTH.back, x) - .15, zb = zAt(SOUTH.back, x + 3) - .15, a = [x + .1, za], b = [x + 2.9, zb];
    B.item({ x: x + 1.5, z: (za + zb)/2, need: 1100, mass: 40, posts: row([x, za], b, .55, .1), parts: [slab(x + 1.5, (za + zb)/2, a, b, .08, 0, 1.9)] }, K => { beam(K, a, b, .08, .35, 1.9, '#a7abac'); post(K, x, za, 2.1, .05, STEEL); });
  }
}
export const southBenches = Array.from({ length: 11 }, (_, i) => {
  const n = 2 + i*2, x = bay(n)[0] + 3.2, z = southEdges(x).zc + 1.3, slope = .24, l = Math.hypot(1, slope);
  return { x, z, a: [x - 1/l, z - slope/l], b: [x + 1/l, z + slope/l] };
});

// ---- islands with their stall posts (the number plates are textured quads added by the layer: returns the posts)
export function islands(K, B) {
  K.world(); const stalls = [];
  for (let n = 1; n <= BAYS; n++) {
    const p = bay(n);
    beam(K, along(p, -2.6), along(p, 2.4), .62, 0, .13, '#9c968a', STONE); beam(K, along(p, -2.6), along(p, 2.4), .46, .13, .15, YELLOW, PLASTER);
    const q = along(p, 2.2), r = along(p, -2.4);
    stalls.push(B.item({ x: q[0], z: q[1], need: 900, mass: 30, posts: [[q[0], q[1], .08]], parts: [upright(q[0], q[1], 2.75, .045), part(-.26, 2.24, -.26, .26, 2.76, .26)] }, K => post(K, q[0], q[1], 2.75, .045, STEEL)));
    B.item({ x: r[0], z: r[1], need: 600, mass: 25, posts: [[r[0], r[1], .09]], parts: [upright(r[0], r[1], .8, .06)] }, K => { post(K, ...r, .75, .06, YELLOW); post(K, ...r, .8, .065, DARK, .75); });
    K.world();
  }
  return stalls;
}

// ---- the narrow canopy of bay 25, with the fence that stops people crossing the yard
export const centralColumns = Array.from({ length: 8 }, (_, i) => { const t = .05 + i*.128; return [345.3 + (414.2 - 345.3)*t, -1132.5 + (-1110.7 + 1132.5)*t]; });
export const centralFence = [[344, -1130.4], [413.6, -1108.6]];
export function centralCanopy(K, lamp, B) {
  K.world();
  const ring = CENTRAL.map(p => [p[0], p[1]]);
  K.lid(ring, 4.12, METAL, col(ROOF), 1); K.lid(ring, 3.86, PLASTER, col(SOFFIT), -1);
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; K.quad([a[0], 3.8, a[1]], [b[0], 3.8, b[1]], [b[0], 4.18, b[1]], [a[0], 4.18, a[1]], METAL, RED); });
  const columns = centralColumns.map(([x, z]) => { beam(K, [x + .5, z - 1.55], [x - .5, z + 1.55], .12, 3.62, 3.86, REDDARK); return B.item({ x, z, need: 6000, mass: 150, posts: [[x, z, .18]], parts: [upright(x, z, 3.9, .14)] }, K => { post(K, x, z, 3.9, .14, RED, 0, 10); post(K, x, z, .3, .2, '#4a4c50'); }); });
  K.world();
  for (let i = 1; i < 8; i += 2) { const [x, z] = centralColumns[i]; block(lamp, x + 2.4, x + 3.6, 3.8, 3.86, z + .55, z + .75, '#fff6dc'); }
  const [a, b] = centralFence, L = Math.hypot(b[0] - a[0], b[1] - a[1]), P = t => [a[0] + (b[0] - a[0])*t/L, a[1] + (b[1] - a[1])*t/L];
  for (let t = 0; t < L - 2; t += 2.4) {
    const [x, z] = P(t + 1.2);
    B.item({ x, z, need: 1100, mass: 30, posts: row(P(t + .2), P(t + 2.2), .5, .12), parts: [slab(x, z, P(t + .1), P(t + 2.3), .08, 0, 1.45)] }, K => {
      beam(K, P(t + .1), P(t + 2.3), .05, .25, 1.15, '#8e9598');
      for (const s of [.4, 2.0]) post(K, ...P(t + s), 1.45, .04, s < 1 ? RED : WHITE);
      beam(K, P(t + .4), P(t + 2.0), .07, 1.38, 1.46, RED);
    });
  }
  return columns;
}

// ---- arrivals: flat concrete canopy, cream fascia, a low wall that also holds the terrace above the avenue
export const northColumns = Array.from({ length: 20 }, (_, i) => { const x = 301 + i*8; return [x, zAt(NORTH.front, x)*.3 + zAt(NORTH.back, x)*.7]; });
export function northCanopy(K, lamp, B) {
  K.world();
  const x0 = 298.9, x1 = 457.1, n = 56, dx = (x1 - x0)/n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i*dx, b = a + dx, fa = zAt(NORTH.front, a), fb = zAt(NORTH.front, b), ba = zAt(NORTH.back, a), bb = zAt(NORTH.back, b);
    K.quad([a, 3.9, fa], [b, 3.9, fb], [b, 3.9, bb], [a, 3.9, ba], CONCRETE, '#9d998c'); K.quad([a, 3.55, ba], [b, 3.55, bb], [b, 3.55, fb], [a, 3.55, fa], PLASTER, CREAM);
    K.quad([a, 3.45, fa], [b, 3.45, fb], [b, 3.98, fb], [a, 3.98, fa], CONCRETE, CONC); K.quad([b, 3.45, bb], [a, 3.45, ba], [a, 3.98, ba], [b, 3.98, bb], CONCRETE, CONC);
    K.quad([a, 3.55, fa + .01], [b, 3.55, fb + .01], [b, 3.75, fb + .01], [a, 3.75, fa + .01], PLASTER, CREAM);
  }
  for (const x of [x0, x1]) K.quad([x, 3.45, zAt(NORTH.front, x)], [x, 3.45, zAt(NORTH.back, x)], [x, 3.98, zAt(NORTH.back, x)], [x, 3.98, zAt(NORTH.front, x)], CONCRETE, CONC);
  for (const [x, z] of northColumns) { block(K, x - .15, x + .15, 0, 3.56, z - .2, z + .2, '#c6b98e', CONCRETE); block(lamp.world(), x + 2, x + 3.4, 3.47, 3.55, zAt(NORTH.front, x + 2.7) + .7, zAt(NORTH.front, x + 2.7) + .9, '#fff3d2'); }
  // the parapet: from well below the yard (it is the face seen from the street) to a low wall with a rail
  const back = [[298.9, -1173], ...NORTH.back.slice(1, -1), [460, -1105.5]];
  for (let i = 1; i < back.length; i++) {
    const a = back[i-1], b = back[i], L = beam(K, a, b, .34, -3.2, 1.0, '#c2b693', CONCRETE); beam(K, a, b, .44, 1.0, 1.1, '#a39d8c', STONE);
    beam(K, a, b, .06, 2.0, 2.08, '#dddcd6');
    for (let t = .2; t < L; t += .42) post(K, a[0] + (b[0] - a[0])*t/L, a[1] + (b[1] - a[1])*t/L, 2.04, .018, '#dddcd6', 1.1, 4);
  }
  // timetable cases between columns
  for (let x = 325; x < 440; x += 24) {
    const z = zAt(NORTH.back, x) + .5;
    B.item({ x, z, need: 1200, mass: 40, posts: row([x - .7, z], [x + .7, z], .5, .1), parts: [part(-.8, .9, -.06, .8, 2.1, .06), upright(x, z, .9, .04, -.7), upright(x, z, .9, .04, .7)] }, K => { block(K, x - .8, x + .8, .9, 2.1, z - .06, z + .06, DARK, METAL); post(K, x - .7, z, .9, .04, STEEL); post(K, x + .7, z, .9, .04, STEEL); });
  }
}
export const northBenches = Array.from({ length: 9 }, (_, i) => {
  const x = 317 + i*16, z = zAt(NORTH.back, x) + 1.1, s = (zAt(NORTH.back, x + 1) - zAt(NORTH.back, x - 1))/2, l = Math.hypot(1, s);
  return { x, z, a: [x - 1/l, z - s/l], b: [x + 1/l, z + s/l] };
});

// ---- the foot of the Montagnola: old brick wall, thick enough to hide the step in the ground behind it
export const wallLine = [[280, -1107], ...WALL];
export function cityWall(K, height) {
  K.world();
  const pts = [];
  for (let i = 1; i < wallLine.length; i++) { const a = wallLine[i-1], b = wallLine[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L/4); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0])*k/n, a[1] + (b[1] - a[1])*k/n]); }
  pts.push(wallLine[wallLine.length - 1]);
  const DEEP = 6.5, top = pts.map(([x, z]) => Math.max(3.2, height(x, z + DEEP + .5) - Y0 + .5));
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i-1], [bx, bz] = pts[i], ha = top[i-1], hb = top[i];
    K.quad([bx, -1.5, bz], [ax, -1.5, az], [ax, ha, az], [bx, hb, bz], BRICK, '#a9795a');
    K.quad([ax, ha, az], [ax, ha, az + DEEP], [bx, hb, bz + DEEP], [bx, hb, bz], STONE, '#8f897b');
    K.quad([ax, -4, az + DEEP], [bx, -4, bz + DEEP], [bx, hb, bz + DEEP], [ax, ha, az + DEEP], BRICK, '#a9795a');
    beam(K, [ax, az], [bx, bz], .24, (ha + hb)/2 - .12, (ha + hb)/2 + .14, '#b9ad95', STONE);
  }
  for (const i of [0, pts.length - 1]) { const [x, z] = pts[i]; K.quad([x, -4, z], [x, -4, z + DEEP], [x, top[i], z + DEEP], [x, top[i], z], BRICK, '#a9795a'); }
  for (let i = 2; i < pts.length; i += 3) { const [x, z] = pts[i]; block(K, x - .55, x + .55, -1, top[i] - .5, z - .3, z + .3, '#996b50', BRICK); }
}

// ---- the red walkway with its zebra, departure board, lights, hoops, chimney, garage end
export const ISLAND = [[303.6, -1145.6], [338.4, -1135.6]];
export const BOARD = [308.5, -1144.2];
export const HOOPS = Array.from({ length: 9 }, (_, i) => [318 + i*2.4, -1141.5 + i*.69]);
export const CHIMNEY = [291.5, -1102.8];
export const SIGNPOSTS = [[451.5, -1101.2], [456.5, -1096.8]];
// returns the breakable things that carry painted panels or screens: hoops, departure board, entrance sign
export function fittings(K, lamp, B) {
  K.world();
  const [a, b] = ISLAND; beam(K, a, b, 3.3, 0, .1, YELLOW, PLASTER); beam(K, a, b, 3.0, .1, .12, '#b04a44', PLASTER);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), P = t => [a[0] + (b[0] - a[0])*t/L, a[1] + (b[1] - a[1])*t/L];
  for (let t = 9; t < 30; t += 1.1) beam(K, P(t), P(t + .55), 2.6, .12, .128, WHITE, PLASTER);
  // departure board on two black posts, facing the building and the yard
  let board; { const [x, z] = BOARD, u = [(b[0] - a[0])/L, (b[1] - a[1])/L], A = [x - u[0]*1.7, z - u[1]*1.7], C = [x + u[0]*1.7, z + u[1]*1.7];
    board = B.item({ x, z, need: 3500, mass: 130, posts: row(A, C, .55, .14), parts: [slab(x, z, A, C, .16, 1.45, 3.7), upright(x, z, 1.5, .08, A[0] - x, A[1] - z), upright(x, z, 1.5, .08, C[0] - x, C[1] - z)] },
      K => { post(K, ...A, 3.7, .08, DARK); post(K, ...C, 3.7, .08, DARK); beam(K, A, C, .16, 1.45, 3.7, DARK); }); }
  // traffic lights
  for (const t of [1, L - 1]) { const [x, z] = P(t);
    B.item({ x, z, need: 3000, mass: 60, posts: [[x, z, .12]], parts: [upright(x, z, 2.6, .06), part(-.17, 2.6, -.15, .17, 3.5, .15)] }, (K, lamp) => { post(K, x, z, 3.2, .06, '#d9a81f'); block(K, x - .17, x + .17, 2.6, 3.5, z - .15, z + .15, DARK, METAL); ['#c0392b', '#d08a1c', '#2f7a45'].forEach((c, i) => block(lamp, x - .09, x + .09, 3.22 - i*.27, 3.38 - i*.27, z + .15, z + .18, c)); }); }
  // red and white hoops with the two signs
  const hoops = HOOPS.map(([x, z]) => B.item({ x, z, need: 500, mass: 18, posts: row([x - .53, z - .155], [x + .53, z + .155], .4, .1), parts: [slab(x, z, [x - .53, z - .155], [x + .53, z + .155], .08, 0, 1.05)] },
    K => { for (const s of [-.55, .55]) { post(K, x + s*.96, z + s*.28, .5, .035, RED, 0, 6); post(K, x + s*.96, z + s*.28, 1, .036, WHITE, .5, 6); } beam(K, [x - .53, z - .155], [x + .53, z + .155], .07, .96, 1.04, RED); }));
  K.world();
  // the boiler chimney by the wall
  { const [x, z] = CHIMNEY; block(K, x - .55, x + .55, 0, 17, z - .55, z + .55, '#d6d2c4', CONCRETE); block(K, x - .68, x + .68, 17, 17.35, z - .68, z + .68, '#a8a396', CONCRETE); }
  // garage end: the entrance sign on two posts, the blue retaining walls of the ramp and its dark mouth, the arrivals kiosk
  let entry; { const [p, q] = SIGNPOSTS, x = (p[0] + q[0])/2, z = (p[1] + q[1])/2;
    entry = B.item({ x, z, need: 4500, mass: 180, posts: [[...p, .14], [...q, .14]], parts: [slab(x, z, p, q, .14, 2.6, 6.4), upright(x, z, 2.6, .11, p[0] - x, p[1] - z), upright(x, z, 2.6, .11, q[0] - x, q[1] - z)] },
      K => { for (const s of [p, q]) post(K, s[0], s[1], 4.4, .11, STEEL); beam(K, p, q, .14, 2.6, 6.4, '#8a8f94'); }); }
  K.world();
  for (const [p, q] of [[[460.5, -1103.5], [469.5, -1100.5]], [[460, -1095.5], [469, -1092.5]], [[469.5, -1100.5], [469, -1092.5]]]) {
    const n = beam(K, p, q, .4, -3.5, 1.15, '#1f5287', PLASTER); beam(K, p, q, .07, 2.0, 2.07, '#d7d9da');
    for (let t = .15; t < n; t += .35) post(K, p[0] + (q[0] - p[0])*t/n, p[1] + (q[1] - p[1])*t/n, 2.04, .018, '#d7d9da', 1.15, 4);
  }
  K.quad([460.4, .03, -1103.1], [460, .03, -1095.9], [469, .03, -1092.9], [469.3, .03, -1100.2], PLASTER, '#17181a');
  { const p = [460.5, -1103.5], q = [460, -1095.5], x = 460.25, z = -1099.5;      // the lowered barrier breaks off
    B.item({ x, z, need: 700, mass: 25, posts: row(p, q, .55, .12), parts: [slab(x, z, p, q, .12, .55, .7), upright(x, z, .9, .07, p[0] - x, p[1] - z)] }, K => { beam(K, p, q, .12, .55, .7, '#c9342c'); post(K, p[0], p[1], .9, .07, DARK); }); }
  K.world();
  block(K, 452.5, 456, 0, 2.6, -1111.2, -1108.6, '#8b8f8c', METAL); block(K, 452, 456.6, 2.6, 2.85, -1111.6, -1108.2, '#cdc9b8', CONCRETE);
  block(K, 453.4, 454.4, 0, 2.1, -1108.62, -1108.56, DARK, METAL);
  return { board, hoops, entry };
}

// ---- the small square in front: chained bollards, bicycle racks with bicycles, ticket columns of the car park
export const BOLLARDS = Array.from({ length: 24 }, (_, i) => at(4 + i*2.5, -6.4)).filter((_, i) => i < 13 || i > 17);
export const RACKS = [4, 14, 22, 30, 51, 58];
export function forecourt(B) {
  let prev = null, was = null;
  BOLLARDS.forEach(([x, z]) => {
    const item = B.item({ x, z, need: 2200, mass: 80, posts: [[x, z, .09]], parts: [upright(x, z, 1.1, .08)] }, K => { post(K, x, z, .95, .07, '#5d6166'); K.ball(x, 1.0, z, .1, METAL, '#5d6166', 8); post(K, x, z, .78, .075, YELLOW, .66); });
    if (prev && Math.hypot(x - prev[0], z - prev[1]) < 3) { const p = prev; B.link(was, item, K => { for (let k = 0; k < 6; k++) { const y = t => .82 - .22*4*t*(1 - t), t0 = k/6, t1 = (k + 1)/6; K.rod([p[0] + (x - p[0])*t0, y(t0), p[1] + (z - p[1])*t0], [p[0] + (x - p[0])*t1, y(t1), p[1] + (z - p[1])*t1], .018, .018, METAL, DARK, 4); } }); }
    prev = [x, z]; was = item;
  });
}
