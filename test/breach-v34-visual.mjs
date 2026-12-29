// V3 agent 4 regressions: visible geometry, colour, LOD skins, custom buildings (Calzolari) and
// front overlays (Quadrilatero) with the real generators and real damage store/geometry.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const noop = () => {};
const grad = () => ({ addColorStop() {} });
const c2d = { measureText: () => ({ width: 8 }), createRadialGradient: grad, createLinearGradient: grad, createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }), fillRect: noop, strokeRect: noop, clearRect: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arc: noop, fill: noop, stroke: noop, save: noop, restore: noop, translate: noop, rotate: noop, scale: noop, clip: noop, drawImage: noop, putImageData: noop, fillText: noop };
const ctx2d = new Proxy(c2d, { get(t, p) { return p in t ? t[p] : noop; }, set(t, p, v) { t[p] = v; return true; } });
const makeEl = tag => ({ tagName: String(tag || '').toUpperCase(), width: 0, height: 0, style: {}, dataset: {}, hidden: false, innerHTML: '', getContext: () => ctx2d, addEventListener: noop, append() {}, click() {}, remove() {}, querySelector: () => null, querySelectorAll: () => [] });
globalThis.document = { documentElement: { dataset: { mode: 'debug' } }, createElement: makeEl, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, head: { append() {} }, body: { append() {}, appendChild() {} } };
globalThis.window = globalThis; globalThis.requestAnimationFrame ||= () => {};
globalThis.Image = class { set src(v) {} naturalWidth = 0; decode() { return Promise.resolve(); } };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  try { const u = String(url); if (u.startsWith('file:')) { const p = new URL(u); return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) }; } } catch {}
  return realFetch(url, opts);
};
const THREE = await import('three');
const G = await import('../lib/breach-geometry.js');
const { damageStore } = await import('../lib/breach-store.js');
const { MeshBuilder } = await import('../lib/meshbuilder.js');
const { builder } = await import('../lib/verdi-kit.js');
const { buildCalzolari } = await import('../lib/calzolari-model.js');
const { buildStreetBuildings, makeStreetAtlas, fetchCorridorBuildings } = await import('../lib/calzolari-street.js');
const { registerCalzolariAttachments, registerStreetAttachments } = await import('../layers/calzolari.js');
const { faces, assign } = await import('../lib/quadrilatero-plan.js');
const P = await import('../lib/calzolari-plan.js');

const results = [];
const check = async (name, fn) => { const t0 = performance.now(); try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : '', `(${(performance.now() - t0).toFixed(0)} ms)`); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); } };
const bytesOf = mesh => { const g = mesh.geometry, o = {}; for (const k in g.attributes) o[k] = Buffer.from(g.attributes[k].array.buffer, g.attributes[k].array.byteOffset, g.attributes[k].array.byteLength).toString('hex'); if (g.index) o.index = Buffer.from(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength).toString('hex'); return o; };
const sameBytes = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const flush = (store, max = 2000) => { let n = 0; while ((store.pending() > 0 || n < 2) && n++ < max) store.update(); };
const liveTris = mesh => { const g = mesh.geometry, I = g.index?.array, P = g.attributes.position; let n = 0; if (I) { for (let i = 0; i + 2 < I.length; i += 3) if (!(I[i] === I[i + 1] && I[i + 1] === I[i + 2])) n++; } else { for (let i = 0; i + 2 < P.count; i += 3) if (!(P.getX(i) === P.getX(i + 1) && P.getY(i) === P.getY(i + 1) && P.getZ(i) === P.getZ(i + 1) && P.getX(i) === P.getX(i + 2))) n++; } return n; };
const triArea = (P, a, b, c) => Math.hypot((P.getY(b) - P.getY(a)) * (P.getZ(c) - P.getZ(a)) - (P.getZ(b) - P.getZ(a)) * (P.getY(c) - P.getY(a)), (P.getZ(b) - P.getZ(a)) * (P.getX(c) - P.getX(a)) - (P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a)), (P.getX(b) - P.getX(a)) * (P.getY(c) - P.getY(a)) - (P.getY(b) - P.getY(a)) * (P.getX(c) - P.getX(a))) * .5;
const ctxLite = scene => ({ scene });

