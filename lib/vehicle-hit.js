import { riser, climbOf } from './treads.js';
import { ON } from './vehicles.js';
import { damageVehicle, STREET } from './vehicle-damage.js';
import { push } from './impact.js';
import { struck, touch, forget } from './blow.js';
// Solid bodies for vehicles that nobody is steering along a path: knocked, sliding, spinning, burnt out. Each one is an
// oriented box of its real length and width, moved in steps short enough that nothing can be jumped over, and pushed out
// of walls, posts, props, other vehicles and people with an impulse at the point of contact.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, CELL = 16, STEP = .28;

// a post that snaps under a vehicle: whoever drops it (lib/fallers.js) settles the momentum on both sides
export function snapPost(ctx, v, p, need, speed, nx, nz) {
  const e = { x: p.x, z: p.z, nx, nz, speed: Math.max(speed, 3.6), kind: 'post', wall: null, post: p, vehicle: v, mass: v.t.mass, need, taken: false };
  ctx.bus.emit('crash', e); p.r = Math.min(p.r, -99);
  if (!e.taken) { const l = Math.hypot(nx, nz) || 1, k = 1 - clamp(need / (v.t.mass*speed) * .6, .1, .62); push(v, -(v.vx*nx + v.vz*nz)*(1 - k)*v.t.mass*nx/(l*l), -(v.vx*nx + v.vz*nz)*(1 - k)*v.t.mass*nz/(l*l), p.x, p.z); }      // nothing was there to fly
}

// Penetration of two rotated boxes: the axis of least overlap, pointing from b to a
const hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 };
export function boxes(a, b, o = hit) {
  let best = 1e9; const dx = a.x - b.x, dz = a.z - b.z;
  for (let k = 0; k < 4; k++) { const y = k < 2 ? a.yaw : b.yaw, ux = k % 2 ? Math.cos(y) : -Math.sin(y), uz = k % 2 ? -Math.sin(y) : -Math.cos(y);
    const ra = Math.abs(-Math.sin(a.yaw)*ux - Math.cos(a.yaw)*uz) * a.hl + Math.abs(Math.cos(a.yaw)*ux - Math.sin(a.yaw)*uz) * a.hw, rb = Math.abs(-Math.sin(b.yaw)*ux - Math.cos(b.yaw)*uz) * b.hl + Math.abs(Math.cos(b.yaw)*ux - Math.sin(b.yaw)*uz) * b.hw;
    const d = dx*ux + dz*uz, p = ra + rb - Math.abs(d); if (p <= 0) return false; if (p < best) { best = p; const s = d < 0 ? -1 : 1; o.nx = ux*s; o.nz = uz*s; } }
  o.d = best; const la = Math.min(a.hl, 1.2), lb = Math.min(b.hl, 1.2); o.x = (a.x*lb + b.x*la) / (la + lb); o.z = (a.z*lb + b.z*la) / (la + lb); return true;
}

// scratch space, reused: `own` for the body being stepped, `other` for a vehicle it shoves
const scratch = () => ({ walls: [], posts: [], n: 0, m: 0 }), own = scratch(), other = scratch(), movers = [];
const seg = { x: 0, z: 0, yaw: 0, hw: 0, hl: 0 }, sat = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, pair = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, pt = { x: 0, z: 0 }, imp = { x: 0, z: 0, r: 1, vx: 0, vz: 0, mass: 1, by: 'traffic' };

function gather(ctx, v, R, s) {
  const G = ctx.geo.under?.(v) || ctx.geo; s.n = s.m = 0;
  for (let i = Math.floor((v.x-R)/CELL); i <= Math.floor((v.x+R)/CELL); i++) for (let j = Math.floor((v.z-R)/CELL); j <= Math.floor((v.z+R)/CELL); j++) {
    const k = i*4096+j, a = G.walls.m.get(k), b = G.posts.m.get(k);
    if (a) for (const q of a) if (!q.off) s.walls[s.n++] = q;
    if (b) for (const q of b) if (!q.off) s.posts[s.m++] = q;
  }
  const props = G === ctx.geo && ctx.props?.solidNear?.(v.x, v.z, R); if (props) for (const q of props) if (!q.posts) s.posts[s.m++] = q;      // those with posts are in the grid already
}
export const solidPost = p => !(p.r <= 0 || p.off || (p.owner && p.owner.state !== 0) || (p.M && p.state !== 0));

