// V3 driving regressions: real Driving collision response -> crash event -> unified store -> damage/opening,
// progressive 15/35/55/75 km/h car hits on ordinary masonry, deep damage widening on the next blow, passable
// frontal breach, exactly one normal component and effective mass, continuous-contact noise vs separate impacts,
// glancing hits, local elevation, different masses, portico facade with untouched columns, and rim surface damage.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
function stubDOM() {
  const noop = () => {};
  const ctx2d = new Proxy({ measureText: () => ({ width: 8 }) }, { get(t, p) { return p in t ? t[p] : noop; }, set(t, p, v) { t[p] = v; return true; } });
  const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, addEventListener: noop });
  globalThis.document = { documentElement: { dataset: { mode: 'debug' } }, head: { append: noop }, createElement: canvas, querySelector: () => null, addEventListener: noop, body: { appendChild: noop } };
  globalThis.window = globalThis;
  globalThis.addEventListener ||= noop;
}
stubDOM();

const THREE = await import('three');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { damageStore, crashEnergy } = await import('../lib/breach-store.js');
const { buildingId, pointInRings } = await import('../lib/breach-spaces.js');
const { traceDamage } = await import('../lib/breach-hit.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { add: addColonne } = await import('../layers/colonne.js');
const { Driving } = await import('../lib/driving.js');
const R = await import('../lib/breach-rim.js');

const results = [];
const check = async (name, fn) => {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 5).join(' | ')); }
};
function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); }, emit(t, d) { const l = map.get(t); if (l) for (const fn of l) fn(d); } }; }
const house = (extra = {}) => ({ k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [5, 0], [5, 8], [0, 8]]], ...extra });