await check('V1 groups/materialIndex, normalized attributes, anchors and terrain data survive the cut', async () => {
  const scene = new THREE.Scene(), ctx = ctxLite(scene);
  const store = damageStore(ctx), geo = G.createGeometry(ctx, store); store.geometry = geo; ctx.breachGeometry = geo;
  // real MeshBuilder wall split by real geometry groups (two materials), with terrain aGround
  const B = new MeshBuilder(); B.center([[0, 0], [8, 0]]);
  B.wall([0, 0], [4, 0], 0, 4, new THREE.Color('#cb8468'), 1, 0.37, 4);
  B.wall([4, 0], [8, 0], 0, 4, new THREE.Color('#e6cda3'), 1, 0.37, 4);
  const g = B.geometry(); g.addGroup(0, 6, 0); g.addGroup(6, 6, 1);
  g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + 12.5), 1)); g.deleteAttribute('aAnchor');
  const matA = new THREE.MeshLambertMaterial({ vertexColors: true }), matB = new THREE.MeshStandardMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(g, [matA, matB]); scene.add(mesh); mesh.updateMatrixWorld(true);
  const before = bytesOf(mesh);
  const surf = G.surfacesFromRecords(geo, [{ a: [0, 0], b: [8, 0], nx: 0, nz: 1, y0: 0, y1: 4, kind: 'house' }], [mesh], { role: 'facade' })[0];
  const rec = store.get(surf.id);
  assert.equal(new Set(rec.faces.map(f => f.material)).size, 2, 'face groups resolved to their own materials: ' + rec.faces.length);
  // cut across the group boundary
  store.commit({ id: 'g1', source: 'test', power: 156000, radius: 1.3, blast: false, time: 1, hit: { id: rec.id, kind: 'wall', t: .5, x: 4, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: rec.id } });
  flush(store);
  const derived = [...(geo.derived.get(rec.id) || [])];
  assert.ok(derived.length >= 2, 'one derived mesh per material group: ' + derived.length);
  const mats = derived.map(m => m.material);
  assert.ok(mats.includes(matA) && mats.includes(matB), 'both original materials/shader instances kept');
  for (const m of derived) {
    assert.ok(m.material === matA || m.material === matB, 'derived uses a source material, not the core');
    const a = m.geometry.attributes;
    for (const n of ['normal', 'color', 'aUv', 'aInfo', 'aGround']) assert.ok(a[n], 'missing interpolated attribute ' + n);
    const P = a.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i);
      // matA covers x<4, matB covers x>=4 (no cross-material triangles)
      if (m.material === matA) assert.ok(x <= 4.001, 'material A triangle crossed into group B: ' + x);
      else assert.ok(x >= 3.999, 'material B triangle crossed into group A: ' + x);
      assert.ok(Math.abs(a.aGround.getX(i) - (4096 + 12.5)) < 1e-3, 'aGround lost');
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(a.normal.getComponent(i, k)) <= 1.001, 'normal component normalised');
      for (let k = 0; k < 3; k++) assert.ok(a.color.getComponent(i, k) >= 0 && a.color.getComponent(i, k) <= 1.001, 'colour normalised 0..1');
    }
  }
  assert.ok(liveTris(mesh) < 4, 'some original wall triangles hidden: ' + liveTris(mesh));
  for (const m of derived) { const P = m.geometry.attributes.position; let inside = 0; for (let i = 0; i < P.count; i += 3) { const cx = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, cy = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3; if (Math.hypot(cx - 4, cy - 2) < .35) inside++; } assert.equal(inside, 0, 'derived triangle covers the hole'); }
  store.restore([rec.id]); flush(store);
  assert.ok(sameBytes(before, bytesOf(mesh)), 'restore byte-identical');
  return `groups=2, derived=${derived.length}`;
});

