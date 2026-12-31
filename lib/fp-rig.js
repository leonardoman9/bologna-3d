// Rigged first-person arms ("FPS pistol animations" by Cransh, CC BY 4.0, models/weapons/fps-arms) holding a weapon.
// The weapon is a child of the right hand's pistol bone, so the grip never slips. The left arm follows the clip (the
// two-handed grip) or, when asked, a two-bone IK towards any point: the reload, the one-handed carry, the run.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { detailHands } from './hand-detail.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
export const HEAD = .2158;                       // the rig's camera bone: the eye sits there
const A = V(), B = V(), C = V(), E = V(), dir = V(), perp = V(), pv = V(), u = V(), w = V(), qa = Q(), qb = Q(), qc = Q();

// turn a bone so that the world direction `from` becomes `to`
function swing(bone, from, to) {
  qa.setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  bone.getWorldQuaternion(qb); qb.premultiply(qa);
  bone.parent.getWorldQuaternion(qc).invert(); bone.quaternion.copy(qc.multiply(qb)); bone.updateMatrixWorld(true);
}

// Two-bone IK: the wrist of `fore` goes to `target`, the elbow bends towards `pole`.
export function solve(upper, fore, hand, target, pole, spin = 0) {
  upper.updateWorldMatrix(true, true);
  upper.getWorldPosition(A); fore.getWorldPosition(B); hand.getWorldPosition(C);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  dir.subVectors(target, A); const reach = Math.min(dir.length(), l1 + l2 - 1e-4); dir.normalize();
  const x = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  pv.subVectors(pole, A); perp.copy(pv).addScaledVector(dir, -pv.dot(dir)); if (perp.lengthSq() < 1e-8) perp.set(0, -1, 0); perp.normalize();
  if (spin) perp.applyAxisAngle(dir, spin);
  E.copy(A).addScaledVector(dir, x).addScaledVector(perp, h);
  u.subVectors(B, A); w.subVectors(E, A); swing(upper, u, w);
  fore.getWorldPosition(B); hand.getWorldPosition(C);
  u.subVectors(C, B); w.copy(A).addScaledVector(dir, reach).sub(B); swing(fore, u, w);
}

