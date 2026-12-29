// What a collapsing tower leaves in the air and on the ground: great clouds of dust, a heap of rubble one can climb over,
// broken masonry at the ends of every piece, cracks, and the deep rumble of it all. Coordinates are flat.
import * as THREE from 'three';
import { prewarm, prewarmLater, deferBoot } from './prewarm.js';
import { addHole, removeHole, jag } from './holes.js';
import { prewarmShatter } from './shatter.js';
import { rimGeometry, rimMaterial } from './breach-rim.js';

const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const BRICKS = ['#8d4a35', '#a05a40', '#7b3f2e', '#b0765a', '#94634c', '#b59a80'].map(c => new THREE.Color(c));
const STONES = ['#9a948a', '#b7aa93', '#7d756a'].map(c => new THREE.Color(c));

// ---- dust: soft puffs that always face the eye, swell, drift and thin out
export class Dust {
  constructor(ctx) {
    this.ctx = ctx; const n = this.n = [90, 160, 300][2];
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 42; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 14 + r() * 18, k = g.createRadialGradient(x, y, 0, x, y, s), v = 200 + r() * 55 | 0; k.addColorStop(0, `rgba(${v},${v},${v},.45)`); k.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1); this.fade = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); geo.setAttribute('aFade', this.fade);
    const m = Object.assign(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), { defines: { NO_BREACH: '' } });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vFade;'); };
    m.customProgramCacheKey = () => 'tower-dust';
    const mesh = this.mesh = new THREE.InstancedMesh(geo, m, n); mesh.frustumCulled = false; mesh.userData.loose = true; mesh.layers.enableAll(); mesh.renderOrder = 6; mesh.count = 0; mesh.visible = false; mesh.setColorAt(0, new THREE.Color()); ctx.scene.add(mesh);
    this.list = Array.from({ length: n }, () => ({ on: false })); this.i = 0; this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.live = 0;
    deferBoot(ctx, 5000, () => prewarm(ctx, mesh));
    // the first crack on a tower (lib/towers-fx.js addCrack) brings its own material
    prewarmLater(ctx, () => {
      crackMaterial ||= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      const geo = new THREE.BoxGeometry(.2, .2, .2).toNonIndexed(); geo.deleteAttribute('uv');
      const k = geo.attributes.position.count;
      geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(k * 3).fill(1), 3));
      geo.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(k).fill(4096), 1));
      return new THREE.Mesh(geo, crackMaterial);
    }, 5900);
  }
  add(x, y, z, vx, vy, vz, size, grow, life, alpha = .8, tint = 0xb9a48e) {
    const cap = [90, 160, 300][this.ctx.quality] ?? 300, p = this.list[this.i = (this.i + 1) % cap];
    Object.assign(p, { on: true, x, y, z, vx, vy, vz, size: size * 1.35, grow: grow * 1.25, life, alpha: Math.min(1, alpha * 1.15), tint, age: 0, rot: R() * 6.28, spin: (R() - .5) * .25 });
  }
  update(dt) {
    let n = 0; const night = 1 - .72 * this.ctx.uniforms.uNight.value, cam = this.ctx.camera, o = this.o;
    for (const p of this.list) {
      if (!p.on) continue; if ((p.age += dt) >= p.life) { p.on = false; continue; }
      const k = Math.exp(-.9 * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k + .12 * dt; p.x += p.vx * dt; p.y = Math.max(.4, p.y + p.vy * dt); p.z += p.vz * dt; p.size += p.grow * dt * (1 - p.age / p.life); p.rot += p.spin * dt;
      o.position.set(p.x, p.y, p.z); o.quaternion.copy(cam.quaternion); o.rotateZ(p.rot); o.scale.setScalar(p.size); o.updateMatrix(); this.mesh.setMatrixAt(n, o.matrix);
      // one that swallows the eye thins out, or the screen would be a flat wall of it
      const near = clamp((Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z) - p.size * .12) / (p.size * .5 + 1), .12, 1);
      this.fade.array[n] = p.alpha * Math.min(1, p.age * 3) * Math.pow(1 - p.age / p.life, 1.3) * near; this.mesh.setColorAt(n, this.c.setHex(p.tint).multiplyScalar(night)); n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.fade.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  }
}