async function makeWorld(buildings, opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(...(opts.at || [0, 1.7, 20]));
  const geo = new Geo(); floors(geo); geo.height = opts.height || (() => 0); geo.add(buildings, [], []);
  const uniforms = { uNight: { value: 0 }, uHour: { value: 12 } };
  const ctx = { scene, camera, geo, uniforms, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: [] },
    fx: { puffs: [], smoke(...a) { this.puffs.push(a); }, explode() {} }, audio: { play: () => {} },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(...(opts.focus || [0, 0, 0])), physics: null, reflect: null };
  const updateBuildings = await addBuildings(ctx);
  const store = damageStore(ctx);
  const tile = { b: buildings.slice(), s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group); ctx.tileGroup = group;
  if (opts.fine) { const cells = ctx.porticoCells || []; for (let i = 0; i < 120; i++) { updateBuildings(i ? .3 : 1); if ([...cells].some(c => c.state === 2 && c.mesh)) break; } }
  ctx.tick = await addBreach(ctx); ctx.tick ||= () => {};
  if (opts.colonne) { ctx.colonneTick = await addColonne(ctx); ctx.colonneTick ||= () => {}; }
  return { ctx, store, scene, camera, geo, tick: ctx.tick, buildings, geometry: ctx.breachGeometry };
}
function flush(w, max = 5000) { let n = 0; while ((w.store.pending() > 0 || n < 4) && n++ < max) { w.tick(.016); w.store.update(); if (w.store.pending() === 0 && n >= 4) break; } }
function southWall(w, b) { return [...w.geo.walls.near(2.2, 0, 1.5)].find(q => q.building === b && !q.off && !q.mine && Math.abs(q.a[1]) < .02 && Math.abs(q.b[1]) < .02 && Math.abs(q.a[0]) < .02); }
function southSurface(w, b) { return [...w.store.surfaces.values()].find(s => s.a && s.b && s.owners?.includes(buildingId(b)) && Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0]) < .02); }
function polyArea(poly) { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; return Math.abs(a) / 2; }
function polyStats(S, d) {
  const ops = (d.openings || []).filter(o => o.through !== false && !o.door);
  let area = 0, w = 0, h = 0, top = 0, cx = 0, cy = 0;
  for (const op of ops) {
    area += polyArea(op.polygon);
    const us = op.polygon.map(p => p[0]), ys = op.polygon.map(p => p[1]);
    w = Math.max(w, Math.max(...us) - Math.min(...us)); h = Math.max(h, Math.max(...ys) - Math.min(...ys));
    top = Math.max(top, ...ys); cx = (Math.min(...us) + Math.max(...us)) / 2; cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  }
  return { ops, area, w, h, top, cx, cy };
}
function makeDriver(w, wall, opts = {}) {
  const drv = Object.create(Driving.prototype);
  drv.ctx = w.ctx; drv.walls = [wall]; drv.posts = opts.posts || []; drv.mov = []; drv.touching = false; drv.scrape = 0;
  drv.episodes = new WeakMap(); drv.colStep = 0;
  drv.traffic = { wake: o => o, knock() {}, drop() {}, reg() {} };
  return drv;
}
function makeCar(speed, opts = {}) {
  const mass = opts.mass ?? 1400, x = opts.x ?? 2.4, z = opts.z ?? -2.16, yaw = opts.yaw ?? Math.PI;
  const vx = opts.vx ?? -Math.sin(yaw) * speed, vz = opts.vz ?? -Math.cos(yaw) * speed;
  return { x, z, yaw, vx, vz, r: 0, u: speed, hw: opts.hw ?? .91, hl: opts.hl ?? 2.15, y: opts.yLocal ?? 0,
    t: { mass, belt: opts.belt ?? .95, two: false, hw: opts.hw ?? .91, hl: opts.hl ?? 2.15 },
    panels: new Float32Array(4), dents: new Float32Array(4), dmg: 0, mode: 2,
    m: { x, z, yaw, vx: 0, vz: 0, hl: opts.hl ?? 2.15, hw: opts.hw ?? .91, kind: 'car' } };
}
// Real driving collision loop: records the raw crash event, then keeps rolling away so a later hit is a new contact.
function hitOnce(w, drv, wall, kmh, opts = {}) {
  const speed = kmh / 3.6;
  let car = makeCar(speed, opts);
  if (opts.car) { const fresh = car; car = opts.car; Object.assign(car, fresh, { m: fresh.m, panels: new Float32Array(4), dents: new Float32Array(4), dmg: 0 }); }
  const events = [];
  const old = w.ctx.bus.emit;
  w.ctx.bus.emit = (t, d) => { if (t === 'crash') events.push(d); old(t, d); };
  // start with the bumper clear of the wall and advance at 120 Hz until the real collision fires
  const startClear = opts.clear ?? 1.2;
  const nx = opts.nx ?? 0, nz = opts.nz ?? -1;
  // travel direction is opposite the wall normal toward the wall; place car clear along +normal
  const dx = car.vx / speed, dz = car.vz / speed;
  // initial car centre so the front bumper sits startClear metres before contact is not needed for the default south wall
  if (opts.place) { car.x = opts.place[0]; car.z = opts.place[1]; car.m.x = car.x; car.m.z = car.z; }
  let steps = 0;
  for (; steps < 160 && !events.length; steps++) {
    car.x += car.vx / 120; car.z += car.vz / 120;
    Driving.prototype.collide.call(drv, car, 1 / 120);
  }
  for (let k = 0; k < 14; k++) { car.x += car.vx / 120; car.z += car.vz / 120; Driving.prototype.collide.call(drv, car, 1 / 120); }
  w.ctx.bus.emit = old;
  return { car, events, steps };
}
function stats(w, S) {
  const d = w.store.damage(S.id), g = d.grid;
  let half = 0, gone = 0, maxDmg = 0;
  for (let k = 0; k < g.gone.length; k++) { if (g.dmg[k] > maxDmg) maxDmg = g.dmg[k]; if (g.gone[k] === 1) half++; if (g.gone[k] === 2) gone++; }
  return { d, total: d.total, maxDmg, half, gone, ...polyStats(S, d) };
}
function passNow(w, S, y) {
  const d = w.store.damage(S.id), ps = polyStats(S, d);
  // start from just outside the facade toward the building: compute a point on the wall near the opening centre
  const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
  const px = S.a[0] + tx * ps.cx, pz = S.a[1] + tz * ps.cx, nx = S.nx, nz = S.nz;
  const out = {};
  const hit = traceDamage(w.ctx, px - nx * 1.2, y, pz - nz * 1.2, px + nx * 1.2, y, pz + nz * 1.2, out);
  const moved = w.geo.move(px - nx * 1.4, pz - nz * 1.4, nx * 2.8, nz * 2.8, .32, y);
  return { traceOpen: !hit, moved: Math.hypot(moved[0] - (px + nx * 1.4), moved[1] - (pz + nz * 1.4)) < .45 };
}
function crashedAt(w, drv, wall, kmh, opts) {
  const r = hitOnce(w, drv, wall, kmh, opts);
  assert.equal(r.events.length, 1, `one crash event for ${kmh} km/h`);
  flush(w);
  return r;
}

