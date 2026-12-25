// The player's own body as seen from the eyes: arms, hands and legs that are built once and then only moved. Used by the
// cockpits (lib/fp-cockpit.js), by the walking body and by the hand holding the phone (layers/firstperson.js).
import * as THREE from 'three';
import { limb, skin } from './fp-fight.js';
import { OUTFITS } from './people-body.js';
import { playerOutfit } from './people-avatars.js';
import { merge } from './merge.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const cache = new Map();
// shared materials; `over` ones belong to what is held in front of the eyes and are drawn after the world
export function mat(color, roughness = .82, over = false) {
  const key = color + roughness + over; let m = cache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness, emissive: color, emissiveIntensity: .15, transparent: over }); m.userData.noTerrain = true; cache.set(key, m); }
  return m;
}
export const SKIN = '#b98666', CLOTH = '#354151', CUFF = '#27313c', JEANS = '#2e3442', SHOE = '#1c1a19';

export function mesh(parent, geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.frustumCulled = false; parent.add(o); return o; }
export const box = (parent, w, h, l, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = mesh(parent, new THREE.BoxGeometry(w, h, l), m, x, y, z); o.rotation.set(rx, ry, rz); return o; };
export const ball = (parent, r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(parent, new THREE.SphereGeometry(r, 14, 10), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
// a capsule-like bar from a to b that never moves
export function rod(parent, a, b, r, m, r1 = r) {
  const d = b.clone().sub(a), len = d.length(), o = mesh(parent, new THREE.CylinderGeometry(r1, r, len, 10), m); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(UP, d.normalize());
  mesh(parent, new THREE.SphereGeometry(r, 10, 8), m).position.copy(a); mesh(parent, new THREE.SphereGeometry(r1, 10, 8), m).position.copy(b); return o;
}

// The meshes that never move within their group become one per material: a whole cockpit costs a few draw calls
export function bake(g) {
  const by = new Map();
  for (const o of [...g.children]) {
    if (!o.isMesh || Array.isArray(o.material) || o.material.map) continue;
    o.updateMatrix(); const q = o.geometry.toNonIndexed().applyMatrix4(o.matrix); q.deleteAttribute('uv'); o.geometry.dispose(); g.remove(o);
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(q);
  }
  for (const [m, list] of by) mesh(g, merge(list), m);
  return g;
}

const D = V();
// a tapered limb segment that is re-aimed every frame
function segment(parent, r0, r1, m) {
  const o = mesh(parent, new THREE.CylinderGeometry(r1, r0, 1, 16, 1, true), m);
  const end = mesh(parent, new THREE.SphereGeometry(r1, 14, 10), m);
  return (a, b) => { D.copy(b).sub(a); const l = D.length(); o.position.copy(a).addScaledVector(D, .5); o.scale.set(1, Math.max(l, 1e-4), 1); o.quaternion.setFromUnitVectors(UP, D.multiplyScalar(1 / (l || 1))); end.position.copy(b); };
}
const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), A = V(), B = V(), K = V(), H = V();
// the joint in the middle of a two-bone limb from a to c, bending towards `hint`
function joint(a, c, l1, l2, hint, out) {
  X.copy(c).sub(a); const d = X.length() || 1e-4; X.multiplyScalar(1 / d);
  const s = Math.max(1, d / (l1 + l2 - .004)), p = l1 * s, q = l2 * s, along = clamp((p * p - q * q + d * d) / (2 * d), 0, p), side = Math.sqrt(Math.max(0, p * p - along * along));
  Y.copy(hint).addScaledVector(X, -hint.dot(X)).normalize();
  return out.copy(a).addScaledVector(X, along).addScaledVector(Y, side);
}

// ---------------------------------------------------------------- hands, built with the wrist at the origin, fingers towards -z
// kind: 'bar' (closed round a bar that runs along x through BAR) or 'open' (relaxed). s: -1 left, 1 right
export const BAR = V(0, -.028, -.076);
export function makeHand(kind, s, over = false) {
  const g = new THREE.Group(), skin = mat(SKIN, .75, over);
  ball(g, .036, skin, 0, .001, -.042, 1.12, .52, 1.3);                               // palm
  ball(g, .026, skin, 0, 0, -.008, 1.05, .72, 1.1);                                  // heel of the hand
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * .0195 * s, k = i === 3 ? .9 : 1;
    let p;
    if (kind === 'bar') { const at = a => V(x, BAR.y + Math.cos(a) * .031 * k, BAR.z - Math.sin(a) * .031 * k); p = [V(x, .004, -.062), at(.45), at(1.5), at(2.6), at(3.4)]; }
    else p = [V(x, 0, -.068), V(x, -.006, -.096 - .004 * (1 - Math.abs(i - 1.5))), V(x, -.018, -.118 * k), V(x, -.031, -.132 * k)];
    for (let j = 1; j < p.length; j++) rod(g, p[j - 1], p[j], .0105 - j * .0006, skin, .0099 - j * .0006);
  }
  const t = kind === 'bar' ? [V(-s * .034, -.006, -.024), V(-s * .046, -.034, -.052), V(-s * .030, -.056, -.078)] : [V(-s * .033, -.008, -.026), V(-s * .056, -.016, -.056), V(-s * .060, -.026, -.084)];
  rod(g, t[0], t[1], .0138, skin, .0115); rod(g, t[1], t[2], .0115, skin, .0095);
  return bake(g);
}

