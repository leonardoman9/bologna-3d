// Rigid bodies for everything loose: knocked-over furniture, parts off vehicles, broken posts, debris. One Rapier world in flat
// coordinates (y = height above the local ground). Only what is near an awake body exists in it: walls and posts as fixed
// colliders, vehicles and people from ctx.movers as kinematic ones, so nothing loose can pass through them. A body that comes
// to rest stays as a fixed collider others can lean on. If the engine cannot start, createPhysics gives the old simple solver.
import { top, stepped } from './treads.js';
import { spans } from './geo.js';
import { Physics } from './props-physics.js';
import { Loose } from './lying.js';

const STEP = 1/60, CELL = 16, MAXREST = 220, VMAX = 90, HEAVY = 30;      // kg: from here on a thing lands dead and drags, instead of skipping about
let R = null;
export const engine = () => R;      // for lib/indoor.js, which keeps its own world for rooms

class Body { constructor() { this.on = false; this.o = null; this.px = this.py = this.pz = this.vx = this.vy = this.vz = this.lv = this.ox = this.oy = this.oz = this.hx = this.hy = this.hz = 0; this.q = new Float64Array(4); this.r = new Float64Array(9); this.calm = this.age = this.hit = this.mass = 0; this.rb = null; } }

// Same interface as lib/props-physics.js (add, matrix, step, sleep, onRest, count, bodies).
class Pool {
  constructor(world, max) { this.w = world; this.ctx = world.ctx; this.bodies = Array.from({ length: max }, () => new Body()); this.count = 0; this.onRest = null; this.life = 14; }
  // o = {x, z, yaw} or {m, q} from an earlier rest; box = model bounds; v = velocity, w = spin; opt {restitution, friction, shape: 'cylinder'}
  add(o, box, mass, vx, vy, vz, wx, wy, wz, opt) {
    // one object, one body: a restore/re-spawn never leaves a second active body of the same thing
    for (const q of this.bodies) if (q.on && q.o === o) { const f = this.onRest; this.onRest = null; this.sleep(q); this.onRest = f; }
    let b = null; for (const q of this.bodies) if (!q.on) { b = q; break; } if (!b) { b = this.bodies[0]; for (const q of this.bodies) if (q.age > b.age) b = q; this.sleep(b); }
    this.w.forget(o);
    b.on = true; b.o = o; b.lv = 0; b.age = b.calm = b.hit = 0; b.mass = mass; b.opt = opt; b.hitM = null; b.hitT = 0; b.pv = null; b.dented = null; b.low = false;
    const heavy = mass >= HEAVY;
    b.hx = Math.max(.015, (box.max.x-box.min.x)/2); b.hy = Math.max(.015, (box.max.y-box.min.y)/2); b.hz = Math.max(.015, (box.max.z-box.min.z)/2); b.ox = (box.max.x+box.min.x)/2; b.oy = (box.max.y+box.min.y)/2; b.oz = (box.max.z+box.min.z)/2;
    const r = b.r;
    if (o.m) { const m = o.m; b.q.set(o.q); this.rot(b); b.px = m[12] + r[0]*b.ox + r[1]*b.oy + r[2]*b.oz; b.py = m[13] + r[3]*b.ox + r[4]*b.oy + r[5]*b.oz; b.pz = m[14] + r[6]*b.ox + r[7]*b.oy + r[8]*b.oz; }
    else { const yaw = o.yaw || 0; b.q[0] = b.q[2] = 0; b.q[1] = Math.sin(yaw/2); b.q[3] = Math.cos(yaw/2); this.rot(b); b.px = o.x + r[0]*b.ox + r[2]*b.oz; b.py = (o.y || 0) + b.oy + .01; b.pz = o.z + r[6]*b.ox + r[8]*b.oz; }
    b.vx = vx; b.vy = vy; b.vz = vz;
    const desc = R.RigidBodyDesc.dynamic().setTranslation(b.px, b.py, b.pz).setRotation({ x: b.q[0], y: b.q[1], z: b.q[2], w: b.q[3] }).setLinvel(vx, vy, vz).setAngvel({ x: wx, y: wy, z: wz }).setLinearDamping(.08).setAngularDamping(opt?.damping ?? .35).setCcdEnabled(true);
    b.rb = this.w.world.createRigidBody(desc);
    b.noPerch = !!opt?.noPerch; b.perch = 0; b.held = false;
    b.rest = opt?.calm ?? .45; b.top = null; b.cap = opt?.cap ?? Math.hypot(vx, vy, vz) + 4; b.young = STEP*24; b.w = null;
    if (opt?.shapes) {      // compound: [kind 0 box | 1 cylinder | 2 cone, x, y, z (model space), half width or radius, half height, half depth, share of the mass]
      for (const [kind, x, y, z, a, h, d, k] of opt.shapes) {
        const c = this.w.world.createCollider((kind === 0 ? R.ColliderDesc.cuboid(a, h, d) : kind === 1 ? R.ColliderDesc.cylinder(h, a) : R.ColliderDesc.cone(h, a)).setTranslation(x-b.ox, y-b.oy, z-b.oz).setMass(mass*k).setRestitution(opt.restitution ?? .25).setFriction(opt.friction ?? .7), b.rb);
        if (opt.groups) c.setCollisionGroups(opt.groups); if (kind === 2) b.top = c; }
    } else if (opt?.parts) {      // compound of boxes [x, y, z, hx, hy, hz, yaw] in model space, mass shared by volume (times an optional weight p[7])
      let V = 0; for (const p of opt.parts) V += p[3]*p[4]*p[5]*(p[7] ?? 1);
      for (const [x, y, z, hx, hy, hz, a, k = 1] of opt.parts) this.w.world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x-b.ox, y-b.oy, z-b.oz).setRotation({ x: 0, y: Math.sin((a || 0)/2), z: 0, w: Math.cos((a || 0)/2) }).setMass(mass*hx*hy*hz*k/V).setRestitution(opt.restitution ?? .25).setFriction(opt.friction ?? .7), b.rb);
    } else {
      const shape = opt?.shape === 'cylinder' ? R.ColliderDesc.cylinder(b.hy, Math.max(b.hx, b.hz)) : R.ColliderDesc.cuboid(b.hx, b.hy, b.hz);
      const c = this.w.world.createCollider(shape.setMass(mass).setRestitution(opt?.restitution ?? .25).setFriction(opt?.friction ?? .7), b.rb); if (opt?.groups) c.setCollisionGroups(opt.groups);
    }
    if (heavy) for (let i = 0; i < b.rb.numColliders(); i++) { const c = b.rb.collider(i); c.setRestitution(Math.min(.08, c.restitution())); c.setFriction(Math.max(.85, c.friction())); }
    this.count++; this.w.awake.add(b); return b;
  }
  rot(b) { const [x, y, z, w] = b.q, r = b.r; r[0] = 1-2*(y*y+z*z); r[1] = 2*(x*y-w*z); r[2] = 2*(x*z+w*y); r[3] = 2*(x*y+w*z); r[4] = 1-2*(x*x+z*z); r[5] = 2*(y*z-w*x); r[6] = 2*(x*z-w*y); r[7] = 2*(y*z+w*x); r[8] = 1-2*(x*x+y*y); }
  // writes the model matrix of a body
  matrix(b, m, i = 0) { const r = b.r; m[i] = r[0]; m[i+1] = r[3]; m[i+2] = r[6]; m[i+3] = 0; m[i+4] = r[1]; m[i+5] = r[4]; m[i+6] = r[7]; m[i+7] = 0; m[i+8] = r[2]; m[i+9] = r[5]; m[i+10] = r[8]; m[i+11] = 0;
    m[i+12] = b.px - (r[0]*b.ox + r[1]*b.oy + r[2]*b.oz); m[i+13] = b.py - (r[3]*b.ox + r[4]*b.oy + r[5]*b.oz); m[i+14] = b.pz - (r[6]*b.ox + r[7]*b.oy + r[8]*b.oz); m[i+15] = 1; }
  // the world has already moved (layers/physics.js): read the result back
  step(dt) {
    for (const b of this.bodies) { if (!b.on) continue; b.age += dt;
      let p = b.rb.translation(), v = b.rb.linvel(); const q = b.rb.rotation(), a = b.rb.angvel();
      // last guard against tunnelling (something squeezed between a vehicle and a wall): a body never ends up across a facade
      if ((p.x-b.px)**2 + (p.z-b.pz)**2 > 1e-4 && this.w.crossed(b.px, b.pz, p.x, p.z, p.y)) { p = { x: b.px, y: p.y, z: b.pz }; v = { x: -v.x*.25, y: v.y, z: -v.z*.25 }; b.rb.setTranslation(p, true); b.rb.setLinvel(v, true); }
      // how it was moving before this step: the blow it lands with (lib/lying.js)
      const pv = b.pv ||= { x: 0, y: 0, z: 0, wx: 0, wy: 0, wz: 0 }, w0 = b.w ||= { x: 0, y: 0, z: 0 }; pv.x = b.vx; pv.y = b.vy; pv.z = b.vz; pv.wx = w0.x; pv.wy = w0.y; pv.wz = w0.z; w0.x = a.x; w0.y = a.y; w0.z = a.z;
      // down on the ground what is heavy drags and stops rolling; in the air it falls freely
      if (b.mass >= HEAVY) { const low = p.y - Math.min(b.hx, b.hy, b.hz) < .35; if (low !== b.low) { b.low = low; b.rb.setLinearDamping(low ? .6 : .03); b.rb.setAngularDamping(low ? 2.5 : .25); } }
      if (b.mass >= HEAVY) { const s = Math.hypot(a.x, a.y, a.z), top = b.low ? 9 : 12; if (s > top) b.rb.setAngvel({ x: a.x*top/s, y: a.y*top/s, z: a.z*top/s }, true); }      // heavy things do not whirl
      b.hit = b.vy < -1.5 && v.y > b.vy*.4 ? -b.vy : Math.hypot(v.x-b.vx, v.z-b.vz) > 2.5 ? Math.hypot(v.x-b.vx, v.z-b.vz) : 0;
      b.px = p.x; b.py = p.y; b.pz = p.z; b.q[0] = q.x; b.q[1] = q.y; b.q[2] = q.z; b.q[3] = q.w; this.rot(b); b.vx = v.x; b.vy = v.y; b.vz = v.z;
      const sp = Math.hypot(v.x, v.y, v.z); if (sp > VMAX) { const k = VMAX/sp; b.rb.setLinvel({ x: v.x*k, y: v.y*k, z: v.z*k }, true); }      // nothing is fired into orbit by a deep overlap
      b.calm = sp < .2 && a.x*a.x + a.y*a.y + a.z*a.z < .3 ? b.calm + dt : 0;
      if (this.ctx.propAudio) this.ctx.propAudio.body(b, dt);      // impacts, bounces, rolling and sliding (lib/prop-audio.js)
      if (b.py < (b.lv || 0) - 1) { b.py = (b.lv || 0) + b.hy; b.rb.setTranslation({ x: b.px, y: b.py, z: b.pz }, true); }
      // nothing freezes in the air on a vehicle or a person that is about to move away
      const quiet = b.carried !== b.o && (b.rb.isSleeping() || b.calm > b.rest);      // in one's hands it stays a body however still
      if (!quiet && b.age <= this.life) continue;
      if (b.age <= this.life && (b.noPerch || b.py > Math.min(b.hx, b.hy, b.hz) + .25) && this.perched(b, dt)) { b.calm = 0; b.rb.wakeUp(); continue; }
      if (!quiet) continue;                              // never freeze a body in mid-air just because it is old
      this.sleep(b);
    }
  }
  // looked at twice a second only, the query makes garbage
  perched(b, dt) { if ((b.perch -= dt) <= 0) { b.perch = .5; b.held = this.w.onMover(b); } return b.held; }
  sleep(b) { if (!b.on) return; b.on = false; this.count--; this.w.rest(b); this.loose?.rest(b, this); this.onRest?.(b); }
  // an impulse at a point (lib/impact.js), with the lever arm the engine knows how to use
  kick(b, j, px, py, pz) {
    if (!b.rb) return; b.rb.applyImpulseAtPoint(j, { x: px, y: py, z: pz }, true);
    const v = b.rb.linvel(); b.vx = v.x; b.vy = v.y; b.vz = v.z; b.calm = 0; b.cap = Math.max(b.cap, Math.hypot(v.x, v.y, v.z) + 3);
  }
  spin(b) { return b.rb?.angvel(); }
  // pushed by hand (lib/lying.js): moved by (dx, dz), with a new velocity and some extra turn
  shove(b, dx, dz, vx, vz, wy) {
    b.px += dx; b.pz += dz; b.vx = vx; b.vz = vz; b.calm = 0; if (!b.rb) return;
    if (dx || dz) b.rb.setTranslation({ x: b.px, y: b.py, z: b.pz }, true);
    b.rb.setLinvel({ x: vx, y: b.vy, z: vz }, true); if (wy) { const a = b.rb.angvel(); b.rb.setAngvel({ x: a.x, y: wy, z: a.z }, true); }
    b.cap = Math.max(b.cap, Math.hypot(vx, vz) + 3);
  }
}

