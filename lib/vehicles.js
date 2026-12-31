import { ModelCars } from './model-cars.js';
import { lift } from './rollover.js';
import * as THREE from 'three';
import { coachModel, LIVERY } from './autostazione-coach.js';
// Procedural vehicles. Every type is one geometry per level of detail, drawn with a single instanced call: wheels, lamps,
// driver, taxi sign and dents are switched per instance in the shader, so a hundred moving cars cost two dozen draw calls.
// Local axes: forward = -z, right = +x, wheels on y = 0.

// what a vertex belongs to; must match the shader below
const P = { TRIM: 0, PAINT: 1, GLASS: 2, HEAD: 3, TAIL: 4, WHEELF: 5, WHEELR: 6, IND_L: 7, IND_R: 8, MAN: 9, CLOTH: 10, TAXI: 11, BOX: 12, LEG: 13, STEER: 14, DOOR: 15, DOOR_GLASS: 16, CRANK: 17, PEDAL: 18, SWHEEL: 19, ARM: 20, HAND: 21, BUMPF: 22, BUMPR: 23, LID: 24, HOOD: 25, BOOT: 26, MIRROR: 27, ROOF: 28 };      // LID: the plank and dash that a real cockpit replaces
// per-instance switches
// bits of the `missing` mask: what a crash has torn off
export const LOST = { BUMPF: 1, BUMPR: 2, DOOR_L: 4, DOOR_R: 8, HUB_FL: 16, HUB_FR: 32, HUB_RL: 64, HUB_RR: 128,
  HOOD: 4096, BOOT: 8192, MIRROR_L: 16384, MIRROR_R: 32768, ROOF: 65536, WHEEL_FL: 131072, WHEEL_FR: 262144, WHEEL_RL: 524288, WHEEL_RR: 1048576 };      // 256..2048: broken lamps
const LEG = .44, CRANK = .17;                // thigh and shin of a rider; length of a pedal arm
// The knee of a leg between hip and ankle, as [y, z]. The shader solves the same triangle for every frame.
const knee = (H, F) => { const y = F[0] - H[0], z = F[1] - H[1], L = Math.hypot(y, z), l = Math.min(L, LEG * 1.99), h = Math.sqrt(LEG * LEG - l * l / 4); return [H[0] + y / L * l / 2 - z / L * h, H[1] + z / L * l / 2 + y / L * h]; };
export const ON = { DRIVER: 1, LIGHTS: 2, BRAKE: 4, LEFT: 8, RIGHT: 16, TAXI: 32, DELIVERY: 64, COCKPIT: 128 };   // COCKPIT: seen from the driver's eyes, lib/fp-cockpit.js draws the inside

