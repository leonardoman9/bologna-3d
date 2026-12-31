// Inside of the Basilica di San Petronio on Piazza Maggiore, after its plan and photographs: three aisles of red brick
// compound piers under white cross vaults, twenty-two chapels with their screens, windows and altars, the presbytery
// with Vignola's canopy, choir and organs, Cassini's meridian, chairs and benches that can be shoved about — and a
// soft chant heard only inside.
import { load, chooser, series } from '../lib/sound-bank.js';
import { volume as busVolume } from '../lib/audio-settings.js';
import * as THREE from 'three';
import * as indoor from '../lib/indoor.js';
import { addGround } from '../lib/interior.js';
import { Mesher, makeMaterial, finish, M, D0, NAVE, LINE, pierD } from '../lib/sanpetronio-kit.js';
import { textures, paintAtlas, glassAtlas, zodiac } from '../lib/sanpetronio-art.js';
import { naveAndAisles, frontWall, apse } from '../lib/sanpetronio-arch.js';
import { SUN_GLSL } from '../lib/interior-light.js';
import { contact } from '../lib/rooms.js';
import { halos } from '../lib/sanpetronio-lamps.js';
import { chapels } from '../lib/sanpetronio-chapels.js';
import { choir, deck, MERIDIAN, STEPS, TREAD, RISE, DECK, EDGE } from '../lib/sanpetronio-choir.js';
import { props } from '../lib/sanpetronio-props.js';
import { people } from '../lib/sanpetronio-people.js';

const PL = [46.6, 62.4], PR = [-15.9, 49.3], W = 63.86, D = 122;
const CC = [(PR[0] - PL[0]) / W, (PR[1] - PL[1]) / W];            // along the facade, left to right
const INW = [CC[1], -CC[0]];                                       // into the church (world direction)
const YAW = Math.atan2(-CC[1], CC[0]);
const FLOOR = 1.2;                                                 // the church stands above the square, up its steps
const at = (u, d) => [PL[0] + u * CC[0] + d * INW[0], PL[1] + u * CC[1] + d * INW[1]];
const local = (x, z) => { const dx = x - PL[0], dz = z - PL[1]; return [dx * CC[0] + dz * CC[1], dx * INW[0] + dz * INW[1]]; };

// iron lattice and iron bars of the chapel screens; one repeat in metres
function ironwork(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineCap = 'square';
  if (kind === 'lattice') { g.lineWidth = 9; for (let i = -128; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke(); } }
  else { g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 12, 0, 8, 128); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.repeat.set(1 / (kind === 'lattice' ? .42 : .56), 1 / (kind === 'lattice' ? .42 : .56)); return t;
}

