// The same goes for the test that opens the ground over a crater (lib/craters.js): one switch for both.
// The test for the ways blown through walls (lib/holes.js) is in every shader of the city, and it throws pixels away:
// with that in them, the GPU can no longer skip what is hidden behind something nearer, even while every wall is whole
// (8–23% of a frame on an M4). So it is compiled in only while there is a hole. The other version of each shader is made
// in advance, a few milliseconds a frame, so that the first wall to go does not stall the game.
import { holes } from './holes.js';

const set = (m, whole) => {      // whole: no hole anywhere, leave the test out
  if (whole === (m.defines?.NO_HOLES !== undefined)) return;
  if (whole) m.defines = { ...m.defines, NO_HOLES: '' };
  else { const { NO_HOLES, ...rest } = m.defines; m.defines = rest; }
  m.needsUpdate = true;
};

export function breachSwitch(ctx) {
  const { renderer, scene, camera } = ctx, known = new Map(), queue = [];      // material -> the kinds of object that wear it (each has a shader of its own)
  let whole = true, age = 0, next = 0, warmWait = 0, bootSwept = false;
  const each = o => Array.isArray(o.material) ? o.material : [o.material];
  // The scan of the scene is spread over frames: walking every object at once took ~4.5 ms twice a second on an i5.
  let scan = null;
  const noteMaterial = (m, kind, object, seen) => {
    if (m.defines?.NO_BREACH !== undefined) return;      // never cut by a way through: keep its shader as it is
    let kinds = known.get(m);
    if (!kinds) { known.set(m, kinds = new Set()); m.addEventListener('dispose', () => known.delete(m)); }
    if (!kinds.has(kind)) {
      kinds.add(kind);
      // A material made after boot (a new tile, a place opened later) still needs both variants ready:
      // one of the two may never have been drawn yet, and compiling it at the first blast stalls the frame.
      queue.push([m, object]);
    }
    if (!seen.has(m)) { seen.add(m); set(m, whole); }
  };
  const scanStep = budget => {
    const t0 = performance.now();
    if (!scan) scan = { stack: [scene], seen: new Set() };
    const { stack, seen } = scan;
    while (stack.length && performance.now() - t0 < budget) {
      const o = stack.pop();
      if (o.material) {
        const kind = o.isInstancedMesh ? 'instanced' : o.isBatchedMesh ? 'batched' : o.isSkinnedMesh ? 'skinned' : o.type;
        const mats = o.material;
        if (Array.isArray(mats)) { for (let i = 0; i < mats.length; i++) if (mats[i]) noteMaterial(mats[i], kind, o, seen); }
        else noteMaterial(mats, kind, o, seen);
      }
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) stack.push(ch[i]);
    }
    if (!stack.length) scan = null;
  };
  const sweep = () => { scan = { stack: [scene], seen: new Set() }; scanStep(Infinity); };
  // The version with the test: its programs are asked for (nothing is drawn with them), then the material is put back.
  // renderer.compile() takes anything that can be walked through: here, the next few of the queue.
  const compileFew = { traverseVisible() {}, traverse(compile) {
    const t0 = performance.now(), budget = ctx.bootDone ? 1.5 : 3;
    while (next < queue.length && performance.now() - t0 < budget) {
      const [m, o] = queue[next]; next++;
      if (!known.has(m)) continue;
      const qs = each(o);
      // Make both variants ready: without the hole test and with it. A material first met while there are holes
      // (or one that was never drawn yet) has only one of the two, and the other would compile at a bad moment.
      for (const q of qs) set(q, true);
      try { compile(o); } catch {}
      for (const q of qs) set(q, false);
      try { compile(o); } catch {}
      for (const q of qs) set(q, whole);
    }
    if (next === queue.length) queue.length = next = 0;
  } };
  const warm = () => {
    const target = renderer.getRenderTarget(); renderer.setRenderTarget(ctx.sceneTarget?.() ?? null);
    try { renderer.compile(compileFew, camera, scene); } finally { renderer.setRenderTarget(target); }
  };
  sweep();
  return Object.assign(dt => {
    const now = !holes.length && !ctx.craters?.list.length;
    if (now !== whole) { whole = now; for (const m of known.keys()) set(m, whole); }
    scanStep(ctx.bootDone ? .3 : .6);
    if ((age += dt) > 4 && next < queue.length) {
      // After boot, make the missing variants ready a few at a time, without hitching the frame that is being played.
      if (!ctx.bootDone) warm();
      else if ((warmWait += dt) > .08) { warmWait = 0; warm(); }
    } else warmWait = 0;
  }, { pending: () => {
    // The boot asks this once all late layers and timers are in: look over everything they added, so no material
    // misses its warm-up before the boot is called done.
    if (!ctx.bootDone && !bootSwept) { bootSwept = true; sweep(); }
    return queue.length - next;
  } });
}
