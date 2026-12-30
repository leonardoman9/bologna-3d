// What is generated behind a hole: nothing at all in masonry (gates, city walls, churches, towers, canopies), and in the
// houses nothing outside their outline or above their height — courtyards, notches and passages included.
//   node test/breach-inside.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import fs from 'node:fs';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
const THREE = await import('../vendor/three.module.js');
const { createSpaces, eligibleBuilding, pointInRings } = await import('../lib/breach-spaces.js');
const { damageStore } = await import('../lib/breach-store.js');
const { buildSpaceRoom } = await import('../lib/breach-room.js');
const { createCurated } = await import('../lib/breach-curated.js');

let passed = 0, total = 0;
const check = (name, fn) => { total++; try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('NO  ', name, e.message); process.exitCode = 1; } };
const city = [];
for (const f of fs.readdirSync(new URL('data/t/', root))) for (const t of Object.values(JSON.parse(fs.readFileSync(new URL('data/t/' + f, root))))) if (t.b) city.push(...t.b);
const spaces = () => createSpaces({ geo: {} }, damageStore({}));
const block = k => ({ k, h: 12, st: 0, r: .3, w: ['0000'], p: [[[0, 0], [12, 0], [12, 10], [0, 10]]] });

// ---- masonry
const curated = createCurated({ geo: { height: () => 0 }, scene: new THREE.Scene() });
for (const k of ['gate', 'wall', 'church', 'tower', 'roof']) check(`${k}: no rooms, floors or furniture, and a hole in it shows masonry`, () => {
  const all = [block(k), ...city.filter(b => b.k === k)];
  for (const b of all) {
    assert.equal(eligibleBuilding(b), false, `${b.p[0][0]} may own rooms`);
    const s = spaces();
    assert.equal(s.ensureFloor(b, 0), null);
    assert.ok(!s.levels(b));
    assert.equal(curated.sealed(b), true, `${b.p[0][0]} is not kept shut`);
  }
});
check('a rocket or a blast on a gate, wall or church opens nothing in the damage store', () => {
  const store = damageStore({});
  store.shut = (S, e) => curated.shut(S, e);
  for (const [i, k] of ['gate', 'wall', 'church', 'house'].entries()) {
    const b = block(k), S = store.register({ a: [0, 20 * i], b: [12, 20 * i], y0: -1.6, y1: 12, role: 'facade', owners: [k], buildingRef: b, faces: [] });
    for (const blast of [true, false]) {      // as a rocket and a blast wave send it: the position only in `hit`
      const r = store.commit({ id: `${k}${blast}`, source: blast ? 'bazooka' : 'blast', power: 156000, radius: 2.4, blast, dir: { x: 0, y: 0, z: 1 }, hit: { id: S.id, t: .5, x: 6, y: 3, z: 20 * i, nx: 0, ny: 0, nz: -1 } });
      if (k !== 'house') assert.ok(r.shut, `${k} was opened`);
    }
    assert.equal(store.damage(S.id).openings.length > 0, k === 'house', k);
  }
});
check('a tile of the city that was dropped is not cut in place of the one drawn', () => {
  const scene = new THREE.Scene(), c = createCurated({ geo: { height: () => 0 }, scene });
  const tile = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.PlaneGeometry(10, 8).translate(0, 4, 0), new THREE.MeshBasicMaterial())); return g; };
  const old = tile(), now = tile(); scene.add(now); c.note('buildings', [old, now]);
  assert.equal(c.breakShut(0, 3, 0, 0, 1), true);
  c.niches[0].of.forEach(m => assert.equal(m, now.children[0]));
});
check('houses are still lived in', () => {
  for (const k of ['house', 'plain']) { assert.equal(eligibleBuilding(block(k)), true); assert.ok(spaces().ensureFloor(block(k), 0).spaces.length); assert.equal(curated.sealed(block(k)), false); }
});

// ---- inside the house
const away = (x, z, prints) => {
  if (prints.some(p => pointInRings(x, z, p))) return 0;
  let m = Infinity;
  for (const p of prints) for (const r of p) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); }
  return m;
};
const SAMPLES = [[1 / 3, 1 / 3], [.5, .5], [0, .5], [.5, 0], [.8, .1], [.1, .8], [.1, .1]];
const material = new THREE.MeshBasicMaterial();
function outside(b) {      // how far out, at most, floors, ceilings and walls of its first three storeys reach
  const s = spaces(); let worst = 0, high = 0;
  for (const f of s.levels(b).floors.slice(0, 3)) {
    const prints = f.index === 0 && b.gf?.g?.length ? b.gf.g : [b.p];
    for (const sp of s.ensureFloor(b, f.index).spaces) {
      high = Math.max(high, sp.y1 - b.h);
      const room = buildSpaceRoom({}, sp, material);
      for (const m of [room.floorMesh, room.ceilMesh, room.wallsMesh]) {
        const P = m?.geometry.attributes.position;
        for (let i = 0; P && i + 2 < P.count; i += 3) for (const [u, v] of SAMPLES)
          worst = Math.max(worst, away(P.getX(i) * u + P.getX(i + 1) * v + P.getX(i + 2) * (1 - u - v), P.getZ(i) * u + P.getZ(i + 1) * v + P.getZ(i + 2) * (1 - u - v), prints));
      }
    }
  }
  return { worst, high };
}
const house = rings => ({ k: 'house', h: 10, st: 0, r: .4, w: rings.map(r => '0'.repeat(r.length)), p: rings });
for (const [name, rings] of [
  ['a house round a courtyard', [[[0, 0], [24, 0], [24, 22], [0, 22]], [[5, 5], [5, 17], [19, 17], [19, 5]]]],
  ['a U shaped house', [[[0, 0], [24, 0], [24, 20], [16, 20], [16, 5], [8, 5], [8, 20], [0, 20]]]],
  ['a comb shaped house', [[[0, 0], [30, 0], [30, 14], [24, 14], [24, 4], [18, 4], [18, 14], [12, 14], [12, 4], [6, 4], [6, 14], [0, 14]]]],
]) check(`${name}: nothing generated outside its walls`, () => { const { worst, high } = outside(house(rings)); assert.ok(worst < .09 && high < .01, `out by ${worst.toFixed(2)} m, over by ${high.toFixed(2)} m`); });
check('houses of the city (courtyards and one in forty): nothing generated outside', () => {
  let courts = 0, n = 0, out = [];
  for (let i = 0; i < city.length; i++) {
    const b = city[i];
    if (!eligibleBuilding(b) || !(i % 40 === 0 || b.p.length > 1 && courts++ % 8 === 0)) continue;
    n++; const { worst, high } = outside(b);
    if (worst > .35 || high > .01) out.push(`${b.p[0][0]} ${worst.toFixed(2)} m`);
  }
  assert.ok(!out.length, `${out.length} of ${n}: ${out.slice(0, 6).join('; ')}`);
});
console.log(`${passed}/${total}`);
