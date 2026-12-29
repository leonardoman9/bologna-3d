import * as THREE from 'three';
import { createPhysics } from './physics.js';
// Broken pieces that are solid: boards, legs, shards, lumps of plaster. Each one is a rigid body in the shared world (lib/physics.js),
// drawn as a scaled broken lump (four shapes, one instanced draw call each per set). The set is capped (the oldest is reused), and a piece shrinks away after a while.
// Coordinates are flat (y = height above the local ground). Nothing is allocated while pieces move.
const FADE = 1.2, SHAPES = 4;
// a unit block knocked out of true: corners and edge points pulled inwards, so it stays inside the box the physics knows
function lump(seed) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 1, 2).toNonIndexed(), p = g.attributes.position, hash = k => { const v = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = x * 3.1 + y * 17.3 + z * 41.7;
    p.setXYZ(i, x * (1 - hash(k + 1) * .46), y * (1 - hash(k + 2) * .42), z * (1 - hash(k + 3) * .46));
  }
  g.computeVertexNormals();
  for (let i = 0; i < p.count; i += 3) { const n = g.attributes.normal, up = Math.max(0, n.getY(i)), v = .78 + hash(i + 9) * .34;      // each face its own shade, the top dusted
    for (let j = i; j < i + 3; j++) { col[j*3] = v * (1 + up * .1); col[j*3+1] = v * (1 + up * .12); col[j*3+2] = v * (1 + up * .14); } }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
