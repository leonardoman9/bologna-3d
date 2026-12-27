// Tobacconists, rolling and smoking. Twenty small walk-in shops with different interiors around the city,
// a shop panel for buying tobacco, papers and filters, and an inventory where cigarettes are rolled and smoked.
import * as THREE from 'three';
import { addLightRoom } from '../lib/rooms.js';
import { material, scaleSurfaceUV, packageAtlas, packageGeometry } from '../lib/interior.js';
import { addRoom, updateRooms, merge, lampLit } from '../lib/openings.js';
import { shopFront, signTexture } from '../lib/shopfront.js';
import { getTracks } from '../lib/tracks.js';
import { smokingView } from '../lib/smoking-view.js';
import { highness } from '../lib/high.js';
import { canConsume } from '../lib/held-consumable.js';
import { createWallet } from '../lib/wallet.js';
import { saveKey } from '../lib/game-mode.js';
const NONE = 4096;
const PRODUCTS = [
  { id: 'chiara', name: 'Tabacco Chiara Valle', price: 5 },
  { id: 'pueblo', name: 'Tabacco Pueblo', price: 6 },
  { id: 'oro', name: 'Virginia Oro Riserva (lusso)', price: 12 },
  { id: 'papers', name: 'Cartine', price: 1.5 },
  { id: 'filters', name: 'Filtri', price: 1.2 },
];
const AWN = ['#b5382a', '#2f6b4a', '#d99a2b', '#2d5a86', '#8a3d63'];
const WALLS = ['#d9b98c', '#c98f6c', '#9fb3a4', '#b6a7c9', '#d6c9a8', '#8fa8bd', '#c78f8f', '#a7b86f', '#e0c27a', '#86b3ad', '#cfa58a', '#b6b0a2', '#d8a6bd', '#9eb59b', '#c7b299', '#8e9bb5', '#d1a37a', '#a9a58f', '#c2a5a0', '#9bb6c7'];
const FLOORS = ['#7d6a58', '#596a6d', '#8b6b4c', '#6f7a6a', '#7a6470', '#80755f', '#5f6f80', '#8a6156', '#6c7a55', '#7b6a83'];
const COUNTERS = ['#6d4c35', '#3f4a53', '#7a3f33', '#4f5d44', '#5a4562', '#6a5a3d', '#8a4a2a', '#3d5a5d', '#705a4e', '#4f556b'];
const NAMES = ['Tabaccheria Maggiore', 'Tabaccheria Indipendenza', 'Tabaccheria San Pietro', 'Tabaccheria Zamboni', 'Tabaccheria Due Torri', 'Tabaccheria Santo Stefano', 'Tabaccheria San Petronio', 'Tabaccheria Saragozza', 'Tabaccheria Meloncello', 'Tabaccheria Stazione', 'Tabaccheria Autostazione', 'Tabaccheria Mercato delle Erbe', 'Tabaccheria Ugo Bassi', 'Tabaccheria Rizzoli', 'Tabaccheria D\'Azeglio', 'Tabaccheria Savena', 'Tabaccheria Massarenti', 'Tabaccheria Margherita', 'Tabaccheria Bolognina', 'Tabaccheria Corticella'];
const ANCHORS = [[30, 5], [0, -380], [0, -700], [575, -275], [280, -40], [420, 180], [40, 75], [-600, 300], [-2500, 430], [-10, -1250], [235, -1130], [-380, 60], [-150, -20], [150, -15], [500, 400], [1700, 200], [1200, 800], [700, 1200], [-300, -1150], [1000, -2000]];
const PACKS = ['#c33b2f', '#e0a12e', '#2f5d8a', '#3d7a4a', '#d9d2c3', '#6a3b7a', '#b8892d', '#1f1f22', '#d86a2a', '#3f8a8a', '#a53a58', '#708a3b'];