const speedData = {};

await check('D1 15 km/h: light mark only, no opening/HALF, visible partial surface damage, collision intact', async () => {
  const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
  const { events } = crashedAt(w, makeDriver(w, wall), wall, 15);
  const ev = events[0], st = stats(w, S);
  assert.equal(ev.kinetic, true, 'driving crash is kinetic');
  assert.equal(ev.source, 'crash', 'source is crash');
  assert.equal(ev.mass, 1400, 'effective vehicle mass');
  assert.ok(Math.abs(ev.speed - 15 / 3.6) < .02, `normal speed in m/s (${ev.speed})`);
  assert.ok(Math.abs(ev.dir.x) < 1e-6 && ev.dir.z > 0, 'incoming direction is the pre-response velocity');
  assert.equal(st.d.hits, 1); assert.equal(st.ops.length, 0, 'no through opening'); assert.equal(st.half, 0, 'no HALF cells');
  assert.ok(st.maxDmg > .08 && st.maxDmg < .35, `light damage field (${st.maxDmg.toFixed(2)})`);
  assert.ok(Math.abs(st.d.total - crashEnergy(1400, 15 / 3.6)) < 1, 'store received kinetic energy in structural units');
  // low-energy partial visual damage from the real damage grid (no opening, no collision change)
  const surf = { id: S.id, ox: 0, oz: 0, tx: 1, tz: 0, L: 5, nx: 0, nz: -1, y0: 0, y1: 9.9, thickness: .42 };
  const vol = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };
  const rim = R.buildSurfaceDamage(surf, st.d, false, vol);
  assert.ok(rim && rim.triangles > 20, 'light mark geometry exists');
  assert.ok(rim.stats.patchTris > 0 && rim.stats.crackTris > 0 && rim.stats.abrasionTris > 0, 'torn plaster, cracks and car abrasion');
  assert.equal(rim.stats.scorchTris, 0, 'no soot without blast');
  assert.deepEqual(R.buildSurfaceDamage(surf, st.d, false, vol).positions, rim.positions, 'deterministic partial damage');
  const ps = passNow(w, S, .4);
  assert.equal(ps.traceOpen, false, 'intact masonry still blocks a ray');
  speedData[15] = { maxDmg: +st.maxDmg.toFixed(2), total: Math.round(st.total), tris: rim.triangles };
  return `maxDmg=${st.maxDmg.toFixed(2)}, total=${Math.round(st.total)}, partial=${rim.triangles} tris`;
});

await check('D2 35 km/h: cracks and plaster without a hole, more surface damage than 15 km/h, collision untouched', async () => {
  const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
  crashedAt(w, makeDriver(w, wall), wall, 35);
  const st = stats(w, S);
  assert.equal(st.ops.length, 0, 'no through opening at 35 km/h'); assert.equal(st.half, 0, 'no structural HALF cells yet');
  assert.ok(st.maxDmg > .45 && st.maxDmg < .85, `significant surface field (${st.maxDmg.toFixed(2)})`);
  assert.ok(st.maxDmg > speedData[15].maxDmg * 2, 'damage grows faster than linear speed');
  const surf = { id: S.id, ox: 0, oz: 0, tx: 1, tz: 0, L: 5, nx: 0, nz: -1, y0: 0, y1: 9.9, thickness: .42 };
  const vol = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };
  const rim = R.buildSurfaceDamage(surf, st.d, false, vol);
  assert.ok(rim && rim.triangles > 80, 'richer partial surface damage');
  assert.ok(rim.stats.brickTris > 0, 'partially exposed bricks/mortar');
  assert.ok(rim.stats.crackTris > 40 && rim.stats.patchTris > 20 && rim.stats.abrasionTris > 0, 'cracks, torn plaster and abrasion');
  assert.ok(rim.triangles > speedData[15].tris, 'more surface geometry than 15 km/h');
  assert.equal(passNow(w, S, .4).traceOpen, false, 'collision wall unchanged by surface cracks');
  speedData[35] = { maxDmg: +st.maxDmg.toFixed(2), total: Math.round(st.total), tris: rim.triangles };
  return `maxDmg=${st.maxDmg.toFixed(2)}, partial=${rim.triangles} tris, bricks=${rim.stats.brickTris}`;
});

