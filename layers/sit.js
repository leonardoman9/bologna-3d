// What one does once sitting (lib/sit.js): order, eat and drink what is on the table, read the paper, use the phone,
// talk to whoever is next to you. Also the seats of the open street: the city's own chairs and benches.
import * as THREE from 'three';
import { sitting } from '../lib/sit.js';
import { makeSitBody } from '../lib/sit-body.js';
import { makePaper } from '../lib/sit-paper.js';
import { foodView } from '../lib/food-view.js';

const STREET_MENU = [['Caffè', 1.4, 'caffe'], ['Cappuccino', 1.8, 'cappuccino'], ['Spritz', 5, 'spritz'], ['Acqua', 1.5, 'acqua'], ['Birra media', 5, 'birramedia'], ['Panino', 5.5, 'panino'], ['Tagliere', 10, 'tagliere']];
const CHAT = [
  ['Scusi, è libero il giornale?', '«Prenda pure, tanto ho letto solo il titolo.»'],
  ['Che si dice oggi?', '«Che il caffè è aumentato. E che pioverà, forse.»'],
  ['Viene spesso qui?', '«Da quando mi tengono il posto. Cioè mai.»'],
  ['Si sta bene, seduti.', '«Alzarsi è la parte difficile.»'],
  ['Cosa mi consiglia?', '«Quello che ha preso il tavolo di là. Sembravano contenti.»'],
];

