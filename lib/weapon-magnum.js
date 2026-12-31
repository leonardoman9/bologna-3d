// A six-shot .357 Magnum revolver. 200 rounds in all (this pre pre alpha); reloading is deliberate and interruptible.
// Held by rigged first-person arms (lib/fp-rig.js): the gun is a child of the right hand, the left arm is solved with IK.
import { isChild } from './protection.js';
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { loadRig } from './fp-rig.js';
import { rigMaterial } from './fp-material.js';
import { damageVehicle } from './vehicle-damage.js';
import { spans, BELOW } from './geo.js';
import { traceDamage } from './breach-hit.js';
import { castVehicle } from './vehicle-punch.js';
import { ON } from './vehicles.js';
import { unhorse } from './rider-punch.js';
import { FLAME, SMOKE, SPARK } from './vehicle-fx.js';
import { MODE } from './game-mode.js';
import { loadSample, bindSample, paintSample, onSwitch } from './material-sample.js';
import { gunShader, markGun } from './finish-shader.js';
import { prewarmLater } from './prewarm.js';

const AMMO = 200, CAPACITY = 6, RELOAD = 3.4, COOLDOWN = .38, RANGE = 120, STEP = .25;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = x => x * x * (3 - 2 * x);
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// the gun in the rig's own frame: where its grip sits in the right hand (tuned by eye), barrel along the rig's +z
export const GRIP = { pos: [-.048, .06, .355], pitch: 0 };
// the right hand round the Magnum's grip: curl of each finger joint in degrees, tuned by eye against the model
// the left hand's fingers in the reload: flat to touch the rod and the cylinder, closed to hold the speedloader
const FLAT_L = { index: [8, 10, 8], middle: [8, 10, 8], ring: [10, 12, 10] }, HOLD_L = { index: [50, 60, 40], middle: [55, 65, 45], ring: [55, 65, 45] };
export const GRIP_R = { index: [24, 70, 55], middle: [66, 59, 44], ring: [74, 48, 33], pinky: [80, 40, 25], thumb: [26, 60] };
// hinge of the swing-out cylinder (gun frame, relative to the cylinder's centre): crane below and left
const SCALE = .95;
const HINGE = v(-.034, -.02, 0);
// the left hand through the reload, in the gun's frame: [progress, x, y, z] (hand centre)
const KEYS = [[.14, -.06, .01, -.085], [.30, -.04, .035, -.02], [.40, -.05, .0, -.06], [.50, -.22, -.26, .10], [.60, -.07, -.03, .075], [.70, -.065, .0, .028], [.80, -.07, .0, .0], [.87, -.06, .02, -.085], [.95, -.2, -.2, .05]];
// Every material of the held gun goes through the terrain's own hook first (it adds NO_TERRAIN to materials flagged noTerrain):
// replacing onBeforeCompile outright left the gun and the skinned arms lifted by the ground, each by a different amount.
const held = (m, extra, key = 'held') => { m.userData.noTerrain = true; m.onBeforeCompile = function (s, r) { THREE.Material.prototype.onBeforeCompile.call(this, s, r); SQUASH(s); LIGHT(s); extra?.(s); }; m.customProgramCacheKey = () => key; return m; };
// a little light of its own on what is held: a cool-warm rim and a soft top light, so that the shapes read whatever the sky is doing
const LIGHT = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  { vec3 N = normalize(normal), V = normalize(vViewPosition); float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
    outgoingLight = outgoingLight * (0.86 + 0.26 * N.y) + rim * vec3(0.55, 0.47, 0.40) * 0.32; }
  #include <opaque_fragment>`); };
const SQUASH = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;'); };

