// Procedural buses, trams, stops and people. No logos: only the colours are those of the city.
// Local axes of every piece: forward is -z, right is +x, ground at y = 0 (the same as yaw in the rest of the map).
import * as THREE from 'three';
const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const RED = hex('#b02222'), DARK = hex('#17181b'), SKIRT = hex('#2a2a2d'), CREAM = hex('#eadfc8'), GOLD = hex('#c99a3c'), GREY = hex('#8d8f92'), ROOF = hex('#cfccc4'), IN = hex('#b9b6ae'), FLOOR = hex('#5a5d63'), SEAT = hex('#8f2a26'), SEAT2 = hex('#33466b'), RAILC = hex('#e0a51c'), WHITE = [1, 1, 1], METAL = hex('#9ea2a6');
// glow codes: 0 none, 1 lit by the interior lamps, 2 lamp, 3 headlight, 4 tail light, 5 lit windows seen from afar
export class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.t = []; this.i = []; }
  quad(a, b, c, d, n, col, glow = 0, tint = 0) {      // corners in order around the face; n is the outward side
    const k = this.p.length / 3; for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(...n); this.c.push(...col); this.g.push(glow); this.t.push(tint); }
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = d[0]-a[0], vy = d[1]-a[1], vz = d[2]-a[2], s = (uy*vz-uz*vy)*n[0] + (uz*vx-ux*vz)*n[1] + (ux*vy-uy*vx)*n[2];
    s >= 0 ? this.i.push(k, k+1, k+2, k, k+2, k+3) : this.i.push(k, k+2, k+1, k, k+3, k+2);
  }
  box(x0, y0, z0, x1, y1, z1, col, glow = 0, skip = '', tint = 0) {
    const A = [x0,y0,z0], B = [x1,y0,z0], C = [x1,y0,z1], D = [x0,y0,z1], E = [x0,y1,z0], F = [x1,y1,z0], G = [x1,y1,z1], H = [x0,y1,z1], q = (s, a, b, c, d, n) => skip.includes(s) || this.quad(a, b, c, d, n, col, glow, tint);
    q('u', E, F, G, H, [0,1,0]); q('d', A, B, C, D, [0,-1,0]); q('f', A, B, F, E, [0,0,-1]); q('b', D, C, G, H, [0,0,1]); q('l', A, D, H, E, [-1,0,0]); q('r', B, C, G, F, [1,0,0]);
  }
  // Upright panel from a to b (outside on the right-hand side); bands: [top, colour, glow] from y0 upwards
  panel(a, b, y0, bands, inner, thick = .05, glowIn = 1) {
    const L = Math.hypot(b[0]-a[0], b[1]-a[1]); if (L < .01) return; const nx = (b[1]-a[1])/L, nz = -(b[0]-a[0])/L, A = [a[0]-nx*thick, a[1]-nz*thick], B = [b[0]-nx*thick, b[1]-nz*thick], top = bands[bands.length-1][0]; let y = y0;
    for (const [h, col, glow = 0] of bands) { this.quad([a[0],y,a[1]], [b[0],y,b[1]], [b[0],h,b[1]], [a[0],h,a[1]], [nx,0,nz], col, glow); y = h; }
    if (!inner) return; this.quad([A[0],y0,A[1]], [B[0],y0,B[1]], [B[0],top,B[1]], [A[0],top,A[1]], [-nx,0,-nz], inner, glowIn);
    this.quad([a[0],top,a[1]], [b[0],top,b[1]], [B[0],top,B[1]], [A[0],top,A[1]], [0,1,0], DARK); this.quad([a[0],y0,a[1]], [b[0],y0,b[1]], [B[0],y0,B[1]], [A[0],y0,A[1]], [0,-1,0], DARK);
  }
  fan(o, y, n, col, glow = 0) { const k = this.p.length / 3; for (const q of o) { this.p.push(q[0], y, q[1]); this.n.push(0, n, 0); this.c.push(...col); this.g.push(glow); this.t.push(0); } for (let i = 1; i < o.length - 1; i++) n > 0 ? this.i.push(k, k+i+1, k+i) : this.i.push(k, k+i, k+i+1); }
  tube(x, z, y0, y1, r0, r1, col, sides = 8, glow = 0, tint = 0, sz = 1, cap = 1) { // upright, optionally tapered
    const k = this.p.length / 3; for (let i = 0; i <= sides; i++) { const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const [y, r] of [[y0, r0], [y1, r1]]) { this.p.push(x + c*r, y, z + s*r*sz); this.n.push(c, 0, s); this.c.push(...col); this.g.push(glow); this.t.push(tint); } }
    for (let i = 0; i < sides; i++) { const a = k + i*2; this.i.push(a, a+1, a+2, a+1, a+3, a+2); }
    if (cap) { const m = this.p.length / 3; this.p.push(x, y1, z); this.n.push(0, 1, 0); this.c.push(...col); this.g.push(glow); this.t.push(tint); for (let i = 0; i <= sides; i++) { const a = i / sides * Math.PI * 2; this.p.push(x + Math.cos(a)*r1, y1, z + Math.sin(a)*r1*sz); this.n.push(0, 1, 0); this.c.push(...col); this.g.push(glow); this.t.push(tint); } for (let i = 0; i < sides; i++) this.i.push(m, m+i+2, m+i+1); }
  }
  ball(x, y, z, r, col, tint = 0, sy = 1.15, from = 0, to = 1) { const N = 8, M = 5, k = this.p.length / 3; for (let j = 0; j <= M; j++) { const t = (from + (to - from) * j / M) * Math.PI; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, nx = Math.sin(t)*Math.cos(a), ny = Math.cos(t), nz = Math.sin(t)*Math.sin(a); this.p.push(x + nx*r, y + ny*r*sy, z + nz*r); this.n.push(nx, ny, nz); this.c.push(...col); this.g.push(0); this.t.push(tint); } }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = k + j*(N+1) + i, b = a + N + 1; this.i.push(a, a+1, b, a+1, b+1, b); } }
  geometry() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aGlow', this.g, 1); f('aTint', this.t, 1); g.setIndex(this.i); return g; }
}

