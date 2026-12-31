// What a fist that meets nobody actually hits, and how it sounds. Two sources, the nearest wins:
//  - what the game knows as an object (vehicles, street furniture, knocked over things, furniture indoors, trees): its
//    material is known, and instanced models cannot be read from the meshes anyway;
//  - the triangles on screen (walls, columns, shop fronts, rooms, monuments): the facade shader's own attributes say
//    whether that spot is brick, plaster, stone, wood, glass or iron, elsewhere the colour and finish of the material do.
// Recordings are in sounds/ (hit-*.mp3, see sounds/CREDITS.txt) and go through ctx.audio.prop like every prop sound.
import { shopWindow, SHOP } from './facade-panes.js';
import * as THREE from 'three';
import { materialFor, bodyMaterial } from './prop-audio.js';
import { isCut } from './openings.js';
import { inPoly } from './geo.js';
import { castVehicle, vehicleOf } from './vehicle-punch.js';

const REACH = 1.55;                       // metres from the eye to the knuckles
const LEVEL = 4096;                       // attribute aGround: level of the building + 4096, 0 = on the ground

// surface -> takes to play [group of layers/audio.js, gain, rate]
export const SOUNDS = {
  brick: [['hitBrick', .95, 1]], plaster: [['hitBrick', .85, 1.12]], stone: [['hitStone', .95, 1]],
  wood: [['hitWood', 1, 1]], metal: [['hitMetal', .9, 1]], car: [['hitCar', 1, 1]], glass: [['hitGlass', .9, 1]],
  plastic: [['hitPlastic', 1, 1]], tree: [['hitTree', 1, 1]], earth: [['hitEarth', .9, 1]],
  cloth: [['clothHit', 1, 1]], cardboard: [['cardHit', 1, 1]], rubber: [['rubberHit', 1, 1]], ceramic: [['ceramicHit', .9, 1]],
};
const FROM_PROP = { wood: 'wood', metal: 'metal', plastic: 'plastic', ceramic: 'ceramic', cardboard: 'cardboard', stone: 'stone', rubber: 'rubber', cloth: 'cloth' };
// street furniture whose sound is not the one of its physics material
function propSurface(type, variant) {
  if (/^(shrub|hedge)$/.test(type)) return 'tree';
  if (type === 'recycle') return 'plastic';
  return FROM_PROP[materialFor(type, variant)];
}
const HEIGHT = { car: 1.55, moto: 1.25, bike: 1.15, bus: 3.1, tram: 3.3 };

const O = new THREE.Vector3(), D = new THREE.Vector3(), inv = new THREE.Matrix4(), o = new THREE.Vector3(), d = new THREE.Vector3(), sphere = new THREE.Vector3(), near = [];

// distance along (o, d) to a box centred at the origin with half sizes h, or Infinity
function slab(ox, oy, oz, dx, dy, dz, hx, hy, hz) {
  let t0 = 0, t1 = 1e9;
  for (const [p, v, h] of [[ox, dx, hx], [oy, dy, hy], [oz, dz, hz]]) {
    if (Math.abs(v) < 1e-8) { if (Math.abs(p) > h) return Infinity; continue; }
    let a = (-h - p) / v, b = (h - p) / v; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return Infinity;
  }
  return t0;
}
// the same for a box standing on the ground, turned by yaw like a rotation.y
function box(x, y, z, yaw, hx, hy, hz) {
  const c = Math.cos(yaw), s = Math.sin(yaw), ax = O.x - x, az = O.z - z;
  return slab(ax * c - az * s, O.y - y, ax * s + az * c, D.x * c - D.z * s, D.y, D.x * s + D.z * c, hx, hy, hz);
}

