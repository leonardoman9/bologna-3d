// Stand-in for the shared indoor-props module (another piece of work provides the real one, which replaces this file).
// Same signatures, only what this clone needs: whoever walks or drives into a piece shoves it and it slides to a stop.
import * as THREE from 'three';

const list = [], m = new THREE.Matrix4(), p = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
let running = false;
function push(ctx, item) { list.push(item); if (!running) { running = true; run(ctx); } return item; }
export function registerProp(ctx, object3d, { mass = 10 } = {}) {
  object3d.updateWorldMatrix(true, false); object3d.getWorldPosition(p);
  return push(ctx, { x: p.x, z: p.z, mass, r: mass > 30 ? .55 : .25, move: (dx, dz) => { object3d.position.x += dx; object3d.position.z += dz; } });
}
export function carveProps(ctx, root, specs) {
  root.updateWorldMatrix(true, true);
  return specs.filter(sp => sp.instances).map(sp => { const [mesh, i] = sp.instances[0]; mesh.getMatrixAt(i, m); m.premultiply(mesh.matrixWorld); p.setFromMatrixPosition(m);
    // movement is given in the world; instances live in the frame of their mesh
    const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert(), dir = new THREE.Vector3();
    return push(ctx, { x: p.x, z: p.z, mass: sp.mass ?? 8, r: (sp.mass ?? 8) > 30 ? .7 : .26, move: (dx, dz) => { dir.set(dx, 0, dz).transformDirection(inv).multiplyScalar(Math.hypot(dx, dz)); mesh.getMatrixAt(i, m); m.decompose(v, q, s); v.add(dir); m.compose(v, q, s); mesh.setMatrixAt(i, m); mesh.instanceMatrix.needsUpdate = true; } }); });
}
function run(ctx) {
  let last = performance.now(), px = ctx.player.x, pz = ctx.player.z;
  const frame = now => {
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000) || .016; last = now;
    const P = ctx.player, vx = (P.x - px) / dt, vz = (P.z - pz) / dt, walk = ctx.mode === 'walk' && !ctx.driver && Math.hypot(vx, vz) < 16; px = P.x; pz = P.z;
    for (const o of list) {
      if (walk) { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); if (d < o.r + .32 && d > 1e-4) { const into = (vx * dx + vz * dz) / d; if (into > 0) { const k = 100 / (75 + o.mass) * into; o.vx = dx / d * k; o.vz = dz / d * k; } } }
      const sp = Math.hypot(o.vx || 0, o.vz || 0); if (sp < .03) continue;
      const [x, z] = ctx.geo.move(o.x, o.z, o.vx * dt, o.vz * dt, o.r); o.move(x - o.x, z - o.z); o.x = x; o.z = z;
      const k = Math.max(0, 1 - 3.5 * dt / Math.max(1, sp)); o.vx *= k; o.vz *= k;
    }
  };
  requestAnimationFrame(frame);
}
