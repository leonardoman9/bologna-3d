// The modelled rolling stock (models/trains): loaded, turned so that x runs along the car and y = 0 is the rail,
// repainted in Italian colours and merged into two pieces, the painted one and the glass. Doors stay apart, so that
// the ones on the platform side of a car can stand open. Models: four by Vinish.Dev (CC BY 4.0, models/CREDITS.txt) and
// the double-deck Rokk made for the game (tools/blender/train-rock.py).
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

// length: coupler to coupler as laid out; floor: height of the floor over the rail; turn: rotation that points the cab to +x
const FILES = { hs: 'high-speed-train', coach: 'passenger-coach', commuter: 'commuter-train', loco: 'electric-locomotive', rockcab: 'rock-cab', rockcoach: 'rock-coach' };
const WHITE = '#f1f2ef', DARK = '#1b1f26';
// what each livery puts on the side, by height over the floor, and on the other painted parts
const PAINT = {
  rossa: { bands: [[-9, .0, '#3a3d42'], [.0, .45, '#b50f28'], [.45, .62, '#d9dad8'], [.62, 9, '#b50f28']], accent: '#b50f28', white: '#c8102e', roof: '#8b8f94' },
  etr500: { bands: [[-9, .0, '#4a4d52'], [.0, .9, '#c8102e'], [.9, 2.2, '#3d4046'], [2.2, 9, '#d9dad8']], accent: '#c8102e', white: '#d9dad8', roof: '#b9bcbf' },
  bianca: { bands: [[-9, .0, '#55595f'], [.0, .4, '#c8102e'], [.4, .9, '#8d9298'], [.9, 9, '#eceeea']], accent: '#c8102e', white: '#e9e9e6', roof: '#a9adb1' },
  ic: { bands: [[-9, .1, '#2b4f8c'], [.1, .25, '#c8102e'], [.25, .9, '#e8e9e7'], [.9, 2.1, '#2b4f8c'], [2.1, 9, '#e8e9e7']], accent: '#2b4f8c', white: '#e8e9e7', roof: '#9aa0a6' },
  pop: { bands: [[-9, .1, '#1f8a55'], [.1, .4, '#2a62b0'], [.4, 2.1, '#f4f4f1'], [2.1, 9, '#2a62b0']], accent: '#f0a418', white: '#f4f4f1', roof: '#6b7076' },
  jet: { bands: [[-9, .0, '#2e3136'], [.0, .6, '#8e1b22'], [.6, 1.9, '#54575c'], [1.9, 2.1, '#b3202a'], [2.1, 9, '#8e1b22']], accent: '#8e1b22', white: '#8e1b22', roof: '#6d7075' },
  night: { bands: [[-9, .0, '#14171f'], [.0, .3, '#b3202a'], [.3, 9, '#1a2350']], accent: '#1a2350', white: '#1a2350', roof: '#3a3f4a' },
  e464: { bands: [[-9, .0, '#3a3d42'], [.0, .7, '#1f7a4a'], [.7, 2.3, '#eef0ec'], [2.3, 9, '#2a5fa8']], accent: '#1f7a4a', white: '#eef0ec', roof: '#6b7076' },
  e464ic: { bands: [[-9, .0, '#3a3d42'], [.0, .7, '#2b4f8c'], [.7, .85, '#c8102e'], [.85, 9, '#e8e9e7']], accent: '#2b4f8c', white: '#e8e9e7', roof: '#6b7076' },
  taurus: { bands: [[-9, .0, '#2e3136'], [.0, 9, '#a81e26']], accent: '#a81e26', white: '#a81e26', roof: '#6d7075' },
  vivalto: { bands: [], accent: '#1f7a4a', recolour: { Navy: '#eef0ec', Grey: '#eef0ec', Yellow: '#1f5fa8', Blue: '#1f5fa8', Door: '#1f7a4a', Roof: '#9aa0a6' } },
  rock: { bands: [], recolour: {} },
};
export const modelFor = (liv, kind) => liv === 'aln' ? 'aln' : liv === 'rock' || liv === 'vivalto' ? (kind === 'cab' ? 'rockcab' : 'rockcoach') : kind === 'loco' ? 'loco' : liv === 'pop' ? (kind === 'cab' ? 'commuter' : 'coach')
  : (liv === 'rossa' || liv === 'etr500') && kind !== 'coach' ? 'hs' : kind === 'coach' ? 'coach' : 'commuter';