// A steering wheel: a ring of n pieces tilted towards the driver, two spokes, the column under it
function ring(b, x, y, z, R, r, tilt) {
  const n = 16, m = 5, C = Math.cos(tilt), S = Math.sin(tilt), at = (X, Y, Z) => [x + X, y + Y*C - Z*S, z + Y*S + Z*C], P = (i, j) => { const a = i / n * Math.PI * 2, c = j / m * Math.PI * 2, d = R + r * Math.cos(c); return at(Math.cos(a) * d, r * Math.sin(c), Math.sin(a) * d); };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = (i + .5) / n * Math.PI * 2, c = (j + .5) / m * Math.PI * 2, o = at(Math.cos(a) * Math.cos(c), Math.sin(c), Math.sin(a) * Math.cos(c)); b.quad(P(i, j), P(i+1, j), P(i+1, j+1), P(i, j+1), [o[0]-x, o[1]-y, o[2]-z], DARK); }
  const N = at(0, 1, 0).map((v, i) => v - [x, y, z][i]); b.quad(at(-R, 0, -.02), at(R, 0, -.02), at(R, 0, .02), at(-R, 0, .02), N, DARK); b.quad(at(-R, 0, -.02), at(R, 0, -.02), at(R, 0, .02), at(-R, 0, .02), N.map(v => -v), DARK); b.tube(x, z - .1, .5, y - .02, .05, .035, DARK, 7);
}