await check('V2 real buildings LOD/far skin: own paint range, hidden far derived hidden, damage applied on LOD change', async () => {
  const data = JSON.parse(fs.readFileSync(new URL('../data/t/0_-1.json', import.meta.url), 'utf8'));
  let all = []; for (const tile of Object.values(data)) for (const b of tile.b || []) if (b.k === 'house') all.push(b);
  const center = b => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of b.p[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [(x0 + x1) / 2, (z0 + z1) / 2]; };
  const pick = (cx, cz) => all.find(b => { const [x, z] = center(b); return Math.abs(x - cx) < 1.5 && Math.abs(z - cz) < 1.5; });
  const b113 = pick(113, -561), b126 = pick(126, -558), b155 = pick(157, -547);
  assert.ok(b113 && b126 && b155, 'real Righi/Falegnami buildings found');
  const blds = [b113, b126, b155];
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const { Geo } = await import('../lib/geo.js'); const { floors } = await import('../lib/places.js');
  const { add: addBuildings } = await import('../layers/buildings.js');
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add(blds, [], []);
  const ctx = { scene, camera, geo, uniforms: { uNight: { value: 0 }, uHour: { value: 12 } }, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: { on: noop, emit: noop }, actions: [], data: { buildings: [] },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(), physics: null, reflect: null,
    audio: { play: noop }, craters: { make: () => null }, graffiti: { scrape: noop, strip: noop }, towers: { probe: () => undefined, hit: noop },
    traffic: { driving: { v: null }, wake: v => v }, movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    people: { list: [], panic: noop, wake: noop, wakeLight: noop }, fx: { smoke: noop, explode: noop }, fire: { blast: noop, scar: noop } };
  const update = await addBuildings(ctx);
  const tile = { b: blds, s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group);
  const far = group.children[group.children.length - 1];
  const store = ctx.damageStore, geom = ctx.breachGeometry;
  // far-only mode: camera far so no fine cell loads
  camera.position.set(600, 2, -900); camera.updateMatrixWorld();
  for (let i = 0; i < 20; i++) update(0.5);
  const edgeS = [...store.surfaces.values()].find(S => Math.hypot(S.a[0] - 138, S.a[1] + 565.5) < .3 && Math.hypot(S.b[0] - 181.7, S.b[1] + 554.6) < .3);
  assert.ok(edgeS, '155 facade surface registered');
  const farBefore = bytesOf(far);
  const L = edgeS._len, tx = edgeS._tx, tz = edgeS._tz;
  // pick a point on the far paint face actually registered for building 155
  const farFace = store.get(edgeS.id).faces.find(f => f.mesh === far && f.role === 'facade' && f.count > 0);
  assert.ok(farFace, 'building 155 has its own far paint face');
  let fx = 0, fy = 0, fz = 0, fc = 0;
  { const g = far.geometry, I = g.index?.array, P = g.attributes.position; far.updateWorldMatrix(true, false); const mw = far.matrixWorld.elements;
    for (let t = farFace.first; t + 2 < Math.min(I.length, farFace.first + farFace.count); t += 3) for (let k = 0; k < 3; k++) { const i = I[t + k], x = P.getX(i), y = P.getY(i), z = P.getZ(i); fx += mw[0] * x + mw[4] * y + mw[8] * z + mw[12]; fy += mw[1] * x + mw[5] * y + mw[9] * z + mw[13]; fz += mw[2] * x + mw[6] * y + mw[10] * z + mw[14]; fc++; } }
  fx /= fc; fy /= fc; fz /= fc;
  const farHit = { id: edgeS.id, kind: 'wall', t: .5, x: fx, y: fy, z: fz, nx: edgeS.nx, ny: 0, nz: edgeS.nz, owner: edgeS.id };
  store.commit({ id: 'far1', source: 'test', power: 156000, radius: 1.4, blast: false, time: 1, hit: farHit });
  flush(store);
  const dFar = [...(geom.derived.get(edgeS.id) || [])];
  assert.ok(dFar.length >= 1, 'far derived created');
  assert.ok(dFar.every(m => m.userData.srcMesh === far), 'derived belongs to far paint mesh');
  for (const m of dFar) {
    const c = m.geometry.attributes.color; assert.ok(c, 'color attribute kept');
    const r = c.getX(0), gr = c.getY(0), bl = c.getZ(0);
    assert.ok(Math.abs(r - .596) < .03 && Math.abs(gr - .227) < .03 && Math.abs(bl - .137) < .03, 'far paint keeps building 155 salmon, not neighbour colour: ' + [r, gr, bl].map(v => v.toFixed(3)));
  }
  // fine cell loads: far paint is hidden and its derived meshes must follow the LOD
  camera.position.set(160, 2, -540); camera.updateMatrixWorld();
  for (let i = 0; i < 400; i++) update(0.5);
  assert.ok(ctx.porticoCells.size === 1 && [...ctx.porticoCells][0].state === 2, 'fine cell loaded');
  const curFar = [...(geom.derived.get(edgeS.id) || [])].filter(m => m.userData.srcMesh === far && m.parent);
  assert.ok(curFar.every(m => m.visible === false), 'far derived hidden while fine cell is shown');
  const fineBefore = [...ctx.porticoCells][0].mesh ? bytesOf([...ctx.porticoCells][0].mesh) : null;
  // restore damage while fine is shown, then apply on fine and unload
  store.restore([edgeS.id]); flush(store);
  assert.ok(![...(geom.derived.get(edgeS.id) || [])].some(m => m.userData.srcMesh === far && m.parent), 'far derived released on restore');
  store.commit({ id: 'fine1', source: 'test', power: 156000, radius: 1.4, blast: false, time: 2, hit: farHit });
  flush(store);
  const fineDerived = [...(geom.derived.get(edgeS.id) || [])];
  assert.ok(fineDerived.length >= 1 && fineDerived.some(m => m.userData.srcMesh !== far), 'fine derived created while fine shown');
  // move away: fine drops, far range returns and receives the published damage without reload
  camera.position.set(600, 2, -900); camera.updateMatrixWorld();
  for (let i = 0; i < 20; i++) update(0.5);
  assert.ok([...ctx.porticoCells][0].state === 0, 'fine cell dropped');
  assert.ok(liveTris(far) > 0, 'far mesh visible again');
  const farDamaged = [...(geom.derived.get(edgeS.id) || [])].some(m => m.userData.srcMesh === far && m.visible && m.parent);
  assert.ok(farDamaged && geom.ownerEntries.get(edgeS.id)?.size >= 0, 'far paint carries the damage after LOD return');
  store.restore([edgeS.id]); flush(store);
  assert.ok(sameBytes(farBefore, bytesOf(far)), 'far mesh restored byte-identical');
  return `derived far=${dFar.length}, fine=${fineDerived.length}`;
});

