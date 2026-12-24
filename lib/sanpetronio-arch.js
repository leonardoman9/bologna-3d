// The architecture of San Petronio: piers, arcades, the three tiers of cross vaults, clerestory oculi, the front wall from
// inside and the apse. Measured on the plan of the church and on photographs: bays of 18.4 m, main capitals at 12.4-15 m,
// aisle crowns at 28 m, nave crown at 42 m.
import { M, D0, BAY, NAVE, LINE, BACK, H, pierD, prof, arch, round, lancet, rgb, norm } from './sanpetronio-kit.js';

export const C = { plaster: '#e9e1cd', vault: '#eee6d0', brick: '#bd7158', brickDeep: '#ae624c', rib: '#bd7159', stone: '#cfc5b0', stonePale: '#ddd4c1', iron: '#2b2724', gold: '#b8913f' };

// Section of a compound pier: eight polygonal shafts round a core
function section(r, shaft, n = 8, big = 1.18) {
  const pts = [];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, s = shaft * (k % 2 ? 1 : big), cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    for (const t of [-1.2, -.4, .4, 1.2]) pts.push([cx + Math.cos(a + t) * s, cz + Math.sin(a + t) * s]); }
  return pts;
}
const PIER = section(1.22, .46), BASE = section(1.3, .56), UPPER = section(.46, .3, 6, 1.1);
// The capitals: mouldings and three tiers of little stalactite leaves
function capital(K, u, d, sec, y0, y1, r) {
  const h = y1 - y0, P = C.stonePale;
  K.extrude('stone', u, d, sec, [[1.0, y0 - .3], [1.09, y0 - .15], [1.0, y0], [1.07, y0 + h * .34], [1.21, y0 + h * .8], [1.36, y0 + h * .9], [1.3, y1]], C.stone, { cap: true });
  const n = Math.round(r * 11);
  for (let t = 0; t < 3; t++) { const y = y0 + h * (.12 + t * .23), k = 1.08 + t * .075;
    for (let i = 0; i < n; i++) { const a = (i + (t % 2) * .5) / n * Math.PI * 2, rr = r * k, w = r * k * 3.14 / n * .72, x = u + Math.cos(a) * rr, z = d + Math.sin(a) * rr, tx = -Math.sin(a) * w, tz = Math.cos(a) * w, o = [Math.cos(a), Math.sin(a)], tip = [u + o[0] * (rr + .2), y + h * .24, d + o[1] * (rr + .2)];
      const A = [x - tx, y + h * .2, z - tz], B = [x + tx, y + h * .2, z + tz], F = [x, y, z];
      K.tri('stone', F, tip, A, P, norm([o[0], .15, o[1]])); K.tri('stone', F, B, tip, P, norm([o[0], -.25, o[1]])); } }      // no top face: nobody sees a capital from above
}
// A full pier of the nave arcades, with the shafts that rise from it to the high vault
export function pier(K, u, d, inward, high) {
  K.extrude('stone', u, d, BASE, [[1.2, 0], [1.2, .42], [1.04, .72], [1.04, 1.55], [1.1, 1.7], [.97, 2.05]], C.stone);
  K.extrude('brick', u, d, PIER, [[1, 2.0], [1, 7.2], [1, H.cap]], C.brick);
  capital(K, u, d, PIER, H.cap, H.spring, 1.66);
  if (!high) return;
  const su = u + inward * .95;
  K.extrude('brick', su, d, UPPER, [[1, H.spring], [1, 21.3], [1, H.cap2]], C.brick);
  capital(K, su, d, UPPER, H.cap2, H.nave, .78);
}
// Half a pier against a wall (front wall, apse end): ax is the side of the wall
export function pilaster(K, u, d, top = H.cap, big = true) {
  const s = big ? PIER : UPPER, k = big ? 1 : 1.25;
  K.extrude('stone', u, d, big ? BASE : UPPER, [[1.18, 0], [1.18, .5], [1.04 * k, .7], [1.04 * k, 1.6], [1.0 * k, 1.9]], C.stone);
  K.extrude('brick', u, d, s, [[k, 1.9], [k, top]], C.brick);
  capital(K, u, d, s.map(p => [p[0] * k, p[1] * k]), top, top + 2.6, big ? 1.66 : .95);
}

