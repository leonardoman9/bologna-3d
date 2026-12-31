import * as THREE from 'three';
import { createPhysics } from './physics.js';
import { top } from './treads.js';
import { SlabSupports } from './debris-support.js';
// Broken pieces that are solid: boards, legs, shards, lumps of plaster. Each one is a rigid body in the shared world (lib/physics.js),
// drawn as a scaled broken lump (four shapes, one instanced draw call each per set). The set is capped (the oldest is reused), and a piece shrinks away after a while.
// Coordinates are flat (y = height above the local ground). Nothing is allocated while pieces move.
// Three tiers share the same pools: big rigid pieces (balconies, window frames, big fragments: Pieces large), a capped
// physics pool for bricks and medium fragments (Pieces medium), and recycled instanced specks for dust and splinters that
// never collide with each other but still rest on (or fall through an opened) floor.
const FADE = 1.2, SHAPES = 4;
// Debris bodies belong to group 4 and collide only with the world (group 1): pieces never fight each other, so a burst
// never explodes itself apart and the solver stays cheap. They still rest on ground, walls, steps and movers.
export const DEBRIS_GROUPS = (4 << 16) | 1;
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
const slabManagers = new WeakMap();
const slabHelpers = {
  store: ctx => slabStoreOf(ctx), isSlab: s => isSlabRecord(s), intact: (ctx, s, x, z) => slabIntactFast(ctx, s, x, z),
  supportTop: (ctx, x, z, y) => supportTopAt(ctx, x, z, y), findSupport: (ctx, x, z, top) => findSupportSlab(ctx, x, z, top),
};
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

// ---- deterministic helpers: debris is seeded by where the damage is, not by the wall centre or a stale global RNG
export const hash01 = (x, y = 0, z = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
export function hashString(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
export function seededRng(seed) {
  let s = typeof seed === 'string' ? hashString(seed) : (seed >>> 0) || 1;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const packSeed = (x, y, z, salt = 0) => (Math.imul(Math.round(x * 97) | 0, 73856093) ^ Math.imul(Math.round(y * 53) | 0, 19349663) ^ Math.imul(Math.round(z * 89) | 0, 83492791) ^ salt) >>> 0;

// ---- polygon / frame helpers (no dependency on block A/B code, works with records and geometry wrappers)
export function ringOf(poly) {
  if (!Array.isArray(poly) || !poly.length) return [];
  if (typeof poly[0] === 'number') { const out = []; for (let i = 0; i + 1 < poly.length; i += 2) out.push([poly[i], poly[i + 1]]); return out; }
  if (typeof poly[0][0] === 'number') return poly;
  return ringOf(poly[0]);
}
export function inRing(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / ((b[1] - a[1]) || 1e-12) + a[0]) c = !c;
  }
  return c;
}
export function polyBounds(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0;
  for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); cx += p[0]; cy += p[1]; }
  const n = pts.length || 1;
  return { x0, y0, x1, y1, cu: cx / n, cv: cy / n, w: x1 - x0, h: y1 - y0 };
}
export function surfaceFrame(s) {
  if (!s) return null;
  if (s._tx != null && s._ox != null && s._len != null) return { ax: s._ox, az: s._oz, tx: s._tx, tz: s._tz, nx: s.nx ?? s._tz, nz: s.nz ?? -s._tx, len: s._len };
  const A = Array.isArray(s.a) ? s.a : (s.a && Number.isFinite(s.a.x) ? [s.a.x, s.a.z ?? s.a.y ?? 0] : null);
  const B = Array.isArray(s.b) ? s.b : (s.b && Number.isFinite(s.b.x) ? [s.b.x, s.b.z ?? s.b.y ?? 0] : null);
  if (A && B) {
    const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
    return { ax: A[0], az: A[1], tx, tz, nx: Number.isFinite(s.nx) ? s.nx : tz, nz: Number.isFinite(s.nz) ? s.nz : -tx, len: s.L ?? s._len ?? L };
  }
  return null;
}
export const isSlabRecord = s => !!(s && (s._isSlab || (s.polygon && !(s.a && s.b))));
export function tagFromSurface(s) {
  if (!s) return null;
  const ones = [s.buildingRef, s.building, ...(Array.isArray(s.owners) ? s.owners : [])];
  for (const o of ones) { if (!o) continue; if (typeof o === 'string') return o; if (typeof o === 'object' && Array.isArray(o.p)) return 'b:' + o.p[0].map(p => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100)).join(';'); if (typeof o === 'object' && o.id != null) return String(o.id); }
  return null;
}

// Resolve where an opening actually is in world coordinates (wall local u,y -> world x,y,z; slab polygon -> world x,z at slab top).
export function openingFrame(opening, surface, damage = null, opts = {}) {
  const raw = opening?.polygon ?? opening?.points ?? opening?.poly ?? opening;
  const pts = ringOf(raw);
  const b = pts.length ? polyBounds(pts) : { cu: opening?.u ?? 0, cv: opening?.y ?? 0, w: 0, h: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
  const slab = opts.slab ?? isSlabRecord(surface) ?? !!opening?.slabId;
  const fr = slab ? null : surfaceFrame(surface);
  let x, y, z, tx = 1, tz = 0, nx = 0, nz = 1, ny = 0, halfU = b.w / 2, halfV = slab ? b.h / 2 : b.h / 2;
  if (slab) {
    x = b.cu; z = b.cv; y = Number.isFinite(opts.y) ? opts.y : (Number.isFinite(surface?.y1) ? surface.y1 : (Number.isFinite(surface?.top) ? surface.top : 0));
    nx = 0; nz = 0; ny = 1; tx = 1; tz = 0;
  } else if (fr) {
    x = fr.ax + fr.tx * b.cu; z = fr.az + fr.tz * b.cu; y = b.cv;
    tx = fr.tx; tz = fr.tz; nx = fr.nx; nz = fr.nz;
  } else if (Number.isFinite(opening?.x) && Number.isFinite(opening?.z)) {
    x = opening.x; y = opening.y ?? b.cv; z = opening.z;
  } else {
    // no surface frame at all: the polygon itself must be world x,z (defensive fallback)
    x = b.cu; z = b.cv; y = Number.isFinite(opening?.y) ? opening.y : 0;
  }
  const evs = damage?.events || [];
  const last = evs.length ? evs[evs.length - 1] : null;
  const dir = opts.dir || last?.dir || opening?.dir || null;
  return { x, y, z, u: b.cu, v: b.cv, tx, tz, nx, nz, ny, halfU, halfV, pts, slab, dir, event: last };
}

// Resolve where a damage event hit (never the centre of the wall unless the event itself says so).
export function eventFrame(ev, surface, opts = {}) {
  const h = ev?.hit || ev || {};
  const slab = opts.slab ?? isSlabRecord(surface) ?? (h.kind === 'slab' || ev?.slab);
  const fr = slab ? null : surfaceFrame(surface);
  let x = Number.isFinite(h.x) ? h.x : (Number.isFinite(ev?.x) ? ev.x : NaN);
  let z = Number.isFinite(h.z) ? h.z : (Number.isFinite(ev?.z) ? ev.z : NaN);
  let y = Number.isFinite(h.y) ? h.y : (Number.isFinite(ev?.y) ? ev.y : NaN);
  let u = Number.isFinite(ev?.u) ? ev.u : (Number.isFinite(h.t) && fr ? h.t * fr.len : NaN);
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    if (fr && Number.isFinite(u)) { x = fr.ax + fr.tx * u; z = fr.az + fr.tz * u; }
    else if (fr) { x = fr.ax + fr.tx * fr.len / 2; z = fr.az + fr.tz * fr.len / 2; }
    else { x = 0; z = 0; }
  }
  if (!Number.isFinite(y)) y = slab ? (Number.isFinite(surface?.y1) ? surface.y1 : 0) : 1;
  const dir = ev?.dir || h.dir || opts.dir || null;
  const nx = slab ? 0 : (fr?.nx ?? 0), nz = slab ? 0 : (fr?.nz ?? 0), ny = slab ? 1 : 0;
  return { x, y, z, u, v: y, tx: fr?.tx ?? 1, tz: fr?.tz ?? 0, nx, nz, ny, slab, dir, hit: h };
}

