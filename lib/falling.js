import * as THREE from 'three';
import { createPhysics } from './physics.js';
import { prewarmLater } from './prewarm.js';
// What comes off a wall: balconies, awnings, pipes, shop boards, lanterns. Each is modelled as the thing it is, starts exactly
// where it hung, and from there is one rigid body in the shared world (lib/physics.js): it tips, falls, lands and can be hit.
// Coordinates are flat (y = height above the local ground). Local axes: x along the wall, z out of it.
const MAX = 36, IRON = new THREE.Color(0x2c2a28);
function merge(parts) {      // [geometry, colour, matrix]
  const P = [], N = [], C = [];
  for (const [g, c, m] of parts) { const q = g.index ? g.toNonIndexed() : g; if (m) q.applyMatrix4(m); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(c.r, c.g, c.b); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return out;
}
const box = (w, h, d, c, x = 0, y = 0, z = 0) => [new THREE.BoxGeometry(w, h, d), c, new THREE.Matrix4().makeTranslation(x, y, z)];
function model(q, out) {      // out: +1 or -1, the local z that faces the street
  const { kind, w, h, d, color } = q;
  if (kind === 'balcony') {      // the slab, the posts of the railing on three sides, the handrail
    const floor = -h / 2 + .065, top = h / 2 - .03, parts = [box(w, .13, d, color, 0, floor, 0)], post = (x, z) => parts.push(box(.03, top - floor, .03, IRON, x, (top + floor) / 2, z));
    for (let x = -w / 2 + .03; x <= w / 2; x += .17) post(x, out * (d / 2 - .03));
    for (let z = -d / 2 + .2; z < d / 2 - .1; z += .17) { post(-w / 2 + .03, z); post(w / 2 - .03, z); }
    parts.push(box(w, .06, .08, IRON, 0, top, out * (d / 2 - .03)), box(.08, .06, d, IRON, -w / 2 + .03, top, 0), box(.08, .06, d, IRON, w / 2 - .03, top, 0));
    return merge(parts);
  }
  if (kind === 'awning') {       // the cloth on its slope, the hanging edge, two iron arms
    const drop = h - .2, len = Math.hypot(d, drop), tilt = new THREE.Matrix4().makeRotationX(out * Math.atan2(drop, d)); tilt.setPosition(0, .1, 0);
    const arms = [-1, 1].map(s => [new THREE.BoxGeometry(.03, .03, len), IRON, tilt.clone().setPosition(s * (w / 2 - .06), .06, 0)]);
    return merge([[new THREE.BoxGeometry(w, .03, len), color, tilt], box(w, .2, .02, color, 0, -drop / 2, out * d / 2), ...arms]);
  }
  if (kind === 'pipe') return merge([[new THREE.CylinderGeometry(w / 2, w / 2, h, 8), color, null], box(w * 1.5, .06, d * 1.5, color, 0, h * .3, 0), box(w * 1.5, .06, d * 1.5, color, 0, -h * .3, 0)]);
  if (kind === 'lantern') {      // roof, glass, the frame and the bracket it hung from
    const glass = new THREE.Color(0xe8c27a);
    return merge([box(.26, .3, .26, glass), box(.4, .08, .4, IRON, 0, .2, 0), box(.2, .06, .2, IRON, 0, -.18, 0), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(.03, .34, .03, IRON, a * .14, 0, b * .14)), box(.05, .05, .5, IRON, 0, .24, -out * .25)]);
  }
  return merge([box(w, h, d, color), box(w * .8, h * .45, .012, new THREE.Color(0xd9c9a4), 0, 0, out * (d / 2 + .006))]);      // a shop board
}
export function fallings(ctx) {
  const list = [], material = new THREE.MeshLambertMaterial({ vertexColors: true });
  // nothing hangs loose until the first crash: a small stand-in with the same material is made ready in the background
  prewarmLater(ctx, () => {
    const g = new THREE.BoxGeometry(.12, .12, .12).toNonIndexed(); g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
  }, 5400);
  const phys = createPhysics(ctx, (x, z) => !!ctx.geo.inBuilding(x, z), MAX);
  phys.onRest = b => { const s = b.o; write(b); s.body = null; }; phys.onWake = b => { b.o.body = b; };
  const write = b => { const s = b.o; if (!s.mesh) return; phys.matrix(b, s.mesh.matrix.elements, 0); s.mesh.matrixWorldNeedsUpdate = true; };
  function remove(s) {
    const b = s.body; if (b?.on && b.o === s) { const f = phys.onRest; phys.onRest = null; phys.sleep(b); phys.onRest = f; } s.body = null; ctx.loose?.forget(s); ctx.physics?.forget(s);
    ctx.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh = null;
  }
  // q: { kind, x, y, z (its middle), w, h, d, yaw, nx, nz (the way out of the wall), color }
  function drop(q, push = 1) {
    if (list.length >= MAX) remove(list.shift());
    const out = Math.sin(q.yaw) * q.nx + Math.cos(q.yaw) * q.nz >= 0 ? 1 : -1;
    // q.piece: the thing itself, ready made and not yet in the scene. Anything already mounted somewhere is never taken: it
    // would leave its place with all it holds (q.mesh of a balcony or awning is the whole front it was cut from)
    const mesh = q.piece && !q.piece.parent ? q.piece : new THREE.Mesh(model(q, out), material); mesh.matrixAutoUpdate = false; mesh.userData.loose = true; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.layers.enableAll(); ctx.scene.add(mesh);
    const x = q.x + q.nx * .12, z = q.z + q.nz * .12, s = { mesh, x, z, y: Math.max(0, q.y - q.h / 2), yaw: q.yaw, body: null };
    const B = { min: { x: -q.w / 2, y: -q.h / 2, z: -q.d / 2 }, max: { x: q.w / 2, y: q.h / 2, z: q.d / 2 } }, R = Math.random, v = (.5 + R()) * push;
    // it tears off: a little outwards, tipping away from the wall
    const b = s.body = phys.add(s, B, q.mass || 60, q.nx * v, R() * .4, q.nz * v, q.nz * (1 + R() * 1.5), (R() - .5) * 1.5, -q.nx * (1 + R() * 1.5), { restitution: .15, friction: .8 }); b.py = s.y + q.h / 2 + .01;
    write(b); list.push(s); return s;
  }
  ctx.fittings = { drop, update(dt) { if (!phys.count) return; phys.step(dt); for (const b of phys.bodies) if (b.on) write(b); } };
  return ctx.fittings;
}
