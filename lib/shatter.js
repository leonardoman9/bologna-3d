import * as THREE from 'three';
// A bite out of anything that stands and is not a plain house front (layers/breach.js does those): monuments, fountains,
// statues, hand-made places. The triangles near the blow are cut up small and the ones inside it are taken out, ragged.
// Coordinates are flat (y above the local ground), as every mesh is built. Only the drawing changes: what stops one still does.
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Sphere(), T = new THREE.Triangle();
// (nx, nz): for a blow on a wall, the way out of it. Behind the hole there is then broken masonry, not the sky; where there
// is a real interior behind (a church one walks into) the way through is opened instead.
export function shatter(ctx, x, y, z, radius = 2, nx, nz) {
  const meshes = [];
  const look = o => {
    if (!o.visible || o === ctx.camera || o.name === 'breach' || o.userData.loose) return;      // what is already broken stays as it is
    const m = o.material;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && m && m !== ctx.facade && m !== ctx.boardMaterial && !o.userData.parts && !Array.isArray(m) && !m.transparent && !m.userData.noTerrain && o.renderOrder >= 0 && !o.geometry.isInstancedBufferGeometry) meshes.push(o);
    for (const c of o.children) look(c);
  };
  look(ctx.scene); P.set(x, y, z); let bites = 0; near.d = 1e9; near.gone.length = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, pos = g.attributes.position; if (!pos || Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute)) continue;
    mesh.updateWorldMatrix(true, false); if (!g.boundingSphere) g.computeBoundingSphere(); S.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld); if (!S.radius || S.center.distanceTo(P) > S.radius + radius) continue;
    bites += bite(mesh, radius);
  }
  if (bites) ctx.shadowsDirty = true;
  if (bites && nx !== undefined) {
    const s = (near.x - x) * nx + (near.z - z) * nz, cx = x + nx * s, cz = z + nz * s;      // where the face that was bitten really is
    if (ctx.geo.walkIn.some(f => f(cx - nx * 1.6, cz - nz * 1.6))) { if (y - radius < .8) passage(ctx, cx, cz, radius * .8); }
    else cavity(ctx, cx, y, cz, nx, nz, radius);
  }
  return bites;
}
const near = { d: 1e9, x: 0, z: 0, gone: [] };      // gone: the middles of what was taken out
const STONES = [0x6e3b2c, 0x7d4634, 0x5a3024, 0x8a6a52, 0x4a3a30].map(c => new THREE.Color(c));
let material = null;
function cavity(ctx, x, y, z, nx, nz, radius) {      // courses of broken brick behind the face, deeper towards the middle
  // only behind what was taken out: an arch or a doorway caught in the blast stays open
  const G = near.gone, was = new Set(), key = (u, v) => Math.round(u / .3) * 4096 + Math.round(v / .3);
  for (let i = 0; i < G.length; i += 3) was.add(key((G[i] - x) * -nz + (G[i+2] - z) * nx, G[i+1]));
  const solid = (u, v) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (was.has(key(u + a * .3, v + b * .3))) return true; return false; };
  const R = radius * 1.12, BW = .26, BH = .11, P = [], N = [], C = [], rnd = k => Math.abs(Math.sin(k * 12.9898 + x * 3.1 + z * 7.7) * 43758.5453) % 1;
  const unit = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = unit.attributes.position.array, n = unit.attributes.normal.array;
  let k = 0;
  for (let row = Math.floor(-R / BH); row * BH <= R; row++) for (let col = Math.floor(-R / BW); col * BW <= R; col++) {
    k++; const u = (col + (row & 1) / 2) * BW, v = row * BH, t = Math.hypot(u, v) / R; if (t > 1 || y + v < .03 || !solid(u, y + v)) continue;
    const deep = .16 + .62 * (1 - t * t) + (rnd(k) - .5) * .2, sticks = rnd(k + .3) < .07, d = deep - (sticks ? .16 : 0), colour = STONES[(rnd(k + .7) * STONES.length) | 0], w = BW * (.9 + rnd(k + .1) * .06), h = BH * .88, turn = (rnd(k + .5) - .5) * (sticks ? .5 : .08);
    const shade = 1 - .45 * (1 - t);      // darker towards the back of the hole
    for (let i = 0; i < p.length; i += 3) {
      const lx = p[i] * w, ly = p[i+1] * h, lz = p[i+2] * .22, U = u + lx * Math.cos(turn) - ly * Math.sin(turn), V = v + lx * Math.sin(turn) + ly * Math.cos(turn), D = d - lz;
      P.push(-nz * U - nx * D, y + V, nx * U - nz * D); N.push(-nz * n[i] + nx * n[i+2], n[i+1], nx * n[i] + nz * n[i+2]); C.push(colour.r * shade, colour.g * shade, colour.b * shade);
    }
  }
  unit.dispose(); if (!P.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  material ||= new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(g, material); mesh.position.set(x, 0, z); mesh.userData.loose = true; mesh.layers.enableAll(); ctx.scene.add(mesh);
  (ctx.cavities ||= []).push(mesh); if (ctx.cavities.length > 40) { const old = ctx.cavities.shift(); ctx.scene.remove(old); old.geometry.dispose(); }
}
// the collision walls across a hole one can walk through: cut away the piece in the hole
function passage(ctx, x, z, r) {
  const geo = ctx.geo;
  for (const w of [...geo.walls.near(x, z, r)]) {
    if (w.off || w.mine) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], L = Math.hypot(ex, ez); if (L < .05) continue;
    const t = ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / L, off = Math.abs((x - w.a[0]) * ez - (z - w.a[1]) * ex) / L; if (off >= r) continue;
    const half = Math.sqrt(r * r - off * off), from = t - half, to = t + half; if (to <= 0 || from >= L) continue;
    w.off = true; const at = s => [w.a[0] + ex * s / L, w.a[1] + ez * s / L];
    if (from > .05) geo.addWall(w.a, at(from), w.kind, w.building); if (to < L - .05) geo.addWall(at(to), w.b, w.kind, w.building);
  }
  (geo.holes ||= []).push((a, b) => Math.hypot(a - x, b - z) < r);
}
function bite(mesh, radius) {
  const g = mesh.geometry, W = mesh.matrixWorld, names = Object.keys(g.attributes), attrs = names.map(n => g.attributes[n]), pos = g.attributes.position;
  const count = g.index ? g.index.count : pos.count, at = i => g.index ? g.index.getX(i) : i;
  let data = null, n = pos.count, cut = 0; const out = [];
  const world = (i, v) => data ? v.set(data.position[i * 3], data.position[i * 3 + 1], data.position[i * 3 + 2]).applyMatrix4(W) : v.fromBufferAttribute(pos, i).applyMatrix4(W);
  const open = () => { data = {}; names.forEach((k, j) => { const a = attrs[j], d = data[k] = []; for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) d.push(a.array[i * a.itemSize + c]); }); };
  const mid = (a, b) => { names.forEach((k, j) => { const s = attrs[j].itemSize, d = data[k]; for (let c = 0; c < s; c++) d.push((d[a * s + c] + d[b * s + c]) / 2); }); return n++; };
  const split = (a, b, c, depth) => {
    world(a, A); world(b, B); world(c, C); T.set(A, B, C); T.closestPointToPoint(P, M);
    if (M.distanceTo(P) > radius * 1.2) { out.push(a, b, c); return; }
    const ab = A.distanceToSquared(B), bc = B.distanceToSquared(C), ca = C.distanceToSquared(A), long = Math.max(ab, bc, ca);
    if (long > .09 && depth < 11 && n < 250000) { if (long === ab) { const m = mid(a, b); split(a, m, c, depth + 1); split(m, b, c, depth + 1); } else if (long === bc) { const m = mid(b, c); split(a, b, m, depth + 1); split(a, m, c, depth + 1); } else { const m = mid(c, a); split(a, b, m, depth + 1); split(m, b, c, depth + 1); } return; }
    M.copy(A).add(B).add(C).divideScalar(3).sub(P);
    // one clean, irregular outline: it wanders slowly round the hole instead of breaking up triangle by triangle
    const turn = Math.atan2(M.y, M.x + M.z), ragged = .9 + .1 * Math.sin(turn * 5 + P.x) + .06 * Math.sin(turn * 11 + P.z);
    if (M.length() < radius * ragged) { cut++; near.gone.push(M.x + P.x, M.y + P.y, M.z + P.z); } else out.push(a, b, c);
  };
  for (let t = 0; t + 2 < count; t += 3) {
    const a = at(t), b = at(t + 1), c = at(t + 2); if (a === b || b === c) { out.push(a, b, c); continue; }
    world(a, A); world(b, B); world(c, C);
    if (Math.max(A.y, B.y, C.y) < .35) { out.push(a, b, c); continue; }      // the ground stays
    T.set(A, B, C); T.closestPointToPoint(P, M); const d = M.distanceTo(P); if (d > radius) { out.push(a, b, c); continue; }
    if (d < near.d) { near.d = d; near.x = M.x; near.z = M.z; }
    if (!data) open(); split(a, b, c, 0);
  }
  if (!cut) return 0;
  const next = new THREE.BufferGeometry();
  names.forEach((k, j) => { const a = attrs[j], made = new THREE.BufferAttribute(new a.array.constructor(data[k]), a.itemSize, a.normalized); next.setAttribute(k, made); });
  next.setIndex(out); next.boundingSphere = g.boundingSphere?.clone() || null; mesh.geometry = next; g.dispose();
  return cut;
}
