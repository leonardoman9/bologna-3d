// Molotov: a bottle with a burning rag, thrown in first person. It breaks where it lands: green glass, burning fuel,
// flames that spread through the city's own fire system (layers/fire.js). The bottle is "Molotov" by CreativeTrio (CC0,
// models/CREDITS.txt); the throwing motion is adapted from the CC0 clip baked in lib/molotov-throw-data.js. The arms are
// the same rigged first-person arms as the Magnum (lib/fp-rig.js). A weapon is { id, name, ammo?, create(ctx) } in layers/weapons.js.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { loadRig } from './fp-rig.js';
import { FLAME, SMOKE, SPARK, SHARD, EMBER } from './vehicle-fx.js';
import { prewarmLater } from './prewarm.js';
import { MODE } from './game-mode.js';
import { traceDamage } from './breach-hit.js';
import { FPS, FRAMES } from './molotov-throw-data.js';

const AMMO = 12, DURATION = .95, RELEASE = .54, SPEED = 19, GRAVITY = 9.81, STEP = .18, RANGE = 42;
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// camera-attached things are not lifted by the terrain and are drawn over the world; the terrain's own hook stays first
const held = (m, extra, key = 'held') => { m.userData.noTerrain = true; m.onBeforeCompile = function (s, r) { THREE.Material.prototype.onBeforeCompile.call(this, s, r); SQUASH(s); LIGHT(s); extra?.(s); }; m.customProgramCacheKey = () => key; return m; };
const LIGHT = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  { vec3 N = normalize(normal), V = normalize(vViewPosition); float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
    outgoingLight = outgoingLight * (0.86 + 0.26 * N.y) + rim * vec3(0.55, 0.47, 0.40) * 0.32; }
  #include <opaque_fragment>`); };
const SQUASH = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;'); };

// The bottle at rest in the right hand: centre in the rig root's frame (forward +z, right -x), turned a little towards the view.
const BOTTLE_POS = V(-.074, .073, .24), BOTTLE_ROT = new THREE.Euler(.06, .26, -.09);
const GRIP_R = { index: [28, 58, 42], middle: [50, 55, 38], ring: [60, 46, 28], pinky: [68, 38, 22], thumb: [24, 48] };
const SCALE = .95;

async function load() {
  const gltf = await new GLTFLoader().loadAsync(new URL('../models/weapons/molotov.glb', import.meta.url).href);
  gltf.scene.updateMatrixWorld(true);
  let mesh = null; gltf.scene.traverse(o => { if (o.isMesh) mesh ||= o; });
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(V()), h = b.max.y - b.min.y;
  g.translate(-c.x, -(b.min.y + b.max.y) / 2, -c.z);
  const k = .21 / h; g.scale(k, k, k); g.computeBoundingBox(); g.computeBoundingSphere();
  return { geo: g, map: mesh.material.map, height: .21 };
}

