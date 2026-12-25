import { makeEarphones } from '../lib/earphones.js';
// Oneself in first person: the body one sees when looking down, the inside of whatever one is driving with one's own arms
// and legs on it, the seated body on a bus, and the phone held up while it is open (P). Runs after every other layer, so
// the camera is already where this frame will draw it from.
import * as THREE from 'three';
import { V, makeArm, makeLeg, makeTrunk, makePhone } from '../lib/fp-kit.js';
import { carCockpit, modelCockpit, twoCockpit, transitCockpit } from '../lib/fp-cockpit.js';
import { makeSitBody } from '../lib/sit-body.js';

const EYE = 1.7;

// Standing and walking: the feet where one stands, a chest set well back from the eyes, arms hanging by the sides
function walker(scene, ctxKick) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  makeTrunk(root).position.z = .27;      // set well back from the eyes
  const legs = [makeLeg(root, -1), makeLeg(root, 1)], arms = [makeArm(root, -1, 'open'), makeArm(root, 1, 'open')];
  const hip = V(), foot = V(), sh = V(), wrist = V(), dir = V(), back = V(), elbow = V();
  let phase = 0, gait = 0, px = null, pz = null;
  return {
    group: root,
    update(dt, x, y, z, yaw, lift, busy) {
      let step = px === null ? 0 : Math.hypot(x - px, z - pz); px = x; pz = z; if (step > 2) step = 0;     // a jump across the city is not a stride
      const v = dt > 0 ? step / dt : 0; gait += (Math.min(1, v / 4) - gait) * Math.min(1, dt * 8); phase += step / (v > 7 ? 2.6 : 1.7) * Math.PI * 2;
      root.position.set(x, y, z); root.rotation.y = yaw;
      const run = v > 7 ? 1 : 0, air = Math.min(.4, lift), tuck = air * .5;
      for (const k of [-1, 1]) {
        const i = k < 0 ? 0 : 1, w = phase + (k > 0 ? Math.PI : 0), s = Math.sin(w), c = Math.cos(w);
        hip.set(k * .095, .91, .23); foot.set(k * .12, .085 + Math.max(0, c) * (.09 + .14 * run) * gait + tuck, .05 - s * (.3 + .16 * run) * gait - tuck * .3);
        legs[i].to(hip, foot, Math.max(0, c) * s * .35 * gait);
        legs[i].group.visible = !(k > 0 && ctxKick());      // the kicking leg is drawn by lib/fp-fight.js
        const swing = s * gait * (run ? .34 : .2);
        sh.set(k * .22, 1.40, .28); wrist.set(k * .285, .87 + Math.abs(swing) * .25 + run * .18, .18 + swing);
        dir.set(-k * .03, -1, -.12 - swing * .4); back.set(k, 0, 0);
        arms[i].rest(sh, wrist, dir, back, elbow.set(k * .5, 0, 1));
        arms[i].group.visible = !(busy === k || busy === 2);
      }
    },
  };
}

