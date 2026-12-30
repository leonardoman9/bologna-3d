// No lip left under a hole one fits through (lib/breach-crumble.js): the same rule cuts what is drawn and what stops.
import assert from 'node:assert/strict';
import { crumble } from '../lib/breach-crumble.js';

const results = [];
const check = (name, fn) => {
  try { fn(); results.push(true); console.log('ok  ', name); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.message || e).split('\n')[0]); }
};
const hole = (u0, u1, v0, v1) => ({ kind: 'opening', through: true, polygon: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
// is (u, y) broken away, by the hole or by what fell with it?
const gone = (list, u, y) => list.some(o => { const p = o.polygon, us = p.map(q => q[0]), ys = p.map(q => q[1]); return u > Math.min(...us) && u < Math.max(...us) && y > Math.min(...ys) && y < Math.max(...ys); });
// what a blow leaves: a ragged bottom that comes to a point 33 cm up, so that only its tip reaches the walker
const blow = (u0, v0, v1, w = 1.3) => ({ kind: 'opening', through: true, polygon: [[u0, v0 + .35], [u0 + w * .45, v0], [u0 + w, v0 + .25], [u0 + w * .95, v1], [u0 + w * .05, v1]] });
const wall = (h, floors, y0 = -1.6) => [h, ...crumble([h], 10, y0, 18, true, floors)];

check('a 33 cm lip that would stop a walker falls, down to the floor', () => {
  const l = wall(blow(4, .33, 1.1), [0]);
  for (const u of [4.2, 4.65, 5.1]) for (const y of [.02, .16, .3, .4]) assert.ok(gone(l, u, y), `still standing at u=${u} y=${y}`);
  assert.ok(!gone(l, 3.8, .16) && !gone(l, 5.5, .16), 'the wall beside the hole stays');
  assert.ok(!gone(l, 4.65, 1.3), 'the wall above the hole stays');
});
check('the same on an upper floor, seen from inside', () => {
  const l = wall(blow(4, 3.48, 4.3), [0, 3.15]);
  assert.ok(gone(l, 4.65, 3.2) && gone(l, 4.65, 3.5));
  assert.ok(!gone(l, 4.65, 3.0), 'nothing under that floor');
});
check('a flat low sill that is stepped over, a window sill, a narrow hole and a low vent keep their course', () => {
  assert.ok(!gone(wall(hole(4, 5.3, .35, 1.8), [0]), 4.65, .16), 'walked through as it is');
  assert.ok(!gone(wall(hole(4, 5.3, .8, 1.8), [0]), 4.65, .4), 'sill at 80 cm');
  assert.ok(!gone(wall(blow(4, .33, 1.4, .7), [0]), 4.35, .16), '70 cm wide');
  assert.ok(!gone(wall(blow(4, .33, .85), [0]), 4.65, .16), 'top at 85 cm');
});

console.log(`${results.filter(Boolean).length}/${results.length} checks passed`);
if (results.some(r => !r)) process.exit(1);
