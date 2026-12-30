// Steps, plinths, platforms and stairs under anything that rolls or walks: the one law (CONTRACT.md, "Steps").
// Whatever raises the ground is declared once, to geo.floor (geo.addSurface / geo.addFloor, or a wrapper of geo.floor);
// vehicles, loose things and the walker read it from here, so a new place inherits all of it.
// A "step height" is what stands above the road surface itself (geo.vfloor / geo.roadFloor: bridges, rubble).

const CELL = 8, SPAN = .5, cells = new Map();
let owner = null;                                             // the geo the cache belongs to

export function top(geo, x, z, o = null, v = null) {
  if (!geo.floor) return 0;
  const f = o && geo.floorFor ? geo.floorFor(o, x, z) : geo.floor(x, z);
  const base = v ? geo.vfloor(v, x, z) : geo.roadFloor?.(x, z) || 0;
  return f - base > .005 ? f - base : 0;
}

// is there any step within r of this spot? Looked up in 8 m cells, each sampled once, the first time something comes near
// For drawing only (`lazy`): a cell not sampled yet costs a few hundred floor lookups, so only a little is spent on new
// ones at a time and the answer is null meanwhile ("not known yet": ask again next frame).
let since = 0, spent = 0;
export function stepped(geo, x, z, r, lazy = false) {
  if (!geo.floor) return false;
  if (owner !== geo) { cells.clear(); owner = geo; }
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
    const k = i * 8192 + j; let q = cells.get(k);
    if (q === undefined) {
      let t0 = 0; if (lazy) { t0 = performance.now(); if (t0 - since > 14) { since = t0; spent = 0; } else if (spent >= 1) return null; }
      q = false;
      for (let a = 0; a <= CELL / SPAN && !q; a++) for (let b = 0; b <= CELL / SPAN && !q; b++) if (top(geo, i * CELL + a * SPAN, j * CELL + b * SPAN) > .02) q = true;
      cells.set(k, q); if (lazy) spent += performance.now() - t0;
    }
    if (q) return true;
  }
  return false;
}

// the tallest riser a vehicle gets over; anything taller it runs into
const CLIMB = { kick: .08, bike: .22, ebike: .22, cargo: .16, scooter: .25, moto: .26, ferraresi: .22, mini: .26, suv: .3, lorry: .32, van: .28, coach: .26 };      // a 25 cm threshold or step is climbed
export const climbOf = t => CLIMB[t.n] ?? (t.two ? .25 : .26);
export const BUS_CLIMB = .12;                                  // 12 to 18 m of city bus: the Crescentone, not a flight of steps

// one wheel of radius r, rolling over edges rather than jumping up them
const WHEEL_K = [0, -.5, .5, -.85, .85];
function wheel(geo, o, v, x, z, fx, fz, r) {
  let h = 0;
  for (let i = 0; i < 5; i++) { const k = WHEEL_K[i], d = k * r, t = top(geo, x + fx * d, z + fz * d, o, v) - (r - Math.sqrt(r * r - d * d)); if (t > h) h = t; }
  return h;
}

// Where the vehicle rests on the steps: v.stepY (lift), v.stepP (nose up), v.stepR (right side up). Wheels stand on the
// surface and no part of the underside goes into it. Kept until the vehicle moves.
// `far`: distance from the eye. Beyond 40 m the ground may be looked up a frame or two late, and a moving vehicle
// is stood on its steps again only every quarter of a metre.
export function pose(geo, v, dt = 1, far = 0) {
  if (v.rig) { v.stepY = v.stepP = v.stepR = 0; v.stepAt = null; return; }      // its own springs stand on them
  const t = v.t, on = !v.deep && stepped(geo, v.x, v.z, v.hl + .5, far > 40);
  if (on === null) return;
  if (!on) { if (v.stepY || v.stepP || v.stepR) v.stepY = v.stepP = v.stepR = 0; v.stepAt = null; return; }
  const c = v.stepAt ||= [1e9, 0, 0, 0, 0, 0];
  if (Math.abs(c[0] - v.x) + Math.abs(c[1] - v.z) + Math.abs(c[2] - v.yaw) > (far > 40 ? .25 : .004)) {
    c[0] = v.x; c[1] = v.z; c[2] = v.yaw;
    const s = Math.sin(v.yaw), k = Math.cos(v.yaw), fx = -s, fz = -k, rx = k, rz = -s, r = t.wr || .3, b = (t.wb || v.hl * 1.3) / 2, a = t.two ? 0 : v.hw * .84;
    const fl = wheel(geo, v, v, v.x + rx * -a + fx * b, v.z + rz * -a + fz * b, fx, fz, r), fr = a ? wheel(geo, v, v, v.x + rx * a + fx * b, v.z + rz * a + fz * b, fx, fz, r) : fl;
    const bl = wheel(geo, v, v, v.x + rx * -a + fx * -b, v.z + rz * -a + fz * -b, fx, fz, r), br = a ? wheel(geo, v, v, v.x + rx * a + fx * -b, v.z + rz * a + fz * -b, fx, fz, r) : bl;
    const P = (fl + fr - bl - br) / (4 * b), R = a ? (fr + br - fl - bl) / (4 * a) : 0;
    let y = Math.max(fl - b * P + a * R, fr - b * P - a * R, bl + b * P + a * R, br + b * P - a * R);      // no wheel below its step
    if (!t.two) {                                              // the underside: sills and bumpers over the edges between and beyond the wheels
      const n = Math.max(4, Math.ceil(v.hl * 2 / .45));
      for (let i = 0; i <= n; i++) { const lz = (i / n * 2 - 1) * v.hl, d = Math.abs(Math.abs(lz) - b); if (d < r) continue;
        const gap = Math.abs(lz) < b ? Math.min(.3, r * .65) : .27;
        for (let li = 0; li < 3; li++) { const lx = (li - 1) * v.hw * .8; y = Math.max(y, top(geo, v.x + rx * lx + fx * lz, v.z + rz * lx + fz * lz, v, v) - gap - lz * P - lx * R); } }
    }
    c[3] = y; c[4] = Math.atan(P); c[5] = Math.atan(R);
  }
  const q = Math.min(1, dt * 24);
  v.stepY = (v.stepY || 0) + (c[3] - (v.stepY || 0)) * q; v.stepP = (v.stepP || 0) + (c[4] - (v.stepP || 0)) * q; v.stepR = (v.stepR || 0) + (c[5] - (v.stepR || 0)) * q;
}