// box against a wall segment: sat.n points out of the wall, sat.d is the depth, pt the touching point
function wallHit(v, w) {
  const a = w.a, b = w.b, dx = b[0]-a[0], dz = b[1]-a[1], l2 = dx*dx + dz*dz; if (l2 < 1e-6) return false;
  const u = clamp(((v.x-a[0])*dx + (v.z-a[1])*dz) / l2, 0, 1), X = v.x - a[0] - u*dx, Z = v.z - a[1] - u*dz; if (X*X + Z*Z >= v.hl*v.hl + v.hw*v.hw) return false;
  seg.x = a[0] + dx/2; seg.z = a[1] + dz/2; seg.yaw = Math.atan2(-dx, -dz); seg.hl = Math.sqrt(l2) / 2; if (!boxes(v, seg, sat)) return false;
  // the corners that are deepest, then back onto the wall itself
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw); let low = 1e9, x = 0, z = 0, n = 0;
  for (let k = 0; k < 4; k++) { const r = k & 1 ? v.hw : -v.hw, f = k & 2 ? v.hl : -v.hl, px = v.x + c*r - s*f, pz = v.z - s*r - c*f, d = px*sat.nx + pz*sat.nz; if (d < low - .06) { low = d; x = px; z = pz; n = 1; } else if (d < low + .06) { x += px; z += pz; n++; } }
  const t = clamp(((x/n-a[0])*dx + (z/n-a[1])*dz) / l2, 0, 1); pt.x = a[0] + t*dx; pt.z = a[1] + t*dz; return true;
}
// box against a round post
function postHit(v, p) {
  const r = p.r || .1, dx = p.x - v.x, dz = p.z - v.z; if (dx*dx + dz*dz >= (v.hl + r) ** 2 + v.hw * v.hw) return false;
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), lx = dx*c - dz*s, lz = -dx*s - dz*c, qx = clamp(lx, -v.hw, v.hw), qz = clamp(lz, -v.hl, v.hl); let nx, nz, d;
  if (qx !== lx || qz !== lz) { const ex = lx - qx, ez = lz - qz, e = Math.hypot(ex, ez); if (e >= r) return false; nx = -ex/e; nz = -ez/e; d = r - e; }
  else if (v.hw - Math.abs(lx) < v.hl - Math.abs(lz)) { nx = lx < 0 ? 1 : -1; nz = 0; d = v.hw - Math.abs(lx) + r; }
  else { nx = 0; nz = lz < 0 ? 1 : -1; d = v.hl - Math.abs(lz) + r; }
  sat.nx = nx*c - nz*s; sat.nz = -nx*s - nz*c; sat.d = d; pt.x = v.x + c*qx - s*qz; pt.z = v.z - s*qx - c*qz; return true;
}
// where two boxes touch: the corners of each that lie inside the other
function touching(a, b) {
  let x = 0, z = 0, n = 0;
  for (let q = 0; q < 2; q++) { const A = q ? b : a, B = q ? a : b, s = Math.sin(A.yaw), c = Math.cos(A.yaw), S = Math.sin(B.yaw), C = Math.cos(B.yaw);
    for (let k = 0; k < 4; k++) { const r = k & 1 ? A.hw : -A.hw, f = k & 2 ? A.hl : -A.hl, px = A.x + c*r - s*f, pz = A.z - s*r - c*f, dx = px - B.x, dz = pz - B.z; if (Math.abs(dx*C - dz*S) <= B.hw + .02 && Math.abs(dx*S + dz*C) <= B.hl + .02) { x += px; z += pz; n++; } } }
  if (n) { pt.x = x/n; pt.z = z/n; } else { pt.x = pair.x; pt.z = pair.z; }
}

