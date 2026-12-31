// What has just been put into the scene, for those who keep a list of it (lib/far-cull.js, lib/breach-switch.js): they
// look at the new branches at once instead of walking the whole city over and over to find them. A material or a geometry
// swapped on a mesh already there is not seen here: each of them still walks the whole scene now and then.
import * as THREE from 'three';

const watchers = [], MOST = 4000;      // beyond this many waiting, the watcher had better walk the whole scene
let patched = false;

export function watchScene() {
  if (!patched) {
    patched = true;
    const add = THREE.Object3D.prototype.add;
    THREE.Object3D.prototype.add = function (object) {
      const out = add.apply(this, arguments);
      // with several arguments add() calls itself once for each
      if (arguments.length === 1 && object?.isObject3D && object.parent === this) for (let i = 0; i < watchers.length; i++) {
        const w = watchers[i];
        if (w.length < MOST) w.push(object); else w.lost = true;
      }
      return out;
    };
  }
  const queue = []; queue.lost = false; watchers.push(queue); return queue;
}

// the top-level branch of the scene an object hangs from, or null if it is not (or no longer) in the scene
export function branchOf(object, scene) {
  let o = object;
  while (o.parent && o.parent !== scene) o = o.parent;
  return o.parent === scene ? o : null;
}