// a broken lump, not a die: the corners knocked about
export function lumpGeometry() {
  const geo = new THREE.BoxGeometry(1, 1, 1), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getX(i) * 12.3 + p.getY(i) * 45.6 + p.getZ(i) * 78.9, j = s => (Math.abs(Math.sin(k * s) * 43758.5) % 1 - .5) * .3; p.setXYZ(i, p.getX(i) + j(1.3), p.getY(i) + j(2.1), p.getZ(i) + j(3.7)); }
  geo.computeVertexNormals(); return geo;
}

// courses of brick in mortar, multiplied into the colour of each lump, so that a great slab reads as a piece of wall
export function brickTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#d8cdbc'; g.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) { const v = 150 + R() * 105 | 0; g.fillStyle = `rgb(${v},${v * .96 | 0},${v * .92 | 0})`; g.fillRect(col * 36 + (row % 2) * 18 + 2, row * 16 + 2, 32, 12.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---- rubble that stays: lumps over a grid of heights, which geo.floor knows, so that one walks over the heap and cars stop at it
export class Heap {
  constructor(ctx) {
    this.ctx = ctx; const n = this.n = [2000, 4000, 7000][ctx.quality] ?? 7000; this.h = new Map(); this.i = 0;
    const geo = lumpGeometry();
    const mesh = this.mesh = new THREE.InstancedMesh(geo, Object.assign(new THREE.MeshLambertMaterial({ map: brickTexture() }), { defines: { NO_BREACH: '' } }), n); mesh.frustumCulled = false; mesh.userData.loose = true; mesh.receiveShadow = true; mesh.layers.enableAll(); mesh.count = 0; mesh.visible = false; mesh.setColorAt(0, new THREE.Color()); ctx.scene.add(mesh);
    this.o = new THREE.Object3D(); this.registered = false;
    deferBoot(ctx, 5200, () => prewarm(ctx, mesh));
  }
  at(x, z) {
    const u = x - .5, v = z - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, H = (p, q) => this.h.get(p * 16384 + q) || 0;
    return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b;
  }
  lump(x, y, z, w, h, d, color) {
    const o = this.o, i = this.i; this.i = (this.i + 1) % this.n;
    o.position.set(x, y, z); o.rotation.set((R() - .5) * .9, R() * 6.28, (R() - .5) * .9); o.scale.set(w, h, d); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.mesh.setColorAt(i, color);
    this.mesh.count = Math.max(this.mesh.count, i + 1); this.mesh.visible = true; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.h.clear(); this.i = 0; this.mesh.count = 0; this.mesh.visible = false; }
  // a mound of radius r and height up to top at (x, z); walkable where `open` says so
  mound(x, z, r, top, open, lumps) {
    if (!this.registered && this.ctx.geo.addSurface) { this.registered = true; this.ctx.geo.addSurface((a, b) => this.h.size ? this.at(a, b) * .7 : 0); }
    for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(z - r); j <= z + r; j++) {
      const d = Math.hypot(i + .5 - x, j + .5 - z) / r; if (d >= 1 || !open(i + .5, j + .5)) continue;
      const k = i * 16384 + j; this.h.set(k, Math.min(.85, (this.h.get(k) || 0) + top * (1 - d * d) * .6));
    }
    for (let n = 0; n < lumps; n++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * r * (R() < .12 ? 1.7 : 1), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (!open(X, Z)) continue;
      const big = R() < .1, s = big ? .45 + R() * .4 : .14 + R() * .3, h = s * (.4 + R() * .4);
      this.lump(X, Math.max(h * .25, this.at(X, Z) - h * .2 + (R() - .3) * .15), Z, s * (1 + R() * .6), h, s * (.6 + R() * .5), R() < .14 ? STONES[R() * STONES.length | 0] : BRICKS[R() * BRICKS.length | 0]);
    }
  }
}

