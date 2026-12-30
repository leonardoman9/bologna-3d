// V3 phase 2 assignment 3 regression (offline, real modules and real map data):
// 1. Via Augusto Righi porticoed house: open arcade bays are air, arch masonry above stays solid,
//    columns stay native breakable posts, recessed gf.i wall is the first solid behind, ceiling/vault
//    is hit from below, breached openings pass through both directions and keep upper masonry.
// 2. Due Torri (Asinelli/Garisenda + rocchetta house part): native tower probe/hit/damage/collapse/restore,
//    no store surfaces, plans, rooms or furniture on tower volumes, owner distinguished in queryDamage,
//    rays through air around the leaning shaft reach a real house behind.
// 3. Hand-made front fallback over an opening already owned by the store does not fabricate a brick tunnel;
//    orphan collisions and triangles/slabs without a valid building create no substitute plans/rooms;
//    real tile houses near Indipendenza/Barberia still breach normally from both sides and stay passable.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
function stubDOM() {
  const noop = () => {};
  const grad = () => ({ addColorStop() {} });
  const c2d = {
    measureText: () => ({ width: 8 }), createRadialGradient: grad, createLinearGradient: grad,
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    fillRect() {}, strokeRect() {}, clearRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, clip() {}, drawImage() {}, putImageData() {},
  };
  const ctx2d = new Proxy(c2d, { get(t, p) { return p in t ? t[p] : noop; }, set(t, p, v) { t[p] = v; return true; } });
  const makeEl = tag => ({ tagName: String(tag || '').toUpperCase(), width: 0, height: 0, style: {}, dataset: {}, hidden: false, innerHTML: '',
    getContext: () => ctx2d, addEventListener: noop, append() {}, click() {}, remove() {}, querySelector: () => null });
  globalThis.document = { documentElement: { dataset: { mode: 'debug' } }, createElement: makeEl, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, head: { append() {} }, body: { append() {}, appendChild() {} } };
  globalThis.window = globalThis;
  globalThis.requestAnimationFrame ||= () => {};
}
stubDOM();

const THREE = await import('three');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { damageStore } = await import('../lib/breach-store.js');
const { traceDamage, queryDamage, hitOwnerTower, storeOwnsOpening } = await import('../lib/breach-hit.js');
const { buildingId } = await import('../lib/breach-spaces.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { add: addTowers } = await import('../layers/towers.js');
const { createBazooka } = await import('../lib/weapon-bazooka.js');
const { add: addFire } = await import('../layers/fire.js');
const { heights, supports } = await import('../lib/portico.js');

const results = [];
const check = async (name, fn) => {
  try { const note = await fn(); results.push(true); console.log('ok  ', name + (note ? ' — ' + note : '')); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 6).join(' | ')); }
};
const readData = rel => JSON.parse(fs.readFileSync(new URL(rel, root), 'utf8'));

function busStub() {
  const map = new Map();
  return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); return () => { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; },
    emit(t, d) { const l = map.get(t); if (l) for (const fn of [...l]) fn(d); } };
}

async function makeWorld(buildingsGeo, buildingsTile, opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  if (opts.camera) camera.position.set(...opts.camera);
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add(buildingsGeo, [], []);
  const ctx = {
    scene, camera, geo, uniforms: { uNight: { value: 0 }, uHour: { value: 12 } }, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: opts.dataBuildings || [] },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(...(opts.focus || [0, 0, 0])), physics: null, reflect: null,
    audio: { play() {} }, craters: { make: () => null }, graffiti: { scrape() {}, strip() {} },
    towers: { probe: () => undefined, hit() {} },
    traffic: { driving: { v: null }, wake: v => v },
    movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    people: { list: [], panic() {}, wake() {}, wakeLight() {} },
    fx: { smoke() {}, explode() {} }, fire: { blast() {}, scar() {} },
  };
  if (opts.asinelli !== undefined) ctx.asinelli = opts.asinelli;
  const updateBuildings = await addBuildings(ctx);
  if (buildingsTile.length) {
    const tile = { b: buildingsTile.slice(), s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
    for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
    scene.add(group); ctx.tileGroup = group;
  }
  if (buildingsTile.length && opts.camera) {
    camera.updateMatrixWorld();
    for (let i = 0; i < (opts.buildingUpdates ?? 40); i++) updateBuildings(i ? .2 : 1);
  }
  const store = damageStore(ctx), geometry = ctx.breachGeometry, spaces = ctx.spaces;
  ctx.tick = await addBreach(ctx); ctx.tick ||= () => {};
  let updateTowers = null;
  if (opts.towers) updateTowers = await addTowers(ctx);
  const weapon = createBazooka(ctx);
  return { ctx, store, geometry, spaces, weapon, tick: ctx.tick, updateTowers, scene, camera, geo, updateBuildings };
}

function flush(w, max = 800) {
  let n = 0;
  while ((w.store.pending() > 0 || n < 3) && n++ < max) {
    w.tick(.016);
    try { w.store.update?.(); } catch { /* report cleanly via assertions */ }
    if (w.store.pending() === 0 && n >= 3) break;
  }
}
function shot(w, from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], L = Math.hypot(dx, dy, dz) || 1;
  const out = {};
  const trace = traceDamage(w.ctx, from[0], from[1], from[2], to[0], to[1], to[2], out);
  const probe = w.weapon.probe(to[0], to[1], to[2], from[0], from[2], from[1]);
  return { trace: trace ? out : null, probe, dir: new THREE.Vector3(dx / L, dy / L, dz / L) };
}

