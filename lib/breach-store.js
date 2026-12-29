// Unified damage store for walls, shared walls, openings and restore.
// One instance per context (WeakMap). Persistent surface data lives here; references to loaded meshes are kept
// separately and may be dropped by streaming. Only store.commit mutates damage. The journal keeps the original
// triangles and the number of owners that hide each one, so a shared triangle is restored only when its last owner
// gives it back, byte-identical to how it was first cut.
import { workQueue } from './tower-recut-queue.js';

const FALLBACK_THICK = .42;      // mirrors THICK in lib/breach-wall.js (kept local so the store has no Three.js import)
const BLAST_BOOST = 1.8;
const DU = .135, DY = .095, GY0 = -16 * DY;
const CELL = 16;
const PEAK_WINDOW = .45;         // seconds: repeated reports of one blow count only by their peak

const stores = new WeakMap();
let meshSeq = 0;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const q = v => Math.round(v * 100) / 100;
const qcm = v => Math.round(v * 100);
const nowSec = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000);

export function damageStore(ctx) {
  let store = stores.get(ctx);
  if (!store) { store = createStore(ctx); stores.set(ctx, store); }
  return store;
}

// Stable id derived from the canonical footprint (endpoints quantised to cm, sorted), floor and role. Never from Three.js UUIDs.
export function surfaceId(a, b, y0 = 0, role = 'wall') {
  let A = [qcm(a[0]), qcm(a[1])], B = [qcm(b[0]), qcm(b[1])];
  if (A[0] > B[0] || (A[0] === B[0] && A[1] > B[1])) [A, B] = [B, A];
  return `w:${qcm(y0)}:${role}:${A[0]},${A[1]}:${B[0]},${B[1]}`;
}

function ownerPoint(o) {
  if (!o) return null;
  if (Array.isArray(o) && typeof o[0] === 'number' && typeof o[1] === 'number') return [o[0], o[1]];
  if (Number.isFinite(o.x) && Number.isFinite(o.z)) return [o.x, o.z];
  if (Number.isFinite(o.cx) && Number.isFinite(o.cz)) return [o.cx, o.cz];
  if (Array.isArray(o.center) && o.center.length >= 2) return [o.center[0], o.center[1]];
  if (Array.isArray(o.p) && o.p.length) {
    const ring = o.p[0];
    if (Array.isArray(ring) && ring.length) {
      let sx = 0, sz = 0;
      for (const p of ring) { sx += p[0]; sz += p[1]; }
      return [sx / ring.length, sz / ring.length];
    }
  }
  return null;
}

function canonicalLine(a, b) {
  let A = [q(a[0]), q(a[1])], B = [q(b[0]), q(b[1])];
  if (A[0] > B[0] || (A[0] === B[0] && A[1] > B[1])) [A, B] = [B, A];
  const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz) || 1;
  const tx = dx / len, tz = dz / len;
  return { A, B, tx, tz, nx: tz, nz: -tx, len };
}

function normFace(f, meshFallback = null) {
  return {
    mesh: f?.mesh ?? meshFallback ?? null,
    first: f?.first ?? 0,
    count: f?.count ?? 0,
    offset: q(f?.offset ?? f?.w ?? 0),
    material: f?.material ?? null,
    role: f?.role ?? 'wall',
  };
}

function normSurface(input) {
  const a = input.a, b = input.b;
  if (!Array.isArray(a) || !Array.isArray(b)) throw new Error('surface needs a and b endpoints');
  const line = canonicalLine(a, b);
  const y0 = input.y0 ?? GY0;
  const y1 = input.y1 ?? (input.owners?.[0]?.h ?? input.building?.h ?? 8);
  const role = input.role || 'wall';
  const id = surfaceId(line.A, line.B, y0, role);
  let faces = input.faces && input.faces.length ? input.faces.map(f => normFace(f)) : input.mesh ? [normFace({}, input.mesh)] : [];
  const owners = [];
  for (const o of input.owners || []) if (o != null && !owners.includes(o)) owners.push(o);
  if (input.building && !owners.includes(input.building)) owners.push(input.building);
  const attachments = [];
  for (const at of input.attachments || []) if (!attachments.includes(at)) attachments.push(at);
  const thickness = measureThickness(faces);
  const S = {
    id, owners, kind: input.kind ?? 0, a: line.A, b: line.B, nx: line.nx, nz: line.nz,
    thickness, y0: q(y0), y1: q(y1), faces, attachments, role, minPower: input.minPower ?? 0,
    // internal geometry helpers (not part of the public contract)
    _tx: line.tx, _tz: line.tz, _len: line.len, _ox: line.A[0], _oz: line.A[1],
  };
  // migrate first/count fields from an existing surface with the same id later in merge()
  return S;
}

function measureThickness(faces) {
  let lo = Infinity, hi = -Infinity;
  for (const f of faces || []) if (Number.isFinite(f.offset)) { lo = Math.min(lo, f.offset); hi = Math.max(hi, f.offset); }
  const span = hi - lo;
  return span >= .05 ? q(span) : FALLBACK_THICK;
}

function uOf(S, x, z) { return (x - S._ox) * S._tx + (z - S._oz) * S._tz; }
function wOf(S, x, z) { return (x - S._ox) * S.nx + (z - S._oz) * S.nz; }
function px(S, u) { return S._ox + S._tx * u; }
function pz(S, u) { return S._oz + S._tz * u; }
function midOf(S) { return [px(S, S._len / 2), pz(S, S._len / 2)]; }

function segDistance(x, z, S) {
  const u = clamp(uOf(S, x, z), 0, S._len);
  return Math.hypot(x - px(S, u), z - pz(S, u));
}