// ---- things the game knows
function objects(ctx, P, found) {
  const offer = (t, surface, what) => { if (t < found.t && surface) { found.t = t; found.surface = surface; found.what = what; found.vehicle = null; found.bike = null; return true; } return false; };
  const H = (x, z) => ctx.geo.height?.(x, z) ?? 0, h0 = H(P.x, P.z);
  // indoor furniture: heights there are absolute
  for (const p of ctx.indoorProps?.props || []) {
    if (Math.abs(p.at.x - P.x) > 4 || Math.abs(p.at.z - P.z) > 4 || !shown(p.parts[0]?.mesh)) continue;
    const q = p.q.clone().invert(); o.copy(O); o.y += h0; o.sub(p.at).applyQuaternion(q); d.copy(D).applyQuaternion(q);
    for (const [cx, cy, cz, hx, hy, hz] of p.boxes) offer(slab(o.x - cx, o.y - cy, o.z - cz, d.x, d.y, d.z, hx, hy, hz), FROM_PROP[p.mat], 'indoor');
  }
  // knocked over, broken off, dropped
  for (const s of ctx.loose?.near?.(P.x, P.z, 3) || []) {
    const hx = Math.max(.06, s.hx), hy = Math.max(.06, s.hy), hz = Math.max(.06, s.hz), r = Math.max(hx, hy, hz);
    if (r > 6) continue;
    o.copy(O).sub(d.set(s.px, s.py, s.pz));
    if (s.q) { const q = new THREE.Quaternion().fromArray(s.q).invert(); o.applyQuaternion(q); d.copy(D).applyQuaternion(q); } else d.copy(D);
    offer(slab(o.x, o.y, o.z, d.x, d.y, d.z, hx, hy, hz), FROM_PROP[bodyMaterial(s.o)], 'loose');
  }
  const feet = O.y - 1.7, street = Math.abs(feet) <= 1.6;      // upstairs or underground: nothing of the street is there
  for (const q of street && ctx.props?.near?.(P.x, P.z, 3, near) || []) {
    const B = q.M?.box; if (!B || q.state !== 0) continue;
    const s = q.s || 1, hx = (B.max.x - B.min.x) / 2 * s, hy = (B.max.y - B.min.y) / 2 * s, hz = (B.max.z - B.min.z) / 2 * s;
    const c = Math.cos(q.yaw || 0), n = Math.sin(q.yaw || 0), mx = (B.max.x + B.min.x) / 2 * s, mz = (B.max.z + B.min.z) / 2 * s;
    if (offer(box(q.x + mx * c + mz * n, (B.max.y + B.min.y) / 2 * s + H(q.x, q.z) - h0, q.z - mx * n + mz * c, q.yaw || 0, hx, hy, hz), propSurface(q.type, q.M.key), 'prop:' + q.type) && q.type === 'bike') found.bike = q;
  }
  for (const m of ctx.movers.near(P.x, P.z, 9, near)) {
    if (m.kind === 'ped' || m.hidden) continue;
    const v = vehicleOf(ctx, m); if (!v || v.hid || v.gone || Math.abs((ctx.geo.vfloor?.(v.t ? v : m, m.x, m.z) || 0) - feet) > 2.2) continue;      // (only what stands on one's own level)
    const name = v.t?.n, two = m.kind === 'moto' || m.kind === 'bike';
    let hit;
    if (v.t) hit = castVehicle(ctx, m, v, O, D, Math.min(found.t, found.reach));      // the model itself
    else {                                                                          // bus or tram of the lines: flat sides
      const t = box(m.x, 1.65, m.z, m.yaw, m.hw, 1.45, m.hl); if (!(t < found.t && t < found.reach)) continue;
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw), ax = O.x + D.x * t - m.x, az = O.z + D.z * t - m.z, lx = ax * c - az * s, lz = ax * s + az * c, y = O.y + D.y * t;
      const flank = Math.abs(lx) / m.hw > Math.abs(lz) / m.hl;
      hit = { t, part: y > 1.2 && y < 2.5 ? 2 : 1, p: [lx, y, lz], n: flank ? [Math.sign(lx), 0, 0] : [0, 0, Math.sign(lz)] };
    }
    if (!hit || !(hit.t < found.t)) continue;
    const glass = hit.part === 2 || hit.part === 16, lamp = hit.part === 3 || hit.part === 4 || hit.part === 7 || hit.part === 8;
    offer(hit.t, glass || lamp ? 'glass' : two ? 'metal' : 'car', 'vehicle:' + (name || m.kind)); found.vehicle = { m, v, ...hit };
  }
  for (const p of street ? ctx.geo.posts.near(P.x, P.z, 3) : []) {
    if (p.off || !(p.tree || p.signHit || p.stopHit || p.snap)) continue;
    offer(box(p.x, 1.4, p.z, 0, p.r * .9, 1.4, p.r * .9), p.tree ? 'tree' : 'metal', p.tree ? 'tree' : 'post');
  }
}