// Where a fragment actually is: bounds/centre delivered by geometry B, never the centre of the wall.
export function fragmentFrame(f) {
  if (!f) return null;
  let bd = f.bounds, c = f.centre;
  if ((!bd || !c) && f.geometry?.attributes?.position) {
    const P = f.geometry.attributes.position; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (Number.isFinite(x0)) { bd = { x0, x1, y0, y1, z0, z1 }; c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; }
  }
  if (!bd || !c) return null;
  const w = Math.max(.04, bd.x1 - bd.x0), h = Math.max(.03, bd.y1 - bd.y0), d = Math.max(.04, bd.z1 - bd.z0);
  return { x: c[0], y: c[1], z: c[2], w, h, d, volume: w * h * d };
}
const DENSITY = { glass: 1500, window: 1500, ceramic: 1600, wood: 650, shutter: 650, sill: 1700, metal: 5000, railing: 4000, cloth: 250, stone: 1800, balcony: 1700, default: 1700 };
function materialForKind(kind) {
  const k = String(kind || '').toLowerCase();
  if (/balcon|sill|stone|concrete/.test(k)) return 'stone';
  if (/shutter|door|window|frame|infiss|serrand/.test(k)) return 'wood';
  if (/rail|metal|gate/.test(k)) return 'metal';
  if (/glass|ceramic|vase/.test(k)) return 'ceramic';
  if (/cloth|awning/.test(k)) return 'cloth';
  return 'stone';
}

const BRICKS = [0x8a4a33, 0x9a6344, 0x7a3f2c, 0x6f4b3a, 0xa27054];