const inertia = v => (v.hl*v.hl + v.hw*v.hw) / 3;
// a blow from something that does not give way: returns the speed of approach
function bounce(v, nx, nz, px, pz, tall) {
  const ax = px - v.x, az = pz - v.z, X = v.vx + v.w*az, Z = v.vz - v.w*ax, vn = X*nx + Z*nz; if (vn >= 0) return 0;
  const I = inertia(v), arm = az*nx - ax*nz, j = -1.2*vn / (1 + arm*arm/I), vx = v.vx, vz = v.vz, m = v.t.mass; v.vx += j*nx; v.vz += j*nz; v.w += j*arm/I;
  const tx = -nz, tz = nx, at = az*tx - ax*tz, vt = X*tx + Z*tz, f = clamp(-vt / (1 + at*at/I), -j*.3, j*.3); v.vx += f*tx; v.vz += f*tz; v.w = clamp(v.w + f*at/I, -6, 6);
  const X1 = v.vx, Z1 = v.vz; v.vx = vx; v.vz = vz; struck(v, (X1 - vx)*m, (Z1 - vz)*m, touch(v, px, pz, null, tall), -.4*j*vn*m); v.vx = X1; v.vz = Z1; return -vn;
}

export function report(T, v, speed, x, z, nx, nz, kind, wall, post) {
  if (speed < 3 || T.now < (v.crashT || 0)) return; v.crashT = T.now + .12;
  T.ctx.bus.emit('crash', { x, z, nx, nz, speed, kind, wall, post, vehicle: v, mass: v.t.mass,
    surfaceId: wall?.surfaceId ?? wall?._surfaceId ?? null,
    dir: { x: v.vx || 0, y: 0, z: v.vz || 0 } });
}
const unseat = (T, o, speed, vx, vz, ux = 0, uz = 0) => { if (o.t.two && speed > 4 && o.flags & ON.DRIVER && o.driver !== false) { o.driver = false; o.flags &= ~ON.DRIVER; T.ctx.bus.emit('eject', { x: o.x, z: o.z, yaw: o.yaw, vx, vz, ux, uz }); } };

// out of walls and posts, without any impulse: for a vehicle that has just been shoved by another one
export function unstick(T, v, out) {
  const x = v.x, z = v.z; gather(T.ctx, v, v.hl + 2, other);
  for (let pass = 0; pass < 2; pass++) {
    let any = false;
    for (let i = 0; i < other.m; i++) { const p = other.posts[i]; if (solidPost(p) && postHit(v, p)) { v.x += sat.nx*sat.d; v.z += sat.nz*sat.d; any = true; } }
    for (let i = 0; i < other.n; i++) if (wallHit(v, other.walls[i])) { v.x += sat.nx*sat.d; v.z += sat.nz*sat.d; any = true; }
    if (!any) break;
  }
  out.x = v.x - x; out.z = v.z - z; return out.x || out.z;
}
const back = { x: 0, z: 0 };

