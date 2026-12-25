import * as THREE from 'three';
// A bite out of anything that stands and is not a plain house front (layers/breach.js does those): monuments, fountains,
// statues, hand-made places. The triangles near the blow are cut up small and the ones inside it are taken out, ragged.
// Coordinates are flat (y above the local ground), as every mesh is built. Only the drawing changes: what stops one still does.
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Sphere(), T = new THREE.Triangle();
export function shatter(ctx, x, y, z, radius = 2) {
  const meshes = [];
  const look = o => {
    if (!o.visible || o === ctx.camera || o.name === 'breach' || o.userData.loose) return;      // what is already broken stays as it is
    const m = o.material;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && m && m !== ctx.facade && m !== ctx.boardMaterial && !o.userData.parts && !Array.isArray(m) && !m.transparent && !m.userData.noTerrain && o.renderOrder >= 0 && !o.geometry.isInstancedBufferGeometry) meshes.push(o);
    for (const c of o.children) look(c);
  };
  look(ctx.scene); P.set(x, y, z); let bites = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, pos = g.attributes.position; if (!pos || Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute)) continue;
    mesh.updateWorldMatrix(true, false); if (!g.boundingSphere) g.computeBoundingSphere(); S.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld); if (!S.radius || S.center.distanceTo(P) > S.radius + radius) continue;
    bites += bite(mesh, radius, x, z);
  }
  if (bites) ctx.shadowsDirty = true;
  return bites;
}
function bite(mesh, radius, x, z) {
  const g = mesh.geometry, W = mesh.matrixWorld, names = Object.keys(g.attributes), attrs = names.map(n => g.attributes[n]), pos = g.attributes.position;
  const count = g.index ? g.index.count : pos.count, at = i => g.index ? g.index.getX(i) : i;
  let data = null, n = pos.count, cut = 0; const out = [];
  const world = (i, v) => data ? v.set(data.position[i * 3], data.position[i * 3 + 1], data.position[i * 3 + 2]).applyMatrix4(W) : v.fromBufferAttribute(pos, i).applyMatrix4(W);
  const open = () => { data = {}; names.forEach((k, j) => { const a = attrs[j], d = data[k] = []; for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) d.push(a.array[i * a.itemSize + c]); }); };
  const mid = (a, b) => { names.forEach((k, j) => { const s = attrs[j].itemSize, d = data[k]; for (let c = 0; c < s; c++) d.push((d[a * s + c] + d[b * s + c]) / 2); }); return n++; };
  const split = (a, b, c, depth) => {
    world(a, A); world(b, B); world(c, C); T.set(A, B, C); T.closestPointToPoint(P, M);
    if (M.distanceTo(P) > radius) { out.push(a, b, c); return; }
    const ab = A.distanceToSquared(B), bc = B.distanceToSquared(C), ca = C.distanceToSquared(A), long = Math.max(ab, bc, ca);
    if (long > .25 && depth < 9 && n < 250000) { if (long === ab) { const m = mid(a, b); split(a, m, c, depth + 1); split(m, b, c, depth + 1); } else if (long === bc) { const m = mid(b, c); split(a, b, m, depth + 1); split(a, m, c, depth + 1); } else { const m = mid(c, a); split(a, b, m, depth + 1); split(m, b, c, depth + 1); } return; }
    M.copy(A).add(B).add(C).divideScalar(3); const ragged = .72 + .42 * Math.abs(Math.sin(M.x * 7.1 + M.y * 11.3 + M.z * 5.7));
    if (M.distanceTo(P) < radius * ragged) cut++; else out.push(a, b, c);
  };
  for (let t = 0; t + 2 < count; t += 3) {
    const a = at(t), b = at(t + 1), c = at(t + 2); if (a === b || b === c) { out.push(a, b, c); continue; }
    world(a, A); world(b, B); world(c, C);
    if (Math.max(A.y, B.y, C.y) < .35) { out.push(a, b, c); continue; }      // the ground stays
    T.set(A, B, C); T.closestPointToPoint(P, M); if (M.distanceTo(P) > radius) { out.push(a, b, c); continue; }
    if (!data) open(); split(a, b, c, 0);
  }
  if (!cut) return 0;
  const next = new THREE.BufferGeometry();
  names.forEach((k, j) => { const a = attrs[j], made = new THREE.BufferAttribute(new a.array.constructor(data[k]), a.itemSize, a.normalized); next.setAttribute(k, made); });
  next.setIndex(out); next.boundingSphere = g.boundingSphere?.clone() || null; mesh.geometry = next; g.dispose();
  return cut;
}