// ---- lumps in flight: falling is all they do, down to the ground or a roof, and there they stay. None is taken away in the
// air; only when the set is full are pieces that have long lain still used again. surface(x, z, y): what is below a thing at
// height y, or NaN where a wall taller than it stands there
export class Rubble {
  constructor(ctx, surface, landed) {
    this.ctx = ctx; this.surface = surface; this.landed = landed; const n = this.n = [5000, 9000, 14000][ctx.quality] ?? 14000;
    const mesh = this.mesh = new THREE.InstancedMesh(lumpGeometry(), Object.assign(new THREE.MeshLambertMaterial({ map: brickTexture() }), { defines: { NO_BREACH: '' } }), n); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.userData.loose = true; mesh.receiveShadow = true; mesh.layers.enableAll(); mesh.count = 0; mesh.visible = false; mesh.setColorAt(0, new THREE.Color()); ctx.scene.add(mesh);
    this.slots = []; this.flying = []; this.next = 0; this.m = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.dq = new THREE.Quaternion(); this.axis = new THREE.Vector3(); this.e = new THREE.Euler();
  }
  // same order as Pieces.add (lib/debris-pieces.js); q: the way it is turned to begin with
  add(x, y, z, yaw, w, h, d, mass, color, vx, vy, vz, q) {
    let s;
    if (this.slots.length < this.n) this.slots.push(s = { i: this.slots.length, q: new THREE.Quaternion() });
    else { for (let k = 0; k < this.n && !s; k++) { const c = this.slots[this.next = (this.next + 1) % this.n]; if (!c.fly) s = c; } if (!s) return null; }
    Object.assign(s, { x, y, z, vx, vy, vz, sx: w, sy: h, sz: d, wx: (R() - .5) * 5, wy: (R() - .5) * 4, wz: (R() - .5) * 5, fly: true, bounced: false, gen: 0, color, gx: 1e9, gz: 1e9, g: 0 });
    if (q) s.q.copy(q); else s.q.setFromEuler(this.e.set(0, yaw, 0));
    this.flying.push(s); this.mesh.setColorAt(s.i, color); this.mesh.instanceColor.needsUpdate = true; this.mesh.count = this.slots.length; this.mesh.visible = true; this.write(s); return s;
  }
  write(s) { this.mesh.setMatrixAt(s.i, this.m.compose(this.p.set(s.x, s.y, s.z), s.q, this.s.set(s.sx, s.sy, s.sz))); this.mesh.instanceMatrix.needsUpdate = true; }
  // a lump that strikes hard breaks: four where there was one, filling its place, carrying on the way it went and flung apart
  shatter(s) {
    const big = [['sx', 0], ['sy', 1], ['sz', 2]].sort((a, b) => s[b[0]] - s[a[0]]), [a, i] = big[0], [b, j] = big[1], v = this.p, hit = Math.hypot(s.vx, s.vy, s.vz);
    const { x, y, z, vx, vy, vz, gen, color } = s, size = { sx: s.sx, sy: s.sy, sz: s.sz }, q = s.q;
    size[a] /= 2; size[b] /= 2;
    for (let k = 0; k < 4; k++) {
      const off = [0, 0, 0]; off[i] = (k & 1 ? .5 : -.5) * size[a]; off[j] = (k & 2 ? .5 : -.5) * size[b]; v.set(off[0], off[1], off[2]).applyQuaternion(q);
      const X = x + v.x, Y = y + Math.max(0, v.y), Z = z + v.z, f = .8 + R() * .35;
      const nx = vx * .65 + (R() - .5) * hit * .55, ny = -vy * .12 + R() * Math.min(7, hit * .22), nz = vz * .65 + (R() - .5) * hit * .55;
      const c = k ? this.add(X, Y, Z, 0, size.sx * f, size.sy * f, size.sz * f, 0, color, nx, ny, nz, q) : Object.assign(s, { x: X, y: Y, z: Z, vx: nx, vy: ny, vz: nz, ...size });
      if (c) c.gen = gen + 1;
    }
  }
  clear() { this.slots.length = 0; this.flying.length = 0; this.next = 0; this.mesh.count = 0; this.mesh.visible = false; }
  // what they lay on has gone: those there fall again
  wake(test) { for (const s of this.slots) if (!s.fly && test(s.x, s.y, s.z)) { s.fly = true; s.bounced = true; s.vx = s.vz = 0; s.vy = -1; s.gx = 1e9; this.flying.push(s); } }
  update(dt) {
    const d = Math.min(dt, .05);
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const s = this.flying[i]; s.vy = Math.max(-45, s.vy - 9.81 * d);
      let x = s.x + s.vx * d, z = s.z + s.vz * d;
      if (Math.abs(x - s.gx) > .8 || Math.abs(z - s.gz) > .8) { const g = this.surface(x, z, s.y); if (g === g) { s.g = g; s.gx = x; s.gz = z; } else { s.vx *= -.15; s.vz *= -.15; x = s.x; z = s.z; if (s.gx === 1e9) { s.g = 0; s.gx = x; s.gz = z; } } }
      s.x = x; s.z = z; s.y += s.vy * d;
      const w = Math.hypot(s.wx, s.wy, s.wz); if (w > .01) s.q.premultiply(this.dq.setFromAxisAngle(this.axis.set(s.wx / w, s.wy / w, s.wz / w), w * d));
      if (s.y - s.sy / 2 <= s.g) {
        if (s.gen < 2 && Math.max(s.sx, s.sy, s.sz) > .42 && (s.vy < -6.5 || s.vx * s.vx + s.vz * s.vz > 90) && this.flying.length < this.n - 3) { s.y = s.g + s.sy / 2; this.shatter(s); this.broke?.(s); }
        else if (s.vy < -7 && !s.bounced) { s.bounced = true; s.y = s.g + s.sy / 2; s.vy *= -.18; s.vx *= .45; s.vz *= .45; }
        else { s.fly = false; s.y = s.g + s.sy * .4; s.q.setFromEuler(this.e.set((R() - .5) * .35, R() * 6.28, (R() - .5) * .35)); this.flying[i] = this.flying[this.flying.length - 1]; this.flying.pop(); this.landed?.(s); }
      }
      this.write(s);
    }
  }
}

