// Geometry side of the unified destruction model. Every visible wall face is described by a Surface
// (id, owners, kind, a, b, nx, nz, thickness, y0, y1, faces, attachments) and registered with the
// damage store (lib/breach-store.js). Opening polygons are kept in surface-local (u, y) coordinates
// and projected on every face that belongs to the surface; triangles are clipped against their union
// with polygonal clipping and the remnants are re-triangulated with all attributes interpolated.
//
// This module never owns the damage state: createGeometry(ctx, store) receives the store by
// injection and only produces derived geometry / restores originals when asked (in the integrated
// game store.commit calls geometry.rebuild). Everything works in the common game coordinate system
// (world x/z, flat metres above the local ground) after applying the mesh's world matrix, and keeps
// aGround / aAnchor attributes intact for the terrain shader.
import * as THREE from 'three';

export const THICK = .42;
const EPS = 1e-5, PLANE_TOL = .025;
const qcm = v => Math.round(v * 100);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---- canonical ids -------------------------------------------------------------------------
// Stable id from the canonical footprint (endpoints quantised to the centimetre, direction
// independent), floor and role. Never from a Three.js uuid.
export function canonicalId(spec = {}) {
  if (spec.id) return String(spec.id);
  let a = spec.a || [spec.x ?? 0, spec.z ?? 0];
  let b = spec.b;
  if (!b) {
    const nx = spec.nx ?? 0, nz = spec.nz ?? 1, L = spec.length ?? spec.len ?? 1;
    b = [a[0] + (nz || 1) * L, a[1] - (nx || 0) * L];
  }
  const k1 = `${qcm(a[0])},${qcm(a[1])}`, k2 = `${qcm(b[0])},${qcm(b[1])}`;
  const [s0, s1] = k1 <= k2 ? [k1, k2] : [k2, k1];
  const floor = spec.floor ?? Math.round((spec.y0 ?? 0) * 100) / 350;
  const role = spec.role || 'facade';
  return `${spec.kind || 'wall'}:${s0}:${s1}:f${floor}:${role}`;
}

// ---- polygons in (u, y) --------------------------------------------------------------------
export function normPolygon(poly) {
  if (!poly) return [];
  const out = [];
  if (Array.isArray(poly) && poly.length && (Array.isArray(poly[0]) || typeof poly[0] === 'object')) {
    for (const p of poly) out.push([+p[0] ?? +p.u, +p[1] ?? +p.y]);
  } else {
    for (let i = 0; i + 1 < poly.length; i += 2) out.push([+poly[i], +poly[i + 1]]);
  }
  // drop repeated closing point
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7) out.pop(); }
  return out;
}
export function polygonArea(poly) {
  let s = 0;
  for (let i = 0, n = poly.length; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
  return s * .5;
}
export const polyBBox = poly => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return { x0, y0, x1, y1 }; };
const rectPoly = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];

// Convex clip polygon oriented CCW.
function ccw(poly) { return polygonArea(poly) < 0 ? poly.slice().reverse() : poly; }
// Clip a polygon by the left side of directed edge a -> b (inside = cross(edge, p - a) >= 0).
function clipHalf(poly, a, b) {
  const out = [], n = poly.length, ex = b[0] - a[0], ey = b[1] - a[1];
  if (!n) return out;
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
// Subtract a convex polygon (CCW) from a convex subject polygon.
export function subtractConvex(subject, clip) {
  let inside = [subject];
  const outside = [], c = ccw(clip);
  for (let i = 0; i < c.length && inside.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length], next = [];
    // outside of this edge = right side of a->b, i.e. left side of b->a
    for (const poly of inside) {
      const out = clipHalf(poly, b, a); if (out.length >= 3 && Math.abs(polygonArea(out)) > 1e-6) outside.push(out);
      const inn = clipHalf(poly, a, b); if (inn.length >= 3 && Math.abs(polygonArea(inn)) > 1e-6) next.push(inn);
    }
    inside = next;
  }
  return outside;
}
// Ear-clipping triangulation of a simple polygon (handles either winding).
export function triangulatePolygon(poly) {
  let p = poly.slice();
  if (p.length < 3) return [];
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
      let ear = true;
      for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; if (inTri(a, b, c, p[j])) { ear = false; break; } }
      if (!ear) continue;
      tris.push([a, b, c]); idx.splice(i, 1); cut = true; break;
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
// Subtracts the union of openings (pre-triangulated) from a convex polygon.
export function subtractOpenings(subject, openingTris, bbox) {
  if (bbox) {
    const sb = polyBBox(subject);
    if (sb.x1 <= bbox.x0 || sb.x0 >= bbox.x1 || sb.y1 <= bbox.y0 || sb.y0 >= bbox.y1) return [subject];
  }
  let pieces = [subject];
  for (const tri of openingTris) {
    const next = [];
    for (const p of pieces) for (const q of subtractConvex(p, tri)) { const c = cleanPoly(q); if (c.length >= 3 && Math.abs(polygonArea(c)) > 1e-6) next.push(c); }
    pieces = next;
    if (!pieces.length) break;
  }
  return pieces.filter(p => Math.abs(polygonArea(p)) > 1e-6);
}

