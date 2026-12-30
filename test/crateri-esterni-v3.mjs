// V3 external-ground craters on real Bologna data (offline, real modules):
// - Piazza Maggiore (0,0), a real street and a real portico from data/t with Geo + floors;
// - a real bazooka probe/burst path reaches createCraters (make is NOT stubbed);
// - mask atlas, bowl geometry and geo.floor/vfloor/floorFor before, during (0.15 s) and after (.30 s),
//   then a second shot deepens the same field while keeping floor and geometry in sync;
// - a low deck/bridge support and a slab hit do not project a crater to the street; a void hit creates none;
// - forbidden portico floor receives no mask/soot/deformation and no bazooka crater.
// Visual look of earth/lawn/paving/paint materials still needs a browser check; only the shared discard hook is tested here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const noop = () => {};
const c2d = new Proxy({ measureText: () => ({ width: 8 }), createRadialGradient: () => ({ addColorStop: noop }), createLinearGradient: () => ({ addColorStop: noop }) },
  { get(t, p) { return p in t ? t[p] : noop; }, set(t, p, v) { t[p] = v; return true; } });
globalThis.document = {
  documentElement: { dataset: { mode: 'debug' } },
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => c2d, addEventListener: noop }),
  querySelector: () => null, addEventListener: noop, body: { append: noop, appendChild: noop },
};
globalThis.window = globalThis;

const THREE = await import('three');
const { Geo, inPoly } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { createCraters } = await import('../lib/craters.js');
const { createBazooka } = await import('../lib/weapon-bazooka.js');
const { lift: bridgeLift, at: bridgeAt } = await import('../lib/bridge-plan.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, String(e?.stack || e).split('\n').slice(0, 5).join(' | ')); } };
const near = (a, b, eps = 1e-4) => Math.abs(a - b) <= eps;

// ---- real tiles around Piazza Maggiore (four 1 km blocks around 0,0)
const files = ['-1_-1.json', '-1_0.json', '0_-1.json', '0_0.json'];
const subtiles = [];
for (const f of files) { const d = JSON.parse(fs.readFileSync(new URL('../data/t/' + f, import.meta.url))); for (const t of Object.values(d)) subtiles.push(t); }
const buildings = subtiles.flatMap(t => t.b || []), streets = subtiles.flatMap(t => t.s || []), trees = subtiles.flatMap(t => t.t || []);

function makeGeo() {
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add(buildings, streets, trees);
  const baseFloor = geo.floor, baseStreet = geo.streetFloor, baseRoad = geo.roadFloor;
  const checks = { roadFloor: 0, floor: 0, streetFloor: 0 };
  geo.roadFloor = (x, z) => { checks.roadFloor++; return baseRoad ? baseRoad.call(geo, x, z) : 0; };
  geo.streetFloor = (x, z) => { checks.streetFloor++; return baseStreet ? baseStreet(x, z) : 0; };
  geo.floor = (x, z, y) => { checks.floor++; return baseFloor ? baseFloor.call(geo, x, z, y) : 0; };
  if (!geo.floorFor) geo.floorFor = (p, x, z) => geo.floor(x, z);
  return { geo, checks };
}
function makeCraters(geo) {
  const scene = new THREE.Scene();
  const groundMaterial = new THREE.MeshLambertMaterial({ depthWrite: false });
  const paintMaterial = new THREE.MeshLambertMaterial({ depthWrite: false });
  const terrainDepth = new THREE.MeshBasicMaterial({ colorWrite: false });
  const ctx = { scene, geo, groundMaterial, paintMaterial, terrainDepth, fx: { smoke() {} }, defer() {}, shadowsDirty: false };
  const craters = createCraters(ctx); ctx.craters = craters;
  return { scene, groundMaterial, paintMaterial, terrainDepth, ctx, craters };
}
// real bazooka explosion path: probe reaches the ground, then the actual _burst calls ctx.craters.make
function makeWeapon(ctx) {
  const scene = ctx.scene;
  const camera = new THREE.PerspectiveCamera(); scene.add(camera);
  Object.assign(ctx, {
    camera, mode: 'walk', quality: 2, player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0 }, uniforms: { uNight: { value: 0 } },
    audio: { play() {} }, bus: { emit() {}, on() {} }, fx: { smoke() {} },
    movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    props: { solidNear: () => [], near: () => [] }, indoorProps: { hitAt: () => false, live: [] },
    people: { wake() {}, panic() {}, list: [], knock() {}, hurt() {} },
    towers: { hit() {} }, breach: { covers: () => false, hit() {}, deeper: () => false, rubble: null },
    graffiti: { scrape() {} }, traffic: { driving: { v: null }, wake: v => v },
  });
  const weapon = createBazooka(ctx);
  return weapon;
}
function shootGround(weapon, craters, geo, x, z, origin) {
  // real probe from an eye-height point aimed at the current local floor at (x,z), then the real burst
  const [ox, oz] = origin || [x + 8, z];
  const gy = craters.depth(x, z), py = geo.floor(ox, oz) + 1.7;
  const hit = weapon.probe(x, gy, z, ox, oz, py, false);
  assert.ok(hit, `probe found ground at (${x},${z})`);
  assert.equal(hit.kind, 'ground', `probe ground hit at (${x},${z}) (got ${hit.kind})`);
  const p = new THREE.Vector3(x, gy, z);
  weapon._burst({ hit, p, y: gy }, { dir: new THREE.Vector3(x - ox, 0, z - oz).normalize() });
}
function groundBurst(weapon, x, z, y = 0) {
  weapon._burst({ hit: { kind: 'ground' }, p: new THREE.Vector3(x, y, z), y }, { dir: new THREE.Vector3(0, -1, 0) });
}

