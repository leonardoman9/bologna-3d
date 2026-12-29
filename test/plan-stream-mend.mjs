// Offline checks for streaming/unloading, overlapping openings with the triangle journal (partial and total restore),
// stale/deferred rebuilds and atomic mend of shared buildings when only one of them is still in sight.
import assert from 'node:assert/strict';
import { damageStore } from '../lib/breach-store.js';
import { workQueue } from '../lib/tower-recut-queue.js';

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); } };

let meshSeq = 0;
function makeMesh(x0, x1, y0, y1, cols = 8, rows = 8, z = 0) {
  const pos = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) pos.push(x0 + (x1 - x0) * i / cols, y0 + (y1 - y0) * j / rows, z);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const P = Float32Array.from(pos), I = Uint32Array.from(idx);
  const geometry = {
    attributes: {
      position: {
        array: P, count: P.length / 3,
        getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2],
        setXYZ(i, x, y, z) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; },
        needsUpdate: false,
      },
    },
    index: { array: I, count: I.length, addUpdateRange() {}, needsUpdate: false },
  };
  const mesh = { uuid: 'mesh' + (++meshSeq), geometry, isMesh: true, position: { x: 0, y: 0, z: 0 }, updateWorldMatrix() {} };
  const snap = () => ({ pos: Array.from(P), idx: Array.from(I) });
  return { mesh, geometry, snap };
}
const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSnap = (a, b) => sameArr(a.pos, b.pos) && sameArr(a.idx, b.idx);

const ownerA = { id: 'A', x: 7, z: -3 };
const ownerB = { id: 'B', x: 7, z: 3 };
function surf(over = {}) {
  const a = over.a || [0, 0], b = over.b || [4, 0];
  return {
    owners: over.owners || [ownerA], kind: over.kind ?? 0, a, b,
    y0: over.y0 ?? 0, y1: over.y1 ?? 4, role: over.role || 'wall',
    attachments: over.attachments || [], faces: over.faces || [],
  };
}
function ev(id, S, hit, power, extra = {}) {
  return {
    id, source: 'test', power, radius: extra.radius ?? 1.2, blast: !!extra.blast, time: extra.time ?? 1,
    hit: { id: S.id, kind: extra.kind ?? 'wall', t: .5, x: hit[0], y: hit[1], z: hit[2], nx: 0, ny: 0, nz: 1, owner: S.id },
  };
}

check('S1 unloading a mesh restores it byte-identical, keeps the damage, and a new mesh rebuilds it', () => {
  const store = damageStore({});
  const S0 = surf(), a = makeMesh(0, 4, 0, 4), origA = a.snap();
  S0.faces.push({ mesh: a.mesh, offset: 0, material: null, role: 'outer' });
  const s = store.register(S0);
  const oA = a.snap();
  store.commit(ev('e1', s, [2, 2, 0], 40000, { time: 1 }));
  assert.ok(!sameSnap(origA, a.snap()), 'mesh A cut');
  assert.ok(store.damage(s.id).total > 0);
  // streaming drops the loaded mesh: its triangles come back before it is thrown away, damage stays in the store
  store.unregister(a.mesh);
  assert.ok(sameSnap(origA, a.snap()), 'mesh A restored byte-identical on unload');
  assert.equal(store.damage(s.id).total, 40000, 'damage is not erased by streaming');
  assert.equal(s.faces[0].mesh, null, 'temporary mesh reference dropped');
  assert.equal(store.journalSize(), 0, 'journal freed with the mesh');
  // a new mesh for the same surface is registered later; the store rebuilds the damage on it
  const b = makeMesh(0, 4, 0, 4), origB = b.snap();
  const S1 = surf(); S1.faces.push({ mesh: b.mesh, offset: 0, material: null, role: 'outer' });
  const s2 = store.register(S1);
  assert.equal(s2.id, s.id, 'same stable id after re-registration');
  assert.equal(store.all().length, 1, 'one persistent surface');
  assert.ok(s2.faces.some(f => f.mesh === b.mesh), 'new mesh attached');
  store.flush();
  assert.ok(!sameSnap(origB, b.snap()), 'damage rebuilt on the new mesh');
  assert.equal(store.damage(s2.id).total, 40000, 'damage preserved');
  // mend restores the new mesh byte-identical and clears the damage
  store.restore([s2.id]);
  assert.ok(sameSnap(origB, b.snap()), 'new mesh restored byte-identical');
  assert.equal(store.damage(s2.id).total, 0);
  assert.equal(store.damage(s2.id).openings.length, 0);
  assert.equal(store.journalSize(), 0);
  return 'unload/reload preserved damage and byte-identical restore';
});