await check('V3 real Calzolari 34 + street: real triangles cut at hit plane, supports/fragments once, rollback on failed cut, interior untouched', async () => {
  const scene = new THREE.Scene(), ctx = { scene, reportLayerError: noop, geo: { height: () => 0, add: noop, addWall: noop, addStorey: noop, solid: { add: noop }, walkIn: [] } };
  const api = buildCalzolari(ctx, 0); api.root.updateMatrixWorld(true);
  const store = damageStore(ctx), geom = G.createGeometry(ctx, store); store.geometry = geom;
  const attSet = new Set(); api.attGroup.traverse(o => { if (o.isMesh) attSet.add(o); });
  const meshes = []; api.ext.traverse(o => { if (o.isMesh && !attSet.has(o)) meshes.push(o); });
  const intBefore = []; api.int.traverse(o => { if (o.isMesh) intBefore.push(bytesOf(o)); });
  const liftBefore = []; api.lift.traverse(o => { if (o.isMesh) liftBefore.push(bytesOf(o)); });
  const Bworld = P.B_OUTLINE.map(([u, v]) => P.world(u, v));
  const Brec = { p: [Bworld], h: P.ROOF_Y + 1.4, k: 'house', st: 2, w: ['0'.repeat(Bworld.length)] };
  const edgeSurfaces = new Map();
  G.surfacesFromRecords(geom, [Brec], meshes, { role: 'facade', skipMesh: m => attSet.has(m), onSurface: (rec, ri, i, S) => edgeSurfaces.set(i, S) });
  const nAtt = registerCalzolariAttachments(geom, api, Brec, edgeSurfaces);
  assert.equal(nAtt, api.attItems.length, 'all 34 attachments registered');
  // street houses with real generator
  const raw = await fetchCorridorBuildings();
  const atlas = makeStreetAtlas();
  const st = buildStreetBuildings(ctx, raw, atlas, 0);
  const stAtt = new Set(); st.attGroup.traverse(o => { if (o.isMesh) stAtt.add(o); });
  const stMeshes = []; st.group.traverse(o => { if (o.isMesh && !stAtt.has(o)) stMeshes.push(o); });
  const byRec = new Map();
  G.surfacesFromRecords(geom, st.records, stMeshes, { role: 'facade', skipMesh: m => stAtt.has(m), onSurface: (rec, ri, i, S) => { let m = byRec.get(rec); if (!m) byRec.set(rec, m = new Map()); m.set(`${ri}:${i}`, S); } });
  const nStreetAtt = registerStreetAttachments(geom, st.attGroup, st.attItems, byRec);
  assert.ok(nStreetAtt > 0, 'street supported attachments registered: ' + nStreetAtt);
  const S0 = edgeSurfaces.get(0), rec = store.get(S0.id);
  const bytesBefore = { ext: meshes.map(bytesOf), att: [...attSet].map(bytesOf) };
  const win = [...geom.attachments.values()].find(a => a.surfaceId === S0.id && a.kind === 'window' && a.supports[0].y0 > 6);
  const sup = win.supports[0], uc = (sup.u0 + sup.u1) / 2, yc = (sup.y0 + sup.y1) / 2;
  const tx = S0._tx, tz = S0._tz, ox = S0.a[0], oz = S0.a[1];
  const hit = { id: S0.id, kind: 'wall', t: .5, x: ox + tx * uc, y: yc, z: oz + tz * uc, nx: S0.nx, ny: 0, nz: S0.nz, owner: S0.id };
  // keep a far supported window on the same facade
  const otherWin = [...geom.attachments.values()].find(a => a.surfaceId === S0.id && a.kind === 'window' && Math.abs((a.supports[0].u0 + a.supports[0].u1) / 2 - uc) > 5);
  // negative: failed cut rolls back, no physical-only opening
  geom._testFailTriangulation = true;
  store.commit({ id: 'calz-fail', source: 'test', power: 156000, radius: 1.3, blast: false, time: 1, hit });
  flush(store);
  geom._testFailTriangulation = false;
  assert.equal(store.damage(S0.id).openings.length, 0, 'failed cut publishes no opening');
  assert.equal(store.damage(S0.id).revision, 0, 'failed revision rolled back');
  assert.ok(meshes.every((m, i) => sameBytes(bytesBefore.ext[i], bytesOf(m))), 'failed cut left meshes byte-identical');
  // real cut
  store.commit({ id: 'calz-ok', source: 'test', power: 156000, radius: 1.3, blast: false, time: 2, hit });
  flush(store);
  assert.equal(store.damage(S0.id).openings.length, 1);
  const derived = [...(geom.derived.get(S0.id) || [])];
  assert.ok(derived.length >= 1, 'derived wall pieces generated');
  // derived triangles stay on the facade planes actually drawn (local v near -7.1..-6.8) and around the hit, not a whole new skin
  for (const m of derived) {
    const Ppos = m.geometry.attributes.position;
    assert.ok(Ppos.count > 0);
    for (let i = 0; i < Ppos.count; i++) {
      const z = Ppos.getZ(i);
      assert.ok(z > -7.45 && z < -6.65, 'derived vertex left the facade planes drawn by the model: v=' + z);
    }
    assert.ok(m.material?.type === 'MeshStandardMaterial', 'original model material kept');
  }
  assert.ok(geom.removed.has(win.id), 'window losing its support is removed');
  assert.ok(!geom.removed.has(otherWin.id), 'far supported window kept');
  const frags = geom.fragments.length;
  assert.equal(frags, 1, 'one fragment for the lost window');
  // repeat hit overlapping same missing window: no duplicate fragment
  store.commit({ id: 'calz-ok2', source: 'test', power: 156000, radius: 1.3, blast: false, time: 3, hit });
  flush(store);
  assert.equal(geom.fragments.length, frags, 'fragments generated once across repeated hits');
  // interior, lift and stairs untouched
  let k = 0; api.int.traverse(o => { if (o.isMesh) { assert.ok(sameBytes(intBefore[k++], bytesOf(o)), 'interior mesh changed'); } });
  k = 0; api.lift.traverse(o => { if (o.isMesh) { assert.ok(sameBytes(liftBefore[k++], bytesOf(o)), 'lift mesh changed'); } });
  // restore exact
  store.restore([S0.id]); flush(store);
  assert.ok(meshes.every((m, i) => sameBytes(bytesBefore.ext[i], bytesOf(m))), 'exterior restored byte-identical');
  assert.ok([...attSet].every((m, i) => sameBytes(bytesBefore.att[i], bytesOf(m))), 'attachments restored byte-identical');
  assert.equal(geom.removed.size, 0, 'removed attachments cleared on restore');
  // real street balcony: losing its wall support emits one whole fragment, repeated hits add none
  const stAttObj = [...geom.attachments.values()].find(a => a.id.startsWith('calzolari-street:'));
  assert.ok(stAttObj, 'street balcony attachment exists');
  const stS = store.get(stAttObj.surfaceId), ssup = stAttObj.supports[0];
  const su = (ssup.u0 + ssup.u1) / 2, sy = (ssup.y0 + ssup.y1) / 2;
  const stHit = { id: stS.id, kind: 'wall', t: .5, x: stS.a[0] + stS._tx * su, y: sy, z: stS.a[1] + stS._tz * su, nx: stS.nx, ny: 0, nz: stS.nz, owner: stS.id };
  const stMeshBefore = stMeshes.map(bytesOf);
  const f0 = geom.fragments.length;
  store.commit({ id: 'st-1', source: 'test', power: 156000, radius: 1.5, blast: false, time: 4, hit: stHit }); flush(store);
  assert.ok(geom.removed.has(stAttObj.id), 'street balcony losing support removed');
  assert.equal(geom.fragments.length - f0, 1, 'street balcony fragment emitted once');
  store.commit({ id: 'st-2', source: 'test', power: 156000, radius: 1.5, blast: false, time: 5, hit: stHit }); flush(store);
  assert.equal(geom.fragments.length - f0, 1, 'no duplicate street balcony fragment');
  store.restore([stS.id]); flush(store);
  assert.ok(stMeshes.every((m, i) => sameBytes(stMeshBefore[i], bytesOf(m))), 'street meshes restored byte-identical');
  return `34 attachments=${nAtt}, street=${nStreetAtt}, frags=${frags + 1}`;
});