// One's own arms, legs and trunk are those of the player's avatar (lib/people-avatars.js), the same that throws the punches:
// its meshes, skinned here to whatever shoulder, elbow and wrist the game asks for.
const me = () => OUTFITS[playerOutfit()];
const skins = new Map();
function skinMat(tex, over) {
  const key = tex.uuid + over; let m = skins.get(key);
  // no cut-outs: the atlas alpha is not one, and ate holes in the trousers
  if (!m) { m = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .12, transparent: over }); m.userData.noTerrain = true; m.side = THREE.DoubleSide; skins.set(key, m); }
  return m;
}
const LIMB_M = new THREE.Matrix4(), LIMB_F = new THREE.Matrix4(), LIMB_R = new THREE.Matrix4(), BX = V(), BY = V(), BZ = V(), DIR = V(), OUT = V(), FING = V(), DOWN = V(0, -1, 0);
function frame(M, dir, out) { BY.copy(dir).normalize().negate(); BX.copy(out).addScaledVector(BY, -out.dot(BY)); if (BX.lengthSq() < 1e-6) BX.set(1, 0, 0).addScaledVector(BY, -BY.x); BX.normalize(); BZ.crossVectors(BX, BY); return M.makeBasis(BX, BY, BZ); }
// the matrix that takes the rest bone (hanging from `from`, back of the hand outwards) to lie along dir at `at`
function bone(M, from, at, dir, out, stretch, s) {
  frame(M, dir, out); M.multiply(LIMB_M.makeScale(1, stretch, 1)); M.multiply(LIMB_R.copy(frame(LIMB_F, DOWN, BX.set(s, 0, 0))).transpose()); M.multiply(LIMB_M.makeTranslation(-from.x, -from.y, -from.z)); M.elements[12] += at.x; M.elements[13] += at.y; M.elements[14] += at.z; return M;
}
function meshOf(parent, L, over) { const o = new THREE.Mesh(L.geo, skinMat(me().tex, over)); o.frustumCulled = false; o.userData.noPunch = true; if (over) o.renderOrder = 990; parent.add(o); return o; }

