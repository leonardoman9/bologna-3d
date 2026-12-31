// Everything of the network that does not move: rails, overhead wires with their poles, platforms, shelters, signs.
import * as THREE from 'three';
import { decode } from './transit-net.js';
import { Build, Pool, bar, busPole, busShelter, squareShelter, linePole, totem, tramShelter, vehicleMaterial } from './transit-models.js';
import { Fallers, part } from './fallers.js';
import { WireNet, SIDE } from './wires-fall.js';
import { inSquare, LONG_SHELTERS, at } from './piazzale-plan.js';
export const WIRE = [5.95, 5.8];             // height of trolleybus and tram wires
const MAXSEG = 10;                           // the terrain lifts vertices one by one, so long straight pieces need extra ones
function dense(a) { const { X, Z } = decode(a), o = [[X[0], Z[0]]]; for (let i = 1; i < X.length; i++) { const L = Math.hypot(X[i]-X[i-1], Z[i]-Z[i-1]), n = Math.max(1, Math.ceil(L / MAXSEG)); for (let k = 1; k <= n; k++) o.push([X[i-1] + (X[i]-X[i-1])*k/n, Z[i-1] + (Z[i]-Z[i-1])*k/n]); } return o; }
const HALF = 1.45;                           // half width of the paved band around the rails