await check('V4 real Quadrilatero fronts: all split hosts covered, shop and wall above stay damageable, restore exact', async () => {
  const scene = new THREE.Scene(), ctx = ctxLite(scene);
  const store = damageStore(ctx), geo = G.createGeometry(ctx, store); store.geometry = geo; ctx.breachGeometry = geo;
  const list = assign(faces());
  const facadeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const atlas = { regions: new Proxy({}, { get: () => [0, 0, 10, 10] }), size: 1024, texture: null };
  // use one real face long enough for two split hosts
  const f = list.find(q => q.L > 8 && q.shops.length > 0) || list[0];
  // host wall split in two adjacent OSM-like records (same real wall line)
  const mid = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
  const mkHost = (a, b) => {
    const B = new MeshBuilder(); B.center([[a[0], a[1]], [b[0], b[1]]]); B.wall(a, b, -1.6, f.h, new THREE.Color('#cb8468'), 0, .3, f.h);
    const m = new THREE.Mesh(B.geometry(), facadeMat); scene.add(m); m.updateMatrixWorld(true);
    G.surfacesFromRecords(geo, [{ a, b, nx: f.n[0], nz: f.n[1], y0: -1.6, y1: f.h }], [m], { role: 'facade' });
    return m;
  };
  const mLeft = mkHost(f.a, mid), mRight = mkHost(mid, f.b);
  const hosts = [...store.surfaces.values()];
  assert.equal(hosts.length, 2, 'two split host records');
  // real overlay meshes built with the real Quadrilatero builder (wall panel + shopfront card + sign)
  const b = builder(atlas); const grp = new THREE.Group(); scene.add(grp);
  b.at(f.F.x, f.F.z, f.F.yaw, () => {
    b.box(f.L, 5.0, .03, 0, 2.5, .025, '#c96f4a', 0, 0, 0, 'wall');
    const s = f.shops[0], x = f.s * (s.m - f.L / 2);
    b.card('goods', s.w, 2.3, x, 1.55, .053); b.box(s.w + .1, 2.9, .08, x, 1.42, .03, '#2a2b2e');
    b.card('sign', 1.5, .4, f.s * (f.L * .1), 3.6, .1);
  });
  b.finish(grp, 0, null);
  const meshes = []; grp.traverse(o => { if (o.isMesh) { meshes.push(o); o.updateMatrixWorld(true); } });
  const overBefore = meshes.map(bytesOf);
  const t0 = performance.now();
  const attached = G.attachFacadeFaces(geo, [{ a: f.a, b: f.b, nx: f.n[0], nz: f.n[1], y0: -1.6, y1: f.h }], meshes, { role: 'facade', faceRole: 'overlay' });
  const attachMs = performance.now() - t0;
  assert.equal(attached.length, 2, 'both overlapping host segments matched');
  for (const S of hosts) {
    const r = store.get(S.id);
    assert.ok(r.faces.some(face => meshes.includes(face.mesh) && face.role === 'overlay'), 'overlay faces attached to host ' + S.id);
  }
  // cut above the shop (y=8) on the left host and at shop level (y=1.6) on the right host
  const dEnd = (S, p) => Math.min(Math.hypot(S.a[0] - p[0], S.a[1] - p[1]), Math.hypot(S.b[0] - p[0], S.b[1] - p[1]));
  const Sleft = hosts.find(S => dEnd(S, f.a) < dEnd(S, f.b)) || hosts[0];
  const Sright = hosts.find(S => S !== Sleft);
  assert.ok(Sleft && Sright, 'left/right hosts identified');
  const hitAt = (S, y, w) => ({ id: S.id, kind: 'wall', t: .5, x: (S.a[0] + S.b[0]) / 2, y, z: (S.a[1] + S.b[1]) / 2, nx: S.nx, ny: 0, nz: S.nz, owner: S.id });
  const s0 = f.shops[0], shopWorld = f.F.at(f.s * (s0.m - f.L / 2), .05);
  const shopHost = (shopWorld[0] - Sleft.a[0]) * Sleft._tx + (shopWorld[1] - Sleft.a[1]) * Sleft._tz >= 0 && (shopWorld[0] - Sleft.a[0]) * Sleft._tx + (shopWorld[1] - Sleft.a[1]) * Sleft._tz <= Sleft._len ? Sleft : Sright;
  const otherHost = shopHost === Sleft ? Sright : Sleft;
  const shopHit = { id: shopHost.id, kind: 'wall', t: .5, x: shopWorld[0], y: 1.6, z: shopWorld[1], nx: shopHost.nx, ny: 0, nz: shopHost.nz, owner: shopHost.id };
  store.commit({ id: 'q-up', source: 'test', power: 156000, radius: 1.2, blast: false, time: 1, hit: hitAt(otherHost, Math.min(8, f.h - .5), 156000) });
  store.commit({ id: 'q-shop', source: 'test', power: 156000, radius: 1.4, blast: false, time: 2, hit: shopHit });
  flush(store);
  for (const S of [Sleft, Sright]) {
    assert.ok(store.damage(S.id).openings.filter(o => o.kind !== 'crumb').length === 1, 'opening recorded on ' + S.id);      // (what fell with it is not another blow)
    assert.ok((geo.derived.get(S.id)?.size || 0) >= 1, 'host wall/overlay really cut on ' + S.id);
  }
  // the wall behind the shopfront (host face) has remnants with the original facade material and hole at shop
  const dShop = [...geo.derived.get(shopHost.id)];
  assert.ok(dShop.some(m => m.material === facadeMat), 'original wall behind shopfront is cut and kept');
  assert.ok(meshes.some((m, i) => !sameBytes(overBefore[i], bytesOf(m))), 'shopfront overlay mesh triangles collapsed');
  // restore both byte-identical
  store.restore([Sleft.id, Sright.id]); flush(store);
  assert.ok(meshes.every((m, i) => sameBytes(overBefore[i], bytesOf(m))), 'overlay restored byte-identical');
  assert.ok(geo.derived.size === 0, 'derived released');
  // negative: no host on an edge far away -> nothing attached
  assert.equal(G.attachFacadeFaces(geo, [{ a: [900, -900], b: [910, -900], nx: 0, nz: 1 }], meshes).length, 0, 'unmatched edge attaches nothing');
  return `edge ${f.id}, hosts=2, attach ${attachMs.toFixed(1)} ms`;
});

