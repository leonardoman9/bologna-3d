// Geometry side of the unified destruction model (block B).
//
// A (lib/breach-store.js) is the single authority for surface ids, persistent records, openings,
// revisions and transactions. This module registers meshes/faces through store.register, keeps only
// derived data on top of the returned record, and prepares every rebuild as a STAGED result:
//   geometry.rebuild(surface, damage) -> { commit(), apply(), discard(), dispose(), ... }
// Nothing on the public meshes is changed until result.commit(); a throw/discard leaves the
// previous revision intact. Original triangles are kept in a shared per-triangle journal (owners
// set) so two surfaces sharing one mesh never restore each other's cuts, and restore is exact
// byte-for-byte for indexed and non-indexed geometry.
//
// Openings are polygons in surface-local (u, y); every face owner triangle is clipped against their
// union with polygonal clipping, the remaining pieces are triangulated and all attributes are
// interpolated. The original material is reused for outer remnants; the default brick core
// material is created if nobody supplied one.
import * as THREE from 'three';
import { buildingId } from './breach-spaces.js';

export const THICK = .42;
const EPS = 1e-5, PLANE_TOL = .025;
const qcm = v => Math.round(v * 100);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const toXZ = p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z];

// ---- pure polygon helpers (kept exported for tests) -----------------------------------------
export function canonicalId(spec = {}) {
  if (spec.id) return String(spec.id);
  let a = spec.a || [spec.x ?? 0, spec.z ?? 0], b = spec.b;
  if (!b) { const nx = spec.nx ?? 0, nz = spec.nz ?? 1, L = spec.length ?? spec.len ?? 1; b = [a[0] + (nz || 1) * L, a[1] - (nx || 0) * L]; }
  const k1 = `${qcm(a[0])},${qcm(a[1])}`, k2 = `${qcm(b[0])},${qcm(b[1])}`;
  const [s0, s1] = k1 <= k2 ? [k1, k2] : [k2, k1];
  const floor = spec.floor ?? Math.round((spec.y0 ?? 0) * 100) / 350;
  return `${spec.kind || 'wall'}:${s0}:${s1}:f${floor}:${spec.role || 'facade'}`;
}
export function normPolygon(poly) {
  if (!poly) return [];
  const out = [];
  if (Array.isArray(poly) && poly.length && (Array.isArray(poly[0]) || typeof poly[0] === 'object')) {
    for (const p of poly) out.push([+(p[0] ?? p.u), +(p[1] ?? p.y)]);
  } else for (let i = 0; i + 1 < poly.length; i += 2) out.push([+poly[i], +poly[i + 1]]);
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7) out.pop(); }
  return out;
}
export function polygonArea(poly) {
  let s = 0; for (let i = 0, n = poly.length; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
  return s * .5;
}
export const polyBBox = poly => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return { x0, y0, x1, y1 }; };
const rectPoly = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];
const ccw = poly => polygonArea(poly) < 0 ? poly.slice().reverse() : poly;
function clipHalf(poly, a, b) {
  const out = [], n = poly.length, ex = b[0] - a[0], ey = b[1] - a[1]; if (!n) return out;
  const side = p => ex * (p[1] - a[1]) - ey * (p[0] - a[0]);
  let prev = poly[n - 1], sp = side(prev);
  for (let i = 0; i < n; i++) {
    const cur = poly[i], sc = side(cur), pin = sp >= -EPS, cin = sc >= -EPS;
    if (cin !== pin) { const t = sp / (sp - sc); out.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]); }
    if (cin) out.push(cur);
    prev = cur; sp = sc;
  }
  return out;
}
export function subtractConvex(subject, clip) {
  let inside = [subject]; const outside = [], c = ccw(clip);
  for (let i = 0; i < c.length && inside.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length], next = [];
    for (const poly of inside) {
      const out = clipHalf(poly, b, a); if (out.length >= 3 && Math.abs(polygonArea(out)) > 1e-6) outside.push(out);
      const inn = clipHalf(poly, a, b); if (inn.length >= 3 && Math.abs(polygonArea(inn)) > 1e-6) next.push(inn);
    }
    inside = next;
  }
  return outside;
}
export function triangulatePolygon(poly) {
  const p = poly.slice(); if (p.length < 3) return [];
  if (polygonArea(p) < 0) p.reverse();
  const idx = p.map((_, i) => i), tris = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (a, b, c, q) => { const d1 = cross(a, b, q), d2 = cross(b, c, q), d3 = cross(c, a, q); return d1 >= -1e-9 && d2 >= -1e-9 && d3 >= -1e-9; };
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i + idx.length - 1) % idx.length], i1 = idx[i], i2 = idx[(i + 1) % idx.length];
      const a = p[i0], b = p[i1], c = p[i2];
      if (cross(a, b, c) <= 1e-9) continue;
      let ear = true; for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; if (inTri(a, b, c, p[j])) { ear = false; break; } }
      if (!ear) continue; tris.push([a, b, c]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) tris.push([p[idx[0]], p[idx[1]], p[idx[2]]]);
  return tris;
}
function cleanPoly(poly) {
  const out = [];
  for (const p of poly) { const q = out[out.length - 1]; if (!q || Math.abs(q[0] - p[0]) > 1e-7 || Math.abs(q[1] - p[1]) > 1e-7) out.push(p); }
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7) out.pop(); }
  return out;
}
export function subtractOpenings(subject, openingTris, bbox) {
  if (bbox) { const sb = polyBBox(subject); if (sb.x1 <= bbox.x0 || sb.x0 >= bbox.x1 || sb.y1 <= bbox.y0 || sb.y0 >= bbox.y1) return [subject]; }
  let pieces = [subject];
  for (const tri of openingTris) {
    const next = [];
    for (const p of pieces) for (const q of subtractConvex(p, tri)) { const c = cleanPoly(q); if (c.length >= 3 && Math.abs(polygonArea(c)) > 1e-6) next.push(c); }
    pieces = next; if (!pieces.length) break;
  }
  return pieces.filter(p => Math.abs(polygonArea(p)) > 1e-6);
}
function pointInPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