export class Pieces {
  // max = [quality 0, 1, 2]
  constructor(ctx, max = [24, 40, 64], opt = {}) {
    this.ctx = ctx; this.max = max; const n = max[2];
    shapes ||= Array.from({ length: SHAPES }, (_, k) => lump(k + 1)); material ||= grain();
    this.mesh = new THREE.Group(); ctx.scene?.add(this.mesh);
    this.parts = shapes.map(g => { const m = new THREE.InstancedMesh(g, material, Math.ceil(n / SHAPES)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.layers.enableAll(); m.receiveShadow = true; m.count = 0; m.visible = false; m.setColorAt(0, new THREE.Color()); this.mesh.add(m); return m; });
    this.slots = Array.from({ length: n }, (_, i) => ({ i, on: false, body: null, x: 0, y: 0, z: 0, yaw: 0, sx: 1, sy: 1, sz: 1, mass: 0, age: 0, life: 0, fade: 1, tag: null, box: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } }, last: new Float32Array(16), pose: new Float32Array(16), restQ: new Float64Array(4), rx: 0, ry: 0, rz: 0, floorRest: false, supportSlab: null, restSupport: 0, floorViaSpaces: false }));
    this.groups = opt.groups ?? DEBRIS_GROUPS;
    this.phys = createPhysics(ctx, (x, z) => !!ctx.geo?.inBuilding?.(x, z), n);
    this.phys.onRest = b => {
      const s = b.o; this.write(b); s.body = null;
      s.rx = b.px; s.ry = b.py; s.rz = b.pz;
      this.phys.matrix(b, s.pose, 0);
      if (b.q && s.restQ) for (let k = 0; k < 4; k++) s.restQ[k] = b.q[k];
      const sup = supportTopAt(ctx, b.px, b.pz, b.py + .35);
      s.restSupport = sup;
      s.floorRest = b.py >= sup - .06 && b.py <= sup + .75;
      s.supportSlab = s.floorRest ? findSupportSlab(ctx, b.px, b.pz, sup) : null;
      s.floorViaSpaces = s.floorRest && !s.supportSlab && sup > .05;
      if (Math.max(s.sx, s.sy, s.sz) < .16) ctx.physics?.forget(s);    // crumbs need not stay solid once they lie still
    };
    this.phys.onWake = b => { b.o.body = b; b.o.floorRest = false; b.o.supportSlab = null; b.o.restSupport = 0; b.o.floorViaSpaces = false; this.slabDirty = true; this.slabActive = true; };
    this.opt = { restitution: .2, friction: .8, groups: this.groups, debris: true }; this.live = 0; this.probeT = 0; this.slabTimer = 0; this.slabDirty = true; this.slabActive = false;
    let sm = slabManagers.get(ctx); if (!sm) { sm = new SlabSupports(ctx, slabHelpers); slabManagers.set(ctx, sm); }
    this.slabSupport = sm; sm.track(this);
    this.gen = 1; this.seenFrag = new WeakMap(); this.seenIds = new Map();
  }
  // a piece of size w×h×d centred on (x, y, z)
  add(x, y, z, yaw, w, h, d, mass, color, vx, vy, vz, mat = 'stone', tag = null) {
    const cap = this.max[this.ctx.quality] ?? this.max[2]; let s = null;
    for (let i = 0; i < cap; i++) { const q = this.slots[i]; if (!q.on) { s = q; break; } if (!s || q.age > s.age) s = q; }
    this.drop(s); if (!s.on) this.live++; s.on = true; s.age = 0; s.fade = 1; s.life = 22 + Math.random()*14; s.tag = tag;
    this.slabDirty = true; this.slabActive = true;
    s.sx = w; s.sy = h; s.sz = d; s.mass = mass; s.x = x; s.z = z; s.y = Math.max(0, y - h/2); s.yaw = yaw; s.mat = mat; s.rx = x; s.ry = s.y; s.rz = z;
    s.floorRest = false; s.supportSlab = null; s.restSupport = 0; s.floorViaSpaces = false; s.m = null; s.q = null;
    const B = s.box; B.min.x = -w/2; B.max.x = w/2; B.min.y = -h/2; B.max.y = h/2; B.min.z = -d/2; B.max.z = d/2;
    // Pool.add creates the body at o.y + box centre; draw and physics must start at the same centre (y), not half a piece lower
    const bottom = s.y; s.y = bottom + h/2;
    const R = Math.random, b = s.body = this.phys.add(s, B, mass, vx, vy, vz, (R()-.5)*9, (R()-.5)*7, (R()-.5)*9, this.opt);
    s.y = bottom; b.py = bottom + h/2 + .01;
    const m = this.parts[s.i % SHAPES], at = s.i / SHAPES | 0; m.count = Math.max(m.count, at+1); m.visible = true; m.setColorAt(at, color); m.instanceColor.needsUpdate = true; this.write(b); return s;
  }
  // remove every live piece whose tag matches (e.g. a building put back whole by mend): no ghost debris
  clearWhere(pred) {
    if (typeof pred !== 'function') return 0;
    let n = 0;
    for (const s of this.slots) {
      if (!s.on || !pred(s.tag)) continue;
      this.drop(s); s.on = false; s.age = 0; s.fade = 0; s.life = 0; s.tag = null; s.floorRest = false; s.supportSlab = null; s.restSupport = 0; s.floorViaSpaces = false;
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
    this.slabDirty = true;
    if (!this.live) { this.slabSupport.release(this); this.slabDirty = false; this.slabActive = false; }
    this.gen++;
    if (this.seenIds.size > 512) this.seenIds.clear();
    return n;
  }
  // takes the body and the resting collider of a slot out of the world
  drop(s) { const b = s.body; if (b?.on && b.o === s) { const f = this.phys.onRest; this.phys.onRest = null; this.phys.sleep(b); this.phys.onRest = f; } s.body = null; s.floorRest = false; s.supportSlab = null; s.floorViaSpaces = false; this.slabDirty = true; if (this.live) this.slabActive = true; this.ctx.loose?.forget(s); this.ctx.physics?.forget(s); }
  // bring a resting piece back to life at the exact pose where it lay (fixed collider -> dynamic)
  wakeSlot(s) {
    if (!s || !s.on || s.body) return false;
    const L = this.ctx.loose, e = L?.entries?.get?.(s);
    if (e && e.pool === this.phys && e.o === s) { const b = L.wake(e); if (b) { s.body = b; s.floorRest = false; s.supportSlab = null; s.restSupport = 0; s.floorViaSpaces = false; this.slabDirty = true; this.slabActive = true; return true; } }
    // tiny crumbs are not listed by Loose: rebuild the body from the saved resting pose
    s.m = s.pose; s.q = s.restQ;
    let b = null;
    try { b = this.phys.add(s, s.box, s.mass || 1, 0, 0, 0, 0, 0, 0, this.opt); } catch { b = null; }
    s.m = null; s.q = null; s.floorRest = false; s.supportSlab = null; s.restSupport = 0; s.floorViaSpaces = false;
    if (b) { b.o = s; s.body = b; this.slabDirty = true; this.slabActive = true; return true; }
    return false;
  }
  // support disappeared under resting pieces (slab/wall break): wake those near (x,z), optionally only on floor y
  wakeWhere(x, z, r = 2, y = null, tol = .8) {
    let n = 0; const r2 = r * r;
    for (const s of this.slots) {
      if (!s.on) continue;
      if (s.body) {
        const b = s.body; if (!b.on) continue;
        const dx = b.px - x, dz = b.pz - z;
        if (dx * dx + dz * dz <= r2 && (y == null || Math.abs(b.py - y) <= tol + 1)) { b.rb?.wakeUp?.(); b.calm = 0; }
        continue;
      }
      if (s.fade !== 1) continue;
      const dx = s.rx - x, dz = s.rz - z;
      if (dx * dx + dz * dz > r2) continue;
      if (y != null) { const top = s.supportSlab?.y1 ?? s.restSupport ?? s.ry; if (Math.abs(top - y) > tol && Math.abs(s.ry - y) > tol + .3) continue; }
      if (this.wakeSlot(s)) n++;
    }
    return n;
  }
  probeResting() {
    const ctx = this.ctx, store = slabStoreOf(ctx);
    for (const s of this.slots) {
      if (!s.on || s.body || !s.floorRest || s.fade !== 1) continue;
      let lost = false;
      if (s.supportSlab) {
        let rec = s.supportSlab;
        if (store && typeof store.get === 'function') { try { rec = store.get(s.supportSlab.id); } catch { rec = null; } }
        if (!rec) lost = true;                               // record gone (restore/stream): old slab is no longer there
        else {
          const top = Number.isFinite(rec.y1) ? rec.y1 : (Number.isFinite(rec.top) ? rec.top : NaN);
          if (!Number.isFinite(top) || Math.abs(top - s.restSupport) > .1) lost = true;
          else if (!slabIntactFast(ctx, rec, s.rx, s.rz)) lost = true;
        }
      } else if (s.floorViaSpaces) {
        const sup = supportTopAt(ctx, s.rx, s.rz, s.restSupport + .3);
        if (Math.abs(sup - s.restSupport) > .12) lost = true;
      }
      if (lost) {
        // re-find the current support under the piece (a lower intact slab after a hole, or the street)
        const sup = supportTopAt(ctx, s.rx, s.rz, s.ry + .35);
        if (sup > .05) s.supportSlab = findSupportSlab(ctx, s.rx, s.rz, sup); else s.supportSlab = null;
        s.floorViaSpaces = false;
        this.wakeSlot(s);
      }
    }
  }
  write(b) { const s = b.o, m = this.parts[s.i % SHAPES], a = m.instanceMatrix.array, j = (s.i / SHAPES | 0)*16; this.phys.matrix(b, a, j); for (let k = 0; k < 3; k++) { a[j+k] *= s.sx; a[j+4+k] *= s.sy; a[j+8+k] *= s.sz; } for (let k = 0; k < 16; k++) s.last[k] = a[j+k]; m.instanceMatrix.needsUpdate = true; }
  update(dt) {
    // periodic refresh only while something is actually moving; changed slabs are refreshed by the listener/preStep
    if (this.slabDirty || (this.slabActive && this.phys.count > 0 && (this.slabTimer += dt) >= .15)) {
      this.slabSupport.sync(this);
      this.slabDirty = false; this.slabTimer = 0;
      if (!this.live) { this.slabSupport.release(this); this.slabDirty = false; this.slabActive = false; }
    }
    if (this.phys.count) { this.phys.step(dt);
      for (const b of this.phys.bodies) if (b.on) this.write(b); }
    if (this.live) {
      this.probeT += dt;
      if (this.probeT >= .15) { this.probeT = 0; this.probeResting(); }
    }
    if (!this.live) return;
    for (const s of this.slots) { if (!s.on) continue; s.age += dt; const left = s.life - s.age; if (left > FADE) continue;
      if (s.fade === 1) this.drop(s);
      const k = s.fade = Math.max(0, left/FADE), part = this.parts[s.i % SHAPES], a = part.instanceMatrix.array, j = (s.i / SHAPES | 0)*16, m = s.last;
      if (left <= 0) {
        for (let c = 0; c < 16; c++) a[j+c] = 0;
        part.instanceMatrix.needsUpdate = true;
        s.on = false; s.fade = 0; s.age = 0; s.life = 0; s.tag = null; s.body = null; s.floorRest = false; s.supportSlab = null; s.floorViaSpaces = false;
        if (!--this.live) { for (const p of this.parts) { p.count = 0; p.visible = false; } this.slabSupport.release(this); this.slabDirty = false; this.slabActive = false; }
        continue;
      }
      // shrink around the local support point: keep the bottom of the box where it rests instead of pulling it to y=0
      const ext = .5 * (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]));
      for (let c = 0; c < 12; c++) a[j+c] = m[c]*k;
      a[j+12] = m[12]; a[j+13] = m[13] - (1 - k) * ext; a[j+14] = m[14]; a[j+15] = 1;
      part.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- debris from the actual damage: opening contour, event hit point, or B's attachment fragment ----------------
  // Bricks, plaster and glass from an opening polygon (wall local u,y or slab world x,z).
  addFromOpening(opening, damage, surface, opts = {}) {
    if (!opening) return [];
    const fr = openingFrame(opening, surface, damage, opts);
    const rng = seededRng(hashString(`${surface?.id || ''}|${opening.id || ''}|${fr.x.toFixed(2)},${fr.y.toFixed(2)},${fr.z.toFixed(2)}`));
    const q = [.45, .7, 1][this.ctx.quality] ?? 1;
    const pts = fr.pts.length ? fr.pts : [[0, 0]];
    const spanU = Math.max(.25, fr.halfU || .5), spanV = Math.max(.15, fr.halfV || .3);
    const count = Math.min(opts.max ?? 26, Math.max(1, Math.round((opts.count ?? (8 + pts.length * .7)) * q)));
    const strength = opts.strength ?? (damage?.events?.at(-1)?.blast ? 2.2 : 1);
    const col = new THREE.Color(), dust = new THREE.Color(0xb3a58e), out = [];
    const dir = fr.dir;
    // outward push: back along the projectile if known, otherwise along the surface normal
    let px = fr.nx, pz = fr.nz;
    if (dir && (Number.isFinite(dir.x) || Number.isFinite(dir.z))) { px = -dir.x * .75 + fr.nx * .35; pz = -dir.z * .75 + fr.nz * .35; const l = Math.hypot(px, pz) || 1; px /= l; pz /= l; }
    if (fr.slab) { px = 0; pz = 0; }
    // unilateral spawn side: clear of the wall collider and of the piece's own worst-case yawed footprint
    let sx = fr.nx, sz = fr.nz; const sl = Math.hypot(sx, sz);
    if (fr.slab) { sx = sz = 0; } else if (sl > 1e-4) { sx /= sl; sz /= sl; }
    const th = Number.isFinite(surface?.thickness) && surface.thickness > 0 ? surface.thickness : .42;
    const inPoly = pts.length >= 3;
    for (let i = 0; i < count; i++) {
      const k = rng();
      const big = i === 0 || (i > 1 && k < .14), mid = i === 1 || (!big && k < .55);
      const w = big ? .42 : mid ? .25 : .1 + rng() * .07, h = big ? .16 : .065, d = .12;
      const along = (rng() - .5) * 1.2;
      let uu = fr.u + (rng() - .5) * 2 * spanU, vv = fr.v + (rng() - .5) * 2 * spanV, inside = false;
      if (inPoly) for (let t = 0; t < 5; t++) {
        const cu = fr.u + (rng() - .5) * 2 * spanU, cv = fr.v + (rng() - .5) * 2 * spanV;
        if (inRing(cu, cv, pts)) { uu = cu; vv = cv; inside = true; break; }
      }
      if (inPoly && !inside) { uu = fr.u; vv = fr.v; }
      let x, y, z;
      if (fr.slab) {
        x = inPoly ? uu : fr.x + (rng() - .5) * 2 * spanU;
        z = inPoly ? vv : fr.z + (rng() - .5) * 2 * spanV;
        y = fr.y + h * .5 + .04 + rng() * .05;      // body centre clear above the slab top
      } else {
        const off = th * .5 + .03 + .5 * Math.hypot(w, d) + rng() * .04;
        x = fr.x + fr.tx * (uu - fr.u) + sx * off;
        z = fr.z + fr.tz * (uu - fr.u) + sz * off;
        y = Math.max(h * .5 + .03, vv);
      }
      const push = dir ? .6 + rng() * 2.2 * strength : (fr.slab ? 0 : .5 + rng() * 2.2 * strength);
      const vx = px * push + fr.tx * along + (rng() - .5) * .6;
      const vz = pz * push + fr.tz * along + (rng() - .5) * .6;
      const vy = fr.slab ? .6 + rng() * 1.8 * strength : (rng() - .25) * 1.6 * strength;
      col.setHex(BRICKS[(rng() * BRICKS.length) | 0]); if (rng() < .25) col.setHex(0xc4a98a); col.lerp(dust, rng() * rng() * .6);
      const s = this.add(x, y, z, rng() * 6.28, w, h, d, Math.max(.15, w * h * d * 1800), col, vx, vy, vz, 'stone', opts.tag ?? tagFromSurface(surface));
      if (s) { s.life = opts.life ?? (420 + rng() * 240); out.push(s); }
    }
    return out;
  }
  // Debris from a damage event, at the event's own hit point/t when present (not at the middle of the wall).
  addFromEvent(ev, surface, opts = {}) {
    if (!ev) return [];
    const fr = eventFrame(ev, surface, opts);
    const rng = seededRng(packSeed(fr.x, fr.y, fr.z, hashString(String(ev.id ?? ev.source ?? '')) & 0xffff));
    const q = [.45, .7, 1][this.ctx.quality] ?? 1;
    const power = opts.power ?? ev.structural ?? ev.power ?? 4000;
    const count = Math.min(opts.max ?? 28, Math.max(1, Math.round((opts.count ?? (4 + Math.min(24, power / 1800))) * q)));
    const strength = opts.strength ?? (ev.blast ? 2.2 : 1.2);
    const col = new THREE.Color(), dust = new THREE.Color(0xb3a58e), out = [];
    const dir = fr.dir;
    let px = fr.nx, pz = fr.nz;
    if (dir && (Number.isFinite(dir.x) || Number.isFinite(dir.z))) { px = -dir.x * .75 + fr.nx * .35; pz = -dir.z * .75 + fr.nz * .35; const l = Math.hypot(px, pz) || 1; px /= l; pz /= l; }
    if (fr.slab) { px = 0; pz = 0; }
    let sx = fr.nx, sz = fr.nz; const sl = Math.hypot(sx, sz);
    if (fr.slab) { sx = sz = 0; } else if (sl > 1e-4) { sx /= sl; sz /= sl; }
    const th = Number.isFinite(surface?.thickness) && surface.thickness > 0 ? surface.thickness : .2;
    const span = Math.min(1.1, .35 + Math.sqrt(Math.max(0, power)) / 180);
    for (let i = 0; i < count; i++) {
      const k = rng();
      const big = i === 0 || (i > 1 && k < .16), mid = i === 1 || (!big && k < .58);
      const w = big ? .4 : mid ? .24 : .09 + rng() * .07, h = big ? .15 : .06, d = .12;
      const du = (rng() - .5) * 2 * span, dv = (rng() - .5) * 1.4;
      const side = (rng() - .5) * 1.1;
      let x, y, z;
      if (fr.slab) {
        x = fr.x + du;
        z = fr.z + (rng() - .5) * 1.2 * span;
        y = fr.y + h * .5 + .04 + rng() * .06;
      } else {
        const off = th * .5 + .03 + .5 * Math.hypot(w, d) + rng() * .04;
        x = fr.x + fr.tx * du + sx * off;
        z = fr.z + fr.tz * du + sz * off;
        y = Math.max(h * .5 + .03, fr.y + dv);
      }
      const push = .6 + rng() * 2.4 * strength;
      const vx = px * push + fr.tx * side + (rng() - .5) * .8;
      const vz = pz * push + fr.tz * side + (rng() - .5) * .8;
      const vy = fr.slab ? .7 + rng() * 2 * strength : .5 + rng() * 1.8 * strength;
      col.setHex(BRICKS[(rng() * BRICKS.length) | 0]); col.lerp(dust, rng() * rng() * .5);
      const s = this.add(x, y, z, rng() * 6.28, w, h, d, Math.max(.15, w * h * d * 1800), col, vx, vy, vz, 'stone', opts.tag ?? tagFromSurface(surface));
      if (s) { s.life = opts.life ?? (420 + rng() * 240); out.push(s); }
    }
    return out;
  }
  // A fragment delivered by B (sill, shutter, window frame, balcony): one piece at its real bounds, never twice.
  addFromFragment(f, opts = {}) {
    if (!f) return null;
    const key = f.id ?? f.attachmentId ?? null;
    if (key != null) {
      if (this.seenIds.get(key) === this.gen) return null;
      this.seenIds.set(key, this.gen);
      if (this.seenIds.size > 512) for (const k of this.seenIds.keys()) { if (this.seenIds.size <= 256) break; this.seenIds.delete(k); }
    } else { if (this.seenFrag.get(f) === this.gen) return null; this.seenFrag.set(f, this.gen); }
    const fr = fragmentFrame(f); if (!fr) return null;
    if (fr.volume > (opts.maxVolume ?? 8)) return null;
    const kind = String(f.kind || 'fragment');
    const mat = materialForKind(kind);
    let col = f.material?.color || opts.color || null;
    if (!col && f.geometry?.attributes?.color) { const a = f.geometry.attributes.color; col = new THREE.Color().setRGB(a.getX(0), a.getY(0), a.getZ(0)); }
    if (!col) col = new THREE.Color(0xb3a58e); else if (col.isColor) col = col.clone();
    const density = DENSITY[kind] ?? DENSITY[mat] ?? DENSITY.default;
    const mass = Math.max(.25, Math.min(opts.maxMass ?? 320, fr.volume * density));
    const rng = seededRng(packSeed(fr.x, fr.y, fr.z, hashString(String(key ?? kind)) & 0xffff));
    const vx = opts.vx ?? (rng() - .5) * 1.6, vy = opts.vy ?? .2 + rng() * .8, vz = opts.vz ?? (rng() - .5) * 1.6;
    const s = this.add(fr.x, fr.y, fr.z, rng() * 6.28, fr.w, fr.h, fr.d, mass, col, vx, vy, vz, mat, opts.tag ?? null);
    if (s) { s.life = opts.life ?? (150 + rng() * 120); s.kind = kind; }
    return s;
  }
  // forget fragment ids of restored buildings (they may fall again after a new blow)
  forgetFragments(pred) {
    if (typeof pred !== 'function') { this.seenIds.clear(); this.gen++; return; }
    for (const [id, gen] of [...this.seenIds]) if (pred(id)) this.seenIds.delete(id);
  }
}