// Did the move from (x0, z0, yaw0) run a part of the box b {x, z, yaw, hw, hl} into a riser taller than `climb`?
// Only a rise counts, so whatever already stands on a ledge can always get off it. Returns the point and the normal.
const HIT = { x: 0, z: 0, nx: 0, nz: 0, rise: 0 };
export function riser(geo, b, x0, z0, yaw0, climb, o = null) {
  if (b.deep || !stepped(geo, b.x, b.z, b.hl + .5)) return null;
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw), s0 = Math.sin(yaw0), c0 = Math.cos(yaw0), nz = Math.max(2, Math.ceil(b.hl * 2 / .6)), nx = Math.max(1, Math.ceil(b.hw * 2 / .7));
  let worst = 0;
  for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) {
    if (i && i < nz && j && j < nx) continue;                  // the outline is what meets things first
    const lx = (j / nx * 2 - 1) * b.hw, lz = (i / nz * 2 - 1) * b.hl;
    const x = b.x + c * lx - s * lz, z = b.z - s * lx - c * lz, px = x0 + c0 * lx - s0 * lz, pz = z0 - s0 * lx - c0 * lz;
    const rise = top(geo, x, z, o) - top(geo, px, pz, o);
    if (rise > climb && rise > worst) { worst = rise; HIT.x = x; HIT.z = z; HIT.rise = rise; HIT.nx = px - x; HIT.nz = pz - z; }
  }
  if (!worst) return null;
  // the face of the step: downhill from the point that hit it; failing that, back the way it came
  let gx = top(geo, HIT.x - .3, HIT.z, o) - top(geo, HIT.x + .3, HIT.z, o), gz = top(geo, HIT.x, HIT.z - .3, o) - top(geo, HIT.x, HIT.z + .3, o), l = Math.hypot(gx, gz);
  if (l < .01) { gx = HIT.nx; gz = HIT.nz; l = Math.hypot(gx, gz) || 1; }
  HIT.nx = gx / l; HIT.nz = gz / l; return HIT;
}

// somebody on foot: a ledge above the knee is not walked up (jumping gets higher)
export function walkStep(geo, P, x, z, nx, nz, lift = 0) {
  if (!stepped(geo, nx, nz, .5)) return [nx, nz];
  const max = .55 + lift, from = top(geo, x, z, P), ok = (a, b) => top(geo, a, b, P) - from <= max;
  const yy = lift + .4;
  return ok(nx, nz) ? [nx, nz] : ok(nx, z) && geo.free(nx, z, .35, true, yy) ? [nx, z] : ok(x, nz) && geo.free(x, nz, .35, true, yy) ? [x, nz] : [x, z];
}

// A step taken while standing on something above the ground (an upper floor, a table, rubble): the same walls stop it as
// on the street, at the height the body is at, and it never goes onto what is too high to step up to (`open`). Only one
// who is on top of a solid block of the map, where nothing could be told apart, walks free of it.
export function perchedStep(geo, x, z, mx, mz, r, y, open) {
  const free = !geo.solidAt(x, z);
  const [tx, tz] = free ? geo.move(x, z, mx, mz, r, y) : [x + mx, z + mz];
  if (open(tx, tz)) return [tx, tz];
  if (open(tx, z) && (!free || geo.free(tx, z, r, true, y))) return [tx, z];
  if (open(x, tz) && (!free || geo.free(x, tz, r, true, y))) return [x, tz];
  return [x, z];
}
