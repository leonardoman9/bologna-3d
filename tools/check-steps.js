// Finds drawn steps and platforms that no vehicle or walker knows about (CONTRACT.md, "Steps"). In the running game, near
// the place to check (its meshes must be loaded), type in the console:
//   (await import('/tools/check-steps.js')).check(bologna)
// It lists flat faces 8 cm to 1.2 m above the ground, on open ground, that geo.floor does not reach. Tables, benches and
// other props with their own collision can appear: read the list, look at each spot.
import * as THREE from 'three';
import { top } from '../lib/treads.js';

export function check(ctx, x = ctx.focus.x, z = ctx.focus.z, R = 40) {
  const geo = ctx.geo, H = (a, b) => geo.height?.(a, b) ?? 0, out = new Map(), o = {};
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), u = new THREE.Vector3(), n = new THREE.Vector3();
  ctx.scene.updateMatrixWorld(true);
  ctx.scene.traverseVisible(m => {
    if (!m.isMesh || m.isInstancedMesh || m.material?.transparent) return;
    const P = m.geometry.attributes.position, G = m.geometry.attributes.aGround, I = m.geometry.index, count = I ? I.count : P?.count;
    if (!P || m.geometry.attributes.aAnchor) return;
    for (let t = 0; t + 2 < count; t += 3) {
      const id = [0, 1, 2].map(k => I ? I.getX(t + k) : t + k);
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(P, id[k]).applyMatrix4(m.matrixWorld));
      const cx = (a.x + b.x + c.x)/3, cz = (a.z + b.z + c.z)/3; if (Math.hypot(cx - x, cz - z) > R) continue;
      u.subVectors(b, a); n.subVectors(c, a).cross(u); const area = n.length()/2; if (area < .12 || Math.abs(n.y)/2/area < .9) continue;
      const level = G?.getX(id[0]) || 0, y = (a.y + b.y + c.y)/3 + (level > 2048 ? level - 4096 - H(cx, cz) : 0);
      if (y < .08 || y > 1.2 || y - top(geo, cx, cz, o, null) < .08 || !geo.free(cx, cz, .3)) continue;
      const key = `${Math.round(cx/2)},${Math.round(cz/2)}`, seen = out.get(key);
      if (!seen || y > seen.height) out.set(key, { x: +cx.toFixed(1), z: +cz.toFixed(1), height: +y.toFixed(2), mesh: m.name || m.parent?.name || '' });
    }
  });
  const list = [...out.values()].sort((p, q) => q.height - p.height); console.table(list.slice(0, 60)); return list;
}