// ---- tiny decorative debris: recycled instanced specks, no rigid bodies, never collide with each other, but they do
// fall onto present floors (respecting opened slabs) and rest there. One draw call, fixed slots, no allocation per frame.
function speckGeometry() {
  const base = new THREE.TetrahedronGeometry(.09), g = base.index ? base.toNonIndexed() : base;
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * (1.1 + .2 * Math.sin(y * 31)), y * .7, z * (1.1 + .2 * Math.cos(x * 29))); }
  g.computeVertexNormals(); return g;
}
const slabOpeningsOf = (ctx, slab) => {
  const out = [];
  if (Array.isArray(slab?.holes)) for (const h of slab.holes) if (h) out.push(h);
  const store = ctx?.damageStore || ctx?.breach?.store || ctx?.store || ctx?.inject?.store || null;
  let d = null;
  try { d = store?.damage?.(slab?.id) || null; } catch { d = null; }
  if (d?.openings) for (const o of d.openings) out.push(o?.polygon ?? o);
  if (ctx?.spaces?.openingsFor && !d) { try { const ops = ctx.spaces.openingsFor(slab.id); if (Array.isArray(ops)) for (const o of ops) out.push(o?.polygon ?? o); } catch {} }
  return out;
};
const pointInSlab = (slab, x, z) => {
  const poly = slab?.polygon || slab?.p;
  if (!poly || !Array.isArray(poly) || !poly.length) return false;
  const rings = typeof poly[0]?.[0] === 'number' ? [poly] : Array.isArray(poly[0]) && Array.isArray(poly[0][0]) ? poly : [];
  if (!rings.length || !inRing(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (inRing(x, z, rings[i])) return false;
  return true;
};
const slabStoreOf = ctx => ctx?.damageStore || ctx?.breach?.store || ctx?.store || ctx?.inject?.store || null;
// Allocation-free polygon membership (point rings, flat coordinate arrays, or polygon with holes).
function inPolyShape(x, z, poly) {
  if (!Array.isArray(poly) || !poly.length) return false;
  const a = poly[0];
  if (typeof a === 'number') {
    let c = false;
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      const ax = poly[i], az = poly[i + 1], bx = poly[j], bz = poly[j + 1];
      if (((az > z) !== (bz > z)) && x < (bx - ax) * (z - az) / ((bz - az) || 1e-12) + ax) c = !c;
    }
    return c;
  }
  if (Array.isArray(a) && typeof a[0] === 'number') return inRing(x, z, poly);
  if (!Array.isArray(a) || !Array.isArray(a[0])) return false;
  if (!inRing(x, z, poly[0])) return false;
  for (let i = 1; i < poly.length; i++) if (Array.isArray(poly[i]) && inRing(x, z, poly[i])) return false;
  return true;
}
// Is the slab still intact at (x, z)? Checks shared holes and store openings without allocating.
function slabIntactFast(ctx, slab, x, z) {
  if (!slab || slab.off || slab.removed) return false;
  const poly = slab.polygon || slab.p;
  if (poly && !inPolyShape(x, z, poly)) return false;
  const hs = slab.holes;
  if (Array.isArray(hs)) for (let i = 0; i < hs.length; i++) {
    const h = hs[i]; if (!h) continue;
    const p = h.polygon ?? h.p ?? h;
    if (Array.isArray(p) && inPolyShape(x, z, p)) return false;
  }
  const store = slabStoreOf(ctx);
  let d = null;
  try { d = store?.damage?.(slab.id) || null; } catch { d = null; }
  if (d?.openings) for (const o of d.openings) {
    const p = o?.polygon ?? o?.frontPolygon ?? o?.p ?? o;
    if (Array.isArray(p) && inPolyShape(x, z, p)) return false;
  }
  return true;
}
function findSupportSlab(ctx, x, z, top) {
  const store = slabStoreOf(ctx);
  if (!store) return null;
  let cands = null;
  try { cands = typeof store.near === 'function' ? (store.peek || store.near)(x, z, 0) : null; } catch { cands = null; }
  if (!cands) return null;
  for (const rec of cands) {
    if (!rec) continue;
    const slab = typeof store.get === 'function' ? store.get(rec.id) : rec;
    if (!slab || !isSlabRecord(slab)) continue;
    const topY = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
    if (!Number.isFinite(topY) || Math.abs(topY - top) > .08) continue;
    if (!slabIntactFast(ctx, slab, x, z)) continue;
    return slab;
  }
  return null;
}
// Highest intact support top not above y + .15 under (x, z): C's spaces when present, else store slabs, else street floor.
export function supportTopAt(ctx, x, z, y = Infinity) {
  if (ctx?.spaces && typeof ctx.spaces.floor === 'function') {
    try { const f = ctx.spaces.floor(x, z, y); if (Number.isFinite(f)) return f; } catch {}
  }
  let best = -Infinity, found = false;
  const store = slabStoreOf(ctx);
  if (store) {
    let cands = null;
    try { cands = typeof store.near === 'function' ? (store.peek || store.near)(x, z, 0) : (typeof store.all === 'function' ? store.all() : null); } catch { cands = null; }
    if (cands) for (const rec of cands) {
      if (!rec) continue;
      const slab = typeof store.get === 'function' ? store.get(rec.id) : rec;
      if (!slab || !isSlabRecord(slab)) continue;
      const topY = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
      if (!Number.isFinite(topY) || topY > y + .16 || topY < best) continue;
      if (!slabIntactFast(ctx, slab, x, z)) continue;
      best = topY; found = true;
    }
  }
  if (found) return best;
  if (Array.isArray(ctx?.geo?.storeys) && ctx.geo.storeys.length && typeof ctx.geo.floor === 'function') {
    try { const f = ctx.geo.floor(x, z, y); if (Number.isFinite(f)) return f; } catch {}
  }
  if (ctx?.geo && typeof ctx.geo.floor === 'function') { try { const f = ctx.geo.floor(x, z, y); if (Number.isFinite(f)) return f; } catch {} }
  if (ctx?.geo && typeof top === 'function') { try { const t = top(ctx.geo, x, z); if (Number.isFinite(t)) return t; } catch {} }
  if (ctx?.geo && typeof ctx.geo.height === 'function') { try { const h = ctx.geo.height(x, z); if (Number.isFinite(h)) return h; } catch {} }
  return 0;
}
let speckMat = null;
export class SmallDebris {
  constructor(ctx, max = [36, 70, 110]) {
    this.ctx = ctx; this.max = max; const n = max[2];
    speckMat ||= new THREE.MeshLambertMaterial();      // the geometry has no colours of its own (vertexColors drew it black): the instances do
    const m = this.mesh = new THREE.InstancedMesh(speckGeometry(), speckMat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.array.fill(0); m.count = 0; m.visible = false; m.receiveShadow = true;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); m.frustumCulled = true;
    ctx.scene?.add(m);
    this.slots = Array.from({ length: n }, (_, i) => ({ i, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: .08, yaw: 0, pitch: 0, spin: 0, age: 0, life: 0, tag: null, sleep: false, still: false, chk: 0, top: 0 }));
    this.next = 0; this.live = 0; this.awake = 0; this.dirty = false; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
  }
  add(x, y, z, vx, vy, vz, size, color, tag = null, life = 0) {
    const cap = this.max[this.ctx.quality] ?? this.max[2];
    let s = null;
    for (let k = 0; k < cap; k++) { const q = this.slots[(this.next + k) % cap]; if (!q.on) { s = q; this.next = (q.i + 1) % cap; break; } }
    if (!s) { s = this.slots[this.next % cap]; this.next = (s.i + 1) % cap; } else this.live++;
    const R = Math.random;
    s.on = true; s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz; s.size = size; s.yaw = R() * 6.28; s.pitch = R() * 6.28; s.spin = (R() - .5) * 14;
    s.age = 0; s.life = life || 1.4 + R() * 1.4; s.tag = tag; s.sleep = false; s.still = false; s.lies = false; s.chk = 0; s.top = supportTopAt(this.ctx, x, z, y + .3);
    this.mesh.setColorAt(s.i, color || this.c.setHex(0x9a8574));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.dirty = true; return s;
  }
  burst(x, y, z, count, opts = {}) {
    const rng = opts.rng || Math.random, col = opts.color || new THREE.Color(0xb3a58e), n = Math.max(0, Math.round(count));
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.283, sp = (opts.speed ?? 1.6) * (.25 + rng() * .75);
      const vx = (opts.vx ?? 0) * (.3 + rng() * .5) + Math.cos(a) * sp, vz = (opts.vz ?? 0) * (.3 + rng() * .5) + Math.sin(a) * sp, vy = (opts.vy ?? 1.2) * (.4 + rng() * .8);
      const size = (opts.size ?? .085) * (.45 + rng() * .8);
      out.push(this.add(x + (rng() - .5) * (opts.spread ?? .45), y + (rng() - .5) * (opts.spread ?? .25), z + (rng() - .5) * (opts.spread ?? .45), vx, vy, vz, size, col, opts.tag, opts.life));
    }
    return out;
  }
  // a chip that simply lies there (the heaps at the foot of a hole): no fall, no physics, nothing per frame, unless the
  // floor under it opens (wakeWhere). When the set is full one nobody is looking at is taken again. bound() after a handful.
  rest(x, y, z, size, color, tag = null) {
    const s = this.spare(), cap = this.max[this.ctx.quality] ?? this.max[2]; this.next = (s.i + 1) % cap;
    if (!s.on) this.live++;
    s.on = true; s.still = true; s.sleep = true; s.lies = true; s.x = x; s.y = y; s.z = z; s.size = size; s.tag = tag; s.age = 0; s.life = Infinity; s.vx = s.vy = s.vz = 0;
    const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453, k = h - Math.floor(h); s.yaw = k * 6.28; s.pitch = ((k * 57) % 1 - .5) * .5;      // turned by where it lies: the same hole, the same heap
    this.place(s); this.mesh.setColorAt(s.i, color); this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, s.i + 1); this.mesh.visible = true; return s;
  }
  // a free slot, else the oldest of the next ones that is behind the eyes or far, else just the oldest
  spare() {
    const cap = this.max[this.ctx.quality] ?? this.max[2], S = this.slots;
    for (let k = 0; k < cap; k++) { const q = S[(this.next + k) % cap]; if (!q.on) return q; }
    const e = this.ctx.camera?.matrixWorld?.elements;
    if (e) for (let k = 0; k < cap; k++) {
      const q = S[(this.next + k) % cap], dx = q.x - e[12], dz = q.z - e[14], d = Math.hypot(dx, dz);
      if (d > 45 || d > 3 && dx * -e[8] + dz * -e[10] < -.2 * d) return q;
    }
    return S[this.next % cap];
  }
  place(s) {
    this.e.set(s.pitch, s.yaw, s.still ? s.pitch : s.yaw * .5); this.q.setFromEuler(this.e); this.v.set(s.x, s.y, s.z); this.s.setScalar(s.size);
    this.m.compose(this.v, this.q, this.s); this.m.toArray(this.mesh.instanceMatrix.array, s.i * 16); this.mesh.instanceMatrix.needsUpdate = true;
  }
  // the ground under a heap has changed: the chips within r go down to floor(x, z)
  settle(x, z, r, floor) {
    for (const s of this.slots) if (s.on && s.still && (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) <= r * r) { s.y = floor(s.x, s.z) + s.size * .03; this.place(s); }
    this.bound();
  }
  bound() {
    let n = 0, cx = 0, cy = 0, cz = 0, far = 0;
    for (const s of this.slots) if (s.on) { n++; cx += s.x; cy += s.y; cz += s.z; }
    if (!n) return;
    cx /= n; cy /= n; cz /= n; for (const s of this.slots) if (s.on) far = Math.max(far, Math.hypot(s.x - cx, s.y - cy, s.z - cz));
    this.mesh.boundingSphere.center.set(cx, cy, cz); this.mesh.boundingSphere.radius = far + .5;
  }
  wakeWhere(x, z, r = 2, y = null) {
    let n = 0; const r2 = r * r;
    for (const s of this.slots) if (s.on && s.sleep && (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) <= r2) {
      // those lying on a heap: only the ones up on the slab that changed (y), which look for their floor again
      if (s.still && y !== null && !(s.y > y - .35 && s.y < y + 1.6)) continue;
      if (s.still || s.lies) this.awake++;
      s.still = false; s.sleep = false; s.vy = 0; s.chk = 0; n++;
    }
    return n;
  }
  clearWhere(pred) {
    if (typeof pred !== 'function') return 0;
    let n = 0; const a = this.mesh.instanceMatrix.array;
    for (let i = 0; i < this.slots.length; i++) { const s = this.slots[i]; if (!s.on || !pred(s.tag)) continue; s.on = false; s.sleep = false; s.tag = null; s.age = 0; s.life = 0; for (let c = 0; c < 16; c++) a[i * 16 + c] = 0; n++; }
    if (n) { this.live = Math.max(0, this.live - n); this.conserve(); this.mesh.instanceMatrix.needsUpdate = true; }
    return n;
  }
  // recompute live count and visible extent after removals (not per frame)
  conserve() {
    let live = 0, last = -1;
    for (const s of this.slots) if (s.on) { live++; last = Math.max(last, s.i); }
    this.live = live; this.mesh.count = last + 1; this.mesh.visible = live > 0;
  }
  update(dt) {
    if (!this.live) return;
    const cap = this.max[this.ctx.quality] ?? this.max[2], a = this.mesh.instanceMatrix.array;
    let live = 0, last = -1, cx = 0, cy = 0, cz = 0, far = 0, awake = 0;
    for (let i = 0; i < cap; i++) {
      const s = this.slots[i]; if (!s.on) continue;
      if (s.still) { live++; last = Math.max(last, i); cx += s.x; cy += s.y; cz += s.z; continue; }
      s.age += dt;
      if (s.age >= s.life) {
        s.on = false; s.sleep = false; s.tag = null; for (let c = 0; c < 16; c++) a[i * 16 + c] = 0; this.dirty = true; continue;
      }
      if (!s.sleep) {
        s.vy -= 9.81 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.yaw += s.spin * dt; s.pitch += s.spin * .6 * dt;
        // (a chip of a heap is up to twenty times a speck: it rests as it was laid, on its flat side)
        const sup = s.top = supportTopAt(this.ctx, s.x, s.z, s.y + (s.lies ? .05 : s.size * .5));
        const floor = sup + s.size * (s.lies ? .03 : .45);
        if (s.y <= floor) {
          s.y = floor;
          if (s.vy < -1.1) { s.vy = -s.vy * .28; s.vx *= .55; s.vz *= .55; s.spin *= .4; }
          else { s.vy = 0; s.vx *= .5; s.vz *= .5; s.spin *= .35; if (s.vx * s.vx + s.vz * s.vz < .04) { s.vx = s.vz = 0; s.sleep = true; if (s.lies) s.still = true; } }
        }
        this.dirty = true;
      } else if ((s.chk += dt) > .12) {
        // a resting speck re-checks its floor: an opened slab lets it fall, an intact one keeps it there
        s.chk = 0; const sup = supportTopAt(this.ctx, s.x, s.z, s.y + s.size * .5);
        if (sup < s.y - s.size * .6 - .02 || sup > s.y + .05) { s.sleep = false; s.vy = 0; } else { s.top = sup; if (s.lies) s.still = true; }
      }
      this.e.set(s.pitch, s.yaw, s.yaw * .5); this.q.setFromEuler(this.e); this.v.set(s.x, s.y, s.z); this.s.setScalar(s.size);
      this.m.compose(this.v, this.q, this.s); this.m.toArray(a, i * 16);
      live++; last = Math.max(last, i); cx += s.x; cy += s.y; cz += s.z; if (s.lies && !s.still) awake++;
    }
    this.awake = awake;
    if (live) { cx /= live; cy /= live; cz /= live; for (const s of this.slots) if (s.on) far = Math.max(far, Math.hypot(s.x - cx, s.y - cy, s.z - cz)); }
    this.live = live; this.mesh.count = last + 1; this.mesh.visible = live > 0;
    if (live) { this.mesh.boundingSphere.center.set(cx, cy, cz); this.mesh.boundingSphere.radius = far + .5; }
    if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false; }
  }
}