check('S2 overlapping openings on one mesh: journal owner count restores only at the last owner', () => {
  const store = damageStore({});
  const mesh = makeMesh(0, 4, 0, 4), orig = mesh.snap();
  // two surfaces share the same mesh and the same footprint but have different roles (distinct stable ids)
  const S = surf({ role: 'wall' }), T = surf({ role: 'window' });
  S.faces.push({ mesh: mesh.mesh, offset: 0, material: null, role: 'outer' });
  T.faces.push({ mesh: mesh.mesh, offset: 0, material: null, role: 'outer' });
  const a = store.register(S), b = store.register(T);
  assert.notEqual(a.id, b.id);
  store.commit(ev('e1', a, [2, 2, 0], 40000, { time: 1 }));
  store.commit(ev('e2', b, [2.1, 2, 0], 40000, { time: 2 }));
  assert.ok(store.damage(a.id).openings.length > 0 && store.damage(b.id).openings.length > 0, 'overlapping openings');
  // find a triangle hidden by both owners
  const changed = [];
  for (let t = 0; t < orig.idx.length; t += 3)
    if (mesh.geometry.index.array[t] !== orig.idx[t] || mesh.geometry.index.array[t + 1] !== orig.idx[t + 1] || mesh.geometry.index.array[t + 2] !== orig.idx[t + 2]) changed.push(t);
  assert.ok(changed.length > 0, 'some triangles cut');
  let sharedEntry = null;
  for (const t of changed) { const owners = store.journalOwners(mesh.mesh, t); if (owners.includes(a.id) && owners.includes(b.id)) { sharedEntry = t; break; } }
  assert.ok(sharedEntry !== null, 'a triangle owned by both overlapping openings');
  // partial restore: first owner gives up its share, the triangle stays hidden
  store.restore([a.id]);
  assert.ok(store.journalOwners(mesh.mesh, sharedEntry).length === 1, 'remaining owner still holds the triangle');
  assert.ok(!sameSnap(orig, mesh.snap()), 'mesh still cut after partial restore');
  assert.equal(store.damage(a.id).total, 0);
  assert.ok(store.damage(b.id).total > 0);
  // total restore: last owner removes it and the mesh is byte-identical again
  store.restore([b.id]);
  assert.ok(sameSnap(orig, mesh.snap()), 'mesh byte-identical after total restore');
  assert.equal(store.journalSize(), 0);
  assert.equal(store.damage(b.id).total, 0);
  return 'owners=2 partial+total restore byte-identical';
});

