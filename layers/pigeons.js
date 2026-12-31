// Pigeons all over Bologna: flocks in the squares and along the streets, pecking and walking about,
// landing on roofs, cornices, the Neptune fountain and the station, taking off together, and getting
// knocked out of the air by punches, cars and crashes.
// Model: "Pigeon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, see CREDITS.md.
// The rigged model (46k triangles) is drawn only for the few birds nearest the camera; everybody else
// is a low-poly instanced silhouette, so the layer stays inside the draw-call and triangle budgets.
import { sleepHidden } from '../lib/matrix-sleep.js';
import { buffers, load, chooser, series } from '../lib/sound-bank.js';
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone as cloneSkeleton } from '../vendor/SkeletonUtils.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { lightPigeon, twoWeights } from '../lib/pigeon-lite.js';
import { at as stationAt } from '../lib/station-plan.js';

const TAU = Math.PI * 2;
const MAX = 440;                                    // pool of simulated birds (enough for the highest density on the best quality)
const SIL_CAP = [100, 220, 360];                       // silhouettes wanted at quality 0 (phone), 1 (slow), 2 (normal)
const DENS_MULT = [.7, 1, 1.15, 1.32];
const PLENTY = 2.5;                                 // the city is thick with pigeons              // menu density: bassa, media, alta, elevata
const LOD = [{ near: 0, dist: 0 }, { near: 6, dist: 20 }, { near: 16, dist: 28 }];      // birds with a body (the rest are silhouettes)
const FULL = 3, CLOSE = 6;      // of those, how many of the nearest get the full model, and within how many metres
const MAX_SLOTS = 16;
const FEATHERS = 72;
const CS = 64;                                      // cell size for the small groups that follow the walker along the streets
const CELLS = 13 * 64;                              // how far a cell group is kept alive

// Squares, markets, stations and streets where pigeons live. x east, z south, metres from Piazza Maggiore.
const ZONES = [
  { id: 'maggiore', name: 'Piazza Maggiore', x: 12, z: 4, r: 52, flock: 18, perch: true, fixed: 'maggiore' },
  { id: 'petronio', name: 'San Petronio', x: 8, z: 96, r: 34, flock: 8, perch: true },
  { id: 'torri', name: 'Due Torri', x: 300, z: -45, r: 34, flock: 10, perch: true },
  { id: 'stazione', name: 'Stazione Centrale', x: 18, z: -1304, r: 56, flock: 16, perch: true, fixed: 'stazione' },
  { id: 'montagnola', name: 'Montagnola', x: 224, z: -900, r: 52, flock: 9, perch: true },
  { id: 'margherita', name: 'Giardini Margherita', x: 780, z: 1220, r: 70, flock: 9, perch: true },
  { id: 'verdi', name: 'Piazza Verdi e Università', x: 575, z: -320, r: 72, flock: 13, perch: true },
  { id: 'pratello', name: 'Via del Pratello', x: -710, z: -190, r: 62, flock: 8, perch: true, street: true },
  { id: 'erbe', name: 'Mercato delle Erbe', x: -400, z: -75, r: 42, flock: 9, perch: true },
  { id: 'stefano', name: 'Piazza Santo Stefano', x: 428, z: 180, r: 40, flock: 7, perch: true },
  { id: 'indipendenza', name: 'Via Indipendenza', x: 0, z: -620, r: 105, flock: 8, perch: true, street: true },
  { id: 'autostazione', name: 'Autostazione', x: 270, z: -1142, r: 46, flock: 7, perch: true },
  { id: 'francesco', name: 'Piazza San Francesco', x: -558, z: -105, r: 42, flock: 6, perch: true },
];

// ---- deterministic random helpers (no Math.random in the simulation, so the city always starts the same way)
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0;
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const turnTo = (a, b, k) => a + clamp(wrap(b - a), -k, k);

// ---- fixed hand-placed perches on monuments the city map does not hold as buildings
function fixedPerches(id) {
  const out = [];
  if (id === 'maggiore') {
    // the marble rim of the Neptune basin and its plinth: the classic Bologna pigeons
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .3; out.push({ x: -26.9 + Math.cos(a) * 3.95, z: -51.7 + Math.sin(a) * 3.95, y: 1.68 }); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push({ x: -26.9 + sx * 1.45, z: -51.7 + sz * 1.45, y: 2.48 });
    return out;
  }
  if (id === 'stazione') {
    const p = (u, d, y) => { const [x, z] = stationAt(u, d); return { x, z, y }; };
    // central roof, wings, the two pavilions and the platform shelters (lib/station-plan.js)
    for (const u of [3.5, 11, 19.5, 28, 35]) out.push(p(u, 1.6, 18.12));
    for (const u of [-25, -15, 45, 55]) out.push(p(u, 10, 8.78));
    out.push(p(-42, -45, 14.95), p(81, -45, 14.95), p(-60, 22, 5.36), p(30, 22, 5.36), p(-8, 22, 5.36));
    return out;
  }
  return null;
}

// ---- the rigged model's low-poly stand-ins (standing and flying), merged into two vertex-coloured geometries
function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const PM = new THREE.Matrix4(), PQ = new THREE.Quaternion(), PE = new THREE.Euler(), PV = new THREE.Vector3(), PS = new THREE.Vector3();
function piece(geo, hex, pos, scale, rot) {
  const g = colored(geo, hex);
  PE.set(rot?.[0] || 0, rot?.[1] || 0, rot?.[2] || 0); PQ.setFromEuler(PE);
  PV.set(pos[0], pos[1], pos[2]); PS.set(scale[0], scale[1], scale[2]);
  PM.compose(PV, PQ, PS); g.applyMatrix4(PM);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}
function wingQuad(pts, hex) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.computeVertexNormals();
  return colored(g, hex);
}
function buildSilhouette(flying) {
  const parts = [];
  parts.push(piece(new THREE.SphereGeometry(.1, 10, 7), '#7c8594', [0, .135, flying ? 0 : .01], [.78, .92, flying ? 2.05 : 1.75], null));      // body
  parts.push(piece(new THREE.SphereGeometry(.1, 8, 5), '#5f6876', [0, .172, -.01], [.56, .5, flying ? 1.5 : 1.25], null));                     // back / folded wings
  parts.push(piece(new THREE.SphereGeometry(.06, 8, 6), '#3c7d6e', [0, .228, .085], [.92, 1.05, .85], null));                                   // iridescent neck
  parts.push(piece(new THREE.SphereGeometry(.05, 8, 6), '#66707e', [0, .272, .118], [.92, .95, 1], null));                                     // head
  parts.push(piece(new THREE.ConeGeometry(.016, .055, 6), '#2e2b2a', [0, .262, .175], [1, 1, 1], [Math.PI / 2, 0, 0]));                        // beak
  parts.push(piece(new THREE.BoxGeometry(.095, .022, .2), '#4d5561', [0, flying ? .135 : .115, -.215], [1, 1, 1], [flying ? .05 : -.12, 0, 0])); // tail
  if (flying) {
    for (const s of [-1, 1]) {
      parts.push(wingQuad([
        s * .055, .165, .07, s * .30, .19, .055, s * .30, .18, -.13,
        s * .055, .165, .07, s * .30, .18, -.13, s * .055, .16, -.14,
      ], '#7a8392'));
      parts.push(wingQuad([
        s * .30, .19, .055, s * .56, .215, -.03, s * .50, .20, -.19,
        s * .30, .19, .055, s * .50, .20, -.19, s * .30, .18, -.13,
      ], '#474e59'));
    }
  } else {
    for (const s of [-1, 1]) parts.push(piece(new THREE.BoxGeometry(.014, .055, .014), '#8a4b45', [s * .03, .03, .015], [1, 1, 1], null));        // legs
  }
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
}