await check('V33-1 real Righi tile: arcade void, arch masonry, columns, ceiling, gf.i wall, oblique and breached opening', async () => {
  const tile = readData('data/t/0_-1.json');
  const B = tile['0,-2'].b.find(b => b.h === 18.8 && b.gf && Math.abs(b.p[0][0][0] - 115.8) < .1);
  assert.ok(B && B.gf.o.some(o => o[1] === 1 && o[4] === 1), 'real porticoed Righi building found');
  const w = await makeWorld([B], [B], { camera: [125, 1.7, -575], focus: [125, 0, -575], buildingUpdates: 20 });
  const { ctx, store, geo, spaces, weapon } = w;
  const H = heights(B);
  assert.ok(Math.abs(H.T - 5) < 1e-6 && Math.abs(H.crown - 4.38) < 1e-6, 'portico heights match lib/portico.js');
  const a = [117.7, -571], c = [138, -565.5], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const tx = (c[0] - a[0]) / L, tz = (c[1] - a[1]) / L, mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
  const cx = B.p[0].reduce((s, p) => s + p[0], 0) / B.p[0].length, cz = B.p[0].reduce((s, p) => s + p[1], 0) / B.p[0].length;
  let nx = -tz, nz = tx; if ((cx - mx) * nx + (cz - mz) * nz > 0) { nx = -nx; nz = -nz; }
  const facade = [...store.surfaces.values()].find(s => s.a && s.b && s.a[0] === a[0] && s.a[1] === a[1] && s.b[0] === c[0] && s.b[1] === c[1]);
  const inner = [...store.surfaces.values()].find(s => s.a && s.b && (s.kind === 3 || s.kind === '3') && Math.abs(s.buildingRef ? 0 : 0) === 0 && s.buildingRef === B);
  assert.ok(facade && inner, 'registered full facade surface and recessed gf.i surface exist');
  assert.ok(facade.y0 < 0 && facade.y1 > B.h - 1, 'facade record spans the real vertical band');
  assert.equal(inner.kind, 3);
  const edges = [...geo.walls.near(128, -568, 25)].filter(q => q.building === B && q.kind === 3);
  assert.ok(edges.length >= 1, 'legacy gf.i collider exists');
  assert.ok([...geo.posts.near(128, -568, 20)].filter(p => p.r > .2).length >= 6, 'portico columns/posts exist');

  // bay geometry along edge 1 (opening 0..L, type 1): choose the middle of bay 2, far from its columns
  const bayLen = L / Math.max(1, Math.round(L / 3.7)), bayU = (2 + .5) * bayLen;
  assert.ok(bayU > 0 && bayU < L && facade.id);
  const fromAt = (u, y, out = 3, inLen = 6, skew = 0) => {
    const ex = a[0] + tx * L * u, ez = a[1] + tz * L * u;
    return { from: [ex + nx * out + tx * skew, y, ez + nz * out + tz * skew], to: [ex - nx * inLen - tx * skew, y, ez - nz * inLen - tz * skew] };
  };
  const direct = fromAt(bayU / L, 1.2);
  const open = shot(w, direct.from, direct.to);
  assert.ok(open.trace && open.trace.surface && open.trace.surface.id === inner.id, 'low rocket crosses the open bay and reaches the recessed gf.i wall');
  assert.ok(open.trace.surface.kind === 3, 'first solid is the interior wall, not the perimeter rectangle');
  const facadeT = (3 - (facade.thickness || .42) * .5) / 9;
  assert.ok(open.trace.t > facadeT + .15, `inner wall t=${open.trace.t.toFixed(3)} is later than the eliminated facade hit t≈${facadeT.toFixed(3)}`);
  assert.ok(open.trace.y > -1.5 && open.trace.y < H.C, 'hit height lies in the real gf.i solid band');
  assert.ok(open.probe && open.probe.surface && open.probe.surface.id === inner.id, 'weapon.probe returns the same first solid inside the bay');

  // masonry above the arch stays solid at the bay centre; near the bay edge the arch spandrel is solid too
  for (const y of [H.crown + .25, H.T + .4, 8]) {
    const r = shot(w, ...Object.values(fromAt(bayU / L, y)));
    assert.ok(r.trace && r.trace.surface && r.trace.surface.id === facade.id, `masonry at y=${y.toFixed(2)} stops the rocket on the facade`);
    assert.ok(r.trace.y >= H.crown && r.trace.y <= facade.y1, 'vertical band stays inside the facade record');
  }
  const nearEdge = fromAt(((2 * bayLen) + .15) / L, 3.5);
  const arch = shot(w, nearEdge.from, nearEdge.to);
  assert.ok(arch.trace && arch.trace.surface && arch.trace.surface.id === facade.id, 'solid spandrel beside the arch stops a 3.5 m rocket');

  // legacy fallback (no store mounted) applies the same arcade masking, not a full rectangular perimeter
  const legOut = {};
  traceDamage({ geo }, ...direct.from, ...direct.to, legOut);
  assert.ok(legOut.source === 'legacy' && legOut.wall && legOut.wall.kind === 3, 'legacy tracer crosses the same open bay to the gf.i wall');
  const legHigh = {};
  traceDamage({ geo }, ...fromAt(bayU / L, 8).from, ...fromAt(bayU / L, 8).to, legHigh);
  assert.ok(legHigh.source === 'legacy' && legHigh.building === B && legHigh.kind === 'building', 'legacy tracer keeps the masonry above the arch');
  const legLowBay = {};
  traceDamage({ geo }, ...fromAt(bayU / L, 1.2).from, ...fromAt(bayU / L, 1.2).to, legLowBay);
  assert.ok(legLowBay.y < H.C, 'legacy solid interval is limited to the real gf.i band');

  // a pillar is hit as a destructive post; the facade record does not swallow it as a full wall
  const supportList = supports(B);
  assert.ok(supportList.length >= 6 && supportList.some(([x, z]) => [...geo.posts.near(x, z, .2)].some(p => p.col === B && Math.hypot(p.x - x, p.z - z) < .05)), 'portico supports are enumerable breakable columns');
  const colPost = [...geo.posts.near(128, -568, 20)].filter(p => p.col === B && p.r > .28).sort((p, q) => Math.hypot(p.x - 127.8, p.z + 568) - Math.hypot(q.x - 127.8, q.z + 568))[0];
  assert.ok(colPost, 'an interior portico column carries its building owner');
  const colFrom = [colPost.x + nx * 3, 1.2, colPost.z + nz * 3], colTo = [colPost.x - nx * 5, 1.2, colPost.z - nz * 5];
  const colShot = shot(w, colFrom, colTo);
  assert.ok(colShot.probe && colShot.probe.kind === 'post' && colShot.probe.post === colPost, 'weapon.probe hits the pillar as its own post');
  assert.ok(colShot.trace && colShot.trace.surface && colShot.trace.surface.kind === 3, 'the aerial bay ray behind the column is not swallowed by the facade rectangle');

  // oblique trajectories: under the arch to gf.i, above the arch to the upper facade
  const obLow = fromAt(bayU / L, 1.2, 3, 10, 2);
  const ol = shot(w, obLow.from, obLow.to);
  assert.ok(ol.trace && ol.trace.surface && ol.trace.surface.kind === 3, 'oblique low rocket reaches gf.i through the arcade');
  const obHigh = fromAt(bayU / L, 6, 3, 10, 2);
  const oh = shot(w, obHigh.from, obHigh.to);
  assert.ok(oh.trace && oh.trace.surface && oh.trace.surface.id === facade.id, 'oblique high rocket hits the upper facade');

  // vault / portico ceiling from below, then burst leaves masonry/store untouched (no breakVertical)
  let cp = null;
  for (const poly of [...(B.gf.f || []), ...(B.gf.q || [])]) {
    const ring = Array.isArray(poly[0]) ? poly[0] : poly;
    const qx = ring.reduce((s, p) => s + p[0], 0) / ring.length, qz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const ceil = geo.ceiling(qx, qz); if (Number.isFinite(ceil)) { cp = [qx, qz, ceil]; break; }
  }
  assert.ok(cp, 'portico/passage ceiling polygon found');
  const ceilHit = weapon.probe(cp[0], cp[2] + 1, cp[1], cp[0], cp[1], 1.2);
  assert.ok(ceilHit && ceilHit.kind === 'ceiling' && ceilHit.portico === true, 'weapon.probe hits the portico ceiling/vault from below');
  assert.ok(Math.abs(ceilHit.y - cp[2]) < .35, 'ceiling hit height matches geo.ceiling');
  let verticalCalls = 0; const origBV = ctx.breach.breakVertical; ctx.breach.breakVertical = (...a) => { verticalCalls++; return origBV?.(...a); };
  const beforeDmg = [...store.surfaces.values()].reduce((s, S) => s + (store.damage(S.id)?.total || 0), 0);
  weapon._burst({ hit: ceilHit, p: new THREE.Vector3(ceilHit.x, ceilHit.y, ceilHit.z), y: ceilHit.y }, { dir: new THREE.Vector3(0, 1, 0) });
  ctx.breach.breakVertical = origBV;
  const afterDmg = [...store.surfaces.values()].reduce((s, S) => s + (store.damage(S.id)?.total || 0), 0);
  assert.equal(verticalCalls, 0, 'portico ceiling burst does not call legacy breakVertical');
  assert.equal(afterDmg, beforeDmg, 'portico ceiling burst does not commit a phantom store surface');

  // already breached opening: open the real gf.i wall with a rocket, then pass from both sides, keeping upper masonry
  const lowFrom = fromAt(bayU / L, 1.5);
  const hit1 = shot(w, lowFrom.from, lowFrom.to);
  assert.ok(hit1.probe && hit1.probe.source === 'store' && hit1.probe.surface && hit1.probe.surface.id === inner.id, 'rocket aims at the registered gf.i wall');
  const oldT = hit1.trace.t;
  weapon._burst({ hit: hit1.probe, p: new THREE.Vector3(hit1.probe.x, hit1.probe.y, hit1.probe.z), y: hit1.probe.y }, { dir: hit1.dir });
  flush(w);
  const dmg = store.damage(inner.id);
  assert.ok(dmg.openings.some(o => o.through !== false && o.polygon), 'store owns a through opening on gf.i');
  const again = shot(w, lowFrom.from, lowFrom.to);
  assert.ok(!again.trace || !again.trace.surface || again.trace.surface.id !== inner.id, 'ray crosses the already breached gf.i opening');
  if (again.trace) assert.ok(again.trace.t > oldT - 1e-4, 'next hit is behind the opened wall');
  const back = shot(w, [lowFrom.from[0] + nx * 7, 1.5, lowFrom.from[2] + nz * 7], [lowFrom.to[0] + nx * 9.5, 1.5, lowFrom.to[2] + nz * 9.5]);
  assert.ok(!back.trace || !back.trace.surface || back.trace.surface.id !== inner.id, 'ray from inside crosses the opening too');
  const upper = shot(w, ...Object.values(fromAt(bayU / L, 6)));
  assert.ok(upper.trace && upper.trace.surface && upper.trace.surface.id === facade.id, 'upper masonry above the arch remains solid after the breach');
  const nonTower = [...spaces.buildings.values()].every(st => st.b.k !== 'tower' && st.b !== B.p[0]);
  assert.ok(nonTower, 'real Righi rooms still belong to the real building only');
  return `bay t=${oldT.toFixed(2)}→inner band ${open.trace.y.toFixed(2)}..${H.C.toFixed(2)}, ceil y=${ceilHit.y.toFixed(2)}, openings=${dmg.openings.length}`;
});