// ---- what is drawn
const shown = m => { for (; m; m = m.parent) if (!m.visible) return false; return true; };

// Which triangles of a mesh come within reach of the eye at all (x, z): gathered once a blow and shared by its three rays.
function gather(mesh, within = REACH) {
  const g = mesh.geometry, P = g.attributes.position; if (!P) return null;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const S = g.boundingSphere, W = mesh.matrixWorld, R = within + .7;
  sphere.copy(S.center).applyMatrix4(W);
  if (Math.hypot(sphere.x - O.x, sphere.z - O.z) > S.radius * W.getMaxScaleOnAxis() + R) return null;
  inv.copy(W).invert(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const dx of [-R, R]) for (const dy of [-R, R]) for (const dz of [-R, R]) { sphere.set(O.x + dx, O.y + dy, O.z + dz).applyMatrix4(inv); x0 = Math.min(x0, sphere.x); x1 = Math.max(x1, sphere.x); z0 = Math.min(z0, sphere.z); z1 = Math.max(z1, sphere.z); }
  const I = g.index?.array, fast = P.array instanceof Float32Array && !P.isInterleavedBufferAttribute, A = P.array;
  const range = g.drawRange, n = Math.min(I ? I.length : P.count, range.start + range.count), list = [];
  for (let i = range.start; i + 2 < n; i += 3) {
    const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2;
    const ax = fast ? A[a * 3] : P.getX(a), bx = fast ? A[b * 3] : P.getX(b), cx = fast ? A[c * 3] : P.getX(c);
    if (ax < x0 && bx < x0 && cx < x0 || ax > x1 && bx > x1 && cx > x1) continue;
    const az = fast ? A[a * 3 + 2] : P.getZ(a), bz = fast ? A[b * 3 + 2] : P.getZ(b), cz = fast ? A[c * 3 + 2] : P.getZ(c);
    if (az < z0 && bz < z0 && cz < z0 || az > z1 && bz > z1 && cz > z1) continue;
    list.push(i);
  }
  return list.length ? { mesh, list } : null;
}
function triangles(ctx, { mesh, list }, camGround, found) {
  const g = mesh.geometry, P = g.attributes.position, W = mesh.matrixWorld;
  inv.copy(W).invert(); d.copy(D).transformDirection(inv); o.copy(O).applyMatrix4(inv);
  const k = o.distanceTo(sphere.copy(O).add(D).applyMatrix4(inv));       // local units per metre
  const G = g.attributes.aGround, sy = W.elements[5] || 1, I = g.index?.array, fast = P.array instanceof Float32Array && !P.isInterleavedBufferAttribute, A = P.array;
  for (const i of list) {
    const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2;
    const ax = fast ? A[a * 3] : P.getX(a), bx = fast ? A[b * 3] : P.getX(b), cx = fast ? A[c * 3] : P.getX(c);
    const az = fast ? A[a * 3 + 2] : P.getZ(a), bz = fast ? A[b * 3 + 2] : P.getZ(b), cz = fast ? A[c * 3 + 2] : P.getZ(c);
    const ay = fast ? A[a * 3 + 1] : P.getY(a), by = fast ? A[b * 3 + 1] : P.getY(b), cy = fast ? A[c * 3 + 1] : P.getY(c);
    // geometry with a fixed level (buildings, rooms): bring the eye into its heights
    const level = G ? G.getX(a) : 0, oy = o.y - (level > 0 ? (level - LEVEL - camGround) / sy : 0);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-9) continue;
    const tx = o.x - ax, ty = oy - ay, tz = o.z - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (d.x * qx + d.y * qy + d.z * qz) / det; if (v < 0 || u + v > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det / k; if (t < 0 || t >= found.t || t >= found.reach) continue;
    const m = Array.isArray(mesh.material) ? mesh.material[g.groups.find(q => i >= q.start && i < q.start + q.count)?.materialIndex || 0] : mesh.material;
    if (!m || !m.visible || !m.depthWrite && !m.transparent) continue;
    if (isCut(m, O.x + D.x * t, O.y + D.y * t + camGround, O.z + D.z * t)) continue;
    const up = Math.abs(uz * vx - ux * vz) / (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) || 1);
    found.t = t; found.surface = null; found.what = 'mesh'; found.tri = { mesh, m, a, b, c, u, v, up };
  }
}