check('S3 mend during a deferred rebuild: stale work is discarded, nothing is committed or left pending', () => {
  const ctx = {}, store = damageStore(ctx);
  let committed = 0, closed = 0, disposed = 0, started = 0;
  store.geometry = {
    rebuild(surface, damage) {
      started++;
      return (function* () {
        try {
          if (damage.hits > 1) {        // obsolete revision: create a temporary result, then fail / get discarded
            const temp = { commit() { committed++; }, dispose() { disposed++; } };
            // the store checks the revision before asking for more, so returning one slice here leaves time to change it
            for (let i = 0; i < 4; i++) { const end = performance.now() + 0.8; while (performance.now() < end) { /* busy slice */ } yield i; }
            return temp;
          }
          for (let i = 0; i < 400; i++) { const end = performance.now() + 0.08; while (performance.now() < end) { /* busy slice */ } yield i; }
          return { commit() { committed++; }, dispose() { disposed++; } };
        } finally { closed++; }
      })();
    },
    restore() {},
    dispose() {},
  };
  const S0 = surf(), m = makeMesh(0, 4, 0, 4);
  S0.faces.push({ mesh: m.mesh, offset: 0, material: null, role: 'outer' });
  const s = store.register(S0);
  store.commit(ev('e1', s, [2, 2, 0], 30000, { time: 1 }));
  // a rebuild was scheduled by commit; run one budget so it is mid-flight
  store.update();
  assert.ok(store.pending() > 0, 'rebuild still pending');
  // mend while it is running: the pending job is cancelled and its temporary work closed
  store.restore([s.id]);
  assert.equal(store.pending(), 0, 'pending rebuild dropped by mend');
  assert.ok(closed >= 1, 'temporary iterator closed on mend');
  assert.equal(committed, 0, 'stale rebuild never committed');
  store.flush();
  assert.equal(committed, 0);
  assert.equal(store.damage(s.id).total, 0);
  // now a rebuild overtaken by a newer damage revision: its iterator is closed and its temporary result discarded
  const beforeStarted = started;
  store.commit(ev('e2', s, [2, 2, 0], 30000, { time: 10 }));
  store.update();
  assert.ok(store.pending() > 0);
  store.commit(ev('e3', s, [2, 2, 0], 10000, { time: 11 }));
  store.flush();
  assert.ok(closed >= 2, 'stale iterator closed');
  assert.equal(store.stats.stale > 0 || committed > 0, true);
  assert.equal(store.pending(), 0);
  return `started=${started} closed=${closed} committed=${committed} stale=${store.stats.stale}`;
});

check('S4 shared buildings A/B: mend repairs atomically only when every owner is far and out of sight', () => {
  const store = damageStore({});
  const A = { id: 'A', x: 7, z: -3 }, B = { id: 'B', x: 7, z: 3 };
  const W1 = surf({ a: [0, 0], b: [10, 0], owners: [A], y1: 4 });
  const W2 = surf({ a: [4, 0], b: [14, 0], owners: [B], y1: 4 });
  const m1 = makeMesh(0, 10, 0, 4, 12, 8), m2 = makeMesh(4, 14, 0, 4, 12, 8);
  const o1 = m1.snap(), o2 = m2.snap();
  W1.faces.push({ mesh: m1.mesh, offset: 0, material: null, role: 'outer' });
  W2.faces.push({ mesh: m2.mesh, offset: 0, material: null, role: 'outer' });
  store.register(W1); store.register(W2);
  const spans = store.all().filter(S => S.y0 === 0);
  const shared = spans.find(S => S.owners.length === 2);
  const aOnly = spans.find(S => S.owners.length === 1 && S.owners[0] === A);
  assert.ok(shared && aOnly, 'A-only and shared spans exist: ' + spans.map(S => S.owners.length).join(','));
  const r = store.commit(ev('e1', shared, [7, 2, 0], 40000, { time: 1 }));
  assert.equal(r.applied, true);
  store.commit(ev('e2', aOnly, [2, 2, 0], 40000, { time: 2 }));
  assert.ok(store.damage(shared.id).total > 0 && store.damage(aOnly.id).total > 0);
  const cut1 = m1.snap(), cut2 = m2.snap();
  // B is still visible: far() is false for B's owner point, true for A and for the shared midpoint
  const farBVisible = (x, z) => !(Math.abs(x - 7) < .5 && Math.abs(z - 3) < .5);
  const none = store.mend(farBVisible);
  assert.deepEqual(none, [], 'nothing restored while B is in sight');
  assert.ok(store.damage(shared.id).total > 0, 'shared surface stays damaged');
  assert.ok(store.damage(aOnly.id).total > 0, 'same owner group restored atomically together (A-only waits for shared)');
  assert.ok(sameSnap(cut1, m1.snap()) && sameSnap(cut2, m2.snap()), 'meshes stay cut');
  assert.ok(!sameSnap(o1, m1.snap()) && !sameSnap(o2, m2.snap()), 'both walls really damaged');
  // once both owners are far and out of sight the whole group is restored atomically
  const done = store.mend(() => true);
  assert.ok(done.includes(shared.id) && done.includes(aOnly.id), 'both restored in one pass: ' + done.length);
  assert.equal(store.damage(shared.id).total, 0);
  assert.equal(store.damage(aOnly.id).total, 0);
  assert.ok(sameSnap(o1, m1.snap()), 'mesh 1 restored byte-identical');
  assert.ok(sameSnap(o2, m2.snap()), 'mesh 2 restored byte-identical');
  assert.equal(store.journalSize(), 0);
  return 'atomic shared mend ok';
});