// ---- one rigid section of a vehicle. far: painted windows, no interior
const SPEC = {
  mini: { L: 6.9, W: 2.0, H: 2.7, front: 'bus', rear: 'bus', R: [-.12] },
  bus: { L: 12, W: 2.55, H: 3.1, front: 'bus', rear: 'bus', R: [-4.75, .15, 4.0], ac: 1 },
  artF: { L: 9.6, W: 2.55, H: 3.1, front: 'bus', rear: 'open', R: [-3.58, .25], ac: 1 },
  artR: { L: 6.6, W: 2.55, H: 3.1, front: 'open', rear: 'bus', R: [-1.65], ac: 1 },
  cab: { L: 8.9, W: 2.4, H: 3.35, front: 'tram', rear: 'open', R: [-1.35, 2.45], both: 1, tram: 1, ac: 1 },
  mid: { L: 5.6, W: 2.4, H: 3.35, front: 'open', rear: 'open', R: [-.0], wide: 1, both: 1, tram: 1, ac: 1 },
  pan: { L: 3.6, W: 2.4, H: 3.35, front: 'open', rear: 'open', R: [], both: 1, tram: 1 },
};
SPEC.cabR = { ...SPEC.cab, tail: 1 };       // the cab at the back: red lights, nobody at the controls
export const DOORH = 2.32;
export function section(name, far = false) {
  const q = SPEC[name], b = new Build(), gl = new Build(), w = q.W / 2, z0 = -q.L / 2, z1 = q.L / 2, floor = .36, sill = q.tram ? .92 : 1.0, head = 2.48, eave = q.H - .16, seats = [], stand = [], doors = [];
  const chF = q.front === 'open' ? 0 : q.front === 'tram' ? 1.5 : .32, chR = q.rear === 'open' ? 0 : .22, zs = z0 + chF, ze = z1 - chR, half = q.wide ? .68 : .62;
  const red = q.tram ? [[.42, SKIRT], [sill - .12, RED], [sill, GOLD]] : [[.4, SKIRT], [sill - .1, RED], [sill, CREAM]], top = [[eave - .22, DARK], [eave, q.tram ? RED : RED]];
  for (const side of [1, -1]) {
    const list = side > 0 || q.both ? q.R : []; for (const z of list) doors.push({ z, side, half });
    const P = (z0, z1) => side > 0 ? [[w, z0], [w, z1]] : [[-w, z1], [-w, z0]];       // keeps the outside on the right-hand side
    const wall = (a, c) => { const [A, B] = P(a, c), n = Math.max(1, Math.round((c - a) / 1.45));
      if (far) return b.panel(A, B, .26, [...red, [head, DARK, 5], ...top], null);
      b.panel(A, B, .26, red, IN); b.panel(A, B, head, top, IN); for (let i = 0; i <= n; i++) { const z = a + (c - a) * i / n; b.panel(...P(Math.max(a, z - .045), Math.min(c, z + .045)), sill, [[head, DARK]], DARK); } gl.quad([side*(w-.02), sill, a], [side*(w-.02), sill, c], [side*(w-.02), head, c], [side*(w-.02), head, a], [side, 0, 0], DARK); };
    let z = zs; for (const d of [...list].sort((a, c) => a - c)) { wall(z, d - half); if (far) b.panel(...P(d - half, d + half), .26, [[.4, SKIRT], [DOORH, DARK, 5], [eave, RED]], null); else { b.panel(...P(d - half, d + half), DOORH, [[eave - .22, DARK], [eave, RED]], IN); b.panel(...P(d - half, d + half), .26, [[floor, RAILC]], DARK); } z = d + half; } wall(z, ze);
  }
  const zBack = ze + chR, wB = w - chR * .7;
  // ---- nose and tail
  const out = [];                             // outline seen from above, clockwise
  if (q.front === 'bus') { const wf = w - .2, S = [[-w, zs], [-wf, z0], [wf, z0], [w, zs]]; out.push(...S.slice(1, 3));
    for (let i = 0; i < 3; i++) { b.panel(S[i], S[i+1], .26, [[.4, SKIRT], [.62, RED], [sill + .06, RED]], IN); far ? b.panel(S[i], S[i+1], sill + .06, [[2.5, DARK], [eave, DARK]], null) : (gl.quad([S[i][0], sill+.06, S[i][1]], [S[i+1][0], sill+.06, S[i+1][1]], [S[i+1][0], 2.5, S[i+1][1]], [S[i][0], 2.5, S[i][1]], [i === 0 ? -.8 : i === 2 ? .8 : 0, 0, -1], DARK), b.panel(S[i], S[i+1], 2.5, [[eave, DARK]], IN)); }
    for (const s of [1, -1]) { b.box(s*wf - s*.42, .58, z0 - .03, s*wf - s*.04, .78, z0 + .02, WHITE, 3, 'b'); b.box(s*wf - s*.42, .5, z0 - .025, s*wf - s*.04, .56, z0 + .02, hex('#e08a1a'), 0, 'b'); b.box(s*(w + .22) - .05, 1.75, zs - .5, s*(w + .22) + .05, 2.25, zs - .38, DARK); b.box(Math.min(s*w, s*(w+.22)), 2.2, zs - .46, Math.max(s*w, s*(w+.22)), 2.25, zs - .42, DARK); }
    b.box(-.62, .5, z0 - .02, .62, .72, z0 + .02, DARK, 0, 'b');
  } else if (q.front === 'tram') { const S = [[-w, zs], [-w*.9, z0 + .62], [-w*.52, z0], [w*.52, z0], [w*.9, z0 + .62], [w, zs]]; out.push(...S.slice(1, 5));
    for (let i = 0; i < 5; i++) { b.panel(S[i], S[i+1], .22, [[.42, SKIRT], [sill - .12, RED], [sill, GOLD]], IN); const nx = S[i+1][1]-S[i][1], nz = S[i][0]-S[i+1][0]; if (far) b.panel(S[i], S[i+1], sill, [[eave, DARK]], null); else { gl.quad([S[i][0], sill, S[i][1]], [S[i+1][0], sill, S[i+1][1]], [S[i+1][0], 2.6, S[i+1][1]], [S[i][0], 2.6, S[i][1]], [nx, 0, nz], DARK); b.panel(S[i], S[i+1], 2.6, [[eave, DARK]], IN); } }
    b.box(-.5, .3, z0 - .05, .5, .56, z0 + .02, DARK, 0, 'b');
    for (const s of [1, -1]) b.quad([s*w*.56, .56, z0 + .02], [s*w*.86, .56, z0 + .52], [s*w*.86, .72, z0 + .52], [s*w*.56, .72, z0 + .02], [s*.7, 0, -.7], q.tail ? hex('#b01010') : WHITE, q.tail ? 4 : 3);
  } else out.push([-w, z0], [w, z0]);
  if (q.rear === 'bus') { const S = [[w, ze], [wB, zBack], [-wB, zBack], [-w, ze]]; out.push([w, ze], [wB, zBack], [-wB, zBack], [-w, ze]);
    for (let i = 0; i < 3; i++) b.panel(S[i], S[i+1], .26, [[.4, SKIRT], [1.2, RED], [1.55, i === 1 ? DARK : RED], [2.3, i === 1 ? DARK : RED, 0], [eave, RED]], IN);
    for (const s of [1, -1]) { b.box(s*wB - s*.24, .75, zBack - .02, s*wB - s*.03, 1.15, zBack + .03, hex('#b01010'), 4, 'f'); b.box(s*wB - s*.2, 2.72, zBack - .02, s*wB - s*.03, 2.8, zBack + .03, hex('#b01010'), 4, 'f'); }
  } else out.push([w, z1], [-w, z1]);
  if (q.front !== 'open') { out.splice(q.front === 'tram' ? 4 : 2, 0, [w, zs]); out.push([-w, zs]); }
  const ol = out.filter((v, i) => i === 0 || Math.hypot(v[0]-out[i-1][0], v[1]-out[i-1][1]) > .01);
  // ---- roof with bevelled edges, equipment on top
  const small = ol.map(([x, z]) => [x * (1 - .2/w), Math.max(z0 + (q.front === 'open' ? 0 : .3), Math.min(z1 - (q.rear === 'open' ? 0 : .2), z))]);
  ol.forEach((a, i) => { const j = (i+1) % ol.length, c = ol[j], L = Math.hypot(c[0]-a[0], c[1]-a[1]); if (L < .01) return; b.quad([a[0], eave, a[1]], [c[0], eave, c[1]], [small[j][0], q.H, small[j][1]], [small[i][0], q.H, small[i][1]], [(c[1]-a[1])/L*.6, .8, -(c[0]-a[0])/L*.6], q.tram ? RED : RED); });
  b.fan(small, q.H, 1, ROOF);
  if (q.ac) for (const [a, c] of q.L > 8 ? [[-.28, -.02], [.12, .36]] : [[-.25, .25]]) b.box(-.75, q.H - .01, a*q.L, .75, q.H + .24, c*q.L, hex('#b5b2aa'), 0, 'd');
  if (far) { b.fan(ol, .26, -1, DARK); return { body: finish(b, q, z0), doors, seats, stand, H: q.H, W: q.W }; }
  b.fan(ol, eave - .02, -1, hex('#d8d5cc'), 1); b.fan(ol, floor, 1, FLOOR, 1); b.fan(ol, .2, -1, DARK);
  b.box(-w + .25, .16, z0 + .3, w - .25, .27, z1 - .3, DARK, 0, 'u');
  for (const s of [1, -1]) b.box(s*.62 - .07, eave - .06, z0 + (chF ? 1.6 : .1), s*.62 + .07, eave - .03, z1 - .3, WHITE, 2, 'u');
  // ---- driver's cab
  const cabin = q.front === 'open' ? z0 : z0 + (q.front === 'tram' ? 1.95 : 1.55);
  if (q.front !== 'open') { const dx = q.tram ? 0 : -.55, zc = z0 + (q.tram ? 1.45 : 1.12); b.box(-w + .15, .8, z0 + (q.tram ? .62 : .12), w - .15 - (q.tram ? 0 : .9), 1.02, z0 + (q.tram ? .85 : .45), DARK);
    b.box(dx - .22, floor + .1, zc, dx + .22, floor + .48, zc + .42, DARK); b.box(dx - .22, floor + .48, zc + .36, dx + .22, floor + 1.15, zc + .44, DARK);
    if (!q.tail) { b.driver = { x: dx, y: floor + .59, z: zc + .19, wy: q.tram ? 1.07 : 1.2, wz: q.tram ? z0 + 1.12 : z0 + .84, r: .215, tram: !!q.tram }; q.tram ? b.box(-.5, .9, z0 + .85, .5, 1.02, z0 + 1.16, DARK) : ring(b, dx, 1.2, z0 + .84, .215, .016, .5); }
    if (!q.tram) b.box(dx - .2, 1.08, z0 + .52, dx + .2, 1.12, z0 + .56, DARK);
    q.tram ? (b.box(-w + .1, floor, cabin, -.4, eave - .05, cabin + .05, hex('#6d6f73'), 1), b.box(.4, floor, cabin, w - .1, eave - .05, cabin + .05, hex('#6d6f73'), 1), b.box(-.4, floor, cabin, .4, 1.2, cabin + .05, hex('#6d6f73'), 1)) : b.box(-w + .08, floor, cabin, -.05, 1.5, cabin + .05, hex('#6d6f73'), 1); }
  // ---- seats, handrails, room for people
  const a0 = cabin + (q.front === 'open' ? .15 : .15), a1 = z1 - (q.rear === 'open' ? .15 : .3), col = q.tram ? SEAT : SEAT2;
  for (const side of [1, -1]) for (let z = a0 + .45; z < a1 - .2; z += .84) { if (doors.some(d => d.side === side && Math.abs(d.z - z) < d.half + .42)) continue; const x = side * (w - .52);
    b.box(x - .42, floor + .4, z - .22, x + .42, floor + .48, z + .2, col, 1); b.box(x - .42, floor + .46, z + .17, x + .42, floor + 1.02, z + .24, col, 1); b.box(x - .06, floor, z - .1, x + .06, floor + .4, z + .1, GREY, 1, 'ud'); seats.push([x + side*.2, z - .02], [x - side*.2, z - .02]); b.box(x - side*.42 - .02, floor + .98, z + .17, x - side*.42 + .02, eave - .05, z + .21, RAILC, 1, 'ud'); }
  for (const d of doors) for (const s of [1, -1]) b.box(d.side*(w - .28) - .018, floor, d.z + s*(d.half + .06) - .018, d.side*(w - .28) + .018, eave - .05, d.z + s*(d.half + .06) + .018, RAILC, 1, 'ud');
  for (const s of [1, -1]) b.box(s*.42 - .016, 2.28, a0 + .2, s*.42 + .016, 2.312, a1, RAILC, 1);
  for (let z = a0 + .5, i = 0; z < a1 - .2; z += .85, i++) stand.push([i % 2 ? .24 : -.24, z]);
  return { driver: b.driver, body: finish(b, q, z0), glass: finish(gl, q, z0), doors, seats, stand, H: q.H, W: q.W, z0: a0, z1: a1 };
}
// Lean the windscreen back: everything near the nose moves backwards the higher it is
function finish(b, q, z0) { const k = q.front === 'tram' ? .42 : q.front === 'bus' ? .07 : 0, r = q.front === 'tram' ? 1.5 : .32; if (k) for (let i = 0; i < b.p.length; i += 3) { const f = (z0 + r - b.p[i+2]) / r; if (f > 0) b.p[i+2] += Math.max(0, b.p[i+1] - 1) * k * Math.min(f, 1); } return b.geometry(); }