export async function add(ctx) {
  const { scene, camera } = ctx, H = (x, z) => ctx.geo.height?.(x, z) ?? 0;
  const body = walker(scene, () => !!ctx.kicking), sitter = makeSitBody(scene), phone = makePhone(), cockpits = new Map();
  const bodyEarphones = makeEarphones(), photoEarphones = makeEarphones(); bodyEarphones.name = 'player-earphones-first-person'; photoEarphones.name = 'player-earphones-photo'; body.group.add(bodyEarphones); scene.add(photoEarphones);
  camera.add(phone.group); if (!camera.parent) scene.add(camera);
  const prepare = o => { o.traverse(q => q.layers.enableAll()); scene.add(o); return o; };
  body.group.traverse(o => o.layers.enableAll());
  const cockpit = (key, make) => { let c = cockpits.get(key); if (!c) { c = make(); c.earphones = makeEarphones(); c.earphones.name = 'player-earphones-cockpit'; c.root.add(c.earphones); c.root.visible = false; c.root.userData.cockpit = true; prepare(c.root); cockpits.set(key, c); } return c; };
  const eyeAt = new THREE.Vector3(), E = new THREE.Euler(), written = new THREE.Quaternion();
  let k = 0, side = 1, shown = null, seatedOn = false, clock = 0;

  return dt => {
    clock += dt;
    const open = !!ctx.phone?.isOpen, walk = ctx.mode === 'walk';
    k = walk ? Math.max(0, Math.min(1, k + (open ? dt : -dt) / .38)) : 0;
    const right = !!ctx.food?.held || !!ctx.tobacco?.smoking;
    if (k < .02) side = right ? -1 : 1;                                  // which hand takes it out; it keeps it until it is put away
        // which of one's arms are busy elsewhere: -1 left, 1 right, 2 both
    let busy = k > .12 ? side : 0; if (right) busy = busy === -1 ? 2 : 1; if (ctx.punching) busy = busy && busy !== ctx.punching ? 2 : ctx.punching;
    const taken = ctx.carry?.arms;                                          // arms drawn by layers/carry.js
    if (taken === 2) busy = 2; else if (taken === 1) busy = busy && busy !== 1 ? 2 : 1;

    const D = ctx.traffic?.driving, M = ctx.transit?.manual, driver = ctx.driver;
    // from outside (chase camera, getting in or out, thrown off) there is no hand in front of the lens: the figure has the phone
    const eyes = !(D?.board.active || D?.v && driver === D.api && !D.first || M?.v && driver === M.api && !M.first);
    phone.update(dt, clock, eyes ? k : 0, side, camera.aspect);
    ctx.phoneHand = eyes && k > .01 ? side : 0;                       // the fists leave that hand to the phone
    let now = null, standing = false, seated = false;
    if (walk && D?.v && driver === D.api) {
      const v = D.v;
      if (D.first && !D.board.active) {
        const two = v.t.two, c = now = v.model && v.cab ? cockpit('model:' + v.model, () => modelCockpit(v.t, v.cab)) : v.model && v.ride ? cockpit('two:' + v.model, () => twoCockpit(v.t, v.view)) : cockpit(v.t.n, () => two ? twoCockpit(v.t) : carCockpit(v.t));
        c.root.position.set(v.x, (v.y || 0) + (v.stepY || 0) + (ctx.geo.vfloor?.(v, v.x, v.z) || 0) + H(v.x, v.z), v.z); c.root.rotation.set((v.pitch || 0) + (v.stepP || 0), v.yaw, (v.rollS || 0) + (v.stepR || 0) + (two ? v.roll || 0 : 0), 'YXZ');
        if (!two && v.tip) { c.root.position.x += v.tip.ox || 0; c.root.position.y += v.tip.y || 0; c.root.position.z += v.tip.oz || 0; }      // where the springs have the car
        if (c.body) { c.body.position.y = .3 + (v.heave || 0); c.body.rotation.set(-(v.nod || 0), 0, v.roll || 0); }      // the springs, as the bodywork moves on them
        const speed = Math.round(Math.abs(v.u || 0) * 3.6);
        c.update(v, 1, busy, two ? eyeAt.set(camera.position.x, camera.position.y + H(v.x, v.z), camera.position.z) : null);
        const gear = v.t.gears, g = D.gear || 1; c.clock?.show(speed, gear ? .12 + .7 * Math.min(1, Math.max(0, (Math.abs(v.u || 0) - (gear[g - 1] || 0) * .55) / Math.max(1, (gear[g] || v.t.max) - (gear[g - 1] || 0) * .55))) : speed / 200, (v.damage || 0) > .35);
      }
    } else if (walk && M?.v && driver === M.api) {
      const v = M.v, e = v.sec[0], d = M.first && M.driverOf?.(v);
      if (d) {
        const c = now = cockpit('cab-' + v.r.type.sec[0].m, () => transitCockpit(d)), x = e.x + Math.cos(e.yaw) * d.x + Math.sin(e.yaw) * d.z, z = e.z - Math.sin(e.yaw) * d.x + Math.cos(e.yaw) * d.z;
        c.root.position.set(e.x, (ctx.geo.roadFloor?.(e.x, e.z) || 0) + H(x, z), e.z); c.root.rotation.y = e.yaw;
        c.update(v.manualPose?.steer || 0, busy, Math.max(-1, Math.min(1, M.speed / 8)));
        c.clock?.show(Math.round(Math.abs(M.speed) * 3.6), Math.min(1, Math.abs(M.speed) / 15), (v.damage || 0) > .35);
      }
    } else if (walk && driver?.sitting) seated = true;
    else if (walk && (!driver || driver.kind === 'walk' && !driver.seated || driver.kind === 'bus' || driver.kind === 'tram')) standing = true;
    if (shown && shown !== now) shown.root.visible = false;
    const musicOn = (ctx.phoneMusic?.index ?? -1) >= 0;
    if (now) {
      now.root.visible = true; now.earphones.visible = musicOn;
      if (musicOn) { now.root.updateMatrixWorld(true); eyeAt.set(camera.position.x, camera.position.y + H(camera.position.x, camera.position.z), camera.position.z); now.root.worldToLocal(eyeAt); now.earphones.position.set(eyeAt.x, eyeAt.y - 1.65, eyeAt.z + .1); }
    }
    shown = now;

    const cam = camera.position;
    bodyEarphones.visible = musicOn;
    const person = ctx.photo?.figure;
    photoEarphones.visible = !!(musicOn && person?.on && !person.hidden && ctx.photo?.state?.mode === 'ext');
    if (photoEarphones.visible) { photoEarphones.position.set(person.x, (person.y || 0) + (person.fl || 0) + H(person.x, person.z), person.z); photoEarphones.rotation.y = person.yaw; }
    if (standing) E.setFromQuaternion(camera.quaternion, 'YXZ');
    body.group.visible = standing && E.x < -.45 && !(ctx.carry?.dip > .12) && !(ctx.photo?.state?.mode === 'ext');          // higher than that nothing of oneself is in view
    if (standing) body.update(dt, cam.x, cam.y + H(cam.x, cam.z) - EYE, cam.z, E.y, ctx.player.lift || 0, busy);
    // a seat on a bus or tram: the same seated body as at a café table, turned the way the vehicle goes
    if (seated) {
      const v = driver.vehicle, yaw = v.sec[v.r.type.sec.length >> 1].yaw, floor = cam.y + H(cam.x, cam.z) - 1.16;
      if (!seatedOn) sitter.show(cam.x, floor, cam.z, yaw, .48, 1.16, null);
      sitter.group.position.set(cam.x, floor, cam.z); sitter.group.rotation.y = yaw; sitter.pose(false, busy === 1 || busy === 2, busy === -1 || busy === 2);
    } else if (seatedOn) sitter.hide();
    seatedOn = seated;

    // the eyes go down to the screen; less at the wheel, where the road still matters
    if (k > 0 && eyes && !camera.quaternion.equals(written)) { camera.rotateX(-(driver === D?.api || driver === M?.api ? .05 : .11) * k * k * (3 - 2 * k)); written.copy(camera.quaternion); }
  };
}
