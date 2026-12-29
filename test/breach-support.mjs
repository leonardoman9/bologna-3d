// Offline checks for the local support graph (lib/indoor.js) and its physics:
// wall/slab -> prop/attachment -> objects resting on them; residual support geometry; dead colliders removed;
// fixed bodies turned dynamic and sleeping bodies woken; restore puts things back without duplicates;
// a prop falls through an opened slab and rests on the next intact one.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { startPhysics } = await import('../lib/physics.js');
const { indoorProps, registerProp, SupportGraph } = await import('../lib/indoor.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); } };

// Minimal store matching A's public API (records in maps, damage openings, onChange/onRestore); one wall and two slabs.
function makeStore() {
  const surfaces = new Map(), slabs = new Map(), damages = new Map(), changeL = [], restoreL = [];
  const wall = { id: 'wall-s', owners: ['house'], kind: 0, a: [0, 0], b: [6, 0], nx: 0, nz: -1, thickness: .3, y0: 0, y1: 4, faces: [], attachments: [] };
  surfaces.set(wall.id, wall);
  const upper = { id: 'slab-up', _isSlab: true, polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 3.0, y1: 3.2, holes: [], owners: ['house'], attachments: [], faces: [] };
  const lower = { id: 'slab-low', _isSlab: true, polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: .2, y1: .4, holes: [], owners: ['house'], attachments: [], faces: [] };
  slabs.set(upper.id, upper); slabs.set(lower.id, lower);
  const get = id => surfaces.get(id) || slabs.get(id) || null;
  const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (((a[1] > z) !== (b[1] > z)) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const store = {
    surfaces, slabs, damages,
    get, damage(id) { return damages.get(id) || { id, openings: [], lost: [], events: [], hits: 0, total: 0 }; },
    near(x, z, r = 0) {
      const out = [];
      for (const s of slabs.values()) { const p = s.polygon; if (x >= Math.min(...p.map(q => q[0])) - r && x <= Math.max(...p.map(q => q[0])) + r && z >= Math.min(...p.map(q => q[1])) - r && z <= Math.max(...p.map(q => q[1])) + r) out.push(s); }
      for (const s of surfaces.values()) { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (L * L))); if (Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) <= r + s.thickness) out.push(s); }
      return out;
    },
    setOpenings(id, polygons) {
      const prev = damages.get(id) || { id, openings: [], lost: [], events: [], hits: 0, total: 0 };
      const d = { ...prev, openings: polygons.map((poly, i) => ({ id: id + ':o' + i, surfaceId: id, slabId: id, polygon: poly, through: true })), hits: (prev.hits || 0) + 1 };
      damages.set(id, d);
      if (id === 'slab-up') upper.holes = polygons.slice();
      for (const fn of changeL) fn({ type: 'commit', ids: [id], results: [{ applied: true, id }] });
    },
    restore(id) {
      const prev = damages.get(id) || { id };
      damages.set(id, { ...prev, openings: [], lost: [], hits: 0, total: 0 });
      if (id === 'slab-up') upper.holes = [];
      for (const fn of restoreL) fn([id]);
      for (const fn of changeL) fn({ type: 'restore', ids: [id], results: [] });
      return [id];
    },
    onChange(fn) { changeL.push(fn); return () => { const i = changeL.indexOf(fn); if (i >= 0) changeL.splice(i, 1); }; },
    onRestore(fn) { restoreL.push(fn); return () => { const i = restoreL.indexOf(fn); if (i >= 0) restoreL.splice(i, 1); }; },
  };
  return { store, wall, upper, lower };
}
function makeCtx(store) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  camera.position.set(11, 1.7, 11);
  const geo = {
    height: () => 0, inBuilding: () => null,
    walls: { m: new Map(), near: () => [] }, posts: { m: new Map() }, solid: { near: () => [] },
    floor: () => 0,
  };
  const bus = { on() {}, emit() {} };
  const ctx = {
    scene, camera, geo, quality: 2, mode: 'walk', bus,
    player: { x: 11, z: 11, yaw: 0, lift: 0, speed: 0 },
    focus: new THREE.Vector3(11, 0, 11),
    movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    damageStore: store,
  };
  return ctx;
}
function furniture(ctx, x, y, z, w = .6, h = .75, d = .5) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial());
  m.position.set(x, y, z); ctx.scene.add(m); m.updateMatrixWorld(true);
  return registerProp(ctx, m, { mass: 8 });
}