export function rails(ctx, d) {              // one ribbon per track; the shader draws the two rails sharp at any distance
  const pos = [], u = [], idx = [], nor = [];
  for (const [list, kind] of [[d.yard, 1], [d.rails, 0]]) for (const a of list) { const p = dense(a); let s = 0; const k0 = pos.length / 3;
    p.forEach((q, i) => { const a = p[Math.max(0, i-1)], b = p[Math.min(p.length-1, i+1)], L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1, rx = -(b[1]-a[1])/L*HALF, rz = (b[0]-a[0])/L*HALF; if (i) s += Math.hypot(q[0]-p[i-1][0], q[1]-p[i-1][1]);
      pos.push(q[0]-rx, 0, q[1]-rz, q[0]+rx, 0, q[1]+rz); nor.push(0,1,0,0,1,0); u.push(-HALF, s, kind, HALF, s, kind); if (i) { const j = k0 + i*2; idx.push(j-2, j-1, j, j-1, j+1, j); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 3)); g.setIndex(idx);
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, depthWrite: false }); m.defines = { ON_DECK: 1 };
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aU; varying vec3 vU; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vP = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vU; varying vec2 vP; float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }').replace('#include <color_fragment>', `#include <color_fragment>
{ float x = abs(vU.x), w = fwidth(vU.x) + .0005, wy = fwidth(vU.y); bool old = length(vP - vec2(-100., -380.)) < 780.;   // stone slabs in the old town, concrete outside
  float L = old ? .9 : 6., row = old ? floor(vU.x / .72) : 0., y = vU.y / L + .5 * mod(row, 2.), j = smoothstep(.5 - .02 / L - wy / L, .5, abs(fract(y) - .5)) * clamp(1.2 - wy / L * 2., 0., 1.); if (old) j = max(j, smoothstep(.5 - .02/.72 - w/.72, .5, abs(fract(vU.x/.72) - .5)) * clamp(1.2 - w / .72 * 2., 0., 1.));
  vec3 c = (old ? vec3(.30,.275,.245) : vec3(.215,.21,.2)) * (.88 + .24 * hh(floor(vec2(y, row)))) * (1. - .28 * j); if (vU.z > .5) c = vec3(.17,.165,.155);
  c = mix(c, vec3(.13), smoothstep(${(HALF - .1).toFixed(2)} - w, ${HALF.toFixed(2)}, x) * .5);
  float r = abs(x - .7525), rail = (1. - smoothstep(.034 - w * .5, .034 + w * .5, r)) * min(1., .07 / w + .15), gr = (1. - smoothstep(.028 - w * .5, .028 + w * .5, abs(x - .69))) * min(1., .05 / w);
  c = mix(c, vec3(.03), gr); c = mix(c, vec3(.46,.47,.48), rail); diffuseColor.rgb = c; }`); };
  const o = new THREE.Mesh(g, m); o.renderOrder = -5.5; o.receiveShadow = true; o.frustumCulled = false; ctx.scene.add(o); return o;
}

export function platforms(ctx, net, mat) {   // slightly raised kerb along the track, with a tactile strip
  const b = new Build(), P = { x: 0, z: 0, i: 0 }, TOP = [.40, .37, .33], SIDE = [.5, .48, .44], TACT = [.62, .5, .2], H = .14, done = new Set();
  // Two tracks sharing one island: split it between them and give it a single row of shelters
  const tr = net.stops.filter(s => s.tram).map(st => { const { r, k } = st.calls[0], s = r.stops[k].s - 17.5, y = r.yaw(s); r.point(s, P); return { st, x: P.x, z: P.z, y }; });
  for (const a of tr) for (const o of tr) { if (a === o || a.st.name !== o.st.name || Math.cos(a.y - o.y) > -.8) continue; const dx = o.x - a.x, dz = o.z - a.z, l = dx * Math.cos(a.y) - dz * Math.sin(a.y), f = Math.abs(dx * Math.sin(a.y) + dz * Math.cos(a.y)); if (f > 34 || l * a.st.side <= 0 || Math.abs(l) > 11) continue; a.st.w = Math.max(.7, Math.min(a.st.w, (Math.abs(l) - 2.72) / 2)); a.st.isle = 1; a.st.guest = a.st.id > o.st.id; }
  for (const st of net.stops) { if (!st.tram || done.has(st.id)) continue; done.add(st.id); const { r, k } = st.calls[0], c = r.stops[k].s - 17.5, rows = []; st.shelters = [];
    for (let t = -19; t <= 19.01; t += 3.8) { const s = c + t, y = r.yaw(s), rx = Math.cos(y) * st.side, rz = -Math.sin(y) * st.side; r.point(s, P); const at = l => [P.x + rx*l, P.z + rz*l]; rows.push([at(1.36), at(1.62), at(Math.min(1.98, 1.36 + st.w)), at(1.36 + st.w), Math.abs(t) > 17 ? .01 : H]); if (Math.abs(t) < 4 && Math.abs(Math.abs(t) - 0) < .1 || (Math.abs(Math.abs(t) - 11.4) < .1 && st.w > 2.2)) { const q = at(st.isle ? 1.36 + st.w - .1 : 1.36 + st.w - 1.05); if (!st.guest && st.w > (st.isle ? 1.1 : 1.9)) st.shelters.push([q[0], q[1], st.side > 0 ? y : y + Math.PI]); } if (Math.abs(t + 15.2) < .1) st.totem = [...at(1.36 + st.w - .75), st.side > 0 ? y : y + Math.PI]; }
    for (let i = 1; i < rows.length; i++) { const [A, B] = [rows[i-1], rows[i]], v = (q, y) => [q[0], y, q[1]], up = [0, 1, 0]; for (const [k, col] of [[0, SIDE], [1, TACT], [2, TOP]]) b.quad(v(A[k], A[4]), v(B[k], B[4]), v(B[k+1], B[4]), v(A[k+1], A[4]), up, col); const n = [A[0][0]-A[3][0], 0, A[0][1]-A[3][1]], L = Math.hypot(n[0], n[2]) || 1; n[0] /= L; n[2] /= L; b.quad(v(A[0], 0), v(B[0], 0), v(B[0], B[4]), v(A[0], A[4]), n, SIDE); b.quad(v(A[3], 0), v(B[3], 0), v(B[3], B[4]), v(A[3], A[4]), [-n[0], 0, -n[2]], SIDE); } }
  const o = new THREE.Mesh(b.geometry(), mat); o.frustumCulled = false; o.receiveShadow = true; ctx.scene.add(o); return o;
}

// Wires are drawn as thin lines in 600 m cells, shown only near the viewer (from far away they are invisible anyway).
// What happens to them when poles break is in lib/wires-fall.js.
export class Wires {
  constructor(ctx, d, mat) {
    const lm = new THREE.LineBasicMaterial({ color: '#14161a', transparent: true, opacity: .8 }); this.up = (x, z) => ctx.geo.roadFloor?.(x, z) || 0;
    lm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <project_vertex>', '#include <project_vertex>\nvD = -mvPosition.z;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <opaque_fragment>', 'diffuseColor.a *= clamp(1.15 - vD / 260., 0., 1.);\n#include <opaque_fragment>'); };   // one-pixel lines would look ever thicker with distance
    // every line must end on something: where nothing carries on and no support holds the end, a terminal pole is added
    const lines = d.wires.map(([tram, ...a]) => ({ tram, p: dense(a) })), P = [...d.poles, ...terminals(lines, d.poles)], supports = []; this.hung = new Map();          // hung: which supports hang from the pole standing at a spot
    for (let i = 0; i < P.length; i += 6) { supports.push({ i, x: P[i+1]/10, z: P[i+2]/10, tram: P[i+5] }); if (P[i] !== 1) { const k = P[i+3] + ',' + P[i+4]; (this.hung.get(k) || this.hung.set(k, []).get(k)).push(i); } }
    const wm = vehicleMaterial(ctx); wm.defines = { DRAPE: 1 };   // wires and stays are sloping bars: both ends must follow their own ground
    this.net = new WireNet(ctx, wm, WIRE); this.list = this.net.build(lines, supports, lm);
    this.ctx = ctx; this.broken = new Map(); this.fallers = new Fallers(ctx); this.slots = new Map(); this.arms = new Map();
    this.poles = P; this.pole = new Pool(ctx.scene, linePole(), mat, 360); this.arm = new Pool(ctx.scene, bar(), wm, 1400); this.knob = new Pool(ctx.scene, insulator(), wm, 700); this.x = 1e9; this.z = 0; this.faces = new Map(); this.wait = 0; this.pole.m.receiveShadow = true;
    for (let i = 0; i < this.poles.length; i += 6) if (this.poles[i] === 0) {
      const x = this.poles[i+3]/10, z = this.poles[i+4]/10, post = ctx.geo.addPost(x, z, .16), item = { need: 5600, x, z, y: 0, idx: i, tilt: 0, to: 1.5, w: 0, fx: 1, fz: 0, dead: false, down: false, post };
      post.wireHit = item; ctx.bus?.on('crash', e => { if (e.post === post) this.hit(item, e); });
    }
  }
  hit(item, e) {
    if (item.dead) return; const dx = -(e.nx || 0), dz = -(e.nz || 0), l = Math.hypot(dx, dz) || 1; item.dead = true;
    item.post.r = -99; item.post.off = true; this.broken.set(item.idx, item);
    // the bracket that carries the wire goes down with its pole; a long span wire simply snaps
    const d = this.poles, i = item.idx, node = this.net.support.get(i), ax = (node ? node.x : d[i+1]/10) - item.x, az = (node ? node.z : d[i+2]/10) - item.z, L = Math.hypot(ax, az), h = WIRE[d[i+5]], k = this.up(d[i+1]/10, d[i+2]/10), parts = [part(-.1, 0, -.1, .1, 7.4, .1), part(-.18, 0, -.18, .18, .35, .18)];
    if (L < 4.5) { const bx = ax + ax*.36/(L || 1), bz = az + az*.36/(L || 1), B = Math.hypot(bx, bz); item.arm = [bx, h + .45, bz]; parts.push(part(bx/2 - B/2, h + .41, bz/2 - .03, bx/2 + B/2, h + .49, bz/2 + .03, Math.atan2(-bz, bx))); }
    item.h = h; item.rigid = !!item.arm; const c = this.ctx;
    item.rec = this.fallers.drop({ x: item.x, z: item.z, yaw: 0, lift: k }, parts, 320, e, () => this.draw(item), () => c.audio?.play?.('crash', .5, { x: item.x, z: item.z }));
    // every wire that hung from this pole lets go; the ones it shared with other lines fall too
    this.net.release((this.hung.get(d[i+3] + ',' + d[i+4]) || [i]).map(j => ({ i: j, rec: item.rec, h: WIRE[d[j+5]], rigid: j === i && item.rigid, px: item.x, pz: item.z })));
    this.rebuild();
    c.fx?.sparks?.(item.x, .5, item.z, dx / l, dz / l, 10, 4); c.audio?.play?.('snap', .85, { x: item.x, z: item.z }); c.bus.emit('propbreak', { x: item.x, z: item.z, type: 'pole', speed: e.speed });
  }
  draw(q) {                                  // a fallen pole and its bracket, in whatever slots they have now
    const m = q.rec.m, sl = this.slots.get(q.idx); if (sl !== undefined) { this.pole.a.set(m, sl*16); const u = this.pole.m.instanceMatrix; u.clearUpdateRanges(); u.needsUpdate = true; }
    const s = this.arms.get(q.idx); if (s === undefined || !q.arm) return; const A = this.arm, n = A.n, b = q.arm;
    const at = (v, o) => m[o]*v[0] + m[4+o]*v[1] + m[8+o]*v[2] + m[12+o], up = (x, y, z) => this.net.onPole(m, x, y, z);
    for (let j = 0; j < 2; j++) { if (s[j] < 0) continue; A.n = s[j]; const y = j ? q.h + 1.42 : q.h + .45; const x0 = m[4]*y + m[12], z0 = m[6]*y + m[14], x1 = at(b, 0), z1 = at(b, 2); A.span(x0, up(x0, m[5]*y + m[13], z0), z0, x1, up(x1, at(b, 1), z1), z1, j ? .02 : .07); }
    A.n = n; A.m.instanceMatrix.clearUpdateRanges(); A.m.instanceMatrix.needsUpdate = true;
  }
  tick(dt) { this.fallers.step(Math.min(dt, .05)); this.net.tick(dt); }
  // Closest point of any trolleybus line within r metres, running roughly along (dx, dz): { x, z, dx, dz, d } or null
  closest(x, z, r, dx, dz, o) {
    let best = r; const G = this.net.grid; for (let i = Math.floor((x-r)/40); i <= Math.floor((x+r)/40); i++) for (let j = Math.floor((z-r)/40); j <= Math.floor((z+r)/40); j++) { const l = G.get(i*8192+j); if (l) for (let k = 0; k < l.length; k++) { const e = l[k]; if (e.a.tram || e.link || e.state === 2) continue; const a = e.a, X = e.b.x-a.x, Z = e.b.z-a.z, L = Math.hypot(X, Z) || 1, t = ((x-a.x)*X + (z-a.z)*Z) / (L*L), u = t < 0 ? 0 : t > 1 ? 1 : t, px = a.x+X*u, pz = a.z+Z*u, d = Math.hypot(x-px, z-pz), c = (X*dx + Z*dz) / L; if (d >= best || Math.abs(c) < .3) continue; best = d; o.x = px; o.z = pz; o.dx = X/L*Math.sign(c); o.dz = Z/L*Math.sign(c); o.d = d; } }
    return best < r ? o : null;
  }
  update(x, z, high) {                       // called often, works only after the viewer has moved
    this.net.show(high); if (Math.hypot(x - this.x, z - this.z) < 40 && !(this.unsure && ++this.wait > 8)) return; this.wait = 0; this.x = x; this.z = z; this.high = high; this.rebuild();
  }
  // How far behind its anchor point (towards -u) the face of the building really is. Facades load with their tiles: until
  // then the wire goes a little way in, and update() looks again.
  facade(i, x, z, ux, uz) {
    let t = this.faces.get(i); if (t !== undefined) return t; t = 1e9;
    for (const q of this.ctx.geo.fronts.near(x, z, 2)) { const ex = q.b[0]-q.a[0], ez = q.b[1]-q.a[1], den = -ux*ez + uz*ex; if (!den) continue; const s = ((q.a[0]-x)*ez - (q.a[1]-z)*ex) / den, v = ((q.a[0]-x)*-uz - (q.a[1]-z)*-ux) / den; if (v >= 0 && v <= 1 && s > -.8 && s < 2 && Math.abs(s) < Math.abs(t)) t = s; }
    if (t > 1e8) { this.unsure = true; return .2; } this.faces.set(i, t); return t;
  }
  rebuild() {
    this.unsure = false;
    const x = this.x, z = this.z, high = this.high; for (const [a, b, o] of this.list) o.visible = !high && Math.abs(a - x) < 620 && Math.abs(b - z) < 620;
    const d = this.poles; this.pole.begin(); this.arm.begin(); this.knob.begin(); this.slots.clear(); this.arms.clear(); const down = [];
    if (!high) for (let R = 180, r0 = 0; r0 < 420; r0 = R, R += 120) for (let i = 0; i < d.length; i += 6) { const px = d[i+3]/10, pz = d[i+4]/10, D = Math.max(Math.abs(px - x), Math.abs(pz - z)); if (D >= R || D < r0) continue;
      const n = this.net.support.get(i), ax = n ? n.x : d[i+1]/10, az = n ? n.z : d[i+2]/10, h = WIRE[d[i+5]], k = this.up(ax, az);
      if (d[i] !== 1) { if (d[i] === 0) { const b = this.broken.get(i), sl = this.pole.put(px, k, pz, 0); if (sl >= 0) this.slots.set(i, sl); if (b) down.push(b); } }
      if (this.net.gone.has(i)) { if (d[i] === 0 && this.broken.get(i)?.rigid) this.arms.set(i, [this.arm.span(px, h, pz, px, h, pz + .01, 0), this.arm.span(px, h, pz, px, h, pz + .01, 0)]); continue; }   // long span wires are on their way down (lib/wires-fall.js)
      const L = Math.hypot(ax - px, az - pz) || 1, ux = (ax - px)/L, uz = (az - pz)/L, tram = d[i+5], wall = d[i] === 1, short = L < 4.5;
      // where the arm or wire starts: on the pole axis, or on the face of the building
      let bx = px, bz = pz; if (wall) { const t = this.facade(i, px, pz, ux, uz); bx = px - ux*(t + .03); bz = pz - uz*(t + .03); this.knob.span(px - ux*(t - .03), h + .34 + k, pz - uz*(t - .03), px - ux*(t - .03), h + 1.62 + k, pz - uz*(t - .03) + .002, .13); }   // the plate both are bolted to
      const over = tram ? .12 : SIDE + .06, ex = ax + ux*over, ez = az + uz*over, y = h + .45 + k, th = short && !wall ? .075 : .032;
      const s = this.arm.span(bx, y + (wall ? .05 : 0), bz, ex, y, ez, th);
      // a stay from higher up holds the far end: nothing just sticks out into the air
      const s2 = this.arm.span(bx, h + (wall ? 1.5 : 1.42) + k, bz, ex - ux*.1, y + .01, ez - uz*.1, .02);
      if (d[i] === 0) this.arms.set(i, [s, s2]);
      if (D < 260) {
        // drop from the arm to a clamp that grips both wires
        this.arm.span(ax, h + k + .02, az, ax, y, az + .002, .03); this.knob.span(ax, h + k + .2, az, ax, h + k + .34, az + .002, .085);
        if (!tram) { const nx = n ? n.nx : -uz, nz = n ? n.nz : ux, w = SIDE + .035; this.arm.span(ax - nx*w, h + k + .025, az - nz*w, ax + nx*w, h + k + .025, az + nz*w, .045); } else this.arm.span(ax - ux*.06, h + k + .02, az - uz*.06, ax + ux*.06, h + k + .02, az + uz*.06, .06);
        if (!wall) this.knob.span(px + ux*.09, y, pz + uz*.09, px + ux*.3, y, pz + uz*.3, .11);
      }
    }
    for (const q of down) this.draw(q);
    this.pole.end(); this.arm.end(); this.knob.end();
  }
}

const insulator = () => { const g = bar(), c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, .32, .16, .09); return g; };   // brown ceramic
// one extra support (in the form of d.poles) for every end of a line that neither another line nor a support holds
function terminals(lines, P) {
  const out = [], off = (x, z, a, b) => { const X = b[0]-a[0], Z = b[1]-a[1], u = Math.max(0, Math.min(1, ((x-a[0])*X + (z-a[1])*Z) / (X*X + Z*Z || 1))); return Math.hypot(x-a[0]-X*u, z-a[1]-Z*u); };
  for (const l of lines) for (const [q, next] of [[l.p[0], l.p[1]], [l.p[l.p.length-1], l.p[l.p.length-2]]]) {
    let held = false; for (let i = 0; i < P.length && !held; i += 6) held = P[i+5] === l.tram && Math.hypot(P[i+1]/10 - q[0], P[i+2]/10 - q[1]) < 3;
    for (const o of lines) if (!held && o !== l && o.tram === l.tram) for (let k = 1; k < o.p.length && !held; k++) held = off(q[0], q[1], o.p[k-1], o.p[k]) < 6.5;
    if (held) continue; const L = Math.hypot(q[0]-next[0], q[1]-next[1]) || 1, rx = -(q[1]-next[1])/L, rz = (q[0]-next[0])/L;
    out.push(0, Math.round(q[0]*10), Math.round(q[1]*10), Math.round((q[0] + rx*2.6)*10), Math.round((q[1] + rz*2.6)*10), l.tram);
  }
  return out;
}

// The shapes of what stands at a stop, for the physics (the same measures as in transit-models.js)
// the columns are steel, the canopy is light: otherwise a shelter is top-heavy and always lands on its roof
const posts = (list, x, z, y0, y1, r) => { for (const a of x) for (const c of z) list.push(part(a - r, y0, c - r, a + r, y1, c + r, 0, 12)); return list; };
const SHAPES = {
  pole: [part(.08, 0, -.04, .16, 2.95, .04), part(0, 0, -.12, .24, .12, .12), part(.12, 1.95, -.03, .66, 2.92, .03), part(.07, 1.05, -.03, .17, 1.6, .03)],
  totem: [part(-.06, .1, -.055, .66, 3.2, .055)],
  bus: posts([part(.35, 2.42, -2, 2, 2.54, 2, 0, .2), part(1.83, .3, -1.76, 1.87, 2.2, 1.76), part(.8, .3, 1.77, 1.8, 2.2, 1.83), part(1.35, .42, -1.3, 1.72, .48, .7)], [.75, 1.85], [-1.8, 1.8], 0, 2.42, .035),
  tram: posts([part(-.75, 2.75, -2.9, 1.05, 2.87, 2.9, 0, .2), part(.78, .4, -2.4, .82, 2.4, 2.4), part(.35, .54, -1.9, .72, .61, 1.5)], [.8], [-2.4, 0, 2.4], .14, 2.75, .05),
};
const MASS = { pole: 45, totem: 70, bus: 420, tram: 600 };

// Shelters, poles and readable signs of the stops
const LINE_COL = { Rossa: '#c8202a', Verde: '#2f8f46' };
export class Stops {
  constructor(ctx, net, mat, glass) {
    this.net = net; const sc = ctx.scene, [a, b] = busShelter(), [c, d] = tramShelter(); this.sh = new Pool(sc, a, mat, 220); this.shG = new Pool(sc, b, glass, 220, 2); this.ts = new Pool(sc, c, mat, 240); this.tsG = new Pool(sc, d, glass, 240, 2); this.po = new Pool(sc, busPole(), mat, 720); this.to = new Pool(sc, totem(), mat, 90);
    const [e, f] = squareShelter(); this.pz = new Pool(sc, e, mat, 16); this.pzG = new Pool(sc, f, glass, 16, 2);
    for (const p of [this.sh, this.ts, this.po, this.to, this.pz]) p.m.receiveShadow = true;
    this.ctx = ctx; this.fallers = new Fallers(ctx); this.items = [];
    const wall = (x, z, yaw, lx, h) => { const c = Math.cos(yaw), s = Math.sin(yaw), at = l => [x + c*lx + s*l, z - s*lx + c*l]; return ctx.geo.addWall(at(-h), at(h)); };
    const item = o => { o.dead = false; this.items.push(o); return o; };
    const corner = (it, x, z, r = .07) => { const post = ctx.geo.addPost(x, z, r); post.stopHit = it; (it.corners ||= []).push(post); return post; };
    ctx.bus?.on('crash', e => {
      const it = e.post?.stopHit || e.wall?.stopShelter; if (!it || it.dead) return;
      if (e.post?.stopHit || (e.speed || 0) * (e.mass || 1200) > it.need) this.hit(it, e);
      else if ((e.speed || 0) * (e.mass || 1200) > it.need * .35) this.shatter(it, e);      // the glass gives way before the structure
    });
    // a burgundy shelter of the station square at (x, z), its back towards its own +x; `stop` may be nobody's
    const square = (stop, x, z, yaw) => {
      const i = this.pz.put(x, 0, z, yaw), ig = this.pzG.put(x, 0, z, yaw), w = wall(x, z, yaw, 1.85, 1.8), it = item({ kind: 'shelter', stop, pool: this.pz, idx: i, poolG: this.pzG, idxG: ig, x, y: 0, z, yaw, need: 4200, wall: w });
      w.stopShelter = it; const c = Math.cos(yaw), n = Math.sin(yaw); for (const lx of [.75, 1.85]) for (const lz of [-1.8, 1.8]) corner(it, x + c*lx + n*lz, z - n*lx + c*lz); return it;
    };
    for (const [u, d, f] of LONG_SHELTERS) { const [x, z] = at(u, d), yaw = (f > 0 ? 0 : Math.PI) - Math.atan2(.1832, .983), c = Math.cos(yaw), n = Math.sin(yaw); square(null, x - c*1.3, z + n*1.3, yaw); }
    for (const s of net.stops) {
      if (s.tram) {
        for (const [x, z, y] of s.shelters) {
          const i = this.ts.put(x, 0, z, y), ig = this.tsG.put(x, 0, z, y), w = wall(x, z, y, .8, 2.4), it = item({ kind: 'shelter', stop: s, pool: this.ts, idx: i, poolG: this.tsG, idxG: ig, x, y: 0, z, yaw: y, need: 4200, wall: w });
          w.stopShelter = it; const c = Math.cos(y), n = Math.sin(y); for (const lz of [-2.4, 0, 2.4]) corner(it, x + c*.8 + n*lz, z - n*.8 + c*lz);
        }
        if (s.totem) { const [x, z, y] = s.totem, idx = this.to.put(x, .06, z, y), it = item({ kind: 'totem', stop: s, pool: this.to, idx, x, y: .06, z, yaw: y, need: 4200 }); const post = ctx.geo.addPost(x, z, .2); post.stopHit = it; it.post = post; }
        continue;
      }
      s.built = s.room && (s.shelter || s.calls.length > 2); const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
      if (s.built && inSquare(s.x, s.z)) s.shelterItem = square(s, s.x, s.z, s.yaw);
      else if (s.built) {
        const i = this.sh.put(s.x, 0, s.z, s.yaw), ig = this.shG.put(s.x, 0, s.z, s.yaw), w = wall(s.x, s.z, s.yaw, 1.85, 1.8), it = item({ kind: 'shelter', stop: s, pool: this.sh, idx: i, poolG: this.shG, idxG: ig, x: s.x, y: 0, z: s.z, yaw: s.yaw, need: 4200, wall: w });
        w.stopShelter = it; s.shelterItem = it; const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw); for (const lx of [.75, 1.85]) for (const lz of [-1.8, 1.8]) corner(it, s.x + cs*lx + sn*lz, s.z - sn*lx + cs*lz);
      }
      s.px = s.x + c*.15 - n*2.9; s.pz = s.z - n*.15 - c*2.9; const idx = this.po.put(s.px, 0, s.pz, s.yaw);
      const it = item({ kind: 'pole', stop: s, pool: this.po, idx, x: s.px, y: 0, z: s.pz, yaw: s.yaw, need: 3000 });   // the pole stands at the front door
      const post = ctx.geo.addPost(s.px + c*.12, s.pz - n*.12, .06); post.stopHit = it; it.post = post; s.poleItem = it;
    }
    for (const p of [this.sh, this.shG, this.ts, this.tsG, this.po, this.to, this.pz, this.pzG]) { p.end(); p.m.computeBoundingSphere?.(); }
    // one small canvas per nearby sign, painted when the stop comes near
    this.faces = Array.from({ length: ctx.touch ? 6 : 14 }, () => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 448; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0 }), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([.5,-.5,-.5, -.5,-.5,-.5, -.5,.5,-.5, .5,.5,-.5, -.5,-.5,.5, .5,-.5,.5, .5,.5,.5, -.5,.5,.5], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0,0,-1,0,0,-1,0,0,-1,0,0,-1,0,0,1,0,0,1,0,0,1,0,0,1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1], 2)); g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
      const o = new THREE.Mesh(g, m); o.visible = false; sc.add(o); return { o, t, m, g: cv.getContext('2d'), s: null }; });
  }
  // the panes of a shelter go to dice and the frame stands; they come back far behind one's back
  shatter(item, e) {
    const p = item.poolG, i = item.idxG; if (!p || i < 0 || item.bare) return;
    item.bare = p.a.slice(i * 16, i * 16 + 16);
    const put = (q, m) => { q.poolG.a.set(m, q.idxG * 16); const u = q.poolG.m.instanceMatrix; u.clearUpdateRanges(); u.needsUpdate = true; };
    put(item, new Float32Array(16));
    if (!this.bare) { this.bare = []; (this.ctx.menders ||= []).push(far => { for (let k = this.bare.length - 1; k >= 0; k--) { const q = this.bare[k]; if (!q.dead && far(q.x, q.z)) { put(q, q.bare); q.bare = null; this.bare.splice(k, 1); } } }); }
    this.bare.push(item);
    this.ctx.panes?.burst(item.x, 1.3, item.z, Math.cos(item.yaw), -Math.sin(item.yaw), item.pool === this.ts ? 4.8 : 3.5, 1.6);
  }
  hit(item, e) {
    if (item.dead) return; item.dead = true; const dx = -(e.nx || 0), dz = -(e.nz || 0), l = Math.hypot(dx, dz) || 1;
    if (item.post) { item.post.r = -99; item.post.off = true; } if (item.wall) item.wall.off = true; if (item.corners) for (const p of item.corners) { p.r = -99; p.off = true; }
    const s = item.stop; if (s) { if (item.kind === 'pole') s.poDead = true; else if (item.kind === 'totem') s.toDead = true; const f = s.face; if (f && item.kind !== 'shelter') { f.s = null; f.o.visible = false; s.face = null; } }
    const c = this.ctx, shape = item.kind !== 'shelter' ? item.kind : item.pool === this.ts ? 'tram' : 'bus';
    item.rec = this.fallers.drop(item, SHAPES[shape], MASS[shape], e, r => this.draw(item, r), () => c.audio?.play?.('crash', .5, { x: item.x, z: item.z }));
    c.fx?.sparks?.(item.x, item.kind === 'shelter' ? 1.1 : .6, item.z, dx / l, dz / l, 10, 4); c.audio?.play?.('snap', .85, { x: item.x, z: item.z }); c.bus.emit('propbreak', { x: item.x, z: item.z, type: item.kind === 'totem' ? 'totem' : 'stop', speed: e.speed });
  }
  draw(q, r) {
    for (let g = 0; g < 2; g++) { const p = g ? q.poolG : q.pool, i = g ? q.idxG : q.idx; if (!p || i < 0) continue; p.a.set(r.m, i*16); const u = p.m.instanceMatrix; u.clearUpdateRanges(); u.needsUpdate = true; }
  }
  tick(dt) { this.fallers.step(Math.min(dt, .05)); }
  paint(f, s, list) {
    const g = f.g, W = 256, H = 448; g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, W, H); g.fillStyle = s.tram ? '#2f8f46' : '#b8181c'; g.fillRect(0, 0, W, 86); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = '700 19px Helvetica,Arial,sans-serif'; g.fillText(s.tram ? 'TRAM · FERMATA' : 'BUS · FERMATA', 14, 20);
    const words = s.name.split(' '), rows = ['']; g.font = '700 24px Helvetica,Arial,sans-serif'; for (const w of words) { if (g.measureText(rows[rows.length-1] + w).width > W - 28) rows.push(''); rows[rows.length-1] += w + ' '; } rows.slice(0, 2).forEach((r, i) => g.fillText(r.trim(), 14, 43 + i * 26, W - 24));
    g.fillStyle = '#3a2c22'; g.font = '600 16px Helvetica,Arial,sans-serif'; g.fillText('PROSSIMI PASSAGGI', 14, 98);
    g.strokeStyle = '#d6c8b2'; g.lineWidth = 2; g.beginPath(); g.moveTo(12, 112); g.lineTo(W - 12, 112); g.stroke();
    const lines = list && list.length ? list : (s.calls || []).map(({ r }) => ({ r, eta: null }));
    let y = 128; const seen = new Set();
    for (const item of lines) { const r = item.r; if (y > H - 20) break; const key = r.line.ref + r.to + (item.eta ?? ''); if (seen.has(key)) continue; seen.add(key);
      const col = LINE_COL[r.line.ref] || '#262a30'; g.fillStyle = col; g.fillRect(10, y - 15, 54, 30); g.fillStyle = '#fff'; g.font = '700 22px Helvetica,Arial,sans-serif'; g.textAlign = 'center'; g.fillText(r.line.ref[0] === 'R' || r.line.ref[0] === 'V' ? r.line.ref[0] : r.line.ref, 37, y + 1);
      g.textAlign = 'left'; g.fillStyle = '#262a30'; g.font = '500 17px Helvetica,Arial,sans-serif'; let dest = r.to; while (g.measureText(dest).width > 118 && dest.length > 6) dest = dest.slice(0, -2); g.fillText(dest, 72, y + 1);
      if (item.eta != null) { g.textAlign = 'right'; g.fillStyle = item.eta < 45 ? '#a8432a' : '#262a30'; g.font = '700 18px Helvetica,Arial,sans-serif'; g.fillText(item.eta < 45 ? 'ora' : Math.ceil(item.eta / 60) + ' min', W - 12, item.late > 90 ? y - 6 : y + 1); if (item.late > 90) { g.fillStyle = '#a8432a'; g.font = '600 12px Helvetica,Arial,sans-serif'; g.fillText('in ritardo', W - 12, y + 10); } g.textAlign = 'left'; }
      y += 40; }
    if (y <= 128) { g.fillStyle = '#7a6a5b'; g.font = '500 17px Helvetica,Arial,sans-serif'; g.fillText('Nessun passaggio imminente', 14, 150); }
    f.t.needsUpdate = true; f.s = s;
  }
  update(x, z, high, night, dt = .12) {     // at most one static sign is repainted per call; arrival boards refresh once a second
    let free = null; for (const f of this.faces) { f.m.emissiveIntensity = night * .72; if (f.s && (high || f.s.poDead || f.s.toDead || Math.hypot(f.s.x - x, f.s.z - z) > 85)) { f.s.face = null; f.s = null; f.o.visible = false; } if (!f.s) free = f; }
    this.t = (this.t || 0) + dt; const refresh = this.t > 1; if (refresh) this.t = 0;
    if (!high && refresh) for (const f of this.faces) if (f.s && Math.hypot(f.s.x - x, f.s.z - z) < 48) { const list = this.arrivals ? this.arrivals(f.s).slice(0, 6).map(([eta, r, late]) => ({ eta, r, late })) : []; this.paint(f, f.s, list); }
    if (high || !free) return; let best = null, bd = 75; for (const s of this.net.stops) { if (s.face || s.poDead || s.toDead) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } } if (!best) return;
    const list = this.arrivals ? this.arrivals(best).slice(0, 6).map(([eta, r, late]) => ({ eta, r, late })) : []; this.paint(free, best, list); best.face = free; const o = free.o; if (best.tram) { if (!best.totem) return; const [a, b, y] = best.totem, c = Math.cos(y), n = Math.sin(y); o.position.set(a + c*.3, 2.2, b - n*.3); o.rotation.y = y; o.scale.set(.74, 1.3*1.6, .12); } else { const c = Math.cos(best.yaw), n = Math.sin(best.yaw); o.position.set(best.px + c*.39, 2.48, best.pz - n*.39); o.rotation.y = best.yaw; o.scale.set(.66, 1.16, .08); } o.visible = true;
  }
}
