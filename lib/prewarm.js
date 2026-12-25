// Makes something ready to be drawn while nothing happens, so that its first appearance does not stall a frame.
// compileAsync() alone builds the programs but not the GPU's pipelines, nor the shadow pass: those are made at the first
// real draw. So stand-ins with the same geometry and materials are drawn for two frames, far under the ground where
// nobody sees them. The originals are never touched: their layers hide and show them every frame.
import * as THREE from 'three';
const frame = () => new Promise(r => requestAnimationFrame(r));

function standIn(o) {
  let g = o.geometry, mesh;
  if (o.isInstancedMesh) { mesh = new THREE.InstancedMesh(g, o.material, 1); if (o.instanceColor) mesh.setColorAt(0, new THREE.Color()); }
  else {
    if (g.isInstancedBufferGeometry) {                        // nothing to draw would mean nothing made ready: draw one
      const one = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) one.setAttribute(k, g.attributes[k]); one.setIndex(g.index); one.instanceCount = 1; g = one;
    }
    mesh = new THREE.Mesh(g, o.material);
  }
  mesh.castShadow = o.castShadow; mesh.receiveShadow = o.receiveShadow; mesh.renderOrder = o.renderOrder; mesh.frustumCulled = false;
  return mesh;
}

export async function prewarm(ctx, object) {
  const { renderer, camera, scene } = ctx, group = new THREE.Group();
  object.traverse(o => { if (o.isMesh) group.add(standIn(o)); });
  group.position.y = -1000; scene.add(group);
  const compiled = renderer.compileAsync?.(group, camera, scene);      // the programs are asked for at once
  group.visible = false;
  try { await compiled; } catch { /* made at the draw below instead */ }
  group.visible = true; if (group.children.some(m => m.castShadow)) ctx.shadowsDirty = true;
  await frame(); await frame();
  scene.remove(group); for (const m of group.children) if (m.isInstancedMesh) m.dispose();
}