function createStore(ctx) {
  const surfaces = new Map();
  const damages = new Map();
  const revisions = new Map();
  const spatial = new Map();
  const meshRefs = new Map();            // mesh -> Map(surfaceId -> Face[])
  const journal = new Map();             // `${meshKey}:${t}` -> entry
  const meshJournal = new Map();         // mesh -> Set(entry)
  const meshIds = new WeakMap();
  const dedup = new Map();               // `${eventId}|${surfaceId}` -> true
  const emitted = new Set();             // event ids whose debris/audio/stats went out
  const restoreListeners = [];
  const rebuilds = workQueue(2);
  const rebuildState = new Map();       // surfaceId -> { gen, iterator, result } for closing temporary work
  let eventSeq = 0;

  const store = {
    geometry: null,
    spaces: null,
    stats: { commits: 0, duplicate: 0, restored: 0, stale: 0, failed: 0 },
  };

  // ---- spatial index (16 m cells)
  function cellKey(i, j) { return i * 4096 + j; }
  function addToIndex(S) {
    const x0 = Math.min(S.a[0], S.b[0]) - S.thickness, x1 = Math.max(S.a[0], S.b[0]) + S.thickness;
    const z0 = Math.min(S.a[1], S.b[1]) - S.thickness, z1 = Math.max(S.a[1], S.b[1]) + S.thickness;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = cellKey(i, j), set = spatial.get(k);
        if (set) set.add(S.id); else spatial.set(k, new Set([S.id]));
      }
  }
  function removeFromIndex(S) {
    const x0 = Math.min(S.a[0], S.b[0]) - S.thickness, x1 = Math.max(S.a[0], S.b[0]) + S.thickness;
    const z0 = Math.min(S.a[1], S.b[1]) - S.thickness, z1 = Math.max(S.a[1], S.b[1]) + S.thickness;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const set = spatial.get(cellKey(i, j));
        if (set) { set.delete(S.id); if (!set.size) spatial.delete(cellKey(i, j)); }
      }
  }

  // ---- mesh references (temporary) and persistent face descriptors
  function meshKey(mesh) {
    if (mesh.uuid) return mesh.uuid;
    let id = meshIds.get(mesh);
    if (!id) { id = 'm' + (++meshSeq); meshIds.set(mesh, id); }
    return id;
  }
  function attachFace(S, face) {
    if (!face.mesh) return;
    let map = meshRefs.get(face.mesh);
    if (!map) { map = new Map(); meshRefs.set(face.mesh, map); }
    let list = map.get(S.id);
    if (!list) map.set(S.id, list = []);
    if (!list.includes(face)) list.push(face);
  }
  function detachMeshFaces(mesh) {
    const map = meshRefs.get(mesh);
    if (!map) return;
    for (const [sid, faces] of map) {
      const S = surfaces.get(sid);
      if (S) for (const f of faces) {
        // keep the persistent face descriptor, only the temporary mesh reference goes
        if (f.mesh === mesh) f.mesh = null;
      }
    }
    meshRefs.delete(mesh);
  }
  function faceKey(f) {
    return `${f.role}|${f.offset}|${f.material ? (f.material.uuid || 'mat') : ''}`;
  }

  // ---- damage records
  function emptyDamage(S, rev = revisions.get(S.id) || 0) {
    return {
      id: S.id, revision: rev, total: 0, raw: 0, hits: 0, events: [],
      lastAt: -Infinity, lastPeak: 0, grid: null, openings: [], lost: [],
    };
  }
  function ensureDamage(S) {
    let d = damages.get(S.id);
    if (!d) damages.set(S.id, d = emptyDamage(S));
    return d;
  }
  function surfaceGrid(S) {
    const len = S._len, top = S.y1;
    const nc = Math.max(4, Math.round(len / DU)), du = len / nc;
    const nr = Math.max(4, Math.round((top - GY0) / DY)), dy = (top - GY0) / nr;
    return {
      nc, nr, du, dy, lo: 0, Y0: GY0, top,
      dmg: new Float32Array(nc * nr), gone: new Uint8Array(nc * nr), glass: new Uint8Array(nc * nr),
    };
  }
  function cloneGrid(g) {
    if (!g) return null;
    return { nc: g.nc, nr: g.nr, du: g.du, dy: g.dy, lo: g.lo, Y0: g.Y0, top: g.top,
      dmg: new Float32Array(g.dmg), gone: new Uint8Array(g.gone), glass: new Uint8Array(g.glass) };
  }

  // ---- openings derived from the destroyed cells of the Wall grid (local u, y polygons)
  function openingsFromGrid(S, g) {
    if (!g) return [];
    const { nc, nr, du, dy, Y0, gone } = g;
    const seen = new Uint8Array(nc * nr), out = [], stack = [];
    for (let k = 0; k < gone.length; k++) {
      if (seen[k] || !gone[k]) continue;
      let minI = nc, maxI = -1, minJ = nr, maxJ = -1, cells = 0, anyGone = false;
      stack.length = 0; stack.push(k); seen[k] = 1;
      while (stack.length) {
        const c = stack.pop(), i = c % nc, j = (c - i) / nc; cells++;
        if (gone[c] >= 2) anyGone = true;
        minI = Math.min(minI, i); maxI = Math.max(maxI, i); minJ = Math.min(minJ, j); maxJ = Math.max(maxJ, j);
        if (i > 0) { const n = c - 1; if (!seen[n] && gone[n]) { seen[n] = 1; stack.push(n); } }
        if (i < nc - 1) { const n = c + 1; if (!seen[n] && gone[n]) { seen[n] = 1; stack.push(n); } }
        if (j > 0) { const n = c - nc; if (!seen[n] && gone[n]) { seen[n] = 1; stack.push(n); } }
        if (j < nr - 1) { const n = c + nc; if (!seen[n] && gone[n]) { seen[n] = 1; stack.push(n); } }
      }
      if (!cells) continue;
      const u0 = clamp(minI * du, 0, S._len), u1 = clamp((maxI + 1) * du, 0, S._len);
      const y0 = Y0 + minJ * dy, y1 = Y0 + (maxJ + 1) * dy;
      if (u1 - u0 < .01 || y1 - y0 < .01) continue;
      const poly = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];
      const id = `o:${S.id}:${qcm(u0)},${qcm(y0)},${qcm(u1)},${qcm(y1)}`;
      out.push({ id, surfaceId: S.id, polygon: poly, through: anyGone && (y1 - y0) > .45 });
    }
    return out;
  }

  // ---- journal
  function journalEntry(mesh, t) {
    const key = meshKey(mesh) + ':' + t;
    return journal.get(key);
  }
  function hideTriangle(surfaceIdValue, mesh, t) {
    const g = mesh.geometry;
    if (!g) return false;
    const key = meshKey(mesh) + ':' + t;
    let entry = journal.get(key);
    if (entry && entry.geometry !== g) {
      // the geometry was replaced under the same mesh: the old journal cannot be undone on the new one
      journal.delete(key);
      const set = meshJournal.get(mesh); if (set) set.delete(entry);
      entry = null;
    }
    if (entry) {
      entry.owners.add(surfaceIdValue);
      updateFaceRange(surfaceIdValue, mesh, t);
      return false;
    }
    const indexed = !!g.index;
    let original;
    if (indexed) {
      const I = g.index.array, a = I[t], b = I[t + 1], c = I[t + 2];
      original = [a, b, c];
      I[t] = I[t + 1] = I[t + 2] = a;
      if (g.index.addUpdateRange) g.index.addUpdateRange(t, 3);
      g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position;
      if (!P) return false;
      const xa = P.getX(t), ya = P.getY(t), za = P.getZ(t);
      original = [t, P.getX(t + 1), P.getY(t + 1), P.getZ(t + 1), P.getX(t + 2), P.getY(t + 2), P.getZ(t + 2)];
      P.setXYZ(t + 1, xa, ya, za); P.setXYZ(t + 2, xa, ya, za); P.needsUpdate = true;
    }
    entry = { key, mesh, geometry: g, t, indexed, original, owners: new Set([surfaceIdValue]) };
    journal.set(key, entry);
    let set = meshJournal.get(mesh);
    if (!set) meshJournal.set(mesh, set = new Set());
    set.add(entry);
    updateFaceRange(surfaceIdValue, mesh, t);
    return true;
  }
  function updateFaceRange(surfaceIdValue, mesh, t) {
    const S = surfaces.get(surfaceIdValue); if (!S) return;
    for (const f of S.faces) if (f.mesh === mesh) {
      const start = t, end = t + 3;
      if (!f.first || !f.count) { f.first = start; f.count = 3; }
      else {
        const oldEnd = f.first + f.count;
        f.first = Math.min(f.first, start);
        f.count = Math.max(oldEnd, end) - f.first;
      }
    }
  }
  function restoreTriangle(entry) {
    const g = entry.geometry;
    if (entry.indexed) {
      const I = g.index?.array; if (!I) return;
      I[entry.t] = entry.original[0]; I[entry.t + 1] = entry.original[1]; I[entry.t + 2] = entry.original[2];
      if (g.index.addUpdateRange) g.index.addUpdateRange(entry.t, 3);
      g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position; if (!P) return;
      const o = entry.original;
      // original[0] is t itself; positions of t+1 and t+2 were collapsed to t and are still at t
      P.setXYZ(entry.t + 1, o[1], o[2], o[3]); P.setXYZ(entry.t + 2, o[4], o[5], o[6]); P.needsUpdate = true;
    }
  }
  function releaseOwner(surfaceIdValue) {
    let changed = 0;
    for (const [key, entry] of [...journal]) {
      if (!entry.owners.has(surfaceIdValue)) continue;
      entry.owners.delete(surfaceIdValue);
      if (entry.owners.size === 0) {
        restoreTriangle(entry);
        journal.delete(key);
        const set = meshJournal.get(entry.mesh); if (set) { set.delete(entry); if (!set.size) meshJournal.delete(entry.mesh); }
        changed++;
      }
    }
    return changed;
  }
  function releaseMeshJournal(mesh) {
    const set = meshJournal.get(mesh); if (!set) return;
    for (const entry of [...set]) {
      restoreTriangle(entry);
      journal.delete(entry.key);
    }
    meshJournal.delete(mesh);
  }

  // ---- fallback cutting of registered faces when no geometry module (B) is loaded
  function cutFaces(S, d) {
    if (store.geometry) return;          // geometry module owns cuts/rebuilds when present
    const openings = d.openings || [];
    if (!openings.length) return;
    for (const f of S.faces) {
      const mesh = f.mesh; if (!mesh?.geometry) continue;
      const g = mesh.geometry, P = g.attributes.position; if (!P) continue;
      const I = g.index?.array, count = g.index ? g.index.count : P.count;
      mesh.updateWorldMatrix?.(true, false);
      const mw = mesh.matrixWorld?.elements;
      const wx = (i, ax) => { const v = ax === 0 ? P.getX(i) : ax === 1 ? P.getY(i) : P.getZ(i); if (!mw) return v + (ax === 0 ? mesh.position?.x || 0 : ax === 2 ? mesh.position?.z || 0 : 0); return ax === 0 ? mw[0] * v + mw[4] * (ax === 1 ? 0 : P.getY(i)) + mw[8] * P.getZ(i) + mw[12] : ax === 1 ? mw[1] * v + mw[5] * P.getY(i) + mw[9] * P.getZ(i) + mw[13] : mw[2] * v + mw[6] * P.getY(i) + mw[10] * P.getZ(i) + mw[14]; };
      // simpler world transform for the common identity/translation case
      const at = i => {
        let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        if (mw) {
          const e = mw, X = e[0] * x + e[4] * y + e[8] * z + e[12];
          const Y = e[1] * x + e[5] * y + e[9] * z + e[13];
          const Z = e[2] * x + e[6] * y + e[10] * z + e[14];
          return [X, Y, Z];
        }
        return [x + (mesh.position?.x || 0), y + (mesh.position?.y || 0), z + (mesh.position?.z || 0)];
      };
      const faceW = f.offset || 0, tolW = Math.max(.3, S.thickness * .8);
      for (let t = 0; t + 2 < count; t += 3) {
        const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2;
        const p0 = at(a), p1 = at(b), p2 = at(c);
        const cx = (p0[0] + p1[0] + p2[0]) / 3, cy = (p0[1] + p1[1] + p2[1]) / 3, cz = (p0[2] + p1[2] + p2[2]) / 3;
        const u = uOf(S, cx, cz), w = wOf(S, cx, cz);
        if (u < -.25 || u > S._len + .25 || cy < S.y0 - .25 || cy > S.y1 + .25) continue;
        if (Math.abs(w - faceW) > tolW) continue;
        let inside = false;
        for (const o of openings) if (pointInPoly(u, cy, o.polygon)) { inside = true; break; }
        if (!inside) continue;
        hideTriangle(S.id, mesh, t);
      }
      // triangles already hidden by another owner on this shared mesh: add this surface to their owner count
      const set = meshJournal.get(mesh);
      if (set) for (const entry of [...set]) {
        if (entry.owners.has(S.id)) continue;
        const g2 = mesh.geometry, P2 = g2.attributes?.position, I2 = g2.index?.array;
        if (!P2) continue;
        const ta = entry.indexed ? I2[entry.t] : entry.t;
        const tb = entry.indexed ? I2[entry.t + 1] : entry.t + 1;
        const tc = entry.indexed ? I2[entry.t + 2] : entry.t + 2;
        let ax = P2.getX(ta), ay = P2.getY(ta), az = P2.getZ(ta);
        let bx = entry.indexed ? P2.getX(tb) : entry.original[1];
        let by = entry.indexed ? P2.getY(tb) : entry.original[2];
        let bz = entry.indexed ? P2.getZ(tb) : entry.original[3];
        let cx2 = entry.indexed ? P2.getX(tc) : entry.original[4];
        let cy2 = entry.indexed ? P2.getY(tc) : entry.original[5];
        let cz2 = entry.indexed ? P2.getZ(tc) : entry.original[6];
        if (mw) {
          const e = mw, tx = ax, ty = ay, tz = az;
          const X = e[0] * tx + e[4] * ty + e[8] * tz + e[12], Y = e[1] * tx + e[5] * ty + e[9] * tz + e[13], Z = e[2] * tx + e[6] * ty + e[10] * tz + e[14]; ax = X; ay = Y; az = Z;
          const X2 = e[0] * bx + e[4] * by + e[8] * bz + e[12], Y2 = e[1] * bx + e[5] * by + e[9] * bz + e[13], Z2 = e[2] * bx + e[6] * by + e[10] * bz + e[14]; bx = X2; by = Y2; bz = Z2;
          const X3 = e[0] * cx2 + e[4] * cy2 + e[8] * cz2 + e[12], Y3 = e[1] * cx2 + e[5] * cy2 + e[9] * cz2 + e[13], Z3 = e[2] * cx2 + e[6] * cy2 + e[10] * cz2 + e[14]; cx2 = X3; cy2 = Y3; cz2 = Z3;
        } else {
          ax += mesh.position?.x || 0; ay += mesh.position?.y || 0; az += mesh.position?.z || 0;
          bx += mesh.position?.x || 0; by += mesh.position?.y || 0; bz += mesh.position?.z || 0;
          cx2 += mesh.position?.x || 0; cy2 += mesh.position?.y || 0; cz2 += mesh.position?.z || 0;
        }
        const mx = (ax + bx + cx2) / 3, my = (ay + by + cy2) / 3, mz = (az + bz + cz2) / 3;
        const uu = uOf(S, mx, mz), ww = wOf(S, mx, mz);
        if (uu < -.25 || uu > S._len + .25 || my < S.y0 - .25 || my > S.y1 + .25 || Math.abs(ww - faceW) > tolW) continue;
        if (openings.some(o => pointInPoly(uu, my, o.polygon))) hideTriangle(S.id, mesh, entry.t);
      }
    }
  }
  function pointInPoly(x, y, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function recutAllFaces(S, d) {
    if (store.geometry) return;
    cutFaces(S, d);
  }

  // ---- shared walls and logical splitting
  function ownerPoints(S) {
    const out = [];
    for (const o of S.owners || []) {
      const p = ownerPoint(o);
      if (p) out.push({ owner: o, point: p });
    }
    return out;
  }
  function ownerCentroid(owners) {
    let sx = 0, sz = 0, n = 0;
    for (const o of owners) { const p = ownerPoint(o); if (p) { sx += p[0]; sz += p[1]; n++; } }
    return n ? [sx / n, sz / n] : null;
  }
  function relation(S, T) {
    if (Math.abs(S.y0 - T.y0) > .45) return null;
    if (Math.abs(S.nx * T.nx + S.nz * T.nz) < .985) return null;       // parallel or antiparallel
    const off = (T._ox - S._ox) * S.nx + (T._oz - S._oz) * S.nz;
    if (Math.abs(off) > .65) return null;
    const u1 = uOf(S, T._ox, T._oz), u2 = uOf(S, px(T, T._len), pz(T, T._len));
    const lo = Math.min(u1, u2), hi = Math.max(u1, u2);
    if (Math.min(S._len, hi) - Math.max(0, lo) < .02) return null;
    if (!oppositeSides(S, T)) return null;
    return { off, overlap: Math.min(S._len, hi) - Math.max(0, lo) };
  }
  function oppositeSides(S, T) {
    const dot = S.nx * T.nx + S.nz * T.nz;
    if (S.owners.some(o => T.owners.includes(o))) return dot < -.5;    // same wall, two faces
    const pa = ownerCentroid(S.owners.filter(o => !T.owners.includes(o)));
    const pb = ownerCentroid(T.owners.filter(o => !S.owners.includes(o)));
    if (pa && pb) {
      const sa = (pa[0] - S._ox) * S.nx + (pa[1] - S._oz) * S.nz;
      const sb = (pb[0] - S._ox) * S.nx + (pb[1] - S._oz) * S.nz;
      if (Math.abs(sa) > .02 && Math.abs(sb) > .02 && sa * sb < 0) return true;
      const ta = (pa[0] - T._ox) * T.nx + (pa[1] - T._oz) * T.nz;
      const tb = (pb[0] - T._ox) * T.nx + (pb[1] - T._oz) * T.nz;
      if (Math.abs(ta) > .02 && Math.abs(tb) > .02 && ta * tb < 0) return true;
      return false;
    }
    return dot < -.5;
  }
  function mergeSurfaceList(into, items) {
    for (const o of items) if (o != null && !into.includes(o)) into.push(o);
  }
  function addFacePersistent(S, f) {
    const key = faceKey(f);
    let existing = S.faces.find(e => faceKey(e) === key && (e.mesh === f.mesh || e.mesh === null || f.mesh === null));
    if (existing) {
      if (existing.mesh === null && f.mesh) { existing.mesh = f.mesh; existing.first = f.first; existing.count = f.count; }
      return existing;
    }
    S.faces.push(f);
    return f;
  }
  function mergeInto(S, input) {
    mergeSurfaceList(S.owners, input.owners);
    if (input.kind !== undefined && input.kind !== null && S.kind == null) S.kind = input.kind;
    S.y0 = q(Math.min(S.y0, input.y0)); S.y1 = q(Math.max(S.y1, input.y1));
    for (const at of input.attachments) if (!S.attachments.includes(at)) S.attachments.push(at);
    for (const f of input.faces) { const nf = addFacePersistent(S, normFace(f)); attachFace(S, nf); }
    S.thickness = measureThickness(S.faces);
    indexReset(S);
    if ((revisions.get(S.id) || 0) > 0 && input.faces.some(f => f.mesh)) scheduleRebuild(S.id);
    return S;
  }
  function indexReset(S) {
    // bounds do not change on merge (same canonical footprint), so nothing to re-index unless split created it
    if (!spatialHas(S)) addToIndex(S);
  }
  function spatialHas(S) {
    const set = spatial.get(cellKey(Math.floor(Math.min(S.a[0], S.b[0]) / CELL), Math.floor(Math.min(S.a[1], S.b[1]) / CELL)));
    return !!set && set.has(S.id);
  }
  function createSurfaceFrom(S) {
    const copy = { ...S, owners: [...S.owners], faces: S.faces.map(f => ({ ...f })), attachments: [...S.attachments] };
    surfaces.set(copy.id, copy); addToIndex(copy);
    revisions.set(copy.id, revisions.get(copy.id) || 0);
    for (const f of copy.faces) attachFace(copy, f);
    return copy;
  }

  function splitCluster(newS, related) {
    const all = [newS, ...related];
    const frame = related[0] || newS;
    // project every surface onto the frame line
    const spans = all.map((U, idx) => {
      const a = [U._ox, U._oz], b = [px(U, U._len), pz(U, U._len)];
      const u1 = uOf(frame, a[0], a[1]), u2 = uOf(frame, b[0], b[1]);
      return { U, idx, lo: Math.min(u1, u2), hi: Math.max(u1, u2) };
    });
    const points = [];
    for (const s of spans) { points.push(qcm(s.lo), qcm(s.hi)); }
    points.sort((a, b) => a - b);
    const breaks = [];
    for (const p of points) if (!breaks.length || p - breaks[breaks.length - 1] > .5) breaks.push(p);
    // elementary spans, grouped when the same active set continues
    const groups = [];
    for (let i = 0; i + 1 < breaks.length; i++) {
      const lo = breaks[i] / 100, hi = breaks[i + 1] / 100, mid = (lo + hi) / 2;
      if (hi - lo < .005) continue;
      const active = spans.filter(s => s.lo <= mid + 1e-6 && s.hi >= mid - 1e-6).map(s => s.U);
      if (!active.length) continue;
      const sig = active.map(U => U.id).sort().join('|');
      const last = groups[groups.length - 1];
      if (last && last.sig === sig && Math.abs(last.hi - lo) < .011) { last.hi = hi; last.active = active; }
      else groups.push({ lo, hi, active, sig });
    }
    // remember old surfaces and their damage / mesh refs before replacing
    const olds = [...new Set(groups.flatMap(g => g.active))].filter(U => U !== newS || surfaces.has(U.id));
    const oldData = olds.map(U => ({
      U, damage: damages.get(U.id), rev: revisions.get(U.id) || 0,
      faces: U.faces.map(f => ({ ...f })), owners: [...U.owners], attachments: [...U.attachments],
    }));
    // remove old registered surfaces (newS itself is not in the store yet)
    for (const U of olds) {
      if (surfaces.get(U.id) === U) { removeFromIndex(U); surfaces.delete(U.id); damages.delete(U.id); revisions.delete(U.id); }
    }
    for (const od of oldData) {
      // detach old faces from meshRefs (they will be re-attached to new spans)
      for (const f of od.U.faces) {
        if (!f.mesh) continue;
        const map = meshRefs.get(f.mesh); if (!map) continue;
        map.delete(od.U.id); if (!map.size) meshRefs.delete(f.mesh);
      }
    }
    const created = [];
    for (const g of groups) {
      const active = g.active;
      const owners = [];
      let y0 = Infinity, y1 = -Infinity, kind = active[0].kind, role = active.length > 1 ? 'shared' : active[0].role || 'wall';
      for (const U of active) {
        mergeSurfaceList(owners, U.owners);
        y0 = Math.min(y0, U.y0); y1 = Math.max(y1, U.y1);
        if (U.kind != null) kind = U.kind;
      }
      const A = [px(frame, g.lo), pz(frame, g.lo)], B = [px(frame, g.hi), pz(frame, g.hi)];
      const id = surfaceId(A, B, y0, role);
      const line = canonicalLine(A, B);
      const S = {
        id, owners, kind, a: line.A, b: line.B, nx: line.nx, nz: line.nz,
        thickness: FALLBACK_THICK, y0: q(y0), y1: q(y1), faces: [], attachments: [], role,
        minPower: Math.min(...active.map(U => U.minPower ?? 0)),
        _tx: line.tx, _tz: line.tz, _len: line.len, _ox: line.A[0], _oz: line.A[1],
      };
      const attachments = [];
      for (const U of active) {
        for (const at of U.attachments) if (!attachments.includes(at)) attachments.push(at);
        for (const f of U.faces) { const nf = normFace(f); addFacePersistent(S, nf); }
      }
      S.attachments = attachments;
      S.thickness = measureThickness(S.faces);
      surfaces.set(id, S); addToIndex(S); revisions.set(id, 0);
      for (const f of S.faces) attachFace(S, f);
      created.push(S);
    }
    // migrate damage records from old surfaces to the span where their last hit lies (fallback: midpoint)
    for (const od of oldData) {
      const d = od.damage, oldU = od.U;
      let hx, hz;
      if (d && d.events && d.events.length) {
        const last = d.events[d.events.length - 1];
        const u = last.u ?? oldU._len / 2;
        hx = oldU._ox + oldU._tx * u; hz = oldU._oz + oldU._tz * u;
      } else { hx = oldU._ox + oldU._tx * oldU._len / 2; hz = oldU._oz + oldU._tz * oldU._len / 2; }
      const fu = uOf(frame, hx, hz);
      let target = null, bestD = Infinity;
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        if (fu >= g.lo - .02 && fu <= g.hi + .02) { const dd = Math.abs(fu - (g.lo + g.hi) / 2); if (!target || dd < bestD) { target = created[i]; bestD = dd; } }
      }
      if (!target) {
        for (let i = 0; i < groups.length; i++) {
          const c = (groups[i].lo + groups[i].hi) / 2, dd = Math.abs(fu - c);
          if (dd < bestD) { bestD = dd; target = created[i]; }
        }
      }
      if (target) {
        // remap journal owners of the old surface to the span that now holds its damage
        for (const entry of journal.values()) {
          if (entry.owners.delete(oldU.id)) entry.owners.add(target.id);
        }
        if (d && (d.total > 0 || d.hits > 0)) {
          const td = ensureDamage(target);
          td.total += d.total || 0; td.raw += d.raw || 0; td.hits += d.hits || 0;
          td.events.push(...(d.events || []));
          const usePeak = (d.lastAt ?? -Infinity) >= td.lastAt;
          td.lastAt = Math.max(td.lastAt, d.lastAt ?? -Infinity);
          if (usePeak) td.lastPeak = d.lastPeak || 0;
          // carry destroyed cells across the different local origins by sampling their world centres
          if (d.grid) {
            if (!td.grid) td.grid = surfaceGrid(target);
            const og = d.grid, ng = td.grid;
            for (let j = 0; j < og.nr; j++) for (let i = 0; i < og.nc; i++) {
              const k = j * og.nc + i; if (!og.gone[k]) continue;
              const u = (i + .5) * og.du, y = og.Y0 + (j + .5) * og.dy;
              const wx = oldU._ox + oldU._tx * u, wz = oldU._oz + oldU._tz * u;
              const nu = uOf(target, wx, wz), ny = y;
              if (nu < 0 || nu > target._len || ny < target.y0 || ny > target.y1) continue;
              const ni = clamp(Math.floor(nu / ng.du), 0, ng.nc - 1), nj = clamp(Math.floor((ny - ng.Y0) / ng.dy), 0, ng.nr - 1);
              const nk = nj * ng.nc + ni;
              ng.dmg[nk] = Math.max(ng.dmg[nk], og.dmg[k]);
              ng.gone[nk] = Math.max(ng.gone[nk], og.gone[k]);
            }
          }
          td.openings = openingsFromGrid(target, td.grid);
          td.revision = revisions.get(target.id) || 0;
          if (td.total > 0) revisions.set(target.id, (revisions.get(target.id) || 0) + 1);
        }
        if (od.rev > (revisions.get(target.id) || 0)) revisions.set(target.id, od.rev);
      }
    }
    // ensure newly created spans cut existing damage
    for (const S of created) {
      const d = ensureDamage(S);
      if (d.total > 0) { cutFaces(S, d); scheduleRebuild(S.id); }
    }
    // pick the span covering the newly registered surface's midpoint
    const mu = uOf(frame, newS._ox + newS._tx * newS._len / 2, newS._oz + newS._tz * newS._len / 2);
    let result = null, bestD = Infinity;
    for (let i = 0; i < groups.length; i++) {
      const c = (groups[i].lo + groups[i].hi) / 2, dd = Math.abs(mu - c);
      if (mu >= groups[i].lo - .02 && mu <= groups[i].hi + .02 && (!result || dd < bestD)) { result = created[i]; bestD = dd; }
    }
    if (!result) result = created[0] || null;
    return result;
  }
  // ---- register / unregister
  store.register = function (input) {
    if (!input) return null;
    const S = normSurface(input);
    const existing = surfaces.get(S.id);
    if (existing) return mergeInto(existing, S);
    // nearby existing surfaces on this floor that share the line (within 65 cm, parallel, overlapping, opposite footprints)
    const nearIds = new Set();
    const mx = S._ox + S._tx * S._len / 2, mz = S._oz + S._tz * S._len / 2, r = S._len / 2 + 1;
    for (let i = Math.floor((mx - r) / CELL); i <= Math.floor((mx + r) / CELL); i++)
      for (let j = Math.floor((mz - r) / CELL); j <= Math.floor((mz + r) / CELL); j++) {
        const set = spatial.get(cellKey(i, j));
        if (set) for (const id of set) if (id !== S.id) nearIds.add(id);
      }
    const related = [];
    for (const id of nearIds) { const T = surfaces.get(id); if (T && relation(S, T)) related.push(T); }
    if (!related.length) return createSurfaceFrom(S);
    return splitCluster(S, related);
  };

  store.unregister = function (meshOrId) {
    if (!meshOrId) return false;
    if (typeof meshOrId === 'string') {
      // free the temporary geometry references of a surface, keeping its persistent data and damage
      const S = surfaces.get(meshOrId); if (!S) return false;
      for (const f of S.faces) if (f.mesh) {
        const map = meshRefs.get(f.mesh); if (map) { map.delete(S.id); if (!map.size) meshRefs.delete(f.mesh); }
        f.mesh = null;
      }
      return true;
    }
    // streaming releases a loaded mesh: put its triangles back (byte-identical) and drop its temporary refs;
    // the damage itself stays in the store, ready to be rebuilt on the next mesh that loads.
    releaseMeshJournal(meshOrId);
    detachMeshFaces(meshOrId);
    return true;
  };

  // ---- queries
  store.get = id => surfaces.get(typeof id === 'object' ? id?.id : id) || null;
  store.damage = id => {
    const sid = typeof id === 'object' ? id?.id : id;
    const d = damages.get(sid);
    if (d) return d;
    const S = surfaces.get(sid);
    return S ? ensureDamage(S) : null;
  };
  store.all = () => [...surfaces.values()];
  store.openings = id => damages.get(typeof id === 'object' ? id?.id : id)?.openings || [];
  store.near = function (x, z, radius = 0) {
    const out = new Map();
    for (let i = Math.floor((x - radius) / CELL); i <= Math.floor((x + radius) / CELL); i++)
      for (let j = Math.floor((z - radius) / CELL); j <= Math.floor((z + radius) / CELL); j++) {
        const set = spatial.get(cellKey(i, j));
        if (!set) continue;
        for (const id of set) {
          if (out.has(id)) continue;
          const S = surfaces.get(id); if (!S) continue;
          if (segDistance(x, z, S) <= radius + S.thickness + .001) out.set(id, S);
        }
      }
    return [...out.values()];
  };
  store.journalSize = () => journal.size;
  store.journalOwners = (mesh, t) => {
    const e = journal.get(meshKey(mesh) + ':' + t); return e ? [...e.owners] : [];
  };
  store.onRestore = fn => { if (typeof fn === 'function') restoreListeners.push(fn); return () => { const i = restoreListeners.indexOf(fn); if (i >= 0) restoreListeners.splice(i, 1); }; };

  // ---- hits and damage computation
  function normalizeHit(S, event) {
    const raw = event.hit || {};
    let x = raw.x, y = raw.y, z = raw.z;
    if (!Number.isFinite(y)) y = Number.isFinite(event.up) ? S.y0 + event.up : (S.y0 + S.y1) / 2;
    if (!Number.isFinite(x) || !Number.isFinite(z)) { x = undefined; z = undefined; }
    let t;
    if (Number.isFinite(x) && Number.isFinite(z)) {
      t = clamp(uOf(S, x, z) / S._len, 0, 1);
    } else if (Number.isFinite(raw.t)) {
      t = clamp(raw.t, 0, 1);
      x = px(S, t * S._len); z = pz(S, t * S._len);
    } else {
      t = .5; x = px(S, t * S._len); z = pz(S, t * S._len);
    }
    let nx = raw.nx, ny = raw.ny, nz = raw.nz;
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) { nx = S.nx; nz = S.nz; }
    if (!Number.isFinite(ny)) ny = 0;
    const owner = raw.owner ?? event.surfaceId ?? event.surface?.id ?? S.id;
    const id = raw.id ?? `${event.id ?? 'e'}:${S.id}`;
    return { id, kind: raw.kind ?? 'wall', t, x, y, z, nx, ny, nz, owner };
  }
  function resolveTargets(event) {
    if (event.surfaceId) { const S = surfaces.get(event.surfaceId); return S ? [S] : []; }
    if (event.surface) { const S = surfaces.get(event.surface.id) || event.surface; return surfaces.get(S.id) ? [S] : []; }
    const hit = event.hit || {};
    if (typeof hit.owner === 'string' && surfaces.has(hit.owner)) return [surfaces.get(hit.owner)];
    if (hit.owner && hit.owner.id && surfaces.has(hit.owner.id)) return [surfaces.get(hit.owner.id)];
    if (Number.isFinite(hit.x) && Number.isFinite(hit.z)) {
      const list = store.near(hit.x, hit.z, Math.max(.65, event.radius ?? .8));
      if (!list.length) return [];
      if (list.length === 1) return list;
      // choose the closest surface (ties by id for determinism)
      let best = null, bd = Infinity;
      for (const S of list) {
        const d = segDistance(hit.x, hit.z, S);
        if (Number.isFinite(hit.y) && (hit.y < S.y0 - .3 || hit.y > S.y1 + .3)) continue;
        if (d < bd - 1e-6 || (Math.abs(d - bd) <= 1e-6 && (!best || S.id < best.id))) { bd = d; best = S; }
      }
      return best ? [best] : [];
    }
    return [];
  }
  function applyGridDamage(S, d, hit, structural, radius, blast) {
    if (!d.grid) d.grid = surfaceGrid(S);
    const g = d.grid, { nc, nr, du, dy, Y0, gone, dmg } = g;
    const u = hit.t * S._len, y = hit.y;
    const rx = Math.max(.12, radius), ry = Math.max(.12, radius);
    const reach = Math.max(rx, ry) * 2.3 + .4;
    for (let j = 0; j < nr; j++) {
      const cy = Y0 + (j + .5) * dy;
      if (Math.abs(cy - y) > reach) continue;
      if (cy < S.y0 || cy > S.y1) continue;
      for (let i = 0; i < nc; i++) {
        const cu = (i + .5) * du;
        if (Math.abs(cu - u) > reach) continue;
        const dd = Math.hypot((cu - u) / rx, (cy - y) / ry);
        const f = clamp(1 - dd * dd * dd * dd, 0, 1);
        if (f <= 0) continue;
        const k = j * nc + i;
        dmg[k] += structural / 26000 * f;
        if (dmg[k] > (g.glass[k] ? .16 : 1)) gone[k] = 2;
        else if (dmg[k] > .72 && !g.glass[k]) gone[k] = 1;
      }
    }
  }
  function lostAttachments(S, d, openings) {
    const lost = [];
    for (const at of S.attachments || []) {
      if (!at || at.lost) continue;
      let u, y;
      if (Number.isFinite(at.u) && Number.isFinite(at.y)) { u = at.u; y = at.y; }
      else if (Number.isFinite(at.x) && Number.isFinite(at.z)) { u = uOf(S, at.x, at.z); y = at.y ?? 0; }
      else continue;
      if (u < -0.05 || u > S._len + .05) continue;
      if (openings.some(o => pointInPoly(u, y, o.polygon))) { at.lost = true; lost.push(at); }
    }
    return lost;
  }

  // ---- transactions
  store.commit = function (event) {
    if (!event) return { applied: false };
    const targets = resolveTargets(event);
    if (!targets.length) return { applied: false, reason: 'no-surface' };
    const powerRaw = Number.isFinite(event.power) ? event.power
      : (event.mass || 1000) * (event.speed || 0);
    const blast = !!event.blast;
    const boost = blast ? BLAST_BOOST : 1;
    const radius = Number.isFinite(event.radius) ? event.radius : 1.0;
    const time = Number.isFinite(event.time) ? event.time : nowSec();
    const eventId = event.id ?? `auto-${++eventSeq}`;
    const results = [];
    for (const S of targets) {
      const key = `${eventId}|${S.id}`;
      if (dedup.has(key)) { store.stats.duplicate++; results.push({ applied: false, duplicate: true, id: S.id, revision: revisions.get(S.id) || 0 }); continue; }
      const oldRev = revisions.get(S.id) || 0;
      const oldDamage = ensureDamage(S);
      // temporary copies: a failed commit leaves the published state untouched
      const tempGrid = cloneGrid(oldDamage.grid);
      const temp = {
        ...oldDamage, grid: tempGrid, openings: [...oldDamage.openings], lost: [...oldDamage.lost],
        events: [...oldDamage.events],
      };
      // peak accounting (same rule as the old strike: repeated reports within .45 s only add the peak increase)
      let deltaRaw;
      if (time - oldDamage.lastAt < PEAK_WINDOW) {
        deltaRaw = Math.max(0, powerRaw - oldDamage.lastPeak);
        temp.lastPeak = Math.max(oldDamage.lastPeak, powerRaw);
      } else {
        deltaRaw = powerRaw; temp.lastPeak = powerRaw;
      }
      temp.lastAt = time;
      const structural = deltaRaw * boost;
      const minPower = S.minPower ?? 0;
      if (deltaRaw < minPower) {
        // still remember the peak, as the old code did, but nothing changes on the wall
        oldDamage.lastAt = time; oldDamage.lastPeak = temp.lastPeak;
        dedup.set(key, true);
        results.push({ applied: false, below: true, id: S.id, revision: oldRev, deltaRaw, structural: 0 });
        continue;
      }
      const hit = normalizeHit(S, event);
      if (structural > 0) {
        // 1. damage on the existing Wall grid
        applyGridDamage(S, temp, hit, structural, radius, blast);
        // 2. spaces: deterministic floor plan made on first damage, only reached spaces get meshes/furniture
        try { store.spaces?.ensure?.(S, hit); } catch (err) { store.stats.failed++; results.push({ applied: false, error: err, id: S.id, revision: oldRev }); continue; }
        // 3. openings and lost supports (attachments)
        temp.openings = openingsFromGrid(S, temp.grid);
        temp.lost = [...oldDamage.lost, ...lostAttachments(S, temp, temp.openings)];
        temp.total = (oldDamage.total || 0) + structural;
        temp.raw = (oldDamage.raw || 0) + deltaRaw;
        temp.hits = (oldDamage.hits || 0) + 1;
        temp.events.push({ id: eventId, power: deltaRaw, raw: powerRaw, structural, blast, t: hit.t, x: hit.x, y: hit.y, z: hit.z, u: hit.t * S._len, at: time });
      }
      // 4. prepare meshes and collisions before publishing; errors discard the temporary result
      const nextRev = oldRev + 1;
      temp.revision = nextRev;
      // snapshot the previous state in case a hook/geometry throws mid-way
      const previous = { ...oldDamage, events: oldDamage.events, openings: oldDamage.openings, lost: oldDamage.lost };
      try {
        // publish the new revision atomically to the surface/damage maps
        damages.set(S.id, temp);
        revisions.set(S.id, nextRev);
        temp.openings = temp.openings.map(o => ({ ...o, surfaceId: S.id }));
        // fallback journal cuts (when B is not loaded); with B loaded geometry.rebuild is scheduled
        if (structural > 0 || oldDamage.openings.length) {
          if (store.geometry?.rebuild) scheduleRebuild(S.id);
          else cutFaces(S, temp);
        }
        // 5. publish the same revision to B/C if they are present
        try { store.spaces?.sync?.([S.id]); } catch (err) { throw err; }
      } catch (err) {
        store.stats.failed++;
        damages.set(S.id, previous);
        revisions.set(S.id, oldRev);
        results.push({ applied: false, error: err, id: S.id, revision: oldRev });
        continue;
      }
      dedup.set(key, true);
      store.stats.commits++;
      // 6. debris, stats and audio go out once per event id
      const emitOnce = !emitted.has(eventId);
      if (emitOnce) emitted.add(eventId);
      results.push({ applied: true, id: S.id, revision: nextRev, total: temp.total, deltaRaw, structural, openings: temp.openings, lost: temp.lost, emit: emitOnce });
    }
    return results.length === 1 ? results[0] : { applied: results.some(r => r.applied), results };
  };

  // ---- deferred rebuilds (workQueue): stale revisions and errors discard their temporary results
  function discardResult(result) {
    if (!result) return;
    try { if (typeof result.discard === 'function') result.discard(); else if (typeof result.dispose === 'function') result.dispose(); } catch {}
  }
  function closeRebuildState(state, discard) {
    if (!state) return;
    const it = state.iterator; state.iterator = null;
    if (it && typeof it.return === 'function') { try { it.return(); } catch {} }
    if (discard && state.result) { discardResult(state.result); state.result = null; }
  }
  function scheduleRebuild(id) {
    const gen = revisions.get(id) || 0;
    const prev = rebuildState.get(id);
    if (prev) closeRebuildState(prev, true);
    rebuilds.schedule(id, gen, () => (function* () {
      const state = { gen, iterator: null, result: null };
      rebuildState.set(id, state);
      const S = surfaces.get(id);
      if (!S || (revisions.get(id) || 0) !== gen) { if (rebuildState.get(id) === state) rebuildState.delete(id); return; }
      const d = damages.get(id);
      if (!d) { if (rebuildState.get(id) === state) rebuildState.delete(id); return; }
      const snapshot = structuredCloneSafe(d);
      let result = null;
      try {
        if (store.geometry?.rebuild) {
          const r = store.geometry.rebuild(S, snapshot);
          let stale = false;
          if (r && typeof r.next === 'function') {
            state.iterator = r;
            for (;;) {
              if (!surfaces.has(id) || (revisions.get(id) || 0) !== gen) { stale = true; break; }
              const step = r.next();
              if (step.done) { result = step.value; state.iterator = null; break; }
              yield;
            }
          } else { result = r; yield; }
          if (stale) { store.stats.stale++; closeRebuildState(state, true); return; }
          state.result = result;
          if (!surfaces.has(id) || (revisions.get(id) || 0) !== gen) { store.stats.stale++; closeRebuildState(state, true); return; }
          if (result && typeof result.commit === 'function') result.commit();
          else if (result && typeof result.apply === 'function') result.apply();
          state.result = null;
        } else {
          yield;
          if (!surfaces.has(id) || (revisions.get(id) || 0) !== gen) { store.stats.stale++; return; }
          const cur = damages.get(id);
          if (cur) recutAllFaces(S, cur);
        }
      } catch (err) {
        store.stats.failed++;
        closeRebuildState(state, true);
      } finally {
        if (rebuildState.get(id) === state) rebuildState.delete(id);
      }
    })());
  }
  function structuredCloneSafe(d) {
    // damage holds typed arrays and plain records only
    return {
      ...d, openings: (d.openings || []).map(o => ({ ...o, polygon: o.polygon.map(p => [...p]) })),
      events: (d.events || []).map(e => ({ ...e })),
      lost: [...(d.lost || [])],
      grid: d.grid ? cloneGrid(d.grid) : null,
    };
  }
  store.rebuild = function (id) {
    const sid = typeof id === 'object' ? id?.id : id;
    if (!surfaces.has(sid)) return false;
    scheduleRebuild(sid);
    return true;
  };
  store.update = function () { return rebuilds.update(); };
  store.flush = function (max = 10000) {
    let n = 0;
    while (rebuilds.pending && n++ < max) rebuilds.update();
    return n;
  };
  store.pending = () => rebuilds.pending;

  // ---- restore (mend): atomic over all requested ids, triangles only when their last owner goes
  store.restore = function (ids) {
    let list;
    if (ids == null) list = [...surfaces.keys()].filter(id => (damages.get(id)?.hits || 0) > 0);
    else if (typeof ids === 'string' || typeof ids === 'number') list = [ids];
    else if (typeof ids[Symbol.iterator] === 'function') list = [...ids];
    else list = [ids?.id].filter(Boolean);
    const restored = [];
    for (const rawId of list) {
      const sid = typeof rawId === 'object' ? rawId.id : rawId;
      const S = surfaces.get(sid); if (!S) continue;
      const oldRev = revisions.get(sid) || 0;
      const nextRev = oldRev + 1;
      const st = rebuildState.get(sid);
      if (st) { closeRebuildState(st, true); rebuildState.delete(sid); }
      rebuilds.cancel(sid);
      // remove this owner from the triangle journal; only the last owner restores the original bytes
      releaseOwner(sid);
      // clear lost attachments
      for (const at of S.attachments || []) if (at && at.lost) at.lost = false;
      // keep a clean damage record with the new revision so any in-flight rebuild is stale
      damages.set(sid, emptyDamage(S, nextRev));
      revisions.set(sid, nextRev);
      try { store.geometry?.restore?.(S); } catch (err) { store.stats.failed++; }
      restored.push(sid);
    }
    if (restored.length) {
      try { store.spaces?.sync?.(restored); } catch {}
      store.stats.restored += restored.length;
      for (const fn of [...restoreListeners]) { try { fn(restored); } catch {} }
    }
    return restored;
  };

  // ---- mend: repair atomic groups of owners only when every one of them is far and out of sight (far comes from layers/mend.js)
  store.mend = function (far) {
    if (typeof far !== 'function') return [];
    const damaged = [...surfaces.values()].filter(S => (damages.get(S.id)?.hits || 0) > 0);
    if (!damaged.length) return [];
    const window = new Map(); // owner -> needs check
    const ok = new Map();
    for (const S of damaged) {
      const pts = ownerPoints(S);
      const [mx, mz] = midOf(S);
      let good = far(mx, mz);
      if (good && pts.length) for (const { owner, point } of pts) if (!far(point[0], point[1])) { good = false; break; }
      // same building's breaches stay together (they overlap)
      const key = S.owners.length ? S.owners : null;
      ok.set(S.id, good);
      if (key) for (const o of key) {
        if (!window.has(o)) window.set(o, []);
        window.get(o).push(S.id);
      }
    }
    // if any surface of an owner is still visible, none of that owner's surfaces is restored
    for (const [o, ids] of window) {
      let all = true;
      for (const id of ids) if (!ok.get(id)) { all = false; break; }
      if (!all) for (const id of ids) ok.set(id, false);
    }
    const ids = damaged.filter(S => ok.get(S.id)).map(S => S.id);
    if (!ids.length) return [];
    return store.restore(ids);
  };

  return store;
}
