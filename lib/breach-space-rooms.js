// Bridge between block C (lib/breach-spaces.js plans, spaces and shared slabs) and the visible rooms of
// lib/breach-room.js. Rooms are built lazily from the deterministic plan when a wall or a slab of the building is
// actually damaged; floor and ceiling meshes are registered as faces of the shared Slab records so block B cuts
// them with the same holes (and restores them byte-identically), the room walls are cut by the same store openings,
// and each furnished prop stays physical.
import * as THREE from 'three';
import { buildSpaceRoom, buildSpaceWalls, furnishSpace, buildSpaceDoor, PARTITION, OUTER, soil } from './breach-room.js';
import { pointInRings, buildingId } from './breach-spaces.js';

const DOOR_SWING = 1.85;              // radians the leaf turns around its hinge when opened

// ---- polygon overlap (holes vs rooms, openings vs walls) --------------------------------------
// A hole or opening only has a few outline points: testing its vertices and centroid is not enough when a long
// oblique strip crosses several rooms without containing any of their centres. These helpers test the actual
// outlines (containment on either side plus inclusive segment intersections) so no intersected room is skipped.
function normalizedRings(poly) {
  if (!Array.isArray(poly) || !poly.length) return [];
  if (typeof poly[0]?.[0] === 'number') return poly.length >= 3 ? [poly] : [];
  if (Array.isArray(poly[0]) && Array.isArray(poly[0][0]) && typeof poly[0][0][0] === 'number')
    return poly.filter(r => Array.isArray(r) && r.length >= 3);
  return [];
}
function onSegment(a, c, p, eps) {
  return p[0] >= Math.min(a[0], c[0]) - eps && p[0] <= Math.max(a[0], c[0]) + eps &&
    p[1] >= Math.min(a[1], c[1]) - eps && p[1] <= Math.max(a[1], c[1]) + eps;
}
function segmentsCross(a, b, c, d) {
  const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
  const eps = 1e-7;
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) return true;
  if (Math.abs(d1) <= eps && onSegment(c, d, a, 1e-6)) return true;
  if (Math.abs(d2) <= eps && onSegment(c, d, b, 1e-6)) return true;
  if (Math.abs(d3) <= eps && onSegment(a, b, c, 1e-6)) return true;
  if (Math.abs(d4) <= eps && onSegment(a, b, d, 1e-6)) return true;
  return false;
}
function ringsOverlap(polyA, polyB) {
  const ra = normalizedRings(polyA), rb = normalizedRings(polyB);
  if (!ra.length || !rb.length) return false;
  for (const a of ra) for (const b of rb) {
    for (const p of a) if (pointInRings(p[0], p[1], b)) return true;
    for (const p of b) if (pointInRings(p[0], p[1], a)) return true;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const a0 = a[j], a1 = a[i];
      for (let k = 0, l = b.length - 1; k < b.length; l = k++) {
        if (segmentsCross(a0, a1, b[l], b[k])) return true;
      }
    }
  }
  return false;
}
function polygonRectOverlap(poly, u0, u1, v0, v1) {
  if (u1 - u0 < 1e-6 || v1 - v0 < 1e-6) return false;
  const rect = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const rings = normalizedRings(poly);
  if (!rings.length) return false;
  // outer ring is enough to know whether the opening reaches the rectangle
  return ringsOverlap(rings[0], rect);
}
function surfaceBuildingKeys(S) {
  const keys = new Set();
  const add = v => { if (v == null) return; if (typeof v === 'string') keys.add(v); else if (Array.isArray(v?.p)) keys.add(buildingId(v)); };
  if (!S) return keys;
  add(S.buildingRef); add(S.building);
  if (Array.isArray(S.owners)) for (const o of S.owners) add(o); else add(S.owner);
  return keys;
}

const SHOCK_SLABS = 3;      // floors and ceilings one blast may hole

// A ragged round hole of radius r at (u, y) on a partition len long between y0 and y1; slivers too thin to stand go too.
export function blastRing(u, y, r, len, y0, y1, seed) {
  let u0 = Math.max(0, u - r), u1 = Math.min(len, u + r), v0 = Math.max(y0, y - r), v1 = Math.min(y1, y + r);
  if (u1 - u0 < .35 || v1 - v0 < .35) return null;
  const snap = (v, lo, hi, low, high) => v - lo < low ? lo : hi - v < high ? hi : v, ring = [];
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2, k = 1 + .16 * Math.sin(a * 5 + seed) + .1 * Math.sin(a * 9 + seed * 2.3);
    const p = [snap(Math.max(0, Math.min(len, u + Math.cos(a) * r * k)), 0, len, .28, .28), snap(Math.max(y0, Math.min(y1, y + Math.sin(a) * r * k)), y0, y1, .25, .3)];
    const last = ring[ring.length - 1]; if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > .02) ring.push(p);
  }
  return ring.length > 2 ? ring : null;
}