await check('D3 55 km/h: deep damage with small opening; a second separate blow widens it into a passable breach', async () => {
  const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
  const drv = makeDriver(w, wall);
  const first = crashedAt(w, drv, wall, 55);
  const s1 = stats(w, S);
  assert.equal(s1.ops.length, 1, 'deep frontal 55 km/h hit opens a local opening');
  assert.ok(s1.maxDmg > 1 && s1.maxDmg < 1.35, `deep but not saturated (${s1.maxDmg.toFixed(2)})`);
  assert.ok(s1.area < .45 && s1.w < .9, `first opening stays small (${s1.w.toFixed(2)} x ${s1.h.toFixed(2)}, area ${s1.area.toFixed(2)})`);
  assert.equal(passNow(w, S, .4).moved, false, 'not yet passable for the player after one 55 km/h blow');
  // surface rim around the real hole includes field details, not just the plain contour
  const surf = { id: S.id, ox: 0, oz: 0, tx: 1, tz: 0, L: 5, nx: 0, nz: -1, y0: 0, y1: 9.9, thickness: .42 };
  const vol = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };
  const rim1 = R.buildRim(surf, s1.d.openings, false, vol, { damage: s1.d });
  assert.ok(rim1 && rim1.stats.revealTris > 0 && rim1.stats.damageTris > 20, 'field damage around the hole');
  assert.ok(rim1.stats.abrasionTris > 0 && rim1.stats.patchTris > 0 && rim1.stats.crackTris > 0, 'abrasion, torn plaster and cracks');
  w.tick(.2); // still inside the old 0.45 s peak window: a separate contact episode must apply full energy
  flush(w);
  crashedAt(w, drv, wall, 55, { car: first.car });
  const s2 = stats(w, S);
  assert.equal(s2.d.hits, 2, 'second separate impact counted');
  assert.ok(Math.abs(s2.d.total - 2 * s1.d.total) < 5, 'second separate episode deposits full energy inside the peak window');
  assert.ok(s2.area > s1.area * 1.5 && s2.w > s1.w + .25, `second blow widens the opening (${s1.w.toFixed(2)} -> ${s2.w.toFixed(2)} m)`);
  assert.equal(passNow(w, S, .4).moved, true, 'widened breach is passable');
  const rim2 = R.buildRim(surf, s2.d.openings, false, vol, { damage: s2.d });
  assert.ok(rim2.triangles > rim1.triangles, 'wider opening carries more rim surface damage');
  speedData[55] = { maxDmg: +s1.maxDmg.toFixed(2), firstArea: +s1.area.toFixed(2), secondArea: +s2.area.toFixed(2), w1: +s1.w.toFixed(2), w2: +s2.w.toFixed(2) };
  return `first ${s1.w.toFixed(2)}x${s1.h.toFixed(2)} (${s1.area.toFixed(2)} m²) -> second ${s2.w.toFixed(2)}x${s2.h.toFixed(2)} (${s2.area.toFixed(2)} m²)`;
});