// ---- cross vault with its ribs over [u0,u1] x [d0,d1]
export function vault(K, u0, u1, d0, d1, spring, rise, { ribW = .42, bands = true, walls = true, seg = 10, rings = 6, boss = true } = {}) {
  const uc = (u0 + u1) / 2, dc = (d0 + d1) / 2, hu = (u1 - u0) / 2, hd = (d1 - d0) / 2, Y = x => spring + rise * prof(x);
  for (let side = 0; side < 4; side++) {
    const at = (s, t) => { const a = s * 2 - 1, q = Math.max(.02, t), x = side === 0 ? a * q : side === 1 ? q : side === 2 ? -a * q : -q, z = side === 0 ? -q : side === 1 ? a * q : side === 2 ? q : -a * q; return [uc + hu * x, Y(t <= .02 ? a * .02 : a * t), dc + hd * z]; };
    const nf = (s, t) => { const a = s * 2 - 1, x = Math.abs(a * t), e = .02, slope = (Y(x + e) - Y(Math.max(0, x - e))) / (e * 2) * Math.sign(a);          // the web is a barrel across this side
      return side % 2 ? norm([0, -hd, slope * (side === 1 ? 1 : -1)]) : norm([slope * (side === 0 ? 1 : -1), -hu, 0]); };
    K.surf('plaster', seg, rings, at, C.vault, nf, (s, t, p) => [p[0], p[2]]);
  }
  const line = (fu, fd, fy, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const s = i / n * 2 - 1; return [fu(s), fy(s), fd(s)]; });
  const down = [0, -1, 0];
  for (const k of [-1, 1]) K.rib('brick', line(s => uc + hu * s, s => dc + hd * s * k, s => Y(s) - .03), ribW, ribW * .75, C.rib, down);
  // transverse arches: a broad plaster-edged red band
  if (bands) for (const d of [d0, d1]) K.rib('brick', line(s => uc + hu * s, () => d, s => Y(s) - .03, 12), ribW * 2.5, ribW * 1.1, C.brickDeep, down);
  if (walls) for (const u of [u0, u1]) K.rib('brick', line(() => u, s => dc + hd * s, s => Y(s) - .03, 12), ribW * 1.7, ribW * .8, C.brickDeep, down);
  if (boss) K.lathe('stone', uc, dc, [[.05, spring + rise - .75], [.42, spring + rise - .62], [.55, spring + rise - .36], [.3, spring + rise - .1]], C.stone, 8);
}

// A round window in a wall running along d (plane u): reveal, red mouldings, glass. side = direction into the room along u
export function oculus(K, u, y, d, r, side, cell, thick = .5) {
  const ring = (rr, du, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [u + du, y + Math.sin(a) * rr, d + Math.cos(a) * rr]; });
  K.surf('stone', 28, 1, (s, t) => { const a = s * Math.PI * 2, rr = r - t * r * .12; return [u - side * thick * t, y + Math.sin(a) * rr, d + Math.cos(a) * rr]; }, C.stonePale, s => { const a = s * Math.PI * 2; return [side * .3, -Math.sin(a), -Math.cos(a)]; });
  K.rib('brick', ring(r + .24, side * .02), .5, .2, C.brick, [side, 0, 0]);
  K.rib('stone', ring(r - .02, side * .02), .18, .14, C.stonePale, [side, 0, 0]);
  const gu = u - side * thick, rr = r * .9, [a0, b0, a1, b1] = cell;
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, b = (i + 1) / 28 * 6.2832, uv = q => [(a0 + a1) / 2 + Math.cos(q) * side * (a1 - a0) * .485, (b0 + b1) / 2 + Math.sin(q) * (b1 - b0) * .485];
    K.tri('glass', [gu, y, d], [gu, y + Math.sin(a) * rr, d + Math.cos(a) * rr], [gu, y + Math.sin(b) * rr, d + Math.cos(b) * rr], [.93, .93, .93], [side, 0, 0], [[(a0 + a1) / 2, (b0 + b1) / 2], uv(a), uv(b)]); }
}