// The heaps of chips at the foot of craters and broken walls: one set for the whole city, one draw call.
export const chipPile = ctx => ctx.chips ||= new SmallDebris(ctx, [220, 480, 800]);

// The heap at the foot of an opening, the same wherever it is: coarse dust, half bricks and a few blocks up to 25 cm, in
// a slope no more than 12 cm high (so no collision is needed). (x, z) is on the wall, (tx, tz) runs along it, (ox, oz)
// points out of it, from: how far the face is from that line, half: half the width of the hole, y: how high the hole is
// (the floor under it is taken at that level). Lies there with no physics; tag to take it away again.
const HEAP = [12, 30, 55], HEAP_COLOURS = [0x9c4830, 0xa85a38, 0xc4b096, 0xb59a78, 0x8a7a66, 0x6f6a62], heapColour = new THREE.Color(), DUSTY = new THREE.Color(0xb3a58e);
export function heapAt(ctx, x, z, tx, tz, ox, oz, half, from, tag, inside = false, y = .3) {
  const geo = ctx.geo; if (!geo?.floor) return 0;
  const chips = chipPile(ctx), R = Math.random, share = Math.min(1, Math.max(.4, half));
  const n = Math.round((HEAP[ctx.quality] ?? HEAP[2]) * share), blocks = ctx.quality === 0 ? 1 : 3 + Math.round(2 * share - 1);
  let laid = 0;
  for (let i = 0; i < n; i++) {
    const block = i < blocks, brick = !block && i % 3 === 0;
    const spread = (R() + R() - 1) * (half + .25), out = from + R() * R() * (block ? .6 : .95), px = x + tx * spread + ox * out, pz = z + tz * spread + oz * out;
    if (!inside && geo.inBuilding?.(px, pz)) continue;
    const floor = geo.floor(px, pz, Math.max(.3, y)) || 0;
    if (floor > y + .4) continue;      // a step up past the hole
    const size = block ? 1.35 + R() * .35 : brick ? .8 + R() * .3 : .3 + R() * .3;
    const slope = Math.max(0, 1 - (out - from) / .9) * Math.max(0, 1 - Math.abs(spread) / (half + .3));
    heapColour.setHex(HEAP_COLOURS[block ? 2 + (i & 1) : R() * HEAP_COLOURS.length | 0]).lerp(DUSTY, R() * .65);
    chips.rest(px, floor + size * .03 + (block ? 0 : Math.min(.07, size * .1) * slope), pz, size, heapColour, tag); laid++;
  }
  chips.bound();
  return laid;
}