export function doorLeaf() {                  // half a door, 1 m wide before scaling: dark frame, glass filled by the glass mesh
  const b = new Build(), g = new Build(), y0 = .355, y1 = DOORH + .005; b.box(-.03, y0, -.5, .02, y1, -.42, DARK); b.box(-.03, y0, .42, .02, y1, .5, DARK); b.box(-.03, y0, -.42, .02, y0 + .14, .42, RED); b.box(-.03, y1 - .08, -.42, .02, y1, .42, DARK); g.quad([0, y0+.14, -.42], [0, y0+.14, .42], [0, y1-.08, .42], [0, y1-.08, -.42], [1, 0, 0], DARK); return [b.geometry(), g.geometry()];
}
export function bellows() {                   // 1 m long, 1 m wide (scaled): folded tunnel between two sections
  const b = new Build(), n = 7, C1 = hex('#25262a'), C2 = hex('#3a3b40'), C3 = hex('#85878c'); for (let i = 0; i < n; i++) { const a = -.5 + i/n, c = a + .5/n, e = a + 1/n; for (const [p, q, r0, r1, col] of [[a, c, .47, .5, C1], [c, e, .5, .47, C2]]) { for (const s of [1, -1]) { b.quad([s*r0, .3, p], [s*r1, .3, q], [s*r1, 2.9, q], [s*r0, 2.9, p], [s, 0, 0], col); b.quad([s*(r0-.03), .36, p], [s*(r1-.03), .36, q], [s*(r1-.03), 2.85, q], [s*(r0-.03), 2.85, p], [-s, 0, 0], C3, 1); } b.quad([-r0, 2.9, p], [r0, 2.9, p], [r1, 2.9, q], [-r1, 2.9, q], [0, 1, 0], col); b.quad([-r0, 2.85, p], [r0, 2.85, p], [r1, 2.85, q], [-r1, 2.85, q], [0, -1, 0], C3, 1); b.quad([-r0, .36, p], [r0, .36, p], [r1, .36, q], [-r1, .36, q], [0, 1, 0], FLOOR, 1); } } return b.geometry();
}
export function wheel() { const b = new Build(); b.tube(0, 0, -.14, .14, .48, .48, DARK, 16); b.tube(0, 0, .1, .15, .29, .25, GREY, 16); b.tube(0, 0, .15, .19, .09, .08, DARK, 8); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = Math.cos(a) * .175, z = Math.sin(a) * .175; b.box(x - .032, .14, z - .032, x + .032, .156, z + .032, DARK); } const g = b.geometry(); g.rotateZ(-Math.PI / 2); return g; }   // axle along x, hub cap outside at +x
export function pantograph() { const b = new Build(); b.box(-.5, 3.35, -.4, .5, 3.5, .9, hex('#6a6d70'), 0, 'd'); b.box(-.03, 3.5, .3, .03, 3.56, .9, DARK); for (const s of [1, -1]) { b.quad([s*.3, 3.5, .8], [s*.34, 3.5, .8], [s*.2, 4.5, -.3], [s*.16, 4.5, -.3], [0, .7, .7], DARK); b.quad([s*.2, 4.5, -.3], [s*.16, 4.5, -.3], [s*.3, 5.72, .35], [s*.34, 5.72, .35], [0, .5, -.8], DARK); b.quad([s*.2, 4.5, -.33], [s*.16, 4.5, -.33], [s*.3, 5.72, .31], [s*.34, 5.72, .31], [0, -.5, .8], DARK); b.quad([s*.3, 3.5, .77], [s*.34, 3.5, .77], [s*.2, 4.5, -.33], [s*.16, 4.5, -.33], [0, -.7, -.7], DARK); } b.box(-.8, 5.7, .22, .8, 5.76, .46, hex('#3c3d40')); return b.geometry(); }

