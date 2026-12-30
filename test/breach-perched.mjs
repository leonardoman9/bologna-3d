// Standing up there (an upper floor, a table) walls stop one just as on the street.
//   node test/breach-perched.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => s === 'three' ? n(new URL('../vendor/three.module.js', import.meta.url).href, c) : n(s, c) });
const { Geo } = await import('../lib/geo.js');
const { perchedStep } = await import('../lib/treads.js');

const geo = new Geo(), open = () => true;
geo.addWall([2, -3], [2, 3], 0, null, 3, 6);      // a partition of the first floor
const walk = y => { let x = 0, z = 0; for (let i = 0; i < 100; i++) [x, z] = perchedStep(geo, x, z, .06, .01, .35, y, open); return x; };
assert.ok(walk(3.55) < 1.66, 'the partition upstairs stops one standing on that floor');
assert.ok(walk(.5) > 4, 'and is not there for one on the ground floor, under it');
let p = [0, 0]; for (let i = 0; i < 100; i++) p = perchedStep(geo, p[0], p[1], .06, 0, .35, 1, a => a < 1);
assert.ok(p[0] < 1, 'a support too high to step onto is not walked into');
console.log('ok   walls stop a perched walker');