await check('D4 75 km/h: strong frontal hit opens a passable breach on the first blow; direction, thickness and rim details', async () => {
  const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
  const { events } = crashedAt(w, makeDriver(w, wall), wall, 75);
  const st = stats(w, S), ev = events[0];
  assert.equal(ev.kinetic, true); assert.ok(Math.abs(ev.speed - 75 / 3.6) < .03, 'normal speed in m/s');
  assert.ok(Math.abs(ev.dir.z - 75 / 3.6) < .05 && Math.abs(ev.dir.x) < 1e-6, 'pre-response direction carried through');
  assert.equal(st.ops.length, 1, 'single through opening');
  assert.ok(st.w > 1.0 && st.h > .9, `large breach (${st.w.toFixed(2)} x ${st.h.toFixed(2)} m)`);
  assert.ok(st.area > speedData[55].secondArea * .9, 'stronger than a single 55 km/h hit');
  assert.equal(passNow(w, S, .4).moved, true, 'player body passes at standing body height');
  // what is drawn is what stops (test/breach-ghost.mjs): the ragged arch narrows to half a metre at 1 m, so the body is tried just under it; the walker is tried at .4 above
  assert.equal(passNow(w, S, .9).moved, true, 'opening is also clear at .9 m');
  const op = st.ops[0];
  assert.equal(passNow(w, S, st.cy).traceOpen, true, 'ray through the hole centre is clear');
  const surf = { id: S.id, ox: 0, oz: 0, tx: 1, tz: 0, L: 5, nx: 0, nz: -1, y0: 0, y1: 9.9, thickness: .42 };
  const vol = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };
  const rim = R.buildRim(surf, st.d.openings, false, vol, { damage: st.d });
  assert.ok(rim && rim.stats.revealTris > 100, 'full wall thickness reveal preserved');
  assert.ok(rim.stats.damageTris > 20 && rim.stats.abrasionTris > 0 && rim.stats.patchTris > 0, 'irregular surface damage and car abrasion around the hole');
  assert.equal(rim.stats.scorchTris, 0, 'no explosion soot from a car hit');
  const again = R.buildRim(surf, st.d.openings, false, vol, { damage: st.d });
  assert.deepEqual(again.positions, rim.positions, 'deterministic rim');
  speedData[75] = { maxDmg: +st.maxDmg.toFixed(2), area: +st.area.toFixed(2), w: +st.w.toFixed(2), h: +st.h.toFixed(2) };
  return `${st.w.toFixed(2)} x ${st.h.toFixed(2)} m, area ${st.area.toFixed(2)} m², rim ${rim.triangles} tris`;
});

await check('D5 continuous contact noise is rejected; two separate impacts in the same peak window both deposit energy', async () => {
  const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
  const drv = makeDriver(w, wall);
  const car = makeCar(35 / 3.6);
  const old = w.ctx.bus.emit; let noiseEvents = 0, crashes = 0;
  w.ctx.bus.emit = (t, d) => { if (t === 'crash') { crashes++; if (crashes > 1) noiseEvents++; } old(t, d); };
  for (let s = 0; s < 60 && !crashes; s++) { car.x += car.vx / 120; car.z += car.vz / 120; Driving.prototype.collide.call(drv, car, 1 / 120); }
  w.ctx.bus.emit = old;
  assert.equal(crashes, 1, 'first hit emitted one crash');
  flush(w);
  const s1 = stats(w, S);
  // press the same car back into the same wall on the very next consecutive physics steps: same contact episode
  w.ctx.bus.emit = (t, d) => { if (t === 'crash') noiseEvents++; old(t, d); };
  for (let k = 0; k < 8; k++) {
    car.x = 2.4; car.z = -car.hl + .02; car.yaw = Math.PI; car.vx = 0; car.vz = 35 / 3.6; car.r = 0;
    Driving.prototype.collide.call(drv, car, 1 / 120);
  }
  w.ctx.bus.emit = old;
  flush(w);
  const sNoise = stats(w, S);
  assert.ok(noiseEvents >= 2, 'repeated contact emitted multiple crash events');
  assert.equal(sNoise.d.hits, s1.d.hits, 'continuous noise adds no hit');
  assert.ok(Math.abs(sNoise.d.total - s1.d.total) < 1e-6, 'continuous noise adds no damage');
  assert.equal(sNoise.d.revision, s1.d.revision, 'continuous noise publishes no new revision');
  // leave the wall for several physics steps, then hit again with the SAME car object within 0.45 s
  w.tick(.1);
  car.x = 2.4; car.z = -2.6; car.yaw = Math.PI; car.vx = 0; car.vz = -1; car.r = 0;
  for (let k = 0; k < 6; k++) { car.z -= .02; Driving.prototype.collide.call(drv, car, 1 / 120); }
  const second = crashedAt(w, drv, wall, 35, { car });
  assert.equal(second.events.length, 1, 'second separate hit emitted');
  const s2 = stats(w, S);
  assert.equal(s2.d.hits, 2, 'returning to the wall is a separate impact even inside the peak window');
  assert.ok(Math.abs(s2.d.total - 2 * s1.d.total) < 5, 'separate impact deposits full energy');
  assert.ok(s2.maxDmg > s1.maxDmg * 1.75, 'separate impact deepens the local damage');
  return `noise events=${noiseEvents}, hits ${s1.d.hits}->${s2.d.hits}, total ${Math.round(s1.total)}->${Math.round(s2.total)}`;
});