// Finger joints, knuckle to tip. A pose is the curl of each joint in degrees: 0 straight, ~90 a closed fist.
const CHAINS = {
  R: { index: ['Bone_R005_040', 'Bone_R006_00', 'Bone_R007_041'], middle: ['Bone_R009_043', 'Bone_R010_044', 'Bone_R011_045'], ring: ['Bone_R013_047', 'Bone_R014_048', 'Bone_R015_049'], pinky: ['Bone_R017_051', 'Bone_R018_052', 'Bone_R019_053'], thumb: ['Bone_R021_055', 'Bone_R022_056'] },
  L: { index: ['Bone_L005_018', 'Bone_L006_019', 'Bone_L007_020'], middle: ['Bone_L009_022', 'Bone_L010_023', 'Bone_L011_024'], ring: ['Bone_L013_026', 'Bone_L014_027', 'Bone_L015_028'] },
};
const fe = new THREE.Euler();
// keep a hand where its arm can reach: otherwise the forearm stops short and the hand floats off the sleeve
function reachable(upper, fore, end, target) {
  upper.getWorldPosition(c0); fore.getWorldPosition(c1); const l1 = c0.distanceTo(c1); end.getWorldPosition(c1); fore.getWorldPosition(c2); const l2 = c1.distanceTo(c2), max = (l1 + l2) * .985;
  c1.copy(target).sub(c0); if (c1.length() > max) target.copy(c0).addScaledVector(c1.normalize(), max);
}
export async function loadRig(url, material, colours = { skin: '#b98666', cloth: '#354151', cuff: '#27313c' }) {
  const gltf = await new GLTFLoader().loadAsync(url), root = gltf.scene, by = n => root.getObjectByName(n);
  root.traverse(o => {
    if (!o.isMesh) return;
    if (o.name !== 'Object_9') { o.visible = false; return; }           // the Glock that came with the arms
    o.material = material(o.material); o.frustumCulled = false; o.renderOrder = 995; o.userData.noPunch = true; o.layers.enableAll();
  });
  // the shoulders are never in view, and near the eye their open ends would show: drop them
  root.traverse(o => {
    if (!o.isSkinnedMesh || !o.visible) return;
    const names = o.skeleton.bones.map(b => b.name), cut = new Set(['Root_01', 'Arm_L_02', 'Arm_R_08'].map(n => names.indexOf(n)));
    const g = o.geometry, ix = g.index, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, keep = [];
    const share = k => { let t = 0; for (let n = 0; n < 4; n++) if (cut.has(si.getComponent(k, n))) t += sw.getComponent(k, n); return t; };
    for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if ((share(a) + share(b) + share(c)) / 3 < .5) keep.push(a, b, c); }
    g.setIndex(keep);
  });
  root.traverse(o => {
    if (!o.isSkinnedMesh || !o.visible) return;
    const names = o.skeleton.bones.map(b => b.name), skinBone = names.map(n => /^(Hand_|Bone_[LR]\d{3}_)/.test(n) && !/end/.test(n) || /^Bone_[LR]\d{3}_end/.test(n)), cuffBone = names.map(n => /^BoneTwist_01[LR]_/.test(n));
    const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, col = new Float32Array(n * 3);
    const skin = new THREE.Color(colours.skin), cloth = new THREE.Color(colours.cloth), cuff = new THREE.Color(colours.cuff), c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      let hand = 0, wrist = 0; for (let j = 0; j < 4; j++) { const id = si.getComponent(k, j), w = sw.getComponent(k, j); if (skinBone[id]) hand += w; else if (cuffBone[id]) wrist += w; }
      const t = Math.min(1, Math.max(0, (hand - .35) / .3)); c.copy(cloth).lerp(cuff, Math.min(1, wrist * 1.2)).lerp(skin, t); col.set([c.r, c.g, c.b], k * 3);
    }
    // a little ambient occlusion baked into the vertices: creases between fingers, under the cuff and at the knuckles go darker
    { const pos = g.attributes.position, nor = g.attributes.normal, ix = g.index, sum = new Float32Array(n * 3), cnt = new Uint16Array(n);
      for (let i = 0; i < ix.count; i += 3) for (let a = 0; a < 3; a++) { const v0 = ix.getX(i + a), v1 = ix.getX(i + (a + 1) % 3); for (let k = 0; k < 3; k++) { sum[v0 * 3 + k] += pos.array[v1 * 3 + k]; sum[v1 * 3 + k] += pos.array[v0 * 3 + k]; } cnt[v0]++; cnt[v1]++; }
      for (let k = 0; k < n; k++) { if (!cnt[k]) continue; let c = 0; for (let j = 0; j < 3; j++) c += (sum[k * 3 + j] / cnt[k] - pos.array[k * 3 + j]) * nor.array[k * 3 + j];
        const ao = 1 - Math.min(.5, Math.max(0, c) / .006 * .5); col[k * 3] *= ao; col[k * 3 + 1] *= ao; col[k * 3 + 2] *= ao;
        // convex spots of skin (knuckles, finger pads, the web of the thumb) are a shade redder and lighter, as blood shows through
        const warm = Math.min(1, Math.max(0, -c) / .004) * Math.min(1, col[k * 3] / (col[k * 3 + 2] + .01) / 1.6 - .6);
        if (warm > 0) { col[k * 3] = Math.min(1, col[k * 3] * (1 + .12 * warm)); col[k * 3 + 1] *= 1 - .05 * warm; col[k * 3 + 2] *= 1 - .08 * warm; } } }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    detailHands(o);
  });
  const bones = { root, pistol: by('PBody_058'), handR: by('Hand_R_038'), handL: by('Hand_L_016'), upL: by('UpArm_L_03'), foreL: by('Forearm_L_04'), upR: by('UpArm_R_09'), foreR: by('Forearm_R_010'), clavL: by('Arm_L_02'), clavR: by('Arm_R_08'), endL: by('BoneTwist_01L_end_062'), endR: by('BoneTwist_01R_end_063') };
  bones.ctrlL = bones.handL.parent; bones.ctrlR = bones.handR.parent;      // the hands hang from their own control bones, not from the forearms
  const clavHome = bones.clavL.position.clone(), clavHomeR = bones.clavR.position.clone();
  const pivot = new THREE.Group(), mixer = new THREE.AnimationMixer(root);
  pivot.add(root); root.rotation.y = Math.PI; root.position.set(0, -HEAD, 0);      // the rig looks down +z: turn it into the camera's -z
  const clip = n => gltf.animations.find(a => a.name.endsWith(n));
  const act = Object.fromEntries(['Idle', 'Walk', 'Fire'].map(n => { const a = mixer.clipAction(clip('_' + n)); a.play(); a.weight = n === 'Idle' ? 1 : 0; return [n, a]; }));
  act.Fire.setLoop(THREE.LoopOnce, 1); act.Fire.clampWhenFinished = true; act.Fire.paused = true;
  mixer.update(0); pivot.updateMatrixWorld(true);
  const wristHome = V(); bones.handR.getWorldPosition(wristHome); pivot.worldToLocal(wristHome);   // the right wrist, in the rig's own frame
  let fireT = 9, walkT = 0, movedR = false;
  const cw = V(), ce = V(), tw = V(), te = V(), hq = Q(), qc2 = Q();
  return {
    pivot, root, bones, wristHome,
    // the weapon is parented to the right hand, placed in the rig's frame (`m`), with the clip at its first frame
    attach(obj, m) {
      pivot.updateMatrixWorld(true); root.updateMatrixWorld(true);
      const inv = bones.handR.matrixWorld.clone().invert().multiply(root.matrixWorld).multiply(m);
      inv.decompose(obj.position, obj.quaternion, obj.scale); bones.handR.add(obj);
    },
    shoot() { fireT = 0; },
    // `pose`: { index: [a, b, c], middle, ring, pinky, thumb: [a, b] } in degrees; fingers not named keep the clip's
    hand(side, pose, mix = 1) {
      const sign = side === 'R' ? -1 : 1;
      for (const [name, angles] of Object.entries(pose)) {
        const chain = CHAINS[side][name]; if (!chain) continue;
        chain.forEach((n, i) => { const b = root.getObjectByName(n); if (!b || angles[i] == null) return; fe.setFromQuaternion(b.quaternion, 'XYZ'); fe.z += (sign * angles[i] * Math.PI / 180 - fe.z) * mix; b.quaternion.setFromEuler(fe); });
      }
    },
    // step the clips (speed: m/s) and, once the pivot has been placed, bend the left arm (weight 0 keeps the clip's grip)
    animate(dt, speed) {
      fireT += dt; const f = fireT < .23 ? Math.sin(Math.PI * fireT / .23) : 0, k = Math.min(1, speed / 6) * (1 - f) * .85;
      walkT = k; act.Walk.timeScale = .6 + Math.min(1.6, speed / 5);
      act.Idle.weight = Math.max(.001, 1 - k - f); act.Walk.weight = k; act.Fire.weight = f;
      act.Fire.time = Math.min(fireT, .23); act.Fire.paused = true;
      mixer.update(dt);
    },
    // the left shoulder moves by `delta` (world space) so that the hand can reach further forward
    shoulder(delta, deltaR) {
      bones.clavL.position.copy(clavHome); bones.clavR.position.copy(clavHomeR); movedR = !!deltaR && deltaR.lengthSq() > 1e-8;
      root.updateMatrixWorld(true);
      for (const [bone, d] of [[bones.clavL, delta], [bones.clavR, deltaR]]) {
        if (!d || d.lengthSq() < 1e-8) continue;
        bone.getWorldPosition(c1); c0.copy(c1).add(d); const p = bone.parent; p.worldToLocal(c1); p.worldToLocal(c0); bone.position.add(c0.sub(c1)); bone.updateMatrixWorld(true);
      }
    },
    // raise both hands by `lift` (world space) keeping the shoulders where they are, the gun's attitude unchanged; then the left
    // hand goes `blend` of the way to `target`, its elbow to `pole` (blend 0: it stays with the clip's two-handed grip)
    arm(lift, blend, target, pole, orient) {
      root.updateMatrixWorld(true);
      const lifted = lift.lengthSq() > 1e-8 || movedR;
      if (lifted) {
        bones.handR.getWorldPosition(cw); bones.foreR.getWorldPosition(ce); tw.copy(cw).add(lift); te.copy(ce).addScaledVector(lift, .3);
        reachable(bones.upR, bones.foreR, bones.endR, tw);
        place(bones.ctrlR, bones.handR, tw); solve(bones.upR, bones.foreR, bones.endR, tw, te);
      }
      if (!lifted && blend < .002) return;
      bones.handL.getWorldPosition(cw); bones.foreL.getWorldPosition(ce);
      cw.add(lift); ce.addScaledVector(lift, .3);
      tw.copy(cw).lerp(target, blend); te.copy(ce).lerp(pole, blend); reachable(bones.upL, bones.foreL, bones.endL, tw);
      place(bones.ctrlL, bones.handL, tw); solve(bones.upL, bones.foreL, bones.endL, tw, te);
      if (orient && orient.w > .002) turnHand(bones, orient);
    },
  };
}
// move a hand's control bone so that the hand sits at `world`
function place(ctrl, hand, world) {
  ctrl.updateWorldMatrix(true, false); hand.getWorldPosition(c0); c0.negate().add(world);
  ctrl.getWorldPosition(c1).add(c0); ctrl.parent.worldToLocal(c1); ctrl.position.copy(c1); ctrl.updateMatrixWorld(true);
}
const c0 = V(), c1 = V(), c2 = V(), f0 = V(), n0 = V(), sd = V(), n1 = V(), pa = V(), pb = V(), tq = Q(), tq2 = Q(), tq3 = Q();
// Turn the left hand about its wrist so that the fingers point along orient.fd and the palm faces orient.pn (world vectors), `w` of the way
function turnHand(b, o) {
  b.ctrlL.updateWorldMatrix(true, true);
  b.handL.getWorldPosition(c0); root0(b, 'Bone_L008_021', f0).sub(c0).normalize();
  root0(b, 'Bone_L004_017', sd); root0(b, 'Bone_L012_025', n1); sd.sub(n1).normalize();
  n0.crossVectors(f0, sd).normalize();                                  // palm normal: the sign is checked by eye (see PALM)
  if (PALM < 0) n0.negate();
  tq.setFromUnitVectors(f0, o.fd); n1.copy(n0).applyQuaternion(tq);
  pa.copy(n1).addScaledVector(o.fd, -n1.dot(o.fd)); pb.copy(o.pn).addScaledVector(o.fd, -o.pn.dot(o.fd));
  if (pa.lengthSq() > 1e-6 && pb.lengthSq() > 1e-6) { pa.normalize(); pb.normalize(); let a = Math.acos(Math.max(-1, Math.min(1, pa.dot(pb)))); if (c2.crossVectors(pa, pb).dot(o.fd) < 0) a = -a; tq2.setFromAxisAngle(o.fd, a); tq.premultiply(tq2); }
  tq3.identity().slerp(tq, o.w);
  b.ctrlL.getWorldQuaternion(tq2).premultiply(tq3); b.ctrlL.parent.getWorldQuaternion(tq).invert(); b.ctrlL.quaternion.copy(tq.multiply(tq2)); b.ctrlL.updateMatrixWorld(true);
}
const PALM = 1;
function root0(b, name, out) { return b.handL.parent.parent ? (b.root.getObjectByName(name).getWorldPosition(out)) : out; }