// kinds painted by lib/facade.js (aInfo.y), with the same choices as its shader
function facade(g, { a, b, c, u, v }) {
  const I = g.attributes.aInfo, U = g.attributes.aUv, mix = (A, k) => A.getComponent(a, k) * (1 - u - v) + A.getComponent(b, k) * u + A.getComponent(c, k) * v;
  const raw = I.getY(a), kind = Math.floor(raw + .5), frac = raw + .5 - kind - .0 + 0, seed = Math.round(I.getZ(a) * 1000) / 1000, w = I.getW(a), x = mix(U, 0), y = mix(U, 1);
  const old = ((raw + .5) % 1 + 1) % 1 > .52;                         // bare brick under the windows
  if (kind === 7) return 'plaster';
  if (kind === 8) return 'brick';
  if (kind === 9) {                                                    // one bay of a portico's inner wall
    const cx = (x - .5) * w;
    const pane = shopWindow(9, seed, w);
    if (pane) {                                                        // shop window with a door
      const { hw, lo, hi } = pane, k = (seed * 31) % 1, side = k > .5 ? 1 : -1;
      if (Math.abs(cx * side - (hw - .45)) < .4 && y < lo) return 'wood';
      return Math.abs(cx) < hw && y > lo && y < hi ? 'glass' : Math.abs(cx) < hw + .13 && y < 3.05 ? 'wood' : 'plaster';
    }
    if (seed < .72) return Math.abs(cx) < .72 && y < 3.1 ? 'wood' : Math.abs(cx) < .95 && y < 3.4 ? 'stone' : 'plaster';
    if (seed < .88) return Math.abs(cx) < .5 && Math.abs(y - 1.95) < .7 ? 'metal' : Math.abs(cx) < .66 && Math.abs(y - 1.95) < .86 ? 'stone' : 'plaster';
    return 'plaster';
  }
  if (kind === 10 || kind === 14) return kind === 10 ? 'wood' : 'cloth';
  if (kind === 11 || kind === 0) return 'stone';
  if (kind === 13) return 'metal';
  if (kind === 15) return 'glass';
  if (kind === 3) return seed > .72 || old ? 'brick' : 'plaster';
  if (kind === 4 || kind === 5) return 'brick';
  // painted walls (1, 2, 12): shop windows and doors of the ground floor, seen where no real front was built
  const H = I.getX(a), G = Math.min(kind === 2 ? 5 : 3.9, H < 7 ? H - .5 : 9);
  if (y < G && kind !== 2) {
    const bay = Math.floor(x), cx = (x - bay - .5) * w, pane = shopWindow(kind, seed, w, bay), hw = pane ? pane.hw : SHOP.door;
    if (Math.abs(cx) < hw && y > SHOP.lo && y < SHOP.hi) return pane ? 'glass' : 'wood';
    if (Math.abs(cx) < hw + .16 && y < 2.8) return 'stone';
  }
  return old || frac > .6 ? 'brick' : 'plaster';
}

// any other material: an explicit tag, then glass and metal by their finish, then names, then colour
const hsl = {}, col = new THREE.Color(), tex = new WeakMap();
function average(map) {                                 // one colour for a painted canvas or picture
  if (tex.has(map)) return tex.get(map);
  let c = null;
  try { const k = document.createElement('canvas'); k.width = k.height = 1; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(map.image, 0, 0, 1, 1); const p = x.getImageData(0, 0, 1, 1).data; if (p[3]) c = new THREE.Color().setRGB(p[0] / 255, p[1] / 255, p[2] / 255, THREE.SRGBColorSpace); } catch {}
  tex.set(map, c); return c;
}
const NAMES = [[/glass|vetr|window|vitrin/, 'glass'], [/metal|iron|steel|brass|bronze|ferro|ottone|rail|chrome/, 'metal'], [/wood|legno|parquet|timber|door/, 'wood'],
  [/brick|matton|cotto|terracotta/, 'brick'], [/plaster|intonaco|stucco|paint/, 'plaster'], [/stone|marble|marmo|pietra|granite|concrete|column/, 'stone'],
  [/curtain|fabric|velvet|cloth|cushion|seat|carpet/, 'cloth'], [/plastic/, 'plastic'], [/grass|leaf|bush|hedge/, 'tree'], [/soil|earth|dirt/, 'earth']];
