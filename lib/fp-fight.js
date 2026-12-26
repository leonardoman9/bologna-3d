// Fighting seen through one's own eyes: the arms (and, kicking, the leg) of one of the realistic avatars, moved by motion
// capture (lib/fight-data.js), with the combo, the weight of each blow and the knock it gives to the view.
// The recordings give the path and the timing; where the fist starts (the guard) and where it lands (the middle of the
// view) are set here, so that every blow is seen and goes where one looks.
import * as THREE from 'three';
import { OUTFITS } from './people-body.js';
import { AVATARS } from './people-avatars.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { CLIPS, FPS } from './fight-data.js';

// seconds from the press to the contact and to the end; damage; how hard it shoves (m/s) and how much it dazes
export const MOVES = {
  jab:      { hit: .12, end: .40, dmg: 6,  push: .55, daze: .55, goal: [-.03, -.07, -.56], roll: .5 },
  cross:    { hit: .19, end: .54, dmg: 10, push: 1.15, daze: 1.0, goal: [.02, -.075, -.58], roll: 1 },
  hook:     { hit: .21, end: .56, dmg: 11, push: .95, daze: 1.25, goal: [.0, -.065, -.48], roll: .9 },
  uppercut: { hit: .23, end: .62, dmg: 12, push: .9, daze: 1.45, goal: [.03, -.055, -.45], roll: 0 },
  kick:     { hit: .31, end: .80, dmg: 14, push: 2.3, daze: 1.6, goal: [.04, -.38, -.80], leg: true, sound: 'hitKick' },
  // the kicks of the right button: the front-kick recording, bent by hand (arc = how far out the foot swings round,
  // lift = how much the hip rises, knee = how much the knee opens out, chamber = how high it is drawn up first)
  teep:     { hit: .30, end: .80, dmg: 7,  push: 3.3, daze: 1.1, goal: [.02, -.40, -.95], leg: true, sound: 'teep', chamber: .22 },
  lowkick:  { hit: .26, end: .70, dmg: 9,  push: .5,  daze: 1.2, goal: [-.08, -1.08, -.68], leg: true, sound: 'lowKick', arc: .45, knee: .16 },
  round:    { hit: .33, end: .86, dmg: 14, push: 1.8, daze: 1.7, goal: [-.10, -.45, -.74], leg: true, sound: 'hitKick', arc: .52, knee: .26, lift: .10 },
  highkick: { hit: .40, end: 1.0, dmg: 18, push: 1.6, daze: 2.6, goal: [-.08, -.06, -.76], leg: true, sound: 'highKick', arc: .55, knee: .28, lift: .28 },
};
for (const k in MOVES) if (MOVES[k].leg) CLIPS[k] = CLIPS.kick;
const WINDOW = .8;                                               // seconds after a blow in which the next still belongs to the combination
const KICKS = { teep: 1, lowkick: 1, round: 1, highkick: 1 };
const COMBO = ['jab', 'cross', 'hook', 'uppercut', 'kick'];
const GUARD = [[-.155, -.19, -.41], [.165, -.21, -.38]];       // where the fists wait, from the eyes: left, right
const EYE = new THREE.Vector3(0, .17, -.07);                     // the eyes from the base of the neck, as in the recordings
const UPPER = .30, FORE = .262, THIGH = .41, CALF = .405;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const V = () => new THREE.Vector3();

// the same avatar with its fingers closed by its own finger bones (tools/bake-people.py --fists): arms only
const FISTS = 'Male_Adult_04';
const fists = await new GLTFLoader().loadAsync(new URL(`../models/people/${FISTS}-fists.glb`, import.meta.url).href).then(gltf => {
  const g = gltf.scene.getObjectByName('lod0').geometry, P = g.attributes.position, U = g.attributes.uv, B = g.attributes._ab, n = P.count;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), ab = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { pos.set([P.getX(i) * 2, P.getY(i) * 2, P.getZ(i) * 2], i * 3); uv.set([U.getX(i), U.getY(i)], i * 2); ab.set([B.getX(i), B.getY(i), B.getZ(i) / 255, 0], i * 4); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', g.attributes.normal); out.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('aB', new THREE.BufferAttribute(ab, 4)); out.setIndex(g.index);
  return out;
}).catch(e => { console.warn('fists', e.message || e); return null; });

