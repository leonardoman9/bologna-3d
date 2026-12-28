// Run without a browser: verify deferred traversal, streaming, rebuild and mend.
import assert from 'node:assert/strict';
import { towerRecutQueue } from '../lib/tower-recut-queue.js';

class Object3D {
  constructor(isMesh = false) { this.isMesh = isMesh; this.children = []; this.parent = null; this.listeners = new Map(); }
  add(child) { if (child.parent) child.parent.remove(child); this.children.push(child); child.parent = this; this.dispatchEvent({ type: 'childadded', child }); }
  remove(child) { this.children.splice(this.children.indexOf(child), 1); child.parent = null; }
  addEventListener(type, callback) { this.listeners.set(type, callback); }
  dispatchEvent(event) { this.listeners.get(event.type)?.({ ...event, target: this }); }
}
const scene = new Object3D(), camera = new Object3D(), group = new Object3D(), a = new Object3D(true), hidden = new Object3D(true);
scene.add(group); group.add(a); scene.add(camera); camera.add(hidden);
const cut = [], q = towerRecutQueue(scene, camera, mesh => cut.push(mesh));
function drain() { for (let i = 0; q.pending && i < 100; i++) q.update(0); assert.equal(q.pending, 0); }
q.scan(); drain(); assert.deepEqual(cut, [a]);
for (let i = 0; i < 1000; i++) q.update();
assert.deepEqual(cut, [a], 'settled scene never scanned again');
const tile = new Object3D(), b = new Object3D(true); tile.add(b); scene.add(tile); drain(); assert.deepEqual(cut, [a, b]);
const c = new Object3D(true); tile.add(c); drain(); assert.deepEqual(cut, [a, b, c]);
b.dispatchEvent({ type: 'towergeometrychanged' }); drain(); assert.deepEqual(cut, [a, b, c, b]);
const removed = new Object3D(true); scene.add(removed); scene.remove(removed); drain(); assert.deepEqual(cut, [a, b, c, b]);
q.clear(); const d = new Object3D(true); scene.add(d); drain(); assert.equal(cut.length, 4);
q.scan(); drain(); assert.deepEqual(new Set(cut.slice(4)), new Set([a, b, c, d]));
console.log('ok: deferred recut, idle, streamed/nested meshes, rebuild, removal, mend and next collapse');