const C = h => new THREE.Color(h), DARK = C('#17181a'), BLACK = C('#0c0d0e'), TYRE = C('#141414'), RIM = C('#a9adb2'), GLASS = C('#1b2328'), GREY = C('#54585c'), LAMP = C('#e9edf0'), RED = C('#7a1210'), AMBER = C('#b86a14'), WHITE = C('#f1f1ec'), SKIN = C('#c9946f'), HAIR = C('#2d2119');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.part = []; this.piv = []; }
  tri(a, b, c, col, part = 0, piv = null, na, nb, nc) {
    if (!na) { const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2]; let x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx; const l = Math.hypot(x, y, z); if (l < 1e-9) return; na = nb = nc = [x/l, y/l, z/l]; }
    for (const [p, n] of [[a, na], [b, nb], [c, nc]]) { this.pos.push(...p); this.nor.push(...n); this.col.push(col.r, col.g, col.b); this.part.push(part); const v = typeof piv === 'function' ? piv(p) : piv || [0, 0, 0]; this.piv.push(...v); }
  }
  quad(a, b, c, d, col, part, piv) { this.tri(a, b, c, col, part, piv); this.tri(a, c, d, col, part, piv); }
  box(cx, cy, cz, w, h, l, col, part = 0, piv = null, taper = 1) {     // taper narrows the top
    const x = w/2, y = h/2, z = l/2, v = (i, j, k) => [cx + i*x*(j > 0 ? taper : 1), cy + j*y, cz + k*z*(j > 0 ? taper : 1)];
    const q = (a, b, c, d) => this.quad(a, b, c, d, col, part, piv);
    q(v(-1,-1,1), v(1,-1,1), v(1,1,1), v(-1,1,1)); q(v(1,-1,-1), v(-1,-1,-1), v(-1,1,-1), v(1,1,-1)); q(v(1,-1,1), v(1,-1,-1), v(1,1,-1), v(1,1,1)); q(v(-1,-1,-1), v(-1,-1,1), v(-1,1,1), v(-1,1,-1)); q(v(-1,1,1), v(1,1,1), v(1,1,-1), v(-1,1,-1)); q(v(-1,-1,-1), v(1,-1,-1), v(1,-1,1), v(-1,-1,1));
  }
  beam(a, b, r0, r1, col, part = 0, piv = null, n = 5, flat = 1) {     // tapered rod: limbs, pillars, frames
    const d = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.x) > .8 ? 0 : 1, 0, Math.abs(d.x) > .8 ? 1 : 0).cross(d).normalize(), w = d.clone().cross(u);
    const ring = (c, r, i) => { const t = i / n * Math.PI * 2, x = Math.cos(t), y = Math.sin(t) * flat, N = [u.x*x+w.x*y, u.y*x+w.y*y, u.z*x+w.z*y]; return [[c[0]+N[0]*r, c[1]+N[1]*r, c[2]+N[2]*r], N]; };
    for (let i = 0; i < n; i++) { const [p, pn] = ring(a, r0, i), [q, qn] = ring(a, r0, i+1), [s, sn] = ring(b, r1, i+1), [t, tn] = ring(b, r1, i); this.tri(p, q, s, col, part, piv, pn, qn, sn); this.tri(p, s, t, col, part, piv, pn, sn, tn); const e = [d.x, d.y, d.z]; if (i > 0 && i < n - 1) { const f = ring(b, r1, 0)[0], g = ring(a, r0, 0)[0]; this.tri(f, t, s, col, part, piv, e, e, e); const m = [-d.x, -d.y, -d.z]; this.tri(g, q, p, col, part, piv, m, m, m); } }
  }
  ball(c, r, col, part = 0, piv = null, sy = 1, seg = 8) { this.geo(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)).scale(1, sy, 1).translate(...c), col, part, piv); }
  geo(g, col, part = 0, piv = null, crease = 0) { // any three geometry; crease > 0 smooths normals across edges flatter than that angle
    const G = g.index ? g.toNonIndexed() : g, p = G.attributes.position.array, n = crease ? creased(p, crease) : G.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) this.tri([p[i], p[i+1], p[i+2]], [p[i+3], p[i+4], p[i+5]], [p[i+6], p[i+7], p[i+8]], col, part, piv, [n[i], n[i+1], n[i+2]], [n[i+3], n[i+4], n[i+5]], [n[i+6], n[i+7], n[i+8]]);
  }
  wheel(x, r, z, w, part, lod, s = Math.sign(x) || 1) { const piv = [0, r, z], n = lod ? 8 : 16, X = x + s * w / 2, X0 = x - s * w / 2, q = (t, R, xx) => [xx, r + Math.sin(t) * R, z + Math.cos(t) * R], T = (a, b, c, col) => s > 0 ? this.tri(a, b, c, col, part, piv) : this.tri(a, c, b, col, part, piv);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; T(q(a, r, X0), q(a, r, X), q(b, r, X), TYRE); T(q(a, r, X0), q(b, r, X), q(b, r, X0), TYRE);
      T(q(a, r, X), q(a, r*.66, X), q(b, r, X), TYRE); T(q(b, r, X), q(a, r*.66, X), q(b, r*.66, X), TYRE); T([X - s*(lod ? 0 : .03), r, z], q(b, r*.67, X - s*(lod ? 0 : .03)), q(a, r*.67, X - s*(lod ? 0 : .03)), lod ? GREY : DARK); T([X0, r, z], q(a, r, X0), q(b, r, X0), TYRE); }
    if (!lod) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, d = .26, h = X - s*.008; T(q(a - .5, r*.14, h), q(a + d, r*.66, h - s*.012), q(a - d, r*.66, h - s*.012), RIM); T(q(a - .5, r*.14, h), q(a + .5, r*.14, h), q(a + d, r*.66, h - s*.012), RIM); } }
  build() { const g = new THREE.BufferGeometry(); const f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.pos, 3); f('normal', this.nor, 3); { const c = new Float32Array(this.part.length * 4); for (let i = 0; i < this.part.length; i++) { c[i*4] = this.col[i*3]; c[i*4+1] = this.col[i*3+1]; c[i*4+2] = this.col[i*3+2]; c[i*4+3] = this.part[i]; } g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); } f('aPiv', this.piv, 3); g.tris = this.pos.length / 9; return g; }
}
// Split long edges so that a panel has enough points to be dented. Every edge decides by its own length: no cracks between neighbours.
function refine(g, max) {
  let p = Array.from((g.index ? g.toNonIndexed() : g).attributes.position.array); const M2 = max * max;
  for (let pass = 0; pass < 3; pass++) { const o = []; let cut = false;
    for (let i = 0; i < p.length; i += 9) { const v = [p.slice(i, i+3), p.slice(i+3, i+6), p.slice(i+6, i+9)], m = [0, 1, 2].map(k => { const a = v[k], b = v[(k+1)%3]; return (a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2 > M2 ? [(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2] : null; }), n = m.filter(Boolean).length; if (n) cut = true;
      const T = (a, b, c) => o.push(...a, ...b, ...c);
      if (!n) T(...v); else if (n === 3) { T(v[0], m[0], m[2]); T(m[0], v[1], m[1]); T(m[2], m[1], v[2]); T(m[0], m[1], m[2]); }
      else { const k = n === 1 ? m.findIndex(Boolean) : (m.findIndex(q => !q) + 1) % 3, a = v[k], b = v[(k+1)%3], c = v[(k+2)%3], ab = m[k], bc = m[(k+1)%3]; if (n === 1) { T(a, ab, c); T(ab, b, c); } else { T(ab, b, bc); T(a, ab, bc); T(a, bc, c); } } }
    p = o; if (!cut) break; }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.computeVertexNormals(); return q;
}
function creased(p, deg) {                   // smooth normals, but keep edges sharper than `deg`
  const n = p.length / 9, face = [], at = new Map(), key = i => `${Math.round(p[i]*2000)},${Math.round(p[i+1]*2000)},${Math.round(p[i+2]*2000)}`, cos = Math.cos(deg * Math.PI / 180), out = new Float32Array(p.length), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const o = i * 9; a.set(p[o+3]-p[o], p[o+4]-p[o+1], p[o+5]-p[o+2]); b.set(p[o+6]-p[o], p[o+7]-p[o+1], p[o+8]-p[o+2]); a.cross(b); const w = a.clone(); face.push([w, w.clone().normalize()]); for (let k = 0; k < 3; k++) { const K = key(o + k*3); (at.get(K) || at.set(K, []).get(K)).push(i); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { a.set(0, 0, 0); for (const j of at.get(key(i*9 + k*3))) if (face[j][1].dot(face[i][1]) > cos) a.add(face[j][0]); a.normalize(); out[i*9+k*3] = a.x; out[i*9+k*3+1] = a.y; out[i*9+k*3+2] = a.z; }
  return out;
}

// ---- cars. Side views are given as [forward, height] points; f = front, r = rear.
function car(o, lod) {
  const K = new Kit(), { hw, wr, front, rear, sill = .24, belt, track = hw - .125 } = o, uf = Math.max(...front.map(p => p[0])), ur = Math.min(...rear.map(p => p[0])), wf = o.axles[0], wb = o.axles[1];
  const bend = (x, y, u) => {                // round the nose and tail in plan, lean the flanks inwards
    const nx = x / hw, a = clamp((u - (uf - .8)) / .8, 0, 1), b = clamp((ur + .8 - u) / .8, 0, 1);
    u += -(o.cf ?? .2) * nx * nx * a * a + (o.cr ?? .14) * nx * nx * b * b; x *= 1 - (o.lean ?? .055) * clamp((y - sill) / (belt - sill), -.3, 1.2) - .05 * a * a - .04 * b * b; return [x, y, -u]; };
  const s = new THREE.Shape(), arch = (c, r) => { if (lod) return; const n = 8, y0 = sill, k = Math.acos(clamp((y0 - wr) / r, -1, 1)); for (let i = 0; i <= n; i++) { const t = Math.PI/2 + k - (i / n) * 2 * k; s.lineTo(c + Math.cos(t) * r, wr + Math.sin(t) * r); } };
  const B = lod ? 0 : .045, inb = B;         // bevel grows the outline, so draw it slightly smaller
  s.moveTo(ur + .12 + inb, sill + inb); arch(wb, wr + .1); arch(wf, wr + .1); s.lineTo(uf - .1 - inb, sill + inb); for (const [u, y] of front) s.lineTo(u - inb, y - inb * .6); for (const [u, y] of o.top || []) s.lineTo(u, y - inb); for (const [u, y] of [...rear].reverse()) s.lineTo(u + inb, y - inb * .6); s.closePath();
  let g = new THREE.ExtrudeGeometry(s, { depth: (hw - B) * 2, steps: lod ? 1 : 5, curveSegments: 1, bevelEnabled: !lod, bevelSize: B, bevelThickness: B, bevelSegments: 2 });
  if (!lod) g = refine(g, .5); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...bend(p.getZ(i) - (hw - B), p.getY(i), p.getX(i)));
  const by0 = sill + .04, byF = Math.min(o.lamp[0] - .1, (o.grille?.[1] ?? .5) + .04), byR = Math.min(o.tail[0] - .08, sill + .38);
  K.geo(g, C('#fff'), P.PAINT, [wf + wr + .13, wb - wr - .13, Math.max(byF, byR)], lod ? 20 : 34);      // where the bumpers sit: bare metal shows there once they are gone
  // flat stickers that follow the bodywork: lamps, grille, plates, door gaps
  const uAt = (l, y) => { const q = [...l].sort((a, b) => a[1] - b[1]); if (y <= q[0][1]) return q[0][0]; for (let i = 1; i < q.length; i++) if (y <= q[i][1]) return lerp(q[i-1][0], q[i][0], (y - q[i-1][1]) / (q[i][1] - q[i-1][1] || 1)); return q.at(-1)[0]; };
  const rows = (l, y0, y1) => lod ? [y0, y1] : [y0, ...l.map(p => p[1]).filter(y => y > y0 + .01 && y < y1 - .01).sort((a, b) => a - b), y1];      // break stickers where the bodywork folds
  const nose = (x0, x1, y0, y1, col, part = 0, d = .018) => { const n = lod ? 1 : 3, e = lod ? .025 : d, Y = rows(front, y0, y1); for (let j = 1; j < Y.length; j++) for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i/n), b = lerp(x0, x1, (i+1)/n), f = (x, y) => { const v = bend(x, y, uAt(front, y) + e); v[1] += e * .5; return v; }; K.quad(f(b, Y[j-1]), f(a, Y[j-1]), f(a, Y[j]), f(b, Y[j]), col, part); } };
  const tail = (x0, x1, y0, y1, col, part = 0, d = .012) => { const n = lod ? 1 : 3, e = lod ? .02 : d; for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i/n), b = lerp(x0, x1, (i+1)/n), f = (x, y) => bend(x, y, uAt(rear, y) - e); K.quad(f(a, y0), f(b, y0), f(b, y1), f(a, y1), col, part); } };
  const flank = (u0, u1, y0, y1, col, part = 0, d = .007) => { for (const q of [1, -1]) { const f = (u, y) => { const v = bend(hw * q, y, u); v[0] += d * q; return v; }; q > 0 ? K.quad(f(u0, y0), f(u1, y0), f(u1, y1), f(u0, y1), col, part) : K.quad(f(u1, y0), f(u0, y0), f(u0, y1), f(u1, y1), col, part); } };
  if (!o.load) { const lid = (line, u0, u1, part) => {      // u0..u1 along the car; the height follows the side view
      const top = u => { const q = [...line, ...(o.top || [])].sort((a, b) => a[0] - b[0]); if (u <= q[0][0]) return q[0][1]; for (let i = 1; i < q.length; i++) if (u <= q[i][0]) return lerp(q[i-1][1], q[i][1], (u - q[i-1][0]) / (q[i][0] - q[i-1][0] || 1)); return q.at(-1)[1]; };
      const n = lod ? 1 : 5, m = lod ? 1 : 4; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const f = (a, b) => { const u = lerp(u0, u1, a / n), v = bend(lerp(-hw * .86, hw * .86, b / m), top(u), u); v[1] += .014; return v; }; K.quad(f(i, j), f(i, j + 1), f(i + 1, j + 1), f(i + 1, j), C('#fff'), part); } };
    if (uf - .2 - o.cab[0] > .35) lid(front, o.cab[0] + .08, uf - .2, P.HOOD);
    if (o.cab[3] - ur - .16 > .2) lid(rear, ur + .16, o.cab[3] - .06, P.BOOT); }
  const [ly, lh, lw] = o.lamp, [ty, th, tw] = o.tail; for (const q of [1, -1]) { nose(...(q > 0 ? [hw*.96 - lw, hw*.96] : [-hw*.96, -hw*.96 + lw]), ly, ly + lh, LAMP, P.HEAD); tail(...(q > 0 ? [hw*.965 - tw, hw*.965] : [-hw*.965, -hw*.965 + tw]), ty, ty + th, RED, P.TAIL); }
  if (!lod) { const fr = [-hw*.975, hw*.975], lip = (f, x0, x1, y, d0, d1, up, part) => { for (let i = 0; i < 6; i++) { const a = lerp(x0, x1, i/6), b = lerp(x0, x1, (i+1)/6), q = [f(a, y, d0), f(b, y, d0), f(b, y, d1), f(a, y, d1)]; up ? K.quad(...q, C('#fff'), part) : K.quad(...q.reverse(), C('#fff'), part); } };
    // bumpers are pieces of their own, so that they can come off
    const at = (l, s) => (x, y, d) => { const v = bend(x, y, uAt(l, y) + d * s); return v; }; if (!o.load || o.hw < 1.05) { nose(...fr, by0, byF, C('#fff'), P.BUMPF, .045); lip(at(front, 1), ...fr, byF, 0, .045, true, P.BUMPF); lip(at(front, 1), ...fr, by0, 0, .045, false, P.BUMPF); tail(...fr, by0, byR, C('#fff'), P.BUMPR, .045); lip(at(rear, -1), ...fr, byR, 0, .045, false, P.BUMPR); lip(at(rear, -1), ...fr, by0, 0, .045, true, P.BUMPR); }
    nose(-hw*.5, hw*.5, o.grille?.[0] ?? .36, o.grille?.[1] ?? .5, BLACK, P.BUMPF, .06); nose(-.26, .26, .39, .5, WHITE, P.BUMPF, .07); tail(-.26, .26, o.plate ?? .42, (o.plate ?? .42) + .11, WHITE, P.BUMPR, .055); tail(-hw*.8, hw*.8, sill + .05, sill + .15, DARK, P.BUMPR, .055);
    { const x = hw * .8, y0 = sill + .06, y1 = belt - .06, za = -(o.cab[0] - .1), zb = -(o.cab[3] + .15), I = C('#26282b'); K.quad([-x, y0, zb], [x, y0, zb], [x, y0, za], [-x, y0, za], I); K.quad([-x, y0, za], [x, y0, za], [x, y1, za], [-x, y1, za], I); K.quad([x, y0, zb], [-x, y0, zb], [-x, y1, zb], [x, y1, zb], I); }      // floor and bulkheads seen through a missing door
    for (const q of [1, -1]) { const a = [q*(hw*.96 - .17), q*hw*.965].sort((x, y) => x - y); nose(...a, ly - .07, ly - .015, AMBER, q > 0 ? P.IND_R : P.IND_L); tail(...a, ty - .06, ty - .008, AMBER, q > 0 ? P.IND_R : P.IND_L); }
    for (const u of o.doors) flank(u - .008, u + .008, sill + .1, belt - .03, BLACK); flank(o.doors[0] - .05, o.doors.at(-1) + .05, sill + .02, sill + .09, DARK, 0, .012);
    for (let i = 0; i < o.doors.length - 1; i++) { const u = o.doors[i] + .12; flank(u, u + .18, belt - .15, belt - .12, GREY, 0, .02); }      // door handles near the rear edge of each door
    K.box(0, wr + .02, -wf, (hw - .26) * 2, .5, wr * 2.5, BLACK); K.box(0, wr + .02, -wb, (hw - .26) * 2, .5, wr * 2.5, BLACK); }
  for (const q of [1, -1]) { K.wheel(q * track, wr, -wf, .2, P.WHEELF, lod, q); K.wheel(q * track, wr, -wb, .2, P.WHEELR, lod, q); }
  cabin(K, o, lod);
  // The door is a separate skin on the driver's side. Its original body and window pixels are clipped only while open.
  const frontDoor = o.doors.at(-1), backDoor = o.doors.at(-2), hinge = [-hw*.96, 0, -frontDoor];
  const edge = (u, y) => { const p = bend(-hw, y, u); p[0] -= .024; return p; };
  const doorPanel=[edge(frontDoor,sill+.04),edge(backDoor,sill+.04),edge(backDoor,belt),edge(frontDoor,belt)];
  K.quad(...doorPanel,C('#fff'),P.DOOR,hinge);
  K.quad(...doorPanel.map(p=>[p[0]+.035,p[1],p[2]]).reverse(),GREY,P.DOOR,hinge);
  const [ua, ub, uc] = o.cab, upper = Math.min(ub, frontDoor), lower = Math.max(uc, backDoor);
  const window = (u,t) => [-hw*lerp(.96,o.wt ?? .74,t)-.024,lerp(belt+.02,o.roof-.065,t),-u];
  if (upper > lower+.03) { const pane=[window(frontDoor,0),window(backDoor,0),window(lower,1),window(upper,1)]; K.quad(...pane,GLASS,P.DOOR_GLASS,hinge); K.quad(...pane.map(p=>[p[0]+.008,p[1],p[2]]).reverse(),GLASS,P.DOOR_GLASS,hinge); }
  if (!lod) for (const q of [1, -1]) K.box(q * (hw + .07), belt + .07, -(o.cab[0] - .22), .17, .12, .09, C('#fff'), P.MIRROR);   // mirrors
  return K.build();
}
// Glasshouse: thin pillars, a domed roof and see-through panes, so the driver can be seen
function cabin(K, o, lod) {
  const { belt, roof, hw } = o, [ua, ub, uc, ud] = o.cab, wb = hw * .93, wt = hw * (o.wt ?? .74), yb = belt - .035, yt = roof - .05, paint = C('#fff');
  const side = (q, u, t) => [q * lerp(wb, wt, t), lerp(yb, yt, t), -u];      // t: 0 belt, 1 roof edge
  const fr = t => lerp(ua, ub, t), re = t => lerp(ud, uc, t), nx = lod ? 2 : 4, nu = lod ? 2 : 4;
  const R = (i, j) => { const x = i / nx * 2 - 1, v = j / nu, u = lerp(ub + .04, uc - .04, v); return [x * (wt + .015), roof - .035 * x * x - .03 * (v*2-1) ** 2 * (lod ? .5 : 1), -u]; }, rg = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nu; j++) { const a = R(i, j), b = R(i+1, j), c = R(i+1, j+1), d = R(i, j+1); rg.push(...a, ...d, ...b, ...b, ...d, ...c); }
  const drop = .055, E = (a, b) => rg.push(...a, ...b, b[0], b[1]-drop, b[2], ...a, b[0], b[1]-drop, b[2], a[0], a[1]-drop, a[2]);
  for (let j = 0; j < nu; j++) { E(R(nx, j), R(nx, j+1)); E(R(0, j+1), R(0, j)); } for (let i = 0; i < nx; i++) { E(R(i, 0), R(i+1, 0)); E(R(i+1, nu), R(i, nu)); }
  // the skirt above is wound for outward normals on every side
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(rg, 3)); G.computeVertexNormals(); K.geo(G, paint, P.ROOF, null, 40);
  const pane = (a, b, c, d) => K.quad(a, b, c, d, GLASS, P.GLASS, lod ? [1, 0, 0] : null);
  pane(side(-1, fr(0), 0).map((v, i) => i ? v : v), side(-1, fr(1), 1), side(1, fr(1), 1), side(1, fr(0), 0)); if (o.solidRear) K.quad(side(1, re(0), 0), side(1, re(1), 1), side(-1, re(1), 1), side(-1, re(0), 0), paint, P.PAINT); else pane(side(1, re(0), 0), side(1, re(1), 1), side(-1, re(1), 1), side(-1, re(0), 0));
  const cp = o.cp ?? .16; for (const q of [1, -1]) { const w = (a, b, c, d, col, part, v) => q > 0 ? K.quad(a, b, c, d, col, part, v) : K.quad(d, c, b, a, col, part, v);
    w(side(q, re(0), 0), side(q, fr(0), 0), side(q, fr(1), 1), side(q, re(1), 1), GLASS, P.GLASS, lod ? [1, 0, 0] : null);
    const out = v => { v[0] += q * .008; return v; }; w(out(side(q, re(0), 0)), out(side(q, re(0) + cp * 1.5, 0)), out(side(q, re(1) + cp, 1)), out(side(q, re(1), 1)), paint, P.PAINT);        // rear pillar
    if (lod) continue; for (const u of o.posts) w(out(side(q, u - .04, 0)), out(side(q, u + .04, 0)), out(side(q, u + .03, 1)), out(side(q, u - .03, 1)), BLACK, 0);
    K.beam(side(q, fr(0), 0), side(q, fr(.97), .97), .036, .03, paint, P.PAINT, null, 5); K.beam(side(q, re(0), 0), side(q, re(.96), .96), .036, .03, paint, P.PAINT, null, 5); }
  if (lod) { if (o.sign) K.box(0, roof + .06, -lerp(ub, uc, .35), .42, .14, .16, WHITE, P.TAXI); return; }
  const dx = -.36 * hw / .86, z = -(o.seat ?? (ua + uc) / 2 - .1), sy = belt - .3;                 // driver on the left
  K.box(0, belt + .015, -(ua + ud) / 2, wb * 1.86, .04, Math.abs(ua - ud) - .16, C('#4a4d52'), P.LID); K.box(0, belt + .03, -(ua - .32), wb * 1.82, .07, .42, C('#5a5d62'), P.LID, null, .92);
  // Seats and headrests are sized to the glasshouse so that low roofs (coupes) do not let them poke through
  const sx = .37 * hw / .86, xf = sx / (wt + .015), roofAt = sz => { const v = clamp(((-sz) - (ub + .04)) / ((uc - .04) - (ub + .04) || -1), 0, 1) * 2 - 1; return roof - .035 * xf * xf - .03 * v * v; };
  const sk = Math.max(.55, Math.min(1, (Math.min(roofAt(z + .2), roofAt(z + .23)) - belt - .025) / .455));
  for (const q of [1, -1]) { K.box(q * sx, belt + .1 * sk, z + .2, .44, .42 * sk, .12, GREY, 0, null, .85); K.box(q * sx, belt + .38 * sk, z + .23, .24, .15 * sk, .08, GREY); }
  K.beam([dx, belt + .06, z - .3], [dx, belt + .13, z - .42], .012, .012, BLACK, 0, null, 4); { const c = [dx, belt + .13, z - .4], put = g => K.geo(g.rotateX(-.45).translate(...c), BLACK, P.SWHEEL, c); put(new THREE.TorusGeometry(.165, .018, 5, 16)); put(new THREE.BoxGeometry(.31, .034, .016)); put(new THREE.BoxGeometry(.034, .16, .016).translate(0, -.08, 0)); put(new THREE.CylinderGeometry(.045, .045, .03, 8).rotateX(Math.PI / 2)); }
  if (o.sign) K.box(0, roof + .05, -lerp(ub, uc, .35), .42, .15, .15, WHITE, P.TAXI, null, .85);
}
function van(o, lod) {                       // short cabin like a car plus a painted (or white) load box
  const g = car(o, lod), K = new Kit(), [x0, x1, y0, y1] = o.load, hw = o.loadW, r = lod ? 0 : .07, s = new THREE.Shape(); s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.lineTo(x1 - r - (o.rake || 0), y1 - r); s.lineTo(x0 + r, y1 - r); s.closePath();
  const e = new THREE.ExtrudeGeometry(s, { depth: (hw - r) * 2, steps: 1, bevelEnabled: !lod, bevelSize: r, bevelThickness: r, bevelSegments: 2 }); const p = e.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, (p.getZ(i) - hw + r) * (1 - (o.loadLean || 0) * clamp((y - y0) / (y1 - y0), 0, 1)), y, -p.getX(i)); }
  K.geo(e, o.loadCol || C('#fff'), o.loadCol ? P.TRIM : P.PAINT, null, 34);
  if (!lod) { K.box(0, (y0 + y1) / 2, -x0 + .012, .02, y1 - y0 - .2, .012, DARK); for (const q of [1, -1]) K.box(q * hw * .45, (y0 + y1) / 2 - .1, -x0 + .016, .04, y1 - y0 - .35, .02, GREY); }
  if (o.boxLamps) for (const q of [1, -1]) K.box(q * (hw - .2), y0 - .1, -x0 - .02, .3, .13, .06, RED, P.TAIL);
  return merge([g, K.build()]);
}
function merge(l) { const g = new THREE.BufferGeometry(); let t = 0; for (const n of ['position', 'normal', 'aCol', 'aPiv']) { const k = l[0].attributes[n].itemSize, a = []; for (const q of l) for (const v of q.attributes[n].array) a.push(v); g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); } for (const q of l) t += q.tris; g.tris = t; return g; }

