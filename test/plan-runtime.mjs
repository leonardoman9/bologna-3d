// Offline checks for the unified structural hit-test (lib/breach-hit.js) and the weapon runtime on top of it.
// Uses fake stores/slabs/surfaces that obey the agreed data contract; no WebGL, no server.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const THREE = await import('three');
const { traceDamage, queryDamage, getDamageStore, getDamageSpaces, spaceBlocked } = await import('../lib/breach-hit.js');
const { createBazooka } = await import('../lib/weapon-bazooka.js');
const { Geo } = await import('../lib/geo.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); } };

const surface = (id, a, b, o = {}) => ({
  id, owners: o.owners ?? ['b1'], kind: o.kind ?? 'wall', a, b,
  nx: o.nx ?? 1, nz: o.nz ?? 0, thickness: o.thickness ?? .4, y0: o.y0 ?? -1.5, y1: o.y1 ?? 10,
  faces: o.faces ?? [{ mesh: null, first: 0, count: 1, offset: 0, material: null, role: 'outer' }],
  attachments: o.attachments ?? [], openings: o.openings ?? [],
});
const slab = (id, polygon, y0, y1, o = {}) => ({
  id, owners: o.owners ?? ['b1'], polygon, y0, y1, holes: o.holes ?? [], kind: o.kind ?? 'floor', material: o.material ?? null, role: o.role ?? null,
});
const space = (id, building, floor, polygon, y0, y1, doors = [], seed = 1) => ({ id, building, floor, polygon, y0, y1, doors, seed });

function bboxRec(rec) {
  if (rec.a && rec.b) {
    const ax = rec.a[0], az = rec.a[1], bx = rec.b[0], bz = rec.b[1], t = rec.thickness ?? .42;
    return [Math.min(ax, bx) - t, Math.min(az, bz) - t, Math.max(ax, bx) + t, Math.max(az, bz) + t];
  }
  const pts = Array.isArray(rec.polygon[0]) ? (Array.isArray(rec.polygon[0][0]) ? rec.polygon[0] : rec.polygon) : null;
  if (!pts) return [-1e9, -1e9, 1e9, 1e9];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
  return [x0, z0, x1, z1];
}
function makeStore(records, opts = {}) {
  const map = new Map(records.map(r => [r.id, r]));
  const commits = [], invalidated = [];
  const store = {
    records: map, commits, invalidated,
    near(x, z, r = 0) {
      const out = [];
      for (const rec of map.values()) {
        const [x0, z0, x1, z1] = bboxRec(rec);
        const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
        if (dx * dx + dz * dz <= r * r) out.push(rec);
      }
      return out;
    },
    get(id) { return map.get(id) || null; },
    commit(ev) { commits.push(ev); return opts.commitResult ? opts.commitResult(ev) : { applied: true, id: ev.id }; },
    invalidate(a) { invalidated.push(a); },
    spaces: opts.spaces || { blocked: () => false },
    register() {}, unregister() {}, damage() {}, restore() {}, rebuild() {},
  };
  return store;
}

function weaponHarness(opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const calls = { fire: [], panic: [], bang: [], impact: [], boom: 0, breach: 0, tower: 0, scars: [], order: [] };
  const store = opts.store || null;
  const ctx = {
    scene, camera, mode: 'walk', player: { x: 0, z: 0 },
    geo: opts.geo || { height: () => 0, floor: () => 0, vfloor: () => 0, below: () => null, holes: [], indoors: () => false, solid: { near: () => [] }, walls: { near: () => [] }, posts: { near: () => [] }, inBuilding: () => false, ceiling: () => 0, walkIn: [] },
    audio: { play(kind) { if (kind === 'boom') calls.boom++; } },
    craters: { make: () => null }, graffiti: { scrape() {} },
    breach: { covers: () => true, hit: () => { calls.breach++; }, deeper: () => false, rubble: null },
    towers: { probe: () => undefined, hit: () => { calls.tower++; } },
    traffic: { driving: { v: null }, wake: v => v },
    movers: { near: () => [] },
    people: { panic: (x, z, r, t) => { calls.panic.push([r, t]); }, wake() {} },
    fx: { explode(v) { calls.fire.push({ x: v.x, z: v.z, o: { source: v } }); } },
    move: null,
  };
  if (store) ctx.damageStore = store;
  ctx.bus = { emit(type, data) { calls.order.push(type); if (type === 'bang') calls.bang.push(data); if (type === 'impact') calls.impact.push(data); } };
  ctx.fire = { scar(x, y, z, yaw, w, h) { calls.scars.push([x, y, z]); }, blast(x, z, o = {}) {
    calls.fire.push({ x, z, o }); calls.order.push('blast');
    const pr = o.panicR ?? 16, pt = o.panicT ?? 4;
    ctx.people.panic(x, z, pr, pt);
    if (o.bang !== false) ctx.bus.emit('bang', { x, z, r: 70, kind: 'blast' });
  } };
  const weapon = createBazooka(ctx);
  return { calls, weapon, ctx, store };
}

check('R1 fast oblique rocket hits a thin wall at real thickness and interpolated height; high wall over a gap', () => {
  const w = surface('s1', [4, -5], [4, 5], { thickness: .12, y0: -1.5, y1: 12 });
  const store = makeStore([w]), out = {};
  const ok = traceDamage({ damageStore: store, spaces: store.spaces }, 0, 1, 0, 8, 2, 2, out);
  assert.equal(ok, true);
  assert.equal(out.id, 's1'); assert.equal(out.kind, 'wall'); assert.equal(out.surfaceId, 's1'); assert.equal(out.owner, 'b1');
  const tX = (4 - .06) / 8;
  assert.ok(Math.abs(out.t - tX) < 1e-6, `t ${out.t} vs ${tX}`);
  assert.ok(Math.abs(out.y - (1 + 1 * out.t)) < 1e-6, 'height interpolated along segment');
  assert.ok(Math.abs(out.x - 3.94) < 1e-4, 'entry face honours real thickness'); assert.equal(out.nx, -1); assert.equal(out.ny, 0); assert.equal(out.nz, 0);
  assert.ok(Math.abs(out.thickness - .12) < 1e-9);
  // high wall above an opening: low rocket passes, high rocket hits
  const high = surface('sHigh', [0, 4], [10, 4], { thickness: .3, y0: 4, y1: 12, nx: 0, nz: -1 });
  const st2 = makeStore([high]);
  assert.equal(traceDamage({ damageStore: st2 }, 0, 1, 0, 0, 1, 8, out), false, 'passes under the high wall');
  assert.equal(traceDamage({ damageStore: st2 }, 0, 7, 0, 0, 7, 8, out), true, 'hits the high wall');
  assert.equal(out.id, 'sHigh'); assert.ok(out.y === 7 && out.t > .45 && out.t < .52);
  // queryDamage exposes the registry records
  const q = queryDamage({ damageStore: st2 }, 0, 4, 2);
  assert.ok(q.some(x => x.record.id === 'sHigh'));
  return `t=${out.t.toFixed(3)}`;
});

check('R2 impact beyond 24 m and a wall without a building (store and legacy)', () => {
  const w = surface('far', [40, 0], [40, 10], { owners: [], thickness: .2, y0: -1, y1: 15 });
  const store = makeStore([w]), out = {};
  assert.equal(traceDamage({ damageStore: store }, 0, 8, 5, 80, 8, 5, out), true);
  assert.equal(out.id, 'far'); assert.equal(out.owner, null);
  assert.ok(Math.abs(out.t - 39.9 / 80) < 1e-6, 't beyond 24 m ' + out.t);
  assert.ok(out.y === 8);
  // legacy fallback: a wall with no building still stops a rocket above 3 m and past 24 m
  const geo = new Geo(); geo.addWall([40, 0], [40, 10], 0, null);
  geo.floor = () => 0; geo.vfloor = () => 0;
  const ctx = { geo, breach: { verticalHit() { throw new Error('legacy verticalHit must not run when a store is mounted'); } } };
  assert.equal(traceDamage({ damageStore: store, breach: ctx.breach }, 0, 8, 5, 80, 8, 5, out), true, 'store path ignores legacy verticalHit');
  assert.equal(traceDamage(ctx, 0, 8, 5, 80, 8, 5, out), true, 'legacy wall without building beyond 24 m at 8 m height');
  assert.equal(out.source, 'legacy'); assert.equal(out.kind, 'wall'); assert.equal(out.wall.building, null);
  assert.ok(Math.abs(out.t - .5) < 1e-3);
  return `store t=${out.t.toFixed(3)}`;
});

check('R3 a through opening lets the segment continue to the second wall', () => {
  const hole = [[5.5, 1.5], [6.5, 1.5], [6.5, 2.5], [5.5, 2.5]];
  const s1 = surface('first', [10, -5], [10, 5], { thickness: .4, y0: -1, y1: 6, openings: [{ id: 'o1', surfaceId: 'first', polygon: hole, through: true }] });
  const s2 = surface('second', [20, -5], [20, 5], { thickness: .2, y0: -1, y1: 6 });
  const store = makeStore([s1, s2]), out = {};
  assert.equal(traceDamage({ damageStore: store }, 0, 2, 1, 32, 2, 1, out), true);
  assert.equal(out.id, 'second', 'first wall skipped through opening'); assert.ok(Math.abs(out.x - 19.9) < 1e-4);
  // a solid opening (through: false) or an opening elsewhere blocks again
  s1.openings[0].through = false;
  assert.equal(traceDamage({ damageStore: store }, 0, 2, 1, 32, 2, 1, out), true);
  assert.equal(out.id, 'first');
  s1.openings[0].through = true;
  assert.equal(traceDamage({ damageStore: store }, 0, 3.5, 1, 32, 3.5, 1, out), true);
  assert.equal(out.id, 'first', 'outside the opening the wall still stops the ray');
  return 'passes through through-hole, stops on solid and off-hole';
});

check('R4 wall and slab in the same step: the smallest t wins', () => {
  const floor = slab('floor1', [[-5, -5], [15, -5], [15, 5], [-5, 5]], 3.8, 4.0, { kind: 'floor' });
  const nearWall = surface('wNear', [2, -5], [2, 5], { thickness: .1, y0: -1, y1: 8 });
  const farWall = surface('wFar', [8, -5], [8, 5], { thickness: .1, y0: -1, y1: 8 });
  const out = {};
  const st1 = makeStore([floor, nearWall]);
  assert.equal(traceDamage({ damageStore: st1 }, 0, 1, 0, 10, 5, 0, out), true);
  assert.equal(out.id, 'wNear', 'near wall at t~0.195 beats slab at t=0.7');
  assert.ok(out.t < .25);
  const st2 = makeStore([floor, farWall]);
  assert.equal(traceDamage({ damageStore: st2 }, 0, 1, 0, 10, 5, 0, out), true);
  assert.equal(out.id, 'floor1', 'slab at t=0.7 beats far wall at t~0.795');
  assert.equal(out.kind, 'floor'); assert.equal(out.slabId, 'floor1'); assert.equal(out.ny, -1);
  assert.ok(Math.abs(out.t - .7) < 1e-6);
  // slab hole lets the ray through
  floor.holes = [[[6, -2], [8, -2], [8, 2], [6, 2]]];
  assert.equal(traceDamage({ damageStore: makeStore([floor, farWall]) }, 0, 1, 0, 10, 5, 0, out), true);
  assert.equal(out.id, 'wFar', 'slab hole skipped, far wall hit');
  return `wall t=${out.t.toFixed(3)}`;
});

check('R5 two close rockets: one commit per target per rocket, same id to blast, no duplicate explosion', () => {
  const w = surface('s1', [4, -5], [4, 5], { thickness: .2, y0: -1, y1: 8, owners: ['b1', 'b2'] });
  const store = makeStore([w]);
  const { calls, weapon } = weaponHarness({ store });
  const out = {};
  traceDamage({ damageStore: store }, 0, 1.5, 1, 6, 1.5, 1.2, out);
  assert.equal(out.id, 's1');
  const makeHit = () => ({ source: 'store', surface: w, slab: null, hit: { ...out }, kind: 'wall', x: out.x, y: out.y, z: out.z, nx: out.nx, ny: 0, nz: out.nz });
  const r1 = { dir: new THREE.Vector3(1, 0, .1).normalize() };
  const r2 = { dir: new THREE.Vector3(1, 0, .15).normalize() };
  weapon._burst({ hit: makeHit(), p: new THREE.Vector3(3.9, 1.5, 1), y: 1.5 }, r1);
  weapon._burst({ hit: makeHit(), p: new THREE.Vector3(3.9, 1.5, 1.1), y: 1.5 }, r2);
  assert.equal(store.commits.length, 2, 'one commit per rocket and surface');
  assert.notEqual(store.commits[0].id, store.commits[1].id, 'unique rocket ids');
  assert.equal(r1.id, store.commits[0].id); assert.equal(r2.id, store.commits[1].id);
  assert.deepEqual(Object.keys(store.commits[0]).sort(), ['blast', 'dir', 'hit', 'id', 'power', 'radius', 'source'].sort());
  assert.equal(store.commits[0].power, 156000, 'legacy structural momentum 26 * 6000'); assert.equal(store.commits[0].blast, true); assert.equal(store.commits[0].hit.id, 's1');
  assert.equal(calls.fire.length, 2, 'one explosion per rocket');
  assert.equal(calls.fire[0].o.id, store.commits[0].id, 'same id passed to fire.blast');
  assert.equal(calls.fire[1].o.id, store.commits[1].id);
  assert.equal(calls.fire[0].o.power, 1.7, 'no extra x1.8 in the weapon');
  assert.equal(calls.breach, 0, 'migrated facade does not use the legacy breach path');
  assert.equal(calls.boom, 2);
  assert.deepEqual(calls.panic, [[45, 7], [45, 7]]);
  return '2 rockets -> 2 commits, 2 blasts with matching unique ids';
});

check('R6 leaning tower, column and underground slab', () => {
  // underground slab below the street
  const under = slab('under1', [[-5, -5], [5, -5], [5, 5], [-5, 5]], -6, -5.6, { kind: 'floor' });
  const store = makeStore([under]), out = {};
  assert.equal(traceDamage({ damageStore: store }, 0, -2, 0, 0, -9, 0, out), true);
  assert.equal(out.id, 'under1'); assert.equal(out.ny, 1); assert.ok(Math.abs(out.y + 5.6) < 1e-6);
  assert.ok(Math.abs(out.t - (-5.6 + 2) / -7) < 1e-6);
  // leaning tower: ctx.towers.probe is consulted before structural surfaces
  let probes = 0;
  const towerHit = { kind: 'building', building: { id: 'tower', h: 20, k: 'tower', st: 0, p: [[[0, 0], [2, 0], [2, 2], [0, 2]]], w: [['0', '0', '0', '0']] }, x: 1, y: 2, z: 3, nx: 1, nz: 0 };
  const h1 = weaponHarness({ store });
  h1.ctx.towers.probe = () => { probes++; return towerHit; };
  const got = h1.weapon.probe(1, 2, 3, 0, 3, 2);
  assert.equal(got, towerHit, 'tower probe result preserved'); assert.equal(probes, 1);
  h1.weapon._burst({ hit: got, p: new THREE.Vector3(1, 2, 3), y: 2 }, { dir: new THREE.Vector3(1, 0, 0) });
  assert.equal(h1.calls.tower, 1, 'tower impact sent once'); assert.equal(store.commits.length, 0, 'tower is not committed as a wall');
  // column: geo.posts candidate still found and returned (ctx.colonne.punch untouched)
  const h2 = weaponHarness();
  const post = { x: 2, z: 2, r: .3, col: true, off: false, y0: -1.5, y1: 10 };
  h2.ctx.geo.posts.near = () => [post];
  h2.ctx.colonne = { punch: () => true };
  const hitPost = h2.weapon.probe(2, 1, 2, 1.5, 2, 1);
  assert.equal(hitPost.kind, 'post'); assert.equal(hitPost.post, post); assert.equal(typeof h2.ctx.colonne.punch, 'function');
  // no accidental local-vs-store mutation through a helper query
  assert.equal(getDamageStore({ damageStore: store }), store);
  assert.equal(getDamageSpaces({ damageStore: store }, store), store.spaces);
  return 'slab underground, tower once, column once';
});


check('R7 store vuoto o superficie non registrata: le collisioni legacy fermano comunque il razzo', () => {
  const geo = new Geo(); geo.addWall([10, 0], [10, 10], 0, { id: 'bLegacy', h: 10 }); geo.floor = () => 0; geo.vfloor = () => 0;
  const out = {};
  // empty store: legacy wall still stops the ray
  const empty = makeStore([]);
  assert.equal(traceDamage({ damageStore: empty, geo }, 0, 2, 5, 20, 2, 5, out), true);
  assert.equal(out.source, 'legacy'); assert.equal(out.kind, 'wall'); assert.ok(Math.abs(out.x - 10) < 1e-4);
  // store with an unrelated surface: the unregistered wall still stops it
  const unrelated = makeStore([surface('other', [40, 0], [40, 10], { thickness: .2 })]);
  assert.equal(traceDamage({ damageStore: unrelated, geo }, 0, 2, 5, 20, 2, 5, out), true);
  assert.equal(out.source, 'legacy'); assert.equal(out.id.includes('wall:'), true);
  // registered through opening + legacy collision on the same line: store is authoritative and lets the ray pass;
  // an unregistered legacy wall behind still stops it
  const hole = [[5.5, 1.5], [6.5, 1.5], [6.5, 2.5], [5.5, 2.5]];
  const reg = surface('reg', [10, -5], [10, 5], { thickness: .2, y0: -1, y1: 6, openings: [{ id: 'o', surfaceId: 'reg', polygon: hole, through: true }] });
  geo.addWall([20, 0], [20, 10], 0, { id: 'bBehind', h: 10 });
  const store = makeStore([reg]);
  assert.equal(traceDamage({ damageStore: store, geo }, 0, 2, 1, 30, 2, 1, out), true);
  assert.equal(out.source, 'legacy'); assert.ok(Math.abs(out.x - 20) < 1e-4, 'legacy wall behind matched opening stops the rocket');
  // and behind that no legacy wall: empty air through the opening
  const geo2 = new Geo(); geo2.addWall([10, 0], [10, 10], 0, { id: 'bSame', h: 10 }); geo2.floor = () => 0; geo2.vfloor = () => 0;
  assert.equal(traceDamage({ damageStore: store, geo: geo2 }, 0, 2, 1, 30, 2, 1, out), false, 'matched registered opening does not let stale legacy block');
  return 'empty store, unrelated surface, unregistered wall behind opening';
});

check('R8 commit fallito non apre il muro; primo ostacolo confrontato per t; spaces.blocked contratto e fail-safe', () => {
  // failed commit: wall not opened (scar happens), no alternate destruction path
  const w = surface('sFail', [4, -5], [4, 5], { thickness: .2, y0: -1, y1: 8 });
  const failing = makeStore([w], { commitResult: () => ({ applied: false, reason: 'denied' }) });
  const h1 = weaponHarness({ store: failing });
  const out = { id: 'sFail', kind: 'wall', t: .5, x: 3.9, y: 1.5, z: 1, nx: -1, ny: 0, nz: 0, owner: 'b1' };
  h1.weapon._burst({ hit: { source: 'store', surface: w, slab: null, hit: out, kind: 'wall', x: 3.9, y: 1.5, z: 1, nx: -1, nz: 0 }, p: new THREE.Vector3(3.9, 1.5, 1), y: 1.5 }, { dir: new THREE.Vector3(1, 0, 0) });
  assert.equal(failing.commits.length, 1); assert.equal(h1.calls.scars.length, 1, 'failed commit leaves a scar, wall is not opened');
  assert.equal(h1.calls.breach, 0, 'no legacy alternate destruction');
  // successful commit does not scar
  const okStore = makeStore([surface('sOk', [4, -5], [4, 5], { thickness: .2, y0: -1, y1: 8 })]);
  const h2 = weaponHarness({ store: okStore });
  h2.weapon._burst({ hit: { source: 'store', surface: okStore.get('sOk'), slab: null, hit: { ...out, id: 'sOk' }, kind: 'wall', x: 3.9, y: 1.5, z: 1, nx: -1, nz: 0 }, p: new THREE.Vector3(3.9, 1.5, 1), y: 1.5 }, { dir: new THREE.Vector3(1, 0, 0) });
  assert.equal(h2.calls.scars.length, 0);
  // candidate selection: a wall crossed at t~0.2 wins over a person/ground/tower detected at the segment end (t=1)
  const wall = surface('early', [2, -5], [2, 5], { thickness: .1, y0: -1, y1: 8 });
  const st = makeStore([wall]);
  const hp = weaponHarness({ store: st });
  hp.ctx.movers.near = () => [{ kind: 'ped', hidden: false, x: 10, z: 0, yaw: 0, hw: .3, hl: .3, fl: 0 }];
  hp.ctx.towers.probe = (tx) => tx > 9 ? ({ kind: 'building', building: { id: 'tower' }, x: 10, y: 1, z: 0, nx: -1, nz: 0 }) : undefined;
  const hit = hp.weapon.probe(10, 1, 0, 0, 0, 1);
  assert.equal(hit.kind, 'wall', 'earlier wall wins over endpoint person/tower'); assert.equal(hit.surface.id, 'early');
  // if the wall is further than the person at the segment end? endpoint candidates share t=1 and win
  const hp2 = weaponHarness();
  hp2.ctx.movers.near = () => [{ kind: 'ped', hidden: false, x: 10, z: 0, yaw: 0, hw: .3, hl: .3, fl: 0 }];
  const hitP = hp2.weapon.probe(10, 1, 0, 9.5, 0, 1);
  assert.equal(hitP.kind, 'person');
  // spaces.blocked contract order (x0,y0,z0,x1,y1,z1) and fail-safe on throw
  let args = null;
  assert.equal(spaceBlocked({ blocked(...a) { args = a; return false; } }, 1, 2, 3, 4, 5, 6), false);
  assert.deepEqual(args, [1, 2, 3, 4, 5, 6], 'blocked receives x,y,z,x,y,z');
  const oldErr = console.error; console.error = () => {};
  try { assert.equal(spaceBlocked({ blocked() { throw new Error('boom'); } }, 0, 0, 0, 1, 1, 1), true, 'failure is fail-safe blocked'); }
  finally { console.error = oldErr; }
  return 'commit result checked, min-t candidates, blocked order/fail-safe';
});


check('R9 regressione: razzo orizzontale attraverso il bordo laterale di un solaio', () => {
  const floor = slab('lateralSlab', [[2, 2], [6, 2], [6, 6], [2, 6]], 3, 3.3, { kind: 'floor' });
  const out = {};
  const hit = traceDamage({ damageStore: makeStore([floor]) }, -1, 3.1, 4, 10, 3.1, 4, out);
  assert.equal(hit, true, 'horizontal ray at 3.10 m must hit the slab edge');
  assert.equal(out.id, 'lateralSlab'); assert.ok(out.slabId === 'lateralSlab');
  assert.ok(Math.abs(out.t - 3 / 11) < 1e-4, 'entry at x=2 (side face): t=' + out.t);
  assert.ok(Math.abs(out.x - 2) < 1e-4 && Math.abs(out.y - 3.1) < 1e-4);
  assert.ok(out.nx < -.9 && Math.abs(out.ny) < 1e-6, 'side normal faces the incoming ray');
  return `t=${out.t.toFixed(4)} nx=${out.nx}`;
});

check('R10 regressione: razzo obliquo che attraversa il bordo di un foro dentro lo spessore del solaio', () => {
  const floor = slab('holedSlab', [[-5, -5], [5, -5], [5, 5], [-5, 5]], 3, 3.3, { kind: 'floor', holes: [[[-2, -2], [2, -2], [2, 2], [-2, 2]]] });
  const out = {};
  // enters the slab from below inside the hole (x=-1.2875 at y=3), exits the hole at x=2 while still inside the slab (y=3.268)
  const hit = traceDamage({ damageStore: makeStore([floor]) }, -1.9, 2.95, 0, 3.0, 3.35, 0, out);
  assert.equal(hit, true, 'solid material inside the slab thickness must stop the oblique ray');
  const tExpected = (2 + 1.9) / 4.9;
  assert.equal(out.id, 'holedSlab'); assert.ok(Math.abs(out.t - tExpected) < 1e-3, `t ${out.t} vs ${tExpected}`);
  assert.ok(out.y > 3 && out.y < 3.3, 'hit inside slab thickness: y=' + out.y);
  return `t=${out.t.toFixed(4)} y=${out.y.toFixed(3)}`;
});

check('R11 regressione: razzo che entra da un\'apertura ed esce da un\'altra attraverso un pilastro di 10 cm', () => {
  const openings = [
    { id: 'o1', surfaceId: 'wPilaster', polygon: [[2, 1], [4.95, 1], [4.95, 3], [2, 3]], through: true },
    { id: 'o2', surfaceId: 'wPilaster', polygon: [[5.05, 1], [8, 1], [8, 3], [5.05, 3]], through: true },
  ];
  const w = surface('wPilaster', [0, 0], [0, 10], { thickness: .4, y0: -1, y1: 6, openings });
  const out = {};
  // entry (x=-0.2) at z=4.9 (inside o1), exit (x=+0.2) at z=5.1 (inside o2): crosses 10 cm of solid wall between them
  const hit = traceDamage({ damageStore: makeStore([w]) }, -0.4, 2, 4.8, 0.4, 2, 5.2, out);
  assert.equal(hit, true, 'solid pilaster between two openings must stop the ray');
  assert.equal(out.id, 'wPilaster'); assert.ok(Math.abs(out.z - 4.95) < 1e-3, 'stops at the pilaster edge z=4.95, got ' + out.z);
  assert.ok(Math.abs(out.t - .375) < 1e-3, 't=' + out.t);
  return `t=${out.t.toFixed(4)} z=${out.z.toFixed(3)}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