await check('D6 glancing and near-parallel hits: only one normal component counts, light/no damage vs frontal', async () => {
  const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
  // 10 degrees incidence at 75 km/h: normal speed = 75/3.6 * sin(10deg) ~ 3.6 m/s
  const speed = 75 / 3.6, a = 10 * Math.PI / 180;
  const yaw = 3 * Math.PI / 2 - a;
  const drv = makeDriver(w, wall);
  const Lc = 2.15 - .91;
  const car = makeCar(speed, { yaw, vx: Math.cos(a) * speed, vz: Math.sin(a) * speed, x: 1.0, z: -(.91 + .16) - Math.sin(a) * Lc });
  const events = []; const old = w.ctx.bus.emit;
  w.ctx.bus.emit = (t, d) => { if (t === 'crash') events.push(d); old(t, d); };
  for (let s = 0; s < 180 && !events.length; s++) { car.x += car.vx / 120; car.z += car.vz / 120; Driving.prototype.collide.call(drv, car, 1 / 120); }
  w.ctx.bus.emit = old;
  assert.equal(events.length, 1, 'glancing hit emits one crash');
  assert.ok(Math.abs(events[0].speed - speed * Math.sin(a)) < .12, `crash speed is the normal component only (${events[0].speed.toFixed(2)} vs ${(speed * Math.sin(a)).toFixed(2)})`);
  flush(w);
  const st = stats(w, S);
  assert.equal(st.ops.length, 0, 'glancing hit opens no hole');
  assert.ok(st.maxDmg < .3, 'glancing hit stays a light mark');
  const front = crashEnergy(1400, speed);
  assert.ok(st.d.total < front * .06, 'glancing energy is a small fraction of the frontal hit');
  // nearly parallel (3 deg): normal component below the crash threshold -> no damage event at all
  const H2 = house(), w2 = await makeWorld([H2]); const wall2 = southWall(w2, H2), S2 = southSurface(w2, H2);
  const a2 = 3 * Math.PI / 180, yaw2 = 3 * Math.PI / 2 - a2, car2 = makeCar(speed, { yaw: yaw2, vx: Math.cos(a2) * speed, vz: Math.sin(a2) * speed, x: 1.4, z: -(.91 + .06) - Math.sin(a2) * Lc });
  const drv2 = makeDriver(w2, wall2); let ev2 = 0; const old2 = w2.ctx.bus.emit;
  w2.ctx.bus.emit = (t, d) => { if (t === 'crash') ev2++; old2(t, d); };
  for (let s = 0; s < 180; s++) { car2.x += car2.vx / 120; car2.z += car2.vz / 120; Driving.prototype.collide.call(drv2, car2, 1 / 120); }
  w2.ctx.bus.emit = old2;
  flush(w2);
  assert.equal(ev2, 0, 'parallel scrape below threshold emits no crash');
  assert.equal(w2.store.damage(S2.id).hits, 0, 'parallel scrape does no wall damage');
  return `10deg normal ${events[0].speed.toFixed(2)} m/s, total ${Math.round(st.total)} (<6% of ${Math.round(front)}); 3deg events=0`;
});