export async function add(ctx) {
  const { scene, geo } = ctx, breathe = () => new Promise(r => setTimeout(r, 0));
  const g = new THREE.Group(), BASE = geo.height?.(...at(M, 0)) ?? 0; g.name = 'sanpetronio'; g.position.set(PL[0], FLOOR, PL[1]); g.rotation.y = YAW; scene.add(g);
  const tex = textures(), paint = paintAtlas(), glass = glassAtlas(), signs = zodiac();
  const sky = { uDay: { value: new THREE.Color(1, 1, 1) }, uGlass: { value: new THREE.Color(1, 1, 1) },
    uSun: { value: new THREE.Vector4() }, uPlan: { value: new THREE.Vector4(PL[0], PL[1], CC[0], CC[1]) }, uBase: { value: FLOOR }, uSide: { value: new THREE.Vector3() }, glsl: SUN_GLSL, contact };
  const mat = (map, o) => makeMaterial(ctx.uniforms, sky, map, o), plain = mat(null);
  const materials = {
    plaster: mat(tex.plaster), brick: mat(tex.brick), stone: mat(tex.stone), marble: mat(tex.marble, { floor: true }), wood: mat(tex.wood), floor: mat(tex.floor, { floor: true }),
    plain, gold: plain, paint: mat(paint.map, { alphaTest: .5 }), zodiac: mat(signs), glass: mat(glass.map, { emissive: 1 }), flame: plain, spot: mat(null, { opacity: .8 }),
    lattice: mat(ironwork('lattice'), { alphaTest: .4 }), bars: mat(ironwork('bars'), { alphaTest: .4 }),
  };
  const wall = (a, b) => geo.addWall(at(a[0], a[1]), at(b[0], b[1])), post = (u, d, r) => geo.addPost(...at(u, d), r);

  // ---- clear the mapped church's own walls (ours replace them) and open the central portal
  const dL = M - 2.125, dR = M + 2.125;
  { const c = at(M, 55); for (const w of [...geo.walls.near(c[0], c[1], 80)]) { if (w.off) continue; const la = local(w.a[0], w.a[1]), lb = local(w.b[0], w.b[1]); const md = (la[1] + lb[1]) / 2, lo = Math.min(la[0], lb[0]), hi = Math.max(la[0], lb[0]);
      if (w.building && lo > .8 && hi < W - .8 && md > 1.4 && md < D - 1.0) { w.off = true; continue; }
      if (w.building && Math.abs(la[1] - lb[1]) < 1.5 && md > -6 && md < 6 && hi > dL - 1 && lo < dR + 1) { w.off = true; if (lo < dL - .02) geo.addWall(at(lo, md), at(dL, md), w.kind, w.building); if (hi > dR + .02) geo.addWall(at(dR, md), at(hi, md), w.kind, w.building); } } }

  // ---- architecture, a part at a time so the loading bar keeps moving
  const K = new Mesher();
  for (let d = D0; d < 121.4; d += 1.6) { const d1 = Math.min(121.4, d + 1.6); K.rect('floor', [2.3, 0, d], [59.26, 0, 0], [0, 0, d1 - d], '#f2e9e2', [0, 1, 0], 1.6); }
  naveAndAisles(K, glass.cells); await breathe();
  chapels(K, glass.cells, paint.cells, wall); await breathe();
  frontWall(K, glass.cells); apse(K, glass.cells, paint.cells); await breathe();
  choir(K, { wall, post, zodiacUV: i => [(i * 128 + 2) / 1536, (i * 128 + 126) / 1536] }); await breathe();
  // the oak leaves of the great door, swung in
  for (const s of [-1, 1]) { const u = M + s * 2.12; K.box('wood', u - .09, u + .09, 0, 9, D0 + .1, D0 + 2.2, '#6e5239'); for (let i = 0; i < 6; i++) K.box('wood', u - s * .09 - .04, u - s * .09 + .04, .7 + i * 1.35, 1.75 + i * 1.35, D0 + .35, D0 + 1.95, '#4a3222'); wall([u, D0], [u, D0 + 2.2]); }
  // the reveal of the doorway, between the face of the front and this wall
  for (const s of [-1, 1]) K.rect('marble', [M + s * 2.14, 0, .2], [0, 0, D0 - .2], [0, 9.1, 0], '#cfc5b0', [-s, 0, 0]);
  K.rect('marble', [dL, 9.1, .2], [dR - dL, 0, 0], [0, 0, D0 - .2], '#cfc5b0', [0, -1, 0]); K.rect('floor', [dL, 0, 0], [dR - dL, 0, 0], [0, 0, D0], '#f2e9e2', [0, 1, 0]);
  const meshes = finish(K, materials, g); await breathe();

  // the same ground level under everything, so the floor of so large a building does not follow the terrain cells
  g.updateWorldMatrix(true, true); for (const m of meshes) addGround(m, BASE);
  const glow = halos(K.flames, meshes, BASE); g.add(glow.mesh); glow.mesh.updateMatrixWorld(true);
  const sitters = {}, furniture = props(ctx, g, indoor, BASE, plain, sitters);

  // ---- floor heights and collisions
  geo.addFloor?.(PL, PR, 1, W - 1, -D + 1, 0, (w, u) => FLOOR + deck(u, -w));
  // the steps up to the presbytery, solid for chairs and whatever else ends on them
  { const N = Math.round(DECK / RISE), far = 112, boxes = []; for (let i = 0; i < N; i++) { const d = STEPS + i * TREAD, e = i < N - 1 ? d + TREAD : far, [x, z] = at(M, (d + e) / 2); boxes.push([x, FLOOR + (i + 1) * RISE, z, EDGE, (e - d) / 2, Math.atan2(-CC[1], CC[0])]); }
    indoor.indoorProps(ctx).addStairs({ base: FLOOR, ref: BASE, has: (x, z) => { const [u, d] = local(x, z); return deck(u, d) > 0; }, boxes }); }
  wall([M - 29.7, 1.2], [dL, D0]); wall([dR, D0], [M + 29.7, D0]); wall([dL, 0], [dL, 1.8]); wall([dR, 0], [dR, 1.8]);
  wall([M - 29.6, D0], [M - 29.6, D - 1]); wall([M + 29.6, D0], [M + 29.6, D - 1]); wall([M - LINE, pierD(6)], [M - NAVE, pierD(6)]); wall([M + NAVE, pierD(6)], [M + LINE, pierD(6)]);
  for (let k = 0; k <= 6; k++) for (const s of [-1, 1]) { post(M + s * NAVE, pierD(k) + (k ? 0 : .1), 1.85); post(M + s * (LINE - .1), pierD(k), 1.25); if (k < 6) post(M + s * (LINE - .05), pierD(k) + 9.2, .65); }
  // people on foot may walk inside the church, where the ground is normally blocked by the building outline
  geo.walkIn.push((x, z) => { const [u, d] = local(x, z); return u > 1 && u < W - 1 && d > -.3 && d < D - 1; });
  (ctx.ownShell ||= []).push((x, z) => { const [u, d] = local(x, z); return u > 0 && u < W && d > 0 && d < D; });
  // the basilica is a hall: the map has a flat block 22 m high there, the vaults reach 42 and the roof 45. The roof
  // heights are those of the outside (lib/places-maggiore.js): nave gable, aisle roofs, chapel roofs, bell tower.
  const hallTop = (x, z) => { const [u, d] = local(x, z), a = Math.abs(u - M); if (u <= -.5 || u >= W + .5 || d <= -.5 || d >= D + .5) return -Infinity;
    if (u > 51 && u < 61 && d > 99 && d < 110) return 65;
    return a <= 10 ? 44.9 - a * .43 : a <= 20.1 ? 34.5 - (a - 9.9) * .454 : 24.3 - (a - 19.5) * .402; };
  geo.addHall({ has: (x, z, y) => y < hallTop(x, z), top: hallTop });

  // the noon sun on Cassini's line: a small ellipse that crosses it, far from the hole in winter
  const spot = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff0c4', transparent: true, opacity: .7, depthWrite: false, toneMapped: false }));
  spot.geometry.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(spot.geometry.attributes.position.count).fill(4096 + BASE), 1)); spot.visible = false; g.add(spot);
  const sunSpot = () => {
    const t = ctx.time ?? 12, H = t - 13.2, up = ctx.sunDir?.y ?? 0, cloudy = (ctx.weather?.rain || 0) + (ctx.weather?.snow || 0) > .05;
    if (Math.abs(H) > .45 || up < .2 || cloudy) { spot.visible = false; return; }
    const [au, ad] = MERIDIAN.a, [bu, bd] = MERIDIAN.b, L = Math.hypot(au - bu, ad - bd), tu = (au - bu) / L, td = (ad - bd) / L;
    const along = MERIDIAN.hole * Math.sqrt(1 - up * up) / up, ray = Math.hypot(MERIDIAN.hole, along), off = H * Math.PI / 12 * ray;
    spot.visible = true; spot.position.set(bu + tu * along - td * off, .03, -(bd + td * along + tu * off)); spot.rotation.y = Math.atan2(tu, -td); spot.scale.set(.13 * ray / MERIDIAN.hole, 1, .13 * ray * ray / MERIDIAN.hole / MERIDIAN.hole);
  };

  // ---- ambient choir: real recordings of sacred singing (sounds/CREDITS.txt) heard inside the church, one after another,
  // with the echo of a real church (a recorded impulse response)
  let ac = null, master = null, choirOn = false, vol = 0, choirGain = -1, choirBuf = null, choirSrc = null, choirIn = null, fetching = false;
  const CHOIRS = chooser(['choir', ...series('choir', 4, 2)]);
  function playChoir() {
    if (!ac || choirSrc || fetching || !choirOn) return;
    const name = CHOIRS(); fetching = true;
    load(ac, name, true, name === 'choir' ? 'ogg' : 'mp3').then(buf => {
      fetching = false; if (!buf || choirSrc) return;
      choirBuf = buf; choirSrc = ac.createBufferSource(); choirSrc.buffer = buf; choirSrc.connect(choirIn); choirSrc.onended = () => { choirSrc = null; playChoir(); }; choirSrc.start();
    });
  }
  function startChoir() {
    if (ac) { ac.resume?.().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch { ac = null; return; }
    ctx.audioMix?.own(ac); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination); ac.resume?.().catch(() => {});
    choirIn = ac.createBiquadFilter(); choirIn.type = 'lowpass'; choirIn.frequency.value = 2600; const warm = ac.createGain(); warm.gain.value = .85; choirIn.connect(warm); warm.connect(master);
    const conv = ac.createConvolver(), wet = ac.createGain(); wet.gain.value = .32; warm.connect(conv); conv.connect(wet); wet.connect(master);
    load(ac, 'church-ir-1').then(b => { if (b) conv.buffer = b; });
  }
  const unlock = () => { if (!ctx.paused) startChoir(); };
  addEventListener('pointerdown', unlock, { passive: true }); addEventListener('keydown', unlock, { passive: true });
  ctx.sanpetronio = { at, local, group: g, stats: { props: furniture.count, meshes: meshes.length + furniture.meshes.length, triangles: meshes.reduce((s, m) => s + m.geometry.index.count / 3, 0) + furniture.meshes.reduce((s, m) => s + m.geometry.index.count / 3 * m.count, 0) }, get audio() { return { started: !!ac, state: ac?.state || 'off', sample: !!choirBuf, playing: !!choirSrc, volume: +vol.toFixed(3), inside: choirOn }; } };

  const folk = people(ctx, { at, furniture, sitters });
  const day = new THREE.Color(), WARM = new THREE.Color(1.04, .93, .80), DULL = new THREE.Color(.86, .88, .93);
  return dt => {
    const p = ctx.camera.position, [cu, cd] = local(p.x, p.z), inside = cu > 0 && cu < W && cd > 0 && cd < D;
    // the only way to see in from outside is through the door in the front
    g.visible = p.y < 60 && (inside || (cd <= 0 && Math.hypot(cu - M, cd) < 175));
    if (g.visible) {
      // daylight follows the sun: golden when it is low, greyer under cloud
      const up = ctx.sunDir?.y ?? 1, low = 1 - THREE.MathUtils.smoothstep(up, .08, .5), dull = Math.min(1, (ctx.weather?.rain || 0) + (ctx.weather?.snow || 0));
      day.setRGB(1, 1, 1).lerp(WARM, low).lerp(DULL, dull); sky.uDay.value.copy(day);
      const n = ctx.uniforms.uNight.value; sky.uGlass.value.copy(day).multiplyScalar(1 - .955 * n); sky.uGlass.value.b += .022 * n;
      // the sun through the windows: none at night, under cloud, or with the dynamic lights off («Bassa»)
      const over = Math.min(1, Math.max(dull, ctx.weather?.now?.over || 0)), s = ctx.sunDir, on = s && ctx.gfx?.values.lights !== 0;
      if (on) sky.uSun.value.set(s.x * CC[0] + s.z * CC[1], s.y, s.x * CC[1] - s.z * CC[0], THREE.MathUtils.smoothstep(s.y, .03, .2) * (1 - over) * (1 - n));
      else sky.uSun.value.w = 0;
      // and what looks at the windows the sun is on is warmer and lighter, what looks at the others dimmer (at most 20%)
      sky.uSide.value.set(.20, .17, .12).multiplyScalar(on ? -sky.uSun.value.x * sky.uSun.value.w : 0);
      sunSpot();
      glow.update(n, ctx.gfx?.values.lights !== 0, ctx.curated?.niches);
    }
    folk(dt, p.y < 60 && (inside ? true : cd <= 0 && Math.hypot(cu - M, cd) < 90), p.y < 60 && cu > -110 && cu < W + 110 && cd > -110 && cd < D + 110);
    // choir level follows how far inside the church the listener is
    const [u, d] = local(ctx.player.x, ctx.player.z), inNow = ctx.mode === 'walk' && !ctx.driver && u > 2 && u < W - 2 && d > 2 && d < D - 2 && ctx.audio?.enabled !== false;
    choirOn = inNow; if (inNow) ctx.audioMix?.venue('choir', 1); if (inNow && ac?.state === 'running') playChoir(); const target = inNow ? .34 : 0;
    if (Math.abs(target - vol) > .002) { vol += (target - vol) * Math.min(1, dt * 1.2); }
    else if (!ac) vol = target;
    const gainNow = vol * busVolume('music');
    if (Math.abs(gainNow - (choirGain ?? -1)) > .002) { choirGain = gainNow; if (ac && ac.state === 'running') master.gain.setTargetAtTime(gainNow, ac.currentTime, .3); }
  };
}