// ---- two wheels. The people on them come from lib/riders.js.
function ring(K, r, z, tube, part, col, lod, spokes, axis = z) { const piv = [axis - z, r, z], g = new THREE.TorusGeometry(r - tube, tube, lod ? 3 : 5, lod ? 10 : 20).rotateY(Math.PI / 2).translate(0, r, z); K.geo(g, col, part, piv); for (let i = 0; i < spokes; i++) { const t = i / spokes * Math.PI, c = Math.cos(t) * (r - tube), s = Math.sin(t) * (r - tube); K.beam([0, r - s, z - c], [0, r + s, z + c], tube > .03 ? .03 : .006, tube > .03 ? .03 : .006, RIM, part, piv, 3); } }
const slab = (K, pts, w, col, part, lod) => { const s = new THREE.Shape(); pts.forEach(([u, y], i) => i ? s.lineTo(u, y) : s.moveTo(u, y)); s.closePath(); const b = lod ? 0 : Math.min(.03, w * .3), g = new THREE.ExtrudeGeometry(s, { depth: w - 2*b, steps: 1, bevelEnabled: !lod, bevelSize: b * .6, bevelThickness: b, bevelSegments: 1 }); g.translate(0, 0, -(w - 2*b) / 2).rotateY(Math.PI / 2); K.geo(g, col, part, null, 40); };
function scooter(lod) {
  const K = new Kit(), W = C('#fff'), st = p => [0, 0, -.52]; ring(K, .235, -.62, .06, P.WHEELF, TYRE, lod, 3, -.52); ring(K, .235, .6, .06, P.WHEELR, TYRE, lod, 3);
  slab(K, [[-.88, .52], [-.62, .4], [-.3, .3], [-.02, .24], [.3, .24], [.36, .32], [.02, .34], [-.1, .66], [-.8, .74]], .34, W, P.PAINT, lod); slab(K, [[.3, .26], [.4, .3], [.56, .95], [.47, .98]], .42, W, P.PAINT, lod); slab(K, [[.42, .42], [.74, .4], [.88, .3], [.66, .52], [.5, .55]], .15, W, P.PAINT, lod);
  slab(K, [[-.82, .73], [-.1, .69], [-.12, .76], [-.5, .79], [-.8, .81]], .28, DARK, 0, lod); K.beam([0, .9, -.5], [0, 1.06, -.42], .04, .05, W, P.PAINT); K.beam([-.33, 1.04, -.4], [.33, 1.04, -.4], .018, .018, DARK, P.STEER, st); K.box(0, 1.0, -.53, .16, .11, .06, LAMP, P.HEAD, st); K.box(0, .63, .885, .17, .07, .04, RED, P.TAIL);
  if (!lod) { for (const q of [1, -1]) { K.box(q*.15, .93, -.53, .06, .05, .05, AMBER, q > 0 ? P.IND_R : P.IND_L); K.box(q*.14, .57, .87, .06, .05, .04, AMBER, q > 0 ? P.IND_R : P.IND_L); K.beam([q*.28, 1.04, -.42], [q*.33, 1.2, -.44], .008, .008, DARK, P.STEER, st); K.ball([q*.34, 1.23, -.44], .05, DARK, P.STEER, st, .7, 5); } K.beam([.14, .28, .3], [.17, .33, .82], .035, .045, GREY); K.box(0, .5, .93, .18, .13, .01, WHITE); }
  K.box(0, 1.03, .72, .46, .44, .42, C('#e0762a'), P.BOX); return K.build();
}
function moto(lod) {
  const K = new Kit(), W = C('#fff'), st = p => [0, 0, -.55]; ring(K, .31, -.74, .06, P.WHEELF, TYRE, lod, 3, -.55); ring(K, .31, .7, .075, P.WHEELR, TYRE, lod, 3);
  slab(K, [[.36, .72], [.3, .98], [.02, 1.0], [-.14, .82], [.1, .72]], .3, W, P.PAINT, lod); slab(K, [[-.95, .92], [-.55, .76], [-.12, .74], [-.12, .84], [-.5, .88], [-.92, .99]], .22, DARK, 0, lod); slab(K, [[-.2, .3], [.3, .3], [.36, .68], [-.18, .72]], .3, GREY, 0, lod); slab(K, [[-1.02, .84], [-.6, .7], [-.55, .77], [-1.0, .92]], .16, W, P.PAINT, lod);
  for (const q of [1, -1]) { K.beam([q*.1, .31, -.74], [q*.1, .95, -.5], .025, .028, RIM, P.STEER, st, 4); K.beam([q*.12, .31, .7], [q*.13, .4, .1], .03, .035, DARK, 0, null, 4); } K.beam([-.36, 1.02, -.42], [.36, 1.02, -.42], .018, .018, DARK, P.STEER, st); K.ball([0, .9, -.62], .1, LAMP, P.HEAD, st, 1, lod ? 5 : 8); K.box(0, .87, 1.0, .14, .06, .05, RED, P.TAIL); K.beam([.16, .32, .1], [.2, .5, .85], .05, .06, RIM, 0, null, lod ? 4 : 7);
  if (!lod) { for (const q of [1, -1]) { K.box(q*.17, .9, -.55, .07, .04, .04, AMBER, q > 0 ? P.IND_R : P.IND_L); K.box(q*.14, .8, .97, .07, .04, .04, AMBER, q > 0 ? P.IND_R : P.IND_L); K.beam([q*.3, 1.02, -.42], [q*.36, 1.16, -.46], .008, .008, DARK, P.STEER, st); K.ball([q*.37, 1.18, -.46], .05, DARK, P.STEER, st, .7, 5); } K.box(0, .68, 1.02, .18, .13, .01, WHITE); }
  K.box(0, 1.2, .75, .46, .44, .42, C('#2f9e8f'), P.BOX); return K.build();
}
function bike(lod) {
  const K = new Kit(), W = C('#fff'), t = .016, st = p => [0, 0, -.45], bb = [0, .29, .08], b = (a, c, r = t, col = W, part = P.PAINT, pv = null) => K.beam([0, ...a], [0, ...c], r, r, col, part, pv, lod ? 3 : 5);
  ring(K, .335, -.54, .017, P.WHEELF, TYRE, lod, lod ? 2 : 7, -.45); ring(K, .335, .52, .017, P.WHEELR, TYRE, lod, lod ? 2 : 7);
  b([.29, .08], [.78, .2]); b([.74, .19], [.8, -.4]); b([.29, .08], [.72, -.42]); b([.335, .52], [.29, .08], .011); b([.335, .52], [.74, .19], .011); b([.78, .2], [.93, .235], .013, RIM, 0); b([.335, -.54], [.9, -.38], .016, W, P.STEER, st); b([.9, -.38], [1.03, -.37], .014, RIM, P.STEER, st);
  K.beam([-.29, 1.03, -.33], [.29, 1.03, -.33], .013, .013, DARK, P.STEER, st, 4); K.box(0, .95, .25, .15, .06, .26, DARK, 0, null, .8); K.box(0, .82, -.44, .06, .06, .05, LAMP, P.HEAD, st); K.box(0, .7, .44, .05, .05, .03, RED, P.TAIL); if (!lod) { K.beam([.03, .29, .08], [.045, .29, .08], .09, .09, GREY, P.CRANK, bb, 14); for (const q of [1, -1]) K.box(q*.31, 1.03, -.3, .035, .035, .12, BLACK, P.STEER, st); K.beam([-.07, .29, .08], [.07, .29, .08], .016, .016, RIM); K.box(0, .74, -.62, .3, .2, .24, C('#6b5136'), P.STEER, st, 1.12); }
  // pedal arms turn with the chain ring, the pedals stay level: right arm up and left arm down at angle 0
  for (const q of [1, -1]) { K.beam([q*.066, .29, .08], [q*.078, .29 + q*CRANK, .08], .013, .01, RIM, P.CRANK, bb, lod ? 3 : 5); K.box(q*.125, .29, .08, .085, .022, .07, DARK, P.PEDAL, [q, CRANK, 0]); }
  K.box(0, 1.2, .42, .44, .44, .36, C('#2f9e8f'), P.BOX); return K.build();
}