export async function add(ctx) {
  const S = sitting(ctx), { scene, camera } = ctx, body = makeSitBody(scene);
  const H = (x, z) => ctx.geo.height?.(x, z) ?? 0;

  // ---------------------------------------------------------------- the street: chairs and benches that are the city's own
  const bar = S.venue({ name: 'Caffè all’aperto', menu: STREET_MENU, paper: true }), bench = S.venue({ name: 'Panchina' });
  const street = new WeakMap(), chairs = [], things = [];
  const free = o => o.state === 0;
  function places(o) {
    let l = street.get(o); if (l) return l; const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
    if (o.type === 'bench') l = [-.45, .45].map(k => ({ x: o.x + c * k, z: o.z - s * k, h: .46, yaw: o.yaw, venue: bench, gone: () => !free(o) || !!(o.sitters & (k < 0 ? 1 : 2)) }));
    else {
      let table = null; for (const t of ctx.props.near?.(o.x, o.z, 1.3, things) || []) if (t.type === 'table' && free(t)) { table = t; break; }
      const venue = S.venueAt(o.x, o.z) || (table ? bar : bench);
      l = [{ x: o.x, z: o.z, floor: o.fl ? () => H(o.x, o.z) + o.fl : undefined, h: .47, yaw: table ? Math.atan2(-(table.x - o.x), -(table.z - o.z)) : o.yaw, venue, table: table && { x: table.x, z: table.z, top: .75, gone: () => !free(table) }, gone: () => !free(o) }];
    }
    street.set(o, l); return l;
  }
  S.add((x, z, feet, push) => { if (!ctx.props?.seatsNear || Math.abs(feet - H(x, z)) > 1) return; for (const o of ctx.props.seatsNear(x, z, 3.2, chairs)) for (const q of places(o)) push(q); });

  // ---------------------------------------------------------------- what is on screen while sitting
  const css = document.createElement('style'); css.textContent = `
#sit-look { position: fixed; left: 50%; bottom: calc(196px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 4; background: var(--paper, #f6ecda); color: var(--ink, #2b1d16); border: 0; border-radius: 9px; padding: 9px 16px; font: 600 15px/1.2 inherit; box-shadow: 0 2px 14px #0006; white-space: nowrap; cursor: pointer; }
#sit-look[hidden], #sit-bar[hidden], #sit-menu[hidden], #sit-say[hidden] { display: none; }
#sit-bar { position: fixed; left: 50%; bottom: calc(14px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 5; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; width: max-content; max-width: calc(calc(100vw / var(--ui, 1)) - 16px); }
#sit-bar button { border: 0; border-radius: 9px; padding: 8px 12px; background: #f6ecddf2; color: #2b1d16; font: 600 13.5px/1.2 inherit; box-shadow: 0 2px 12px #0005; cursor: pointer; } #sit-bar kbd { all: unset; font: 700 11px sans-serif; border: 1px solid #2b1d1666; border-radius: 4px; padding: 0 5px; margin-right: 7px; }
#sit-menu { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(360px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(80vh / var(--ui, 1)); overflow: auto; padding: 16px 18px 14px; }
#sit-menu h2 { margin: 0; font-size: 20px; color: #a8432a; } #sit-menu p { margin: 3px 0 10px; font-size: 13px; color: #6b5748; } #sit-menu div { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; }
#sit-menu button { border: 0; border-radius: 6px; padding: 7px 12px; background: #a8432a; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; }
#sit-say { position: fixed; left: 50%; top: 14%; transform: translateX(-50%); z-index: 5; max-width: min(520px, calc(calc(100vw / var(--ui, 1)) - 28px)); background: #1d1713e0; color: #fff6e8; border-radius: 10px; padding: 9px 15px; font-size: 15px; text-align: center; pointer-events: none; }`;
  document.head.append(css);
  const el = (tag, id) => { const e = document.createElement(tag); e.id = id; e.hidden = true; document.body.append(e); e.addEventListener('pointerdown', q => q.stopPropagation()); return e; };
  const look = el('button', 'sit-look'), row = el('div', 'sit-bar'), menu = el('div', 'sit-menu'), say = el('div', 'sit-say');
  const paper = makePaper();
  S.busy = () => paper.isOpen || !menu.hidden;
  let sayT = 0, queue = [];
  const tell = (text, t = 3.2) => { say.textContent = text; say.hidden = !text; sayT = t; };

  // ---------------------------------------------------------------- table service: the very same things that are held in hand
  const carrier = new THREE.Group(), serving = foodView(carrier);
  let order = null;                                  // { id, name, wait, object, step }
  function model(id, step, eaten) {
    serving.show(id, step); const root = carrier.children[0], thing = root.children[0]; root.remove(thing);
    const flat = /panino|piadina|tagliere|crescentina|cornetto|hamburger|doppio|patatine/.test(id);
    thing.position.set(0, 0, 0); thing.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0); thing.updateMatrixWorld(true);
    const g = new THREE.Group(), box = new THREE.Box3().setFromObject(thing), mid = box.getCenter(new THREE.Vector3()); thing.position.set(-mid.x, -box.min.y + (flat ? .008 : 0), -mid.z); g.add(thing);
    if (flat) { const m = new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: .35, emissive: '#f2efe8', emissiveIntensity: .12 }); m.userData.noTerrain = true; const plate = new THREE.Mesh(new THREE.CylinderGeometry(.13, .11, .012, 28), m); plate.position.y = .006; g.add(plate); if (eaten) g.remove(thing); }      // nothing left to eat: the bare plate stays
    g.traverse(o => { o.layers.enableAll(); if (o.isMesh) { o.renderOrder = 962; o.frustumCulled = false; } });
    return g;
  }
  // where on the table it lands: in front of the chair, a little to the right
  function spot(cur) {
    const s = cur.seat, t = s.table, d = Math.hypot(t.x - s.x, t.z - s.z), k = Math.min(.36, Math.max(.2, d - .3)) + .14, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    return [s.x - n * k + c * .015, cur.floor + t.top + .004, s.z - c * k - n * .015];
  }
  const unput = () => { if (order?.object) { scene.remove(order.object); order.object = null; } };
  function put(cur) {
    const step = order.done ? serving.steps(order.id) : ctx.tobacco?.state?.foodPart?.[order.id] || 0;
    unput(); order.step = step; order.object = model(order.id, step, order.done); order.object.position.set(...spot(cur)); scene.add(order.object);
  }
  const count = id => ctx.tobacco?.state?.food?.[id] || 0;
  function buy(cur, [label, price, id]) {
    closeMenu(); if (!ctx.food) return tell('Oggi il servizio è chiuso.');
    const name = label || ctx.food.FOOD[id].name;
    const had = count(id), answer = ctx.food.buy(id, price); if (count(id) <= had) return tell(answer);
    unput(); order = { id, name, wait: cur.seat.venue.service === 'banco' || !cur.seat.table ? .8 : 2.6, have: count(id) };
    tell(cur.seat.table ? `${name}: «Arriva subito.»` : `${name}: «Ecco a lei.»`);
  }
  function arrived(cur) {
    if (cur.seat.table && !cur.seat.table.gone?.()) { put(cur); tell(`${order.name} è sul tavolo. B per ${ctx.food.FOOD[order.id].drink ? 'bere' : 'mangiare'}.`); }
    else { ctx.food.hold(order.id); tell(`${order.name}. B per consumare.`); order = null; }
  }
  // B with something waiting on the table and empty hands: pick it up and take the first bite
  function consume() {
    if (!ctx.food) return false;
    if (order?.object && !order.done && ctx.food.held !== order.id && count(order.id) > 0) { if (!ctx.food.hold(order.id)) return false; unput(); ctx.food.bite(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- actions
  function openMenu() {
    const cur = S.current, v = cur?.seat.venue; if (!v?.menu) return tell('Qui non c’è servizio.');
    paper.close();
    const money = ctx.tobacco?.state?.money ?? Infinity, label = ([n, , id]) => n || ctx.food?.FOOD[id]?.name || id;
    menu.innerHTML = `<h2>${v.name}</h2><p>Ordina ${v.service === 'banco' ? 'al banco' : 'al tavolo'} · portafoglio: <b>${Number.isFinite(money) ? '€' + money.toFixed(2).replace('.', ',') : '∞'}</b></p>${v.menu.map((m, i) => `<div><span>${label(m)} · €${m[1].toFixed(2).replace('.', ',')}</span><button type="button" data-o="${i}">Ordina</button></div>`).join('')}<div><span></span><button type="button" data-x>Chiudi (Esc)</button></div>`;
    menu.querySelectorAll('[data-o]').forEach(b => b.onclick = () => buy(cur, v.menu[+b.dataset.o]));
    menu.querySelector('[data-x]').onclick = closeMenu; menu.hidden = false; document.exitPointerLock?.();
  }
  const closeMenu = () => { menu.hidden = true; };
  function read() { if (paper.isOpen) return paper.close(); closeMenu(); paper.open(); ctx.look?.(S.current.seat.yaw, -.5); }
  function phone() { paper.close(); closeMenu(); ctx.phone?.open?.(); }
  function neighbour() {
    const s = S.current.seat, floor = S.current.floor; let best = null, bd = 2.3;
    for (const p of ctx.people?.list || []) { if (!p.on || p.hidden || p.home) continue; const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < bd && d > .3 && Math.abs(H(p.x, p.z) + p.y - floor) < 1.2) { bd = d; best = p; } }
    return best;
  }
  function chat() {
    const p = neighbour(); if (!p) return tell('Non c’è nessuno abbastanza vicino per chiacchierare.');
    const [mine, theirs] = CHAT[Math.floor(Math.random() * CHAT.length)];
    tell(`Tu: ${mine}`, 2); queue = [[2, theirs, p]];
  }
  const ACTIONS = { KeyO: ['O', 'Ordina', openMenu], KeyB: ['B', 'Consuma', null], KeyG: ['G', 'Giornale', read], KeyP: ['P', 'Telefono', phone], KeyC: ['C', 'Chiacchiera', chat], KeyE: ['E', 'Alzati', () => S.stand()] };
  let shown = '';
  function drawRow() {
    const cur = S.current, list = [];
    if (cur) {
      if (cur.seat.venue?.menu) list.push('KeyO');
      if (order?.object && !order.done && ctx.food?.held !== order.id) list.push('KeyB');
      if (!cur.seat.film) list.push('KeyG');
      list.push('KeyP'); if (neighbour()) list.push('KeyC'); list.push('KeyE');
    }
    const key = list.join(); if (key === shown) return; shown = key; row.hidden = !list.length;
    row.innerHTML = list.map(k => `<button type="button" data-k="${k}"><kbd>${ACTIONS[k][0]}</kbd>${ACTIONS[k][1]}</button>`).join('');
    row.querySelectorAll('[data-k]').forEach(b => b.onclick = e => { e.stopPropagation(); if (b.dataset.k === 'KeyB') consume(); else ACTIONS[b.dataset.k][2](); });
  }

  S.onSit.push(cur => {
    const s = cur.seat, t = s.table;
    body.show(s.x, cur.floor, s.z, s.yaw, s.h, cur.eye, t && { d: Math.hypot(t.x - s.x, t.z - s.z), top: t.top });
    look.hidden = true; order = null; queue = []; tell(s.venue?.name ? `${s.venue.name}` : '', 2);
  });
  // what was ordered is already paid for and in the bag: getting up leaves the table clear
  S.onStand.push((cur, why) => { body.hide(); unput(); order = null; queue = []; paper.close(); closeMenu(); shown = ''; row.hidden = true; tell(why || '', 2); });

  // ---------------------------------------------------------------- keys: before anybody else's
  const blocked = () => document.getElementById('menu')?.hidden === false || document.getElementById('phone')?.hidden === false;
  function typing(t) { return t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.tagName === 'SELECT'; }
  let target = null;
  // something in one's hands, or looked at lying on the ground, comes before sitting down (layers/carry.js)
  const carrying = () => !!ctx.carry && (ctx.carry.holding || !!ctx.carry.target && !ctx.carry.target.soft);
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || ctx.mode !== 'walk') return;
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (!S.current) {
      if (e.code !== 'KeyE' || e.repeat || blocked() || carrying() || ctx.missions?.claimsE?.()) return;      // the job in hand comes first
      target = S.gaze(); if (target?.free) { eat(); S.sit(target.seat); }
      return;
    }
    if (e.code === 'Escape') { if (paper.isOpen) { eat(); paper.close(); } else if (!menu.hidden) { eat(); closeMenu(); } return; }
    if (blocked()) return;
    if (paper.isOpen && /^(Arrow(Left|Right|Up|Down)|Key[AD])$/.test(e.code)) { eat(); if (!e.repeat && /Right|KeyD/.test(e.code)) paper.turn(1); if (!e.repeat && /Left|KeyA/.test(e.code)) paper.turn(-1); return; }
    if (e.repeat) return;
    if (e.code === 'KeyB' && consume()) return eat();
    if (e.code === 'KeyO' || e.code === 'KeyG' || e.code === 'KeyC') { if (e.code === 'KeyG' && S.current.seat.film) return; eat(); if (e.code === 'KeyO' && !menu.hidden) closeMenu(); else ACTIONS[e.code][2](); }
  }, true);
  look.addEventListener('click', e => { e.stopPropagation(); if (target?.free) S.sit(target.seat); });

  // ---------------------------------------------------------------- per frame
  let tick = 0;
  return dt => {
    if (sayT > 0 && (sayT -= dt) <= 0) say.hidden = true;
    const cur = S.current;
    if (cur) {
      // somebody took the walker away without saying goodbye
      if (ctx.driver !== cur.driver) return S.stand();
      body.group.visible = ctx.mode === 'walk';
      const held = ctx.food?.held;
      const phoning = !!ctx.phone?.isOpen, full = !!held || !!ctx.tobacco?.smoking;      // the phone goes to the free hand (layers/firstperson.js)
      body.pose(paper.isOpen, !!held || phoning && !full, phoning && full);
      if (order) {
        if (order.wait !== null) { if ((order.wait -= dt) <= 0) { order.wait = null; arrived(cur); } }
        else {
          if (!order.done && count(order.id) < order.have) order.done = true;          // finished: the empty one stays on the table
          if (held === order.id) unput();
          else if (cur.seat.table && !cur.seat.table.gone?.()) { if (!order.object) put(cur); }
          else unput();
        }
      }
      if (queue.length && (queue[0][0] -= dt) <= 0) { const [, text, p] = queue.shift(); if (p.on) { p.gest = 1; setTimeout(() => { if (p.on) p.gest = 4; }, 3500); } tell(text, 4); }
      if (ctx.mode !== 'walk') { paper.close(); closeMenu(); row.hidden = true; shown = ''; return; }
      if ((tick += dt) > .15) { tick = 0; drawRow(); }
      return;
    }
    if ((tick += dt) < .12) return; tick = 0;
    const on = ctx.mode === 'walk' && (!ctx.driver || ctx.driver.kind === 'walk') && !blocked() && !carrying();
    target = on && !ctx.missions?.claimsE?.() ? S.gaze() : null;
    look.hidden = !target;
    if (target) { const text = !target.free ? 'Posto occupato' : ctx.touch ? 'Siediti' : 'E · Siediti'; if (look.textContent !== text) look.textContent = text; look.disabled = !target.free; }
  };
}
