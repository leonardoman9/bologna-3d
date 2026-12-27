// Loose furniture and objects inside rooms: everything indoors is as physical as on the street. A prop is a piece of the
// scene that can be moved: a plain Object3D (registerProp), some instances of an InstancedMesh, or the triangles that fall
// inside a box of an already merged room mesh (carveProps: they are rewritten in place, so the room looks the same and costs
// no extra draw calls). Rigid bodies (Rapier, loaded by lib/physics.js) exist only around the walker and sleep until
// touched. This world is separate from the street one because rooms stand on many floors, above and below the ground:
// here y is the absolute height (geometry y + the level the room is drawn at).
import * as THREE from 'three';
import { engine } from './physics.js';
import { materialForHint } from './prop-audio.js';

const STEP = 1/60, EYE = 1.7, NEAR = 14, DROP = 24, HOME = 70, GC = 16, FC = 3, HEAVY = 80, VMAX = 12, SHRINK = .012;
const Y = new THREE.Vector3(0, 1, 0);
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v1 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), quat = new THREE.Quaternion();

const levelOf = (ctx, mesh, x, z) => { const a = mesh.geometry.attributes.aGround, g = a ? a.getX(0) : 0; return g > 0 ? g - 4096 : ctx.geo.height?.(x, z) ?? 0; };