// The two arcades and everything over them up to the vaults, then the vaults of nave and aisles
export function naveAndAisles(K, glass) {
  for (const s of [-1, 1]) {
    const u = M + s * NAVE;
    for (let k = 0; k <= 6; k++) pier(K, u, pierD(k) + (k === 0 ? .1 : 0), -s, true);
    for (let k = 0; k < 6; k++) { const d0 = pierD(k), d1 = pierD(k + 1), dc = (d0 + d1) / 2, half = BAY / 2 - 1.15, rise = H.arcade - H.spring;
      const low = d => H.spring + arch(d - dc, half, rise), x = d => (d - dc) / (BAY / 2);
      // face to the nave, pierced by the oculus of the clerestory; face to the aisle
      for (const [off, top, holes] of [[-s * .72, d => H.nave + H.naveRise * prof(x(d)), [round(dc, 34.4, 2.35)]], [s * .72, d => H.spring + H.aisleRise * prof(x(d)), []]])
        K.band('plaster', (d, y) => [u + off, y, d], d0, d1, low, d => Math.max(low(d), top(d)), C.plaster, [Math.sign(off), 0, 0], holes);
      oculus(K, u - s * .72, 34.4, dc, 2.35, -s, glass.clear);
      // underside of the arch and its brick mouldings on both faces
      const pts = (off, extra) => Array.from({ length: 23 }, (_, i) => { const d = dc - half - extra + (half + extra) * 2 * i / 22; return [u + off, H.spring + arch(d - dc, half + extra, rise + extra), d]; });
      K.surf('brick', 22, 1, (a, t) => { const p = pts(0, 0)[Math.round(a * 22)]; return [u - .72 + 1.44 * t, p[1], p[2]]; }, C.brickDeep, a => { const d = dc - half + half * 2 * a; return norm([0, -1, (dc - d) / half * 1.2]); });
      for (const off of [-.74, .74]) { const n = [Math.sign(off), 0, 0]; K.rib('brick', pts(off, .24), .62, .2, C.brick, n); K.rib('brick', pts(off, .9), .2, .16, C.rib, n); }
    }
    for (let k = 0; k < 6; k++) vault(K, Math.min(M + s * NAVE, M + s * LINE), Math.max(M + s * NAVE, M + s * LINE), pierD(k), pierD(k + 1), H.spring, H.aisleRise, { ribW: .36, seg: 10, rings: 6, walls: false });
  }
  for (let k = 0; k < 6; k++) vault(K, M - NAVE, M + NAVE, pierD(k), pierD(k + 1), H.nave, H.naveRise, { ribW: .5, seg: 12, rings: 7 });
  // wall ribs of the high vault and the iron tie rods with their hangers
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) K.rib('brick', Array.from({ length: 17 }, (_, i) => { const t = i / 16 * 2 - 1; return [M + s * (NAVE - .7), H.nave + H.naveRise * prof(t) - .05, pierD(k) + BAY / 2 + t * BAY / 2]; }), .55, .3, C.brickDeep, [-s, -.3, 0]);
  for (let k = 1; k <= 6; k++) { const d = pierD(k), y = H.nave + .5; K.rod('plain', [M - NAVE, y, d], [M + NAVE, y, d], .06, .06, C.iron, 4); for (const s of [-1, 1]) K.rod('plain', [M + s * 3.6, y, d], [M + s * 3.6, H.nave + H.naveRise * prof(3.6 / NAVE) - .3, d], .03, .03, C.iron, 4); }
}

