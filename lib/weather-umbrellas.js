import * as THREE from 'three';
import { umbrellaGeometry, umbrellaColor, UMBRELLA_COLORS as COLORS } from './umbrella-geo.js';
import { prewarmLater } from './prewarm.js';
// Umbrellas over the walkers who are out in the rain. They open one by one as it starts and close under porticoes.
// Drawn as one instanced mesh of its own; the people layer only holds the arm up (p.brolly).
const MAX = [120, 260, 500], ROWS = 1024;
export function makeUmbrellas(ctx) {
  const g = umbrellaGeometry();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), MAX[2]);
  mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = COLORS.map(c => new THREE.Color(c)); mesh.setColorAt(0, colors[0]); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  ctx.scene.add(mesh);
  prewarmLater(ctx, mesh, 5800);       // nobody carries one until it rains
  const open = new Float32Array(ROWS), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
  let out = 0;
  return {
    mesh, get count() { return mesh.count; },
    update(dt, rain, roofs) {
      const list = ctx.people?.list; if (!list) { mesh.count = 0; return; }
      if (rain < .02 && !out) return;
      const cam = ctx.camera.position, cap = MAX[ctx.quality] ?? MAX[2], far = ctx.quality < 1 ? 45 : 80, share = Math.min(.8, rain * 1.7);
      let n = 0, any = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i], id = p.id & (ROWS - 1), h = (p.seed * 7.31) % 1;
        const can = p.on && !p.noBrolly && !p.hidden && !p.prop && !p.script && !p.rag && p.y < .2 && (p.state === 'walk' || p.state === 'follow' || p.state === 'idle' || p.state === 'chat' || p.state === 'rejoin') && h < share && roofs.at(p.x, p.z) < 1.5;
        let k = p.noBrolly ? 0 : open[id]; k += ((can ? 1 : 0) - k) * Math.min(1, dt * (can ? 2.2 : 4)); if (k < .03 && !can) k = 0; open[id] = k;
        p.brolly = k > .5; if (!k) continue; any++;
        const dx = p.x - cam.x, dz = p.z - cam.z; if (dx * dx + dz * dz > far * far || n >= cap || p.fade < .5) continue;
        const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), s = p.scale || 1, fx = -sn, fz = -cs, rx = cs, rz = -sn;
        o.position.set(p.x + fx * .2 + rx * .15, p.y + (p.fl || 0) + 1.98 * s, p.z + fz * .2 + rz * .15); o.rotation.set(-.07, p.yaw, .06);
        const w = .2 + .8 * k; o.scale.set(w * s, s * (1 + (1 - k) * .5), w * s); o.updateMatrix();
        mesh.setMatrixAt(n, o.matrix); mesh.setColorAt(n, colors[umbrellaColor(p.seed)]); n++;
      }
      out = any; mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    },
  };
}