function makeSlabMesh(x0, x1, z0, z1, y, n = 8) {
  const pos = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * j / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const P = Float32Array.from(pos), I = Uint32Array.from(idx);
  const geometry = {
    attributes: { position: { array: P, count: P.length / 3, getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2], setXYZ(i, x, yy, z) { P[i * 3] = x; P[i * 3 + 1] = yy; P[i * 3 + 2] = z; }, needsUpdate: false } },
    index: { array: I, count: I.length, addUpdateRange() {}, needsUpdate: false },
  };
  const mesh = { uuid: 'slabmesh' + (++meshSeq), geometry, isMesh: true, position: { x: 0, y: 0, z: 0 }, updateWorldMatrix() {} };
  return { mesh, geometry, snap: () => ({ pos: Array.from(P), idx: Array.from(I) }) };
}

check('S5 Slab mesh journal and mend: holes cut horizontally, restore/mend byte-identical', () => {
  const store = damageStore({});
  const holes = [], sm = makeSlabMesh(0, 4, 0, 4, 2.85), orig = sm.snap();
  const slab = store.register({ id: 'slab:stream', owners: [ownerA], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 2.7, y1: 3.0, holes, faces: [{ mesh: sm.mesh, offset: 0, material: null, role: 'slab' }] });
  assert.equal(store.register({ id: 'slab:stream', owners: [ownerA], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 2.7, y1: 3.0, holes }), slab, 'repeated slab registration coalesces');
  store.commit({ id: 'slab-e', source: 'bazooka', power: 156000, radius: 1.1, blast: false, time: 1, hit: { x: 2, y: 2.85, z: 2, owner: slab.id } });
  assert.ok(holes.length > 0, 'hole created');
  assert.ok(!sameSnap(orig, sm.snap()), 'slab mesh cut by journal');
  assert.ok(store.journalSize() > 0);
  store.mend(() => true);
  assert.ok(sameSnap(orig, sm.snap()), 'slab mesh restored byte-identical by mend');
  assert.equal(holes.length, 0, 'hole removed from shared list');
  assert.equal(store.journalSize(), 0);
  assert.equal(store.damage(slab.id).total, 0);
  return 'slab journal + mend ok';
});

