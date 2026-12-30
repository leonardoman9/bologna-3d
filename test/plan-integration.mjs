// Integration checks with the REAL damage store (lib/breach-store.js from feat/distr-A), real traceDamage and
// the real bazooka. No simulated store: when A is not merged yet the test reports an explicit skip.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const THREE = await import('three');
const { traceDamage } = await import('../lib/breach-hit.js');
const { createBazooka } = await import('../lib/weapon-bazooka.js');

let damageStore;
try { ({ damageStore } = await import('../lib/breach-store.js')); }
catch (e) {
  console.error('NO    plan-integration: lib/breach-store.js REALE non disponibile (integrare feat/distr-A): ' + (e.code || e.message));
  process.exit(1);
}
let Geo, floors, createSpaces;
try {
  ({ Geo } = await import('../lib/geo.js'));
  ({ floors } = await import('../lib/places.js'));
  ({ createSpaces } = await import('../lib/breach-spaces.js'));
  if (typeof floors !== 'function') throw new Error('lib/places.js non esporta floors (integrare feat/distr-C)');
} catch (e) {
  console.error('NO    plan-integration: moduli reali C (Geo/floors/createSpaces) non disponibili: ' + (e.code || e.message));
  process.exit(1);
}

const results = [], checks = [];
const check = (name, fn) => { checks.push([name, fn]); };
const snapshot = mesh => ({ pos: Array.from(mesh.geometry.attributes.position.array), idx: Array.from(mesh.geometry.index.array) });
const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSnap = (a, b) => sameArr(a.pos, b.pos) && sameArr(a.idx, b.idx);

function wallMesh(z0 = 0, z1 = 10, y0 = -2, y1 = 8, x = 0, cols = 8, rows = 8) {
  // plane on x = constant; positions already in world/flat coordinates
  const pos = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    pos.push(x, y0 + (y1 - y0) * j / rows, z0 + (z1 - z0) * i / cols);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  m.updateMatrixWorld(true);
  return m;
}

function harness(store, geoOverride = null) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const calls = { fire: [], panic: [], bang: [], impact: [], boom: 0, breachHit: 0, order: [] };
  const ctx = {
    scene, camera, mode: 'walk', player: { x: 0, z: 0 },
    geo: geoOverride || {
      height: () => 0, floor: () => 0, vfloor: () => 0, below: () => null, holes: [], indoors: () => false,
      solid: { near: () => [] }, walls: { near: () => [] }, posts: { near: () => [] }, inBuilding: () => false, ceiling: () => 0, walkIn: [],
    },
    audio: { play(kind) { if (kind === 'boom') calls.boom++; } },
    craters: { make: () => null }, graffiti: { scrape() {} },
    breach: { store, covers: () => true, hit() { calls.breachHit++; }, deeper: () => false, rubble: null },
    towers: { probe: () => undefined, hit() {} },
    traffic: { driving: { v: null }, wake: v => v },
    movers: { near: () => [] },
    people: { list: [], panic: (x, z, r, t) => { calls.panic.push([r, t]); }, wake() {}, wakeLight() {} },
    indoorProps: { live: [], hitAt: () => null },
  };
  ctx.bus = { emit(type, data) { calls.order.push(type); if (type === 'bang') calls.bang.push(data); if (type === 'impact') calls.impact.push(data); } };
  ctx.fire = { blast(x, z, o = {}) {
    calls.fire.push({ x, z, o }); calls.order.push('blast');
    ctx.people.panic(x, z, o.panicR ?? 16, o.panicT ?? 4);
    if (o.bang !== false) ctx.bus.emit('bang', { x, z, r: 70, kind: 'blast' });
  } };
  const weapon = createBazooka(ctx);
  return { calls, ctx, weapon };
}

const owner = { id: 'house1', x: -5, z: 5 };
let store, S, mesh, origSnap, weapon, calls, ctx, firstHit, commitResults;