function vehicles(T, v) {
  const ctx = T.ctx;
  for (let i = 0; i < movers.length; i++) { const m = movers[i]; if (m === v.m || ctx.geo.apart?.(v, m) || (m.x-v.x)**2 + (m.z-v.z)**2 > (m.hl + v.hl + 1) ** 2) continue;
    if (v.rig && m.rigid) continue;      // two bodies: the engine sees to them (lib/vehicle-world.js)
    if (m.kind === 'ped') { person(T, v, m); continue; }
    if (!boxes(v, m, pair)) continue;
    let o = m.ref, player = o === 'player'; if (player) o = T.driving?.v; else if (o?.slot) { o = T.wake(o); movers[i] = o.m; }
    // a bus on tyres has its tonnes (lib/transit-driving.js body): all the overlap is taken by the car, the blow moves both
    const bus = m.kind === 'bus' && ctx.transit?.body?.(o, m) || null; if (bus) o = bus;
    const body = o?.t && !bus ? o : m, mine = v.t.mass, his = o?.t ? o.t.mass : 1e9, nx = pair.nx, nz = pair.nz, depth = pair.d; touching(v, body);
    const px = pt.x, pz = pt.z, ax = px - v.x, az = pz - v.z, bx = px - body.x, bz = pz - body.z, ow = o?.t ? (player ? o.r : o.mode === 1 ? o.w : 0) || 0 : 0, ovx = m.vx, ovz = m.vz;
    const vn = (v.vx + v.w*az - ovx - ow*bz) * nx + (v.vz - v.w*ax - ovz + ow*bx) * nz;
    // a car that is being driven along its lane only gives way if it is actually struck; its position is not ours to change
    const fixed = !o?.t || !!bus || (!player && !o.mode && vn > -.4), share = fixed ? 1 : his / (mine + his);
    v.x += nx*depth*share; v.z += nz*depth*share;
    if (!fixed) { o.x -= nx*depth*(1-share); o.z -= nz*depth*(1-share); if (unstick(T, o, back)) { v.x += back.x; v.z += back.z; } o.m.x = o.x; o.m.z = o.z; ctx.movers.update(o.m); }      // pinned against a wall it gives nothing
    if (vn >= 0) continue;
    const I = inertia(v), arm = az*nx - ax*nz, J = o?.t ? inertia(o) : 1, brm = o?.t ? bz*nx - bx*nz : 0, k = fixed && !o?.t ? 0 : 1 / his;
    const j = -1.22*vn / (1/mine + arm*arm/(I*mine) + k + (k ? brm*brm/(J*his) : 0));
    const tx = -nz, tz = nx, ta = az*tx - ax*tz, tb = o?.t ? bz*tx - bx*tz : 0, vt = (v.vx + v.w*az - ovx - ow*bz)*tx + (v.vz - v.w*ax - ovz + ow*bx)*tz;
    const f = clamp(-vt / (1/mine + ta*ta/(I*mine) + k + (k ? tb*tb/(J*his) : 0)), -.3*j, .3*j), jx = j*nx + f*tx, jz = j*nz + f*tz;
    const high = touch(v, px, pz, body), lost = -.39*j*vn, both = o?.t && !bus && !(fixed && !player); struck(v, jx, jz, high, both ? lost/2 : lost); if (both) struck(o, -jx, -jz, high, lost/2);
    v.vx += jx/mine; v.vz += jz/mine; v.w = clamp(v.w + (az*jx - ax*jz)/(mine*I), -6, 6);
    const speed = -vn, soft = his / (mine + his);
    damageVehicle(v, speed*soft, px, pz); unseat(T, v, speed*soft, v.vx, v.vz); report(T, v, speed, px, pz, nx, nz, 'vehicle', null, null);
    if (bus) { if (speed > .5 || o.mode === 1) o.knock(ovx - jx/his, ovz - jz/his, clamp(ow - (bz*jx - bx*jz)/(his*J), -6, 6), speed); o.bus.damage = clamp((o.bus.damage || 0) + Math.max(0, speed - 2.5) * .02, 0, .8); ctx.transit.dent(o.bus, px, pz, speed); continue; }
    if (!o?.t || (fixed && !player)) continue;
    const X = ovx - jx/his, Z = ovz - jz/his, W = clamp(ow - (bz*jx - bx*jz)/(his*J), -6, 6);
    if (player) { o.vx = X; o.vz = Z; o.r = W; T.driving.hurt(o, speed*(1-soft), px, pz); }
    else { if (speed > .5 || o.mode === 1) T.knock(o, X, Z, W); damageVehicle(o, speed*(1-soft), px, pz); unseat(T, o, speed*(1-soft), X, Z, ovx, ovz); }
    m.vx = X; m.vz = Z;
  }
}
// somebody in the way: at speed they are thrown (and cost a little momentum); at a crawl they hold the vehicle back
function person(T, v, m) {
  if (m.hidden || m.state === 'fall' || m.y > .6 || !boxes(v, m, pair)) return;
  if (Math.hypot(v.vx, v.vz) >= 2.2) { T.ctx.people?.hitByVehicle?.(m, v.vx, v.vz); if (m.state === 'fall') { const k = 1 - 75 / (v.t.mass + 75); v.vx *= k; v.vz *= k; } return; }
  const vn = v.vx*pair.nx + v.vz*pair.nz; if (vn >= 0 || v.t.kind !== 'bike' && T.ctx.people?.nudge?.(m, -pair.nx, -pair.nz, pair.d, v)) return; v.x += pair.nx*pair.d; v.z += pair.nz*pair.d; v.vx -= vn*pair.nx; v.vz -= vn*pair.nz;
}

