// Real-scale dogs, facing +Z in the source files. Shared geometry, bounded active rigs.
import * as THREE from 'three';
import { prewarm } from './prewarm.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone } from '../vendor/SkeletonUtils.js';
import { MeshoptSimplifier } from '../vendor/meshopt_simplifier.js';

// Name, shoulder height, neck height and forward offset, body length (metres).
export const BREEDS = [
  ['labrador-retriever', .57, .60, .24, 1.22], ['golden-retriever', .58, .62, .25, 1.35],
  ['german-shepherd', .63, .67, .27, 1.27], ['border-collie', .52, .55, .24, 1.11],
  ['beagle', .38, .41, .16, .66], ['dachshund', .22, .29, .15, .80],
  ['corgi', .28, .34, .17, .64], ['french-bulldog', .30, .32, .12, .50]
];
export const breedOf = p => Math.floor(p.seed * 7919 % 1 * BREEDS.length);
const MAX = 8;
const loader = new GLTFLoader();
const assets = BREEDS.map(() => ({ requested: false }));
function fadeMaterial(m) {
  m = m.clone();
  const baseCompile = m.onBeforeCompile;
  m.onBeforeCompile = shader => {
    baseCompile.call(m, shader);
    shader.uniforms.dogFade = m.userData.fade;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float dogFade;').replace('#include <color_fragment>', '#include <color_fragment>\nif (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) >= dogFade) discard;');
  };
  m.userData.fade = { value: 1 };
  m.customProgramCacheKey = () => 'dogFade';
  return m;
}
function load(i, ctx) {
  const a = assets[i]; if (a.requested) return; a.requested = true;
  loader.loadAsync(new URL(`../models/dogs/${BREEDS[i][0]}.glb`, import.meta.url).href).then(async gltf => {
    await MeshoptSimplifier.ready;
    gltf.scene.traverse(o => {
      if (!o.isMesh || !o.geometry.index) return;
      const g = o.geometry, idx = new Uint32Array(g.index.array);
      if (idx.length < 300) return;
      const position = g.attributes.position, vertices = new Float32Array(position.count * 3);
      for (let j = 0; j < position.count; j++) { vertices[j*3] = position.getX(j); vertices[j*3+1] = position.getY(j); vertices[j*3+2] = position.getZ(j); }
      const [reduced] = MeshoptSimplifier.simplify(idx, vertices, 3, Math.max(3, Math.floor(idx.length * .22 / 3) * 3), .025, []);
      const lod = new THREE.BufferGeometry(); for (const [name, attribute] of Object.entries(g.attributes)) lod.setAttribute(name, attribute); lod.setIndex(new THREE.BufferAttribute(reduced, 1)); o.userData.lod = lod.uuid; a.lods ||= new Map(); a.lods.set(lod.uuid, lod);
    });
    if (ctx?.renderer) {
      // its shaders first, on a copy under the ground: the first dog met must not stall a frame. The copy's materials are
      // never disposed, so the programs stay when the dogs that wear them leave.
      const root = clone(gltf.scene);
      root.traverse(o => { if (o.isMesh) { o.material = fadeMaterial(o.material); o.castShadow = o.receiveShadow = false; } });
      await prewarm(ctx, root, { boot: false });
    }
    a.gltf = gltf;
  }).catch(e => console.warn('Dog model unavailable:', BREEDS[i][0], e.message));
}
export class DogView {
  constructor(ctx, group) { this.ctx = ctx; this.group = group; this.slots = []; this.calls = 0; this.count = 0; this.neck = new THREE.Vector3(); }
  begin() { this.count = this.calls = 0; for (const s of this.slots) s.used = false; }
  put(p, d, dt, ox, oz, floor, ax, ay, az, length) {
    const g = p.dog, i = g.breed, a = assets[i];
    if (d > 48 || this.count >= (this.ctx.quality === 0 ? 3 : this.ctx.quality === 1 ? 5 : MAX)) return false;
    load(i, this.ctx); if (!a.gltf) return false;
    let s = null;
    for (let k = 0; k < this.slots.length; k++) { const q = this.slots[k]; if (q.owner === g && !q.used) { s = q; break; } }
    if (!s) for (let k = 0; k < this.slots.length; k++) { const q = this.slots[k]; if (!q.used && !q.owner && q.breed === i) { s = q; break; } }
    if (!s) {
      if (this.slots.length >= 16) {
        let old = null; for (let k = 0; k < this.slots.length; k++) { const q = this.slots[k]; if (!q.used && !q.owner) { old = q; break; } }
        if (!old) return false;
        this.group.remove(old.root); old.mixer.uncacheRoot(old.root);
        for (const m of old.materials) m.dispose();
        this.slots.splice(this.slots.indexOf(old), 1);
      }
      const root = clone(a.gltf.scene), mixer = new THREE.AnimationMixer(root), actions = {}, materials = [], meshes = [];
      root.traverse(o => {
        if (!o.isMesh) return;
        o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false;
        o.material = fadeMaterial(o.material); materials.push(o.material);
        meshes.push({ mesh: o, full: o.geometry, lod: a.lods?.get(o.userData.lod) || o.geometry, detail: !/fur|eye|collar|nose/i.test(o.material.name) });
      });
      for (const clip of a.gltf.animations) actions[clip.name] = mixer.clipAction(clip);
      actions.Bark.setLoop(THREE.LoopOnce, 1); actions.Bark.clampWhenFinished = true;
      s = { root, mixer, actions, materials, meshes, breed: i, neck: root.getObjectByName('Neck2'), owner: null, used: false, clip: null };
      this.group.add(root); this.slots.push(s);
    }
    if (s.owner !== g) { s.mixer.stopAllAction(); s.clip = null; s.owner = g; }
    s.used = true; this.count++; s.root.visible = true;
    s.root.position.set(g.x - ox, floor, g.z - oz); s.root.rotation.set(0, g.yaw + Math.PI, g.roll || 0);
    g.rigFade = Math.min(1, (g.rigFade || 0) + dt * 4, Math.max(0, (48-d)/5));
    for (const m of s.materials) m.userData.fade.value = p.fade * g.rigFade;
    for (const m of s.meshes) { m.mesh.visible = d < 12 || !m.detail; if (!m.mesh.visible) continue; m.mesh.geometry = d < 9 && this.ctx.quality > 1 && this.count <= 1 ? m.full : m.lod; this.calls++; }
    let name = g.v > 2.8 ? 'Run' : g.v > 1.45 ? 'Trot' : g.v > .15 ? 'Walk' : g.rest > 3 ? 'Sit' : 'Idle';
    if (g.bark > 0 && g.v < .4) name = 'Bark';
    if (s.clip !== name) { if (s.clip) s.actions[s.clip].fadeOut(.22); s.actions[name].reset().fadeIn(.22).play(); s.clip = name; }
    s.actions[name].setEffectiveTimeScale(name === 'Walk' ? Math.max(.45, g.v / .9) : name === 'Trot' ? g.v / 1.9 : name === 'Run' ? g.v / 3.5 : 1);
    s.mixer.update(dt); s.root.updateWorldMatrix(true, false);
    if (s.neck) { s.neck.getWorldPosition(this.neck); g.bx = this.neck.x; g.by = this.neck.y + .025; g.bz = this.neck.z; }
    if (g.free) return true;
    const geo = this.ctx.geo, dy = ay-g.by+(geo.height?.(ax,az)||0)-(geo.height?.(g.bx,g.bz)||0);
    const dx = g.bx-ax, dz = g.bz-az, dist = Math.hypot(dx,dz), range = Math.sqrt(Math.max(.01, length*length-dy*dy));
    if (dist > range) {
      const f = (dist-range)/dist, x = dx*f, z = dz*f;
      g.x -= x; g.z -= z; g.bx -= x; g.bz -= z; s.root.position.x -= x; s.root.position.z -= z; g.v *= .85;
    }
    return true;
  }
  end() { for (const s of this.slots) if (!s.used) { s.root.visible = false; s.owner = null; } }
}
