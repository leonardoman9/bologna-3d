// lib/matrix-sleep.js: the same matrices for what is shown, hidden children left out but never far behind.
import { strict as assert } from 'node:assert';
import * as THREE from '../vendor/three.core.js';
import { sleepHidden } from '../lib/matrix-sleep.js';

const scene = new THREE.Scene(); sleepHidden(scene);
const make = x => { const g = new THREE.Group(), m = new THREE.Object3D(); g.position.x = x; m.position.y = 1; g.add(m); scene.add(g); return g; };
const shown = make(1), off = make(2); off.visible = false;
const x = g => g.children[0].matrixWorld.elements[12];

scene.updateMatrixWorld();
assert.equal(x(shown), 1); assert.equal(x(off), 2, 'a child first seen hidden is updated once');
off.position.x = 5; shown.position.x = 3; scene.updateMatrixWorld();
assert.equal(x(shown), 3); assert.equal(x(off), 2, 'then it sleeps');
for (let i = 0; i < 32; i++) scene.updateMatrixWorld();
assert.equal(x(off), 5, 'and is refreshed within 32 walks');
off.position.x = 7; off.visible = true; scene.updateMatrixWorld();
assert.equal(x(off), 7, 'shown again: up to date in the same walk');
off.visible = false; off.position.x = 9; off.updateMatrixWorld(true);
assert.equal(x(off), 9, 'a call on the child itself does all the work');
const late = make(4); late.visible = false; scene.updateMatrixWorld();
assert.equal(x(late), 4, 'added hidden later: updated at once');
console.log('matrix-sleep ok');