// Shared e-bike: silver-grey step-through frame like the city's RideMovi fleet, orange rims and chainguard, black basket and
// battery on the rear rack. Same wheels, bottom bracket, saddle and bars as the plain bicycle so riders and cockpit fit.
function ebike(lod) {
  const K = new Kit(), W = C('#fff'), ORANGE = C('#ef7b1f'), FRAME = C('#b7bcc0'), DARK = C('#1b1c1e'), BLACK = C('#101112'), GREY2 = C('#4f5357'), CYAN = C('#25b7c7'), RED2 = C('#b3201a'), STEEL = C('#bcc1c4');
  const bb = [0, .29, .08], st = p => [0, 0, -.45], CRANK = .17, R = .335;
  const beam = (a, c, r, col, part = 0, piv = null, n = lod ? 3 : 5) => K.beam(a, c, r, r, col, part, piv, n);
  const wheel = (zc, part, front) => {
    const piv = front ? [-.45, R, zc] : [0, R, zc], seg = lod ? 10 : 22, sp = lod ? 4 : 10;
    K.geo(new THREE.TorusGeometry(R - .03, .03, lod ? 3 : 5, seg).rotateY(Math.PI / 2).translate(0, R, zc), TYRE, part, piv);
    K.geo(new THREE.TorusGeometry(.287, .014, lod ? 3 : 5, seg).rotateY(Math.PI / 2).translate(0, R, zc), ORANGE, part, piv);
    for (let i = 0; i < sp; i++) { const t = i / sp * Math.PI * 2; K.beam([0, R, zc], [0, R + Math.sin(t) * .284, zc + Math.cos(t) * .284], .004, .004, STEEL, part, piv, 3); }
    beam([-.058, R, zc], [.058, R, zc], .026, DARK, 0, null, lod ? 4 : 8);
    beam([-.078, R, zc], [-.058, R, zc], .034, BLACK, 0, null, lod ? 4 : 8); beam([.058, R, zc], [.078, R, zc], .034, BLACK, 0, null, lod ? 4 : 8);
  };
  const fender = (zc, Rr, th, w, a0, a1, col, part = 0, piv = null) => {
    const g = new THREE.TorusGeometry(Rr, th, lod ? 3 : 5, lod ? 6 : 14, a1 - a0).rotateY(Math.PI / 2).rotateX(a0 + Math.PI / 2);
    g.scale((w / 2) / th, 1, 1); g.translate(0, R, zc); K.geo(g, col, part, piv);
  };
  wheel(-.54, P.WHEELF, true); wheel(.52, P.WHEELR, false);
  fender(-.54, .37, .02, .08, -1.75, .85, DARK, P.STEER, st);
  fender(.52, .375, .024, .095, -1.05, 2.25, DARK);
  // silver step-through frame (painted part takes the instance colour, set to silver grey by the callers)
  beam([0, .76, -.345], [0, .995, -.365], .031, W, P.PAINT, null, lod ? 4 : 7);
  beam([0, .88, -.35], [0, .68, -.245], .036, W, P.PAINT, null, lod ? 4 : 7);
  beam([0, .68, -.245], [0, .47, -.07], .040, W, P.PAINT, null, lod ? 4 : 7);
  beam([0, .47, -.07], [0, .30, .065], .040, W, P.PAINT, null, lod ? 4 : 7);
  beam([0, .29, .08], [0, .85, .22], .031, W, P.PAINT, null, lod ? 4 : 7);
  for (const q of [-1, 1]) {
    beam([q * .045, .29, .08], [q * .06, R, .50], .017, W, P.PAINT, null, 5);
    beam([q * .04, .73, .195], [q * .06, R, .50], .015, W, P.PAINT, null, 5);
  }
  // fork and handlebar turn with the steering
  beam([-.055, .815, -.36], [.055, .815, -.36], .026, FRAME, P.STEER, st, 5);
  for (const q of [-1, 1]) K.beam([q * .05, .81, -.36], [q * .055, R, -.54], .022, .024, FRAME, P.STEER, st, lod ? 4 : 6);
  beam([0, .98, -.36], [0, 1.045, -.325], .020, DARK, P.STEER, st, 6);
  beam([-.285, 1.045, -.325], [.285, 1.045, -.325], .014, BLACK, P.STEER, st, 5);
  for (const q of [-1, 1]) {
    beam([q * .21, 1.045, -.325], [q * .335, 1.045, -.325], .020, TYRE, P.STEER, st, 6);
    beam([q * .192, 1.045, -.325], [q * .214, 1.045, -.325], .023, ORANGE, P.STEER, st, 6);
    K.ball([q * .345, 1.045, -.325], .021, ORANGE, P.STEER, st, 1, 6);
    K.beam([q * .25, 1.03, -.345], [q * .20, 1.01, -.425], .007, .007, DARK, P.STEER, st, 4);
  }
  K.box(0, 1.08, -.305, .075, .055, .022, DARK, P.STEER, st);
  // black front basket with slats, orange badge and a small white mark
  const bx = .18, z0 = -.735, z1 = -.485, yb = .925, yt = 1.105;
  K.box(0, yb, -.61, .36, .022, .25, BLACK, P.STEER, st);
  for (const sx of [-bx, bx]) for (const sz of [z0, z1]) K.box(sx, (yb + yt) / 2, sz, .026, yt - yb, .026, BLACK, P.STEER, st);
  for (const sz of [z0, z1]) K.box(0, yt, sz, .36, .026, .026, BLACK, P.STEER, st);
  for (const sx of [-bx, bx]) K.box(sx, yt, (z0 + z1) / 2, .026, .026, .25, BLACK, P.STEER, st);
  for (const x of [-.12, 0, .12]) { K.box(x, 1.015, z0, .03, .15, .026, BLACK, P.STEER, st); K.box(x, 1.015, z1, .03, .15, .026, BLACK, P.STEER, st); }
  if (!lod) for (const z of [-.67, -.55]) { K.box(-bx, 1.015, z, .026, .15, .03, BLACK, P.STEER, st); K.box(bx, 1.015, z, .026, .15, .03, BLACK, P.STEER, st); }
  K.box(0, 1.06, z0 - .016, .095, .07, .014, ORANGE, P.STEER, st);
  K.box(-.018, 1.06, z0 - .024, .022, .034, .006, W, P.STEER, st); K.box(.012, 1.06, z0 - .024, .022, .034, .006, W, P.STEER, st);
  beam([0, .91, -.50], [0, .80, -.38], .012, STEEL, P.STEER, st, 4);
  // orange chainguard on both sides, crank and pedals
  for (const q of [-1, 1]) {
    beam([q * .055, .30, .08], [q * .085, .30, .08], .072, ORANGE, 0, null, lod ? 6 : 10);
    beam([q * .082, .30, .08], [q * .098, .30, .08], .036, BLACK, 0, null, lod ? 5 : 8);
    K.box(q * .07, .335, .30, .03, .105, .34, ORANGE);
    beam([q * .055, R, .47], [q * .085, R, .47], .05, ORANGE, 0, null, lod ? 5 : 8);
    K.beam([q * .09, .29, .08], [q * .10, .29 + q * CRANK, .08], .012, .010, DARK, P.CRANK, bb, lod ? 3 : 5);
    K.box(q * .13, .29 + q * CRANK, .08, .085, .022, .07, BLACK, P.PEDAL, [q, CRANK, 0]);
  }
  // rear rack, battery, label and light
  K.box(0, .815, .44, .16, .025, .36, BLACK);
  for (const q of [-1, 1]) beam([q * .06, .70, .21], [q * .065, .81, .60], .009, DARK, 0, null, 4);
  K.box(0, .885, .44, .155, .115, .32, C('#232528'));
  K.box(0, .947, .44, .13, .012, .27, GREY2);
  if (!lod) { K.box(0, .905, .603, .13, .036, .012, ORANGE); K.box(0, .874, .603, .05, .016, .012, CYAN); }
  K.box(0, .855, .625, .055, .028, .015, RED2, P.TAIL);
  // saddle, seatpost and kickstand
  beam([0, .85, .22], [0, .94, .245], .018, DARK, 0, null, 6);
  K.ball([0, .958, .25], .095, DARK, 0, null, .42, 9); K.box(0, .955, .13, .085, .04, .13, DARK);
  beam([.07, .27, .14], [.20, .012, .29], .009, DARK, 0, null, 4);
  K.box(0, .88, -.455, .07, .045, .035, C('#e4e8ea'), P.HEAD, st);
  return K.build();
}

