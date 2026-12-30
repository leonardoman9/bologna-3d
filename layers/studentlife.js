// Student life around Piazza Verdi, Via Zamboni and Via Petroni: crowds of students, street artists, hippies and
// a few dealers with their own little market (weed, hashish) and a hold-to-roll mechanic.
import { registerProp } from '../lib/indoor.js';
import * as THREE from 'three';
import { getTracks } from '../lib/tracks.js';
import { saveKey } from '../lib/game-mode.js';
import { lambert } from '../lib/mat-cache.js';
import { deferBoot } from '../lib/prewarm.js';
// Sixteen in all: three in the university quarter, the others spread over the old town. People stand there only while the player is near.
const DEALERS = [
  ['Il Moro', 621, -221, 'Via Petroni'], ['Zaza', 592, -257, 'Piazza Verdi'], ['Toni', 505, -612, 'Via Mascarella'],
  ['Gigi', -640, -60, 'Via del Pratello'], ['Sandra', -560, -110, 'Piazza San Francesco'], ['Il Lungo', 200, -905, 'Montagnola'],
  ['Ciano', 50, -1090, 'Piazza XX Settembre'], ['Bibi', -590, -790, 'Cavaticcio'], ['Nerone', -330, -520, 'Via Polese'],
  ['Micio', 700, 90, 'Piazza Aldrovandi'], ['Er Secco', 470, 205, 'Santo Stefano'], ['Lupo', -230, 540, 'Via Solferino'],
  ['Checco', 80, -290, 'Via Goito'], ['Mimì', -880, -300, 'Via San Felice'], ['Tigre', 120, 500, 'Piazza San Domenico'], ['Rambo', -300, 160, 'Via Barberia'],
];
const ZAMBONI = [[594, -265], [613, -274], [635, -286], [660, -300], [690, -320]];
const PETRONI = [[608, -238], [614, -231], [628, -211], [640, -197], [649, -182], [660, -168]];
const PIAZZA = [[588, -258], [596, -252], [604, -263], [615, -269], [624, -270], [595, -268], [610, -252]];
const POSE = { erba: 'erba', hash: 'hashish' };
export async function add(ctx) {
  const { scene, geo } = ctx, tracks = await getTracks(ctx);
  const css = document.createElement('style'); css.textContent = `
#dealer-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #17211b; color: #f1e8d2; border-radius: 12px; box-shadow: 0 8px 40px #000a; width: min(400px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(84vh / var(--ui, 1)); overflow: auto; padding: 16px 18px 14px; }
#dealer-panel[hidden] { display: none; } #dealer-panel h2 { margin: 0 0 2px; font-size: 20px; color: #e8c377; } #dealer-panel .dsub { margin: 0 0 8px; font-size: 12.5px; color: #a9b8a9; }
#dealer-panel .dsec { margin: 12px 0 2px; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #8fae95; }
#dealer-panel .drow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid #2e3f34; font-size: 14px; } #dealer-panel .drow small { color: #a9b8a9; margin-left: 6px; }
#dealer-panel .dbtn, #dealer-close { border: 0; border-radius: 6px; padding: 6px 11px; background: #e8c377; color: #1b241d; cursor: pointer; font: inherit; font-size: 13px; font-weight: 700; } #dealer-panel .dbtn:hover, #dealer-close:hover { background: #f3d795; } #dealer-panel .dbtn[disabled] { background: #4a5a4e; color: #9aa89c; cursor: default; }
#dealer-panel .dhold { position: relative; overflow: hidden; min-width: 132px; text-align: center; }
#dealer-panel .dhold .dprog { position: absolute; inset: 0; } #dealer-panel .dhold .dprog i { display: block; height: 100%; width: 0%; background: #7fc58c; } #dealer-panel .dhold .dlbl { position: relative; z-index: 1; }
#dealer-panel .dmsg { min-height: 1.2em; margin: 10px 0 0; font-size: 13px; color: #e8c377; } #dealer-panel .dfoot { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; } #dealer-close { background: #e8dcC4; }
@media (max-width: 640px) { #dealer-panel { padding: 12px 12px 10px; } }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'dealer-panel'; panel.hidden = true; document.body.append(panel);
  const dealers = [], spawned = [], artists = []; let local = [];
  const STUDENT = { why: 2, age: 1, student: true };      // university quarter: young people, clearly students
  const S = () => ctx.tobacco?.state;
  const money = () => { const m = S()?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; };
  const persist = () => { const st = S(); if (!st) return; try { if (ctx.tobacco?.save) ctx.tobacco.save(); else localStorage.setItem(saveKey('bologna-smoke'), JSON.stringify({ ...st, money: Number.isFinite(st.money) ? st.money : 50 })); } catch {} ctx.tobacco?.refreshHud?.(); };
 
  const freeNear = (x, z, r = .4, max = 7) => { for (let d = 0; d <= max; d += .8) for (let k = 0; k < (d ? 8 : 1); k++) { const a = k * Math.PI / 4 + x * .03 + z * .017, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!geo.free(px, pz, r) || tracks.blocked(px, pz, .6) || (ctx.people?.nav?.road(px, pz) ?? 9) < .35) continue; if (spawned.some(q => Math.hypot(q[0] - px, q[1] - pz) < .95)) continue; return [px, pz]; } return null; };
  const person = (x, z, yaw, seed, pose, extra = {}) => { if (!ctx.people?.spawn) return null; const f = freeNear(x, z, .32); if (!f) return null; const h = ctx.people.spawn({ x: f[0], z: f[1], yaw, seed, ...STUDENT, reactive: true, ...extra }); if (!h) return null; if (pose) h.setPose?.(pose); spawned.push(f); return h; };
  const prop = (m) => { m.receiveShadow = true; scene.add(m); return m; };
  const lam = c => lambert(c);
  const box = (w, h, d, x, y, z, c, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); m.rotation.y = ry; return prop(m); };
  const cyl = (r0, r1, h, x, y, z, c, rx = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 9), lam(c)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); return prop(m); };
  // the artists' things are loose like everything in a room: kicked, run over and thrown about (lib/indoor.js)
  const loose = (meshes, x, z, yaw, mass) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g); g.updateMatrixWorld(true); for (const m of meshes) g.attach(m); registerProp(ctx, g, { mass }); return g; };
  // little canvas posters for the easel and a simple painted canvas
  function paintingTexture() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 320; const g = cv.getContext('2d'); g.fillStyle = '#f1e8d6'; g.fillRect(0, 0, 256, 320);
    g.fillStyle = '#c8532f'; g.beginPath(); g.arc(180, 90, 55, 0, 6.3); g.fill(); g.fillStyle = '#e3b04a'; g.fillRect(0, 190, 256, 130); g.fillStyle = '#8b3a2a'; g.beginPath(); g.moveTo(30, 195); g.lineTo(90, 90); g.lineTo(140, 195); g.closePath(); g.fill(); g.fillStyle = '#426b7a'; g.fillRect(0, 150, 256, 42); g.fillStyle = '#2b1d16'; g.font = 'italic 16px Georgia'; g.fillText('Piazza Verdi', 16, 306);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function busker(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    // A guitar resting in its open case, with body, neck, sound hole and strings joined together.
    const guitar = new THREE.Group(), p0 = W(.75, .35); guitar.position.set(p0[0], .085, p0[1]); guitar.rotation.y = yaw; scene.add(guitar);
    function guitarPart(geometry, color, x, y, z) { const m = new THREE.Mesh(geometry, lam(color)); m.position.set(x,y,z); m.castShadow = true; m.receiveShadow = true; guitar.add(m); return m; }
    const outline = new THREE.Shape(); outline.moveTo(0,-.17); outline.bezierCurveTo(-.21,-.19,-.22,.02,-.11,.11); outline.bezierCurveTo(-.18,.21,-.12,.32,0,.32); outline.bezierCurveTo(.12,.32,.18,.21,.11,.11); outline.bezierCurveTo(.22,.02,.21,-.19,0,-.17);
    const bodyGeometry = new THREE.ExtrudeGeometry(outline,{depth:.075,bevelEnabled:true,bevelSize:.012,bevelThickness:.006,bevelSegments:2,steps:1}); bodyGeometry.rotateX(-Math.PI/2);
    guitarPart(bodyGeometry,'#b0783d',0,.024,0);
    guitarPart(new THREE.BoxGeometry(.061,.035,.40),'#56351f',0,.085,-.33);
    guitarPart(new THREE.BoxGeometry(.095,.034,.105),'#57341f',0,.085,-.55);
    const hole = guitarPart(new THREE.CircleGeometry(.046,16),'#302019',0,.112,-.11); hole.rotation.x=-Math.PI/2;
    guitarPart(new THREE.BoxGeometry(.116,.018,.025),'#4a2d1f',0,.114,.065);
    for (let string=0;string<6;string++) guitarPart(new THREE.BoxGeometry(.0015,.0015,.59),'#d0c8b7',(string-2.5)*.008,.124,-.23);
    let p;
    // open case on the ground with a few coins and a small amp; the guitar lies in it
    p = W(.75, .35); const open = [box(.55, .08, 1.15, p[0], .05, p[1], '#2b2b2e', yaw), box(.55, .3, .05, p[0] - s * .56, .17, p[1] - c * .56, '#3a3a3f', yaw)];
    for (let k = 0; k < 5; k++) { const q = W(.6 + (k % 3) * .14, .3 + (k % 2) * .1); open.push(cyl(.035, .035, .012, q[0], .1, q[1], '#d9b54a')); }
    loose(open, p[0], p[1], yaw, 2.5); loose([guitar], guitar.position.x, guitar.position.z, yaw, 2);
    p = W(-.6, .2); loose([box(.36, .42, .28, p[0], .21, p[1], '#1f2022', yaw), box(.28, .05, .2, p[0], .45, p[1], '#c9a45c', yaw)], p[0], p[1], yaw, 9);
    const q = freeNear(...W(0, .55), .32, 2); return q && person(q[0], q[1], yaw + Math.PI, .41, 'stand');
  }
  function easel(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const stand = []; for (const [lx, tilt] of [[0, 0], [-.3, .18], [.3, -.18]]) { const p = W(lx, 0); const leg = box(.045, 1.65, .045, p[0], .8, p[1], '#7a5a3b', yaw); leg.rotation.z = tilt; stand.push(leg); }
    let p = W(0, -.08); const canvas = new THREE.Mesh(new THREE.PlaneGeometry(.62, .8), new THREE.MeshLambertMaterial({ map: paintingTexture(), side: THREE.DoubleSide })); canvas.position.set(p[0], 1.22, p[1]); canvas.rotation.y = yaw; prop(canvas);
    p = W(.15, .18); stand.push(canvas, box(.36, .025, .05, p[0], 1.0, p[1], '#2b1d16', yaw));
    loose(stand, x, z, yaw, 5);
    const q = freeNear(...W(.9, .3), .32, 2.5); return q && person(q[0], q[1], yaw - Math.PI / 2, .43, 'stand');
  }
  function bongos(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    for (const [lx, h] of [[-.11, .34], [.12, .28]]) { const p = W(lx, 0); loose([cyl(.13, .11, h, p[0], h / 2, p[1], '#6b4327')], p[0], p[1], yaw, 3); }
    const p = W(0, -.1); loose([box(.5, .05, .36, p[0], .42, p[1], '#3a3a3f', yaw)], p[0], p[1], yaw, 1.5);   // crate seat
    const q = freeNear(...W(0, .42), .32, 2); const h = q && person(q[0], q[1], yaw + Math.PI, .47, 'stand'); return h;
  }
  // ---- dealer panel with buying, hold-to-roll and smoking
  let cur = null, msg = '';
  const ITEMS = [['erba', 'Erba (1 g)', 10, 'erba'], ['hash', 'Hashish (1 g)', 15, 'hashish'], ['papers', 'Cartine', 1.5, 'papers'], ['filters', 'Filtri', 1.2, 'filters']];
  const price = p => '€' + p.toFixed(2).replace('.', ',');
  function drawDealer() {
    const st = S(); if (!cur || !st) return; 
    const have = k => k === 'erba' ? st.erba : k === 'hash' ? st.hashish : k === 'papers' ? st.papers : st.filters;
    panel.innerHTML = `<h2>${cur.name}</h2><p class="dsub">${cur.place} · erba e hashish · portafoglio: <b>${money()}</b></p>
      <div class="dsec">Acquista</div>
      ${ITEMS.map(([id, name, p, key]) => `<div class="drow"><span>${name}<small>${price(p)} · hai × ${have(key)}</small></span><button class="dbtn" data-buy="${id}">Compra</button></div>`).join('')}
      <div class="dsec">Rolla · tieni premuto il tasto e non mollare</div>
      <div class="drow"><span>Joint di erba<small>erba × ${st.erba} · cartine × ${st.papers} · filtri × ${st.filters}</small></span><button class="dbtn dhold" data-roll="erba" ${ctx.tobacco.canJoint('erba') ? '' : 'disabled'}><span class="dprog"><i></i></span><span class="dlbl">Rolla erba</span></button></div>
      <div class="drow"><span>Joint di hashish<small>hashish × ${st.hashish} · cartine × ${st.papers} · filtri × ${st.filters}</small></span><button class="dbtn dhold" data-roll="hash" ${ctx.tobacco.canJoint('hash') ? '' : 'disabled'}><span class="dprog"><i></i></span><span class="dlbl">Rolla hashish</span></button></div>
      <div class="dsec">Fuma</div>
      <div class="drow"><span>Joint di erba<small>× ${st.jErba}</small></span><button class="dbtn" data-smoke="erba" ${st.jErba > 0 ? '' : 'disabled'}>Fuma</button></div>
      <div class="drow"><span>Joint di hashish<small>× ${st.jHash}</small></span><button class="dbtn" data-smoke="hash" ${st.jHash > 0 ? '' : 'disabled'}>Fuma</button></div>
      <p class="dmsg">${msg}</p>
      <div class="dfoot"><span class="dsub">Gira voce: qui si vende solo ai maggiorenni.</span><button id="dealer-close">Chiudi</button></div>`;
    panel.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => buy(b.dataset.buy));
    panel.querySelectorAll('[data-roll]').forEach(b => ctx.tobacco.holdToRoll(b, b.dataset.roll, t => { msg = t; drawDealer(); }));
    panel.querySelectorAll('[data-smoke]').forEach(b => b.onclick = () => { if (ctx.tobacco.lightJoint(b.dataset.smoke)) closeDealer(); });
    panel.querySelector('#dealer-close').onclick = closeDealer;
  }
  function buy(id) {
    const st = S(); if (!st) return; const it = ITEMS.find(q => q[0] === id); if (!it) return; const [, name, p, key] = it;
    if (Number.isFinite(st.money)) { if (st.money < p) { msg = 'Non hai abbastanza soldi.'; drawDealer(); return; } st.money = Math.round((st.money - p) * 100) / 100; }
    if (key === 'erba') st.erba = (st.erba || 0) + 1; else if (key === 'hashish') st.hashish = (st.hashish || 0) + 1; else st[key] = (st[key] || 0) + 1;
    msg = `Comprato: ${name}${Number.isFinite(st.money) ? ' · ' + price(p) : ''}.`; persist(); drawDealer(); ctx.audio?.play?.('door', .25, { x: cur.x, z: cur.z });
  }
  function openDealer(d) { cur = d; msg = ''; drawDealer(); panel.hidden = false; document.exitPointerLock?.(); }
  function closeDealer() { panel.hidden = true; cur = null; }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) { e.stopPropagation(); closeDealer(); } });
  const dealerAct = { label: '', dist: 0, run: () => { if (dAct.d) openDealer(dAct.d); }, d: null };
  let dAct = dealerAct;
  ctx.actions.push(() => { if (ctx.driver || ctx.mode !== 'walk' || !panel.hidden) return null; const P = ctx.player; let best = null, bd = 3.3; for (const d of dealers) { const e = Math.hypot(d.x - P.x, d.z - P.z); if (e < bd) { bd = e; best = d; } } if (!best) { dealerAct.d = null; return null; } dealerAct.d = best; dealerAct.dist = bd * .5; dealerAct.label = `Compra da ${best.name}`; return dealerAct; });

  const spots = [];
  const addSpots = (pts, count, seed0) => { for (let i = 0; i < count; i++) { const t = ((i + .5) / count) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(t)), u = t - k, x = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, z = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u; spots.push({ x, z, size: 3 + ((i + Math.round(seed0)) % 2), seed: seed0 + i * .37, kind: 'group' }); } };
  addSpots(ZAMBONI, 4, 2.1); addSpots(PETRONI, 4, 7.3); addSpots(PIAZZA.slice(0, 5), 5, 11.7);
  for (let i = 0; i < 4; i++) { const pts = i < 2 ? ZAMBONI : PETRONI, k = Math.min(pts.length - 2, Math.floor((i % 2 ? .68 : .28) * (pts.length - 1))), x = (pts[k][0] + pts[k + 1][0]) / 2, z = (pts[k][1] + pts[k + 1][1]) / 2; spots.push({ x, z, seed: 20 + i * 1.3, kind: 'walk' }); }
  let spotI = 0;
  function seedSpot() { if (!spots.length || !ctx.people?.spawnGroup) return; const sp = spots[spotI++ % spots.length]; let f = null; for (let k = 0; k < 5 && !f; k++) { const ox = k ? (Math.random() - .5) * 3 : 0, oz = k ? (Math.random() - .5) * 3 : 0; f = freeNear(sp.x + ox, sp.z + oz, .42, 4); } if (!f) return;
    if (sp.kind === 'walk') { const h = ctx.people.spawn({ x: f[0], z: f[1], yaw: .4, seed: sp.seed, ...STUDENT, crowd: true }); if (h) { local.push(h); spawned.push(f); } }
    else { const hs = ctx.people.spawnGroup({ x: f[0], z: f[1], seed: sp.seed, size: sp.size, ...STUDENT }); if (hs?.length) { local.push(...hs); spawned.push(f); } } }
  async function init() {
    await Promise.all([...ZAMBONI, ...PETRONI, ...PIAZZA].map(([x, z]) => ctx.tiles.ensure(x, z, 50).catch(() => {})));
    // ---- dealers
    for (const [name, x, z, place] of DEALERS) dealers.push({ name, place, x, z, h: null, ready: false });
    // ---- young students around Piazza Verdi, Via Zamboni and Via Petroni: little talking circles and some walkers.
    // They are ordinary crowd people (young look, talking gestures, turn-taking, flee when there is danger); they are seeded
    // when the player is in the university quarter and the normal crowd system takes over when they drift away.
    // ---- street artists in Piazza Verdi (they too react to danger and go back to their spot afterwards)
    for (const [fn, ax, az] of [[busker, 599, -258], [easel, 588, -253], [bongos, 608, -259], [busker, 620, -266]]) { const f = freeNear(ax, az, .4, 6); if (!f) continue; fn(f[0], f[1], .6 + ax * .03); artists.push([f[0], f[1]]); }
    ctx.studentlife = { dealers, artists, get spawned() { return spawned.length; }, get local() { return local.filter(h => h.alive && !h.person?.dead).length; }, openDealer };
  }
  deferBoot(ctx, 1600, () => init().catch(e => console.warn('studentlife:', e.message)));
  // dealers come out when the player gets near and stand by the nearest wall, clear of the traffic
  const wall = (x, z) => { let best = null, bs = 1e9; for (let r = 0; r <= 26; r += 1.6) for (let k = 0; k < (r ? 14 : 1); k++) { const a = k*Math.PI/7 + r, px = x+Math.cos(a)*r, pz = z+Math.sin(a)*r; if (!geo.free(px, pz, .42) || geo.inBuilding?.(px, pz) || tracks.blocked(px, pz, .6) || (ctx.people?.nav?.road(px, pz) ?? 9) < .5) continue; let w = 9; for (let j = 0; j < 8 && w > 8; j++) { const b = j*Math.PI/4; if (!geo.free(px+Math.cos(b)*1.1, pz+Math.sin(b)*1.1, .2)) w = 0; } const s = r + w*2.5; if (s < bs) { bs = s; best = [px, pz]; } } return best; };
  let tick = 0, busy = false;
  return dt => { if ((tick -= dt) > 0 || !dealers.length || busy) return; tick = .5; const P = ctx.player, walk = ctx.mode === 'walk' || ctx.driver;
    // seed the student crowd when the player comes into the university quarter; the crowd system drops them when leaving
    if (walk && Math.hypot(P.x - 590, P.z + 250) < 140) { local = local.filter(h => h.alive); for (let k = 0; k < 6 && local.filter(h => h.alive && !h.person?.dead).length < 46; k++) seedSpot(); }
    for (const d of dealers) { const e = Math.hypot(d.x-P.x, d.z-P.z); if (d.h && (e > 120 || !walk)) { d.h.remove?.(); d.h = null; } if (d.h || !walk || e > 95) continue;
      if (!d.ready) { busy = true; ctx.tiles.ensure(d.x, d.z, 40).catch(() => {}).then(() => { const f = wall(d.x, d.z); if (f) [d.x, d.z] = f; d.ready = true; busy = false; }); return; }
      const h = ctx.people?.spawn?.({ x: d.x, z: d.z, yaw: Math.atan2(d.x-P.x, d.z-P.z), seed: d.name.length*.17 + d.x*.01, ...STUDENT, reactive: true }); if (h) { h.setPose?.('phone'); d.h = h; } } };
}
