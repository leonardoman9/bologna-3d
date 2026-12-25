import * as THREE from 'three';
import { createPhysics } from './physics.js';
// Broken pieces that are solid: boards, legs, shards, lumps of plaster. Each one is a rigid body in the shared world (lib/physics.js),
// drawn as a scaled box, one instanced draw call per set. The set is capped (the oldest is reused), and a piece shrinks away after a while.
// Coordinates are flat (y = height above the local ground). Nothing is allocated while pieces move.
const FADE = 1.2;
export class Pieces {
  // max = [quality 0, 1, 2]
  constructor(ctx, max = [24, 40, 64]) {
    this.ctx = ctx; this.max = max; const n = max[2];
    const mesh = this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.layers.enableAll(); mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false; mesh.setColorAt(0, new THREE.Color()); ctx.scene.add(mesh);
    this.slots = Array.from({ length: n }, (_, i) => ({ i, on: false, body: null, x: 0, y: 0, z: 0, yaw: 0, sx: 1, sy: 1, sz: 1, age: 0, life: 0, fade: 1, box: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } }, last: new Float32Array(16) }));
    this.phys = createPhysics(ctx, (x, z) => !!ctx.geo.inBuilding(x, z), n); this.phys.onRest = b => { const s = b.o; this.write(b); s.body = null; if (Math.max(s.sx, s.sy, s.sz) < .16) ctx.physics?.forget(s); };    // crumbs need not stay solid once they lie still
    this.phys.onWake = b => { b.o.body = b; };
    this.opt = { restitution: .2, friction: .8 }; this.live = 0;
  }
  // a piece of size w×h×d centred on (x, y, z)
  add(x, y, z, yaw, w, h, d, mass, color, vx, vy, vz, mat = 'stone') {
    const cap = this.max[this.ctx.quality] ?? this.max[2]; let s = null;
    for (let i = 0; i < cap; i++) { const q = this.slots[i]; if (!q.on) { s = q; break; } if (!s || q.age > s.age) s = q; }
    this.drop(s); if (!s.on) this.live++; s.on = true; s.age = 0; s.fade = 1; s.life = 22 + Math.random()*14;
    s.sx = w; s.sy = h; s.sz = d; s.x = x; s.z = z; s.y = Math.max(0, y - h/2); s.yaw = yaw; s.mat = mat; const B = s.box; B.min.x = -w/2; B.max.x = w/2; B.min.y = -h/2; B.max.y = h/2; B.min.z = -d/2; B.max.z = d/2;
    const R = Math.random, b = s.body = this.phys.add(s, B, mass, vx, vy, vz, (R()-.5)*9, (R()-.5)*7, (R()-.5)*9, this.opt); b.py = s.y + h/2 + .01;
    this.mesh.count = Math.max(this.mesh.count, s.i+1); this.mesh.visible = true; this.mesh.setColorAt(s.i, color); this.mesh.instanceColor.needsUpdate = true; this.write(b); return s;
  }
  // takes the body and the resting collider of a slot out of the world
  drop(s) { const b = s.body; if (b?.on && b.o === s) { const f = this.phys.onRest; this.phys.onRest = null; this.phys.sleep(b); this.phys.onRest = f; } s.body = null; this.ctx.loose?.forget(s); this.ctx.physics?.forget(s); }
  write(b) { const s = b.o, a = this.mesh.instanceMatrix.array, j = s.i*16; this.phys.matrix(b, a, j); for (let k = 0; k < 3; k++) { a[j+k] *= s.sx; a[j+4+k] *= s.sy; a[j+8+k] *= s.sz; } for (let k = 0; k < 16; k++) s.last[k] = a[j+k]; this.mesh.instanceMatrix.needsUpdate = true; }
  update(dt) {
    if (this.phys.count) { this.phys.step(dt);
      for (const b of this.phys.bodies) if (b.on) this.write(b); }
    if (!this.live) return;
    for (const s of this.slots) { if (!s.on) continue; s.age += dt; const left = s.life - s.age; if (left > FADE) continue;
      if (s.fade === 1) this.drop(s);
      const k = s.fade = Math.max(0, left/FADE), a = this.mesh.instanceMatrix.array, j = s.i*16, m = s.last; for (let c = 0; c < 12; c++) a[j+c] = m[c]*k; a[j+13] = m[13]*(.3+.7*k); this.mesh.instanceMatrix.needsUpdate = true;
      if (left <= 0) { s.on = false; if (!--this.live) { this.mesh.count = 0; this.mesh.visible = false; } } }
  }
}