// ---- the limbs, cut out of an avatar and skinned here (two bones a vertex, a few hundred vertices)
export function limb(o, first, hand, open = false) {
  const g = hand && !open && fists && o.av === FISTS ? fists : o.geo[0], P = g.attributes.position, N = g.attributes.normal, U = g.attributes.aUv, B = g.attributes.aB, I = g.index.array;
  const own = v => v >= first && v < first + 3;
  // a leg also takes the vertices it only shares with the pelvis, or the top of the thigh is missing when one looks down
  const mine = i => (own(B.getX(i)) || !hand && own(B.getY(i))) && U.getX(i) >= 0;
  const map = new Map(), src = [], idx = [];
  const take = i => { let j = map.get(i); if (j === undefined) { map.set(i, j = src.length); src.push(i); } return j; };
  for (let t = 0; t < I.length; t += 3) if (mine(I[t]) && mine(I[t + 1]) && mine(I[t + 2])) idx.push(take(I[t]), take(I[t + 1]), take(I[t + 2]));
  const n = src.length, rest = new Float32Array(n * 3), rn = new Float32Array(n * 3), bone = new Uint8Array(n * 2), w = new Float32Array(n), uv = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) {
    const i = src[k], a = B.getX(i), b = B.getY(i), local = v => v >= first && v < first + 3 ? v - first : 0;
    rest.set([P.getX(i), P.getY(i), P.getZ(i)], k * 3); rn.set([N.getX(i), N.getY(i), N.getZ(i)], k * 3); uv.set([U.getX(i), U.getY(i)], k * 2);
    bone[k * 2] = local(a); bone[k * 2 + 1] = local(b); w[k] = B.getZ(i);
  }
  const X = (hand ? o.J.sh : o.J.hip) * (first === 3 || first === 9 ? -1 : 1), s = Math.sign(X);
  const joints = hand ? [[X, 1.415, 0], [X, 1.115, 0], [X, .853, 0]] : [[X, .90, 0], [X, .49, 0], [X, .085, 0]];
  if (hand) {
    for (let k = 0; k < n; k++) if (rest[k * 3 + 1] > .86) { rest[k * 3] = X + (rest[k * 3] - X) * .87; rest[k * 3 + 2] *= .87; }      // sleeves: this near the eyes they read as huge
  }
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  return { geo, rest, rn, bone, w, n, s, joints: joints.map(j => new THREE.Vector3(...j)), pos, nor, M: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] };
}
const d = V(), e = V(), h = V(), bx = V(), by = V(), bz = V(), T = new THREE.Matrix4();
// M: rest bone (hanging down from `from`, hinge +x) -> in front of the eyes, from `at` along `dir` with that hinge
function place(M, from, at, dir, hinge) {
  by.copy(dir).negate().normalize(); bx.copy(hinge).addScaledVector(by, -hinge.dot(by)).normalize(); bz.crossVectors(bx, by);
  M.makeBasis(bx, by, bz).setPosition(at); return M.multiply(T.makeTranslation(-from.x, -from.y, -from.z));
}
const mid = V(), end = V(), hinge = V(), pole = V(), updir = V(), lodir = V(), p0 = V(), p1 = V(), n0 = V(), n1 = V();
// root, the wanted end and a hint for the middle joint -> the limb, bones at their true lengths (nothing ever stretches)
function pose(L, root, to, hint, l1, l2, roll) {
  d.copy(to).sub(root); let len = d.length(); d.divideScalar(len || 1);
  if (len > l1 + l2 - .006) { root.addScaledVector(d, len - (l1 + l2 - .006)); len = l1 + l2 - .006; }     // the shoulder goes with it
  len = Math.max(len, .09);
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), side = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  pole.copy(hint).sub(root); pole.addScaledVector(d, -pole.dot(d)); if (pole.lengthSq() < 1e-6) {
    pole.set(Math.abs(d.x) < .8 ? L.s : 0, Math.abs(d.x) < .8 ? 0 : -1, 0);
    pole.addScaledVector(d, -pole.dot(d));
  } pole.normalize();
  mid.copy(root).addScaledVector(d, a).addScaledVector(pole, side); end.copy(root).addScaledVector(d, len);
  updir.copy(mid).sub(root).normalize(); lodir.copy(end).sub(mid).normalize();
  if (l1 === THIGH) hinge.crossVectors(d, pole); else hinge.crossVectors(pole, d);          // knees fold the other way from elbows
  hinge.normalize();
  place(L.M[0], L.joints[0], root, updir, hinge); place(L.M[1], L.joints[1], mid, lodir, hinge); place(L.M[2], L.joints[2], end, lodir, hinge);
  skin(L, roll);
}
export function skin(L, roll) {
  const { rest, rn, bone, w, n, M, joints, s } = L, P = L.pos.array, N = L.nor.array, X = joints[1].x, y0 = joints[1].y, y1 = joints[2].y;
  for (let k = 0; k < n; k++) {
    const i = k * 3; let x = rest[i], y = rest[i + 1], z = rest[i + 2], nx = rn[i], ny = rn[i + 1], nz = rn[i + 2];
    if (roll && y < y0) {                                          // the forearm turns about its own length: palm down as it lands
      const a = roll * s * clamp((y0 - y) / (y0 - y1), 0, 1), c = Math.cos(a), q = Math.sin(a), dx = x - X, mx = nx;
      x = X + c * dx + q * z; z = c * z - q * dx; nx = c * mx + q * nz; nz = c * nz - q * mx;
    }
    const b0 = bone[k * 2], b1 = bone[k * 2 + 1], t = w[k];
    p0.set(x, y, z).applyMatrix4(M[b0]); n0.set(nx, ny, nz).transformDirection(M[b0]);
    if (t > .002 && b1 !== b0) { p1.set(x, y, z).applyMatrix4(M[b1]); p0.lerp(p1, t); n1.set(nx, ny, nz).transformDirection(M[b1]); n0.lerp(n1, t); }
    P[i] = p0.x; P[i + 1] = p0.y; P[i + 2] = p0.z; N[i] = n0.x; N[i + 1] = n0.y; N[i + 2] = n0.z;
  }
  L.pos.needsUpdate = L.nor.needsUpdate = true;
}