// ---- the front wall seen from inside: the great portal with its gable, two monuments, the tall window
export function frontWall(K, glass) {
  const d = D0, n = [0, 0, 1], at = (u, y) => [u, y, d];
  const nave = u => H.nave + H.naveRise * prof((u - M) / NAVE), aisle = u => H.spring + H.aisleRise * prof((Math.abs(u - M) - (NAVE + LINE) / 2) / ((LINE - NAVE) / 2));
  const door = { x: M, y: 0, half: 2.15, bottom: () => 0, top: u => Math.abs(u - M) < 2.14 ? 9.1 : 0 };
  K.band('plaster', at, M - NAVE, M + NAVE, () => 0, nave, C.plaster, n, [door, lancet(M, 2.6, 27.6, 35.2, 39.2)]);
  const win = [[M - 2.6, 27.6], [M + 2.6, 27.6]];
  const [a0, b0, a1, b1] = glass.pale;
  K.band('glass', (u, y) => [u, y, d - .35], M - 2.6, M + 2.6, () => 27.6, u => 35.2 + arch(u - M, 2.6, 4), [.93, .93, .93], n, [], { dx: .4, dy: 12 });
  { const q = K.bucket('glass'); for (let i = 0; i < q.pos.length / 3; i++) { const u = q.pos[i * 3], y = q.pos[i * 3 + 1]; if (Math.abs(q.pos[i * 3 + 2] - (d - .35)) < .01) { q.uv[i * 2] = a0 + (a1 - a0) * (u - M + 2.6) / 5.2; q.uv[i * 2 + 1] = b0 + (b1 - b0) * (y - 27.6) / 11.6; } } }
  const head = (e, z) => [[M - 2.6 - e, 27.6, z], ...Array.from({ length: 21 }, (_, i) => { const u = M - (2.6 + e) + (2.6 + e) * 2 * i / 20; return [u, 35.2 + arch(u - M, 2.6 + e, 4 + e), z]; }), [M + 2.6 + e, 27.6, z]];
  K.rib('brick', head(.3, d + .02), .7, .3, C.brick, n); K.rib('stone', head(-.06, d - .02), .2, .2, C.stonePale, n);
  K.box('brick', win[0][0] - .65, win[1][0] + .65, 27.1, 27.6, d, d + .35, C.brick);
  for (const s of [-1, 1]) {
    const u0 = Math.min(M + s * NAVE, M + s * LINE), u1 = Math.max(M + s * NAVE, M + s * LINE), c = M + s * (NAVE + LINE) / 2;
    K.band('plaster', at, u0, u1, () => 0, aisle, C.plaster, n);
    // the closed side portals: stone frame, dark leaves, lunette
    K.box('wood', c - 1.6, c + 1.6, 0, 5.4, d, d + .08, '#3a2a1e');
    for (const e of [-1.95, 1.95]) K.box('marble', c + e - .35, c + e + .35, 0, 5.7, d, d + .34, C.stonePale);
    K.box('marble', c - 2.5, c + 2.5, 5.7, 6.5, d, d + .5, C.stonePale);
    K.rib('stone', Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI; return [c - Math.cos(a) * 2, 6.5 + Math.sin(a) * 2, d + .05]; }), .45, .35, C.stonePale, n);
    pilaster(K, M + s * LINE, d + .2);
  }
  // the central portal: two white pilasters, entablature, a steep gable with a roundel, the risen Christ on top
  for (const s of [-1, 1]) { const u = M + s * 3.15; K.box('marble', u - .95, u + .95, 0, 1.4, d, d + .6, C.stone); K.box('marble', u - .7, u + .7, 1.4, 11.4, d, d + .45, C.stonePale); K.box('marble', u - .42, u + .42, 2.4, 10.4, d + .45, d + .55, '#c6b9a0'); K.box('marble', u - .9, u + .9, 11.4, 12.1, d, d + .65, C.stonePale);
    K.box('marble', M + s * 2.45 - .3, M + s * 2.45 + .3, 0, 9.4, d, d + .3, '#e6ded0'); }
  K.box('marble', M - 2.75, M + 2.75, 9.1, 9.8, d, d + .35, '#e6ded0'); K.box('marble', M - 4.3, M + 4.3, 12.1, 13.2, d, d + .7, C.stonePale); K.box('marble', M - 4.5, M + 4.5, 13.2, 13.5, d, d + .9, C.stonePale);
  const g0 = [M - 4, 13.5, d + .55], g1 = [M + 4, 13.5, d + .55], g2 = [M, 20.1, d + .55];
  K.tri('marble', g0, g1, g2, '#d9d0bd', n); for (const [a, b] of [[g0, g2], [g2, g1]]) { K.rod('marble', a, b, .24, .24, C.stonePale); for (let i = 1; i < 9; i++) K.ball('stone', a[0] + (b[0] - a[0]) * i / 9, a[1] + (b[1] - a[1]) * i / 9 + .42, d + .55, .2, C.stonePale, 6); }
  for (let i = 0; i < 2; i++) K.rib('stone', Array.from({ length: 25 }, (_, k) => { const a = k / 24 * 6.2832, r = 1.5 - i * .35; return [M + Math.cos(a) * r, 15.8 + Math.sin(a) * r, d + .57]; }), .2, .2, C.stonePale, n);
  for (let i = 0; i < 4; i++) figure(K, M - .7 + i * .46, 15.1, d + .7, 1.3 + (i % 2) * .25, C.stonePale);
  figure(K, M, 20.3, d + .55, 2.2, C.stonePale); K.box('marble', M + .5, M + .6, 20.8, 23.6, d + .55, d + .65, C.stonePale); K.box('marble', M + .1, M + 1, 22.7, 22.82, d + .55, d + .65, C.stonePale);
  for (const s of [-1, 1]) figure(K, M + s * 3.6, 13.5, d + .55, 2.3, C.stonePale);
  // the white band that runs across the wall (lettered in reality; left blank here)
  for (const s of [-1, 1]) K.box('marble', s > 0 ? M + 4.2 : M - NAVE + 1.6, s > 0 ? M + NAVE - 1.6 : M - 4.2, 17.0, 17.6, d, d + .1, '#e8e2d4');
  // monuments beside the door: an aedicule with niches on one side, a bust in a gilded frame on the other
  for (const s of [-1, 1]) { const u = M + s * 6.3, warm = s < 0;
    K.box('marble', u - 1.9, u + 1.9, 2.0, 2.6, d, d + .55, C.stonePale); K.box('marble', u - 1.6, u + 1.6, 2.6, 8.1, d, d + .25, warm ? '#9a7650' : C.stonePale); K.box('marble', u - 1.9, u + 1.9, 8.1, 8.7, d, d + .55, C.stonePale);
    for (const e of [-1.45, 1.45]) K.lathe('marble', u + e, d + .42, [[.2, 2.6], [.2, 3], [.14, 3.2], [.13, 7.6], [.24, 8.1]], warm ? C.gold : C.stonePale, 8);
    if (warm) { K.box('marble', u - .9, u + .9, 3.6, 5.8, d + .25, d + .3, '#2a2622'); K.lathe('stone', u, d + .45, [[.45, 7.0], [.4, 7.5], [.15, 7.6], [.25, 7.95], [.2, 8.1]], C.stonePale, 8, .6); }
    else for (const e of [-.8, 0, .8]) { K.box('marble', u + e - .3, u + e + .3, 3.6, 6, d + .25, d + .28, '#8d8373'); figure(K, u + e, 3.7, d + .42, 1.8, C.stonePale); }
    K.tri('marble', [u - 1.9, 8.7, d + .3], [u + 1.9, 8.7, d + .3], [u, 10.1, d + .3], C.stonePale, n); K.ball('stone', u, 10.3, d + .3, .3, C.stonePale);
  }
}
// A statue: draped body, head, arms
export function figure(K, u, y, d, h, col, mat = 'stone') {
  K.lathe(mat, u, d, [[h * .15, y], [h * .13, y + h * .25], [h * .11, y + h * .46], [h * .1, y + h * .6], [h * .135, y + h * .73], [h * .11, y + h * .8], [h * .04, y + h * .83]], col, 9, .72);
  K.ball(mat, u, y + h * .895, d, h * .07, col, 8);
  for (const s of [-1, 1]) { const a = [u + s * h * .12, y + h * .77, d], b = [u + s * h * .17, y + h * .58, d + h * .03], c = [u + s * h * .03, y + h * .56 + (s > 0 ? h * .08 : 0), d + h * .12]; K.rod(mat, a, b, h * .036, h * .03, col, 5); K.rod(mat, b, c, h * .03, h * .022, col, 5); }
}