export async function add(ctx) {
  const { geo, scene, movers, bus } = ctx;
  const rnd = rng(0xB016B0A);

  // The detailed model loads in the background; silhouettes are ready immediately.
  let copyright = '';

  // ---- silhouettes and feathers
  const silMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  silMat.userData.noTerrain = false;
  const silG = new THREE.InstancedMesh(buildSilhouette(false), silMat, MAX);
  const silF = new THREE.InstancedMesh(buildSilhouette(true), silMat, MAX);
  for (const m of [silG, silF]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  const shadowGeo = new THREE.CircleGeometry(.17, 8).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1c1611, transparent: true, opacity: .22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX);
  shMesh.count = 0; shMesh.frustumCulled = false; shMesh.renderOrder = 1; shMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(shMesh);

  const featherGeo = new THREE.PlaneGeometry(.045, .09);
  const featherMat = new THREE.MeshLambertMaterial({ color: 0xd8dde2, side: THREE.DoubleSide });
  const fMesh = new THREE.InstancedMesh(featherGeo, featherMat, FEATHERS);
  fMesh.count = FEATHERS; fMesh.frustumCulled = false; fMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(fMesh);
  const feathers = Array.from({ length: FEATHERS }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, vr: 0, life: 0, max: 1, size: 1, phase: 0 }));
  for (let i = 0; i < FEATHERS; i++) { fMesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
  let featherCursor = 0;

  // Keep the holder registered with the live layer before its asynchronous model arrives.
  const rigParent = new THREE.Group(); scene.add(rigParent); sleepHidden(rigParent);      // most slots are unused
  let slots = [];
  new GLTFLoader().loadAsync(new URL('../models/pigeon.glb', import.meta.url).href).then(async gltf => {
    copyright = gltf?.asset?.copyright || gltf?.parser?.json?.asset?.copyright || '"Pigeon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0';
    if (!gltf?.scene) return;
    try {
      const light = await lightPigeon(gltf.scene), plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 });
      for (let i = 0; i < MAX_SLOTS; i++) {
        const root = cloneSkeleton(gltf.scene), weigh = twoWeights(root, light, plain);
        root.traverse(o => { if (o.isMesh || o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; } });
        const mixer = new THREE.AnimationMixer(root), actions = {}, acts = [];
        for (const clip of gltf.animations) { const a = mixer.clipAction(clip); actions[clip.name] = a; acts.push(a); }
        root.visible = false;
        rigParent.add(root);
        slots.push({ root, mixer, actions, acts, clip: null, birdId: -1, idx: i, weigh, close: false, owed: 0 });
      }
    } catch (e) {
      console.warn('pigeons: model setup failed, silhouettes only:', e?.message || e);
      for (const s of slots) rigParent.remove(s.root);
      slots = [];
    }
  }).catch(e => console.warn('pigeons: model not available, silhouettes only:', e?.message || e));

  // ---- simulation state
  const TMP = new THREE.Object3D(), TMPM = new THREE.Matrix4(), TMPC = new THREE.Color();
  TMP.rotation.order = 'YXZ';
  const stats = { spawned: 0, punched: 0, hit: 0, byPunch: 0, byVehicle: 0, byImpact: 0, dead: 0, respawned: 0, scared: 0, landed: 0, feathers: 0 };
  let simT = 0, timeS = 0, activeCount = 0, reconcileT = 0, lodT = 0, vehT = 0, frame = 0;
  let nearCfg = LOD[2];
  const birds = [];
  for (let i = 0; i < MAX; i++) {
    birds.push({
      id: i, active: false, group: null, slot: -1, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, spin: 0,
      state: 'wait', act: 'idle', actT: 0, t: 0, waitT: 0, deadDur: 0, fade: 0, scale: 1, phase: 0,
      homeX: 0, homeZ: 0, wanderR: 12, wx: 0, wz: 0, wspeed: .7, hopT: 0,
      tx: 0, tz: 0, landY: 0, land: 'ground', flyKind: 'move', tspeed: 6, cruiseY: 8, takeDur: .35, takeY0: 0,
      landDur: .6, landX0: 0, landZ0: 0, landY0: 0, landX1: 0, landZ1: 0, glide: false, glideT: 0,
      queued: false, qAt: 0, qTx: 0, qTy: 0, qTz: 0, qLand: 'ground', qKind: 'move', qSpeed: 6, qCruise: 8,
      perch: null, perchObj: { x: 0, y: 0, z: 0 }, laySide: 1,
    });
  }
  const freeStack = [];
  for (let i = MAX - 1; i >= 0; i--) freeStack.push(i);
  const groups = [];
  const nearBuf = [], moveOut = [0, 0];

  // ---- zone groups
  for (const z of ZONES) {
    z.perches = null; z.tries = 0;
    z.g = { key: 'z:' + z.id, kind: 'zone', zone: z, x: z.x, z: z.z, r: z.r, want: 0, birds: [], perches: null, flockT: 7 + rnd() * 14, rng: rng(hashStr(z.id) ^ 0x51ed27), dist: 0, active: false };
  }

  function collectBuildingPerches(cx, cz, r, rf, maxB) {
    const list = [], out = [];
    for (const b of geo.solid.near(cx, cz, r)) {
      if (!b || b.k === 'roof' || !b.p || !b.p[0] || !(b.h >= 4) || b.h > 72) continue;
      list.push(b);
    }
    const key = b => { const p0 = b.p[0]; let sx = 0, sz = 0; for (const q of p0) { sx += q[0]; sz += q[1]; } return (b.id || 0) * 1e6 + (Math.round(sx * 7 + sz * 13) & 0xfffff) + b.h * 1e-3; };
    list.sort((a, b) => key(a) - key(b));
    const n = Math.min(list.length, maxB);
    for (let k = 0; k < n; k++) {
      const b = list[k], ring = b.p[0], m = ring.length; if (m < 3) continue;
      const e = Math.floor(rf() * m), a = ring[e], c = ring[(e + 1) % m], t = .25 + rf() * .5;
      const px = a[0] + (c[0] - a[0]) * t, pz = a[1] + (c[1] - a[1]) * t;
      if (Math.hypot(px - cx, pz - cz) > r * 1.12) continue;
      // where a hand-made place draws a higher roof than the map's block (geo.addHall) one perches on that, not inside it
      const y = Math.max(b.h, geo.roofTop(px, pz)); if (y <= 60) out.push({ x: px, z: pz, y: y + .06 });
    }
    return out;
  }
  function ensureZonePerches(zone) {
    if (zone.perches) return;
    if (ctx.tiles && !ctx.tiles.ready(zone.x, zone.z)) { if (++zone.tries < 45) return; }
    const fp = fixedPerches(zone.id) || [];
    const bp = collectBuildingPerches(zone.x, zone.z, zone.r * 1.12, rng(hashStr(zone.id) ^ 0x9e3779b9), 24);
    zone.perches = fp.concat(bp);
  }
  const EMPTY = [];
  function groupPerches(g) {
    if (g.kind === 'zone') { ensureZonePerches(g.zone); return g.zone.perches || EMPTY; }
    return g.perches || EMPTY;
  }

  // ---- picking spots on the ground (scratch arrays reused so seeking a spot allocates nothing)
  const spotOut = [0, 0], spotRoads = [], groupOut = [0, 0];
  function freeSpot(x, z, r, rf) {
    for (let i = 0; i < 14; i++) {
      const a = rf() * TAU, d = Math.sqrt(rf()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (geo.free(px, pz, .42) && !geo.inBuilding(px, pz)) { spotOut[0] = px; spotOut[1] = pz; return spotOut; }
    }
    return null;
  }
  function streetSpot(x, z, r, rf) {
    const list = spotRoads; list.length = 0;
    for (const q of geo.roads.near(x, z, r)) if (!q.s?.cov) list.push(q);
    if (!list.length) return null;
    for (let i = 0; i < 8; i++) {
      const q = list[Math.floor(rf() * list.length)];
      const t = .15 + rf() * .7, bx = q.a[0] + (q.b[0] - q.a[0]) * t, bz = q.a[1] + (q.b[1] - q.a[1]) * t;
      const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) || 1, nx = -(q.b[1] - q.a[1]) / L, nz = (q.b[0] - q.a[0]) / L;
      const off = (rf() < .5 ? -1 : 1) * (2.7 + rf() * 2.4);
      const px = bx + nx * off, pz = bz + nz * off;
      if (geo.free(px, pz, .42) && !geo.inBuilding(px, pz) && geo.wallDistance(px, pz, 1.5) > .55) { spotOut[0] = px; spotOut[1] = pz; return spotOut; }
    }
    return null;
  }
  function groupSpot(g) {
    const rf = g.rng;
    let p = null;
    if (g.zone?.street) p = streetSpot(g.x, g.z, Math.max(16, g.r * .55), rf) || streetSpot(g.x, g.z, g.r, rf);
    if (!p) p = freeSpot(g.x, g.z, g.r * .85, rf);
    if (!p) p = streetSpot(g.x, g.z, g.r * 1.2, rf);
    if (!p) p = geo.nearestFree(g.x, g.z, .42);
    if (!p) return null;
    groupOut[0] = p[0]; groupOut[1] = p[1];
    return groupOut;
  }

  // ---- small deterministic groups along the streets around the walker
  const cellCache = new Map();
  const byDist = (a, b) => a.dist - b.dist;
  function cellGroups(ix, iz) {
    const ck = ix * 65536 + iz, cached = cellCache.get(ck);
    if (cached) return cached;
    if (ctx.tiles && !ctx.tiles.ready((ix + .5) * CS, (iz + .5) * CS)) return EMPTY;
    const rf = rng(hash2(ix, iz, 71) || 1), gs = [], key = ix + ',' + iz;
    const n = rf() < .25 ? 0 : 1 + Math.floor(rf() * 2.3);
    for (let k = 0; k < n; k++) {
      const bx = (ix + .5) * CS + (rf() - .5) * CS * .8, bz = (iz + .5) * CS + (rf() - .5) * CS * .8;
      const p = streetSpot(bx, bz, 26, rf) || freeSpot(bx, bz, 18, rf) || geo.nearestFree(bx, bz, .42);
      const px = p[0], pz = p[1];
      if (!geo.free(px, pz, .34) || geo.inBuilding(px, pz)) continue;
      const want = 4 + Math.floor(rf() * 7);
      gs.push({ key: 'c:' + key + ':' + k, kind: 'local', x: px, z: pz, r: 12, want, birds: [], perches: collectBuildingPerches(px, pz, 26, rf, 6), flockT: 6 + rf() * 13, rng: rf, dist: 0, active: false });
    }
    if (cellCache.size > 320) cellCache.clear();
    cellCache.set(ck, gs);
    return gs;
  }
  const localList = [];
  function localGroups(px, pz) {
    localList.length = 0;
    const ix = Math.floor(px / CS), iz = Math.floor(pz / CS);
    for (let i = ix - 2; i <= ix + 2; i++) for (let j = iz - 2; j <= iz + 2; j++) {
      const gs = cellGroups(i, j);
      for (let k = 0; k < gs.length; k++) {
        const g = gs[k], dx = g.x - px, dz = g.z - pz, d2 = dx * dx + dz * dz;
        if (d2 > CELLS * CELLS) continue;
        g.dist = Math.sqrt(d2); localList.push(g);
      }
    }
    localList.sort(byDist);
    return localList;
  }

  // ---- pool bookkeeping
  const FV = new THREE.Vector3();
  function inViewNear(x, z, maxD) {
    const c = ctx.camera.position, dx = x - c.x, dz = z - c.z, d2 = dx * dx + dz * dz;
    if (d2 > maxD * maxD) return false;
    ctx.camera.getWorldDirection(FV);
    const d = Math.sqrt(d2) || 1;
    return (dx * FV.x + dz * FV.z) / d > .35;
  }
  function initBird(b, g) {
    b.active = true; b.owed = 0; b.group = g; b.slot = -1; b.queued = false; b.perch = null; b.land = 'ground';
    b.scale = .92 + g.rng() * .18; b.yaw = g.rng() * TAU; b.pitch = 0; b.roll = 0; b.vx = b.vy = b.vz = 0; b.spin = 0;
    b.t = 0; b.fade = 0; b.phase = g.rng() * TAU; b.glide = false; b.glideT = 0; b.laySide = g.rng() < .5 ? 1 : -1;
    b.wanderR = g.kind === 'zone' ? Math.min(26, Math.max(9, g.r * .5)) : 14;
    b.state = 'ground'; b.act = 'idle'; b.actT = .3 + g.rng() * 2.2; b.y = 0;
    // some birds start already perched on a roof or on Neptune
    const per = groupPerches(g);
    if (per.length && g.rng() < (g.kind === 'zone' ? .28 : .16)) {
      const p = per[Math.floor(g.rng() * per.length)];
      b.x = p.x; b.y = p.y; b.z = p.z; b.perch = p; b.state = 'perch'; b.homeX = p.x; b.homeZ = p.z;
    } else {
      // new street groups prefer a spot that is not right in front of the camera
      const spot = groupSpot(g);
      let sx = spot[0], sz = spot[1];
      if (inViewNear(sx, sz, 22)) for (let k = 0; k < 4; k++) {
        const q = groupSpot(g), qx = q[0], qz = q[1];
        if (!inViewNear(qx, qz, 22)) { sx = qx; sz = qz; break; }
      }
      b.x = b.homeX = sx; b.z = b.homeZ = sz;
    }
    b.wx = b.x; b.wz = b.z; b.wspeed = .55 + g.rng() * .35;
    b.tx = b.x; b.tz = b.z;
    activeCount++; stats.spawned++;
  }
  function releaseBird(b) {
    if (!b.active) return;
    if (b.slot >= 0 && slots[b.slot]?.birdId === b.id) slots[b.slot].birdId = -1;
    b.active = false; b.slot = -1; b.group = null; b.queued = false; b.state = 'wait'; b.fade = 0; b.perch = null;
    activeCount--; freeStack.push(b.id);
  }

  const zoneList = [], wantGroups = [], wantCounts = [], wants = new Map();
  function reconcile() {
    const q = clamp(Math.round(ctx.quality ?? 2), 0, 2), d = clamp(Math.round(ctx.density ?? 1), 0, 3);
    nearCfg = LOD[q];
    const cap = Math.max(8, Math.round(SIL_CAP[q] * DENS_MULT[d]));
    const px = ctx.player.x, pz = ctx.player.z;
    zoneList.length = 0;
    for (let i = 0; i < ZONES.length; i++) { const zn = ZONES[i], g = zn.g, dist = Math.hypot(zn.x - px, zn.z - pz); g.dist = dist; g.want = dist < 250 ? Math.max(1, Math.round(zn.flock * PLENTY * (zn.street ? 1 : 2) * DENS_MULT[d]))      /* the squares are packed */ : 0; if (g.want) zoneList.push(g); }
    zoneList.sort(byDist);
    wants.clear(); wantGroups.length = 0; wantCounts.length = 0;
    let used = 0; const zoneCap = Math.floor(cap * .72);
    for (let i = 0; i < zoneList.length; i++) { const g = zoneList[i], w = Math.min(g.want, zoneCap - used); if (w > 0) { wants.set(g, w); wantGroups.push(g); wantCounts.push(w); used += w; ensureZonePerches(g.zone); } }
    const ll = localGroups(px, pz);
    for (let i = 0; i < ll.length && used < cap; i++) { const g = ll[i], w = Math.min(g.want, cap - used); if (w > 0) { wants.set(g, w); wantGroups.push(g); wantCounts.push(w); used += w; } }
    // release groups nobody wants where we are now
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if ((wants.get(g) || 0) <= 0) {
        while (g.birds.length) releaseBird(birds[g.birds.pop()]);
        g.active = false;
        for (let k = i; k < groups.length - 1; k++) groups[k] = groups[k + 1];
        groups.pop();
      }
    }
    for (let i = 0; i < wantGroups.length; i++) {
      const g = wantGroups[i], w = wantCounts[i];
      if (!g.active) { g.active = true; groups.push(g); }
      while (g.birds.length > w) releaseBird(birds[g.birds.pop()]);
      while (g.birds.length < w) {
        const id = freeStack.pop(); if (id === undefined) break;
        const b = birds[id]; g.birds.push(id); initBird(b, g);
      }
    }
  }

  // ---- sounds: real recordings (sounds/CREDITS.txt), loaded once the audio layer is running
  let ac = null, lastFlap = 0, lastCoo = 0;
  const WINGS = ['pigeon-wings', ...series('pigeon-wings', 5, 2)], COOS = series('pigeon-coo', 5), wing = chooser(WINGS), coo = chooser(COOS), ALL_CLIPS = [...WINGS, ...COOS];
  function initAudio() {
    if (ac) return; const a = ctx.audio;
    if (!a?.context || a.state !== 'running' || !a.enabled || !a.output) return;
    ac = a.context;
    for (let i = 0; i < ALL_CLIPS.length; i++) load(ac, ALL_CLIPS[i]);
  }
  function playClip(k, gain, rate) {
    const buf = buffers[k]; if (!buf) { load(ac, k); return; }      // dropped by the sound bank's cache: fetch it again
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g).connect(ctx.audio.bus?.('sfx') || ctx.audio.output); s.start();
  }
  function flapSfx(x, z, vol) {
    if (!ac || vol <= .02) return;
    const t = ac.currentTime; if (t - lastFlap < .22) return; lastFlap = t;
    playClip(wing(), .55 * vol, .9 + Math.random() * .25);
  }
  function cooSfx(vol) {
    if (!ac || vol <= .03) return;
    const t = ac.currentTime; if (t - lastCoo < 2.4) return; lastCoo = t;
    playClip(coo(), .5 * vol, .94 + Math.random() * .12);
  }
  const nearVol = (x, z, reach = 28) => { const d = Math.hypot(x - ctx.player.x, z - ctx.player.z); return d < reach ? 1 - d / reach : 0; };

  // ---- feathers
  function spawnFeathers(x, y, z, dx, dz, n) {
    for (let k = 0; k < n; k++) {
      const f = feathers[featherCursor]; featherCursor = (featherCursor + 1) % FEATHERS;
      const a = rnd() * TAU, s = .5 + rnd() * 1.6;
      f.on = true; f.x = x + (rnd() - .5) * .12; f.y = y + .08 + rnd() * .12; f.z = z + (rnd() - .5) * .12;
      f.vx = Math.cos(a) * s + dx * .25; f.vz = Math.sin(a) * s + dz * .25; f.vy = .8 + rnd() * 1.8;
      f.rx = rnd() * TAU; f.ry = rnd() * TAU; f.rz = rnd() * TAU; f.vr = (rnd() - .5) * 9;
      f.max = 2.2 + rnd() * 2.6; f.life = f.max; f.size = .7 + rnd() * .7; f.phase = rnd() * TAU;
      stats.feathers++;
    }
  }
  function updateFeathers(dt) {
    for (let i = 0; i < FEATHERS; i++) {
      const f = feathers[i];
      if (!f.on) continue;
      f.life -= dt;
      if (f.life <= 0) { f.on = false; TMPM.makeScale(0, 0, 0); fMesh.setMatrixAt(i, TMPM); continue; }
      if (f.y > .02) {
        f.vy += (-1.15 - f.vy) * Math.min(1, dt * 3.2);
        f.x += (f.vx + Math.sin(simT * 5.3 + f.phase) * .45) * dt;
        f.z += (f.vz + Math.cos(simT * 4.7 + f.phase) * .35) * dt;
        f.y += f.vy * dt;
        f.rx += f.vr * dt * .6; f.ry += f.vr * dt * .4; f.rz += Math.sin(simT * 6 + f.phase) * dt * 4;
        if (f.y <= .02) { f.y = .02; f.vy = 0; f.vx *= .5; f.vz *= .5; f.rx = Math.PI / 2 * .8; f.rz = f.rx; }
      } else { f.x += f.vx * dt; f.z += f.vz * dt; f.vx *= Math.max(0, 1 - dt * 2); f.vz *= Math.max(0, 1 - dt * 2); f.life -= dt * 1.4; }
      const sc = f.size * Math.min(1, f.life / .5);
      TMP.position.set(f.x, f.y, f.z); TMP.rotation.set(f.rx, f.ry, f.rz, 'XYZ'); TMP.scale.set(sc, sc, sc); TMP.updateMatrix();
      fMesh.setMatrixAt(i, TMP.matrix);
    }
    fMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- flight and behaviour
  // how high what stands here reaches: the map's building, or the roof a hand-made place draws over it
  const highAt = (x, z) => Math.max(geo.inBuilding(x, z)?.h || 0, geo.roofTop(x, z));
  // the highest building a straight flight would meet, 0 if the way is open
  function pathTop(x0, z0, x1, z1) {
    const n = Math.min(60, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5)); let top = 0;
    for (let i = 1; i <= n; i++) { const h = highAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); if (h > top) top = h; }
    return top;
  }
  // is there a facade just ahead, higher than the bird?
  const WALL_D = [1.5, 4];
  const wallAhead = (b, fx, fz) => {
    for (let i = 0; i < WALL_D.length; i++) { const d = WALL_D[i], h = highAt(b.x + fx * d, b.z + fz * d); if (h && b.y < h + .8) return h; }
    return 0;
  };
  function startFlight(b, tx, ty, tz, land, kind, speed, cruiseY) {
    b.queued = false; b.state = 'takeoff'; b.t = 0; b.takeDur = .28 + rnd() * .22; b.takeY0 = b.y;
    b.tx = tx; b.tz = tz; b.landY = ty; b.land = land; b.flyKind = kind; b.tspeed = speed;
    const top = pathTop(b.x, b.z, tx, tz); if (top) cruiseY = Math.max(cruiseY, top + 2.5);      // over the roofs, not at the walls
    b.cruiseY = Math.max(cruiseY, b.y > 2 ? b.y + .4 : 0);
    if (land === 'perch') { const p = b.perchObj; p.x = tx; p.y = ty; p.z = tz; b.perch = p; } else b.perch = null;
    b.glide = false; b.glideT = .6 + rnd() * 1.1; b.roll = 0;
    flapSfx(b.x, b.z, nearVol(b.x, b.z, 24) * (kind === 'flee' ? 1 : .7));
  }
  const FLEE_TURNS = [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4], fleeOut = [0, 0];
  function fleeTarget(b, tx, tz) {
    let ax = b.x - tx, az = b.z - tz; const d = Math.hypot(ax, az);
    if (d < .01) { const a = rnd() * TAU; ax = Math.cos(a); az = Math.sin(a); } else { ax /= d; az /= d; }
    const sp = (rnd() - .5) * 1.5, cs = Math.cos(sp), sn = Math.sin(sp), dx = ax * cs - az * sn, dz = ax * sn + az * cs;
    const dist = 22 + rnd() * 26;
    // away from whoever frightened it, but along open air: the first heading with no building across it
    for (let i = 0; i < FLEE_TURNS.length; i++) {
      const turn = FLEE_TURNS[i], c = Math.cos(turn), s = Math.sin(turn);
      for (let j = 0; j < 2; j++) {
        const far = j ? dist * .5 : dist, X = b.x + (dx * c - dz * s) * far, Z = b.z + (dx * s + dz * c) * far;
        if (geo.free(X, Z, .4) && !pathTop(b.x, b.z, X, Z)) { fleeOut[0] = X; fleeOut[1] = Z; return fleeOut; }
      }
    }
    let px = b.x + dx * dist, pz = b.z + dz * dist;
    if (!geo.free(px, pz, .4) || geo.inBuilding(px, pz)) { const f = geo.nearestFree(px, pz, .4); px = f[0]; pz = f[1]; }
    fleeOut[0] = px; fleeOut[1] = pz; return fleeOut;
  }
  function queueFlee(b, tx, tz, delay) {
    if (!b.active || b.queued) return;
    if (b.state !== 'ground' && b.state !== 'perch') return;
    const p = fleeTarget(b, tx, tz);
    b.queued = true; b.qAt = simT + delay; b.qTx = p[0]; b.qTy = 0; b.qTz = p[1]; b.qLand = 'ground'; b.qKind = 'flee';
    b.qSpeed = 8.2 + rnd() * 2.8; b.qCruise = 11 + rnd() * 5.5;
    stats.scared++;
  }
  function hitBird(b, vx, vy, vz, cause) {
    if (!b.active || b.state === 'hit' || b.state === 'dead' || b.state === 'wait') return false;
    if (b.slot >= 0 && slots[b.slot]?.birdId === b.id) { /* stays on the model while it is near */ }
    b.queued = false; b.state = 'hit'; b.t = 0; b.vx = vx; b.vy = vy; b.vz = vz;
    b.spin = (rnd() - .5) * 11; b.perch = null; b.yaw = b.yaw || 0; b.roll = 0;
    if (b.y < .06) b.y = .06;
    spawnFeathers(b.x, b.y, b.z, vx, vz, 7);
    stats.hit++; if (cause === 'punch') stats.byPunch++; else if (cause === 'vehicle') stats.byVehicle++; else if (cause === 'impact') stats.byImpact++;
    return true;
  }
  function pickWalkTarget(b) {
    for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU, d = 1.2 + rnd() * 3.2, nx = b.x + Math.cos(a) * d, nz = b.z + Math.sin(a) * d;
      if (Math.hypot(nx - b.homeX, nz - b.homeZ) > b.wanderR) continue;
      if (geo.free(nx, nz, .3) && !geo.inBuilding(nx, nz)) { b.wx = nx; b.wz = nz; return; }
    }
    b.wx = b.homeX; b.wz = b.homeZ;
  }
  function chooseAct(b) {
    const r = rnd();
    if (b.state === 'perch') {
      if (r < .36) { b.act = 'idle'; b.actT = 1 + rnd() * 2.8; }
      else if (r < .76) { b.act = 'peck'; b.actT = 1.1 + rnd() * 2.2; }
      else { b.act = 'call'; b.actT = 1.4 + rnd() * .6; if (nearVol(b.x, b.z, 18)) cooSfx(nearVol(b.x, b.z, 18)); }
      return;
    }
    if (r < .29) { b.act = 'idle'; b.actT = .8 + rnd() * 2.4; }
    else if (r < .6) { b.act = 'peck'; b.actT = .9 + rnd() * 2.4; }
    else if (r < .93) { b.act = 'walk'; pickWalkTarget(b); b.actT = 1.2 + rnd() * 2.6; b.wspeed = .55 + rnd() * .35; }
    else { b.act = 'hop'; b.hopT = 0; const a = rnd() * TAU; b.wx = b.x + Math.cos(a) * (.45 + rnd() * .6); b.wz = b.z + Math.sin(a) * (.45 + rnd() * .6); b.actT = .42; }
    if (rnd() < .05) { b.act = 'call'; b.actT = 1.3 + rnd() * .6; if (nearVol(b.x, b.z, 16)) cooSfx(nearVol(b.x, b.z, 16)); }
  }

  function updateBird(b, dt) {
    // queued take-off (flock moves, scares)
    if (b.queued && simT >= b.qAt) {
      b.queued = false;
      if (b.state === 'ground' || b.state === 'perch') startFlight(b, b.qTx, b.qTy, b.qTz, b.qLand, b.qKind, b.qSpeed, b.qCruise);
    }
    switch (b.state) {
      case 'ground': case 'perch': {
        if (b.fade < 1) b.fade = Math.min(1, b.fade + dt * 1.5);
        b.actT -= dt;
        if (b.actT <= 0) chooseAct(b);
        if (b.state === 'ground') {
          b.y = 0;
          if (b.act === 'walk') {
            const dx = b.wx - b.x, dz = b.wz - b.z, d = Math.hypot(dx, dz);
            if (d < .14) { b.act = 'idle'; b.actT = .6 + rnd() * 1.6; }
            else {
              b.yaw = turnTo(b.yaw, Math.atan2(-dx, -dz), dt * 7);
              const step = Math.min(d, b.wspeed * dt), nx = b.x + dx / d * step, nz = b.z + dz / d * step;
              const r = geo.move(b.x, b.z, nx - b.x, nz - b.z, .2, undefined, moveOut), moved = Math.hypot(r[0] - b.x, r[1] - b.z);
              if (moved < step * .35) { b.act = 'idle'; b.actT = .5 + rnd() * 1.2; }
              else { b.x = r[0]; b.z = r[1]; }
            }
          } else if (b.act === 'hop') {
            b.hopT += dt;
            const dx = b.wx - b.x, dz = b.wz - b.z, d = Math.hypot(dx, dz);
            if (d > .05) { b.yaw = turnTo(b.yaw, Math.atan2(-dx, -dz), dt * 9); const st = Math.min(d, 1.3 * dt); b.x += dx / d * st; b.z += dz / d * st; }
            b.y = Math.abs(Math.sin(b.hopT * Math.PI / .16)) * .055;
            if (b.actT <= 0) { b.y = 0; b.act = 'idle'; b.actT = .5 + rnd() * 1.4; }
          } else if (b.act === 'idle' || b.act === 'peck') {
            // tiny idle turns
            if (rnd() < dt * .35) b.yaw += (rnd() - .5) * .5;
          }
        } else {
          if (b.act === 'peck' && rnd() < dt * .25) b.yaw += (rnd() - .5) * .35;
        }
        break;
      }
      case 'takeoff': {
        b.t += dt; const k = Math.min(1, b.t / b.takeDur);
        const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz) || 1;
        b.yaw = turnTo(b.yaw, Math.atan2(-dx, -dz), dt * 6.5);
        const hs = b.tspeed * (.25 + .65 * k), fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
        const step = wallAhead(b, fx, fz) ? 0 : Math.min(d, hs * dt); b.x += fx * step; b.z += fz * step;
        const climb = Math.max(1.6, Math.min(5.6, (b.cruiseY - b.y) * 2.2 + 2.2));
        b.y += climb * dt; b.roll *= Math.max(0, 1 - dt * 4); b.pitch = 0;
        if (b.t >= b.takeDur) { b.state = 'fly'; b.t = 0; }
        break;
      }
      case 'fly': {
        b.t += dt;
        const dx = b.tx - b.x, dz = b.tz - b.z, dist = Math.hypot(dx, dz);
        if (dist < 1.9 || b.t > 22) {
          if (b.t > 22 && b.land === 'perch') { b.land = 'ground'; b.landY = 0; b.tx = b.x; b.tz = b.z; }
          b.state = 'land'; b.t = 0; b.landDur = clamp(.45 + Math.max(0, b.y - b.landY) * .075, .45, 2.4);
          b.landX0 = b.x; b.landY0 = b.y; b.landZ0 = b.z; b.landX1 = b.tx; b.landZ1 = b.tz; break;
        }
        const wantYaw = Math.atan2(-dx, -dz), dy = clamp(wrap(wantYaw - b.yaw), -1, 1);
        b.yaw = turnTo(b.yaw, wantYaw, dt * 3.5);
        const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
        const sp = b.tspeed * (b.flyKind === 'flee' ? 1 : .94 + .08 * Math.min(1, b.t));
        const wall = wallAhead(b, fx, fz);      // a facade ahead: climb first, then go on over it
        if (!wall) { b.x += fx * sp * dt; b.z += fz * sp * dt; } else b.y += 7 * dt;
        // descend smoothly towards the landing spot instead of holding cruise height until the end
        let ty = Math.min(b.cruiseY, b.landY + 2.4 + Math.min(dist, 30) * .2);
        const bl = highAt(b.x, b.z);
        if (bl && b.y < bl + 1.6) ty = Math.max(ty, bl + 2.4);
        if (wall) ty = Math.max(ty, wall + 2.4);
        b.y += (ty - b.y) * Math.min(1, dt * 1.9);
        b.roll += (-dy * .38 - b.roll) * Math.min(1, dt * 4);
        b.glideT -= dt;
        if (b.glideT <= 0) { b.glide = !b.glide; b.glideT = b.glide ? .45 + rnd() * .8 : .5 + rnd() * 1.3; }
        break;
      }
      case 'land': {
        b.t += dt; const k = Math.min(1, b.t / b.landDur), s = k * k * (3 - 2 * k);
        b.x = b.landX0 + (b.landX1 - b.landX0) * s; b.z = b.landZ0 + (b.landZ1 - b.landZ0) * s;
        b.y = b.landY0 + (b.landY - b.landY0) * s;
        b.roll *= Math.max(0, 1 - dt * 5);
        if (b.y > b.landY + .05) { const dx = b.tx - b.x, dz = b.tz - b.z; if (Math.hypot(dx, dz) > .1) b.yaw = turnTo(b.yaw, Math.atan2(-dx, -dz), dt * 3); }
        if (k >= 1) {
          b.y = b.landY; b.state = b.land === 'perch' ? 'perch' : 'ground'; b.act = 'idle'; b.actT = .8 + rnd() * 2.2; b.t = 0;
          b.yaw += (rnd() - .5) * 1.4; b.y = b.land === 'perch' ? b.landY : 0; b.pitch = 0; b.roll = 0;
          b.homeX = b.x; b.homeZ = b.z; b.perch = b.land === 'perch' ? b.perch : null;
          stats.landed++;
        }
        break;
      }
      case 'hit': {
        b.t += dt; b.vy -= 9.8 * dt;
        const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
        const bl = highAt(nx, nz);
        if (bl ? b.y < bl + .5 : (b.y < 1.5 && geo.wallDistance(nx, nz, 1.4) < .2)) { b.vx *= -.35; b.vz *= -.35; b.spin *= -.5; }
        else { b.x = nx; b.z = nz; }
        b.y += b.vy * dt; b.yaw += b.spin * dt; b.spin *= Math.max(0, 1 - dt * .9);
        if (b.y <= .04) {
          b.y = .04;
          if (b.vy < -1.5) { b.vy = -b.vy * .32; b.vx *= .45; b.vz *= .45; b.spin *= .4; spawnFeathers(b.x, .1, b.z, 0, 0, 2); }
          else {
            b.state = 'dead'; b.t = 0; b.deadDur = 11 + rnd() * 9; b.vx = b.vy = b.vz = 0; b.roll = Math.PI / 2 * b.laySide; b.y = .05;
            stats.dead++; spawnFeathers(b.x, .08, b.z, 0, 0, 2);
          }
        }
        break;
      }
      case 'dead': {
        b.t += dt;
        if (b.t > b.deadDur - 1.2) b.fade = Math.max(0, b.fade - dt * .95);
        if (b.t >= b.deadDur) { b.state = 'wait'; b.t = 0; b.waitT = 2 + rnd() * 5; b.fade = 0; }
        break;
      }
      case 'wait': {
        b.t += dt; b.fade = 0; b.waitT -= dt;
        if (b.waitT <= 0) {
          const g = b.group;
          const spot = g ? groupSpot(g) : null;
          if (!spot) { b.waitT = 2; break; }
          const sx = spot[0], sz = spot[1];
          const d = Math.hypot(sx - ctx.camera.position.x, sz - ctx.camera.position.z);
          if (d < 16) { b.waitT = 1.2; break; }                        // never pop back into view
          b.x = b.homeX = sx; b.z = b.homeZ = sz; b.y = 0; b.state = 'ground'; b.act = 'idle'; b.actT = .4 + rnd() * 1.6;
          b.fade = 0; b.perch = null; b.queued = false; b.yaw = rnd() * TAU; b.roll = 0; b.pitch = 0;
          stats.respawned++;
        }
        break;
      }
    }
  }

  // ---- what happens around the birds: player, vehicles, crashes, horns
  function checkPlayer() {
    if (ctx.mode !== 'walk' || ctx.driver) return;
    const p = ctx.player, px = p.x, pz = p.z, sp = p.speed || 0, lift = p.lift || 0;
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active || b.queued) continue;
      if (b.state !== 'ground' && b.state !== 'perch') continue;
      const dx = b.x - px, dz = b.z - pz, d2 = dx * dx + dz * dz;
      if (d2 > 5.2 * 5.2) continue;
      const d = Math.sqrt(d2);
      if (d < 1.15 || (d < 5.0 && (sp > 2.8 || lift > .35))) queueFlee(b, px, pz, .02 + rnd() * .32);
    }
  }
  function checkVehicles() {
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active || b.y > 2.8) continue;
      if (b.state !== 'ground' && b.state !== 'perch') continue;
      movers.near(b.x, b.z, 3.8, nearBuf);
      for (let k = 0; k < nearBuf.length; k++) {
        const m = nearBuf[k]; if (m.kind === 'ped' || !(m.hl > 0)) continue;
        const dx = b.x - m.x, dz = b.z - m.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
        const sp = Math.hypot(m.vx || 0, m.vz || 0);
        const s = Math.sin(m.yaw), c = Math.cos(m.yaw), lx = dx * c - dz * s, lz = -dx * s - dz * c;
        const inBox = Math.abs(lx) < m.hw + .42 && Math.abs(lz) < m.hl + .42;
        if (inBox) {
          if (sp > 1.3 || m.kind === 'bus' || m.kind === 'tram') {
            hitBird(b, (m.vx || 0) * .82 + (rnd() - .5), 2.3 + sp * .16, (m.vz || 0) * .82 + (rnd() - .5), 'vehicle');
            break;
          } else if (b.state === 'ground' && !b.queued) queueFlee(b, m.x, m.z, .02 + rnd() * .2);
        } else if (sp > 2.2 && !b.queued && dx * dx + dz * dz < 7 && (dx * (m.vx || 0) + dz * (m.vz || 0)) > 0) {
          queueFlee(b, m.x, m.z, .05 + rnd() * .35);
        }
      }
    }
  }
  bus.on('horn', e => {
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active || b.queued) continue;
      if (b.state !== 'ground' && b.state !== 'perch') continue;
      const dx = b.x - e.x, dz = b.z - e.z; if (dx * dx + dz * dz < 24 * 24) queueFlee(b, e.x, e.z, .04 + rnd() * .35);
    }
  });
  bus.on('impact', e => { if (e.deep) return;      // (below the street: not up here)
     
    const s = Math.hypot(e.vx || 0, e.vz || 0); if (s < 1.5) return;
    const r = (e.r || 1.5) + 2.4, r2 = r * r;
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active || b.queued) continue;
      if (b.state !== 'ground' && b.state !== 'perch') continue;
      const dx = b.x - e.x, dz = b.z - e.z, d2 = dx * dx + dz * dz; if (d2 > r2) continue;
      if (d2 < (r * .55) ** 2 && s > 3) hitBird(b, (e.vx || 0) * .5, 1.4 + s * .08, (e.vz || 0) * .5, 'impact');
      else queueFlee(b, e.x, e.z, .03 + rnd() * .3);
    }
  });
  bus.on('crash', e => {
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active || b.queued) continue;
      if (b.state !== 'ground' && b.state !== 'perch') continue;
      const dx = b.x - e.x, dz = b.z - e.z; if (dx * dx + dz * dz < 12 * 12) queueFlee(b, e.x, e.z, .05 + rnd() * .3);
    }
  });

  // ---- group departures (flocks taking off together, on their own)
  function groupMove(g) {
    const per = groupPerches(g);
    const usePerch = per.length > 0 && rnd() < .5;
    if (usePerch) {
      let pi = Math.floor(rnd() * per.length);
      for (let k = 0; k < g.birds.length; k++) {
        const b = birds[g.birds[k]]; if (!b.active || b.queued) continue;
        if (b.state !== 'ground' && b.state !== 'perch') continue;
        pi = (pi + 1 + Math.floor(rnd() * 3)) % per.length;
        const p = per[pi];
        b.queued = true; b.qAt = simT + k * .07 + rnd() * .25; b.qTx = p.x; b.qTz = p.z; b.qTy = p.y; b.qLand = 'perch'; b.qKind = 'move';
        b.qSpeed = 5.6 + rnd() * 1.6; b.qCruise = Math.max(p.y + 2.4, 7.5 + rnd() * 3.5);
      }
    } else {
      const base = groupSpot(g), bx = base[0], bz = base[1];
      for (let k = 0; k < g.birds.length; k++) {
        const b = birds[g.birds[k]]; if (!b.active || b.queued) continue;
        if (b.state !== 'ground' && b.state !== 'perch') continue;
        let px = bx, pz = bz;
        if (k > 0) { const a = rnd() * TAU, d = .9 + rnd() * 2.8; const tx = bx + Math.cos(a) * d, tz = bz + Math.sin(a) * d; if (geo.free(tx, tz, .35) && !geo.inBuilding(tx, tz)) { px = tx; pz = tz; } }
        b.queued = true; b.qAt = simT + k * .08 + rnd() * .25; b.qTx = px; b.qTz = pz; b.qTy = 0; b.qLand = 'ground'; b.qKind = 'move';
        b.qSpeed = 5.4 + rnd() * 1.8; b.qCruise = 6.8 + rnd() * 3.5;
      }
    }
  }
  function updateGroups(dt) {
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i]; g.flockT -= dt;
      if (g.flockT > 0) continue;
      g.flockT = 9 + rnd() * 15;
      let awake = 0;
      for (let k = 0; k < g.birds.length; k++) { const s = birds[g.birds[k]].state; if (s === 'ground' || s === 'perch') awake++; }
      if (awake >= 1) groupMove(g);
    }
  }

  // ---- LOD: choose the few nearest birds for the rigged model, everyone else goes to the instanced silhouettes
  const topId = new Int32Array(MAX_SLOTS), topScore = new Float32Array(MAX_SLOTS);
  function assignLod() {
    if (!slots.length) return;
    const maxN = Math.min(slots.length, nearCfg.near);
    const cam = ctx.camera.position, dist2 = nearCfg.dist * nearCfg.dist;
    let n = 0;
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active || b.state === 'wait' || b.fade < .85) continue;
      const dx = b.x - cam.x, dy = (b.y + .15) - cam.y, dz = b.z - cam.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > dist2) continue;
      const sc = d2 * (b.slot >= 0 && slots[b.slot]?.birdId === b.id ? .55 : 1);
      if (n < maxN) {
        let j = n++;
        while (j > 0 && topScore[j - 1] > sc) { topScore[j] = topScore[j - 1]; topId[j] = topId[j - 1]; j--; }
        topScore[j] = sc; topId[j] = i;
      } else if (sc < topScore[maxN - 1]) {
        let j = maxN - 1;
        while (j > 0 && topScore[j - 1] > sc) { topScore[j] = topScore[j - 1]; topId[j] = topId[j - 1]; j--; }
        topScore[j] = sc; topId[j] = i;
      }
    }
    // a bird keeps the body it has (its movement does not start again when another comes nearer)
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s], id = slot.birdId; if (id < 0) continue;
      let rank = 0; while (rank < n && topId[rank] !== id) rank++;
      if (rank < n) { slot.close = rank < FULL && topScore[rank] < CLOSE * CLOSE; continue; }
      if (birds[id].slot === slot.idx) birds[id].slot = -1; slot.birdId = -1; slot.root.visible = false;
    }
    let free = 0;
    for (let rank = 0; rank < n; rank++) {
      const b = birds[topId[rank]]; if (b.slot >= 0 && slots[b.slot]?.birdId === b.id) continue;
      while (free < slots.length && slots[free].birdId >= 0) free++;
      const slot = slots[free]; if (!slot) break;
      slot.birdId = b.id; b.slot = free; slot.clip = null; slot.owed = 0; slot.close = rank < FULL && topScore[rank] < CLOSE * CLOSE;
      for (let k = 0; k < slot.acts.length; k++) slot.acts[k].stop();
    }
  }
  function setSlotClip(slot, name, ts) {
    if (slot.clip === name) { const a = slot.actions[name]; if (a && a.getEffectiveTimeScale() !== ts) a.setEffectiveTimeScale(ts); return; }
    const prev = slot.clip ? slot.actions[slot.clip] : null, next = slot.actions[name];
    if (!next) return;
    next.reset(); next.enabled = true; next.setEffectiveTimeScale(ts); next.setEffectiveWeight(1); next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, .18, false);
    slot.clip = name;
  }
  const CLIP_PECK = ['Peck', .85], CLIP_CALL = ['Call', .95], CLIP_WALK = ['Walk', 1.2], CLIP_IDLE = ['Idle', 1], CLIP_GLIDE = ['Glide', .85],
    CLIP_LAND = ['Glide', 1.1], CLIP_FLY = ['Fly', 1.15], CLIP_HIT = ['Fly', 1.35], CLIP_DEAD = ['Idle', .18];
  function clipFor(b) {
    switch (b.state) {
      case 'ground': case 'perch':
        if (b.act === 'peck') return CLIP_PECK;
        if (b.act === 'call') return CLIP_CALL;
        if (b.act === 'walk' || b.act === 'hop') return CLIP_WALK;
        return CLIP_IDLE;
      case 'takeoff': case 'fly': return b.glide ? CLIP_GLIDE : CLIP_FLY;
      case 'land': return CLIP_LAND;
      case 'hit': return CLIP_HIT;
      case 'dead': return CLIP_DEAD;
      default: return CLIP_IDLE;
    }
  }

  const ahead = new THREE.Vector3();
  function updateSlots(dt) {
    // what is behind the camera or beside the view is not drawn
    const c = ctx.camera, cam = c.position; // direction was computed before the simulation loop
    const wide = Math.cos(Math.min(1.5, Math.atan(Math.tan(c.fov * Math.PI / 360) * Math.hypot(1, c.aspect)) + .08));
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s], id = slot.birdId;
      if (id < 0) { slot.root.visible = false; continue; }
      const b = birds[id];
      if (!b.active || b.state === 'wait') { slot.root.visible = false; slot.birdId = -1; if (b.slot === s) b.slot = -1; continue; }
      const dx = b.x - cam.x, dy = b.y + .15 - cam.y, dz = b.z - cam.z, d = Math.hypot(dx, dy, dz);
      slot.root.visible = d < 2 || (dx * ahead.x + dy * ahead.y + dz * ahead.z) / d > wide - .6 / d;
      slot.weigh(slot.close);
      let y = b.y, pitch = 0, roll = b.roll;
      const flying = b.state === 'takeoff' || b.state === 'fly' || b.state === 'land';
      if (flying) { y += Math.sin(timeS * 11 + b.phase) * .04; pitch = b.state === 'takeoff' ? -.3 : (b.state === 'land' ? .15 : -.08); }
      else if (b.state === 'hit') { roll = Math.sin(b.t * 12 + b.phase) * 1.5; pitch = Math.cos(b.t * 9 + b.phase) * .7; }
      else if (b.state === 'dead') { roll = Math.PI / 2 * b.laySide; y = .05; pitch = 0; }
      else if (b.act === 'peck' && b.state === 'ground') { pitch = .14 + Math.sin(timeS * 9 + b.phase) * .08; }
      const sc = b.scale;
      slot.root.position.set(b.x, y, b.z);
      slot.root.rotation.set(pitch, b.yaw + Math.PI, roll, 'YXZ');
      slot.root.scale.set(sc, sc, sc);
      const clip = clipFor(b);
      setSlotClip(slot, clip[0], clip[1]);
      slot.owed += dt; if (!slot.root.visible || !slot.close && (frame + s & 1)) continue;      // farther ones move every other frame
      slot.mixer.update(slot.owed); slot.owed = 0;
      // The renderer updates scene and skeleton world matrices before drawing.
    }
  }

  function renderBirds(dt) {
    updateSlots(dt);
    let gi = 0, fi = 0, si = 0;
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active || b.state === 'wait' || b.fade <= .02) continue;
      const onModel = b.slot >= 0 && slots[b.slot]?.birdId === b.id;
      if (!onModel) {
        const flying = b.state === 'takeoff' || b.state === 'fly' || b.state === 'land' || b.state === 'hit';
        const sx = b.scale * b.fade;
        let bobY = 0, roll = b.roll, pitch = 0;
        if (flying) {
          bobY = Math.sin(timeS * 11 + b.phase) * .045; pitch = b.state === 'hit' ? .2 : -.1;
          roll = b.state === 'hit' ? Math.sin(b.t * 8 + b.phase) * 1.4 : b.roll;
        } else if (b.state === 'dead') { roll = Math.PI / 2 * b.laySide; bobY = .03; }
        TMP.position.set(b.x, b.y + bobY, b.z);
        TMP.rotation.set(pitch, b.yaw + Math.PI, roll, 'YXZ');
        if (flying) {
          const flap = 1 + .1 * Math.sin(timeS * 16 + b.phase);
          TMP.scale.set(sx * flap, sx, sx); TMP.updateMatrix();
          if (fi < MAX) silF.setMatrixAt(fi++, TMP.matrix);
        } else {
          TMP.scale.set(sx, sx, sx); TMP.updateMatrix();
          if (gi < MAX) silG.setMatrixAt(gi++, TMP.matrix);
        }
      }
      if (b.state !== 'dead' && b.y < 2.6) {
        const sc = b.scale * b.fade * (.55 + Math.min(1, b.y / 6) * 1.4);
        TMP.position.set(b.x, .03, b.z); TMP.rotation.set(0, 0, 0, 'YXZ'); TMP.scale.set(sc, 1, sc); TMP.updateMatrix();
        if (si < MAX) shMesh.setMatrixAt(si++, TMP.matrix);
      }
    }
    silG.count = gi; silF.count = fi; shMesh.count = si;
    silG.visible = gi > 0; silF.visible = fi > 0; shMesh.visible = si > 0;
    if (gi > 0) silG.instanceMatrix.needsUpdate = true;
    if (fi > 0) silF.instanceMatrix.needsUpdate = true;
    if (si > 0) shMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- punching: wrapped round ctx.people.punch so the same Q / click strike can hit a pigeon
  function punch(yaw, pitch) {
    if (ctx.mode !== 'walk' || ctx.driver) return false;
    const p = ctx.player, fx = -Math.sin(yaw), fz = -Math.cos(yaw), lift = p.lift || 0;
    let target = null, best = 2.05;
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active) continue;
      if (b.state !== 'ground' && b.state !== 'perch' && b.state !== 'takeoff' && b.state !== 'land') continue;
      if (b.y > 2.2) continue;
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
      if (d >= best || d < .05) continue;
      if ((dx * fx + dz * fz) / d < .5) continue;
      const aim = 1.7 + lift + Math.tan(pitch) * d;
      if (Math.abs(aim - (b.y + .16)) > 1.65) continue;
      target = b; best = d;
    }
    if (!target) return false;
    const dx = (target.x - p.x) / best, dz = (target.z - p.z) / best;
    hitBird(target, dx * 7.2 + fx * 1.4, 3.3 + rnd() * .9, dz * 7.2 + fz * 1.4, 'punch');
    stats.punched++;
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (b === target || !b.active || b.queued) continue;
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d < 7.5 && (b.state === 'ground' || b.state === 'perch')) queueFlee(b, p.x, p.z, .05 + rnd() * .4);
    }
    return true;
  }
  if (ctx.people && typeof ctx.people.punch === 'function') {
    const orig = ctx.people.punch;
    ctx.people.punch = function (yaw, pitch, move) {
      const a = orig.call(this, yaw, pitch, move);
      const b = punch(yaw, pitch);
      return a || b;
    };
  } else {
    addEventListener('keydown', e => {
      if (e.code !== 'KeyQ' || e.repeat || ctx.mode !== 'walk' || ctx.driver) return;
      const w = ctx.walker?.get?.() || ctx.player;
      punch(w.yaw ?? ctx.player.yaw, w.pitch || 0);
    });
  }

  // ---- debug / public surface
  function debug() {
    const d = { active: 0, ground: 0, perch: 0, flying: 0, dead: 0, waiting: 0, skinned: 0, silhouettes: 0, model: slots.length > 0, copyright, stats: { ...stats }, zones: [], groups: groups.length };
    for (let i = 0; i < MAX; i++) {
      const b = birds[i]; if (!b.active) continue; d.active++;
      if (b.state === 'ground') d.ground++; else if (b.state === 'perch') d.perch++;
      else if (b.state === 'takeoff' || b.state === 'fly' || b.state === 'land') d.flying++;
      else if (b.state === 'dead') d.dead++; else if (b.state === 'wait') d.waiting++;
      if (b.slot >= 0 && slots[b.slot]?.birdId === b.id) d.skinned++;
      if (geo.hallAt(b.x, b.z, b.y + .3)) d.inHall = (d.inHall || 0) + 1;      // inside a hall or through its roof: should never happen
    }
    d.silhouettes = silG.count + silF.count;
    for (const zn of ZONES) { const g = zn.g; let n = 0, p = 0; for (const id of g.birds) { const b = birds[id]; if (b.active) { n++; if (b.state === 'perch') p++; } } d.zones.push({ id: zn.id, name: zn.name, count: n, perched: p, dist: Math.round(g.dist), perches: (zn.perches || []).length }); }
    return d;
  }
  ctx.pigeons = {
    get count() { return activeCount; }, get copyright() { return copyright; }, stats, debug, punch,
    scare(x, z, r = 12) {
      for (let i = 0; i < MAX; i++) { const b = birds[i]; if (!b.active || b.queued) continue; if (b.state !== 'ground' && b.state !== 'perch') continue; if (Math.hypot(b.x - x, b.z - z) < r) queueFlee(b, x, z, rnd() * .2); }
    },
    list: birds,
    shot(b, dx, dy, dz) { return hitBird(b, dx * 3, Math.max(1, dy * 3 + 1), dz * 3, 'bullet'); },
  };

  reconcile();
  assignLod();

  return (dt, now) => {
    dt = Math.min(dt, .1); simT += dt; timeS = now;
    if ((frame++ & 63) === 0) initAudio();
    reconcileT -= dt;
    if (reconcileT <= 0) { reconcileT = .45; reconcile(); }
    lodT -= dt;
    if (lodT <= 0) { lodT = .12; assignLod(); }
    updateGroups(dt);
    checkPlayer();
    // standing or waiting birds that are far off or behind the viewer live at a quarter of the rate
    const c = ctx.camera; c.getWorldDirection(ahead);
    for (let i = 0; i < MAX; i++) { const b = birds[i]; if (!b.active) continue;
      if (!b.queued && (b.state === 'ground' || b.state === 'perch' || b.state === 'wait')) {
        const dx = b.x - c.position.x, dz = b.z - c.position.z, d2 = dx * dx + dz * dz;
        if ((d2 > 1600 || d2 > 144 && dx * ahead.x + dz * ahead.z < 0) && (frame + i & 3)) { b.owed = (b.owed || 0) + dt; continue; }
      }
      const owed = dt + (b.owed || 0); b.owed = 0; updateBird(b, Math.min(owed, .12)); }
    vehT -= dt;
    if (vehT <= 0) { vehT = .05; checkVehicles(); }
    updateFeathers(dt);
    renderBirds(dt);
  };
}
