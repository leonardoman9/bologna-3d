// A six-shot .357 Magnum revolver. The reserve is unlimited; reloading is deliberate and interruptible.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { makeArm } from './fp-kit.js';
import { isProtected } from './protected.js';
import { damageVehicle } from './vehicle-damage.js';
import { castVehicle } from './vehicle-punch.js';
import { ON } from './vehicles.js';
import { unhorse } from './rider-punch.js';
import { FLAME, SMOKE, SPARK } from './vehicle-fx.js';

const CAPACITY = 6, RELOAD = 2.4, COOLDOWN = .38, RANGE = 120, STEP = .25;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function createMagnum(ctx) {
  const { camera, scene, geo } = ctx, hold = new THREE.Group(), gun = new THREE.Group();
  camera.add(hold); if (!camera.parent) scene.add(camera); hold.add(gun); hold.visible = false;
  let model = null, cylinder = null, cylinderBase = null, reloadMixer = null, sourceDrum = null, sourceStart = 0, reloadClip = null, raise = 0, kick = 0, cool = 0, reload = 0, rounds = CAPACITY, phase = 0, aim = 0, dash = 0;
  let armRig = null, armMixer = null, leftArm = null, leftHome = null;
  // A compact speedloader makes the ammunition transfer visible during the revolver reload.
  const loader = new THREE.Group(), cartridge = new THREE.CylinderGeometry(.0035, .0035, .024, 8).rotateX(Math.PI / 2), rim = new THREE.CylinderGeometry(.016, .016, .008, 12).rotateX(Math.PI / 2);
  const loaderMat = new THREE.MeshLambertMaterial({ color: 0xb79851, emissive: 0x4b3814, emissiveIntensity: .25 }); loaderMat.userData.noTerrain = true;
  loaderMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;'); }; loaderMat.customProgramCacheKey = () => 'held';
  for (let i = 0; i < CAPACITY; i++) { const a = i * Math.PI / 3, bullet = new THREE.Mesh(cartridge, loaderMat); bullet.position.set(Math.cos(a) * .009, Math.sin(a) * .009, 0); loader.add(bullet); }
  const baseMat = loaderMat.clone(); baseMat.color.setHex(0x282828); baseMat.emissive.setHex(0x101010); baseMat.userData.noTerrain = true; baseMat.onBeforeCompile = loaderMat.onBeforeCompile; baseMat.customProgramCacheKey = loaderMat.customProgramCacheKey;
  const base = new THREE.Mesh(rim, baseMat); base.position.z = .014; loader.add(base); loader.visible = false; loader.traverse(o => { o.layers.enableAll(); o.frustumCulled = false; o.renderOrder = 995; o.userData.noPunch = true; }); gun.add(loader);
  const arms = [];
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('../models/weapons/magnum.glb', import.meta.url).href).then(gltf => {
    model = gltf.scene; cylinder = model.getObjectByName('drum'); cylinderBase = cylinder?.position.clone();
    // The asset points towards +Z. Metallic materials need a scene environment; Lambert keeps them legible at night.
    // Model is already in metres, with its grip at the origin and barrel along -Z.
    model.traverse(o => { if (!o.isMesh) return; const old = o.material; o.material = new THREE.MeshLambertMaterial({ color: old.color, map: old.map, emissive: 0xffffff, emissiveMap: old.map, emissiveIntensity: .12 }); o.material.userData.noTerrain = true; o.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;'); }; o.material.customProgramCacheKey = () => 'held'; o.frustumCulled = false; o.layers.enableAll(); o.renderOrder = 995; o.userData.noPunch = true; });
    gun.add(model);
    for (const side of [-1, 1]) { const arm = makeArm(hold, side, 'bar', true); arm.hand.renderOrder = 995; arm.hand.material.userData.noTerrain = true; arm.group.visible = !armRig; arms.push(arm); }
    hold.traverse(o => o.layers.enableAll());
  }).catch(e => console.warn('magnum', e.message || e));

  // Cransh's rigged first-person arms; the original pistol meshes are hidden. The original skeleton and idle clip are retained.
  new GLTFLoader().loadAsync(new URL('../models/weapons/fps-arms/scene.gltf', import.meta.url).href).then(gltf => {
    const root = gltf.scene, mesh = root.getObjectByName('Object_9'); if (!mesh?.isSkinnedMesh || !mesh.geometry.index) return;
    const geo = mesh.geometry, index = geo.index, ids = geo.attributes.skinIndex, weights = geo.attributes.skinWeight, left = [], right = [];
    const isLeft = id => id >= 2 && id <= 8 || id >= 18 && id <= 44;
    for (let i = 0; i < index.count; i += 3) { let score = 0; for (let j = 0; j < 3; j++) { const k = index.getX(i + j); for (let n = 0; n < 4; n++) score += (isLeft(ids.getComponent(k, n)) ? 1 : -1) * weights.getComponent(k, n); } (score > 0 ? left : right).push(index.getX(i), index.getX(i + 1), index.getX(i + 2)); }
    if (!left.length || !right.length) return;
    const source = mesh.clone(), leftGeo = geo.clone(), rightGeo = geo.clone(); leftGeo.setIndex(left); rightGeo.setIndex(right); source.geometry = leftGeo; mesh.geometry = rightGeo; mesh.parent.add(source); leftArm = source; leftHome = source.position.clone();
    root.traverse(o => { if (!o.isMesh) return; if (o !== mesh && o !== source) { o.visible = false; return; } const old = o.material, m = new THREE.MeshLambertMaterial({ map: old.map, emissive: 0xffffff, emissiveMap: old.map, emissiveIntensity: .12, side: THREE.DoubleSide }); m.userData.noTerrain = true; m.onBeforeCompile = loaderMat.onBeforeCompile; m.customProgramCacheKey = () => 'held'; o.material = m; o.frustumCulled = false; o.layers.enableAll(); o.renderOrder = 995; o.userData.noPunch = true; });
    root.rotation.set(0, Math.PI, Math.PI); root.scale.set(-.7, .7, .7); root.position.set(-.058, .02, .18); gun.add(root); root.traverse(o => o.layers.enableAll());
    armMixer = new THREE.AnimationMixer(root); const idle = gltf.animations.find(a => a.name === 'Armature|FPS_Pistol_Idle'); if (idle) armMixer.clipAction(idle).play(); armRig = root;
    for (const arm of arms) arm.group.visible = false;
  }).catch(e => console.warn('magnum arms', e.message || e));

  // Quaternius' CC0 reload supplies the cylinder timing; the source rig is never drawn.
  new GLTFLoader().loadAsync(new URL('../models/weapons/reload-source.glb', import.meta.url).href).then(gltf => {
    reloadClip = gltf.animations.find(a => a.name === 'Reload'); sourceDrum = gltf.scene.getObjectByName('Drum');
    if (!reloadClip || !sourceDrum) return; reloadMixer = new THREE.AnimationMixer(gltf.scene); reloadMixer.clipAction(reloadClip).play(); reloadMixer.setTime(0); sourceStart = sourceDrum.position.x;
  }).catch(e => console.warn('magnum reload animation', e.message || e));

  const origin = v(), direction = v(), point = v(), muzzle = v(), drumTarget = v(), armMove = v(), gunQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), near = [], shoulder = v(), wrist = v(), forward = v(), back = v(), elbow = v();
  const height = (x, z) => geo.height?.(x, z) ?? 0;
  // Vehicle riders are rendered separately from pedestrians. Test their bodies only after a window, and stop at solid panels.
  function occupant(m, vehicle, detail, flatEye) {
    if (!ctx.riders?.look || vehicle.slot || vehicle.driver === false && !vehicle.shotHealth) return;
    const solid = castVehicle(ctx, m, vehicle, flatEye, direction, RANGE, true), limit = solid?.t ?? RANGE;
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
    ctx.people?.blood?.spray?.(p.x, y, p.z, direction.x, direction.z, 1, geo.floor?.(p.x, p.z) || 0, 0, 0);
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
    ctx.people?.blood?.spray?.(p.x, eye.y + direction.y*t, p.z, direction.x, direction.z, 1, geo.floor?.(p.x, p.z) || 0, 0, 0);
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
  function shoot() {
    camera.updateMatrixWorld(); origin.copy(camera.position); origin.y += height(origin.x, origin.z);
    direction.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    let px = origin.x, pz = origin.z, hit = null;
    const vehicleHits = new WeakMap(), riderHits = new WeakMap(), flatEye = origin.clone(), birds = ctx.pigeons?.list || [], dogs = ctx.people?.dogsNear?.() || []; flatEye.y -= height(origin.x, origin.z);
    for (let d = STEP; d <= RANGE; d += STEP) {
      point.copy(origin).addScaledVector(direction, d);
      const x = point.x, z = point.z, y = point.y - height(x, z);
      if (isProtected(x, z, .1)) break;
      if (y <= (geo.floor?.(x, z) || 0) + .04) { hit = { kind: 'ground', x, y, z }; break; }
      for (const w of geo.walls.near(x, z, STEP + .5)) {
        if (w.off) continue; const sx = x - px, sz = z - pz, ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], den = sx * ez - sz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((w.a[0] - px) * ez - (w.a[1] - pz) * ex) / den, u = ((w.a[0] - px) * sz - (w.a[1] - pz) * sx) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && y <= (w.building?.h ?? 3)) { hit = { kind: 'wall', x, y, z }; break; }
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
          if (rider && rider.t < (part?.t ?? RANGE) && rider.t <= d + STEP) { const q = flatEye.clone().addScaledVector(direction, rider.t); hit = { kind: 'rider', m, rider, x:q.x, y:q.y, z:q.z }; break; }
          if (!part || part.t > d + STEP) continue;
          const q = flatEye.clone().addScaledVector(direction, part.t);
          hit = { kind: 'vehicle', m, v: m.ref, detail: part, x: q.x, y: q.y, z: q.z, base }; break;
        }
        hit = { kind: m.kind === 'ped' ? 'person' : 'vehicle', m, x, y, z, base }; break;
      }
      if (hit) break;
      for (const post of geo.posts.near(x, z, .6)) if (!post.off && post.r > 0 && y < (post.tree ? 9 : 4.6) && Math.hypot(x - post.x, z - post.z) < post.r + .03) { hit = { kind: 'post', x, y, z }; break; }
      if (hit) break;
      if (y < 1.4 && ctx.props?.solidNear) for (const prop of ctx.props.solidNear(x, z, .5)) if (Math.hypot(x - prop.x, z - prop.z) < prop.r + .03) { hit = { kind: 'prop', prop, x, y, z }; break; }
      if (hit) break;
      for (const prop of ctx.indoorProps?.live || []) {
        if (prop.carried || prop.opt?.fixed || !prop.rb) continue;
        if (Math.abs(x - prop.at.x) <= prop.rx && Math.abs(z - prop.at.z) <= prop.rz && Math.abs(y - prop.at.y) <= prop.height / 2) { hit = { kind: 'indoorProp', prop, x, y, z }; break; }
      }
      if (hit) break;
      px = x; pz = z;
    }
    ctx.people?.panic?.(origin.x, origin.z, 35, 5);
    if (!hit) return;
    const { x, y, z, m } = hit;
    if (hit.kind === 'bird') { ctx.pigeons?.shot?.(hit.bird, direction.x, direction.y, direction.z); }
    else if (hit.kind === 'dog') { ctx.people?.shotDog?.(hit.dog, direction.x, direction.z); }
    else if (hit.kind === 'rider') {
      const vehicle = m.ref, p = hit.rider.p, health = vehicle.shotHealth ||= { driver: 100, passenger: 100 }; health.driver -= 100; vehicle.driverHitAt = performance.now() / 1000;
      ctx.people?.blood?.spray?.(x, y, z, direction.x, direction.z, 1, geo.floor?.(x, z) || 0, 0, 0);
      if (health.driver <= 0) { const event = unhorse(ctx, vehicle); if (event?.person) ctx.people?.hurt?.(event.person, 110, direction.x, direction.z, 1.2, 'bullet'); }
    } else if (hit.kind === 'person' && m.age !== 0 && !m.held) {
      ctx.people?.hurt?.(m, 100, direction.x, direction.z, y - hit.base, 'bullet');
    } else if (hit.kind === 'vehicle') {
      let vehicle = m.ref; if (hit.detail) { ctx.vehiclePunch?.shot?.({ m, v: vehicle, ...hit.detail, x, y, z }); if (hit.detail.part === 2 || hit.detail.part === 16) occupant(m, vehicle, hit.detail, flatEye); }
      if (vehicle?.slot) vehicle = ctx.traffic?.wake?.(vehicle);
      if (vehicle?.t && (hit.detail?.part === 5 || hit.detail?.part === 6)) { const bit = (hit.detail.part === 5 ? 1 : 4) << (hit.detail.p[0] < 0 ? 0 : 1); vehicle.punctured = (vehicle.punctured || 0) | bit; }
      if (m.kind === 'bus' || m.kind === 'tram') { ctx.transit?.dent?.(vehicle, x, z, 3, y); if (y - hit.base > 1.2 && y - hit.base < 2.5) { ctx.fx?.shards?.(x, y, z, 0, 0, 12); transitOccupant(m, flatEye, Math.hypot(x-flatEye.x, y-flatEye.y, z-flatEye.z)); } }
      else if (vehicle?.t) damageVehicle(vehicle, 4, x, z);
    } else if (hit.kind === 'prop') ctx.props?.hit?.(hit.prop, direction.x * 3, direction.z * 3, 5);
    else if (hit.kind === 'indoorProp') { const prop = hit.prop; ctx.indoorProps?.wake?.(prop); prop.rb?.wakeUp?.(); prop.rb?.applyImpulse?.({ x: direction.x * 2, y: direction.y * 2, z: direction.z * 2 }, true); ctx.indoorProps?.displaced?.(prop); }
    if (!['person', 'rider', 'bird', 'dog'].includes(hit.kind)) { ctx.fx?.sparks?.(x, y, z, -direction.x, -direction.z, 4, 3); ctx.audio?.play?.('hitStone', .35, { x, z }); }
  }
  function fire() {
    if (!model || raise < .85 || reload > 0 || cool > 0) return false;
    if (rounds <= 0) { cool = .25; ctx.audio?.play?.('magnumDry', 1); return false; }
    rounds--; cool = COOLDOWN; kick = 1; shoot(); ctx.audio?.play?.('magnum', 1);
    camera.updateMatrixWorld(true); gun.localToWorld(muzzle.set(0, .025, -.281));
    const x = muzzle.x, y = muzzle.y, z = muzzle.z, particles = ctx.fx?.p;
    particles?.add(FLAME, x, y, z, direction.x * 2, direction.y * 2, direction.z * 2, .13, .09, 0, 1);
    particles?.add(SMOKE, x, y, z, direction.x * .8, direction.y * .8 + .25, direction.z * .8, .075, .55, 0xb9b6b0, .4, 2);
    for (let i = 0; i < 4; i++) { const s = (i - 1.5) * .35; particles?.add(SPARK, x, y, z, direction.x * 3 + s, direction.y * 3 + .3 + Math.abs(s), direction.z * 3 - s, .008, .16 + i * .025); }
    if (ctx.hurt) ctx.hurt.shake = Math.max(ctx.hurt.shake || 0, .17);
    return true;
  }
  function startReload() { if (!model || reload > 0 || rounds === CAPACITY) return false; reload = RELOAD; ctx.audio?.play?.('magnumCock', .7); return true; }
  return {
    get ready() { return !!model; }, get rounds() { return rounds; }, get reloading() { return reload > 0; },
    cancel() { reload = 0; },
    get ammoLabel() { return reload > 0 ? 'Ricarica…' : `${rounds}/${CAPACITY} · ∞`; }, fire, reload: startReload,
    update(dt, up) {
      if (!up && reload > 0) reload = 0;
      if (reload > 0) { reload = Math.max(0, reload - dt); if (!reload) { rounds = CAPACITY; ctx.audio?.play?.('magnumCock', .55); } }
      cool = Math.max(0, cool - dt); kick *= Math.exp(-8 * dt); raise = clamp(raise + (up ? dt / .25 : -dt / .2), 0, 1);
      hold.visible = !!model && raise > 0; if (!hold.visible) return;
      phase += dt * Math.min(9, ctx.player.speed || 0) * 2; const bob = Math.min(1, (ctx.player.speed || 0) / 6), progress = reload ? 1 - reload / RELOAD : 0, load = reload ? Math.sin(Math.PI * progress) : 0;
      aim += ((ctx.weapons?.aiming && !reload ? 1 : 0) - aim) * (1 - Math.exp(-dt * 12));
      const sprint = aim < .05 && !ctx.weapons?.aiming && !reload && cool <= 0 ? clamp(((ctx.player.speed || 0) - 6) / 2.5, 0, 1) : 0;
      dash += (sprint - dash) * (1 - Math.exp(-dt * 8));
      const stride = Math.sin(phase), step = Math.abs(stride);
      gun.position.set(.18 * (1 - aim) + Math.cos(phase) * .008 * bob * (1 - aim) + dash * (-.04 + stride * .055), -.10 + .043 * aim - (1 - raise) * .35 - load * .1 - dash * .10 + step * (.012 * bob + dash * .025), -.48 + kick * .07 + dash * .04);
      gun.rotation.set(kick * .3 - load * .25 - (1 - raise) * .4 + dash * (.08 + step * .05), load * .2 + dash * (1.48 + stride * .14), -load * .45 + dash * (.12 + stride * .07));
      if (cylinder && cylinderBase) {
        cylinder.position.copy(cylinderBase);
        if (reload && reloadMixer) { reloadMixer.setTime(progress * (reloadClip.duration - .001)); cylinder.position.x -= (sourceDrum.position.x - sourceStart) * .013; }
      }
      gun.updateMatrix();
      loader.visible = !!reload && progress > .27 && progress < .78;
      if (reload && cylinder) { gun.updateWorldMatrix(true, true); cylinder.getWorldPosition(drumTarget); gun.worldToLocal(drumTarget); drumTarget.x -= .025; drumTarget.y += .005; drumTarget.z += .035;
        loader.position.copy(drumTarget); loader.position.z += .025 * (1 - clamp((progress - .38) / .25, 0, 1)); }
      if (armRig && leftArm) {
        armMixer?.update(dt); const reach = reload ? Math.min(clamp((progress - .12) / .16, 0, 1), clamp((.86 - progress) / .18, 0, 1)) : 0, support = Math.max(aim, reload ? clamp(progress * 8, 0, 1) * clamp((1 - progress) * 8, 0, 1) : 0);
        armMove.set(reach * .01 - (1 - support) * .23, reach * .10 - (1 - support) * .42, -reach * .15 + (1 - support) * .12);
        gun.updateWorldMatrix(true, true); gun.getWorldQuaternion(gunQ); leftArm.parent.getWorldQuaternion(parentQ).invert(); armMove.applyQuaternion(gunQ).applyQuaternion(parentQ); leftArm.position.copy(leftHome).add(armMove);
      }
      for (let i = 0; i < arms.length; i++) {
        const side = i ? 1 : -1; shoulder.set(side * .25, -.36, .02);
        // The support hand reaches the opened cylinder in the middle of the reload, then returns to the grip.
        const reach = reload ? Math.min(clamp((progress - .12) / .16, 0, 1), clamp((.86 - progress) / .18, 0, 1)) : 0;
        wrist.set(i ? 0 : .025, -.03, .025); if (!i && reload && cylinder) wrist.lerp(drumTarget, reach); wrist.applyMatrix4(gun.matrix);
        // The support hand comes in as the sights rise, and drops naturally out of view when carried one-handed.
        if (!i) { const support = Math.max(aim, reload ? clamp(progress * 8, 0, 1) * clamp((1 - progress) * 8, 0, 1) : 0); wrist.x += (1 - support) * -.23; wrist.y -= (1 - support) * .42; wrist.z += (1 - support) * .12; }
        forward.set(0, 1 - (!i ? reach * .65 : 0), .2 + (!i ? reach * .8 : 0)).normalize().applyEuler(gun.rotation); back.set(side, .15, .1).normalize().applyEuler(gun.rotation);
        arms[i].hold(shoulder, wrist, forward, back, elbow.set(side * .5, -.8, .1));
      }
    },
  };
}
export const magnum = { id: 'magnum', name: 'Magnum', ammo: '6/6 · ∞', owned: () => true, create: createMagnum };