let shapes = null, material = null;
function grain() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLump;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLump = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLump;
float lh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ln3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(lh(i), lh(i+vec3(1,0,0)), f.x), mix(lh(i+vec3(0,1,0)), lh(i+vec3(1,1,0)), f.x), f.y), mix(mix(lh(i+vec3(0,0,1)), lh(i+vec3(1,0,1)), f.x), mix(lh(i+vec3(0,1,1)), lh(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .66 + .5 * ln3(vLump * 38.) + .22 * ln3(vLump * 140.);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .31, .24), smoothstep(.55, .85, ln3(vLump * 14. + 3.)) * .45);');
  };
  m.customProgramCacheKey = () => 'rubble-lump'; return m;
}
export class Pieces {
  // max = [quality 0, 1, 2]
  constructor(ctx, max = [24, 40, 64]) {
    this.ctx = ctx; this.max = max; const n = max[2];
    shapes ||= Array.from({ length: SHAPES }, (_, k) => lump(k + 1)); material ||= grain();
    this.mesh = new THREE.Group(); ctx.scene.add(this.mesh);
    this.parts = shapes.map(g => { const m = new THREE.InstancedMesh(g, material, Math.ceil(n / SHAPES)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.layers.enableAll(); m.receiveShadow = true; m.count = 0; m.visible = false; m.setColorAt(0, new THREE.Color()); this.mesh.add(m); return m; });
    this.slots = Array.from({ length: n }, (_, i) => ({ i, on: false, body: null, x: 0, y: 0, z: 0, yaw: 0, sx: 1, sy: 1, sz: 1, age: 0, life: 0, fade: 1, box: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } }, last: new Float32Array(16) }));
    this.phys = createPhysics(ctx, (x, z) => !!ctx.geo.inBuilding(x, z), n); this.phys.onRest = b => { const s = b.o; this.write(b); s.body = null; if (Math.max(s.sx, s.sy, s.sz) < .16) ctx.physics?.forget(s); };    // crumbs need not stay solid once they lie still
    this.phys.onWake = b => { b.o.body = b; };
    this.opt = { restitution: .2, friction: .8 }; this.live = 0;
  }
  // a piece of size w×h×d centred on (x, y, z)
  add(x, y, z, yaw, w, h, d, mass, color, vx, vy, vz, mat = 'stone', tag = null) {
    const cap = this.max[this.ctx.quality] ?? this.max[2]; let s = null;
    for (let i = 0; i < cap; i++) { const q = this.slots[i]; if (!q.on) { s = q; break; } if (!s || q.age > s.age) s = q; }
    this.drop(s); if (!s.on) this.live++; s.on = true; s.age = 0; s.fade = 1; s.life = 22 + Math.random()*14; s.tag = tag;
    s.sx = w; s.sy = h; s.sz = d; s.x = x; s.z = z; s.y = Math.max(0, y - h/2); s.yaw = yaw; s.mat = mat; const B = s.box; B.min.x = -w/2; B.max.x = w/2; B.min.y = -h/2; B.max.y = h/2; B.min.z = -d/2; B.max.z = d/2;
    const R = Math.random, b = s.body = this.phys.add(s, B, mass, vx, vy, vz, (R()-.5)*9, (R()-.5)*7, (R()-.5)*9, this.opt); b.py = s.y + h/2 + .01;
    const m = this.parts[s.i % SHAPES], at = s.i / SHAPES | 0; m.count = Math.max(m.count, at+1); m.visible = true; m.setColorAt(at, color); m.instanceColor.needsUpdate = true; this.write(b); return s;
  }
  // remove every live piece whose tag matches (e.g. a building put back whole by mend): no ghost debris
  clearWhere(pred) {
    if (typeof pred !== 'function') return 0;
    let n = 0;
    for (const s of this.slots) {
      if (!s.on || !pred(s.tag)) continue;
      this.drop(s); s.on = false; s.age = 0; s.fade = 0; s.life = 0; s.tag = null;
      const part = this.parts[s.i % SHAPES], a = part.instanceMatrix.array, j = (s.i / SHAPES | 0) * 16;
      for (let c = 0; c < 16; c++) a[j + c] = 0;
      part.instanceMatrix.needsUpdate = true;
      this.live = Math.max(0, this.live - 1); n++;
    }
    if (n) {
      const maxByPart = new Array(SHAPES).fill(-1);
      for (const s of this.slots) if (s.on) { const p = s.i % SHAPES, at = s.i / SHAPES | 0; if (at > maxByPart[p]) maxByPart[p] = at; }
      for (let p = 0; p < SHAPES; p++) { const m = this.parts[p], last = maxByPart[p]; m.count = last + 1; m.visible = last >= 0; }
    }
    return n;
  }
  // takes the body and the resting collider of a slot out of the world
  drop(s) { const b = s.body; if (b?.on && b.o === s) { const f = this.phys.onRest; this.phys.onRest = null; this.phys.sleep(b); this.phys.onRest = f; } s.body = null; this.ctx.loose?.forget(s); this.ctx.physics?.forget(s); }
  write(b) { const s = b.o, m = this.parts[s.i % SHAPES], a = m.instanceMatrix.array, j = (s.i / SHAPES | 0)*16; this.phys.matrix(b, a, j); for (let k = 0; k < 3; k++) { a[j+k] *= s.sx; a[j+4+k] *= s.sy; a[j+8+k] *= s.sz; } for (let k = 0; k < 16; k++) s.last[k] = a[j+k]; m.instanceMatrix.needsUpdate = true; }
  update(dt) {
    if (this.phys.count) { this.phys.step(dt);
      for (const b of this.phys.bodies) if (b.on) this.write(b); }
    if (!this.live) return;
    for (const s of this.slots) { if (!s.on) continue; s.age += dt; const left = s.life - s.age; if (left > FADE) continue;
      if (s.fade === 1) this.drop(s);
      const k = s.fade = Math.max(0, left/FADE), part = this.parts[s.i % SHAPES], a = part.instanceMatrix.array, j = (s.i / SHAPES | 0)*16, m = s.last; for (let c = 0; c < 12; c++) a[j+c] = m[c]*k; a[j+13] = m[13]*(.3+.7*k); part.instanceMatrix.needsUpdate = true;
      if (left <= 0) { s.on = false; if (!--this.live) for (const p of this.parts) { p.count = 0; p.visible = false; } } }
  }
}
