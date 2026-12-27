import { boxes } from './vehicle-hit.js';
// Where a vehicle may stand: all of it clear of walls, buildings and fixed posts. Collisions only push a vehicle while it
// moves, and only its upright box, so whatever appears, is left or comes to rest somewhere is checked here once.

// The ground a vehicle covers. A two-wheeler on its side reaches its own height out to the side it fell on: `off` is how
// far the middle of that area lies to the right of the vehicle.
function shape(v) {
  const t = v.t, lean = t.two && !v.slot ? Math.sin(v.roll || 0) : 0, e = Math.abs(lean) > .3 ? lean * t.h * .9 : 0;
  return { hw: t.hw - .02 + Math.abs(e) / 2, hl: t.hl - .04, off: -e / 2 };
}

// does the segment a-b enter the box? (clipped against its two pairs of sides; no garbage: drivers ask this many times a second)
let t0 = 0, t1 = 1;
function slab(p, q, h) {
  const d = q - p; if (Math.abs(d) < 1e-9) return Math.abs(p) <= h;
  const u = (-h - p) / d, w = (h - p) / d; t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); return t0 <= t1;
}
function crosses(x, z, s, c, hw, hl, a, b) {
  const ax = a[0] - x, az = a[1] - z, bx = b[0] - x, bz = b[1] - z;
  t0 = 0; t1 = 1;
  return slab(ax*c - az*s, bx*c - bz*s, hw) && slab(-ax*s - az*c, -bx*s - bz*c, hl);
}

export function clear(geo, X, Z, yaw, { hw, hl, off = 0 }) {
  const s = Math.sin(yaw), c = Math.cos(yaw), x = X + c*off, z = Z - s*off, R = Math.hypot(hw, hl);
  for (const w of geo.walls.near(x, z, R)) if (!w.off && crosses(x, z, s, c, hw, hl, w.a, w.b)) return false;
  if (geo.inBuilding(x, z) && !geo.walkIn?.some(f => f(x, z))) return false;
  for (const p of geo.posts.near(x, z, R)) {
    if (p.off || p.owner || !(p.r > 0)) continue;                     // street furniture gives way, columns and trunks do not
    const dx = p.x - x, dz = p.z - z; if (Math.hypot(Math.max(0, Math.abs(dx*c - dz*s) - hw), Math.max(0, Math.abs(-dx*s - dz*c) - hl)) < p.r - .03) return false;
  }
  return true;
}

// is there a wall between two spots? Nothing may be moved through one into the yard behind it
function walled(geo, x, z, X, Z) {
  const dx = X - x, dz = Z - z, L = Math.hypot(dx, dz); if (L < .01) return false;
  for (const w of geo.walls.near((x + X) / 2, (z + Z) / 2, L / 2 + 1)) {
    if (w.off) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], q = dx*ez - dz*ex; if (Math.abs(q) < 1e-9) continue;
    const t = ((w.a[0] - x)*ez - (w.a[1] - z)*ex) / q, u = ((w.a[0] - x)*dz - (w.a[1] - z)*dx) / q; if (t > 0 && t < 1 && u >= 0 && u <= 1) return true;
  }
  return false;
}

// Move v to the closest pose where it is clear: first where it is, then ever further, keeping its heading or lying
// along the nearest wall. Returns false (and leaves it alone) when there is none within `reach` metres.
export function unstick(ctx, v, reach = 6, taken = null) {
  const geo = ctx.geo.under?.(v) || ctx.geo, S = shape(v), x = v.x, z = v.z, yaw = v.yaw;
  if (clear(geo, x, z, yaw, S)) return true;
  let along = yaw, bd = 1e9;
  for (const w of geo.walls.near(x, z, 4)) {
    if (w.off) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], u = Math.max(0, Math.min(1, ((x - w.a[0])*ex + (z - w.a[1])*ez) / (ex*ex + ez*ez || 1))), d = Math.hypot(x - w.a[0] - u*ex, z - w.a[1] - u*ez);
    if (d < bd) { bd = d; along = Math.atan2(-ex, -ez); }
  }
  if (Math.cos(along - yaw) < 0) along += Math.PI;
  const indoors = !!geo.inBuilding(x, z);
  for (let d = 0; d <= reach; d += .2) for (let i = 0, n = d ? 16 : 1; i < n; i++) {
    const a = i / n * Math.PI * 2, X = x + Math.cos(a)*d, Z = z + Math.sin(a)*d;
    for (const Y of [yaw, along, along + Math.PI]) {
      if (!clear(geo, X, Z, Y, S) || taken?.(X, Z, Y) || (!indoors && walled(geo, x, z, X, Z))) continue;
      v.x = X; v.z = Z; v.yaw = Y; return true;
    }
  }
  return false;
}

// would v at that pose sit in one of these movers' boxes?
const probe = { x: 0, z: 0, yaw: 0, hw: 0, hl: 0 }, hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, near = [];
export const occupied = (ctx, v) => (x, z, yaw) => {
  probe.x = x; probe.z = z; probe.yaw = yaw; probe.hw = v.t.hw; probe.hl = v.t.hl;
  return ctx.movers.near(x, z, v.t.hl + 7, near).some(m => m !== v.m && m.kind !== 'ped' && boxes(probe, m, hit));
};