// ---- the apse beyond the sixth bay: a great arch, a seven-sided end with tall windows and a ribbed half dome
export const APSE = { d: pierD(6), r: NAVE - .4, spring: 27, rise: 9.4, arch: 38.6 };
export function apse(K, glass, paint) {
  const A = APSE, d = A.d, high = u => H.nave + H.naveRise * prof((u - M) / NAVE);
  const under = u => Math.min(high(u), 27.6 + arch(u - M, NAVE - 1.3, A.arch - 27.6));
  // wall around the apse arch, filling the end of the nave vault
  K.band('plaster', (u, y) => [u, y, d], M - NAVE, M + NAVE, under, high, C.plaster, [0, 0, -1], [], { dx: .6 });
  const curve = (e, z) => Array.from({ length: 31 }, (_, i) => { const u = M - (NAVE - 1.3) + (NAVE - 1.3) * 2 * i / 30; return [u, 27.6 + arch(u - M, NAVE - 1.3 + e, A.arch - 27.6 + e), z]; });
  K.rib('brick', curve(.3, d - .05), 1.3, .45, C.brick, [0, 0, -1]); K.rib('brick', curve(-.12, d + .2), .5, .45, C.rib, [0, -1, 0]);
  const pt = i => { const a = i / 7 * Math.PI; return [M - Math.cos(a) * A.r, d + Math.sin(a) * A.r]; };
  for (let i = 0; i < 7; i++) {
    const a = pt(i), b = pt(i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, inward = nx * (M - a[0]) + nz * (d - a[1]) > 0 ? 1 : -1, n = [nx * inward, 0, nz * inward];
    const P = (x, y, o = 0) => [a[0] + (b[0] - a[0]) * x / L + n[0] * o, y, a[1] + (b[1] - a[1]) * x / L + n[2] * o];
    const windows = i === 1 || i === 5 || i === 2 || i === 4, holes = windows ? [lancet(L / 2, .8, 12, 22, 24)] : [];
    K.band('plaster', (x, y) => P(x, y), 0, L, () => 0, () => A.spring, C.plaster, n, holes);
    if (windows) { const [a0, b0, a1, b1] = glass.pale;
      for (let k = 0; k < 8; k++) { const x0 = L / 2 - .9 + k * .225, x1 = x0 + .225, t = x => 22.15 + arch(x - L / 2, .9, 2.1), U = x => a0 + (a1 - a0) * (x - L / 2 + .9) / 1.8;
        K.quad('glass', P(x0, 11.85, -.05), P(x1, 11.85, -.05), P(x1, t(x1), -.05), P(x0, t(x0), -.05), [.9, .88, .8], n, [[U(x0), b0], [U(x1), b0], [U(x1), b1], [U(x0), b1]]); }
      K.rib('stone', Array.from({ length: 13 }, (_, k) => { const x = L / 2 - .9 + 1.8 * k / 12; return P(x, 22 + arch(x - L / 2, .9, 2.1), .05); }), .22, .16, C.stonePale, n); }
    // half dome: ribs from corbels up to the crown over the arch
    const crown = [M, A.arch - 1.2, d + .1];
    const vp = (x, t) => { const q = P(x, A.spring), k = Math.sin(t * Math.PI / 2), c = 1 - Math.cos(t * Math.PI / 2); return [q[0] + (crown[0] - q[0]) * c, A.spring + (crown[1] - A.spring) * k + 2.2 * Math.sin(x / L * Math.PI) * Math.sin(t * Math.PI), q[2] + (crown[2] - q[2]) * c]; };
    K.surf('plaster', 6, 10, (s, t) => vp(s * L, t), C.vault, (s, t) => norm([n[0], -t * 1.6 - .1, n[2]]));
    for (const x of [0, L]) K.rib('brick', Array.from({ length: 13 }, (_, k) => vp(x, k / 12)), .42, .3, '#8a5a48', (p, tan) => norm([M - p[0], A.spring - p[1] - 4, d - p[2]]));
    if (i) { const c = P(0, A.spring, .1); K.lathe('stone', c[0], c[2], [[.06, A.spring - 2.4], [.24, A.spring - 2.0], [.2, A.spring - 1.5], [.5, A.spring - .9], [.42, A.spring - .6], [.66, A.spring - .1], [.5, A.spring]], C.stone, 8); }
  }
  K.lathe('stone', M, d + .5, [[.1, A.arch - 2.2], [.9, A.arch - 1.9], [1.05, A.arch - 1.5], [.4, A.arch - 1.2]], C.stone, 12);
  // the painted altar on the end wall
  const [a0, b0, a1, b1] = paint.apse, end = d + 7.4;                  // a backdrop standing clear of the walls, as wide as it is in the church
  K.rect('paint', [M - 5.2, 4.6, end], [10.4, 0, 0], [0, 18, 0], '#ffffff', [0, 0, -1], 3, [a0, b0, a1, b1]);
  // it stands on a marble base rising from the choir floor (1.1 up), with a solid back
  K.box('marble', M - 5.5, M + 5.5, 1.1, 4.3, end + .02, end + .9, '#b9a58c'); K.box('marble', M - 5.8, M + 5.8, 4.3, 4.6, end - .12, end + 1.0, C.stonePale); K.box('marble', M - 5.7, M + 5.7, 1.1, 1.5, end - .1, end + 1.0, C.stone);
  K.box('plaster', M - 5.25, M + 5.25, 4.6, 22.6, end + .02, end + .35, '#b8ab96', { skip: 'b' });
  // the two piers of the arch and the plain walls behind the aisles
  for (const s of [-1, 1]) {
    K.band('plaster', (u, y) => [u, y, d], Math.min(M + s * NAVE, M + s * LINE), Math.max(M + s * NAVE, M + s * LINE), () => 0, u => H.spring + H.aisleRise * prof((Math.abs(u - M) - (NAVE + LINE) / 2) / ((LINE - NAVE) / 2)), C.plaster, [0, 0, -1]);
    const c = M + s * 14.2;
    K.box('wood', c - 1.3, c + 1.3, 0, 4.2, d - .1, d, '#3a2a1e'); for (const e of [-1.55, 1.55]) K.box('marble', c + e - .25, c + e + .25, 0, 4.5, d - .25, d, C.stonePale); K.box('marble', c - 2, c + 2, 4.5, 5.1, d - .35, d, C.stonePale);
  }
}