// ---- broken masonry: a box per brick, merged, coloured
const unit = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
export class Masonry {
  constructor() { this.P = []; this.N = []; this.C = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); }
  brick(x, y, z, w, h, d, yaw, color, tilt = .18) {
    this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set((R() - .5) * tilt, yaw, (R() - .5) * tilt)), this.s.set(w, h, d));
    const p = unit.attributes.position.array, n = unit.attributes.normal.array, v = this.v, k = .82 + R() * .3;
    for (let i = 0; i < p.length; i += 3) { v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(this.m); this.P.push(v.x, v.y, v.z); v.set(n[i], n[i + 1], n[i + 2]).applyQuaternion(this.q); this.N.push(v.x, v.y, v.z); this.C.push(color.r * k, color.g * k, color.b * k); }
  }
  // A ragged broken edge round a ring of wall: `thick` inwards from it, about height at(x, z), standing `up` or hanging down
  crown(ring, at, thick, up = 1) {
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if (nx * (a[0] - c[0]) + nz * (a[1] - c[1]) < 0) { nx = -nx; nz = -nz; }
      for (let u = .2; u < L - .1; u += .46) for (let dep = .2; dep < thick; dep += .38) {
        const x = a[0] + (b[0] - a[0]) * u / L - nx * dep, z = a[1] + (b[1] - a[1]) * u / L - nz * dep, base = at(x, z), tall = R() * R() * (.5 + .4 * Math.sin(u * 1.7 + i * 2.3));
        for (let h = -.3; h < tall; h += .17) this.brick(x + (R() - .5) * .08, base + h * up, z + (R() - .5) * .08, .34 + R() * .14, .15, .2 + R() * .12, yaw, dep < .4 ? BRICKS[2 + (R() * 3 | 0)] : BRICKS[R() * 3 | 0], .12);
      }
    });
  }
  // the inner face of the walls, so that nothing is seen through a tower that stands open
  tube(r0, r1, y0, y1, color) {
    const k = color.clone().multiplyScalar(.55);
    for (let i = 0; i < r0.length; i++) {
      const j = (i + 1) % r0.length, q = [[r0[i], y0], [r0[j], y0], [r1[j], y1], [r1[i], y1]], nx = r0[j][1] - r0[i][1], nz = r0[i][0] - r0[j][0], l = Math.hypot(nx, nz) || 1;
      for (const t of [0, 1, 2, 0, 2, 3]) { const [p, y] = q[t]; this.P.push(p[0], y, p[1]); this.N.push(nx / l, 0, nz / l); this.C.push(k.r, k.g, k.b); }
    }
  }
  geometry(cx = 0, cy = 0, cz = 0) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.translate(-cx, -cy, -cz); return g;
  }
}
export const inset = (r, t) => { const c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]); return r.map(p => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1, k = Math.max(.35, 1 - t * 1.41 / d); return [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]; }); };