// ---- people: aTint picks the changeable colour: 1 top, 2 trousers, 3 skin, 4 hair; aGlow is reused as the swing sign of limbs
export function person(sit = false) {
  const b = new Build(), hip = sit ? .48 : .88, sh = hip + .56, limb = (f, s) => { const k = b.g.length; f(); for (let i = k; i < b.g.length; i++) b.g[i] = s; };
  for (const s of [1, -1]) if (sit) { b.box(s*.1 - .07, .4, -.45, s*.1 + .07, .55, .05, WHITE, 0, '', 2); b.box(s*.1 - .055, .06, -.5, s*.1 + .055, .46, -.37, WHITE, 0, '', 2); b.box(s*.1 - .055, 0, -.6, s*.1 + .055, .08, -.36, DARK); }
    else limb(() => { b.tube(s*.095, 0, .06, hip + .03, .062, .088, WHITE, 6, 0, 2, 1.1, 0); b.box(s*.095 - .055, 0, -.17, s*.095 + .055, .085, .09, DARK); }, s);
  b.tube(0, 0, hip - .05, sh - .12, .155, .19, WHITE, 8, 0, 1, .66, 0); b.tube(0, 0, sh - .12, sh + .03, .19, .075, WHITE, 8, 0, 1, .66);
  for (const s of [1, -1]) if (sit) { b.box(s*.21 - .045, sh - .34, -.05, s*.21 + .045, sh - .02, .06, WHITE, 0, '', 1); b.box(s*.18 - .04, sh - .38, -.34, s*.18 + .04, sh - .29, .02, WHITE, 0, '', 1); b.box(s*.17 - .035, sh - .38, -.42, s*.17 + .035, sh - .3, -.34, WHITE, 0, '', 3); }
    else limb(() => { b.tube(s*.208, 0, sh - .5, sh - .02, .042, .058, WHITE, 6, 0, 1, 1); b.ball(s*.208, sh - .54, 0, .045, WHITE, 3, 1.3); }, -s * .8);
  b.tube(0, 0, sh, sh + .12, .05, .05, WHITE, 6, 0, 3, 1, 0); b.ball(0, sh + .21, -.01, .1, WHITE, 3, 1.22); b.ball(0, sh + .235, .012, .11, WHITE, 4, 1.16, 0, .56);
  for (const s of [1, -1]) b.quad([s*.036 - .009, sh + .215, -.106], [s*.036 + .009, sh + .215, -.106], [s*.036 + .009, sh + .24, -.106], [s*.036 - .009, sh + .24, -.106], [0, 0, -1], [.02, .015, .012]); b.box(-.014, sh + .165, -.125, .014, sh + .205, -.1, WHITE, 0, 'b', 3);
  return b.geometry();
}