check('I1 real store + bazooka: the wall is really cut and has an opening', () => {
  ctx = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), geo: { solid: { near: () => [] }, walls: { near: () => [] } },
  };
  ctx.scene.add(ctx.camera);
  store = damageStore(ctx);
  mesh = wallMesh(0, 10, -2, 8, 0, 8, 8);
  ctx.scene.add(mesh);
  S = store.register({
    owners: [owner], kind: 0, a: [0, 0], b: [0, 10], y0: -2, y1: 8, role: 'wall',
    faces: [{ mesh, offset: 0, role: 'outer', material: null }], attachments: [],
  });
  assert.ok(S && S.id, 'surface registered');
  origSnap = snapshot(mesh);
  const h = harness(store);
  weapon = h.weapon; calls = h.calls; ctx = h.ctx;
  // real bazooka probe across the wall from outside
  firstHit = weapon.probe(8, 2, 5, -5, 5, 2);
  assert.ok(firstHit, 'probe finds the wall');
  assert.equal(firstHit.source, 'store', 'hit comes from the real damage store');
  assert.equal(firstHit.surface.id, S.id);
  assert.equal(firstHit.kind, 'wall');
  // spy on the real commit to inspect results (the real method does all mutations)
  const origCommit = store.commit.bind(store);
  commitResults = [];
  store.commit = ev => { const r = origCommit(ev); commitResults.push({ ev, r }); return r; };
  weapon._burst({ hit: firstHit, p: { x: firstHit.x, y: firstHit.y, z: firstHit.z }, y: firstHit.y }, { dir: { x: 1, y: 0, z: 0 } });
  const d = store.damage(S.id);
  assert.equal(commitResults.length, 1, 'one commit from the rocket');
  assert.equal(commitResults[0].r.applied, true);
  assert.equal(commitResults[0].ev.power, 156000, 'direct structural momentum 26 * 6000');
  assert.equal(commitResults[0].ev.blast, true, 'blast flag lets the store apply x1.8 once');
  assert.equal(commitResults[0].r.structural, 156000 * 1.8, 'store applies the x1.8 boost exactly once');
  assert.ok(d.total > 0, 'damage total > 0');
  assert.ok(d.openings.length > 0, 'wall opening derived from the damage grid: ' + d.openings.length);
  assert.ok(store.journalSize() > 0, 'triangles journaled');
  assert.ok(!sameSnap(origSnap, snapshot(mesh)), 'wall mesh was really cut');
  assert.equal(calls.breachHit, 0, 'migrated surface does not call the legacy breach path');
  return `openings=${d.openings.length}, total=${d.total}, journal=${store.journalSize()}`;
});

check('I2 second rocket with a distinct id 100 ms later is applied (not a duplicate)', async () => {
  await new Promise(r => setTimeout(r, 100));
  const before = { commits: store.stats.commits, duplicate: store.stats.duplicate, rev: store.damage(S.id).revision };
  const h2 = weapon.probe(8, 2, 8, -5, 8, 2);
  assert.ok(h2 && h2.source === 'store', 'second probe hits an intact stretch of the wall');
  weapon._burst({ hit: h2, p: { x: h2.x, y: h2.y, z: h2.z }, y: h2.y }, { dir: { x: 1, y: 0, z: 0 } });
  assert.equal(commitResults.length, 2, 'second commit sent');
  const [e1, e2] = commitResults;
  assert.notEqual(e1.ev.id, e2.ev.id, 'distinct rocket ids');
  assert.equal(e2.r.duplicate, undefined, 'second event id is not a duplicate');
  assert.equal(e2.r.applied, true, 'second rocket commit is applied');
  assert.equal(store.stats.duplicate, before.duplicate, 'store did not classify it as duplicate');
  assert.ok(store.damage(S.id).revision > before.rev, 'revision advanced after the second rocket');
  return `ids ${e1.ev.id} / ${e2.ev.id}, commits ${store.stats.commits}`;
});

check('I3 the hole lets a rocket through to the far side', () => {
  const d = store.damage(S.id);
  const open = d.openings.find(o => o.through);
  assert.ok(open, 'there is a through opening');
  let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of open.polygon) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const u = (u0 + u1) / 2, y = (y0 + y1) / 2;
  // canonical line a=[0,0] -> b=[0,10]: u runs along z
  const out = {};
  const hit = traceDamage(ctx, -5, y, u, 8, y, u, out);
  assert.equal(hit, false, 'segment crosses the through opening without hitting the wall: ' + (out.id || 'none'));
  // slightly outside the opening the same wall still stops the ray
  assert.equal(traceDamage(ctx, -5, 7.5, 9.9, 8, 7.5, 9.9, out), true);
  assert.equal(out.id, S.id);
  return `opening centre u=${u.toFixed(2)}, y=${y.toFixed(2)}`;
});