// ---- surface / face normalisation -----------------------------------------------------------
const toXZ = p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z];
const faceDefaultCount = (mesh, first = 0) => {
  const g = mesh?.geometry, I = g?.index?.array, P = g?.attributes?.position;
  const max = I ? I.length : P ? P.count : 0;
  return Math.max(0, Math.floor((max - first) / 3) * 3);
};
export function normalizeFace(f, meshDefault) {
  const mesh = f.mesh || meshDefault;
  if (!mesh?.geometry?.attributes?.position) throw new Error('breach-geometry: face needs a mesh with positions');
  const first = Math.max(0, f.first ?? 0);
  const count = f.count == null ? faceDefaultCount(mesh, first) : f.count;
  const offset = f.offset == null ? null : +f.offset;
  return { ...f, mesh, first, count, offset, material: f.material ?? (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material), role: f.role || 'facade', _faceId: f._faceId || null };
}
export function measureThickness(faces, fallback = THICK) {
  let lo = 1e9, hi = -1e9, n = 0;
  for (const f of faces || []) if (f?.offset != null && Number.isFinite(f.offset)) { lo = Math.min(lo, f.offset); hi = Math.max(hi, f.offset); n++; }
  if (!n) return fallback;
  const d = hi - lo;
  return d > .025 && d < 2.5 ? d : fallback;
}
export function normalizeSurface(spec, ctx = null) {
  const a = toXZ(spec.a || [spec.x ?? 0, spec.z ?? 0]);
  let b = spec.b ? toXZ(spec.b) : null;
  let nx = spec.nx, nz = spec.nz;
  if (!b) {
    const L = spec.length ?? spec.len ?? 1;
    const tx = nx != null && nz != null ? nz : 1, tz = nx != null && nz != null ? -nx : 0;
    b = [a[0] + tx * L, a[1] + tz * L];
  }
  if (nx == null || nz == null) { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; nx = dz / L; nz = -dx / L; }
  const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = L ? (b[0] - a[0]) / L : nz, tz = L ? (b[1] - a[1]) / L : -nx;
  const faces = (spec.faces || []).map(f => normalizeFace(f, spec.mesh));
  // thickness: explicit, or measured from the real faces' plane offsets, else fallback THICK
  const explicit = faces.map(f => f.offset).filter(v => v != null && Number.isFinite(v));
  const thickness = spec.thickness != null ? +spec.thickness : (explicit.length > 1 ? measureThickness(faces) : THICK);
  const y0 = spec.y0 ?? -1.6, y1 = spec.y1 ?? 12;
  const owners = spec.owners == null ? [] : (Array.isArray(spec.owners) ? spec.owners : [spec.owners]);
  const surface = {
    id: canonicalId({ ...spec, a, b }), owners, kind: spec.kind || 'wall',
    a, b, nx, nz, tx, tz, L, thickness, y0, y1,
    faces, attachments: spec.attachments ? spec.attachments.map(x => ({ ...x })) : [],
    floor: spec.floor ?? 0, building: spec.building ?? owners[0] ?? null,
    coreMaterial: spec.coreMaterial ?? null, meta: spec.meta || {},
  };
  if (ctx?.breachGeometry) surface._ctx = ctx;
  return surface;
}

// ---- mesh/surface coordinate helpers --------------------------------------------------------
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();
function worldPos(mesh, attr, i, out) {
  out.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
  // aGround stores a fixed reference level in the terrain shader; the flat game y is the local
  // transformed y (terrain elevation is added by the shader only). Keep the same convention here.
  return out;
}
export function worldPoint(mesh, i, out = new THREE.Vector3()) {
  const P = mesh.geometry.attributes.position;
  return worldPos(mesh, P, i, out);
}
export function localOf(surface, p) { return [(p.x - surface.a[0]) * surface.tx + (p.z - surface.a[1]) * surface.tz, p.y]; }
// Face plane signed offset along the surface outward normal.
export function planeOffset(surface, p) { return (p.x - surface.a[0]) * surface.nx + (p.z - surface.a[1]) * surface.nz; }

function attrNames(g) { return Object.keys(g.attributes).filter(n => n !== 'position'); }
function interpAttr(attr, i0, i1, i2, w0, w1, w2, k) {
  const a = attr.getComponent ? attr.getComponent(i0, k) : 0;
  return a * w0 + attr.getComponent(i1, k) * w1 + attr.getComponent(i2, k) * w2;
}

