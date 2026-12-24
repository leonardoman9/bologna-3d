// Biblioteca Salaborsa, Piazza del Nettuno 3: the door on the square with the Sacrario of the partisans and the plaques beside
// it, and the library behind. Indoors the player walks on the hall's own floors (ctx.driver) and only the hall, the sky and
// the people are drawn: the city stays on the camera's layer 0, the inside lives on layer 1. Built at the first visit.
import { salaborsaProps } from '../lib/indoor-places.js';
import * as THREE from 'three';
import * as P from '../lib/salaborsa-plan.js';
import * as art from '../lib/salaborsa-art.js';
import { Bake, litMaterial } from '../lib/salaborsa-kit.js';
import { build, light } from '../lib/salaborsa-model.js';

const C = Math.cos(P.YAW), S = Math.sin(P.YAW);
const world = (x, z) => [P.CENTRE[0] + x * C + z * S, P.CENTRE[1] - x * S + z * C];
const local = (x, z) => { const dx = x - P.CENTRE[0], dz = z - P.CENTRE[1]; return [dx * C - dz * S, dx * S + dz * C]; };
const front = (u, w) => [P.FA[0] + P.DU[0] * u + P.OUT[0] * w, P.FA[1] + P.DU[1] * u + P.OUT[1] * w];      // along the wall, out into the square
const R = .24, EYE = 1.65;