const { geo, checks } = makeGeo();
const { scene, ctx, craters, groundMaterial, paintMaterial, terrainDepth } = makeCraters(geo);
const weapon = makeWeapon(ctx);

// interior point of a portico/passage polygon
function interior(poly) {
  const ring = poly[0]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, mx = 0, mz = 0;
  for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); mx += p[0]; mz += p[1]; }
  mx /= ring.length; mz /= ring.length;
  if (inPoly(mx, mz, poly)) return [mx, mz];
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) { const x = x0 + (x1 - x0) * i / 24, z = z0 + (z1 - z0) * j / 24; if (inPoly(x, z, poly)) return [x, z]; }
  return null;
}
let portico = null;
for (const b of buildings) {
  if (!b.gf?.f?.length) continue;
  for (const poly of b.gf.f) {
    const p = interior(poly); if (!p || !b.p || !inPoly(p[0], p[1], b.p)) continue;
    const d = Math.hypot(p[0], p[1]); if (!portico || d < portico.d) portico = { x: p[0], z: p[1], d, b };
  }
}
const streetKinds = new Set(['residential', 'tertiary', 'secondary', 'primary', 'service', 'unclassified', 'living_street']);
const streetCandidates = [];
for (const s of streets) {
  if (s.cov || s.br || !streetKinds.has(s.k)) continue;
  for (let i = 1; i < s.p.length; i++) {
    const a = s.p[i - 1], b = s.p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    streetCandidates.push({ x, z, d: Math.hypot(x, z), k: s.k, n: s.n || '', tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L });
  }
}
streetCandidates.sort((a, b) => a.d - b.d);
let street = null;
for (const c of streetCandidates) {
  if (geo.inBuilding(c.x, c.z) || geo.indoors(c.x, c.z)) continue;
  if (craters.canMake(c.x, c.z, 3.4)) { street = c; break; }
}

await check('E1 real tiles: Piazza Maggiore, street and portico resolve from data/t', () => {
  assert.ok(buildings.length > 1000 && streets.length > 500, `real tiles loaded (${buildings.length} buildings, ${streets.length} streets)`);
  assert.ok(portico, 'real portico gf.f found in tiles');
  assert.ok(street, 'real open street segment found in tiles');
  return `piazza=(0,0), street=(${street.x.toFixed(1)},${street.z.toFixed(1)}) ${street.k} ${street.n}, portico=(${portico.x.toFixed(1)},${portico.z.toFixed(1)})`;
});