// ---- three-tier debris facade: large rigid pieces, capped medium physics pool, recycled specks ----------------------
export class Debris {
  constructor(ctx, opts = {}) {
    this.ctx = ctx;
    this.large = new Pieces(ctx, opts.large ?? [6, 12, 20], opts);
    this.medium = new Pieces(ctx, opts.medium ?? [24, 48, 72], opts);
    this.small = new SmallDebris(ctx, opts.small);
    this.gen = 1; this.fragGen = new WeakMap(); this.fragIds = new Map(); this.fragTags = new Map();
    this.stats = { fragments: 0, pieces: 0, small: 0 };
  }
  // one fragment from B; classification by real size: balconies and big chunks become rigid pieces, fixtures medium, dust small
  addFragment(f, opts = {}) {
    if (!f) return null;
    const key = f.id ?? f.attachmentId ?? null;
    if (key != null) {
      if (this.fragIds.get(key) === this.gen) return null;
      this.fragIds.set(key, this.gen);
      if (this.fragIds.size > 512) for (const k of this.fragIds.keys()) { if (this.fragIds.size <= 256) break; this.fragIds.delete(k); this.fragTags.delete(k); }
    } else { if (this.fragGen.get(f) === this.gen) return null; this.fragGen.set(f, this.gen); }
    const fr = fragmentFrame(f); if (!fr) return null;
    const kind = String(f.kind || 'fragment');
    const big = /balcon|railing|parapet|gate|floor|large|stairs/i.test(kind) || fr.w > 1.25 || fr.h > 1.25 || fr.d > 1.25 || fr.volume > .35;
    const tag = opts.tag ?? null;
    if (key != null) this.fragTags.set(key, tag);
    let s;
    if (big) s = this.large.addFromFragment(f, { ...opts, tag });
    else s = this.medium.addFromFragment(f, { ...opts, tag });
    if (s) {
      this.stats.fragments++; this.stats.pieces++;
      const dust = Math.min(10, 2 + Math.round(fr.volume * 1.5));
      const col = s.tint || new THREE.Color(0xb3a58e);
      const far = Math.max(fr.w, fr.d) * .5;
      const rng = seededRng(packSeed(fr.x, fr.y, fr.z, 91));
      const small = this.small.burst(fr.x, fr.y - fr.h * .25, fr.z, dust, { color: col, speed: 1.3, vy: .9, spread: Math.max(.2, far), size: .075, tag, rng });
      if (small?.length) this.stats.small += small.length;
      s.fragment = f; s.fragmentTag = tag;
    }
    return s;
  }
  addOpening(opening, damage, surface, opts = {}) {
    const tag = opts.tag ?? tagFromSurface(surface);
    const list = this.medium.addFromOpening(opening, damage, surface, opts);
    const fr = openingFrame(opening, surface, damage, opts);
    const col = new THREE.Color(0xb3a58e), rng = seededRng(hashString(`${surface?.id || ''}|${opening?.id || ''}|dust`));
    const small = this.small.burst(fr.x, fr.y, fr.z, opts.dust ?? 5, { color: col, speed: 1.1, vy: .7, spread: Math.max(.25, Math.min(1, Math.max(fr.halfU, fr.halfV ?? .4))), size: .06, tag, rng });
    this.stats.pieces += list.length; this.stats.small += small.length;
    return { pieces: list, small };
  }
  addEvent(ev, surface, opts = {}) {
    const tag = opts.tag ?? tagFromSurface(surface);
    const list = this.medium.addFromEvent(ev, surface, opts);
    const fr = eventFrame(ev, surface, opts);
    const col = new THREE.Color(0xb3a58e), rng = seededRng(packSeed(fr.x, fr.y, fr.z, 77));
    const small = this.small.burst(fr.x, fr.y, fr.z, opts.dust ?? Math.min(12, 3 + list.length * .4), { color: col, speed: 1.4, vy: 1, spread: .55, size: .07, tag, rng });
    this.stats.pieces += list.length; this.stats.small += small.length;
    return { pieces: list, small };
  }
  // remove all debris belonging to a restored area/tag; fragment ids are forgotten so a new blow can spawn again
  wakeWhere(x, z, r = 2, y = null) { return this.large.wakeWhere(x, z, r, y) + this.medium.wakeWhere(x, z, r, y) + this.small.wakeWhere(x, z, r); }
  clearWhere(pred) {
    if (typeof pred !== 'function') return 0;
    let n = this.large.clearWhere(pred) + this.medium.clearWhere(pred) + this.small.clearWhere(pred);
    for (const [id, tag] of [...this.fragTags]) if (pred(tag)) { this.fragTags.delete(id); this.fragIds.delete(id); }
    if (this.fragIds.size > 512) this.fragIds.clear();
    this.gen++; // same fragment objects delivered after a restore are new again
    return n;
  }
  clearAll() { return this.clearWhere(() => true); }
  update(dt) { this.large.update(dt); this.medium.update(dt); this.small.update(dt); this.stats.pieces = this.large.live + this.medium.live; }
}