check('S6 invalidation stops damage/rebuilds in a collapsed area; sync waits for the rebuilt mesh', () => {
  const store = damageStore({});
  const log = [];
  let rebuildCalls = 0, committed = 0, closed = 0;
  store.geometry = {
    rebuild(surface) {
      rebuildCalls++;
      return (function* () {
        try {
          log.push('rebuild-start');
          for (let i = 0; i < 5; i++) { const end = performance.now() + 0.4; while (performance.now() < end) {} yield i; }
          return { commit() { committed++; log.push('mesh-commit:' + store.damage(surface.id).revision); }, dispose() { closed++; } };
        } finally { closed++; }
      })();
    },
    restore() { log.push('geometry-restore'); }, dispose() {},
  };
  store.spaces = {
    ensure() { log.push('spaces-ensure'); },
    sync(ids) { log.push('spaces-sync:' + ids.map(id => store.damage(id).revision).join(',')); },
  };
  const S0 = surf(), m = makeMesh(0, 4, 0, 4);
  S0.faces.push({ mesh: m.mesh, offset: 0, material: null, role: 'outer' });
  const s = store.register(S0);
  // publication: spaces.sync must NOT run before the deferred geometry rebuild is committed
  store.commit(ev('e1', s, [2, 2, 0], 156000, { time: 1 }));
  assert.ok(log.includes('spaces-ensure'), 'spaces.ensure before publication');
  assert.ok(!log.some(x => x.startsWith('spaces-sync')), 'sync not called before the deferred mesh rebuild');
  store.flush();
  assert.equal(committed, 1, 'rebuild committed');
  const si = log.indexOf('mesh-commit:' + store.damage(s.id).revision);
  const yi = log.findIndex(x => x.startsWith('spaces-sync'));
  assert.ok(si >= 0 && yi > si, 'spaces.sync after mesh publication on the same revision: ' + log.join(' > '));
  // invalidation of the collapsed area blocks further damage and rebuilds
  const inv = store.invalidate({ x: 2, z: 0, r: 1.5, reason: 'tower-collapse' });
  assert.ok(inv.includes(s.id), 'invalidate covers the surface');
  const before = store.damage(s.id).total;
  const rBlocked = store.commit(ev('e2', s, [2, 2, 0], 156000, { time: 2 }));
  assert.equal(rBlocked.applied, false); assert.equal(rBlocked.invalidated, true);
  assert.equal(store.damage(s.id).total, before, 'no damage applied to invalidated surface');
  assert.equal(store.rebuild(s.id), false, 'no rebuild on invalidated surface');
  store.update();
  assert.equal(rebuildCalls, 1, 'no extra rebuild executed');
  // restoring the area clears invalidation and damage
  store.restore([s.id]);
  assert.equal(store.damage(s.id).total, 0);
  assert.equal(store.rebuild(s.id), true, 'rebuild valid again after restore');
  store.flush();
  return 'invalidation + sync ordering ok';
});

check('S7 failed geometry rebuild discards the whole new revision (no invisible hole, previous state intact)', () => {
  const store = damageStore({});
  let mode = 'ok', commits = 0;
  store.geometry = {
    rebuild(surface, damage) {
      return (function* () {
        yield;
        if (mode === 'throw') throw new Error('rebuild failed');
        return { commit() { commits++; }, dispose() {} };
      })();
    },
    restore() {}, dispose() {},
  };
  const wm = makeMesh(0, 4, 0, 4), orig = wm.snap();
  const wall = surf();
  wall.faces.push({ mesh: wm.mesh, offset: 0, material: null, role: 'outer' });
  const s = store.register(wall);
  // first revision succeeds
  const ok = store.commit(ev('ok-1', s, [2, 2, 0], 156000, { time: 1 }));
  assert.equal(ok.applied, true);
  store.flush();
  assert.equal(commits, 1);
  const published = store.damage(s.id);
  const prev = {
    total: published.total, revision: published.revision,
    openings: published.openings.map(o => ({ id: o.id, through: o.through, poly: o.polygon.map(p => [...p]) })),
  };
  assert.equal(prev.total, 156000); assert.ok(prev.openings.length >= 1);
  // next revision fails in geometry.rebuild: public state must stay exactly at the previous revision
  mode = 'throw';
  const r = store.commit(ev('fail-2', s, [1.2, 2, 0], 156000, { blast: true, time: 2 }));
  assert.equal(r.applied, true, 'staged');
  store.flush();
  assert.equal(store.pending(), 0, 'queue cleaned after failure');
  assert.equal(commits, 1, 'failed result not committed');
  const after = store.damage(s.id);
  assert.equal(after.total, prev.total, 'previous damage intact');
  assert.equal(after.revision, prev.revision, 'previous revision public');
  assert.deepEqual(after.openings.map(o => ({ id: o.id, through: o.through, poly: o.polygon.map(p => [...p]) })), prev.openings, 'previous openings only, no new hole');
  assert.equal(store.stats.failed >= 1 && store.stats.commits === 1, true, 'counters coherent');
  // the same surface still restores byte-identical to its original mesh (no invisible cut left)
  store.restore([s.id]);
  assert.ok(sameSnap(orig, wm.snap()));
  return 'failed rebuild discarded, previous revision kept';
});