// ---- things that stand at stops
export function busShelter() { const b = new Build(), g = new Build(), D = hex('#3d4145'); for (const z of [-1.8, 1.8]) for (const x of [.75, 1.85]) b.box(x - .035, 0, z - .035, x + .035, 2.42, z + .035, D); b.box(.35, 2.42, -2, 2, 2.54, 2, D); b.box(.4, 2.405, -1.9, 1.95, 2.42, 1.9, hex('#e9e4d6'), 2, 'u');
  g.quad([1.85, .3, -1.76], [1.85, .3, 1.76], [1.85, 2.2, 1.76], [1.85, 2.2, -1.76], [1, 0, 0], DARK); g.quad([.8, .3, 1.8], [1.8, .3, 1.8], [1.8, 2.2, 1.8], [.8, 2.2, 1.8], [0, 0, 1], DARK); b.box(1.8, 2.2, -1.8, 1.88, 2.26, 1.8, D);
  b.box(1.35, .42, -1.3, 1.72, .48, .7, hex('#8a5a34')); for (const z of [-1.1, .5]) b.box(1.5, 0, z - .03, 1.56, .42, z + .03, D); b.box(1.74, .85, .85, 1.82, 1.95, 1.65, hex('#efeadd'), 1); b.box(1.735, 1.72, .85, 1.75, 1.95, 1.65, RED, 1); for (let i = 0; i < 6; i++) b.box(1.732, 1.58 - i*.12, .92, 1.75, 1.61 - i*.12, 1.5 - (i*37 % 5)*.07, GREY, 1); return [b.geometry(), g.geometry()]; }
