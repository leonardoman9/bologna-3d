// Small things far away still cost a draw call each (posters and trains two kilometres off, seen from Via delle Moline:
// a third of all the calls). What is too small or too far to be made out is not drawn: it is moved to a render layer the
// camera does not look at, so whoever owns it keeps its own say on `visible`.
// Whole branches (rooms, furniture groups, back rooms) are hidden in one go when the eye is far from their bounds: the
// branch is wrapped in a host group so its owner keeps control of the branch's own `visible`, and the host is switched
// with hysteresis (a separate distance to hide and to show again). Nothing here changes what exists in the world.
import * as THREE from 'three';
import { watchScene, branchOf } from './scene-changes.js';

const NEAR = 300, SMALL = 250;      // metres always drawn; beyond, nothing whose radius is under 1/250 of the distance
const DETAIL = ['treni', 'stazione', 'Porta Europa'], REACH = 700, BIG = 25;      // in these, pieces under BIG metres are only drawn from close by (walls and roofs stay)
const PER_FRAME = 400, WALK_MS = .5, SAFETY_MS = .08, FRESH_MS = .3, MEASURE_MS = 1, OFF = 31;      // a render layer nobody's camera looks at
const BEHIND = 25, BACK = 20;      // thick fog: what lies this far beyond where it closes is not drawn; BACK metres nearer before it returns
const JUMP = 12;      // metres in one frame: a teleport

const bounds = new THREE.Box3(), mid = new THREE.Vector3(), dim = new THREE.Vector3(), sphere = new THREE.Sphere(), view = new THREE.Matrix4(), frustum = new THREE.Frustum();

// Tag a branch that may be hidden as a whole when the eye is away from it. opt: { near, far, x?, y?, z?, r?, frustum?,
// margin?, keep? }. Distances are metres outside the branch's bounding sphere: hidden beyond `far`, shown again within
// `near` (far > near gives the hysteresis). Giving x, y, z and r skips measuring the branch (recommended for instanced
// meshes, whose box is not expanded by their instance matrices); otherwise its bounds are measured once, lazily.
// `frustum: true` also hides it while its bounds are outside the camera's view (with `margin` metres of slack).
// `keep()` is asked only when the branch is about to go: returning true keeps it on (e.g. a piece of furniture was moved).
export function zoneCull(ctx, group, opt) {
  const parent = group.parent, at = parent ? parent.children.indexOf(group) : -1;
  const host = new THREE.Group(); host.name = 'zone-cull';
  if (parent) parent.remove(group);
  host.add(group);
  if (parent) {
    parent.add(host);
    const last = parent.children.length - 1;      // keep the place the branch had among its siblings
    if (at >= 0 && at < last) { parent.children.splice(last, 1); parent.children.splice(at, 0, host); }
  }
  const near = Math.max(0, opt.near ?? 0), far = Math.max(near + .5, opt.far ?? near + 1);
  (ctx.zoneCulls ||= []).push({ host, group, near, far, x: opt.x, y: opt.y, z: opt.z, r: opt.r, margin: opt.margin ?? 2, frustum: !!opt.frustum, keep: opt.keep || null, shown: true, ready: false, lo2: 0, hi2: 0 });
  return host;
}

function measure(entry) {
  if (entry.x === undefined || entry.y === undefined || entry.z === undefined || entry.r === undefined) {
    entry.group.updateWorldMatrix(true, true);
    bounds.setFromObject(entry.group);
    if (bounds.isEmpty()) bounds.setFromCenterAndSize(entry.group.getWorldPosition(mid), dim.set(0, 0, 0));
    bounds.getCenter(mid); bounds.getSize(dim);
    if (entry.x === undefined) entry.x = mid.x;
    if (entry.y === undefined) entry.y = mid.y;
    if (entry.z === undefined) entry.z = mid.z;
    if (entry.r === undefined) entry.r = .5 * Math.hypot(dim.x, dim.y, dim.z);
  }
  entry.lo2 = (entry.near + entry.r) ** 2; entry.hi2 = (entry.far + entry.r) ** 2; entry.ready = true;
}

