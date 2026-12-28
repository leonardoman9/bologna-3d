// The pigeon of models/pigeon.glb made light for the ones a few metres off (46 000 triangles and 7 draws are far too much
// for a bird that small on the screen): the plumage and the flight feathers simplified, beak, legs and eyes joined into one
// plain piece, claws and lids left out. The light meshes hang on the same skeleton as the full ones.
import * as THREE from 'three';
import { MeshoptSimplifier } from '../vendor/meshopt_simplifier.js';

const KEEP = { Plumage: 2200, Feather: 2600 };                                   // triangles wanted
const PLAIN = { Beak: null, Leg: [.4, .09, .07], Eye_Orange: [.6, .09, .015] };      // joined; a flat colour (linear), or their own

function read(a, size) {
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
  return out;
}
function reduce(g, wanted) {
  const index = Uint32Array.from(g.index.array), position = read(g.attributes.position, 3);
  const [fewer] = MeshoptSimplifier.simplify(index, position, 3, Math.min(index.length, wanted * 3), .06, ['Prune']);
  return fewer;
}
// { plumage, feather, plain }: geometries, built once and shared by every bird
export async function lightPigeon(model) {
  await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
  const out = {}, plain = { position: [], normal: [], color: [], skinIndex: [], skinWeight: [], index: [] };
  model.traverse(o => {
    const name = o.isSkinnedMesh && o.material.name; if (!name) return;
    const g = o.geometry;
    if (name in KEEP) { const light = g.clone(); light.setIndex(new THREE.BufferAttribute(reduce(g, KEEP[name]), 1)); out[name] = light; }
    else if (name in PLAIN) {
      const fewer = reduce(g, 140), moved = new Map(), A = g.attributes;
      for (const i of fewer) {
        let j = moved.get(i);
        if (j === undefined) {
          moved.set(i, j = plain.position.length / 3);
          for (let k = 0; k < 3; k++) { plain.position.push(A.position.getComponent(i, k)); plain.normal.push(A.normal.getComponent(i, k)); plain.color.push(PLAIN[name]?.[k] ?? A.color?.getComponent(i, k) ?? .05); }
          for (let k = 0; k < 4; k++) { plain.skinIndex.push(A.skinIndex.getComponent(i, k)); plain.skinWeight.push(A.skinWeight.getComponent(i, k)); }
        }
        plain.index.push(j);
      }
    }
  });
  const g = out.plain = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['skinWeight', 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(plain[name], size));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(plain.skinIndex, 4)); g.setIndex(plain.index);
  return out;
}
// Adds the light meshes beside the full ones of a cloned bird; returns what switches between the two
export function twoWeights(root, light, plainMaterial) {
  const full = [], lite = [];
  root.traverse(o => { if (o.isSkinnedMesh) full.push(o); });
  const hang = (like, geometry, material) => {
    const m = new THREE.SkinnedMesh(geometry, material); m.bind(like.skeleton, like.bindMatrix);
    m.position.copy(like.position); m.quaternion.copy(like.quaternion); m.scale.copy(like.scale); like.parent.add(m); m.visible = false; lite.push(m);
  };
  for (const o of full) if (o.material.name in KEEP && light[o.material.name]) hang(o, light[o.material.name], o.material);
  hang(full[0], light.plain, plainMaterial);
  let now = true;
  return close => {
    if (close === now) return; now = close;
    for (let i = 0; i < full.length; i++) full[i].visible = close;
    for (let i = 0; i < lite.length; i++) lite[i].visible = !close;
  };
}