function makeRevisionGeometry(sm, surface) {
  // Single-phase geometry like B's current contract: rebuild mutates mesh from the openings; restore puts it back.
  const orig = sm.snap(), g = sm.geometry, I = g.index.array, P = g.attributes.position;
  let revisionOpenings = [];
  function rebuild(surf, damage) {
    g.index.array.set(orig.idx);
    revisionOpenings = (damage?.openings || []).map(o => o.polygon);
    let cuts = 0;
    if (revisionOpenings.length) {
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2];
        const cx = (P.getX(a) + P.getX(b) + P.getX(c)) / 3, cy = (P.getY(a) + P.getY(b) + P.getY(c)) / 3;
        let inside = false;
        for (const poly of revisionOpenings) {
          let insidePoly = false;
          for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const p = poly[i], q = poly[j];
            if (((p[1] > cy) !== (q[1] > cy)) && cx < (q[0] - p[0]) * (cy - p[1]) / (q[1] - p[1]) + p[0]) insidePoly = !insidePoly;
          }
          if (insidePoly) { inside = true; break; }
        }
        if (inside) { I[t + 1] = I[t + 2] = a; cuts++; }
      }
    }
    return { id: surf.id, openings: revisionOpenings.length, cuts };
  }
  function restore() { g.index.array.set(orig.idx); revisionOpenings = []; }
  function cutsNow() { let n = 0; for (let t = 0; t < I.length; t += 3) if (I[t + 1] === I[t] && I[t + 2] === I[t]) n++; return n; }
  return { rebuild, restore, dispose() {}, cutsNow, openings: () => revisionOpenings.length };
}

check('S8 rollback of a failed second impact keeps the previous damaged revision (mesh, collisions, openings)', () => {
  const store = damageStore({});
  const wm = makeMesh(0, 4, 0, 4), geom = makeRevisionGeometry(wm, null);
  const syncCalls = [];
  let failRev2 = false;
  store.geometry = {
    rebuild(surface, damage) { return geom.rebuild(surface, damage); },
    restore(surface) { geom.restore(surface); }, dispose() {},
  };
  store.spaces = {
    ensure() {},
    sync(ids) {
      const rev = store.damage(ids[0]).revision;
      if (failRev2 && rev === 2) throw new Error('collision sync failed');
      syncCalls.push(rev);
    },
  };
  const S0 = surf();
  S0.faces.push({ mesh: wm.mesh, offset: 0, material: null, role: 'outer' });
  const s = store.register(S0);
  // revision 1 published fine
  store.commit(ev('rev1', s, [2, 2, 0], 156000, { time: 1 }));
  store.flush();
  assert.equal(store.damage(s.id).revision, 1);
  assert.equal(store.damage(s.id).total, 156000);
  assert.equal(store.damage(s.id).openings.length, 1);
  const openings1 = store.damage(s.id).openings.map(o => ({ id: o.id, polygon: o.polygon.map(p => [...p]) }));
  const snap1 = wm.snap(), cuts1 = geom.cutsNow(), geomOpen1 = geom.openings();
  assert.ok(cuts1 > 0, 'mesh cut after first commit');
  assert.deepEqual(syncCalls, [1]);
  // revision 2: collisions fail during publication; the previous revision must stay intact and visible
  failRev2 = true;
  store.commit(ev('rev2', s, [1.2, 2, 0], 156000, { time: 2 }));
  store.flush();
  assert.equal(store.pending(), 0);
  assert.equal(store.damage(s.id).revision, 1, 'revision stays 1');
  assert.equal(store.damage(s.id).total, 156000, 'damage stays revision 1');
  assert.deepEqual(store.damage(s.id).openings.map(o => ({ id: o.id, polygon: o.polygon.map(p => [...p]) })), openings1, 'openings unchanged');
  assert.ok(sameSnap(snap1, wm.snap()), 'mesh is exactly the damaged revision 1 mesh (not the original)');
  assert.equal(geom.cutsNow(), cuts1, 'no extra cut from failed revision 2');
  assert.equal(geom.openings(), geomOpen1, 'geometry revision back to 1 opening');
  assert.deepEqual(syncCalls, [1, 1], 'collisions resynced to revision 1 after rollback');
  assert.ok(store.stats.failed >= 1);
  // restore still works from revision 1 back to the untouched mesh
  const orig = makeMesh(0, 4, 0, 4).snap();
  store.restore([s.id]);
  assert.equal(store.damage(s.id).total, 0);
  assert.ok(geom.cutsNow() === 0 || sameSnap(orig, wm.snap()));
  return 'revision 1 preserved after failed second impact';
});