// An arm from the shoulder to a hand. to(shoulder, wrist, hand orientation, elbow hint)
export function makeArm(parent, s, kind, over = false) {
  const g = new THREE.Group(); parent.add(g);
  const L = limb(me(), s < 0 ? 3 : 6, true, kind === 'open'), hand = meshOf(g, L, over);
  const elbow = V(), w = V(), hint = V(), q = new THREE.Quaternion(), F = V(), back = V();
  const len = [L.joints[0].distanceTo(L.joints[1]), L.joints[1].distanceTo(L.joints[2])];
  // shoulder, elbow and wrist are where they are told; the back of the hand faces `back`, the fingers point along `dir`
  const draw = (shoulder, wrist, dir, backOfHand) => {
    DIR.copy(elbow).sub(shoulder); bone(L.M[0], L.joints[0], shoulder, DIR, backOfHand, DIR.length() / len[0], L.s);
    DIR.copy(wrist).sub(elbow); bone(L.M[1], L.joints[1], elbow, DIR, backOfHand, DIR.length() / len[1], L.s);
    bone(L.M[2], L.joints[2], wrist, dir, backOfHand, 1, L.s);
    skin(L, 0);
  };
  const arm = {
    group: g, hand,
    to(shoulder, wrist, quat, towards) {
      joint(shoulder, wrist, .31, .28, towards || hint.set(s * .8, -1, .35), elbow);
      draw(shoulder, wrist, FING.set(0, 0, -1).applyQuaternion(quat), OUT.set(0, 1, 0).applyQuaternion(quat));
    },
    // the hand closed on a bar at `at` whose direction is `axis`; the back of the hand faces `back`
    hold(shoulder, at, axis, backSide, towards) {
      F.copy(at).sub(shoulder); X.copy(axis).normalize(); if (X.x < 0) X.negate(); F.addScaledVector(X, -F.dot(X)).normalize();
      Z.copy(F).negate(); Y.crossVectors(Z, X).normalize(); if (Y.dot(backSide) < 0) { Y.negate(); Z.crossVectors(X, Y).normalize(); }
      M.makeBasis(X, Y, Z); q.setFromRotationMatrix(M);
      H.copy(BAR).applyQuaternion(q); K.copy(at).sub(H);
      this.to(shoulder, K, q, towards);
    },
    // forearm laid exactly from elbow to wrist (something is resting on it), the upper arm reaching it from the shoulder
    lay(shoulder, at, wrist, dir, backSide) { elbow.copy(at); draw(shoulder, w.copy(wrist), dir, backSide); },
    // a relaxed hand at the wrist, fingers pointing along `dir`, back of the hand facing `back`
    rest(shoulder, wrist, dir, backSide, towards) {
      joint(shoulder, wrist, .31, .28, towards || hint.set(s * .8, -1, .35), elbow); draw(shoulder, wrist, dir, back.copy(backSide));
    },
  };
  return arm;
}

// A leg from the hip to the ankle, with its shoe
export function makeLeg(parent, s) {
  const g = new THREE.Group(); parent.add(g);
  const L = limb(me(), s < 0 ? 9 : 12, false); meshOf(g, L, false);
  const knee = V(), hint = V(), ahead = V();
  const len = [L.joints[0].distanceTo(L.joints[1]), L.joints[1].distanceTo(L.joints[2])];
  return { group: g, to(hip, ankle, tip = 0, towards) {
    joint(hip, ankle, .43, .42, towards || hint.set(s * .12, .25, -1), knee);
    DIR.copy(knee).sub(hip); bone(L.M[0], L.joints[0], hip, DIR, OUT.set(L.s, 0, 0), DIR.length() / len[0], L.s);
    DIR.copy(ankle).sub(knee); bone(L.M[1], L.joints[1], knee, DIR, OUT, DIR.length() / len[1], L.s);
    bone(L.M[2], L.joints[2], ankle, ahead.set(0, -Math.cos(tip), -Math.sin(tip)), OUT, 1, L.s);
    skin(L, 0);
  } };
}