await check('V33-2 real Due Torri: ownership, invisible air, native hit/collapse/restore, no rooms or double damage', async () => {
  const landmarks = readData('data/landmarks.json');
  const tile = readData('data/t/0_-1.json');
  const house = tile['0,-1'].b.find(b => b.h === 15.8 && b.k === 'house' && Math.abs(b.p[0][0][0] - 287.3) < .1 && Math.abs(b.p[0][0][1] + 91) < .1);
  assert.ok(house, 'real house behind Garisenda found');
  const towerB = landmarks.filter(b => b.k === 'tower' || b.id === 845479145);
  const geoBuildings = [...towerB, house];
  const w = await makeWorld(geoBuildings, [house], { camera: [290, 1.7, -50], focus: [290, 0, -50], dataBuildings: landmarks, asinelli: null, towers: true, buildingUpdates: 8 });
  const { ctx, store, spaces, weapon, updateTowers, updateBuildings } = w;
  assert.ok(updateTowers && ctx.towers && ctx.towers.list, 'real tower layer mounted');
  const asin = ctx.towers.list.find(t => t.def.id === 46965352), gara = ctx.towers.list.find(t => t.def.id === 46965353);
  assert.ok(asin && gara, 'both Due Torri are native towers');
  const surfaceCount0 = store.surfaces.size;
  const towerSurfaces = () => [...store.surfaces.values()].filter(S => hitOwnerTower(ctx, S) && S.a && S.b).length;
  assert.equal(towerSurfaces(), 0, 'no tower facade surface in the unified store');
  assert.equal(spaces.buildings.size, 0, 'no plan for a tower');
  assert.equal(ctx.breach.spaceRooms.rooms.size, 0, 'no rooms or furniture for towers');

  // direct hit on Asinelli: native probe owns the geometry, native hit/damage is applied once, no store commit
  const rA = asin.def.ring(20), pA0 = rA[0], pA1 = rA[1], mA = [(pA0[0] + pA1[0]) / 2, (pA0[1] + pA1[1]) / 2];
  let nA = [pA0[1] - pA1[1], pA1[0] - pA0[0]]; const lA = Math.hypot(...nA); nA = [nA[0] / lA, nA[1] / lA];
  if ((asin.def.x - mA[0]) * nA[0] + (asin.def.z - mA[1]) * nA[1] < 0) nA = [-nA[0], -nA[1]];
  const fromA = [mA[0] + nA[0] * 4, 20, mA[1] + nA[1] * 4], toA = [mA[0] - nA[0] * 4, 20, mA[1] - nA[1] * 4];
  const sA = shot(w, fromA, toA);
  assert.ok(sA.probe && hitOwnerTower(ctx, sA.probe), 'Asinelli probe result is tower-owned');
  let hitCalls = 0; const origHit = ctx.towers.hit; ctx.towers.hit = (...a) => { hitCalls++; return origHit(...a); };
  weapon._burst({ hit: sA.probe, p: new THREE.Vector3(sA.probe.x ?? toA[0], sA.probe.y ?? toA[1], sA.probe.z ?? toA[2]), y: 20 }, { dir: new THREE.Vector3(...toA.map((v, i) => v - fromA[i])).normalize() });
  ctx.towers.hit = origHit;
  flush(w);
  assert.equal(hitCalls, 1, 'one native tower hit for the rocket');
  assert.equal(asin.damage, 1, 'Asinelli native damage applied exactly once');
  assert.equal(store.surfaces.size, surfaceCount0, 'rocket on tower did not register/commit a store surface');
  assert.equal(towerSurfaces(), 0, 'no tower facade record created');
  assert.equal(spaces.buildings.size, 0, 'no tower plan or slabs created');
  assert.equal(ctx.breach.spaceRooms.rooms.size, 0, 'no tower rooms or furniture created');
  const qNear = queryDamage(ctx, asin.def.x, asin.def.z, 7);
  assert.equal(qNear.filter(x => x.tower).length, 0, 'radial fire candidates contain no tower-owned geometry');
  assert.equal(qNear.length, 0, 'no phantom surfaces/slabs around Asinelli');

  // direct low hit (below the point-probe threshold) still reaches ctx.towers.hit once, without a wall commit
  const low = shot(w, [290, 2, -50], [299, 2, -38]);
  assert.ok(low.probe && hitOwnerTower(ctx, low.probe), 'low tower hit is still owned by the tower');
  let lowCalls = 0; ctx.towers.hit = (...a) => { lowCalls++; return origHit(...a); };
  weapon._burst({ hit: low.probe, p: new THREE.Vector3(low.probe.x ?? 299, 2, low.probe.z ?? -38), y: 2 }, { dir: new THREE.Vector3(9, 0, 12).normalize() });
  ctx.towers.hit = origHit;
  assert.equal(lowCalls, 1, 'low direct hit damages tower natively once');
  assert.equal(asin.damage, 2);
  assert.equal(store.surfaces.size, surfaceCount0, 'low hit leaves the store untouched');

  // leaning part of Garisenda: direct hit follows the drawn shaft, not the upright map rectangle
  const rG = gara.def.ring(30), pG0 = rG[0], pG1 = rG[1], mG = [(pG0[0] + pG1[0]) / 2, (pG0[1] + pG1[1]) / 2];
  let nG = [pG0[1] - pG1[1], pG1[0] - pG0[0]]; const lG = Math.hypot(...nG); nG = [nG[0] / lG, nG[1] / lG];
  if ((gara.def.x - mG[0]) * nG[0] + (gara.def.z - mG[1]) * nG[1] < 0) nG = [-nG[0], -nG[1]];
  const fromG = [mG[0] + nG[0] * 4, 30, mG[1] + nG[1] * 4], toG = [mG[0] - nG[0] * 4, 30, mG[1] - nG[1] * 4];
  const sG = shot(w, fromG, toG);
  assert.ok(sG.probe && hitOwnerTower(ctx, sG.probe), 'leaning Garisenda shaft is hit natively');
  assert.ok(sG.probe.owner === 46965353 || sG.probe.building?.k === 'tower' || sG.probe.tower === true, 'Garisenda owner preserved');
  weapon._burst({ hit: sG.probe, p: new THREE.Vector3(sG.probe.x ?? toG[0], sG.probe.y ?? toG[1], sG.probe.z ?? toG[2]), y: 30 }, { dir: new THREE.Vector3(...toG.map((v, i) => v - fromG[i])).normalize() });
  assert.equal(gara.damage, 1, 'Garisenda native damage once');
  assert.equal(store.surfaces.size, surfaceCount0, 'leaning shaft hit leaves store untouched');

  // ray through air around the leaning Garisenda reaches the real house behind
  const fromAir = [296.9, 12, -50], toAir = [296.9, 12, -95];
  const rawOut = {}; assert.equal(traceDamage(ctx, ...fromAir, ...toAir, rawOut), true);
  assert.equal(rawOut.tower, true, 'raw trace identifies tower footprint owner');
  const cleanOut = {}; assert.equal(traceDamage(ctx, ...fromAir, ...toAir, cleanOut, { skipTower: true }), true);
  assert.equal(cleanOut.source, 'store'); assert.equal(cleanOut.tower, false);
  assert.equal(cleanOut.building, house);
  const air = shot(w, fromAir, toAir);
  assert.ok(air.probe && !hitOwnerTower(ctx, air.probe), 'weapon probe through air is not a tower hit');
  assert.ok(air.probe.surface && air.probe.surface.buildingRef === house, 'ray through air around the leaning tower reaches the real house behind');
  assert.equal(air.probe.source, 'store');
  assert.ok(air.probe.z < -70, 'house behind stands behind the towered footprint');

  // owner distinction in radial fire candidates (queryDamage): tower records filtered, real house kept
  const Q = await makeWorld([], [], {});
  const qc = Q.ctx, qs = Q.store;
  const tb = asin.def.b, tid = buildingId(tb), hid = buildingId(house);
  const ts = qs.register({ id: 'v33-tower-surf', owners: [tid], buildingRef: tb, kind: 0, a: [asin.def.x - 3, asin.def.z], b: [asin.def.x - 1, asin.def.z], y0: 0, y1: 30, role: 'facade', faces: [], attachments: [] });
  const tsl = qs.register({ id: 'v33-tower-slab', owners: [tid], buildingRef: tb, kind: 'floor', polygon: [[asin.def.x - 3, asin.def.z - 2], [asin.def.x - 1, asin.def.z - 2], [asin.def.x - 1, asin.def.z + 2], [asin.def.x - 3, asin.def.z + 2]], y0: 3, y1: 3.3, holes: [], faces: [], attachments: [] });
  const hs = qs.register({ id: 'v33-house-surf', owners: [hid], buildingRef: house, kind: 0, a: [asin.def.x + .4, asin.def.z + .4], b: [asin.def.x + 1.4, asin.def.z + .4], y0: 0, y1: 10, role: 'facade', faces: [], attachments: [] });
  const qDefault = queryDamage(qc, asin.def.x, asin.def.z, 12);
  assert.ok(!qDefault.some(x => x.record.id === ts.id || x.record.id === tsl.id), 'tower surface and slab are excluded from radial candidates');
  assert.ok(qDefault.some(x => x.record.id === hs.id && x.tower === false && x.owner === house), 'house candidate exposed with its owner');
  const qTowers = queryDamage(qc, asin.def.x, asin.def.z, 12, { includeTowers: true });
  assert.ok(qTowers.some(x => x.record.id === ts.id && x.tower === true), 'tower owner detectable when explicitly requested');
  assert.ok(qTowers.some(x => x.record.id === tsl.id && x.tower === true), 'tower slab owner detectable too');
  // a real nearby radial wave (layers/fire.js) must not commit or damage the tower records
  const fq = Q.ctx;
  fq.mode = 'walk'; fq.quality = 2; fq.frozen = false; fq.paused = false;
  fq.focus.set(asin.def.x, 0, asin.def.z);
  fq.geo = { height: () => 0, floor: () => 0, roadFloor: () => 0, vfloor: () => 0, below: () => null, inBuilding: () => false, indoors: () => false, wallDistance: () => 10,
    walls: { near: () => [] }, solid: { near: () => [] }, posts: { near: () => [] }, ceiling: () => 0, move: (x, z, dx, dz) => [x + dx, z + dz] };
  fq.audio = { play() {} }; fq.bus = { emit() {}, on() {} };
  const zeroP = () => ({ m: null, add() {}, update() {} });
  fq.fx = { p: zeroP(), s: { m: null }, sd: { m: null }, loose: [{ m: null }], burning: [], wrecks: [], update() {}, quench() {}, ignite() {} };
  fq.movers = { near: () => [] }; fq.craters = { at: () => null };
  fq.people = { list: [], wake() {}, wakeLight() {}, hurt() {}, knock() {}, panic() {} };
  fq.loose = { pools: [], forget() {}, rest() {}, near: () => [], wake(t) { return { ...t, on: true, rb: { setLinvel() {}, setAngvel() {} } }; } };
  fq.indoorProps = { live: [] }; fq.props = { near: () => [], knock: () => false };
  const updateFire = await addFire(fq);
  fq.fire.blast(asin.def.x, asin.def.z, { power: 1.7, height: 0, id: 'v33-wave', panicR: 45, panicT: 7, bang: false });
  for (let i = 0; i < 12; i++) updateFire(.1);
  flush(Q);
  assert.equal(qs.damage(ts.id)?.total || 0, 0, 'nearby radial wave does not damage a tower-owned store surface');
  assert.equal(qs.damage(tsl.id)?.total || 0, 0, 'nearby radial wave does not damage a tower-owned slab');
  assert.ok((qs.damage(hs.id)?.total || 0) > 0, 'nearby radial wave still delivers to the house owner candidate');
  assert.ok(![...Q.spaces.buildings.values()].some(st => st.b === tb || st.b.k === 'tower'), 'nearby radial wave creates no tower plan volumes');
  assert.ok(![...Q.spaces.spaceRooms?.rooms?.values?.() || []].some(r => r.building === tid));

  // collapse and restore both towers with the real native path; no store volume is created meanwhile
  for (const tw of [gara, asin]) {
    assert.equal(ctx.towers.collapse(tw.def.id), true, `native collapse starts for ${tw.def.id}`);
    assert.equal(tw.state, 'falling');
    let guard = 0;
    while (guard++ < 4000 && ctx.towers.list.some(t => t.state === 'falling')) updateTowers(.1);
    assert.equal(tw.state, 'down', `native collapse completes for ${tw.def.id}`);
    for (const fn of ctx.menders || []) fn(() => true);
    assert.equal(tw.state, 'standing', `native restore brings ${tw.def.id} back`);
    assert.equal(tw.damage, 0); assert.equal(tw.fall, null);
    assert.equal(spaces.buildings.size, 0, 'collapse/restore creates no tower plan');
    assert.equal(ctx.breach.spaceRooms.rooms.size, 0, 'collapse/restore creates no rooms/furniture');
    assert.equal(towerSurfaces(), 0, 'collapse/restore leaves no tower store surface');
  }
  assert.ok(spaces.buildings.size === 0, 'real house still has no phantom plans from tower events');
  // native probe works after restore
  const after = shot(w, fromA, toA); assert.ok(after.probe && hitOwnerTower(ctx, after.probe), 'native probe restored after tower mend');
  return `damage A=${asin.damage} G=${gara.damage}, air hit house at z=${air.probe.z.toFixed(1)}, surfaces=${store.surfaces.size}`;
});