// every surface of the inside, by the key the model uses
function materials(uniforms) {
  const tex = {
    stucco: art.stucco(), spandrel: art.spandrel(), coffers: art.coffers(), panels: art.panels(), terrazzo: art.terrazzo(), galleryglass: art.glassFloor(), glassfloor: art.glassFloor(), skylight: art.skylight(),
    rail: art.railing(), doorway: art.doorway(), books: art.books(), magazines: art.magazines(), posters: art.posters(), medallions: art.medallions(), screen: art.screens(), grate: art.grating(),
    marbledark: art.marble('#77716a', '#d8d2c626', 61), marblewarm: art.marble('#a4988a', '#f4ecdc30', 67), marblecream: art.marble('#d9cfba', '#8a7a6030', 71), wood: art.marble('#b08058', '#5a331c40', 73),
    concrete: art.marble('#9d968a', '#4a443a18', 79), earth: art.stones(['#6d5540', '#7c6249', '#5c4735', '#86705a'], '#57432f', 130, 83), rubble: art.stones(['#b5a48a', '#9c8a72', '#c6b698'], '#6e5e4a', 60, 89),
    road: art.stones(['#c9c2b2', '#aaa294', '#d8d1c0'], '#8b8373', 14, 97), pebble: art.stones(['#a8a396', '#8f8a7e', '#bdb6a6'], '#6b665c', 40, 101), bricks: art.brickwork(), section: art.stones(['#8a6a4c', '#a2835f', '#6f5540', '#b39a76'], '#77593e', 90, 103),
    'sign-bebe': art.sign('bebè\n↓', { w: 256, h: 256, bg: '#c5202a', font: 76, round: 70 }), 'sign-video': art.sign('video\nspettacolo', { w: 256, h: 180, bg: '#e9b21c', fg: '#1d1a16', font: 44, round: 80 }),
    'sign-libri': art.sign('libri\nmusica\nricerca ↓', { w: 256, h: 276, bg: '#e9b21c', fg: '#1d1a16', font: 46, round: 90 }), 'sign-name': art.sign('BIBLIOTECA SALABORSA', { w: 768, h: 128, bg: '#f1ede2', fg: '#8a1f24', font: 52 }),
    'sign-info': art.sign('info >', { w: 256, h: 140, bg: '#d8d2c2', fg: '#222', font: 66 }), 'sign-bar': art.sign('BAR', { w: 320, h: 128, bg: '#2a1a14', fg: '#f4e2bc', font: 74 }),
    'sign-eco': art.sign('Piazza coperta\nUmberto Eco', { w: 384, h: 256, bg: '#c9cbca', fg: '#222', font: 38, sub: 'umanista' }), 'sign-dig': art.sign('Scavi archeologici ↓', { w: 640, h: 128, bg: '#1d1c1c', fg: '#f3efe4', font: 48 }),
    'dig-panels': art.paint(1536, 640, g => { [['LA BASILICA DI BONONIA', 'I secolo a.C. - III secolo d.C.'], ['LE CASE E LA STRADA', 'II secolo a.C. - XIII secolo'], ['L’ORTO BOTANICO', 'Ulisse Aldrovandi, XVI secolo']].forEach(([t, s], i) => { const x = i * 512; g.fillStyle = '#efe9da'; g.fillRect(x, 0, 512, 640); g.fillStyle = '#1d1c1c'; g.fillRect(x, 0, 512, 130); g.fillStyle = '#f3efe4'; g.textAlign = 'center'; g.font = '700 32px Georgia,serif'; g.fillText(t, x + 256, 62, 480); g.font = '400 26px Georgia,serif'; g.fillText(s, x + 256, 104, 480);
      g.fillStyle = '#a5402f'; for (const [a, b, c, d] of [[60, 200, 260, 40], [60, 300, 260, 40], [360, 190, 40, 260], [80, 420, 180, 30]]) g.fillRect(x + a, b, c, d); g.strokeStyle = '#2d6b80'; g.lineWidth = 16; g.beginPath(); g.arc(x + 360, 520, 70, 0, 7); g.stroke(); g.fillStyle = '#77705f'; for (let y = 500; y < 610; y += 22) g.fillRect(x + 40, y, 200, 7); }); }, false),
  };
  const cache = new Map();
  return key => {
    let m = cache.get(key); if (m) return m;
    const o = { map: tex[key] || null };
    if (key === 'rail' || key === 'medallions' || key === 'grate') Object.assign(o, { alphaTest: .4 }); else if (key.startsWith('sign-')) o.alphaTest = .5;
    if (key === 'glassfloor' || key === 'skylight') Object.assign(o, { transparent: true, depthWrite: false });
    m = litMaterial(uniforms, o); cache.set(key, m); return m;
  };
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
  const glassDoor = lam('#3b4a4c', { transparent: true, opacity: .75 }), frame = lam('#2b2620');
  const leaves = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 1, P.STEP, -.12); out.add(g);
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
  const leaf = lam('#2f5230'), flower = [lam('#e9e4d8'), lam('#b3262c')];
  for (const [u, y] of [[8.25, 1.02], [11.5, .95]]) {
    add3(new THREE.TorusGeometry(.42, .13, 6, 18), leaf, u, y, .42);
    for (let k = 0; k < 9; k++) add3(new THREE.SphereGeometry(.055, 5, 4), flower[k % 2], u + Math.cos(k * .7) * .42, y + Math.sin(k * .7) * .42, .55);
    [['#1f7a45', -.12], ['#f0ede4', 0], ['#bc2a30', .12]].forEach(([c, d]) => { const m = box(lam(c), .1, .75, .02, u + .12 + d, y - .3, .57); m.rotation.z = .5; });
    for (const s of [-.25, .25]) { const m = box(bronze, .03, y, .03, u + s, y / 2, .5); m.rotation.z = s * .5; }
    geo.addPost(...front(u, .45), .35);
  }
  // the plaques, left to right: the victims of the massacres, the one by the door, the gold medal, the victory bulletin
  const plaques = [[2.7, 2.85, 2.9, 1.45, 'ALLE VITTIME DELLA STRAGE\nDEL 2 AGOSTO 1980', 7], [20, 2.75, 1.65, 1.8, 'BOLOGNA\nAI SUOI CADUTI', 11], [27.9, 2.75, 3.7, 1.5, 'MEDAGLIA D’ORO AL VALOR MILITARE\nALLA CITTÀ DI BOLOGNA', 6], [37.3, 3.55, 5, 3.1, 'BOLLETTINO DELLA VITTORIA\n4 NOVEMBRE 1918', 16]];
  for (const [u, y, w, h, title, lines] of plaques) { box(marbleW, w + .1, h + .1, .08, u, y, .04); plane(art.plaque(title, lines, 768, Math.round(768 * h / w)), w, h, u, y, .086); }
  geo.addFloor?.(P.FA, P.FB, 12.5, 33.5, 0, 1.94, w => w < 1.1 ? P.STEP : w < 1.52 ? .3 : .15);

  // ================================================================ inside, built at the first visit
  const hall = new THREE.Group(); hall.position.set(P.CENTRE[0], 0, P.CENTRE[1]); hall.rotation.y = P.YAW; hall.visible = false; scene.add(hall);
  let model = null, mats = null, lamps = null;
  function make() {
    if (model) return;
    const B = new Bake(light); model = build(B); mats = materials(uniforms); B.meshes(mats, LEVEL, hall);
    hall.traverse(o => o.layers.set(1)); hall.updateMatrixWorld(true); for (const m of hall.children) m.updateMatrix();
    salaborsaProps(ctx, hall, model, LEVEL, (x, z, f) => canStand(...local(x, z), f - LEVEL) !== null);
    // lamps for the people, who are lit like the rest of the city
    lamps = ctx.lights ? [[0, 6, -10], [0, 6, 0], [0, 6, 10], [-10.8, 8.5, 0], [10.8, 8.5, 0], [0, 13, 0], [0, 4, -17]].map(([x, y, z]) => { const [a, b] = world(x, z), l = ctx.lights.add({ x: a, y, z: b, color: '#ffd9a6', intensity: 1.2, radius: 14, night: true }); l.on = false; return l; }) : [];
  }

  // ================================================================ walking inside
  const css = document.createElement('style'); css.textContent = `#sb-act { position: fixed; left: 50%; bottom: calc(92px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 3; background: var(--paper, #f6ecda); color: var(--ink, #2b1d16); border: 0; border-radius: 9px; padding: 9px 16px; font: 600 15px/1.2 inherit; box-shadow: 0 2px 14px #0006; white-space: nowrap; cursor: pointer; }
#sb-act[hidden] { display: none; } body.in-salaborsa #act, body.map-open #sb-act { display: none !important; }
#sb-fade { position: fixed; inset: 0; background: #0d0907; opacity: 0; pointer-events: none; transition: opacity .22s; z-index: 1; } #sb-fade.on { opacity: 1; }`; document.head.append(css);
  const button = document.createElement('button'); button.id = 'sb-act'; button.type = 'button'; button.hidden = true; document.body.append(button);
  const fade = document.createElement('div'); fade.id = 'sb-fade'; document.body.append(fade);
  const setLabel = text => { if (button.dataset.t === text) return; button.dataset.t = text; button.textContent = text ? (ctx.touch ? text : `E · ${text}`) : ''; button.hidden = !text; };
  let x = 0, z = 0, y = 0, inside = false, seat = null, shown = false, busy = false, bob = 0;

  function floorAt(a, b, h) {                    // the floor within a step of height h at this spot, or null
    let best = null; for (const s of model.surfaces) { if (a < s.x0 || a > s.x1 || b < s.z0 || b > s.z1) continue; const v = s.h(a, b); if (Math.abs(v - h) < .45 && (best === null || v > best)) best = v; } return best;
  }
  function canStand(a, b, h) {
    const f = floorAt(a, b, h); if (f === null) return null;
    for (const q of model.blockers) if (a > q.x0 - R && a < q.x1 + R && b > q.z0 - R && b < q.z1 + R && q.y0 < f + 1.5 && q.y1 > f + .25) return null;
    for (const q of model.posts) if (q.y0 < f + 1.5 && q.y1 > f + .25 && (a - q.x) ** 2 + (b - q.z) ** 2 < (q.r + R) ** 2) return null;
    return f;
  }
  const nearSeat = () => { let best = null, bd = 1.3; for (const s of model.seats) { if (Math.abs(s.y - y) > .5 || taken.has(s) || s.gone) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } } return best; };
  const atDoor = () => y > -.3 && y < .5 && z > P.GZ - 1;
  function act() {
    if (seat) { [x, z] = seat.back; seat = null; return; }
    if (atDoor()) return leave();
    const s = nearSeat(); if (!s) return; seat = { ...s, back: [x, z] }; x = s.x; z = s.z; ctx.look?.(P.YAW + s.yaw, -.12);
  }
  button.addEventListener('click', e => { e.stopPropagation(); if (inside) act(); });
  const driver = {
    kind: 'walk', get seated() { return !!seat; }, leave: () => leave(true), key: code => { if (code === 'KeyE') act(); else if (code === 'Space' && seat) act(); },
    update(dt, input) {
      const Q = ctx.player;
      if (!seat) {
        const c = Math.cos(input.yaw), s = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y)), v = (input.speed ?? 5.2) * dt / l;
        const mx = (input.x * c - input.y * s) * v, mz = (-input.y * c - input.x * s) * v, dx = mx * C - mz * S, dz = mx * S + mz * C;
        const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .1));
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = k === 2 ? 0 : dx / n, b = k === 1 ? 0 : dz / n; if (!a && !b) continue; const f = canStand(x + a, z + b, y); if (f !== null) { x += a; z += b; y = f; bob += Math.hypot(a, b) * 2.1; break; } }
        if (y > -.3 && y < .5 && z > P.DEPTH - .7 && input.y !== 0) return leave();
      }
      const [wx, wz] = world(x, z); Q.speed = seat ? 0 : Math.hypot(wx - Q.x, wz - Q.z) / (dt || 1); Q.x = wx; Q.z = wz; Q.yaw = input.yaw; Q.floor = P.STEP + y; Q.lift = 0;
      const eye = y + (seat ? 1.18 : EYE + Math.sin(bob) * .022);
      camera.position.set(wx, LEVEL + eye - (geo.height?.(wx, wz) ?? 0), wz); camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      setLabel(seat ? 'Alzati' : atDoor() ? 'Esci in Piazza del Nettuno' : nearSeat() ? (y > 1 ? 'Siediti a studiare' : 'Siediti') : '');
    },
  };
  // a short dip to black covers the change of world (and the building of the hall the first time)
  const through = f => { busy = true; fade.classList.add('on'); setTimeout(() => { try { f(); } finally { busy = false; setTimeout(() => fade.classList.remove('on'), 80); } }, 240); };
  function arrive() {
    make(); inside = true; seat = null; x = 0; z = P.GZ + 2.4; y = 0; ctx.driver = driver; ctx.look?.(P.YAW, .06);
    const [wx, wz] = world(x, z); ctx.player.x = wx; ctx.player.z = wz; document.body.classList.add('in-salaborsa'); setLabel(''); show(true); fill();
    ctx.renderer.compile(scene, camera);
  }
  function enter() { if (inside || busy || ctx.driver || ctx.mode !== 'walk') return; through(() => { if (!ctx.driver && ctx.mode === 'walk') arrive(); }); }
  function leave(now) {
    if (!inside) return;
    const done = () => { if (!inside) return; inside = false; seat = null; if (ctx.driver === driver) ctx.driver = null; document.body.classList.remove('in-salaborsa'); setLabel(''); show(false); empty(); ctx.placePlayer?.(...front(P.DOOR_U, 2.6), P.YAW + Math.PI); };
    if (now) done(); else if (!busy) through(done);
  }
  function show(on) {
    if (on === shown) return; shown = on; hall.visible = on; ctx.indoor = on; camera.layers.set(on ? 1 : 0); if (lamps) for (const l of lamps) l.on = on; ctx.shadowsDirty = true;
  }

  // ================================================================ people
  const taken = new Set(), people = new Map();                // spot -> handle
  const pseudo = i => ((i * 16807 + 71) % 101) / 101;
  const PATHS = [                                             // [level, points]: round trips
    [0, [[-7.6, 14], [-7.6, -13], [-2.5, -14], [-2.5, -9.6]]], [0, [[9.6, -14], [9.6, 5.5], [8.9, 6.5], [9.6, -2]]], [0, [[2.5, 14], [2.5, -9.4], [7.5, -9.6], [7.5, 14]]], [0, [[0, 19], [-8, 17], [8, 17]]],
    [P.Y1, [[9.4, -13], [9.4, 14], [9.4, 0]]], [P.Y1, [[-9.3, -13], [-9.3, 14]]], [P.Y2, [[9.2, 15], [9.2, -15]]],
  ];
  let spots = null;
  function plan() {
    spots = [];
    const list = model.seats;
    list.forEach((s, i) => { const k = pseudo(i * 7 + 3); if (k < (s.kind === 'hall' ? .16 : s.kind === 'cafe' ? .6 : .34)) spots.push({ x: s.x, z: s.z, y: s.y, yaw: s.yaw, sit: true, seat: s, order: pseudo(i) }); });
    for (const [x0, z0, yaw] of [[-4.5, -19, Math.PI], [4.5, -19, Math.PI]]) spots.push({ x: x0, z: z0, y: 0, yaw, staff: true, order: -1 });
    spots.push({ x: 12.55, z: 10.4, y: 0, yaw: Math.PI / 2, staff: true, order: -1 });
    for (const [a, b, yaw] of [[-4.5, -17, 0], [-11.4, -3, Math.PI / 2], [11.4, -7.5, -Math.PI / 2], [10.9, 12, -Math.PI / 2]]) spots.push({ x: a, z: b, y: 0, yaw, order: .3 });
    PATHS.forEach(([level, pts], i) => spots.push({ path: pts, i: 1, x: pts[0][0], z: pts[0][1], y: level, yaw: 0, order: -.5 + i * .02 }));
    spots.sort((a, b) => a.order - b.order);
  }
  const crowd = h => !P.OPEN(h) ? 0 : h < 11 ? 22 : h < 13 ? 38 : h < 18 ? 56 : 30;
  const put = (s, h) => { const [wx, wz] = world(s.x, s.z); h.set(wx, wz, P.YAW + s.yaw, LEVEL + s.y - (geo.height?.(wx, wz) ?? 0) + (s.sit ? .03 : 0)); };
  function fill() {
    if (!ctx.people?.spawn) return; if (!spots) plan();
    const want = inside ? Math.round(crowd(ctx.time ?? 12) * ((ctx.quality ?? 2) < 2 ? .5 : 1)) : 0;
    let n = 0, made = 0;
    for (const s of spots) {
      const has = people.get(s), need = n < want && !s.seat?.gone && !(seat && seat.x === s.x && seat.z === s.z && Math.abs(seat.y - s.y) < 1);
      if (need) n++;
      if (has && (!need || !has.alive)) { if (has.alive) has.remove(); people.delete(s); if (s.seat) taken.delete(s.seat); }
      else if (!has && need && made < 60) { const [wx, wz] = world(s.x, s.z); const h = ctx.people.spawn({ x: wx, z: wz, yaw: P.YAW + s.yaw, seed: .2 + pseudo(Math.round(s.x * 13 + s.z * 7 + 900)) * 9 }); if (!h) break; made++; put(s, h); h.setPose(s.sit ? 'sit' : s.path ? 'walk' : s.staff ? 'stand' : 'crossed'); people.set(s, h); if (s.seat) taken.add(s.seat); }
    }
  }
  function empty() { for (const h of people.values()) if (h.alive) h.remove(); people.clear(); taken.clear(); }
  function animate(dt) {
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

  const action = { label: '', dist: 0, run: () => { if (P.OPEN(ctx.time ?? 12)) enter(); } };
  const atFront = () => { const dx = ctx.player.x - P.DOOR[0], dz = ctx.player.z - P.DOOR[1]; return [dx * P.DU[0] + dz * P.DU[1], dx * P.OUT[0] + dz * P.OUT[1]]; };
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk') return null; const [u, w] = atFront(); if (Math.abs(u) > 2.2 || w < -.5 || w > 2.8) return null;
    action.label = P.OPEN(ctx.time ?? 12) ? 'Entra in Salaborsa' : 'Salaborsa è chiusa (apre alle 10, chiude alle 20)'; action.dist = Math.hypot(u, w); return action;
  });
  const view = front(P.DOOR_U, 13);
  ctx.salaborsa = { poi: { name: 'Biblioteca Salaborsa', x: view[0], z: view[1], yaw: P.YAW, sub: 'Piazza del Nettuno 3' }, world, local, front, enter, leave, people,
    get state() { return { inside, x, z, y, seated: !!seat, built: !!model }; }, set: (a, b, c) => { x = a; z = b; y = c; seat = null; }, canStand: (a, b, c) => model && canStand(a, b, c), get model() { return model; }, group: hall };

  let tick = 0, open = null, dim = 0;
  return dt => {
    const walking = ctx.mode === 'walk';
    if (inside && ctx.driver !== driver) { inside = false; seat = null; document.body.classList.remove('in-salaborsa'); setLabel(''); show(false); empty(); }
    show(inside && walking);
    if (shown) {                               // the sky, the lights and the people stay visible indoors
      for (const o of scene.children) if (o.isLight || o.renderOrder === -20) o.layers.enable(1);
      ctx.people?.view.group.traverse(o => o.layers.enable(1));
      animate(dt);
    }
    const isOpen = P.OPEN(ctx.time ?? 12);
    if (isOpen !== open) { open = isOpen; leaves[0].rotation.y = open ? 1.35 : 0; leaves[1].rotation.y = open ? -1.35 : 0; }
    if (mats) { const k = isOpen ? 1 : .45; if (k !== dim) { dim = k; for (const m of hall.children) m.material.color.setScalar(k); } }
    // walking into the open door takes you in
    if (!inside && !busy && walking && !ctx.driver && isOpen && ctx.player.lift < .2 && ctx.player.speed > .3) {
      const [u, w] = atFront(); if (Math.abs(u) < .85 && w > 0 && w < .75 && Math.sin(ctx.player.yaw) * P.OUT[0] + Math.cos(ctx.player.yaw) * P.OUT[1] > .6) enter();
    }
    const d = Math.hypot(camera.position.x - P.DOOR[0], camera.position.z - P.DOOR[1]);
    out.visible = !shown && d < 320;
    if ((tick += dt) > .5) { tick = 0; if (inside) fill(); mourners(!inside && walking && d < 70); }
  };
}