await check('D7 mass matters: 950 kg vs 1400 kg vs 1850 kg vs 7000 kg at 55 km/h; local elevation on raised terrain', async () => {
  const out = {};
  for (const mass of [950, 1400, 1850, 7000]) {
    const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
    crashedAt(w, makeDriver(w, wall), wall, 55, { mass });
    const st = stats(w, S);
    assert.ok(Math.abs(st.d.total - crashEnergy(mass, 55 / 3.6)) < 5, 'energy scales with effective mass');
    out[mass] = st;
  }
  assert.equal(out[950].ops.length, 0, '950 kg at 55 km/h does not open a hole');
  assert.ok(out[1400].ops.length === 1 && out[1850].ops.length === 1 && out[7000].ops.length === 1);
  assert.ok(out[950].maxDmg < out[1400].maxDmg && out[1400].maxDmg < out[1850].maxDmg && out[1850].maxDmg < out[7000].maxDmg, 'monotonic damage with mass');
  assert.ok(out[7000].w > out[1850].w && out[1850].w > out[1400].w, 'heavier vehicles open wider breaches');
  // raised terrain: impact height must stay local (not world height)
  const H2 = house(), w2 = await makeWorld([H2], { height: () => 7.5 }); const wall2 = southWall(w2, H2), S2 = southSurface(w2, H2);
  const { events } = crashedAt(w2, makeDriver(w2, wall2), wall2, 35);
  assert.ok(Math.abs(events[0].up - .95 * .55) < .06, 'local bumper height sent');
  assert.ok(Math.abs(w2.store.damage(S2.id).events[0].y - .52) < .06, 'store hit height is local, not terrain+height');
  return `950:${out[950].maxDmg.toFixed(2)} 1400:${out[1400].maxDmg.toFixed(2)} 1850:${out[1850].maxDmg.toFixed(2)} 7000:${out[7000].maxDmg.toFixed(2)} (${out[7000].w.toFixed(2)} m)`;
});

// Real portico tile (same tile as breach-car A3)
function crashLine(B, wall, mode) {
  const mx = (wall.a[0] + wall.b[0]) / 2, mz = (wall.a[1] + wall.b[1]) / 2, dx = wall.b[0] - wall.a[0], dz = wall.b[1] - wall.a[1], L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L, nz = dx / L, solid = B.gf?.g || [], portico = [...(B.gf?.f || []), ...(B.gf?.q || [])];
  const inAny = (sets, x, z) => sets.some(p => pointInRings(x, z, p));
  if (mode === 'facade') {
    const leftFree = !inAny(solid, mx + nx * .35, mz + nz * .35) && !inAny(portico, mx + nx * .35, mz + nz * .35);
    return leftFree ? [mx, mz, nx, nz] : [mx, mz, -nx, -nz];
  }
  const leftPortico = inAny(portico, mx + nx * .35, mz + nz * .35) && !inAny(solid, mx + nx * .35, mz + nz * .35);
  return leftPortico ? [mx, mz, nx, nz] : [mx, mz, -nx, -nz];
}
function roomsInFreePassage(w, B) {
  const free = [...(B.gf?.f || []), ...(B.gf?.q || [])], bad = [];
  for (const r of w.ctx.breach.spaceRooms.rooms.values()) {
    const poly = r.space.polygon;
    for (const area of free) {
      const ring = area[0]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      let hit = false;
      for (let x = x0 + .15; x <= x1 && !hit; x += .45) for (let z = z0 + .15; z <= z1 && !hit; z += .45) if (pointInRings(x, z, area) && pointInRings(x, z, poly)) { hit = true; break; }
      if (hit) { bad.push(r.space.id); break; }
    }
  }
  return bad;
}

function surfaceForWall(store, wall, b) {
  const dx = wall.b[0] - wall.a[0], dz = wall.b[1] - wall.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
  const mx = (wall.a[0] + wall.b[0]) / 2, mz = (wall.a[1] + wall.b[1]) / 2, bid = buildingId(b);
  return [...store.surfaces.values()].find(S => {
    if (!S || S.legacyBreach || S._isSlab || !S.a || !S.b) return false;
    const owners = Array.isArray(S.owners) ? S.owners : [];
    if (!owners.includes(bid) && S.buildingRef !== b) return false;
    const sx = S.b[0] - S.a[0], sz = S.b[1] - S.a[1], SL = Math.hypot(sx, sz) || 1;
    if (Math.abs((sx / SL) * tx + (sz / SL) * tz) < .95) return false;
    const off = Math.abs((mx - S.a[0]) * (-sz / SL) + (mz - S.a[1]) * (sx / SL));
    if (off > .2) return false;
    const u = (mx - S.a[0]) * (sx / SL) + (mz - S.a[1]) * (sz / SL);
    return u >= -.2 && u <= SL + .2;
  });
}

