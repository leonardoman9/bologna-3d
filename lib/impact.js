// One law for a vehicle meeting a loose thing, used by every system that can see the contact (standing props, snapped posts,
// lying and flying things): an impulse at the point of contact, with restitution and friction, computed from the velocity the
// two have there *now*. What the thing gains the vehicle loses. Once it has been applied the two are no longer closing, so a
// second system looking at the same contact finds nothing left to give. Masses are in kg, coordinates flat (x, z; y up).
import { struck, touch } from './blow.js';
const E = .25, MU = .3, LIFT = .18;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const vInertia = v => v.t.mass*(v.hl*v.hl + v.hw*v.hw)/3;
export const boxInertia = (mass, hx, hy, hz) => Math.max(1e-3, mass*(hx*hx + hy*hy + hz*hz)*2/9);

// velocity and yaw rate of a vehicle: driven along its lane (mode 0), by the player (2), or loose
export function motion(v, m) {
  if (!v.mode) return { x: m ? m.vx : -Math.sin(v.yaw)*v.v, z: m ? m.vz : -Math.cos(v.yaw)*v.v, w: 0 };
  return { x: v.vx, z: v.vz, w: (v.mode === 2 ? v.r : v.w) || 0 };
}

// takes the impulse (jx, jz), applied at (px, pz), off a vehicle
export function push(v, jx, jz, px, pz, m = v.m) {
  const mass = v.t.mass;
  if (!v.mode) {      // on its lane: only the part along the road can change its speed, the tyres take the rest
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), was = v.v; v.v = Math.max(0, v.v + (jx*fx + jz*fz)/mass);
    if (m && was > 0) { m.vx *= v.v/was; m.vz *= v.v/was; } return;
  }
  // a car (lib/vehicle-world.js) sends street furniture flying and drives on, hardly disturbed: the author's choice over the laws.
  // A fraction of the blow, never more than a twentieth of its speed, no turning
  if (v.rig) { const s = Math.hypot(v.vx, v.vz), l = Math.hypot(jx, jz) / mass, k = l > 0 ? Math.min(.25, .05*s/l) : 0; v.vx += jx/mass*k; v.vz += jz/mass*k; if (m) { m.vx = v.vx; m.vz = v.vz; } return; }
  struck(v, jx, jz, touch(v, px, pz), .3*(jx*jx + jz*jz)/mass); v.vx += jx/mass; v.vz += jz/mass;
  const w = ((pz - v.z)*jx - (px - v.x)*jz)/vInertia(v); if (v.mode === 2) v.r = (v.r || 0) + w; else v.w = (v.w || 0) + w;
  if (m) { m.vx = v.vx; m.vz = v.vz; }
}

// o = the thing {mass, I, x, y, z, vx, vy, vz, wx, wy, wz}; (nx, nz) points from the vehicle into it; (px, py, pz) is the contact.
// The vehicle is slowed here; returns the impulse on the thing {x, y, z}, or null if the two are not closing.
const J = { x: 0, y: 0, z: 0 };
export function collide(v, m, o, nx, nz, px, py, pz, e = E) {
  const c = motion(v, m), ax = px - v.x, az = pz - v.z, rx = px - o.x, ry = py - o.y, rz = pz - o.z;
  const X = c.x + c.w*az - (o.vx + o.wy*rz - o.wz*ry), Z = c.z - c.w*ax - (o.vz + o.wx*ry - o.wy*rx);
  const vn = X*nx + Z*nz; if (!(vn > 0)) return null;
  const Iv = vInertia(v), k = (ux, uz) => { const a = v.mode ? az*ux - ax*uz : 0, b = rz*ux - rx*uz; return 1/v.t.mass + a*a/Iv + 1/o.mass + (b*b + ry*ry)/o.I; };
  const jn = (1 + e)*vn/k(nx, nz), tx = -nz, tz = nx, jt = clamp((X*tx + Z*tz)/k(tx, tz), -MU*jn, MU*jn);
  J.x = jn*nx + jt*tx; J.z = jn*nz + jt*tz; J.y = o.mass < 100 ? LIFT*jn : 0;      // the slope of a bumper lifts what is light; the road takes the reaction
  push(v, -J.x, -J.z, px, pz, m); return J;
}

// tearing a thing off its mounting takes `energy` joules out of the blow before anything can fly: that momentum goes to the ground
export function tear(v, m, nx, nz, px, pz, energy) {
  const c = motion(v, m), vn = c.x*nx + c.z*nz; if (!(vn > 0) || !energy) return 0;
  const left = Math.sqrt(Math.max(vn*vn*.25, vn*vn - 2*energy/v.t.mass)), j = v.t.mass*(vn - left);
  push(v, -j*nx, -j*nz, px, pz, m); return j;
}

// where a vehicle's box meets something at (x, z): the contact point on its outline and the way out of it
const C = { px: 0, pz: 0, nx: 0, nz: 0 };
export function contact(v, x, z) {
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = x - v.x, dz = z - v.z, side = dx*c - dz*s, fore = -dx*s - dz*c;
  const a = clamp(side, -v.hw, v.hw), b = clamp(fore, -v.hl, v.hl);
  C.px = v.x + c*a - s*b; C.pz = v.z - s*a - c*b;
  if (Math.abs(fore)/v.hl >= Math.abs(side)/v.hw) { const k = fore < 0 ? -1 : 1; C.nx = -s*k; C.nz = -c*k; }
  else { const k = side < 0 ? -1 : 1; C.nx = c*k; C.nz = -s*k; }
  return C;
}
