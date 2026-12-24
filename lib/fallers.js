// Snapped posts as rigid bodies (lib/physics.js): they tip the way they were hit and come to rest against whatever is there.
// The owner keeps the returned record: rec.m is the model matrix now (and for good once at rest), draw(rec) puts it on screen.
import { createPhysics } from './physics.js';
import { collide, tear } from './impact.js';

// a part of a compound body from its bounds in model space: centre, half sizes, turn about y, weight per volume against the others
export const part = (x0, y0, z0, x1, y1, z1, yaw = 0, dense = 1) => [(x0+x1)/2, (y0+y1)/2, (z0+z1)/2, (x1-x0)/2, (y1-y0)/2, (z1-z0)/2, yaw, dense];

function bounds(parts) {
  const min = { x: 1e9, y: 1e9, z: 1e9 }, max = { x: -1e9, y: -1e9, z: -1e9 };
  for (const [x, y, z, hx, hy, hz, yaw] of parts) { const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), ex = hx*c + hz*s, ez = hx*s + hz*c;
    min.x = Math.min(min.x, x-ex); min.y = Math.min(min.y, y-hy); min.z = Math.min(min.z, z-ez); max.x = Math.max(max.x, x+ex); max.y = Math.max(max.y, y+hy); max.z = Math.max(max.z, z+ez); }
  return { min, max };
}

export class Fallers {
  constructor(ctx, max = 16) { this.ctx = ctx; this.max = max; this.pool = null; this.live = []; }
  // pose = {x, z, yaw, lift?} or {matrix: Matrix4, lift?}; lift = height of the floor it stands on (bridge deck), which the world does not know.
  // e = the crash event; land(rec) is called at the first hard landing
  drop(pose, parts, mass, e, draw, land) {
    if (!this.pool) {                        // made at the first knock, so the engine has had time to start
      this.pool = createPhysics(this.ctx, (x, z) => !!this.ctx.geo.inBuilding(x, z), this.max);
      this.pool.onWake = b => { const r = b.o.rec; r.body = b; if (!this.live.includes(r)) this.live.push(r); };
      this.pool.onRest = b => { const r = b.o.rec; if (!r) return; this.read(r, b); r.body = null; const i = this.live.indexOf(r); if (i >= 0) this.live.splice(i, 1); r.draw(r); };
    }
    const lift = pose.lift || 0, m = new Float64Array(16), q = new Float64Array(4);
    if (pose.matrix) { const a = pose.matrix.elements; m.set(a); m[13] -= lift; q[3] = Math.sqrt(Math.max(0, 1 + a[0] + a[5] + a[10])) / 2 || 1e-6; q[0] = (a[6] - a[9]) / (4*q[3]); q[1] = (a[8] - a[2]) / (4*q[3]); q[2] = (a[1] - a[4]) / (4*q[3]); }
    else { const c = Math.cos(pose.yaw || 0), s = Math.sin(pose.yaw || 0); m[0] = c; m[2] = -s; m[5] = 1; m[8] = s; m[10] = c; m[12] = pose.x; m[14] = pose.z; m[15] = 1; q[1] = Math.sin((pose.yaw || 0)/2); q[3] = Math.cos((pose.yaw || 0)/2); }
    const rec = { m: Float64Array.from(m), lift, draw, land, down: false, body: null, mat: 'metal' }; rec.m[13] += lift; rec.o = { m, q, rec };
    const box = bounds(parts), h = box.max.y, speed = e?.speed || 4, l = Math.hypot(e?.nx || 0, e?.nz || 0), dx = l ? -e.nx/l : 1, dz = l ? -e.nz/l : 0;
    // tipping about the foot, which itself is kicked along; tall poles turn more slowly
    // the engine takes the velocity of the centre of mass; wide things (shelters) need a harder shove to go over at all
    let V = 0, hc = 0; for (const p of parts) { const n = p[3]*p[4]*p[5]*p[7]; V += n; hc += p[1]*n; } hc /= V;
    const c = Math.cos(pose.yaw || 0), sn = Math.sin(pose.yaw || 0), foot = bounds(parts.filter(p => p[1] - p[4] < .2)), e2 = (Math.abs(dx*c - dz*sn)*(foot.max.x - foot.min.x) + Math.abs(dx*sn + dz*c)*(foot.max.z - foot.min.z))/2, R2 = hc*hc + e2*e2;
    const need = 2 * Math.sqrt(1.5*9.81*(Math.sqrt(R2) - hc)/R2);
    const w = Math.min(3.2, Math.max(need, (.7 + speed*.1) * Math.min(1, Math.sqrt(3.3/h)))), v = w * hc*.7 + speed*.18, spin = Math.sin(m[12]*7.3 + m[14]*3.1) * .5;
    let vx = dx*v, vy = .3, vz = dz*v, wx = dz*w, wy = spin, wz = -dx*w;
    const car = e?.vehicle;
    if (car?.t && l) {      // struck by a car: the mounting takes its toll, then the post gets exactly what the car gives up, at bumper height
      e.taken = true; const px = m[12], pz = m[14];
      tear(car, null, dx, dz, px, pz, 2*(e.need || 0));
      const span = Math.max(h, box.max.x - box.min.x, box.max.z - box.min.z), I = mass*span*span/12, y = Math.min(.5, h);
      const j = collide(car, null, { mass, I, x: px, y: hc, z: pz, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }, dx, dz, px, y, pz, .2);
      if (j) { vx = j.x/mass; vz = j.z/mass; vy = .3 + j.y/mass; wx = (y - hc)*j.z/I; wz = -(y - hc)*j.x/I;
        const s = Math.hypot(wx, wz); if (s < need || s > 12) { const k = Math.max(need, Math.min(12, s))/(s || 1); wx *= k; wz *= k; if (!s) { wx = dz*need; wz = -dx*need; } } }
    }
    rec.body = this.pool.add(rec.o, box, mass, vx, vy, vz, wx, wy, wz, { parts, friction: .75, restitution: .2, noPerch: true });
    this.live.push(rec); return rec;
  }
  read(r, b) { this.pool.matrix(b, r.m, 0); r.m[13] += r.lift; }
  // every frame; true while something is still moving
  step(dt) {
    if (!this.live.length) return false;
    this.pool.step(dt);
    for (let i = this.live.length - 1; i >= 0; i--) { const r = this.live[i], b = r.body; this.read(r, b); if (b.hit > 1.5 && !r.down) { r.down = true; r.land?.(r); } r.draw(r); }
    return true;
  }
}