export async function add(ctx) {
  const { scene, camera, geo } = ctx, tracks = await getTracks(ctx);
  try { if (document.getElementById('minimap')) document.getElementById('minimap').style.bottom = '44px'; } catch {}
  const save = () => { try { localStorage.setItem(saveKey('bologna-smoke'), JSON.stringify(state)); } catch {} };
  const state = (() => { try { const s = JSON.parse(localStorage.getItem(saveKey('bologna-smoke'))); if (s && typeof s.money === 'number') return Object.assign({ money: 50, chiara: 0, pueblo: 0, oro: 0, papers: 3, filters: 3, rolled: 0, lastRoll: '', erba: 0, hashish: 0, joints: 0 }, s); } catch {} return { money: 50, chiara: 0, pueblo: 0, oro: 0, papers: 3, filters: 3, rolled: 0, lastRoll: '', erba: 0, hashish: 0, joints: 0 }; })();

  // ---- DOM: inventory and shop panels, plus a button in the tools bar
  const css = document.createElement('style'); css.textContent = `
#tobacco-panel, #shop-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 6; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(390px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(82vh / var(--ui, 1)); overflow: auto; padding: 16px 18px 14px; }
#tobacco-panel[hidden], #shop-panel[hidden] { display: none; }
#tobacco-panel h2, #shop-panel h2 { margin: 0 0 4px; font-size: 20px; color: #a8432a; } .tc-sub { margin: 0 0 10px; font-size: 13px; color: #6b5748; }
.tc-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; } .tc-row b { font-weight: 700; }
.tc-btn, #tobacco-close, #shop-close { border: 0; border-radius: 6px; padding: 6px 11px; background: #a8432a; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; } .tc-btn:hover, #tobacco-close:hover, #shop-close:hover { background: #8f3722; } .tc-btn[disabled] { background: #c9b9a6; cursor: default; }
.tc-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; } .tc-msg { min-height: 1.2em; margin: 8px 0 0; font-size: 13px; color: #7d3a25; }
.tc-hold { position: relative; overflow: hidden; min-width: 116px; touch-action: none; } .tc-hold i { position: absolute; inset: 0 auto 0 0; width: 0; background: #5f9a55; } .tc-hold span { position: relative; } .tc-under { border-top: 0; padding-top: 0; color: #6b5748; }
#high-note { position: fixed; left: 50%; bottom: 92px; transform: translateX(-50%); z-index: 3; background: #2b1d16cc; color: #fff8ee; padding: 8px 14px; border-radius: 8px; font-size: 15px; pointer-events: none; } #high-note[hidden] { display: none; }
#tobacco-btn { font-weight: 600; } #tobacco-hud { position: fixed; left: 16px; top: calc(68px + env(safe-area-inset-top)); z-index: 2; background: #2b1d16b3; color: #fff8ee; padding: 6px 10px; border-radius: 7px; font-size: 13px; pointer-events: none; } #tobacco-hud .tc-high { color: #ffd9a0; font-weight: 600; }
@media (max-width: 640px) { #tobacco-hud { top: calc(68px + env(safe-area-inset-top)); } }`;
  document.head.append(css);
  const tools = document.getElementById('tools'), toolBtn = document.createElement('button'); toolBtn.id = 'tobacco-btn'; toolBtn.textContent = 'Bag'; toolBtn.title = 'Inventory (I)'; tools?.append(toolBtn);
  const hud = document.createElement('div'); hud.id = 'tobacco-hud'; document.body.append(hud);
  const inv = document.createElement('div'); inv.id = 'tobacco-panel'; inv.hidden = true; document.body.append(inv);
  const shop = document.createElement('div'); shop.id = 'shop-panel'; shop.hidden = true; document.body.append(shop);
  // Joints are kept by kind; the ones of older saves were all of the same kind. A first bit of each to start with.
  if (state.joints) { state.jErba = (state.jErba || 0) + state.joints; } state.joints = 0; state.jErba ??= 0; state.jHash ??= 0; if (!state.starter) { state.starter = 1; state.erba += 2; state.hashish += 2; state.papers += 4; state.filters += 4; }
  const toast = document.createElement('div'); toast.id = 'high-note'; toast.hidden = true; document.body.append(toast); let toastT = 0; const say = t => { toast.textContent = t; toast.hidden = false; toastT = 5; };
  const high = ctx.high = highness(ctx, say);
  let openShopRef = null, msg = '', shopMsg = '';
  // the money is the wallet's (lib/wallet.js): every seller writes state.money, which is saved and shown from here
  const wallet = createWallet();
  Object.defineProperty(state, 'money', { enumerable: true, get: () => wallet.money, set: v => { wallet.money = v; hudText(); } });
  const money = () => Number.isFinite(state.money) ? '€' + state.money.toFixed(2).replace('.', ',') : '∞';
  let lastHigh = ''; function hudText() { const st = high.text; if (st) hud.innerHTML = `${money()} · <span class="tc-high">${st}</span>`; else hud.textContent = money(); }
  function drawInv() {
    const tob = (id, label) => `<div class="tc-row"><span><b>${label}</b> × ${state[id]}</span><button class="tc-btn" data-roll="${id}" ${state[id] < 1 || state.papers < 1 || state.filters < 1 ? 'disabled' : ''}>Rolla</button></div>`;
    inv.innerHTML = `<h2>Zaino</h2><p class="tc-sub">Portafoglio: <b>${money()}</b> · Sigarette rollate: <b>${state.rolled}</b></p>
      ${ctx.weapons?.rows() || ''}
      ${ctx.food?.rows() || ''}${ctx.merch?.rows() || ''}<h2 style="margin-top:14px">Tabacco</h2>
      ${tob('chiara', 'Chiara Valle')}${tob('pueblo', 'Pueblo')}${tob('oro', 'Virginia Oro Riserva')}
      <div class="tc-row"><span>Cartine × ${state.papers}</span><span>Filtri × ${state.filters}</span></div>
      <div class="tc-row"><span><b>Sigarette pronte</b> × ${state.rolled}${state.lastRoll ? ` <small>(${state.lastRoll})</small>` : ''}</span><button class="tc-btn" id="smoke-btn" ${state.rolled < 1 ? 'disabled' : ''}>Fuma</button></div>
      <h2 style="margin-top:14px">Canne</h2><p class="tc-sub">Tieni premuto “Rolla” finché la barra è piena. Erba e hashish li trovi dagli spacciatori.</p>
      ${[['erba', 'Erba', 'erba', 'jErba'], ['hash', 'Hashish', 'hashish', 'jHash']].map(([k, n, from, to]) => `<div class="tc-row"><span><b>${n}</b> × ${state[from] || 0}</span><button class="tc-btn tc-hold" data-joint="${k}" ${canJoint(k) ? '' : 'disabled'}><i></i><span>Rolla</span></button></div>
      <div class="tc-row tc-under"><span>${k === 'erba' ? 'Joint di erba' : 'Joint di hashish'} pronti × ${state[to]}</span><button class="tc-btn" data-light="${k}" ${state[to] < 1 ? 'disabled' : ''}>Fuma</button></div>`).join('')}
      <p class="tc-msg">${msg}</p>
      <div class="tc-foot"><button class="tc-btn" id="roll-all" ${state.papers < 1 || state.filters < 1 || state.chiara + state.pueblo + state.oro < 1 ? 'disabled' : ''}>Rolla tutto</button><button id="tobacco-close">Chiudi</button></div>`;
    inv.querySelectorAll('[data-roll]').forEach(b => b.onclick = () => roll(b.dataset.roll));
    inv.querySelector('#roll-all').onclick = () => { let n = 0; for (const id of ['chiara', 'pueblo', 'oro']) { while (state[id] > 0 && state.papers > 0 && state.filters > 0) { roll(id, true); n++; } } if (n) msg = `${n} sigarett${n > 1 ? 'e' : 'a'} rollat${n > 1 ? 'e' : 'a'}`; drawInv(); };
    inv.querySelectorAll('[data-weapon]').forEach(b => b.onclick = () => { ctx.weapons.select(b.dataset.weapon); closePanels(); });
    inv.querySelectorAll('[data-food]').forEach(b => b.onclick = () => { if (ctx.food.hold(b.dataset.food)) closePanels(); }); inv.querySelector('#smoke-btn').onclick = () => smoke(); inv.querySelectorAll('[data-joint]').forEach(b => holdToRoll(b, b.dataset.joint, t => { msg = t; drawInv(); })); inv.querySelectorAll('[data-light]').forEach(b => b.onclick = () => { if (lightJoint(b.dataset.light)) closePanels(); }); inv.querySelector('#tobacco-close').onclick = () => closePanels();
    hudText();
  }
  const LABEL = { chiara: 'Chiara Valle', pueblo: 'Pueblo', oro: 'Virginia Oro Riserva' };
  function roll(id, quiet = false) {
    if (state[id] < 1 || state.papers < 1 || state.filters < 1) return false;
    state[id]--; state.papers--; state.filters--; state.rolled++; state.lastRoll = LABEL[id]; if (!quiet) msg = `Sigaretta rollata: ${LABEL[id]}`; save(); drawInv(); return true;
  }
  // ---- joints: rolled anywhere, from the bag or in front of a dealer, holding the button down
  const JOINT = { erba: ['erba', 'jErba', 'erba'], hash: ['hashish', 'jHash', 'hashish'] };
  function canJoint(k) { return (state[JOINT[k][0]] || 0) >= 1 && state.papers >= 1 && state.filters >= 1; }
  function holdToRoll(btn, kind, done) {
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('pointerdown', e => { e.preventDefault(); if (btn.disabled || !canJoint(kind)) return; const bar = btn.querySelector('i'), txt = btn.querySelector('span:last-child'), t0 = performance.now(), D = kind === 'erba' ? 1500 : 2000; let raf = 0, over = false; if (txt) txt.textContent = 'Sto rollando…';
      const end = ok => { if (over) return; over = true; cancelAnimationFrame(raf); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (ok && canJoint(kind)) { const [from, to, name] = JOINT[kind]; state[from]--; state.papers--; state.filters--; state[to]++; save(); refreshHud(); ctx.audio?.play?.('door', .2); done(`Joint di ${name} pronto: ${kind === 'erba' ? 'bella cicciona, tirata a cono' : 'lungo e sottile, cartina marrone'}.`); } else done('Hai mollato troppo presto: non hai sprecato niente.'); }, up = () => end(false);
      const step = now => { const k = Math.min(1, (now - t0) / D); if (bar) bar.style.width = k*100 + '%'; if (!btn.isConnected || k >= 1) end(k >= 1); else raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); addEventListener('pointerup', up); addEventListener('pointercancel', up); });
  }
  function lightJoint(kind) {
    const to = JOINT[kind]?.[1]; if (!to || state[to] < 1) return false; state[to]--; save(); refreshHud(); smokeFx(kind === 'erba' ? 20 : 26, kind);
    const info = high.take(kind), nm = kind === 'erba' ? 'erba' : 'hashish';
    ctx.audio?.play?.('door', .25);
    say(info?.capped ? `Stai esagerando con ${kind === 'erba' ? 'l’erba' : 'l’hashish'}: l’effetto non sale più, solo il “troppo”.` : info?.dose > 1 ? `Ancora ${nm}: l’effetto sale (${info.dose}ª canna).` : kind === 'erba' ? 'Ti accendi la canna d’erba…' : 'Ti accendi la canna di hashish…');
    return true;
  }
  function drawShop() {
    if (!openShopRef) return;
    shop.innerHTML = `<h2>${openShopRef.name}</h2><p class="tc-sub">Tabaccheria · Portafoglio: <b>${money()}</b></p>
      ${PRODUCTS.map(p => `<div class="tc-row"><span><b>${p.name}</b> <small>€${p.price.toFixed(2).replace('.', ',')}</small></span><button class="tc-btn" data-buy="${p.id}">Compra</button></div>`).join('')}
      <p class="tc-msg">${shopMsg}</p><div class="tc-foot"><span class="tc-sub">Hai: cartine ${state.papers}, filtri ${state.filters}</span><button id="shop-close">Chiudi</button></div>`;
    shop.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => buy(b.dataset.buy));
    shop.querySelector('#shop-close').onclick = () => closePanels();
  }
  function buy(id) {
    const p = PRODUCTS.find(q => q.id === id); if (!p) return;
    if (Number.isFinite(state.money)) { if (state.money + 1e-6 < p.price) { shopMsg = 'Non hai abbastanza soldi.'; drawShop(); return; } state.money = Math.round((state.money - p.price) * 100) / 100; }
    state[id] = (state[id] || 0) + 1; shopMsg = `Comprato: ${p.name}`; save(); drawShop(); drawInv(); ctx.audio?.play?.('door', .3);
  }
  function openShop(s) { openShopRef = s; shopMsg = ''; inv.hidden = true; shop.hidden = false; drawShop(); document.exitPointerLock?.(); }
  function openInv() { msg = ''; shop.hidden = true; inv.hidden = false; drawInv(); document.exitPointerLock?.(); }
  function closePanels() { inv.hidden = true; shop.hidden = true; openShopRef = null; }
  toolBtn.addEventListener('click', e => { e.preventDefault(); inv.hidden ? openInv() : closePanels(); });
  addEventListener('keydown', e => { if (e.code === 'KeyI' && !e.metaKey && !e.ctrlKey && !e.altKey) { if (e.target.tagName !== 'INPUT') { e.preventDefault(); inv.hidden && shop.hidden ? openInv() : closePanels(); } } else if (e.code === 'Escape') closePanels(); });

  // ---- smoking visual: a cigarette in front of the camera and a few drifting puffs
  const smoking = smokingView(camera), smokeGroup = smoking.group;
  const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(245,245,245,.75)'); gr.addColorStop(.55, 'rgba(225,225,225,.35)'); gr.addColorStop(1, 'rgba(220,220,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  const puffs = Array.from({ length: 26 }, () => { const m = new THREE.SpriteMaterial({ map: puffTex, transparent: true, opacity: 0, depthWrite: false }); const s = new THREE.Sprite(m); s.visible = false; scene.add(s); return { s, life: 0, vy: 0, vx: 0, vz: 0, size: 0 }; });
  let smokingT = 0, smokeEmit = 0, smokeElapsed = 0; const emberPos = new THREE.Vector3();
  function smoke() {
    if (ctx.handsBusy) { msg = 'Hai le mani occupate.'; drawInv(); return; }
    if (state.rolled < 1) { msg = 'Non hai sigarette rollate.'; drawInv(); return; }
    state.rolled--; save(); msg = 'Ti accendi una sigaretta…'; drawInv(); ctx.food?.away(); smokingT = 14; smokeElapsed = 0; smokeEmit = 0; smoking.show('cig'); smokeGroup.visible = true; ctx.audio?.play?.('lighter', .8);
  }
  function smokeFx(seconds = 18, kind = 'cig') { if (ctx.handsBusy) return; ctx.food?.away(); smoking.show(kind); smokingT = seconds; smokeElapsed = 0; smokeEmit = 0; smokeGroup.visible = true; }
  function refreshHud() { drawInv(); hudText(); }

  // ---- the tobacconists: built into the ground-floor bays of existing buildings (under the porticoes where possible)
  const shops = [];
  const withGround = (mesh, base) => { const g = mesh.geometry, n = g.attributes.position.count, a = new Float32Array(n); a.fill(NONE + base); g.setAttribute('aGround', new THREE.BufferAttribute(a, 1)); mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };
  function tabacchiTexture(name) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 200; const g = c.getContext('2d');
    g.fillStyle = '#f3ead7'; g.fillRect(0, 0, 1024, 200); g.strokeStyle = '#1e2a4a'; g.lineWidth = 10; g.strokeRect(8, 8, 1008, 184);
    g.fillStyle = '#131313'; g.fillRect(26, 30, 140, 140); g.fillStyle = '#ffd21e'; g.font = '900 122px Helvetica,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T', 96, 104);
    g.fillStyle = '#1e2a4a'; g.font = '800 84px Helvetica,Arial,sans-serif'; g.textAlign = 'left'; g.fillText('TABACCHERIA', 196, 88, 800);
    g.fillStyle = '#b03424'; g.font = '700 29px Helvetica,Arial,sans-serif'; g.fillText(name.toUpperCase() + ' · SALI E TABACCHI', 200, 158, 790);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  let tLogo = null; function tLogoTexture() {
    if (tLogo) return tLogo; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#131313'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#f3ead7'; g.lineWidth = 8; g.strokeRect(4, 4, 120, 120); g.fillStyle = '#ffd21e'; g.font = '900 96px Helvetica,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T', 66, 68);
    return tLogo = new THREE.CanvasTexture(c);
  }
  let floorTex = null; function floorTexture() {
    if (floorTex) return floorTex; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#e7dcc6'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#b9a98f'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
    g.strokeStyle = '#00000022'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); g.strokeRect(64, 64, 64, 64); g.strokeRect(64, 0, 64, 64); g.strokeRect(0, 64, 64, 64);
    floorTex = new THREE.CanvasTexture(c); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.colorSpace = THREE.SRGBColorSpace; return floorTex;
  }
  // A tobacconist built INTO a building: flush storefront on the real facade, an open door on the street and the shop room inside.
  // Local frame: origin on the wall plane, +z points into the building, so the storefront sits on z = 0 and the room behind it.
  function windowTexture(name) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 400; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 400); gr.addColorStop(0, '#ffe6b8'); gr.addColorStop(1, '#d9a968'); g.fillStyle = gr; g.fillRect(0, 0, 512, 400);
    g.fillStyle = '#fff3d6'; g.fillRect(36, 18, 150, 10); g.fillRect(300, 18, 150, 10);
    for (let r = 0; r < 4; r++) { g.fillStyle = '#7b5b3e'; g.fillRect(24, 86 + r * 72, 464, 9); for (let k = 0; k < 13; k++) { g.fillStyle = PACKS[(r * 5 + k * 3) % PACKS.length]; g.fillRect(32 + k * 35, 46 + r * 72, 26, 38); g.fillStyle = '#ffffff55'; g.fillRect(36 + k * 35, 50 + r * 72, 18, 8); } }
    g.fillStyle = '#5a3c28'; g.fillRect(0, 330, 512, 70); g.fillStyle = '#e8dcc4'; g.font = '700 24px Helvetica,Arial,sans-serif'; g.textAlign = 'center'; g.fillText('TABACCHERIA · ' + name.toUpperCase(), 256, 372, 480);
    g.fillStyle = '#ffffff22'; g.beginPath(); g.moveTo(40, 0); g.lineTo(180, 0); g.lineTo(80, 400); g.lineTo(-60, 400); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function buildShop(i, wallX, wallZ, nx, nz, shopName) {
    const name = shopName || NAMES[i], W = 3.3, D = 2.5, H = 2.75, yaw = Math.atan2(nx, nz), base = geo.height?.(wallX, wallZ) ?? 0, g = new THREE.Group(); g.position.set(wallX, 0, wallZ); g.rotation.y = yaw; scene.add(g);
    const counterC = COUNTERS[(i * 3) % COUNTERS.length], lightC = i % 3 ? '#ffe8c2' : '#eef3ff', trim = i % 2 ? '#5c3d2a' : '#3d2f27', ext = ['#e3d2b2', '#dcc3a0', '#e7d9bf', '#d3b894', '#e0c9ae', '#d8c7ae'][i % 6];
    const c0 = Math.cos(yaw), s0 = Math.sin(yaw), wp = (lx, lz) => [wallX + lx * c0 + lz * s0, wallZ - lx * s0 + lz * c0], local = (x, z) => [((x - wallX) * c0 - (z - wallZ) * s0), ((x - wallX) * s0 + (z - wallZ) * c0)];
    const doorL = .16, doorR = 1.2, dCtr = (doorL + doorR) / 2, winL = -1.52, winR = -.18, winY0 = .78, winY1 = 2.22, topY = 2.52;
    const matsShell = new Map(), matsRoom = new Map(); let target = g;
    const M=c=>{if(c?.isMaterial)return c;const cache=target===g?matsShell:matsRoom;let m=cache.get(c);if(!m){const k=c===trim||c===counterC||c==='#7b5b3e'||c==='#7a5a3c'?'wood':c==='#e6ddcc'?'marble':'plaster';cache.set(c,m=material(k,c));m.userData.surface=k;}return m;};
    const T = (m) => { const n = m.geometry.attributes.position.count, a = new Float32Array(n); a.fill(NONE + base); m.geometry.setAttribute('aGround', new THREE.BufferAttribute(a, 1)); return m; };
    const box = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(w,h,d),mat.userData.surface),mat);m.position.set(x,y,z);T(m); m.receiveShadow = true; target.add(m); return m; };
    const plane = (w, h, x, y, z, mat, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); T(m); target.add(m); return m; };

    // ---- wooden shop front; the wall behind its openings is really cut away (lib/openings.js)
    const HD = 2.18, [paint, dk, bg] = [['#2f4a3a', '#1c2f25', '#1d3326'], ['#5a2a26', '#3a1917', '#421b18'], ['#2b3a55', '#1a2438', '#1b2740'], ['#6a4a31', '#41301f', '#33231a'], ['#3f4a45', '#272f2c', '#232b28']][i % 5];
    shopFront(g, { u0: -W/2 - .2, u1: W/2 + .2, top: topY, door: [doorL, doorR, HD], wins: [[winL, winR, winY0, winY1]], paint, dark: dk, out: -1, base, signH: .52, hinge: 1, sign: signTexture('TABACCHERIA', name.replace(/^Tabaccheria /, '') + ' · Sali e Tabacchi · Valori Bollati', { bg }) });
    // the black T of the state monopoly, on a bracket so that it is seen walking along the wall
    { const a = W/2 + .3; box(.03, .03, .5, a, 3.32, -.26, M('#2a2a2c')); box(.05, .62, .44, a, 2.98, -.29, M('#15171c')); for (const q of [-1, 1]) plane(.42, .6, a + q*.027, 2.98, -.29, new THREE.MeshBasicMaterial({ map: tLogoTexture() }), q*Math.PI/2); }
    // from far away the openings show a painted view of the shelves instead of the room
    const closedDoor = new THREE.Group(); closedDoor.userData.own = true; g.add(closedDoor); target = closedDoor; { const view = new THREE.MeshBasicMaterial({ map: windowTexture(name) }); plane(winR - winL, winY1 - winY0, (winL + winR)/2, (winY0 + winY1)/2, -.012, view, Math.PI); plane(doorR - doorL, topY, dCtr, topY/2, -.012, new THREE.MeshBasicMaterial({ color: '#7d6448' }), Math.PI); } target = g;

    // ---- the room inside the building: floor, walls with a real doorway, ceiling
    const roomG = new THREE.Group(); roomG.userData.own = true; g.add(roomG); target = roomG;
    const Z0 = .1, Z1 = Z0 + D, ZC = (Z0 + Z1) / 2;
    {const ft=material('terrazzo',i%3===0?'#aaa396':i%3===1?'#c5b5a8':'#aaa99e');const pg=plane(W,D,0,.065,ZC,ft,0,-Math.PI/2);const uv=pg.geometry.attributes.uv;for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*W,uv.getY(j)*D);}
    box(.14, H, D + .2, -W / 2 - .07, H / 2, ZC, M(ext)); box(.14, H, D + .2, W / 2 + .07, H / 2, ZC, M(ext)); box(W + .28, H, .14, 0, H / 2, Z1 + .07, M(ext));
    box(winL + W/2 + .14, H, .12, (winL - W/2 - .14)/2, H/2, .06, M(ext)); box(doorL - winR, H, .12, (doorL + winR)/2, H/2, .06, M(ext)); box(winR - winL, winY0, .12, (winL + winR)/2, winY0/2, .06, M(ext)); box(winR - winL, H - winY1, .12, (winL + winR)/2, (winY1 + H)/2, .06, M(ext));
    box(W / 2 + .14 - doorR, H, .12, (doorR + W / 2 + .14) / 2, H / 2, .06, M(ext));
    box(doorR - doorL, H - topY, .12, dCtr, (topY + H)/2, .06, M(ext));
    box(W + .28, .08, D + .22, 0, H + .04, ZC, M('#efe7d8'));
    plane(1.3, .34, 0, H - .02, ZC, new THREE.MeshBasicMaterial({ color: lightC, side: THREE.DoubleSide }), 0, Math.PI / 2);
    for (const x of [-.8, .8]) { box(.05, .05, D - .9, x, H - .05, ZC, M('#3a3a3c')); for (let k = 0; k < 4; k++) box(.09, .1, .09, x, H - .12, Z0 + .6 + k*.45, new THREE.MeshBasicMaterial({ color: '#fff3d8' })); }
    // door mat and the inside face of the entrance
    box(.9, .02, .5, dCtr, .08, .5, M('#5a3c28'));
    // Two distinct retail layouts alternate with the frontage. Colour and
    // cabinet finish use the local shop palette; stock uses labelled packs.
    const BZ=Z1-.15, shelfColor=i%3===0?'#6a5a44':i%3===1?'#857969':'#5f6b66';
    const cabinet=material('wood',shelfColor),trimMat=material('wood',trim),topMat=material('marble',i%3===0?'#e7e0d4':i%3===1?'#aa9c88':'#c3c0b9',{roughness:.48});
    box(1.86,.92,.3,-.54,.46,BZ,cabinet);box(1.91,.055,.34,-.54,.948,BZ,topMat);
    // lower cabinet doors, handles and shadow gaps
    for(let k=0;k<3;k++){const x=-1.16+k*.62;box(.58,.8,.05,x,.47,BZ-.177,trimMat);box(.055,.016,.045,x+.18,.58,BZ-.218,M('#a29a8b'));}
    for(const x of [-1.47,.38])box(.065,1.66,.25,x,1.78,BZ-.03,trimMat);
    box(1.84,.06,.25,-.54,2.61,BZ-.03,trimMat);
    for(let k=0;k<4;k++){const y=1.28+k*.365;box(1.8,.046,.255,-.55,y,BZ-.03,cabinet);box(1.8,.028,.03,-.55,y+.019,BZ-.17,M('#bdb5a8'));}
    const packsMat=new THREE.MeshStandardMaterial({map:packageAtlas(),roughness:.69});
    // Packet dimensions vary by product, and the same atlas is shared across stores.
    for(let k=0;k<4;k++)for(let j=0;j<12;j++){if((k*13+j+i)%17===0)continue;const ix=(i*3+k*5+j)%16,h=ix<8?.17:.115;const pack=new THREE.Mesh(packageGeometry(.096,h,.052,ix),packsMat);pack.position.set(-1.36+j*.144,1.306+k*.365+h/2,BZ-.128);T(pack);roomG.add(pack);if(ix%4===0){const double=new THREE.Mesh(packageGeometry(.096,h,.052,ix),packsMat);double.position.copy(pack.position);double.position.z+=.063;T(double);roomG.add(double);}}
    // Main counter has a panelled face, recessed toe kick, working side and
    // a glazed display case with visible packaged stock, not an empty cube.
    const C0=-1.5,C1=.35,CX=(C0+C1)/2,CW=C1-C0,CZ=i%2?1.50:1.55;
    box(CW,.94,.46,CX,.49,CZ,cabinet);box(CW+.08,.06,.55,CX,1.016,CZ,topMat);
    box(CW,.07,.38,CX,.08,CZ,M('#3d3c35'));for(let k=0;k<3;k++){const x=C0+(k+.5)*CW/3;box(CW/3-.055,.78,.045,x,.52,CZ-.25,trimMat);box(CW/3-.11,.67,.025,x,.52,CZ-.281,cabinet);}
    box(.32,.08,.28,-1.0,1.095,CZ,M('#404642'));box(.21,.25,.055,-1.0,1.225,CZ+.03,M('#333a3c'));const screen=new THREE.MeshBasicMaterial({color:'#738a88'});plane(.174,.18,-1,1.24,CZ-.006,screen,Math.PI);
    const gy=1.16,gx=-.27,gz=CZ,gW=.48,gD=.30,frame=material('wood','#6d6251');box(gW,.035,gD,gx,1.055,gz,frame);box(gW,.025,gD,gx,1.31,gz,frame);
    for(const dx of [-gW/2,gW/2])for(const dz of [-gD/2,gD/2])box(.018,.28,.018,gx+dx,1.18,gz+dz,frame);
    const glass=new THREE.MeshPhysicalMaterial({color:'#edf3f0',transparent:true,opacity:.13,roughness:.15,metalness:0,depthWrite:false,side:THREE.DoubleSide});
    plane(gW,.245,gx,1.18,gz-gD/2-.003,glass,Math.PI);for(const dx of [-gW/2,gW/2])plane(gD,.245,gx+dx,1.18,gz,glass,Math.PI/2);
    for(let k=0;k<3;k++){const p=new THREE.Mesh(packageGeometry(.075,.115,.045,(i+k+7)%16),packsMat);p.position.set(gx-.15+k*.15,1.13,gz-.08);T(p);roomG.add(p);}
    // A compact side cabinet leaves enough clear space around the counter.
    if(i%2===0){box(.28,1.15,.42,1.41,.575,2.26,cabinet);box(.31,.045,.45,1.41,1.16,2.26,topMat);for(let k=0;k<3;k++){const p=new THREE.Mesh(packageGeometry(.09,.12,.038,(k+i+8)%16),packsMat);p.position.set(1.41-.055,1.25+k*.015,2.38-k*.13);T(p);roomG.add(p);}}
    else{box(.24,1.6,.38,1.505,.8,2.3,cabinet);for(let k=0;k<4;k++){box(.24,.035,.38,1.505,.4+k*.36,2.3,trimMat);const p=new THREE.Mesh(packageGeometry(.08,.14,.045,(k+i)%16),packsMat);p.position.set(1.43,.49+k*.36,2.27);T(p);roomG.add(p);}}
    for(const x of [-W/2+.065,W/2-.065])box(.055,.12,D-.06,x,.125,ZC,trimMat);box(W-.13,.12,.055,0,.125,Z1-.02,trimMat);
    // Detailed signage and business-hours plaque next to the till.
    plane(.31,.31,-W/2+.035,1.78,1.15,new THREE.MeshBasicMaterial({map:tLogoTexture()}),Math.PI/2);
    const plaque=document.createElement('canvas');plaque.width=256;plaque.height=192;const pg=plaque.getContext('2d');pg.fillStyle='#eee8db';pg.fillRect(0,0,256,192);pg.strokeStyle='#4b4d45';pg.lineWidth=6;pg.strokeRect(4,4,248,184);pg.fillStyle='#41463d';pg.textAlign='center';pg.font='600 25px Georgia';pg.fillText('TABACCHERIA',128,42);pg.font='18px sans-serif';pg.fillText('ORARIO',128,80);pg.fillText('8.00 – 19.30',128,110);pg.fillText('CHIUSO DOMENICA',128,151);const pt=new THREE.CanvasTexture(plaque);pt.colorSpace=THREE.SRGBColorSpace;plane(.3,.225,-.95,2.37,.13,new THREE.MeshBasicMaterial({map:pt}),0);
    target = g;

    // ---- collision: room box with a gap at the doorway, counter, racks; the building wall is opened at the door
    addLightRoom((lx, lz) => [wallX + lx * c0 + lz * s0, wallZ - lx * s0 + lz * c0], -W / 2 - .1, W / 2 + .1, .03, D + .15, -.3, 3.6, 'cosy', { window: [0, -1] });
    geo.walkIn.push((x, z) => { const dx = x - wallX, dz = z - wallZ, lx = dx * c0 - dz * s0, lz = dx * s0 + dz * c0; return lx > -W / 2 - .1 && lx < W / 2 + .1 && lz > -.05 && lz < D + .15; });
    const wall = (ax, az, bx, bz) => geo.addWall(wp(ax, az), wp(bx, bz));
    wall(-W / 2 - .14, .04, -W / 2 - .14, Z1 + .14); wall(W / 2 + .14, .04, W / 2 + .14, Z1 + .14); wall(-W / 2 - .14, Z1 + .14, W / 2 + .14, Z1 + .14);
    wall(-W / 2 - .14, .04, doorL, .04); wall(doorR, .04, W / 2 + .14, .04); wall(doorL, -.15, doorL, .1); wall(doorR, -.15, doorR, .1);
    wall(C0,CZ-.255,C1,CZ-.255);wall(C0,CZ+.255,C1,CZ+.255);wall(C0,CZ-.255,C0,CZ+.255);wall(C1,CZ-.255,C1,CZ+.255);geo.addPost(...wp(1.48,2.27),.21);geo.addWall(wp(-1.48,BZ-.22),wp(.4,BZ-.22));
    { const dw = wp(dCtr, 0);
      for (const w of [...geo.walls.near(dw[0], dw[1], 2.8)]) { if (!w.building || w.off) continue; const la = local(w.a[0], w.a[1]), lb = local(w.b[0], w.b[1]); if (Math.abs(la[1]) > .75 || Math.abs(lb[1]) > .75) continue;
        const lo = Math.min(la[0], lb[0]), hi = Math.max(la[0], lb[0]); if (hi <= doorL || lo >= doorR) continue; const zW = (la[1] + lb[1]) / 2; w.off = true;
        if (lo < doorL - .02) geo.addWall(wp(lo, zW), wp(doorL, zW), w.kind, w.building); if (hi > doorR + .02) geo.addWall(wp(doorR, zW), wp(hi, zW), w.kind, w.building); } }

    lampLit(roomG); merge(roomG); merge(g); merge(closedDoor); roomG.visible = false;
    const room = addRoom({ x: wallX, z: wallZ, yaw, base, out: -1, W, D: D + .2, w0: -.55, w1: D + .1, holes: [[doorL, doorR, -.4, topY], [winL, winR, winY0, winY1]], set(o) { roomG.visible = o; closedDoor.visible = !o; } });

    const counter=wp(-.5,1.04),clerkAt=wp(-.55,2.02);
    const shop = { i, name, x: wp(dCtr, -.4)[0], z: wp(dCtr, -.4)[1], wallX, wallZ, nx, nz, yaw, cc: c0, ss: s0, W, D, doorL, doorR, g, closedDoor, room, counter, base, clerkAt, doorState: 'far', clerk: null,
      rect: [[-W / 2 - .2, -.1], [W / 2 + .2, -.1], [W / 2 + .2, Z1 + .14], [-W / 2 - .2, Z1 + .14]].map(q => wp(q[0], q[1])) };
    return shop;
  }
  // Search for a suitable bay in an existing building near an anchor: portico bays first, then street walls.
  function findBays(ax, az) {
    const out = [], maxD = 150;
    for (const [key, t] of ctx.tiles.subs) {
      for (const s of t.s) {
        if (!s.cov || !s.p || s.p.length < 2) continue;
        for (let k = 1; k < s.p.length; k++) { const a = s.p[k - 1], b = s.p[k], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .5) continue;
          const tx = dx / L, tz = dz / L, nx = tz, nz = -tx;
          for (let d = 2; d < L; d += 4.5) { const px = a[0] + tx * d, pz = a[1] + tz * d, da = Math.hypot(px - ax, pz - az); if (da > maxD || geo.inBuilding(px, pz)) continue; out.push({ px, pz, tx, tz, nx, nz, da }); } }
      }
    }
    out.sort((a, b) => a.da - b.da); return out;
  }
  function tryBay(b, width = 3.3, D = 2.5) {
    for (const side of [1, -1]) { const nx = b.nx * side, nz = b.nz * side; let wall = 0;
      for (let d = .9; d <= 5.2; d += .12) { const qx = b.px + nx * d, qz = b.pz + nz * d; if (geo.inBuilding(qx, qz)) { wall = d; break; } }
      if (!wall) continue; const d0 = wall - .08, wx = b.px + nx * d0, wz = b.pz + nz * d0; if (geo.inBuilding(wx, wz)) continue;
      // the wall must run along the shop width, and the room must fit completely inside the building behind the facade
      const inB = (t, dp) => { const X = wx + b.tx * t + nx * dp, Z = wz + b.tz * t + nz * dp; return !!geo.inBuilding(X, Z) && geo.ceiling(X, Z) === Infinity; };
      let ok = true; for (const t of [-width / 2 + .1, -width / 4, 0, width / 4, width / 2 - .1]) if (!inB(t, .28)) { ok = false; break; }
      if (!ok) continue;
      for (let dp = .4; dp <= D + .2 && ok; dp += .3) for (const t of [-width / 2, -width / 4, 0, width / 4, width / 2]) if (!inB(t, dp)) { ok = false; break; }
      if (!ok) continue;
      // and the pavement in front must be open air
      for (let dp = .35; dp <= 1.1 && ok; dp += .35) for (const t of [-width / 2, 0, width / 2]) { const px = wx + b.tx * t - nx * dp, pz = wz + b.tz * t - nz * dp; if (geo.inBuilding(px, pz)) { ok = false; break; } }
      if (ok) return { x: wx, z: wz, nx, nz, tx: b.tx, tz: b.tz };
    }
    return null;
  }
  function findStreetBay(ax, az) {
    // street walls: the facade plane is found stepping from the street centre toward the building
    for (const [key, t] of ctx.tiles.subs) for (const s of t.s) {
      if (!s.p || s.p.length < 2) continue;
      for (let k = 1; k < s.p.length; k++) { const a = s.p[k - 1], b = s.p[k], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 5) continue; const tx = dx / L, tz = dz / L, nx = tz, nz = -tx;
        for (let d = 1; d < L; d += 5) { const px = a[0] + tx * d, pz = a[1] + tz * d; if (Math.hypot(px - ax, pz - az) > 95 || geo.inBuilding(px, pz)) continue; for (const side of [1, -1]) { const hit = tryBay({ px, pz, tx, tz, nx: nx * side, nz: nz * side }); if (hit) return hit; } } }
    }
    return null;
  }
  async function initShops() {
    await Promise.all(ANCHORS.map(([x, z]) => ctx.tiles.ensure(x, z, 110).catch(() => {})));
    for (let ai = 0; ai < ANCHORS.length && shops.length < 20; ai++) {
      const [ax, az] = ANCHORS[ai], bays = findBays(ax, az);
      // the shop by the two towers has its own bay in the front of Palazzo degli Strazzaroli (lib/places-ravegnana.js)
      let placed = NAMES[ai] === 'Tabaccheria Due Torri' ? { x: 272.4, z: -29.67, nx: -.9969, nz: -.0788 } : null;
      for (const b of bays) { if (placed) break; if (shops.some(s => Math.hypot(s.wallX - b.px, s.wallZ - b.pz) < 22)) continue; const hit = tryBay(b); if (hit) { if (shops.some(s => Math.hypot(s.wallX - hit.x, s.wallZ - hit.z) < 18) || Math.hypot(hit.x - ax, hit.z - az) > 150) continue; placed = hit; } }
      if (!placed) placed = findStreetBay(ax, az);
      if (placed) { shops.push(buildShop(shops.length, placed.x, placed.z, placed.nx, placed.nz, NAMES[ai])); if (shops.length % 4 === 0) await new Promise(r => setTimeout(r, 0)); }
    }
    if (shops.length < 20) console.warn('tobacconists placed:', shops.length);
  }
  initShops().catch(e => console.warn('tobacconists:', e.message));

  // ---- action to buy at the counter when inside a tobacconist
  const actIn = { label: '', dist: 0, run: () => {} };
  ctx.actions.push(() => {
    if (inv.hidden === false || shop.hidden === false || ctx.mode !== 'walk' || ctx.driver) return null;
    const P = ctx.player; let best = null, bd = 2.1;
    for (const s of shops) { const dx = P.x - s.wallX, dz = P.z - s.wallZ; if (Math.abs(dx) + Math.abs(dz) > 9) continue; const lx = dx * s.cc - dz * s.ss, lz = dx * s.ss + dz * s.cc; if (lx < -s.W / 2 || lx > s.W / 2 || lz < .12 || lz > s.D - .1) continue;
      const dc = Math.hypot(P.x - s.counter[0], P.z - s.counter[1]); if (dc < bd) { bd = dc; best = s; } }
    if (!best) return null; actIn.label = `Compra in Tabaccheria · ${best.name}`; actIn.dist = bd * .5; actIn.run = () => openShop(best); return actIn;
  });
  drawInv(); hudText(); ctx.tobacco = { canJoint, holdToRoll, lightJoint, shops, state, roll, smoke, smokeFx, say, stopSmoking() { smokingT = 0; smokeGroup.visible = false; }, get smoking() { return smokingT > 0; }, get puff() { return Math.pow(Math.max(0, Math.sin(smokeElapsed * 1.15)), 6); }, get kind() { return smoking.kind; }, save, refreshHud, openShop, openInv };

  // ---- per frame: culling, smoking animation, puffs
  let puffI = 0, clerkT = 0; const tmp = new THREE.Vector3(), lastCam = new THREE.Vector3(), drift = new THREE.Vector3();
  return dt => {
    const f = ctx.focus, cam = camera.position;
    const P = ctx.player;
    updateRooms(cam, dt);
    for (const s of shops) {
      const d=Math.hypot(s.x-cam.x,s.z-cam.z);s.g.visible=d<140; s.doorState = s.room.open && d < 24 ? 'in' : 'far';
      if(s.doorState==='in' && !s.clerk?.alive){s.clerk=ctx.people?.spawn?.({x:s.clerkAt[0],z:s.clerkAt[1],yaw:s.yaw,seed:.37+s.i*.02});s.clerk?.setPose('stand');}
      else if(s.doorState!=='in'&&s.clerk){s.clerk.remove();s.clerk=null;}
    }
    if (toastT > 0 && (toastT -= dt) <= 0) toast.hidden = true; high.update(dt); if (high.text !== lastHigh) { lastHigh = high.text; hudText(); }
    if (smokingT > 0) {
      smokingT -= dt; smokeElapsed += dt; const can = canConsume(ctx), out = ctx.outside; smokeGroup.visible = can && !out; smoking.animate(smokeElapsed); smokeEmit -= dt;
      // aboard something, seen from inside, the smoke travels along with the cabin and is soon gone; outside it comes off the figure and trails behind
      const aboard = !!ctx.driver && ctx.driver.kind !== 'walk' && !out, held = out ? ctx.riders?.thing?.position : null; drift.set(0, 0, 0); if (aboard && dt > 0) drift.copy(camera.position).sub(lastCam).divideScalar(dt); if (drift.lengthSq() > 2500) drift.set(0, 0, 0);
      if (smokeEmit <= 0) { const joint = smoking.kind !== 'cig'; smokeEmit = joint ? .09 : .16; const ember = smoking.ember; if (smokeGroup.visible || can && held) { if (held) tmp.copy(held).y += .02; else ember.getWorldPosition(tmp); const p = puffs[puffI++ % puffs.length]; p.s.position.copy(tmp); p.s.visible = true; p.life = (joint ? 3.6 : 2.6) + Math.random() * 1.6; p.size = joint ? .075 : .05; p.s.material.color.set(smoking.kind === 'erba' ? '#eef2e6' : smoking.kind === 'hash' ? '#d3d0d8' : '#ffffff'); p.vx = (Math.random() - .5) * .16 + drift.x; p.vy = .35 + Math.random() * .25; p.vz = (Math.random() - .5) * .16 + drift.z; if (aboard) { p.life = .7; p.size *= .6; } p.s.material.opacity = .55; } }
      if (smokingT <= 0) smokeGroup.visible = false;
    }
    lastCam.copy(camera.position);
    for (const p of puffs) { if (!p.s.visible) continue; p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; } p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt; p.vy += .05 * dt; p.size += dt * .14; p.s.scale.setScalar(p.size); p.s.material.opacity = Math.max(0, Math.min(.55, p.life * .22)); }
  };
}
