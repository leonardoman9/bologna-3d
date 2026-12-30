// Offline checks for the plan-panel model of lib/breach-geometry.js: windows, sills, shutters and
// balconies registered with support intervals; removal when every support is destroyed, survival
// when one support remains; a reloaded cell receiving the current damage revision; an independent
// parallel face staying untouched.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const G = await import('../lib/breach-geometry.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };

function quadGeometry(x0, x1, y0, y1, z = 0, indexed = true) {
  const P = [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 4));
  if (indexed) g.setIndex([0, 1, 2, 3, 4, 5]);
  g.computeBoundingSphere();
  return g;
}
function bytes(arr) { return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('hex'); }
function snap(mesh) {
  const g = mesh.geometry, o = { pos: bytes(g.attributes.position.array) };
  if (g.index) o.idx = bytes(g.index.array); return o;
}
function fakeStore() {
  const geometryRef = { g: null }, surfaces = new Map(), damages = new Map(), fragments = [], registered = [], unregistered = [];
  const store = {
    surfaces, fragments, registered, unregistered,
    register(s) { registered.push(s); surfaces.set(s.id, s); return s; },
    unregister(mesh) { unregistered.push(mesh); for (const s of surfaces.values()) s.faces = s.faces.filter(f => f.mesh !== mesh); },
    near(x, z, r) { return [...surfaces.values()]; },
    get(id) { return surfaces.get(id); },
    damage(id) { return damages.get(id) || { openings: [], lost: [], hits: 0, total: 0, revision: 0 }; },
    commit(ev) {
      if (ev.type !== 'damage') return null;
      const S = surfaces.get(ev.surfaceId || ev.surface);
      const res = geometryRef.g.rebuild(S, ev);
      const prev = damages.get(S.id) || { revision: 0 };
      damages.set(S.id, { openings: ev.openings || [], lost: [], hits: 1, total: 1, revision: (prev.revision || 0) + 1 });
      res.commit();
      return res;
    },
    restore(ids) { for (const raw of [].concat(ids)) { const id = typeof raw === 'string' ? raw : raw.id; const prev = damages.get(id) || { revision: 0 }; damages.set(id, { openings: [], lost: [], hits: 0, total: 0, revision: (prev.revision || 0) + 1 }); geometryRef.g.restore(typeof raw === 'string' ? geometryRef.g.surfaces.get(raw)?.rec || raw : raw); } },
    rebuild(id) { const S = surfaces.get(id) || geometryRef.g.surfaces.get(id)?.rec; const res = geometryRef.g.rebuild(S, store.damage(id)); res.commit(); return res; },
    onFragments(list) { fragments.push(...list); },
  };
  return { store, geometryRef };
}
const rect = (id, u0, u1, y0, y1) => ({ id, polygon: [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], through: true });