await check('S1 slab opening drops table and chair: fixed->dynamic, awake, dead floor/fixed colliders removed', async () => {
  const { store } = makeStore();
  const ctx = makeCtx(store);
  await startPhysics(ctx);
  const indoor = indoorProps(ctx); assert.ok(indoor.start(), 'Rapier indoor world started');
  const table = furniture(ctx, 1, 3.2 + .012, 1, .7, .75, .5);
  const chair = furniture(ctx, 1.6, 3.2 + .012, 1.2, .4, .55, .4);
  // a fixed counter tied to the upper slab is a support collider that must disappear with it
  indoor.solid(2.4, 3.2 + .5, 1, .4, .5, .4, 0, 'slab:slab-up');
  assert.ok(table.supportNode && chair.supportNode, 'props registered in support graph');
  assert.equal(table.supportNode.lost, false); assert.equal(chair.supportNode.lost, false);
  const before = indoor.world.colliders.len();
  // bodies exist as fixed colliders with floor tiles under them before the damage
  indoor.body(table); indoor.body(chair);
  assert.ok(table.rb.isFixed() && chair.rb.isFixed(), 'props start fixed');
  for (let i = 0; i < 5; i++) indoor.update(1 / 60);
  const withBodies = indoor.world.colliders.len();
  assert.ok(withBodies >= before, 'floor tiles laid under room props');
  // remove the slab under both through an opening in the actual damage model
  const hole = [[.4, .4], [2.3, .4], [2.3, 2.0], [.4, 2.0]];
  store.setOpenings('slab-up', [hole]);
  assert.equal(table.supportNode.lost, true, 'table lost support');
  assert.equal(chair.supportNode.lost, true, 'chair lost support');
  assert.equal(table.fell, true); assert.equal(chair.fell, true);
  assert.equal(table.rb.isFixed(), false, 'table body became dynamic');
  assert.equal(chair.rb.isFixed(), false, 'chair body became dynamic');
  assert.equal(table.rb.isSleeping(), false, 'table awake'); assert.equal(chair.rb.isSleeping(), false, 'chair awake');
  const after = indoor.world.colliders.len();
  assert.ok(after < withBodies, `dead support colliders removed (${withBodies} -> ${after})`);
  assert.ok(indoor.fixed.every(b => b[8] !== 'slab:slab-up'), 'fixed counter collider tied to removed slab dropped');
  return `colliders ${withBodies}->${after}, fixed counter gone`;
});

await check('S2 falling table goes through the opened slab and rests on the next intact slab (not through it)', async () => {
  const { store } = makeStore();
  const ctx = makeCtx(store);
  await startPhysics(ctx);
  const indoor = indoorProps(ctx); assert.ok(indoor.start());
  const table = furniture(ctx, 1, 3.2 + .012, 1, .7, .75, .5);
  indoor.body(table); indoor.update(1 / 60);
  store.setOpenings('slab-up', [[[.2, .2], [2.2, .2], [2.2, 2.2], [.2, 2.2]]]);
  assert.equal(table.fell, true);
  let minY = Infinity;
  for (let i = 0; i < 260; i++) { indoor.update(1 / 60); minY = Math.min(minY, table.at.y); }
  const bottom = table.at.y - table.height / 2;
  assert.ok(table.at.y < 3.2 - 1, 'table actually fell below the opened slab: y=' + table.at.y.toFixed(2));
  assert.ok(Math.abs(bottom - .4) < .25, 'table rests on the lower intact slab top (.4), bottom=' + bottom.toFixed(3));
  assert.ok(bottom > .4 - .2, 'table did not cross the intact lower slab');
  assert.equal(table.falling, false, 'landing updated the support state');
  assert.equal(table.supportNode.lost, false, 'support node re-linked to the new floor after landing');
  return `table y ${table.at.y.toFixed(2)} bottom ${bottom.toFixed(3)} support=${JSON.stringify(table.support?.kind)}`;
});

