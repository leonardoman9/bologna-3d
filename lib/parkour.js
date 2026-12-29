// Climbing on things: Space in front of something high grabs it and hauls one up onto it, where one stands, walks and
// drops off again. Vehicles, street things and buildings. layers/controls.js asks for a plan and walks the player along
// it. The movement is computed, not captured.
import * as THREE from 'three';
import { inPoly } from './geo.js';
import { jumpReason, landOn } from './breach-spaces.js';
export { jumpReason, landOn };

// Distance along a level look at which something drawn stops the look (for hopping over fences/walls). Kept here
// with its own raycast so parkour never pulls the punch/vehicle modules (and their cycles) into movement.
const _ray = new THREE.Raycaster(), _from = new THREE.Vector3(), _dir = new THREE.Vector3();
function drawnAhead(ctx, x, y, z, yaw, reach) {
  if (!ctx?.scene) return reach;
  const meshes = [];
  const walk = q => { if (!q.visible || q === ctx.camera) return; if (q.isMesh && !q.isInstancedMesh && !q.isSkinnedMesh && q.layers.test(ctx.camera.layers) && !q.userData.noPunch && !q.material?.isShaderMaterial) meshes.push(q); for (const c of q.children) walk(c); };
  walk(ctx.scene);
  _from.set(x, y, z); _dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  _ray.set(_from, _dir); _ray.near = .02; _ray.far = Math.max(.05, reach);
  const hits = _ray.intersectObjects(meshes, false);
  return hits.length && hits[0].distance < reach ? hits[0].distance : reach;
}

const HIGH = { bus: 3.1, tram: 3.4 };
const height = m => m.kind === 'car' ? (m.veh || m.ref)?.t?.h || 1.45 : HIGH[m.kind] || 1.45;
const PROPS = { bin: 1.05, planter: .8, table: .75, bench: .5, chair: .5, kiosk: 2.3, box: .9 };
const LOW = .6;                    // lower than this a jump is enough
const REACH = 3;                   // the highest climb, above where one stands: walls of houses are out of reach
const PITCH = .4;                  // how steeply the roofs rise (layers/buildings.js)

const edge = (x, z, ring) => ring.reduce((best, a, i) => { const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.min(best, Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz)); }, Infinity);
function roof(b, x, z) {
  const flat = b.st === 2 || b.st === 3 || b.k === 'tower' || b.mer;
  return b.h + (flat ? 0 : Math.min(6, PITCH * Math.min(...b.p.map(r => edge(x, z, r)))));
}

// Shared scratch list for movers.near: surface runs several times a frame and never keeps the list.
const scratch = [];

// The single source of "what can one stand on here" for parkour and controls: moving vehicles, street posts,
// loose props, the spatial model's slabs/ledges (lib/breach-spaces.js) and building roofs. Demolished supports
// disappear from that model, so no stale ledge survives.
export function supportAt(ctx, x, z, from, reach = REACH) { return surface(ctx, x, z, from, scratch, reach); }
export function surface(ctx, x, z, from, list = scratch, reach = REACH) {
  let h = 0;
  for (const m of ctx.movers.near(x, z, 7, list)) {
    if (m.hidden || m.kind === 'ped') continue;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw), dx = x - m.x, dz = z - m.z;
    if (Math.abs(dx * c - dz * s) < m.hw + .12 && Math.abs(dx * s + dz * c) < m.hl + .12) h = Math.max(h, height(m));
  }
  for (const p of ctx.geo.posts.near(x, z, .4)) if (!p.off && p.h !== undefined && Math.hypot(x - p.x, z - p.z) < (p.r || .1) + .2) h = Math.max(h, p.h);
  for (const o of ctx.props?.solidNear?.(x, z, .6) || []) if (PROPS[o.type] && Math.hypot(x - o.x, z - o.z) < (o.r || .3) + .15) h = Math.max(h, PROPS[o.type]);
  const P = ctx.player;
  const ledge = ctx.spaces?.ledge ? ctx.spaces.ledge(x, z, from, reach) : ctx.breach?.ledge?.(x, z, from, reach);
  if (ledge !== undefined) return Math.max(h, ledge);      // inside a hole in a wall or on a slab: its floor, not the roof above
  for (const b of ctx.geo.solid.near(x, z)) if (b.h && inPoly(x, z, b.p) && !(from < b.h - .6 && inPoly(P.x, P.z, b.p))) h = Math.max(h, roof(b, x, z));
  return h;
}