// Cargo bike: a long wheelbase with a wooden box between the handlebar and a small front wheel
function cargo(lod) {
  const K = new Kit(), W = C('#fff'), t = .019, bb = [0, .29, .08], st = p => [0, 0, -.45], b = (a, c, r = t, col = W, part = P.PAINT, pv = null) => K.beam([0, ...a], [0, ...c], r, r, col, part, pv, lod ? 3 : 6), wood = C('#8a6238');
  ring(K, .25, -1.32, .02, P.WHEELF, TYRE, lod, lod ? 2 : 6); ring(K, .335, .52, .019, P.WHEELR, TYRE, lod, lod ? 2 : 7);
  b([.29, .08], [.78, .2]); b([.29, .08], [.9, -.4], .022); b([.335, .52], [.29, .08], .011); b([.335, .52], [.74, .19], .011); b([.78, .2], [.93, .235], .013, RIM, 0); b([.29, .08], [.27, -1.02], .026); b([.27, -1.02], [.52, -1.2], .024); b([.62, -.42], [.27, -.42], .02); b([.52, -1.2], [.25, -1.32], .018, W, P.STEER, () => [0, 0, -1.3]);
  b([.9, -.38], [1.03, -.37], .014, RIM, P.STEER, st); K.beam([-.29, 1.03, -.33], [.29, 1.03, -.33], .013, .013, DARK, P.STEER, st, 4); K.box(0, .95, .25, .15, .06, .26, DARK, 0, null, .8);
  K.box(0, .5, -.76, .56, .36, .6, wood, 0, null, 1.1); K.box(0, .685, -.76, .56, .012, .6, C('#3b2a18')); if (!lod) { for (const y of [.42, .56]) K.box(0, y, -.76, .605, .012, .645, C('#5e4124')); K.box(-.1, .72, -.8, .22, .16, .26, C('#c9a56b')); K.ball([.14, .72, -.68], .09, C('#4d7a3a'), 0, null, 1, 6); for (const q of [1, -1]) K.box(q*.31, 1.03, -.3, .035, .035, .12, BLACK, P.STEER, st); K.beam([-.07, .29, .08], [.07, .29, .08], .016, .016, RIM); K.beam([.03, .29, .08], [.045, .29, .08], .09, .09, GREY, P.CRANK, bb, 14); }
  K.box(0, .58, -1.1, .07, .06, .05, LAMP, P.HEAD, [0, 0, -1.1]); K.box(0, .7, .44, .05, .05, .03, RED, P.TAIL);
  for (const q of [1, -1]) { K.beam([q*.066, .29, .08], [q*.078, .29 + q*CRANK, .08], .013, .01, RIM, P.CRANK, bb, lod ? 3 : 5); K.box(q*.125, .29, .08, .085, .022, .07, DARK, P.PEDAL, [q, CRANK, 0]); }
  return K.build();
}
// Electric kick scooter (monopattino): a deck, a tall stem, the rider standing one foot behind the other
function kick(lod) {
  const K = new Kit(), st = p => [0, 0, -.44], n = lod ? 3 : 6; ring(K, .11, -.5, .028, P.WHEELF, TYRE, lod, 0, -.44); ring(K, .11, .46, .028, P.WHEELR, TYRE, lod, 0);
  for (const [z, p, a] of [[-.5, P.WHEELF, .06], [.46, P.WHEELR, 0]]) K.beam([-.022, .11, z], [.022, .11, z], .072, .072, RIM, p, [a, .11, z], lod ? 5 : 10);
  K.box(0, .145, -.02, .155, .05, .66, DARK); K.box(0, .173, -.02, .145, .008, .6, C('#3a3d40')); K.beam([0, .15, -.32], [0, .3, -.45], .028, .026, DARK, 0, null, n); K.beam([0, .11, -.5], [0, .32, -.45], .022, .022, DARK, P.STEER, st, n); K.beam([0, .3, -.455], [0, 1.14, -.33], .024, .02, C('#fff'), P.PAINT, null, n); K.beam([-.24, 1.15, -.325], [.24, 1.15, -.325], .013, .013, BLACK, P.STEER, st, n); K.box(0, 1.08, -.37, .05, .06, .04, LAMP, P.HEAD, st); K.box(0, .24, .55, .06, .03, .03, RED, P.TAIL); K.beam([0, .16, .38], [0, .25, .56], .03, .02, DARK, 0, null, n);
  return K.build();
}

const std = { sill: .24, lamp: [.62, .13, .36], tail: [.68, .2, .24] };
const SPEC = {
  mini: { ...std, hw: .8, wr: .29, belt: .92, roof: 1.49, front: [[1.72, .36], [1.75, .55], [1.66, .74], [1.45, .84]], top: [[.92, .94], [-1.3, .96]], rear: [[-1.76, .38], [-1.79, .6], [-1.72, .95]], axles: [1.13, -1.15], cab: [.98, .3, -1.05, -1.66], posts: [-.42], doors: [-.45, .72], cp: .34, seat: -.02, wt: .76, cf: .26, cr: .2, lamp: [.64, .16, .24] },
  hatch: { ...std, hw: .88, wr: .315, belt: .95, roof: 1.47, front: [[2.0, .34], [2.03, .54], [1.95, .72], [1.72, .83]], top: [[1.02, .95], [-1.6, 1.0]], rear: [[-1.98, .38], [-2.01, .62], [-1.93, .99]], axles: [1.27, -1.25], cab: [1.1, .28, -1.25, -1.86], posts: [-.36, -1.08], doors: [-1.15, -.38, .75], cp: .26, seat: .02 },
  saloon: { ...std, hw: .91, wr: .325, belt: .95, roof: 1.44, front: [[2.3, .34], [2.33, .52], [2.25, .7], [2.0, .81]], top: [[1.12, .94], [-1.3, 1.0], [-1.72, 1.02]], rear: [[-2.28, .38], [-2.31, .62], [-2.26, .97], [-2.1, 1.02]], axles: [1.42, -1.36], cab: [1.2, .34, -.95, -1.72], posts: [-.36, -1.1], doors: [-1.12, -.38, .85], cp: .16, seat: .06, tail: [.72, .16, .34], sign: 1 },
  estate: { ...std, hw: .91, wr: .325, belt: .96, roof: 1.49, front: [[2.26, .34], [2.29, .53], [2.2, .72], [1.95, .83]], top: [[1.12, .95], [-1.9, 1.0]], rear: [[-2.3, .38], [-2.33, .62], [-2.27, 1.0]], axles: [1.4, -1.34], cab: [1.2, .36, -1.75, -2.2], posts: [-.36, -1.12], doors: [-1.12, -.38, .85], cp: .12, seat: .08, sign: 1 },
  suv: { ...std, sill: .32, hw: .94, wr: .37, belt: 1.1, roof: 1.68, front: [[2.16, .44], [2.2, .64], [2.13, .88], [1.9, .99]], top: [[1.12, 1.09], [-1.8, 1.14]], rear: [[-2.16, .46], [-2.2, .72], [-2.12, 1.14]], axles: [1.36, -1.34], cab: [1.16, .42, -1.55, -2.04], posts: [-.36, -1.14], doors: [-1.18, -.38, .8], cp: .2, seat: .08, lamp: [.76, .13, .38], tail: [.8, .24, .24], grille: [.52, .72], plate: .56, wt: .77 },
  van: { ...std, sill: .3, hw: .98, wr: .34, belt: 1.18, roof: 2.12, front: [[2.6, .4], [2.64, .62], [2.56, .9], [2.35, 1.06]], top: [[1.95, 1.18], [-1, 1.18]], rear: [[-2.62, .42], [-2.64, .7], [-2.64, 1.18]], axles: [1.72, -1.55], cab: [2.0, 1.3, .55, .55], posts: [], doors: [.62, 1.62], cp: .05, seat: .98, wt: .84, lean: .02, cr: .02, lamp: [.76, .2, .3], tail: [.76, .32, .14], grille: [.52, .74], load: [-2.64, .72, .95, 2.28], loadW: .97, loadLean: .08 },
  ferraresi: { ...std, sill: .16, hw: 1.0, wr: .35, track: .87, belt: .8, roof: 1.17, front: [[2.26, .3], [2.32, .44], [2.24, .58], [2.0, .67], [1.45, .73]], top: [[1.0, .77], [-.55, .82], [-1.15, .92]], rear: [[-2.06, .36], [-2.14, .62], [-2.04, .88], [-1.82, .93]], axles: [1.42, -1.34], cab: [.98, .3, -.42, -1.12], posts: [-.1, -.95], doors: [-.24, .8], cp: .28, seat: .12, wt: .72, cf: .34, cr: .22, lean: .085, lamp: [.56, .07, .42], tail: [.62, .13, .3], grille: [.26, .38], plate: .34 },
  // the coach has its own model (make.coach); here only what seats, doors and collisions need
  coach: { hw: 1.27, wr: .52, belt: 1.8, roof: 3.065, doors: [4.45, 5.5], seat: 5.0, cab: [6.2, 5.8, 4.4, 4.4] },
  lorry: { ...std, sill: .42, hw: 1.08, wr: .43, belt: 1.45, roof: 2.42, front: [[3.42, .5], [3.46, .75], [3.42, 1.15], [3.32, 1.43]], top: [[1.6, 1.45], [1.55, .78], [-3, .78]], rear: [[-3.6, .55], [-3.62, .66], [-3.62, .78]], axles: [2.45, -2.1], cab: [3.28, 2.95, 1.6, 1.6], posts: [], doors: [1.75, 2.9], cp: .05, seat: 2.2, wt: .88, lean: 0, cf: .1, cr: 0, lamp: [.72, .18, .34], tail: [.55, .02, .1], grille: [.95, 1.25], solidRear: 1, load: [-3.7, 1.42, .92, 3.2], loadW: 1.14, loadCol: C('#e8e6df'), boxLamps: 1, track: .98 },
};
export const CAB = SPEC;
// Driving feel lives next to the shape: acc m/s2, max m/s, wb wheelbase, grip, mass kg, lock steering angle
export const TYPES = [
  { n: 'mini', brk: 8.2, sway: 1.15, slide: 1, gears: [0, 8.5, 15.5, 23, 31], label: 'car', kind: 'car', acc: 3.6, max: 36, wb: 2.28, grip: 8.2, mass: 950, lock: .62, eye: [-.33, 1.27, .1], cam: 5.2 },
  { n: 'hatch', brk: 8.8, sway: 1, slide: 1, gears: [0, 9, 16, 24, 33], label: 'car', kind: 'car', acc: 4.4, max: 42, wb: 2.52, grip: 8.8, mass: 1200, lock: .6, eye: [-.36, 1.27, .06], cam: 5.6 },
  { n: 'saloon', brk: 9.2, sway: .9, slide: 1.1, gears: [0, 10, 17.5, 25.5, 34, 44], label: 'car', kind: 'car', acc: 5.2, max: 50, wb: 2.78, grip: 9.2, mass: 1500, lock: .57, eye: [-.37, 1.23, .02], cam: 6 },
  { n: 'estate', brk: 8.8, sway: 1, slide: 1, gears: [0, 9.5, 16.5, 24.5, 33], label: 'car', kind: 'car', acc: 4.6, max: 46, wb: 2.74, grip: 8.9, mass: 1550, lock: .57, eye: [-.37, 1.27, 0], cam: 6 },
  { n: 'suv', brk: 8.2, sway: 1.45, slide: .9, gears: [0, 9, 15.5, 22.5, 30.5], label: 'car', kind: 'car', acc: 4.4, max: 44, wb: 2.7, grip: 8.2, mass: 1850, lock: .56, eye: [-.38, 1.45, 0], cam: 6.3 },
  { n: 'van', brk: 7.4, sway: 1.7, slide: .75, gears: [0, 6.5, 11.5, 17, 23.5, 30], label: 'van', kind: 'car', acc: 3.1, max: 36, wb: 3.27, grip: 7.2, mass: 2300, lock: .54, eye: [-.4, 1.75, -.95], cam: 7.6 },
  { n: 'lorry', brk: 6, sway: 1.8, slide: .5, gears: [0, 4.5, 8, 12, 16.5, 21.5], label: 'lorry', kind: 'car', acc: 2, max: 27, wb: 4.55, grip: 6.2, mass: 7000, lock: .52, eye: [-.45, 2.05, -2.15], cam: 10.5 },
  { n: 'scooter', brk: 7.4, sway: 1, slide: .7, label: 'scooter', kind: 'moto', acc: 4, max: 24, wb: 1.22, grip: 8.4, mass: 190, lock: .7, eye: [0, 1.6, .02], cam: 3.9 },
  { n: 'moto', brk: 9.2, sway: 1, slide: .8, gears: [0, 9, 17, 25, 34, 43], label: 'motorbike', kind: 'moto', acc: 7.5, max: 50, wb: 1.44, grip: 9.6, mass: 280, lock: .6, eye: [0, 1.62, -.05], cam: 4.2 },
  { n: 'bike', brk: 4.5, sway: 1, slide: .8, label: 'bike', kind: 'bike', acc: 2.2, max: 9.5, wb: 1.06, grip: 7.5, mass: 95, lock: .8, eye: [0, 1.72, .02], cam: 3.6 },
  { n: 'ferraresi', brk: 11, sway: .5, slide: 1.5, gears: [0, 15, 27, 40, 54], label: 'car', kind: 'car', acc: 8.6, max: 68, wb: 2.76, grip: 10.4, mass: 1480, lock: .55, eye: [-.34, 1.0, -.04], cam: 5.6 },
  { n: 'ebike', brk: 5, sway: 1, slide: .8, label: 'RideBolo e-bike', kind: 'bike', acc: 3.8, max: 13.5, wb: 1.06, grip: 8.4, mass: 115, lock: .8, eye: [0, 1.72, .02], cam: 3.6 },
  { n: 'cargo', brk: 4, sway: 1, slide: .6, label: 'cargo bike', kind: 'bike', acc: 1.6, max: 7.5, wb: 1.84, grip: 6.8, mass: 150, lock: .7, eye: [0, 1.72, .02], cam: 4.2 },
  { n: 'coach', brk: 5, sway: 1.35, slide: .45, gears: [0, 4, 7.5, 11.5, 16, 21], label: 'coach', kind: 'car', acc: 1.5, max: 27, wb: 6.3, grip: 6, mass: 13500, lock: .66, eye: [-.53, 2.55, -5.0], cam: 14.5 },
  { n: 'kick', brk: 4.5, sway: 1, slide: .8, label: 'e-scooter', kind: 'bike', acc: 2.4, max: 6.9, wb: .96, grip: 7, mass: 90, lock: .6, eye: [0, 1.75, -.02], cam: 3.4 },
];
// Where the lamps of each model really are, read off the geometry itself, so that halos and beams start at the lenses.
// head / tail: one point per lamp, [x, y, z] in the model's frame (two on a car, left then right; one on two wheels).
function lampPoints(g, part, sides, front) {
  const p = g.attributes.position.array, col = g.attributes.aCol.array;
  return sides.map(side => {
    const list = []; let end = front ? 1e9 : -1e9;
    for (let i = 0; i < p.length / 3; i++) if (Math.round(col[i*4+3]) === part && p[i*3] * side >= 0) { list.push(i); end = (front ? Math.min : Math.max)(end, p[i*3+2]); }
    const near = list.filter(i => Math.abs(p[i*3+2] - end) < .12), sum = [0, 0, 0]; for (const i of near) for (let k = 0; k < 3; k++) sum[k] += p[i*3+k] / near.length;
    sum[2] = end; return near.length ? sum : null;
  }).filter(Boolean);
}
export const T = Object.fromEntries(TYPES.map((t, i) => [t.n, i]));
const ferraresi = lod => car(SPEC.ferraresi, lod);
const coach = lod => coachModel(new Kit(), lod, P);
const make = { scooter, moto, bike, ferraresi, ebike, cargo, kick, coach };
for (const t of TYPES) { t.g = [0, 1].map(l => make[t.n] ? make[t.n](l) : SPEC[t.n].load ? van(SPEC[t.n], l) : car(SPEC[t.n], l)); t.g[0].computeBoundingBox(); const b = t.g[0].boundingBox, s = SPEC[t.n]; t.hl = Math.min(b.max.z, -b.min.z) * .5 + Math.max(b.max.z, -b.min.z) * .5; t.hw = s ? Math.max(s.hw, s.loadW || 0) : t.kind === 'bike' ? .3 : .36; t.h = b.max.y; t.wr = s ? s.wr : t.n === 'kick' ? .11 : t.kind === 'bike' ? .335 : t.n === 'moto' ? .31 : .235; t.two = !s; t.side = s || null; t.head = lampPoints(t.g[0], P.HEAD, s ? [-1, 1] : [0], true); t.tail = lampPoints(t.g[0], P.TAIL, s ? [-1, 1] : [0], false); t.lampX = s ? s.hw * .75 : 0; if (s) { const z = -(s.seat ?? (s.cab[0] + s.cab[2]) / 2 - .1); t.drv = [-.36 * s.hw / .86, s.belt + .13, z - .4, z, .165]; } 
  for (const g of t.g) { const door = new Float32Array(g.attributes.position.count * 4); if (s) for (let i=0;i<door.length;i+=4) { door[i] = s.hw*.72; door[i+1] = -s.doors.at(-1); door[i+2] = -s.doors.at(-2); door[i+3] = s.roof-.065; } else { const [h, f] = t.n === 'kick' ? [[1.03, .08], [.245, .06]] : t.kind === 'bike' ? [[.98, .24], [.385, .17]] : t.n === 'moto' ? [[.95, .25], [.42, .14]] : [[.88, .2], [.42, -.17]]; for (let i=0;i<door.length;i+=4) { door[i] = -h[0]; door[i+1] = h[1]; door[i+2] = f[0]; door[i+3] = f[1]; } } g.setAttribute('aDoorBox', new THREE.BufferAttribute(door,4)); }
}

