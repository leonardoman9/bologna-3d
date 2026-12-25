// POTATATO and PIZZA MAFIA, the two places of Via San Vitale (lib/sanvitale-data.js): a shop front painted on the wall
// under the portico, a counter that is a real obstacle and can be shoved, someone behind it, a queue, small tables with
// chairs one can sit on, and ordering (layers/food.js). Local frame of a spot: origin on the shop wall, +z out towards
// the street, +x to the reader's right; y is the height above the ground, as for everything outdoors.
import * as THREE from 'three';
import { SPOTS } from '../lib/sanvitale-data.js';
import { registerProp } from '../lib/indoor.js';
import { signTexture } from '../lib/shopfront.js';
import { sitting } from '../lib/sit.js';

export async function add(ctx) {
  const { scene, camera } = ctx;
  await Promise.all(SPOTS.map(s => ctx.tiles.ensure(s.x, s.z, 60).catch(() => {})));
  const S = sitting(ctx), mats = new Map();
  const mat = (color, o) => { const k = color + JSON.stringify(o || ''); let m = mats.get(k); if (!m) mats.set(k, m = new THREE.MeshLambertMaterial({ color, ...o })); return m; };
  const mesh = (geometry, material, x, y, z, parent) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d, material, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);
  const cyl = (r0, r1, h, material, x, y, z, parent, n = 14) => mesh(new THREE.CylinderGeometry(r0, r1, h, n), material, x, y, z, parent);
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const lit = [];                                                              // signs that glow after dark
  const board = (map, w, h, x, y, z, parent, glow = .9) => { const m = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0 }); lit.push([m, glow]); return mesh(new THREE.PlaneGeometry(w, h), m, x, y, z, parent); };

  const menuBoard = s => canvas(384, 480, (g, w, h) => {
    g.fillStyle = '#20241f'; g.fillRect(0, 0, w, h); g.strokeStyle = s.bg === '#f2b81c' ? s.bg : '#c4a05a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#f4ecd8'; g.textAlign = 'center'; g.font = '700 46px Georgia,serif'; g.fillText(s.id === 'mafia' ? 'LE PIZZE' : 'LE PATATE', w/2, 70);
    g.font = '30px Georgia,serif'; s.menu.forEach(([id, p], i) => { const y = 145 + i*78; g.textAlign = 'left'; g.fillText((ctx.food?.FOOD[id]?.name || id).replace('Cartoccio grande di patatine', 'Cartoccio grande'), 24, y, w - 48); g.textAlign = 'right'; g.fillStyle = '#f2c14a'; g.fillText('€ ' + p.toFixed(2).replace('.', ','), w - 24, y + 34); g.fillStyle = '#f4ecd8'; });
  });
  const window_ = s => canvas(512, 384, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6d494'); gr.addColorStop(1, '#9a6236'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff30'; for (let x = 0; x < w; x += 48) g.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += 48) g.fillRect(0, y, w, 2);
    if (s.id === 'mafia') { g.fillStyle = '#8c4a2c'; g.beginPath(); g.arc(150, 300, 125, Math.PI, 0); g.fill(); g.fillStyle = '#1c0d06'; g.beginPath(); g.arc(150, 300, 72, Math.PI, 0); g.fill(); g.fillStyle = '#ff8a2a'; g.beginPath(); g.ellipse(150, 292, 52, 20, 0, 0, 7); g.fill();
      g.fillStyle = '#c99a5a'; g.fillRect(300, 120, 190, 12); g.fillRect(300, 220, 190, 12); for (let i = 0; i < 4; i++) for (const y of [112, 212]) { g.fillStyle = '#e8c67e'; g.beginPath(); g.ellipse(322 + i*49, y, 22, 8, 0, 0, 7); g.fill(); g.fillStyle = '#c2321c'; g.fillRect(314 + i*49, y - 4, 16, 4); } }
    else { g.fillStyle = '#b9bfc2'; g.fillRect(50, 190, 300, 190); g.fillStyle = '#d9a32a'; g.fillRect(70, 200, 260, 40); g.strokeStyle = '#f5cf5a'; g.lineWidth = 9; for (let i = 0; i < 60; i++) { const x = 80 + (i*47) % 230, y = 150 + (i*29) % 70; g.beginPath(); g.moveTo(x, y + 45); g.lineTo(x + (i % 7 - 3)*5, y); g.stroke(); }
      for (let i = 0; i < 4; i++) { g.fillStyle = ['#c22a1e', '#f4ecd8', '#e8a21c', '#6a8a2a'][i]; g.fillRect(380, 90 + i*66, 54, 52); g.fillStyle = '#2b1d16'; g.font = '600 19px Georgia'; g.textAlign = 'left'; g.fillText(['ketchup', 'mayo', 'senape', 'pesto'][i], 440, 122 + i*66); } }
  });

  const spots = SPOTS.filter(s => !s.indoor).map((s, si) => {      // indoor: a place with a layer of its own
    const yaw = Math.atan2(s.o[0], s.o[1]), c = Math.cos(yaw), k = Math.sin(yaw);
    const wp = (u, d) => [s.x + u*c + d*k, s.z - u*k + d*c];                   // along the wall, out from it
    const front = new THREE.Group(); front.position.set(s.x, 0, s.z); front.rotation.y = yaw; scene.add(front);
    const wood = mat(s.id === 'mafia' ? '#1b1210' : '#8a1a12'), trim = mat(s.line === '#c22a1e' ? '#c22a1e' : '#f2b81c');
    box(3.9, 3.02, .03, wood, 0, 1.51, .025, front);
    board(window_(s), 2.0, 1.55, .05, 1.55, .048, front, .7); box(2.14, .07, .09, trim, .05, 2.36, .06, front); box(2.14, .07, .09, trim, .05, .76, .06, front);
    board(menuBoard(s), .72, .9, -1.45, 1.72, .048, front, .5);
    box(.8, 2.3, .05, mat('#2a1c14'), 1.5, 1.15, .045, front); box(.06, .06, .08, mat('#c4a05a'), 1.22, 1.08, .08, front);
    const sign = signTexture(s.name, s.sub, { bg: s.bg, fg: s.fg, line: s.line, w: 1536, h: 256 });
    board(sign, 3.4, .56, 0, 2.72, .06, front);
    // over the arches, to be read from the street; and hanging under the portico, to be read walking along it
    const streetSign = board(sign, 3.3, .55, 0, 4.98, s.depth + .09, front); box(3.4, .62, .05, wood, 0, 4.98, s.depth + .05, front); streetSign.renderOrder = 1;
    for (const side of [-1, 1]) { const hang = board(signTexture(s.name, '', { bg: s.bg, fg: s.fg, line: s.line, w: 768, h: 256 }), .95, .32, -2.05 + side*.022, 2.62, 1.35, front); hang.rotation.y = side*Math.PI/2; }
    box(.04, .36, .98, wood, -2.05, 2.62, 1.35, front); box(.015, .3, .015, mat('#2a2724'), -2.05, 2.95, 1.35, front);

    // ---- loose things: each its own prop, so that it can be shoved, carried and broken into
    const prop = (u, d, mass, build, turn = 0) => { const g = new THREE.Group(), [x, z] = wp(u, d); g.position.set(x, 0, z); g.rotation.y = yaw + turn; build(g); scene.add(g); return registerProp(ctx, g, { mass }); };
    const steel = mat('#c7cbcd'), stone = mat('#e8e2d4');
    const counter = prop(0, .82, 70, g => { box(2.1, .98, .42, wood, 0, .49, 0, g); box(2.2, .05, .52, stone, 0, 1.005, 0, g); box(2.1, .09, .02, trim, 0, .8, .22, g); box(2.1, .09, .02, trim, 0, .2, .22, g);
      board(signTexture(s.name, '', { bg: s.bg, fg: s.fg, line: s.line, w: 1024, h: 256 }), 1.5, .375, 0, .5, .225, g, .4); });
    if (s.id === 'mafia') for (const u of [-.72, -.05, .62]) prop(u, .82, .8, g => { cyl(.23, .23, .018, steel, 0, 1.04, 0, g, 24); cyl(.21, .21, .02, mat('#d9a55a'), 0, 1.058, 0, g, 24); cyl(.18, .18, .006, mat('#c2321c'), 0, 1.071, 0, g, 24); for (let i = 0; i < 6; i++) cyl(.032, .032, .006, mat(i % 3 || u < 0 ? '#f6efd8' : '#8a2a22'), Math.cos(i*1.05)*.11, 1.076, Math.sin(i*1.05)*.11, g, 10); });
    else {
      for (const u of [-.7, -.4]) prop(u, .86, .3, g => { cyl(.075, .035, .17, mat('#f2ead8'), 0, 1.115, 0, g); for (let i = 0; i < 9; i++) { const f = box(.016, .13, .016, mat('#eebc48'), Math.cos(i*2.4)*.036, 1.23, Math.sin(i*2.4)*.036, g); f.rotation.set(Math.sin(i)*.3, 0, Math.cos(i)*.3); } });
      ['#b8241a', '#f4efe2', '#e2a41c', '#5f7f28'].forEach((col, i) => prop(.25 + i*.17, .9, .4, g => { cyl(.04, .046, .17, mat(col), 0, 1.115, 0, g); cyl(.008, .022, .05, mat(col), 0, 1.224, 0, g); }));
    }
    prop(.82, .8, 1.2, g => { box(.26, .17, .24, mat('#2a2c2e'), 0, 1.115, 0, g); box(.2, .09, .012, mat('#7ec8a0', { emissive: '#2a6a48' }), 0, 1.23, -.05, g); });

    // ---- tables and chairs along the wall
    const seats = [], venue = S.venue({ name: s.name, menu: s.menu.map(([id, p]) => [null, p, id]) });
    for (const tu of s.tables) {
      const table = prop(tu, .5, 9, g => { cyl(.3, .3, .03, mat(s.id === 'mafia' ? '#efe6d4' : '#f2b81c'), 0, .745, 0, g, 24); cyl(.03, .03, .72, steel, 0, .37, 0, g, 8); cyl(.2, .22, .03, mat('#33302c'), 0, .018, 0, g); });
      for (const side of [-1, 1]) {
        const chair = prop(tu + side*.56, .5, 4, g => { box(.4, .045, .4, wood, 0, .455, 0, g); box(.38, .09, .035, wood, 0, .84, .19, g); for (const x of [-.17, .17]) { box(.032, .44, .032, steel, x, .22, -.17, g); box(.032, .86, .032, steel, x, .43, .19, g); } }, side*Math.PI/2);
        const [x, z] = wp(tu + side*.56, .5), [tx, tz] = wp(tu, .5);
        seats.push({ x, z, h: .48, yaw: Math.atan2(-(tx - x), -(tz - z)), venue, table: { x: tx, z: tz, top: .76, gone: () => !!table?.moved }, gone: () => !!chair?.moved, prop: chair });
      }
    }
    return { s, yaw, wp, counter, seats, door: wp(0, 1.25), folk: null };
  });
  S.add((x, z, feet, push) => { for (const p of spots) if (Math.abs(x - p.s.x) + Math.abs(z - p.s.z) < 14) for (const q of p.seats) push(q); });
  ctx.sanvitale = { spots: () => spots.map(p => ({ name: p.s.name, x: p.door[0], z: p.door[1], sub: p.s.address })) };
  ctx.shadowsDirty = true;

  // ---- people, only while the walker is near: who serves, the queue at the counter, somebody already eating
  const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
  function fill(p, i) {
    const h = ((ctx.time % 24) + 24) % 24, open = h >= 11 || h < 1.5, q = ctx.quality > 1 ? 1 : ctx.quality ? .65 : .4;
    p.folk = []; p.open = open; if (!open) return;
    const spawn = (u, d, at, pose, seed) => { const [x, z] = p.wp(u, d); if (ctx.sit?.mine(x, z)) return; const a = ctx.people?.spawn?.({ x, z, yaw: yawTo(x, z, ...p.wp(...at)), seed, age: 1 }); if (a) { a.setPose(pose); p.folk.push(a); } return a; };
    spawn(.15, .34, [.15, 3], 'stand', .37 + i*.21);
    const queue = [[-.35, 1.22], [.45, 1.24], [1.25, 1.2], [2.05, 1.18]];
    queue.slice(0, Math.max(2, Math.round(queue.length*q) - i)).forEach(([u, d], n) => spawn(u, d, n ? queue[n - 1] : [u, 0], n === 2 ? 'phone' : 'stand', 1.9 + i*1.3 + n*.57));
    const [seat] = p.seats; if (seat && !seat.prop?.moved && !ctx.sit?.mine(seat.x, seat.z)) { const a = ctx.people?.spawn?.({ x: seat.x, z: seat.z, yaw: seat.yaw, seed: 4.2 + i, age: 1 }); if (a) { a.setPose('sit'); p.folk.push(a); } }
  }
  const empty = p => { for (const a of p.folk || []) a.remove(); p.folk = null; };

  // ---- ordering
  const css = document.createElement('style'); css.textContent = `
#sv-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(360px, calc(100vw - 28px)); max-height: 82vh; overflow: auto; padding: 16px 18px 14px; }
#sv-panel[hidden] { display: none; } #sv-panel h2 { margin: 0; font-size: 20px; color: #a8432a; } #sv-panel p { margin: 3px 0 10px; font-size: 13px; color: #6b5748; }
#sv-panel .cf { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; }
#sv-panel button { border: 0; border-radius: 6px; padding: 7px 12px; background: #a8432a; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'sv-panel'; panel.hidden = true; document.body.append(panel); panel.addEventListener('pointerdown', e => e.stopPropagation());
  const close = () => { panel.hidden = true; };
  function open(p) {
    const s = p.s, F = ctx.food?.FOOD || {};
    panel.innerHTML = `<h2>${s.name}</h2><p>${s.address} · al banco</p>${s.menu.map(([id, price]) => `<div class="cf"><span>${F[id]?.name || id} · €${price.toFixed(2).replace('.', ',')}</span><button data-buy="${id}">Ordina</button></div>`).join('')}<p></p><button data-close>Chiudi</button>`;
    for (const e of panel.querySelectorAll('[data-buy]')) e.onclick = () => {
      const id = e.dataset.buy, price = s.menu.find(q => q[0] === id)[1]; if (!ctx.food) return;
      const msg = ctx.food.buy(id, price); close(); if (!ctx.food.hold(id)) return ctx.tobacco?.say?.(msg);
      ctx.audio?.play?.('door', .15); ctx.tobacco?.say?.(`${F[id].name}: ecco a te. Premi B per mangiare o bere.`);
    };
    panel.querySelector('[data-close]').onclick = close; panel.hidden = false; document.exitPointerLock?.();
  }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) close(); });
  const act = { label: '', dist: 0, run: () => {} };
  ctx.actions.push(() => {
    if (!panel.hidden || ctx.mode !== 'walk' || ctx.driver) return null;
    const P = ctx.player;
    for (const p of spots) { const d = Math.hypot(P.x - p.door[0], P.z - p.door[1]); if (d > 1.8 || p.counter?.moved) continue;
      const h = ((ctx.time % 24) + 24) % 24; if (h < 11 && h >= 1.5) return null;
      act.label = `Ordina al banco · ${p.s.name}`; act.dist = d*.6; act.run = () => open(p); return act; }
    return null;
  });

  let slow = 0;
  return dt => {
    if ((slow -= dt) > 0) return; slow = .4;
    for (const [m, g] of lit) m.emissiveIntensity = (ctx.uniforms?.uNight.value || 0)*g;
    spots.forEach((p, i) => { const d = Math.hypot(p.s.x - camera.position.x, p.s.z - camera.position.z); if (!p.folk && d < 70) fill(p, i); else if (p.folk && d > 95) empty(p); });
  };
}