await check('E2 real bazooka path to createCraters on Piazza Maggiore: mask, geometry and floors before/during/after, then second hit', () => {
  const x = 0, z = 0;
  assert.ok(paintMaterial.userData.holes && groundMaterial.userData.holes && terrainDepth.userData.holes, 'ground, paint and depth materials share the hole hook');
  for (const [name, m] of [['ground', groundMaterial], ['paint', paintMaterial], ['depth', terrainDepth]]) {
    const s = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
    const key = m.customProgramCacheKey();
    assert.ok(/crater/.test(key), `${name} program cache key includes crater: ${key}`);
  }
  // before
  assert.equal(craters.canMake(x, z, 3.4), true, 'Piazza Maggiore accepts a crater');
  assert.equal(craters.at(x, z, 0), undefined, 'no field before impact');
  assert.equal(craters.depth(x, z), 0);
  assert.equal(geo.floor(x, z), 0, 'street floor before');
  assert.equal(geo.vfloor({}, x, z), 0, 'vehicle floor before');
  assert.equal(geo.floorFor({ deep: false, lift: 0 }, x, z), 0, 'people floor before');
  assert.equal(scene.children.filter(o => o.isMesh && Array.isArray(o.material)).length, 0, 'no bowl mesh before');

  shootGround(weapon, craters, geo, x, z);
  assert.equal(craters.list.length, 1, 'real bazooka burst created one real crater');
  const c = craters.list[0];
  const D = c.D;
  assert.ok(near(c.x0 + c.cx * .125, x, 1e-6) && near(c.z0 + c.cz * .125, z, 1e-6), 'field centred on the hit');
  assert.equal(c.mask[c.cz * c.cols + c.cx], 255, 'center node marked in hole mask');
  const atlas = craters.atlas();
  assert.equal(atlas.image.data[(c.ay + c.cz) * atlas.image.width + (c.ax + c.cx)], 255, 'center node marked in shared atlas texture');
  assert.ok(c.mesh?.parent === scene, 'bowl mesh added to scene');
  // during (0.15 s = half of the 0.30 s formation)
  craters.update(.15);
  const half = -D * .5;
  assert.ok(near(craters.depth(x, z), half, 1e-4), `width/depth at 150 ms: ${craters.depth(x, z)} vs ${half}`);
  assert.ok(near(c.mesh.geometry.attributes.position.getY(0), half, 1e-4), 'geometry follows at 150 ms');
  assert.ok(near(geo.floor(x, z), half, 1e-4), 'geo.floor at 150 ms');
  assert.ok(near(geo.vfloor({}, x, z), half, 1e-4), 'geo.vfloor at 150 ms');
  assert.ok(near(geo.floorFor({ deep: false, lift: 0 }, x, z), half, 1e-4), 'geo.floorFor at 150 ms');
  assert.equal(geo.floor(x, z, 3), 0, 'upper level not affected');
  assert.equal(craters.forming.length, 1, 'still forming at 150 ms');
  // after (.15 s more)
  craters.update(.15);
  assert.ok(near(craters.depth(x, z), -D, 1e-4), 'depth after 300 ms');
  assert.ok(near(c.mesh.geometry.attributes.position.getY(0), -D, 1e-4), 'geometry after 300 ms');
  assert.ok(near(geo.floor(x, z), -D, 1e-4), 'floor after 300 ms');
  assert.ok(near(geo.vfloor({}, x, z), -D, 1e-4) && near(geo.floorFor({ deep: false, lift: 0 }, x, z), -D, 1e-4), 'vfloor/floorFor follow after 300 ms');
  assert.equal(craters.forming.length, 0, 'formation finished');
  assert.ok(craters.at(x, z, 0) === c, 'spatial lookup finds the crater');
  // second real bazooka hit on the same surface (inside the formed bowl)
  const d1 = craters.depth(x, z);
  shootGround(weapon, craters, geo, x, z);
  assert.equal(craters.list.length, 1, 'second hit accumulates on the same field');
  craters.update(.3);
  const d2 = craters.depth(x, z);
  assert.ok(d2 < d1 - 1e-3, `second hit deepens: ${d1.toFixed(3)} -> ${d2.toFixed(3)}`);
  assert.ok(near(c.mesh.geometry.attributes.position.getY(0), d2, 1e-3), 'geometry synced with deeper floor');
  assert.ok(near(geo.floor(x, z), d2, 1e-3), 'floor synced with deeper geometry');
  assert.equal(geo.floor(x, z, 3), 0, 'upper floor still untouched after second hit');
  return `Piazza (0,0) r=${c.r.toFixed(2)}: ${d1.toFixed(3)} -> ${d2.toFixed(3)} m; mask/atlas 255; materials hooked`;
});

await check('E3 a real street segment and a real portico: street digs, portico refuses without mutating', () => {
  assert.ok(street, 'street candidate exists');
  checks.roadFloor = checks.floor = checks.streetFloor = 0;
  assert.equal(craters.canMake(street.x, street.z, 3.4), true, 'street accepts');
  const streetChecks = { ...checks };
  const beforeCount = craters.list.length;
  let streetShot = false;
  for (const s of [-1, 1, -0.5, 0.5]) {
    const ox = street.x + street.tx * 8 * s, oz = street.z + street.tz * 8 * s;
    const gy = craters.depth(street.x, street.z), py = geo.floor(ox, oz) + 1.7;
    const hit = weapon.probe(street.x, gy, street.z, ox, oz, py, false);
    if (hit?.kind === 'ground') { shootGround(weapon, craters, geo, street.x, street.z, [ox, oz]); streetShot = true; break; }
  }
  assert.ok(streetShot, 'real probe reaches the street surface along its axis');
  assert.equal(craters.list.length, beforeCount + 1, 'street crater created through real bazooka');
  craters.update(.3);
  assert.ok(craters.depth(street.x, street.z) < -.2, 'street crater digs');
  // real portico floor: refuse; no field/atlas change, no mutation
  checks.roadFloor = checks.floor = checks.streetFloor = 0;
  assert.equal(craters.canMake(portico.x, portico.z, 2.4), false, 'portico floor refused');
  const portChecks = { ...checks };
  const fields = craters.list.length, size = craters.atlas().image.data.length;
  assert.equal(craters.make(portico.x, portico.z, 2.4), null, 'portico make returns null');
  groundBurst(weapon, portico.x, portico.z);
  assert.equal(craters.list.length, fields, 'bazooka burst on portico created no crater');
  assert.equal(craters.atlas().image.data.length, size, 'atlas untouched by refusal');
  assert.ok(craters.depth(portico.x, portico.z) >= -1e-6, 'no depth on portico');
  assert.equal(craters.at(portico.x, portico.z, 0), undefined, 'no field/node on portico');
  return `street=(${street.x.toFixed(1)},${street.z.toFixed(1)}) depth ${craters.depth(street.x, street.z).toFixed(2)}; portico refused; validation checks street road/floor/street ${streetChecks.roadFloor}/${streetChecks.floor}/${streetChecks.streetFloor}, portico ${portChecks.roadFloor}/${portChecks.floor}/${portChecks.streetFloor}`;
});

