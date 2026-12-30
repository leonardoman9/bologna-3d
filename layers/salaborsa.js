// Biblioteca Salaborsa, Piazza del Nettuno 3: the door on the square with the Sacrario of the partisans and the plaques beside
// it, the way out on Via Ugo Bassi beside the Fontana Vecchia, and the library behind. The inside is built in small slices
// while one is still far, is seen through the real doorways from the street and entered by just walking in. Indoors the
// player walks on the hall's own floors (ctx.driver) and only the hall, the sky and the people are drawn: the city stays on
// the camera's layer 0, the inside lives on layer 1 (and on both while one looks in from outside).
import { sitting } from '../lib/sit.js';
import * as THREE from 'three';
import { addLightRoom, roomInPass, bakedRoom } from '../lib/rooms.js';
import * as P from '../lib/salaborsa-plan.js';
import * as art from '../lib/salaborsa-art.js';
import * as indoor from '../lib/indoor.js';
import { frontQueue, footprintWalls } from '../lib/breach-fronts.js';
import { addRoom, merge } from '../lib/openings.js';
import { portalBoxAt, portalVisible } from '../lib/occlusion.js';
import { Bake, litMaterial } from '../lib/salaborsa-kit.js';
import { build, light, UB } from '../lib/salaborsa-model.js';
import { KINDS, furniture } from '../lib/salaborsa-furniture.js';

