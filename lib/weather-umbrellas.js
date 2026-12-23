import * as THREE from 'three';
// Umbrellas over the walkers who are out in the rain. They open one by one as it starts and close under porticoes.
// Drawn as one instanced mesh of its own; the people layer only holds the arm up (p.brolly).
const COLORS = ['#1c1f26', '#1c1f26', '#1c1f26', '#27364f', '#7a2a2a', '#2f4a3a', '#6b6f78', '#b3541e', '#c8a62c', '#a63a5b', '#2a6d8f'];
const MAX = [120, 260, 500], ROWS = 1024;
export function makeUmbrellas(ctx) {
  // canopy of eight ribs, a little lighter and darker in turn, a stick and a crook
  const pos = [], col = [], idx = [], v = (x, y, z, c) => { pos.push(x, y, z); col.push(c, c, c); return pos.length / 3 - 1; };
  const R = .52;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, b = (i + 1) / 8 * Math.PI * 2, c = i % 2 ? 1 : .8;
    const top = v(0, .2, 0, c), m0 = v(Math.cos(a) * R * .65, .13, Math.sin(a) * R * .65, c), m1 = v(Math.cos(b) * R * .65, .13, Math.sin(b) * R * .65, c), e0 = v(Math.cos(a) * R, 0, Math.sin(a) * R, c), e1 = v(Math.cos(b) * R, 0, Math.sin(b) * R, c);
    idx.push(top, m1, m0, m0, m1, e1, m0, e1, e0);
  }
  const stick = (y0, y1, x0, x1) => { const s = .011, k = v(x0 - s, y0, 0, .25); v(x0 + s, y0, 0, .25); v(x1 + s, y1, 0, .25); v(x1 - s, y1, 0, .25); idx.push(k, k+1, k+2, k, k+2, k+3); const j = v(x0, y0, -s, .25); v(x0, y0, s, .25); v(x1, y1, s, .25); v(x1, y1, -s, .25); idx.push(j, j+1, j+2, j, j+2, j+3); };
  stick(-.82, .25, 0, 0); stick(-.86, -.82, .05, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), MAX[2]);
  mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = COLORS.map(c => new THREE.Color(c)); mesh.setColorAt(0, colors[0]); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  ctx.scene.add(mesh);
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
        const can = p.on && !p.hidden && !p.prop && !p.script && !p.rag && p.y < .2 && (p.state === 'walk' || p.state === 'follow' || p.state === 'idle' || p.state === 'chat' || p.state === 'rejoin') && h < share && roofs.at(p.x, p.z) < 1.5;
        let k = open[id]; k += ((can ? 1 : 0) - k) * Math.min(1, dt * (can ? 2.2 : 4)); if (k < .03 && !can) k = 0; open[id] = k;
        p.brolly = k > .5; if (!k) continue; any++;
        const dx = p.x - cam.x, dz = p.z - cam.z; if (dx * dx + dz * dz > far * far || n >= cap || p.fade < .5) continue;
        const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), s = p.scale || 1, fx = -sn, fz = -cs, rx = cs, rz = -sn;
        o.position.set(p.x + fx * .2 + rx * .15, p.y + (p.fl || 0) + 1.98 * s, p.z + fz * .2 + rz * .15); o.rotation.set(-.07, p.yaw, .06);
        const w = .2 + .8 * k; o.scale.set(w * s, s * (1 + (1 - k) * .5), w * s); o.updateMatrix();
        mesh.setMatrixAt(n, o.matrix); mesh.setColorAt(n, colors[Math.floor(((p.seed * 131.7) % 1) * colors.length)]); n++;
      }
      out = any; mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    },
  };
}
