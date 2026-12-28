// Takes a tower out of the meshes it is drawn in (they are merged with half the square around it): the triangles near the
// cut and near the joints are split small, so the breaks come out jagged; what belongs to the tower is returned apart,
// sorted by falling segment, with the attributes of its own material, so that what falls is the very wall that stood there.
import * as THREE from 'three';
import { edge } from './towers-list.js';
import { inPoly } from './geo.js';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), box = new THREE.Box3();
const SMALL = .65, BIG = 3;

// only what is built of the map: not particles, vehicles, loose things or what is already broken
export function cuttable(o) {
  const m = o.material, a = o.geometry?.attributes;
  return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !o.userData.loose && m && !Array.isArray(m) && !m.userData.noTerrain && o.renderOrder >= 0 && !o.geometry.isInstancedBufferGeometry
    && !!(a.position && (a.aGround || a.aAnchor || a.aInfo));
}
export function meshBounds(o) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); o.updateWorldMatrix(true, false); return box.copy(g.boundingBox).applyMatrix4(o.matrixWorld); }

// plan: { def, low(x, z) height of the cut there, bounds(i, x, z) height of joint i, n joints }
export function classify(plan, x, y, z) {
  const d = plan.def;
  if (y < plan.low(x, z)) return 0;
  const out = edge(d.ring(Math.min(y, d.H)), x, z).d; if (out > d.margin) return 0;
  // the party wall and the roof of a house built against the tower are the house's: they stay
  if (out > -.12) for (const q of d.beside) if (y < q.h + (out > .12 ? 3 : .3) && (inPoly(x, z, [q.p[0]]) || edge(q.p[0], x, z).d < .5)) return 0;
  let k = 1; while (k < plan.n && y > plan.bounds(k, x, z)) k++; return k;
}
// Same result as the synchronous pass, in slices: the triangle loop yields every 512 triangles.
// -> { geometry (what stays; null if nothing was taken), parts: [ [ {names, size, norm, type, data} ] per segment ] }
export function* cutMeshSteps(mesh, plan, collect) {
  const g = mesh.geometry, W = mesh.matrixWorld, names = Object.keys(g.attributes), attrs = names.map(n => g.attributes[n]), pos = g.attributes.position;
  if (attrs.some(a => a.isInterleavedBufferAttribute)) return null;
  const count = g.index ? g.index.count : pos.count, at = i => g.index ? g.index.getX(i) : i, def = plan.def, [x0, z0, x1, z1] = def.box, floor = plan.lowest;
  let n = pos.count, cut = 0; const out = [], parts = [];
  // only the new vertices are kept in ordinary arrays: copying a whole tile into them would stall a frame
  const data = attrs.map(() => []), base = pos.count, iPos = names.indexOf('position');
  const value = (j, i, c) => { const s = attrs[j].itemSize; return i < base ? attrs[j].array[i * s + c] : data[j][(i - base) * s + c]; };
  const world = (i, v) => i < base ? v.fromBufferAttribute(pos, i).applyMatrix4(W) : v.set(value(iPos, i, 0), value(iPos, i, 1), value(iPos, i, 2)).applyMatrix4(W);
  const mid = (a, b) => { for (let j = 0; j < attrs.length; j++) for (let c = 0; c < attrs[j].itemSize; c++) data[j].push((value(j, a, c) + value(j, b, c)) / 2); return n++; };
  const cls = (x, y, z) => classify(plan, x, y, z);
  const take = (k, tri) => {
    cut++; if (!collect) return;
    let p = parts[k - 1]; if (!p) p = parts[k - 1] = names.map(() => []);
    for (const i of tri) names.forEach((name, j) => { if (name === 'position') { world(i, A); p[j].push(A.x, A.y, A.z); } else for (let c = 0; c < attrs[j].itemSize; c++) p[j].push(value(j, i, c)); });
  };
  const split = (a, b, c, depth) => {
    world(a, A); world(b, B); world(c, C);
    const ab = A.distanceTo(B), bc = B.distanceTo(C), ca = C.distanceTo(A), long = Math.max(ab, bc, ca);
    const k = cls((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3, (A.z + B.z + C.z) / 3);
    let mixed = long > BIG;
    if (!mixed && long > SMALL) {      // corners and middles of the sides: do they all go the same way?
      const P = [A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z];
      for (let i = 0; i < 9 && !mixed; i += 3) { const j = (i + 3) % 9; if (cls(P[i], P[i + 1], P[i + 2]) !== k || cls((P[i] + P[j]) / 2, (P[i + 1] + P[j + 1]) / 2, (P[i + 2] + P[j + 2]) / 2) !== k) mixed = true; }
    }
    if (mixed && depth < 14 && n < 200000) {
      if (long === ab) { const m = mid(a, b); split(a, m, c, depth + 1); split(m, b, c, depth + 1); }
      else if (long === bc) { const m = mid(b, c); split(a, b, m, depth + 1); split(a, m, c, depth + 1); }
      else { const m = mid(c, a); split(a, b, m, depth + 1); split(m, b, c, depth + 1); }
      return;
    }
    if (k) take(k, [a, b, c]); else out.push(a, b, c);
  };
  for (let t = 0; t + 2 < count; t += 3) {
    const a = at(t), b = at(t + 1), c = at(t + 2); if (a === b || b === c) { out.push(a, b, c); continue; }
    world(a, A); world(b, B); world(c, C);
    if (Math.max(A.y, B.y, C.y) < floor || Math.max(A.x, B.x, C.x) < x0 || Math.min(A.x, B.x, C.x) > x1 || Math.max(A.z, B.z, C.z) < z0 || Math.min(A.z, B.z, C.z) > z1) { out.push(a, b, c); continue; }
    split(a, b, c, 0);
    if (((t / 3) & 511) === 511) yield;
  }
  if (!cut) return null;
  const next = new THREE.BufferGeometry();
  names.forEach((k, j) => { const a = attrs[j], all = new a.array.constructor(n * a.itemSize); all.set(a.array.subarray(0, base * a.itemSize)); all.set(data[j], base * a.itemSize); next.setAttribute(k, new THREE.BufferAttribute(all, a.itemSize, a.normalized)); });
  next.setIndex(out); next.boundingSphere = g.boundingSphere?.clone() || null;
  return { geometry: next, parts: parts.map(p => p && names.map((name, j) => ({ name, size: attrs[j].itemSize, norm: attrs[j].normalized, type: name === 'position' ? Float32Array : attrs[j].array.constructor, data: p[j] }))) };
}
export function cutMesh(mesh, plan, collect) {
  const it = cutMeshSteps(mesh, plan, collect); let r;
  while (!(r = it.next()).done);
  return r.value;
}
// Pre-order walk of the scene (same order as Object3D.traverse) collecting the map meshes whose bounds can meet the
// tower box. Yields every 64 objects so the caller's frame budget applies to the walk itself.
export function* collectCuttable(scene, camera, lowest, box, out) {
  const [x0, z0, x1, z1] = box, stack = [scene]; let n = 0;
  while (stack.length) {
    const o = stack.pop();
    if (o !== camera && cuttable(o)) { const b = meshBounds(o); if (!(b.max.y < lowest || b.max.x < x0 || b.min.x > x1 || b.max.z < z0 || b.min.z > z1)) out.push(o); }
    const ch = o.children; for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
    if ((++n & 63) === 0) yield;
  }
}