export function createMolotov(ctx) {
  const { scene, camera, geo } = ctx, H = (x, z) => geo.height?.(x, z) ?? 0;
  const hold = new THREE.Group(); hold.visible = false; camera.add(hold); if (!camera.parent) scene.add(camera);
  const bottle = new THREE.Group(), rag = new THREE.Object3D();
  let model = null, rig = null, bottleMat = null, worldMat = null, warmed = false;
  const armsMat = (old) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: old.map, emissive: 0x444444, emissiveIntensity: .22, side: THREE.DoubleSide }); return held(m, sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec4 tx = texture2D(map, vMapUv); diffuseColor.rgb *= clamp(dot(tx.rgb, vec3(.3, .59, .11)) * 6.5, .7, 1.7);'); }, 'heldArms'); };
  const attach = () => {
    if (!model || !rig) return;
    const m = new THREE.Matrix4().compose(BOTTLE_POS, new THREE.Quaternion().setFromEuler(BOTTLE_ROT), V(1, 1, 1));
    rig.attach(bottle, m);
    // Hand-local position: put the bottle's neck between the curled fingers and palm.
    bottle.position.set(.03, .16, -.015);
    hold.add(rig.pivot); hold.traverse(o => o.layers.enableAll());
    if (!warmed) { warmed = true; prewarmLater(ctx, hold, 2400); }
  };
  const track = p => ctx.trackBoot ? ctx.trackBoot(p) : p;
  track(load().then(got => {
    model = got; bottleMat = held(new THREE.MeshLambertMaterial({ map: got.map, emissive: 0xffffff, emissiveMap: got.map, emissiveIntensity: .2 }));
    worldMat = new THREE.MeshLambertMaterial({ map: got.map, emissive: 0xffffff, emissiveMap: got.map, emissiveIntensity: .12 });
    const mesh = new THREE.Mesh(got.geo, bottleMat); mesh.frustumCulled = false; mesh.layers.enableAll(); mesh.renderOrder = 995; mesh.userData.noPunch = true; bottle.add(mesh);
    rag.position.set(0, got.height / 2 - .022, 0); bottle.add(rag); attach();
    prewarmLater(ctx, new THREE.Mesh(got.geo, worldMat), 2200);       // the bottle in flight
  }).catch(e => console.warn('molotov', e.message || e)));
  track(loadRig(new URL('../models/weapons/fps-arms/scene.gltf', import.meta.url).href, armsMat).then(r => { rig = r; attach(); }).catch(e => console.warn('molotov arms', e.message || e)));

  // ---- the throwing motion (lib/molotov-throw-data.js): right and left wrists in front of the eyes, at clip time ct (seconds)
  const sample = (ct, out) => {
    const f = clamp(ct * FPS, 0, FRAMES.length - 1), i = Math.floor(f), j = Math.min(FRAMES.length - 1, i + 1), t = f - i, a = FRAMES[i], b = FRAMES[j];
    out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t);
    out[3] = lerp(a[3], b[3], t); out[4] = lerp(a[4], b[4], t); out[5] = lerp(a[5], b[5], t);
    return out;
  };
  const REF = [0, 0, 0, 0, 0, 0]; sample(.28, REF);
  const ref = { x: REF[0], y: REF[1], f: REF[2] }, clip = [0, 0, 0, 0, 0, 0];
  const clipTime = u => u < .08 ? .26 : u < .36 ? lerp(.26, .60, (u - .08) / .28) : u < .54 ? lerp(.60, .95, (u - .36) / .18) : u < .72 ? lerp(.95, 1.20, (u - .54) / .18) : lerp(1.20, 1.45, (u - .72) / .28);
  const clipWeight = u => u <= .07 ? 0 : u < .18 ? ease((u - .07) / .11) : u < .76 ? 1 : 1 - ease(clamp((u - .76) / .19, 0, 1));

  // ---- projectiles in the air, a small pool
  const shots = [];
  const tmp = V(), prev = V(), ragW = V(), eye = V(), dir = V(), right = V(), up = V(), from = V(), target = V();
  const hitOut = {};
  const probe = (x, y, z, px, pz, py) => ctx.weapons?.get?.('bazooka')?.probe?.(x, y, z, px, pz, py) || null;
  const structural = (x0, y0, z0, x1, y1, z1) => traceDamage(ctx, x0, y0, z0, x1, y1, z1, hitOut)
    ? { kind: hitOut.kind || 'wall', x: hitOut.x, y: hitOut.y, z: hitOut.z, nx: hitOut.nx, nz: hitOut.nz, surface: hitOut.surface, slab: hitOut.slab, structural: hitOut }
    : null;
  function shotMesh() {
    let s = shots.find(q => !q.on);
    if (!s) {
      const mesh = new THREE.Mesh(model.geo, worldMat); mesh.frustumCulled = false; mesh.layers.enableAll(); mesh.visible = false; scene.add(mesh);
      const r = new THREE.Object3D(); r.position.set(0, model.height / 2 - .025, 0); mesh.add(r); s = { mesh, rag: r, pos: V(), vel: V(), spin: V(), on: false, age: 0, trail: 0, nx: 0, nz: 0 }; shots.push(s);
    }
    return s;
  }
  function aimDistance(from, d) {
    let px = from.x, pz = from.z, py = from.y - H(from.x, from.z);
    for (let k = 1; k <= RANGE; k += .8) {
      const x = from.x + d.x * k, z = from.z + d.z * k, y = from.y + d.y * k, fy = y - H(x, z);
      const hit = probe(x, fy, z, px, pz, py) || structural(px, py, pz, x, fy, z);
      if (hit) return Math.max(2.5, k - .3);
      px = x; pz = z; py = fy;
    }
    return 24;
  }
  function launch(power) {
    if (!model || !worldMat) return;
    camera.updateMatrixWorld(true);
    eye.copy(camera.position); eye.y += H(eye.x, eye.z);
    dir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    right.set(1, 0, 0).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    from.copy(eye).addScaledVector(right, .18).addScaledVector(up, -.08).addScaledVector(dir, .42);
    const D = aimDistance(eye, dir); target.copy(eye).addScaledVector(dir, D);
    const dx = target.x - from.x, dz = target.z - from.z, dy = target.y - from.y, horizontal = Math.hypot(dx, dz), v = lerp(9, SPEED, power), g = GRAVITY;
    const disc = v ** 4 - g * (g * horizontal * horizontal + 2 * dy * v * v);
    let vx, vy, vz;
    if (horizontal > .4 && disc >= 0) { const a = Math.atan((v * v - Math.sqrt(disc)) / (g * horizontal)), h = v * Math.cos(a); vx = dx / horizontal * h; vz = dz / horizontal * h; vy = v * Math.sin(a); }
    else { vx = dir.x * v; vy = dir.y * v + 3; vz = dir.z * v; }
    const s = shotMesh(); s.on = true; s.age = 0; s.trail = 0; s.pos.copy(from); s.vel.set(vx, vy, vz); s.spin.set((R() - .5) * 14, (R() - .5) * 10, (R() - .5) * 14);
    s.mesh.visible = true; s.mesh.rotation.set(R() * 6.28, R() * 6.28, R() * 6.28); s.mesh.scale.setScalar(1.05);
    s.mesh.position.set(s.pos.x, s.pos.y - H(s.pos.x, s.pos.z), s.pos.z);
    ctx.audio?.play?.('swingHeavy', .75);
  }
  function burst(s, hit, hx, hz, flatY, ground, nx, nz, deep = false) {
    const P = ctx.fx?.p, x = hx, z = hz, y = flatY, dx = s.vel.x, dz = s.vel.z, sp = Math.hypot(dx, dz) || 1;
    // green glass, burning fuel thrown about, smoke and embers
    ctx.fx?.shards?.(x, y + .05, z, dx * .25, dz * .25, 22, 0x9dbf6a);
    if (P) {
      for (let i = 0; i < 18; i++) { const a = R() * 6.28, k = 1 + R() * 4.5; P.add(FLAME, x + Math.cos(a) * .12, y + .05, z + Math.sin(a) * .12, Math.cos(a) * k + nx * 2, .8 + R() * 3.2, Math.sin(a) * k + nz * 2, .22 + R() * .38, .45 + R() * .55, 0, .95); }
      for (let i = 0; i < 12; i++) { const a = R() * 6.28; P.add(SPARK, x, y + .08, z, Math.cos(a) * (2 + R() * 5), 1 + R() * 4, Math.sin(a) * (2 + R() * 5), .025 + R() * .03, .3 + R() * .5); }
      for (let i = 0; i < 10; i++) { const a = R() * 6.28; P.add(EMBER, x + (R() - .5) * .3, y + R() * .25, z + (R() - .5) * .3, Math.cos(a) * (0.5 + R()), 1 + R() * 2, Math.sin(a) * (0.5 + R()), .012 + R() * .02, .8 + R() * 1.4); }
      for (let i = 0; i < 7; i++) P.add(SMOKE, x + (R() - .5) * .4, y + .15 + R() * .3, z + (R() - .5) * .4, (R() - .5) * 1.3, .8 + R() * 1.2, (R() - .5) * 1.3, .22 + R() * .26, 1.5 + R() * 2, 0x35302c, .5, 2.6);
      for (let i = 0; i < 8; i++) { const a = R() * 6.28; P.add(SHARD, x + (R() - .5) * .2, y + (R() - .2) * .2, z + (R() - .5) * .2, Math.cos(a) * (1 + R() * 3), 1 + R() * 2.8, Math.sin(a) * (1 + R() * 3), .012 + R() * .018, 1.5 + R() * 2.5, R() < .5 ? 0xa8cf76 : 0x6e9c4e, 1); }
    }
    // a broken bottle against a wall or on the road: glass, a dull knock, a burst of flame, then the fire takes over
    ctx.audio?.play?.('glass', 1, { x, z });
    ctx.audio?.play?.('lighter', .55, { x, z });
    // scorch the face that was hit, if it was a wall
    if ((hit?.kind === 'wall' || hit?.kind === 'building' || hit?.surface) && !hit?.slab && (nx || nz)) ctx.fire?.scar?.(x + nx * .06, Math.max(.2, y), z + nz * .06, Math.atan2(nx, nz), 1.5 + R() * .7, 1.8 + R() * .9);
    let vehicle = null;
    if (hit?.kind === 'vehicle') {
      vehicle = hit.m?.ref;
      if (hit.m?.ref === 'player') vehicle = ctx.traffic?.driving?.v;
      const v = vehicle?.slot ? ctx.traffic?.wake(vehicle) : vehicle;
      if (v?.t && !v.t.two && !v.burnt) { if (v.fire === undefined) ctx.fire?.fireCar?.(v, 3.2 + R() * 1.5); }
      else if (hit.m?.kind === 'bus' || hit.m?.kind === 'tram') ctx.transit?.dent?.(hit.m.ref, x, z, 6, Math.max(.4, y));
      ctx.fx?.shards?.(x, y + .3, z, dx * .3, dz * .3, 12, 0x9dbf6a);
    } else if (hit?.kind === 'person' && hit.m?.age !== 0 && !hit.m?.held) {
      const amount = 24;
      ctx.people?.hurt?.(hit.m, amount, dx / sp, dz / sp, .9, 'glass');
    } else if (hit?.kind === 'prop' && hit.prop) ctx.props?.hit?.(hit.prop, dx / sp * 2.5, dz / sp * 2.5, 5);
    ctx.fire?.molotov?.(x + nx * .05, z + nz * .05, { floor: ground, vehicle, power: 1, deep });
  }
  function fly(s, dt) {
    s.age += dt;
    const speed = s.vel.length(), steps = Math.max(1, Math.ceil(speed * dt / STEP)), h = dt / steps;
    for (let k = 0; k < steps; k++) {
      prev.copy(s.pos); s.vel.y -= GRAVITY * h; s.pos.addScaledVector(s.vel, h);
      const fx = s.pos.x, fz = s.pos.z, fy = s.pos.y - H(fx, fz), pfy = prev.y - H(prev.x, prev.z);
      const sh = structural(prev.x, pfy, prev.z, fx, fy, fz);
      const hit = sh || probe(fx, fy, fz, prev.x, prev.z, pfy) || (fy <= (geo.floor?.(fx, fz, fy) || 0) + .03 ? { kind: 'ground' } : null);
      if (hit) {
        let x = hit.x ?? fx, z = hit.z ?? fz;
        let y = sh ? hit.y : hit.kind === 'wall' || hit.kind === 'building' ? pfy : fy;
        if (hit.kind === 'ground') y = geo.floor?.(x, z, fy) ?? 0;
        if ((hit.kind === 'wall' || hit.kind === 'building' || hit.surface) && hit.nx !== undefined && !hit.slab) { x = hit.x + hit.nx * .02; z = hit.z + hit.nz * .02; }
        // where the burning fuel falls: the floor of whoever stands there, or the street just below a wall
        const below = geo.below?.(x, z, y);
        const ground = hit.slab ? hit.y : below ? (geo.floor?.(x, z, y) ?? 0) : (geo.floor?.(x, z, .01) || 0);
        const nx = hit.nx ?? (-s.vel.x / speed || 0), nz = hit.nz ?? (-s.vel.z / speed || 0);
        s.on = false; s.mesh.visible = false;
        burst(s, hit, x, z, Math.max(ground + .03, y), ground, nx, nz, !!below);
        return;
      }
      if (s.age > 9 || s.pos.y < H(fx, fz) - 8) { s.on = false; s.mesh.visible = false; return; }
    }
    s.mesh.position.set(s.pos.x, s.pos.y - H(s.pos.x, s.pos.z), s.pos.z);
    s.mesh.rotation.x += s.spin.x * dt; s.mesh.rotation.y += s.spin.y * dt; s.mesh.rotation.z += s.spin.z * dt;
    s.trail += dt;
    if (s.trail > .045) {
      s.trail = 0; s.mesh.updateMatrixWorld(true); s.rag.getWorldPosition(ragW);
      const P = ctx.fx?.p;
      if (P) {
        P.add(FLAME, ragW.x, ragW.y, ragW.z, (R() - .5) * .5 - s.vel.x * .03, .3 + R() * .7, (R() - .5) * .5 - s.vel.z * .03, .11 + R() * .08, .28 + R() * .25, 0, .9);
        if (R() < .55) P.add(SMOKE, ragW.x, ragW.y, ragW.z, (R() - .5) * .35, .35 + R() * .35, (R() - .5) * .35, .10 + R() * .08, .65 + R() * .7, 0x4a443e, .35, 2.2);
        if (R() < .35) P.add(EMBER, ragW.x, ragW.y, ragW.z, (R() - .5) * 1.2, .5 + R() * 1.2, (R() - .5) * 1.2, .011 + R() * .015, .7 + R() * .9);
      }
    }
  }

  // ---- in one's hands
  let left = AMMO, raise = 0, cool = 0, throwT = 0, heldOut = AMMO > 0, released = false, clock = 0, phase = 0, dash = 0, sway = 0, swayY = 0, lastYaw = 0, lastPitch = 0, flameT = 0, kick = 0, throwPower = 1;
  const E = new THREE.Euler(), Qp = new THREE.Quaternion(), Qc = new THREE.Quaternion(), Qd = new THREE.Quaternion(), Qw = new THREE.Quaternion(), Qi = new THREE.Quaternion(), Qb = new THREE.Quaternion();
  const wrist0 = V(), offset = V(), tgt = V(), pole = V(), liftLocal = V(), liftWorld = V();
  function turnRight(rx, ry, rz) {
    const b = rig.bones.ctrlR, e = Qd;
    e.setFromEuler(E.set(rx, ry, rz, 'YXZ'));
    // the delta is expressed in the camera's axes, then turned into the world for the hand's control bone
    Qw.copy(Qc).multiply(e).multiply(Qi.copy(Qc).invert());
    b.getWorldQuaternion(Qb); Qw.multiply(Qb); b.parent.getWorldQuaternion(Qb).invert();
    b.quaternion.copy(Qb.multiply(Qw)); b.updateMatrixWorld(true);
  }
  function pose(dt) {
    E.setFromQuaternion(camera.quaternion, 'YXZ'); camera.getWorldQuaternion(Qc);
    let turn = E.y - lastYaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); const tip = E.x - lastPitch; lastYaw = E.y; lastPitch = E.x;
    const k = 1 - Math.exp(-dt * 9);
    sway += (clamp(turn / Math.max(dt, .001) * .012, -.05, .05) - sway) * k; swayY += (clamp(tip / Math.max(dt, .001) * .012, -.04, .04) - swayY) * k;
    const speed = Math.min(9.5, ctx.player.speed || 0); phase += speed * dt * 1.9;
    const bob = Math.min(1, speed / 6), stride = Math.sin(phase), step = Math.abs(stride), lift = ease(raise);
    dash += ((clamp((speed - 6) / 2.5, 0, 1) * (throwT ? 0 : 1)) - dash) * (1 - Math.exp(-dt * 8));
    const d = ease(dash), u = throwT > 0 ? Math.min(1, throwT / DURATION) : 0, cw = u ? clipWeight(u) : 0;
    let rx = 0, ry = 0, rz = 0, ox = 0, oy = 0, oz = 0;
    if (u > 0 && cw > 0) {
      const ct = clipTime(u); sample(ct, clip);
      // hand path from the recorded throw, adapted to the rig's shorter reach (camera axes: x right, y up, -z forward)
      const dx = clip[0] - ref.x, dy = clip[1] - ref.y, df = clip[2] - ref.f;
      ox = clamp(dx * .50, -.22, .22); oy = clamp(dy * .50, -.16, .14); oz = -clamp(df * .50, -.16, .22);
      const wind = ease(clamp((u - .06) / .30, 0, 1)), rel = ease(clamp((u - .36) / .18, 0, 1)), rec = ease(clamp((u - .76) / .19, 0, 1)), active = cw * (1 - rec);
      // Lift the bottle beside the right shoulder during the wind-up, then follow the recorded forward throw.
      const raiseRight = wind * (1 - rel) * cw;
      ox = lerp(ox, .18, raiseRight); oy = lerp(oy, .17, raiseRight); oz = lerp(oz, .04, raiseRight);
      // the wrist tilts back in the wind-up and snaps forward with the throw
      rx = active * (.42 * wind - .62 * rel); ry = active * (.12 * wind - .18 * rel); rz = active * (-.16 * wind + .12 * rel);
    }
    // base rest: the bottle in front, a little to the right; walking sways it, running carries it lower
    offset.set(.065 + sway + Math.cos(phase) * .012 * bob + d * (-.015 + stride * .02), .035 + step * .016 * bob + Math.sin(clock * 1.7) * .003 - (1 - lift) * .42 - d * .06, -.14 - swayY + d * .015);
    E.set(.30 + kick * .08 - (1 - lift) * .5 + d * (.04 + step * .03), .10 + d * (.25 + stride * .03), d * (.08 + stride * .03), 'YXZ'); Qp.setFromEuler(E);
    rig.pivot.quaternion.copy(Qp); rig.pivot.scale.setScalar(SCALE);
    rig.pivot.position.copy(rig.wristHome).add(offset).sub(wrist0.copy(rig.wristHome).multiplyScalar(SCALE).applyQuaternion(Qp));
    camera.updateMatrixWorld(true); hold.updateMatrixWorld(true);
    // the left hand stays down and out of the way; the right hand follows the recorded throw through IK
    hold.localToWorld(tgt.set(-.27 - cw * .04, -.62 - (1 - lift) * .3 - cw * .03, -.10 - cw * .03)); hold.localToWorld(pole.set(-.7, -1.1, .3));
    liftLocal.set(ox, oy, oz); liftWorld.copy(liftLocal).applyQuaternion(Qc);
    rig.arm(liftWorld, 1, tgt, pole, null);
    if (rx || ry || rz) { rig.pivot.updateMatrixWorld(true); turnRight(rx, ry, rz); }
    rig.hand('R', GRIP_R);
  }

  return {
    get ready() { return !!(model && rig); },
    get ammoLabel() { return MODE.endless ? '∞' : String(left); },
    get throwing() { return throwT > 0; },
    rig: () => rig, bottle, get throwT() { return throwT; }, get shots() { return shots.filter(s => s.on).length; },
    cancel() { throwT = 0; released = false; cool = 0; heldOut = MODE.endless || left > 0; bottle.visible = heldOut; },
    fire(power = 1) {
      if (!model || !rig || raise < .85 || cool > 0 || throwT > 0) return false;
      if (!MODE.endless && left <= 0) { cool = .25; ctx.audio?.play?.('magnumDry', 1); return false; }
      throwPower = clamp(power, 0, 1); if (!MODE.endless) left--; throwT = .0001; released = false; cool = DURATION; kick = 1;
      ctx.audio?.play?.('swing', .85); ctx.audio?.play?.('effort', .5);
      return true;
    },
    update(dt, up) {
      clock += dt;
      for (const s of shots) if (s.on) fly(s, dt);
      cool = Math.max(0, cool - dt); kick *= Math.exp(-7 * dt);
      raise = clamp(raise + (up ? dt / .3 : -dt / .2), 0, 1);
      if (throwT > 0) {
        if (!up && !released) { throwT = 0; cool = 0; heldOut = MODE.endless || left > 0; }
        else {
          const before = throwT / DURATION; throwT += dt; const after = throwT / DURATION;
          if (!released && before < RELEASE && after >= RELEASE) { released = true; heldOut = false; launch(throwPower); }
          if (after >= 1) { throwT = 0; released = false; heldOut = MODE.endless || left > 0; }
        }
      }
      const hasBottle = heldOut && (MODE.endless || left > 0);
      if (bottle.visible !== hasBottle) bottle.visible = hasBottle;
      hold.visible = !!model && !!rig && raise > 0;
      if (!hold.visible) return;
      rig.animate(dt, (ctx.player.speed || 0) * (1 - dash) * (throwT ? 0 : 1));
      pose(dt);
      if (hasBottle) {
        // a tongue of flame on the rag, a little smoke now and then, and a spark or two
        flameT += dt;
        if (flameT > .05) {
          flameT = 0; hold.updateMatrixWorld(true); rag.getWorldPosition(ragW);
          const P = ctx.fx?.p;
          if (P) {
            P.add(FLAME, ragW.x, ragW.y, ragW.z, (R() - .5) * .12, .25 + R() * .35, (R() - .5) * .12, .013 + R() * .009, .14 + R() * .14, 0, .9);
            if (R() < .22) P.add(SMOKE, ragW.x, ragW.y, ragW.z, (R() - .5) * .08, .18 + R() * .22, (R() - .5) * .08, .012 + R() * .01, .3 + R() * .35, 0x4a443e, .25, 1.8);
            if (R() < .14) P.add(EMBER, ragW.x, ragW.y, ragW.z, (R() - .5) * .45, .3 + R() * .55, (R() - .5) * .45, .0035 + R() * .004, .35 + R() * .45);
          }
        }
      }
    },
  };
}
export const molotov = { id: 'molotov', name: 'Molotov', ammo: String(AMMO), owned: () => true, create: createMolotov };