class World {
  constructor(ctx) {
    this.ctx = ctx; const w = this.world = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = STEP;
    this.ground = w.createCollider(R.ColliderDesc.cuboid(600, .5, 600).setTranslation(0, -.5, 0).setFriction(.8)); this.gx = this.gz = 0;
    this.awake = new Set(); this.pools = []; this.resting = new Map(); this.statics = new Map(); this.kin = new Map(); this.near = []; this.acc = 0; this.frame = 0;
    this.preStep = [];      // support managers refresh local colliders here, before the physics step
  }
  pool(max = 48) { const p = new Pool(this, max); this.pools.push(p); return p; }
  get active() { return this.awake.size; }
  // bodies in flight, for people to be knocked about by: f(body)
  moving(f, min = 2.5) { for (const b of this.awake) if (b.vx*b.vx + b.vy*b.vy + b.vz*b.vz > min*min) f(b); }
  rest(b) {
    this.awake.delete(b); const rb = b.rb; b.rb = null; if (!rb) return;
    rb.setBodyType(R.RigidBodyType.Fixed, false); this.resting.set(b.o, rb);
    if (this.resting.size > MAXREST) { const [o, old] = this.resting.entries().next().value; this.resting.delete(o); this.world.removeRigidBody(old); }
  }
  onMover(b) {
    let on = false; const w = this.world;
    for (let i = 0; i < b.rb.numColliders() && !on; i++) { const c = b.rb.collider(i); w.contactPairsWith(c, o => { if (!on && o.parent()?.isKinematic()) w.contactPair(c, o, m => { if (m.numContacts()) on = true; }); }); }
    return on;
  }
  // local statics (walls/posts/steps/floors around awake bodies) are recreated when something moves again
  clearLocal() {
    if (this.statics.size) { for (const e of this.statics.values()) { try { this.world.removeCollider(e.c, false); } catch { /* world replaced */ } } this.statics.clear(); }
    if (this.treads?.size) { for (const e of this.treads.values()) if (e.c) { try { this.world.removeCollider(e.c, false); } catch { /* world replaced */ } } this.treads.clear(); }
    if (this.floors?.size) { for (const e of this.floors.values()) if (e.c) { try { this.world.removeCollider(e.c, false); } catch { /* world replaced */ } } this.floors.clear(); }
  }
  // a resting object is taken away (picked up, put back in place, knocked again)
  forget(o) { this.ctx.loose?.forget(o); const rb = this.resting.get(o); if (rb) { this.resting.delete(o); this.world.removeRigidBody(rb); } if (!this.awake.size) this.clearLocal(); }
  wall(q) {
    const dx = q.b[0]-q.a[0], dz = q.b[1]-q.a[1], L = Math.hypot(dx, dz); if (L < .02) return null;
    const y0 = Number.isFinite(q.y0) ? q.y0 : 0, y1 = Number.isFinite(q.y1) ? q.y1 : Math.max(3, Math.min(14, q.building?.h || 4));
    if (!(y1 - y0 >= .06)) return null;                 // slivers are not walls for physics
    const h = (y1 - y0)/2, cy = (y0 + y1)/2, yaw = Math.atan2(-dz, dx);
    return this.world.createCollider(R.ColliderDesc.cuboid(L/2, h, .06).setTranslation((q.a[0]+q.b[0])/2, cy, (q.a[1]+q.b[1])/2).setRotation({ x: 0, y: Math.sin(yaw/2), z: 0, w: Math.cos(yaw/2) }).setRestitution(.2));
  }
  // a building taken exactly as it is drawn (lib/tri-shell.js); its outline walls are marked `meshed` and left out
  mesh(vertices, indices) { return this.world.createCollider(R.ColliderDesc.trimesh(vertices, indices).setFriction(.8).setRestitution(.1)); }
  // a solid lump of fixed rubble, from a cloud of points (flat coordinates)
  hull(points) { const d = R.ColliderDesc.convexHull(points); return d && this.world.createCollider(d.setFriction(.9).setRestitution(.05)); }
  post(p) { const h = (p.h || 2.8)/2; return this.world.createCollider(R.ColliderDesc.cylinder(h, p.r).setTranslation(p.x, h, p.z).setRestitution(.2)); }
  // does the step (x0,z0)->(x1,z1) at height y go through a wall? (no allocation: called for every awake body)
  crossed(x0, z0, x1, z1, y) {
    const W = this.ctx.geo.walls.m, dx = x1-x0, dz = z1-z0;
    for (let i = Math.floor(Math.min(x0, x1)/CELL); i <= Math.floor(Math.max(x0, x1)/CELL); i++) for (let j = Math.floor(Math.min(z0, z1)/CELL); j <= Math.floor(Math.max(z0, z1)/CELL); j++) {
      const l = W.get(i*4096+j); if (l) for (const q of l) { if (q.off || q.meshed || !spans(q, y) || y > Math.max(3, Math.min(14, q.building?.h || 4))) continue; const ex = q.b[0]-q.a[0], ez = q.b[1]-q.a[1], d = dx*ez - dz*ex; if (!d) continue;
        const t = ((q.a[0]-x0)*ez - (q.a[1]-z0)*ex)/d, u = ((q.a[0]-x0)*dz - (q.a[1]-z0)*dx)/d; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true; } }
    return false;
  }
  // distance from a point to the nearest wall, up to r (no allocation)
  wallGap(x, z, r) {
    const W = this.ctx.geo.walls.m; let best = r;
    for (let i = Math.floor((x-r)/CELL); i <= Math.floor((x+r)/CELL); i++) for (let j = Math.floor((z-r)/CELL); j <= Math.floor((z+r)/CELL); j++) {
      const l = W.get(i*4096+j); if (l) for (const q of l) { if (q.off || q.meshed) continue; const ex = q.b[0]-q.a[0], ez = q.b[1]-q.a[1], u = Math.max(0, Math.min(1, ((x-q.a[0])*ex + (z-q.a[1])*ez)/(ex*ex+ez*ez || 1))), d = Math.hypot(x-q.a[0]-u*ex, z-q.a[1]-u*ez); if (d < best) best = d; } }
    return best;
  }
  // walls and posts around the awake bodies
  solids() {
    const G = this.ctx.geo, seen = this.frame;
    for (const b of this.awake) {
      const reach = 2 + Math.max(b.hx, b.hy, b.hz) + Math.hypot(b.vx, b.vz)*.25, x0 = Math.floor((b.px-reach)/CELL), x1 = Math.floor((b.px+reach)/CELL), z0 = Math.floor((b.pz-reach)/CELL), z1 = Math.floor((b.pz+reach)/CELL);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i*4096+j;
        const W = G.walls.m.get(k); if (W) for (const q of W) { if (q.off || q.meshed || Math.min(q.a[0], q.b[0]) > b.px+reach || Math.max(q.a[0], q.b[0]) < b.px-reach || Math.min(q.a[1], q.b[1]) > b.pz+reach || Math.max(q.a[1], q.b[1]) < b.pz-reach) continue; let e = this.statics.get(q); if (!e) { const c = this.wall(q); if (!c) continue; this.statics.set(q, e = { c, seen }); } e.seen = seen; }
        const P = G.posts.m.get(k); if (P) for (const p of P) { if (p.off || !(p.r > 0) || Math.abs(p.x-b.px) > reach+p.r || Math.abs(p.z-b.pz) > reach+p.r) continue; let e = this.statics.get(p); if (!e) this.statics.set(p, e = { c: this.post(p), seen }); e.seen = seen; }
      }
    }
    for (const [q, e] of this.statics) if (q.off || q.r <= 0 || seen - e.seen > 90) { this.world.removeCollider(e.c, false); this.statics.delete(q); }
  }
  // steps and plinths as fixed blocks under the awake bodies, half a metre at a time (lib/treads.js): nothing loose sinks into them
  steps() {
    const G = this.ctx.geo, seen = this.frame, S = .5, K = this.treads ||= new Map();
    for (const b of this.awake) {
      const reach = Math.min(3, .8 + Math.max(b.hx, b.hy, b.hz) + Math.hypot(b.vx, b.vz)*.2); if (b.lv || !stepped(G, b.px, b.pz, reach)) continue;
      for (let i = Math.floor((b.px-reach)/S); i <= Math.floor((b.px+reach)/S); i++) for (let j = Math.floor((b.pz-reach)/S); j <= Math.floor((b.pz+reach)/S); j++) {
        const k = i*65536+j; let e = K.get(k);
        if (!e) { const x = (i+.5)*S, z = (j+.5)*S, h = top(G, x, z); K.set(k, e = { c: h > .02 ? this.world.createCollider(R.ColliderDesc.cuboid(S/2, h/2, S/2).setTranslation(x, h/2, z).setFriction(.8)) : null, seen }); }
        e.seen = seen;
      }
    }
    if ((seen & 63) === 0) for (const [k, e] of K) if (seen - e.seen > 120) { if (e.c) this.world.removeCollider(e.c, false); K.delete(k); }
  }
  // A support disappeared (slab/wall): wake resting or sleeping bodies near the spot so they fall again.
  // Called only on damage/restore events, never per frame. Resting bodies live in lib/lying.js.
  wakeAt(x, z, r = 1.5) {
    const r2 = r * r;
    for (const b of this.awake) { if (!b.on) continue; const dx = b.px - x, dz = b.pz - z; if (dx * dx + dz * dz <= r2) b.rb?.wakeUp?.(); }
    const L = this.ctx.loose;
    if (L?.entries && typeof L.near === 'function' && typeof L.wake === 'function') {
      const found = L.near(x, z, r);
      for (let i = 0; i < found.length; i++) { const e = found[i]; if (e && e.pool && L.entries.has(e.o)) L.wake(e); }
    }
    return true;
  }
  // Below the street (lib/geo.js, storeys) a body rests on the floor of its own level: its height (0: the street's own
  // ground does), and small fixed tiles laid on that floor under it
  floorUnder(b) {
    const geo = this.ctx.geo; if (b.py > -.6 || !geo.storeys?.length) return 0;
    const f = geo.floor(b.px, b.pz, b.py - b.hy); return f < -1 ? f : 0;
  }
  deep() {
    const G = this.ctx.geo, seen = this.frame, S = 1, K = this.floors ||= new Map();
    for (const b of this.awake) {
      const lv = this.floorUnder(b);
      if (!lv) { if (b.py > -.6) b.lv = 0; continue; }
      b.lv = lv; const reach = Math.min(2.5, .5 + Math.max(b.hx, b.hz) + Math.hypot(b.vx, b.vz) * .12);
      for (let i = Math.floor((b.px - reach) / S); i <= Math.floor((b.px + reach) / S); i++) for (let j = Math.floor((b.pz - reach) / S); j <= Math.floor((b.pz + reach) / S); j++) {
        const k = ((i * 65536 + j) * 1024) + Math.round(-lv * 2); let e = K.get(k);
        if (!e) { const f = G.floor((i + .5) * S, (j + .5) * S, b.py - b.hy); K.set(k, e = { c: f < -1 ? this.world.createCollider(R.ColliderDesc.cuboid(S / 2, .2, S / 2).setTranslation((i + .5) * S, f - .2, (j + .5) * S).setFriction(.8)) : null, seen }); }
        e.seen = seen;
      }
    }
    if ((seen & 63) === 0) for (const [k, e] of K) if (seen - e.seen > 240) { if (e.c) this.world.removeCollider(e.c, false); K.delete(k); }
  }
  // vehicles and people around the awake bodies, moved as kinematic bodies so that they push but are never pushed
  movers() {
    const seen = this.frame, M = this.ctx.movers, P = this.ctx.player;
    for (const b of this.awake) { const reach = 2.5 + Math.max(1.5, b.hx, b.hy, b.hz) + Math.hypot(b.vx, b.vz)*.3; M.near(b.px, b.pz, reach, this.near); for (const m of this.near) if (!m.hidden && m.fade !== 0) this.kinematic(m, m.x, m.z, seen);
      if (this.ctx.mode === 'walk' && !this.ctx.driver && Math.hypot(P.x-b.px, P.z-b.pz) < reach) this.kinematic(P, P.x, P.z, seen); }
    for (const [m, e] of this.kin) if (e.seen !== seen) { this.world.removeRigidBody(e.rb); this.kin.delete(m); }
  }
  kinematic(m, x, z, seen) {
    let e = this.kin.get(m); if (e?.seen === seen) return;
    const person = !m.hl || m.kind === 'ped', h = person ? 1.7 : m.kind === 'bus' || m.kind === 'tram' ? 3 : m.kind === 'car' ? (m.veh || m.ref)?.t?.h || 1.45 : 1.1;      // vans and lorries stand taller than cars
    if (!e) {
      const rb = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, h/2, z));
      this.world.createCollider(person ? R.ColliderDesc.capsule(.6, .24) : R.ColliderDesc.cuboid(m.hw, h/2 - .12, m.hl).setTranslation(0, .1, 0), rb);
      this.kin.set(m, e = { rb, seen: -1, h });
    }
    e.seen = seen; const yaw = m.yaw || 0; e.rb.setNextKinematicTranslation({ x, y: e.h/2, z }); e.rb.setNextKinematicRotation({ x: 0, y: Math.sin(yaw/2), z: 0, w: Math.cos(yaw/2) });
  }
  // something born overlapping its neighbour (a bicycle leaning into a rack, a piece against a bumper) is eased out, not fired away
  tame() {
    for (const b of this.awake) { if (!(b.young > 0) || !b.rb) continue; b.young -= STEP; const v = b.rb.linvel(), s = Math.hypot(v.x, v.y, v.z); if (s > b.cap) { const k = b.cap/s; b.rb.setLinvel({ x: v.x*k, y: v.y*k, z: v.z*k }, true); }
      const a = b.rb.angvel(), w = Math.hypot(a.x, a.y, a.z); if (w > 16) b.rb.setAngvel({ x: a.x*16/w, y: a.y*16/w, z: a.z*16/w }, true); }
  }
  update(dt) {
    if (!this.awake.size) { this.acc = 0; if (this.kin.size) { for (const e of this.kin.values()) this.world.removeRigidBody(e.rb); this.kin.clear(); } if (this.statics.size || this.treads?.size || this.floors?.size) this.clearLocal(); return; }
    this.acc = Math.min(this.acc + dt, STEP*4); if (this.acc < STEP) return; this.frame++;
    for (let i = 0; i < this.preStep.length; i++) { try { this.preStep[i](dt); } catch { /* one support manager must not stop physics */ } }
    const f = this.ctx.focus; if (Math.abs(f.x-this.gx) > 300 || Math.abs(f.z-this.gz) > 300) { this.gx = f.x; this.gz = f.z; this.ground.setTranslation({ x: f.x, y: -.5, z: f.z }); }
    this.solids(); this.steps(); this.deep(); this.movers();
    while (this.acc >= STEP) { this.world.step(); this.acc -= STEP; this.tame(); }
  }
}

export async function startPhysics(ctx) {
  const lib = await import('../vendor/rapier.mjs'); await lib.init(); R = lib;
  return ctx.physics = new World(ctx);
}
export function createPhysics(ctx, blocked, max) {
  const pool = ctx.physics?.pool(max) ?? new Physics(blocked);
  pool.loose = ctx.loose ||= new Loose(ctx); pool.loose.pools.push(pool); pool.ctx ||= ctx; return pool;
}
