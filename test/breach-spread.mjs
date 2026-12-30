// node test/breach-spread.mjs — a registration spread over frames is finished by whoever looks at the walls or damages them.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const { damageStore } = await import('../lib/breach-store.js');

const store = damageStore({});
const wall = i => store.register({ a: [i * 10, 0], b: [i * 10 + 8, 0], owners: ['b' + i], y0: 0, y1: 6 });
function* job(from, n, log) { for (let i = from; i < from + n; i++) { wall(i); log?.push(i); assert.ok(store.peek(i * 10 + 4, 0, 1).length, 'a registration looks without finishing itself'); store.near(i * 10 + 4, 0, 1); yield; } }
const count = () => store.all().length;

let it = store.spread(job(0, 5)); it.next();
assert.equal(count(), 1, 'one step, one wall');
assert.equal(store.peek(44, 0, 1).length, 0, 'peek finishes nothing');
assert.equal(store.near(44, 0, 1).length, 1, 'near finishes the registration first');
assert.equal(count(), 5);
assert.equal(it.next().done, true, 'the owner of the job sees it finished');

it = store.spread(job(5, 5)); it.next();
store.commit(null);
assert.equal(count(), 10, 'a blow finishes the registration first');

it = store.spread(job(10, 5)); it.next(); it.return();
store.settle();
assert.equal(count(), 11, 'a dropped job is not run again');
console.log('ok   breach-spread');

// a job that says where it stands is left alone by whoever asks far from it
{ const far = store.spread(job(1000, 3), [10000, -5, 10030, 5]); far.next(); const n = count();
  store.near(0, 0, 5); assert.equal(count(), n, 'a question far away finishes nothing'); store.near(10018, 0, 1); assert.equal(count(), n + 2, 'one close by finishes it'); }
{ const hit = store.spread(job(2000, 3), [20000, -5, 20030, 5]); hit.next(); const n = count();
  store.commit({ hit: { x: 0, z: 0 } }); assert.equal(count(), n); store.commit({ hit: { x: 20004, y: 1, z: 0 } }); assert.ok(count() > n, 'a blow close by finishes it'); }
console.log('ok   breach-spread by place');
