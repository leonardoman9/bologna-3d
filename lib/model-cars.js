// Cars drawn from downloaded models (models/, see models/CREDITS.txt) instead of the city's own instanced bodies. A vehicle
// with `model` set keeps the physics of its type; only its looks come from here. Each file is fetched the first time it
// is asked for.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

// length in metres; `turn` = quarter turns that bring the nose to -z; `skip` = helpers left over in the file
export const MODELS = {
  panda: { label: 'Fiat Panda', file: 'models/panda.glb', type: 'mini', length: 3.4, turn: -1, flat: true, skip: /^(Text|Cube|Plane\.104|Plane\.102)/ },
  duster: { label: 'Dacia Duster', file: 'models/duster.glb', type: 'suv', length: 4.3, turn: 1, skip: null },
};

export class ModelCars {
  constructor(scene) { this.scene = scene; this.files = {}; this.shown = new Map(); this.frame = 0;
    // fetched in the background shortly after the city starts, so that none of them is waited for when it first appears
    setTimeout(() => { for (const n in MODELS) this.load(n).catch(() => delete this.files[n]); }, 3000); }
  load(name) {
    return this.files[name] ||= new GLTFLoader().loadAsync(MODELS[name].file).then(g => this.prepare(g.scene, MODELS[name]));
  }
  // bake every mesh into the game's axes: metres, nose to -z, wheels on the ground, centred
  prepare(root, spec) {
    root.updateMatrixWorld(true);
    const parts = [];
    root.traverse(o => { if (!o.isMesh || spec.skip?.test(o.name) || spec.skip?.test(o.parent?.name || '')) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld), m = o.material;
      parts.push({ g, m: new THREE.MeshLambertMaterial({ color: m.color, map: m.map, transparent: m.transparent, opacity: m.opacity, alphaTest: m.transparent ? .02 : 0, side: THREE.DoubleSide, depthWrite: !m.transparent, flatShading: !!spec.flat }) }); });
    const turn = new THREE.Matrix4().makeRotationY(spec.turn * Math.PI / 2), box = new THREE.Box3();
    for (const p of parts) { p.g.applyMatrix4(turn); p.g.computeBoundingBox(); box.union(p.g.boundingBox); }
    const k = spec.length / (box.max.z - box.min.z), fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
    for (const p of parts) p.g.applyMatrix4(fit);
    return { parts, hw: (box.max.x - box.min.x) * k / 2, hl: spec.length / 2, h: (box.max.y - box.min.y) * k };
  }
  begin() { this.frame++; }
  put(v, x, y, z, yaw) {
    let s = this.shown.get(v);
    if (!s) {
      s = { group: new THREE.Group(), meshes: [], hurt: '', frame: 0 }; this.shown.set(v, s); this.scene.add(s.group);
      this.load(v.model).then(f => { for (const p of f.parts) { const mesh = new THREE.Mesh(p.g, p.m); mesh.castShadow = true; mesh.userData.base = p.g; s.meshes.push(mesh); s.group.add(mesh); } s.size = f; });
    }
    s.frame = this.frame; s.group.visible = true; s.group.position.set(x, y, z); s.group.rotation.set(v.pitch || 0, yaw, (v.rollS || 0) + (v.roll || 0), 'YXZ');
    if (s.size && v.panels) this.dent(s, v);
  }
  // the same four panels the city's own cars have (front, rear, left, right): push the mesh in where they were hit
  dent(s, v) {
    const p = v.panels, q = v.dents, key = Array.from(p, n => n.toFixed(2)).join();
    if (key === s.hurt) return; s.hurt = key;
    const { hw, hl } = s.size, sq = n => n * n, whole = p[0] + p[1] + p[2] + p[3] < .01;
    for (const mesh of s.meshes) {
      if (mesh.geometry !== mesh.userData.base) mesh.geometry.dispose();
      if (whole) { mesh.geometry = mesh.userData.base; continue; }
      const g = mesh.userData.base.clone(), a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i), y = a.getY(i), z = a.getZ(i); if (y < .35) continue;      // wheels keep their shape
        const end = z < 0 ? 0 : 1, along = Math.max(0, (Math.abs(z) - (hl - .8)) / .8), D = p[end];
        if (D) z -= Math.sign(z) * D * .45 * along * (.25 + .75 * Math.exp(-sq((x - (q?.[end] || 0)) / (.45 + .55 * D)))) * (1 + .25 * Math.sin(x * 9 + y * 7));
        const side = x < 0 ? 2 : 3, across = Math.max(0, (Math.abs(x) - hw * .4) / (hw * .6)), S = p[side];
        if (S) x -= Math.sign(x) * S * .3 * across * Math.exp(-sq((z - (q?.[side] || 0)) / (.45 + .85 * S))) * (1 + .25 * Math.sin(z * 9 + y * 7));
        a.setXYZ(i, x, y, z);
      }
      g.computeVertexNormals(); mesh.geometry = g;
    }
  }
  // cars that were not drawn this frame are hidden; those gone for good are let go
  end() {
    for (const [v, s] of this.shown) if (s.frame !== this.frame) {
      s.group.visible = false;
      if (this.frame - s.frame > 600) { for (const m of s.meshes) if (m.geometry !== m.userData.base) m.geometry.dispose(); this.scene.remove(s.group); this.shown.delete(v); }
    }
  }
}
