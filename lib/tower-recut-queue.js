// A completed tower cut only needs to be applied to subsequently attached objects.
// Discover each subtree once, preserving the cursor across frames instead of restarting
// at the root. Geometry replacements can explicitly enqueue the affected mesh again.
export function towerRecutQueue(scene, camera, cut) {
  const pending = new Set(), watched = new WeakSet();
  let active = false;
  const enqueue = object => { if (active && object !== camera) pending.add(object); };
  const added = event => enqueue(event.child);
  const changed = event => enqueue(event.target);
  const attached = object => {
    for (let parent = object; parent; parent = parent.parent) if (parent === scene) return true;
    return false;
  };
  function scan() {
    active = true;
    enqueue(scene);
  }
  function clear() {
    active = false;
    pending.clear();
  }
  function update(budget = .5) {
    if (!pending.size) return;
    const end = performance.now() + budget;
    for (const object of pending) {
      pending.delete(object);
      if (attached(object)) {
        if (!watched.has(object)) {
          watched.add(object);
          object.addEventListener('childadded', added);
          object.addEventListener('towergeometrychanged', changed);
        }
        if (object.isMesh) cut(object);
        for (const child of object.children) enqueue(child);
      }
      if (performance.now() >= end) break;
    }
  }
  return { scan, clear, update, enqueue, get pending() { return pending.size; } };
}
