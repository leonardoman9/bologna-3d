// What one sees while somebody talks (CONTRACT.md, "Conversations on screen"): whoever speaks turns to the player, moves
// hands (recorded gestures, lib/talk-data.js) and mouth while their line is typed, and the camera goes to a close-up of
// them, smoothly, and back. Also: the mission's own people follow the player with their head when passing by.
// The player's camera is not touched: the close-up replaces it only while the frame is drawn (before / after).
import * as THREE from 'three';
import { CLIPS, FPS, NAMES } from './talk-data.js';
import { OUTFITS, PART } from './people-body.js';
import { isCharacter } from './people-avatars.js';
import { K, POSE } from './people-pose.js';

const AT = NAMES.map(n => K[n]), ARM = NAMES.map(n => /^[ah][LR]/.test(n)), N = NAMES.length, SWL = K.swL, SWR = K.swR, TURN = K.turn, DROP = K.drop;
const clips = { talk: [[], []], listen: [[], []] };
for (const [what, sex, , b64] of CLIPS) {
  const s = atob(b64), a = new Float32Array(s.length / 2);
  for (let i = 0; i < a.length; i++) a[i] = (s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8) << 16 >> 16;
  for (let i = 0; i < a.length; i++) a[i] /= 1000;
  clips[what][sex].push(a);
}
const HEAR = 3.5;                 // metres within which the mission's people look at who passes
// the camera from the face, and the lens: far enough to have the hands in the frame above the dialogue box
const WIDE = { dist: 1.5, fov: 40 }, TALL = { dist: 1.75, fov: 46 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = t => t * t * (3 - 2 * t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// how open the mouth is for a letter being said: vowels most, lips together for p, b, m and between words
function mouthFor(c) {
  c |= 32;
  if (c === 97 || c === 224) return 1;                              // a
  if (c === 111 || c === 242) return .8;                            // o
  if (c === 101 || c === 232 || c === 233) return .65;              // e
  if (c === 105 || c === 117 || c === 236 || c === 249) return .45; // i u
  if (c === 112 || c === 98 || c === 109) return .02;
  return c >= 97 && c <= 122 ? .25 : .06;
}

export function talkScene(ctx, ui) {
  const { camera, geo } = ctx;
  let open = false, fallback = null, speaker = null, speakerGen = 0, line = -1, clock = 0, said = 0, mouth = 0, weight = 0, fresh = true, playerSays = false;
  const cast = [];                 // who has spoken in this conversation: { p, gen, yaw }
  const face = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), eyeTo = new THREE.Vector3(), aimTo = new THREE.Vector3();
  const look = new THREE.Matrix4(), turn = new THREE.Quaternion(), keep = new THREE.Vector3(), keepTurn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let keepFov = 62, shown = false, fov = 40, side = .16;
  const hidden = [];

  // ---- the pose of who is in the conversation: called by layers/people.js while it works out this person's pose
  function act(tgt, p) {
    const talking = p === speaker && ui.typing, list = clips[talking ? 'talk' : 'listen'][p.woman ? 1 : 0];
    const clip = list[talking ? (line + p.id) % list.length : 0], frames = clip.length / N;
    // there and back again, so that there is never a jump at the end of a clip
    let t = (clock + p.id * 1.7) * FPS % (2 * frames - 2); if (t > frames - 1) t = 2 * frames - 2 - t;
    const i = Math.min(frames - 2, t | 0), u = t - i, a = i * N, b = a + N, looking = p.lookT > 0 ? tgt[TURN] : 0;
    const loaded = p.base === POSE.carry;      // arms under a load stay where they are
    for (let k = 0; k < N; k++) if (!(loaded && ARM[k])) tgt[AT[k]] = clip[a + k] + (clip[b + k] - clip[a + k]) * u;
    tgt[SWL] = tgt[SWR] = 0;
    if (p.lookT > 0) tgt[TURN] = looking + tgt[TURN] * .35;
  }

  const fit = p => p && p.on && !p.hidden && !p.dead && p.state !== 'fall' && !(p.fleeT > 0);
  // the person a line belongs to: a character with a face of their own wherever they are nearby, else whoever stands there
  function find(who) {
    if (!who || who === 'tu' || who === 'io' || who.toLowerCase() === 'avviso') return null;
    const list = ctx.people?.list, P = ctx.player; let best = null, near = 12;
    // a named extra of the scene (ctx.people.spawn accepts `name`)
    for (let i = 0; list && i < list.length; i++) {
      const p = list[i]; if (p.talkName !== who || !fit(p)) continue;
      const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < near) { near = d; best = p; }
    }
    if (best) return best;
    if (!isCharacter(who)) { const p = fallback?.alive ? fallback.person : null; return fit(p) ? p : null; }
    for (let i = 0; list && i < list.length; i++) {
      const p = list[i]; if (OUTFITS[p.outfit]?.story !== who || !fit(p)) continue;
      const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < near) { near = d; best = p; }
    }
    return best;
  }
  function take(p) {
    speaker = p; speakerGen = p.gen;
    if (!cast.some(c => c.p === p && c.gen === p.gen)) cast.push({ p, gen: p.gen, yaw: p.home ? p.home.wantYaw : p.wantYaw });
    p.actor = act; ctx.people.flag?.(p, PART.phone, 0); ctx.people.flag?.(p, PART.drink, 0);
  }
  function release() {
    for (const c of cast) if (c.p.gen === c.gen) { c.p.actor = null; if (c.p.home) c.p.home.wantYaw = c.yaw; else c.p.wantYaw = c.yaw; }
    cast.length = 0; speaker = null;
    ctx.people?.view?.m.uMouth.value.set(-1, 0, 0, 0);
  }

  // a building's wall between the face and the camera: come closer instead of going through it
  function room(x, z, ex, ez) {
    const m = geo.walls?.m; if (!m) return 1;
    let best = 1; const dx = ex - x, dz = ez - z;
    for (let i = Math.floor(Math.min(x, ex) / 16); i <= Math.floor(Math.max(x, ex) / 16); i++) for (let j = Math.floor(Math.min(z, ez) / 16); j <= Math.floor(Math.max(z, ez) / 16); j++) {
      const cell = m.get(i * 4096 + j); if (!cell) continue;
      for (let k = 0; k < cell.length; k++) {
        const w = cell[k]; if (w.off || w.meshed || !w.building) continue;
        const bx = w.b[0] - w.a[0], bz = w.b[1] - w.a[1], d = dx * bz - dz * bx; if (!d) continue;
        const t = ((w.a[0] - x) * bz - (w.a[1] - z) * bx) / d, v = ((w.a[0] - x) * dz - (w.a[1] - z) * dx) / d;
        if (t > 0 && t < best && v >= 0 && v <= 1) best = t;
      }
    }
    return best;
  }
  // where the camera wants to be for the one speaking now
  function frame(p) {
    const o = OUTFITS[p.outfit], P = ctx.player;
    face.set(p.x, (p.fl || 0) + p.y + (1.648 + (o.eye || 0) - .035 - p.pose[DROP]) * p.scale, p.z);
    let dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz);
    if (d < .05) { dx = -Math.sin(p.yaw); dz = -Math.cos(p.yaw); d = 1; }
    dx /= d; dz /= d;
    const c = Math.cos(side), s = Math.sin(side), x = dx * c + dz * s, z = dz * c - dx * s;
    const lens = camera.aspect < .8 ? TALL : WIDE, reach = lens.dist + .2;
    const far = clamp(room(p.x, p.z, p.x + x * reach, p.z + z * reach) * reach - .2, .5, lens.dist);
    fov = lens.fov;
    // the face a little above the middle of what the dialogue box leaves free; the hands below it
    const tall = 2 * far * Math.tan(fov * Math.PI / 360), at = clamp((ui.boxTop || .6) * .28, .14, .26);
    eyeTo.set(face.x + x * far, face.y + .03, face.z + z * far);
    aimTo.set(face.x, face.y - (.5 - at) * tall, face.z);
  }

  return {
    // person: whoever stands where the conversation takes place (a handle of ctx.people), if anybody
    begin(person) { release(); open = true; fallback = person || null; line = -1; fresh = true; mouth = 0; playerSays = false; },
    end() { open = false; fallback = null; release(); playerSays = false; },
    get speaker() { return speaker; },
    get weight() { return weight; },
    get mouth() { return mouth; },
    update(dt) {
      clock += dt;
      const P = ctx.player, list = ctx.people?.list;
      // the mission's own people turn their head to whoever passes close (layers/people.js does the turning)
      for (let i = 0; list && i < list.length; i++) {
        const p = list[i]; if (!p.mission && !OUTFITS[p.outfit]?.story) continue;
        const dx = P.x - p.x, dz = P.z - p.z, d2 = dx * dx + dz * dz; if (d2 > HEAR * HEAR || !fit(p)) continue;
        if (Math.abs(wrap(Math.atan2(-dx, -dz) - p.yaw)) > 1.9 && p.actor !== act) continue;      // behind their back
        const l = p.look = p.lookBuf || (p.lookBuf = [0, 0]); l[0] = P.x; l[1] = P.z; p.lookT = .25;
      }
      if (open) {
        if (ui.line !== line) {
          line = ui.line; const who = ui.speaker;
          if (!who || who === 'tu' || who === 'io' || who.toLowerCase() === 'avviso') { speaker = null; playerSays = true; }      // player or system line: back to the player's eyes
          else { playerSays = false; const p = find(who); if (p) take(p); else { speaker = null; if (isCharacter(who)) line = -1; } }
        }
        if (speaker && (speaker.gen !== speakerGen || !fit(speaker))) speaker = null;
        for (let i = 0; i < cast.length; i++) { const c = cast[i]; if (c.p.gen !== c.gen || !fit(c.p)) continue; const yaw = Math.atan2(c.p.x - P.x, c.p.z - P.z); if (c.p.home) c.p.home.wantYaw = yaw; else c.p.wantYaw = yaw; }
      }
      // the mouth, after the letters being typed
      const want = speaker && ui.typing ? mouthFor(ui.char) * (.45 + .55 * Math.abs(Math.sin((said += dt) * 11))) : 0;
      mouth += (want - mouth) * (1 - Math.exp(-dt * 24));
      const u = ctx.people?.view?.m.uMouth.value;
      if (u) { const jaw = speaker && OUTFITS[speaker.outfit].jaw; if (jaw && mouth > .01) u.set(speaker.id, mouth * .16, jaw[0], jaw[1]); else u.set(-1, 0, 0, 0); }
      // the camera
      const on = open && !!speaker && ctx.mode === 'walk';
      if (on) {
        frame(speaker);
        if (fresh || weight <= 0) { eye.copy(eyeTo); aim.copy(aimTo); fresh = false; }
        else { const k = 1 - Math.exp(-dt * 6); eye.lerp(eyeTo, k); aim.lerp(aimTo, k); }      // another speaks: across to them
      }
      // (while the next speaker is still on the way the shot stays where it is)
      if (ctx.mode !== 'walk') weight = 0;
      else if (playerSays) weight = clamp(weight - dt / .55, 0, 1);      // back to the player's eyes while their line is up
      else weight = clamp(weight + (on || open && weight > 0 && !speaker ? dt / .7 : -dt / .55), 0, 1);
    },
    // ---- only while drawing (main.js)
    before() {
      shown = weight > 0; if (!shown) return;
      const k = ease(weight);
      keep.copy(camera.position); keepTurn.copy(camera.quaternion); keepFov = camera.fov;
      look.lookAt(eye, aim, up); turn.setFromRotationMatrix(look);
      camera.position.lerp(eye, k); camera.quaternion.slerp(turn, k); camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix();
      hidden.length = 0;
      // what one holds in front of the eyes (hands, boxes, phone, weapon) is not part of the shot
      if (weight > .12) for (let i = 0; i < camera.children.length; i++) { const c = camera.children[i]; if (c.visible) { c.visible = false; hidden.push(c); } }
      camera.updateMatrixWorld();
    },
    after() {
      if (!shown) return;
      camera.position.copy(keep); camera.quaternion.copy(keepTurn); camera.fov = keepFov; camera.updateProjectionMatrix();
      for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
      hidden.length = 0; camera.updateMatrixWorld();
    },
  };
}