const PAINTS = [['#e9e9e4', 24], ['#b9bdc0', 15], ['#7d8286', 15], ['#33373b', 13], ['#17191c', 11], ['#2b4a78', 7], ['#a32420', 7], ['#5b7c9b', 3], ['#51604a', 2], ['#c3b48f', 2], ['#7a3527', 1.5], ['#d8a72c', .8], ['#3f7f86', 1.2]].map(([h, w]) => [C(h), w]);
const MOTO = [['#e4e4df', 20], ['#25282c', 30], ['#a32420', 14], ['#2f4f7f', 10], ['#8a9095', 14], ['#567a6b', 6], ['#c9b98f', 6]].map(([h, w]) => [C(h), w]), VANS = [['#efefea', 70], ['#b9bdc0', 12], ['#2f4f7f', 6], ['#3d4246', 7], ['#a33a25', 3]].map(([h, w]) => [C(h), w]);
const pickW = (l, r) => { let s = 0; for (const q of l) s += q[1]; r *= s; for (const q of l) if ((r -= q[1]) <= 0) return q[0]; return l[0][0]; };
const SPORT = [['#c1121f', 58], ['#f2c11d', 20], ['#141518', 14], ['#f1f0ea', 8]].map(([h, w]) => [C(h), w]);
export const paintFor = (type, r) => type === T.coach ? LIVERY[Math.floor(r * 997) % LIVERY.length] : type === T.ferraresi ? pickW(SPORT, r) : pickW(type >= T.scooter ? MOTO : type === T.van || type === T.lorry ? VANS : PAINTS, r);
export const TAXI_WHITE = C('#f4f4ef');