await check('V33-3 hand-made front over store opening, orphan/invalid triangles and real Volturno/Barberia tiles', async () => {
  // Real tile building near Via Barberia / Mario Finzi (Sant'Isaia area): normal mixed breach and passability
  const tile2 = readData('data/t/-1_0.json');
  const B2 = tile2['-1,0'].b.find(b => b.h === 16.8 && !b.gf && Math.abs(b.p[0][0][0] + 521.2) < .2);
  assert.ok(B2, 'real Barberia/Finzi tile building found');
  const w = await makeWorld([B2], [B2], { camera: [-500, 1.7, 70], focus: [-500, 0, 70], buildingUpdates: 8 });
  const { ctx, store, geo, spaces, weapon } = w;
  const facades = [...store.surfaces.values()].filter(S => S.a && S.b && S.role === 'facade' && S.buildingRef === B2);
  assert.ok(facades.length >= 4, 'real facade surfaces registered with buildingRef');
  const S = facades.sort((a, b) => Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) - Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]))[0];
  const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
  const u = L * .5, wx = S.a[0] + tx * u, wz = S.a[1] + tz * u;
  const cx2 = B2.p[0].reduce((s, p) => s + p[0], 0) / B2.p[0].length, cz2 = B2.p[0].reduce((s, p) => s + p[1], 0) / B2.p[0].length;
  let nx = -tz, nz = tx; if ((cx2 - wx) * nx + (cz2 - wz) * nz > 0) { nx = -nx; nz = -nz; }
  const yHit = 8.5; // above any ground-floor opening/portico, straight masonry
  const from = [wx + nx * 3, yHit, wz + nz * 3], to = [wx - nx * 5, yHit, wz - nz * 5];
  const before = shot(w, from, to);
  assert.ok(before.probe && before.probe.source === 'store' && before.probe.surface && before.probe.surface.buildingRef === B2, 'probe hits the real building facade');
  const sid = before.probe.surface.id;
  weapon._burst({ hit: before.probe, p: new THREE.Vector3(before.probe.x, before.probe.y, before.probe.z), y: yHit }, { dir: before.dir });
  flush(w);
  const d = store.damage(sid);
  assert.ok(d.openings.some(o => o.through !== false && o.polygon), 'real tile wall opened through the unified store');
  assert.ok(storeOwnsOpening(ctx, before.probe.x, yHit, before.probe.z, nx, nz), 'store owns the opening at the hit');
  const through = shot(w, from, to);
  assert.ok(!through.trace || through.trace.surfaceId !== sid, 'ray passes through the real opening');
  const back = shot(w, [from[0] - nx * 8, yHit, from[2] - nz * 8], [from[0] - nx * 11, yHit, from[2] - nz * 11]);
  assert.ok(!back.trace || back.trace.surfaceId !== sid, 'inside ray also passes the opening (both sides)');
  const move = geo.move(wx + nx * 1.2, wz + nz * 1.2, -nx * 2.6, -nz * 2.6, .3, yHit);
  assert.ok(Math.hypot(move[0] - (wx - nx * 1.4), move[1] - (wz - nz * 1.4)) < .5, 'player collision crosses the real opening');
  const roomsB = [...ctx.breach.spaceRooms.rooms.values()].filter(r => buildingId(r.space) === buildingId(B2) || r.building === buildingId(B2));
  assert.ok(roomsB.length >= 1, 'rooms generated behind the real building breach');
  assert.ok([...spaces.buildings.values()].every(st => st.b === B2 || st.b.k !== 'tower'), 'no substitute building volume created');
  // a subsequent impact elsewhere on the same real building still works
  const u2 = L * .3, wx2 = S.a[0] + tx * u2, wz2 = S.a[1] + tz * u2;
  const from2 = [wx2 + nx * 3, 7, wz2 + nz * 3], to2 = [wx2 - nx * 5, 7, wz2 - nz * 5];
  const second = shot(w, from2, to2);
  assert.ok(second.probe && second.probe.surface && second.probe.surface.buildingRef === B2, 'subsequent shot still hits the real building');

  // Real tile building near Via Volturno / Via Malcontenti (Via Indipendenza): same mixed breach and both-side passability
  const tile1 = readData('data/t/0_-1.json');
  const B1 = tile1['0,-1'].b.find(b => b.h === 16.2 && b.gf && b.p[0][0][0] > 40 && b.p[0][0][0] < 60);
  assert.ok(B1, 'real Volturno/Malcontenti tile building found');
  const W1 = await makeWorld([B1], [B1], { camera: [58, 1.7, -490], focus: [58, 0, -490], buildingUpdates: 8 });
  const { ctx: c1, store: s1, geo: g1, spaces: sp1, weapon: wp1 } = W1;
  const fac1 = [...s1.surfaces.values()].filter(S => S.a && S.b && S.role === 'facade' && S.buildingRef === B1 && typeof S.kind === 'string')
    .sort((a, b) => Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) - Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]))[0];
  assert.ok(fac1, 'Volturno real facade surface registered');
  const L1 = Math.hypot(fac1.b[0] - fac1.a[0], fac1.b[1] - fac1.a[1]), t1x = (fac1.b[0] - fac1.a[0]) / L1, t1z = (fac1.b[1] - fac1.a[1]) / L1;
  const wx1 = fac1.a[0] + t1x * L1 * .5, wz1 = fac1.a[1] + t1z * L1 * .5;
  const cx1 = B1.p[0].reduce((s, p) => s + p[0], 0) / B1.p[0].length, cz1 = B1.p[0].reduce((s, p) => s + p[1], 0) / B1.p[0].length;
  let nx1 = -t1z, nz1 = t1x; if ((cx1 - wx1) * nx1 + (cz1 - wz1) * nz1 > 0) { nx1 = -nx1; nz1 = -nz1; }
  const y1 = 8.5, f1 = [wx1 + nx1 * 3, y1, wz1 + nz1 * 3], t1 = [wx1 - nx1 * 5, y1, wz1 - nz1 * 5];
  const b1 = shot(W1, f1, t1);
  assert.ok(b1.probe && b1.probe.source === 'store' && b1.probe.surface?.buildingRef === B1, 'Volturno shot hits the real facade');
  wp1._burst({ hit: b1.probe, p: new THREE.Vector3(b1.probe.x, b1.probe.y, b1.probe.z), y: y1 }, { dir: b1.dir });
  flush(W1);
  assert.ok(s1.damage(b1.probe.surface.id).openings.some(o => o.through !== false && o.polygon), 'Volturno wall opened through the store');
  const p1 = shot(W1, f1, t1); assert.ok(!p1.trace || p1.trace.surfaceId !== b1.probe.surface.id, 'Volturno ray passes the opening from outside');
  const p1b = shot(W1, [f1[0] - nx1 * 8, y1, f1[2] - nz1 * 8], [f1[0] - nx1 * 11, y1, f1[2] - nz1 * 11]); assert.ok(!p1b.trace || p1b.trace.surfaceId !== b1.probe.surface.id, 'Volturno ray passes the opening from inside');
  const move1 = g1.move(wx1 + nx1 * 1.2, wz1 + nz1 * 1.2, -nx1 * 2.6, -nz1 * 2.6, .3, y1);
  assert.ok(Math.hypot(move1[0] - (wx1 - nx1 * 1.4), move1[1] - (wz1 - nz1 * 1.4)) < .5, 'player crosses the Volturno opening');
  assert.ok([...sp1.buildings.values()].every(st => st.b === B1), 'Volturno creates no substitute building volume');

  // hand-made front fallback: an opening already owned by the store must not become a breakthrough brick tunnel
  const W = await makeWorld([], [], { camera: [0, 1.7, 0] });
  const { ctx: hc, store: hs, spaces: hsp } = W;
  let scars = 0; hc.fire = { blast() {}, scar() { scars++; } };
  const wallS = hs.register({ id: 'v33-hand-wall', owners: [], kind: 0, a: [0, -6], b: [0, 6], y0: -1.5, y1: 6, thickness: .4, role: 'wall', faces: [], attachments: [] });
  assert.ok(wallS && wallS.id, 'hand wall store surface registered');
  const openEv = hs.commit({ id: 'v33-open', source: 'bazooka', power: 156000, radius: 2.4, blast: true, time: 1, dir: { x: -1, y: 0, z: 0 },
    hit: { id: wallS.id, kind: 'wall', t: .5, x: 0, y: 1.5, z: 0, nx: 1, ny: 0, nz: 0, owner: wallS.id } });
  flush(W);
  assert.ok(openEv?.applied !== false && hs.damage(wallS.id).openings.some(o => o.through !== false && o.polygon), 'store opening prepared on the hand wall');
  assert.equal(storeOwnsOpening(hc, 0, 1.5, 0, 1, 0), true, 'storeOwnsOpening recognises the opening');
  const handMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const hand = new THREE.Mesh(new THREE.PlaneGeometry(12, 7), handMat); hand.rotation.y = Math.PI / 2; hand.position.set(.5, 1.5, 0); hand.updateMatrixWorld(true); hc.scene.add(hand);
  const handWall = { building: null, a: [0, -6], b: [0, 6], kind: 0, off: false };
  const rdir = new THREE.Vector3(-1, 0, 0);
  const beforeBroken = hc.broken?.length || 0, beforeCav = hc.cavities?.length || 0;
  W.weapon._burst({ hit: { kind: 'wall', wall: handWall, x: 0, y: 1.5, z: 0, nx: 1, ny: 0, nz: 0 }, p: new THREE.Vector3(0, 1.5, 0), y: 1.5 }, { dir: rdir });
  assert.equal((hc.cavities?.length || 0), beforeCav, 'no brick tunnel lining fabricated over the store opening');
  assert.equal((hc.broken?.length || 0), beforeBroken, 'no breakthrough registered over the store opening');
  assert.equal(scars, 0, 'no black scar painted over a store opening');
  // control: the same hand front hit outside the opening still uses the hand fallback once
  W.weapon._burst({ hit: { kind: 'wall', wall: handWall, x: 0, y: 4.8, z: 4.6, nx: 1, ny: 0, nz: 0 }, p: new THREE.Vector3(0, 4.8, 4.6), y: 4.8 }, { dir: rdir });
  assert.equal((hc.broken?.length || 0), beforeBroken + 1, 'intact part of the hand-made front still breaks with breakthrough');
  assert.equal((hc.cavities?.length || 0), beforeCav + 1, 'intact part gets its own lining once');

  // orphan collisions / triangles without a valid building: no substitute plans, rooms or furniture
  const realHouse = { k: 'house', h: 9.9, st: 0, w: ['0000'], p: [[[0, 0], [10, 0], [10, 8], [0, 8]]] };
  const V = await makeWorld([realHouse], [], { camera: [0, 1.7, 0] });
  const { ctx: vc, store: vs, spaces: vsp } = V;
  assert.equal(vsp.buildingFor(realHouse), realHouse, 'the real nearby house itself remains eligible');
  // orphan wall surface inside a real footprint: previously resolveBuilding inferred the neighbouring building by hit point
  const orphan = vs.register({ id: 'v33-orphan-wall', owners: [], kind: 0, a: [2, 2], b: [2, 6], y0: -1.5, y1: 6, role: 'wall', faces: [], attachments: [] });
  const orphanHit = { x: 2, y: 1.5, z: 4, kind: 'wall' };
  assert.equal(vsp.ensure(orphan, orphanHit), null, 'orphan wall does not materialise a substitute plan');
  // slab without owner/building, even with a hit point inside a valid building
  const orphanSlab = vs.register({ id: 'v33-orphan-slab', owners: [], kind: 'floor', polygon: [[1, 1], [5, 1], [5, 5], [1, 5]], y0: 2.8, y1: 3, holes: [], faces: [], attachments: [] });
  assert.equal(vsp.ensure(orphanSlab, { x: 2, y: 3, z: 2, kind: 'floor' }), null, 'orphan slab does not infer a footprint from its hit point');
  // invalid footprint building and synthetic building are rejected
  const zero = { k: 'house', h: 8, st: 0, p: [[[0, 0], [0, 0], [0, 0]]] };
  const synt = { k: 'house', h: 8, st: 0, synthetic: true, p: [[[0, 0], [10, 0], [10, 8], [0, 8]]] };
  const badSurf = vs.register({ id: 'v33-bad-building', owners: [], buildingRef: zero, kind: 0, a: [1, 1], b: [1, 5], y0: -1.5, y1: 6, role: 'wall', faces: [], attachments: [] });
  const synSurf = vs.register({ id: 'v33-syn-building', owners: [], buildingRef: synt, kind: 0, a: [1, 1], b: [1, 5], y0: -1.5, y1: 6, role: 'wall', faces: [], attachments: [] });
  assert.equal(vsp.ensure(badSurf, { x: 1, y: 1.5, z: 3, kind: 'wall' }), null, 'zero-area/invalid building footprint creates no plan');
  assert.equal(vsp.ensure(synSurf, { x: 1, y: 1.5, z: 3, kind: 'wall' }), null, 'synthetic footprint owner creates no plan');
  assert.equal(vsp.buildingFor(zero), null); assert.equal(vsp.buildingFor(synt), null);
  assert.equal(vsp.levelsOf(zero), null); assert.deepEqual(vsp.slabsFor(zero), []);
  assert.equal(vsp.listSpaces(synt).length, 0);
  // collision/tracer and both-side impact still work on the orphan surface, but no volume is invented
  const o1 = {}; assert.equal(traceDamage(vc, 3, 1.5, 4, -1, 1.5, 4, o1), true, 'orphan wall is still physically hittable');
  const o2 = {}; assert.equal(traceDamage(vc, -1, 1.5, 4.2, 3, 1.5, 4.2, o2), true, 'orphan wall collides from the other side');
  const orEvt = vs.commit({ id: 'v33-orphan-hit', source: 'bazooka', power: 156000, radius: 2, blast: true, time: 2, hit: { id: orphan.id, kind: 'wall', t: .5, x: 2, y: 1.5, z: 4, nx: 1, ny: 0, nz: 0, owner: orphan.id } });
  assert.ok(orEvt && orEvt.applied !== false, 'orphan wall damage still applies to its own record');
  flush(V);
  assert.equal(vsp.buildings.size, 0, 'no substitute building/plan volume for orphan collisions or triangles');
  assert.equal(vc.breach.spaceRooms.rooms.size, 0, 'no procedural rooms/furniture for orphan collisions');
  assert.equal([...vs.surfaces.values()].filter(S => S.a && S.b && S.buildingRef === realHouse).length, 0, 'no facade substitute registered for the orphan');
  return `Barberia rooms=${roomsB.length}, Volturno open=${s1.damage(b1.probe.surface.id).openings.length}, hand tunnel skipped, orphan spaces=${vsp.buildings.size}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