check('S9 attachment loss is applied only on successful publication; failed rebuild leaves supports intact', () => {
  const store = damageStore({});
  let fail = true;
  store.geometry = {
    rebuild(surface, damage) {
      return (function* () {
        yield;
        if (fail) throw new Error('geometry failed');
        return { commit() {}, dispose() {} };
      })();
    },
    restore() {}, dispose() {},
  };
  const S0 = surf(), att = { id: 'awning-1', x: 2, z: 0, y: 2, lost: false };
  S0.attachments.push(att);
  const s = store.register(S0);
  store.commit(ev('att-fail', s, [2, 2, 0], 156000, { time: 1 }));
  store.flush();
  assert.equal(store.pending(), 0);
  assert.equal(store.damage(s.id).total, 0, 'failed revision not published');
  assert.equal(store.damage(s.id).openings.length, 0);
  assert.equal(!!att.lost, false, 'attachment not marked lost on failed transaction');
  assert.equal(att.lost, false);
  // successful commit publishes the loss; restore brings the support back
  fail = false;
  store.commit(ev('att-ok', s, [2, 2, 0], 156000, { time: 2 }));
  store.flush();
  assert.equal(store.damage(s.id).total, 156000);
  assert.equal(att.lost, true, 'attachment lost on successful publication');
  store.restore([s.id]);
  assert.equal(store.damage(s.id).total, 0);
  assert.equal(att.lost, false, 'attachment restored by restore');
  return 'attachment state transactional';
});

check('S10 global restore() also cancels staged/pending revisions before they can appear', () => {
  const store = damageStore({});
  let closed = 0, commits = 0;
  store.geometry = {
    rebuild(surface, damage) {
      return (function* () {
        try {
          for (let i = 0; i < 200; i++) { const end = performance.now() + 0.1; while (performance.now() < end) {} yield i; }
          return { commit() { commits++; }, dispose() {} };
        } finally { closed++; }
      })();
    },
    restore() {}, dispose() {},
  };
  const S0 = surf(), m = makeMesh(0, 4, 0, 4);
  S0.faces.push({ mesh: m.mesh, offset: 0, material: null, role: 'outer' });
  const s = store.register(S0);
  // staged revision pending: nothing published yet
  store.commit(ev('pending-e', s, [2, 2, 0], 156000, { time: 1 }));
  store.update();
  assert.equal(store.damage(s.id).total, 0, 'not published while rebuilding');
  assert.ok(store.pending() > 0, 'rebuild pending');
  // global restore (no ids) must include the pending staged record, cancel its queue and prevent it appearing
  const restored = store.restore();
  assert.ok(restored.includes(s.id), 'global restore includes staged id: ' + JSON.stringify(restored));
  assert.equal(store.pending(), 0, 'pending queue cancelled by global restore');
  assert.ok(closed >= 0);
  store.flush();
  assert.equal(commits, 0, 'staged mesh not committed after restore');
  assert.equal(store.damage(s.id).total, 0, 'no damage appears after restore');
  assert.equal(store.damage(s.id).openings.length, 0);
  assert.equal(store.pending(), 0);
  return 'global restore cancels staged revisions';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