function statics(T, v) {
  const ctx = T.ctx, mass = v.t.mass;
  for (let i = 0; i < own.m; i++) { const p = own.posts[i]; if (!solidPost(p) || !postHit(v, p)) continue;
    const nx = sat.nx, nz = sat.nz, d = sat.d, x = pt.x, z = pt.z, speed = Math.max(0, -(v.vx + v.w*(z-v.z))*nx - (v.vz - v.w*(x-v.x))*nz), prop = p.owner || (p.M ? p : null);
    if ((p.tree || p.col) && ctx.breakables?.hit(p, v, speed, nx, nz, x, z)) { damageVehicle(v, speed*.5 + 3, x, z); continue; }
    if (prop && ctx.props?.hit?.(prop, v.vx, v.vz, mass*speed, v)) { damageVehicle(v, speed*Math.min(.32, prop.mass / mass), p.x, p.z); continue; }
    // street lamps, traffic lights and the other poles snap under the same blow that breaks them for the player
    const need = p.pole ? p.need : p.lamp !== undefined ? 4200 : p.stopHit ? p.stopHit.need : p.wireHit ? p.wireHit.need : p.signHit ? p.signHit.need : p.snap ? p.snap.need : 0;
    if (need && mass*speed > need && !(v.t.two && v.t.kind === 'bike')) {
      const keep = 1 - clamp(need / (mass*speed) * .6, .1, .62); damageVehicle(v, speed*(1-keep) + 3.2, p.x, p.z); snapPost(ctx, v, p, need, speed, nx, nz); continue;
    }
    v.x += nx*d; v.z += nz*d; const s = bounce(v, nx, nz, x, z, p.h); if (s) { damageVehicle(v, s, x, z); unseat(T, v, s, v.vx, v.vz); report(T, v, s, p.x, p.z, nx, nz, 'post', null, p); }
  }
  for (let i = 0; i < own.n; i++) { const w = own.walls[i]; if (!wallHit(v, w)) continue;
    const nx = sat.nx, nz = sat.nz; v.x += nx*sat.d; v.z += nz*sat.d; const s = bounce(v, nx, nz, pt.x, pt.z, w.y1); if (s) { damageVehicle(v, s, pt.x, pt.z); unseat(T, v, s, v.vx, v.vz); report(T, v, s, pt.x, pt.z, nx, nz, 'wall', w, null); }
  }
}