const quantRoof = n => Math.max(0, Math.min(127, Math.round((n + 4) * 16)));
export function vehicleMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial(); m.alphaToCoverage = true;     // panes of glass: half the samples of each pixel, no sorting needed
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uniforms.uNight;
    const dent = `
float sq(float v){ return v * v; }
// How badly the bodywork is bent at p. D: front, rear, left, right (0..1); O: where along that side it was hit
float dentOff = 0.;      // how far along a long body the ends begin (a coach does not fold in the middle)
float dentF(vec3 p, vec4 D, vec4 O){ return p.z < 0. ? D.x * (.2 + .8 * exp(-sq((p.x - O.x) / (.45 + .55 * D.x)))) * smoothstep(.45, 1.7, -p.z - dentOff) : D.y * (.2 + .8 * exp(-sq((p.x - O.y) / (.45 + .55 * D.y)))) * smoothstep(.45, 1.7, p.z - dentOff); }
float dentS(vec3 p, vec4 D, vec4 O){ return p.x < 0. ? D.z * exp(-sq((p.z - O.z) / (.45 + .85 * D.z))) * smoothstep(.2, .7, -p.x) : D.w * exp(-sq((p.z - O.w) / (.45 + .85 * D.w))) * smoothstep(.2, .7, p.x); }
float lump(vec3 p){ return sin(p.x * 9. + p.y * 5. + sin(p.z * 7.)) * .5 + sin(p.y * 17. - p.z * 11. + p.x * 4.) * .3 + sin(p.z * 23. + p.x * 19.) * .2; }`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aCol, iState, iDamage, iAux, iBody, aDoorBox; attribute vec3 aPiv;   // aCol.w: what this vertex belongs to. iState: spin, steer, switches, look. iAux: door angle or crank angle, foot on the ground, lost parts, burnt. iBody: roll, pitch, heave
varying vec3 vC, vW, vLocal, vPiv; varying vec4 vDoorBox; varying float vPart, vGlow, vDoorPart; flat varying vec4 vD, vO, vX; flat varying float vCab;
float bit(float f, float b){ return step(.5, mod(floor(f / b), 2.)); }
float hh(float n){ return fract(sin(n * 91.7) * 437.58); }
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }      // on (y, z): rolls forwards; on (x, z): steers to the left
vec2 kneeAt(vec2 H, vec2 F){ vec2 d = F - H; float L = max(length(d), .01), l = min(L, ${(LEG * 1.99).toFixed(4)}); d /= L; return H + d * l * .5 + vec2(-d.y, d.x) * sqrt(${(LEG * LEG).toFixed(4)} - l * l * .25); }
vec2 swing(vec2 p, vec2 a, vec2 b){ a = normalize(a); b = normalize(b); float c = dot(a, b), s = a.x * b.y - a.y * b.x; return mat2(c, s, -s, c) * p; }      // turn p by the angle from a to b
${dent}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float pk = floor(aCol.w + .5); bool isF = pk == 5., isR = pk == 6., isDoor = pk == 15. || pk == 16., isTwo = aDoorBox.x < 0., isS = pk == 14. || (isTwo && pk == 3.), isBody = !isTwo && !isF && !isR;
mat2 mSpin = turn(iState.x), mSteer = turn(iState.y);
if (isF || isR) objectNormal.yz = mSpin * objectNormal.yz;
if (isF || isS) objectNormal.xz = mSteer * objectNormal.xz;
vec3 piv = aPiv; if (isDoor) { if (iAux.x < 0.) { objectNormal.x = -objectNormal.x; piv.x = -piv.x; } objectNormal.xz = turn(-iAux.x) * objectNormal.xz; }      // a negative angle opens the door on the other side`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float fl = iState.z, sd = floor(iState.w), man = bit(fl, 1.);
vCab = bit(fl, 128.); vD = floor(iDamage) * .01; vO = (fract(iDamage) / .99 - .5) * 8.; vX = iAux;
if (isF || isR) { transformed.yz = mSpin * (transformed.yz - aPiv.yz); if (isF) { vec2 k = vec2(isTwo ? 0. : sign(position.x) * .75, isTwo ? aPiv.x : 0.); transformed.xz = mSteer * (transformed.xz - k) + k; } transformed.yz += aPiv.yz; }
// The fractional part of the appearance seed stores the four punctured tyres.
float punctures = floor(fract(iState.w) * 32. + .5);
float tyre = isTwo ? (isF ? 1. : 4.) : (isF ? (position.x < 0. ? 1. : 2.) : (position.x < 0. ? 4. : 8.));
if ((isF || isR) && bit(punctures, tyre) > .5) transformed.y *= .70;
if (isS) { transformed.z -= aPiv.z; transformed.xz = mSteer * transformed.xz; transformed.z += aPiv.z; }
if (pk == 20. || pk == 21.) { transformed.z -= aPiv.z; transformed.xz = turn(iState.y * aPiv.x) * transformed.xz; transformed.z += aPiv.z; }
if (pk == 17.) transformed.yz = turn(iAux.x) * (transformed.yz - aPiv.yz) + aPiv.yz;
if (pk == 18.) transformed.yz += aPiv.x * aPiv.y * vec2(cos(iAux.x), -sin(iAux.x));
if (pk == 13.) {                             // a leg: hip and ankle are given, the knee follows
  float side = sign(aPiv.x), part = abs(aPiv.x), a = iAux.x + (side < 0. ? 3.14159265 : 0.), down = side < 0. ? iAux.y : 0.; vec2 H = vec2(-aDoorBox.x, aDoorBox.y), F0 = aDoorBox.zw, K0 = kneeAt(H, F0);
  vec2 F = mix(F0 + aPiv.y * vec2(cos(a), -sin(a)), vec2(.095, H.y - .2), down), K = kneeAt(H, F), p = transformed.yz;
  transformed.yz = part < 1.5 ? H + swing(p - H, K0 - H, K - H) : part < 2.5 ? K + swing(p - K0, F0 - K0, F - K) : p - F0 + F;
  if (part < 2.5) objectNormal.yz = part < 1.5 ? swing(objectNormal.yz, K0 - H, K - H) : swing(objectNormal.yz, F0 - K0, F - K);
  transformed.x += side * down * (part < 1.5 ? .1 * clamp((H.x - p.x) * 3., 0., 1.) : .1 + .06 * clamp((K0.x - p.x) * 3., 0., 1.));
}
if (pk == 19.) { vec3 ax = vec3(0., .4349655, .9004471), q = transformed - aPiv; float a = iState.y * 3.4, c = cos(a), s = sin(a); transformed = aPiv + q * c + cross(ax, q) * s + ax * dot(ax, q) * (1. - c); }
if ((pk == 9. || pk == 10. || pk == 13. || pk > 19.5 && pk < 21.5) && man < .5) transformed = vec3(0., .5, 0.);
if ((pk == 19. || pk == 24.) && bit(fl, 128.) > .5) transformed = vec3(0., .5, 0.);
if (pk == 11. && bit(fl, 32.) < .5 || pk == 12. && bit(fl, 64.) < .5) transformed = vec3(0., .5, 0.);
bool gone = pk == 27. && bit(iAux.z, position.x < 0. ? 16384. : 32768.) > .5 || pk == 28. && bit(iAux.z, 65536.) > .5;
if (!isTwo && (isF || isR) && bit(iAux.z, isF ? (position.x < 0. ? 131072. : 262144.) : (position.x < 0. ? 524288. : 1048576.)) > .5) gone = true;
if (gone) transformed = vec3(0., .5, 0.);
if (pk == 22. && bit(iAux.z, 1.) > .5 || pk == 23. && bit(iAux.z, 2.) > .5 || isDoor && bit(iAux.z, 4.) > .5) transformed = vec3(0., .5, 0.);
float dF = 0., dS = 0.;
if (aDoorBox.x > .85) dentOff = 3.8;
if (!isTwo && !isF && !isR && pk != 9. && pk != 10.) {
  dF = dentF(position, vD, vO); dS = dentS(position, vD, vO); float n = lump(position), low = smoothstep(.12, .5, position.y) * (1. - .7 * smoothstep(.95, 1.6, position.y));
  transformed.z -= sign(position.z) * dF * (.4 + .13 * n) * low; transformed.x -= sign(position.x) * dS * (.3 + .1 * n) * low;
  // a pushed-in nose folds the bonnet upwards; what hangs in front sags
  transformed.y += dF * (.17 * smoothstep(.62, .85, position.y) * (1. - smoothstep(1., 1.25, position.y)) * (.6 + .6 * n) * (1. - smoothstep(1.5, 2.1, abs(position.z))) - .07 * (1. - smoothstep(.4, .7, position.y))) * step(position.z, 0.) + dS * .05 * n * low;
  // The fourth body value packs the strength and local x/z of a blow from above.
  float rd = floor(iBody.w / 16384.) * .01, packed = mod(iBody.w, 16384.);
  vec2 hit = vec2(floor(packed / 128.), mod(packed, 128.)) / 16. - 4.;
  vec2 delta = (position.xz - hit) / vec2(.8, 1.05);
  transformed.y -= rd * .48 * smoothstep(.55, 1.05, position.y) * exp(-dot(delta, delta));
  transformed.y -= iAux.w * (.07 + .05 * n) * smoothstep(1., 1.5, position.y);
  if (isDoor) { if (iAux.x < 0.) transformed.x = -transformed.x; transformed.xz -= piv.xz; transformed.xz = turn(-iAux.x) * transformed.xz; transformed.xz += piv.xz; }
}
if (isBody) {                                // the body on its springs; the wheels stay on the road
  if (iAux.z > 100000.) { float x = clamp(transformed.x * 1.2, -1., 1.), z = clamp(transformed.z * .6, -1., 1.);      // it sits down on the corner that has no wheel
    transformed.y -= .17 * (bit(iAux.z, 131072.) * max(0., -x) * max(0., -z) + bit(iAux.z, 262144.) * max(0., x) * max(0., -z) + bit(iAux.z, 524288.) * max(0., -x) * max(0., z) + bit(iAux.z, 1048576.) * max(0., x) * max(0., z)); }
  transformed.y -= .3; transformed.xy = vec2(transformed.x - iBody.x * transformed.y, transformed.y + iBody.x * transformed.x); transformed.yz = vec2(transformed.y - iBody.y * transformed.z, transformed.z + iBody.y * transformed.y); transformed.y += .3 + iBody.z;
}
vLocal = position; vPiv = aPiv; vDoorBox = aDoorBox; vDoorPart = isDoor ? 1. : 0.;
vC = aCol.rgb; bool bay = pk == 25. && bit(iAux.z, 4096.) > .5 || pk == 26. && bit(iAux.z, 8192.) > .5; vPart = pk == 16. ? 2. : pk == 15. ? 1. : pk > 21.5 ? (aCol.r > .97 ? 1. : 0.) : pk == 19. ? 0. : pk; vGlow = pk == 2. ? aPiv.x : 0.;    // distant cars have solid panes
if (vPart == 1.) vC = instanceColor * aCol.rgb;
if (bay) { float n = lump(position * 2.3); vC = vec3(.018, .019, .021) + step(.25, n) * vec3(.07, .072, .075) + step(.55, n) * vec3(.05, .025, .01); vPart = 0.; }      // no lid: engine or empty boot
if (pk == 10. || pk == 20.) { float h = hh(sd + 1.); vC = h < .2 ? vec3(.03,.04,.07) : h < .35 ? vec3(.5,.48,.44) : h < .5 ? vec3(.09,.16,.3) : h < .62 ? vec3(.36,.06,.05) : h < .74 ? vec3(.1,.2,.12) : h < .87 ? vec3(.14,.14,.15) : vec3(.42,.3,.14); vPart = 10.; }
if (pk == 21.) vPart = 9.;
if ((isF || isR) && !isTwo && aCol.r > .3 && bit(iAux.z, isF ? (position.x < 0. ? 16. : 32.) : (position.x < 0. ? 64. : 128.)) > .5) vC = vec3(.035, .032, .03);      // hub cap gone: the bare steel wheel
float dead = max(max(step(.42, dF + dS), step(.5, iAux.w)), bit(iAux.z, position.z < 0. ? (position.x < 0. ? 256. : 512.) : (position.x < 0. ? 1024. : 2048.)));      // or somebody's fist (lib/vehicle-punch.js)
      // a lamp breaks when the bodywork around it does
if (pk == 3.) { vGlow = (.12 + bit(fl, 2.) * 1.6) * (1. - dead); vC *= 1. - .85 * dead; }
if (pk == 4.) { vGlow = (bit(fl, 2.) * .35 + bit(fl, 4.) * 1.7) * (1. - dead); vC *= 1. - .8 * dead; }
if (pk == 7.) vGlow = bit(fl, 8.) * 1.7 * (1. - dead);
if (pk == 8.) vGlow = bit(fl, 16.) * 1.7 * (1. - dead);
if (pk == 11.) vGlow = .3 * (1. - iAux.w);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight; varying vec3 vC, vW, vLocal, vPiv; varying vec4 vDoorBox; varying float vPart, vGlow, vDoorPart; flat varying vec4 vD, vO, vX; flat varying float vCab;
float bit(float f, float b){ return step(.5, mod(floor(f / b), 2.)); }
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
${dent}
// splinters: distance to the nearest edge between cells, and a random number for the cell
vec2 splinter(vec2 p){ vec2 n = floor(p), f = fract(p), id = vec2(0.), r = vec2(0.); float m = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), q = g + h2(n + g) - f; float d = dot(q, q); if (d < m) { m = d; r = q; id = n + g; } } m = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), q = g + h2(n + g) - f, w = q - r; if (dot(w, w) > 1e-4) m = min(m, dot(.5 * (q + r), normalize(w))); } return vec2(m, h2(id + 3.7).x); }`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = vC; float frost = 0.;
bool pane = vPart > 1.5 && vPart < 2.5, painted = vPart > .5 && vPart < 1.5; float bent = 0., hurt = max(max(vD.x, vD.y), max(vD.z, vD.w));
if (vDoorPart > .5 && abs(vX.x) < .02) discard;
// from the driver's seat the lower body is not a solid block: it is open where one sits, so that legs, seat and floor show
if (vCab > .5 && painted && vDoorPart < .5 && vDoorBox.x > 0. && vDoorBox.x < .85 && abs(vLocal.x) < vDoorBox.x * 1.25 && vLocal.z > vDoorBox.y + .05 && vLocal.z < vDoorBox.z + .45 && vLocal.y > .4 && vLocal.y < vDoorBox.w - .25) discard;
if (vDoorPart < .5 && vDoorBox.x > 0. && vPart < 2.5 && (abs(vX.x) > .02 || vX.z > 3.5) && abs(vLocal.x) > vDoorBox.x && vLocal.z > vDoorBox.y && vLocal.z < vDoorBox.z && vLocal.y > .25 && vLocal.y < vDoorBox.w && (vLocal.x < 0. ? vX.x > .02 || bit(vX.z, 4.) > .5 : vX.x < -.02 || bit(vX.z, 8.) > .5)) discard;
if (hurt > .02 && vDoorBox.x > 0.) {
  if (vDoorBox.x > .85) dentOff = 3.8;
  bent = max(dentF(vLocal, vD, vO), dentS(vLocal, vD, vO));
  if (pane) { float ax = abs(vLocal.x), g = max(bent * 1.4, max(vD.x * smoothstep(.1, -.5, vLocal.z) * (1. - .5 * smoothstep(.5, .75, ax)), vD.y * smoothstep(.6, 1.3, vLocal.z)) * .85); g = max(g, (vLocal.x < 0. ? vD.z : vD.w) * smoothstep(.45, .7, ax) * .95 * exp(-sq((vLocal.z - (vLocal.x < 0. ? vO.z : vO.w)) / 1.5)));
    if (g > .16) { vec2 q = vec2(vLocal.z * .8 + vLocal.x, vLocal.y * 1.15), big = splinter(q * 4.2), fine = splinter(q * 15.); float k = smoothstep(.16, .55, g), w = fwidth(q.x) * 6.;
      if (g > .6 && big.y < (g - .55) * 2.6) discard;      // whole pieces have dropped out
      frost = max((1. - smoothstep(.0, .03 + w, big.x)) * k, (1. - smoothstep(.0, .09 + w * 2.5, fine.x)) * smoothstep(.34, .7, g) * .75) + .22 * smoothstep(.34, .8, g); } }
  else if (painted) { float n = lump(vLocal * 2.3); vec2 u = vec2(vLocal.z + vLocal.x * .6, vLocal.y); float scr = smoothstep(.62, .9, sin(u.y * 90. + sin(u.x * 5.) * 4.) * .5 + .5) * smoothstep(-.1, .5, lump(vLocal.zyx * 1.7));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .34, .35), scr * smoothstep(.1, .5, bent) * .7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .032, .03), smoothstep(.35, .95, bent + n * .16) * .62); }
}
if (painted && vPiv.z > .1 && vLocal.y < vPiv.z && (vLocal.z < -vPiv.x && bit(vX.z, 1.) > .5 || vLocal.z > -vPiv.y && bit(vX.z, 2.) > .5)) { float beam = smoothstep(.05, .04, abs(vLocal.y - vPiv.z + .11)); diffuseColor.rgb = mix(vec3(.018), vec3(.17, .17, .18), beam); if (abs(vLocal.x) > .52 && abs(abs(vLocal.x) - .6) < .03) diffuseColor.rgb = vec3(.12); }      // behind a lost bumper: crash bar on dark metal
if (vX.w > .01) { if (pane && vX.w > .5) discard; float rust = smoothstep(-.2, .7, lump(vLocal * 1.3)), ash = smoothstep(.35, .8, lump(vLocal.yzx * 2.9 + 4.)); vec3 b = mix(vec3(.022, .02, .019), vec3(.13, .062, .032), rust * .75); b = mix(b, vec3(.2, .19, .18), ash * .5); diffuseColor.rgb = mix(diffuseColor.rgb, b, vX.w); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (bent > .04 && !pane || vX.w > .5 && painted) { float a = max(bent, vX.w * .35), e = .02; vec3 q = vLocal * 1.6, g = vec3(lump(q + vec3(e, 0., 0.)), lump(q + vec3(0., e, 0.)), lump(q + vec3(0., 0., e))) - lump(q); normal = normalize(normal - (viewMatrix * vec4(g / e, 0.)).xyz * .085 * a); }      // creases in the metal, finer than the mesh`)
      .replace('#include <opaque_fragment>', `
{ vec3 V = normalize(vViewPosition), N = normalize(normal); float fr = pow(1. - max(dot(V, N), 0.), 3.); vec3 R = inverseTransformDirection(reflect(-V, N), viewMatrix);
  float up = smoothstep(-.05, .55, R.y); vec3 sky = mix(vec3(.16,.145,.13), mix(vec3(.62,.7,.78), vec3(.38,.56,.8), up), smoothstep(-.02, .06, R.y)) * mix(1., .06, uNight);   // a painted sky to mirror
  float a = 1.;
  if (pane) { outgoingLight = outgoingLight * .5 + sky * (.16 + .6 * fr); a = vGlow > .5 ? 1. : .56 + .4 * fr; outgoingLight = mix(outgoingLight, vec3(.72,.79,.8) * mix(1., .16, uNight), min(frost, .85)); a = min(1., a + frost * .6); } else if (painted) outgoingLight = outgoingLight * .97 + sky * (.035 + .42 * fr) * (1. - .7 * min(1., bent)) * (1. - vX.w);
  vec3 lamp = vPart < 3.5 ? vec3(1., .95, .82) : vPart < 4.5 ? vec3(1., .05, .03) : vPart > 10.5 ? vec3(1., .82, .5) : vec3(1., .42, .03); if (!pane) outgoingLight += lamp * vGlow;
  gl_FragColor = vec4(outgoingLight, a); }`);
  };
  return m;
}

