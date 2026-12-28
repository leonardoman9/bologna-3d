// Makes something ready to be drawn while nothing happens, so that its first appearance does not stall a frame.
// compileAsync() alone builds the programs but not the GPU's pipelines, nor the shadow pass: those are made at the first
// real draw. So stand-ins with the same geometry and materials are drawn for two frames, far under the ground where
// nobody sees them. The originals are never touched: their layers hide and show them every frame.
import * as THREE from 'three';
const frame = () => new Promise(r => requestAnimationFrame(r));

// A tiny geometry carrying the same attribute layout as the original: the same program is drawn without walking all its
// vertices. Used for the variants of the city's own materials (lib/breach-switch.js), which can be large merged meshes.
function tinyGeometry(src) {
  if (!src || Object.values(src.attributes || {}).some(a => a.isInterleavedBufferAttribute)) return src;
  if (Object.keys(src.morphAttributes || {}).length) return src;
  const g = new THREE.BufferGeometry();
  for (const name in src.attributes) {
    const a = src.attributes[name], arr = new a.array.constructor(3 * a.itemSize);
    for (let v = 0; v < 3; v++) for (let c = 0; c < a.itemSize; c++) arr[v * a.itemSize + c] = a.array[c] || 0;
    g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  if (src.index) g.setIndex([0, 1, 2]);
  return g;
}

function standIn(o, material = o.material, tiny = false) {
  if (o.isBatchedMesh) return null;                         // batched draws take a different program shape: left to renderer.compile()
  let g = tiny ? tinyGeometry(o.geometry) : o.geometry, mesh;
  if (o.isInstancedMesh) {
    mesh = new THREE.InstancedMesh(g, material, 1);
    if (o.instanceColor) mesh.setColorAt(0, new THREE.Color());
  } else {
    if (g.isInstancedBufferGeometry) {                      // nothing to draw would mean nothing made ready: draw one
      const one = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) one.setAttribute(k, g.attributes[k]); one.setIndex(g.index); one.instanceCount = 1; g = one;
    }
    mesh = o.isSkinnedMesh ? new THREE.SkinnedMesh(g, material) : new THREE.Mesh(g, material);
    if (o.isSkinnedMesh) {
      if (o.skeleton) mesh.bind(o.skeleton, new THREE.Matrix4());   // identity bind keeps it near its local origin, then the group moves it under ground
      else mesh.bindMode = o.bindMode;
    }
  }
  mesh.castShadow = o.castShadow; mesh.receiveShadow = o.receiveShadow; mesh.renderOrder = o.renderOrder; mesh.frustumCulled = false;
  return mesh;
}

// A material with the same program and options, but its own defines/version: used to draw the hole variant without
// touching the material the city wears (lib/breach-switch.js) and to silence effects during their warm-up. Built-in
// materials are cloned; ShaderMaterials are copied shallowly so uniform textures (render targets included) are shared
// and never cloned.
export function sameMaterial(m) {
  let c;
  if (m.isShaderMaterial || m.isRawShaderMaterial) {
    c = new m.constructor();
    for (const k of Object.keys(m)) if (k !== 'id' && k !== 'uuid' && k !== 'version' && k !== 'name') c[k] = m[k];
  } else c = m.clone();
  if (Object.hasOwn(m, 'onBeforeCompile')) c.onBeforeCompile = m.onBeforeCompile;
  if (Object.hasOwn(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey;
  c.defines = m.defines ? { ...m.defines } : undefined;
  c.userData = m.userData;
  return c;
}

// One warm-up at a time per context: effects begin life in a row a few seconds after loading and should not all draw
// their stand-ins in the same two frames. Queued work still resolves in order; a failure never blocks the queue.
const lanes = new WeakMap();
function enqueue(ctx, task) {
  let q = lanes.get(ctx); if (!q) lanes.set(ctx, q = { busy: false, list: [] });
  return new Promise(resolve => {
    q.list.push({ task, resolve });
    if (q.busy) return; q.busy = true;
    (async () => {
      while (q.list.length) {
        const job = q.list.shift();
        try { job.resolve(await job.task()); } catch { job.resolve(); }
        if (q.list.length) await frame();
      }
      q.busy = false;
    })();
  });
}

// object: one Object3D, or an array of them (each traversed). opts: { material(m) -> material to draw with, tiny, shadows }
async function warm(ctx, object, opts = {}) {
  // Stand-ins are only useful while the game is drawing: before the loop starts (ctx.fps is still 0) nobody would
  // render those two frames. Wait for the first frames, then carry on; a context without fps (tests) goes straight on.
  if (ctx.fps === 0) { const end = performance.now() + 30000; while (ctx.fps === 0 && performance.now() < end) await frame(); }
  const { renderer, camera, scene } = ctx, group = new THREE.Group(), remap = opts.material, owned = [];
  const add = o => {
    if (!o || !o.isMesh || !o.geometry) return;
    let m = remap ? remap(o.material) : o.material;
    const s = standIn(o, m, !!opts.tiny); if (!s) return;
    if (opts.shadows === false) s.castShadow = false;
    if (opts.tiny && s.geometry !== o.geometry) owned.push(s.geometry);
    group.add(s);
  };
  if (Array.isArray(object)) { for (const o of object) o?.traverse(add); }
  else if (object) object.traverse(add);
  if (!group.children.length) return Promise.resolve();
  group.position.y = -1000; scene.add(group);
  let compiled = null; try { compiled = renderer.compileAsync?.(group, camera, scene); } catch { /* made at the draw below instead */ }      // the programs are asked for at once
  group.visible = false;
  return (async () => {
    try { await compiled; } catch { /* made at the draw below instead */ }
    group.visible = true; if (group.children.some(m => m.castShadow)) ctx.shadowsDirty = true;
    await frame(); await frame();
    scene.remove(group); for (const m of group.children) if (m.isInstancedMesh) m.dispose();
    for (const g of owned) g.dispose();
  })();
}

export function prewarm(ctx, object, opts) {
  const p = enqueue(ctx, () => warm(ctx, object, opts));
  return opts?.boot !== false && typeof ctx?.trackBoot === 'function' ? ctx.trackBoot(p) : p;
}

// Deferred work tied to the boot: when ctx.defer exists (main.js) the timer and whatever `fn` returns are waited for
// before bootDone; without it (tests, Node) it is a plain timer.
export function deferBoot(ctx, ms, fn) {
  return typeof ctx?.defer === 'function' ? ctx.defer(ms, fn) : setTimeout(fn, ms);
}

// Deferred warm-up in a moment of rest: `objects` may be an object, an array, or a function returning either (so that
// textures and canvases made lazily are built only when the moment comes, never during loading).
export function prewarmLater(ctx, objects, delay = 0) {
  let done = false;
  const run = () => {
    if (done) return; done = true;
    let list; try { list = typeof objects === 'function' ? objects() : objects; } catch { return; }
    const jobs = [];
    const go = v => { if (Array.isArray(v)) v.forEach(go); else if (v) jobs.push(prewarm(ctx, v)); };
    go(list);
    return jobs.length ? Promise.allSettled(jobs) : undefined;
  };
  const idle = () => typeof requestIdleCallback === 'function'
    ? new Promise(resolve => requestIdleCallback(() => resolve(run()), { timeout: 800 }))
    : new Promise(resolve => setTimeout(() => resolve(run()), 16));
  return deferBoot(ctx, delay, idle);
}
