// Conservative portal occlusion for rooms hidden behind walls (lib/luoghi-kit.js, layers/salaborsa.js).
// A room behind a facade can only be seen through its openings (doors, windows, back passages) or from inside it.
// Each opening is turned once into a world-space box; every frame the room is drawn while at least one box is inside
// the camera view, with a margin and a short hold so it never blinks at the edge of the screen. In any uncertain case
// (flying, high viewpoint, photo camera, close-up shot, paused) the room stays on. Nothing here changes the world:
// it only answers whether the room's group should be visible this frame. No allocation per frame.
import * as THREE from 'three';
import { holes } from './holes.js';

const mw = new THREE.Matrix4(), inv = new THREE.Matrix4(), view = new THREE.Matrix4(), frustum = new THREE.Frustum();
const probe = new THREE.Box3(), corner = new THREE.Vector3();

// World-space box of an opening of a facade frame. at(lx, lz) -> [worldX, worldZ] is the layer frame; y0, y1 are the
// real (drawn) heights of the opening; z0, z1 the depth of the wall around its face. `margin` metres of slack all round.
export function portalBoxAt(at, x0, x1, y0, y1, z0, z1, margin = .5) {
  const b = new THREE.Box3();
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const p = at(i ? x1 : x0, j ? z1 : z0);
    b.expandByPoint(corner.set(p[0], y0, p[1]));
    b.expandByPoint(corner.set(p[0], y1, p[1]));
  }
  if (margin) b.expandByScalar(margin);
  return b;
}

// Camera frustum lifted to real ground heights (terrain raises the eye only while drawing; the boxes are at real heights).
export function updateFrustum(ctx) {
  const cam = ctx.camera, p = cam.position, q = cam.quaternion, s = cam.scale;
  const h = ctx.geo?.height?.(p.x, p.z) ?? 0;
  mw.compose(p, q, s);
  mw.elements[13] += h;
  inv.copy(mw).invert();
  view.multiplyMatrices(cam.projectionMatrix, inv);
  frustum.setFromProjectionMatrix(view);
  return frustum;
}

// A wall destroyed by the player may expose a room anywhere along its footprint, not just at a doorway.
// Deliberately overestimate the horizontal breach radius; false positives only retain rendering.
export function breachNearRoom(x, z, radius) {
  for (const h of holes) {
    const reach = radius + 1.25 * Math.abs(h.a) + Math.max(Math.abs(h.front), Math.abs(h.back)) + 1;
    const dx = h.x - x, dz = h.z - z;
    if (dx * dx + dz * dz <= reach * reach) return true;
  }
  return false;
}

// ctx.photo.open is the method that opens the camera, not a flag: whether it is open is whether it has a state.
const alwaysOn = ctx => ctx.mode === 'fly' || (ctx.viewHigh || 0) > 0 || !!ctx.photo?.state ||
  (ctx.shot && ctx.shot.weight > 0) || ctx.paused || ctx.frozen || (typeof document !== 'undefined' && document.hidden);

// state: { shown, hold } owned by the caller (never recreated per frame). boxes: array of Box3 portals. inside: the eye
// is inside the room or its doorway. dt: seconds this frame; hold: seconds to stay on after the last portal left the view.
// A room whose portals were never given stays on: there is no safe way to tell where its openings are.
export function portalVisible(ctx, state, boxes, inside, dt = 0, hold = .25) {
  if (inside || alwaysOn(ctx) || !boxes?.length) { state.shown = true; state.hold = 0; return true; }
  updateFrustum(ctx);
  // Hysteresis: once shown, a portal stays "seen" until it is well outside the view; hidden needs it only near the edge.
  const margin = state.shown ? 1 : .25;
  for (let i = 0; i < boxes.length; i++) {
    probe.copy(boxes[i]);
    if (margin) probe.expandByScalar(margin);
    if (frustum.intersectsBox(probe)) { state.shown = true; state.hold = hold; return true; }
  }
  if (!state.shown) return false;
  state.hold -= dt;
  if (state.hold > 0) return true;
  state.shown = false;
  return false;
}
