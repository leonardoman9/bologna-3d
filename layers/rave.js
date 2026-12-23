// Scaravilli at night: from 23:00 to 05:00 a techno set takes over the north-west corner of Piazza Scaravilli: DJ, five stacks
// of speakers, LED wall and beams, a dancing crowd and a stand selling drinks into the bag. Music: the tracks in
// TRACKS, in random order (authors and licences in sounds/CREDITS.txt).
import * as THREE from 'three';
import { merge } from '../lib/merge.js';
import { POSE, K } from '../lib/people-pose.js';

const NEAR = 170, FAR = 200;
const TRACKS = [   // file in sounds/, seconds, beats per minute (the crowd dances to it)
  ['rave-going-deep.ogg', 99.56, 135], ['rave-sewer-nightclub.mp3', 139.64, 110], ['rave-night-prowler.mp3', 152.72, 110],
  ['rave-high-alert.mp3', 109.71, 140], ['rave-tech-rave.mp3', 129.0, 162], ['rave-trance-city.mp3', 118.15, 130],
  ['rave-ocean-trance.mp3', 164.57, 140], ['rave-slampe.mp3', 154.39, 114], ['rave-espelhar.mp3', 186.02, 140],
  ['rave-technomania101.mp3', 141.97, 142], ['rave-funky-house.mp3', 68.72, 128], ['rave-bouncer.mp3', 93.76, 128],
  ['rave-hyperpulse.mp3', 171.42, 140],
].map(([file, dur, bpm]) => ({ url: `sounds/${file}`, dur, bpm }));
let BPM = 135;
// the corner of the court where the west and north porticoes meet, the direction into the square and its normal
const C = [714.2, -364.1], F = [.961, .277], R = [-.277, .961];
const at = (f, r) => [C[0] + F[0]*f + R[0]*r, C[1] + F[1]*f + R[1]*r];
const YAW = Math.atan2(F[0], F[1]);                 // turns local +z towards the square
const SPEAKERS = [[3.6, -2.6, .35], [3.6, 2.6, -.35], [2.2, -4.6, .55], [2.4, 4.8, -.55], [5.4, 0, 0]];
const BAR = [9.5, 6.4];
const DRINKS = [['birra', 4], ['birramedia', 5], ['spritz', 4], ['gintonic', 7], ['vodkalemon', 6], ['vino', 3], ['acqua', 1]];

