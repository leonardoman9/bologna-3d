// Where a vehicle is struck. Whoever works out an impulse on a vehicle along the ground (lib/driving.js, lib/vehicle-hit.js,
// lib/impact.js, the blast in layers/fire.js) also leaves it here with the height of the contact: `struck`. The change of
// speed and of heading along the ground stays theirs; lib/rollover.js takes from here only what those two dimensions cannot
// hold, the turning about the horizontal axes, so nothing is counted twice.
// height of the centre of mass: a tall body is mostly air
export const centre = t => (t.h || 1.5) * (t.h > 1.9 ? .34 : .38);

// the part of the bodywork that meets things there, from its lower to its upper edge: a bumper and bonnet at the ends, the
// doors up to the windows at the flanks (all the way up on a van or a lorry)
const A = { lo: 0, hi: 0, end: false }, B = { lo: 0, hi: 0, end: false };
function patch(v, dx, dz, o) {
  const t = v.t, H = t?.h || 1.5, s = Math.sin(v.yaw), c = Math.cos(v.yaw); o.end = Math.abs(dx*s + dz*c) / v.hl > Math.abs(dx*c - dz*s) / v.hw;
  if (!t || v.bus) { o.lo = .35; o.hi = 2.6; }      // bus or tram
  else if (t.two) { o.lo = .3; o.hi = .9; }
  else if (v.tip && v.tip.up < .8) { o.lo = 0; o.hi = 2 * (v.tip.y + centre(t) * v.tip.up); }      // on its side: whatever of it is there
  else if (o.end) { o.lo = Math.min(.2*H, .4); o.hi = Math.min(.5*H, 1.1); }
  else { o.lo = Math.min(.15*H, .35); o.hi = H > 1.9 ? .9*H : .62*H; }
  return o;
}
// the height at which v is touched at (x, z): the middle of what the two have in common. `o`: the other vehicle, if it is
// one; `top`: how tall the other thing is (a kerb or a step, a bollard, a wall)
export function touch(v, x, z, o = null, top = 1e9) {
  const a = patch(v, x - v.x, z - v.z, A);
  if (o) { const b = patch(o, x - o.x, z - o.z, B); return (Math.max(a.lo, b.lo) + Math.min(a.hi, b.hi)) / 2; }
  if (top < a.lo) return a.end ? Math.max(top / 2, v.t.wr || .3) : top / 2;      // wheels: at the ends the push goes through the axle
  return (a.lo + Math.min(a.hi, top)) / 2;
}

// The impulse (jx, jz), in N s, on v at height y. To be called before v's speed is changed. `spend`: the energy the contact
// itself loses, in joules: turning the vehicle over can take no more than that.
export function struck(v, jx, jz, y, spend) {
  const h = v.blow ||= { n: 0, jx: 0, jz: 0, jy: 0, mx: 0, mz: 0, e: 0 };
  if (!h.n && v.mode !== 1 && v.mode !== 2) { const s = v.seen ||= { vx: 0, vz: 0 }; s.vx = v.vx || 0; s.vz = v.vz || 0; }      // nobody was watching it until now
  h.n++; h.jx += jx; h.jz += jz; h.mx += y*jz; h.mz -= y*jx; h.e += spend;
}
// an upward impulse, (x, z) metres from the middle (an explosion underneath)
export function heaved(v, jy, x, z) { struck(v, 0, 0, 0, Infinity); const h = v.blow; h.jy += jy; h.mx -= z*jy; h.mz += x*jy; }
export function forget(h) { h.n = h.jx = h.jz = h.jy = h.mx = h.mz = h.e = 0; }

// Sideways over the edge of a pavement: the rims on that side strike the kerb, which stops part of the slide low down
const KERB = .12, HELD = .22;
export function trip(v) {
  const rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw), w = v.vx*rx + v.vz*rz; if (Math.abs(w) < 2.5) return;
  const d = -HELD*w, m = v.t.mass; struck(v, d*rx*m, d*rz*m, KERB, m*(w*w - (w + d)**2)/2); v.vx += d*rx; v.vz += d*rz;
}