// a triangle cut along the heights where the paint changes, so that the bands are sharp
function side(poly, y, keep) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[1] - y) * keep, db = (b[1] - y) * keep;
    if (da >= 0) out.push(a);
    if (da * db < -1e-12) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}
function cut(tri, levels, out) {
  let rest = tri;
  const fan = poly => { for (let i = 2; i < poly.length; i++) out.push([poly[0], poly[i - 1], poly[i]]); };
  for (const y of [...levels].sort((a, b) => a - b)) {
    if (!rest.some(p => p[1] > y + 1e-4)) break;
    if (!rest.some(p => p[1] < y - 1e-4)) continue;
    fan(side(rest, y, -1)); rest = side(rest, y, 1);
  }
  fan(rest);
}

export async function trainModels() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), raw = {};
  await Promise.all(Object.entries(FILES).map(async ([k, f]) => { raw[k] = await loader.loadAsync(`models/trains/${f}.glb`); }));
  const info = {};
  for (const [k, g] of Object.entries(raw)) {
    const scene = g.scene; if (!k.startsWith('rock')) scene.rotation.y = Math.PI / 2;      // theirs run along z, nose at +z
    scene.updateMatrixWorld(true);
    const parts = [], v = new THREE.Vector3(), floor = new THREE.Box3(), body = new THREE.Box3();
    scene.traverse(o => {
      if (!o.isMesh) return; let n = o, door = null; while (n) { if (/^Door_(?!Cab)/.test(n.name) && !door) door = n.name.replace(/_\d+$/, ''); n = n.parent; }
      const mat = o.material, pos = o.geometry.attributes.position, idx = o.geometry.index, tris = [];
      for (let i = 0; i < (idx ? idx.count : pos.count); i += 3) { const t = []; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); t.push([v.x, v.y, v.z]); } tris.push(t); }
      const name = mat.name.replace(/\.\d+$/, ''), box = new THREE.Box3(); for (const t of tris) for (const p of t) box.expandByPoint(v.fromArray(p));
      if (name === 'Floor') floor.union(box); body.union(box);
      parts.push({ name, color: mat.color, glass: /^Glass|^Screen/.test(name) && mat.transparent || name === 'Glass', glow: /Lamp|Glow|^Light|^LED/.test(name), door, tris, box });
    });
    // the Rokk has y = 0 at its floor already, its rail .6 below: as high as the platforms
    const rock = k.startsWith('rock'), rail = rock ? -.6 : 0, fy = rock ? 0 : floor.isEmpty() ? 1.2 : floor.max.y;
    info[k] = { parts, floor: fy - rail, rail, x0: body.min.x, x1: body.max.x, length: body.max.x - body.min.x, width: rock ? 2.82 : 2.84 };
  }

  // the ALn 663 railcar keeps its own painted textures: one piece for each material, length and rail set from its box
  const aln = await loader.loadAsync('models/trains/aln663.glb'), textured = [];
  { const scene = aln.scene, size = new THREE.Vector3(), at = new THREE.Box3().setFromObject(scene).getSize(size); if (at.z > at.x) scene.rotation.y = Math.PI / 2;
    scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(scene), k = 23.54 / (box.max.x - box.min.x), c = box.getCenter(new THREE.Vector3());
    const M = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)), groups = new Map();
    scene.traverse(o => { if (!o.isMesh) return; const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, n = src.attributes.position.count, v = new THREE.Vector3(), N = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
      let q = groups.get(o.material); if (!q) groups.set(o.material, q = { p: [], n: [], t: [] });
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(o.matrixWorld).applyMatrix4(M); q.p.push(v.x, v.y, v.z); v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(N).normalize(); q.n.push(v.x, v.y, v.z);
        const t = src.attributes.uv; q.t.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); } });
    for (const [m, q] of groups) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.t, 2));
      const glass = /glass/i.test(m.name); textured.push({ geometry: g, material: new THREE.MeshLambertMaterial({ map: glass ? null : m.map, color: glass ? '#22313d' : '#ffffff', side: THREE.DoubleSide }) }); }
    info.aln = { floor: 1.25, length: 23.54, width: (box.max.z - box.min.z) * k }; }

  const C = new THREE.Color();
  // the pieces of one car: { paint, glass, doors: [{ name, x, side, paint, glass }] }, rail at y = 0
  function build(k, liv) {
    const m = info[k], L = PAINT[liv], floorY = m.rail + m.floor;
    const make = () => ({ paint: { p: [], c: [] }, glass: { p: [], c: [] } });
    const main = make(), doors = new Map();
    const levels = [...new Set(L.bands.flatMap(b => [b[0], b[1]]).filter(y => Math.abs(y) < 8).map(y => y + floorY))];
    for (const q of m.parts) {
      let into = main; if (q.door) { into = doors.get(q.door); if (!into) doors.set(q.door, into = { ...make(), name: q.door, box: new THREE.Box3() }); into.box.union(q.box); }
      const lot = q.glass ? into.glass : into.paint, livery = /^Livery_/.test(q.name) || /^Frame_Yellow|^Skirt/.test(q.name) && false;
      const fixed = L.recolour?.[q.name] || (q.name === 'Paint_White' ? L.white : /^Paint_/.test(q.name) ? L.accent : q.name === 'Roof' ? L.roof : null);
      for (const tri of q.tris) {
        let list = [tri];
        if (livery) { list = []; cut(tri, levels, list); }
        for (const t of list) {
          if (livery) { const h = (t[0][1] + t[1][1] + t[2][1]) / 3 - floorY, b = L.bands.find(b => h >= b[0] && h < b[1]); C.set(b ? b[2] : WHITE); }
          else if (fixed) C.set(fixed); else C.copy(q.color);
          for (const p of t) { lot.p.push(p[0], p[1] - m.rail, p[2]); lot.c.push(C.r, C.g, C.b); }
        }
      }
    }
    const geo = a => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(a.c, 3)); g.computeVertexNormals(); return g; };
    return { paint: geo(main.paint), glass: geo(main.glass), seats: chairs(m), floor: m.floor, length: m.length, width: m.width,
      doors: [...doors.values()].map(d => { const c = d.box.getCenter(new THREE.Vector3()); return { name: d.name, x: c.x, side: Math.sign(c.z), w: d.box.max.x - d.box.min.x, paint: geo(d.paint), glass: geo(d.glass) }; }) };
  }
  // the seats of a model, as they are drawn: each cushion with its back, which says which way it faces
  const chairs = m => {
    if (m.chairs) return m.chairs;
    const boxes = [];
    for (const q of m.parts) { if (q.name !== 'Seat' && q.name !== 'Velvet') continue;
      const parent = q.tris.map((_, i) => i), find = i => parent[i] === i ? i : parent[i] = find(parent[i]), seen = new Map(), own = new Map();
      q.tris.forEach((t, i) => { for (const v of t) { const key = Math.round(v[0] * 200) + ',' + Math.round(v[1] * 200) + ',' + Math.round(v[2] * 200); if (seen.has(key)) parent[find(i)] = find(seen.get(key)); else seen.set(key, i); } });
      q.tris.forEach((t, i) => { const r = find(i); let b = own.get(r); if (!b) own.set(r, b = new THREE.Box3()); for (const v of t) b.expandByPoint(new THREE.Vector3(...v)); });
      boxes.push(...own.values()); }
    const size = b => b.getSize(new THREE.Vector3()), mid = b => b.getCenter(new THREE.Vector3());
    const backs = boxes.filter(b => size(b).y > .4).map(mid);
    return m.chairs = boxes.filter(b => size(b).y < .2 && size(b).x > .3).flatMap(b => { const c = mid(b), back = backs.find(a => Math.abs(a.z - c.z) < .1 && Math.abs(a.x - c.x) < .36);
      return back ? [{ x: c.x, z: c.z, f: Math.sign(c.x - back.x), h: b.max.y - m.floor, w: size(b).z }] : []; });
  };
  const cache = new Map();
  return { info, textured, get: (liv, kind) => { const k = modelFor(liv, kind), id = k + liv; let q = cache.get(id); if (!q) cache.set(id, q = build(k, liv)); return q; },
    // a whole closed car: the doors in place
    whole(q) { const join = key => { const list = [q[key], ...q.doors.map(d => d[key])].filter(g => g.attributes.position.count); const n = list.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
        for (const a of ['position', 'normal', 'color']) { const arr = new Float32Array(n * 3); let o = 0; for (const g of list) { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; } out.setAttribute(a, new THREE.BufferAttribute(arr, 3)); } return out; }; return { paint: join('paint'), glass: join('glass') }; } };
}