check('I4 solaio: real store slab is hit from below, opened and passable', () => {
  const slab = store.register({ owners: [owner], polygon: [[2, 2], [6, 2], [6, 6], [2, 6]], y0: 3, y1: 3.4, holes: [] });
  assert.ok(slab?.id, 'slab registered in the real store');
  const out = {};
  assert.equal(traceDamage(ctx, 4, 1, 4, 4, 6, 4, out), true);
  assert.equal(out.id, slab.id); assert.ok(out.ny < 0, 'ray from below hits the slab underside');
  const ev = store.commit({ id: 'slab-1', source: 'bazooka', power: 156000, radius: 2.4, blast: true, time: 100,
    hit: { id: 'h-slab', kind: 'slab', t: .5, x: 4, y: 3, z: 4, nx: 0, ny: -1, nz: 0, owner: slab.id }, slabId: slab.id });
  assert.equal(ev.applied, true, 'slab commit applied');
  assert.ok((store.damage(slab.id)?.openings?.length || 0) > 0, 'slab hole created: ' + (store.damage(slab.id)?.openings?.length || 0));
  const open = store.damage(slab.id).openings.find(o => o.through);
  assert.ok(open, 'slab opening is through');
  // same ray now crosses the hole (below -> above) without hitting the slab
  assert.equal(traceDamage(ctx, 4, 1, 4, 4, 6, 4, out), false, 'ray passes through the slab hole');
  return 'slab hit from below and hole created';
});

check('I6 invalidation (tower/column collapse) and restore reactivation work on the real store', async () => {
  const { invalidateDamageArea } = await import('../lib/breach-hit.js');
  const towerOwner = { id: 'tower-inv', x: 30, z: 25 };
  const S2 = store.register({ owners: [towerOwner], kind: 0, a: [25, 25], b: [35, 25], y0: -2, y1: 8, role: 'wall', faces: [], attachments: [] });
  assert.equal(typeof store.invalidate, 'function', 'A store exposes invalidate');
  assert.equal(typeof store.reactivate, 'function', 'A store exposes reactivate');
  const ok = invalidateDamageArea(ctx, 30, 25, 2, 'tower-collapse', { id: 'tower-inv', box: [20, 20, 40, 30] });
  assert.equal(ok, true, 'invalidateDamageArea called the store');
  assert.equal(store.get(S2.id).invalidated, true, 'get(id) still returns the record with invalidated:true');
  assert.ok(!store.near(30, 25, 2).some(S => S.id === S2.id), 'store query excludes invalidated records');
  const outInv = {};
  assert.equal(traceDamage(ctx, 24, 2, 25, 36, 2, 25, outInv), false, 'hit-test ignores invalidated surfaces: ' + (outInv.id || 'none'));
  const res = store.commit({ id: 'inv-1', source: 'bazooka', power: 156000, radius: 2, blast: true, time: 200,
    hit: { id: 'h-inv', kind: 'wall', t: .5, x: 30, y: 2, z: 25, nx: 0, ny: 0, nz: 1, owner: S2.id }, surfaceId: S2.id });
  assert.equal(res.applied, false, 'invalidated surface takes no more damage');
  assert.equal(res.invalidated, true);
  // restore must reactivate (not re-invalidate) the same structure; the surface becomes hittable again
  const okBack = invalidateDamageArea(ctx, 30, 25, 2, 'tower-restore', { id: 'tower-inv', box: [20, 20, 40, 30] });
  assert.equal(okBack, true, 'restore path found the store reactivation method');
  assert.equal(store.get(S2.id).invalidated, false, 'surface reactivated by tower-restore');
  assert.ok(store.near(30, 25, 2).some(S => S.id === S2.id), 'reactivated surface is back in queries');
  const outBack = {};
  assert.equal(traceDamage(ctx, 24, 2, 25, 36, 2, 25, outBack), true, 'reactivated surface is hit again');
  assert.equal(outBack.id, S2.id);
  const res2 = store.commit({ id: 'inv-2', source: 'bazooka', power: 156000, radius: 2, blast: true, time: 201,
    hit: { id: 'h-inv2', kind: 'wall', t: .5, x: 30, y: 2, z: 25, nx: 0, ny: 0, nz: 1, owner: S2.id }, surfaceId: S2.id });
  assert.equal(res2.applied, true, 'reactivated surface takes damage again only after tower-restore');
  return 'invalidate -> hidden + reactivate -> hittable';
});