class Indoor {
  constructor(ctx) { this.ctx = ctx; this.props = []; this.grid = new Map(); this.live = new Set(); this.world = null; this.floors = new Set(); this.levels = []; this.zones = []; this.shells = []; this.fixed = []; this.statics = new Map(); this.acc = 0; this.tick = 0; this.slow = 0; this.px = this.py = this.pz = 0; this.fresh = true; }
  // parts: { kind, mesh, level, ... }; boxes: [cx, cy, cz, hx, hy, hz] in the frame (x, y, z, yaw) of the prop, absolute heights
  add(x, y, z, yaw, parts, boxes, opt) {
    let rx = 0, rz = 0, lo = Infinity, hi = -Infinity;
    for (const [cx, cy, cz, hx, hy, hz] of boxes) { rx = Math.max(rx, Math.abs(cx) + hx); rz = Math.max(rz, Math.abs(cz) + hz); lo = Math.min(lo, cy - hy); hi = Math.max(hi, cy + hy); }
    const p = { x, y, z, yaw, rx, rz, r: Math.hypot(rx, rz), floor: opt.floor !== undefined ? opt.floor : y + lo, height: hi - lo, parts, boxes, mass: opt.mass ?? 8, opt, mat: materialForHint(opt), rb: null, moved: false, cleared: false, pvx: 0, pvy: 0, pvz: 0, wasCarried: false,
      at: new THREE.Vector3(x, y, z), q: new THREE.Quaternion().setFromAxisAngle(Y, yaw), ok: new THREE.Vector3(x, y, z) };
    p.inv = new THREE.Matrix4().compose(p.at, p.q, one).invert();
    p.reset = () => this.reset(p);
    this.props.push(p); const k = this.key(x, z); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(p);
    return p;
  }
  key(x, z) { return Math.floor(x/8)*8192 + Math.floor(z/8); }
  // the map's own posts and short walls under a prop would stay behind as invisible obstacles
  clear(p) {
    p.cleared = true; const G = this.ctx.geo, c = Math.cos(p.yaw), s = Math.sin(p.yaw), e = .12;
    const inside = (x, z) => { const dx = x - p.x, dz = z - p.z; return Math.abs(dx*c - dz*s) < p.rx + e && Math.abs(dx*s + dz*c) < p.rz + e; };
    if (p.floor > (G.height?.(p.x, p.z) ?? 0) + 2 || p.floor < (G.height?.(p.x, p.z) ?? 0) - 2) return;      // upstairs or below: nothing of the map is there
    for (let i = Math.floor((p.x - p.r - 1)/GC); i <= Math.floor((p.x + p.r + 1)/GC); i++) for (let j = Math.floor((p.z - p.r - 1)/GC); j <= Math.floor((p.z + p.r + 1)/GC); j++) {
      const P = G.posts.m.get(i*4096+j); if (P) for (const q of P) if (q.r <= Math.max(p.rx, p.rz) + .15 && inside(q.x, q.z)) q.off = true;
      const W = G.walls.m.get(i*4096+j); if (W) for (const w of W) if (!w.building && inside(w.a[0], w.a[1]) && inside(w.b[0], w.b[1])) w.off = true;
    }
  }
  start() {
    const R = engine(); if (!R) return false;
    const w = this.world = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = STEP;
    this.R = R; this.me = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0));
    w.createCollider(R.ColliderDesc.capsule(.58, .28).setFriction(.3).setCollisionGroups((1 << 16) | 1), this.me);
    this.ctx.bus?.on('impact', e => this.impact(e));
    for (const b of this.fixed) this.fix(b);
    for (const s of this.shells) this.hull(s);
    return true;
  }
  // A place built of real floors and walls all the way up (the Asinelli tower): { has(x, z), vertices, indices } with
  // absolute heights. Inside it no invisible floor is laid under anything: what is thrown or pushed falls as far as
  // what is drawn lets it, and stays there.
  shell(s) { this.zones.push(s.has); this.shells.push(s); if (this.world) this.hull(s); }
  hull(s) { s.col = this.world.createCollider(this.R.ColliderDesc.trimesh(s.vertices, s.indices).setFriction(.7).setCollisionGroups((1 << 16) | 1)); }
  unshell(s) { this.zones = this.zones.filter(q => q !== s.has); this.shells = this.shells.filter(q => q !== s); if (s.col) this.world.removeCollider(s.col, false); }      // the place has fallen down
  free(p) { return p.free ||= this.zones.some(has => has(p.at.x, p.at.z)); }
  // the real ground under a thing that has left such a place
  ground(x, z) {
    const i = Math.floor(x/FC), j = Math.floor(z/FC), k = 'g' + i + ',' + j; if (this.floors.has(k)) return; this.floors.add(k);
    const X = (i + .5)*FC, Z = (j + .5)*FC;
    this.world.createCollider(this.R.ColliderDesc.cuboid(FC/2, .5, FC/2).setTranslation(X, (this.ctx.geo.height?.(X, Z) ?? 0) - .5, Z).setFriction(.8).setCollisionGroups((1 << 16) | 1));
  }
  under(p) {
    if (this.free(p)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.ground(p.at.x + a*FC*.6, p.at.z + b*FC*.6);
    else for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.floor(p.at.x + a*FC*.6, p.at.z + b*FC*.6, p.lv);
  }
  // outside the walls of such a place a falling thing still meets facades and roofs
  city(p, t, rb) {
    const G = this.ctx.geo, g = G.height?.(t.x, t.z) ?? 0; if (this.zones.some(has => has(t.x, t.z))) return t;
    const v = rb.linvel(), y = t.y - g;
    if (this.ctx.physics?.crossed(p.at.x, p.at.z, t.x, t.z, y)) { const q = { x: p.at.x, y: t.y, z: p.at.z }; rb.setTranslation(q, true); rb.setLinvel({ x: -v.x*.3, y: v.y, z: -v.z*.3 }, true); return q; }
    const b = G.inBuilding?.(t.x, t.z), h = b ? b.h || 8 : 0, was = p.at.y - g;
    if (b && v.y < 0 && y - p.height/2 < h && was - p.height/2 >= h - .6) { const q = { x: t.x, y: g + h + p.height/2, z: t.z }; rb.setTranslation(q, true); rb.setLinvel({ x: v.x*.4, y: 0, z: v.z*.4 }, true); return q; }
    return t;
  }
  // Rooms have floors at any height (steps, balconies, the stalls of a theatre): each level has its own collision group,
  // so a thing only ever rests on the floor it stands on, however close another one is.
  level(y) { let i = this.levels.findIndex(h => Math.abs(h - y) < .03); if (i < 0) i = this.levels.push(y) - 1; return i; }
  // something in a room that never moves but that loose things rest on or stop at (a stage, a counter)
  solid(x, y, z, hx, hy, hz, yaw) { const b = [x, y, z, hx, hy, hz, yaw]; this.fixed.push(b); if (this.world) this.fix(b); }
  fix([x, y, z, hx, hy, hz, yaw]) { this.world.createCollider(this.R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(yaw/2), z: 0, w: Math.cos(yaw/2) }).setCollisionGroups((1 << 16) | 1)); }
  floor(x, z, lv) {
    const i = Math.floor(x/FC), j = Math.floor(z/FC), k = i + ',' + j + ',' + lv; if (this.floors.has(k)) return; this.floors.add(k);
    // above the street, a floor tile never reaches into a place that has real floors
    const X = (i + .5)*FC, Z = (j + .5)*FC; if (this.zones.length && this.levels[lv] > (this.ctx.geo.height?.(X, Z) ?? 0) + .5 && this.zones.some(has => has(X, Z, FC))) return;
    this.world.createCollider(this.R.ColliderDesc.cuboid(FC/2, .5, FC/2).setTranslation((i + .5)*FC, this.levels[lv] - .5, (j + .5)*FC).setFriction(.8).setCollisionGroups(((2 << (lv % 15)) << 16) | 1));
  }
  // walls and columns of the map around a moving prop (rooms at street level are walled by ctx.geo)
  solids(p) {
    const G = this.ctx.geo, g = G.height?.(p.at.x, p.at.z) ?? 0; if (p.opt.walls === false || Math.abs(p.floor - g) > 2) return;
    const R = this.R, x = p.at.x, z = p.at.z, r = p.r + 1.5, y = Math.round(p.floor*4)/4;
    for (let i = Math.floor((x - r)/GC); i <= Math.floor((x + r)/GC); i++) for (let j = Math.floor((z - r)/GC); j <= Math.floor((z + r)/GC); j++) {
      const W = G.walls.m.get(i*4096+j); if (W) for (const q of W) {
        if (q.off || q.meshed || this.statics.has(q) || Math.min(q.a[0], q.b[0]) > x+r || Math.max(q.a[0], q.b[0]) < x-r || Math.min(q.a[1], q.b[1]) > z+r || Math.max(q.a[1], q.b[1]) < z-r) continue;
        const dx = q.b[0]-q.a[0], dz = q.b[1]-q.a[1], L = Math.hypot(dx, dz), a = Math.atan2(-dz, dx); if (L < .02) continue;
        this.statics.set(q, this.world.createCollider(R.ColliderDesc.cuboid(L/2, 1.6, .05).setTranslation((q.a[0]+q.b[0])/2, y + 1.5, (q.a[1]+q.b[1])/2).setRotation({ x: 0, y: Math.sin(a/2), z: 0, w: Math.cos(a/2) })));
      }
      const P = G.posts.m.get(i*4096+j); if (P) for (const q of P) if (!q.off && q.r > 0 && !this.statics.has(q) && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r) this.statics.set(q, this.world.createCollider(R.ColliderDesc.cylinder(1.6, q.r).setTranslation(q.x, y + 1.5, q.z)));
    }
  }
  body(p) {
    const R = this.R; if (!p.cleared && p.at.y - p.height/2 - p.floor < .3) this.clear(p);      // what hangs overhead leaves the posts and walls under it alone
    p.lv = this.level(p.floor);
    // bodies wait as fixed ones and become loose at the first touch, so nothing settles or shuffles by itself
    this.under(p);
    const rb = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.at.x, p.at.y, p.at.z).setRotation(p.q).setLinearDamping(.25).setAngularDamping(.6).setCcdEnabled(true));
    let V = 0; for (const b of p.boxes) V += b[3]*b[4]*b[5];
    for (const [cx, cy, cz, hx, hy, hz] of p.boxes) this.world.createCollider(R.ColliderDesc.cuboid(Math.max(.012, hx - SHRINK), Math.max(.012, hy), Math.max(.012, hz - SHRINK)).setTranslation(cx, cy, cz).setMass(p.mass*hx*hy*hz/V).setFriction(.65).setRestitution(.12).setCollisionGroups((1 << 16) | 1 | (2 << (p.lv % 15))), rb);
    p.rb = rb; this.live.add(p);
  }
  wake(p) { const rb = p.rb; if (rb.isFixed()) rb.setBodyType(this.R.RigidBodyType.Dynamic, true); else rb.wakeUp(); }
  // what a flying thing is about to hit becomes loose too
  spread(p) {
    for (const o of this.live) if (o !== p && o.rb.isFixed() && Math.abs(o.at.x - p.at.x) < p.rx + o.rx + .1 && Math.abs(o.at.z - p.at.z) < p.rz + o.rz + .1 && o.floor < p.at.y + p.height/2 && o.floor + o.height > p.at.y - p.height/2) this.wake(o);
  }
  unbody(p) { if (p.rb) { this.world.removeRigidBody(p.rb); p.rb = null; } this.live.delete(p); }
  // a prop that is gone for good (the room it stood in has been walled up again)
  drop(p) { this.sitDown(p); this.unbody(p); const k = this.props.indexOf(p); if (k >= 0) this.props.splice(k, 1); const l = this.grid.get(this.key(p.x, p.z)), j = l?.indexOf(p); if (j >= 0) l.splice(j, 1); }
  // draw the prop where its body is: every part is carried by the same motion from home
  show(p) {
    m1.compose(p.at, p.q, one).multiply(p.inv);      // home -> now, in absolute space
    for (const s of p.parts) {
      // the same motion seen in the space of this mesh: (level * world)^-1 * motion * (level * world)
      m2.copy(s.mesh.matrixWorld); m2.elements[13] += s.level; m3.copy(m2).invert().multiply(m1).multiply(m2);
      if (s.kind === 'object') {
        m2.multiplyMatrices(m1, m2.copy(s.world).setPosition(v1.setFromMatrixPosition(s.world).add(pos.set(0, s.level, 0)))); m2.elements[13] -= s.level;
        const par = s.mesh.parent; s.mesh.matrixAutoUpdate = false; if (par) s.mesh.matrix.copy(m3.copy(par.matrixWorld).invert()).multiply(m2); else s.mesh.matrix.copy(m2);
        s.mesh.matrix.decompose(s.mesh.position, s.mesh.quaternion, s.mesh.scale); s.mesh.updateMatrixWorld(true);
      } else if (s.kind === 'instance') {
        m3.multiply(s.home); s.mesh.setMatrixAt(s.index, m3); s.mesh.instanceMatrix.addUpdateRange(s.index*16, 16); s.mesh.instanceMatrix.needsUpdate = true;
      } else {
        const g = s.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, e = m3.elements, A = s.pos, B = s.nor; n3.setFromMatrix4(m3); const f = n3.elements;
        for (let i = 0; i < s.verts.length; i++) { const k = s.verts[i], x = A[i*3], y = A[i*3+1], z = A[i*3+2];
          P.array[k*3] = e[0]*x + e[4]*y + e[8]*z + e[12]; P.array[k*3+1] = e[1]*x + e[5]*y + e[9]*z + e[13]; P.array[k*3+2] = e[2]*x + e[6]*y + e[10]*z + e[14];
          if (B) { const a = B[i*3], b = B[i*3+1], c = B[i*3+2]; N.array[k*3] = f[0]*a + f[3]*b + f[6]*c; N.array[k*3+1] = f[1]*a + f[4]*b + f[7]*c; N.array[k*3+2] = f[2]*a + f[5]*b + f[8]*c; } }
        for (const [a, n] of s.runs) { P.addUpdateRange(a*3, n*3); if (B) N.addUpdateRange(a*3, n*3); }
        P.needsUpdate = true; if (B) N.needsUpdate = true;
      }
    }
  }
  displaced(p) { if (p.moved) return; p.moved = true; this.standUp(p); p.opt.onMove?.(p); this.ctx.bus?.emit('propmoved', p); }
  // a blow of the fist or the foot on whatever loose thing was struck (lib/panes.js hands it over)
  punch(hit, power = 1) {
    if (!this.world && !this.start()) return;
    const y = hit.y + (this.ctx.geo.height?.(this.ctx.camera.position.x, this.ctx.camera.position.z) ?? 0);
    let best = null, bd = .7;
    for (const p of this.props) {
      if (p.carried || Math.abs(p.at.x - hit.x) > p.r + .6 || Math.abs(p.at.z - hit.z) > p.r + .6) continue;
      v1.set(hit.x, y, hit.z).sub(p.at).applyQuaternion(qua.copy(p.q).invert());
      for (const [cx, cy, cz, hx, hy, hz] of p.boxes) { const d = Math.hypot(Math.max(0, Math.abs(v1.x - cx) - hx), Math.max(0, Math.abs(v1.y - cy) - hy), Math.max(0, Math.abs(v1.z - cz) - hz)); if (d < bd) { bd = d; best = p; } }
    }
    if (!best) return;
    if (!best.rb) this.body(best);
    this.wake(best);
    const P = this.ctx.player, dx = hit.x - P.x, dz = hit.z - P.z, l = Math.hypot(dx, dz) || 1, k = Math.min(best.mass, 30)*3*power;
    best.rb.applyImpulse({ x: dx/l*k, y: k*.3, z: dz/l*k }, true);
  }
  // whoever sits on a piece that moves gets up where they are, instead of hanging in the air (and sits down again when it is put back)
  standUp(p) {
    const P = this.ctx.people; if (!P?.list) return; const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    for (const q of P.list) {
      const h = q.home; if (!(h ? h.lock : q.lockPose) || (!h && q.state !== 'script')) continue;
      const dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx*c - dz*s) > p.rx + .3 || Math.abs(dx*s + dz*c) > p.rz + .3) continue;
      const y = (this.ctx.geo.height?.(q.x, q.z) ?? 0) + (h ? h.y : q.y); if (y < p.floor - .7 || y > p.floor + p.height + .4) continue;
      if (h) { h.lock = false; h.gest = 0; h.base = q.idle; } else { q.lockPose = false; q.base = q.idle; }
      (p.stood ||= []).push({ q, seed: q.seed });
    }
  }
  sitDown(p) {
    for (const { q, seed } of p.stood || []) { if (!q.on || q.seed !== seed) continue; const sit = this.ctx.people.POSE.sit, h = q.home; if (h) { h.lock = true; h.base = sit; } else if (q.state === 'script') { q.lockPose = true; q.base = sit; } }
    p.stood = null;
  }
  reset(p) {
    this.unbody(p); if (!p.moved) return; this.sitDown(p); if (p.floor0 !== undefined) p.floor = p.floor0; p.away = p.carried = p.free = false;
    p.at.set(p.x, p.y, p.z); p.q.setFromAxisAngle(Y, p.yaw); p.ok.copy(p.at); p.moved = false; this.show(p); p.opt.onReset?.(p); this.ctx.bus?.emit('propback', p);
  }
  // blasts and crashes reach into the rooms too
  // the piece of furniture that fills (x, y, z), real height: what flies (rockets) stops against it
  hitAt(x, y, z) {
    const i0 = Math.floor(x/8), j0 = Math.floor(z/8);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = this.grid.get(i*8192+j); if (!l) continue;
      for (let k = 0; k < l.length; k++) { const p = l[k]; if (p.carried) continue; const low = p.moved ? p.at.y - p.height/2 : p.floor; if (y < low || y > low + p.height) continue;
        const dx = x - p.at.x, dz = z - p.at.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw); if (Math.abs(dx*c - dz*s) < p.rx && Math.abs(dx*s + dz*c) < p.rz) return p; } }
    return null;
  }
  impact(e) {
    // a rocket from far off reaches things that have no body yet
    const n = (e.r || 1) + 2;
    for (let i = Math.floor((e.x - n)/8); i <= Math.floor((e.x + n)/8); i++) for (let j = Math.floor((e.z - n)/8); j <= Math.floor((e.z + n)/8); j++) {
      const l = this.grid.get(i*8192+j); if (l) for (const p of l) if (!p.rb && Math.hypot(p.at.x - e.x, p.at.z - e.z) <= (e.r || 1) + p.r && Math.abs(p.floor - (this.py || 0)) <= 3) this.body(p);
    }
    for (const p of this.live) { const dx = p.at.x - e.x, dz = p.at.z - e.z, d = Math.hypot(dx, dz), r = (e.r || 1) + p.r; if (d > r || Math.abs(p.floor - (this.py || 0)) > 3 || !p.rb) continue;
      this.wake(p);
      const s = Math.hypot(e.vx || 0, e.vz || 0), v = Math.min(8, s || 3), k = p.mass*v*Math.min(1, (e.mass || 80)/(p.mass*4));
      const [ux, uz] = d > .4 ? [dx/d, dz/d] : s ? [e.vx/s, e.vz/s] : [1, 0];      // what is right under the blow is thrown on the way it was going
      p.rb.applyImpulse({ x: ux*k, y: k*.25, z: uz*k }, true); }
  }
  update(dt) {
    const ctx = this.ctx, cam = ctx.camera.position;
    if (!this.props.length || ctx.mode !== 'walk') { this.fresh = true; return; }
    if (!this.world && !this.start()) return;
    const driven = !!ctx.driver && ctx.driver.kind !== 'walk';
    const P = ctx.player, x = P.x, z = P.z, feet = cam.y + (ctx.geo.height?.(x, z) ?? 0) - EYE, step = Math.hypot(x - this.px, z - this.pz), jump = this.fresh || driven !== this.driven || step > 1.5 || Math.abs(feet - this.py) > 1.5;      // sitting down or getting up is no shove
    this.driven = driven;
    const vx = jump || !dt ? 0 : (x - this.px)/dt, vz = jump || !dt ? 0 : (z - this.pz)/dt;
    // which props are worth a body: looked at a few times a second
    if (jump || (this.tick += dt) > .25) {
      this.tick = 0;
      for (let i = Math.floor((x - NEAR)/8); i <= Math.floor((x + NEAR)/8); i++) for (let j = Math.floor((z - NEAR)/8); j <= Math.floor((z + NEAR)/8); j++) {
        const l = this.grid.get(i*8192+j); if (l) for (const p of l) if (!p.rb && Math.hypot(p.at.x - x, p.at.z - z) < NEAR && Math.abs(p.floor - feet) < 5) this.body(p);
      }
      for (const p of this.live) if (!p.carried && (Math.hypot(p.at.x - x, p.at.z - z) > DROP || Math.abs(p.floor - feet) > 8) && (p.rb.isFixed() || p.rb.isSleeping())) this.unbody(p);      // nothing stops in mid-air
    }
    if ((this.slow += dt) > 1) { this.slow = 0; for (const p of this.props) if (p.moved && !p.rb && Math.hypot(p.x - x, p.z - z) > HOME && (this.ctx.outOfSight?.(p.x, p.z) ?? true) && (this.ctx.outOfSight?.(p.at.x, p.at.z) ?? true)) this.reset(p);
      for (const [q, c] of this.statics) if (q.off) { this.world.removeCollider(c, false); this.statics.delete(q); } }
    this.px = x; this.py = feet; this.pz = z; this.fresh = false;
    if (!this.live.size) return;
    const at = driven ? { x: 0, y: -500, z: 0 } : { x, y: feet + .92, z };
    if (jump) this.me.setTranslation(at, false); else this.me.setNextKinematicTranslation(at);
    const sp = Math.hypot(vx, vz); let back = false;
    let awake = 0;
    for (const p of this.live) {
      if (p.carried) continue;      // in the walker's hands (layers/carry.js)
      const dx = p.at.x - x, dz = p.at.z - z;
      const low = Math.max(p.floor, p.at.y - p.height/2);      // a sign that hangs is walked under, not into
      if (!driven && sp > .2 && Math.hypot(dx, dz) < p.r + .5 && feet < low + p.height - .05 && feet + 1.8 > low) {
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw), lx = -dx*c + dz*s, lz = -dx*s - dz*c;
        const m = .32 + Math.min(.3, sp*.04), through = p.opt.arch && Math.abs(p.rx > p.rz ? lx : lz) < Math.max(p.rx, p.rz) - .4;      // between the two posts of an arch one walks
        if (!through && Math.abs(lx) < p.rx + m && Math.abs(lz) < p.rz + m) {
          // what is heavy stops a walker, and gives way only to somebody running
          if (p.mass >= HEAVY && sp < 7 && !ctx.driver) back ||= vx*dx + vz*dz > 0;
          else this.wake(p);
        }
      }
      if (!p.rb.isFixed() && !p.rb.isSleeping()) { awake++; this.solids(p); this.under(p); }
    }
    if (back && ctx.walker) { const w = ctx.walker.get(), bx = x - vx*dt, bz = z - vz*dt; ctx.walker.set(bx, bz, w.yaw, w.pitch); P.x = this.px = bx; P.z = this.pz = bz; this.me.setNextKinematicTranslation({ x: bx, y: feet + .92, z: bz }); }
    this.acc = Math.min(this.acc + dt, STEP*4); if (this.acc < STEP) return;
    while (this.acc >= STEP) { this.world.step(); this.acc -= STEP; }
    for (const p of this.live) {
      const rb = p.rb;
      if (p.carried || rb.isFixed()) { p.pvx = p.pvy = p.pvz = 0; p.wasCarried = p.carried; p._paRoll = 0; continue; }
      if (rb.isSleeping()) { p.pvx = p.pvy = p.pvz = 0; p.wasCarried = false; p._paRoll = 0; continue; }
      let t = rb.translation(), v = rb.linvel(); const q = rb.rotation(), a = rb.angvel(), s = Math.hypot(v.x, v.y, v.z);
      const dvx = v.x - (p.pvx || 0), dvy = v.y - (p.pvy || 0), dvz = v.z - (p.pvz || 0), dv = p.wasCarried ? 0 : Math.hypot(dvx, dvy, dvz);
      p.pvx = v.x; p.pvy = v.y; p.pvz = v.z; p.wasCarried = false;
      if (s > .5) this.spread(p);
      const top = p.opt.vmax ?? VMAX; if (s > top) rb.setLinvel({ x: v.x*top/s, y: v.y*top/s, z: v.z*top/s }, true);
      // a room may say where its things can be (balconies, stair wells); nothing ever leaves the floor it stands on for good
      if (this.free(p)) { t = this.city(p, t, rb); p.floor = t.y - p.height/2; if (t.y < (ctx.geo.height?.(t.x, t.z) ?? 0) - 4) { rb.setTranslation(p.ok, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); t = p.ok; } else p.ok.set(t.x, t.y, t.z); }
      else if (t.y < p.floor - 12 || !p.away && (Math.hypot(t.x - p.x, t.z - p.z) > 25 || p.opt.room && !p.opt.room(t.x, t.z, p.floor) && p.opt.room(p.ok.x, p.ok.z, p.floor))) { rb.setTranslation(p.ok, true); rb.setLinvel({ x: -v.x*.3, y: 0, z: -v.z*.3 }, true); t = p.ok; }
      else p.ok.set(t.x, t.y, t.z);
      if (Math.abs(t.x - p.at.x) + Math.abs(t.y - p.at.y) + Math.abs(t.z - p.at.z) < .0008 && Math.abs(q.x*p.q.x + q.y*p.q.y + q.z*p.q.z + q.w*p.q.w) > .99999) continue;
      p.at.set(t.x, t.y, t.z); p.q.set(q.x, q.y, q.z, q.w); this.show(p);
      if (!p.moved && (Math.hypot(t.x - p.x, t.z - p.z) > .08 || Math.abs(t.y - p.y) > .08)) this.displaced(p);
      if (this.ctx.propAudio) {
        const nearGround = (t.y - p.floor) < Math.max(.45, Math.min(p.rx, p.rz, p.height / 2) + .3);
        this.ctx.propAudio.indoor(p, t.x, t.y, t.z, v.x, v.y, v.z, a.x, a.y, a.z, dv, dvy, nearGround);
      }
    }
  }
}
export const indoorProps = ctx => ctx.indoorProps ||= new Indoor(ctx);