// Before the engine moves a car (lib/vehicle-world.js): what it is about to reach. Another car becomes a body first, so that
// the two meet as equals; lamps, trees and furniture that would not stand the blow break; people, two wheels and buses,
// which are not in that world, are dealt with here as for everybody else.
const ahead = { x: 0, z: 0, yaw: 0, hw: 0, hl: 0 };
export function meet(T, v, dt, W, mine) {
  const ctx = T.ctx, sp = Math.hypot(v.vx, v.vz), reach = sp*dt*2 + v.hl; ctx.movers.near(v.x, v.z, reach + 10, movers);
  ahead.x = v.x + v.vx*dt; ahead.z = v.z + v.vz*dt; ahead.yaw = v.yaw; ahead.hw = v.hw + .12; ahead.hl = v.hl + .12 + sp*dt;
  for (let i = 0; i < movers.length; i++) { const m = movers[i]; m.rigid = false; if (m === v.m || m.kind === 'ped' || ctx.geo.apart?.(v, m)) continue;
    let o = m.ref; if (o === 'player') o = T.driving?.v; if (!o?.t || o === v || !W.takes(o)) continue;
    if (!o.rig && (sp > .4 || Math.hypot(m.vx || 0, m.vz || 0) > .4) && (m.x-v.x)**2 + (m.z-v.z)**2 < (m.hl + v.hl + 2 + sp*dt*2) ** 2 && boxes(ahead, m, pair)) {
      if (o.slot) { o = T.wake(o); movers[i] = o.m; }
      const X = m.vx || 0, Z = m.vz || 0; if (o.claims && o.mode !== 2) T.knock(o, X, Z, 0); else if (o.mode !== 2) { o.mode = 1; o.vx = X; o.vz = Z; o.w = 0; } W.enter(o);
    }
    if (o.rig) movers[i].rigid = true;
  }
  if (!mine) vehicles(T, v); else people(T, v, dt);
  if (sp < 1) return; gather(ctx, v, reach + 1, own); const x = v.x, z = v.z, vx = v.vx, vz = v.vz, spin = mine ? 'r' : 'w', w = v[spin]; let any = false;
  // the whole stretch it is about to cover, a metre at a time: at speed, or when a frame takes long, one look ahead would jump
  // over a pole. What it does not touch yet it will meet with its front, whatever side of the pole the overlap is nearer to
  const n = Math.max(1, Math.ceil(sp*dt*1.5 / .9)), run = dt*1.5 / n, dx = vx / sp, dz = vz / sp;
  const facing = () => { if (vx*sat.nx + vz*sat.nz > -.7*sp) { sat.nx = -dx; sat.nz = -dz; } };
  for (let i = 0; i < own.m; i++) { const p = own.posts[i]; if (!solidPost(p)) continue; let touching = postHit(v, p), hit = touching; for (let k = 1; k <= n && !hit; k++) { v.x = x + vx*run*k; v.z = z + vz*run*k; hit = postHit(v, p); } v.x = x; v.z = z; if (!hit) continue;
    if (!touching) facing(); if (breaks(T, v, p, mine, sp)) any = true; }
  // panes that stand by themselves: the glass of a bus shelter, of a canopy
  for (let i = 0; i < own.n; i++) { const q = own.walls[i], need = q.stopShelter ? q.stopShelter.need : q.canopy ? q.need : 0; if (!need || q.off || v.t.mass*sp <= need) continue;
    let touching = wallHit(v, q), hit = touching; for (let k = 1; k <= n && !hit; k++) { v.x = x + vx*run*k; v.z = z + vz*run*k; hit = wallHit(v, q); } v.x = x; v.z = z; if (!hit) continue; if (!touching) facing(); else if (vx*sat.nx + vz*sat.nz > -.3) continue;
    ctx.bus.emit('crash', { x: pt.x, z: pt.z, nx: sat.nx, nz: sat.nz, speed: sp, kind: 'wall', wall: q, post: null, vehicle: v, mass: v.t.mass }); if (q.off) { any = true; if (mine) T.driving.hurt(v, 4, pt.x, pt.z, STREET); else damageVehicle(v, 4, pt.x, pt.z, STREET); } }
  if (any) W.sweep();      // with one leg of a thing all the rest of it goes, from this very step
  v.x = x; v.z = z; if (!any) return;
  // What gives way hardly disturbs the car (as the author wants it, whatever the laws say): it loses a tenth of its speed at most,
  // keeps its heading, and neither dives nor leans
  const now = v.vx*vx + v.vz*vz, k = Math.max(.9, Math.min(1, now / (vx*vx + vz*vz))); v.vx = vx*k; v.vz = vz*k; v[spin] = w; if (v.blow) forget(v.blow);
}
// two wheels, buses and people in the way of the driven car: the same blows its own step gave them (lib/driving.js)
// At speed, in a long frame, the car covers metres at once: whoever stands in between is met along the way, not jumped over.
function people(T, v, dt) {
  const D = T.driving; D.mov = movers; const n = Math.ceil(Math.hypot(v.vx, v.vz) * dt / 1.5);
  for (let k = 1; k < n; k++) { const x = v.vx*dt*k/n, z = v.vz*dt*k/n; v.x += x; v.z += z; D.meets?.(v); v.x -= x; v.z -= z; }
  v.m.x = v.x; v.m.z = v.z; D.meets?.(v);
}
// does this post, tree or piece of furniture give way under the blow?
function breaks(T, v, p, mine, sp) {
  const ctx = T.ctx, mass = v.t.mass, nx = sat.nx, nz = sat.nz, x = pt.x, z = pt.z, w = (mine ? v.r : v.w) || 0, speed = Math.max(0, -(v.vx + w*(z-v.z))*nx - (v.vz - w*(x-v.x))*nz), prop = p.owner || (p.M ? p : null), hurt = (s, a, b) => mine ? T.driving.hurt(v, s, a, b, STREET) : damageVehicle(v, s, a, b, STREET);
  if (speed < .3) return false;
  // caught on a wing or head on, what gives way gives way: it is the speed of the car that counts, not the angle of the blow
  const full = Math.max(speed, sp*.85);
  if ((p.tree || p.col) && ctx.breakables?.hit(p, v, p.tree ? full : speed, nx, nz, x, z)) { hurt(speed*.5 + 3, x, z); return true; }
  if (prop && (ctx.props?.hit?.(prop, v.vx, v.vz, mass*full, v) || ctx.props?.hit?.(prop, v.vx, v.vz, mass*full))) { hurt(speed*Math.min(.32, prop.mass / mass), p.x, p.z); return true; }
  const need = p.pole ? p.need : p.lamp !== undefined ? 4200 : p.stopHit ? p.stopHit.need : p.wireHit ? p.wireHit.need : p.signHit ? p.signHit.need : p.snap ? p.snap.need : 0;
  if (!need || mass*full <= need) return false;
  const keep = 1 - clamp(need / (mass*full) * .6, .1, .62); hurt(full*(1-keep) + 3.2, p.x, p.z); snapPost(ctx, v, p, need, full, nx, nz); return true;
}