// The burgundy shelters of the station square: the same feet as busShelter(), a curved roof and a poster at the back
export function squareShelter() {
  const b = new Build(), g = new Build(), R = hex('#6e1f2c'), P = hex('#e8e0cc');
  for (const z of [-1.8, 1.8]) for (const x of [.75, 1.85]) b.box(x - .045, 0, z - .045, x + .045, 2.42, z + .045, R);
  const arc = i => [.3 + i * .29, 2.42 + Math.sin(i / 6 * Math.PI) * .3];
  for (let i = 0; i < 6; i++) { const [x0, y0] = arc(i), [x1, y1] = arc(i + 1), n = [-(y1 - y0), x1 - x0, 0], l = Math.hypot(n[0], n[1]), up = [n[0] / l, n[1] / l, 0];
    b.quad([x0, y0 + .06, -2.05], [x0, y0 + .06, 2.05], [x1, y1 + .06, 2.05], [x1, y1 + .06, -2.05], up, R); b.quad([x0, y0, -2.05], [x1, y1, -2.05], [x1, y1, 2.05], [x0, y0, 2.05], [-up[0], -up[1], 0], P); }
  for (const x of [.3, 2.04]) b.box(x - .03, 2.4, -2.05, x + .03, 2.5, 2.05, R);
  for (const z of [-1.8, 1.8]) b.box(.75, 2.36, z - .03, 1.85, 2.44, z + .03, R);
  g.quad([1.85, .3, -1.76], [1.85, .3, 1.76], [1.85, 2.2, 1.76], [1.85, 2.2, -1.76], [1, 0, 0], DARK); g.quad([.8, .3, 1.8], [1.8, .3, 1.8], [1.8, 2.2, 1.8], [.8, 2.2, 1.8], [0, 0, 1], DARK);
  for (const y of [.28, 2.22]) b.box(1.82, y, -1.76, 1.88, y + .05, 1.76, R);
  b.box(1.35, .42, -1.3, 1.72, .48, .7, R); for (const z of [-1.1, .5]) b.box(1.5, 0, z - .03, 1.56, .42, z + .03, R);
  b.box(1.79, .55, .55, 1.86, 2, 1.65, R); b.box(1.775, .65, .65, 1.79, 1.9, 1.55, hex('#efeadd'), 1); b.box(1.76, 1.35, .75, 1.775, 1.75, 1.45, hex('#2a6f8f'), 1); b.box(1.76, .8, .85, 1.775, 1.1, 1.35, hex('#c8582a'), 1);
  return [b.geometry(), g.geometry()];
}

export function busPole() { const b = new Build(); b.tube(.12, 0, 0, 2.95, .035, .035, hex('#55595d'), 8); b.tube(.12, 0, 0, .12, .12, .1, hex('#55595d'), 8); b.box(.12, 1.95, -.028, .66, 2.92, .028, hex('#d8d5cc')); b.box(.07, 1.05, -.03, .17, 1.6, .03, hex('#efeadd')); return b.geometry(); }
export function tramShelter() { const b = new Build(), g = new Build(), D = hex('#2f3236'), Y = .14; for (const z of [-2.4, 0, 2.4]) b.box(.75, Y, z - .05, .85, 2.75, z + .05, D); b.box(-.75, 2.75, -2.9, 1.05, 2.87, 2.9, RED); b.box(-.7, 2.735, -2.8, 1, 2.75, 2.8, hex('#efe9da'), 2, 'u'); g.quad([.8, .4, -2.4], [.8, .4, 2.4], [.8, 2.4, 2.4], [.8, 2.4, -2.4], [1, 0, 0], DARK); b.box(.35, Y + .4, -1.9, .72, Y + .47, 1.5, hex('#8a5a34')); for (const z of [-1.6, 1.2]) b.box(.5, Y, z - .04, .58, Y + .4, z + .04, D); b.box(.7, 1, 1.65, .78, 2.1, 2.3, hex('#efeadd'), 1); return [b.geometry(), g.geometry()]; }
export function totem() { const b = new Build(); b.box(-.06, .1, -.05, .66, 3.2, .05, hex('#2b2d31')); b.box(-.06, 2.95, -.055, .66, 3.2, .055, RED); return b.geometry(); }
export function linePole() { const b = new Build(); b.tube(0, 0, 0, 7.4, .12, .085, hex('#4a4f4c'), 8); b.tube(0, 0, 0, .35, .19, .17, hex('#4a4f4c'), 8); return b.geometry(); }

