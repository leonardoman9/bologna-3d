// Joins non-indexed geometries that carry the same attributes into one, so a static model costs a single draw call.
import * as THREE from 'three';
export function merge(list) {
  const g = new THREE.BufferGeometry();
  for (const name of Object.keys(list[0].attributes)) {
    const size = list[0].attributes[name].itemSize, data = new Float32Array(list.reduce((n, q) => n + q.attributes[name].array.length, 0));
    let at = 0; for (const q of list) { data.set(q.attributes[name].array, at); at += q.attributes[name].array.length; }
    g.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  for (const q of list) q.dispose();
  return g;
}