await check('S3 wall support: residual support holds, removing every support drops balcony then the vase on it', async () => {
  const { store } = makeStore();
  const ctx = makeCtx(store);
  const graph = new SupportGraph(ctx);
  let balconyLost = 0, balconyBack = 0, vaseLost = 0, vaseBack = 0;
  graph.addNode('balcony', {
    kind: 'balcony', x: 3.5, y: 1.4, z: 0,
    supports: [
      { kind: 'surface', id: 'wall-s', u0: 3.2, u1: 3.8, y0: .8, y1: 1.2 },
      { kind: 'surface', id: 'wall-s', u0: 4.5, u1: 5.1, y0: .8, y1: 1.2 },
    ],
    onLost: () => { balconyLost++; }, onRestored: () => { balconyBack++; },
  });
  graph.addNode('vase', {
    kind: 'vase', x: 3.5, y: 1.6, z: .2,
    supports: [{ kind: 'object', parentId: 'balcony' }],
    onLost: () => { vaseLost++; }, onRestored: () => { vaseBack++; },
  });
  assert.equal(graph.nodes.get('balcony').lost, false); assert.equal(graph.nodes.get('vase').lost, false);
  // remove only the left bracket: residual right support keeps the balcony (and the vase on it)
  store.setOpenings('wall-s', [[[3.2, .8], [3.8, .8], [3.8, 1.2], [3.2, 1.2]]]);
  assert.equal(graph.nodes.get('balcony').lost, false, 'residual support holds balcony');
  assert.equal(graph.nodes.get('vase').lost, false, 'vase still held by balcony');
  assert.equal(balconyLost, 0);
  // remove both brackets: balcony falls, vase falls with it (cascade through the object support)
  store.setOpenings('wall-s', [
    [[3.2, .8], [3.8, .8], [3.8, 1.2], [3.2, 1.2]],
    [[4.5, .8], [5.1, .8], [5.1, 1.2], [4.5, 1.2]],
  ]);
  assert.equal(graph.nodes.get('balcony').lost, true, 'balcony falls with all supports gone');
  assert.equal(graph.nodes.get('vase').lost, true, 'vase falls with the balcony');
  assert.equal(balconyLost, 1); assert.equal(vaseLost, 1);
  // restore brings both back, once
  store.restore('wall-s');
  assert.equal(graph.nodes.get('balcony').lost, false); assert.equal(graph.nodes.get('vase').lost, false);
  assert.equal(balconyBack, 1); assert.equal(vaseBack, 1);
  return `balcony lost ${balconyLost} / vase lost ${vaseLost}; restored once`;
});

await check('S4 sleeping dynamic body is woken by support loss; restore resets props home without duplicate bodies/nodes', async () => {
  const { store } = makeStore();
  const ctx = makeCtx(store);
  await startPhysics(ctx);
  const indoor = indoorProps(ctx); assert.ok(indoor.start());
  const table = furniture(ctx, 1, 3.2 + .012, 1, .7, .75, .5);
  const chair = furniture(ctx, 1.4, 3.2 + .012, 1.4, .4, .55, .4);
  indoor.update(1 / 60);
  indoor.body(table); indoor.wake(table);              // dynamic, then put to sleep like after settling
  table.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); table.rb.sleep();
  assert.equal(table.rb.isFixed(), false); assert.equal(table.rb.isSleeping(), true, 'table sleeping before damage');
  // move chair away from home so reset has something to restore
  indoor.body(chair); indoor.wake(chair); chair.moved = true; chair.at.set(1.8, 3.3, 1.8); chair.rb.setTranslation({ x: 1.8, y: 3.3, z: 1.8 }, true);
  const propsBefore = indoor.props.length, nodesBefore = indoor.support.nodes.size, liveBefore = indoor.live.size;
  store.setOpenings('slab-up', [[[.2, .2], [2.2, .2], [2.2, 2.2], [.2, 2.2]]]);
  assert.equal(table.rb.isSleeping(), false, 'sleeping body was woken');
  assert.equal(table.rb.isFixed(), false);
  assert.equal(chair.supportNode.lost, true);
  store.restore('slab-up');
  assert.equal(table.supportNode.lost, false); assert.equal(chair.supportNode.lost, false);
  assert.equal(indoor.props.length, propsBefore, 'no duplicate props');
  assert.equal(indoor.support.nodes.size, nodesBefore, 'no duplicate support nodes');
  assert.equal(indoor.live.size, liveBefore - 2, 'restore removed the fallen dynamic bodies (to be recreated fixed)');
  assert.ok(Math.abs(chair.at.x - chair.x) < 1e-6 && Math.abs(chair.at.z - chair.z) < 1e-6 && Math.abs(chair.at.y - chair.y) < 1e-6, 'moved prop put back home');
  // next body creation is a single fixed body again
  indoor.update(1 / 60); indoor.body(table);
  const count = indoor.live.size;
  indoor.body(table);  // asking twice must not duplicate
  assert.equal(indoor.live.size, count, 'one body per prop, never duplicated');
  assert.equal(indoor.props.filter(p => p === table).length, 1);
  return `props=${indoor.props.length} nodes=${indoor.support.nodes.size} live=${indoor.live.size}`;
});