// The trunk, without head or arms, standing as the avatar stands (feet at y 0, facing -z)
export function makeTrunk(parent) {
  const o = me(), g = o.geo[0], P = g.attributes.position, U = g.attributes.aUv, B = g.attributes.aB, I = g.index.array, keep = [];
  const ok = i => U.getX(i) >= 0 && P.getY(i) < 1.47 && !(B.getX(i) >= 3 && B.getX(i) < 9);      // no arms
  // every triangle that touches the pelvis or the chest, those shared with the thighs included: the legs overlap them
  for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]]; if (v.every(ok) && v.some(i => B.getX(i) < 2)) keep.push(...v); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', P); geo.setAttribute('normal', g.attributes.normal); geo.setAttribute('uv', U); geo.setIndex(keep);
  const m = skinMat(o.tex, false).clone(); m.userData.noTerrain = true; m.side = THREE.DoubleSide;
  const mesh_ = new THREE.Mesh(geo, m); mesh_.frustumCulled = false; mesh_.userData.noPunch = true; parent.add(mesh_); return mesh_;
}

// ---------------------------------------------------------------- the phone in the hand
// The group is drawn in the camera's own space: screen towards +z. `flip` turns it into the left hand.
export function makePhone() {
  const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); root.visible = false;
  const skin = mat(SKIN, .75, true), body = mat('#15161a', .35, true), rim = mat('#4a4e55', .3, true);
  const W = .074, T = .009, L = .152;
  // body with rounded corners
  const s = new THREE.Shape(), r = .011, w = W / 2, h = L / 2; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const slab = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: true, bevelSize: .0016, bevelThickness: .0016, bevelSegments: 2 }); slab.translate(0, 0, -T);
  mesh(tilt, slab, [body, rim]);
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 272; const c = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }); glass.userData.noTerrain = true;
  const screen = mesh(tilt, new THREE.PlaneGeometry(W - .006, L - .008), glass, 0, 0, .0022);
  let scroll = 0, tab = 0, tap = null;
  function draw() {
    c.fillStyle = '#f4efe6'; c.fillRect(0, 0, 128, 272);
    const g = c.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, '#b4543a'); g.addColorStop(1, '#d98a5c');
    for (let i = 0; i < 9; i++) { const y = 92 + i * 34 - scroll % 34, n = i + Math.floor(scroll / 34); c.fillStyle = '#fff8ee'; c.fillRect(8, y, 112, 29); c.fillStyle = ['#a8432a', '#2f6f8f', '#c58a1c', '#3f7a3c'][(n + tab) % 4]; c.fillRect(13, y + 6, 17, 17); c.fillStyle = '#4a3a2e'; c.fillRect(36, y + 8, 44 + (n * 17 + tab * 9) % 34, 4); c.fillStyle = '#a2917f'; c.fillRect(36, y + 17, 28 + (n * 29) % 40, 4); }
    c.fillStyle = g; c.fillRect(0, 0, 128, 86); c.fillStyle = '#fff'; c.font = '600 19px sans-serif'; c.fillText('Bologna', 10, 42); c.font = '9px sans-serif'; c.fillText(new Date().toTimeString().slice(0, 5), 9, 13); c.fillRect(100, 7, 18, 6);
    for (const [x, col] of [[14, '#f2b93b'], [48, '#c81f3a'], [82, '#2f6f8f']]) { c.fillStyle = col; c.beginPath(); c.roundRect(x, 52, 26, 26, 7); c.fill(); c.fillStyle = '#fff'; c.fillRect(x + 7, 61, 12, 8); }
    if (tap) { c.fillStyle = `rgba(60,40,30,${.32 * (1 - tap.t)})`; c.beginPath(); c.arc(tap.x, tap.y, 6 + 14 * tap.t, 0, 7); c.fill(); }
    tex.needsUpdate = true;
  }
  draw();
  // the palm cups the back of the phone, the fingers come round the far edge, the thumb is over the screen
  const hand = new THREE.Group(); tilt.add(hand);
  ball(hand, .033, skin, .006, -.052, -.031, 1.15, 1.2, .55);
  ball(hand, .022, skin, .032, -.062, -.016, 1.05, 1.5, .8);                             // ball of the thumb
  for (let i = 0; i < 4; i++) {
    const y = -.022 - i * .0185, p = [V(.012, y - .012, -.033), V(-.020, y - .002, -.026), V(-w - .006, y + .003, -.015), V(-w - .004, y + .004, .004), V(-w + .008, y + .004, .010)];
    for (let j = 1; j < p.length; j++) rod(hand, p[j - 1], p[j], .0098 - j * .0006, skin, .0092 - j * .0006);
  }
  bake(hand); const thumb = new THREE.Group(); hand.add(thumb);
  const root0 = V(.043, -.070, -.006), tip = V(), mid = V();
  const t1 = segment(thumb, .0135, .0115, skin), t2 = segment(thumb, .0115, .0092, skin);
  // forearm from the wrist out of the bottom corner of the view
  const wrist = V(.030, -.095, -.026), elbow = V(.15, -.33, .06);
  const fore = segment(tilt, .030, .030, skin), sleeve = segment(tilt, .036, .054, mat(CLOTH, .9, true)), cuff = segment(tilt, .037, .038, mat(CUFF, .9, true));
  const a = V().copy(wrist).lerp(elbow, .2), b = V().copy(wrist).lerp(elbow, .3); fore(V(.012, -.058, -.028), a); cuff(a, b); sleeve(b, elbow);
  // the first thing drawn of the hand clears the depth, so that neither a wheel nor a wall can cut through it
  const wipe = mesh(root, new THREE.PlaneGeometry(1e-4, 1e-4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); wipe.material.userData.noTerrain = true; wipe.renderOrder = 989; wipe.onBeforeRender = r => r.clearDepth();
  root.traverse(o => { if (o !== wipe && o.isMesh) o.renderOrder = 1010; o.layers.enableAll(); });
  let next = .6, gesture = null, paint = 0;
  const to = V(), from = V(), rest = V(.020, -.022, .030);
  return {
    group: root,
    // k: 0 in the pocket … 1 in front of the eyes. side: 1 right hand, -1 left
    update(dt, time, k, side, aspect) {
      root.visible = k > .001; if (!root.visible) return;
      const e = k * k * (3 - 2 * k), narrow = Math.min(1, aspect / 1.6);
      // the panel of the phone lies on the right of the window: the hand is held a little left of it
      root.position.set((side > 0 ? .035 : -.13) * narrow, -.118 - (1 - e) * .34, -.43);
      root.rotation.set((1 - e) * -.7 - .32 + Math.sin(time * 1.3) * .012, side * (-.16) + Math.sin(time * .9) * .014, side * (.10 + (1 - e) * .35) + Math.sin(time * .7) * .008);
      root.scale.setScalar(.92);
      tilt.scale.x = side; screen.scale.x = side;                       // the left hand is the mirror image; the writing is not
      // the thumb: rests, then taps somewhere or swipes the list
      if (!gesture && (next -= dt) <= 0) { const swipe = Math.random() < .55; gesture = { t: 0, swipe, x: -.016 + Math.random() * .036, y: -.05 + Math.random() * .07, dur: swipe ? .5 : .34 }; if (!swipe && Math.random() < .35) tab++; }
      if (gesture) {
        const g = gesture; g.t += dt / g.dur; const u = Math.min(1, g.t), down = Math.sin(Math.PI * u);
        if (g.swipe) { to.set(g.x * .5, -.04 + u * .052, .034 - down * .028); if (u > .15 && u < .9) scroll += dt * 150; }
        else { to.set(g.x, g.y, .030 - down * .026); if (u > .5 && !g.done) { g.done = true; tap = { t: 0, x: (g.x + W / 2) / W * 128, y: (L / 2 - g.y) / L * 272 }; } }
        const w = Math.min(1, Math.min(u, 1 - u) * 4); tip.copy(rest).lerp(to, w);
        if (g.t >= 1) { gesture = null; next = .25 + Math.random() * 1.1; }
      } else tip.copy(rest);
      from.copy(root0); mid.copy(from).lerp(tip, .55).add(to.set(.014, -.004, .012)); t1(from, mid); t2(mid, tip);
      if (tap && (tap.t += dt * 3) >= 1) tap = null;
      if ((paint -= dt) <= 0) { paint = tap || gesture ? .05 : .4; draw(); }
    },
  };
}