// the turn about y (within a quarter turn) whose box around the vertices is smallest
function tightYaw(o) {
  const pts = []; o.traverse(m => { const P = m.isMesh && m.geometry.attributes.position; if (P) for (let i = 0, k = Math.max(1, P.count >> 9); i < P.count; i += k) { v1.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pts.push(v1.x, v1.z); } });
  let best = 0, area = Infinity;
  for (let d = 0; d < 90; d += 2) { const a = d*Math.PI/180, c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < pts.length; i += 2) { const x = pts[i]*c - pts[i+1]*s, z = pts[i]*s + pts[i+1]*c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const A = (x1 - x0)*(z1 - z0); if (A < area - 1e-4) { area = A; best = a; } }
  return best;
}
// ---- a whole Object3D as one prop (it must not be merged into the room afterwards: it is marked so lib/openings.js leaves it).
// opt: { mass, onMove(p), onReset(p), walls: false (not at street level), room(x, z, floorY) -> may it be there }
export function registerProp(ctx, object3d, opt = {}) {
  object3d.userData.own = true; object3d.updateWorldMatrix(true, true);
  let yaw = new THREE.Euler().setFromQuaternion(object3d.getWorldQuaternion(quat), 'YXZ').y; const at = object3d.getWorldPosition(new THREE.Vector3());
  if (Math.abs(yaw) < 1e-3) yaw = opt.yaw ?? tightYaw(object3d);      // geometry already turned (a plan at an angle): find its own axes
  const frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(at).invert(), total = new THREE.Box3(), boxes = [], box = new THREE.Box3();
  let level = null;
  object3d.traverse(m => { if (!m.isMesh) return; m.userData.live = true; level ??= levelOf(ctx, m, at.x, at.z);
    m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox).applyMatrix4(m1.multiplyMatrices(frame, m.matrixWorld)); boxes.push(box.clone()); total.union(box); });
  if (!boxes.length) return null;
  const c = total.getCenter(new THREE.Vector3()), s = Math.sin(yaw), k = Math.cos(yaw), x = at.x + c.x*k + c.z*s, z = at.z - c.x*s + c.z*k, y = at.y + c.y + level;
  const local = boxes.map(b => { const o = b.getCenter(new THREE.Vector3()).sub(c), h = b.getSize(new THREE.Vector3()).multiplyScalar(.5); return [o.x, o.y, o.z, h.x, h.y, h.z]; });
  return indoorProps(ctx).add(x, y, z, yaw, [{ kind: 'object', mesh: object3d, level, world: object3d.matrixWorld.clone() }], local, opt);
}