function realBuildingCtx(building) {
  const ctx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), geo: null };
  ctx.scene.add(ctx.camera);
  const geo = new Geo(); floors(geo); if (!geo.height) geo.height = () => 0;
  ctx.geo = geo;
  const store = damageStore(ctx);
  const spaces = createSpaces(ctx, store);
  const ring = building.p[0];
  let best = null, bl = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L > bl) { bl = L; best = [a, c]; }
  }
  const dx = (best[1][0] - best[0][0]) / bl, dz = (best[1][1] - best[0][1]) / bl;
  const facade = { id: 'facade:test', owners: ['house:test'], building, buildingRef: building, kind: 0,
    a: best[0], b: best[1], nx: dz, nz: -dx, thickness: .42, y0: 0, y1: building.h, faces: [], attachments: [] };
  spaces.ensure(facade, { x: (best[0][0] + best[1][0]) / 2, z: (best[0][1] + best[1][1]) / 2, y: 1, floor: 0 });
  return { ctx, geo, store, spaces };
}

check('I7 regressione: bazooka non confonde il solaio reale (2.96-3.18) con il terreno', () => {
  const b = { k: 'house', h: 6.36, st: 0, r: .3, w: ['0000'], p: [[[0, 0], [10, 0], [10, 8], [0, 8]]], floorHeights: [3.18] };
  const { ctx: base, geo, store, spaces } = realBuildingCtx(b);
  const slab = spaces.slabsFor(b).map(s => store.get(s.id) || s).find(s => Math.abs(s.y0 - 2.96) < 1e-3 && Math.abs(s.y1 - 3.18) < 1e-3);
  assert.ok(slab, 'real createSpaces slab 2.96-3.18 registered in the damage store');
  // real multi-level geo.floor confirms the movement STEP tolerance that used to fool the bazooka
  assert.ok(Math.abs(geo.floor(5, 4, 2.6) - 3.18) < 1e-6, 'geo.floor(x,z,2.6) returns the upper slab (STEP tolerance)');
  assert.equal(geo.floor(5, 4), 0, 'street floor without y argument is 0');
  const h = harness(store, geo), w = h.weapon;
  const out = {};
  // 2.25 -> 2.60: below the slab, empty air: no structural hit and no ground hit
  assert.equal(traceDamage(h.ctx, 5, 2.25, 4, 5, 2.6, 4, out), false, 'traceDamage: no obstacle below the slab');
  const p1 = w.probe(5, 2.6, 4, 5, 4, 2.25);
  assert.ok(!p1 || p1.kind !== 'ground', 'bazooka must not report ground 60 cm below the slab: ' + (p1 && p1.kind));
  // 2.80 -> 3.15: crosses the slab underside; slab wins over the false ground candidate
  assert.equal(traceDamage(h.ctx, 5, 2.8, 4, 5, 3.15, 4, out), true);
  assert.equal(out.id, slab.id, 'traceDamage hits the real slab from below');
  const p2 = w.probe(5, 3.15, 4, 5, 4, 2.8);
  assert.ok(p2 && p2.kind !== 'ground' && p2.slab && p2.slab.id === slab.id, 'bazooka hits the slab, not ground: ' + (p2 && p2.kind));
  // 3.40 -> 3.05: crosses the slab top from above; slab wins over the false ground candidate
  assert.equal(traceDamage(h.ctx, 5, 3.4, 4, 5, 3.05, 4, out), true);
  assert.equal(out.id, slab.id, 'traceDamage hits the real slab from above');
  const p3 = w.probe(5, 3.05, 4, 5, 4, 3.4);
  assert.ok(p3 && p3.kind !== 'ground' && p3.slab && p3.slab.id === slab.id, 'bazooka hits the slab from above, not ground: ' + (p3 && p3.kind));
  return `slab=${slab.id} floor2.6=${geo.floor(5, 4, 2.6)} street=${geo.floor(5, 4)}`;
});

