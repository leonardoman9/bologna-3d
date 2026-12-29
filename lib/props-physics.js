// Simple rigid bodies for props that were knocked over: gravity, bounces on flat ground, friction, spin, rest. Corners of the box touch the ground.
// Coordinates are flat (y = height above the local ground). No allocation per step; at most MAX bodies move at once.
import { top } from './treads.js';
export const MAX = 48;
const G = 9.81;
const W = { x: 0, y: 0, z: 0 };
class Body { constructor() { this.on = false; this.o = null; this.px = this.py = this.pz = this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; this.q = new Float64Array(4); this.hx = this.hy = this.hz = .1; this.ox = this.oy = this.oz = 0; this.im = this.ii = 1; this.calm = this.age = 0; this.r = new Float64Array(9); this.hit = 0; } }
export class Physics {
  constructor(blocked) { this.bodies = Array.from({ length: MAX }, () => new Body()); this.blocked = blocked; this.count = 0; this.tick = 0; }
  // o = prop {x, z, yaw}, box = model bounds, v = velocity, w = spin
  add(o, box, mass, vx, vy, vz, wx, wy, wz, opt) {
    for (const q of this.bodies) if (q.on && q.o === o) this.sleep(q);
    let b = null; for (const q of this.bodies) if (!q.on) { b = q; break; } if (!b) { b = this.bodies[0]; for (const q of this.bodies) if (q.age > b.age) b = q; this.sleep(b); }
    this.loose?.forget(o); b.on = true; b.o = o; b.age = b.calm = 0; b.mass = mass; b.opt = opt; b.hitM = null; b.hitT = 0; b.hx = (box.max.x-box.min.x)/2; b.hy = (box.max.y-box.min.y)/2; b.hz = (box.max.z-box.min.z)/2; b.ox = (box.max.x+box.min.x)/2; b.oy = (box.max.y+box.min.y)/2; b.oz = (box.max.z+box.min.z)/2;
    if (o.m) { const m = o.m; b.q.set(o.q); this.rot(b); b.px = m[12] + b.r[0]*b.ox + b.r[1]*b.oy + b.r[2]*b.oz; b.py = m[13] + b.r[3]*b.ox + b.r[4]*b.oy + b.r[5]*b.oz; b.pz = m[14] + b.r[6]*b.ox + b.r[7]*b.oy + b.r[8]*b.oz; }
    else { b.q[0] = b.q[2] = 0; b.q[1] = Math.sin(o.yaw/2); b.q[3] = Math.cos(o.yaw/2); this.rot(b); b.px = o.x + b.r[0]*b.ox + b.r[2]*b.oz; b.py = b.oy + .01 + (o.fl || 0); b.pz = o.z + b.r[6]*b.ox + b.r[8]*b.oz; }
    b.im = 1/mass; b.ii = 3/(mass*(b.hx*b.hx+b.hy*b.hy+b.hz*b.hz)*1.25); b.vx = vx; b.vy = vy; b.vz = vz; b.wx = wx; b.wy = wy; b.wz = wz; this.count++; return b;
  }
  rot(b) { const [x, y, z, w] = b.q, r = b.r; r[0] = 1-2*(y*y+z*z); r[1] = 2*(x*y-w*z); r[2] = 2*(x*z+w*y); r[3] = 2*(x*y+w*z); r[4] = 1-2*(x*x+z*z); r[5] = 2*(y*z-w*x); r[6] = 2*(x*z-w*y); r[7] = 2*(y*z+w*x); r[8] = 1-2*(x*x+y*y); }
  // writes the model matrix of a body
  matrix(b, m, i = 0) { const r = b.r; m[i] = r[0]; m[i+1] = r[3]; m[i+2] = r[6]; m[i+3] = 0; m[i+4] = r[1]; m[i+5] = r[4]; m[i+6] = r[7]; m[i+7] = 0; m[i+8] = r[2]; m[i+9] = r[5]; m[i+10] = r[8]; m[i+11] = 0;
    m[i+12] = b.px-(r[0]*b.ox+r[1]*b.oy+r[2]*b.oz); m[i+13] = b.py-(r[3]*b.ox+r[4]*b.oy+r[5]*b.oz); m[i+14] = b.pz-(r[6]*b.ox+r[7]*b.oy+r[8]*b.oz); m[i+15] = 1; }
  sleep(b) { b.on = false; this.count--; this.loose?.rest(b, this); this.onRest?.(b); }
  shove(b, dx, dz, vx, vz, wy) { b.px += dx; b.pz += dz; b.vx = vx; b.vz = vz; if (wy) b.wy = wy; b.calm = 0; }
  kick(b, j, px, py, pz) {
    const x = px - b.px, y = py - b.py, z = pz - b.pz; b.vx += j.x*b.im; b.vy += j.y*b.im; b.vz += j.z*b.im; b.wx += (y*j.z - z*j.y)*b.ii; b.wy += (z*j.x - x*j.z)*b.ii; b.wz += (x*j.y - y*j.x)*b.ii; b.calm = 0;
  }
  spin(b) { W.x = b.wx; W.y = b.wy; W.z = b.wz; return W; }
  step(dt) {
    this.tick++; if (!this.count) return; const n = 3, h = Math.min(dt, .05)/n;
    for (const b of this.bodies) { if (!b.on) continue; b.age += dt; b.hit = 0; const x0 = b.px, z0 = b.pz; let touch = 0;
      for (let s = 0; s < n; s++) {
        b.vy -= G*h; b.px += b.vx*h; b.py += b.vy*h; b.pz += b.vz*h;
        const q = b.q, hw = h*.5, ax = b.wx*hw, ay = b.wy*hw, az = b.wz*hw, x = q[0], y = q[1], z = q[2], w = q[3]; q[0] = x+ax*w+ay*z-az*y; q[1] = y+ay*w+az*x-ax*z; q[2] = z+az*w+ax*y-ay*x; q[3] = w-ax*x-ay*y-az*z; const L = 1/Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= L; q[1] *= L; q[2] *= L; q[3] *= L; this.rot(b); const r = b.r;
        const ground = this.ctx?.geo ? top(this.ctx.geo, b.px, b.pz) : 0; let low = 0; for (let c = 0; c < 8; c++) { const cx = c & 1 ? b.hx : -b.hx, cy = c & 2 ? b.hy : -b.hy, cz = c & 4 ? b.hz : -b.hz, rx = r[0]*cx+r[1]*cy+r[2]*cz, ry = r[3]*cx+r[4]*cy+r[5]*cz, rz = r[6]*cx+r[7]*cy+r[8]*cz, d = b.py+ry-ground; if (d >= 0) continue; if (d < low) low = d; touch = 1;
          const vy = b.vy+b.wz*rx-b.wx*rz; if (vy >= 0) continue; const vx = b.vx+b.wy*rz-b.wz*ry, vz = b.vz+b.wx*ry-b.wy*rx;
          const e = vy < -1.2 ? .32 : 0, j = -(1+e)*vy/(b.im+(rx*rx+rz*rz)*b.ii); if (-vy > b.hit) b.hit = -vy; const vt = Math.hypot(vx, vz); let jx = 0, jz = 0; if (vt > 1e-4) { const f = Math.min(.55*j, vt/(b.im+(ry*ry+(rx*rx+rz*rz)*.5)*b.ii)); jx = -vx/vt*f; jz = -vz/vt*f; }
          b.vx += jx*b.im; b.vy += j*b.im; b.vz += jz*b.im; b.wx += (ry*jz-rz*j)*b.ii; b.wy += (rz*jx-rx*jz)*b.ii; b.wz += (rx*j-ry*jx)*b.ii; }
        if (low < 0) b.py -= low*.6;
      }
      if (touch) { const k = Math.max(0, 1-dt*1.6); b.wx *= k; b.wy *= k; b.wz *= k; }
      if (b.vx*b.vx+b.vz*b.vz > .3 && this.blocked(b.px, b.pz)) { b.px = x0; b.pz = z0; b.vx *= -.35; b.vz *= -.35; b.wy = -b.wy; }
      if (this.ctx?.propAudio) this.ctx.propAudio.body(b, dt);
      const still = b.vx*b.vx+b.vy*b.vy+b.vz*b.vz < .05 && b.wx*b.wx+b.wy*b.wy+b.wz*b.wz < .25; b.calm = still && touch ? b.calm+dt : 0; if (b.calm > .35 || b.age > 12) { this.sleep(b); }
    }
  }
}
