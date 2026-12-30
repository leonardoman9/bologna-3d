// Things rooted in the ground that a vehicle can break: street trees (layers/felling.js) and portico supports (layers/colonne.js).
// Their collision circles carry post.tree / post.col (lib/geo.js); every vehicle code asks ctx.breakables.hit() before bouncing off
// one. What comes off them is a rigid body in the shared world (lib/physics.js) with a mesh of its own: it lies where it falls,
// stays solid, can be shoved about (lib/lying.js) and damages what it falls on. Coordinates are flat (y = above the local ground).
import { createPhysics } from './physics.js';
import { collide, tear } from './impact.js';

export function breakables(ctx) {
  return ctx.breakables ||= {
    tree: null, col: null,
    // nx, nz: from the support towards the vehicle; speed: closing speed (m/s). True: it gave way and the momentum is settled.
    // car may be null (bus): then only `mass` is known.
    hit(post, car, speed, nx, nz, x, z, mass = car?.t?.mass) {
      const f = post.tree ? this.tree : this.col; if (!f || !(speed > 1.6) || !mass || (car?.t.two && car.t.kind === 'bike')) return false;
      const l = Math.hypot(nx, nz) || 1; return f(post, car, speed, nx / l, nz / l, x, z, mass);
    },
  };
}

// a post that has lost its height (a stump) or is gone: the rigid-body world must forget the tall cylinder it made of it
export function shorten(ctx, post, h) {
  post.h = h; post.off = !h; ctx.vehicles?.gone(post); const w = ctx.physics, e = w?.statics.get(post); if (e) { w.world.removeCollider(e.c, false); w.statics.delete(post); }
}

// The blow on a piece of mass `mass` whose centre is hc above its foot: energy goes into the fracture, then momentum is shared.
// Returns velocity and spin for the body.
export function launch(car, dx, dz, x, z, { mass, hc, size, energy, speed, vmax = speed, y = .55 }) {
  const I = mass * size * size / 12; let vx = dx * speed * .3, vz = dz * speed * .3, vy = 0;
  if (car?.t) { tear(car, null, dx, dz, x, z, energy);
    const j = collide(car, null, { mass, I, x, y: hc, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }, dx, dz, x, y, z, .1); if (j) { vx = j.x / mass; vz = j.z / mass; vy = j.y / mass; } }
  const s = Math.hypot(vx, vz); if (s > vmax) { vx *= vmax / s; vz *= vmax / s; }
  return { vx, vy, vz, wx: (y - hc) * vz * mass / I * .5, wz: -(y - hc) * vx * mass / I * .5 };
}

// bounds of compound parts [x, y, z, hx, hy, hz, yaw, weight]
export function boundsOf(parts) {
  const min = { x: 1e9, y: 1e9, z: 1e9 }, max = { x: -1e9, y: -1e9, z: -1e9 };
  for (const [x, y, z, hx, hy, hz] of parts) { min.x = Math.min(min.x, x - hx); min.y = Math.min(min.y, y - hy); min.z = Math.min(min.z, z - hz); max.x = Math.max(max.x, x + hx); max.y = Math.max(max.y, y + hy); max.z = Math.max(max.z, z + hz); }
  return { min, max };
}

// Pieces with their own mesh. Capped: past the cap the oldest is taken away. Nothing is allocated while they move.
export class Chunks {
  constructor(ctx, max = 40) { this.ctx = ctx; this.max = max; this.list = []; this.pool = null; }
  // the pool is made ahead of time, so that the first blow does not pay for it
  prepare() { if (this.pool) return; this.pool = createPhysics(this.ctx, (x, z) => !!this.ctx.geo.inBuilding(x, z), this.max);
    this.pool.onRest = b => { this.write(b); b.o.body = null; }; this.pool.onWake = b => { b.o.body = b; }; }
  // o: {x, y, z, yaw}; parts as above; v = {vx, vy, vz, wx, wy, wz}
  add(mesh, o, parts, mass, v = {}, opt = {}) {
    this.prepare();
    if (this.list.length >= this.max) this.remove(this.list[0]);
    const rec = { mesh, x: o.x, y: o.y || 0, z: o.z, yaw: o.yaw || 0, m: o.m, q: o.q, body: null, mat: opt.mat || 'stone' };
    mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; this.ctx.scene.add(mesh); this.list.push(rec);
    rec.body = this.pool.add(rec, boundsOf(parts), mass, v.vx || 0, v.vy || 0, v.vz || 0, v.wx || 0, v.wy || 0, v.wz || 0, { parts, friction: .8, restitution: .12, noPerch: true, ...opt });
    this.write(rec.body); return rec;
  }
  remove(rec) {
    const i = this.list.indexOf(rec); if (i >= 0) this.list.splice(i, 1);
    const b = rec.body; if (b?.on && b.o === rec) { const f = this.pool.onRest; this.pool.onRest = null; this.pool.sleep(b); this.pool.onRest = f; }
    this.ctx.loose?.forget(rec); this.ctx.physics?.forget(rec); this.ctx.scene.remove(rec.mesh); rec.mesh.geometry.dispose();
  }
  write(b) { const m = b.o.mesh; this.pool.matrix(b, m.matrix.elements, 0); m.matrixWorldNeedsUpdate = true; }
  update(dt) { if (!this.pool?.count) return; this.pool.step(dt); for (const b of this.pool.bodies) if (b.on) this.write(b); }
}