const C = Math.cos(P.YAW), S = Math.sin(P.YAW);
const world = (x, z) => [P.CENTRE[0] + x * C + z * S, P.CENTRE[1] - x * S + z * C];
const local = (x, z) => { const dx = x - P.CENTRE[0], dz = z - P.CENTRE[1]; return [dx * C - dz * S, dx * S + dz * C]; };
const front = (u, w) => [P.FA[0] + P.DU[0] * u + P.OUT[0] * w, P.FA[1] + P.DU[1] * u + P.OUT[1] * w];      // along the wall, out into the square
const north = (u, w) => [P.NE[0] + P.NDU[0] * u + P.NOUT[0] * w, P.NE[1] + P.NDU[1] * u + P.NOUT[1] * w];
const R = .24, EYE = 1.7;
function inside2(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
const BAR = [['Caffè', 1.2, 'caffe'], ['Acqua', 1, 'acqua'], ['Panino con mortadella', 5, 'panino'], ['Piadina', 5.5, 'piadina'], ['Spritz', 5, 'spritz']];

// every surface of the inside, by the key the model uses; textures are painted when first needed, one per slice
function materials(uniforms) {
  const dig = () => art.paint(1536, 640, g => { [['LA BASILICA DI BONONIA', 'I secolo a.C. - III secolo d.C.'], ['LE CASE E LA STRADA', 'II secolo a.C. - XIII secolo'], ['L’ORTO BOTANICO', 'Ulisse Aldrovandi, XVI secolo']].forEach(([t, s], i) => { const x = i * 512; g.fillStyle = '#efe9da'; g.fillRect(x, 0, 512, 640); g.fillStyle = '#1d1c1c'; g.fillRect(x, 0, 512, 130); g.fillStyle = '#f3efe4'; g.textAlign = 'center'; g.font = '700 32px Georgia,serif'; g.fillText(t, x + 256, 62, 480); g.font = '400 26px Georgia,serif'; g.fillText(s, x + 256, 104, 480);
    g.fillStyle = '#a5402f'; for (const [a, b, c, d] of [[60, 200, 260, 40], [60, 300, 260, 40], [360, 190, 40, 260], [80, 420, 180, 30]]) g.fillRect(x + a, b, c, d); g.strokeStyle = '#2d6b80'; g.lineWidth = 16; g.beginPath(); g.arc(x + 360, 520, 70, 0, 7); g.stroke(); g.fillStyle = '#77705f'; for (let y = 500; y < 610; y += 22) g.fillRect(x + 40, y, 200, 7); }); }, false);
  const tex = {
    stucco: art.stucco, spandrel: art.spandrel, coffers: art.coffers, panels: art.panels, terrazzo: art.terrazzo, galleryglass: art.glassFloor, glassfloor: art.glassFloor, skylight: art.skylight,
    rail: art.railing, doorway: art.doorway, books: art.books, magazines: art.magazines, posters: art.posters, medallions: art.medallions, screen: art.screens, grate: art.grating, dvds: art.dvds,
    marbledark: () => art.marble('#77716a', '#d8d2c626', 61), marblewarm: () => art.marble('#a4988a', '#f4ecdc30', 67), marblecream: () => art.marble('#d9cfba', '#8a7a6030', 71), wood: () => art.marble('#b08058', '#5a331c40', 73),
    concrete: () => art.marble('#9d968a', '#4a443a18', 79), earth: () => art.stones(['#6d5540', '#7c6249', '#5c4735', '#86705a'], '#57432f', 130, 83), rubble: () => art.stones(['#b5a48a', '#9c8a72', '#c6b698'], '#6e5e4a', 60, 89),
    road: () => art.stones(['#c9c2b2', '#aaa294', '#d8d1c0'], '#8b8373', 14, 97), pebble: () => art.stones(['#a8a396', '#8f8a7e', '#bdb6a6'], '#6b665c', 40, 101), bricks: art.brickwork, section: () => art.stones(['#8a6a4c', '#a2835f', '#6f5540', '#b39a76'], '#77593e', 90, 103),
    'sign-bebe': () => art.sign('bebè\n↓', { w: 256, h: 256, bg: '#c5202a', font: 76, round: 70 }), 'sign-video': () => art.sign('video\nprimo piano ↑', { w: 256, h: 180, bg: '#e9b21c', fg: '#1d1a16', font: 36, round: 80 }),
    'sign-libri': () => art.sign('libri\nmusica\nricerca ↓', { w: 256, h: 276, bg: '#e9b21c', fg: '#1d1a16', font: 46, round: 90 }), 'sign-name': () => art.sign('BIBLIOTECA SALABORSA', { w: 768, h: 128, bg: '#f1ede2', fg: '#8a1f24', font: 52 }),
    'sign-info': () => art.sign('info >', { w: 256, h: 140, bg: '#d8d2c2', fg: '#222', font: 66 }), 'sign-bar': () => art.sign('BAR', { w: 320, h: 128, bg: '#2a1a14', fg: '#f4e2bc', font: 74 }),
    'sign-menu': () => art.sign('caffè  1,20\nacqua  1,00\npanino  5,00\npiadina  5,50\nspritz  5,00', { w: 384, h: 288, bg: '#1f2420', fg: '#f2efe2', font: 40, weight: 500 }),
    'sign-ugo': () => art.sign('Uscita\nvia Ugo Bassi', { w: 512, h: 128, bg: '#f1ede2', fg: '#222', font: 46 }),
    'sign-eco': () => art.sign('Piazza coperta\nUmberto Eco', { w: 384, h: 256, bg: '#c9cbca', fg: '#222', font: 38, sub: 'umanista' }), 'sign-dig': () => art.sign('Scavi archeologici ↓', { w: 640, h: 128, bg: '#1d1c1c', fg: '#f3efe4', font: 48 }),
    'dig-panels': dig,
  };
  const cache = new Map();
  const get = key => {
    let m = cache.get(key); if (m) return m;
    const make = key.startsWith('room:') ? () => art.sign(key.slice(5), { w: 512, h: 138, bg: '#2f4a52', fg: '#f6f1e2', font: key.includes('\n') ? 40 : 54 }) : tex[key];
    const o = { map: make ? make() : null };
    if (key === 'rail' || key === 'medallions' || key === 'grate') Object.assign(o, { alphaTest: .4 }); else if (key.startsWith('sign-')) o.alphaTest = .5;
    if (key === 'glassfloor' || key === 'skylight') Object.assign(o, { transparent: true, depthWrite: false });
    m = litMaterial(uniforms, o); if (key !== 'skylight' && key !== 'screen') bakedRoom(m, 1.3, .42, 1.55); cache.set(key, m); return m;
  };
  get.all = () => [...cache.values()];
  return get;
}

export async function add(ctx) {
  const { scene, geo, camera, uniforms } = ctx;
  const H0 = geo.height?.(...front(P.DOOR_U, 1)) ?? 0, LEVEL = H0 + P.STEP;
  const fixed = (g, h) => { g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + h), 1)); return g; };

  // ================================================================ on the square: door, signs, Sacrario, plaques
  const out = new THREE.Group(); out.position.set(P.DOOR[0], 0, P.DOOR[1]); out.rotation.y = P.YAW; scene.add(out);
  const add3 = (geom, mat, u, y, w, parent = out) => { const m = new THREE.Mesh(fixed(geom, H0), mat); m.position.set(u - P.DOOR_U, y, w); m.receiveShadow = true; parent.add(m); return m; };
  const lam = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
  const painted = (map, o) => new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .06, ...o });
  const plane = (map, w, h, u, y, d, o) => add3(new THREE.PlaneGeometry(w, h), painted(map, o), u, y, d);
  const box = (mat, w, h, d, u, y, z, parent) => add3(new THREE.BoxGeometry(w, h, d), mat, u, y, z, parent);
  const iron = lam('#26221d'), bronze = lam('#3a3226'), marbleW = lam('#cfc9bb');
  // the sign over the door
  box(marbleW, 3.3, .78, .08, P.DOOR_U, P.STEP + 4.42, .1);
  plane(art.paint(1024, 240, (g, w) => { g.fillStyle = '#e8e3d6'; g.fillRect(0, 0, w, 240); g.fillStyle = '#2d2a25'; g.textAlign = 'center'; g.font = '600 82px Georgia,serif'; g.fillText('S A L A', w * .24, 112); g.fillText('B O R S A', w * .76, 112); g.fillStyle = '#8a1f24'; g.beginPath(); g.ellipse(w / 2, 84, 34, 46, 0, 0, 7); g.fill(); g.fillStyle = '#e8e3d6'; g.fillRect(w / 2 - 5, 50, 10, 68); g.fillRect(w / 2 - 22, 78, 44, 10); g.fillStyle = '#2d2a25'; g.font = '500 30px Georgia,serif'; g.fillText('PIAZZA COPERTA · BIBLIOTECA · MEDIATECA', w / 2, 176); g.fillText('SCAVI ARCHEOLOGICI', w / 2, 216); }, false), 3.2, .74, P.DOOR_U, P.STEP + 4.42, .145);
  plane(art.sign('3', { w: 96, h: 96, bg: '#f0ede4', fg: '#222', font: 66 }), .26, .26, P.DOOR_U + 1.75, P.STEP + 2.6, .03);
  // two glazed leaves; open they swing into the dark of the passage
  const glassDoor = lam('#8fa5a3', { transparent: true, opacity: .22, depthWrite: false }), frame = lam('#2b2620');
  const leaves = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 1, P.STEP, -.12); g.userData.own = true; out.add(g);
    const piece = (mat, w, h, d, x, y) => { const m = new THREE.Mesh(fixed(new THREE.BoxGeometry(w, h, d), H0), mat); m.position.set(-s * x, y, 0); g.add(m); };
    piece(glassDoor, .92, 2.6, .02, .5, 1.42); for (const x of [.04, .96]) piece(frame, .08, 2.75, .07, x, 1.4); for (const y of [.06, 1.1, 2.72]) piece(frame, .98, .1, .07, .5, y); piece(lam('#c9a14a'), .04, .4, .1, .86, 1.15); return g; });
  box(frame, 2, .1, .1, P.DOOR_U, P.STEP + 2.82, -.12); box(glassDoor, 1.95, .6, .03, P.DOOR_U, P.STEP + 3.15, -.14);
  plane(art.sign('BIBLIOTECA SALABORSA\nlun 14.30-20 · mar-ven 10-20\nsab 10-19 · dom chiuso', { w: 512, h: 256, bg: '#f4f1e8', fg: '#222', font: 34, weight: 500 }), .7, .35, P.DOOR_U + 1.95, P.STEP + 1.55, .03);
  for (const u of [P.DOOR_U - 2.3, P.DOOR_U + 2.5]) { add3(new THREE.CylinderGeometry(.26, .24, .95, 10), iron, u, P.STEP + .48, .45); geo.addPost(...front(u, .45), .28); }
  // the Sacrario: three panels of photographs between the grated windows, the bronze lettering above them
  for (const [a, b, seed] of [[4.7, 7.45, 111], [9.05, 13.9, 113], [15.55, 18.45, 117]]) {
    const w = b - a, u = (a + b) / 2; box(bronze, w + .14, 2.62, .1, u, 2.72, .05); plane(art.portraits(seed), w - .06, 2.42, u, 2.72, .106);
    for (const s of [-.4, .4]) box(marbleW, .16, .26, .22, u + s * w, 1.28, .11);
  }
  plane(art.inscription(), 13.9, .87, 11.55, 4.52, .03, { transparent: true, alphaTest: .3 });
  // wreaths with their ribbons, laid on stands below the panels
  const leaf = lam('#2f5230'), flower = [lam('#e9e4d8'), lam('#b3262c')], ribbons = [['#1f7a45', -.12], ['#f0ede4', 0], ['#bc2a30', .12]].map(([c, d]) => [lam(c), d]);
  for (const [u, y] of [[8.25, 1.02], [11.5, .95]]) {
    add3(new THREE.TorusGeometry(.42, .13, 6, 18), leaf, u, y, .42);
    for (let k = 0; k < 9; k++) add3(new THREE.SphereGeometry(.055, 5, 4), flower[k % 2], u + Math.cos(k * .7) * .42, y + Math.sin(k * .7) * .42, .55);
    ribbons.forEach(([c, d]) => { const m = box(c, .1, .75, .02, u + .12 + d, y - .3, .57); m.rotation.z = .5; });
    for (const s of [-.25, .25]) { const m = box(bronze, .03, y, .03, u + s, y / 2, .5); m.rotation.z = s * .5; }
    geo.addPost(...front(u, .45), .35);
  }
  // the plaques, left to right: the victims of the massacres, the one by the door, the gold medal, the victory bulletin
  const plaques = [[2.7, 2.85, 2.9, 1.45, 'ALLE VITTIME DELLE STRAGI FASCISTE\nITALICUS 1974 · 2 AGOSTO 1980 · RAPIDO 904 1984', 7], [20, 2.75, 1.65, 1.8, 'BOLOGNA\nAI SUOI CADUTI', 11], [27.9, 2.75, 3.7, 1.5, 'MEDAGLIA D’ORO AL VALOR MILITARE\nALLA CITTÀ DI BOLOGNA', 6], [37.3, 3.55, 5, 3.1, 'BOLLETTINO DELLA VITTORIA\n4 NOVEMBRE 1918', 16]];
  for (const [u, y, w, h, title, lines] of plaques) { box(marbleW, w + .1, h + .1, .08, u, y, .04); plane(art.plaque(title, lines, 768, Math.round(768 * h / w)), w, h, u, y, .086); }
  geo.addFloor?.(P.FA, P.FB, 12.5, 33.5, 0, 1.94, w => w < 1.1 ? P.STEP : w < 1.52 ? .3 : .15);
  merge(out);      // eighty little pieces (wreaths, flowers, ribbons) drawn as one per material
  // what hangs on the stone (plaques, photographs, lettering) breaks with the wall; the glazed leaves of the door move
  const hung = out.children.filter(m => m.isMesh && (!m.material.transparent || m.material.alphaTest > 0));
  const stonework = frontQueue(ctx); let fronted = false, lined = false;
  const frontWalls = () => footprintWalls(ctx.data.buildings, (P.FA[0] + P.FB[0]) / 2, (P.FA[1] + P.FB[1]) / 2, 30).filter(w => {
    const off = p => Math.abs((p[0] - P.FA[0]) * P.OUT[0] + (p[1] - P.FA[1]) * P.OUT[1]);
    return off(w.a) < 1 && off(w.b) < 1; });
  // the hall is a hand-made place: the city's generated rooms stay out of it
  const extent = P.ROOMS.reduce((e, q) => [Math.min(e[0], q.x0), Math.max(e[1], q.x1), Math.min(e[2], q.z0)], [-P.GX, P.GX, -P.GZ]);
  (ctx.handMade ||= []).push((x, z, y) => { const [a, b] = local(x, z); // and the ground floor of the way out to Via Ugo Bassi, with the bar beside it
    return y < P.TOP && a > extent[0] && a < extent[1] && b > extent[2] && b < P.DEPTH
      || y < 3.6 && a >= extent[1] && a < P.EXIT_X && b > P.EXIT_Z - 1.3 && b < UB.bar[3]; });

  // ================================================================ the way out on Via Ugo Bassi
  const drop = (geo.height?.(...north(P.EXIT_U, 1)) ?? 0) - LEVEL, H1 = LEVEL + drop;
  const out2 = new THREE.Group(); out2.position.set(P.EXIT[0], 0, P.EXIT[1]); out2.rotation.y = P.NYAW; scene.add(out2);
  const piece2 = (geom, mat, x, y, z, parent = out2) => { const m = new THREE.Mesh(fixed(geom, H1), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const leaves2 = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 1.3, 0, -.22); out2.add(g);
    piece2(new THREE.BoxGeometry(1.22, 3.1, .02), glassDoor, -s * .65, 1.62, 0, g);
    for (const x of [.04, 1.26]) piece2(new THREE.BoxGeometry(.08, 3.3, .07), frame, -s * x, 1.66, 0, g); for (const y of [.06, 1.15, 3.24]) piece2(new THREE.BoxGeometry(1.28, .1, .07), frame, -s * .65, y, 0, g); return g; });
  piece2(new THREE.PlaneGeometry(2.4, .5), painted(art.sign('BIBLIOTECA SALABORSA', { w: 768, h: 160, bg: '#f1ede2', fg: '#8a1f24', font: 56 })), 0, 4.2, .06);
  // the tablet of the Fontana Vecchia: only its heading can be read, as in the photographs of it
  piece2(new THREE.PlaneGeometry(2.2, 2.55), painted(art.plaque('PIVS IIII PONT MAX', 11, 448, 520)), P.FOUNTAIN_U - P.EXIT_U, 4.45, .47);

  // ================================================================ inside, built in slices while one comes near
  const hall = new THREE.Group(); hall.position.set(P.CENTRE[0], 0, P.CENTRE[1]); hall.rotation.y = P.YAW; hall.visible = false; scene.add(hall);
  let model = null, mats = null, lamps = [], ready = false, job = null, peek = false, layered = false, dim = 1, dimmed = 1;
  // Whole-hall bounds for the portal cull from the street (one box; see lib/occlusion.js)
  let peekPortal = null; const peekVis = { shown: true, hold: 0 };
  const cuts = new Set();
  const paint = k => { if (!hall.children.length) return; hall.traverse(o => { if (o.material) o.material.color.setScalar(k); }); };
  const layers = () => { hall.traverse(o => { o.layers.set(1); if (peek) o.layers.enable(0); }); layered = peek; };
  function* prepare() {
    mats = materials(uniforms);
    const B = new Bake(light), made = yield* build(B, drop);
    // drawn a step higher and lifted a step less: the same picture, with heights that agree with the walls of the square
    for (const key of [...B.parts.keys()]) { mats(key); yield; B.mesh(key, mats, H0, hall); const g = hall.children[hall.children.length - 1].geometry; g.translate(0, P.STEP, 0); g.computeBoundingSphere(); hall.children[hall.children.length - 1].userData.key = key; yield; }
    const shade = it => { const L = [0, 0, 0, 0, 0, 0]; light(it.x, it.y + 1, it.z, 0, 1, 0, L); return Math.max(.7, Math.min(1.12, L[0])); };
    const loose = yield* furniture(made.items, mats, LEVEL, shade); hall.add(loose);
    hall.updateMatrixWorld(true); hall.traverse(o => { if (o !== hall) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
    // heavy pieces stop a walker until something moves them
    const blockOf = it => { const k = KINDS[it.kind], turned = Math.abs(Math.sin(it.yaw || 0)) > .7, [hx, hz] = turned ? [k.half[1], k.half[0]] : k.half; return { x0: it.x - hx, x1: it.x + hx, z0: it.z - hz, z1: it.z + hz, y0: it.y, y1: it.y + k.h, off: false }; };
    const fixedBlocks = made.blockers.slice();
    for (const it of made.items) if (KINDS[it.kind].heavy) { it.block = blockOf(it); made.blockers.push(it.block); }
    model = made; yield;
    // every piece of furniture can be shoved, carried along and knocked over (lib/indoor.js); walls and columns stop them
    if (indoor.carveProps) {
      const specs = made.items.map(it => ({ instances: it.instances, mass: KINDS[it.kind].mass, mat: /armchair|sofa/.test(it.kind) ? 'cloth' : /stanchion|trolley|station/.test(it.kind) ? 'metal' : 'wood', walls: false, floor: it.kind === 'armchair' && it.y === .24 ? 0 : it.y,
        onMove: () => { it.gone = true; if (it.block) it.block.off = true; }, onReset: () => { it.gone = false; if (it.block) it.block.off = false; } }));
      for (const q of fixedBlocks) specs.push({ solid: true, level: LEVEL, at: [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2], y: [q.y0, Math.min(q.y1, q.y0 + 6)], half: [(q.x1 - q.x0) / 2, (q.z1 - q.z0) / 2] });
      for (const q of made.posts) specs.push({ solid: true, level: LEVEL, at: [q.x, q.z], y: [q.y0, q.y1], half: [q.r * .8, q.r * .8] });
      for (let i = 0; i < specs.length; i += 60) { indoor.carveProps(ctx, loose, specs.slice(i, i + 60)); yield; }
    }
    layers();
    for (const m of mats.all()) { if (m.map) ctx.renderer.initTexture?.(m.map); yield; }
    // shaders are compiled before the first look, not at it
    hall.visible = true; const done = ctx.renderer.compileAsync?.(hall, camera, scene); hall.visible = false;
    let ok = !done; done?.then(() => ok = true, () => ok = true); while (!ok && !hurry) yield 'wait';
    // lamps for the people, who are lit like the rest of the city
    lamps = ctx.lights ? [[0, 6, -10], [0, 6, 0], [0, 6, 10], [-10.8, 8.5, 0], [10.8, 8.5, 0], [0, 13, 0], [0, 4, -17], [25.5, 3, -22.5], [26, 3, P.EXIT_Z]].map(([x, y, z]) => { const [a, b] = world(x, z), l = ctx.lights.add({ x: a, y, z: b, color: '#ffd9a6', intensity: 1.2, radius: 14, night: true }); l.on = false; return l; }) : [];
    // and two pools of light on the pavement in front of the doors
    doorLamps = ctx.lights ? [front(P.DOOR_U, 1.4), north(P.EXIT_U, 1.4)].map(([a, b]) => ctx.lights.add({ x: a, y: 3.1, z: b, color: '#ffcf8a', intensity: 1.6, radius: 9, night: true })) : [];
    // real holes in the walls of the map: the doorway, and whatever of the city stands inside the volume of the hall
    const cut = (at, yaw, base, holes, w0, w1, far) => { const r = addRoom({ x: at[0], z: at[1], yaw, base, out: 1, W: 2.8, D: 5, far, w0, w1, holes, reach: 30, set(o) { o ? cuts.add(r) : cuts.delete(r); } }); rooms.push(r); };
    cut(P.DOOR, P.YAW, LEVEL, [[-.99, .99, -.1, 3.5]], -.8, .62, 45);
    cut(P.DOOR, P.YAW, LEVEL, [[-13, 13, -.1, 12]], -26, -.66, 45);
    cut(P.EXIT, P.NYAW, H1, [[-1.29, 1.29, -.1, 3.45]], -.75, .55, 45);
    cut(P.EXIT, P.NYAW, H1, [[-7, 12, -1, 9]], -14, -.56, 45);
    // what one sees from indoors: the doors and the windows of the front rooms
    for (const q of [{ x: 0, y: 1.75, z: P.DEPTH - .03, w: 1.96, h: 3.5 }, { x: P.EXIT_X - .03, y: drop + 1.7, z: P.EXIT_Z, w: 1.96, h: 3.4, side: true }, ...made.windows]) opening(q);
    // Local extents of the whole hall (rooms all round the square, front wall, exit passage, excavation), one metre slack,
    // cut into a small grid: four world boxes hug the rotated palace far more tightly than one huge box (lib/occlusion.js)
    peekPortal = [];
    const PA = -20.4 - 1, PB = Math.max(19.6, P.EXIT_X) + 1, PC = Math.min(-27.6, P.EXIT_Z) - 1, PD = P.DEPTH + 1, PY0 = LEVEL + P.DIG - 1, PY1 = LEVEL + P.TOP + 1;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++)
      peekPortal.push(portalBoxAt(world, PA + (PB - PA) * i / 2, PA + (PB - PA) * (i + 1) / 2, PY0, PY1, PC + (PD - PC) * j / 2, PC + (PD - PC) * (j + 1) / 2, 1));
    ready = true; fill();
  }
  let doorLamps = [];
  let watched = false, stale = 0;
  // Seen from indoors the street is drawn first, whole, and the hall over it: where the hall has an opening, one sees the
  // real square. A plane in each opening, drawn only in depth, keeps what is outside from being drawn a second time over it.
  const rooms = [], openings = [], portals = new THREE.Group(); portals.position.copy(hall.position); portals.rotation.y = P.YAW; scene.add(portals);
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), frustum = new THREE.Frustum(), view4 = new THREE.Matrix4();
  function opening(q) {
    const m = new THREE.Mesh(fixed(new THREE.PlaneGeometry(q.w, q.h), LEVEL), depthOnly); m.position.set(q.x, q.y, q.z); if (q.side) m.rotation.y = Math.PI / 2; m.renderOrder = -30; m.layers.set(1); portals.add(m);
    const box = new THREE.Box3(), r = q.w / 2 + .1; for (const [du, dy] of [[-r, -q.h / 2], [r, q.h / 2]]) { const [a, b] = world(q.side ? q.x : q.x + du, q.side ? q.z + du : q.z); box.expandByPoint(new THREE.Vector3(a, LEVEL + q.y + dy, b)); }
    openings.push({ box, side: !!q.side });
  }
  // A window frame holds on to the wall around it: with the wall gone on two sides it goes too, and comes back mended.
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), into = new THREE.Vector3(), framed = new Map();
  ray.layers.enableAll(); ray.far = 1;
  // Rays against the whole hall cost milliseconds each: a generator, one ray a step (run by `check` below).
  function* frames() {
    const wood = hall.children.find(m => m.userData.key === 'wood'); if (!wood?.geometry.index) return;
    const g = wood.geometry, P0 = g.attributes.position, I = g.index; hall.updateMatrixWorld(true);
    const walls = hall.children.filter(m => m !== wood && m.userData.key);
    for (const w of model.windows) {
      const y = w.y + P.STEP, x1 = w.w / 2 + .25, y1 = w.h / 2 + .25;
      let holes = 0;
      for (const [dx, dy] of [[-x1, 0], [x1, 0], [0, -y1], [0, y1]]) {
        yield;
        hall.localToWorld(from.set(w.x + dx, y + dy, w.z - .5)); hall.localToWorld(into.set(w.x + dx, y + dy, w.z + .5)).sub(from).normalize();
        ray.set(from, into); if (!ray.intersectObjects(walls, true).length) holes++;
      }
      const gone = framed.get(w);
      if (holes >= 2 && !gone) {
        const own = [];
        for (let t = 0; t + 2 < I.count; t += 3) {
          const v = [I.array[t], I.array[t + 1], I.array[t + 2]];
          if (!v.every(k => Math.abs(P0.getX(k) - w.x) < .75 && Math.abs(P0.getY(k) - y) < w.h / 2 + .12 && P0.getZ(k) > w.z - .15 && P0.getZ(k) < w.z + .02)) continue;
          own.push([t, v]); I.array[t + 1] = I.array[t + 2] = I.array[t];
        }
        framed.set(w, own); I.needsUpdate = true;
      } else if (holes < 2 && gone) {
        for (const [t, v] of gone) I.array.set(v, t);
        framed.delete(w); I.needsUpdate = true;
      }
    }
  }
  // only damage around the hall can reach its windows (a surface with no known place counts as near). A floor slab has
  // no ends, only its ground: without looking at it, every floor broken anywhere in the city cast the rays anew.
  const near2 = (x, z) => Math.hypot(x - P.CENTRE[0], z - P.CENTRE[1]) < 60;
  const nearHall = ev => !ev?.ids || ev.ids.some(id => { const S = ctx.damageStore.get?.(id); if (!S) return true;
    if (S.a && S.b) return near2(S.a[0], S.a[1]) || near2(S.b[0], S.b[1]) || near2((S.a[0] + S.b[0]) / 2, (S.a[1] + S.b[1]) / 2);
    const q = S._bbox; return !q || near2(Math.max(q[0], Math.min(P.CENTRE[0], q[2])), Math.max(q[1], Math.min(P.CENTRE[1], q[3]))); });
  // and the rays say something new only if the hall's walls were cut or mended since the last time
  let seen = '';
  const walls = () => hall.children.filter(m => m.userData.key && m.userData.key !== 'wood').map(m => `${m.geometry.id}.${m.geometry.index?.version}`).join();
  let checking = null;
  function check(budget) { const t = performance.now(); do { if (checking.next().done) { checking = null; return; } } while (performance.now() - t < budget); }
  // is any opening in front of the eyes? (the way out on via Ugo Bassi cannot be seen from the hall, nor anything from the excavation)
  function looksOut() {
    if (y < -1) return false;
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(view4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return openings.some(o => (!o.side || x > P.GX) && frustum.intersectsBox(o.box));
  }
  // the hall has its own soft light under the glass roof, seen from inside or through the door; the city around it does not
  const hallLight = addLightRoom(world, -20.5, 20.5, -27.7, 27.7, P.DIG - .4, P.TOP + .6, 'glazed', { well: [P.HX, P.HZ, P.EAVE] });
  hallLight.when = () => shown || peek;
  const renderer = ctx.renderer, draw = renderer.render.bind(renderer);
  let through = false;
  renderer.render = (s, c) => {
    if (s !== scene || c !== camera || !shown) return draw(s, c);
    through = broken() || looksOut(); const sky = scene.children.filter(o => o.renderOrder === -20);
    // with nothing to look through, the hall alone (and the sky above its skylight)
    for (const o of sky) through ? o.layers.disable(1) : o.layers.enable(1);
    if (!through) return draw(s, c);
    const auto = renderer.autoClear, back = scene.background;
    // (what hangs on the front of the palace is not drawn: from behind it would only be dark shapes across the windows)
    const front0 = out.visible; out.visible = false; camera.layers.set(0); roomInPass(hallLight, false); draw(s, c); roomInPass(hallLight, true); out.visible = front0;
    renderer.autoClear = false; renderer.clearDepth(); scene.background = null; camera.layers.set(1); draw(s, c);
    renderer.autoClear = auto; scene.background = back;
  };
  const broken = () => rooms.some(r => r.broken);
  let hurry = false;
  function work(budget) { if (ready) return; job ||= prepare(); const t = performance.now(); do { const n = job.next(); if (n.done || n.value === 'wait') return; } while (performance.now() - t < budget); }
  // all of it at once (the places menu and the tests: walking up to a door never needs this)
  const make = () => { hurry = true; work(1e9); };

  // ================================================================ walking inside
  const css = document.createElement('style'); css.textContent = `#sb-act { position: fixed; left: 50%; bottom: calc(150px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 3; background: var(--paper, #f6ecda); color: var(--ink, #2b1d16); border: 0; border-radius: 9px; padding: 9px 16px; font: 600 15px/1.2 inherit; box-shadow: 0 2px 14px #0006; white-space: nowrap; cursor: pointer; }
#sb-act[hidden] { display: none; } body.in-salaborsa #act, body.map-open #sb-act, body.map-open #sb-bar { display: none !important; }
#sb-bar { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 6; width: min(330px, calc(calc(100vw / var(--ui, 1)) - 32px)); background: var(--paper, #f6ecda); color: var(--ink, #2b1d16); border-radius: 12px; padding: 14px 16px; box-shadow: 0 8px 40px #0008; }
#sb-bar[hidden] { display: none; } #sb-bar h2 { margin: 0 0 8px; font-size: 18px; } #sb-bar div { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 3px 0; } #sb-bar button { border: 0; border-radius: 7px; padding: 7px 12px; font: inherit; font-weight: 700; background: #a8432a; color: #fff8ee; cursor: pointer; } #sb-bar p { margin: 8px 0 0; font-size: 13px; min-height: 1.2em; }`; document.head.append(css);
  const button = document.createElement('button'); button.id = 'sb-act'; button.type = 'button'; button.hidden = true; document.body.append(button);
  const panel = document.createElement('section'); panel.id = 'sb-bar'; panel.hidden = true; document.body.append(panel); panel.addEventListener('pointerdown', e => e.stopPropagation());
  const setLabel = text => { if (button.dataset.t === text) return; button.dataset.t = text; button.textContent = text ? (ctx.touch ? text : `E · ${text}`) : ''; button.hidden = !text; };
  let x = 0, z = 0, y = 0, inside = false, shown = false, bob = 0, served = 0;

  function floorAt(a, b, h) {                    // the floor within a step of height h at this spot, or null
    let best = null; for (const s of model.surfaces) { if (a < s.x0 || a > s.x1 || b < s.z0 || b > s.z1) continue; const v = s.h(a, b); if (Math.abs(v - h) < .45 && (best === null || v > best)) best = v; } return best;
  }
  function canStand(a, b, h) {
    const f = floorAt(a, b, h); if (f === null) return null;
    for (const q of model.blockers) if (!q.off && a > q.x0 - R && a < q.x1 + R && b > q.z0 - R && b < q.z1 + R && q.y0 < f + 1.5 && q.y1 > f + .25) return null;
    for (const q of model.posts) if (q.y0 < f + 1.5 && q.y1 > f + .25 && (a - q.x) ** 2 + (b - q.z) ** 2 < (q.r + R) ** 2) return null;
    return f;
  }
  // Is the wall broken through at body height at this point of its line? (the store's holes are what one sees; the city's
  // own walls keep a ragged sill and the line of the palace behind, so they cannot say)
  const BREACH_IN = P.GZ + 2.8, BREACH_OUT = P.GZ + 3, BAR_OUT = 29;
  function openAt([px, pz]) {
    const store = ctx.damageStore;
    for (const S of store?.near?.(px, pz, .4) ?? []) {
      if (!S.a) continue;
      const q = (px - S._ox) * S._tx + (pz - S._oz) * S._tz;
      for (const o of store.openings(S.id)) if (o.through && inside2(q, 1.1, o.polygon) && inside2(q, 1.6, o.polygon)) return true;
    }
    return false;
  }
  const along = (o, du, [px, pz]) => (px - o[0]) * du[0] + (pz - o[1]) * du[1];
  // the two walls one can break into the building through: the front on the square, and Via Ugo Bassi beside the bar
  const SIDES = [
    { o: P.FA, du: P.DU, out: P.OUT, at: front, inside: (a, b) => Math.abs(a) < P.GX - .3 && b > 0 },
    { o: P.NE, du: P.NDU, out: P.NOUT, at: north, inside: (a, b) => a > P.GX && b < -P.HZ },
  ];
  const atBar = () => Math.abs(y) < .3 && x > 25.4 && x < 26.9 && z > -25.6 && z < -19.4;
  function money() { const m = ctx.tobacco?.state?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; }
  function order(msg = '') {
    panel.innerHTML = `<h2>Bar di Salaborsa</h2><p>portafoglio: <b>${money()}</b></p>${BAR.map(([n, p], i) => `<div><span>${n} · €${p.toFixed(2).replace('.', ',')}</span><button type="button" data-o="${i}">Ordina</button></div>`).join('')}<p>${msg}</p><div><span></span><button type="button" data-x>Chiudi (Esc)</button></div>`;
    panel.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const [n, p, id] = BAR[+b.dataset.o]; served = 4; const F = ctx.food;
      if (!F) return order(`Ecco: ${n}.`); const had = ctx.tobacco?.state?.money; const said = F.buy(id, p); if (Number.isFinite(had) && ctx.tobacco.state.money === had) return order(said); F.hold(id); panel.hidden = true; ctx.tobacco?.say?.(`${n}: buona pausa. Premi B per ${F.FOOD[id].drink ? 'bere' : 'mangiare'}.`); });
    panel.querySelector('[data-x]').onclick = () => panel.hidden = true; panel.hidden = false; document.exitPointerLock?.();
  }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) { e.stopImmediatePropagation(); panel.hidden = true; } }, true);
  function act() {
    if (!panel.hidden) { panel.hidden = true; return; }
    if (atBar()) order();
  }
  // ---- seats for the walker (lib/sit.js): every chair and armchair of the building, and the stools at the bar
  const seatsOf = new Map(), sit = sitting(ctx);   // (not S: that is the sine of the hall's turn, used to walk)
  const READ = sit.venue({ name: 'Biblioteca Salaborsa', paper: true }), CAFE = sit.venue({ name: 'Bar di Salaborsa', paper: true, menu: BAR }), COUNTER = { ...CAFE, service: 'banco' };
  function seatFor(s, venue, h, table, gone) {
    let q = seatsOf.get(s); if (q) return q;
    const [wx, wz] = world(s.x, s.z); q = { x: wx, z: wz, h, yaw: P.YAW + s.yaw, floor: LEVEL + s.y, venue, gone };
    if (table) { const [tx, tz] = world(s.x - Math.sin(s.yaw) * table[0], s.z - Math.cos(s.yaw) * table[0]); q.table = { x: tx, z: tz, top: table[1] }; }
    seatsOf.set(s, q); return q;
  }
  const stools = [-24.4, -22.6, -20.8].map(z => ({ x: 26.35, z, y: 0, yaw: -Math.PI / 2 }));
  sit.add((px, pz, feet, push) => {
    if (!inside || !model) return;
    for (const s of model.seats) if (Math.abs(s.y - y) < .5 && Math.abs(s.x - x) < 3 && Math.abs(s.z - z) < 3 && s.kind !== 'staffseat')
      push(seatFor(s, s.kind === 'cafe' ? CAFE : READ, .47, s.kind === 'cafe' ? [.68, .76] : s.kind === 'read' ? [.66, .76] : null, () => !!s.item.gone));
    if (Math.abs(y) < .3 && x > 24) for (const s of stools) push(seatFor(s, COUNTER, .76, [.55, 1.1]));
  });
  button.addEventListener('click', e => { e.stopPropagation(); if (inside) act(); });
  const driver = {
    kind: 'walk', leave: () => leave(), key: code => { if (code === 'KeyE') act(); },
    update(dt, input) {
      const Q = ctx.player;
      {
        const c = Math.cos(input.yaw), s = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y)), v = (input.speed ?? (input.run ? 9.5 : 5.2)) * dt / l;
        const mx = (input.x * c - input.y * s) * v, mz = (-input.y * c - input.x * s) * v, dx = mx * C - mz * S, dz = mx * S + mz * C;
        const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .1));
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = k === 2 ? 0 : dx / n, b = k === 1 ? 0 : dz / n; if (!a && !b) continue; const f = canStand(x + a, z + b, y); if (f !== null) { x += a; z += b; y = f; bob += Math.hypot(a, b) * 2.1; break; } }
        const through = dz > 0 && z > BREACH_OUT && x < P.GX ? SIDES[0] : dx > 0 && x > BAR_OUT ? SIDES[1] : null;
        if (through && Math.abs(y) < .5) {
          const u = along(through.o, through.du, world(x, z));
          if (openAt(through.at(u, 0))) { const [ox, oz] = through.at(u, .6); [x, z] = local(ox, oz); Q.x = ox; Q.z = oz; return leave(); }
        }
      }
      const [wx, wz] = world(x, z); Q.speed = Math.hypot(wx - Q.x, wz - Q.z) / (dt || 1); Q.x = wx; Q.z = wz; Q.yaw = input.yaw; Q.floor = P.STEP + y; Q.lift = 0;
      const eye = y + EYE + Math.sin(bob) * .022;
      camera.position.set(wx, LEVEL + eye - (geo.height?.(wx, wz) ?? 0), wz); camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      if (!panel.hidden && !atBar()) panel.hidden = true;
      // through either door and you are in the street again, on the very same spot
      if (((z > P.DEPTH + .85 && y > -.6 && y < 1) || (x > P.EXIT_X + .85 && Math.abs(z - P.EXIT_Z) < 1.6))) return leave();
      // looking at a free stool E sits down (lib/sit.js takes the key first), so the counter offers itself only otherwise
      setLabel(!panel.hidden ? '' : atBar() && !ctx.sit?.gaze()?.free ? 'Ordina al bar' : '');
    },
  };
  function arrive(a, b, h) {
    make(); if (!ready) return; inside = true; x = a; z = b; y = h; ctx.driver = driver;
    const [wx, wz] = world(x, z); ctx.player.x = wx; ctx.player.z = wz; document.body.classList.add('in-salaborsa'); setLabel(''); show(indoorsNow()); fill();
  }
  // straight to the middle of the entrance (tests and the places menu)
  function enter() { if (inside || ctx.driver || ctx.mode !== 'walk') return; make(); if (!ready) return; arrive(0, P.GZ + 2.4, 0); ctx.look?.(P.YAW, .06); }
  function leave() {
    if (!inside) return; inside = false; panel.hidden = true; if (ctx.driver === driver) ctx.driver = null; document.body.classList.remove('in-salaborsa'); setLabel(''); show(false);
    const [wx, wz] = world(x, z); ctx.placePlayer?.(wx, wz, ctx.player.yaw);
  }
  // The walker is taken over on the steps, still in front of the door: the hall alone is drawn only once the eyes are past
  // the wall, on the way in as on the way out; until then it is the street, with the hall seen through the doorway.
  const indoorsNow = () => z < P.DEPTH - .05 && !(x > P.EXIT_X - .05 && Math.abs(z - P.EXIT_Z) < 1.6);
  function show(on) {
    if (on === shown) return; shown = on; camera.layers.set(on ? 1 : 0); through = false; ctx.indoor = on; for (const l of lamps) l.on = on; ctx.shadowsDirty = true;
  }

  // ================================================================ people
  const taken = new Set(), people = new Map();                // spot -> handle
  const pseudo = i => ((i * 16807 + 71) % 101) / 101;
  const PATHS = [                                             // [level, points]: round trips
    [0, [[-7.6, 14], [-7.6, -13], [-2.5, -14], [-2.5, -9.6]]], [0, [[9.6, -14], [9.6, 5.5], [8.9, 6.5], [9.6, -2]]], [0, [[2.5, 14], [2.5, -9.4], [7.5, -9.6], [7.5, 14]]], [0, [[0, 19], [-8, 17], [8, 17]]],
    [P.Y1, [[9.4, -13], [9.4, 14], [9.4, 0]]], [P.Y1, [[-9.3, -13], [-9.3, 14]]], [P.Y2, [[9.2, 15], [9.2, -15]]],
  ];
  let spots = null;
  const barista = { x: 28.25, z: -22.8, y: 0, yaw: Math.PI / 2, staff: true, order: -2 };
  function plan() {
    spots = [];
    model.seats.forEach((s, i) => { const k = pseudo(i * 7 + 3); if (s.kind === 'staffseat' || k < (s.kind === 'hall' ? .1 : s.kind === 'cafe' ? .5 : .2)) spots.push({ x: s.x, z: s.z, y: s.y, yaw: s.yaw, sit: true, seat: s, order: s.kind === 'staffseat' ? -1 : pseudo(i) }); });
    for (const [x0, z0, yaw] of [[-4.5, -19, Math.PI], [4.5, -19, Math.PI]]) spots.push({ x: x0, z: z0, y: 0, yaw, staff: true, order: -1 });
    spots.push(barista);      // behind the counter, never in it
    for (const [a, b, yaw] of [[-4.5, -17, 0], [-11.4, -3, Math.PI / 2], [26.1, -20.6, -Math.PI / 2], [11.4, -7.5, -Math.PI / 2]]) spots.push({ x: a, z: b, y: 0, yaw, order: .3 });
    PATHS.forEach(([level, pts], i) => spots.push({ path: pts, i: 1, x: pts[0][0], z: pts[0][1], y: level, yaw: 0, order: -.5 + i * .02 }));
    spots.sort((a, b) => a.order - b.order);
  }
  const crowd = h => !P.OPEN(h) ? 0 : h < 11 ? 22 : h < 13 ? 38 : h < 18 ? 56 : 30;
  const put = (s, h) => { const [wx, wz] = world(s.x, s.z); h.set(wx, wz, P.YAW + s.yaw, LEVEL + s.y - (geo.height?.(wx, wz) ?? 0) + (s.sit ? .03 : 0)); };
  function fill() {
    if (!ctx.people?.spawn) return; if (!spots) plan();
    const want = inside || peek ? Math.round(crowd(ctx.time ?? 12) * ((ctx.quality ?? 2) < 2 ? .5 : 1)) : 0;
    let n = 0, made = 0;
    for (const s of spots) {
      const has = people.get(s), need = n < want && !(s.seat?.item.gone && !has) && !(ctx.sit?.current && ctx.sit.mine(...world(s.x, s.z)) && Math.abs(y - s.y) < 1);
      if (need) n++;
      if (has && (!need || !has.alive)) { if (has.alive) has.remove(); people.delete(s); if (s.seat) taken.delete(s.seat); }
      else if (!has && need && made < 60) { const [wx, wz] = world(s.x, s.z); const h = ctx.people.spawn({ x: wx, z: wz, yaw: P.YAW + s.yaw, seed: .2 + pseudo(Math.round(s.x * 13 + s.z * 7 + 900)) * 9 }); if (!h) break; made++; put(s, h); h.setPose(s.sit ? 'sit' : s.path ? 'walk' : s.staff ? 'stand' : 'crossed'); people.set(s, h); if (s.seat) taken.add(s.seat); }
    }
  }
  function empty() { for (const h of people.values()) if (h.alive) h.remove(); people.clear(); taken.clear(); }
  function animate(dt) {
    // the barista turns to the machine and back when somebody has ordered
    if (served > 0) { served -= dt; const to = served > 1.3 ? -21.8 : -22.8, d = to - barista.z; barista.z += Math.sign(d) * Math.min(Math.abs(d), .8 * dt); barista.yaw = served > 1.3 && Math.abs(d) < .05 ? -Math.PI / 2 : Math.PI / 2; const h = people.get(barista); if (h?.alive && !h.person.home && h.person.state === 'script') put(barista, h); }
    for (const [s, h] of people) {
      if (!h.alive || h.person.home || h.person.state !== 'script') continue;
      if (s.path) { const [a, b] = s.path[s.i], dx = a - s.x, dz = b - s.z, d = Math.hypot(dx, dz), step = .85 * dt;
        if (d <= step) s.i = (s.i + 1) % s.path.length; else { s.x += dx / d * step; s.z += dz / d * step; s.yaw = Math.atan2(-dx, -dz); }
        h.person.sp = .85; }
      put(s, h);
    }
  }
  // by day somebody is usually standing in front of the Sacrario, facing it
  const visitors = [[6.4, 2.6], [12.4, 3.1], [13.3, 2.9]].map(([u, w]) => ({ u, w })), outside = new Map();
  function mourners(near) {
    for (const v of visitors) { const want = near && (ctx.time ?? 12) > 8 && (ctx.time ?? 12) < 20, h = outside.get(v);
      if (h && (!want || !h.alive)) { if (h.alive) h.remove(); outside.delete(v); }
      else if (!h && want && ctx.people?.spawn) { const [wx, wz] = front(v.u, v.w), n = ctx.people.spawn({ x: wx, z: wz, yaw: P.YAW, seed: v.u }); if (n) { n.setPose('pockets'); outside.set(v, n); } } }
  }

  const action = { label: '', dist: 0, run: () => {} };
  const rel = (o, du, out) => { const dx = ctx.player.x - o[0], dz = ctx.player.z - o[1]; return [dx * du[0] + dz * du[1], dx * out[0] + dz * out[1]]; };
  const DOORS = [{ at: P.DOOR, du: P.DU, out: P.OUT, half: .95 }, { at: P.EXIT, du: P.NDU, out: P.NOUT, half: 1.25 }];
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk' || P.OPEN(ctx.time ?? 12)) return null;
    for (const d of DOORS) { const [u, w] = rel(d.at, d.du, d.out); if (Math.abs(u) < 2.2 && w > -.5 && w < 2.8) { action.label = 'Salaborsa è chiusa (apre alle 10, chiude alle 20)'; action.dist = Math.hypot(u, w); return action; } }
    return null;
  });
  const view = front(P.DOOR_U, 13);
  ctx.salaborsa = { poi: { name: 'Biblioteca Salaborsa', x: view[0], z: view[1], yaw: P.YAW, sub: 'Piazza del Nettuno 3 · uscita in via Ugo Bassi' }, world, local, front, north, enter, leave, people, work: make,
    get state() { return { inside, x, z, y, seated: !!ctx.sit?.current, built: !!model, ready, peek }; }, set: (a, b, c) => { x = a; z = b; y = c; }, canStand: (a, b, c) => model && canStand(a, b, c), get model() { return model; }, group: hall };

  { const [bx, bz] = north(P.EXIT_U, 8); ctx.salaborsa.bar = { name: 'Bar di Salaborsa', x: bx, z: bz, yaw: Math.atan2(P.NOUT[0], P.NOUT[1]), sub: 'dentro Salaborsa, porta di via Ugo Bassi' }; }
  let tick = 0, open = null, was = [null, null, null, null];
  return dt => {
    const walking = ctx.mode === 'walk', cx = camera.position.x, cz = camera.position.z;
    const d = Math.hypot(cx - P.DOOR[0], cz - P.DOOR[1]), d2 = Math.hypot(cx - P.EXIT[0], cz - P.EXIT[1]);
    // the walls of the city that the front stands on, so that one shot cuts stone, boards and the hall's wall behind
    if (!fronted && d < 150) { fronted = true; stonework.add(hung, frontWalls()); }
    if (fronted && ready && !lined) { lined = true; stonework.add(hall.children.filter(m => m.isMesh && m.material && !m.material.transparent), frontWalls(), { band: 1 }); }
    stonework.step();
    // looked at again only after the walls have changed, once the cuts are done
    if (ready && !watched && ctx.damageStore?.onChange) { watched = true; ctx.damageStore.onChange(ev => { if (nearHall(ev)) stale = 1; }); ctx.damageStore.onRestore?.(ids => { if (nearHall({ ids })) stale = 1; }); stale = 1; }
    if (stale && !stonework.busy && (stale += dt) > 1.6) { stale = 0; const now = walls(); if (now !== seen) { seen = now; checking = frames(); } }
      if (checking) check(3);
    if (!ready && Math.min(d, d2) < 170) work(d < 12 || d2 < 12 ? 7 : 2.5);
    if (inside && ctx.driver !== driver && ctx.driver?.kind !== 'seat') { inside = false; panel.hidden = true; document.body.classList.remove('in-salaborsa'); setLabel(''); }
    show(inside && walking && indoorsNow());
    const isOpen = P.OPEN(ctx.time ?? 12);
    // From the square the hall is only seen while its own bounds are in view; looking away from the palace it is not
    // drawn (the wall cuts stay where they are, off screen). Seen from indoors it is always on (lib/occlusion.js).
    peek = ready && !shown && cuts.size > 0 && !!peekPortal && portalVisible(ctx, peekVis, peekPortal, false, dt, .3);
    if (!(ready && !shown && cuts.size > 0)) { peekVis.shown = false; peekVis.hold = 0; }
    if (ready) {
      if (peek !== layered) layers();
      hall.visible = shown || peek;
      // the painted walls are self-lit: held a little under paper white
      const k = isOpen ? .94 : .46; if (k !== dimmed) { dimmed = k; paint(k); }
    }
    if (shown) {                               // the sky, the lights, the people and what is in one's hands stay visible indoors
      for (const o of scene.children) if (o.isLight) o.layers.enable(1);
      for (const g of [...leaves, ...leaves2]) g.traverse(o => o.layers.enable(1));
      ctx.people?.view.group.traverse(o => o.layers.enable(1));
      camera.traverse(o => o.layers.enable(1));
    }
    if (shown || peek) animate(dt);
    if (isOpen !== open) { open = isOpen; leaves[0].rotation.y = open ? 1.35 : 0; leaves[1].rotation.y = open ? -1.35 : 0; leaves2[0].rotation.y = open ? 1.45 : 0; leaves2[1].rotation.y = open ? -1.45 : 0; for (const l of doorLamps) l.on = open; }
    // walking through an open door takes you in, on the very spot and still looking the same way
    if (ready && !inside && walking && !ctx.driver && isOpen) DOORS.forEach((door, i) => {
      const [u, w] = rel(door.at, door.du, door.out), before = was[i]; was[i] = w;
      if (ctx.driver || before === null || Math.abs(u) >= door.half || w >= .75 || w < -.3 || !(w < before - .002 || (w < .5 && ctx.player.speed > .3))) return;
      const [a, b] = local(ctx.player.x, ctx.player.z), h = i ? drop : 0, f = floorAt(a, b, h); arrive(a, b, f ?? h);
    });
    // through a breach the hall is the same place as through the doors: its floors, its walls, its furniture
    SIDES.forEach((side, k) => {
      if (!ready || !walking || inside || ctx.driver) { was[2 + k] = null; return; }
      const [u, w] = rel(side.o, side.du, side.out), before = was[2 + k]; was[2 + k] = w;
      if (before === null || w >= .5 || w < -2 || w >= before - .002 || !openAt(side.at(u, 0))) return;
      // the first free spot of floor behind the hole
      for (const deep of [1.2, 1.8, 2.4]) {
        const [a, b] = local(...side.at(u, -deep)), f = side.inside(a, b) ? canStand(a, b, 0) : null;
        if (f !== null) return arrive(a, b, f);
      }
    });
    out.visible = d < 320; out2.visible = d2 < 320;
    // the walls of the map stay open wherever one stands indoors, and rain and snow keep falling where they can be seen
    // from indoors the back of the front wall is never a thing to see: all of it opens, so that the windows look out.
    // Only well inside the passage: the cuts follow a few times a second, and nothing of the facade may blink at the door.
    const deep = shown && (z < P.GZ + 2 || broken());
    if (rooms.length) rooms[0].holes[0].splice(0, 4, ...(deep ? [-13.3, 13.3, -.1, 16.5] : [-.99, .99, -.1, 3.5]));
    if (rooms.length) rooms[0].w1 = deep ? 2.2 : .62;      // corbels and battlements stand out further than the wall
    if (rooms.length) rooms[1].holes[0][3] = deep ? 30 : 12;      // and what of the palace crosses the upper floors
    for (const r of rooms) { r.W = deep ? 90 : 2.8; r.D = deep ? 60 : 5; r.far = deep ? 90 : 45; }
    if (shown) ctx.indoor = !through;
    if ((tick += dt) > .5) { tick = 0; if (inside || peek) fill(); else if (people.size) empty(); mourners(!inside && walking && d < 70); }
  };
}
