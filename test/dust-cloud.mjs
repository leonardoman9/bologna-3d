// The dust pouring from a new hole (lib/blast-fx.js): by quality, two clouds at most, one per hole, grains for two
// seconds, inside a room when below the street, on the fire's own particles.
//   node test/dust-cloud.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
globalThis.document ||= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const THREE = await import('three');
const { blastFX } = await import('../lib/blast-fx.js');
const { DUST, SHARD } = await import('../lib/vehicle-fx.js');

const added = [], P = { i: 0, add(kind, x, y, z, vx, vy, vz, size, life, col, a, grow, room) { const p = { on: true, kind, x, y, z, size, life, age: 0, a, seed: Math.random(), room }; added.push(p); return p; } };
let below = false;
const watchers = [];
const ctx = { scene: new THREE.Scene(), quality: 2, geo: { height: () => 0, below: () => below ? { floor: () => -4, particleCeiling: () => -1.5 } : null, floor: () => 0 }, curated: { watch: f => watchers.push(f) } };
const fx = blastFX(ctx, P);
const of = k => added.filter(p => p.kind === k);

assert.ok(fx.cloud(0, 1.5, 0, 0, 1));
assert.equal(of(DUST).length, 8); assert.ok(of(DUST).every(p => p.size >= .5 && p.size <= .75 && p.a <= .18 && p.life >= 5 && p.life <= 8 && p.y > .2));
assert.equal(fx.cloud(.5, 1.5, 0, 0, 1), false, 'one hole, one cloud');
for (let i = 0; i < 40; i++) fx.update(.05);
const g = of(SHARD).length; assert.ok(g > 8 && g < 30, 'grains ' + g);
for (let i = 0; i < 20; i++) fx.update(.05);
const later = of(SHARD).length; for (let i = 0; i < 20; i++) fx.update(.05); assert.equal(of(SHARD).length, later, 'grains stop after two seconds');
console.log('ok   eight thin puffs and', later, 'grains for two seconds');
fx.cloud(20, 1.5, 0, 0, 1); const first = fx.clouds[0].parts.map(q => q.p); fx.cloud(40, 1.5, 0, 0, 1);
assert.equal(fx.clouds.length, 2); assert.ok(first.every(p => p.life <= p.age + 1), 'the third cuts the first short');
console.log('ok   never more than two');
for (let i = 0; i < 200; i++) fx.update(.05); assert.equal(fx.clouds.length, 0);
added.length = 0; watchers.forEach(f => f('cut', 5, 2, 0, { nx: 1, nz: 0 })); assert.equal(of(DUST).length, 8, 'hand-made places too');
for (let i = 0; i < 200; i++) fx.update(.05);
added.length = 0; below = true; assert.ok(fx.cloud(0, -3, 0, 0, 1)); assert.ok(added.every(p => p.room), 'in the room'); below = false;
for (let i = 0; i < 200; i++) fx.update(.05);
added.length = 0; ctx.quality = 0; assert.equal(fx.cloud(0, 1.5, 0, 0, 1), false); ctx.quality = 1; assert.ok(fx.cloud(0, 1.5, 0, 0, 1)); assert.equal(of(DUST).length, 4);
console.log('ok   by quality, below the street in its room, and from hand-made places');