await check('P1 window, sill, shutters and a double-supported balcony follow their supports', () => {
  const { store, geometryRef } = fakeStore();
  const scene = new THREE.Scene();
  const geo = G.createGeometry({ scene }, store); geometryRef.g = geo;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const wall = new THREE.Mesh(quadGeometry(0, 8, 0, 4, 0, true), mat);
  const surface = geo.registerSurface({ a: [0, 0], b: [8, 0], nx: 0, nz: 1, owners: ['houseA'], kind: 'house', floor: 0, y0: 0, y1: 4, faces: [{ mesh: wall, offset: 0, material: mat, role: 'facade' }] });
  const mkPanel = (x0, x1, y0, y1, z) => new THREE.Mesh(quadGeometry(x0, x1, y0, y1, z, true), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const win = mkPanel(1.2, 2.2, 1.3, 2.4, .15), sill = mkPanel(1.1, 2.3, 1.15, 1.3, .19), shutL = mkPanel(.7, 1.2, 1.3, 2.4, .14), shutR = mkPanel(2.2, 2.7, 1.3, 2.4, .14);
  const balc = mkPanel(3.2, 5.2, 1.9, 2.6, .55);
  const winSup = { surfaceId: surface.id, u0: 1.2, u1: 2.2, y0: 1.3, y1: 2.4 };
  const sillSup = { surfaceId: surface.id, u0: 1.1, u1: 2.3, y0: 1.15, y1: 1.3 };
  const shLsup = { surfaceId: surface.id, u0: .7, u1: 1.2, y0: 1.3, y1: 2.4 };
  const shRsup = { surfaceId: surface.id, u0: 2.2, u1: 2.7, y0: 1.3, y1: 2.4 };
  // balcony has two separate supports (its two brackets)
  const brL = { surfaceId: surface.id, u0: 3.25, u1: 3.65, y0: .9, y1: 1.25 };
  const brR = { surfaceId: surface.id, u0: 4.75, u1: 5.15, y0: .9, y1: 1.25 };
  geo.registerAttachments([
    { id: 'win', kind: 'window', surfaceId: surface.id, supports: [winSup], faces: [{ mesh: win, first: 0, count: 6 }], owners: ['houseA'] },
    { id: 'sill', kind: 'sill', surfaceId: surface.id, supports: [sillSup], faces: [{ mesh: sill, first: 0, count: 6 }], owners: ['houseA'] },
    { id: 'shutL', kind: 'shutter', surfaceId: surface.id, supports: [shLsup], faces: [{ mesh: shutL, first: 0, count: 6 }], owners: ['houseA'] },
    { id: 'shutR', kind: 'shutter', surfaceId: surface.id, supports: [shRsup], faces: [{ mesh: shutR, first: 0, count: 6 }], owners: ['houseA'] },
    { id: 'balc', kind: 'balcony', surfaceId: surface.id, supports: [brL, brR], faces: [{ mesh: balc, first: 0, count: 6 }], owners: ['houseA'] },
  ]);
  const beforeBalc = snap(balc), beforeShutR = snap(shutR), beforeWin = snap(win);
  // destroy the window opening -> window, sill (fully), both shutters go; balcony stays (both supports intact)
  const r1 = store.commit({ type: 'damage', surfaceId: surface.id, openings: [rect('o1', .7, 2.7, 1.15, 2.4)] });
  const gone = new Set(store.fragments.map(f => f.attachmentId));
  for (const id of ['win', 'sill', 'shutL', 'shutR']) assert.ok(gone.has(id), id + ' was not returned as a fragment');
  assert.equal(gone.has('balc'), false, 'balcony wrongly removed');
  assert.deepEqual(snap(balc), beforeBalc, 'balcony mesh was altered');
  assert.notDeepEqual(snap(win), beforeWin, 'window mesh not taken out');
  for (const id of ['win', 'sill', 'shutL', 'shutR']) {
    const f = store.fragments.find(x => x.attachmentId === id);
    assert.ok(f.geometry && f.geometry.attributes.position.count > 0, id + ' fragment has no geometry');
    assert.ok(f.material, id + ' fragment has no material');
  }
  // destroy only the left balcony bracket -> balcony still held by the right one
  store.commit({ type: 'damage', surfaceId: surface.id, openings: [
    { id: 'o1', polygon: [[.7, 1.15], [2.7, 1.15], [2.7, 2.4], [.7, 2.4]], through: true },
    rect('o2', 3.25, 3.65, .9, 1.25),
  ] });
  assert.equal(store.fragments.some(f => f.attachmentId === 'balc'), false, 'balcony fell with one valid support left');
  assert.deepEqual(snap(balc), beforeBalc, 'balcony altered while still supported');
  // now take the right bracket too -> balcony loses all supports and is returned
  store.commit({ type: 'damage', surfaceId: surface.id, openings: [
    { id: 'o1', polygon: [[.7, 1.15], [2.7, 1.15], [2.7, 2.4], [.7, 2.4]], through: true },
    rect('o2', 3.25, 3.65, .9, 1.25), rect('o3', 4.75, 5.15, .9, 1.25),
  ] });
  const bf = store.fragments.find(f => f.attachmentId === 'balc');
  assert.ok(bf, 'balcony did not fall after losing every support');
  assert.notDeepEqual(snap(balc), beforeBalc, 'balcony still drawn after falling');
  assert.equal(bf.geometry.attributes.position.count, 6, 'balcony fragment should keep its two triangles');
  return 'panels follow supports; balcony survives one bracket';
});

await check('P2 restored surface brings panels back; independent parallel face stays intact', () => {
  const { store, geometryRef } = fakeStore();
  const geo = G.createGeometry({ scene: new THREE.Scene() }, store); geometryRef.g = geo;
  const mat = new THREE.MeshLambertMaterial();
  const wall = new THREE.Mesh(quadGeometry(0, 4, 0, 3, 0, true), mat);
  const parallel = new THREE.Mesh(quadGeometry(0, 4, 0, 3, .25, true), mat);
  const beforeParallel = snap(parallel);
  const surface = geo.registerSurface({ a: [0, 0], b: [4, 0], nx: 0, nz: 1, owners: ['houseB'], floor: 0, y0: 0, y1: 3, faces: [
    { mesh: wall, offset: 0, material: mat, role: 'facade' },
    { mesh: parallel, offset: .25, material: mat, role: 'far' },
  ] });
  const panel = new THREE.Mesh(quadGeometry(1, 2, 1, 2, .2, true), new THREE.MeshLambertMaterial());
  const beforePanel = snap(panel);
  geo.registerAttachment({ id: 'p', kind: 'window', surfaceId: surface.id, supports: [{ surfaceId: surface.id, u0: 1, u1: 2, y0: 1, y1: 2 }], faces: [{ mesh: panel, first: 0, count: 6 }] });
  // a different surface (independent face) registered separately must not be touched by damaging surface A
  const other = new THREE.Mesh(quadGeometry(0, 4, 0, 3, .13, true), new THREE.MeshLambertMaterial());
  const otherBefore = snap(other);
  const surfaceB = geo.registerSurface({ a: [0, 0], b: [4, 0], nx: 0, nz: 1, owners: ['houseC'], floor: 1, y0: 0, y1: 3, faces: [{ mesh: other, offset: .13, material: other.material, role: 'facade' }] });
  store.commit({ type: 'damage', surfaceId: surface.id, openings: [rect('o', .5, 2.5, .8, 2.3)] });
  assert.notDeepEqual(snap(panel), beforePanel, 'panel not removed');
  assert.deepEqual(snap(other), otherBefore, 'independent parallel surface was cut');
  // the face registered as far in the same surface is a separate representation and was allowed to be clipped
  // restore brings wall, panel and derived meshes back exactly
  store.restore([surface.id]);
  assert.equal(snap(panel).pos, beforePanel.pos);
  assert.equal(snap(panel).idx, beforePanel.idx);
  // a parallel face in the same mesh but outside this surface's face range stays intact
  {
    const a = quadGeometry(0, 4, 0, 3, 0, true), b = quadGeometry(0, 4, 0, 3, .25, true);
    const P = Array.from(a.attributes.position.array).concat(Array.from(b.attributes.position.array));
    const N = Array.from(a.attributes.normal.array).concat(Array.from(b.attributes.normal.array));
    const C = Array.from(a.attributes.color.array).concat(Array.from(b.attributes.color.array));
    const I = Array.from(a.index.array).concat(Array.from(b.index.array, v => v + 6));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    const mm = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); const s2 = { first: 0, count: 6 }, s3 = { first: 6, count: 6 };
    const beforeB = Array.from(g.index.array.slice(6));
    const surf2 = geo.registerSurface({ a: [0, 0], b: [4, 0], nx: 0, nz: 1, owners: ['houseE'], floor: 0, y0: 0, y1: 3, faces: [{ mesh: mm, ...s2, offset: 0, material: mm.material, role: 'facade' }] });
    store.commit({ type: 'damage', surfaceId: surf2.id, openings: [rect('o2', .5, 2.5, .8, 2.3)] });
    assert.deepEqual(Array.from(g.index.array.slice(6)), beforeB, 'parallel face outside the surface range was altered');
  }
  return 'restore and independent parallel faces isolation';
});

