import * as THREE from 'three';
import { Fallers, part } from './fallers.js';
// Traffic lights: the clock of every junction, the poles, and the answers other layers ask for.
const GREEN = 0, AMBER = 1, RED = 2, NAMES = ['green', 'amber', 'red'];
const G0 = 27, G1 = 17, AM = 3.2, CLEAR = 2.3, WALK = 13;                 // seconds
const TWO = G0 + G1 + 2 * (AM + CLEAR), ONE = G0 + 6 + AM + CLEAR + WALK;

export class Signals {
  constructor(ctx, graph) {
    this.ctx = ctx; this.graph = graph; this.t = 100; this.near = []; this.px = 1e9; this.pz = 0; this.ver = -1; this.walks = [];
    const mat = lampMaterial(ctx.uniforms), CAP = 260; this.lampMat = mat;
    const mk = (g, cap) => { const m = new THREE.InstancedMesh(g, mat, cap); m.st = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute('iS', m.st); m.frustumCulled = false; m.count = 0; m.cap = cap; ctx.scene.add(m); return m; };
    this.pole = mk(poleGeometry(false), CAP); this.arm = mk(poleGeometry(true), 120); this.ped = mk(walkGeometry(), 300);
    this.at = new THREE.Matrix4(); this.t1 = new THREE.Matrix4(); this.last = -1;
    this.moving = []; this.used = []; this.fallers = new Fallers(ctx); ctx.bus?.on('crash', e => { if (e.post?.pole) this.hit(e.post.pole, e); });
    ctx.signals = this;                      // state(x, z, yaw) and canWalk(x, z), see CONTRACT.md
  }
  // phase of one group (0 = main road, 1 = side road) of a junction; `left` is then the time until it changes
  phase(c, g) {
    if (c.n < 2) { const t = (this.t + c.seed) % ONE; if (t < G0 + 6) { this.left = G0 + 6 - t; return GREEN; } if (t < G0 + 6 + AM) { this.left = G0 + 6 + AM - t; return AMBER; } this.left = ONE - t; return RED; }
    let t = (this.t + c.seed) % TWO; if (g) t = (t - G0 - AM - CLEAR + TWO) % TWO; const G = g ? G1 : G0;
    if (t < G) { this.left = G - t; return GREEN; } if (t < G + AM) { this.left = G + AM - t; return AMBER; } this.left = TWO - t; return RED;
  }
  state(x, z, yaw) {
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw); let best = null, bd = 48;
    for (const s of this.near) { if (s.pole?.dead) continue; const ax = s.x - x, az = s.z - z, along = ax * dx + az * dz; if (along < -2 || along > bd || s.dx * dx + s.dz * dz < .75 || Math.abs(ax * dz - az * dx) > 9) continue; bd = along; best = s; }
    return best ? NAMES[this.phase(best.c, best.g)] : null;
  }
  // May a pedestrian start crossing here? Only while the cars of the crossed road wait, with time left to reach the far side.
  canWalk(x, z, need = 5) { let best = null, bd = 400; for (const w of this.walks) { const d = (w.x-x)**2 + (w.z-z)**2; if (d < bd) { bd = d; best = w; } } if (!best || best.dead) return true; return this.phase(best.c, best.g) === RED && this.left > need; }
  // ---- the poles are solid. A knock bends them, a real crash snaps them at the foot: they topple, go dark, and that approach has no light any more
  stand(own, x, z, yaw, need) { if (own) return own; const p = { x, z, yaw, need, m: null, i: 0, tilt: 0, w: 0, to: 0, dir: 0, dx: 0, dz: 0, dead: false }, post = p.post = { x, z, r: .1, pole: p, need }; this.ctx.geo.posts.add(x - .1, z - .1, x + .1, z + .1, post); return p; }
  hit(p, e) {
    const power = e.speed * e.mass, dx = -(e.nx || 0), dz = -(e.nz || 0), l = Math.hypot(dx, dz) || 1; if (p.dead) return; p.dir = Math.atan2(-dx / l, -dz / l);
    if (power < p.need) { p.to = Math.min(.3, Math.max(p.to, .02 + power / p.need * .16)); p.w = Math.max(p.w, 1.2); if (!this.moving.includes(p)) this.moving.push(p); }
    else { const i = this.moving.indexOf(p); if (i >= 0) this.moving.splice(i, 1); this.pose(p); p.dead = true; p.post.off = true; p.post.r = -99; p.walk && (p.walk.dead = true);
      if (p.sig) { const s = p.sig, L = s.e.sig; for (const q of s.e.lanes.values()) if (q.sig && q.sig.c === s.c && q.sig.g === s.g) q.sig = null; if (L.includes(s)) L.splice(L.indexOf(s), 1); (this.lost ||= []).push(s); }
      const c = this.ctx, kind = p.m === this.arm ? 2 : p.m === this.ped ? 1 : 0;                  // from the bent pose, if a lighter knock bent it first
      p.rec = this.fallers.drop({ matrix: this.at }, SHAPES[kind], [90, 45, 220][kind], e, () => this.place(p), r => { const x = r.m[12] + r.m[4] * 2.7, y = r.m[13] + r.m[5] * 2.7, z = r.m[14] + r.m[6] * 2.7; c.fx?.shards?.(x, Math.max(.2, y), z, dx / l, dz / l, 14, 0x9fb0a8); c.audio?.play?.('crash', .5, { x, z }); });
      c.fx?.sparks(p.x, .3, p.z, dx, dz, 12, 5); c.fx?.sparks(p.x, 2.6, p.z, dx, dz, 14, 3); c.audio?.play?.('snap', .9, p); c.bus.emit('propbreak', { x: p.x, z: p.z, type: 'lamp', speed: e.speed }); }
    // two lights sometimes stand in one spot (two approaches, or a walk light by a car light): they go together, none left lit
    if (p.dead) for (const o of this.used) if (o !== p && !o.dead && Math.hypot(o.x - p.x, o.z - p.z) < 1.2) this.hit(o, e);
    this.last = -1;
  }
  pose(p) { return this.at.makeRotationY(p.dir).multiply(this.t1.makeRotationX(-p.tilt)).multiply(this.t1.makeRotationY(p.yaw - p.dir)).setPosition(p.x, 0, p.z); }
  place(p) { if (!p.m) return; if (p.rec) this.at.fromArray(p.rec.m); else this.pose(p); p.m.setMatrixAt(p.i, this.at); p.m.instanceMatrix.needsUpdate = true; }
  bend(dt) { for (let i = this.moving.length - 1; i >= 0; i--) { const p = this.moving[i]; p.tilt += p.w * dt; if (p.tilt >= p.to) { p.tilt = p.to; p.w = 0; this.moving.splice(i, 1); } this.place(p); } }
  update(dt) {
    if (this.moving.length) this.bend(Math.min(dt, .05)); this.fallers.step(Math.min(dt, .05));
    this.t += dt; const f = this.ctx.focus;
    if (Math.hypot(f.x - this.px, f.z - this.pz) > 50 || this.ver !== this.graph.version) this.refill(f);
    const k = Math.floor(this.t * 5); if (k === this.last) return; this.last = k;        // lamps change at most five times a second
    this.pole.st.needsUpdate = this.pole.count > 0; this.arm.st.needsUpdate = this.arm.count > 0;
    const near = this.near; for (let i = 0; i < near.length; i++) { const s = near[i]; if (s.m) s.m.st.array[s.i] = s.pole?.dead ? 9 : this.phase(s.c, s.g); }
    // pedestrians: green while the crossed cars wait with time to spare, flashing amber in the last seconds, then red
    const walks = this.walks; for (let wi = 0; wi < walks.length; wi++) {
      const w = walks[wi]; if (w.i < 0) continue;
      const ph = this.phase(w.c, w.g), left = this.left; let st;
      if (ph !== RED) st = RED; else if (left > 8) st = GREEN; else if (left > 5) st = k % 4 < 2 ? AMBER : -5; else st = RED;
      for (let q = 0; q < 2; q++) this.ped.st.array[w.i + q] = w.poles?.[q]?.dead ? 9 : st;
    }
    this.ped.st.needsUpdate = this.ped.count > 0;
  }
  // Where the pole of a light stands: to the right of the lane, a step past the edge of the asphalt, on nobody's carriageway.
  // At a side street's mouth it steps back along its own approach; with no room on the right it takes the other side.
  spot(e, s) {
    if (s.at) return s.at;
    this.locate(e, s);
    const geo = this.ctx.geo, at = (off, back) => ({ x: s.x - s.dz * off - s.dx * (back - .4), z: s.z + s.dx * off - s.dz * (back - .4), sx: s.x, sz: s.z, dx: s.dx, dz: s.dz });
    for (const side of [1, -1]) for (let back = 0; back <= (side > 0 ? 9 : 6); back += .5) for (const more of [.55, .3, .12, 1, 1.6, 3, 4.5]) {
      const q = at(side * (e.w / 2 + more), back); if (!this.road(q.x, q.z) && geo.free(q.x, q.z, .12)) { q.left = side < 0; return s.at = q; }
    }
    let off = e.w / 2 + .55; while (off > 2.2 && !geo.free(s.x - s.dz * off, s.z + s.dx * off, .3)) off -= .3;      // walls on both sides: against the right-hand one
    return s.at = at(off, 0);
  }
  locate(e, s) { if (s.x === undefined) { const o = edgeAt(e, s.s, {}); s.x = o.x; s.z = o.z; s.dx = o.dx * s.d; s.dz = o.dz * s.d; } }
  // The two poles of a crossing, one on each side, as [x, z, yaw]
  walkSpots(p) {
    if (p.spots) return p.spots;
    if (p.nx === undefined) { let best = null, bd = 6; for (const e of this.graph.near(p.x, p.z, 5)) if (e.flags & 1) for (let i = 2; i < e.p.length; i += 2) { const dx = e.p[i]-e.p[i-2], dz = e.p[i+1]-e.p[i-1], l = dx*dx+dz*dz || 1, u = Math.max(0, Math.min(1, ((p.x-e.p[i-2])*dx+(p.z-e.p[i-1])*dz)/l)), d = Math.hypot(p.x-e.p[i-2]-u*dx, p.z-e.p[i-1]-u*dz); if (d < bd) { bd = d; best = [dx/Math.sqrt(l), dz/Math.sqrt(l), e.w]; } } p.nx = best ? -best[1] : 0; p.nz = best ? best[0] : 0; p.w = best ? best[2] : 0; }
    if (!p.w) return p.spots = [];
    return p.spots = [1, -1].map(q => {
      const yaw = Math.atan2(-p.nx * q, -p.nz * q);
      for (const along of [1.9, -1.9, 3, -3, 4.5, -4.5, 6]) for (const out of [.7, .35, 1.3, 2.2, 3.5, 5]) {
        const r = p.w / 2 + out, X = p.x + p.nx * q * r - p.nz * along, Z = p.z + p.nz * q * r + p.nx * along; if (!this.road(X, Z) && this.ctx.geo.free(X, Z, .12)) return [X, Z, yaw];
      }
      return null;
    });
  }
  road(x, z) { for (const e of this.graph.near(x, z, 12)) if (e.flags & 1 && !(e.flags & 8) && inside(e, x, z)) return true; return false; }
  refill(f) {
    this.px = f.x; this.pz = f.z; this.ver = this.graph.version; this.near.length = this.walks.length = 0; this.last = -1; for (const P of this.used) P.m = null; this.used.length = 0;    // instance slots are about to be handed out again
    const spots = [], wpos = [], R = 330, G = this.graph; let n = 0, a = 0, w = 0;
    const edges = G.near(f.x, f.z, R); for (const s of this.lost || []) s.pole.m = null; const all = []; for (const e of edges) for (const s of e.sig) all.push([e, s]); for (const s of this.lost || []) all.push([s.e, s]);
    for (const [e, s] of all) {
      if (e.flags & 8) continue; this.locate(e, s); s.m = null;
      if (Math.hypot(s.x - f.x, s.z - f.z) > R) continue; this.near.push(s);
      const at = this.spot(e, s), big = !at.left && e.w > 8.2 && (!e.lb || e.k > 7), m = big ? this.arm : this.pole, i = big ? a : n; if (i >= m.cap || spots.some(q => (q[0]-s.x)**2 + (q[1]-s.z)**2 < 64 && q[2]*s.dx + q[3]*s.dz > .7)) continue; spots.push([s.x, s.z, s.dx, s.dz]);
      big ? a++ : n++; const yaw = Math.atan2(-s.dx, -s.dz), P = s.pole = this.stand(s.pole, at.x, at.z, yaw, big ? 8200 : 4800); P.sig = s; P.m = m; P.i = i; this.used.push(P);
      this.place(P); s.m = m; s.i = i; }
    for (const p of G.pedX) { if (Math.hypot(p.x - f.x, p.z - f.z) > 240) continue; p.i = -1; this.walks.push(p); if (w + 2 > this.ped.cap) continue;
      if (p.nx === undefined) { let best = null, bd = 6; for (const e of G.near(p.x, p.z, 5)) if (e.flags & 1) for (let i = 2; i < e.p.length; i += 2) { const dx = e.p[i]-e.p[i-2], dz = e.p[i+1]-e.p[i-1], l = dx*dx+dz*dz || 1, u = Math.max(0, Math.min(1, ((p.x-e.p[i-2])*dx+(p.z-e.p[i-1])*dz)/l)), d = Math.hypot(p.x-e.p[i-2]-u*dx, p.z-e.p[i-1]-u*dz); if (d < bd) { bd = d; best = [dx/Math.sqrt(l), dz/Math.sqrt(l), e.w]; } } p.nx = best ? -best[1] : 0; p.nz = best ? best[0] : 0; p.w = best ? best[2] : 0; }
      if (!p.w) continue; p.i = w; this.walkSpots(p).forEach((q, k) => { if (!q) { this.ped.setMatrixAt(w++, this.at.makeScale(0, 0, 0)); return; } const X = q[0], Z = q[1]; if (wpos.some(o => (o[0]-X)**2 + (o[1]-Z)**2 < 9)) { this.ped.setMatrixAt(w++, this.at.makeScale(0, 0, 0)); return; } wpos.push([X, Z]); const P = (p.poles ||= [null, null])[k] = this.stand(p.poles[k], X, Z, q[2], 3600); P.walk = p; P.m = this.ped; P.i = w++; this.used.push(P); this.place(P); }); }
    this.pole.count = n; this.arm.count = a; this.ped.count = w; for (const m of [this.pole, this.arm, this.ped]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }
}
// is this spot in the carriageway of that street?
function inside(e, x, z) { const p = e.p, r = (e.w / 2 - .15) ** 2; for (let i = 2; i < p.length; i += 2) { const ax = p[i-2], az = p[i-1], dx = p[i] - ax, dz = p[i+1] - az, u = Math.max(0, Math.min(1, ((x-ax)*dx + (z-az)*dz) / (dx*dx + dz*dz || 1))); if ((x-ax-u*dx) ** 2 + (z-az-u*dz) ** 2 < r) return true; } return false; }
export function edgeAt(e, s, o) { const p = e.p; for (let i = 2; i < p.length; i += 2) { const dx = p[i]-p[i-2], dz = p[i+1]-p[i-1], l = Math.hypot(dx, dz) || 1; if (s <= l || i === p.length - 2) { const u = Math.min(s, l); o.x = p[i-2] + dx/l*u; o.z = p[i-1] + dz/l*u; o.dx = dx/l; o.dz = dz/l; return o; } s -= l; } return o; }