function looks({ mesh, m, a, up }) {
  for (let q = mesh; q; q = q.parent) { if (q.userData.surface) return q.userData.surface; }
  if (m.userData.surface) return m.userData.surface;
  if (m.transparent && m.opacity < .75 || m.roughness < .12 && m.metalness < .3) return 'glass';
  if (m.metalness >= .45) return 'metal';
  const name = `${m.name} ${mesh.name}`.toLowerCase(), hit = NAMES.find(n => n[0].test(name)); if (hit) return hit[1];
  col.copy(m.color || col.set('#999999'));
  const C = mesh.geometry.attributes.color; if (m.vertexColors && C) col.r *= C.getX(a), col.g *= C.getY(a), col.b *= C.getZ(a);
  const map = m.map && average(m.map); if (map) col.multiply(map);
  col.getHSL(hsl, THREE.SRGBColorSpace);
  const hue = hsl.h * 360, s = hsl.s, l = hsl.l;
  if (l < .2 && s < .25) return 'metal';                               // dark iron: railings, frames, machines
  if (s > .2 && hue >= 8 && hue < 48 && l < .45) return 'wood';
  if (s > .28 && (hue < 26 || hue > 345) && l >= .3 && l < .65) return 'brick';
  if (s < .14 && l < .72) return 'stone';
  return up > .8 ? 'stone' : 'plaster';
}
const material = t => t.mesh.geometry.attributes.aInfo && t.mesh.geometry.attributes.aUv ? facade(t.mesh.geometry, t) : looks(t);

