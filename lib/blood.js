// Blood: spurts that stream out along the blow, drops that fly with gravity and drag and leave splats on the ground and on
// walls, runs down walls, pools that spread and run together under whoever lies there. Two instanced meshes (marks and
// flying drops), everything a ring buffer, so there is a hard ceiling on all of it, and marks left far behind are wiped.
// Coordinates are the layers' flat ones (y = height above the local ground): the terrain layer lifts the vertices like any
// other mesh. Nothing is ever drawn on a place of remembrance (lib/protected.js).
import * as THREE from 'three';
import { isProtected } from './protected.js';
import { prewarm } from './prewarm.js';

const MARKS = [180, 360, 640], POOLS = [16, 28, 44], DROPS = [220, 420, 750], JETS = 24, FAR = 190, G = 9.8, LIFT = .028;
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const vx_ = new THREE.Vector3(), vy_ = new THREE.Vector3(), vz_ = new THREE.Vector3(), basis = new THREE.Matrix4();

// four shapes in one texture: a round splat with satellites, a splat thrown one way (+v of the canvas), a pool, a run
function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round';
  const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const blob = (cx, cy, r, wob, n = 18) => {
    const p = Array.from({ length: n }, (_, i) => { const a = i / n * 6.2832, k = r * (1 + (R() - .5) * wob); return [cx + Math.cos(a) * k, cy + Math.sin(a) * k]; });
    const mid = i => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
    g.beginPath(); g.moveTo(...mid(0)); for (let i = 1; i <= n; i++) g.quadraticCurveTo(...p[i % n], ...mid(i)); g.fill();
  };
  const finger = (x, y, a, from, to, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from); g.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to); g.stroke(); dot(x + Math.cos(a) * to, y + Math.sin(a) * to, w * .85); };
  blob(64, 64, 28, .45);
  for (let i = 0; i < 9; i++) { const a = R() * 6.28; finger(64, 64, a, 20, 32 + R() * 16, 2 + R() * 3); }
  for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = 40 + R() * 20; dot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1 + R() * 2.6); }
  blob(192, 44, 24, .4);
  for (let i = 0; i < 11; i++) { const a = 1.5708 + (R() - .5) * 1.1; finger(192, 44, a, 14, 30 + R() * 38, 1.6 + R() * 4); }
  for (let i = 0; i < 20; i++) { const a = 1.5708 + (R() - .5) * .9, d = 45 + R() * 34; dot(192 + Math.cos(a) * d, 44 + Math.sin(a) * d, .8 + R() * 2.4); }
  blob(64, 192, 46, .36, 12);
  for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = 28 + R() * 16; blob(64 + Math.cos(a) * d, 192 + Math.sin(a) * d, 9 + R() * 9, .3, 9); }      // an uneven edge, not a disc
  for (let i = 0; i < 4; i++) { const x = 184 + i * 6 + R() * 4, l = 50 + R() * 56; g.lineWidth = 3 + R() * 5; g.beginPath(); g.moveTo(x, 138); g.quadraticCurveTo(x + (R() - .5) * 10, 138 + l * .5, x + (R() - .5) * 6, 138 + l); g.stroke(); dot(x, 138 + l, g.lineWidth * .75); }
  blob(194, 140, 16, .4, 10);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export class Blood {
  constructor(ctx) {
    this.ctx = ctx; this.max = MARKS[2];
    const quad = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2);
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2); quad.setAttribute('aCell', this.cell);
    const m = new THREE.MeshPhongMaterial({ map: atlas(), color: '#6e0507', specular: '#4a3030', shininess: 70, transparent: true, opacity: .94, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const base = m.onBeforeCompile;               // the terrain's hook stays, or the marks are not lifted with the ground
    m.onBeforeCompile = function (s, r) { base.call(this, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * .5 + aCell;'); };
    const key = m.customProgramCacheKey; m.customProgramCacheKey = function () { return 'blood' + key.call(this); };
    this.marks = new THREE.InstancedMesh(quad, m, this.max); this.marks.renderOrder = 1;
    const wet = new THREE.MeshPhongMaterial({ color: '#7a0609', emissive: '#2a0102', specular: '#c08080', shininess: 90 });
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), wet, DROPS[2]);
    for (const o of [this.marks, this.drops]) { o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.visible = false; o.castShadow = false; o.userData.noPunch = true; ctx.scene.add(o); }
    this.list = Array.from({ length: this.max }, () => ({ on: false, x: 0, y: 0, z: 0, yaw: 0, sx: 0, sz: 0, w: 0, l: 0, grow: 0, t: 0, wall: false, drip: false, pool: false, top: 0, q: new THREE.Quaternion() }));
    this.fly = Array.from({ length: DROPS[2] }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fl: 0, r: 0, drag: 1, mark: .3, wall: false, nx: 0, nz: 0, ax: 0, az: 0, ux: 0, uz: 0, len: 0 }));
    this.jets = Array.from({ length: JETS }, () => ({ on: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, v: 0, t: 0, dur: 0, rate: 0, acc: 0, fl: 0, vx: 0, vz: 0, wall: false, nx: 0, nz: 0, ax: 0, az: 0, ux: 0, uz: 0, len: 0 }));
    this.o = new THREE.Object3D(); this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < this.max; i++) this.marks.setMatrixAt(i, this.o.matrix);
    this.drops.count = 0; this.next = this.nextPool = this.nextDrop = this.nextJet = 0; this.count = 0; this.live = 0; this.spurting = 0; this.sweep = 0;
    // neither is seen until somebody is hurt: compiled beforehand, so that the first blow does not stall
    setTimeout(() => { prewarm(ctx, this.marks); prewarm(ctx, this.drops); }, 4000);
  }
  quality(table) { return table[this.ctx.quality] ?? table[2]; }
  write(i) {
    const q = this.list[i], o = this.o; o.position.set(q.x, q.drip ? q.top - q.sz / 2 : q.y, q.z);
    if (q.wall) o.quaternion.copy(q.q); else o.rotation.set(0, q.yaw, 0);
    o.scale.set(q.on ? q.sx : 0, 1, q.on ? q.sz : 0); o.updateMatrix(); this.marks.setMatrixAt(i, o.matrix); this.marks.instanceMatrix.needsUpdate = true;
  }
  // a free place in the ring: pools have their own, so that a shower of splats never wipes them
  take(pool) {
    const P = this.quality(POOLS), i = pool ? (this.nextPool = (this.nextPool + 1) % P) : POOLS[2] + (this.next = (this.next + 1) % (this.quality(MARKS) - POOLS[2])), q = this.list[i];
    if (!q.on) this.count++;
    q.on = true; q.pool = pool; q.wall = q.drip = false; q.grow = 0; q.t = 0; return i;
  }
  set(i, w, l, kind, grow) {
    const q = this.list[i]; q.w = w; q.l = l; q.grow = grow; q.sx = grow ? w * .25 : w; q.sz = grow ? l * .25 : l;
    this.cell.setXY(i, kind & 1 ? .5 : 0, kind < 2 ? .5 : 0); this.cell.needsUpdate = true; this.write(i); this.marks.visible = true; if (grow) this.growing = true; return q;
  }
  // kind: 0 splat, 1 splat thrown towards yaw, 2 pool, 3 smear (long side along yaw). grow: seconds to reach the full size
  mark(x, floor, z, w, l = w, yaw = R() * 6.28, kind = 0, grow = 0) {
    if (isProtected(x, z, Math.max(w, l) / 2 + .3)) return null;
    const i = this.take(false), q = this.list[i]; q.x = x; q.z = z; q.y = floor + LIFT + (i % 24) * .0003; q.yaw = yaw; return this.set(i, w, l, kind, grow);
  }
  // blood welling up at a spot: the pool there spreads by this much (square metres); a new one is begun if none is near
  pool(x, floor, z, area) {
    for (let i = 0, P = this.quality(POOLS); i < P; i++) {
      const q = this.list[i]; if (!q.on || Math.abs(q.y - floor) > .2) continue;
      if (Math.hypot(q.x - x, q.z - z) > q.w * .28 + .1) continue;
      q.w = q.l = Math.min(1.7, Math.sqrt(q.w * q.w + area)); if (!q.grow) { q.grow = 1.6; this.growing = true; } return;
    }
    if (isProtected(x, z, 1.2)) return;
    const i = this.take(true), q = this.list[i]; q.x = x; q.z = z; q.y = floor + LIFT - .006 + (i % 16) * .0003; q.yaw = R() * 6.28;
    const w = Math.max(.16, Math.sqrt(area) * 1.6); this.set(i, w, w, 2, 1.6);
  }
  // against a wall: the splat lies on it, stretched the way the drop was going; a big one runs down
  splash(d, size) {
    const sp = Math.hypot(d.vx, d.vy, d.vz) || 1, vn = d.vx * d.nx + d.vz * d.nz;
    vy_.set(d.nx, 0, d.nz); vz_.set(d.vx - d.nx * vn, d.vy, d.vz - d.nz * vn); const t = vz_.length();
    if (t < .05) vz_.set(0, -1, 0); else vz_.divideScalar(t);
    vx_.crossVectors(vy_, vz_);
    let i = this.take(false), q = this.list[i]; const off = .03 + (i % 24) * .0003; q.wall = true; q.x = d.x + d.nx * off; q.y = d.y; q.z = d.z + d.nz * off;
    q.q.setFromRotationMatrix(basis.makeBasis(vx_, vy_, vz_)); this.set(i, size, size * (1 + Math.min(1.2, t / sp)), 1, 0);
    if (size < .09 || R() > .4) return;
    i = this.take(false); q = this.list[i]; q.wall = q.drip = true; q.x = d.x + d.nx * (off + .002); q.z = d.z + d.nz * (off + .002); q.top = d.y; q.y = d.y;
    vz_.set(0, -1, 0); vx_.crossVectors(vy_, vz_); q.q.setFromRotationMatrix(basis.makeBasis(vx_, vy_, vz_));
    this.set(i, size * .55, Math.min(d.y - d.fl, .25 + R() * .6), 3, 3.5);
  }
  // one drop in flight; `from` (a jet) hands on the wall it is heading for
  drop(x, y, z, vx, vy, vz, fl, r = .014, mark = .5, from = null) {
    if (!from && isProtected(x, z, .5)) return;
    const n = this.quality(DROPS), d = this.fly[this.nextDrop = (this.nextDrop + 1) % n]; if (!d.on) this.live++;
    d.on = true; d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.fl = fl; d.r = r; d.mark = mark; d.drag = r > .013 ? .7 : 1.9;
    d.wall = !!from?.wall; if (d.wall) { d.nx = from.nx; d.nz = from.nz; d.ax = from.ax; d.az = from.az; d.ux = from.ux; d.uz = from.uz; d.len = from.len; }
    this.drops.visible = true;
  }
  // the nearest wall the spurt is heading for, within a few metres (the map's own wall segments)
  aim(j) {
    j.wall = false; const near = this.ctx.geo?.walls?.near(j.x, j.z, 3.5), h = Math.hypot(j.dx, j.dz); if (!near || h < .1) return;
    const dx = j.dx / h, dz = j.dz / h; let best = 3.5;
    for (const w of near) {
      if (w.off) continue;
      const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], det = dx * -ez + dz * ex; if (Math.abs(det) < 1e-7) continue;
      const rx = w.a[0] - j.x, rz = w.a[1] - j.z, t = (rx * -ez + rz * ex) / det, s = (dx * rz - dz * rx) / det;
      if (t <= 0 || t >= best || s < -.05 || s > 1.05) continue;
      const len = Math.hypot(ex, ez) || 1, side = -ez * dx + ex * dz > 0 ? -1 : 1;
      best = t; j.wall = true; j.ax = w.a[0]; j.az = w.a[1]; j.ux = ex / len; j.uz = ez / len; j.len = len; j.nx = -ez / len * side; j.nz = ex / len * side;
    }
  }
  // a blow at (x, y, z) going towards (dx, dz); power 0..1.6; (bx, bz): how the body struck is moving
  spray(x, y, z, dx, dz, power, floor, bx = 0, bz = 0) {
    if (isProtected(x, z, 4)) return;
    const k = this.ctx.quality === 0 ? .45 : this.ctx.quality === 1 ? .7 : 1, total = (34 + 120 * power) * k;
    if (!dx && !dz) { const a = R() * 6.28; dx = Math.cos(a); dz = Math.sin(a); }
    const sp = Math.hypot(bx, bz), s = sp > 6 ? 6 / sp : 1; bx *= s * .8; bz *= s * .8;
    const streams = 1 + Math.round(power * 1.8);      // few and thick with drops: threads, not a cloud of dots
    let j = null;
    for (let n = 0; n < streams; n++) {
      j = this.jets[this.nextJet = (this.nextJet + 1) % JETS]; if (!j.on) this.spurting++;
      const side = (R() - .5) * (n ? .8 : .25), c = Math.cos(side), q = Math.sin(side);
      j.on = true; j.x = x + (R() - .5) * .08; j.y = y + (R() - .5) * .1; j.z = z + (R() - .5) * .08;
      j.dx = dx * c - dz * q; j.dz = dx * q + dz * c; j.dy = .15 + R() * (n ? .7 : .4); j.v = (1.5 + 2.4 * Math.min(1.3, power)) * (.65 + R() * .6);
      j.t = 0; j.dur = .1 + R() * .12 + .16 * power; j.rate = total * .9 / streams / j.dur; j.acc = 1; j.fl = floor; j.vx = bx; j.vz = bz;
      this.aim(j);
    }
    // the fine spray thrown off at the instant of the blow
    for (let i = 0, n = total * .1; i < n; i++) { const v = .8 + R() * (2 + 2 * power); this.drop(x, y, z, dx * v + bx + (R() - .5) * 2.2, (R() - .25) * 2.4, dz * v + bz + (R() - .5) * 2.2, floor, .005 + R() * .007, .15, j); }
    if (power > .3) this.mark(x + dx * (.35 + R() * .5), floor, z + dz * (.35 + R() * .5), .2 + .3 * power, (.2 + .3 * power) * 1.7, Math.atan2(dx, dz), 1);
  }
  update(dt) {
    dt = Math.min(dt, .05);
    if (this.spurting) for (const j of this.jets) {
      if (!j.on) continue;
      j.t += dt; const k = j.t / j.dur; if (k >= 1) { j.on = false; this.spurting--; continue; }
      const carry = Math.exp(-4 * dt); j.x += j.vx * dt; j.z += j.vz * dt; j.y = Math.max(j.fl + .08, j.y - dt * Math.hypot(j.vx, j.vz) * .5);
      for (j.acc += j.rate * dt; j.acc >= 1; j.acc--) {
        const v = j.v * (1 - .55 * k) * (.97 + R() * .06), back = R() * dt;
        this.drop(j.x, j.y, j.z, j.dx * v + j.vx + (R() - .5) * .08, j.dy * v + (R() - .5) * .08, j.dz * v + j.vz + (R() - .5) * .08, j.fl, .0065 + R() * .007 + .004 * (1 - k), .22, j);
        const d = this.fly[this.nextDrop]; d.x += d.vx * back; d.y += d.vy * back; d.z += d.vz * back;      // spread along the frame, not in clumps
      }
      j.vx *= carry; j.vz *= carry;
    }
    if (this.live) {
      let n = 0; const o = this.o;
      for (const d of this.fly) {
        if (!d.on) continue;
        const slow = Math.exp(-d.drag * dt); d.vx *= slow; d.vz *= slow; d.vy = d.vy * slow - G * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.wall) {
          const depth = (d.x - d.ax) * d.nx + (d.z - d.az) * d.nz;
          if (depth < .02) {
            const along = (d.x - d.ax) * d.ux + (d.z - d.az) * d.uz;
            if (along >= 0 && along <= d.len && d.y < d.fl + 3.2) { d.x -= d.nx * depth; d.z -= d.nz * depth; d.on = false; this.live--; if (R() < d.mark * 1.6 && !isProtected(d.x, d.z, .5)) this.splash(d, d.r * (4 + R() * 7)); continue; }
            d.wall = false;
          }
        }
        if (d.y <= d.fl + .015) {
          d.on = false; this.live--;
          if (R() < d.mark) { const h = Math.hypot(d.vx, d.vz), long = 1 + Math.min(1.8, h / (Math.abs(d.vy) + .6)), w = d.r * (4 + R() * 6); this.mark(d.x, d.fl, d.z, w, w * long, Math.atan2(d.vx, d.vz), long > 1.35 ? 1 : 0); }
          continue;
        }
        // drawn out along its own way: those of a spurt overlap into a thread
        const v = Math.hypot(d.vx, d.vy, d.vz), half = clamp(v * .028, d.r, .16), thin = d.r * (1.1 - .25 * half / .16);
        o.position.set(d.x, d.y, d.z); if (v > .01) o.quaternion.setFromUnitVectors(Z, vz_.set(d.vx / v, d.vy / v, d.vz / v)); o.scale.set(thin, thin, half); o.updateMatrix(); this.drops.setMatrixAt(n++, o.matrix);
      }
      this.drops.count = n; this.drops.instanceMatrix.needsUpdate = true; this.drops.visible = n > 0;
    }
    if (this.growing) {
      let still = false;
      for (let i = 0; i < this.max; i++) {
        const q = this.list[i]; if (!q.on || !q.grow) continue;
        const a = Math.min(1, dt * 3 / q.grow); q.sx += (q.w - q.sx) * a; q.sz += (q.l - q.sz) * a;
        if (Math.abs(q.w - q.sx) < .004 && Math.abs(q.l - q.sz) < .01) { q.sx = q.w; q.sz = q.l; q.grow = 0; } else still = true;
        this.write(i);
      }
      this.growing = still;
    }
    // left far behind: wiped, so that coming back finds a clean street
    if ((this.sweep -= dt) <= 0 && this.count) { this.sweep = 1; const f = this.ctx.focus; for (let i = 0; i < this.max; i++) { const q = this.list[i]; if (q.on && (q.x - f.x) ** 2 + (q.z - f.z) ** 2 > FAR * FAR) { q.on = false; this.count--; this.write(i); } } if (!this.count) this.marks.visible = false; }
  }
}
