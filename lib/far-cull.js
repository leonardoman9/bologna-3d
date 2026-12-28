// Small things far away still cost a draw call each (posters and trains two kilometres off, seen from Via delle Moline:
// a third of all the calls). What is too small or too far to be made out is not drawn: it is moved to a render layer the
// camera does not look at, so whoever owns it keeps its own say on `visible`.
// Whole branches (rooms, furniture groups, back rooms) are hidden in one go when the eye is far from their bounds: the
// branch is wrapped in a host group so its owner keeps control of the branch's own `visible`, and the host is switched
// with hysteresis (a separate distance to hide and to show again). Nothing here changes what exists in the world.
import * as THREE from 'three';

const NEAR = 300, SMALL = 250;      // metres always drawn; beyond, nothing whose radius is under 1/250 of the distance
const DETAIL = ['treni', 'stazione', 'Porta Europa'], REACH = 700, BIG = 25;      // in these, pieces under BIG metres are only drawn from close by (walls and roofs stay)
const PER_FRAME = 400, OFF = 31;      // a render layer nobody's camera looks at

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
  const list = [], p = new THREE.Vector3(); let at = 0;
  const groups = [];
  const gather = () => {
    list.length = 0; at = 0;
    for (const top of ctx.scene.children) {
      const detail = DETAIL.includes(top.name);
      top.traverse(o => { if (o.isMesh && (o.frustumCulled || detail) && (o.userData.farOff || o.layers.mask === 1) && !o.isSkinnedMesh && !o.isBatchedMesh && !o.geometry.isInstancedBufferGeometry && !(o.isInstancedMesh && o.instanceMatrix.usage !== THREE.StaticDrawUsage)) { if (!o.isInstancedMesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); list.push(o, detail); } });
    }
  };
  const sync = () => {
    const src = ctx.zoneCulls; if (!src) return;
    if (src.length < groups.length) groups.length = src.length;
    for (let i = groups.length; i < src.length; i++) { const e = src[i]; if (!e.ready) measure(e); groups.push(e); }
  };
  return () => {
    if (at >= list.length) gather();
    const eye = ctx.camera.position, range = ctx.gfx ? ctx.gfx.rangeFactor() : 1, minD = NEAR * range, reach = REACH * range;
    for (let n = 0; n < PER_FRAME && at < list.length; n++, at += 2) {
      const o = list[at], detail = list[at + 1];
      const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere;
      if (!s) continue;      // instances never yet tested against the view
      p.copy(s.center).applyMatrix4(o.matrixWorld);
      const r = s.radius * o.matrixWorld.getMaxScaleOnAxis();
      const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      // The old comparison used distance minus the radius. Comparing squared distances preserves its cutoffs.
      const cutoff = Math.max(minD, detail && r < BIG ? Math.min(reach, r * SMALL) : r * SMALL) + r;
      const off = ctx.mode !== 'fly' && d2 > cutoff * cutoff;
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