// move a loose vehicle by dt
export function advance(T, v, dt) {
  const ctx = T.ctx, G = ctx.geo.under?.(v) || ctx.geo, sp = Math.hypot(v.vx, v.vz), reach = sp*dt + v.hl;
  gather(ctx, v, reach + 1.5, own); ctx.movers.near(v.x, v.z, reach + 10, movers);
  const n = clamp(Math.ceil(Math.max(sp, Math.abs(v.w)*v.hl) * dt / STEP), 1, 40), h = dt / n; const shut = (x, z) => G.inBuilding(x, z) && !G.walkIn?.some(f => f(x, z)); let free = !shut(v.x, v.z);
  for (let k = 0; k < n; k++) {
    const x = v.x, z = v.z, yaw = v.yaw; v.x += v.vx*h; v.z += v.vz*h; v.yaw += v.w*h;
    vehicles(T, v); statics(T, v);
    const F = T.foot; if (T.onFoot && boxes(v, F, pair)) { v.x += pair.nx*pair.d*.5; v.z += pair.nz*pair.d*.5; const q = 1 - 75 / (v.t.mass + 75); v.vx *= q; v.vz *= q; }      // the walker is moved out of the way by the traffic layer
    const q = riser(ctx.geo, v, x, z, yaw, climbOf(v.t), v); if (q) { v.x = x; v.z = z; v.yaw = yaw; const s = bounce(v, q.nx, q.nz, q.x, q.z, q.rise); if (s) { damageVehicle(v, s, q.x, q.z); unseat(T, v, s, v.vx, v.vz); report(T, v, s, q.x, q.z, q.nx, q.nz, 'wall', null, null); } else v.w = 0; }      // a riser too tall for it: a wall
    if (free && shut(v.x, v.z)) { v.x = x; v.z = z; v.yaw = yaw; v.vx *= -.25; v.vz *= -.25; v.w = 0; }      // last resort
    // loose things ahead of the leading end: chairs and bins fly, people jump aside
    const s = Math.hypot(v.vx, v.vz); if (s > 2 && (v.run = (v.run || 0) + s*h) > .5) { v.run = 0; const e = -v.vx*Math.sin(v.yaw) - v.vz*Math.cos(v.yaw) < 0 ? -1 : 1; imp.x = v.x - Math.sin(v.yaw)*(v.hl + .1)*e; imp.z = v.z - Math.cos(v.yaw)*(v.hl + .1)*e; imp.r = v.hw + .3; imp.vx = v.vx; imp.vz = v.vz; imp.mass = v.t.mass; imp.veh = v; ctx.bus.emit('impact', imp); }
  }
}
