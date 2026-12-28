import assert from 'node:assert/strict';
import { CrowdLOD } from '../lib/crowd-lod.js';

const crowd = new CrowdLOD(2);
const a = crowd.acquire(), b = crowd.acquire();
assert.equal(crowd.acquire(), null);
a.x = 16; a.z = 0;
b.x = 8; b.z = 0;
crowd.rebuild();
assert.equal(crowd.raycast(0, 1, 0, 1, 0, 0, 120).actor, b);
assert.equal(crowd.raycast(0, 3, 0, 1, 0, 0, 120).actor, null);
assert.equal(crowd.raycast(0, 1, 0, 1, 0, 0, 5).actor, null);
assert.equal(crowd.release(b), true);
assert.equal(crowd.release(b), false);
assert.equal(crowd.raycast(0, 1, 0, 1, 0, 0, 120).actor, a);
assert.equal(crowd.acquire(), b);
assert.equal(b.generation, 2);
console.log('Crowd LOD spatial index: OK');