export function createMagnum(ctx) {
  const { camera, scene, geo } = ctx, hold = new THREE.Group(), gun = new THREE.Group();
  camera.add(hold); if (!camera.parent) scene.add(camera); hold.visible = false;
  let model = null, cylinder = null, cylinderBase = null, rig = null, raise = 0, kick = 0, cool = 0, reload = 0, rounds = CAPACITY, spare = AMMO - CAPACITY, aim = 0, corrP = 0, corrY = 0, trimX = 0, trimY = 0, shotOut = false, dash = 0, clock = 0, phase = 0, opened = 0, clicked = 0;
  // A compact speedloader makes the ammunition transfer visible during the revolver reload.
  const loader = new THREE.Group(), cartridge = new THREE.CylinderGeometry(.0035, .0035, .024, 8).rotateX(Math.PI / 2), rim = new THREE.CylinderGeometry(.016, .016, .008, 12).rotateX(Math.PI / 2);
  const loaderMat = new THREE.MeshLambertMaterial({ color: 0xb79851, emissive: 0x4b3814, emissiveIntensity: .25 }); loaderMat.userData.noTerrain = true;
  held(loaderMat);
  for (let i = 0; i < CAPACITY; i++) { const a = i * Math.PI / 3, bullet = new THREE.Mesh(cartridge, loaderMat); bullet.position.set(Math.cos(a) * .009, Math.sin(a) * .009, 0); loader.add(bullet); }
  const baseMat = loaderMat.clone(); baseMat.color.setHex(0x282828); baseMat.emissive.setHex(0x101010); baseMat.userData.noTerrain = true; held(baseMat);
  const base = new THREE.Mesh(rim, baseMat); base.position.z = .014; loader.add(base); loader.visible = false; loader.traverse(o => { o.layers.enableAll(); o.frustumCulled = false; o.renderOrder = 995; o.userData.noPunch = true; }); gun.add(loader);
  const heldMat = (old, tint = 0) => { const m = new THREE.MeshLambertMaterial({ color: tint ? old.color : 0xffffff, map: old.map, emissive: 0xffffff, emissiveMap: old.map, emissiveIntensity: .12, side: tint ? THREE.FrontSide : THREE.DoubleSide }); return held(m); };
  // Material trial (lib/material-sample.js): with its baked colours the gun needs less light of its own, or rim and glow
  // wash them out. `rimLight` is what LIGHT adds at the edges, for the gun alone.
  const rimLight = { value: .32 };
  const trial = on => { rimLight.value = on ? .09 : .32; for (const m of gunMats) m.emissiveIntensity = on ? .012 : .12; };
  const finished = m => { m.vertexColors = true; return held(m, s => { s.uniforms.uRim = rimLight; s.fragmentShader = s.fragmentShader.replace('* 0.32;', '* uRim;').replace('#include <common>', '#include <common>\nuniform float uRim;'); }, 'held-finish'); };
  const gunMats = [], gunHome = v(), shiftUp = v(); let warmed = false;
  const attach = () => {
    if (!model || !rig) return;
    const m = new THREE.Matrix4().compose(v(...GRIP.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(GRIP.pitch, Math.PI, 0)), v(1, 1, 1));
    rig.attach(gun, m); gunHome.copy(gun.position); hold.add(rig.pivot); hold.traverse(o => o.layers.enableAll());
    if (!warmed) { warmed = true; prewarmLater(ctx, hold, 2300); }
  };
  const track = p => ctx.trackBoot ? ctx.trackBoot(p) : p;
  track(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('../models/weapons/magnum.glb', import.meta.url).href).then(async gltf => {
    const sampled = bindSample(gltf, 'magnum', await loadSample());
    model = gltf.scene; cylinder = model.getObjectByName('drum'); cylinderBase = cylinder?.position.clone();
    // Model is already in metres, with its grip at the origin and barrel along -Z. Lambert keeps the metal legible at night.
    model.traverse(o => { if (!o.isMesh) return; o.material = heldMat(o.material, 1); gunMats.push(o.material);
      if (sampled) { o.updateWorldMatrix(true, false); paintSample(o.geometry, o.userData.finish, null, THREE.BufferAttribute); o.geometry = markGun(o.geometry, o.matrixWorld, THREE.BufferAttribute); gunShader(finished(o.material)); } o.frustumCulled = false; o.layers.enableAll(); o.renderOrder = 995; o.userData.noPunch = true; });
    if (sampled) { trial(true); onSwitch(trial); }
    gun.add(model); attach();
  }).catch(e => console.warn('magnum', e.message || e)));
  track(loadRig(new URL('../models/weapons/fps-arms/scene.gltf', import.meta.url).href, rigMaterial).then(r => { rig = r; attach(); }).catch(e => console.warn('magnum arms', e.message || e)));

  const origin = v(), direction = v(), point = v(), muzzle = v(), near = [], tgt = v(), pole = v(), hand = v(), rest = v(), sight = v(), sightR = v(), loadA = v(), loadB = v(), lift = v(), orient = { fd: v(), pn: v(), w: 0 }, sh = v(), shR = v(), tmp = v(), keyPos = v(), drumNow = v();
  const E = new THREE.Euler(), Qp = new THREE.Quaternion(), wrist0 = v(), offset = v();
  const height = (x, z) => geo.height?.(x, z) ?? 0;
  // Vehicle riders are rendered separately from pedestrians. Test their bodies only after a window, and stop at solid panels.
  function occupant(m, vehicle, detail, flatEye) {
    if (!ctx.riders?.look || vehicle.slot || vehicle.driver === false && !vehicle.shotHealth) return;
    // What stands between the window and the person is looked for from the point where the shot got in (a side panel at window height
    // counts as the window: the drawn glass of a modelled car is not where the procedural one is).
    tmp.copy(flatEye).addScaledVector(direction, detail.t + .03);
    const solid = castVehicle(ctx, m, vehicle, tmp, direction, RANGE, true), limit = solid ? detail.t + .03 + solid.t : RANGE;
    const candidates = [];
    if (vehicle.driver !== false && (vehicle.flags & ON.DRIVER)) candidates.push([vehicle.dr || vehicle, false]);
    if (!vehicle.t.two && vehicle.look % 4 === 1 && (vehicle.shotHealth?.passenger ?? 100) > 0) candidates.push([vehicle.m, true]);
    let best = null;
    for (const [key, passenger] of candidates) {
      const p = ctx.riders.look(key); if (!p || p.age === 0) continue;
      // A seated person's torso and head, as an ellipsoid centred on the rendered figure.
      const centreY = p.row[1] + 1.27 * p.scale - height(p.x, p.z), ox = (flatEye.x - p.x) / .27, oy = (flatEye.y - centreY) / .48, oz = (flatEye.z - p.z) / .27;
      const dx = direction.x / .27, dy = direction.y / .48, dz = direction.z / .27, a = dx*dx + dy*dy + dz*dz, b = 2*(ox*dx + oy*dy + oz*dz), c = ox*ox + oy*oy + oz*oz - 1, disc = b*b - 4*a*c;
      if (disc < 0) continue; const t = (-b - Math.sqrt(disc)) / (2*a);
      if (t <= detail.t || t >= limit || best && t >= best.t) continue; best = { p, passenger, t };
    }
    if (!best) return;
    const key = best.passenger ? 'passenger' : 'driver', health = vehicle.shotHealth ||= { driver: 100, passenger: 100 };
    health[key] -= 100; vehicle[best.passenger ? 'passengerHitAt' : 'driverHitAt'] = performance.now() / 1000;
    const p = best.p, y = flatEye.y + direction.y * best.t;
    ctx.people?.blood?.spray?.(p.x, y, p.z, direction.x, direction.z, 1, geo.floor?.(p.x, p.z, p.fl || 0) || 0, 0, 0);
    ctx.vehiclePunch?.blood?.(m, vehicle, detail, best.passenger);
    if (health[key] > 0) return;
    vehicle[best.passenger ? 'passengerShotAt' : 'driverShotAt'] = performance.now() / 1000;
    if (!best.passenger) { vehicle.driver = false; vehicle.flags &= ~ON.DRIVER; vehicle.lost = true; ctx.traffic?.knock?.(vehicle, vehicle.vx || 0, vehicle.vz || 0, vehicle.w || 0); }
  }
  // Transit passengers share the rider renderer; the transit layer tags the exact visible seats each frame.
  function transitOccupant(m, eye, entry) {
    const riders = ctx.riders, vehicle = m.ref; if (!riders?.rows || !vehicle) return;
    let best = null;
    for (const rider of riders.rows) {
      if (rider.shotVehicle !== vehicle || rider.shotSection !== m || rider.used < riders.frame - 2 || rider.age === 0 || vehicle.shotKilled?.has(rider.shotSeat)) continue;
      const p = riders.look(rider.key); if (!p) continue;
      const cy = p.row[1] + 1.27 * p.scale - height(p.x, p.z), ox = (eye.x-p.x)/.27, oy = (eye.y-cy)/.48, oz = (eye.z-p.z)/.27, dx = direction.x/.27, dy = direction.y/.48, dz = direction.z/.27;
      const a = dx*dx+dy*dy+dz*dz, b = 2*(ox*dx+oy*dy+oz*dz), c = ox*ox+oy*oy+oz*oz-1, disc = b*b-4*a*c; if (disc < 0) continue;
      const t = (-b-Math.sqrt(disc))/(2*a); if (t <= entry || t > entry + 5 || best && t >= best.t) continue; best = { rider, p, t };
    }
    if (!best) return;
    const { rider, p, t } = best, hp = vehicle.shotHealth ||= new Map(), n = (hp.get(rider.shotSeat) ?? 100) - 100; hp.set(rider.shotSeat, n);
    ctx.people?.blood?.spray?.(p.x, eye.y + direction.y*t, p.z, direction.x, direction.z, 1, geo.floor?.(p.x, p.z, p.fl || 0) || 0, 0, 0);
    if (n > 0) return; (vehicle.shotKilled ||= new Set()).add(rider.shotSeat); if (rider.shotSeat === 'driver') vehicle.abandoned = true;
    const event = { x: p.x, y: Math.max(0, p.row[1] - height(p.x,p.z)), z: p.z, yaw: p.row[3], vx: m.vx || 0, vz: m.vz || 0, look: p, struck: true };
    ctx.bus?.emit?.('eject', event); if (event.person) ctx.people?.hurt?.(event.person, 110, direction.x, direction.z, 1.2, 'bullet');
  }
  function twoWheelRider(vehicle, eye) {
    if (!vehicle.t?.two || vehicle.driver === false || !(vehicle.flags & ON.DRIVER)) return null;
    const p = ctx.riders?.look?.(vehicle.dr || vehicle); if (!p || p.age === 0) return null;
    const cy = p.row[1] + 1.27*p.scale - height(p.x,p.z), ox=(eye.x-p.x)/.3, oy=(eye.y-cy)/.58, oz=(eye.z-p.z)/.3, dx=direction.x/.3, dy=direction.y/.58, dz=direction.z/.3;
    const a=dx*dx+dy*dy+dz*dz, b=2*(ox*dx+oy*dy+oz*dz), c=ox*ox+oy*oy+oz*oz-1, disc=b*b-4*a*c; if (disc < 0) return null;
    const t=(-b-Math.sqrt(disc))/(2*a); return t > 0 && t < RANGE ? { p, t } : null;
  }
  // A hit on the side of the body at the height of the windows: the shot goes in through the glass of the door
  function windowBand(vehicle, d) {
    if (!vehicle?.t || vehicle.t.two || !d.n || Math.abs(d.n[0]) < .6) return false;
    const eye = vehicle.model && vehicle.view ? vehicle.view : vehicle.t.eye; if (!eye) return false;
    return d.p[1] > eye[1] - .5 && d.p[1] < eye[1] + .3 && Math.abs(d.p[2] - eye[2]) < 1.1;
  }
  function shoot(aimOnly = false) {
    camera.updateMatrixWorld(); origin.copy(camera.position); origin.y += height(origin.x, origin.z);
    direction.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    // From the hip the shots scatter (more when running); with the sights up, and still, they go exactly where the sights point
    { const open = (1 - aim) * (1 - aim), cone = open * (.04 + Math.min(9, ctx.player.speed || 0) * .004), a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * cone;
      if (!aimOnly && cone > 1e-4) { tmp.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(camera.quaternion); direction.add(tmp).normalize(); } }
    const lod = ctx.people?.lightRaycast?.(origin.x,origin.y,origin.z,direction.x,direction.y,direction.z,RANGE);
    const lightActor = lod?.actor, lightDistance = lod?.distance;
    if (aimOnly && !lightActor) return;
    let px = origin.x, pz = origin.z, py = origin.y - height(origin.x, origin.z), hit = null, inPlace = null;
    const structOut = {};
    const vehicleHits = new WeakMap(), riderHits = new WeakMap(), flatEye = origin.clone(), birds = ctx.pigeons?.list || [], dogs = ctx.people?.dogsNear?.() || []; flatEye.y -= height(origin.x, origin.z);
    for (let d = STEP, next = 0; d <= RANGE; d += STEP) {
      const sample = lightActor?.active && d >= lightDistance ? Math.max(0,lightDistance) : d;
      point.copy(origin).addScaledVector(direction, sample);
      const x = point.x, z = point.z, y = point.y - height(x, z);
      // below the street (lib/geo.js, storeys) the floors and walls are those of the place, and only who is down there is met
      const street = geo.floor?.(x, z) || 0, place = geo.below(x, z, y, street), deep = !!place && y < BELOW; if (place) inPlace = place; const near_ = place || inPlace && y < street - .15 && inPlace;
      // whoever another layer draws by itself (in a train, below the station) is made a person just before the shot gets there
      if (!aimOnly && d >= next) { next = d + 2; ctx.people?.wake?.(x + direction.x, z + direction.z, 1.6, y + direction.y); }
      if (!near_ && y <= (geo.floor?.(x, z, y) || 0) + .04) { hit = { kind: 'ground', x, y, z }; break; }
      // same unified structural hit-test as the other weapons (real thickness, slabs and openings)
      if (traceDamage(ctx, px, py, pz, x, y, z, structOut)) {
        hit = { kind: structOut.kind || 'wall', x: structOut.x, y: structOut.y, z: structOut.z, nx: structOut.nx, nz: structOut.nz, surface: structOut.surface, slab: structOut.slab, structural: structOut };
        break;
      }
      if (hit) break;
      for (const b of birds) if (b.active && b.state !== 'dead' && b.state !== 'wait' && b.state !== 'hit' && Math.abs(x-b.x) < .16 && Math.abs(z-b.z) < .16 && Math.abs(y-b.y-.12) < .2) { hit = { kind: 'bird', bird: b, x, y, z }; break; }
      if (hit) break;
      for (const dog of dogs) { const g = dog.g, floor = geo.floor?.(g.x, g.z) || 0; if (Math.abs(x-g.x) < .32 && Math.abs(z-g.z) < .32 && y >= floor + (g.air || 0) && y < floor + (g.air || 0) + .65) { hit = { kind: 'dog', dog, x, y, z }; break; } }
      if (hit) break;
      for (const m of ctx.movers.near(x, z, 5, near)) {
        if (m.hidden || m.ref === 'player') continue;
        const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw), base = m.kind === 'ped' ? (m.fl || 0) + (m.y || 0) : (geo.vfloor?.(m.ref?.t ? m.ref : m, m.x, m.z) || 0);
        const h = m.kind === 'ped' ? 1.8 : m.kind === 'bus' || m.kind === 'tram' ? 3.3 : m.ref?.t?.two ? 2.2 : 1.7;
        if (y < base || y > base + h || Math.abs(-dx * s - dz * c) > m.hl + (m.ref?.t?.two ? .3 : .07) || Math.abs(dx * c - dz * s) > m.hw + (m.ref?.t?.two ? .3 : .07)) continue;
        if (m.kind !== 'ped' && m.ref?.t) {
          let part = vehicleHits.get(m);
          if (part === undefined) { part = castVehicle(ctx, m, m.ref, flatEye, direction, RANGE) || null; vehicleHits.set(m, part); }
          let rider = riderHits.get(m); if (rider === undefined) { rider = twoWheelRider(m.ref, flatEye); riderHits.set(m, rider); }
          if (rider && rider.t < (part?.t ?? RANGE) && rider.t <= sample + (sample === d ? STEP : 0)) { const q = flatEye.clone().addScaledVector(direction, rider.t); hit = { kind: 'rider', m, rider, x:q.x, y:q.y, z:q.z }; break; }
          if (!part || part.t > sample + (sample === d ? STEP : 0)) continue;
          const q = flatEye.clone().addScaledVector(direction, part.t);
          hit = { kind: 'vehicle', m, v: m.ref, detail: part, x: q.x, y: q.y, z: q.z, base }; break;
        }
        hit = { kind: m.kind === 'ped' ? 'person' : 'vehicle', m, x, y, z, base }; break;
      }
      if (hit) break;
      if (near_ && near_.hit?.(x, y, z, px, origin.y + direction.y * Math.max(0,d-STEP) - height(px, pz), pz)) { hit = { kind: 'wall', x, y, z }; break; }
      if (!deep) for (const post of geo.posts.near(x, z, .6)) if (!post.off && post.r > 0 && spans(post, y) && y < (post.tree ? 9 : 4.6) && Math.hypot(x - post.x, z - post.z) < post.r + .03) { hit = { kind: 'post', x, y, z }; break; }
      if (hit) break;
      if (!deep && y < 1.4 && ctx.props?.solidNear) for (const prop of ctx.props.solidNear(x, z, .5)) if (Math.hypot(x - prop.x, z - prop.z) < prop.r + .03) { hit = { kind: 'prop', prop, x, y, z }; break; }
      if (hit) break;
      for (const prop of ctx.indoorProps?.live || []) {
        if (prop.carried || prop.opt?.fixed || !prop.rb) continue;
        if (Math.abs(x - prop.at.x) <= prop.rx && Math.abs(z - prop.at.z) <= prop.rz && Math.abs(y - prop.at.y) <= prop.height / 2) { hit = { kind: 'indoorProp', prop, x, y, z }; break; }
      }
      if (hit) break;
      if (lightActor?.active && d >= lightDistance) {
        const m = ctx.people.promoteLight(lightActor);
        if (m) { hit = {kind:'person',m,x,y,z,base:m.fl||0}; break; }
      }
      px = x; pz = z; py = y;
    }
    if (aimOnly) return;
    ctx.people?.panic?.(origin.x, origin.z, 35, 5); ctx.bus?.emit?.('bang', { x: origin.x, z: origin.z, r: 45, kind: 'shot' });
    // glass on the way breaks and lets the bullet on (lib/panes.js)
    ctx.panes?.along(flatEye.x, flatEye.y, flatEye.z, direction.x, direction.y, direction.z, Math.min(40, hit ? Math.hypot(hit.x - flatEye.x, hit.y - flatEye.y, hit.z - flatEye.z) + .1 : 40), 2);
    if (!hit) return;
    const { x, y, z, m } = hit;
    if (hit.kind === 'bird') { ctx.pigeons?.shot?.(hit.bird, direction.x, direction.y, direction.z); }
    else if (hit.kind === 'dog') { ctx.people?.shotDog?.(hit.dog, direction.x, direction.z); }
    else if (hit.kind === 'rider') {
      const vehicle = m.ref, p = hit.rider.p, health = vehicle.shotHealth ||= { driver: 100, passenger: 100 }; health.driver -= 100; vehicle.driverHitAt = performance.now() / 1000;
      ctx.people?.blood?.spray?.(x, y, z, direction.x, direction.z, 1, geo.floor?.(x, z, y) || 0, 0, 0);
      if (health.driver <= 0) { const event = unhorse(ctx, vehicle); if (event?.person) ctx.people?.hurt?.(event.person, 110, direction.x, direction.z, 1.2, 'bullet'); }
    } else if (hit.kind === 'person' && !isChild(m) && !m.held) {
      ctx.people?.hurt?.(m, 100, direction.x, direction.z, y - hit.base, 'bullet');
    } else if (hit.kind === 'vehicle') {
      let vehicle = m.ref; if (hit.detail) { ctx.vehiclePunch?.shot?.({ m, v: vehicle, ...hit.detail, x, y, z }); if (hit.detail.part === 2 || hit.detail.part === 16 || windowBand(vehicle, hit.detail)) occupant(m, vehicle, hit.detail, flatEye); }
      if (vehicle?.slot) vehicle = ctx.traffic?.wake?.(vehicle);
      if (vehicle?.t && (hit.detail?.part === 5 || hit.detail?.part === 6)) { const bit = (hit.detail.part === 5 ? 1 : 4) << (hit.detail.p[0] < 0 ? 0 : 1); vehicle.punctured = (vehicle.punctured || 0) | bit; }
      if (m.kind === 'bus' || m.kind === 'tram') { ctx.transit?.dent?.(vehicle, x, z, 3, y); if (y - hit.base > 1.2 && y - hit.base < 2.5) { ctx.fx?.shards?.(x, y, z, 0, 0, 12); transitOccupant(m, flatEye, Math.hypot(x-flatEye.x, y-flatEye.y, z-flatEye.z)); } }
      else if (vehicle?.t) damageVehicle(vehicle, 4, x, z);
    } else if (hit.kind === 'prop') ctx.props?.hit?.(hit.prop, direction.x * 3, direction.z * 3, 5);
    else if (hit.kind === 'indoorProp') { const prop = hit.prop; ctx.indoorProps?.wake?.(prop); prop.rb?.wakeUp?.(); prop.rb?.applyImpulse?.({ x: direction.x * 2, y: direction.y * 2, z: direction.z * 2 }, true); ctx.indoorProps?.displaced?.(prop); }
    if (!['person', 'rider', 'bird', 'dog'].includes(hit.kind)) { ctx.fx?.sparks?.(x, y, z, -direction.x, -direction.z, 4, 3); ctx.audio?.play?.('hitStone', .35, { x, z }); }
  }
  function fire() {
    if (!model || !rig || raise < .85 || reload > 0 || cool > 0) return false;
    if (rounds <= 0) { cool = .25; ctx.audio?.play?.('magnumDry', 1); return false; }
    rounds--; cool = COOLDOWN; kick = 1; rig.shoot(); shoot(); ctx.audio?.play?.('magnum', 1);
    camera.updateMatrixWorld(true); gun.localToWorld(muzzle.set(0, .025, -.281));
    const x = muzzle.x, y = muzzle.y, z = muzzle.z, particles = ctx.fx?.p;
    particles?.add(FLAME, x, y, z, direction.x * 2, direction.y * 2, direction.z * 2, .13, .09, 0, 1);
    particles?.add(SMOKE, x, y, z, direction.x * .8, direction.y * .8 + .25, direction.z * .8, .075, .55, 0xb9b6b0, .4, 2);
    for (let i = 0; i < 4; i++) { const s = (i - 1.5) * .35; particles?.add(SPARK, x, y, z, direction.x * 3 + s, direction.y * 3 + .3 + Math.abs(s), direction.z * 3 - s, .008, .16 + i * .025); }
    if (ctx.hurt) ctx.hurt.shake = Math.max(ctx.hurt.shake || 0, .17);
    return true;
  }
  function startReload() { if (!model || !rig || reload > 0 || rounds === CAPACITY || spare <= 0) return false; reload = RELOAD; clicked = 0; return true; }
  // ---- the reload, as a script of the left hand and the cylinder (progress 0..1)
  // waypoints of the left hand, relative to the cylinder's centre (gun frame): [progress, x, y, z]
  const WAY = [[.14, -.055, .005, -.01], [.27, -.08, -.03, .0], [.40, -.06, -.02, .0], [.50, -.2, -.25, .12], [.58, 0, .005, .112], [.70, 0, .005, .052], [.78, -.04, .02, 0], [.87, -.06, .01, -.02], [.95, -.2, -.2, .1]];
  const drumOff = v(), drumHome = v(), hinge = v();
  function waypoint(p, out) {
    let i = 0; while (i < WAY.length - 2 && p > WAY[i + 1][0]) i++;
    const a = WAY[i], b = WAY[i + 1], k = ease(clamp((p - a[0]) / (b[0] - a[0]), 0, 1)); return out.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
  }
  const phase1 = (p, a, b) => ease(clamp((p - a) / (b - a), 0, 1));
  // how far the muzzle is raised through the reload: up to let the empties fall out, then down to a comfortable angle for loading
  const TILT = [[0, .3], [.1, .45], [.26, .6], [.34, .8], [.44, .8], [.54, .42], [.76, .38], [.88, .3], [1, .3]];
  const tiltAt = p => { let i = 0; while (i < TILT.length - 2 && p > TILT[i + 1][0]) i++; const a = TILT[i], b = TILT[i + 1]; return a[1] + (b[1] - a[1]) * ease(clamp((p - a[0]) / (b[0] - a[0]), 0, 1)); };
  // the six empties: they drop out of the cylinder when the rod is pushed, and fall away in the camera's own space
  const shellMat = held(new THREE.MeshLambertMaterial({ color: 0xc9a24a, emissive: 0x4a3a12, emissiveIntensity: .4 })), shellGeo = new THREE.CylinderGeometry(.0045, .0045, .03, 8), shells = [];
  for (let i = 0; i < CAPACITY; i++) { const m = new THREE.Mesh(shellGeo, shellMat); m.visible = false; m.frustumCulled = false; m.renderOrder = 995; m.userData.noPunch = true; m.layers.enableAll(); hold.add(m); shells.push({ m, vel: v(), life: 0 }); }
  const dropShells = () => { gun.updateWorldMatrix(true, true); for (const sh of shells) { sh.m.position.copy(drumNow); gun.localToWorld(sh.m.position); hold.worldToLocal(sh.m.position); sh.vel.set((Math.random() - .5) * .25, -.15 - Math.random() * .25, (Math.random() - .3) * .2); sh.spin = (Math.random() - .5) * 14; sh.life = 1.1; sh.m.visible = true; } };
  const stepShells = dt => { for (const sh of shells) { if (sh.life <= 0) continue; sh.life -= dt; sh.vel.y -= 2.6 * dt; sh.m.position.addScaledVector(sh.vel, dt); sh.m.rotation.x += sh.spin * dt; sh.m.rotation.z += sh.spin * .6 * dt; if (sh.life <= 0) sh.m.visible = false; } };
  function align() {
    if (!model || !rig || !cylinder) return;
    if (!drumOff.lengthSq()) { gun.updateMatrixWorld(true); new THREE.Box3().setFromObject(cylinder).getCenter(drumOff); gun.worldToLocal(drumOff); drumHome.copy(drumOff); drumOff.sub(cylinderBase); hinge.copy(drumHome).add(HINGE); }
  }
  let aimProbe = 0;
  return {
    get ready() { return !!(model && rig); }, get rounds() { return rounds; }, get reloading() { return reload > 0; }, get spare() { return spare; },
    cancel() { reload = 0; },
    get ammoLabel() { return reload > 0 ? 'Ricarica…' : `${rounds}/${CAPACITY} · ${MODE.endless ? '∞' : spare}`; }, fire, reload: startReload,
    // exposed for the test bench
    rig: () => rig, gun, grip: GRIP_R,
    update(dt, up) {
      if (!up && reload > 0) reload = 0;
      if (reload > 0) { reload = Math.max(0, reload - dt); if (!reload) { const take = Math.min(CAPACITY - rounds, spare); rounds += take; if (!MODE.endless) spare -= take; ctx.audio?.play?.('magnumCock', .55); } }
      cool = Math.max(0, cool - dt); kick *= Math.exp(-9 * dt); raise = clamp(raise + (up ? dt / .25 : -dt / .2), 0, 1);
      hold.visible = !!model && !!rig && raise > 0; if (!hold.visible) return;
      align(); clock += dt;
      if (up && ctx.weapons?.aiming && (aimProbe -= dt) <= 0) { aimProbe=.25; shoot(true); }
      const speed = ctx.player.speed || 0, p = reload ? 1 - reload / RELOAD : 0;
      aim += ((ctx.weapons?.aiming && !reload ? 1 : 0) - aim) * (1 - Math.exp(-dt * 12));
      gun.scale.setScalar(1 + aim * .25); gun.position.copy(gunHome).add(shiftUp.set(0, .035 * aim, 0).applyQuaternion(gun.quaternion));
      const sprint = aim < .05 && !ctx.weapons?.aiming && !reload && cool <= 0 ? clamp((speed - 6) / 2.5, 0, 1) : 0;
      dash += (sprint - dash) * (1 - Math.exp(-dt * 8)); phase += dt * Math.min(9, speed) * 2;
      const d = ease(dash), stride = Math.sin(phase), step = Math.abs(stride);
      // reload shape: cylinder out, muzzle up to shake the empties out, level to load, cylinder shut
      const open = reload ? phase1(p, .14, .26) * (1 - phase1(p, .80, .88)) : 0, up2 = reload ? phase1(p, .22, .31) * (1 - phase1(p, .40, .48)) : 0;
      const cant = reload ? phase1(p, .06, .16) * (1 - phase1(p, .92, .99)) : 0;
      rig.animate(dt, speed * (1 - d) * (reload ? 0 : 1)); rig.hand('R', GRIP_R);
      // pose of the whole rig about the right wrist
      E.set(corrP * aim + (1 - aim) * .3 * (1 - cant) + (reload ? tiltAt(p) : .3) * cant * (1 - aim) + kick * .2 - (1 - raise) * .5 + d * (.06 + step * .05), corrY * aim + (1 - aim) * .1 * (1 - d) + d * (1.25 + stride * .07), -cant * .32 + d * (.14 + stride * .05) - kick * .03, 'YXZ'); Qp.setFromEuler(E);
      offset.set(.17 * (1 - aim) * (1 - cant * 1.3) + d * (-.10 + stride * .03), .005 * (1 - aim) - (1 - raise) * .5 + cant * .05 - d * (.08 - step * .03), (-.13 * (1 - aim) - .16 * aim) * (1 - cant * .85) + kick * .06 - cant * .03);
      rig.pivot.quaternion.copy(Qp); rig.pivot.scale.setScalar(SCALE - aim * .35 - cant * .2); rig.pivot.position.copy(rig.wristHome).add(offset).sub(wrist0.copy(rig.wristHome).multiplyScalar(SCALE - aim * .35 - cant * .2).applyQuaternion(Qp));
      camera.updateMatrixWorld(true);
      // the sights go on the line of sight: both hands are raised by the same amount, the shoulders stay
      lift.set(0, 0, 0);
      if (aim > .001) {
        // the front sight goes exactly on the dot; the rear one is brought onto the same line by turning the gun a little each frame
        hold.worldToLocal(gun.localToWorld(sight.set(0, .06, -.275))); hold.worldToLocal(gun.localToWorld(sightR.set(0, .06, -.03)));
        lift.set((-sight.x + trimX) * aim, (-sight.y + trimY) * aim, 0).applyQuaternion(hold.getWorldQuaternion(Qp));
        if (aim > .9) { const dz = sight.z - sightR.z; corrP -= Math.atan2(sight.y - sightR.y, -dz) * .5; corrY -= Math.atan2(-(sight.x - sightR.x), -dz) * .5; corrP = clamp(corrP, -.3, .3); corrY = clamp(corrY, -.3, .3); }
      } else { corrP *= .9; corrY *= .9; }
      // cylinder
      if (cylinder && cylinderBase) {
        const phi = open * 1.55, c = Math.cos(-phi), s = Math.sin(-phi);
        tmp.copy(drumHome).sub(hinge); const cx = hinge.x + tmp.x * c - tmp.y * s, cy = hinge.y + tmp.x * s + tmp.y * c;
        cylinder.rotation.z = -phi; cylinder.position.set(cx - (drumOff.x * c - drumOff.y * s), cy - (drumOff.x * s + drumOff.y * c), drumHome.z - drumOff.z);
        drumNow.set(cx, cy, drumHome.z);
      } else drumNow.set(0, .0255, -.087);
      if (reload && p > .3 && !shotOut) { shotOut = true; dropShells(); } if (!reload) shotOut = false; stepShells(dt);
      if (reload && open > .5 && !clicked) { clicked = 1; ctx.audio?.play?.('magnumCock', .7); }
      if (reload && p > .86 && clicked === 1) { clicked = 2; ctx.audio?.play?.('magnumCock', .55); }
      // left hand: the clip's two-handed grip when aiming, away from the view when carried one-handed, the script in the reload
      const rw = reload ? phase1(p, 0, .14) * (1 - phase1(p, .93, 1)) : 0, lw = reload ? 1 : 1 - aim;
      hold.getWorldQuaternion(Qp); rig.shoulder(sh.set(-.05 * rw, -.12 * rw - .12 * aim, -.07 * rw + .1 * aim).applyQuaternion(Qp), shR.set(.22 * d, -.14 * aim - .2 * d, .1 * aim + .18 * d).applyQuaternion(Qp));
      hold.localToWorld(tgt.set(-.25, -.62, -.1)); hold.localToWorld(pole.set(-.7, -1.1, .3));
      if (reload) {
        waypoint(p, hand).add(drumNow); keyPos.copy(hand); gun.localToWorld(keyPos);
        loader.visible = p > .52 && p < .76;
        if (loader.visible) { const ins = phase1(p, .6, .7); loadA.set(hand.x, hand.y - .005, hand.z - .04); loadB.set(drumNow.x, drumNow.y, drumNow.z + .062 * (1 - ins) + .004); loader.position.copy(loadA).lerp(loadB, ins); }
        loader.rotation.set(0, 0, 0);
        // wrist: a hand's length back along the forearm
        rest.copy(pole); tmp.copy(rest).sub(keyPos).normalize(); keyPos.addScaledVector(tmp, .085);
        tgt.lerp(keyPos, rw);
      } else loader.visible = false;
      // the left palm: towards the gun while it pushes the rod and the cylinder, fingers forward under the speedloader, flat on the cylinder to shut it
      if (reload) { gun.getWorldQuaternion(Qp); orient.fd.set(.25, .1, -1).normalize().applyQuaternion(Qp); orient.pn.set(1, .15, 0).normalize().applyQuaternion(Qp); orient.w = rw * .9; } else orient.w = 0;
      rig.arm(lift, lw, tgt, pole, orient);
      // whatever the arms could not do exactly is made up for in the next frame
      if (aim > .9 && !reload) { camera.updateMatrixWorld(true); hold.worldToLocal(gun.localToWorld(sight.set(0, .06, -.275))); trimX = clamp(trimX - sight.x * .6, -.2, .2); trimY = clamp(trimY - sight.y * .6, -.2, .2); } else if (aim < .05) { trimX = trimY = 0; }
      if (reload) { rig.hand('L', FLAT_L, rw); rig.hand('L', HOLD_L, rw * phase1(p, .45, .52) * (1 - phase1(p, .74, .80))); }
    },
  };
}
export const magnum = { id: 'magnum', name: 'Magnum', ammo: `6/6 · ${AMMO - CAPACITY}`, owned: () => true, create: createMagnum };