export function planClimb(ctx, x, z, yaw, from) {
  const through = planWindow(ctx, x, z, yaw, from); if (through) return through;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), at = d => surface(ctx, x + fx * d, z + fz * d, from);
  const plan = (x1, z1, top) => ({ x0: x, z0: z, x1, z1, from, top, t: 0, time: .45 + (top - from) * .2 });
  // in a hole up a wall, whichever way one faces: up to the hole above, or from the last one onto the roof
  const over = ctx.spaces?.ledge ? ctx.spaces.ledge(x, z, from) : ctx.breach?.ledge?.(x, z, from);
  if (over !== undefined && over > from + LOW && over - from <= REACH) return plan(x, z, over);
  const spot = ctx.breach?.roofSpot?.(x, z, from);
  if (spot) { const top = roof(spot.b, spot.x, spot.z); if (top > from + .2 && top - from <= REACH + .8) return plan(spot.x, spot.z, top); }
  let near = 0, high = 0;
  for (let d = .35; d <= 1.3 && !near; d += .15) { const h = at(d); if (h - from >= LOW) { near = d; high = h; } }
  // nothing to climb, or only a roof out of reach (a canopy over the other side of a fence): perhaps something to hop over
  if (!near || high - from > REACH) return planHop(ctx, x, z, yaw, from);
  let far = near;                              // as far in as the top goes, up to a good step
  while (far < near + 1.6 && Math.abs(at(far + .15) - high) < .6) far += .15;
  const d = (near + far) / 2, top = at(d), x1 = x + fx * d, z1 = z + fz * d;
  if (!top || top - from > REACH) return null;
  return plan(x1, z1, top);
}

// Is the target of a climb still there? When a wall or slab is demolished mid-climb the climb is cancelled
// and the walker falls. `hop` plans have no support to lose (they are stopped by the same surface they jumped over).
export function climbValid(ctx, plan) {
  if (!plan) return false;
  if (plan.hop) return true;
  const s = surface(ctx, plan.x1, plan.z1, plan.from);
  return Math.abs(s - plan.top) <= .4 && s > plan.from + .05;
}

// Over a fence or a low wall to the other side. Nothing has to be marked: it is something that stops one, that one can see
// over (nothing drawn at head height) though not under, with room to land beyond and ground at much the same level
// Through a broken window: from in front of it to the free spot just past it, keeping the head under the lintel
function planWindow(ctx, x, z, yaw, from) {
  if (from > .2) return null;
  for (const { F, a, c, lo, hi, z0 } of ctx.openings || []) {
    const [px, pz] = F.to(x, z), outside = pz > z0 / 2, plane = z0 / 2;
    if (px < a - .1 || px > c + .1 || Math.abs(pz - plane) > 1.4) continue;
    const [tx, tz] = F.at(px, plane + (outside ? -1 : 1)), [ox, oz] = F.at(px, plane), l = Math.hypot(tx - ox, tz - oz);
    if ((-Math.sin(yaw) * (tx - ox) - Math.cos(yaw) * (tz - oz)) / l < .6) continue;      // not looking through it
    const u = Math.max(a + .3, Math.min(c - .3, px));
    for (const deep of [.65, .85, 1.1, 1.35]) for (const side of [0, -.4, .4]) {
      const [x1, z1] = F.at(u + side, plane + (outside ? -deep : deep));
      if (ctx.geo.free(x1, z1, .25, true)) return { x0: x, z0: z, x1, z1, from, top: from, over: Math.max(.2, Math.min(lo + .1, hi - 1.85)), t: 0, time: .85, hop: true };
    }
  }
  return null;
}

function planHop(ctx, x, z, yaw, from) {
  const geo = ctx.geo, fx = -Math.sin(yaw), fz = -Math.cos(yaw), free = d => geo.free(x + fx * d, z + fz * d, .3);
  if (from > .2) return null;
  let a = .15; while (a <= 1.1 && free(a)) a += .1; if (a > 1.1) return null;
  let b = a + .1; while (b <= 2.2 && !free(b)) b += .1; if (b > 2.2) return null;
  const x1 = x + fx * b, z1 = z + fz * b, floor = geo.floor?.(x, z) || 0;
  if (Math.abs((geo.floor?.(x1, z1) || 0) - floor) > .6) return null;
  const seen = h => drawnAhead(ctx, x, floor + h, z, yaw, b) < b;
  if (seen(1.7) || !(seen(.4) || seen(.8) || seen(1.2))) return null;
  return { x0: x, z0: z, x1, z1, from, top: from, over: seen(1.2) ? 1.55 : seen(.8) ? 1.15 : .8, t: 0, time: .8, hop: true };
}

// Advances the plan: up first, then onto it
export function stepClimb(v, dt) {
  v.t = Math.min(1, v.t + dt / v.time);
  const ease = k => k * k * (3 - 2 * k), span = (a, b) => ease(Math.max(0, Math.min(1, (v.t - a) / (b - a))));
  if (v.hop) { const k = span(.08, .95); return { x: v.x0 + (v.x1 - v.x0) * k, z: v.z0 + (v.z1 - v.z0) * k, lift: v.from + v.over * Math.sin(Math.PI * v.t), done: v.t >= 1 }; }
  const along = span(.68, 1);
  return { x: v.x0 + (v.x1 - v.x0) * along, z: v.z0 + (v.z1 - v.z0) * along, lift: v.from + (v.top - v.from) * span(0, .75) + .08 * Math.sin(Math.PI * span(.6, 1)), done: v.t >= 1 };
}