// ---- pieces of what is already built. root: the group the meshes are in; each spec, in the coordinates of root:
// { at: [x, z], y: [y0, y1], half: [hx, hz], yaw (default 0) } takes the triangles wholly inside that box, and/or
// { instances: [[instancedMesh, index], ...] } takes those instances; plus any option of registerProp, core: [half width,
// height] (collide as a plain block) and floor (height in root coordinates it rests on, when not its own underside).
// { at, y, half, solid: true } is not a prop but a fixed block the props rest on.
export function carveProps(ctx, root, specs) {
  root.updateWorldMatrix(true, true);
  const C = 2, grid = new Map(), found = specs.map(() => []), rootInv = root.matrixWorld.clone().invert();
  specs.forEach((s, i) => { if (!s.at) return; if (s.solid) return; const r = Math.hypot(...s.half) + .05; s.c = Math.cos(s.yaw || 0); s.s = Math.sin(s.yaw || 0);
    for (let a = Math.floor((s.at[0] - r)/C); a <= Math.floor((s.at[0] + r)/C); a++) for (let b = Math.floor((s.at[1] - r)/C); b <= Math.floor((s.at[1] + r)/C); b++) { const k = a*8192+b; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); } });
  const meshes = []; root.traverse(m => { if (m.isMesh && !m.isInstancedMesh) meshes.push(m); });
  for (const mesh of meshes) {
    const g = mesh.geometry, P = g.attributes.position; if (!P) continue;
    const M = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld), V = new Float32Array(P.count*3), taken = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) { v1.fromBufferAttribute(P, i).applyMatrix4(M); V[i*3] = v1.x; V[i*3+1] = v1.y; V[i*3+2] = v1.z; }
    const I = g.index?.array, n = I ? I.length : P.count, mine = new Map();
    const fits = (s, k) => { const x = V[k*3] - s.at[0], y = V[k*3+1], z = V[k*3+2] - s.at[1]; return y >= s.y[0] - .004 && y <= s.y[1] + .004 && Math.abs(x*s.c - z*s.s) <= s.half[0] + .004 && Math.abs(x*s.s + z*s.c) <= s.half[1] + .004; };
    for (let t = 0; t < n; t += 3) {
      const a = I ? I[t] : t, b = I ? I[t+1] : t+1, c = I ? I[t+2] : t+2, l = grid.get(Math.floor((V[a*3] + V[b*3] + V[c*3])/3/C)*8192 + Math.floor((V[a*3+2] + V[b*3+2] + V[c*3+2])/3/C)); if (!l) continue;
      for (const i of l) { const s = specs[i]; if (!fits(s, a) || !fits(s, b) || !fits(s, c)) continue;
        for (const k of [a, b, c]) if (!taken[k]) { taken[k] = i + 1; let q = mine.get(i); if (!q) mine.set(i, q = []); q.push(k); }
        break; }
    }
    if (!mine.size) continue;
    g.computeBoundingSphere(); g.boundingSphere.radius += 6;
    for (const [i, verts] of mine) {
      verts.sort((a, b) => a - b);
      const nor = g.attributes.normal, runs = []; for (const k of verts) { const r = runs[runs.length-1]; if (r && k <= r[0] + r[1] + 8) r[1] = k - r[0] + 1; else runs.push([k, 1]); }
      const part = { kind: 'verts', mesh, verts: Uint32Array.from(verts), runs, pos: new Float32Array(verts.length*3), nor: nor ? new Float32Array(verts.length*3) : null };
      verts.forEach((k, j) => { for (let d = 0; d < 3; d++) { part.pos[j*3+d] = P.array[k*3+d]; if (nor) part.nor[j*3+d] = nor.array[k*3+d]; } });
      found[i].push(part);
    }
  }
  // each prop: one collision box per part, in its own frame
  const rootYaw = new THREE.Euler().setFromQuaternion(root.getWorldQuaternion(quat), 'YXZ').y, box = new THREE.Box3(), props = [];
  specs.forEach((s, i) => {
    if (s.solid) { const c = v1.set(s.at[0], (s.y[0] + s.y[1])/2, s.at[1]).applyMatrix4(root.matrixWorld), level = s.level ?? (meshes[0] ? levelOf(ctx, meshes[0], c.x, c.z) : ctx.geo.height?.(c.x, c.z) ?? 0); indoorProps(ctx).solid(c.x, c.y + level, c.z, s.half[0], (s.y[1] - s.y[0])/2, s.half[1], rootYaw + (s.yaw || 0)); return; }
    const parts = found[i], boxes = [], total = new THREE.Box3(), inst = s.instances || [];
    if (!parts.length && !inst.length) return;
    let o; if (s.at) o = v1.set(s.at[0], 0, s.at[1]); else { inst[0][0].getMatrixAt(inst[0][1], m1); o = v1.setFromMatrixPosition(m1.premultiply(inst[0][0].matrixWorld).premultiply(rootInv)); o.y = 0; }
    o.applyMatrix4(root.matrixWorld); const ox = o.x, oy = o.y, oz = o.z, yaw = rootYaw + (s.yaw || 0), frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(ox, oy, oz).invert();
    for (const part of parts) {
      part.level = levelOf(ctx, part.mesh, ox, oz); const F = m2.multiplyMatrices(frame, part.mesh.matrixWorld); box.makeEmpty();
      for (let j = 0; j < part.verts.length; j++) box.expandByPoint(pos.fromArray(part.pos, j*3).applyMatrix4(F));
      boxes.push(box.clone()); total.union(box);
    }
    for (const [mesh, index] of inst) {
      const home = new THREE.Matrix4(); mesh.getMatrixAt(index, home); const level = levelOf(ctx, mesh, ox, oz);
      mesh.geometry.computeBoundingBox(); box.copy(mesh.geometry.boundingBox).applyMatrix4(m2.multiplyMatrices(frame, mesh.matrixWorld).multiply(home));
      if (mesh.boundingSphere && !mesh.userData.roomy) { mesh.boundingSphere.radius += 6; mesh.userData.roomy = true; }
      parts.push({ kind: 'instance', mesh, index, home, level }); boxes.push(box.clone()); total.union(box);
    }
    const level = parts[0].level, c = total.getCenter(new THREE.Vector3()), k = Math.cos(yaw), t = Math.sin(yaw);
    const local = boxes.map(b => { const m = b.getCenter(new THREE.Vector3()).sub(c), h = b.getSize(new THREE.Vector3()).multiplyScalar(.5); return [m.x, m.y, m.z, h.x, h.y, h.z]; });
    // core [half width, height]: collide as a plain block standing where it stands (a plant: its pot, not its leaves)
    if (s.core) { const [h, tall] = s.core; local.length = 0; local.push([0, 0, 0, h, tall/2, h]); c.set(0, total.min.y + tall/2, 0); }
    props.push(indoorProps(ctx).add(ox + c.x*k + c.z*t, oy + c.y + level, oz - c.x*t + c.z*k, yaw, parts, local, s.floor === undefined ? s : { ...s, floor: s.floor + oy + level }));
  });
  return props;
}