export function farCull(ctx) {
  let list = [], next = [], at = 0, found = 0; const p = new THREE.Vector3();
  let veiling = false, pace = 0; const was = new THREE.Vector3(1e9, 0, 0);      // pace: metres a frame, quick to rise and slow to fall
  const groups = [];
  // The walk over the whole scene that lists what may be culled is several milliseconds: it is done a piece a frame, into
  // a second list, while the current one goes on being checked. `stack` and `flags` are the walk's place in the tree.
  const stack = [], flags = []; let depth = 0, top = 0, walked = false;
  // New branches are listed as they are added (lib/scene-changes.js), so the walk over everything is only a safety net
  // and goes much slower (ctx.diag.scans = false walks as before, to compare: temporary).
  const diag = ctx.diag ||= {}; diag.scans ??= true;
  const added = watchScene(), fresh = [], freshFlags = []; let rush = false;      // rush: too much was added to follow, walk fast until done
  // one object of a walk: listed if it may be culled; true if it cost a measuring of its geometry
  const consider = (o, detail) => {
    if (!(o.isMesh && (o.frustumCulled || detail) && (o.userData.farOff || o.layers.mask === 1) && !o.isSkinnedMesh && !o.isBatchedMesh && !o.geometry.isInstancedBufferGeometry && !(o.isInstancedMesh && o.instanceMatrix.usage !== THREE.StaticDrawUsage))) return 0;
    if (!o.isInstancedMesh && !o.geometry.boundingSphere) { o.geometry.computeBoundingSphere(); return 2; }
    return 1;
  };
  const listFresh = () => {
    if (added.lost) { added.lost = false; added.length = 0; fresh.length = freshFlags.length = 0; top = 0; depth = 0; found = 0; walked = false; rush = true; return; }
    if (!added.length && !fresh.length) return;
    const t0 = performance.now();
    for (let n = 1; ; n++) {
      if (!fresh.length) {
        const o = added.pop(); if (!o) return;
        const root = branchOf(o, ctx.scene); if (!root) continue;
        fresh.push(o); freshFlags.push(DETAIL.includes(root.name));
      }
      const o = fresh.pop(), detail = freshFlags.pop(), kind = consider(o, detail);
      // into the list being checked, and into the one being built (whose walk may already have passed that place)
      if (kind) { list.push(o, detail); next[found++] = o; next[found++] = detail; }
      const c = o.children; for (let i = c.length - 1; i >= 0; i--) { fresh.push(c[i]); freshFlags.push(detail); }
      if ((kind === 2 || (n & 63) === 0) && performance.now() - t0 > FRESH_MS) return;
    }
  };
  const gather = ms => {
    const t0 = performance.now(), roots = ctx.scene.children;
    for (let n = 1; ; n++) {
      if (!depth) {
        if (top >= roots.length) { walked = true; return; }
        stack[0] = roots[top]; flags[0] = DETAIL.includes(roots[top].name); top++; depth = 1;
      }
      const o = stack[--depth], detail = flags[depth]; stack[depth] = null;
      const kind = consider(o, detail);
      if (kind) { next[found++] = o; next[found++] = detail; }
      const c = o.children; for (let i = c.length - 1; i >= 0; i--) { stack[depth] = c[i]; flags[depth++] = detail; }
      if ((kind === 2 || (n & 63) === 0) && performance.now() - t0 > ms) return;
    }
  };
  const swap = () => { rush = false; next.length = found; const old = list; list = next; next = old; at = 0; found = 0; top = 0; walked = false; };
  // a new branch is measured once (its every vertex, the first time): a few a frame; until then it stays on show
  const sync = () => {
    const src = ctx.zoneCulls; if (!src) return;
    if (src.length < groups.length) groups.length = src.length;
    const t0 = performance.now();
    while (groups.length < src.length) { const e = src[groups.length]; if (!e.ready) measure(e); groups.push(e); if (performance.now() - t0 > MEASURE_MS) break; }
  };
  return () => {
    if (!list.length) { gather(Infinity); swap(); }      // the first time, all at once: behind the curtain
    else {
      const lean = diag.scans !== false;
      if (lean) listFresh(); else { added.length = 0; added.lost = false; }
      if (!walked) gather(lean && !rush ? SAFETY_MS : WALK_MS);
      if (at >= list.length) { if (walked) swap(); else at = 0; }
    }
    const eye = ctx.camera.position, range = ctx.gfx ? ctx.gfx.rangeFactor() : 1, minD = NEAR * range, reach = REACH * range;
    // in a thick fog (or past the reach of a storm) nothing beyond it can be told from the fog itself
    const w = ctx.weather?.now, far = ctx.scene.fog?.far;
    const close = w && (w.fog > .6 || w.storm > .5) && far < 2000 && ctx.mode === 'walk' && !((ctx.viewHigh || 0) > 0) ? far : Infinity;
    // The list is gone through a piece a frame. Moving fast in the fog, a wall left out must not be reached before its turn
    // comes: what is left out stands further beyond, by the way made in one round of the list. After a teleport, or when
    // the fog no longer hides anything, the whole list is gone through at once: nothing may stay missing meanwhile.
    const step = eye.distanceTo(was), jump = step > JUMP; was.copy(eye);
    pace = jump ? 0 : Math.max(step, pace * .97);
    const hidden = close + BEHIND + Math.min(200, pace * Math.ceil(list.length / 2 / PER_FRAME));
    const whole = (jump || close === Infinity) && veiling; veiling = close < Infinity; if (whole) at = 0;
    for (let n = 0; (whole || n < PER_FRAME) && at < list.length; n++, at += 2) {
      const o = list[at], detail = list[at + 1];
      const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere;
      if (!s) {      // instances never yet tested against the view; a geometry swapped on a mesh that is not being drawn
        if (o.userData.farOff && !o.isInstancedMesh) o.geometry.computeBoundingSphere();
        continue;
      }
      p.copy(s.center).applyMatrix4(o.matrixWorld);
      const r = s.radius * o.matrixWorld.getMaxScaleOnAxis();
      const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      // The old comparison used distance minus the radius. Comparing squared distances preserves its cutoffs.
      const cutoff = Math.max(minD, detail && r < BIG ? Math.min(reach, r * SMALL) : r * SMALL) + r;
      let off = ctx.mode !== 'fly' && d2 > cutoff * cutoff;
      // (the flat distance is never longer than the true one; what does not fade with the fog stays)
      const m = o.material, fades = !off && hidden < Infinity && !Array.isArray(m) && m.fog !== false && !m.isShaderMaterial;
      const veiled = fades && Math.sqrt(dx * dx + dz * dz) - r > hidden - (o.userData.veiled ? BACK : 0);
      o.userData.veiled = veiled; if (veiled) off = true;
      if (off !== !!o.userData.farOff) { o.userData.farOff = off; o.layers.set(off ? OFF : 0); }
    }
    sync();
    // paused, frozen or in a background tab the picture must stay as it is; every frame gives the same answer
    if (ctx.paused || ctx.frozen || (typeof document !== 'undefined' && document.hidden)) return;
    const all = ctx.mode === 'fly' || (ctx.viewHigh || 0) > 0;      // flying or high on a tower: nothing hidden by zone
    let wanted = false;
    if (!all) for (let i = 0; i < groups.length; i++) if (groups[i].frustum) { wanted = true; break; }
    if (wanted) { ctx.camera.updateMatrixWorld(); view.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse); frustum.setFromProjectionMatrix(view); }
    for (let i = 0; i < groups.length; i++) {
      const e = groups[i];
      if (all) { if (!e.shown) { e.shown = true; e.host.visible = true; } continue; }
      const dx = eye.x - e.x, dy = eye.y - e.y, dz = eye.z - e.z, d2 = dx * dx + dy * dy + dz * dz;
      let show;
      if (e.frustum) {
        sphere.center.set(e.x, e.y, e.z); sphere.radius = e.r + e.margin;
        show = frustum.intersectsSphere(sphere) && (e.shown ? d2 <= e.hi2 : d2 < e.lo2);
      } else show = e.shown ? d2 <= e.hi2 : d2 < e.lo2;
      if (!show && e.keep && e.keep()) show = true;
      if (show !== e.shown) { e.shown = show; e.host.visible = show; }
    }
  };
}
