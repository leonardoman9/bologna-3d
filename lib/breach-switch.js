// The same goes for the test that opens the ground over a crater (lib/craters.js): one switch for both.
// The test for the ways blown through walls (lib/holes.js) is in every shader of the city, and it throws pixels away:
// with that in them, the GPU can no longer skip what is hidden behind something nearer, even while every wall is whole
// (8–23% of a frame on an M4). So it is compiled in only while there is a hole. The other version of each shader is made
// in advance, a few milliseconds a frame, so that the first wall to go does not stall the game.
import { FrontSide, BackSide, DoubleSide } from 'three';
import { holes } from './holes.js';
import { watchScene, branchOf } from './scene-changes.js';

// City facades have one face only: from inside an opened house one would see the street through a whole wall. While any
// wall is damaged they get a second face, painted as bare plaster by their shaders (lib/facade.js, layers/buildings.js).
const twoSided = (m, on) => {
  if (!m.userData?.inside) return;
  const side = on ? DoubleSide : FrontSide; m.shadowSide = BackSide;
  if (m.side !== side) { m.side = side; m.needsUpdate = true; }
};

const set = (m, whole) => {      // whole: no hole anywhere, leave the test out
  if (whole === (m.defines?.NO_HOLES !== undefined)) return;
  if (whole) m.defines = { ...m.defines, NO_HOLES: '' };
  else { const { NO_HOLES, ...rest } = m.defines; m.defines = rest; }
  m.needsUpdate = true;
};