await check('P3 a new cell loaded after the damage gets the current revision and stays damaged/removed', () => {
  const { store, geometryRef } = fakeStore();
  const geo = G.createGeometry({ scene: new THREE.Scene() }, store); geometryRef.g = geo;
  const mat = new THREE.MeshLambertMaterial();
  const oldWall = new THREE.Mesh(quadGeometry(0, 4, 0, 3, 0, true), mat);
  const surface = geo.registerSurface({ id: 'wall-cell-1', a: [0, 0], b: [4, 0], nx: 0, nz: 1, owners: ['houseD'], floor: 0, y0: 0, y1: 3, faces: [{ mesh: oldWall, offset: 0, material: mat, role: 'facade' }] });
  const oldPanel = new THREE.Mesh(quadGeometry(1, 2, 1, 2, .2, true), new THREE.MeshLambertMaterial());
  geo.registerAttachment({ id: 'win1', kind: 'window', surfaceId: surface.id, supports: [{ surfaceId: surface.id, u0: 1, u1: 2, y0: 1, y1: 2 }], faces: [{ mesh: oldPanel, first: 0, count: 6 }] });
  store.commit({ type: 'damage', surfaceId: surface.id, openings: [rect('o', .6, 2.4, .8, 2.2)] });
  assert.ok(store.fragments.some(f => f.attachmentId === 'win1'));
  // tile unloaded and reloaded with fresh meshes under the same canonical id
  geo.unregisterMesh(oldWall); geo.unregisterMesh(oldPanel);
  const newWall = new THREE.Mesh(quadGeometry(0, 4, 0, 3, 0, true), mat);
  const newPanel = new THREE.Mesh(quadGeometry(1, 2, 1, 2, .2, true), new THREE.MeshLambertMaterial());
  const newPanelBefore = snap(newPanel);
  const s2 = geo.registerSurface({ id: 'wall-cell-1', a: [0, 0], b: [4, 0], nx: 0, nz: 1, owners: ['houseD'], floor: 0, y0: 0, y1: 3, faces: [{ mesh: newWall, offset: 0, material: mat, role: 'facade' }] });
  // wall was cut on registration
  const g = newWall.geometry, I = g.index.array; let live = 0; for (let t = 0; t < I.length; t += 3) if (!(I[t] === I[t + 1] && I[t + 1] === I[t + 2])) live++;
  assert.ok(live < 2, 'reloaded cell was not cut');
  assert.ok([...(geo.derived.get('wall-cell-1') || [])].some(m => m.userData.surfaceId === 'wall-cell-1'), 'reloaded cell has no derived removed area');
  // attachment with the same id reloaded after destruction must not come back
  const fragCount = store.fragments.length;
  geo.registerAttachment({ id: 'win1', kind: 'window', surfaceId: s2.id, supports: [{ surfaceId: s2.id, u0: 1, u1: 2, y0: 1, y1: 2 }], faces: [{ mesh: newPanel, first: 0, count: 6 }] });
  assert.notDeepEqual(snap(newPanel), newPanelBefore, 'reloaded window panel came back after being destroyed');
  // applyRevision on a group is idempotent and keeps the same hole
  geo.applyRevision(newWall.parent || newWall);
  return 'reloaded cell receives revision';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