// ---- the noise of it: a rumble below the recorded crashes, and the groan of masonry before it goes
let noise = null;
export function rumble(ctx, x, z, seconds, strength = 1) {
  const a = ctx.audio; if (!a?.enabled || !a.context || !a.output) return;
  const ac = a.context, cam = ctx.camera.position, d = Math.hypot(cam.x - x, cam.z - z), loud = strength / (1 + (d / 90) ** 2); if (loud < .02) return;
  if (!noise || noise.sampleRate !== ac.sampleRate) { const len = ac.sampleRate * 3; noise = ac.createBuffer(1, len, ac.sampleRate); const s = noise.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { b = (b + (R() * 2 - 1) * .02) / 1.02; s[i] = b * 3.5; } }
  const src = ac.createBufferSource(), low = ac.createBiquadFilter(), gain = ac.createGain(), t = ac.currentTime; src.buffer = noise; src.loop = true; low.type = 'lowpass'; low.frequency.value = 190;
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(2.4 * loud, t + seconds * .16); gain.gain.setValueAtTime(2.4 * loud, t + seconds * .6); gain.gain.linearRampToValueAtTime(0, t + seconds);
  src.connect(low); low.connect(gain); gain.connect(a.output); src.start(t, R() * 2); src.stop(t + seconds); src.onended = () => gain.disconnect();
}