check('I8 regressione: un cortile escluso dal footprint non ha un solaio invisibile', () => {
  const b = { k: 'house', h: 6.36, st: 0, r: .3, w: [['0000'], ['0000']], p: [[[0, 0], [12, 0], [12, 12], [0, 12]], [[4, 4], [8, 4], [8, 8], [4, 8]]], floorHeights: [3.18] };
  const { geo, store } = realBuildingCtx(b);
  const slabs = store.all().filter(s => s.polygon && !(s.a && s.b));
  assert.ok(slabs.length >= 2, 'courtyard building has real slabs registered');
  const out = {};
  // vertical ray through the middle of the courtyard (6,6): outside the usable footprint (inner ring)
  assert.equal(traceDamage({ damageStore: store, geo }, 6, 1, 6, 6, 7, 6, out), false, 'no slab hit inside the courtyard hole: ' + (out.id || 'none'));
  const h = harness(store, geo);
  const p = h.weapon.probe(6, 7, 6, 6, 6, 1);
  assert.ok(!p || p.kind !== 'slab', 'bazooka does not hit a slab in the courtyard: ' + (p && p.kind));
  // while a ray through the solid wing still hits the slab
  assert.equal(traceDamage({ damageStore: store, geo }, 2, 1, 6, 2, 7, 6, out), true, 'ray through the solid wing hits a slab');
  assert.ok(out.slab, 'hit is a slab');
  return 'courtyard hole respected';
});

check('I9 regressione: un muro 10 cm sopra un solaio registrato non viene nascosto dal solaio', () => {
  const geo = new Geo(); floors(geo);
  const ctx = { geo, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), damageStore: null };
  const store = damageStore(ctx);
  const slab = store.register({ owners: ['house:test'], polygon: [[0, 0], [10, 0], [10, 10], [0, 10]], y0: 2.96, y1: 3.18, holes: [] });
  assert.ok(slab && slab.id, 'real slab registered');
  geo.addWall([5, 0], [5, 10], 0, { id: 'wallAbove', h: 8 }, 3.28, 6);
  const out = {};
  // ray at y=3.28 (10 cm above the slab top) meets only the unregistered legacy wall
  const hit = traceDamage({ damageStore: store, geo }, 0, 3.28, 5, 10, 3.28, 5, out);
  assert.equal(hit, true, 'legacy wall 10 cm above the slab must be hit');
  assert.ok(out.source === 'legacy' && out.kind === 'wall', 'hit is the wall, not the slab: ' + out.source + '/' + out.kind);
  // without the slab the same wall is hit too
  const empty = damageStore({ geo }); // fresh real store, empty
  assert.equal(traceDamage({ damageStore: empty, geo }, 0, 3.28, 5, 10, 3.28, 5, out), true, 'same wall hit without slab');
  assert.equal(out.source, 'legacy');
  return 'wall above slab hit in both cases';
});

check('I5 restore and mend put the real mesh back byte-identical', () => {
  const restored = store.restore([S.id]);
  assert.ok(restored.includes(S.id));
  assert.ok(sameSnap(origSnap, snapshot(mesh)), 'restore gives back original positions and indices byte-identical');
  assert.equal(store.journalSize(), 0, 'journal empty after restore');
  assert.equal(store.damage(S.id).total, 0, 'damage cleared');
  assert.equal(store.damage(S.id).openings.length, 0, 'openings cleared');
  // damage again and mend with every owner far away
  const hit = weapon.probe(8, 2, 5, -5, 5, 2);
  assert.ok(hit && hit.source === 'store');
  weapon._burst({ hit, p: { x: hit.x, y: hit.y, z: hit.z }, y: hit.y }, { dir: { x: 1, y: 0, z: 0 } });
  store.flush();
  assert.ok(!sameSnap(origSnap, snapshot(mesh)), 'cut again before mend');
  const ids = store.mend(() => true);
  assert.ok(ids.includes(S.id) || ids.some(r => r === S.id), 'mend restored the surface: ' + JSON.stringify(ids));
  assert.ok(sameSnap(origSnap, snapshot(mesh)), 'mend restores the mesh byte-identical');
  assert.equal(store.journalSize(), 0);
  return 'restore + mend byte-identical';
});

for (const [name, fn] of checks) {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); }
  catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); }
}
const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