// ---- surface / frame helpers ----------------------------------------------------------------
export function normalizeFace(f, meshDefault) {
  const mesh = f.mesh || meshDefault;
  if (!mesh?.geometry?.attributes?.position) throw new Error('breach-geometry: face needs a mesh with positions');
  const first = Math.max(0, f.first ?? 0);
  const g = mesh.geometry, I = g.index?.array, total = I ? I.length : g.attributes.position.count;
  const count = f.count == null || f.count === 0 ? Math.max(0, Math.floor((total - first) / 3) * 3) : f.count;
  return { ...f, mesh, first, count, offset: f.offset == null ? null : +f.offset, material: f.material ?? (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material), role: f.role || 'wall' };
}
export function measureThickness(faces, fallback = THICK) {
  let lo = 1e9, hi = -1e9, n = 0;
  for (const f of faces || []) if (f?.offset != null && Number.isFinite(f.offset)) { lo = Math.min(lo, f.offset); hi = Math.max(hi, f.offset); n++; }
  if (!n) return fallback;
  const d = hi - lo; return d > .025 && d < 2.5 ? d : fallback;
}
export function normalizeSurface(spec, ctx = null) {
  const a = toXZ(spec.a || [spec.x ?? 0, spec.z ?? 0]);
  let b = spec.b ? toXZ(spec.b) : null;
  let nx = spec.nx, nz = spec.nz;
  if (!b) { const L = spec.length ?? spec.len ?? 1, tx = nx != null && nz != null ? nz : 1, tz = nx != null && nz != null ? -nx : 0; b = [a[0] + tx * L, a[1] + tz * L]; }
  if (nx == null || nz == null) { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; nx = dz / L; nz = -dx / L; }
  const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = L ? (b[0] - a[0]) / L : nz, tz = L ? (b[1] - a[1]) / L : -nx;
  const faces = (spec.faces || []).map(f => normalizeFace(f, spec.mesh));
  const explicit = faces.map(f => f.offset).filter(v => v != null && Number.isFinite(v));
  const thickness = spec.thickness != null ? +spec.thickness : (explicit.length > 1 ? measureThickness(faces) : THICK);
  const y0 = spec.y0 ?? -1.6, y1 = spec.y1 ?? 12;
  const owners = spec.owners == null ? [] : (Array.isArray(spec.owners) ? spec.owners : [spec.owners]);
  return {
    id: canonicalId({ ...spec, a, b }), owners, kind: spec.kind || 'wall', a, b, nx, nz, tx, tz, L, thickness, y0, y1,
    faces, attachments: spec.attachments ? spec.attachments.map(x => ({ ...x })) : [], floor: spec.floor ?? 0,
    building: spec.building ?? owners[0] ?? null, buildingRef: spec.buildingRef ?? (spec.building && Array.isArray(spec.building.p) ? spec.building : null),
    role: spec.role || 'wall', coreMaterial: spec.coreMaterial ?? null, meta: spec.meta || {},
  };
}
function frameOf(rec) {
  if (rec._tx != null) return { ox: rec._ox, oz: rec._oz, tx: rec._tx, tz: rec._tz, len: rec._len };
  if (rec.tx != null && rec.L != null) return { ox: rec.a[0], oz: rec.a[1], tx: rec.tx, tz: rec.tz, len: rec.L };
  const a = rec.a, b = rec.b, dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
  return { ox: a[0], oz: a[1], tx: dx / len, tz: dz / len, len };
}
export function surfaceFrame(S) { if (S && S.isSlab) return { ox: S.x0, oz: S.z0, tx: 1, tz: 0, len: Math.max(S.x1 - S.x0, S.z1 - S.z0), slab: true }; return frameOf(S); }
const isSlabRecord = rec => !!(rec && (rec._isSlab || (rec.polygon && !(rec.a && rec.b))));
export function slabRingsOf(poly) {
  if (!Array.isArray(poly) || !poly.length) return [];
  if (typeof poly[0] === 'number') { const r = []; for (let i = 0; i + 1 < poly.length; i += 2) r.push([poly[i], poly[i + 1]]); return r.length >= 3 ? [r] : []; }
  if (!Array.isArray(poly[0])) return [];
  if (typeof poly[0][0] === 'number') return [poly];
  if (Array.isArray(poly[0][0])) return poly.filter(r => r && r.length >= 3);
  return [];
}
function pointInRing2(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function pointInRings2(x, z, rings) {
  if (!rings?.length || !pointInRing2(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing2(x, z, rings[i])) return false;
  return true;
}
function makeInternal(rec, local, ctx) {
  const faces = rec.faces || local?.faces || [];
  if (isSlabRecord(rec) || local?.isSlab) {
    const rings = slabRingsOf(rec.polygon || rec.p || local?.polygon);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of rings[0] || []) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    if (!Number.isFinite(x0)) { x0 = z0 = 0; x1 = z1 = 1; }
    const y0 = rec.y0 ?? local?.y0 ?? 0, y1 = rec.y1 ?? local?.y1 ?? y0 + .22;
    return {
      id: rec.id ?? local?.id, rec, local, isSlab: true, polygon: rec.polygon || rec.p || local?.polygon, rings,
      x0, z0, x1, z1, y0, y1, thickness: rec.thickness ?? Math.max(.02, y1 - y0), faces,
      role: rec.role ?? local?.role ?? 'slab', owners: rec.owners ?? local?.owners ?? [],
      coreMaterial: local?.coreMaterial ?? rec.coreMaterial ?? null, meta: local?.meta || rec.meta || {}, _ctx: ctx,
    };
  }
  const fr = frameOf(rec);
  return {
    id: rec.id ?? local?.id, rec, local, a: rec.a ?? local?.a, b: rec.b ?? local?.b, nx: rec.nx ?? local?.nx, nz: rec.nz ?? local?.nz,
    tx: fr.tx, tz: fr.tz, L: fr.len, ox: fr.ox, oz: fr.oz, y0: rec.y0 ?? local?.y0 ?? -1.6, y1: rec.y1 ?? local?.y1 ?? 12,
    thickness: rec.thickness ?? local?.thickness ?? THICK, faces, role: rec.role ?? local?.role ?? 'wall',
    owners: rec.owners ?? local?.owners ?? [], coreMaterial: local?.coreMaterial ?? rec.coreMaterial ?? null, meta: local?.meta || rec.meta || {},
    buildingRef: rec.buildingRef ?? local?.buildingRef ?? null, _ctx: ctx,
  };
}
export function worldPoint(mesh, i, out = new THREE.Vector3()) {
  const P = mesh.geometry.attributes.position;
  return out.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
}

// ---- fallback geometry helpers --------------------------------------------------------------
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
function attrNames(g) { return Object.keys(g.attributes).filter(n => n !== 'position'); }
const interpAttr = (attr, i0, i1, i2, w0, w1, w2, k) => attr.getComponent(i0, k) * w0 + attr.getComponent(i1, k) * w1 + attr.getComponent(i2, k) * w2;

export function createGeometry(ctx = {}, storeArg = null) {
  let store = storeArg || ctx?.damageStore || ctx?.breach?.store || ctx?.breachStore || null;
  // A minimal in-memory fallback only when no store is supplied at all (docs/tests); the real game
  // always passes A's damageStore.
  if (!store) {
    const map = new Map(), dm = new Map();
    store = {
      surfaces: map,
      register(s) { const id = s.id ?? canonicalId(s); const rec = { ...s, id }; map.set(id, rec); return rec; },
      unregister() {},
      get(id) { return map.get(id); },
      damage(id) { return dm.get(id) || { openings: [], lost: [], hits: 0, total: 0 }; },
      _setDamage(id, d) { dm.set(id, d); },
    };
  }

  const geometry = {
    ctx, store,
    surfaces: new Map(),               // id -> internal surface wrapper
    meshSurfaces: new Map(),           // mesh -> Set(surfaceId)
    attachments: new Map(),            // id -> normalized attachment
    attBySurface: new Map(),           // surfaceId -> Set(attId) (own + supports)
    attByMesh: new Map(),              // mesh -> Set(attId)
    removed: new Set(),                // attachment ids currently destroyed (published)
    fragments: [],
    derived: new Map(),                // surfaceId -> Set(THREE.Mesh)
    core: new Map(),                   // surfaceId -> THREE.Mesh
    journal: new Map(),                // mesh -> Map(t -> entry)
    slabFaceCache: new WeakMap(),
    ownerEntries: new Map(),           // ownerId (surfaceId / att:id) -> Set(entry)
    vjournal: new Map(),               // mesh -> Map(attId -> { range, original })
    published: new Map(),              // surfaceId -> { openings }
    faceOwnerCache: new WeakMap(),     // face -> { mesh, geom, tris, offset }
    coreMaterial: ctx?.breachMaterials?.core || ctx?.breachCoreMaterial || new THREE.MeshLambertMaterial({ color: 0x9c4830 }),
    _key: 0,
  };

  const hook = (name, ...args) => { try { return typeof store?.[name] === 'function' ? store[name](...args) : null; } catch (e) { console.warn('breach-geometry store.' + name + ':', e?.message || e); return null; } };
  const emitFragments = list => {
    if (!list?.length) return;
    for (const f of list) geometry.fragments.push(f);
    hook('onFragments', list);
    if (Array.isArray(store.fragments)) store.fragments.push(...list);
  };

  // ---- openings / damage ----------------------------------------------------------------------
  function publishedOpenings(id) {
    if (typeof store?.damage === 'function') {
      try { const d = store.damage(id); if (d && Array.isArray(d.openings)) return d.openings; } catch {}
    }
    return geometry.published.get(id)?.openings || [];
  }
  function normalizeOpenings(damage, surf) {
    const list = Array.isArray(damage) ? damage : damage?.openings || [];
    const out = [];
    for (const o of list) {
      if (!o) continue;
      if (o.surfaceId && surf?.id && o.surfaceId !== surf.id) continue;
      const poly = normPolygon(o.polygon || o.points || o); if (poly.length < 3) continue;
      out.push({ id: o.id || ('o' + out.length), polygon: poly, through: o.through !== false });
    }
    return out;
  }

  // ---- shared per-triangle journal -----------------------------------------------------------
  function journalMesh(mesh) {
    let m = geometry.journal.get(mesh); if (!m) geometry.journal.set(mesh, m = new Map());
    return m;
  }
  function captureTri(mesh, t) {
    const g = mesh.geometry, indexed = !!g.index;
    const map = journalMesh(mesh); let e = map.get(t);
    if (e && e.geometry === g) return e;
    const orig = [];
    if (indexed) {
      const I = g.index.array; orig.push(I[t], I[t + 1], I[t + 2]);
    } else {
      const P = g.attributes.position;
      for (let k = 0; k < 9; k++) orig.push(P.array[t * 3 + k]);
    }
    e = { mesh, t, geometry: g, indexed, original: orig, owners: new Set(), collapsed: false };
    map.set(t, e); return e;
  }
  function writeCollapse(entry) {
    if (entry.collapsed) return;
    const g = entry.mesh.geometry, t = entry.t;
    if (entry.indexed) {
      const I = g.index.array, a = entry.original[0];
      I[t] = I[t + 1] = I[t + 2] = a;
      if (g.index.addUpdateRange) g.index.addUpdateRange(t, 3); g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position, o = entry.original;
      P.setXYZ(t + 1, o[0], o[1], o[2]); P.setXYZ(t + 2, o[0], o[1], o[2]); P.needsUpdate = true;
    }
    entry.collapsed = true;
  }
  function writeRestore(entry) {
    if (!entry.collapsed) return;
    const g = entry.mesh.geometry, t = entry.t;
    if (entry.indexed) {
      const I = g.index.array, o = entry.original;
      I[t] = o[0]; I[t + 1] = o[1]; I[t + 2] = o[2];
      if (g.index.addUpdateRange) g.index.addUpdateRange(t, 3); g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position, o = entry.original;
      for (let k = 0; k < 9; k++) P.array[t * 3 + k] = o[k];
      P.needsUpdate = true;
    }
    entry.collapsed = false;
  }
  function attachOwner(mesh, t, owner) {
    const e = captureTri(mesh, t), had = e.owners.has(owner);
    e.owners.add(owner); writeCollapse(e);
    let set = geometry.ownerEntries.get(owner); if (!set) geometry.ownerEntries.set(owner, set = new Set());
    set.add(e);
    return { kind: 'add', mesh, t, owner, had, entry: e };
  }
  function detachOwner(mesh, t, owner) {
    const map = geometry.journal.get(mesh), e = map?.get(t); if (!e || !e.owners.has(owner)) return null;
    e.owners.delete(owner);
    const set = geometry.ownerEntries.get(owner); if (set) { set.delete(e); if (!set.size) geometry.ownerEntries.delete(owner); }
    if (!e.owners.size) writeRestore(e);
    return { kind: 'release', mesh, t, owner, entry: e };
  }
  function releaseOwnerEntries(owner) {
    const set = geometry.ownerEntries.get(owner); if (!set) return;
    for (const e of [...set]) {
      e.owners.delete(owner);
      if (!e.owners.size) writeRestore(e);
    }
    geometry.ownerEntries.delete(owner);
  }
  // Original source triangle (survives any other surface having collapsed it).
  function sourceTri(mesh, t) {
    const g = mesh.geometry, indexed = !!g.index, P = g.attributes.position;
    const e = geometry.journal.get(mesh)?.get(t);
    let idx, lp;
    if (indexed) {
      let a, b, c;
      if (e && e.indexed) [a, b, c] = e.original; else { const I = g.index.array; a = I[t]; b = I[t + 1]; c = I[t + 2]; }
      idx = [a, b, c];
      lp = idx.map(i => [P.getX(i), P.getY(i), P.getZ(i)]);
    } else {
      idx = [t, t + 1, t + 2];
      if (e && !e.indexed) lp = [[e.original[0], e.original[1], e.original[2]], [e.original[3], e.original[4], e.original[5]], [e.original[6], e.original[7], e.original[8]]];
      else lp = idx.map(i => [P.getX(i), P.getY(i), P.getZ(i)]);
    }
    return { idx, lp };
  }
  // vertexRange attachment journal (façade hangings carved as vertex ranges, never index ranges)
  function restoreVertexRange(mesh, attId) {
    const map = geometry.vjournal.get(mesh), e = map?.get(attId); if (!e) return null;
    const P = mesh.geometry.attributes.position, { from, to, data } = e;
    for (let i = from; i < Math.min(to, P.count); i++) { P.setXYZ(i, data[(i - from) * 3], data[(i - from) * 3 + 1], data[(i - from) * 3 + 2]); }
    P.needsUpdate = true; map.delete(attId); if (!map.size) geometry.vjournal.delete(mesh); return e;
  }
  function collapseVertexRange(mesh, attId, from, to) {
    let map = geometry.vjournal.get(mesh); if (!map) geometry.vjournal.set(mesh, map = new Map());
    let e = map.get(attId);
    if (!e) {
      const P = mesh.geometry.attributes.position, data = new Float32Array(Math.max(0, Math.min(to, P.count) - from) * 3);
      for (let i = from; i < Math.min(to, P.count); i++) { data[(i - from) * 3] = P.getX(i); data[(i - from) * 3 + 1] = P.getY(i); data[(i - from) * 3 + 2] = P.getZ(i); }
      e = { mesh, attId, from, to, data }; map.set(attId, e);
    }
    const P = mesh.geometry.attributes.position, x = P.getX(from), y = P.getY(from), z = P.getZ(from);
    for (let i = from + 1; i < Math.min(to, P.count); i++) P.setXYZ(i, x, y, z);
    P.needsUpdate = true;
    return e;
  }

  // ---- face owner triangles (measured; cached per face) --------------------------------------
  function faceOwners(surf, face) {
    const mesh = face.mesh; if (!mesh?.geometry?.attributes?.position) return [];
    if (surf.isSlab) {
      let cache = geometry.slabFaceCache.get(face);
      if (cache && cache.mesh === mesh && cache.geom === mesh.geometry && cache.first === face.first && cache.count === face.count && cache.sid === surf.id) return cache.tris;
      mesh.updateWorldMatrix?.(true, false);
      const mw = mesh.matrixWorld?.elements || [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
      const g = mesh.geometry, I = g.index?.array, P = g.attributes.position;
      const total = I ? I.length : P.count;
      const first = Math.max(0, face.first ?? 0);
      const count = face.count == null || face.count === 0 ? Math.max(0, Math.floor((total - first) / 3) * 3) : face.count;
      const range = Math.min(total, first + count);
      const tris = [];
      const yLo = Math.min(surf.y0, surf.y1) - .25, yHi = Math.max(surf.y0, surf.y1) + .25;
      for (let t = first; t + 2 < range; t += 3) {
        const src = sourceTri(mesh, t), lp = src.lp;
        let yMin = Infinity, yMax = -Infinity, cx = 0, cz = 0, ok = true;
        const pts = [];
        for (let k = 0; k < 3; k++) {
          const p = lp[k];
          const wx = mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], wy = mw[1] * p[0] + mw[5] * p[1] + mw[9] * p[2] + mw[13], wz = mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14];
          if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) { ok = false; break; }
          pts.push([wx, wz]); yMin = Math.min(yMin, wy); yMax = Math.max(yMax, wy); cx += wx / 3; cz += wz / 3;
        }
        if (!ok || yMax < yLo || yMin > yHi) continue;
        if (!pointInRings2(cx, cz, surf.rings)) continue;
        if (Math.abs((pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0])) < 1e-9) continue;
        tris.push(t);
      }
      geometry.slabFaceCache.set(face, { mesh, geom: g, first, count, sid: surf.id, tris });
      return tris;
    }
    let cache = geometry.faceOwnerCache.get(face);
    if (cache && cache.mesh === mesh && cache.geom === mesh.geometry && cache.offset === face.offset && cache.first === face.first && cache.count === face.count) return cache.tris;
    mesh.updateWorldMatrix?.(true, false);
    const mw = mesh.matrixWorld?.elements || [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    const g = mesh.geometry, I = g.index?.array, P = g.attributes.position;
    const range = Math.min(I ? I.length : P.count, face.first + (face.count || 0));
    const tris = [], tol = PLANE_TOL;
    const eps = .03;
    const lim = Math.max(1.0, surf.thickness + .55);
    for (let t = face.first; t + 2 < range; t += 3) {
      const src = sourceTri(mesh, t), [ia, ib, ic] = src.idx, lp = src.lp;
      const W = lp.map(p => [mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], mw[1] * p[0] + mw[5] * p[1] + mw[9] * p[2] + mw[13], mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14]]);
      const o = W.map(p => (p[0] - surf.ox) * surf.nx + (p[2] - surf.oz) * surf.nz);
      const u = W.map(p => (p[0] - surf.ox) * surf.tx + (p[2] - surf.oz) * surf.tz), y = W.map(p => p[1]);
      if (face.offset != null) {
        if (Math.abs(o[0] - o[1]) > tol || Math.abs(o[0] - o[2]) > tol) continue;
        if (Math.abs((o[0] + o[1] + o[2]) / 3 - face.offset) > Math.max(.03, tol * 1.5)) continue;
      } else if (Math.abs(o[0]) > lim || Math.abs(o[1]) > lim || Math.abs(o[2]) > lim) continue;
      const minU = Math.min(...u), maxU = Math.max(...u), minY = Math.min(...y), maxY = Math.max(...y);
      if (maxU < -tol - .05 || minU > surf.L + tol + .05) continue;
      if (maxY < surf.y0 - .05 || minY > surf.y1 + .05) continue;
      tris.push(t);
    }
    geometry.faceOwnerCache.set(face, { mesh, geom: g, offset: face.offset, first: face.first, count: face.count, tris });
    return tris;
  }
  // Expose actual owner triangles for diagnostics/tests.
  geometry.ownerTriangles = (surfaceOrId) => {
    const surf = typeof surfaceOrId === 'string' ? geometry.surfaces.get(surfaceOrId) : wrap(surfaceOrId);
    if (!surf) return [];
    const out = [];
    for (const f of surf.faces) for (const t of faceOwners(surf, f)) out.push({ mesh: f.mesh, t, offset: f.offset });
    return out;
  };

  // ---- wrapping A's records ------------------------------------------------------------------
  function wrap(recOrId, local = null) {
    if (!recOrId) return null;
    const rec = typeof recOrId === 'string' ? (store.get?.(recOrId) || geometry.surfaces.get(recOrId)?.rec) : recOrId;
    if (!rec) return null;
    geometry.surfaces.set(rec.id, makeInternal(rec, local, ctx)); // refresh frame/faces/thickness from A record
    return geometry.surfaces.get(rec.id);
  }
  function getSurf(surfaceOrId, local = null) {
    const id = typeof surfaceOrId === 'string' ? surfaceOrId : surfaceOrId?.id;
    if (typeof surfaceOrId === 'object' && surfaceOrId && surfaceOrId.id != null) return wrap(surfaceOrId, geometry.surfaces.get(id)?.local || local);
    return geometry.surfaces.get(id) || wrap(id, local);
  }
  function indexFaceMesh(mesh, id) {
    if (!mesh) return;
    let set = geometry.meshSurfaces.get(mesh); if (!set) geometry.meshSurfaces.set(mesh, set = new Set());
    set.add(id);
  }
  function indexAttachment(att) {
    const ids = new Set([att.surfaceId, ...(att.supports || []).map(s => s.surfaceId)].filter(Boolean));
    att._surfaces = ids;
    for (const sid of ids) { let set = geometry.attBySurface.get(sid); if (!set) geometry.attBySurface.set(sid, set = new Set()); set.add(att.id); }
    const meshes = new Set([att.mesh, ...(att.faces || []).map(f => f.mesh)].filter(Boolean));
    att._meshes = meshes;
    for (const m of meshes) { let set = geometry.attByMesh.get(m); if (!set) geometry.attByMesh.set(m, set = new Set()); set.add(att.id); }
  }
  function unindexAttachment(att) {
    if (att._surfaces) for (const sid of att._surfaces) { const set = geometry.attBySurface.get(sid); if (set) { set.delete(att.id); if (!set.size) geometry.attBySurface.delete(sid); } }
    if (att._meshes) for (const m of att._meshes) { const set = geometry.attByMesh.get(m); if (set) { set.delete(att.id); if (!set.size) geometry.attByMesh.delete(m); } }
  }

  // ---- attachment supports -------------------------------------------------------------------
  function normalizeSupport(s, defaultSurface) { return { surfaceId: s.surfaceId || defaultSurface, u0: s.u0 ?? s[0], u1: s.u1 ?? s[1], y0: s.y0 ?? s[2], y1: s.y1 ?? s[3], polygon: s.polygon ? normPolygon(s.polygon) : null }; }
  function supportHolds(sup, openingsLookup) {
    const ops = openingsLookup(sup.surfaceId) || [];
    const poly = sup.polygon || rectPoly(sup.u0, sup.u1, sup.y0, sup.y1);
    if (Math.abs(polygonArea(poly)) < 1e-8) return false;
    const tris = []; for (const o of ops) for (const t of triangulatePolygon(normPolygon(o.polygon || o))) tris.push(t);
    if (!tris.length) return true;
    let obb = null;
    for (const t of tris) for (const p of t) { if (!obb) obb = { x0: p[0], y0: p[1], x1: p[0], y1: p[1] }; else { obb.x0 = Math.min(obb.x0, p[0]); obb.x1 = Math.max(obb.x1, p[0]); obb.y0 = Math.min(obb.y0, p[1]); obb.y1 = Math.max(obb.y1, p[1]); } }
    const pieces = subtractOpenings(poly, tris, obb);
    let area = 0; for (const p of pieces) area += Math.abs(polygonArea(p));
    return area > 1e-4;
  }
  function fragmentOf(att, face, owners) {
    const mesh = face.mesh, g = mesh.geometry, P = g.attributes.position, I = g.index?.array;
    const attrs = attrNames(g).map(n => [n, g.attributes[n], g.attributes[n].itemSize]);
    const pos = [], data = {}; for (const [n, , s] of attrs) data[n] = { d: [], s };
    const vr = att?.vertexRange;
    const first = vr ? 0 : face.first, last = vr ? (I ? I.length : P.count) : Math.min((I ? I.length : P.count), first + face.count);
    mesh.updateWorldMatrix?.(true, false);
    const mw = mesh.matrixWorld?.elements || [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
    let cx = 0, cy = 0, cz = 0, n = 0, minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    const add = (i) => {
      const sx = P.getX(i), sy = P.getY(i), sz = P.getZ(i);
      const x = mw[0] * sx + mw[4] * sy + mw[8] * sz + mw[12], y = mw[1] * sx + mw[5] * sy + mw[9] * sz + mw[13], z = mw[2] * sx + mw[6] * sy + mw[10] * sz + mw[14];
      pos.push(x, y, z); cx += x; cy += y; cz += z; n++;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      for (const [name, attr, size] of attrs) for (let k = 0; k < size; k++) data[name].d.push(attr.getComponent(i, k));
    };
    for (let t = first; t + 2 < last; t += 3) {
      const ia = I ? I[t] : t, ib = I ? I[t + 1] : t + 1, ic = I ? I[t + 2] : t + 2; if (ia === ib && ib === ic) continue;
      if (vr) { const inR = i => i >= vr.from && i < vr.to; if (!(inR(ia) || inR(ib) || inR(ic))) continue; }
      add(ia); add(ib); add(ic);
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    for (const [name, , size] of attrs) fg.setAttribute(name, new THREE.Float32BufferAttribute(data[name].d, size));
    fg.computeBoundingSphere();
    return { id: att.id, attachmentId: att.id, kind: att.kind || 'attachment', owners: owners || att.owners || [], surfaceId: att.surfaceId || null, mesh, face: { first: face.first, count: face.count }, material: face.material, geometry: fg, triangles: n / 3, centre: n ? [cx / n, cy / n, cz / n] : null, bounds: { x0: minX, x1: maxX, y0: minY, y1: maxY, z0: minZ, z1: maxZ } };
  }

  // ---- staged rebuild ------------------------------------------------------------------------
  // Builds the full new state of one surface from the original source triangles against the damage
  // openings. Public meshes and scene are untouched until result.commit().
  geometry.rebuild = function rebuild(surfaceOrId, damage) {
    const surf = getSurf(surfaceOrId);
    if (!surf) return null;
    const slab = !!surf.isSlab;
    const openings = normalizeOpenings(damage ?? { openings: publishedOpenings(surf.id) }, surf);
    if (slab) {
      const recHoles = surf.rec?.holes || surf.local?.holes || [];
      for (const h of recHoles) {
        const poly = normPolygon(h); if (poly.length < 3) continue;
        if (openings.some(o => o.polygon === h || (o.polygon.length === poly.length && Math.abs(o.polygon[0][0] - poly[0][0]) < 1e-4 && Math.abs(o.polygon[0][1] - poly[0][1]) < 1e-4))) continue;
        openings.push({ id: 'h' + openings.length, polygon: poly, through: true });
      }
    }
    const openingTris = [], obb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    for (const o of openings) for (const tri of triangulatePolygon(o.polygon)) {
      openingTris.push(tri);
      for (const p of tri) { obb.x0 = Math.min(obb.x0, p[0]); obb.x1 = Math.max(obb.x1, p[0]); obb.y0 = Math.min(obb.y0, p[1]); obb.y1 = Math.max(obb.y1, p[1]); }
    }
    const desiredHidden = new Set(); // keys `${meshId}:${t}` via per-mesh map
    const hiddenByMesh = new Map();  // mesh -> Set(t)
    const markHidden = (mesh, t) => { let s = hiddenByMesh.get(mesh); if (!s) hiddenByMesh.set(mesh, s = new Set()); s.add(t); };
    const groups = new Map();        // derived groups keyed mesh|material|role
    let clipped = 0;
    const meshId = m => { let id = m.userData?.__geomId; if (!id) id = m.userData.__geomId = ++geometry._key; return id; };

    if (openingTris.length) {
      for (const face of surf.faces) {
        if (!face.mesh) continue;
        const mesh = face.mesh, mw = mesh.matrixWorld?.elements || [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
        mesh.updateWorldMatrix?.(true, false);
        const g = mesh.geometry;
        const attrs = attrNames(g).map(n => [n, g.attributes[n], g.attributes[n].itemSize]);
        const owners = faceOwners(surf, face);
        for (const t of owners) {
          const src = sourceTri(mesh, t), ia = src.idx[0], ib = src.idx[1], ic = src.idx[2], lp = src.lp;
          const W = lp.map(p => [mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], mw[1] * p[0] + mw[5] * p[1] + mw[9] * p[2] + mw[13], mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14]]);
          const c = slab ? W.map(p => [p[0], p[2]]) : W.map(p => [(p[0] - surf.ox) * surf.tx + (p[2] - surf.oz) * surf.tz, p[1]]);
          const minU = Math.min(c[0][0], c[1][0], c[2][0]), maxU = Math.max(c[0][0], c[1][0], c[2][0]);
          const minY = Math.min(c[0][1], c[1][1], c[2][1]), maxY = Math.max(c[0][1], c[1][1], c[2][1]);
          if (maxU <= obb.x0 || minU >= obb.x1 || maxY <= obb.y0 || minY >= obb.y1) continue;
          const tri = [[c[0][0], c[0][1]], [c[1][0], c[1][1]], [c[2][0], c[2][1]]];
          const area0 = Math.abs(polygonArea(tri));
          if (area0 < 1e-9) {
            const mid = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3];
            let inside = false;
            for (const o of openings) if (pointInPoly(mid, o.polygon) || pointInPoly(tri[0], o.polygon) || pointInPoly(tri[1], o.polygon) || pointInPoly(tri[2], o.polygon)) { inside = true; break; }
            if (inside) { markHidden(mesh, t); clipped++; }
            continue;
          }
          const pieces = subtractOpenings(tri, openingTris, obb);
          let remain = 0; for (const p of pieces) remain += Math.abs(polygonArea(p));
          if (remain >= area0 - 1e-6) continue;
          markHidden(mesh, t); clipped++;
          if (remain < 1e-6) continue;
          const den = (tri[1][1] - tri[2][1]) * (tri[0][0] - tri[2][0]) + (tri[2][0] - tri[1][0]) * (tri[0][1] - tri[2][1]);
          if (Math.abs(den) < 1e-9) continue;
          const key = `${meshId(mesh)}|${face.material?.uuid || face.material?.id || 'm'}|${face.role}`;
          let grp = groups.get(key);
          if (!grp) groups.set(key, grp = { key, mesh, material: face.material, role: face.role, pos: [], attrs: {} });
          for (const [name, , size] of attrs) if (!grp.attrs[name]) grp.attrs[name] = { data: [], itemSize: size };
          const bary = (uu, yy) => {
            let w0 = ((tri[1][1] - tri[2][1]) * (uu - tri[2][0]) + (tri[2][0] - tri[1][0]) * (yy - tri[2][1])) / den;
            let w1 = ((tri[2][1] - tri[0][1]) * (uu - tri[2][0]) + (tri[0][0] - tri[2][0]) * (yy - tri[2][1])) / den;
            let w2 = 1 - w0 - w1;
            if (w0 < 0 && w0 > -1e-5) w0 = 0; if (w1 < 0 && w1 > -1e-5) w1 = 0; if (w2 < 0 && w2 > -1e-5) w2 = 0;
            const s = w0 + w1 + w2 || 1; return [w0 / s, w1 / s, w2 / s];
          };
          const emit = (uu, yy) => {
            const [w0, w1, w2] = bary(uu, yy);
            grp.pos.push(lp[0][0] * w0 + lp[1][0] * w1 + lp[2][0] * w2, lp[0][1] * w0 + lp[1][1] * w1 + lp[2][1] * w2, lp[0][2] * w0 + lp[1][2] * w1 + lp[2][2] * w2);
            for (const [name, attr, size] of attrs) { const dst = grp.attrs[name].data; for (let k = 0; k < size; k++) dst.push(interpAttr(attr, ia, ib, ic, w0, w1, w2, k)); }
          };
          for (const poly of pieces) {
            const p0 = poly[0];
            for (let k = 1; k + 1 < poly.length; k++) {
              const pb = poly[k], pc = poly[k + 1];
              const ar = (pb[0] - p0[0]) * (pc[1] - p0[1]) - (pb[1] - p0[1]) * (pc[0] - p0[0]);
              if (Math.abs(ar) < 1e-8) continue;
              emit(p0[0], p0[1]); emit(pb[0], pb[1]); emit(pc[0], pc[1]);
            }
          }
        }
      }
    }

    // staged derived meshes
    const stagedMeshes = [], stagedGeoms = [];
    for (const grp of groups.values()) {
      if (!grp.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(grp.pos, 3));
      for (const [name, a] of Object.entries(grp.attrs)) g.setAttribute(name, new THREE.Float32BufferAttribute(a.data, a.itemSize));
      if (!g.attributes.normal && g.attributes.aInfo) g.computeVertexNormals();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, grp.material || grp.mesh.material);
      m.matrixAutoUpdate = false; m.matrix.copy(grp.mesh.matrix); m.matrixWorld.copy(grp.mesh.matrixWorld);
      m.castShadow = grp.mesh.castShadow; m.receiveShadow = grp.mesh.receiveShadow;
      m.name = 'breach-derived'; m.userData.breachDerived = true; m.userData.surfaceId = surf.id;
      m.userData.srcMesh = grp.mesh; m.userData.role = grp.role;
      m.userData._parent = grp.mesh.parent || null;
      stagedMeshes.push(m); stagedGeoms.push(g);
    }
    // staged exposed core (default brick material if nobody supplied one)
    let stagedCore = null, stagedCoreGeom = null;
    if (openingTris.length && openings.some(o => o.through)) {
      const coreMat = surf.coreMaterial || geometry.coreMaterial;
      geometry.coreMaterial ||= coreMat;
      const pos = [];
      if (slab) {
        for (const o of openings) {
          if (!o.through) continue; const poly = o.polygon;
          for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length];
            const y0 = Math.min(surf.y0, surf.y1), y1 = Math.max(surf.y0, surf.y1);
            const p0 = [a[0], y0, a[1]], p1 = [b[0], y0, b[1]], p2 = [b[0], y1, b[1]], p3 = [a[0], y1, a[1]];
            pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
            pos.push(...p0, ...p2, ...p1, ...p0, ...p3, ...p2);
          }
        }
      } else {
        const at = (uu, yy, w) => [surf.ox + surf.tx * uu - surf.nx * w, yy, surf.oz + surf.tz * uu - surf.nz * w];
        const w0 = -Math.max(.02, surf.thickness * .05), w1 = surf.thickness;
        for (const o of openings) {
          if (!o.through) continue; const poly = o.polygon;
          for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length];
            const p0 = at(a[0], a[1], w0), p1 = at(b[0], b[1], w0), p2 = at(b[0], b[1], w1), p3 = at(a[0], a[1], w1);
            pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
          }
        }
      }
      if (pos.length) {
        stagedCoreGeom = new THREE.BufferGeometry();
        stagedCoreGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        stagedCoreGeom.computeVertexNormals(); stagedCoreGeom.computeBoundingSphere();
        stagedCore = new THREE.Mesh(stagedCoreGeom, coreMat);
        stagedCore.matrixAutoUpdate = false; stagedCore.name = 'breach-core'; stagedCore.userData.breachCore = true; stagedCore.userData.surfaceId = surf.id; stagedCore.receiveShadow = true;
      }
    }

    // staged attachments touching this surface (indexed by surface, no full scan)
    const attIds = new Set(geometry.attBySurface.get(surf.id) || []);
    const attPlan = []; // { att, remove, fragment? }
    const publishedOverride = id => id === surf.id ? openings : publishedOpenings(id);
    if (!slab) for (const attId of attIds) {
      const att = geometry.attachments.get(attId); if (!att) continue;
      if (geometry.removed.has(att.id)) { attPlan.push({ att, remove: true, already: true }); continue; }
      let holds = false;
      for (const sup of att.supports || []) if (supportHolds(sup, publishedOverride)) { holds = true; break; }
      if (holds) { attPlan.push({ att, remove: false }); continue; }
      const faces = att.faces?.length ? att.faces : (att.face ? [att.face] : []);
      let frag = null;
      if (att.vertexRange && att.mesh) { const f = normalizeFace({ mesh: att.mesh, first: 0, count: 0 }, att.mesh); frag = fragmentOf(att, f, att.owners); }
      else if (faces.length) { const f = normalizeFace(faces[0], att.mesh); frag = fragmentOf(att, f, att.owners); }
      attPlan.push({ att, remove: true, already: false, frag });
    }

    let committed = false, discarded = false;
    const result = {
      id: surf.id, surfaceId: surf.id, openings, clipped, meshes: [], core: null, fragments: [], removed: 0,
      commit() {
        if (committed) return result; if (discarded) throw new Error('breach-geometry: commit after discard');
        const triOps = [], vOps = [], added = [], oldDerived = [...(geometry.derived.get(surf.id) || [])], oldCore = geometry.core.get(surf.id) || null;
        let emitted = [];
        try {
          // 1. journal changes for the surface's actual owner triangles (per triangle, shared owners)
          const desired = new Set();
          for (const [mesh, set] of hiddenByMesh) for (const t of set) desired.add(`${meshId(mesh)}:${t}`);
          for (const [mesh, set] of hiddenByMesh) for (const t of set) {
            const op = attachOwner(mesh, t, surf.id); if (!op.had) triOps.push(op);
          }
          // release only triangles actually owned by this surface (indexed by owner, no journal scan)
          const owned = geometry.ownerEntries.get(surf.id);
          if (owned) for (const e of [...owned]) {
            if (desired.has(`${meshId(e.mesh)}:${e.t}`)) continue;
            const op = detachOwner(e.mesh, e.t, surf.id); if (op) triOps.push(op);
          }
          // 2. attachments
          for (const p of attPlan) {
            const { att } = p;
            if (p.remove && p.already) continue;
            if (p.remove) {
              if (att.vertexRange && att.mesh) { collapseVertexRange(att.mesh, att.id, att.vertexRange.from, att.vertexRange.to); vOps.push({ mesh: att.mesh, attId: att.id }); }
              const faces = att.faces?.length ? att.faces : (att.face ? [att.face] : []);
              for (const f0 of faces) {
                const f = normalizeFace(f0, att.mesh), mesh = f.mesh, g = mesh.geometry, I = g.index?.array, end = Math.min(I ? I.length : g.attributes.position.count, f.first + f.count);
                for (let t = f.first; t + 2 < end; t += 3) { const op = attachOwner(mesh, t, 'att:' + att.id); if (!op.had) triOps.push(op); }
              }
              geometry.removed.add(att.id);
              if (p.frag) { emitted.push(p.frag); result.fragments.push(p.frag); }
            } else if (geometry.removed.has(att.id)) {
              geometry.removed.delete(att.id);
            }
          }
          // 3. swap derived/core meshes atomically (attach new first, then remove old)
          for (const m of stagedMeshes) {
            const parent = m.userData._parent || ctx?.scene || null;
            if (parent) parent.add(m);
            geometry.derived.has(surf.id) || geometry.derived.set(surf.id, new Set());
            geometry.derived.get(surf.id).add(m); added.push(m);
          }
          if (stagedCore) { if (ctx?.scene) ctx.scene.add(stagedCore); geometry.core.set(surf.id, stagedCore); }
          else geometry.core.delete(surf.id);
          for (const m of oldDerived) { m.parent?.remove(m); m.geometry?.dispose(); geometry.derived.get(surf.id)?.delete(m); }
          if (oldCore) { oldCore.parent?.remove(oldCore); oldCore.geometry?.dispose(); }
          // 4. publish openings/fragments
          geometry.published.set(surf.id, { openings });
          committed = true; result.meshes = stagedMeshes; result.core = stagedCore; result.removed = attPlan.filter(p => p.remove && !p.already).length;
          if (emitted.length) emitFragments(emitted);
          return result;
        } catch (err) {
          // full rollback: remove newly attached, restore journal and vertex ranges, reattach old meshes
          for (const m of added) { m.parent?.remove(m); m.geometry?.dispose(); geometry.derived.get(surf.id)?.delete(m); }
          if (stagedCore) { stagedCore.parent?.remove(stagedCore); stagedCoreGeom?.dispose(); if (geometry.core.get(surf.id) === stagedCore) geometry.core.delete(surf.id); }
          for (const op of triOps.reverse()) {
            if (op.kind === 'add' && !op.had) detachOwner(op.mesh, op.t, op.owner);
            else if (op.kind === 'release') attachOwner(op.mesh, op.t, op.owner);
          }
          for (const op of vOps) restoreVertexRange(op.mesh, op.attId);
          for (const p of attPlan) if (p.remove && !p.already) geometry.removed.delete(p.att.id);
          for (const m of oldDerived) { const parent = m.userData._parent || ctx?.scene || null; if (parent) parent.add(m); geometry.derived.has(surf.id) || geometry.derived.set(surf.id, new Set()); geometry.derived.get(surf.id).add(m); }
          if (oldCore) { if (ctx?.scene) ctx.scene.add(oldCore); geometry.core.set(surf.id, oldCore); }
          throw err;
        }
      },
      apply() { return this.commit(); },
      discard() {
        if (committed || discarded) return result; discarded = true;
        for (const g of stagedGeoms) g.dispose();
        if (stagedCoreGeom) stagedCoreGeom.dispose();
        for (const m of stagedMeshes) m.parent?.remove(m);
        if (stagedCore) stagedCore.parent?.remove(stagedCore);
        return result;
      },
      dispose() { return this.discard(); },
    };
    return result;
  };

  // Apply current published store damage immediately to a surface (registration/reload/restore helper).
  function applyNow(surf, openings) {
    const res = geometry.rebuild(surf, { openings });
    if (!res) return null;
    res.commit();
    return res;
  }

  // ---- registration --------------------------------------------------------------------------
  geometry.registerSurface = function registerSurface(spec) {
    const local = normalizeSurface(spec, ctx);
    let rec = local;
    if (typeof store?.register === 'function') { const r = store.register(local); if (r) rec = r; }
    const surf = makeInternal(rec, geometry.surfaces.get(rec.id)?.local || local, ctx);
    geometry.surfaces.set(surf.id, surf);
    for (const f of surf.faces) indexFaceMesh(f.mesh, surf.id);
    for (const att of local.attachments || []) if (!geometry.attachments.has(att.id)) geometry.registerAttachment({ ...att, surfaceId: att.surfaceId || surf.id, owners: att.owners || surf.owners }, true);
    // a new cell/mesh registered on an already damaged record receives the published revision
    const ops = publishedOpenings(surf.id);
    if (ops.length && surf.faces.some(f => f.mesh)) applyNow(surf, ops);
    return rec;
  };
  // Register a horizontal face (floor/ceiling mesh generated from a C space) on an existing slab record.
  // The record is shared by the store and by spaces; new faces receive the already published holes immediately.
  geometry.registerSlabFace = function registerSlabFace(slabOrId, face) {
    if (!face || !face.mesh) return null;
    const base = typeof slabOrId === 'string' ? (store.get?.(slabOrId) || geometry.surfaces.get(slabOrId)?.rec) : slabOrId;
    if (!base) return null;
    const faceNorm = normalizeFace(face, face.mesh);
    const existingFaces = (base.faces || []).filter(f => f && f.mesh !== faceNorm.mesh);
    const spec = { ...base, id: base.id, polygon: base.polygon, y0: base.y0, y1: base.y1, owners: base.owners, holes: base.holes, role: base.role, buildingRef: base.buildingRef,
      faces: [...existingFaces, { mesh: faceNorm.mesh, first: faceNorm.first, count: faceNorm.count, offset: faceNorm.offset ?? 0, material: faceNorm.material, role: faceNorm.role || 'slab' }] };
    let rec = base;
    if (typeof store?.register === 'function') { const r = store.register(spec); if (r) rec = r; }
    const surf = wrap(rec);
    if (!surf) return null;
    indexFaceMesh(faceNorm.mesh, surf.id);
    const ops = publishedOpenings(surf.id);
    if (ops.length) applyNow(surf, ops);
    return rec;
  };
  geometry.registerAttachment = function registerAttachment(spec, after) {
    if (!spec) return null;
    const att = { ...spec, id: spec.id || ('a' + (++geometry._key)), supports: (spec.supports || spec.support || []).map(s => normalizeSupport(s, spec.surfaceId)), faces: spec.faces ? spec.faces.map(f => ({ ...f })) : undefined };
    // refresh indices if replacing an existing attachment id
    const old = geometry.attachments.get(att.id);
    if (old) unindexAttachment(old);
    geometry.attachments.set(att.id, att); indexAttachment(att);
    if (geometry.removed.has(att.id)) {
      // destroyed in the published revision: the reloaded cell must not bring it back
      const faces = att.faces?.length ? att.faces : [];
      if (att.vertexRange && att.mesh) collapseVertexRange(att.mesh, att.id, att.vertexRange.from, att.vertexRange.to);
      for (const f0 of faces) {
        const f = normalizeFace(f0, att.mesh), mesh = f.mesh, g = mesh.geometry, I = g.index?.array, end = Math.min(I ? I.length : g.attributes.position.count, f.first + f.count);
        for (let t = f.first; t + 2 < end; t += 3) attachOwner(mesh, t, 'att:' + att.id);
      }
    } else if (!after) {
      const surf = geometry.surfaces.get(att.surfaceId);
      if (surf && publishedOpenings(att.surfaceId).length) {
        const res = geometry.rebuild(surf, { openings: publishedOpenings(att.surfaceId) });
        res.commit();
      }
    }
    return att;
  };
  geometry.registerAttachments = specs => (specs || []).map(s => geometry.registerAttachment(s));

  // ---- restore (mend / rollback) -------------------------------------------------------------
  function releaseSurfaceOwners(surf) {
    const id = surf.id;
    releaseOwnerEntries(id);
    // attachments supported by this surface: restore their collapse, they will be re-evaluated below
    const attIds = geometry.attBySurface.get(id);
    if (attIds) for (const attId of attIds) {
      const att = geometry.attachments.get(attId); if (!att) continue;
      if (att.vertexRange && att.mesh) restoreVertexRange(att.mesh, att.id);
      releaseOwnerEntries('att:' + att.id);
      geometry.removed.delete(att.id);
    }
  }
  geometry.restore = function restore(surfaceOrId) {
    const rec = typeof surfaceOrId === 'string' ? store.get?.(surfaceOrId) : surfaceOrId;
    const surf = getSurf(rec || geometry.surfaces.get(typeof surfaceOrId === 'string' ? surfaceOrId : surfaceOrId?.id));
    if (!surf) return;
    releaseSurfaceOwners(surf);
    geometry.published.set(surf.id, { openings: [] });
    for (const m of geometry.derived.get(surf.id) || []) { m.parent?.remove(m); m.geometry?.dispose(); }
    geometry.derived.delete(surf.id);
    const core = geometry.core.get(surf.id); if (core) { core.parent?.remove(core); core.geometry?.dispose(); geometry.core.delete(surf.id); }
    // rollback/restore target: current published A damage (empty after store.restore, previous revision on rollback)
    const ops = publishedOpenings(surf.id);
    if (ops.length) applyNow(surf, ops);
  };

  geometry.applyRevision = function applyRevision(target) {
    if (target?.isObject3D) {
      const ids = new Set();
      target.traverse(o => { if (!o.isMesh) return; const set = geometry.meshSurfaces.get(o); if (set) for (const id of set) ids.add(id); });
      for (const id of ids) {
        const surf = geometry.surfaces.get(id) || wrap(id);
        if (!surf) continue;
        const ops = publishedOpenings(id);
        if (ops.length) applyNow(surf, ops);
      }
      return ids.size;
    }
    const surf = getSurf(typeof target === 'string' ? target : target);
    if (!surf) return null;
    const ops = publishedOpenings(surf.id);
    return ops.length ? applyNow(surf, ops) : null;
  };
  geometry.applyForGroup = geometry.applyRevision;

  geometry.unregisterMesh = function unregisterMesh(mesh, noStore) {
    if (!mesh) return;
    if (!noStore) hook('unregister', mesh);
    const ids = geometry.meshSurfaces.get(mesh);
    if (ids) {
      for (const id of ids) {
        const surf = geometry.surfaces.get(id);
        if (surf) {
          surf.faces = (surf.faces || []).filter(f => f.mesh && f.mesh !== mesh);
          if (!surf.faces.length) geometry.surfaces.delete(id);
          // remove derived/core belonging to this mesh / empty surface
          const set = geometry.derived.get(id);
          if (set) for (const m of [...set]) { if (m.userData.srcMesh === mesh || !geometry.surfaces.has(id)) { m.parent?.remove(m); m.geometry?.dispose(); set.delete(m); } }
          if (set && !set.size) geometry.derived.delete(id);
          if (!geometry.surfaces.has(id)) { const c = geometry.core.get(id); if (c) { c.parent?.remove(c); c.geometry?.dispose(); geometry.core.delete(id); } }
        }
      }
      geometry.meshSurfaces.delete(mesh);
    }
    const atts = geometry.attByMesh.get(mesh);
    if (atts) {
      for (const attId of [...atts]) {
        const att = geometry.attachments.get(attId); if (!att) continue;
        // preserve destroyed state in geometry.removed; drop live attachment referencing a disposed mesh
        unindexAttachment(att);
        geometry.attachments.delete(attId);
      }
      geometry.attByMesh.delete(mesh);
    }
    const jm = geometry.journal.get(mesh);
    if (jm) { for (const e of jm.values()) for (const owner of e.owners) { const set = geometry.ownerEntries.get(owner); if (set) { set.delete(e); if (!set.size) geometry.ownerEntries.delete(owner); } } geometry.journal.delete(mesh); }
    const vm = geometry.vjournal.get(mesh);
    if (vm) for (const attId of vm.keys()) geometry.removed.delete(attId);
    geometry.vjournal.delete(mesh);
    geometry.faceOwnerCache = new WeakMap();
  };

  geometry.dispose = function dispose(mesh) {
    if (!mesh) return;
    if (mesh.userData?.breachDerived || mesh.userData?.breachCore) {
      mesh.parent?.remove(mesh); mesh.geometry?.dispose();
      for (const [id, set] of geometry.derived) { if (set.delete(mesh)) { if (!set.size) geometry.derived.delete(id); } }
      for (const [id, m] of geometry.core) if (m === mesh) geometry.core.delete(id);
      return;
    }
    geometry.unregisterMesh(mesh, true);
  };

  geometry.openingAt = function openingAt(mesh, x, y, z) {
    const ids = mesh ? geometry.meshSurfaces.get(mesh) : null;
    const list = ids || [];
    for (const id of list) {
      const surf = geometry.surfaces.get(id) || wrap(id); if (!surf) continue;
      const ops = publishedOpenings(id); if (!ops.length) continue;
      const u = (x - surf.ox) * surf.tx + (z - surf.oz) * surf.tz;
      const off = (x - surf.ox) * surf.nx + (z - surf.oz) * surf.nz;
      const band = Math.max(surf.thickness, .6) + .5;
      if (off < -band || off > band) continue;
      for (const o of ops) if (pointInPoly([u, y], normPolygon(o.polygon || o))) return o;
    }
    return null;
  };
  geometry.openings = function openings(surfaceId) {
    if (surfaceId) return publishedOpenings(surfaceId).map(o => ({ ...o, polygon: normPolygon(o.polygon || o) }));
    const out = []; for (const S of (store.all?.() || store.surfaces?.values() || [])) { const id = typeof S === 'string' ? S : S.id; for (const o of publishedOpenings(id)) out.push(o); }
    return out;
  };
  geometry.takeFragments = () => { const f = geometry.fragments; geometry.fragments = []; return f; };

  if (ctx) {
    ctx.breachGeometry = geometry;
    if (!ctx.breach || !ctx.breach.store) { ctx.breach ||= {}; ctx.breach.store ||= store; }
    ctx.breachGeometry = geometry;
  }
  setActiveGeometry(geometry);
  return geometry;
}