function skinMaterial(tex) {
  // no alphaTest: see lib/fp-kit.js
  const m = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .12 });
  m.userData.noTerrain = true;
  // drawn over the world (a fist never sinks into a wall) but still hiding its own far side
  // the game's own hook stays first: without it the arms are lifted by the height of the ground a second time and leave the view
  const flat = m.onBeforeCompile;
  m.onBeforeCompile = function (s, r) { flat.call(this, s, r); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;'); };
  m.customProgramCacheKey = () => 'fpFight';
  return m;
}
function build() {
  const all = AVATARS.map(i => OUTFITS[i]), o = all.find(o => o.av === FISTS) || all.find(o => !o.sex) || all[0];
  if (!o) return null;
  const root = new THREE.Group(), m = skinMaterial(o.tex);
  const make = (first, hand) => { const L = limb(o, first, hand), mesh = new THREE.Mesh(L.geo, m); mesh.frustumCulled = false; mesh.renderOrder = 1000; mesh.userData.noPunch = true; L.mesh = mesh; root.add(mesh); return L; };
  return { root, arms: [make(3, true), make(6, true)], leg: make(12, false) };
}

// the recording of a move at u seconds after the press -> frame position (wind-up, contact and return each at their pace)
function frameAt(clip, mv, u) {
  const n = clip.d.length - 1;
  if (u < mv.hit) { const t = clamp(u / mv.hit, 0, 1); return clip.hit * (t * (.55 + .45 * t)); }        // gathers speed into the blow
  return clip.hit + (n - clip.hit) * clamp((u - mv.hit) / (mv.end - mv.hit), 0, 1);
}
// how far the blow is from the guard: 0 at the start and the end, 1 at the contact
function reachAt(mv, u) {
  if (u < mv.hit) { const t = clamp((u - mv.hit * .3) / (mv.hit * .7), 0, 1); return t * t * (2 - t); }
  const t = clamp((u - mv.hit - .03) / (mv.end - mv.hit - .06), 0, 1); return 1 - ease(t);
}
const sample = (clip, f, k, out) => {
  const i = Math.floor(f), j = Math.min(clip.d.length - 1, i + 1), t = f - i, a = clip.d[i], b = clip.d[j];
  return out.set(mix(a[k], b[k], t) / 1000, mix(a[k + 1], b[k + 1], t) / 1000, mix(a[k + 2], b[k + 2], t) / 1000).sub(EYE);
};