// ---- geometry instance ----------------------------------------------------------------------
export function createGeometry(ctx = {}, store = null) {
  const geometry = {
    ctx, store,
    surfaces: new Map(),            // id -> latest Surface
    revisions: new Map(),           // id -> { openings: Map(id -> Opening) }
    attachments: new Map(),         // id -> attachment descriptor
    removedAttachments: new Map(),  // surfaceId -> Set(attachmentId)
    fragments: [],                  // fragments returned for destroyed attachments
    derived: new Map(),             // key -> mesh
    core: new Map(),                // surfaceId -> mesh
    orig: new Map(),                // mesh -> { index, indexData, pos, posData }
    faceState: new WeakMap(),       // face -> { mesh, derivedKeys, cut }
    _key: 0,
    get contexts() { return { ctx, store }; },
  };

  const noteStore = (fn, ...args) => { try { return typeof store?.[fn] === 'function' ? store[fn](...args) : null; } catch (e) { console.warn('breach geometry store.' + fn + ':', e?.message || e); return null; } };

  function snapshot(mesh) {
    if (geometry.orig.has(mesh)) return geometry.orig.get(mesh);
    const g = mesh.geometry, snap = { mesh, index: g.index || null, indexData: g.index ? new Uint32Array(g.index.array) : null, pos: g.attributes.position, posData: new Float32Array(g.attributes.position.array) };
    geometry.orig.set(mesh, snap);
    // A owns the journal; let it record the untouched bytes too when it offers a hook.
    noteStore('snapshot', mesh);
    return snap;
  }
  function restoreTri(mesh, t, indexed) {
    const snap = geometry.orig.get(mesh); if (!snap) return;
    if (indexed) {
      const I = snap.index.array, d = snap.indexData; I[t] = d[t]; I[t + 1] = d[t + 1]; I[t + 2] = d[t + 2];
      snap.index.addUpdateRange?.(t, 3); snap.index.needsUpdate = true;
    } else {
      const P = snap.pos.array, d = snap.posData;
      for (let k = 0; k < 9; k++) P[t * 3 + k] = d[t * 3 + k];
      snap.pos.needsUpdate = true;
    }
  }
  function collapseTri(mesh, t, indexed) {
    snapshot(mesh);
    const g = mesh.geometry;
    if (indexed) {
      const I = g.index.array, a = I[t]; I[t + 1] = a; I[t + 2] = a;
      g.index.addUpdateRange?.(t, 3); g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position, x = P.getX(t), y = P.getY(t), z = P.getZ(t);
      P.setXYZ(t + 1, x, y, z); P.setXYZ(t + 2, x, y, z); P.needsUpdate = true;
    }
  }

  function addDerived(group, surface, face) {
    const g = new THREE.BufferGeometry();
    if (!group.pos.length) return null;
    g.setAttribute('position', new THREE.Float32BufferAttribute(group.pos, 3));
    for (const [name, a] of Object.entries(group.attrs)) g.setAttribute(name, new THREE.Float32BufferAttribute(a.data, a.itemSize));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, group.material);
    const src = group.mesh;
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(src.matrix); mesh.matrixWorld.copy(src.matrixWorld);
    mesh.castShadow = src.castShadow; mesh.receiveShadow = src.receiveShadow;
    mesh.name = 'breach-derived'; mesh.userData.breachDerived = true; mesh.userData.surfaceId = surface.id; mesh.userData.srcMesh = src;
    mesh.userData.role = group.role;
    if (src.parent) src.parent.add(mesh); else if (ctx?.scene) ctx.scene.add(mesh);
    geometry.derived.set(group.key, mesh);
    return mesh;
  }
  function removeDerived(surface) {
    for (const [key, m] of [...geometry.derived]) {
      if (m.userData.surfaceId !== surface.id) continue;
      m.parent?.remove(m); m.geometry?.dispose(); geometry.derived.delete(key);
    }
  }
  function removeCore(surface) {
    const m = geometry.core.get(surface.id); if (!m) return;
    m.parent?.remove(m); m.geometry?.dispose(); geometry.core.delete(surface.id);
  }

  // Normalises openings from a damage document (array or { openings }).
  function damageOpenings(damage, surface) {
    const list = Array.isArray(damage) ? damage : damage?.openings || [];
    const out = [];
    for (const o of list) {
      if (!o) continue;
      if (o.surfaceId && o.surfaceId !== surface.id) continue;
      const poly = normPolygon(o.polygon || o.points || o); if (poly.length < 3) continue;
      out.push({ id: o.id || ('o' + out.length), surfaceId: surface.id, polygon: poly, through: o.through !== false, raw: o });
    }
    return out;
  }

  // Clip one face against all openings, collapsing covered parts of the original geometry and
  // accumulating the interpolated remnants into a per-mesh/material group.
  function clipFace(surface, face, openings, groups, result) {
    const mesh = face.mesh, g = mesh.geometry, P = g.attributes.position, I = g.index?.array;
    const indexed = !!I, attrs = attrNames(g).map(n => [n, g.attributes[n], g.attributes[n].itemSize]);
    mesh.updateWorldMatrix(true, false);
    const first = face.first, last = Math.min((I ? I.length : P.count), first + (face.count || 0));
    const tris = openings.map(o => triangulatePolygon(o.polygon)).flat();
    const anyOpening = tris.length > 0;
    const obb = anyOpening ? { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 } : null;
    if (anyOpening) for (const t of tris) for (const p of t) { obb.x0 = Math.min(obb.x0, p[0]); obb.x1 = Math.max(obb.x1, p[0]); obb.y0 = Math.min(obb.y0, p[1]); obb.y1 = Math.max(obb.y1, p[1]); }
    const planeTol = surface.planeTolerance ?? PLANE_TOL;
    let cut = 0, tests = 0;
    const faceKey = face._faceId || (face._faceId = 'f' + (++geometry._key));

    for (let t = first; t + 2 < last; t += 3) {
      const ia = indexed ? I[t] : t, ib = indexed ? I[t + 1] : t + 1, ic = indexed ? I[t + 2] : t + 2;
      if (ia === ib && ib === ic) continue;
      if (!anyOpening) continue;
      const a = worldPos(mesh, P, ia, V0), b = worldPos(mesh, P, ib, V1), c = worldPos(mesh, P, ic, V2);
      const oa = planeOffset(surface, a), ob = planeOffset(surface, b), oc = planeOffset(surface, c);
      // An explicitly registered plane layer only takes triangles on that plane (inverted normals fine);
      // a range face with no offset is grouped by the real wall thickness band, so protruding boxes
      // (sills, balconies, shutters) in the same mesh get clipped too instead of leaving their sides.
      if (face.offset != null) {
        if (Math.abs(oa - ob) > planeTol || Math.abs(oa - oc) > planeTol) continue;
        if (Math.abs((oa + ob + oc) / 3 - face.offset) > Math.max(.03, planeTol * 1.5)) continue;
      } else {
        const lim = Math.max(1.0, surface.thickness + .55);
        if (Math.abs(oa) > lim || Math.abs(ob) > lim || Math.abs(oc) > lim) continue;
      }
      const ua = (a.x - surface.a[0]) * surface.tx + (a.z - surface.a[1]) * surface.tz, ya = a.y;
      const ub = (b.x - surface.a[0]) * surface.tx + (b.z - surface.a[1]) * surface.tz, yb = b.y;
      const uc = (c.x - surface.a[0]) * surface.tx + (c.z - surface.a[1]) * surface.tz, yc = c.y;
      const minU = Math.min(ua, ub, uc), maxU = Math.max(ua, ub, uc), minY = Math.min(ya, yb, yc), maxY = Math.max(ya, yb, yc);
      if (maxU < -planeTol - .05 || minU > surface.L + planeTol + .05) continue;
      if (maxY < surface.y0 - .05 || minY > surface.y1 + .05) continue;
      // quick reject against the openings' bounding box
      if (maxU <= obb.x0 || minU >= obb.x1 || maxY <= obb.y0 || minY >= obb.y1) continue;
      tests++;
      const tri = [[ua, ya], [ub, yb], [uc, yc]];
      const area0 = Math.abs(polygonArea(tri));
      // a side face seen edge-on in (u, y) has no projected area: it disappears when it lies in a hole
      if (area0 < 1e-9) {
        let inside = false;
        for (const o of openings) if (pointInPoly([(ua + ub + uc) / 3, (ya + yb + yc) / 3], o.polygon) || pointInPoly([ua, ya], o.polygon) || pointInPoly([ub, yb], o.polygon) || pointInPoly([uc, yc], o.polygon)) { inside = true; break; }
        if (!inside) continue;
        collapseTri(mesh, t, indexed); cut++; continue;
      }
      const pieces = subtractOpenings(tri, tris, obb);
      let remain = 0; for (const p of pieces) remain += Math.abs(polygonArea(p));
      if (remain >= area0 - 1e-6) continue;        // not touched
      // save the source corners before collapsing non-indexed geometry mutates its positions
      const lp = [ia, ib, ic].map(i => [P.getX(i), P.getY(i), P.getZ(i)]);
      // covered: collapse the source triangle (journal keeps the original bytes)
      collapseTri(mesh, t, indexed); cut++;
      if (remain < 1e-6) continue;
      // interpolate remnant vertices from the original triangle's local attributes
      const den = (yb - yc) * (ua - uc) + (uc - ub) * (ya - yc);
      if (Math.abs(den) < 1e-9) continue;
      const key = `${mesh.uuid}|${(face.material?.uuid || face.material?.id || 'm')}|${face.role}`;
      let grp = groups.get(key);
      if (!grp) groups.set(key, grp = { key, mesh, material: face.material, role: face.role, pos: [], attrs: {} });
      for (const [name, attr, size] of attrs) if (!grp.attrs[name]) grp.attrs[name] = { data: [], itemSize: size };
      const bary = (u, y) => {
        let w0 = ((yb - yc) * (u - uc) + (uc - ub) * (y - yc)) / den;
        let w1 = ((yc - ya) * (u - uc) + (ua - uc) * (y - yc)) / den;
        let w2 = 1 - w0 - w1;
        // clipping may leave a boundary vertex a few ulps outside the triangle: clamp the weights
        if (w0 < 0 && w0 > -1e-5) w0 = 0; if (w1 < 0 && w1 > -1e-5) w1 = 0; if (w2 < 0 && w2 > -1e-5) w2 = 0;
        const s = w0 + w1 + w2 || 1; return [w0 / s, w1 / s, w2 / s];
      };
      const emit = (u, y) => {
        const [w0, w1, w2] = bary(u, y);
        // local positions preserve the mesh's own matrix / transform stack
        grp.pos.push(
          lp[0][0] * w0 + lp[1][0] * w1 + lp[2][0] * w2,
          lp[0][1] * w0 + lp[1][1] * w1 + lp[2][1] * w2,
          lp[0][2] * w0 + lp[1][2] * w1 + lp[2][2] * w2,
        );
        for (const [name, attr, size] of attrs) {
          const dst = grp.attrs[name].data;
          for (let k = 0; k < size; k++) dst.push(interpAttr(attr, ia, ib, ic, w0, w1, w2, k));
        }
      };
      for (const poly of pieces) {
        // each piece is convex (triangle clipped by half-planes): fan from its first vertex, skipping
        // zero-area slivers that only repeat a boundary vertex
        const p0 = poly[0];
        for (let k = 1; k + 1 < poly.length; k++) {
          const pa = p0, pb = poly[k], pc = poly[k + 1];
          const ar = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]);
          if (Math.abs(ar) < 1e-8) continue;
          emit(pa[0], pa[1]); emit(pb[0], pb[1]); emit(pc[0], pc[1]);
        }
      }
    }
    if (cut) result.clipped++;
    return { cut, tests };
  }

  // Exposed masonry core (brick material only) for the surface's openings.
  function buildCore(surface, openings, result) {
    const coreMat = surface.coreMaterial || ctx?.breachMaterials?.core || ctx?.breachCoreMaterial || null;
    removeCore(surface);
    if (!coreMat || !openings.length) return;
    const pos = [];
    const at = (u, y, w) => [surface.a[0] + surface.tx * u - surface.nx * w, y, surface.a[1] + surface.tz * u - surface.nz * w];
    const w0 = -.02, w1 = surface.thickness;
    for (const o of openings) {
      const poly = o.polygon; if (!o.through) continue;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const p0 = at(a[0], a[1], w0), p1 = at(b[0], b[1], w0), p2 = at(b[0], b[1], w1), p3 = at(a[0], a[1], w1);
        pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      }
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, coreMat); m.matrixAutoUpdate = false; m.name = 'breach-core'; m.userData.breachCore = true; m.userData.surfaceId = surface.id;
    m.receiveShadow = true;
    if (ctx?.scene) ctx.scene.add(m);
    geometry.core.set(surface.id, m); result.core = m;
  }

  // ---- attachment support ------------------------------------------------------------------
  function normalizeSupport(s, defaultSurface) { return { surfaceId: s.surfaceId || defaultSurface, u0: s.u0 ?? s[0], u1: s.u1 ?? s[1], y0: s.y0 ?? s[2], y1: s.y1 ?? s[3], polygon: s.polygon ? normPolygon(s.polygon) : null }; }
  function supportHolds(sup, openingsBySurface) {
    const ops = openingsBySurface.get(sup.surfaceId) || [];
    const poly = sup.polygon || rectPoly(sup.u0, sup.u1, sup.y0, sup.y1);
    if (Math.abs(polygonArea(poly)) < 1e-8) return false;
    const tris = ops.map(o => triangulatePolygon(o.polygon)).flat();
    if (!tris.length) return true;
    let obb = null;
    for (const t of tris) for (const p of t) { if (!obb) obb = { x0: p[0], y0: p[1], x1: p[0], y1: p[1] }; else { obb.x0 = Math.min(obb.x0, p[0]); obb.x1 = Math.max(obb.x1, p[0]); obb.y0 = Math.min(obb.y0, p[1]); obb.y1 = Math.max(obb.y1, p[1]); } }
    const pieces = subtractOpenings(poly, tris, obb);
    let area = 0; for (const p of pieces) area += Math.abs(polygonArea(p));
    return area > 1e-4;
  }
  function collapseVertexRange(mesh, from, to) {
    snapshot(mesh); const P = mesh.geometry.attributes.position;
    const x = P.getX(from), y = P.getY(from), z = P.getZ(from);
    for (let i = Math.max(from + 1, 0); i < Math.min(to, P.count); i++) P.setXYZ(i, x, y, z);
    P.needsUpdate = true;
  }
  function fragmentOf(att, face, owners) {
    const mesh = face.mesh, g = mesh.geometry, P = g.attributes.position, I = g.index?.array;
    const attrs = attrNames(g).map(n => [n, g.attributes[n], g.attributes[n].itemSize]);
    const pos = [], data = {}; for (const [n, , s] of attrs) data[n] = { d: [], s };
    const vr = att?.vertexRange;
    const first = vr ? 0 : face.first, last = vr ? (I ? I.length : P.count) : Math.min((I ? I.length : P.count), first + (face.count || 0));
    mesh.updateWorldMatrix(true, false);
    let cx = 0, cy = 0, cz = 0, n = 0, minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    const add = (i) => {
      V0.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
      pos.push(V0.x, V0.y, V0.z); cx += V0.x; cy += V0.y; cz += V0.z; n++;
      minX = Math.min(minX, V0.x); maxX = Math.max(maxX, V0.x); minY = Math.min(minY, V0.y); maxY = Math.max(maxY, V0.y); minZ = Math.min(minZ, V0.z); maxZ = Math.max(maxZ, V0.z);
      for (const [name, attr, size] of attrs) for (let k = 0; k < size; k++) data[name].d.push(attr.getComponent(i, k));
    };
    for (let t = first; t + 2 < last; t += 3) {
      const ia = I ? I[t] : t, ib = I ? I[t + 1] : t + 1, ic = I ? I[t + 2] : t + 2; if (ia === ib && ib === ic) continue;
      if (vr) { const inR = i => i >= vr.from && i < vr.to; if (!(inR(ia) || inR(ib) || inR(ic))) continue; }
      add(ia); add(ib); add(ic);
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    for (const [name, , size] of attrs) { if (name === 'aGround' && data[name].d.every(v => !v)) continue; fg.setAttribute(name, new THREE.Float32BufferAttribute(data[name].d, size)); }
    fg.computeBoundingSphere();
    return { id: att.id, attachmentId: att.id, kind: att.kind || 'attachment', owners: owners || att.owners || [], surfaceId: att.surfaceId || face._surfaceId || null, mesh, face: { first: face.first, count: face.count }, material: face.material, geometry: fg, triangles: n / 3, centre: n ? [cx / n, cy / n, cz / n] : null, bounds: { x0: minX, x1: maxX, y0: minY, y1: maxY, z0: minZ, z1: maxZ } };
  }
  function processAttachment(att, openingsBySurface, result, force = false) {
    if (!att) return;
    const sup = (att.supports || att.support || []).map(s => normalizeSupport(s, att.surfaceId));
    let holds = false;
    if (!force) for (const s of sup) if (supportHolds(s, openingsBySurface)) { holds = true; break; }
    if (holds) return;
    const sid = att.surfaceId || (sup[0] && sup[0].surfaceId) || 'unknown';
    let set = geometry.removedAttachments.get(sid); if (!set) geometry.removedAttachments.set(sid, set = new Set());
    const already = set.has(att.id);
    set.add(att.id); att._removed = true;
    // still need to collapse a reloaded cell's fresh mesh, but never return the same fragments twice
    const faces = att.faces || (att.face ? [att.face] : (att.mesh && !att.vertexRange ? [{ mesh: att.mesh, first: att.first || 0, count: att.count }] : []));
    if (already) {
      if (att.vertexRange && att.mesh) collapseVertexRange(att.mesh, att.vertexRange.from, att.vertexRange.to);
      for (const f0 of faces) {
        const face = normalizeFace(f0, att.mesh); face._surfaceId = sid;
        const g = face.mesh.geometry, I = g.index?.array, indexed = !!I, end = Math.min((I ? I.length : g.attributes.position.count), face.first + face.count);
        for (let t = face.first; t + 2 < end; t += 3) collapseTri(face.mesh, t, indexed);
      }
      return;
    }
    // take its triangles out of the mesh (journal keeps originals)
    const frags = [];
    if (att.vertexRange && att.mesh) {
      const face = normalizeFace({ mesh: att.mesh, first: 0, count: 0 }, att.mesh); face._surfaceId = sid;
      frags.push(fragmentOf(att, face, att.owners));
      collapseVertexRange(att.mesh, att.vertexRange.from, att.vertexRange.to);
    }
    for (const f0 of faces) {
      const face = normalizeFace(f0, att.mesh); face._surfaceId = sid;
      const g = face.mesh.geometry, I = g.index?.array, indexed = !!I, end = Math.min((I ? I.length : g.attributes.position.count), face.first + face.count);
      // capture fragment before collapsing (still original)
      frags.push(fragmentOf(att, face, att.owners));
      for (let t = face.first; t + 2 < end; t += 3) collapseTri(face.mesh, t, indexed);
    }
    att._fragments = frags;
    for (const f of frags) geometry.fragments.push(f);
    if (result) result.fragments.push(...frags);
    noteStore('fragments', frags);
    if (typeof store?.onFragments === 'function') store.onFragments(frags);
  }

  // ---- public api --------------------------------------------------------------------------
  geometry.registerSurface = function registerSurface(spec) {
    const fresh = spec?.faces && spec.a && spec.tx != null ? spec : normalizeSurface(spec, ctx);
    fresh._ctx = ctx;
    const existing = geometry.surfaces.get(fresh.id);
    let surface = fresh;
    if (existing) {
      // the same wall can be drawn by several meshes (shell, fine, detail): keep all faces whose mesh
      // is still alive; a mesh that was unregistered already removed its own faces
      const meshesNew = new Set(fresh.faces.map(f => f.mesh));
      const keep = existing.faces.filter(f => !meshesNew.has(f.mesh));
      surface = { ...existing, ...fresh, faces: [...keep, ...fresh.faces] };
      if (!surface.attachments?.length) surface.attachments = existing.attachments || [];
    }
    geometry.surfaces.set(surface.id, surface);
    for (const att of surface.attachments) if (!geometry.attachments.has(att.id)) geometry.registerAttachment({ ...att, surfaceId: att.surfaceId || surface.id, owners: att.owners || surface.owners }, true);
    noteStore('register', surface);
    // A new cell/mesh with an id already damaged receives the current revision straight away.
    const rev = geometry.revisions.get(surface.id);
    if (rev) geometry.rebuild(surface, { openings: [...rev.openings.values()] });
    return surface;
  };
  geometry.registerAttachment = function registerAttachment(spec, after) {
    if (!spec) return null;
    const att = { ...spec, id: spec.id || ('a' + (++geometry._key)), supports: (spec.supports || spec.support || []).map(s => normalizeSupport(s, spec.surfaceId)) };
    geometry.attachments.set(att.id, att);
    const s = geometry.surfaces.get(att.surfaceId); if (s) { if (!s.attachments.some(a => a.id === att.id)) s.attachments.push(att); }
    const removed = geometry.removedAttachments.get(att.surfaceId);
    const rev = geometry.revisions.get(att.surfaceId);
    if (removed?.has(att.id)) {
      // already destroyed in this surface's revision: a reloaded cell must not bring it back
      const result = { fragments: [] };
      processAttachment(att, new Map(), result, true);
    } else if (!after && rev && rev.openings.size) {
      const map = new Map([[att.surfaceId, [...rev.openings.values()]]]);
      const result = { fragments: [] };
      processAttachment(att, map, result);
    }
    return att;
  };
  geometry.registerAttachments = specs => (specs || []).map(s => geometry.registerAttachment(s));

  geometry.rebuild = function rebuild(surfaceOrId, damage) {
    const surface = typeof surfaceOrId === 'string' ? geometry.surfaces.get(surfaceOrId) : surfaceOrId;
    if (!surface) return null;
    if (!surface.tx) { const n = normalizeSurface(surface, ctx); Object.assign(surface, n); }
    surface._ctx = ctx;
    // Always derive from untouched source bytes for this surface's faces, so repeated damage and
    // restoring earlier openings stay additive and deterministic.
    restoreFaces(surface);
    removeDerived(surface);
    const openings = damageOpenings(damage ?? geometry.revisions.get(surface.id), surface);
    const rev = geometry.revisions.get(surface.id) || { openings: new Map() };
    rev.openings = new Map(openings.map(o => [o.id, o]));
    geometry.revisions.set(surface.id, rev);
    const groups = new Map(), result = { id: surface.id, openings, positions: [], clipped: 0, faces: [], fragments: [], meshes: [] };
    if (openings.length) {
      for (const face of surface.faces) clipFace(surface, face, openings, groups, result);
      for (const grp of groups.values()) { const m = addDerived(grp, surface, null); if (m) result.meshes.push(m); }
      buildCore(surface, openings, result);
    } else removeCore(surface);
    // attachments: remove every panel that lost all its supports, return its fragments to the store
    const opsBy = new Map();
    for (const [id] of geometry.surfaces) opsBy.set(id, [...(geometry.revisions.get(id)?.openings.values() || [])]);
    for (const att of geometry.attachments.values()) {
      const sid = att.surfaceId || (att.supports[0] && att.supports[0].surfaceId);
      if (sid !== surface.id && !att.supports.some(s => s.surfaceId === surface.id)) continue;
      const before = geometry.fragments.length;
      processAttachment(att, opsBy, result);
      if (geometry.fragments.length > before) result.removed = (result.removed || 0) + 1;
    }
    return result;
  };

  function restoreFaces(surface) {
    for (const face of surface.faces) {
      const mesh = face.mesh, g = mesh?.geometry; if (!g) continue;
      const snap = geometry.orig.get(mesh); if (!snap) continue;
      const I = g.index?.array, indexed = !!I, end = Math.min((I ? I.length : g.attributes.position.count), face.first + (face.count || 0));
      if (indexed) {
        const d = snap.indexData, arr = snap.index.array;
        for (let t = face.first; t + 2 < end; t += 3) { arr[t] = d[t]; arr[t + 1] = d[t + 1]; arr[t + 2] = d[t + 2]; }
        snap.index.addUpdateRange?.(face.first, Math.max(0, end - face.first)); snap.index.needsUpdate = true;
      } else {
        const P = g.attributes.position, d = snap.posData;
        for (let t = face.first; t + 2 < end; t += 3) for (let k = 0; k < 9; k++) P.array[t * 3 + k] = d[t * 3 + k];
        P.needsUpdate = true;
      }
      // restore attachments that belonged to this surface (only on full restore, not rebuild)
    }
  }
  function restoreAttachments(surface) {
    const set = geometry.removedAttachments.get(surface.id); if (!set) return;
    for (const att of geometry.attachments.values()) {
      if (!set.has(att.id)) continue;
      if (att.vertexRange && att.mesh) { const snap = geometry.orig.get(att.mesh), P = att.mesh.geometry.attributes.position; if (snap) { const d = snap.posData; for (let i = att.vertexRange.from; i < Math.min(att.vertexRange.to, P.count); i++) for (let k = 0; k < 3; k++) P.array[i * 3 + k] = d[i * 3 + k]; P.needsUpdate = true; } }
      const faces = att.faces || (att.face ? [att.face] : (att.mesh && !att.vertexRange ? [{ mesh: att.mesh, first: att.first || 0, count: att.count }] : []));
      for (const f0 of faces) {
        const face = normalizeFace(f0, att.mesh), mesh = face.mesh, g = mesh.geometry, snap = geometry.orig.get(mesh); if (!snap) continue;
        const I = g.index?.array, indexed = !!I, end = Math.min((I ? I.length : g.attributes.position.count), face.first + face.count);
        if (indexed) { const d = snap.indexData, arr = snap.index.array; for (let t = face.first; t + 2 < end; t += 3) { arr[t] = d[t]; arr[t + 1] = d[t + 1]; arr[t + 2] = d[t + 2]; } snap.index.addUpdateRange?.(face.first, Math.max(0, end - face.first)); snap.index.needsUpdate = true; }
        else { const P = g.attributes.position, d = snap.posData; for (let t = face.first; t + 2 < end; t += 3) for (let k = 0; k < 9; k++) P.array[t * 3 + k] = d[t * 3 + k]; P.needsUpdate = true; }
      }
      att._removed = false; set.delete(att.id);
    }
  }

  geometry.restore = function restore(surfaceOrId) {
    const surface = typeof surfaceOrId === 'string' ? geometry.surfaces.get(surfaceOrId) : surfaceOrId;
    if (!surface) return;
    if (!surface.tx) Object.assign(surface, normalizeSurface(surface, ctx));
    restoreFaces(surface); restoreAttachments(surface); removeDerived(surface); removeCore(surface);
    geometry.revisions.delete(surface.id);
  };
  // compatibility alias: apply a surface's stored revision (new cell loaded after damage)
  geometry.applyRevision = function applyRevision(target) {
    if (target?.isObject3D) {
      const done = new Set();
      target.traverse(o => { if (!o.isMesh) return; for (const s of geometry.surfaces.values()) if (s.faces.some(f => f.mesh === o)) done.add(s.id); });
      for (const id of done) { const s = geometry.surfaces.get(id), rev = geometry.revisions.get(id); if (s && rev) geometry.rebuild(s, { openings: [...rev.openings.values()] }); }
      return done.size;
    }
    if (typeof target === 'string') { const s = geometry.surfaces.get(target), rev = geometry.revisions.get(target); return s && rev ? geometry.rebuild(s, { openings: [...rev.openings.values()] }) : null; }
    const rev = target && geometry.revisions.get(target.id);
    return target && rev ? geometry.rebuild(target, { openings: [...rev.openings.values()] }) : null;
  };
  geometry.applyForGroup = geometry.applyRevision;

  geometry.unregisterMesh = function unregisterMesh(mesh, notStore) {
    if (!mesh) return;
    const remove = [];
    for (const [id, s] of geometry.surfaces) {
      const keep = s.faces.filter(f => f.mesh !== mesh);
      if (keep.length !== s.faces.length) { s.faces = keep; if (!keep.length) remove.push(id); }
    }
    for (const id of remove) geometry.surfaces.delete(id);
    // attachments whose mesh is gone leave the live registry (removed ids stay in removedAttachments)
    for (const [id, att] of [...geometry.attachments]) {
      if (att.mesh === mesh || (att.faces || []).some(f => f.mesh === mesh)) geometry.attachments.delete(id);
    }
    for (const [key, m] of [...geometry.derived]) { if (m.userData.srcMesh === mesh || m === mesh) { m.parent?.remove(m); m.geometry?.dispose(); geometry.derived.delete(key); } }
    geometry.orig.delete(mesh);
    if (!notStore) noteStore('unregister', mesh);
  };

  geometry.dispose = function dispose(mesh) {
    if (!mesh) return;
    if (mesh.userData?.breachDerived || mesh.userData?.breachCore) {
      mesh.parent?.remove(mesh); mesh.geometry?.dispose();
      for (const [k, m] of geometry.derived) if (m === mesh) geometry.derived.delete(k);
      for (const [k, m] of geometry.core) if (m === mesh) geometry.core.delete(k);
      return;
    }
    geometry.unregisterMesh(mesh, true);
  };

  // Query: is (x, y, z) inside a registered opening of this mesh? Used by panes/openings to avoid
  // painting a fake broken pane over a wall that is already open.
  geometry.openingAt = function openingAt(mesh, x, y, z) {
    for (const s of geometry.surfaces.values()) {
      if (mesh && !s.faces.some(f => f.mesh === mesh)) continue;
      const rev = geometry.revisions.get(s.id); if (!rev || !rev.openings.size) continue;
      const u = (x - s.a[0]) * s.tx + (z - s.a[1]) * s.tz;
      // point must be near this surface's wall line
      const off = (x - s.a[0]) * s.nx + (z - s.a[1]) * s.nz;
      if (off < -Math.max(s.thickness, .6) - .5 || off > Math.max(s.thickness, .6) + .5) continue;
      for (const o of rev.openings.values()) if (pointInPoly([u, y], o.polygon)) return o;
    }
    return null;
  };
  geometry.openings = function openings(surfaceId) {
    if (surfaceId) return [...(geometry.revisions.get(surfaceId)?.openings.values() || [])];
    const out = []; for (const rev of geometry.revisions.values()) out.push(...rev.openings.values()); return out;
  };
  geometry.takeFragments = function takeFragments() { const f = geometry.fragments; geometry.fragments = []; return f; };

  if (ctx) { if (!ctx.breachGeometry) ctx.breachGeometry = geometry; setActiveGeometry(geometry); }
  return geometry;
}

function pointInPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

// The geometry active in the current game (set by createGeometry when ctx is provided).
let activeGeometry = null;
export function setActiveGeometry(g) { activeGeometry = g; return g; }
export function getActiveGeometry(ctx) { return ctx?.breachGeometry || activeGeometry || null; }
export function ensureGeometry(ctx, store) {
  if (ctx?.breachGeometry) return ctx.breachGeometry;
  const g = createGeometry(ctx, store || ctx?.breachStore || null);
  if (ctx) ctx.breachGeometry = g;
  setActiveGeometry(g);
  return g;
}

// ---- helpers for layers registering their meshes ----------------------------------------------
// Stable owner id of a footprint record (centroid + quantised footprint area, never a Three uuid).
export function buildingOwner(rec) {
  const ring = rec?.p?.[0] || [];
  let x = 0, z = 0, area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    x += a[0]; z += a[1]; area += a[0] * b[1] - b[0] * a[1];
  }
  const n = ring.length || 1;
  return `b:${qcm(x / n)},${qcm(z / n)},${qcm(Math.abs(area) / 2)}`;
}
// Footprint edge descriptor shared by wall registration and attachment support lookup.
export function edgeSpec(rec, ri, i, opts = {}) {
  const ring = rec?.p?.[ri]; if (!ring?.length) return null;
  const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  if (L < .05) return null;
  let area = 0; for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; }
  const ccw = area > 0;
  const nx = (ccw ? 1 : -1) * dz / L, nz = (ccw ? -1 : 1) * dx / L;
  return {
    a, b, nx, nz, owners: [opts.ownerOf ? opts.ownerOf(rec) : buildingOwner(rec)], kind: opts.kind || rec.k || 'wall',
    floor: rec.floor ?? opts.floor ?? 0, role: opts.role || 'facade',
    y0: rec.y0 ?? opts.y0 ?? -1.6, y1: rec.y1 ?? rec.h ?? opts.y1 ?? 12,
    L,
  };
}
// Registers the wall faces of a custom mesh/model from its footprint records. Every edge of every
// ring becomes a Surface whose faces are the mesh(es) supplied; the geometry filters by real plane
// offset, u range and y range when damage arrives.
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
        const faces = [];
        for (const m of meshes) {
          if (!m?.geometry?.attributes?.position) continue;
          const g = m.geometry, I = g.index?.array, total = I ? I.length : g.attributes.position.count;
          const role = m.userData?.breachRole || opts.role || 'facade';
          if (m.material === opts.boardMaterial) continue;
          if (opts.skipMesh?.(m, rec, bi)) continue;
          faces.push({ mesh: m, first: opts.first ?? 0, count: opts.count ?? total, material: m.material, role });
        }
        if (!faces.length) continue;
        const surf = geometry.registerSurface({
          a: ed.a, b: ed.b, nx: ed.nx, nz: ed.nz, owners: ed.owners, kind: ed.kind, floor: ed.floor,
          role: ed.role, y0: ed.y0, y1: ed.y1 ?? H, thickness: opts.thickness,
          faces, coreMaterial: opts.coreMaterial,
        });
        out.push(surf);
      }
    }
  }
  return out;
}

// Registers a mesh range as a surface (face) directly from a MeshBuilder range.
export function surfaceFromFace(spec) {
  return normalizeSurface(spec);
}