await check('D8 real portico tile: real driving breach of a solid facade keeps rooms out of the free passage and columns intact', async () => {
  const tile = JSON.parse(fs.readFileSync(new URL('../data/t/-1_-1.json', import.meta.url)));
  const B = Object.values(tile).flatMap(t => t.b || []).find(b => b.gf && b.k === 'house' && b.w?.[0] === '102000002');
  assert.ok(B, 'real porticoed house found in data/t');
  const w = await makeWorld([B], { at: [-975, 1.7, -355], focus: [-975, 0, -355], fine: true, colonne: true });
  const len = q => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]);
  const walls = [...w.geo.walls.near(-975, -355, 40)].filter(q => q.building === B && !q.mine && !q.off);
  const solidWall = walls.filter(q => q.kind === 0).sort((a, b) => len(b) - len(a))[0];
  assert.ok(solidWall, 'solid facade collider found');
  const [mx, mz, nx, nz] = crashLine(B, solidWall, 'facade');
  // place the car outside the facade along +normal (crashLine returns the street-facing normal) and drive into it
  const speed = 75 / 3.6, hl = 2.15, yaw = Math.atan2(nx, nz);
  const hr = hitOnce(w, makeDriver(w, solidWall), solidWall, 75, { yaw, x: mx + nx * (hl + .6), z: mz + nz * (hl + .6), vx: -nx * speed, vz: -nz * speed });
  assert.equal(hr.events.length, 1, 'real driving crash against the portico facade');
  flush(w);
  const S = surfaceForWall(w.store, solidWall, B);
  assert.ok(S, 'breached facade is a registered store surface');
  const st = stats(w, S);
  assert.ok(st.ops.length >= 1, 'portico facade opens a breach');
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy Wall/room');
  assert.equal(roomsInFreePassage(w, B).length, 0, 'no room carved in the free portico passage');
  assert.equal(w.ctx.colonne?.stats?.hits || 0, 0, 'wall breach does not touch columns');
  const col = [...w.geo.posts.near(-975, -355, 40)].find(p => p.col);
  assert.ok(col, 'portico column post exists');
  const carCol = { t: { mass: 1800 }, vx: 2, vz: 0, mode: 2, r: 0, hl: 2.15, hw: .91, x: col.x - 1, z: col.z };
  assert.equal(w.ctx.breakables.hit(col, carCol, 8, 1, 0, col.x + col.r, col.z), true, 'column keeps its own breakables system');
  assert.equal(w.ctx.colonne.stats.hits, 1, 'column hit handled by colonne, not as a wall');
  return `opening ${st.w.toFixed(2)} x ${st.h.toFixed(2)} m, cols intact before own hit, rooms=${w.ctx.breach.spaceRooms.rooms.size}`;
});

await check('D9 light surface damage (no opening) survives a cell reload and applyRevision; mend removes it', async () => {
  const H = house(), w = await makeWorld([H]); const wall = southWall(w, H), S = southSurface(w, H);
  crashedAt(w, makeDriver(w, wall), wall, 35);
  assert.equal(stats(w, S).ops.length, 0, 'no through opening');
  const marks = () => w.geometry.core.get(S.id)?.geometry.attributes.position.count || 0;
  const before = marks();
  assert.ok(before > 0, 'partial damage mesh published after the hit');
  const faces = w.geometry.surfaces.get(S.id).faces.map(f => ({ ...f }));
  const meshes = [...new Set(faces.map(f => f.mesh))];
  for (const m of meshes) w.geometry.unregisterMesh(m, true);      // the cell is unloaded
  assert.equal(marks(), 0, 'marks leave with their cell');
  w.geometry.registerSurface({ ...w.store.get(S.id), faces });      // and drawn again
  assert.equal(marks(), before, 'same marks after the reload');
  w.geometry.core.get(S.id).parent?.remove(w.geometry.core.get(S.id)); w.geometry.core.delete(S.id);
  for (const m of meshes) w.geometry.applyRevision(m);
  assert.equal(marks(), before, 'applyRevision (LOD swap) republishes the marks');
  w.store.restore(S.id); flush(w);
  assert.equal(marks(), 0, 'mend removes the marks');
  return `${before} vertices`;
});

console.log('speed summary', JSON.stringify(speedData));
console.log(`${results.filter(Boolean).length}/${results.length} checks passed`);
if (results.some(r => !r)) process.exit(1);