// what a snapped pole is made of for the physics (the same measures as the geometry below)
const POST = part(-.07, 0, -.07, .07, 3.3, .07), BASE = part(-.13, 0, -.13, .13, .25, .13), HEAD = part(-.22, 2.21, .02, .22, 3.29, .23);
const SHAPES = [[POST, BASE, HEAD], [part(-.055, 0, -.055, .055, 2.6, .055), part(-.18, 1.82, .01, .18, 2.74, .24)],
  [part(-.07, 0, -.07, .07, 5.6, .07), BASE, HEAD, part(-4.6, 5.45, -.05, 0, 5.55, .05), part(-4.32, 4.91, .02, -3.88, 5.99, .23)]];
// geometry helpers: aL 0 = metal, 1..3 = green, amber, red lens
function bag() { const P = [], N = [], L = [], C = []; return { add(g, col, lens = 0) { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(col); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { L.push(lens); C.push(c.r, c.g, c.b); } }, get() { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['aC', C, 3], ['aL', L, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); return g; } }; }
function head(b, x, y, z) {                  // faces +z, towards the arriving driver
  b.add(new THREE.BoxGeometry(.3, .92, .2).translate(x, y, z), '#1d211f'); b.add(new THREE.BoxGeometry(.44, 1.08, .02).translate(x, y, z - .02), '#101211');
  [[.29, 3], [0, 2], [-.29, 1]].forEach(([d, l]) => { b.add(new THREE.CircleGeometry(.105, 12).translate(x, y + d, z + .108), '#222', l); b.add(new THREE.BoxGeometry(.24, .02, .15).translate(x, y + d + .125, z + .17), '#15191a'); });
}
function poleGeometry(arm) {
  const b = bag(); b.add(new THREE.CylinderGeometry(.055, .075, arm ? 5.6 : 3.3, 8).translate(0, arm ? 2.8 : 1.65, 0), '#5d6461'); b.add(new THREE.CylinderGeometry(.12, .14, .25, 8).translate(0, .12, 0), '#4a504e'); head(b, 0, 2.75, .12);
  if (arm) { b.add(new THREE.CylinderGeometry(.04, .06, 4.6, 6).rotateZ(Math.PI / 2).translate(-2.3, 5.5, 0), '#5d6461'); head(b, -4.1, 5.45, .12); } return b.get();
}
function walkGeometry() { const b = bag(); b.add(new THREE.CylinderGeometry(.045, .055, 2.6, 7).translate(0, 1.3, 0), '#5d6461'); b.add(new THREE.BoxGeometry(.3, .86, .18).translate(0, 2.28, .1), '#1d211f'); b.add(new THREE.BoxGeometry(.36, .92, .02).translate(0, 2.28, .192), '#101211'); [[.25, 3], [0, 2], [-.25, 1]].forEach(([d, l]) => { b.add(new THREE.CircleGeometry(.095, 12).translate(0, 2.28 + d, .206), '#222', l); b.add(new THREE.BoxGeometry(.22, .02, .14).translate(0, 2.28 + d + .115, .27), '#15191a'); }); return b.get(); }
function lampMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = s => { s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; attribute float aL, iS; varying vec3 vC, vE;').replace('#include <begin_vertex>', `#include <begin_vertex>
vC = aC; vE = vec3(0.); if (aL > .5) { float on = step(abs(aL - 1. - iS), .4); vec3 c = aL < 1.5 ? vec3(.05, 1., .5) : aL < 2.5 ? vec3(1., .5, .03) : vec3(1., .06, .04); vC = c * .12; vE = c * on * 1.5; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC, vE;').replace('#include <color_fragment>', 'diffuseColor.rgb = vC;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vE;'); };
  return m;
}