await check('E4 low deck/bridge over street, slab hit and void hit create no street crater', () => {
  // 1) a low structural deck (roadFloor .35) over open ground near the piazza: real bazooka hits deck, crater refuses
  const { geo: g2, checks: c2 } = makeGeo();
  const hitX = 0, hitZ = 0;
  const origRoad = g2.roadFloor, origStreet = g2.streetFloor;
  const onDeck = (x, z) => Math.hypot(x - hitX, z - hitZ) < 7;
  g2.roadFloor = (x, z) => onDeck(x, z) ? .35 : origRoad(x, z);
  g2.streetFloor = (x, z) => Math.max(origStreet(x, z), onDeck(x, z) ? .35 : 0);
  const w2 = makeCraters(g2);
  assert.equal(w2.craters.canMake(hitX, hitZ, 3.4), false, 'low deck refused by support classification');
  assert.equal(w2.craters.make(hitX, hitZ, 3.4), null, 'low deck make returns null');
  const bw = makeWeapon(w2.ctx);
  // real probe aims at the deck surface .35: probe ground hit must not create a crater below the deck
  const gh = bw.probe(hitX, .35, hitZ, hitX + 8, hitZ, 2.05, false);
  assert.ok(gh && gh.kind === 'ground', 'probe hits the deck as structural ground');
  bw._burst({ hit: gh, p: new THREE.Vector3(hitX, .35, hitZ), y: .35 }, { dir: new THREE.Vector3(-1, 0, 0) });
  assert.equal(w2.craters.list.length, 0, 'burst on low deck created no crater underneath');
  // 2) a slab hit (ceiling/floor) returns before crater creation in the real bazooka
  bw._burst({ hit: { kind: 'ceiling', x: hitX, y: .5, z: hitZ }, p: new THREE.Vector3(hitX, .5, hitZ), y: .5 }, { dir: new THREE.Vector3(0, -1, 0) });
  assert.equal(w2.craters.list.length, 0, 'slab hit created no crater');
  // 3) a real bridge deck (Matteotti bridge plan) is structural: roadFloor lift > 0 refuses
  const bg = new Geo(); floors(bg); bg.height = () => -20;
  bg.roadFloor = (x, z) => bridgeLift(x, z, bg.height(x, z));
  const bp = bridgeAt(110, 0);
  assert.ok(bg.roadFloor(bp[0], bp[1]) > 1, 'real bridge deck is elevated above terrain');
  const wb = makeCraters(bg);
  assert.equal(wb.craters.canMake(bp[0], bp[1], 2.4), false, 'real bridge deck refuses crater');
  assert.equal(wb.craters.make(bp[0], bp[1], 2.4), null, 'real bridge make returns null');
  // 4) impact in the void (no hit at eye height / with optional contact above ground) creates no crater
  const { geo: g3 } = makeGeo(); const w3 = makeCraters(g3); const bw3 = makeWeapon(w3.ctx);
  bw3._burst({ hit: null, p: new THREE.Vector3(0, 1.7, 0), y: 1.7 }, { dir: new THREE.Vector3(1, 0, 0) });
  assert.equal(w3.craters.list.length, 0, 'void/range-end burst at eye height created no crater');
  assert.equal(w3.craters.canMake(0, 0, 3.4, { y: 1.2, kind: 'ground' }), false, 'optional contact above ground refused');
  assert.equal(w3.craters.canMake(0, 0, 3.4, { y: 0, kind: 'ground' }), true, 'optional ground contact accepted');
  assert.equal(w3.craters.make(0, 0, 3.4, { y: 1.2, kind: 'ground' }), null, 'mid-air contact creates no crater');
  return `low deck refused; slab/void no crater; real bridge lift ${bg.roadFloor(bp[0], bp[1]).toFixed(2)} m refused`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
