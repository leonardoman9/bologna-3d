// Shared stateless materials. Many layers build the same plain material over and over (one per box, per street, per
// room). A material kept here is created once from a key that names its type, colour and every option that changes its
// shader or look, and is handed out again to every caller with the same key.
// Only materials that are never changed after creation belong in the cache: no envMap/reflect, no per-object
// onBeforeCompile/uniform, no holes/weather mutation, no colour/opacity/needsUpdate changed per mesh or per frame.
import * as THREE from 'three';

const cache = new Map();

// Generic cache: make() runs only the first time a key is asked for.
export function cachedMaterial(key, make) {
  let m = cache.get(key);
  if (!m) { m = make(); cache.set(key, m); }
  return m;
}

const colorKey = c => typeof c === 'string' || typeof c === 'number' ? String(c) : c?.isColor ? '#' + c.getHexString() : String(c);
const optionsKey = o => !o ? '' : JSON.stringify(o, Object.keys(o).sort());

export function lambert(color, options = {}) {
  const key = `lambert:${colorKey(color)}:${optionsKey(options)}`;
  return cachedMaterial(key, () => new THREE.MeshLambertMaterial({ color, ...options }));
}

export function basic(color, options = {}) {
  const key = `basic:${colorKey(color)}:${optionsKey(options)}`;
  return cachedMaterial(key, () => new THREE.MeshBasicMaterial({ color, ...options }));
}

export function standard(color, options = {}) {
  const key = `standard:${colorKey(color)}:${optionsKey(options)}`;
  return cachedMaterial(key, () => new THREE.MeshStandardMaterial({ color, ...options }));
}