// ---- active geometry discovery (panes/openings) ---------------------------------------------
let activeGeometry = null;
export function setActiveGeometry(g) { activeGeometry = g; return g; }
export function getActiveGeometry(ctx) {
  const s = ctx?.breach?.store;
  return ctx?.breachGeometry || (s && s.geometry) || ctx?.damageStore?.geometry || activeGeometry || null;
}

// ---- helpers for layers registering their meshes --------------------------------------------
export function buildingOwner(rec) {
  if (rec && Array.isArray(rec.p)) return buildingId(rec);
  const ring = rec?.p?.[0] || [];
  let x = 0, z = 0, area = 0;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; x += a[0]; z += a[1]; area += a[0] * b[1] - b[0] * a[1]; }
  const n = ring.length || 1;
  return `b:${qcm(x / n)},${qcm(z / n)},${qcm(Math.abs(area) / 2)}`;
}
// Footprint edge descriptor (ring direction kept; measurement in surfacesFromRecords uses A's
// canonical sorted line orientation to match store offsets).
export function edgeSpec(rec, ri, i, opts = {}) {
  const ring = rec?.p?.[ri]; if (!ring?.length) return null;
  const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  if (L < .05) return null;
  let area = 0; for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; }
  const ccw = area > 0;
  const nx = (ccw ? 1 : -1) * dz / L, nz = (ccw ? -1 : 1) * dx / L;
  return {
    a, b, nx, nz, owners: [opts.ownerOf ? opts.ownerOf(rec) : buildingOwner(rec)], kind: opts.kind || rec.k || 'wall',
    floor: rec.floor ?? opts.floor ?? 0, role: opts.role || 'wall', y0: rec.y0 ?? opts.y0 ?? -1.6, y1: rec.y1 ?? rec.h ?? opts.y1 ?? 12, L,
  };
}
// A's canonical line orientation (sorted endpoints, normal = (tz, -tx)).
function canonicalFrame(a, b) {
  let A = [a[0], a[1]], B = [b[0], b[1]];
  if (A[0] > B[0] || (A[0] === B[0] && A[1] > B[1])) [A, B] = [B, A];
  const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz) || 1;
  const tx = dx / len, tz = dz / len;
  return { a: A, b: B, tx, tz, nx: tz, nz: -tx, len };
}
// Measure the real plane offset groups of a mesh for one wall edge, in A's canonical frame.
// Returns [{ mesh, first, count, offset, material, role, tris }].
function measureFaceGroups(mesh, frame, opts, y0, y1) {
  const g = mesh?.geometry; if (!g?.attributes?.position) return [];
  mesh.updateWorldMatrix?.(true, false);
  const mw = mesh.matrixWorld?.elements || [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  const P = g.attributes.position, I = g.index?.array;
  const total = I ? I.length : P.count;
  const first = Math.max(0, opts.first ?? 0), end = Math.min(total, opts.first != null ? first + (opts.count ?? total - first) : total);
  const groups = new Map();
  const planeTol = .025, lim = Math.max(1.1, opts.maxOffset ?? 1.25);
  const v = i => [mw[0] * P.getX(i) + mw[4] * P.getY(i) + mw[8] * P.getZ(i) + mw[12], mw[1] * P.getX(i) + mw[5] * P.getY(i) + mw[9] * P.getZ(i) + mw[13], mw[2] * P.getX(i) + mw[6] * P.getY(i) + mw[10] * P.getZ(i) + mw[14]];
  for (let t = first; t + 2 < end; t += 3) {
    const ia = I ? I[t] : t, ib = I ? I[t + 1] : t + 1, ic = I ? I[t + 2] : t + 2;
    const wa = v(ia), wb = v(ib), wc = v(ic);
    const oa = (wa[0] - frame.a[0]) * frame.nx + (wa[2] - frame.a[1]) * frame.nz;
    const ob = (wb[0] - frame.a[0]) * frame.nx + (wb[2] - frame.a[1]) * frame.nz;
    const oc = (wc[0] - frame.a[0]) * frame.nx + (wc[2] - frame.a[1]) * frame.nz;
    // vertical planes parallel to the wall
    if (Math.abs(oa - ob) > planeTol || Math.abs(oa - oc) > planeTol) continue;
    const off = (oa + ob + oc) / 3; if (Math.abs(off) > lim) continue;
    const ua = (wa[0] - frame.a[0]) * frame.tx + (wa[2] - frame.a[1]) * frame.tz;
    const ub = (wb[0] - frame.a[0]) * frame.tx + (wb[2] - frame.a[1]) * frame.tz;
    const uc = (wc[0] - frame.a[0]) * frame.tx + (wc[2] - frame.a[1]) * frame.tz;
    const ya = wa[1], yb = wb[1], yc = wc[1];
    const minU = Math.min(ua, ub, uc), maxU = Math.max(ua, ub, uc), minY = Math.min(ya, yb, yc), maxY = Math.max(ya, yb, yc);
    if (maxU < -planeTol - .05 || minU > frame.len + planeTol + .05) continue;
    if (maxY < y0 - .05 || minY > y1 + .05) continue;
    const key = Math.round(off * 100) / 100;
    let grp = groups.get(key);
    if (!grp) groups.set(key, grp = { offset: key, first: t, end: t + 3, tris: 0, minT: t, maxT: t + 3 });
    grp.first = Math.min(grp.first, t); grp.end = Math.max(grp.end, t + 3); grp.minT = grp.first; grp.maxT = grp.end; grp.tris++;
  }
  const role = opts.faceRole || opts.role || 'wall';
  return [...groups.values()].map(g => ({ mesh, first: g.minT, count: g.maxT - g.minT, offset: g.offset, material: mesh.material, role, tris: g.tris }));
}
// Registers the wall faces of custom meshes/models from their footprint records. Measures the real
// plane offsets in A's canonical frame before store.register, preserves them on the faces and skips
// meshes/edges with no matching wall triangles (per record, never all street meshes blindly).
export function surfacesFromRecords(geometry, records, meshes, opts = {}) {
  if (!geometry || !records || !meshes?.length) return [];
  const out = [];
  for (let bi = 0; bi < records.length; bi++) {
    const rec = records[bi]; if (!rec?.p) continue;
    const rings = rec.p || [], H = rec.h || 8;
    const ownerFn = opts.ownerOf ? (r => opts.ownerOf(r, bi)) : null;
    for (let ri = 0; ri < rings.length; ri++) {
      const ring = rings[ri]; if (!ring?.length) continue;
      for (let i = 0; i < ring.length; i++) {
        const ed = edgeSpec(rec, ri, i, { ...opts, ownerOf: ownerFn }); if (!ed || ed.L < .4) continue;
        const frame = canonicalFrame(ed.a, ed.b);
        const y0 = rec.y0 ?? opts.y0 ?? ed.y0 ?? -1.6, y1 = rec.y1 ?? rec.h ?? opts.y1 ?? 12;
        const faces = [];
        for (const m of meshes) {
          if (!m?.geometry?.attributes?.position) continue;
          if (opts.skipMesh?.(m, rec, bi)) continue;
          const groups = measureFaceGroups(m, frame, opts, y0, y1);
          for (const g of groups) faces.push(g);
        }
        if (!faces.length) continue;
        const surf = geometry.registerSurface({
          a: frame.a, b: frame.b, owners: ed.owners, building: ed.owners?.[0] ?? null, buildingRef: rec,
          kind: ed.kind, floor: ed.floor, role: opts.role || ed.role || 'wall',
          y0, y1, faces: faces.map(f => ({ mesh: f.mesh, first: f.first, count: f.count, offset: f.offset, material: f.material, role: f.role })),
          coreMaterial: opts.coreMaterial,
        });
        out.push(surf);
        opts.onSurface?.(rec, ri, i, surf, ed);
      }
    }
  }
  return out;
}
export function surfaceFromFace(spec) { return normalizeSurface(spec); }
