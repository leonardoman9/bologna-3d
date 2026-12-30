import * as THREE from 'three';
import { addHole, removeHole, jag, inHole } from './holes.js';
import { prewarmLater } from './prewarm.js';
import { getBlocks, nearBlocks, blockStart, blockEnd } from './tri-blocks.js';
import { destructionOn } from './damage-switch.js';
// A bite out of anything that stands and is not a plain house front (layers/breach.js does those): monuments, fountains,
// statues, hand-made places. The triangles near the blow are cut up small and the ones inside it are taken out, ragged.
// Coordinates are flat (y above the local ground), as every mesh is built. Only the drawing changes: what stops one still does.
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Sphere(), T = new THREE.Triangle();
const L = new THREE.Vector3(), LI = new THREE.Matrix4(), CC = new THREE.Vector3();
export const shatterIndex = { enabled: true };      // (tests may disable it to compare with the exhaustive scan)
// Walls get a clean cut instead: breakthrough(), below.
// what was blown through comes back, far behind one's back (layers/mend.js)
export function register(ctx) {
  if (ctx.broken) return; ctx.broken = [];
  (ctx.menders ||= []).push(far => {
    // newest first: a later way through may have cut the walls an earlier one put up
    if (!ctx.broken.length || !ctx.broken.every(b => far(b.x, b.z))) return;
    for (let i = ctx.broken.length - 1; i >= 0; i--) ctx.broken[i].undo();
    ctx.broken.length = 0;
    ctx.scene.traverse(o => { const g = o.userData.unbitten; if (g) { o.geometry.dispose(); o.geometry = g; delete o.userData.unbitten; o.dispatchEvent({ type: 'towergeometrychanged' }); } });
    ctx.shadowsDirty = true;
  });
}
// opt (below the street, lib/binari-damage.js): meshes to cut; keep(mesh, vertex, point) -> that triangle stays (floors,
// loose things), which then replaces the rule that nothing near street level goes
export function shatter(ctx, x, y, z, radius = 2, opt = null) {
  const meshes = opt?.meshes ?? drawn(ctx, x, y, z, radius).filter(o => !o.material.transparent);
  P.set(x, y, z); let bites = 0; near.d = 1e9; near.gone.length = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, pos = g.attributes.position; if (!pos || Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute)) continue;
    mesh.updateWorldMatrix(true, false); if (!g.boundingSphere) g.computeBoundingSphere(); S.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld); if (!S.radius || S.center.distanceTo(P) > S.radius + radius) continue;
    bites += bite(mesh, radius, opt?.keep);
  }
  if (bites) { register(ctx); ctx.broken.push({ x, z, undo() {} }); ctx.shadowsDirty = true; spawnCutDebris(ctx, x, y, z, radius, opt); }
  return bites;
}
// Small pieces and dust from the triangles that were actually cut (near.gone holds their world positions). Uses the
// shared debris pools when the game has them; offline tests without them pay nothing.
const cutBuf = [];
let cutCol = null;
function spawnCutDebris(ctx, x, y, z, radius, opt) {
  const gone = near.gone; if (!gone.length) return;
  let pieces = opt?.debris || ctx.debris?.medium || ctx.breach?.rubble || null;
  if (pieces && typeof pieces.add !== 'function') pieces = pieces.medium || null;
  const small = (ctx.debris?.small || (typeof opt?.debris?.small?.add === 'function' ? opt.debris.small : null)) || null;
  if (!pieces && !(small && typeof small.add === 'function')) return;
  cutBuf.length = 0;
  const n = Math.min(12, gone.length / 3);
  for (let i = 0; i < n; i++) { const k = Math.floor(i * (gone.length / 3) / n) * 3; cutBuf.push(gone[k], gone[k + 1], gone[k + 2]); }
  const tag = opt?.tag ?? null, q = [.4, .7, 1][ctx.quality] ?? 1;
  const R = Math.random;
  for (let i = 0; i < cutBuf.length; i += 3) {
    const px = cutBuf[i], py = cutBuf[i + 1], pz = cutBuf[i + 2];
    const dx = px - x, dy = py - y, dz = pz - z, l = Math.hypot(dx, dy, dz) || 1;
    const vx = dx / l * (1 + R() * 2) + (R() - .5), vy = .5 + R() * 1.6, vz = dz / l * (1 + R() * 2) + (R() - .5);
    if (pieces) {
      const w = .08 + R() * .14, h = .05 + R() * .05, d = .07 + R() * .1;
      cutCol ||= new THREE.Color(); cutCol.setHex(R() < .4 ? 0x8a4a33 : 0x9a7b63);
      const s = pieces.add(px, Math.max(.08, py), pz, R() * 6.28, w, h, d, Math.max(.08, w * h * d * 1700), cutCol, vx, vy, vz, 'stone', tag);
      if (s) s.life = 180 + R() * 120;
    }
    if (small && R() < .6 * q) { cutCol ||= new THREE.Color(); cutCol.setHex(R() < .4 ? 0x8a4a33 : 0xb3a58e); small.add(px, Math.max(.05, py), pz, vx * .7, vy * .8, vz * .7, .05 + R() * .06, cutCol, tag); }
  }
  cutBuf.length = 0;
}
// the first thing one actually sees from just before (x, y, z) going (dx, dz): hand-made fronts often stand well behind the
// wall that stops one. `hand`: it is not a plain facade of the map.
const ray = new THREE.Raycaster();
export function seen(ctx, x, y, z, dx, dz) {
  const meshes = [];
  const look = o => { if (!o.visible || o === ctx.camera || o.name === "breach" || o.userData.loose || o.userData.breachRoom) return; const m = o.material; if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && m && !Array.isArray(m) && !m.transparent && !m.userData.noTerrain && o.renderOrder >= 0) meshes.push(o); for (const c of o.children) look(c); };
  look(ctx.scene); ray.set(P.set(x - dx * 1.2, y, z - dz * 1.2), M.set(dx, 0, dz).normalize()); ray.far = 10; ray.camera = ctx.camera; ray.layers.mask = ctx.camera.layers.mask;
  const h = ray.intersectObjects(meshes, false).find(q => !inHole(q.point.x, q.point.y - (ctx.geo.height?.(q.point.x, q.point.z) || 0), q.point.z));
  return h ? { x: h.point.x, z: h.point.z, deep: h.distance - 1.2, hand: h.object.material !== ctx.facade && h.object.material !== ctx.boardMaterial } : null;
}
const near = { d: 1e9, x: 0, z: 0, gone: [] };
const STONES = [0x6e3b2c, 0x7d4634, 0x5a3024, 0x8a6a52, 0x4a3a30].map(c => new THREE.Color(c));
let material = null;
// the lining of a way through (a rocket in a monument or a hand-made front): warm its material before it is first needed
export function prewarmShatter(ctx) {
  prewarmLater(ctx, () => {
    material ||= Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true }), { defines: { NO_BREACH: '' } });
    const g = new THREE.BoxGeometry(.2, .2, .2).toNonIndexed(); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    const m = new THREE.Mesh(g, material); return m;
  }, 5700);
}
// Conservative bounding-sphere reject against the blast sphere (world space, scale bound by the matrix norm).
function nearMesh(o, x, y, z, radius) {
  const g = o.geometry; if (!g) return true;
  let s = g.boundingSphere; if (!s) { try { g.computeBoundingSphere(); } catch { return true; } s = g.boundingSphere; }
  if (!s || !(s.radius >= 0)) return true;
  const e = o.matrixWorld.elements, f = Math.hypot(e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]);
  CC.set(s.center.x, s.center.y, s.center.z).applyMatrix4(o.matrixWorld);
  const dx = CC.x - x, dy = CC.y - y, dz = CC.z - z, rr = radius * 1.2 + s.radius * f + 1e-3;
  return dx * dx + dy * dy + dz * dz <= rr * rr;
}
function drawn(ctx, x, y, z, radius) {      // what is drawn and stands still, the map's own facades apart
  const meshes = [];
  const look = o => {
    if (!o.visible || o === ctx.camera || o.name === 'breach' || o.userData.loose || o.userData.breachRoom) return;
    const m = o.material;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && m && !Array.isArray(m) && m !== ctx.facade && m !== ctx.boardMaterial && !o.userData.parts && !m.userData.noTerrain && o.renderOrder >= 0 && !o.geometry.isInstancedBufferGeometry) {
      if (x === undefined || nearMesh(o, x, y, z, radius)) meshes.push(o);
    }
    for (const c of o.children) look(c);
  };
  look(ctx.scene); return meshes;
}