export function breachSwitch(ctx) {
  const { renderer, scene, camera } = ctx, known = new Map(), queue = [];      // material -> the kinds of object that wear it (each has a shader of its own)
  let whole = true, open = false, age = 0, next = 0, warmWait = 0, bootSwept = false, partial = null;
  const drained = new Set(), drainedBack = new Set();      // objects made ready as they are, and with the other number of faces
  const each = o => Array.isArray(o.material) ? o.material : [o.material];
  // A stand-in object exposing only the eligible materials (NO_BREACH and members left alone): the renderer compile
  // callback reads D.material directly, so filtering the queue list alone would still compile every material of a mesh.
  const filtered = (o, mats) => { const f = Object.create(o); f.material = Array.isArray(o.material) ? mats : mats[0]; return f; };
  // The scan of the scene is spread over frames: walking every object at once took ~4.5 ms twice a second on an i5.
  let scan = null;
  // While the city is whole, what is new is looked at as it is added (lib/scene-changes.js) and the walk over everything
  // only catches swapped materials, slowly. With anything damaged it goes at full pace, as ever: a facade swapped then
  // has to get its second face at once. ctx.diag.scans = false walks as before, to compare (temporary).
  const diag = ctx.diag ||= {}; diag.scans ??= true;
  const added = watchScene(), fresh = [], freshSeen = new Set();
  let damaged = false, rush = false;      // rush: too much was added to follow, walk at full pace until done
  const prune = m => {
    for (let i = queue.length - 1; i >= next; i--) if (queue[i] && queue[i][0] === m) queue.splice(i, 1);
    if (partial) { partial.qs = partial.qs.filter(q => q !== m); if (!partial.qs.length) partial = null; }
  };
  const noteMaterial = (m, kind, object, seen) => {
    if (m.defines?.NO_BREACH !== undefined) return;      // never cut by a way through: keep its shader as it is
    let kinds = known.get(m);
    if (!kinds) { known.set(m, kinds = new Set()); m.addEventListener('dispose', () => { known.delete(m); prune(m); }); }
    // a layer may hook its shader later (craters opening the ground, a cut for a doorway): what was made ready is stale
    else if (kinds.hook !== m.onBeforeCompile) { kinds.clear(); drained.delete(object); drainedBack.delete(object); }
    kinds.hook = m.onBeforeCompile;
    if (!kinds.has(kind)) {
      kinds.add(kind);
      // A material made after boot (a new tile, a place opened later) still needs both variants ready:
      // one of the two may never have been drawn yet, and compiling it at the first blast stalls the frame.
      queue.push([m, object]);
      if (m.userData?.inside) queue.push([m, object, true]);      // a facade gets its second face at the first blow: a shader of its own too
    }
    if (!seen.has(m)) { seen.add(m); set(m, whole); twoSided(m, open); }
  };
  const look = (o, seen) => {
    if (!o.material) return;
    const kind = o.isInstancedMesh ? 'instanced' : o.isBatchedMesh ? 'batched' : o.isSkinnedMesh ? 'skinned' : o.type;
    const mats = o.material;
    if (Array.isArray(mats)) { for (let i = 0; i < mats.length; i++) if (mats[i]) noteMaterial(mats[i], kind, o, seen); }
    else noteMaterial(mats, kind, o, seen);
  };
  const lookFresh = budget => {
    if (added.lost) { added.lost = false; added.length = 0; fresh.length = 0; scan = null; rush = true; return; }
    if (!added.length && !fresh.length) return;
    const t0 = performance.now(); freshSeen.clear();
    while (performance.now() - t0 < budget) {
      if (!fresh.length) { const o = added.pop(); if (!o) break; if (branchOf(o, scene)) fresh.push(o); continue; }
      const o = fresh.pop(); look(o, freshSeen);
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) fresh.push(ch[i]);
    }
  };
  const scanStep = budget => {
    const t0 = performance.now();
    if (!scan) scan = { stack: [scene], seen: new Set() };
    const { stack, seen } = scan;
    while (stack.length && performance.now() - t0 < budget) {
      const o = stack.pop();
      look(o, seen);
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) stack.push(ch[i]);
    }
    if (!stack.length) { scan = null; rush = false; }
  };
  const sweep = () => { scan = { stack: [scene], seen: new Set() }; scanStep(Infinity); };
  // the other number of faces than now, and back
  const turn = (qs, back) => { if (back) for (const q of qs) { q.side = q.side === DoubleSide ? FrontSide : DoubleSide; q.needsUpdate = true; } };
  // The version with the test: its programs are asked for (nothing is drawn with them), then the material is put back.
  // renderer.compile() takes anything that can be walked through: here, the next few of the queue. A material that is
  // never cut (NO_BREACH) is left alone, an object with several materials is compiled once per drain, and the budget is
  // checked before each compile so a slow compile cannot also pay for the second variant in the same frame.
  const compileFew = { traverseVisible() {}, traverse(compile) {
    const t0 = performance.now(), budget = ctx.bootDone ? 1.5 : 3;
    for (;;) {
      if (partial) {
        if (performance.now() - t0 >= budget) break;
        const { o, qs, back } = partial; partial = null;
        const live = qs.filter(q => known.has(q));
        if (live.length) {
          turn(live, back);
          for (const q of live) set(q, false);
          try { compile(filtered(o, live)); } catch {}
          for (const q of live) set(q, whole);
          turn(live, back);
        }
        (back ? drainedBack : drained).add(o); continue;
      }
      if (next >= queue.length) { queue.length = 0; next = 0; drained.clear(); drainedBack.clear(); break; }
      if (performance.now() - t0 >= budget) break;
      const [m, o, back] = queue[next]; queue[next] = null; next++;
      const done = back ? drainedBack : drained;
      if (!m || !o || !known.has(m) || done.has(o)) continue;
      const qs = each(o).filter(q => q && q.defines?.NO_BREACH === undefined && known.has(q) && (!back || q.userData?.inside));
      if (!qs.length) continue;
      // Make both variants ready: without the hole test and with it. Only the eligible materials of o are compiled.
      const obj = filtered(o, qs);
      turn(qs, back);
      for (const q of qs) set(q, true);
      try { compile(obj); } catch {}
      if (performance.now() - t0 >= budget) {
        for (const q of qs) set(q, whole);
        turn(qs, back);
        partial = { o, qs: qs.filter(q => known.has(q)), back };      // the second variant waits for the next call
        break;
      }
      for (const q of qs) set(q, false);
      try { compile(obj); } catch {}
      for (const q of qs) set(q, whole);
      turn(qs, back);
      done.add(o);
    }
  } };
  const warm = () => {
    const target = renderer.getRenderTarget(); renderer.setRenderTarget(ctx.sceneTarget?.() ?? null);
    try { renderer.compile(compileFew, camera, scene); } finally { renderer.setRenderTarget(target); }
  };
  sweep();
  return Object.assign(dt => {
    const now = !holes.length && !ctx.craters?.list.length;
    if (now !== whole) { whole = now; for (const m of known.keys()) set(m, whole); }
    let hurt = !now || !!ctx.damageStore?.anyDamage?.();
    // inside a hall that draws its own shell (San Petronio) the second face of the city shell would hang below its vaults
    const own = ctx.ownShell; if (hurt && own) for (let i = 0; i < own.length; i++) if (own[i](camera.position.x, camera.position.z)) { hurt = false; break; }
    if (hurt !== open) { open = hurt; for (const m of known.keys()) twoSided(m, open); }
    const lean = diag.scans !== false && ctx.bootDone;
    if (lean) lookFresh(.3); else { added.length = 0; added.lost = false; }
    // the first damage: walk again from the top, whatever the slow walk had already passed
    const bad = !now || hurt; if (bad && !damaged && lean) scan = null; damaged = bad;
    scanStep(!ctx.bootDone ? .6 : !lean || rush || bad ? .3 : .05);
    if ((age += dt) > 4 && (next < queue.length || partial)) {
      // After boot, make the missing variants ready a few at a time, without hitching the frame that is being played.
      if (!ctx.bootDone) warm();
      else if ((warmWait += dt) > .08) { warmWait = 0; warm(); }
    } else warmWait = 0;
  }, { pending: () => {
    // The boot asks this once all late layers and timers are in: look over everything they added, so no material
    // misses its warm-up before the boot is called done.
    if (!ctx.bootDone && !bootSwept) { bootSwept = true; sweep(); }
    return queue.length - next + (partial ? 1 : 0);
  } });
}