await check('S5 fallback hooks without onChange (spaces.onSlabChange/onSurfaceChange) still refresh supports; restore reopen floors', async () => {
  const { store } = makeStore();
  // store without onChange/onRestore, spaces hooks exposed instead
  delete store.onChange; delete store.onRestore;
  const slabL = [], surfL = [];
  const spaces = { onSlabChange(fn) { slabL.push(fn); return () => {}; }, onSurfaceChange(fn) { surfL.push(fn); return () => {}; } };
  const ctx = makeCtx(store); ctx.spaces = spaces;
  await startPhysics(ctx);
  const indoor = indoorProps(ctx); assert.ok(indoor.start());
  const table = furniture(ctx, 1, 3.2 + .012, 1, .7, .75, .5);
  indoor.body(table); indoor.update(1 / 60);
  assert.ok(table.supportNode && !table.supportNode.lost);
  // emulate C's sync notification for the slab
  const d = store.damage('slab-up');
  d.openings = [{ id: 'o', surfaceId: 'slab-up', slabId: 'slab-up', polygon: [[.2, .2], [2.2, .2], [2.2, 2.2], [.2, 2.2]], through: true }];
  store.damages.set('slab-up', d);
  for (const fn of slabL) fn({ slab: store.get('slab-up'), sync: true });
  assert.equal(table.supportNode.lost, true, 'spaces.onSlabChange refreshed the prop support');
  // restored through spaces notification: holes cleared, support back, floors reopened
  store.get('slab-up').holes = [];
  store.damages.set('slab-up', { ...d, openings: [], hits: 0, total: 0 });
  for (const fn of slabL) fn({ slab: store.get('slab-up'), sync: true });
  assert.equal(table.supportNode.lost, false, 'support restored through spaces hook');
  assert.equal(indoor.openFloors.size, 0, 'opened floor markers cleared on restore');
  return 'spaces hooks path works without store.onChange';
});

await check('S6 attachment node from B (balcony with two brackets) survives one lost bracket and falls with both; vase on it follows', async () => {
  const { store } = makeStore();
  const ctx = makeCtx(store);
  const graph = new SupportGraph(ctx);
  const att = { id: 'balc-1', kind: 'balcony', surfaceId: 'wall-s', owners: ['house'],
    supports: [{ surfaceId: 'wall-s', u0: 3.0, u1: 3.6, y0: .8, y1: 1.1 }, { surfaceId: 'wall-s', u0: 4.4, u1: 5.0, y0: .8, y1: 1.1 }] };
  let lost = 0, back = 0;
  const node = graph.registerAttachment(att, { onLost: () => lost++, onRestored: () => back++ });
  assert.ok(node && node.id === 'att:balc-1');
  graph.addNode('vase-1', { kind: 'vase', x: 3.3, y: 1.3, z: .2, supports: [{ kind: 'object', parentId: 'att:balc-1' }] });
  assert.ok(Number.isFinite(node.x) && Math.abs(node.x - 3.3) < .01 && Math.abs(node.y - .95) < .01, 'anchor computed from the real support on the wall');
  store.setOpenings('wall-s', [[[3.0, .8], [3.6, .8], [3.6, 1.1], [3.0, 1.1]]]);
  assert.equal(node.lost, false, 'one bracket left keeps it');
  store.setOpenings('wall-s', [
    [[3.0, .8], [3.6, .8], [3.6, 1.1], [3.0, 1.1]],
    [[4.4, .8], [5.0, .8], [5.0, 1.1], [4.4, 1.1]],
  ]);
  assert.equal(node.lost, true); assert.equal(graph.nodes.get('vase-1').lost, true);
  assert.equal(lost, 1);
  store.restore('wall-s');
  assert.equal(node.lost, false); assert.equal(graph.nodes.get('vase-1').lost, false); assert.equal(back, 1);
  return 'attachment + object-dependent vase follow supports';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
