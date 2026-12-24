// Everything thin that stands on the yard can be knocked down, like the lamps and signs of the streets: a vehicle with
// enough momentum snaps it (lib/driving.js, lib/vehicle-hit.js read post.snap.need), it falls as a rigid body
// (lib/fallers.js) and stays on the ground, where it can be driven into again (lib/lying.js). To cost one draw call
// for all of them, their triangles share three meshes and each thing owns a range of vertices, moved when it falls.
import * as THREE from 'three';
import { Kit } from './places-kit.js';
import { Fallers, part } from './fallers.js';

export { part };
export class Breakables {
  constructor(ctx) { this.ctx = ctx; this.K = new Kit(false); this.L = new Kit(false); this.items = []; this.meshes = {}; this.fallers = new Fallers(ctx, 32); this.signs = null; }
  // spec: x, z (where it stands), need (kg m/s that snaps it), mass, posts [[x, z, r]] that stop people and vehicles,
  // parts (boxes about (x, z) for the physics, one of them touching the ground); draw(K, L) builds it in world coordinates
  item(spec, draw) {
    const o = { ...spec, down: false, ranges: [], extra: [], links: [], rec: null }, K = this.K, L = this.L, k = K.pos.length, l = L.pos.length;
    draw(K.world(), L.world()); K.world(); L.world();
    if (K.pos.length > k) o.ranges.push(['K', k/3, K.pos.length/3]); if (L.pos.length > l) o.ranges.push(['L', l/3, L.pos.length/3]);
    o.solid = o.posts.map(([x, z, r]) => { const p = this.ctx.geo.addPost(x, z, r); p.snap = o; return p; });
    this.items.push(o); return o;
  }
  // a painted panel belonging to o: paint() pushes its quad into the bucket of signs
  sign(o, bucket, paint) { this.signs = bucket; const a = bucket.pos.length/3; paint(); o.ranges.push(['S', a, bucket.pos.length/3]); }
  // something strung between two of them (a chain): it drops to the ground when either end goes
  link(a, b, draw) { const K = this.K, k = K.pos.length/3; draw(K.world()); K.world(); const r = [k, K.pos.length/3]; a.links.push(r); b.links.push(r); }
  finish(meshes) {
    this.meshes = meshes;
    for (const m of Object.values(meshes)) { m.frustumCulled = false; const g = m.geometry; m.userData.base = { p: g.attributes.position.array.slice(), n: g.attributes.normal.array.slice() }; }
    this.ctx.bus.on('crash', e => { const o = e.post?.snap; if (o?.solid && !o.down) this.fall(o, e); });      // other layers hang their own things on post.snap
  }
  fall(o, e) {
    const c = this.ctx; o.down = true; for (const p of o.solid) { p.r = -99; p.off = true; }
    o.rec = this.fallers.drop({ x: o.x, z: o.z, yaw: 0 }, o.parts, o.mass, e, rec => this.draw(o, rec.m), () => c.audio?.play?.('crash', .45, o));
    for (const [a, b] of o.links) { const m = this.meshes.K, at = m.geometry.attributes.position; for (let i = a; i < b; i++) at.array[i*3+1] = .03 + (i % 3)*.008; at.needsUpdate = true; }
    c.fx?.sparks?.(o.x, .4, o.z, -(e.nx || 0), -(e.nz || 0), 10, 4); c.audio?.play?.('snap', .85, o); c.shadowsDirty = true;
    c.bus.emit('propbreak', { x: o.x, z: o.z, type: 'sign', speed: e.speed }); o.onFall?.();
  }
  draw(o, M) {
    for (const [key, a, b] of o.ranges) {
      const m = this.meshes[key], g = m.geometry, P = g.attributes.position, N = g.attributes.normal, base = m.userData.base;
      for (let i = a*3; i < b*3; i += 3) {
        const x = base.p[i] - o.x, y = base.p[i+1], z = base.p[i+2] - o.z, u = base.n[i], v = base.n[i+1], w = base.n[i+2];
        P.array[i] = M[0]*x + M[4]*y + M[8]*z + M[12]; P.array[i+1] = M[1]*x + M[5]*y + M[9]*z + M[13]; P.array[i+2] = M[2]*x + M[6]*y + M[10]*z + M[14];
        N.array[i] = M[0]*u + M[4]*v + M[8]*w; N.array[i+1] = M[1]*u + M[5]*v + M[9]*w; N.array[i+2] = M[2]*u + M[6]*v + M[10]*w;
      }
      P.needsUpdate = N.needsUpdate = true;
    }
    for (const q of o.extra) { q.matrix.fromArray(M).multiply(T.makeTranslation(-o.x, 0, -o.z)); q.matrixWorldNeedsUpdate = true; }
  }
  update(dt) { this.fallers.step(Math.min(dt, .05)); }
}
const T = new THREE.Matrix4();