await check('V5 Quadrilatero registration peak: local face index on 81 real faces and 200 meshes; shared wall/offset fronts', async () => {
  const scene = new THREE.Scene(), ctx = ctxLite(scene);
  const store = damageStore(ctx), geo = G.createGeometry(ctx, store); store.geometry = geo; ctx.breachGeometry = geo;
  const list = assign(faces());
  const facadeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const atlas = { regions: new Proxy({}, { get: () => [0, 0, 10, 10] }), size: 1024, texture: null };
  const meshes = [];
  for (const f of list) {
    const B = new MeshBuilder(); B.center([[f.a[0], f.a[1]], [f.b[0], f.b[1]]]); B.wall(f.a, f.b, -1.6, f.h, new THREE.Color('#cf8160'), 0, .3, f.h);
    const m = new THREE.Mesh(B.geometry(), facadeMat); scene.add(m); m.updateMatrixWorld(true);
    G.surfacesFromRecords(geo, [{ a: f.a, b: f.b, nx: f.n[0], nz: f.n[1], y0: -1.6, y1: f.h }], [m], { role: 'facade' });
    const b = builder(atlas), grp = new THREE.Group(); scene.add(grp);
    b.at(f.F.x, f.F.z, f.F.yaw, () => {
      b.box(f.L, 5, .03, 0, 2.5, .025, '#c96f4a', 0, 0, 0, 'wall');
      for (const s of f.shops) b.card('goods', s.w, 2.3, f.s * (s.m - f.L / 2), 1.55, .053);
      for (let u = 1; u < f.L - 1; u += 3) b.card('sign', 1.4, .4, f.s * (u - f.L / 2), 3.3, .1);
    });
    b.finish(grp, 0, null); grp.traverse(o => { if (o.isMesh) { meshes.push(o); o.updateMatrixWorld(true); } });
  }
  assert.ok(store.surfaces.size >= 70, 'host facades registered: ' + store.surfaces.size);
  const edges = list.map(f => ({ a: f.a, b: f.b, nx: f.n[0], nz: f.n[1], y0: -1.6, y1: f.h }));
  const t0 = performance.now();
  const matched = G.attachFacadeFaces(geo, edges, meshes, { role: 'facade', faceRole: 'overlay' });
  const ms = performance.now() - t0;
  assert.ok(matched.length >= 70, 'real faces matched: ' + matched.length);
  assert.ok(ms < 2000, 'Quadrilatero registration stayed bounded: ' + ms.toFixed(1) + ' ms');
  const withOverlay = [...store.surfaces.values()].filter(S => S.faces.some(f => meshes.includes(f.mesh) && f.role === 'overlay'));
  const matchedIds = new Set(matched.map(S => S.id));
  assert.ok(withOverlay.length >= matchedIds.size, 'overlay faces attached to every matched host: ' + withOverlay.length + '/' + matchedIds.size);
  assert.ok([...matchedIds].every(id => withOverlay.some(S => S.id === id)), 'every matched host has overlay faces');
  let covered = 0;
  for (const f of list) {
    const S = [...store.surfaces.values()].find(S => Math.min(Math.hypot(S.a[0] - f.a[0], S.a[1] - f.a[1]) + Math.hypot(S.b[0] - f.b[0], S.b[1] - f.b[1]), Math.hypot(S.a[0] - f.b[0], S.a[1] - f.b[1]) + Math.hypot(S.b[0] - f.a[0], S.b[1] - f.a[1])) < .3);
    if (S && S.faces.some(face => meshes.includes(face.mesh) && face.role === 'overlay')) covered++;
  }
  assert.equal(covered, list.length, 'all real front edges covered: ' + covered);
  return `${matched.length}/${list.length} edges in ${ms.toFixed(1)} ms (${meshes.length} meshes)`;
});

