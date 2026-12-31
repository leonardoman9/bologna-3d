// The buses of the lines as they really look: models by Vinish.Dev (CC BY 4.0, models/CREDITS.txt) cut into what
// layers/transit.js draws and moves: bodywork, panes, door leaves, a wheel. Doors, seats, standing room, the height of the
// floor and the driver's place are measured on the model, so that what one sees and where people are is the same thing.
// Local axes as in lib/transit-models.js: forward is -z, right is +x, ground at y = 0, the middle of the section at z = 0.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { fine } from './bus-damage.js';

// file, what is under this node (null: everything but `skip`), the middle of the section along the file's own z
const WHAT = {
  bus: { file: 'city-bus', mid: 0 },
  busE: { file: 'electric-bus', mid: 0, axles: [2.75, 8.95] },
  artF: { file: 'articulated-bus', skip: 'Rear_Section', mid: 4.1 },
  artR: { file: 'articulated-bus', only: 'Rear_Section', mid: -5.5 },
  mini: { file: 'minibus', mid: 0, r: .36 },
};
const RED = new THREE.Color('#b02222'), CREAM = new THREE.Color('#eadfc8');
const ROOM = /^(Lining|Headliner|Floor|Seat|Grab|Strap|Step|Belt|Screen|Piano|Pedal)/, SHELL = /^(Livery|Roof|Black_Matt|Frit|Grille)/;
const light = n => n === 'Light' ? 2 : /^(LED|Lens|Projector)$/.test(n) ? 3 : n === 'Lamp_Red' ? 4 : ROOM.test(n) ? 1 : 0;

const plain = a => { if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) return a; const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { o[i*3] = a.getX(i); o[i*3+1] = a.getY(i); o[i*3+2] = a.getZ(i); } return new THREE.BufferAttribute(o, 3); };
const above = (o, re) => { for (let n = o; n; n = n.parent) if (re.test(n.name)) return n; return null; };
const join = list => list.length ? list.length > 1 ? mergeGeometries(list) : list[0] : null;

function part(o, move, name) {
  const src = o.geometry, g = new THREE.BufferGeometry(); g.setIndex(src.index); g.setAttribute('position', plain(src.attributes.position).clone()); g.setAttribute('normal', plain(src.attributes.normal).clone());
  g.applyMatrix4(o.matrixWorld).applyMatrix4(move);
  const P = g.attributes.position, n = P.count, c = new Float32Array(n * 3), k = new Float32Array(n), glow = light(name), livery = /^Livery/.test(name);
  for (let i = 0; i < n; i++) { (livery ? P.getY(i) > 2.6 ? CREAM : RED : o.material.color).toArray(c, i * 3); k[i] = glow; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(k, 1)); g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n), 1)); return g;
}
// every triangle that faces up, as [x, y, z of its middle, area]
function tops(g) {
  const P = g.attributes.position, I = g.index.array, out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(P, I[i]); b.fromBufferAttribute(P, I[i+1]); c.fromBufferAttribute(P, I[i+2]); n.copy(b).sub(a).cross(c.clone().sub(a)); const A = n.length() / 2; if (A > 1e-5 && n.y / (2 * A) > .7) out.push([(a.x+b.x+c.x)/3, (a.y+b.y+c.y)/3, (a.z+b.z+c.z)/3, A]); }
  return out;
}

