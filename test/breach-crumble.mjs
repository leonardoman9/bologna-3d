// What holes leave of a wall too thin or hanging falls with them; what can stand stays.
//   node test/breach-crumble.mjs
import assert from 'node:assert/strict';
import { crumble } from '../lib/breach-crumble.js';

const box = (u0, y0, u1, y1) => ({ polygon: [[u0, y0], [u1, y0], [u1, y1], [u0, y1]] });
const inBox = (list, u, y) => list.some(o => { const [p, , q] = o.polygon; return u >= p[0] && u <= q[0] && y >= p[1] && y <= q[1]; });

// two holes with a 12 cm strip between them from floor to ceiling
let c = crumble([box(.5, 0, 1.94, 3), box(2.06, 0, 3.5, 3)], 5, 0, 3);
for (const y of [.1, 1.5, 2.9]) assert.ok(inBox(c, 2, y), 'the strip falls at y ' + y);
assert.ok(!inBox(c, .2, 1.5) && !inBox(c, 4.5, 1.5), 'the wall on either side stays');
// a pier half a metre wide stands
assert.equal(crumble([box(.5, 0, 1.7, 3), box(2.3, 0, 3.5, 3)], 5, 0, 3).length, 0);
// a lump with nothing holding it falls, however big
c = crumble([box(.5, .5, 3.5, 1.2), box(.5, 2, 3.5, 2.8), box(.5, 1.2, 1.6, 2), box(2.4, 1.2, 3.5, 2)], 5, 0, 3);
assert.ok(inBox(c, 2, 1.6), 'the island falls');
// a lintel and a ragged tooth stay; a door of the plan alone breaks nothing
assert.equal(crumble([box(1, 0, 3, 2.3)], 5, 0, 3).length, 0);
assert.equal(crumble([{ ...box(1, 0, 1.9, 2.1), door: true }, { ...box(2, 0, 2.9, 2.1), door: true }], 5, 0, 3).length, 0);
// a sliver against the end of a partition falls; against the corner of a house it is held
assert.ok(crumble([box(.12, 0, 2, 3)], 5, 0, 3).length > 0);
assert.equal(crumble([box(.12, 0, 2, 3)], 5, 0, 3, true).length, 0);
console.log('ok   slivers and hanging pieces fall, piers and lintels stand');