await check('V6 Quadrilatero late split, late mesh load, shared wall and offset front coverage', async () => {
  const scene = new THREE.Scene(), ctx = ctxLite(scene);
  const store = damageStore(ctx), geo = G.createGeometry(ctx, store); store.geometry = geo; ctx.breachGeometry = geo;
  const facadeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const atlas = { regions: new Proxy({}, { get: () => [0, 0, 10, 10] }), size: 1024, texture: null };
  const mkWall = (a, b, y0, y1, mat) => { const B = new MeshBuilder(); B.wall(a, b, y0, y1, new THREE.Color('#cb8468'), 0, .3, y1); const m = new THREE.Mesh(B.geometry(), mat); scene.add(m); m.updateMatrixWorld(true); return m; };
  // 1. shared party wall between two owners (opposite sides), overlay attached before split finishes/after LOD
  const a = [0, 0], b = [10, 0];
  const mA = mkWall(a, b, 0, 8, facadeMat);
  const recA = { p: [[[0, 0], [10, 0], [10, 5], [0, 5]]], h: 8, k: 'house', st: 0, w: ['0000'] };
  G.surfacesFromRecords(geo, [recA], [mA], { role: 'facade' });
  const host = [...store.surfaces.values()][0];
  const be = builder(atlas), grp = new THREE.Group(); scene.add(grp);
  be.at(5, 0, 0, () => { be.box(10, 4, .03, 0, 2, .025, '#c96f4a', 0, 0, 0, 'wall'); be.card('goods', 2.2, 2.3, 0, 1.5, .053); });
  be.finish(grp, 0, null); const over = []; grp.traverse(o => { if (o.isMesh) { over.push(o); o.updateMatrixWorld(true); } });
  const overBefore = over.map(bytesOf);
  G.attachFacadeFaces(geo, [{ a, b, nx: 0, nz: 1, y0: 0, y1: 8 }], over, { role: 'facade', faceRole: 'overlay' });
  // late second owner on the opposite side of the same wall: store splits the shared party wall
  const mB = mkWall([10, 0], [0, 0], 0, 8, facadeMat);
  const recB = { p: [[[10, 0], [0, 0], [0, -5], [10, -5]]], h: 8, k: 'house', st: 0, w: ['0000'] };
  G.surfacesFromRecords(geo, [recB], [mB], { role: 'facade' });
  const shared = [...store.surfaces.values()].find(S => S.owners.length === 2 && S.faces.some(f => f.mesh === mA) && S.faces.some(f => f.mesh === mB));
  assert.ok(shared, 'shared party wall record exists after split');
  assert.ok(shared.faces.some(f => over.includes(f.mesh)) && shared.faces.some(f => f.mesh === mA) && shared.faces.some(f => f.mesh === mB), 'shared wall keeps A/B wall faces and overlay faces');
  const hit = { id: shared.id, kind: 'wall', t: .5, x: 5, y: 1.5, z: 0, nx: 0, ny: 0, nz: 1, owner: shared.id };
  store.commit({ id: 'shared-1', source: 'test', power: 156000, radius: 1.2, blast: false, time: 1, hit }); flush(store);
  assert.ok(liveTris(mA) < 2 && liveTris(mB) < 2, 'same opening cuts both representations of the shared masonry');
  assert.ok(over.some((m, i) => !sameBytes(overBefore[i], bytesOf(m))), 'overlay cut on shared wall');
  store.restore([shared.id]); flush(store);
  assert.ok(sameBytes(overBefore[0], bytesOf(over[0])) && sameBytes(bytesOf(mA), bytesOf(mA)), 'shared wall restored');
  // 2. late host mesh registration after damage is published: new face receives the same opening
  const c = [20, 0], d = [28, 0];
  const mLate = mkWall(c, d, 0, 8, facadeMat);
  const lateRec = G.surfacesFromRecords(geo, [{ a: c, b: d, nx: 0, nz: 1, y0: 0, y1: 8, owner: 'L' }], [mLate], { role: 'facade' })[0];
  const be2 = builder(atlas), grp2 = new THREE.Group(); scene.add(grp2);
  be2.at(24, 0, 0, () => be2.box(8, 4, .03, 0, 2, .025, '#c96f4a', 0, 0, 0, 'wall'));
  be2.finish(grp2, 0, null); const over2 = []; grp2.traverse(o => { if (o.isMesh) { over2.push(o); o.updateMatrixWorld(true); } });
  G.attachFacadeFaces(geo, [{ a: c, b: d, nx: 0, nz: 1, y0: 0, y1: 8 }], over2, { role: 'facade', faceRole: 'overlay' });
  store.commit({ id: 'late-1', source: 'test', power: 156000, radius: 1.2, blast: false, time: 2, hit: { id: lateRec.id, kind: 'wall', t: .5, x: 24, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: lateRec.id } }); flush(store);
  // a later loaded mesh of the same wall (fine LOD / streamed cell) joins the damaged surface
  const mLater = mkWall(c, d, 0, 8, facadeMat);
  const beforeLater = bytesOf(mLater);
  G.surfacesFromRecords(geo, [{ a: c, b: d, nx: 0, nz: 1, y0: 0, y1: 8, owner: 'L' }], [mLater], { role: 'facade' });
  flush(store);
  assert.ok(liveTris(mLater) < 2, 'late loaded wall mesh receives the published opening');
  store.restore([lateRec.id]); flush(store);
  assert.ok(sameBytes(beforeLater, bytesOf(mLater)), 'late loaded mesh restored byte-identical');
  // 3. distinct physical layers (offset fronts) remain separately hittable
  const e = [40, 0], f2 = [48, 0];
  const mFront = mkWall(e, f2, 0, 8, facadeMat);
  const mBack = mkWall(e, f2, 0, 8, facadeMat); mBack.position.z = .3; mBack.updateMatrixWorld(true);
  const frontS = G.surfacesFromRecords(geo, [{ a: e, b: f2, nx: 0, nz: 1, y0: 0, y1: 8, owner: 'F', role: 'facade' }], [mFront], { role: 'facade' })[0];
  const backS = G.surfacesFromRecords(geo, [{ a: e, b: f2, nx: 0, nz: 1, y0: 0, y1: 8, owner: 'K', role: 'inner' }], [mBack], { role: 'inner' })[0];
  assert.ok(frontS && backS && frontS.id !== backS.id, 'two physical layers are two surfaces');
  const be3 = builder(atlas), grp3 = new THREE.Group(); scene.add(grp3);
  be3.at(44, 0, 0, () => be3.box(8, 4, .03, 0, 2, .025, '#c96f4a', 0, 0, 0, 'wall'));
  be3.finish(grp3, 0, null); const over3 = []; grp3.traverse(o => { if (o.isMesh) { over3.push(o); o.updateMatrixWorld(true); } });
  const matched3 = G.attachFacadeFaces(geo, [{ a: e, b: f2, nx: 0, nz: 1, y0: 0, y1: 8 }], over3, { role: 'facade', faceRole: 'overlay' });
  assert.ok(matched3.some(S => S.id === frontS.id) && matched3.some(S => S.id === backS.id), 'both offset fronts matched');
  const backBefore = bytesOf(mBack);
  store.commit({ id: 'front-1', source: 'test', power: 156000, radius: 1.2, blast: false, time: 3, hit: { id: frontS.id, kind: 'wall', t: .5, x: 44, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: frontS.id } }); flush(store);
  assert.ok(liveTris(mFront) < 2, 'front layer cut');
  assert.ok(sameBytes(backBefore, bytesOf(mBack)), 'next physical layer untouched and still hittable');
  store.commit({ id: 'back-1', source: 'test', power: 156000, radius: 1.2, blast: false, time: 4, hit: { id: backS.id, kind: 'wall', t: .5, x: 44, y: 2, z: .3, nx: 0, ny: 0, nz: 1, owner: backS.id } }); flush(store);
  assert.ok(liveTris(mBack) < 2, 'second physical layer cut on its own hit');
  store.restore([frontS.id, backS.id]); flush(store);
  return 'shared split + late mesh + offset layers ok';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