export async function add(ctx) {
  const { scene, geo } = ctx;
  let root = null, music = null, live = false, beat = 0, clock = 0, level = 0;
  const crowd = [], posts = [], lights = [];
  const solid = (f, r, rad) => { const p = geo.addPost(...at(f, r), rad); p.off = true; posts.push(p); };

  // ---- static models, one mesh with vertex colours
  const parts = [], col = new THREE.Color();
  const piece = (g, color, x, y, z, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); col.set(color); const n = g.attributes.position.count, c = new Float32Array(n*3); for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i*3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); parts.push(g); };
  const box = (w, h, d, color, f, y, r, turn = 0, rz = 0) => { const [x, z] = at(f, r); piece(new THREE.BoxGeometry(w, h, d), color, x, y, z, YAW + turn, rz); };
  const rod = (rad, h, color, f, y, r, rz = 0) => { const [x, z] = at(f, r); piece(new THREE.CylinderGeometry(rad, rad, h, 8), color, x, y, z, YAW, rz); };

  let cones, leds, beams, ledTex, barista = null;
  function build() {
    root = new THREE.Group(); parts.length = 0;
    // DJ riser, table, decks, mixer, laptop
    box(3.8, .3, 2.4, '#1b1c20', 1.9, .15, 0);
    box(2.4, .08, .75, '#2b2d33', 2.55, 1.22, 0); box(2.36, .9, .04, '#111216', 2.9, .75, 0);
    for (const r of [-.95, .95]) box(.07, .9, .65, '#24262b', 2.55, .75, r);
    for (const r of [-.62, .62]) { box(.5, .07, .42, '#43464e', 2.55, 1.3, r); rod(.17, .02, '#0b0b0d', 2.55, 1.345, r); rod(.045, .025, '#c9ccd4', 2.55, 1.35, r); }
    box(.38, .09, .42, '#1c1d21', 2.55, 1.31, 0); for (let i = 0; i < 6; i++) box(.035, .03, .035, i % 2 ? '#e8b23a' : '#4bd0e0', 2.45 + (i % 3)*.09, 1.37, -.1 + Math.floor(i/3)*.2);
    box(.34, .02, .24, '#8d929c', 2.3, 1.29, 0); box(.34, .22, .02, '#aeb3bd', 2.16, 1.4, 0, Math.PI/2);
    // truss: two towers and a beam carrying the LED wall
    for (const r of [-2.1, 2.1]) { for (const df of [-.1, .1]) for (const dr of [-.1, .1]) rod(.025, 3.7, '#9aa0a8', .55 + df, 1.85, r + dr); for (let y = .3; y < 3.6; y += .45) box(.28, .03, .03, '#8b9098', .55, y, r, 0, .0); }
    for (const [df, y] of [[-.1, 3.6], [.1, 3.6], [0, 3.82]]) rod(.025, 4.4, '#9aa0a8', .55 + df, y, 0, Math.PI/2);
    box(3.7, 1.75, .08, '#0d0e12', .5, 2.45, 0);
    for (const r of [-1.5, -.5, .5, 1.5]) box(.24, .2, .24, '#202228', .66, 3.48, r);
    // five big stacks: a sub and two tops each
    for (const [f, r, turn] of SPEAKERS) { const low = r === 0;
      box(1.1, .9, .85, '#17181b', f, .45, r, turn); if (!low) { box(.82, .72, .6, '#1d1e22', f, 1.27, r, turn); box(.7, .42, .5, '#232428', f, 1.85, r, turn); }
      box(1.14, .04, .89, '#3a3d44', f, .91, r, turn); solid(f, r, .66); }
    // cables on the ground
    for (const [f, r, len, turn] of [[2.4, -1.9, 2.2, .9], [2.4, 1.9, 2.2, -.9], [4.1, .3, 2.4, Math.PI/2]]) box(len, .025, .05, '#0a0a0c', f, .013, r, turn);
    // the bar: trestle counter, crates, bottles, cups, poles and awning
    const [bf, br] = BAR;
    box(2.6, .08, .7, '#8a6238', bf, 1.06, br); box(2.55, .95, .05, '#2d1f3d', bf + .34, .55, br);
    for (const r of [-1.2, 1.2]) box(.08, 1.02, .6, '#5d4127', bf, .52, br + r);
    for (let i = 0; i < 9; i++) { const r = br - 1.05 + i*.2, c = ['#2f6b3a', '#7a3d12', '#d8d8d8', '#e8862a', '#2d5a86'][i % 5]; rod(.038, .22, c, bf - .12, 1.21, r); rod(.015, .09, c, bf - .12, 1.36, r); }
    for (let i = 0; i < 5; i++) rod(.04, .11, '#e9e4da', bf + .16, 1.155, br - .5 + i*.11);
    for (let i = 0; i < 3; i++) box(.45, .3, .35, ['#b5382a', '#2f66b0', '#e0b21f'][i], bf - .75, .15 + (i === 2 ? .3 : 0), br + 1.5 - (i === 1 ? .5 : 0));
    for (const df of [-.45, .45]) for (const dr of [-1.4, 1.4]) rod(.028, 2.5, '#5a5e66', bf + df, 1.25, br + dr);
    box(3.1, .07, 1.3, '#a8432a', bf, 2.53, br); for (let i = 0; i < 8; i++) box(.19, .22, .02, i % 2 ? '#e8dcc0' : '#a8432a', bf + .66, 2.38, br - 1.36 + i*.388, Math.PI/2);
    for (const r of [-.9, 0, .9]) solid(bf, br + r, .42);
    for (const r of [-.9, 0, .9]) solid(2.55, r, .48);
    const mesh = new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.receiveShadow = true; root.add(mesh);
    // speaker cones, pumping with the kick
    const coneGeo = new THREE.CylinderGeometry(1, .35, .25, 18, 1, false).rotateX(Math.PI/2);
    cones = new THREE.InstancedMesh(coneGeo, new THREE.MeshLambertMaterial({ color: '#6d727c' }), 20); cones.userData.base = [];
    for (const [f, r, turn] of SPEAKERS) for (const [y, rad, depth] of r === 0 ? [[.45, .33, .44]] : [[.45, .33, .44], [1.27, .25, .31], [1.85, .14, .26]]) { const s = Math.sin(YAW + turn), c = Math.cos(YAW + turn), [x, z] = at(f, r); cones.userData.base.push([x + s*depth, y, z + c*depth, YAW + turn, rad]); }
    cones.count = cones.userData.base.length; cones.frustumCulled = false; root.add(cones);
    // LED wall: a small canvas redrawn a few times a second
    const cv = document.createElement('canvas'); cv.width = 96; cv.height = 44; ledTex = new THREE.CanvasTexture(cv); ledTex.colorSpace = THREE.SRGBColorSpace; ledTex.magFilter = THREE.NearestFilter;
    leds = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.62), new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false })); const [lx, lz] = at(.55, 0); leds.position.set(lx, 2.45, lz); leds.rotation.y = YAW; root.add(leds);
    const sign = document.createElement('canvas'); sign.width = 256; sign.height = 56; const g = sign.getContext('2d'); g.fillStyle = '#1b1022'; g.fillRect(0, 0, 256, 56); g.fillStyle = '#ffd34a'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BAR · DRINK', 128, 30);
    const st = new THREE.CanvasTexture(sign); st.colorSpace = THREE.SRGBColorSpace; const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .42), new THREE.MeshBasicMaterial({ map: st })); const [sx, sz] = at(BAR[0] + .7, BAR[1]); sm.position.set(sx, 2.79, sz); sm.rotation.y = YAW; root.add(sm);
    // light beams from the truss
    beams = [-1.5, -.5, .5, 1.5].map((r, i) => { const g = new THREE.ConeGeometry(.75, 6.5, 14, 1, true).translate(0, -3.25, 0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#f0f', transparent: true, opacity: .09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); const [x, z] = at(.66, r); m.position.set(x, 3.42, z); m.rotation.order = 'YXZ'; m.userData.i = i; root.add(m); return m; });
    scene.add(root); ctx.shadowsDirty = true;
  }

  // ---- people: each dancer owns a pose that is rewritten on every beat
  function person(f, r, yaw, seed) { const [x, z] = at(f, r); const h = ctx.people?.spawn?.({ x, z, yaw, seed, age: 1 }); if (!h) return null; const p = h.person, pose = new Float32Array(POSE.stand.length); pose.set(POSE.stand); p.idle = p.base = pose; p.blend = 18; p.wantYaw = yaw; return { h, p, x, z, yaw, pose, kind: 0, off: 0, amp: 1 }; }
  function gather() {
    const dj = person(1.55, 0, Math.atan2(-F[0], -F[1]), .37); if (dj) { dj.kind = 4; dj.p.y = .3; crowd.push(dj); }
    barista = person(BAR[0] - .85, BAR[1], Math.atan2(-F[0], -F[1]), .61); if (barista) { barista.kind = 5; crowd.push(barista); }
    const Q = ctx.quality > 1 ? 1 : ctx.quality ? .65 : .4, n = Math.round(42*Q);
    for (let k = 0, made = 0; k < 400 && made < n; k++) {
      const a = k*2.399963, rad = .9*Math.sqrt(k % 60 + .5), f = 9.4 + Math.cos(a)*rad*.8, r = Math.sin(a)*rad, [x, z] = at(f, r);
      if (f < 6.3 || !geo.free(x, z, .3) || Math.hypot(f - BAR[0], (r - BAR[1])*.6) < 1.7 || crowd.some(c => Math.hypot(c.x - x, c.z - z) < .75)) continue;
      const [tx, tz] = at(2.5, r*.25), d = person(f, r, Math.atan2(-(tx - x), -(tz - z)) + (Math.random() - .5)*.5, 3 + k*.173); if (!d) break;
      d.kind = made % 9 === 5 ? 3 : made % 3; d.off = Math.random()*.16; d.amp = .7 + Math.random()*.5; crowd.push(d); made++;
    }
  }
  function dance(d, t) {
    const P = d.pose, b = (t*BPM/60 + d.off) % 1, hit = Math.pow(1 - b, 2), two = Math.sin(Math.PI*(t*BPM/60 + d.off)), A = d.amp, s = d.pose;
    s.set(POSE.stand);
    if (d.kind === 5) return;
    P[K.drop] = hit*.07*A; P[K.nod] = hit*.22; P[K.lLk] = P[K.lRk] = hit*.32*A; P[K.lLp] = P[K.lRp] = hit*.14*A; P[K.shift] = two*.05*A;
    if (d.kind === 0) { P[K.aRp] = 2.35 + hit*.45; P[K.aRe] = .75 - hit*.4; P[K.aRo] = .25; P[K.aLp] = .5; P[K.aLe] = 1.5; }                 // one fist in the air
    else if (d.kind === 1) { P[K.aRp] = .55 + two*.55*A; P[K.aLp] = .55 - two*.55*A; P[K.aRe] = P[K.aLe] = 1.55; P[K.aRo] = P[K.aLo] = .2; P[K.roll] = two*.06; }
    else if (d.kind === 2) { const up = Math.sin(t*.6 + d.off*40) > .55; P[K.aRp] = P[K.aLp] = up ? 2.7 : .35; P[K.aRe] = P[K.aLe] = up ? .35 + hit*.3 : 1.2 + hit*.4; P[K.aRo] = P[K.aLo] = up ? .4 : .18; }
    else if (d.kind === 3) { P.set(POSE.photo); P[K.drop] = hit*.03; }                                                                       // filming the set
    else { P[K.aRp] = .75 + Math.sin(t*3.1)*.12; P[K.aRe] = 1.25; P[K.aRt] = .25 + Math.sin(t*2.3)*.25; P[K.aLp] = Math.sin(t*.45) > .6 ? 2.5 + hit*.4 : .75; P[K.aLe] = Math.sin(t*.45) > .6 ? .4 : 1.2; P[K.pitch] = .12; }
  }

  function start() {
    build(); gather(); live = true; for (const p of posts) p.off = false;
    for (const [color, r] of [['#ff2bd6', -1.8], ['#22d3ff', 1.8], ['#7c4dff', 0]]) { if (!ctx.lights) break; const [x, z] = at(r ? 3 : 8, r); lights.push(ctx.lights.add({ x, y: 2.6, z, color, intensity: 1.3, radius: 11, night: true, glow: .35 })); }
    if (ctx.audio?.music) { music ||= ctx.audio.music(TRACKS, ...at(3.5, 0), 130); music.set(true); }
  }
  function stop() {
    live = false; music?.set(false); closeBar();
    for (const d of crowd) d.h.remove(); crowd.length = 0; barista = null;
    for (const l of lights) l.remove(); lights.length = 0; for (const p of posts) p.off = true; posts.length = 0;
    scene.remove(root); root.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); root = null; ctx.shadowsDirty = true;
  }

  // ---- the bar: what is bought goes into the bag
  const css = document.createElement('style'); css.textContent = `
#rave-bar { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #1b1022; color: #f3ecff; border-radius: 12px; box-shadow: 0 8px 40px #000a; width: min(360px, calc(100vw - 28px)); max-height: 84vh; overflow: auto; padding: 16px 18px 14px; }
#rave-bar[hidden] { display: none; } #rave-bar h2 { margin: 0 0 6px; font-size: 20px; color: #ffd34a; } #rave-bar .rr { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid #3a2a4a; font-size: 14px; }
#rave-bar button { border: 0; border-radius: 6px; padding: 6px 12px; background: #ffd34a; color: #1b1022; cursor: pointer; font: inherit; font-size: 13px; font-weight: 700; } #rave-bar p { min-height: 1.2em; margin: 10px 0; font-size: 13px; color: #ffd34a; }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'rave-bar'; panel.hidden = true; document.body.append(panel); panel.addEventListener('pointerdown', e => e.stopPropagation());
  let msg = '';
  function draw() {
    const F_ = ctx.food?.FOOD || {};
    panel.innerHTML = `<h2>Banchetto Scaravilli</h2>${DRINKS.map(([id, p]) => `<div class="rr"><span>${F_[id]?.name || id} · €${p},00</span><button data-buy="${id}">Compra</button></div>`).join('')}<p>${msg}</p><button data-close>Chiudi</button>`;
    for (const b of panel.querySelectorAll('[data-buy]')) b.onclick = () => { msg = ctx.food?.buy(b.dataset.buy, DRINKS.find(d => d[0] === b.dataset.buy)[1]) || 'Il banco è chiuso.'; ctx.audio?.play?.('door', .2); draw(); };
    panel.querySelector('[data-close]').onclick = closeBar;
  }
  function openBar() { msg = 'Si paga alla cassa, finisce nello zaino.'; draw(); panel.hidden = false; document.exitPointerLock?.(); }
  function closeBar() { panel.hidden = true; }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) { e.stopPropagation(); closeBar(); } });
  const order = { label: 'Ordina da bere', dist: 0, run: openBar };
  ctx.actions.push(() => { if (!live || ctx.driver || ctx.mode !== 'walk' || !panel.hidden) return null; const [x, z] = at(BAR[0] + 1, BAR[1]), d = Math.hypot(ctx.player.x - x, ctx.player.z - z); if (d > 2.4) return null; order.dist = d; return order; });

  let ledT = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function visuals(t) {
    const b = (t*BPM/60) % 1, kick = Math.pow(1 - b, 3)*(.5 + level*.8);
    cones.userData.base.forEach(([x, y, z, yaw, rad], i) => { const k = rad*(1 + kick*.14); m4.compose(v.set(x + Math.sin(yaw)*kick*.05, y, z + Math.cos(yaw)*kick*.05), q.setFromEuler(eu.set(0, yaw, 0)), sc.set(k, k, 1)); cones.setMatrixAt(i, m4); }); cones.instanceMatrix.needsUpdate = true;
    for (const m of beams) { const i = m.userData.i; m.rotation.set(-.7 - .35*Math.sin(t*.9 + i*1.7), YAW + .55*Math.sin(t*.63 + i*2.2), 0); m.material.color.setHSL((t*.07 + i*.23) % 1, .95, .55); m.material.opacity = .05 + .09*kick; }
    lights.forEach((l, i) => { l.intensity = .7 + kick*1.5; l.setColor?.(['#ff2bd6', '#22d3ff', '#7c4dff', '#ff7a1a'][(Math.floor(t*BPM/60/4) + i) % 4]); });
    if (ledT <= 0) { ledT = .07; const c = ledTex.image.getContext('2d'), h = (t*24) % 360; c.fillStyle = '#05060a'; c.fillRect(0, 0, 96, 44);
      if (Math.floor(t/9) % 2) { for (let i = 0; i < 24; i++) { const a = Math.abs(Math.sin(i*1.7 + t*5.3)*Math.sin(i*.63 + t*3.1)), H = 4 + a*30*(.4 + kick); c.fillStyle = `hsl(${(h + i*7) % 360} 95% 58%)`; c.fillRect(i*4, 44 - H, 3, H); } }
      else for (let i = 0; i < 6; i++) { const r = ((b + i)*9) % 52; c.strokeStyle = `hsl(${(h + i*40) % 360} 95% 60%)`; c.lineWidth = 2; c.strokeRect(48 - r, 22 - r*.5, r*2, r); }
      ledTex.needsUpdate = true; }
  }

  return dt => {
    clock -= dt; const h = ctx.time ?? 12, night = h >= 23 || h < 5, P = ctx.mode === 'walk' || ctx.driver ? ctx.player : ctx.focus, d = Math.hypot(P.x - C[0], P.z - C[1]);
    if (clock <= 0) { clock = .5; if (!live && night && d < NEAR && ctx.tiles.ready?.(C[0], C[1]) !== false) start(); else if (live && (!night || d > FAR)) stop(); }
    if (!live) return;
    level = music?.tick?.() || 0; BPM = music?.bpm || BPM; beat = music?.time || beat + dt; ledT -= dt;
    for (const c of crowd) { if (!c.p.on || c.p.home) continue; dance(c, beat); if (c.kind < 3) c.p.y = Math.max(0, Math.sin(Math.PI*((beat*BPM/60 + c.off) % 1)))*.045*c.amp; }
    visuals(beat);
  };
}
