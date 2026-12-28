// The same goes for the test that opens the ground over a crater (lib/craters.js): one switch for both.
// The test for the ways blown through walls (lib/holes.js) is in every shader of the city, and it throws pixels away:
// with that in them, the GPU can no longer skip what is hidden behind something nearer, even while every wall is whole
// (8–23% of a frame on an M4). So it is compiled in only while there is a hole. The other version of each shader is made
// in advance, a few milliseconds a frame, so that the first wall to go does not stall the game.
import { holes } from './holes.js';
import { prewarm, sameMaterial } from './prewarm.js';

const set = (m, whole) => {      // whole: no hole anywhere, leave the test out
  if (whole === (m.defines?.NO_HOLES !== undefined)) return;
  if (whole) m.defines = { ...m.defines, NO_HOLES: '' };
  else { const { NO_HOLES, ...rest } = m.defines; m.defines = rest; }
  m.needsUpdate = true;
};

export function breachSwitch(ctx) {
  const { renderer, scene, camera } = ctx, known = new Map(), queue = [];      // material -> the kinds of object that wear it (each has a shader of its own)
  const pipeQueue = [], variants = new Map();                                  // entries whose program is built, waiting for a real draw; material -> hole-variant copy
  let whole = true, since = 0, age = 0, next = 0, pipeNext = 0, pipesBusy = false;
  const each = o => Array.isArray(o.material) ? o.material : [o.material];
  const seenMaterials = new Set();
  const sweep = () => {
    scene.traverse(o => {
      if (!o.material) return;
      const kind = o.isInstancedMesh ? 'instanced' : o.isBatchedMesh ? 'batched' : o.isSkinnedMesh ? 'skinned' : o.type;
      const materials = o.material;
      if (Array.isArray(materials)) {
        for (const m of materials) noteMaterial(m, kind, o);
      } else noteMaterial(materials, kind, o);
    });
    seenMaterials.clear();
  };
  function noteMaterial(m, kind, object) {
    let kinds = known.get(m);
    if (!kinds) { known.set(m, kinds = new Set()); m.addEventListener('dispose', () => known.delete(m)); }
    if (!kinds.has(kind)) { kinds.add(kind); if (m.defines?.NO_BREACH === undefined) queue.push([m, object]); }
    if (!seenMaterials.has(m)) { seenMaterials.add(m); set(m, whole); }
  }
  // The version with the test: its programs are asked for (nothing is drawn with them), then the material is put back.
  // renderer.compile() takes anything that can be walked through: here, the next few of the queue.
  const few = { traverseVisible() {}, traverse(compile) {
    for (const t0 = performance.now(); next < queue.length && performance.now() - t0 < 3; next++) {
      const [m, o] = queue[next]; if (!known.has(m)) continue;
      for (const q of each(o)) set(q, false);
      try { compile(o); } finally { for (const q of each(o)) set(q, true); }
      pipeQueue.push([m, o]);
    }
    if (next === queue.length) queue.length = next = 0;
  } };
  const warm = () => {
    const target = renderer.getRenderTarget(); renderer.setRenderTarget(ctx.sceneTarget?.() ?? null);
    try { renderer.compile(few, camera, scene); } finally { renderer.setRenderTarget(target); }
  };
  // A copy of the material with NO_HOLES taken out: it produces the same program key as the material itself will once
  // set(false) is called, but the city keeps wearing the whole-walled version all along. Copies are kept alive (their
  // program is shared by cache key) until the original is disposed.
  function variant(m) {
    if (Array.isArray(m)) return m.map(variant);
    if (!m || m.isMaterial !== true) return m;
    let c = variants.get(m); if (c) return c;
    try {
      c = sameMaterial(m);
      if (c.defines) delete c.defines.NO_HOLES;
    } catch { c = m; }
    variants.set(m, c);
    m.addEventListener?.('dispose', () => { variants.delete(m); if (c !== m) c.dispose(); });
    return c;
  }
  // Drawing the stand-ins (far underground, tiny geometry, no shadow pass) makes the GPU pipeline too: compiling the
  // program is not enough on its own (lib/prewarm.js). A few at a time through the shared queue, never during a load.
  const warmPipes = () => {
    const take = [];
    while (take.length < 24 && pipeNext < pipeQueue.length) {
      const [m, o] = pipeQueue[pipeNext++]; if (!known.has(m) || !o.parent || o.isBatchedMesh || Array.isArray(o.material)) continue;
      take.push(o);
    }
    if (pipeNext === pipeQueue.length) pipeQueue.length = pipeNext = 0;
    if (!take.length) return;
    pipesBusy = true;
    // not part of bootDone: this queue keeps refilling as late layers add materials and is drained during play
    prewarm(ctx, take, { material: variant, tiny: true, shadows: false, boot: false }).finally(() => { pipesBusy = false; });
  };
  sweep();
  return Object.assign(dt => {
    const now = !holes.length && !ctx.craters?.list.length;
    if (now !== whole) { whole = now; for (const m of known.keys()) set(m, whole); }
    if ((since += dt) > .5) { since = 0; sweep(); }
    if (whole && (age += dt) > 4) {
      if (next < queue.length) warm();
      else if (!pipesBusy && pipeNext < pipeQueue.length) warmPipes();
    }
  }, { pending: () => queue.length - next + pipeQueue.length - pipeNext + Number(pipesBusy) });
}