// Where the player's eyes are at the wheel or the handlebar, when not the same as the drawn driver's (`eye`)
const VIEW = { van: [-.4, 1.62, -.86], lorry: [-.45, 1.94, -2.05], coach: [-.53, 2.38, -4.86], scooter: [0, 1.55, .24], moto: [0, 1.52, .2], bike: [0, 1.56, .24], ebike: [0, 1.56, .24], cargo: [0, 1.56, .24], kick: [0, 1.66, .2] };
for (const t of TYPES) t.view = VIEW[t.n] || [t.eye[0], t.eye[1], t.eye[2] + .07];
for (const t of TYPES) { const a = t.g[0].attributes.aCol.array, has = t.has = new Set(); for (let i = 3; i < a.length; i += 4) has.add(a[i]); }

// Reuse one update-range object per attribute: Three's addUpdateRange would allocate a new one every frame.
function updateRange(a, count) { const r = a._trafficRange || (a._trafficRange = { start: 0, count: 0 }); r.start = 0; r.count = count; a.updateRanges[0] = r; a.updateRanges.length = 1; a.needsUpdate = true; }
// Instance buffers for all vehicles; refilled every frame by the traffic layer.
export class Fleet {
  constructor(ctx, max = [70, 900]) {
    this.ctx = ctx; this.mat = vehicleMaterial(ctx.uniforms); this.m = TYPES.map((t, i) => [0, 1].map(l => { const cap = Math.round(max[l] * (i === T.coach ? .12 : l ? (i === T.lorry || i === T.moto || t.kind === 'bike' ? .25 : i === T.scooter ? .8 : .55) : 1)), g = t.g[l], m = new THREE.InstancedMesh(g, this.mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.st = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); m.damage = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); m.aux = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); m.body = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('iState', m.st); g.setAttribute('iDamage', m.damage); g.setAttribute('iAux', m.aux); g.setAttribute('iBody', m.body); for (const a of [m.instanceMatrix, m.instanceColor, m.st, m.damage, m.aux, m.body]) a.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.cap = cap; ctx.scene.add(m); return m; }));
    this.n = TYPES.map(() => [0, 0]); this.models = new ModelCars(ctx);
    // soft contact shadow
    this.sh = this.flat(1400, `float d = max(abs(vU.x), abs(vU.y)); float e = length(max(abs(vU) - vec2(.52, .74), 0.) / vec2(.48, .26)); gl_FragColor = vec4(0., 0., 0., (1. - smoothstep(0., 1., e)) * vA);`, THREE.NormalBlending, -5);
    // pools of headlight on the road, only at night
    this.beam = this.flat(200, `float y = .5 - vU.y * .5; float w = .1 + y * .85; float a = smoothstep(1., .15, abs(vU.x) / w) * smoothstep(0., .1, y) * pow(1. - y, 1.6); gl_FragColor = vec4(vec3(1., .88, .66) * a * vA, 1.);`, THREE.AdditiveBlending, -4);
    // glow around lamps, always facing the camera
    this.glow = this.flat(1200, `float d = length(vU); float a = pow(max(0., 1. - d), 2.6); gl_FragColor = vec4(vG * a * vA, 1.);`, THREE.AdditiveBlending, 5, true);
  }
  flat(cap, frag, blending, order, board = false) {
    const g = new THREE.PlaneGeometry(2, 2, 1, board ? 1 : 6); if (!board) g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, vertexShader: `#include <common>
attribute float iA; varying vec2 vU; varying float vA; varying vec3 vG; void main(){ vU = ${board ? 'position.xy' : 'position.xz'}; vA = iA; vG = ${board ? 'instanceColor' : 'vec3(1.)'};
#include <begin_vertex>
${board ? 'transformed = vec3(0.);' : ''}
#include <project_vertex>
${board ? 'mvPosition.xy += position.xy * instanceMatrix[0][0]; mvPosition.z += .12; gl_Position = projectionMatrix * mvPosition;' : ''} }`, fragmentShader: `varying vec2 vU; varying float vA; varying vec3 vG; void main(){ ${frag}
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }), cap);
    if (board) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.a = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute('iA', m.a); m.frustumCulled = false; m.renderOrder = order; m.count = 0; m.cap = cap; m.k = 0; this.ctx.scene.add(m); return m;
  }
  begin() { this.models.begin(); for (let i = 0; i < this.n.length; i++) { const n = this.n[i]; n[0] = n[1] = 0; } this.sh.k = this.beam.k = this.glow.k = 0; }
  // v is any vehicle: moving, parked or wrecked. Two-wheelers lean as a whole; the body of a car moves on its springs above the wheels.
  put(v, lod, x, y, z, yaw) {
    y += lift(v); if (v.tip) { x += v.tip.ox; z += v.tip.oz; }
    if (v.model && this.models.ready?.has(v.model)) { this.last = null; this.models.put(v, x, y, z, yaw); this.quad(this.sh, x, y - lift(v) + (v.rig ? v.gy || 0 : 0) + .02, z, yaw, v.hw * 1.35, v.hl * 1.15, .6); return; }
    const type = v.type, m = this.m[type][lod], i = this.n[type][lod]; this.last = null; if (i >= m.cap) return; this.n[type][lod]++; const two = v.t.two, col = v.col, pitch = (v.pitch || 0) + (v.tip?.p || 0), roll = (v.rollS || 0) + (two || v.slot ? v.roll || 0 : 0) + (v.tip?.a || 0);
    // yaw * pitch * roll written out, to avoid creating objects
    const a = m.instanceMatrix.array, o = i * 16, cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    a[o] = cy*cz + sy*sx*sz; a[o+1] = cx*sz; a[o+2] = -sy*cz + cy*sx*sz; a[o+3] = 0; a[o+4] = -cy*sz + sy*sx*cz; a[o+5] = cx*cz; a[o+6] = sy*sz + cy*sx*cz; a[o+7] = 0; a[o+8] = sy*cx; a[o+9] = -sx; a[o+10] = cy*cx; a[o+11] = 0; a[o+12] = x; a[o+13] = y; a[o+14] = z; a[o+15] = 1;
    const c = m.instanceColor.array; c[i*3] = col.r; c[i*3+1] = col.g; c[i*3+2] = col.b; const o4 = i * 4, s = m.st.array; s[o4] = v.spin || 0; s[o4+1] = v.steer || 0; s[o4+2] = v.flags || 0; s[o4+3] = Math.floor(v.look || 0) + (v.punctured || 0) / 32;
    const d = m.damage.array, p = v.panels, q = v.dents; if (p) for (let j = 0; j < 4; j++) d[o4+j] = Math.floor(p[j] * 100) + ((q ? q[j] : 0) / 8 + .5) * .99; else d[o4] = d[o4+1] = d[o4+2] = d[o4+3] = .495;      // how badly in whole numbers, where in the fraction
    const e = m.aux.array; e[o4] = two ? v.crank || 0 : v.door || 0; e[o4+1] = v.foot || 0; e[o4+2] = v.missing || 0; e[o4+3] = v.burnt || 0;
    const b = m.body.array; b[o4] = two || v.slot ? 0 : v.roll || 0; b[o4+1] = two ? 0 : -(v.nod || 0); b[o4+2] = v.heave || 0; const roof = v.topDent; b[o4+3] = roof ? Math.round(roof.depth * 100) * 16384 + quantRoof(roof.x) * 128 + quantRoof(roof.z) : 0;
    this.last = a; this.at = o; this.sway = two ? null : b; this.swayAt = o4;
  }
  // A point of the vehicle put last (a lamp), in the world, moved exactly as the shader moves the bodywork.
  lamp(p, ahead, out) {
    const a = this.last, o = this.at, b = this.sway, i = this.swayAt; let x = p[0], y = p[1], z = p[2] + ahead;
    if (b) { const r = b[i], n = b[i+1], u = y - .3, X = x - r * u, Y = u + r * x; x = X; y = Y - n * z + .3 + b[i+2]; z += n * Y; }
    out[0] = a[o] * x + a[o+4] * y + a[o+8] * z + a[o+12]; out[1] = a[o+1] * x + a[o+5] * y + a[o+9] * z + a[o+13]; out[2] = a[o+2] * x + a[o+6] * y + a[o+10] * z + a[o+14];
    return out;
  }
  quad(m, x, y, z, yaw, w, l, alpha) { const i = m.k; if (i >= m.cap) return; m.k++; const a = m.instanceMatrix.array, o = i * 16, c = Math.cos(yaw), s = Math.sin(yaw); a[o] = c*w; a[o+1] = 0; a[o+2] = -s*w; a[o+3] = 0; a[o+4] = 0; a[o+5] = 1; a[o+6] = 0; a[o+7] = 0; a[o+8] = s*l; a[o+9] = 0; a[o+10] = c*l; a[o+11] = 0; a[o+12] = x; a[o+13] = y; a[o+14] = z; a[o+15] = 1; m.a.array[i] = alpha; }
  halo(x, y, z, r, cr, cg, cb, alpha) { const m = this.glow, i = m.k; this.quad(m, x, y, z, 0, r, 1, alpha); if (m.k > i) { const c = m.instanceColor.array; c[i*3] = cr; c[i*3+1] = cg; c[i*3+2] = cb; } }
  end() {
    this.models.end();
    for (let i = 0; i < this.m.length; i++) { const l = this.m[i]; this.upload(l[0], this.n[i][0]); this.upload(l[1], this.n[i][1]); }
    this.upload(this.sh, this.sh.k); this.upload(this.beam, this.beam.k); this.upload(this.glow, this.glow.k);
  }
  upload(m, n) {
    m.count = n; m.visible = n > 0; if (!n) return;
    if (m.instanceColor && m.st) {
      updateRange(m.instanceMatrix, n * 16); updateRange(m.instanceColor, n * 3);
      updateRange(m.st, n * 4); updateRange(m.damage, n * 4); updateRange(m.aux, n * 4); updateRange(m.body, n * 4);
    } else { updateRange(m.instanceMatrix, n * 16); updateRange(m.a, n); }
    if (m === this.glow) updateRange(m.instanceColor, n * 3);
  }
}
