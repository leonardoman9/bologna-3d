// Offline: node test/colonne-luoghi.mjs — every post that stands for a support of a hand-made place (a collision circle of
// lib/places-*.js) is found by lib/portico-hand.js, so that it breaks (layers/colonne.js). Real data, no browser.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
globalThis.fetch = async u => { const t = readFileSync(new URL(String(u), root)); return { ok: true, json: async () => JSON.parse(t), arrayBuffer: async () => t.buffer.slice(t.byteOffset, t.byteOffset + t.length) }; };
const { Geo } = await import('../lib/geo.js'), { Kit } = await import('../lib/places-kit.js'), { floors } = await import('../lib/places.js'), { handArcades } = await import('../lib/portico-hand.js');
const data = JSON.parse(readFileSync(new URL('data/landmarks.json', root))), buildings = Array.isArray(data) ? data : data.buildings, byId = new Map(buildings.map(b => [b.id, b]));
const geo = new Geo(); geo.add(buildings); floors(geo);
const items = [], posts = new Map();
for (const file of ['maggiore', 'ravegnana', 'ordini', 'chiese', 'stefano', 'verdi', 'scaravilli', 'cuore', 'montagnola', 'galliera', 'vie']) for (const p of (await import(`../lib/places-${file}.js`)).default) {
  const K = new Kit(true); K.rec = []; K.at(p.x, p.z);
  try { for (const _ of p.build(K, null, byId, { geo })); } catch (e) { console.log('not built offline:', p.name, e.message); continue; }
  items.push({ name: p.name, K, rec: K.rec, x: p.x, z: p.z, abs: !!p.abs });
  const mine = []; const add = geo.addPost; geo.addPost = (...a) => { const q = add.apply(geo, a); mine.push(q); return q; };
  try { p.solid?.(geo, byId); } finally { delete geo.addPost; }
  if (mine.length) posts.set(p.name, mine);
}
// the portico of the Montagnola on via dell'Indipendenza: its posts are laid by layers/montagnola.js (same lines here)
{ const inside = [];
  for (const [n, a, b] of [[7,[169.4,-1062.4],[163.1,-1031.7]],[17,[157.1,-1002.7],[141.9,-929.2]]]) for (let i = 0; i <= n; i++) inside.push(geo.addPost(a[0]+(b[0]-a[0])*i/n+.33, a[1]+(b[1]-a[1])*i/n, .42));
  posts.set('Portico della Montagnola (via Indipendenza)', inside); }
const found = handArcades(items, geo, () => 0), covered = new Set(found.flatMap(a => a.at.map(([s]) => s)));
for (const [name, list] of posts) console.log(`${name}: ${list.filter(s => covered.has(s) || s.col).length}/${list.length}`);
assert.ok(found.length > 50, 'arcades found');
assert.ok(posts.get('Santa Maria dei Servi').every(q => covered.has(q) || q.col), 'every pier of the Servi portico breaks');
console.log(`found: ${found.length} arcades and columns, ${covered.size} posts that break`);

// layers/colonne.js on those very posts: a car fast enough brings each down (the loose pieces are stubbed, no physics here)
const THREE = await import('three'), { Chunks } = await import('../lib/breakable.js');
let pieces = 0; Chunks.prototype.add = () => { pieces++; };
geo.posts.near(0, 0, 3000).forEach(s => { s.col = undefined; s.off = false; });
const scene = new THREE.Scene(), ctx = { geo, scene, porticoCells: [], data: { buildings }, facade: new THREE.MeshLambertMaterial(), bus: { emit() {} }, camera: new THREE.PerspectiveCamera(),
  placeItems: items.map(i => ({ p: { name: i.name, abs: i.abs }, x: i.x, z: i.z, rec: i.rec, far: i.K.idx.length ? new THREE.Mesh(i.K.geometry(), new THREE.MeshLambertMaterial()) : new THREE.Group() })) };
await (await import('../layers/colonne.js')).add(ctx);
let tried = 0; const stuck = [];
for (const [name, list] of posts) for (const s of list) {
  if (!s.col || s.col !== true || s.off || !s.hand) continue;
  tried++; ctx.breakables.col(s, null, 20, 1, 0, s.x, s.z, 4000);
  if (!s.off && s.h === undefined) stuck.push([name, s.x.toFixed(1), s.z.toFixed(1)]);
}
assert.ok(tried > 200, 'hand-made supports tried');
assert.deepEqual(stuck, [], 'every one comes down');
// what was drawn there is cut out of the place's own mesh, so nothing is left standing where one now walks
const cut = ctx.placeItems.filter(it => Object.keys(it.far.userData).some(k => k.startsWith('cut'))).length;
assert.ok(cut >= 8, 'place meshes carved: ' + cut);
console.log(`ok: ${cut} places carved, ${tried} hand-made supports brought down, ${ctx.colonne.stats.broken} collapses`);
