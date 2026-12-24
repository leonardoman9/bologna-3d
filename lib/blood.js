// Stylised blood: flat splats, pools and drag marks on the ground (one instanced mesh) and a few flying drops (another).
// Everything is a ring buffer, so there is a hard ceiling on both, and marks left far behind are wiped. Coordinates are the
// layers' flat ones (y = height above the local ground): the terrain layer lifts the vertices like any other mesh.
// Nothing is ever drawn on a place of remembrance (lib/protected.js).
import * as THREE from 'three';
import { isProtected } from './protected.js';

const MARKS = [70, 140, 260], DROPS = 96, FAR = 190, G = 9.8, LIFT = .028;
const R = Math.random;

// four shapes in one texture: two splats with satellites, a round pool, a smear along v
function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff';
  const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const blob = (cx, cy, r, wob, n = 22) => { g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, k = r * (1 + (R() - .5) * wob), x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k; i ? g.quadraticCurveTo(cx + Math.cos(a - 3.1416 / n) * r * (1 + (R() - .3) * wob), cy + Math.sin(a - 3.1416 / n) * r * (1 + (R() - .3) * wob), x, y) : g.moveTo(x, y); } g.fill(); };
  for (const [ox, oy] of [[0, 0], [128, 0]]) { blob(ox + 64, oy + 64, 30, .55); for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = 30 + R() * 28; dot(ox + 64 + Math.cos(a) * d, oy + 64 + Math.sin(a) * d, 1.5 + R() * 5 * (1 - (d - 30) / 40)); } }
  blob(64, 192, 55, .22, 14);
  for (let i = 0; i < 26; i++) { const x = 128 + 40 + R() * 48, y = 128 + 14 + R() * 60; g.beginPath(); g.ellipse(x, y + 22, 2 + R() * 7, 14 + R() * 30, 0, 0, 7); g.globalAlpha = .45 + R() * .5; g.fill(); } g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export class Blood {
  constructor(ctx) {
    this.ctx = ctx; this.max = MARKS[2];
    const quad = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2);
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2); quad.setAttribute('aCell', this.cell);
    const m = new THREE.MeshLambertMaterial({ map: atlas(), color: '#7d0b0b', transparent: true, opacity: .92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * .5 + aCell;'); };
    m.customProgramCacheKey = () => 'blood';
    this.marks = new THREE.InstancedMesh(quad, m, this.max); this.marks.renderOrder = 1;
    this.drops = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#8c0d0d', emissive: '#8c0d0d', emissiveIntensity: .12 }), DROPS);
    for (const o of [this.marks, this.drops]) { o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.visible = false; o.castShadow = false; ctx.scene.add(o); }
    this.list = Array.from({ length: this.max }, () => ({ on: false, x: 0, y: 0, z: 0, yaw: 0, sx: 0, sz: 0, to: 0, grow: 0 }));
    this.fly = Array.from({ length: DROPS }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fl: 0, r: 0 }));
    this.o = new THREE.Object3D(); this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < this.max; i++) this.marks.setMatrixAt(i, this.o.matrix); for (let i = 0; i < DROPS; i++) this.drops.setMatrixAt(i, this.o.matrix);
    this.next = this.nextDrop = 0; this.count = 0; this.live = 0; this.sweep = 0;
  }
  write(i) { const q = this.list[i], o = this.o; o.position.set(q.x, q.y, q.z); o.rotation.set(0, q.yaw, 0); o.scale.set(q.on ? q.sx : 0, 1, q.on ? q.sz : 0); o.updateMatrix(); this.marks.setMatrixAt(i, o.matrix); this.marks.instanceMatrix.needsUpdate = true; }
  // kind: 0, 1 splat, 2 pool, 3 smear (long side along yaw). grow: seconds to reach the full size
  mark(x, floor, z, w, l = w, yaw = R() * 6.28, kind = R() < .5 ? 0 : 1, grow = 0) {
    if (isProtected(x, z, Math.max(w, l) / 2 + .3)) return null;
    const cap = MARKS[this.ctx.quality] ?? MARKS[2], i = this.next = (this.next + 1) % cap, q = this.list[i];
    if (!q.on) this.count++;
    q.on = true; q.x = x; q.z = z; q.y = floor + LIFT + (i % 16) * .0004; q.yaw = yaw; q.grow = grow; q.to = w; q.sx = grow ? w * .15 : w; q.sz = grow ? l * .15 : l; q.ratio = l / w;
    this.cell.setXY(i, kind & 1 ? .5 : 0, kind < 2 ? .5 : 0); this.cell.needsUpdate = true; this.write(i); this.marks.visible = true; return q;
  }
  drop(x, y, z, vx, vy, vz, fl, r = .014) {
    if (isProtected(x, z, .5)) return;
    const d = this.fly[this.nextDrop = (this.nextDrop + 1) % DROPS]; if (!d.on) this.live++; d.on = true; d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.fl = fl; d.r = r; this.drops.visible = true;
  }
  // a spurt from a blow at (x, y, z) going towards (dx, dz); power 0..1
  spray(x, y, z, dx, dz, power, floor) {
    const n = Math.round((5 + 16 * power) * (this.ctx.quality ? 1 : .5));
    for (let i = 0; i < n; i++) { const s = .5 + R() * (1.4 + 2 * power); this.drop(x, y, z, dx * s + (R() - .5) * 1.4, .4 + R() * 1.8, dz * s + (R() - .5) * 1.4, floor, .009 + R() * .014); }
    if (power > .25) this.mark(x + dx * (.3 + R() * .5), floor, z + dz * (.3 + R() * .5), .22 + .35 * power);
  }
  update(dt) {
    if (this.live) {
      let i = 0; const o = this.o;
      for (const d of this.fly) { if (d.on) { d.vy -= G * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
          if (d.y <= d.fl + .02) { d.on = false; this.live--; if (R() < .35) this.mark(d.x, d.fl, d.z, d.r * (5 + R() * 7)); o.scale.setScalar(0); }
          else { o.position.set(d.x, d.y, d.z); o.rotation.set(0, Math.atan2(d.vx, d.vz), 0); o.scale.set(d.r, d.r, d.r * 1.8); }
          o.updateMatrix(); this.drops.setMatrixAt(i, o.matrix); } i++; }
      this.drops.instanceMatrix.needsUpdate = true; this.drops.visible = this.live > 0;
    }
    for (let i = 0; i < this.max; i++) { const q = this.list[i]; if (!q.on || !q.grow) continue; const k = q.sx + (q.to - q.sx) * Math.min(1, dt * 2.2 / q.grow) + dt * q.to * .12 / q.grow; q.sx = Math.min(q.to, k); q.sz = q.sx * q.ratio; if (q.sx >= q.to - .005) { q.sx = q.to; q.sz = q.to * q.ratio; q.grow = 0; } this.write(i); }
    // left far behind: wiped, so that coming back finds a clean street
    if ((this.sweep -= dt) <= 0 && this.count) { this.sweep = 1; const f = this.ctx.focus; for (let i = 0; i < this.max; i++) { const q = this.list[i]; if (q.on && (q.x - f.x) ** 2 + (q.z - f.z) ** 2 > FAR * FAR) { q.on = false; this.count--; this.write(i); } } if (!this.count) this.marks.visible = false; }
  }
}