// ---- materials
export function vehicleMaterial(ctx) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.uNight = ctx.uniforms.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = aGlow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vG; uniform float uNight;').replace('#include <opaque_fragment>', `float g = floor(vG + .5); vec3 dc = diffuseColor.rgb;
if (g == 1.) outgoingLight = mix(outgoingLight * .8, dc * vec3(1.02,.93,.78) * .95, .25 + .75 * uNight); else if (g == 2.) outgoingLight = vec3(1.,.95,.82) * (.75 + .5 * uNight); else if (g == 3.) outgoingLight = vec3(1.,.97,.88) * (.55 + 1. * uNight); else if (g == 4.) outgoingLight = dc * (1. + 3. * uNight); else if (g == 5.) outgoingLight = mix(outgoingLight, vec3(.85,.68,.42), uNight * .8);
#include <opaque_fragment>`); }; ctx.reflect?.(m, { base: .05, rim: .5, rough: .14, diffuse: false }); return m;
}
export function glassMaterial(ctx) {          // from outside dark with a hint of sky, from inside almost clear
  const m = new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, color: '#18222a' }); m.onBeforeCompile = s => { s.uniforms.uNight = ctx.uniforms.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <opaque_fragment>', `vec3 V = normalize(vViewPosition); float fr = pow(1. - abs(dot(V, normalize(vNormal))), 3.); outgoingLight = gl_FrontFacing ? mix(vec3(.02,.03,.035), vec3(.42,.5,.55) * (1. - .85 * uNight), .12 + .6 * fr) : vec3(.1,.12,.13) * (1. - uNight * .7); diffuseColor.a = gl_FrontFacing ? mix(.5, .28, uNight) + .35 * fr : .1 + .15 * fr;
#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'transit-glass'; ctx.reflect?.(m, { base: .12, rim: .8, rough: .04, diffuse: false }); return m;
}
export function personMaterial(ctx) {         // iA: walk phase, swing size, seed, light inside a vehicle
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.uNight = ctx.uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float aGlow, aTint; attribute vec4 iA; varying float vIn; float h1(float n){ return fract(sin(n*91.7)*4375.85); }`).replace('#include <color_vertex>', `vColor = vec4(color, 1.); { float q = iA.z; vec3 sk = mix(vec3(.62,.38,.25), vec3(.2,.1,.06), pow(h1(q+1.), 2.5)), tr = mix(vec3(.035,.045,.08), vec3(.22,.18,.13), h1(q+2.)*h1(q+3.)), ha = mix(vec3(.02,.014,.01), h1(q+5.) > .75 ? vec3(.42,.4,.38) : vec3(.2,.1,.045), h1(q+4.));
  if (aTint > .5) vColor.rgb = aTint < 1.5 ? instanceColor.rgb : aTint < 2.5 ? tr : aTint < 3.5 ? sk : ha; } vIn = iA.w;`).replace('#include <begin_vertex>', `#include <begin_vertex>
{ float hy = aGlow == 0. ? 0. : abs(aGlow) > .9 ? .88 : 1.4, a = sin(iA.x) * iA.y * aGlow; if (aGlow != 0.) { float dy = transformed.y - hy; transformed.y = hy + dy * cos(a); transformed.z += dy * sin(a); } transformed.y += abs(cos(iA.x)) * iA.y * .05; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIn; uniform float uNight;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(1.02,.93,.78), vIn * (.2 + .8 * uNight));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'transit-person'; return m;
}
// ---- soft textures and additive ground light
export function softTexture() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.55, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; }
export const flat = () => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; };
// Instanced mesh that is refilled every frame without allocating
export class Pool {
  constructor(scene, geo, mat, max, order = 0) { const m = this.m = new THREE.InstancedMesh(geo, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = order; m.count = 0; m.visible = false; this.a = m.instanceMatrix.array; this.max = max; this.n = 0; scene.add(m); }
  put(x, y, z, yaw, sx = 1, sy = 1, sz = 1) { if (this.n >= this.max) return -1; const a = this.a, i = this.n * 16, c = Math.cos(yaw), s = Math.sin(yaw); a[i] = c*sx; a[i+1] = 0; a[i+2] = -s*sx; a[i+3] = 0; a[i+4] = 0; a[i+5] = sy; a[i+6] = 0; a[i+7] = 0; a[i+8] = s*sz; a[i+9] = 0; a[i+10] = c*sz; a[i+11] = 0; a[i+12] = x; a[i+13] = y; a[i+14] = z; a[i+15] = 1; return this.n++; }
  wheel(x, y, z, yaw, a, k = 1) { if (this.n >= this.max) return -1; const m = this.a, i = this.n * 16, c = Math.cos(yaw), s = Math.sin(yaw), C = Math.cos(a), S = Math.sin(a); m[i] = c*k; m[i+1] = 0; m[i+2] = -s*k; m[i+3] = 0; m[i+4] = s*S*k; m[i+5] = C*k; m[i+6] = c*S*k; m[i+7] = 0; m[i+8] = s*C*k; m[i+9] = -S*k; m[i+10] = c*C*k; m[i+11] = 0; m[i+12] = x; m[i+13] = y; m[i+14] = z; m[i+15] = 1; return this.n++; }      // turned about its axle by a, then by yaw
  span(x0, y0, z0, x1, y1, z1, t) {          // thin bar between two points (geometry: unit box from z = 0 to 1)
    if (this.n >= this.max) return -1; const a = this.a, i = this.n * 16, dx = x1-x0, dy = y1-y0, dz = z1-z0, h = Math.hypot(dx, dz) || 1e-4, L = Math.hypot(h, dy); a[i] = dz/h*t; a[i+1] = 0; a[i+2] = -dx/h*t; a[i+3] = 0; a[i+4] = -dx*dy/h/L*t; a[i+5] = h/L*t; a[i+6] = -dz*dy/h/L*t; a[i+7] = 0; a[i+8] = dx; a[i+9] = dy; a[i+10] = dz; a[i+11] = 0; a[i+12] = x0; a[i+13] = y0; a[i+14] = z0; a[i+15] = 1; return this.n++; }
  begin() { this.n = 0; }
  end() { const m = this.m; m.count = this.n; m.visible = this.n > 0; if (this.n) { const u = m.instanceMatrix; u.clearUpdateRanges(); u.addUpdateRange(0, this.n * 16); u.needsUpdate = true; } }
}
export const bar = () => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0, .5); const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(.05), 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); return g; };