function cut(root, q) {
  const move = new THREE.Matrix4().makeRotationY(Math.PI).premultiply(new THREE.Matrix4().makeTranslation(0, 0, q.mid));
  const shell = [], inner = [], glass = [], doors = new Map(), cushions = [], floors = [], driver = []; let column = null, wheel = null;
  root.traverse(o => {
    if (!o.isMesh) return; const name = o.material.name; if (/^Bellows/.test(name)) return;
    if (q.skip && above(o, new RegExp(`^${q.skip}$`)) || q.only && !above(o, new RegExp(`^${q.only}$`))) return;
    if (above(o, /^Wheel_/)) { const w = above(o, /^Wheel_Front_R$/); if (w) (wheel ||= { at: w, list: [] }).list.push([o, name]); return; }
    const g = part(o, move, name), door = above(o, /^(Door_\w+|Sliding_Door)$/), S = above(o, /^Steering_Wheel$/); if (S) column ||= S;
    if (door) { const d = doors.get(door.name) || doors.set(door.name, { name: door.name, body: [], glass: [] }).get(door.name); (/^Glass/.test(name) ? d.glass : d.body).push(g); return; }
    if (/^Glass/.test(name)) { glass.push(g); return; }
    if (/^Seat(_Shell)?$/.test(name)) cushions.push(g); else if (name === 'Seat_Driver') driver.push(g); else if (name === 'Floor') floors.push(g);
    (SHELL.test(name) ? shell : inner).push(g);
  });
  const out = { real: true, floor: .36, seats: [], stand: [], doors: [], axles: q.axles, r: q.r || .48 };
  out.body = join([fine(join(shell)), join(inner).toNonIndexed()]); out.glass = fine(join(glass));
  out.body.computeBoundingBox(); const box = new THREE.Box3().setFromBufferAttribute(join(shell).attributes.position); out.W = box.max.x - box.min.x; out.H = box.max.y;
  // --- the floor along the aisle, a step every quarter of a metre
  const deck = tops(join(floors)).filter(t => t[1] < 1), STEP = .25, z0 = box.min.z, n = Math.ceil((box.max.z - z0) / STEP), low = new Float32Array(n);
  for (let i = 0; i < n; i++) { const z = z0 + (i + .5) * STEP; let best = 0, d = 1e9; for (const t of deck) { const e = Math.abs(t[2] - z) + Math.abs(t[0]) * .5; if (e < d - .05 || e < d + .05 && t[1] > best) { d = Math.min(d, e); best = t[1]; } } low[i] = best || .36; }
  out.deck = z => low[Math.max(0, Math.min(n - 1, Math.floor((z - z0) / STEP)))]; out.floor = [...low].sort((a, b) => a - b)[n >> 2];
  // --- doors: the leaves whose names share a number open together; `slide`: how far each goes
  const pairs = new Map(); for (const d of doors.values()) { const k = d.name.replace(/[ab]$/, ''); (pairs.get(k) || pairs.set(k, []).get(k)).push(d); }
  const A = [[], []], B = [[], []]; let half = .6;
  for (const list of pairs.values()) {
    const b = new THREE.Box3(), size = d => { d.box = new THREE.Box3(); for (const g of [...d.body, ...d.glass]) { g.computeBoundingBox(); d.box.union(g.boundingBox); } b.union(d.box); return d; }; list.forEach(size); list.sort((p, r) => p.box.min.z - r.box.min.z);
    half = (b.max.z - b.min.z) / 2; out.doors.push({ z: (b.min.z + b.max.z) / 2, side: 1, half });
    list.forEach((d, i) => { const to = list.length > 1 && !i ? A : B; to[0].push(...d.body); to[1].push(...d.glass); });
    out.slide = list.length > 1 ? half * .96 : half * 1.9;
  }
  out.doors.sort((p, r) => p.z - r.z); out.leaves = [...A, ...B].map(join);
  // --- seats: the cushions, gathered place by place, that have their back behind them
  if (cushions.length) {
    const all = join(cushions), P = all.attributes.position, found = [];
    for (const t of tops(all)) { const h = t[1] - out.deck(t[2]); if (h < .28 || h > .62 && t[1] > 1.25) continue; let c = found.find(c => Math.hypot(c.x / c.a - t[0], c.z / c.a - t[2]) < .24); if (!c) found.push(c = { x: 0, y: 0, z: 0, a: 0 }); c.x += t[0] * t[3]; c.z += t[2] * t[3]; c.a += t[3]; c.y = Math.max(c.y, t[1]); }
    for (const c of found) { if (c.a < .06) continue; const x = c.x / c.a, z = c.z / c.a; let back = 0, m = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) > c.y + .2 && P.getY(i) < c.y + .7 && Math.abs(P.getX(i) - x) < .2 && Math.abs(P.getZ(i) - z) < .4) { back += P.getZ(i) - z; m++; }
      if (m && back / m > .08) out.seats.push([x, z - .02, c.y]); }
    out.seats.sort((p, r) => p[1] - r[1] || p[0] - r[0]);
  }
  const front = column ? 2 : .4; out.z0 = z0 + front; out.z1 = box.max.z - .4;
  for (let z = out.z0 + .5, i = 0; z < out.z1 - .3; z += .85, i++) if (out.deck(z) < out.floor + .05) stands(out, i % 2 ? .24 : -.24, z);
  if (column) {
    const at = column.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), s = driver.length ? tops(join(driver)) : [], low = Math.min(9, ...s.map(t => t[1])), pad = s.filter(t => t[1] < low + .35 && t[3] > .0004 && Math.abs(t[0] - at.x) < .3);
    const y = pad.length ? Math.max(...pad.map(t => t[1])) : at.y - .3, z = pad.length ? pad.reduce((a, t) => a + t[2] * t[3], 0) / pad.reduce((a, t) => a + t[3], 0) : at.z + .5;
    out.driver = { x: at.x, y: y + .08, z, wy: at.y, wz: at.z, r: .215, floor: y - .5 };
  }
  if (wheel) { const c = wheel.at.getWorldPosition(new THREE.Vector3()).applyMatrix4(move); out.wheel = join(wheel.list.map(([o, name]) => part(o, move, name).translate(-c.x, -c.y, -c.z))); }
  out.sign = signBands(out.body, out.glass, q === WHAT.mini);
  return out;
}
// Where the route displays go: the band above the windscreen and the one on the tail, as the model really is there
// (both lean a little). For each, the height of its middle, how far out from the section's middle it is and how much
// that changes going up.
function signBands(body, glass, small) {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), meshes = [new THREE.Mesh(body, mat), new THREE.Mesh(glass, mat)], ray = new THREE.Raycaster(), from = new THREE.Vector3(), to = new THREE.Vector3();
  const out = (end, y) => { ray.set(from.set(.05, y, end * 20), to.set(0, 0, -end)); const h = ray.intersectObjects(meshes, false)[0]; return h ? h.point.z * end : null; };
  const band = (end, y, h) => { const lo = out(end, y - h / 2), mid = out(end, y), hi = out(end, y + h / 2); return lo === null || mid === null || hi === null ? null : { y, h, z: Math.max((lo + hi) / 2, mid) + .012, k: (hi - lo) / h }; };
  return { front: band(-1, small ? 2.42 : 2.7, small ? .19 : .26), rear: band(1, small ? 2.32 : 2.62, small ? .2 : .28) };
}
const stands = (out, x, z) => { if (!out.seats.some(s => Math.hypot(s[0] - x, s[1] - z) < .35)) out.stand.push([x, z]); };

export async function realSections() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = {}, out = {};
  for (const n in WHAT) { const q = WHAT[n], g = await (files[q.file] ||= loader.loadAsync(new URL(`../models/buses/${q.file}.glb`, import.meta.url).href)); g.scene.updateMatrixWorld(true); out[n] = cut(g.scene, q); await new Promise(r => setTimeout(r)); }
  return out;
}
