// A completed tower cut only needs to be applied to subsequently attached objects.
// Discover each subtree once, preserving the cursor across frames instead of restarting
// at the root. Geometry replacements can explicitly enqueue the affected mesh again.
export function towerRecutQueue(scene, camera, cut) {
  const pending = new Set(), watched = new WeakSet();
  let active = false, running = null;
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
    pending.clear(); running = null;
  }
  // cut(object) may return an iterator (a generator doing the cut in slices): it is advanced across updates,
  // within the same budget, and the object stays pending until it has finished.
  function update(budget = .5) {
    if (!pending.size) return;
    const end = performance.now() + budget; let first = true;
    for (;;) {
      if (running) {
        let r; try { r = running.next(); } catch { r = { done: true }; }
        first = false;
        if (!r.done) { if (performance.now() >= end) break; continue; }
        const object = running.object; running = null; pending.delete(object);
        for (const child of object.children) enqueue(child);
        if (performance.now() >= end) break;
        continue;
      }
      if (!pending.size || (!first && performance.now() >= end)) break;
      const object = pending.values().next().value;
      if (!attached(object)) { pending.delete(object); first = false; continue; }
      if (!watched.has(object)) {
        watched.add(object);
        object.addEventListener('childadded', added);
        object.addEventListener('towergeometrychanged', changed);
      }
      let job;
      if (object.isMesh) { try { job = cut(object); } catch { job = null; } }
      first = false;
      if (job && typeof job.next === 'function') { running = job; running.object = object; continue; }
      pending.delete(object);
      for (const child of object.children) enqueue(child);
      if (performance.now() >= end) break;
    }
  }
  return { scan, clear, update, enqueue, get pending() { return pending.size; } };
}

// Small budgeted queue for deferred, non-critical damage work. One job per owner; repeated schedules with a newer
// generation coalesce into one re-run after the current pass (older generations are ignored). Each factory returns an
// iterator (generator) doing the work in slices. cancel(owner) drops pending or running work. update() runs until the
// budget is spent (and always advances at least one step while something is pending), so eventual completion needs
// only update() to keep being called; nothing runs while paused and there is no backlog to replay.
export function workQueue(budgetMs = 2, now = () => performance.now()) {
  const jobs = new Map(), order = [];
  function schedule(owner, gen, factory) {
    const j = jobs.get(owner);
    if (j) {
      if (gen <= j.gen) return false;
      j.gen = gen; j.factory = factory;
      if (j.iter) j.rerun = true; else j.iter = null;
      return true;
    }
    jobs.set(owner, { owner, gen, factory, iter: null, rerun: false });
    order.push(owner); return true;
  }
  function cancel(owner) {
    if (!jobs.has(owner)) return false;
    jobs.delete(owner); const i = order.indexOf(owner); if (i >= 0) order.splice(i, 1); return true;
  }
  function clear() { jobs.clear(); order.length = 0; }
  function update() {
    if (!order.length) return { pending: 0, ran: 0 };
    const end = now() + budgetMs; let ran = 0;
    do {
      const owner = order[0], j = jobs.get(owner);
      if (!j) { order.shift(); continue; }
      if (!j.iter) {
        try { j.iter = j.factory(j.gen); } catch { j.iter = null; jobs.delete(owner); order.shift(); continue; }
      }
      let r;
      try { r = j.iter.next(); } catch { r = { done: true }; }
      ran++;
      if (r.done) {
        if (j.rerun && jobs.get(owner) === j) { j.rerun = false; j.iter = null; continue; }
        jobs.delete(owner); order.shift();
      }
    } while (order.length && now() < end);
    return { pending: jobs.size, ran };
  }
  return { schedule, cancel, update, clear, get pending() { return jobs.size; }, get running() { return order.length ? order[0] : null; }, genOf: o => jobs.get(o)?.gen };
}