// street level walls come from the map as segments too: used when nothing drawn answers (a wall not yet built in detail)
function walls(ctx, P, found) {
  if (Math.abs(O.y - 1.7) > 1.6 || ctx.driver) return;
  for (const w of ctx.geo.walls.near(P.x, P.z, 3)) {
    if (w.off) continue;
    const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], det = D.x * -ez + D.z * ex; if (Math.abs(det) < 1e-7) continue;
    const rx = w.a[0] - O.x, rz = w.a[1] - O.z, t = (rx * -ez + rz * ex) / det, s = (D.x * rz - D.z * rx) / det, y = O.y + D.y * t;
    if (t > .02 && t < found.t && t < found.reach && s >= 0 && s <= 1 && y > 0 && y < 3) { found.t = t; found.surface = w.building?.st === 4 ? 'brick' : 'plaster'; found.what = 'wall'; }
  }
}
// where the map has grass, woods or fields (tools/build-city.mjs kinds), read once: the streets layer drops its own copy
let green = null;
export function loadGround(ctx) {
  ctx.json?.('land').then(l => { green = l.filter(g => !g.w && (g.k === 3 || g.k === 7 || g.k === 8)).map(g => { const xs = g.p[0].map(q => q[0]), zs = g.p[0].map(q => q[1]); return { p: g.p, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; }); }).catch(() => {});
}
const soft = (x, z) => !!green?.some(g => x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1 && inPoly(x, z, g.p));
function ground(ctx, P, found) {
  if (ctx.driver || D.y > -.55) return;          // down at it: a punch at the ground
  const t = O.y / -D.y; if (!(t < found.t && t < 2.4)) return;
  found.t = t; found.surface = soft(O.x + D.x * t, O.z + D.z * t) ? 'earth' : 'stone'; found.what = 'ground';
}

// The thing in front of the fist: { surface, t, x, y, z, what } or null when the blow only meets air.
// How far off the first drawn thing is, looking level along `yaw` from (x, y, z), y flat; `reach` at most 2.2 m, else reach
export function drawnAhead(ctx, x, y, z, yaw, reach) {
  const camGround = ctx.geo.height?.(x, z) ?? 0, meshes = [], found = { t: reach, reach, surface: null, what: null, tri: null };
  const walk = q => { if (!q.visible || q === ctx.camera) return; if (q.isMesh && !q.isInstancedMesh && !q.isSkinnedMesh && q.layers.test(ctx.camera.layers) && !q.userData.noPunch && !q.material?.isShaderMaterial) meshes.push(q); for (const c of q.children) walk(c); };
  walk(ctx.scene); O.set(x, y, z); D.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  for (const m of meshes) { const c = gather(m); if (c) triangles(ctx, c, camGround, found); }
  return found.t;
}

// The glass first met from (x, y, z), y flat, going (dx, dy, dz) for `reach` metres: as punchSurface would report it, or null
// when the first drawn thing is not glass
export function glassAlong(ctx, x, y, z, dx, dy, dz, reach) {
  const camGround = ctx.geo.height?.(x, z) ?? 0, meshes = [], found = { t: reach, reach, surface: null, what: null, tri: null };
  const walk = q => { if (!q.visible || q === ctx.camera) return; if (q.isMesh && !q.isInstancedMesh && !q.isSkinnedMesh && !q.isBatchedMesh && q.layers.test(ctx.camera.layers) && !q.userData.noPunch && !q.userData.loose && !q.material?.isShaderMaterial) meshes.push(q); for (const c of q.children) walk(c); };
  walk(ctx.scene); O.set(x, y, z); D.set(dx, dy, dz).normalize();
  for (const m of meshes) { const c = gather(m, reach); if (c) triangles(ctx, c, camGround, found); }
  const t = found.tri; if (!t) return null;
  const kit = t.m.userData.kitGlass && t.mesh.geometry.attributes.aInfo && Math.round(t.mesh.geometry.attributes.aInfo.getY(t.a)) === t.m.userData.kitGlass;
  return kit || material(t) === 'glass' ? { tri: t, surface: 'glass', what: 'mesh', t: found.t, x: O.x + D.x * found.t, y: O.y + D.y * found.t, z: O.z + D.z * found.t } : null;
}

// Is anything drawn across any of these level lines, `reach` metres long? rays: [x, y (flat), z, dx, dz] each
export function drawnAcross(ctx, rays, reach) {
  const camGround = ctx.geo.height?.(rays[0][0], rays[0][2]) ?? 0, meshes = [], found = { t: reach, reach, surface: null, what: null, tri: null };
  const walk = q => { if (!q.visible || q === ctx.camera) return; if (q.isMesh && !q.isInstancedMesh && !q.isSkinnedMesh && !q.isBatchedMesh && q.layers.test(ctx.camera.layers) && !q.userData.noPunch && !q.userData.loose && !q.material?.isShaderMaterial) meshes.push(q); for (const c of q.children) walk(c); };
  walk(ctx.scene);
  for (const [x, y, z, dx, dz] of rays) {
    O.set(x, y, z); D.set(dx, 0, dz).normalize();
    for (const m of meshes) { const c = gather(m, reach); if (c) triangles(ctx, c, camGround, found); }
    if (found.tri) return true;
  }
  return false;
}

export function punchSurface(ctx, yaw, pitch) {
  const cam = ctx.camera.position, P = { x: ctx.player.x, z: ctx.player.z }, camGround = ctx.geo.height?.(cam.x, cam.z) ?? 0;
  const meshes = [];
  const walk = q => {
    if (!q.visible || q === ctx.camera) return;
    if (q.isMesh && !q.isInstancedMesh && !q.isSkinnedMesh && q.layers.test(ctx.camera.layers) && !q.userData.noPunch && !q.material?.isShaderMaterial) meshes.push(q);
    for (const c of q.children) walk(c);
  };
  walk(ctx.scene);
  O.set(cam.x, cam.y, cam.z); const close = []; for (const m of meshes) { const c = gather(m); if (c) close.push(c); }
  // straight along the look, then a little lower, where the arm actually ends up (tables, bonnets, bins)
  for (const drop of [0, .24, .46]) {
    const p = Math.max(-1.45, pitch - drop);
    O.set(cam.x, cam.y, cam.z); D.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p));
    const reach = REACH + drop * .6, found = { t: reach, reach, surface: null, what: null, tri: null };
    objects(ctx, P, found);
    const known = found.what ? { t: found.t, surface: found.surface, what: found.what, vehicle: found.vehicle, bike: found.bike } : null;
    if (known) found.t = known.t + .12;                  // the drawn skin of a known thing must be clearly in front to count instead
    for (const m of close) triangles(ctx, m, camGround, found);
    if (found.what === 'mesh') {
      found.surface = material(found.tri), found.vehicle = found.bike = null;
      // the floor of a lawn or a wood is drawn like any other: the map says it is earth
      if (!ctx.driver && found.tri.up > .8 && O.y + D.y * found.t < .3 && soft(O.x + D.x * found.t, O.z + D.z * found.t)) found.surface = 'earth';
    }
    else if (known) Object.assign(found, known);
    else { walls(ctx, P, found); if (!found.what && !drop) ground(ctx, P, found); }
    if (found.surface) return { tri: found.what === 'mesh' ? found.tri : null, surface: found.surface, what: found.what, vehicle: found.vehicle, bike: found.bike, t: found.t, x: O.x + D.x * found.t, y: O.y + D.y * found.t, z: O.z + D.z * found.t };
  }
  return null;
}