export function createFpFight(ctx, camera, { onHit, onStart, aim }) {
  let rig = null;
  const TURN = new THREE.Euler();
  const state = { move: null, t: 0, hold: 0, queued: false, chain: 0, since: 9, guard: 0, done: false, low: false, hist: [], bonus: 1, struck: false, leftBusy: false, rightBusy: false, clock: 0, connected: false, power: 1, pending: 1, wind: 0 };
  const shake = { p: 0, y: 0, r: 0, vp: 0, vy: 0, vr: 0 };
  const sh = V(), el = V(), wr = V(), goal = V(), off = V(), w0 = V(), wh = V(), prev = [V(), V()], shown = [V(), V()];
  let fade = 1;

  function start(name) {
    state.power = state.pending; state.pending = 1; state.wind = 0;
    state.move = name; state.t = 0; state.done = false; state.queued = false; state.connected = false; fade = 0;
    state.hist.push(name); if (state.hist.length > 4) state.hist.shift();
    prev[0].copy(shown[0]); prev[1].copy(shown[1]);
    onStart?.(name, MOVES[name]);
  }
  // a hand that holds food, a cigarette or the phone does not punch
  const taken = name => !MOVES[name].leg && (CLIPS[name].side > 0 ? state.rightBusy : state.leftBusy);
  function next() {
    if (state.since >= WINDOW) state.hist.length = 0;
    state.bonus = 1;
    // a punch that answers a kick of the right button: the cross, harder
    if (KICKS[state.hist[state.hist.length - 1]] && !taken('cross')) { state.bonus = 1.25; state.chain = 2; start('cross'); return; }
    let i = state.since < .5 ? state.chain : 0;
    let name = COMBO[i % COMBO.length];
    if (state.leftBusy && state.rightBusy) name = 'kick';
    else while (taken(name)) { i++; name = COMBO[i % COMBO.length]; }
    state.chain = (i + 1) % COMBO.length;
    start(name);
  }
  // The right button: which kick depends on where one looks (aim()) and on what was thrown just before
  function nextKick() {
    if (state.since >= WINDOW) state.hist.length = 0;
    const H = state.hist, last = H[H.length - 1], zone = aim?.() || 'mid';
    state.bonus = 1; state.chain = 0; state.low = zone === 'down';
    if (zone === 'down') { H.length = 0; start('kick'); return; }               // at somebody on the ground: as it always was
    let name = zone === 'low' ? 'lowkick' : zone === 'high' ? 'highkick' : last && !KICKS[last] ? 'round' : 'teep';
    const mark = zone === 'mid' && (last === 'teep' || last === 'round') && state.struck;       // question mark: body, then head
    if (mark) name = 'highkick';
    const combo = mark || H.length >= 2;
    if (combo) state.bonus = name === 'highkick' ? 1.35 : 1.2;
    start(name);
  }
  // Q or a click: begins a punch; the right button (kick): a kick. Pressed again during a blow, the next follows it without a pause
  const arm = () => { if (!rig) { rig = build(); if (rig) { rig.root.traverse(o => o.layers.enableAll()); camera.add(rig.root); } } };
  // the button held down: the blow is wound up (0…1), and given when it is let go
  function windup(c) { if (c > 0) arm(); state.wind = c; }
  function press({ low = false, kick = false, power = 1 } = {}) {
    arm(); state.pending = power; state.wind = 0;
    if (!kick) state.low = low;
    if (state.move) { if (state.t > MOVES[state.move].hit * .5) state.queued = kick ? 'kick' : 'punch'; return; }
    if (kick) nextKick(); else next();
  }
  function hands(dt) {
    const name = state.move, mv = name && MOVES[name], clip = name && CLIPS[name], guard = CLIPS.jab;
    const breathe = Math.sin(state.clock * 3.1) * .004;
    fade = Math.min(1, fade + dt / .08);
    for (let a = 0; a < 2; a++) {
      const L = rig.arms[a], s = a ? 1 : -1, o = a * 9;
      const striking = name && !mv.leg && clip.side === s;
      // the guard pose of the recordings, moved to where the game wants the fists
      sample(guard, 0, o, sh); sample(guard, 0, o + 3, el); sample(guard, 0, o + 6, w0);
      wr.set(GUARD[a][0], GUARD[a][1] + breathe * (a ? 1 : -1), GUARD[a][2]); let roll = 0;
      if (striking) {
        const f = frameAt(clip, mv, state.t), r = reachAt(mv, state.t), k = o;
        sample(clip, f, k, sh); sample(clip, f, k + 3, el); sample(clip, f, k + 6, wh);
        sample(clip, 0, k + 6, w0); sample(clip, clip.hit, k + 6, goal);
        off.set(GUARD[a][0], GUARD[a][1], GUARD[a][2]).sub(w0).multiplyScalar(1 - r);
        const g = mv.goal, low = state.low ? 1 : 0;
        off.x += (g[0] - goal.x) * r; off.y += (g[1] - low * .2 - goal.y) * r; off.z += (g[2] - low * .0 - goal.z - .1 * (state.power - 1)) * r;
        wr.copy(wh).add(off); el.addScaledVector(off, .55); sh.addScaledVector(off, .1); sh.z -= .10 * state.power * r; sh.x -= s * .05 * state.power * r;
        if (name === 'hook') { el.x += s * .34 * r; el.y += .22 * r; }                              // elbow out and up: the arm comes round
        if (name === 'uppercut') { const dip = state.t < mv.hit ? Math.sin(Math.PI * clamp(state.t / mv.hit, 0, 1)) : 0; wr.y -= .17 * dip; el.y -= .18; }
        roll = -Math.PI / 2 * mv.roll * r;
      } else {
        off.set(GUARD[a][0], GUARD[a][1], GUARD[a][2]).sub(w0); el.addScaledVector(off, .6);
        // the other hand stays up by the chin while one strikes, drawn in a little
        if (name && !mv.leg) { const r = reachAt(mv, state.t); wr.x -= s * .02 * r; wr.z += .05 * r; }
        if (name && mv.leg) { const r = reachAt(mv, state.t), up = state.bonus > 1; wr.x += s * (up ? .02 : .10) * r; wr.y += (up ? .03 : -.08) * r; wr.z += .05 * r; }      // in a combination the guard stays up
      }
      // winding up: the right fist drawn back by the ribs, trembling as it fills
      if (state.wind > 0 && !striking) { const w = state.wind, j = w >= 1 ? Math.sin(state.clock * 47) * .006 : 0; if (a) { wr.x += .09 * w + j; wr.y += -.05 * w + j; wr.z += .2 * w; el.z += .14 * w; el.x += .06 * w; } else { wr.z -= .05 * w; wr.y += .03 * w; } }
      // shoulders low and wide: the arms come in from the lower corners instead of filling the view
      el.x += s * .07; el.y -= .08; sh.x += s * .07; sh.y -= .17;
      if (fade < 1 && name) wr.lerpVectors(prev[a], wr, fade);
      shown[a].copy(wr);
      // below the view until the guard is up
      const up = ease(clamp(state.guard, 0, 1)); wr.y -= (1 - up) * .3; el.y -= (1 - up) * .3; sh.y -= (1 - up) * .2;
      L.mesh.visible = !(s > 0 ? state.rightBusy : state.leftBusy);
      if (L.mesh.visible) pose(L, sh, wr, el, UPPER, FORE, roll);
    }
  }
  function leg() {
    const L = rig.leg, mv = state.move && MOVES[state.move], clip = CLIPS.kick; L.mesh.visible = !!mv?.leg;
    if (!L.mesh.visible) return;
    const f = frameAt(clip, mv, state.t), r = reachAt(mv, state.t);
    // the fighter of the recording steps and leans: the leg is taken from the hip, which here stays under oneself
    sample(clip, clip.hit, 0, w0); sample(clip, clip.hit, 6, goal).sub(w0);
    sample(clip, f, 0, sh); sample(clip, f, 3, el).sub(sh); sample(clip, f, 6, wr).sub(sh);
    // looking down, the leg belongs to the body and not to the eyes: it is turned back level and starts where the hip is
    const pitch = Math.min(0, TURN.setFromQuaternion(camera.quaternion, 'YXZ').x), down = clamp(pitch / -.6, 0, 1); L.mesh.rotation.x = -pitch;
    sh.set(.10, -.70 - .06 * down, .04 + .34 * down - .06 * r); const g = mv.goal; off.set(g[0], g[1] - (state.low ? .4 : 0), g[2] - .12 * (state.power - 1)).sub(goal).sub(sh).multiplyScalar(r);
    wr.add(sh).add(off); el.add(sh).addScaledVector(off, .5);
    if (mv.arc) { wr.x += mv.arc * 4 * r * (1 - r); el.x += mv.arc * 2 * r * (1 - r) + mv.knee * r; el.y += mv.knee * .5 * r; }      // round from the side
    if (mv.chamber) { const c = Math.sin(Math.PI * clamp(state.t / mv.hit, 0, 1)); el.y += mv.chamber * c; wr.y += mv.chamber * .4 * c; }
    if (mv.lift) { sh.y += mv.lift * r; el.y += mv.lift * .5 * r; }
    // at rest the foot is out of sight below
    wr.y -= .25 * (1 - r); el.y -= .2 * (1 - r); sh.y -= .15 * (1 - r);
    pose(L, sh, wr, el, THIGH, CALF, 0);
  }

  return {
    state, press, windup, MOVES,
    get active() { return !!state.move || state.guard > .02; },
    get drawn() { return !!rig?.root.visible; },
    cancel() { state.wind = 0; state.pending = 1; state.move = null; state.queued = false; state.guard = 0; state.hold = 0; if (rig) rig.root.visible = false; },
    // the blow has met something: the fist stops on it for an instant and the view takes the shock
    connect(strength, side) { strength = Math.min(5, strength); state.connected = true; state.hold = .035 + .03 * strength; shake.vp += (state.move === 'uppercut' ? .5 : -.32) * strength; shake.vr += side * .35 * strength; shake.vy += side * .2 * strength; },
    update(dt) {
      state.clock += dt;
      if (state.move && taken(state.move)) { state.move = null; state.queued = false; state.hist.length = 0; }      // that hand has just been given something to hold
      const name = state.move;
      if (state.wind > 0 && !name) { state.guard = Math.min(1, state.guard + dt / .12); state.idle = 0; state.since += dt; }
      else if (name) {
        const mv = MOVES[name];
        if (state.hold > 0) state.hold -= dt; else state.t += dt;
        if (!state.done && state.t >= mv.hit) { state.done = true; state.t = mv.hit; onHit?.(name, mv); }
        // the next blow of the combination cuts the return short
        if (state.queued && state.t >= mv.hit + (mv.end - mv.hit) * .3) { state.since = 0; if (state.queued === 'kick') nextKick(); else next(); }
        else if (state.t >= mv.end) { state.move = null; state.since = 0; }
        state.guard = Math.min(1, state.guard + dt / .07); state.idle = 0;
      } else {
        state.since += dt; state.idle = (state.idle || 0) + dt;
        if (state.idle > 1.4) state.guard = Math.max(0, state.guard - dt / .3);
      }
      // the view: a damped spring, plus a lean into the blow
      for (const k of ['p', 'y', 'r']) { const v = 'v' + k; shake[v] += (-260 * shake[k] - 24 * shake[v]) * Math.min(dt, .03); shake[k] += shake[v] * Math.min(dt, .03); }
      if (!rig) return;
      rig.root.visible = !!state.move || state.guard > .02;
      if (rig.root.visible) { hands(dt); leg(); }
    },
    // turns the camera (after it has been aimed): the weight of one's own blow, and the shock of landing it
    sway(cam) {
      const mv = state.move && MOVES[state.move], r = mv ? reachAt(mv, state.t) : 0, s = state.move ? CLIPS[state.move].side : 0;
      const leg_ = !!mv?.leg, back = state.wind * .035 + (state.wind >= 1 ? Math.sin(state.clock * 47) * .0025 : 0), p = back + shake.p - (leg_ ? (state.move === 'highkick' ? .06 : state.move === 'lowkick' ? .24 : .2) * r : .012 * r) + (state.move === 'uppercut' ? .025 * r : 0);
      const y = shake.y + (state.move && !leg_ ? s * .022 * r : leg_ && mv.arc ? .06 * r : 0), z = shake.r - s * .012 * r + (leg_ && mv.arc ? .05 * r : 0);      // round kicks turn the hips
      if (p || y || z) { const big = 1 + (state.power - 1) * r; cam.rotateY(y * big); cam.rotateX(p * big); cam.rotateZ(z * big); }
    },
  };
}