// A way through a wall at (x, z), facing (nx, nz): everything drawn inside one volume, from the face to the back, is no longer
// drawn (lib/holes.js), its sides are lined with broken brick, and nothing unseen is left in the way between where one was
// stopped and the far end. At street level it is a doorway. Where there is a real interior behind (a church one walks into)
// it comes out inside.
export function breakthrough(ctx, x, y, z, nx, nz, stopX, stopZ, radius = 1.9) {
  if (!destructionOn()) return 0;
  const geo = ctx.geo, at = k => [x - nx * k, z - nz * k];
  let depth = 1.3, inside = false, lining = 1.3;
  // a church: its front is several layers, some 3.5 m in all, and the walk-in space begins among them
  for (let k = .4; k <= 6; k += .4) if (geo.walkIn.some(f => f(...at(k)))) { depth = Math.min(7, k + 4); lining = Math.min(depth, k + 3); inside = true; break; }
  const ground = (geo.floor?.(x + nx * .3, z + nz * .3) || 0), door = y - ground - radius < 1.3;
  const hole = { x, z, nx, nz, phase: x * 1.7 + z, back: depth, front: 1.2,
    ...(door ? { y: ground, a: radius * .78, b: Math.max(2.6, y - ground + radius * .7), low: ground + .04, k: 3.2 } : { y, a: radius * .9, b: radius * .9, low: ground + .04, k: 2 }) };
  addHole(hole);
  const lined = line(ctx, hole, lining, !inside, door), made = { added: [], shut: [], solid: null };
  register(ctx); ctx.broken.push({ x, z, undo() {
    removeHole(hole); ctx.scene.remove(lined); lined.geometry.dispose(); const k = ctx.cavities.indexOf(lined); if (k >= 0) ctx.cavities.splice(k, 1);
    for (const w of made.added) w.off = true; for (const w of made.shut) w.off = false; const j = geo.holes?.indexOf(made.solid) ?? -1; if (j >= 0) geo.holes.splice(j, 1);
  } });
  if (door) corridor(ctx, x, z, nx, nz, hole.a * .92, (stopX - x) * nx + (stopZ - z) * nz + .6, depth + (inside ? .6 : -.25), !inside, made);
  ctx.shadowsDirty = true;
  return 1;
}
// the outline of a hole in (u along the wall, v up), round from the right
const rim = (h, n, from, to) => Array.from({ length: n + 1 }, (_, i) => { const t = from + (to - from) * i / n, c = Math.cos(t), s = Math.sin(t), r = (jag(Math.atan2(s, c), h.phase) / (Math.abs(c) ** h.k + Math.abs(s) ** h.k)) ** (1 / h.k); return [c * r * h.a, h.y + s * r * h.b]; });
// broken brick round the sides of the way through, and across its far end where there is nothing behind
// opt: y0 and basis [along, up, out] for a hole that is not in an upright wall (a ceiling), stones, material, shade(normal y)
export function line(ctx, hole, depth, closed, door, opt = {}) {
  const { x, z, nx, nz } = hole, [T, V1, N1] = opt.basis ?? [[-nz, 0, nx], [0, 1, 0], [nx, 0, nz]], y0 = opt.y0 ?? 0, stones = opt.stones ?? STONES, outline = rim(hole, door ? 24 : 32, 0, door ? Math.PI : Math.PI * 2);
  if (door) { outline.unshift([outline[0][0], hole.low]); outline.push([outline.at(-1)[0], hole.low]); }
  const P0 = [], N = [], C = [], rnd = k => Math.abs(Math.sin(k * 12.9898 + x * 3.1 + z * 7.7) * 43758.5453) % 1;
  const unit = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = unit.attributes.position.array, nr = unit.attributes.normal.array; let k = 0;
  // a brick at (u, v, w) with its own axes: a along (au, av), b across it, c into the wall
  const brick = (u, v, w, au, av, la, lb, lc, shade) => { const colour = stones[(rnd(k += 1.7) * stones.length) | 0], bu = -av, bv = au;
    for (let i = 0; i < p.length; i += 3) { const a = p[i] * la, b = p[i+1] * lb, c = p[i+2] * lc, U = u + au * a + bu * b, V = Math.max(hole.low - .03, v + av * a + bv * b), D = w + c;
      P0.push(T[0] * U + V1[0] * V + N1[0] * D, y0 + T[1] * U + V1[1] * V + N1[1] * D, T[2] * U + V1[2] * V + N1[2] * D); const mu = au * nr[i] + bu * nr[i+1], mv = av * nr[i] + bv * nr[i+1], mw = nr[i+2];
      const m0 = T[0] * mu + V1[0] * mv + N1[0] * mw, m1 = T[1] * mu + V1[1] * mv + N1[1] * mw, m2 = T[2] * mu + V1[2] * mv + N1[2] * mw, lit = shade * (opt.shade?.(m0, m1, m2) ?? 1);
      N.push(m0, m1, m2); C.push(colour.r * lit, colour.g * lit, colour.b * lit); } };
  for (let e = 0; e + 1 < outline.length; e++) {
    const [au, av] = outline[e], [bu, bv] = outline[e + 1], L = Math.hypot(bu - au, bv - av), tu = (bu - au) / L, tv = (bv - av) / L, m = Math.max(1, Math.round(L / .27));
    for (let i = 0; i < m; i++) for (let w = .02, row = 0; w > -depth; w -= .24, row++) {
      const f = (i + .5 + (row & 1) * .4) / m, jut = (rnd(k += 2.3) - .45) * .11;      // some stand proud, some are missing their ends
      brick(au + (bu - au) * f + tv * (.07 - jut), av + (bv - av) * f - tu * (.07 - jut), w - .12, tu, tv, L / m * 1.1, .19, .23, 1 - .4 * Math.min(1, -w / depth));
    }
  }
  if (closed) for (let row = 0, v = hole.low > -1e8 ? hole.low + .06 : hole.y - hole.b * 1.1; v < hole.y + hole.b * 1.1; v += .12, row++) for (let u = -hole.a * 1.1 + (row & 1) * .14; u < hole.a * 1.1; u += .28)
    if (Math.abs(u / hole.a) ** hole.k + Math.abs((v - hole.y) / hole.b) ** hole.k < 1.05) brick(u, v, -depth + (rnd(k += 3.1) - .5) * .16, 1, 0, .28, .12, .2, .55);
  unit.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  material ||= Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true }), { defines: { NO_BREACH: '' } });
  const mesh = new THREE.Mesh(g, opt.material ?? material); mesh.position.set(x, 0, z); mesh.userData.loose = true; mesh.layers.enableAll(); ctx.scene.add(mesh);
  (ctx.cavities ||= []).push(mesh); if (ctx.cavities.length > 40) { const old = ctx.cavities.shift(); ctx.scene.remove(old); old.geometry.dispose(); }
  return mesh;
}
// the walk through: every unseen wall across it goes, its two sides are walls, and so is its end if it leads nowhere
function corridor(ctx, x, z, nx, nz, hw, front, back, closed, made) {
  const geo = ctx.geo, tx = -nz, tz = nx, of = (px, pz) => [(px - x) * tx + (pz - z) * tz, (px - x) * nx + (pz - z) * nz], to = (u, w) => [x + tx * u + nx * w, z + tz * u + nz * w];
  const wall = (a, b, kind = 0, building = null) => { const w = geo.addWall(a, b, kind, building); w.way = true; made.added.push(w); };
  for (const w of [...geo.walls.near(x - nx * (back - front) / 2, z - nz * (back - front) / 2, Math.max(front, back) + hw)]) {
    if (w.off || w.way) continue; const [au, aw] = of(w.a[0], w.a[1]), [bu, bw] = of(w.b[0], w.b[1]);
    // the piece of it inside the corridor (Liang-Barsky against the rectangle)
    let t0 = 0, t1 = 1; const du = bu - au, dw = bw - aw; for (const [p, q] of [[-du, au + hw], [du, hw - au], [-dw, aw + back], [dw, front - aw]]) { if (!p) { if (q < 0) t1 = -1; continue; } const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); }
    if (t1 - t0 <= .01) continue;
    w.off = true; made.shut.push(w); const P1 = t => [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t];
    if (t0 > .01) wall(w.a, P1(t0), w.kind, w.building); if (t1 < .99) wall(P1(t1), w.b, w.kind, w.building);
  }
  (geo.holes ||= []).push(made.solid = (px, pz) => { const [u, w] = of(px, pz); return Math.abs(u) < hw && w < front && w > -back; });
  wall(to(-hw - .08, .1), to(-hw - .08, -back)); wall(to(hw + .08, .1), to(hw + .08, -back));
  if (closed) wall(to(-hw, -back), to(hw, -back));
}
function bite(mesh, radius, keep) {
  const g = mesh.geometry, W = mesh.matrixWorld, names = Object.keys(g.attributes), attrs = names.map(n => g.attributes[n]), pos = g.attributes.position;
  const count = g.index ? g.index.count : pos.count, at = i => g.index ? g.index.getX(i) : i;
  let data = null, n = pos.count, cut = 0; const out = [];
  // Exact coarse index: visit only blocks whose local AABB can touch the blast sphere (transformed conservatively into
  // local space). Skipped blocks cannot produce a cut or touch `near`; their triangles are kept in the same order.
  const blocks = getBlocks(g); let cand = null, ci = 0;
  if (blocks && shatterIndex.enabled) {
    LI.copy(W).invert(); L.set(P.x, P.y, P.z).applyMatrix4(LI);
    const e = W.elements, f = Math.hypot(e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]);
    cand = nearBlocks(blocks, g, L.x, L.y, L.z, radius * 1.2 * f + 1e-4);
  }
  const world = (i, v) => data ? v.set(data.position[i * 3], data.position[i * 3 + 1], data.position[i * 3 + 2]).applyMatrix4(W) : v.fromBufferAttribute(pos, i).applyMatrix4(W);
  const open = () => { data = {}; names.forEach((k, j) => { const a = attrs[j], d = data[k] = []; for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) d.push(a.array[i * a.itemSize + c]); }); };
  const mid = (a, b) => { names.forEach((k, j) => { const s = attrs[j].itemSize, d = data[k]; for (let c = 0; c < s; c++) d.push((d[a * s + c] + d[b * s + c]) / 2); }); return n++; };
  const split = (a, b, c, depth) => {
    world(a, A); world(b, B); world(c, C); T.set(A, B, C); T.closestPointToPoint(P, M);
    if (M.distanceTo(P) > radius * 1.2) { out.push(a, b, c); return; }
    const ab = A.distanceToSquared(B), bc = B.distanceToSquared(C), ca = C.distanceToSquared(A), long = Math.max(ab, bc, ca);
    if (long > .09 && depth < (keep ? 18 : 11) && n < 250000) { if (long === ab) { const m = mid(a, b); split(a, m, c, depth + 1); split(m, b, c, depth + 1); } else if (long === bc) { const m = mid(b, c); split(a, b, m, depth + 1); split(a, m, c, depth + 1); } else { const m = mid(c, a); split(a, b, m, depth + 1); split(m, b, c, depth + 1); } return; }
    M.copy(A).add(B).add(C).divideScalar(3).sub(P);
    // one clean, irregular outline: it wanders slowly round the hole instead of breaking up triangle by triangle
    const turn = Math.atan2(M.y, M.x + M.z), ragged = .9 + .1 * Math.sin(turn * 5 + P.x) + .06 * Math.sin(turn * 11 + P.z);
    if (M.length() < radius * ragged && !keep?.(mesh, a, C.add(A).add(B).divideScalar(3))) { cut++; near.gone.push(M.x + P.x, M.y + P.y, M.z + P.z); } else out.push(a, b, c);
  };
  const nBlocks = blocks ? blocks.nBlocks : 1;
  for (let bl = 0; bl < nBlocks; bl++) {
    const s0 = blocks ? blockStart(bl) : 0, e0 = blocks ? blockEnd(bl, count) : count;
    if (cand && (ci >= cand.length || cand[ci] !== bl)) {
      for (let t = s0; t + 2 < e0; t += 3) out.push(at(t), at(t + 1), at(t + 2));
      continue;
    }
    if (cand) ci++;
    for (let t = s0; t + 2 < e0; t += 3) {
      const a = at(t), b = at(t + 1), c = at(t + 2); if (a === b || b === c) { out.push(a, b, c); continue; }
      world(a, A); world(b, B); world(c, C);
      if (!keep && Math.max(A.y, B.y, C.y) < .35) { out.push(a, b, c); continue; }      // the ground stays
      T.set(A, B, C); T.closestPointToPoint(P, M); const d = M.distanceTo(P); if (d > radius) { out.push(a, b, c); continue; }
      if (d < near.d) { near.d = d; near.x = M.x; near.z = M.z; }
      if (!data) open(); split(a, b, c, 0);
    }
  }
  if (!cut) return 0;
  const next = new THREE.BufferGeometry();
  names.forEach((k, j) => { const a = attrs[j], made = new THREE.BufferAttribute(new a.array.constructor(data[k]), a.itemSize, a.normalized); next.setAttribute(k, made); });
  next.setIndex(out); next.boundingSphere = g.boundingSphere?.clone() || null;
  // Keep tower metadata on the replaced geometry so the tower-recut queue does not treat the bitten piece as a new one.
  if (g.userData.tv !== undefined) next.userData.tv = g.userData.tv;
  if (g.userData.towers) next.userData.towers = new Set(g.userData.towers);
  mesh.userData.unbitten ||= g; mesh.geometry = next; g.dispose();
  mesh.dispatchEvent?.({ type: 'towergeometrychanged' });
  return cut;
}