// ---- the glass a blast reaches (lib/panes.js): rays in a fan from the blast, over the same drawn triangles a fist
// meets, so a wall in the way shields the glass behind it. (x, z) flat, y above the ground there. A generator: one mesh
// gathered or one bunch of rays a step, so the work can be spread over frames. `take` gets each glass hit, nearest ray first.
const FAN = 36, TILTS = [-.14, .06, .28, .6];
export function* glassRays(ctx, x, y, z, radius, take) {
  const camGround = ctx.geo.height?.(x, z) ?? 0, meshes = [], close = [];
  const walk = q => {
    if (!q.visible || q === ctx.camera) return;
    if (q.isMesh && !q.isInstancedMesh && !q.isSkinnedMesh && !q.isBatchedMesh && q.layers.test(ctx.camera.layers) && !q.userData.noPunch && !q.userData.loose && !q.material?.isShaderMaterial
      && !(q.material?.transparent && q.material.blending !== THREE.NormalBlending)) meshes.push(q);
    for (const c of q.children) walk(c);
  };
  walk(ctx.scene);
  yield;
  for (const m of meshes) { O.set(x, y, z); const fresh = !m.geometry.boundingSphere, c = gather(m, radius); if (c) close.push(c); if (c || fresh) yield; }      // (bounds worked out for the first time cost too)
  const found = { t: radius, reach: radius, surface: null, what: null, tri: null };
  for (const tilt of TILTS) for (let i = 0; i < FAN; i++) {
    O.set(x, y, z); const a = (i + (tilt > 0 ? .5 : 0)) / FAN * Math.PI * 2; D.set(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt));
    found.t = radius; found.tri = null;
    for (const c of close) triangles(ctx, c, camGround, found);
    if (found.tri) {
      const t = found.tri, kit = t.m.userData.kitGlass && t.mesh.geometry.attributes.aInfo && Math.round(t.mesh.geometry.attributes.aInfo.getY(t.a)) === t.m.userData.kitGlass;
      if (kit || material(t) === 'glass') take({ tri: t, surface: 'glass', what: 'mesh', t: found.t, x: O.x + D.x * found.t, y: O.y + D.y * found.t, z: O.z + D.z * found.t });
    }
    if (i % 3 === 2) yield;
  }
}

// Plays the blow. Level and pitch move a little every time (layers/audio.js adds its own jitter and never repeats a take).
export function punchSound(ctx, hit) {
  let ok = false;
  for (const [group, gain, rate] of SOUNDS[hit.surface] || SOUNDS.plaster) ok = !!ctx.audio?.prop?.(group, hit.x, hit.z, { gain: gain * (.82 + Math.random() * .28), rate: rate * (.96 + Math.random() * .08), jitter: .04 }) || ok;
  return ok;
}