export function createSpaceRooms(ctx, store, spaces, geometry, materials, hooks = {}) {
  const rooms = new Map();            // space id -> room record
  const holeFns = new Map();          // space id -> predicate registered in geo.holes
  const seenOpenings = new Map();     // surface id -> signature of damage openings already reported
  const recordsByBuilding = new Map(); // building key -> Set(record id) index: no global store scans on restore
  const doorMeshes = new Map();       // door id -> { group, pivot, door, building }
  let doorsRoot = null;
  const stats = { rooms: 0, props: 0, rebuilt: 0, doors: 0 };
  // One blast asks for the same walls again and again (every surface, partner and nested sync): while spaces.sync runs
  // they are only noted, and each room draws them once when the outermost sync ends, before anything is rendered.
  let batch = 0;
  const stale = new Set();           // rooms whose walls wait for the end of the sync

  function keyOfRecord(S) {
    if (!S) return null;
    if (S.buildingRef && Array.isArray(S.buildingRef.p)) return buildingId(S.buildingRef);
    if (S.building && typeof S.building === 'object' && Array.isArray(S.building.p)) return buildingId(S.building);
    if (typeof S.building === 'string') return S.building;
    if (Array.isArray(S.owners)) for (const o of S.owners) { if (typeof o === 'string') return o; if (o && Array.isArray(o.p)) return buildingId(o); }
    return null;
  }
  function noteRecord(id, key) {
    if (!id || !key) return;
    let set = recordsByBuilding.get(key);
    if (!set) recordsByBuilding.set(key, set = new Set());
    set.add(id);
  }
  function buildingKey(spaceOrBuilding) {
    const b = spaces.buildingFor(spaceOrBuilding);
    return b ? buildingId(b) : (spaceOrBuilding?.building || null);
  }

  // Every built room opens the ground of its building (geo.inBuilding), which walkers and birds ask many times a frame:
  // one predicate over a grid, never one per room, or the game slows down with every room that is broken open.
  const HOLE_CELL = 8, holeGrid = new Map();
  const holeKey = (i, j) => (i + 32768) * 65536 + j + 32768;
  const inOpenRoom = (x, z) => {
    const list = holeGrid.get(holeKey(Math.floor(x / HOLE_CELL), Math.floor(z / HOLE_CELL)));
    if (list) for (let n = 0; n < list.length; n++) if (rooms.has(list[n].id) && pointInRings(x, z, list[n].polygon)) return true;
    return false;
  };
  function addHolePredicate(space) {
    if (!ctx.geo) return;
    if (!Array.isArray(ctx.geo.holes)) ctx.geo.holes = [];
    if (holeFns.has(space.id)) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const ring of normalizedRings(space.polygon)) for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (!(x1 - x0 < 500 && z1 - z0 < 500)) return;      // no outline, or a broken one
    const keys = [];
    for (let i = Math.floor(x0 / HOLE_CELL); i <= Math.floor(x1 / HOLE_CELL); i++) for (let j = Math.floor(z0 / HOLE_CELL); j <= Math.floor(z1 / HOLE_CELL); j++) {
      const k = holeKey(i, j); keys.push(k);
      const list = holeGrid.get(k); if (list) list.push(space); else holeGrid.set(k, [space]);
    }
    holeFns.set(space.id, { space, keys });
    if (!ctx.geo.holes.includes(inOpenRoom)) ctx.geo.holes.push(inOpenRoom);
  }
  function removeHolePredicate(spaceId) {
    const entry = holeFns.get(spaceId); if (!entry) return;
    holeFns.delete(spaceId);
    for (const k of entry.keys) {
      const list = holeGrid.get(k), i = list?.indexOf(entry.space) ?? -1;
      if (i >= 0) list.splice(i, 1);
      if (list && !list.length) holeGrid.delete(k);
    }
    const list = ctx.geo?.holes; if (holeFns.size || !Array.isArray(list)) return;
    const i = list.indexOf(inOpenRoom); if (i >= 0) list.splice(i, 1);
  }

  function registerSlabFace(slab, mesh) {
    if (!mesh || !slab || !geometry?.registerSlabFace) return;
    const count = mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count;
    try { geometry.registerSlabFace(slab, { mesh, first: 0, count, offset: 0, material: mesh.material, role: 'slab' }); } catch (err) { /* keep room visible even if registration fails */ }
  }

  // The part of an outline between two ends of its surface (clipped, not squashed: squashed points pile up on the end
  // and the triangulation then takes away more wall than the outline does).
  function clipU(ring, lo, hi) {
    for (const [at, sign] of [[lo, 1], [hi, -1]]) {
      const out = [];
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length], a = (p[0] - at) * sign, b = (q[0] - at) * sign;
        if (a >= 0) out.push(p);
        if (a >= 0 !== b >= 0) out.push([at, p[1] + (q[1] - p[1]) * a / (a - b)]);
      }
      ring = out;
    }
    return ring;
  }

  // Openings of the store/surfaces along one polygon edge, in the room wall local frame [u, y].
  function openingsAlongEdge(space, a, b, floorY, ceilY) {
    const out = [];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    if (L < .05) return out;
    const etx = dx / L, etz = dz / L, enx = -etz, enz = etx;
    const bld = spaces.buildingFor(space);
    const plan = bld ? spaces.planFor(bld, space.floor) : null;
    const roomKey = bld ? buildingId(bld) : (space.building || null);
    const seen = new Set(), cands = [];
    if (plan?.boundaries) for (const s of plan.boundaries) if (s?.id && !seen.has(s.id)) { seen.add(s.id); cands.push(s); }
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    // A partition is drawn with exactly what cuts its collision: the holes of the surfaces that lie on its own line, each
    // within that surface's own ends. Only an outside wall takes them from the facade standing a little further out.
    const partition = insetFor(space, a, b).partition, reach = partition ? .08 : .62;
    if (typeof store?.near === 'function') {
      for (const s of store.near(mx, mz, L / 2 + 1.5)) {
        if (!s || !s.id || seen.has(s.id) || s._isSlab || !s.a || !s.b) continue;
        seen.add(s.id); cands.push(s);
      }
    }
    for (const cand of cands) {
      const S = store?.get?.(cand.id) || cand;
      if (!S || !S.a || !S.b) continue;
      // Never borrow an opening from a neighbouring unrelated building whose wall merely runs close by.
      if (roomKey) {
        const keys = surfaceBuildingKeys(S);
        if (keys.size && !keys.has(roomKey)) continue;
      }
      const sdx = S.b[0] - S.a[0], sdz = S.b[1] - S.a[1], sl = Math.hypot(sdx, sdz);
      if (sl < .05) continue;
      if (Math.abs(etx * sdx / sl + etz * sdz / sl) < .99) continue;
      const d1 = Math.abs((S.a[0] - a[0]) * enx + (S.a[1] - a[1]) * enz);
      const d2 = Math.abs((S.b[0] - a[0]) * enx + (S.b[1] - a[1]) * enz);
      if (d1 > reach || d2 > reach) continue;
      const u0 = (S.a[0] - a[0]) * etx + (S.a[1] - a[1]) * etz;
      const u1 = (S.b[0] - a[0]) * etx + (S.b[1] - a[1]) * etz;
      if (Math.max(u0, u1) < -.05 || Math.min(u0, u1) > L + .05) continue;
      const sy0 = Number.isFinite(S.y0) ? S.y0 : -Infinity, sy1 = Number.isFinite(S.y1) ? S.y1 : Infinity;
      if (sy1 < floorY - .1 || sy0 > ceilY + .1) continue;
      const ops = spaces.openingsFor(S.id);
      const stx = sdx / sl, stz = sdz / sl;
      for (const o of ops) {
        if (!o || o.through === false || !o.polygon) continue;
        const rings = normalizedRings(o.polygon);
        for (const ring of rings) {
          const own = partition && ring ? clipU(ring, 0, sl) : ring;
          if (!own || own.length < 3) continue;
          const mapped = [];
          let yMin = Infinity, yMax = -Infinity, uMin = Infinity, uMax = -Infinity;
          for (const pt of own) {
            if (!pt) continue;
            const wx = S.a[0] + stx * pt[0], wz = S.a[1] + stz * pt[0];
            const uE = (wx - a[0]) * etx + (wz - a[1]) * etz, yy = pt[1];
            mapped.push([uE, yy]);
            yMin = Math.min(yMin, yy); yMax = Math.max(yMax, yy); uMin = Math.min(uMin, uE); uMax = Math.max(uMax, uE);
          }
          if (mapped.length < 3) continue;
          if (yMax < floorY - .05 || yMin > ceilY + .05 || uMax < -.05 || uMin > L + .05) continue;
          if (o.door) mapped.door = true;
          out.push(mapped);
        }
      }
    }
    return out;
  }

  // Two built rooms share one plan boundary: each draws its own half of the wall, inset from the line, so there are no
  // coplanar double walls; the half of a room not yet built is drawn by its neighbour (backsFor).
  function edgeOverlapIntervals(space, a, b, other) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .05) return [];
    const tx = dx / L, tz = dz / L, nx = -tz, nz = tx, out = [];
    for (const ring of normalizedRings(other.polygon)) for (let i = 0; i < ring.length; i++) {
      const c = ring[i], d = ring[(i + 1) % ring.length];
      const ex = d[0] - c[0], ez = d[1] - c[1], el = Math.hypot(ex, ez); if (el < .05) continue;
      if (Math.abs((ex / el) * tx + (ez / el) * tz) < .995) continue;
      const o1 = (c[0] - a[0]) * nx + (c[1] - a[1]) * nz, o2 = (d[0] - a[0]) * nx + (d[1] - a[1]) * nz;
      if (Math.abs(o1) > .08 || Math.abs(o2) > .08) continue;
      const u0 = (c[0] - a[0]) * tx + (c[1] - a[1]) * tz, u1 = (d[0] - a[0]) * tx + (d[1] - a[1]) * tz;
      const lo = Math.max(0, Math.min(u0, u1)), hi = Math.min(L, Math.max(u0, u1));
      if (hi - lo > .04) out.push([lo, hi]);
    }
    return out;
  }
  function backsFor(space, a, b) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), key = buildingKey(space), built = [];
    for (const other of rooms.values()) {
      if (!other || !other.space || other.space.id === space.id || other.building !== key || other.space.floor !== space.floor) continue;
      built.push(...edgeOverlapIntervals(space, a, b, other.space));
    }
    const out = []; let at = 0;
    for (const [u0, u1] of built.sort((p, q) => p[0] - q[0])) { if (u0 > at + .02) out.push([at, u0]); at = Math.max(at, u1); }
    if (L > at + .02) out.push([at, L]);
    return out;
  }
  // How far inside the room the face of this edge stands: behind the thickness of an outside wall (the edge runs along
  // the footprint, or along the walls of the ground floor under the porticoes), else half a partition.
  function insetFor(space, a, b) {
    const bld = spaces.buildingFor(space), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const plans = [bld?.p, ...(space.floor === 0 && bld?.gf?.g || [])];
    for (const rings of plans) for (const ring of normalizedRings(rings)) for (let i = 0; i < ring.length; i++) {
      const c = ring[i], d = ring[(i + 1) % ring.length], ex = d[0] - c[0], ez = d[1] - c[1], el = Math.hypot(ex, ez); if (el < .05) continue;
      if (Math.abs(ex * tx + ez * tz) / el < .99) continue;
      const off = Math.abs((mx - c[0]) * -ez + (mz - c[1]) * ex) / el, u = ((mx - c[0]) * ex + (mz - c[1]) * ez) / el;
      if (off < .25 && u > -.1 && u < el + .1) return { d: Math.max(PARTITION, OUTER - off), partition: false };
    }
    return { d: PARTITION, partition: true };
  }
  const wallOptions = space => ({ edgeInset: (a, b) => insetFor(space, a, b), edgeBacks: (a, b) => backsFor(space, a, b) });
  function edgeHolesFor(space, floorY, ceilY) {
    return (a, b) => openingsAlongEdge(space, a, b, floorY, ceilY);
  }
  function roomsTouch(a, b) {
    if (!a?.space || !b?.space) return false;
    const ra = normalizedRings(a.space.polygon)[0] || [], rb = normalizedRings(b.space.polygon)[0] || [];
    for (let i = 0; i < ra.length; i++) {
      const a0 = ra[i], a1 = ra[(i + 1) % ra.length];
      if (edgeOverlapIntervals(b.space, a0, a1, a.space).length) return true;
    }
    return false;
  }
  function refreshAdjacentWalls(room) {
    if (!room) return;
    for (const other of [...rooms.values()]) {
      if (other === room || !rooms.has(other.space.id)) continue;
      if (other.building !== room.building || other.space.floor !== room.space.floor) continue;
      if (roomsTouch(room, other)) refreshWalls(other);
    }
  }
  function refreshWalls(room) {
    if (!room || !rooms.has(room.space.id)) return;
    if (batch) stale.add(room); else drawWalls(room);
  }
  function onSyncBatch(start) {
    if (start) { batch++; return; }
    if (--batch) return;
    for (const room of stale) if (rooms.get(room.space.id) === room) { try { drawWalls(room); } catch { /* the others still get theirs */ } }
    stale.clear();
  }
  function drawWalls(room) {
    const old = room.wallsMesh;
    const mesh = buildSpaceWalls(room.space, materials.inside, {
      floorY: room.floorY, ceilY: room.ceilY, type: room.type,
      edgeHoles: edgeHolesFor(room.space, room.floorY, room.ceilY), ...wallOptions(room.space),
    });
    if (old) { room.group.remove(old); try { old.geometry?.dispose(); } catch { /* ignore */ } }
    room.wallsMesh = mesh || null;
    if (mesh) room.group.add(mesh);
    room.group.updateMatrixWorld(true);
    stats.rebuilt++;
  }
  function roomTouchesSurface(room, S) {
    if (!S.a || !S.b) return false;
    const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L, nz = dx / L, tx = dx / L, tz = dz / L;
    const rings = Array.isArray(room.space.polygon?.[0]?.[0]) ? room.space.polygon : [room.space.polygon];
    for (const ring of rings) {
      if (!Array.isArray(ring)) continue;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length]; if (!a || !b) continue;
        const d1 = Math.abs((a[0] - S.a[0]) * nx + (a[1] - S.a[1]) * nz), d2 = Math.abs((b[0] - S.a[0]) * nx + (b[1] - S.a[1]) * nz);
        if (d1 > .65 || d2 > .65) continue;
        const u0 = (a[0] - S.a[0]) * tx + (a[1] - S.a[1]) * tz, u1 = (b[0] - S.a[0]) * tx + (b[1] - S.a[1]) * tz;
        if (Math.max(u0, u1) >= -.05 && Math.min(u0, u1) <= L + .05) return true;
      }
    }
    return false;
  }
  function refreshWallsForSurface(surface) {
    if (!surface) return;
    const key = keyOfRecord(surface);
    if (!key) return;
    const S = store?.get?.(surface.id) || surface;
    const sy0 = Number.isFinite(S.y0) ? S.y0 : -Infinity;
    const sy1 = Number.isFinite(S.y1) ? S.y1 : Infinity;
    for (const room of rooms.values()) {
      if (room.building !== key) continue;
      if (sy1 < room.floorY - .1 || sy0 > room.ceilY + .1) continue;
      if (!roomTouchesSurface(room, S)) continue;
      refreshWalls(room);
    }
  }

  // ---- visible plan doors (frame, leaf, handle) ----
  function doorsRootGroup() {
    if (!doorsRoot) { doorsRoot = new THREE.Group(); doorsRoot.name = 'breach-doors'; ctx.scene?.add(doorsRoot); }
    return doorsRoot;
  }
  function poseDoor(rec) {
    const d = spaces.doorState?.(rec.door.id) || rec.door;
    if (!d || d.destroyed) return;
    rec.pivot.rotation.y = (d.open ? (d.openT || 0) : 0) * DOOR_SWING;
  }
  function removeDoorMesh(id) {
    const rec = doorMeshes.get(id); if (!rec) return false;
    doorMeshes.delete(id);
    rec.group.parent?.remove(rec.group);
    rec.group.traverse(o => { if (o.isMesh) { try { o.geometry?.dispose(); } catch { /* ignore */ } } });
    if (!doorMeshes.size && doorsRoot) { ctx.scene?.remove(doorsRoot); doorsRoot = null; }
    return true;
  }
  function ensureDoor(door) {
    if (!door || !door.id) return null;
    const existing = doorMeshes.get(door.id);
    const st = spaces.doorState?.(door.id) || door;
    if (!st || st.destroyed) { if (existing) removeDoorMesh(door.id); return null; }
    if (existing) { poseDoor(existing); return existing; }
    if (!materials?.inside) return null;
    // plan.doors entries carry the stable id/opening; the live door record (doorState) owns a/b/y0/y1/building.
    const da = st.a || door.a, dbp = st.b || door.b, dy0 = st.y0 ?? door.y0, dy1 = st.y1 ?? door.y1;
    if (!da || !dbp) return null;
    const w = Math.hypot(dbp[0] - da[0], dbp[1] - da[1]);
    const h = dy1 - dy0;
    const built = buildSpaceDoor(materials.inside, w, h);
    const group = new THREE.Group(); group.name = 'breach-door'; group.userData.doorId = door.id; group.userData.breachDoor = true;
    const tx = (dbp[0] - da[0]) / (w || 1), tz = (dbp[1] - da[1]) / (w || 1);
    group.position.set(da[0], dy0, da[1]);
    group.rotation.y = Math.atan2(-tz, tx);
    group.add(built.frame, built.pivot);
    doorsRootGroup().add(group);
    const rec = { group, pivot: built.pivot, frame: built.frame, leaf: built.leaf, handle: built.handle, door: st, building: st.building || door.building || null };
    doorMeshes.set(door.id, rec);
    stats.doors++;
    poseDoor(rec);
    return rec;
  }
  function syncDoorsForSpace(space) {
    if (!space) return;
    const b = spaces.buildingFor(space);
    const plan = b ? spaces.planFor(b, space.floor) : null;
    if (!plan?.doors) return;
    for (const d of plan.doors) {
      const st = spaces.doorState?.(d.id) || d;
      if (st.rooms && st.rooms.includes(space.id)) ensureDoor(st);
    }
  }
  // Opening a planned door must also build the room on the other side (floor/ceiling/walls/hole predicate),
  // otherwise geo.inBuilding still stops the walker on the threshold and the room beyond looks empty.
  function ensureDoorRooms(door) {
    if (!door) return;
    const b = spaces.buildingFor(door.surface) || spaces.buildingFor(door.surfaceId) || spaces.buildingFor(door.building);
    const plan = b ? spaces.planFor(b, door.floor ?? 0) : null;
    if (!plan?.spaces) return;
    for (const id of door.rooms || []) {
      const sp = plan.spaces.find(x => x.id === id);
      if (sp) ensureRoom(sp);
    }
  }
  function onDoorChange(door, kind) {
    if (!door?.id) return;
    if (kind === 'destroyed' || door.destroyed) {
      removeDoorMesh(door.id);
      // the doorstep is open for good: the room beyond must exist even before a second blow reaches it
      try { ensureDoorRooms(door); } catch { /* keep doors optional */ }
      return;
    }
    if (kind === 'open') { try { ensureDoorRooms(door); } catch { /* keep doors optional */ } }
    const rec = doorMeshes.get(door.id);
    if (rec) { rec.door = door; poseDoor(rec); }
  }

  function ensureRoom(space, opt = {}) {
    if (!space || space.recess || space.kind === 'recess') return null;
    // Towers keep their native structure; rooms need a valid building (never synthetic/orphan footprints).
    const owner = spaces.buildingFor(space);
    if (!owner || !Array.isArray(owner.p) || owner.k === 'tower' || owner.synthetic || owner._synthetic) return null;
    const existing = rooms.get(space.id);
    if (existing) return existing;
    const slabs = spaces.slabsOfSpace(space);
    if (!slabs.floor || !slabs.ceiling) return null;
    const floorY = slabs.floor.y1 + .012, ceilY = slabs.ceiling.y0 - .012;
    // inside a sync the walls wait for its end (refreshWalls), so none are drawn here
    const walls = batch ? { edgeHoles: () => [], edgeSkip: () => true } : { edgeHoles: edgeHolesFor(space, floorY, ceilY), ...wallOptions(space) };
    const res = buildSpaceRoom(ctx, space, materials.inside, { floorSlab: slabs.floor, ceilSlab: slabs.ceiling, type: opt.type, applyHoles: !geometry?.registerSlabFace, ...walls, floorY, ceilY });
    const group = res.group; group.visible = true;
    ctx.scene?.add(group);
    group.updateMatrixWorld(true);
    const stuff = new THREE.Group(); group.add(stuff);
    let things = [];
    try { things = furnishSpace(ctx, space, materials.inside, stuff, { type: res.type, floorY: res.floorY, height: res.height }); }
    catch (err) { things = []; }
    const room = { space, group, stuff, things, floorMesh: res.floorMesh, ceilMesh: res.ceilMesh, wallsMesh: res.wallsMesh, floorY: res.floorY, ceilY: res.ceilY, type: res.type, building: buildingKey(space) };
    // register the horizontal faces on the shared slab records so B cuts/restores the same hole
    if (geometry?.registerSlabFace) {
      registerSlabFace(slabs.floor, room.floorMesh);
      if (room.ceilMesh) registerSlabFace(slabs.ceiling, room.ceilMesh);
    }
    addHolePredicate(space);
    rooms.set(space.id, room); stats.rooms++; stats.props += things.length;
    if (batch) stale.add(room);
    const key = room.building;
    if (key) { noteRecord(slabs.floor.id, key); noteRecord(slabs.ceiling.id, key); }
    try { refreshAdjacentWalls(room); } catch { /* wall dedupe stays optional */ }
    try { syncDoorsForSpace(space); } catch { /* doors stay optional */ }
    hooks.onRoom?.(room, space);
    return room;
  }

  function removeRoom(room, going) {      // going: rooms removed with it, not worth redrawing
    if (!room) return;
    const id = room.space.id;
    if (rooms.get(id) !== room) return;
    const neighbours = [...rooms.values()].filter(o => o !== room && o.building === room.building && o.space.floor === room.space.floor && roomsTouch(room, o) && !going?.has(o));
    if (room.things) for (const t of room.things) if (t.prop) ctx.indoorProps?.drop(t.prop);
    // detach faces from the store/geometry using the public mesh unregistration path, then drop the group
    for (const m of [room.floorMesh, room.ceilMesh, room.wallsMesh]) {
      if (!m) continue;
      try { geometry?.unregisterMesh?.(m); } catch { /* ignore */ }
    }
    ctx.scene?.remove(room.group);
    room.group.traverse(o => { if (o.isMesh) { try { o.geometry?.dispose(); } catch { /* ignore */ } } });
    removeHolePredicate(id);
    rooms.delete(id);
    for (const other of neighbours) if (rooms.has(other.space.id)) refreshWalls(other);
  }

  function spaceAtPoint(plan, x, z) {
    if (!plan?.spaces) return null;
    for (const s of plan.spaces) if (pointInRings(x, z, s.polygon)) return s;
    return null;
  }

  // Floors come from the opening polygon itself (its y span), never from the last event of the surface.
  // A long opening can cross several rooms along one wall: each room whose outline actually overlaps the opening
  // (not just the room under the opening centroid) is selected, so its walls are cut and its interior exists.
  function spacesForOpening(surface, opening) {
    const b = spaces.buildingFor(surface); if (!b) return [];
    const p = opening.polygon;
    if (!p || !p.length) return [];
    const rings = normalizedRings(p);
    const ring = rings[0]; if (!ring?.length) return [];
    let yMin = Infinity, yMax = -Infinity;
    for (const pt of rings) for (const q of pt) if (q && Number.isFinite(q[1])) { yMin = Math.min(yMin, q[1]); yMax = Math.max(yMax, q[1]); }
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) return [];
    const levels = spaces.levelsOf(b); if (!levels) return [];
    let floors = levels.floors.filter(f => yMax >= f.y0 - .06 && yMin <= f.y1 + .06);
    if (!floors.length) {
      const cy = (yMin + yMax) / 2, idx = spaces.floorForY(b, cy);
      const f = levels.floors.find(q => q.index === idx);
      if (f) floors = [f];
    }
    let cu = 0, cv = 0; for (const q of ring) { cu += q[0]; cv += q[1]; } cu /= ring.length; cv /= ring.length;
    const A = surface.a, B = surface.b, dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1;
    const tx = dx / L, tz = dz / L;
    const wx = A[0] + tx * cu, wz = A[1] + tz * cu;
    const nx = surface.nx ?? -tz, nz = surface.nz ?? tx;
    const lnx = -tz, lnz = tx;
    const found = [];
    const add = s => { if (s && !found.includes(s)) found.push(s); };
    for (const f of floors) {
      const plan = spaces.ensureFloor(b, f.index); if (!plan) continue;
      if (Array.isArray(surface.spaces) && surface.spaces.length) {
        for (const id of surface.spaces) add(plan.spaces.find(s => s.id === id));
        continue;
      }
      for (const s of plan.spaces || []) {
        if (!s || s.recess || s.kind === 'recess') continue;
        const rr = normalizedRings(s.polygon); if (!rr.length) continue;
        const outer = rr[0];
        let u0 = Infinity, u1 = -Infinity;
        for (const q of outer) {
          const w = Math.abs((q[0] - A[0]) * lnx + (q[1] - A[1]) * lnz);
          if (w > .72) continue;
          const u = (q[0] - A[0]) * tx + (q[1] - A[1]) * tz;
          if (u < u0) u0 = u; if (u > u1) u1 = u;
        }
        if (!(u1 - u0 > .02)) continue;
        const fy0 = f.y0 - .06, fy1 = f.y1 + .06;
        for (const r of rings) if (polygonRectOverlap(r, u0, u1, fy0, fy1)) { add(s); break; }
      }
      // Nearby rooms not exactly on this line (offset copies, recess corners): keep the centroid sampling fallback.
      let got = found.length > 0;
      for (const side of [1, -1]) {
        for (const dist of [.25, .5, .8, 1.5, 2.5]) {
          if (Math.abs(side * dist) > L + 4) break;
          const s = spaceAtPoint(plan, wx + nx * side * dist, wz + nz * side * dist);
          if (s && !s.recess && s.kind !== 'recess') { add(s); got = true; break; }
        }
      }
      if (!got) for (const s of plan.spaces) {
        for (const side of [1, -1]) for (const dist of [.25, .5, .8]) if (pointInRings(wx + nx * side * dist, wz + nz * side * dist, s.polygon)) { add(s); got = true; break; }
        if (got) break;
      }
    }
    return found;
  }

  // Floors and ceilings in reach break too, the same way: a ragged hole in the slab, on the side of the explosion. It is a
  // hole of the store like the ones of a direct hit, so one sees it from below and from above, falls through it, and what
  // stood on it falls. The ground and the roof stay (nothing is built under the one, the city roof covers the other), and
  // so do the floors of hand-made places.
  function shockSlabs(b, x, cy, z, R, A, nx, nz) {
    const near = [];
    for (const slab of spaces.slabsFor?.(b) || []) {
      if (!slab || slab.kind === 'ground' || slab.kind === 'roof') continue;
      const dv = Math.max(0, slab.y0 - cy, cy - slab.y1), r = dv < R ? Math.sqrt(R * R - dv * dv) * .85 : 0;
      if (r >= .6) near.push({ slab, r, dv });
    }
    near.sort((p, q) => p.dv - q.dv);
    for (const { slab, r } of near.slice(0, SHOCK_SLABS)) {
      const seed = x * 5.1 + z * 2.7 + slab.y1, ring = [];
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2, k = r * (1 + .16 * Math.sin(a * 5 + seed) + .1 * Math.sin(a * 9 + seed * 2.3));
        const px = x + Math.cos(a) * k, pz = z + Math.sin(a) * k;
        // no strip of floor left along the broken facade, and nothing opened in the house next door
        const w = (px - A[0]) * nx + (pz - A[1]) * nz, push = w < .6 ? -.25 - w : 0;
        ring.push([px + nx * push, pz + nz * push]);
      }
      if (ctx.handMade?.some(inside => inside(x, z, slab.y1) || ring.some(p => inside(p[0], p[1], slab.y1)))) continue;
      const hole = spaces.openSlab(slab, ring, { x, z, grow: true });
      if (hole?.created) hooks.onSlabBroken?.(x, slab.y0, z, r, buildingKey(b));
    }
  }

  // The blast that opened an outside wall goes on into the house: every partition within its reach is holed on the side
  // of the explosion, and the furniture close to it is wrecked. The reach follows the size of the hole, so a car does
  // less than a rocket. Holes are openings of the store like any other: they cut mesh and collision, and mend.
  function shock(surface, opening) {
    const b = spaces.buildingFor(surface), ring = normalizedRings(opening.polygon)[0];
    if (!b?.p || !ring || !surface.a) return;
    let cu = 0, cy = 0, area = 0;
    for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; cu += p[0] / ring.length; cy += p[1] / ring.length; area += (p[0] * q[1] - q[0] * p[1]) / 2; }
    const hole = Math.sqrt(Math.abs(area) / Math.PI); if (hole < .5 || ctx.noShock) return;      // noShock: tests that look at the rooms as planned
    const R = Math.min(4.6, hole * 1.8), A = surface.a, L = Math.hypot(surface.b[0] - A[0], surface.b[1] - A[1]) || 1, tx = (surface.b[0] - A[0]) / L, tz = (surface.b[1] - A[1]) / L;
    let nx = -tz, nz = tx;
    const wx = A[0] + tx * cu, wz = A[1] + tz * cu;
    if (!pointInRings(wx + nx * .6, wz + nz * .6, b.p[0])) { nx = -nx; nz = -nz; }
    const deep = Math.min(1.2, hole * .6), x = wx + nx * deep, z = wz + nz * deep;
    const floors = spaces.levelsOf(b)?.floors || [], cut = [];
    for (const f of floors) {
      if (cy + R < f.y0 || cy - R > f.y1) continue;
      for (const S of spaces.ensureFloor(b, f.index)?.boundaries || []) {
        const len = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]); if (len < .3 || S.kind !== 'interior') continue;
        const sx = (S.b[0] - S.a[0]) / len, sz = (S.b[1] - S.a[1]) / len;
        const u = (x - S.a[0]) * sx + (z - S.a[1]) * sz, d = Math.abs((x - S.a[0]) * -sz + (z - S.a[1]) * sx);
        const polygon = d < R && blastRing(u, cy, Math.sqrt(R * R - d * d), len, S.y0, S.y1, S.a[0] * 7.3 + S.a[1] * 3.1 + f.index);
        if (!polygon) continue;
        const id = `shock:${opening.id}:${Math.round(R * 2)}:${S.id}`;
        if (spaces.addOpening({ id, surfaceId: S.id, polygon, through: true, kind: 'shock' })) cut.push(S.id);
      }
    }
    if (cut.length) spaces.sync(cut);
    shockSlabs(b, x, cy, z, R, A, nx, nz, opening.id);
    for (const room of rooms.values()) {
      if (room.building !== buildingKey(b)) continue;
      for (let i = room.things.length - 1; i >= 0; i--) {
        const t = room.things[i], p = t.mesh.position;
        const off = Math.hypot(p.x - x, p.z - z, (p.y + .6 - cy) * 1.3);
        if (off > R * 1.8) continue;
        if (off > R * .7) {      // further out it stays whole: scorched and flung, or only shoved and grey with dust
          const near = off <= R * 1.2; soil(t.mesh, near);
          fling(t.prop, x, z, near ? 3.6 : 1.1);
          continue;
        }
        if (t.prop) ctx.indoorProps?.drop(t.prop);
        t.mesh.parent?.remove(t.mesh); room.things.splice(i, 1);
        hooks.onWreck?.(p.x, p.y + .5, p.z, nx, nz, room.building);
      }
    }
  }

  // the common push of a loose thing (lib/indoor.js), away from the blast; v: the speed it is given
  function fling(prop, x, z, v) {
    const P = ctx.indoorProps; if (!prop || !P || prop.carried || !P.world && !P.start()) return;
    if (!prop.rb) P.body(prop);
    P.wake(prop);
    const dx = prop.at.x - x, dz = prop.at.z - z, l = Math.hypot(dx, dz) || 1, k = prop.mass * v;
    prop.rb.applyImpulse({ x: dx / l * k, y: k * .3, z: dz / l * k }, true);
  }

  function syncSurface(surface) {
    if (!surface || surface.legacyBreach || surface.off || surface.removed) return;
    const key = keyOfRecord(surface);
    noteRecord(surface.id, key);
    const allOpenings = spaces.openingsFor(surface.id).filter(o => o && o.through !== false);
    const openings = allOpenings.filter(o => !o.door);
    if (!openings.length) {
      seenOpenings.delete(surface.id);
      refreshWallsForSurface(surface);
      return;
    }
    const sig = openings.map(o => o.id || `${o.polygon?.[0]?.[0]},${o.polygon?.[0]?.[1]}`).sort().join('|');
    const fresh = seenOpenings.get(surface.id) !== sig;
    for (const opening of openings) for (const space of spacesForOpening(surface, opening)) ensureRoom(space);
    refreshWallsForSurface(surface);
    if (fresh) {
      seenOpenings.set(surface.id, sig);
      hooks.onOpening?.(surface, openings);
      if (surface.kind !== 'interior' && !surface.spaces) for (const o of openings) if (!o.projectedFrom && o.kind !== 'crumb') shock(surface, o);
    }
  }

  function slabsForBuilding(b) {
    const slabs = spaces.slabsForBuilding(b);
    return slabs.filter(Boolean);
  }
  function syncSlab(slab) {
    if (!slab) return;
    let b = spaces.buildingFor(slab);
    if (!b && Array.isArray(slab.owners)) for (const o of slab.owners) { b = spaces.buildingFor(o); if (b) break; }
    if (!b) return;
    const key = buildingId(b);
    noteRecord(slab.id, key);
    noteRecord(slab.id, keyOfRecord(slab));
    const k = spaces.floorIndexForSlab(b, slab);
    if (k < 0) return;
    const levels = spaces.levelsOf(b); if (!levels) return;
    const nFloors = levels.floors.length;
    const plans = [];
    if (k > 0) { const p = spaces.ensureFloor(b, Math.min(nFloors - 1, k - 1)); if (p) plans.push(p); }
    if (k < nFloors) { const p = spaces.ensureFloor(b, Math.max(0, k)); if (p) plans.push(p); }
    const holes = [];
    const rec = store?.get?.(slab.id) || slab;
    const pushHole = p => {
      if (!p || !p.length) return;
      if (typeof p[0] === 'number') { const r = []; for (let i = 0; i + 1 < p.length; i += 2) r.push([p[i], p[i + 1]]); if (r.length >= 3) holes.push(r); return; }
      const rings = normalizedRings(p);
      if (rings.length) holes.push(rings.length === 1 ? rings[0] : rings);
    };
    for (const h of rec.holes || []) pushHole(h);
    for (const p of slab.holes || []) pushHole(p);
    for (const o of store?.damage?.(slab.id)?.openings || []) pushHole(o?.polygon ?? o?.frontPolygon);
    if (!holes.length) return;
    for (const plan of plans) for (const space of plan.spaces || []) {
      if (!space || space.recess || space.kind === 'recess') continue;
      for (const h of holes) {
        // Real outline intersection, not only vertices/centres: a long oblique strip can cross several rooms
        // through their edges while containing none of their vertices or centroids.
        if (ringsOverlap(space.polygon, h)) { ensureRoom(space); break; }
      }
    }
  }

  function stillDamaged(bKey) {
    const set = recordsByBuilding.get(bKey);
    if (!set || !set.size) return false;
    for (const id of set) {
      const S = store?.get?.(id);
      if (!S) continue;
      const d = store.damage(id);
      if ((d?.hits || 0) > 0 || (S.invalidated || false)) return true;
      const ops = d?.openings || [];
      for (const o of ops) if (o && !o.door) return true;
    }
    return false;
  }
  function restore(ids) {
    const keys = new Set();
    for (const id of ids || []) {
      const S = store?.get?.(id);
      if (!S) continue;
      const k = keyOfRecord(S);
      if (k) { keys.add(k); noteRecord(id, k); }
    }
    const toRemove = [];
    for (const room of rooms.values()) {
      const k = room.building;
      if (!k) continue;
      if (keys.size && !keys.has(k) && stillDamaged(k)) continue;
      if (!stillDamaged(k)) toRemove.push(room);
    }
    const release = new Map(), going = new Set(toRemove);
    for (const room of toRemove) {
      const k = room.building;
      if (k && !release.has(k)) release.set(k, room.space);
      removeRoom(room, going);
    }
    for (const [k, space] of release) {
      if (stillDamaged(k)) continue;
      const b = spaces.buildingFor(space);
      if (b) spaces.releaseBuildingCollision?.(b);
      for (const [id, rec] of [...doorMeshes]) if (rec.building === k || !rec.building) removeDoorMesh(id);
    }
    if (keys.size) for (const id of keys) {
      const ops = spaces.openingsFor(id);
      if (!ops.some(o => o && !o.door)) seenOpenings.delete(id);
    }
    for (const [k, set] of [...recordsByBuilding]) {
      if (stillDamaged(k)) continue;
      let anyRoom = false;
      for (const room of rooms.values()) if (room.building === k) { anyRoom = true; break; }
      if (!anyRoom) recordsByBuilding.delete(k);
    }
  }
  function clear() {
    for (const room of [...rooms.values()]) removeRoom(room);
    for (const id of [...doorMeshes.keys()]) removeDoorMesh(id);
    if (doorsRoot) { ctx.scene?.remove(doorsRoot); doorsRoot = null; }
    holeFns.clear(); seenOpenings.clear(); recordsByBuilding.clear();
  }

  spaces.onSyncBatch?.(onSyncBatch);
  if (typeof spaces.onDoorChange === 'function') {
    try { spaces.onDoorChange(onDoorChange); } catch { /* keep rooms usable */ }
  }

  // Hook for the runtime (layers/breach.js) and controls: nearest closed door + open it with the same API as spaces.
  const doorAt = (x, z, y, reach) => spaces.doorAt ? spaces.doorAt(x, z, y, reach) : null;
  const openDoor = id => spaces.openDoor ? spaces.openDoor(id) : false;
  return { rooms, stats, ensureRoom, syncSurface, syncSlab, restore, clear, stillDamaged, slabsForBuilding, doorMeshes, doorAt, openDoor, ensureDoor, ensureDoorRooms, removeDoorMesh };
}