// ---- cracks that grow with every blow
let crackMaterial = null;
export function crack(ctx, def, hit) {
  const P = [], N = [], C = [], lift = ctx.geo.height?.(def.x, def.z) ?? 0, ring = def.ring(hit.y);
  // the face that was struck
  let side = 0, best = -2; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], nx = (a[0] + b[0]) / 2 - def.x, nz = (a[1] + b[1]) / 2 - def.z, d = (nx * hit.nx + nz * hit.nz) / (Math.hypot(nx, nz) || 1); if (d > best) { best = d; side = i; } });
  const point = (u, y, out) => { const r = def.ring(y), a = r[side], b = r[(side + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if (nx * (a[0] - def.x) + nz * (a[1] - def.z) < 0) { nx = -nx; nz = -nz; } const k = clamp(u / L, 0.02, .98); return [a[0] + (b[0] - a[0]) * k + nx * out, y, a[1] + (b[1] - a[1]) * k + nz * out, nx, nz]; };
  const a = ring[side], b = ring[(side + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u0 = clamp(((hit.x - a[0]) * (b[0] - a[0]) + (hit.z - a[1]) * (b[1] - a[1])) / L, .5, L - .5);
  for (let k = 0; k < 5; k++) {
    // (they start at the rim of the bite the rocket took, or they would hang in the air across it)
    let way = k / 5 * 6.28 + R(), u = clamp(u0 + Math.cos(way) * 1.5, .05, L - .05), y = Math.max(.6, hit.y + Math.sin(way) * 1.5), w = .11;
    for (let s = 0; s < 5 + R() * 9; s++) {
      way += (R() - .5) * 1.5; const u1 = clamp(u + Math.cos(way) * .55, .05, L - .05), y1 = Math.max(.3, y + Math.sin(way) * .65), l = Math.hypot(u1 - u, y1 - y) || 1, du = -(y1 - y) / l * w / 2, dy = (u1 - u) / l * w / 2;
      const q = [point(u + du, y + dy, .13), point(u - du, y - dy, .13), point(u1 - du, y1 - dy, .13), point(u1 + du, y1 + dy, .13)];
      for (const i of [0, 1, 2, 0, 2, 3]) { const p = q[i]; P.push(p[0], p[1], p[2]); N.push(p[3], 0, p[4]); C.push(.07, .045, .035); }
      u = u1; y = y1; w *= .86;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(P.length / 3).fill(4096 + lift), 1));
  crackMaterial ||= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const m = new THREE.Mesh(g, crackMaterial); m.userData.loose = true; m.layers.enableAll(); ctx.scene.add(m); return m;
}

// ---- the hole a blow leaves in the shaft, looking like the breach of a house: the same rim of layered masonry, broken
// plaster lips, cracks and half bricks (lib/breach-rim.js), round a ragged outline, with the dark of the wall behind.
// Only drawing: what stops one stays (a tower has no room behind, and nobody walks into it), and nothing is counted here.
// h: { x, y, z, nx, nz } on the face. Keeps it inside the face, so that nothing is left in the air round a corner.
const DEPTH = .55, PROUD = .04;
let rimMat = null, biteSeq = 0;
export function bite(ctx, def, h, bites) {
  const ring = def.ring(h.y); let side = 0, near = 1e9, U = 0, L = 1;
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, u = clamp(((h.x - a[0]) * dx + (h.z - a[1]) * dz) / l, 0, l), d = Math.hypot(h.x - a[0] - dx / l * u, h.z - a[1] - dz / l * u); if (d < near) { near = d; side = i; U = u; L = l; } });
  const A = ring[side], B = ring[(side + 1) % ring.length], half = Math.min(1.35, L * .36), u = clamp(U, half * 1.2, Math.max(half * 1.2, L - half * 1.2));
  const x = A[0] + (B[0] - A[0]) * u / L, z = A[1] + (B[1] - A[1]) * u / L, tall = half * (.85 + R() * .25), y = clamp(h.y, .7, def.H - tall - .2);
  const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
  let nx = tz, nz = -tx; if (nx * (x - def.x) + nz * (z - def.z) < 0) { nx = -nx; nz = -nz; }
  // a second blow on the same spot: the hole is there already
  if (bites.some(q => Math.hypot(q.hole.x - x, q.hole.z - z) < half * .7 && Math.abs(q.hole.y - y) < tall * .7)) return null;
  const hole = { x, y, z, nx, nz, a: half, b: tall, low: Math.max(.04, y - tall * 1.25), k: 2, phase: x * 1.7 + z + y, front: .8, back: .6 };
  addHole(hole);

  // the outline the shader cuts, in (along the face, up), chipped a little inwards so that no gap shows round it
  const polygon = Array.from({ length: 30 }, (_, i) => {
    const t = i / 30 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = Math.sqrt(jag(t, hole.phase)) * (1 - .07 * R());
    // (the shader mirrors the along-the-face axis when the face runs the other way)
    const way = tx * -nz + tz * nx < 0 ? -1 : 1;
    return [u + way * c * r * half, Math.max(hole.low, y + s * r * tall)];
  });
  const rim = rimGeometry({ id: `tower:${def.id}:${++biteSeq}`, a: A, b: B, nx, nz, y0: 0, y1: def.H, thickness: DEPTH, meta: { material: 'brick' } },
    [{ polygon, through: true }], false, { lo: -DEPTH, hi: PROUD, front: PROUD, back: -DEPTH }, { maxTriangles: 7000 });
  const P = rim ? Array.from(rim.attributes.position.array) : [], N = rim ? Array.from(rim.attributes.normal.array) : [], C = rim ? Array.from(rim.attributes.color.array) : [];
  rim?.dispose();
  // the dark inside of the wall, at the far end
  const back = (pu, py) => { P.push(A[0] + tx * pu - nx * DEPTH, py, A[1] + tz * pu - nz * DEPTH); N.push(nx, 0, nz); C.push(.045, .028, .02); };
  const turn = tz * nx - tx * nz;      // which way the outline must run to face out
  polygon.forEach((p, i) => { const q = polygon[(i + 1) % polygon.length], forward = ((p[0] - u) * (q[1] - y) - (p[1] - y) * (q[0] - u)) * turn < 0;
    back(u, y); back(...(forward ? p : q)); back(...(forward ? q : p)); });
  // the shaft leans and narrows: every vertex follows the face at its own height
  const out = (py) => { const r = def.ring(clamp(py, 0, def.H)), a = r[side], b = r[(side + 1) % r.length]; return ((a[0] + b[0]) / 2) * nx + ((a[1] + b[1]) / 2) * nz; };
  const at = out(y);
  for (let i = 0; i < P.length; i += 3) { const d = out(P[i + 1]) - at; P[i] += nx * d; P[i + 2] += nz * d; }
  const lift = ctx.geo.height?.(def.x, def.z) ?? 0, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(P.length / 3).fill(4096 + lift), 1));
  if (!rimMat) { rimMat = rimMaterial(null).clone(); rimMat.defines = { ...rimMat.defines, NO_BREACH: '' }; }      // or the hole would take its own rim
  const mesh = new THREE.Mesh(g, rimMat); mesh.userData.loose = true; mesh.layers.enableAll(); ctx.scene.add(mesh);
  const made = { hole, mesh };
  bites.push(made);
  // (one already part of the broken wall stays with it)
  const loose = bites.filter(q => !q.baked); if (loose.length > 8) { unbite(ctx, loose[0]); bites.splice(bites.indexOf(loose[0]), 1); }
  ctx.shadowsDirty = true; return made;
}
export function unbite(ctx, q) {
  removeHole(q.hole); ctx.scene.remove(q.mesh); q.mesh.geometry.dispose();
  ctx.shadowsDirty = true;
}
export { prewarmShatter };
