// What stands in the station's ground-floor rooms: the cafés and the burger restaurant with their counters, baristas and
// customers (one can order: what is bought goes in the bag), and the rooms of the western palace. Every loose thing
// (chairs, tables, bins, luggage) is an object of its own, handed to lib/indoor.js.
import * as THREE from 'three';
import * as art from './station-art.js';
import { registerProp } from './indoor.js';
import { at, ROT } from './station-plan.js';
import { sitting } from './sit.js';
import { EST, estLevel } from './station-est.js';

// ---------------------------------------------------------------- shapes: boxes and rods with their shading painted in
const C = new THREE.Color();
function paint(g, color) {
  const n = g.attributes.normal, col = new Float32Array(n.count * 3); C.set(color);
  for (let i = 0; i < n.count; i++) { const k = n.getY(i) > .5 ? 1 : n.getY(i) < -.5 ? .5 : .66 + .16 * Math.abs(n.getZ(i)) + .06 * n.getX(i); col.set([C.r * k, C.g * k, C.b * k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g;
}
// parts: ['b', x, y, z, w, h, d, colour] (y is the bottom) or ['c', x, y, z, radius, height, colour, radius on top]
function solid(parts) {
  const list = parts.map(p => { if (p[0] === 'b') { const g = new THREE.BoxGeometry(p[4], p[5], p[6]); g.translate(p[1], p[2] + p[5] / 2, p[3]); return paint(g.toNonIndexed(), p[7]); }
    const g = new THREE.CylinderGeometry(p[7] ?? p[4], p[4], p[5], 10); g.translate(p[1], p[2] + p[5] / 2, p[3]); return paint(g.toNonIndexed(), p[6]); });
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) { const all = new Float32Array(list.reduce((s, q) => s + q.attributes[name].array.length, 0)); let o = 0; for (const q of list) { all.set(q.attributes[name].array, o); o += q.attributes[name].array.length; } g.setAttribute(name, new THREE.BufferAttribute(all, 3)); }
  return g;
}

const chair = c => [['b', 0, .43, 0, .44, .05, .44, c], ['b', 0, .48, .2, .44, .46, .04, c], ...[[-.18, -.18], [.18, -.18], [-.18, .18], [.18, .18]].map(([x, z]) => ['c', x, 0, z, .018, .43, '#2c2e31'])];
const KINDS = {
  chair: { mass: 5, parts: chair('#2b2624') }, redchair: { mass: 5, parts: chair('#b8301c') },
  table: { mass: 14, parts: [['c', 0, 0, 0, .24, .04, '#2c2e31'], ['c', 0, .04, 0, .045, .68, '#3a3d40'], ['c', 0, .72, 0, .42, .045, '#b98a5a'], ['c', .1, .765, .08, .07, .008, '#f4f1e8'], ['c', .1, .77, .08, .035, .07, '#f4f1e8', .045], ['b', -.14, .765, -.06, .1, .11, .06, '#8a8f94']] },
  traytable: { mass: 16, parts: [['b', 0, 0, 0, .1, .72, .1, '#3a3d40'], ['b', 0, 0, 0, .5, .04, .5, '#2c2e31'], ['b', 0, .72, 0, .85, .05, .7, '#d9b07c'], ['b', -.14, .77, 0, .4, .02, .3, '#7a2b1c'], ['b', -.2, .79, 0, .12, .07, .12, '#e8a23c'], ['c', 0, .79, -.04, .035, .14, '#c8102e', .045], ['b', -.08, .79, .06, .08, .1, .04, '#d62300']] },
  stool: { mass: 6, parts: [['c', 0, 0, 0, .18, .03, '#2c2e31'], ['c', 0, .03, 0, .03, .69, '#8b9096'], ['c', 0, .72, 0, .18, .07, '#7a2b22']] },
  bin: { mass: 9, parts: [['c', 0, 0, 0, .24, .82, '#4a4e52'], ['c', 0, .82, 0, .26, .06, '#2c2e31']] },
  plant: { mass: 18, parts: [['c', 0, 0, 0, .2, .42, '#9a5b3a', .26], ['c', 0, .42, 0, .1, .5, '#3f6b35', .34], ['c', 0, .9, 0, .34, .45, '#4d7d40', .05]] },
  bench: { mass: 40, parts: [['b', 0, .42, 0, 2.2, .07, .5, '#8a5a34'], ['b', 0, .5, .23, 2.2, .42, .06, '#8a5a34'], ['b', -.95, 0, 0, .08, .44, .48, '#2c2e31'], ['b', .95, 0, 0, .08, .44, .48, '#2c2e31']] },
  suitcase: { mass: 11, parts: [['b', 0, .05, 0, .46, .62, .26, '#27466e'], ['b', 0, .67, 0, .2, .22, .03, '#8b9096'], ['c', -.17, 0, 0, .04, .05, '#1b1b1b'], ['c', .17, 0, 0, .04, .05, '#1b1b1b']] },
  redcase: { mass: 9, parts: [['b', 0, .05, 0, .4, .52, .22, '#a3282c'], ['b', 0, .57, 0, .18, .18, .03, '#8b9096']] },
  trolley: { mass: 22, parts: [['b', 0, .18, 0, .62, .05, .95, '#9aa0a6'], ['b', 0, .23, -.45, .62, .75, .04, '#9aa0a6'], ['b', 0, .98, -.45, .66, .05, .05, '#c8102e'], ...[[-.26, -.4], [.26, -.4], [-.26, .4], [.26, .4]].map(([x, z]) => ['c', x, 0, z, .07, .18, '#1b1b1b'])] },
  kiosk: { mass: 60, parts: [['b', 0, 0, 0, .5, .06, .4, '#2c2e31'], ['b', 0, .06, 0, .16, .85, .1, '#3a3d40'], ['b', 0, .9, 0, .62, .95, .09, '#d62300'], ['b', 0, 1.02, .05, .52, .72, .012, '#f5ebdc'], ['b', 0, 1.45, .06, .44, .18, .006, '#e8a23c'], ['b', -.11, 1.14, .06, .18, .2, .006, '#7a2b1c'], ['b', .11, 1.14, .06, .18, .2, .006, '#3f7a52']] },
  ticket: { mass: 70, parts: [['b', 0, 0, 0, .8, 1.75, .45, '#2f6b45'], ['b', 0, 1.75, 0, .84, .06, .49, '#c3c7cb'], ['b', 0, 1.15, .23, .46, .34, .012, '#9fd0e8'], ['b', 0, .92, .23, .5, .08, .012, '#1d1f22'], ['b', .24, .75, .23, .14, .12, .012, '#e8a23c'], ['b', 0, 1.6, .23, .7, .1, .012, '#f5ebdc']] },
  stand: { mass: 12, parts: [['b', 0, 0, 0, .5, .04, .4, '#2c2e31'], ['c', 0, .04, 0, .025, .9, '#8b9096'], ...[.4, .66, .92].flatMap(y => [['b', 0, y, 0, .5, .03, .3, '#8b9096'], ...[-.17, 0, .17].map((x, i) => ['b', x, y + .03, 0, .13, .18, .2, ['#c4633a', '#41558c', '#d9a62e'][i]])])] },
  desk: { mass: 45, parts: [['b', 0, .72, 0, 1.5, .05, .75, '#b98a5a'], ['b', -.68, 0, 0, .06, .72, .7, '#8a6a44'], ['b', .68, 0, 0, .06, .72, .7, '#8a6a44'], ['b', -.2, .77, -.1, .42, .3, .04, '#1d1f22'], ['b', -.2, .77, .02, .1, .02, .14, '#1d1f22'], ['b', .35, .77, .05, .3, .05, .22, '#e8e4d8'], ['b', .5, .77, -.2, .14, .08, .14, '#2b4a6b']] },
};
const geoms = new Map(), material = new THREE.MeshBasicMaterial({ vertexColors: true });
const fixedTo = (g, base) => g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1));

const MENUS = {
  bar: { sub: 'bar della stazione', items: [['Caffè', 1.3, 'caffe'], ['Cappuccino', 1.8, 'cappuccino'], ['Cornetto', 1.5, 'cornetto'], ['Panino', 5.5, 'panino'], ['Piadina', 6, 'piadina'], ['Acqua', 1.2, 'acqua'], ['Spritz', 6, 'spritz'], ['Birra media', 5.5, 'birramedia']] },
  burger: { sub: 'Piazza delle Medaglie d’Oro', items: [['Hamburger', 6.9, 'hamburger'], ['Doppio con formaggio', 8.9, 'doppio'], ['Patatine fritte', 3.2, 'patatine'], ['Bibita alla spina', 3, 'bibita'], ['Acqua', 1.5, 'acqua'], ['Caffè', 1.3, 'caffe']] },
};

export function furnish(ctx, rooms, baseOf) {
  const { geo, scene } = ctx, group = new THREE.Group(); scene.add(group);
  const venues = [], o = at(0, 0), dir = (du, dd) => { const [x, z] = at(du, dd); return Math.atan2(o[0] - x, o[1] - z); };       // yaw of somebody looking (du, dd)

  // ---- the panel one orders at
  const style = document.createElement('style'); style.textContent = `#station-bar { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 6; background: #f6ecdd; color: #2b1d16; border-radius: 12px; padding: 16px 18px; box-shadow: 0 8px 40px #2b1d1670; width: min(360px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(82vh / var(--ui, 1)); overflow: auto; }
#station-bar[hidden] { display: none; } #station-bar h2 { margin: 0 0 2px; font-size: 20px; color: #a8432a; } #station-bar p { margin: 2px 0 8px; font-size: 13px; color: #6b5748; } #station-bar div { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 5px 0; border-bottom: 1px solid #e2d3bd; }
#station-bar button { border: 0; border-radius: 8px; padding: 8px 14px; font: inherit; font-weight: 700; color: #fff8ee; background: #a8432a; cursor: pointer; }`; document.head.append(style);
  const panel = document.createElement('div'); panel.id = 'station-bar'; panel.hidden = true; document.body.append(panel); panel.addEventListener('pointerdown', e => e.stopPropagation());
  let msg = '';
  const money = () => { const m = ctx.tobacco?.state?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; };
  const close = () => { panel.hidden = true; };
  function order(v) {
    const M = MENUS[v.menu];
    panel.innerHTML = `<h2>${v.title}</h2><p>${M.sub} · portafoglio: <b>${money()}</b></p>${M.items.map(([n, p], i) => `<div><span>${n} · €${p.toFixed(2).replace('.', ',')}</span><button data-o="${i}">Ordina</button></div>`).join('')}<p>${msg}</p><div><span>Finisce nello zaino (I).</span><button data-close>Chiudi</button></div>`;
    panel.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const [n, p, id] = M.items[+b.dataset.o]; const paid = ctx.food?.can(p); msg = ctx.food?.buy(id, p) || `Ordinato: ${n}`; if (paid) ctx.food.hold(id); ctx.audio?.sip?.(true); order(v); });
    panel.querySelector('[data-close]').onclick = close;
  }
  const open = v => { msg = ''; order(v); panel.hidden = false; document.exitPointerLock?.(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) close(); });

  // ---- seats for the walker (lib/sit.js); the room being furnished says who serves there
  const S = sitting(ctx), offers = []; let serve = null;
  S.add((x, z, feet, push) => { for (const s of offers) if (Math.abs(x - s.x) < 4 && Math.abs(z - s.z) < 4 && !s.prop?.moved) push(s); });
  function offer(u, d, kind, face, floor, prop) {
    const stool = kind === 'stool', bench = kind === 'bench', yaw = dir(face[0], face[1]);
    for (const k of bench ? [-.55, .55] : [0]) {
      const [x, z] = at(u + k * Math.abs(face[1]), d + k * Math.abs(face[0])), [tu, td] = [u + face[0] * (stool ? .75 : .72), d + face[1] * (stool ? .75 : .72)], [tx, tz] = at(tu, td);
      const table = serve.tables && !bench ? { x: tx, z: tz, top: stool ? 1.16 : kind === 'redchair' ? .77 : .77 } : null;
      offers.push({ prop, x, z, h: stool ? .78 : bench ? .49 : .48, yaw, floor, venue: stool ? serve.counter : serve.venue, table, bench });
    }
  }

  // ---- building blocks
  const put = (parent, base, u, d, kind, face = [0, -1], level = .03) => {
    const K = KINDS[kind], key = kind + base; let g = geoms.get(key); if (!g) { g = solid(K.parts); fixedTo(g, base); geoms.set(key, g); }
    const m = new THREE.Mesh(g, material), root = new THREE.Group(), [x, z] = at(u, d); root.name = 'stazione ' + kind; root.add(m); root.position.set(x, level, z);
    // the pieces are drawn facing +z (a chair's back, a bench's back are on +z), so turn +z away from where it looks
    root.rotation.y = dir(face[0], face[1]); root.updateMatrixWorld(true); parent.add(root); const prop = registerProp(ctx, root, { mass: K.mass, mat: /redchair|suitcase|redcase/.test(kind) ? 'cloth' : /bin|trolley|kiosk|stand|desk|traytable|ticket/.test(kind) ? 'metal' : /plant/.test(kind) ? 'ceramic' : 'wood' });
    if (/chair|^stool$|^bench$/.test(kind)) offer(u, d, kind, face, base + level, prop);
    return root;
  };
  // fixed furniture: parts in station axes around (u, d): x along u, z towards the square
  const fix = (parent, base, u, d, parts) => { const g = solid(parts), [x, z] = at(u, d); fixedTo(g, base); const m = new THREE.Mesh(g, material); m.position.set(x, .03, z); m.rotation.y = ROT; parent.add(m); m.updateMatrixWorld(true);
    // fixed as it looks, loose when something hits it: the heavier the bigger
    g.computeBoundingBox(); const e = g.boundingBox, mass = Math.max(4, Math.min(220, (e.max.x - e.min.x) * (e.max.y - e.min.y) * (e.max.z - e.min.z) * 60));
    return registerProp(ctx, m, { mass, floor: base + .03 }); };
  const wall = (u0, d0, u1, d1) => { const p = [[u0, d0], [u1, d0], [u1, d1], [u0, d1]]; p.forEach((q, i) => geo.addWall(at(...q), at(...p[(i + 1) % 4]))); };
  // `draw` paints the board once; a texture instead (the timetable of lib/station-art.js) is repainted as the minutes pass
  const timetables = [];
  const timetable = title => { const t = art.board(title); timetables.push(t); return t; };
  const board = (parent, base, u, d, y, w, h, draw, back = false) => {
    let t = draw;
    if (typeof draw === 'function') { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); draw(c.getContext('2d'), c.width, c.height); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; }
    const g = new THREE.PlaneGeometry(w, h); if (back) g.rotateY(Math.PI); fixedTo(g, base);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t })), [x, z] = at(u, d); m.position.set(x, y, z); m.rotation.y = ROT; parent.add(m); m.updateMatrixWorld(true); registerProp(ctx, m, { mass: 7, floor: base + .03 });
  };
  const text = (bg, fg, title, rows = []) => (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const big = Math.min(H / (rows.length ? 4 : 1.6), W / title.length * 1.6); g.font = `700 ${big}px sans-serif`; g.fillText(title, W / 2, rows.length ? big * .8 : H / 2);
    g.font = `500 ${Math.min(26, H / (rows.length + 3))}px sans-serif`; rows.forEach((r, i) => g.fillText(r, W / 2, big * 1.8 + i * (H - big * 2) / rows.length)); };

  // ---- the rooms
  for (const R of rooms) {
    const base = baseOf(R), here = new THREE.Group(); group.add(here);
    const a = R.u0 + .5, b = R.u1 - .5, c = R.d0 + .5, e = R.d1 - .5, mu = (a + b) / 2, kind = R.kind || 'bar';
    const folk = [], person = (u, d, du, dd, sit = false, role = '') => folk.push({ u, d, du, dd, sit, role });
    const clearOfDoors = (u, d) => !R.front.some(x => Math.abs(u - x) < 1.7 && d < c + 4) && !R.back.some(x => Math.abs(u - x) < 1.7 && d > e - 4) && !R.west.some(x => Math.abs(d - x) < 1.7 && u < a + 3.5) && !R.east.some(x => Math.abs(d - x) < 1.7 && u > b - 3.5);
    { const food = kind === 'bar' || kind === 'burger' || kind === 'banco', title = kind === 'banco' ? 'B-café' : kind === 'profumeria' ? 'KIKA' : kind === 'burger' ? 'Burger Kong' : food ? (R.id === 'caffe-piazzale' ? 'Caffè del Piazzale' : 'Caffetteria della stazione') : R.id === 'polfer' ? 'Polizia Ferroviaria' : 'Bologna Centrale';
      const v = S.venue({ name: title, paper: food, menu: food ? MENUS[kind === 'burger' ? 'burger' : 'bar'].items : null }); serve = { venue: v, counter: { ...v, service: 'banco' }, tables: food || kind === 'polfer' }; }
    if (kind === 'bar' || kind === 'burger') {
      const burger = kind === 'burger', half = burger ? 5 : 3.6, cd = e - 1.4, front = burger ? '#d62300' : '#4a2f22', top = burger ? '#f5ebdc' : '#d8d2c4';
      const parts = [['b', 0, 0, 0, half * 2, 1.08, .7, front], ['b', 0, 1.08, 0, half * 2 + .2, .08, .9, top], ['b', 0, .25, .36, half * 2 - .3, .08, .02, burger ? '#ff8732' : '#c9a43a']];
      if (burger) { for (let k = -3; k <= 3; k += 2) parts.push(['b', k * 1.2, 1.16, 0, .34, .26, .3, '#2c2e31'], ['b', k * 1.2, 1.42, .1, .3, .2, .04, '#9fd0e8']);
        for (const s of [-1, 1]) parts.push(['b', s * .5, 1.16, 0, .36, .03, .28, '#7a2b1c'], ['b', s * .56, 1.19, 0, .12, .1, .12, '#e8a23c'], ['c', s * .38, 1.19, 0, .04, .15, '#c8102e', .05]); }
      else { // coffee machine, cups, the pastry case
        parts.push(['b', -2.3, 1.16, -.1, .9, .42, .5, '#c3c7cb'], ['b', -2.3, 1.58, -.1, .96, .06, .56, '#8b9096'], ['c', -2.55, 1.2, .2, .04, .12, '#2c2e31'], ['c', -2.05, 1.2, .2, .04, .12, '#2c2e31']);
        for (let i = 0; i < 6; i++) parts.push(['c', -2.62 + i * .13, 1.64, -.1, .04, .07, '#f4f1e8', .048]);
        parts.push(['b', 1.7, 1.16, 0, 1.8, .06, .6, '#c3c7cb'], ['b', 1.7, 1.62, 0, 1.8, .04, .6, '#c3c7cb']);
        for (let i = 0; i < 12; i++) parts.push(['b', .95 + (i % 6) * .3, 1.22 + Math.floor(i / 6) * .2, i % 2 * .12 - .06, .2, .09, .13, ['#c8842f', '#b06a24', '#d9a54a', '#8a4b22'][i % 4]]);
        for (const x of [-.9, -.3, .3]) parts.push(['c', x, 1.16, .05, .12, .03, '#f4f1e8'], ['c', x, 1.19, .05, .03, .18, '#7a2b22', .015]); }
      const counter = fix(here, base, mu, cd, parts); wall(mu - half, cd - .4, mu + half, cd + .4);
      // behind: shelves with bottles and cups, or the kitchen pass with its hoods
      const back = []; if (burger) { back.push(['b', 0, 0, 0, half * 2, .95, .5, '#8b9096'], ['b', 0, .95, 0, half * 2, .05, .55, '#c3c7cb'], ['b', 0, 2.1, 0, half * 2, .35, .5, '#502314']); for (let x = -half + .6; x < half; x += 1.1) back.push(['b', x, 1, 0, .6, .35, .4, '#5a5e62'], ['b', x, 1.36, 0, .5, .08, .34, '#e8a23c']); }
      else { back.push(['b', 0, 0, 0, half * 1.7, .9, .4, '#5a3f2e']); for (let k = 0; k < 3; k++) { const y = 1.25 + k * .5; back.push(['b', 0, y, 0, half * 1.7, .04, .3, '#8a6a44']); for (let x = -half * .83; x < half * .83; x += .24) { const i = Math.round(x * 7 + k * 3) & 3; back.push(['c', x, y + .04, 0, .045, .22, ['#2f6b3a', '#7a2b22', '#c9a43a', '#2b4a6b'][i], .045], ['c', x, y + .26, 0, .016, .09, '#2c2e31']); } } }
      fix(here, base, mu, e - .28, back);
      board(here, base, mu, e - .03, burger ? 3.25 : 3.4, burger ? 9 : 5, burger ? 1.5 : 1, burger ? (g, W, H) => { text('#502314', '#f5ebdc', 'BURGER KONG', [])(g, W, H * .42); MENUS.burger.items.forEach(([n, p], i) => { g.fillStyle = i % 2 ? '#ffb45a' : '#f5ebdc'; g.font = '600 15px sans-serif'; g.textAlign = 'left'; g.fillText(`${n}  €${p.toFixed(2).replace('.', ',')}`, 14 + (i % 3) * W / 3, H * (.55 + .24 * Math.floor(i / 3))); }); } : text('#26211d', '#f3e3c3', 'CAFFETTERIA', ['Caffè 1,30 · Cappuccino 1,80 · Cornetto 1,50', 'Panini · Piadine · Spritz · Birra']));
      // framed pictures either side of the menu
      for (const [side, k] of [[-1, 0], [1, 1]]) if (mu + side * (half + 1.8) > a + .8 && mu + side * (half + 1.8) < b - .8) board(here, base, mu + side * (half + 1.8), e - .03, 2.5, 1.5, 1.1, (g, W, H) => {
        g.fillStyle = '#2b1d16'; g.fillRect(0, 0, W, H); g.fillStyle = burger ? '#ffb45a' : '#efe0bf'; g.fillRect(22, 22, W - 44, H - 44);
        if (burger) for (const [y, hh, c] of [[.3, .16, '#c8842f'], [.45, .05, '#4d7d40'], [.51, .09, '#5a2c14'], [.61, .05, '#e8a23c'], [.67, .11, '#b06a24']]) { g.fillStyle = c; g.beginPath(); g.roundRect(W * (.22 + k * .02), H * y, W * .56, H * hh, y === .3 ? [90, 90, 6, 6] : 12); g.fill(); }
        else { g.fillStyle = k ? '#7a2b22' : '#4a2f22'; if (k) { for (const x of [.3, .5, .7]) { g.beginPath(); g.moveTo(W * x - 45, H * .35); g.lineTo(W * x + 45, H * .35); g.lineTo(W * x, H * .6); g.fill(); g.fillRect(W * x - 3, H * .55, 6, H * .25); } } else { g.beginPath(); g.ellipse(W / 2, H * .55, 110, 80, 0, 0, Math.PI); g.fill(); g.lineWidth = 16; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(W / 2 + 118, H * .6, 30, -1.6, 1.6); g.stroke(); for (const x of [-40, 0, 40]) { g.lineWidth = 7; g.beginPath(); g.moveTo(W / 2 + x, H * .45); g.bezierCurveTo(W / 2 + x + 25, H * .34, W / 2 + x - 25, H * .26, W / 2 + x, H * .15); g.stroke(); } } } });
      // at the counter, outside it
      if (!burger) for (let x = -2.4; x <= 2.5; x += 1.2) put(here, base, mu + x, cd - 1.05, 'stool', [0, 1]);
      // the tables
      const cols = R.u1 - R.u0 > 15 ? [a + 2.2, a + 5.4, b - 5.4, b - 2.2] : [a + 2, b - 2]; let n = 0;
      for (let d = c + 2.4; d < cd - (burger ? 4.6 : 2.8); d += 3.1) for (const u of cols) { if (!clearOfDoors(u, d)) continue; n++;
        put(here, base, u, d, burger ? 'traytable' : 'table'); const l = put(here, base, u - .72, d, burger ? 'redchair' : 'chair', [1, 0]), r = put(here, base, u + .72, d, burger ? 'redchair' : 'chair', [-1, 0]); l.userData.seat = r.userData.seat = true;
        fix(here, base, u, d, [['c', 0, 2.75, 0, .012, R.h - 2.75, '#2c2e31'], ['c', 0, 2.5, 0, .24, .25, burger ? '#ff8732' : '#7a2b22', .05], ['c', 0, 2.47, 0, .17, .03, '#ffe9b0']]);
        if (n % 3 === 1) person(u - .72, d, 1, 0, true); if (n % 4 === 1 || n % 7 === 3) person(u + .72, d, -1, 0, true); }
      put(here, base, a + .5, cd - .6, 'bin'); put(here, base, b - .5, c + .6, 'plant'); put(here, base, a + .5, c + .6, 'plant');
      if (burger) { for (const x of [-2.2, -1.2]) put(here, base, mu + half + x + 3.6, cd - 3.4, 'kiosk', [0, -1]); put(here, base, b - .5, cd - .6, 'bin'); }
      else put(here, base, mu + half + .9, cd - .4, 'stand');
      // who serves and who queues
      person(mu - 1.6, e - .72, 0, -1, false, 'barista'); person(mu + (burger ? 2.4 : 1.4), e - .72, 0, -1, false, 'barista');
      person(mu - .4, cd - 1.05, .1, 1); if (burger) { person(mu - .3, cd - 2, 0, 1); person(mu + 2.6, cd - 1.05, 0, 1); person(mu + 1, e - .72, -.5, -1, false, 'barista'); }
      venues.push({ counter, R, menu: burger ? 'burger' : 'bar', title: burger ? 'Burger Kong' : R.id === 'caffe-piazzale' ? 'Caffè del Piazzale' : R.id === 'bar-ovest' ? 'Bar · Caffè della stazione' : 'Caffetteria della stazione', u: mu, d: cd - .9, half: half + .5 });
    } else if (kind === 'banco') {
      // a shallow counter bar: the counter along the back wall, the machine on it, bottles behind, stools by the doors
      const cd = e - .75, len = b - a - 1.6;
      const parts = [['b', 0, 0, 0, len, 1.08, .42, '#4a2f22'], ['b', 0, 1.08, 0, len + .16, .07, .55, '#d8d2c4'], ['b', 0, .25, .22, len - .3, .08, .02, '#c9a43a'],
        ['b', -2.2, 1.15, 0, .8, .42, .36, '#c3c7cb'], ['b', -2.2, 1.57, 0, .86, .06, .4, '#8b9096'], ['b', 1.9, 1.15, 0, 1.6, .05, .4, '#c3c7cb'], ['b', 1.9, 1.55, 0, 1.6, .04, .4, '#c3c7cb']];
      for (let i = 0; i < 6; i++) parts.push(['c', -2.5 + i * .12, 1.63, 0, .035, .07, '#f4f1e8', .042]);
      for (let i = 0; i < 10; i++) parts.push(['b', 1.3 + (i % 5) * .3, 1.2 + Math.floor(i / 5) * .17, 0, .2, .09, .13, ['#c8842f', '#b06a24', '#d9a54a', '#8a4b22'][i % 4]]);
      fix(here, base, mu, cd, parts); wall(mu - len / 2, cd - .25, mu + len / 2, cd - .25);
      board(here, base, mu, e - .03, 3.1, 3.6, .9, (g, W, H) => { g.fillStyle = '#4a1f1c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#d9b65a'; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, H - 12);
        g.lineWidth = 5; g.beginPath(); g.arc(62, H * .52, 24, 0, Math.PI); g.closePath(); g.moveTo(88, H * .52 + 4); g.arc(86, H * .52 + 10, 9, -1.6, 1.6); g.moveTo(50, H * .4); g.quadraticCurveTo(62, H * .3, 52, H * .2); g.moveTo(72, H * .4); g.quadraticCurveTo(84, H * .3, 74, H * .2); g.stroke();
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3e3c3'; g.font = 'italic 700 44px Georgia, serif'; g.fillText('B·café', W / 2 + 30, H * .34);
        g.font = '500 21px Georgia, serif'; g.fillText('Caffè 1,30 · Cappuccino 1,80', W / 2 + 30, H * .63); g.fillText('Cornetto · Panini · Spritz', W / 2 + 30, H * .82); });
      for (let k = 0; k < 2; k++) fix(here, base, mu + (k ? 2.6 : -2.6), e - .1, [['b', 0, 1.7, 0, 1.6, .04, .18, '#8a6a44'], ...[0, 1, 2, 3, 4, 5].map(i => ['c', -.65 + i * .26, 1.74, 0, .045, .24, ['#2f6b3a', '#7a2b22', '#c9a43a', '#2b4a6b'][i % 4], .045])]);
      for (const x of [a + .45, b - .45]) put(here, base, x, c + .5, 'stool', [0, 1]);
      person(mu + .4, e - .28, 0, -1, false, 'barista'); person(mu - 1.6, cd - .75, 0, 1);
      venues.push({ counter: null, R, menu: 'bar', title: 'B-café', u: mu, d: cd - .5, half: len / 2 });
    } else if (kind === 'profumeria') {
      // white and black shelving down the two sides, tiers of little bright things, a table in the middle, the till at the back
      const TINTS = ['#c81e5b', '#e8506a', '#f09aa8', '#8a1c3c', '#d9b65a', '#222226', '#f4ece4', '#b5654a'];
      for (const [u, s] of [[a + .22, 1], [b - .22, -1]]) for (let d = c + 1; d < e - 1.4; d += 1.45) {
        const parts = [['b', -s * .14, 0, 0, .08, 2.4, 1.35, '#1c1c20'], ['b', 0, 0, 0, .36, .55, 1.35, '#f4f2ee'], ['b', -s * .06, 2.2, 0, .24, .2, 1.35, '#c81e5b']];
        for (const y of [.95, 1.35, 1.75]) { parts.push(['b', 0, y, 0, .34, .03, 1.3, '#f4f2ee']); for (let z = -.55; z < .6; z += .14) parts.push(['c', s * .02, y + .03, z, .032, .09 + (Math.round(z * 31 + y * 7) & 3) * .02, TINTS[Math.abs(Math.round(z * 17 + y * 11 + d * 3)) % 8]]); }
        fix(here, base, u, d, parts); wall(u + s * .2, d - .68, u + s * .2, d + .68); }
      const mid = (c + e) / 2 - .4, top = [['b', 0, 0, 0, 1.1, .82, 1.8, '#f4f2ee'], ['b', 0, .82, 0, 1.2, .05, 1.9, '#1c1c20']];
      for (let i = 0; i < 24; i++) top.push(['c', -.42 + (i % 4) * .28, .87, -.7 + Math.floor(i / 4) * .28, .045, .1 + (i % 3) * .03, TINTS[(i * 3) % 8]]);
      fix(here, base, mu, mid, top); wall(mu - .55, mid - .9, mu + .55, mid - .9); wall(mu - .55, mid + .9, mu + .55, mid + .9); wall(mu - .55, mid - .9, mu - .55, mid + .9); wall(mu + .55, mid - .9, mu + .55, mid + .9);
      fix(here, base, mu, e - .9, [['b', 0, 0, 0, 2.2, 1.05, .55, '#1c1c20'], ['b', 0, 1.05, 0, 2.3, .06, .65, '#f4f2ee'], ['b', .6, 1.11, 0, .34, .24, .28, '#2c2e31']]); wall(mu - 1.1, e - 1.2, mu + 1.1, e - 1.2);
      board(here, base, mu, e - .03, 3, 3.4, .9, (g, W, H) => { g.fillStyle = '#101014'; g.fillRect(0, 0, W, H); g.fillStyle = '#f4f2ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `300 ${H * .55}px Futura, Helvetica, sans-serif`; g.fillText('K I K A', W / 2, H * .45); g.fillStyle = '#c81e5b'; g.fillRect(W * .2, H * .78, W * .6, H * .05); g.strokeStyle = '#f4f2ee'; g.lineWidth = 2; g.strokeRect(8, 8, W - 16, H - 16); for (const x of [W * .09, W * .91]) { g.beginPath(); g.moveTo(x - 9, H * .7); g.lineTo(x - 9, H * .42); g.lineTo(x + 9, H * .3); g.lineTo(x + 9, H * .7); g.closePath(); g.fill(); g.fillRect(x - 11, H * .7, 22, H * .12); } });
      person(mu + .2, e - .45, 0, -1, false, 'barista'); person(a + 1, c + 2, -1, 0);
    } else if (kind === 'atrio') {
      // the ticket counter against the court wall, west of its door; machines east of it; benches and luggage
      fix(here, base, a + 6, e - .9, [['b', 0, 0, 0, 7, 1.1, .7, '#66756a'], ['b', 0, 1.1, 0, 7.2, .07, .9, '#e8e3d6'], ['b', 0, 2.3, 0, 7, .45, .12, '#143c8c'], ...[-2.3, 0, 2.3].flatMap(x => [['b', x - .9, 1.17, 0, .06, 1.13, .06, '#8b9096'], ['b', x + .9, 1.17, 0, .06, 1.13, .06, '#8b9096'], ['b', x, 1.17, -.15, .45, .32, .05, '#1d1f22']])]); wall(a + 2.5, e - 1.3, a + 9.5, e - .5);
      board(here, base, a + 6, e - .9 - .075, 2.55, 5, .4, text('#143c8c', '#ffffff', 'BIGLIETTERIA · TICKETS'));
      for (const x of [-2.3, 2.3]) person(a + 6 + x, e - .3, 0, -1, false, 'barista');
      person(a + 3.7, e - 1.9, 0, 1); person(a + 3.8, e - 2.9, 0, 1); person(a + 8.3, e - 1.9, 0, 1);
      for (const x of [0, 1.1, 2.2]) { fix(here, base, b - 8.5 + x, e - .45, [['b', 0, 0, 0, .85, 1.75, .55, '#a51c24'], ['b', 0, 1.05, .28, .6, .42, .02, '#8fd0f0'], ['b', 0, .8, .28, .4, .12, .03, '#2c2e31']]); wall(b - 8.95 + x, e - .75, b - 8.05 + x, e - .15); }
      board(here, base, mu + 6, c + .03, 3.25, 3.2, 1.5, timetable('PARTENZE '), true);
      for (const u of [mu - 10, mu + 2.5]) { put(here, base, u, c + 1.1, 'bench', [0, 1]); put(here, base, u + 1.5, c + 1.2, 'suitcase'); person(u - .5, c + 1.1, 0, 1, true); }
      put(here, base, mu + 14, c + 1.2, 'redcase'); put(here, base, a + .6, c + .6, 'bin'); put(here, base, b - .6, c + .6, 'plant'); person(mu + 14.7, c + 1.4, -1, 0);
    } else if (kind === 'sala') {
      let n = 0; for (let u = a + 3.5; u < b - 2; u += 3.4) { if (!clearOfDoors(u, c + 1.6) && !clearOfDoors(u, e - 1.6)) continue; n++;
        if (clearOfDoors(u, e - 1.4)) { put(here, base, u, e - 1, 'bench', [0, -1]); if (n % 2) person(u - .5, e - 1, 0, -1, true); if (n % 3 === 0) person(u + .6, e - 1, 0, -1, true); }
        if (clearOfDoors(u, c + 1.4)) { put(here, base, u, c + 1, 'bench', [0, 1]); if (n % 3 === 1) person(u + .5, c + 1, 0, 1, true); if (n % 2 === 0) put(here, base, u + .9, c + 1.9, n % 4 ? 'suitcase' : 'redcase'); } }
      for (const u of [a + 1.4, a + 2.7]) { fix(here, base, u, c + .45, [['b', 0, 0, 0, 1.1, 1.85, .65, '#23324d'], ['b', -.15, .7, .34, .65, .95, .02, '#bfe3ea'], ...[.85, 1.15, 1.45].flatMap(y => [-.35, -.15, .05].map(x => ['c', x, y, .36, .05, .18, '#c4633a']))]); wall(u - .55, c + .1, u + .55, c + .8); }
      board(here, base, mu + 8, e - .03, 3.15, 3, 1.4, timetable('ARRIVI'));
      put(here, base, b - .6, e - .6, 'bin'); put(here, base, a + .6, e - .6, 'plant');
    } else if (kind === 'polfer') {
      fix(here, base, a + 1.6, (c + e) / 2 + 4, [['b', 0, 0, 0, 2.4, 1.1, .6, '#2b4a6b'], ['b', 0, 1.1, 0, 2.5, .06, .75, '#e8e3d6']]); wall(a + .4, (c + e) / 2 + 3.6, a + 2.8, (c + e) / 2 + 4.4);
      person(a + 1.6, (c + e) / 2 + 4.8, 0, -1, false, 'barista');
      for (const d of [c + 2.2, c + 5]) { put(here, base, a + 3.6, d, 'desk', [1, 0]); put(here, base, a + 2.8, d, 'chair', [1, 0]); put(here, base, a + 4.7, d, 'chair', [-1, 0]); }
      person(a + 2.8, c + 2.2, 1, 0, true);
      for (let d = e - 3.4; d < e - .4; d += .75) { fix(here, base, b - .35, d, [['b', 0, 0, 0, .55, 1.9, .7, '#8b9096'], ['b', -.29, .9, 0, .02, .2, .08, '#2c2e31']]); wall(b - .65, d - .35, b - .05, d + .35); }
      put(here, base, b - .6, c + .6, 'plant'); put(here, base, a + .6, c + .6, 'bin');
      board(here, base, mu, e - .03, 3.1, 4, .7, text('#1c2f57', '#ffffff', 'POLIZIA DI STATO · POLFER'));
    } else if (kind === 'servizi') {
      // three cubicles at the north end, basins on the east wall, lockers at the south end
      for (let i = 0; i <= 3; i++) { const u = a + .4 + i * 2.2; fix(here, base, u, e - .9, [['b', 0, .15, 0, .08, 2, 1.8, '#d9d6cf']]); wall(u - .05, e - 1.8, u + .05, e); }
      for (let i = 0; i < 3; i++) { const u = a + 1.5 + i * 2.2; fix(here, base, u, e - .35, [['b', 0, 0, 0, .4, .4, .5, '#f4f4f0'], ['b', 0, .4, -.22, .44, .5, .16, '#f4f4f0']]); fix(here, base, u + .55, e - 1.8, [['b', 0, .15, 0, .95, 2, .05, i === 1 ? '#66756a' : '#7a8a7e']]); }
      for (let d = c + 3; d < e - 3; d += 1.1) fix(here, base, b - .28, d, [['b', 0, .8, 0, .5, .08, .8, '#e8e3d6'], ['b', 0, .84, 0, .32, .05, .5, '#b9d3da'], ['c', .14, .88, 0, .025, .18, '#8b9096'], ['b', .23, 1.25, 0, .03, .8, .8, '#cfe4ea']]);
      for (let u = a + .6; u < b - .4; u += .8) { fix(here, base, u, c + .35, [0, 1, 2].flatMap(i => [['b', 0, i * .62, 0, .74, .58, .6, '#3d6a8c'], ['b', .2, i * .62 + .3, .31, .05, .1, .02, '#e8e3d6']])); wall(u - .38, c + .05, u + .38, c + .65); }
      put(here, base, a + 1, c + 2.2, 'trolley', [1, 0]); put(here, base, a + 1.9, c + 2.4, 'trolley', [1, 0]); put(here, base, a + .8, c + 4, 'suitcase'); put(here, base, a + 1.2, c + 4.5, 'redcase'); put(here, base, b - .5, e - 2.6, 'bin');
      person(a + 1, c + 5.6, 1, 0, false, 'barista'); person(mu, c + 1.6, 0, -1);
    }
    R.folk = folk; R.live = []; R.here = here; R.base = base; [R.cx, R.cz] = at(mu, (c + e) / 2);
  }

  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk') return null; const [u, d] = ctx.station.local(ctx.player.x, ctx.player.z);
    for (const v of venues) if (!v.counter?.moved && Math.abs(u - v.u) < v.half && d < v.d + .6 && d > v.d - 1.4) return v.act ||= { label: `Ordina al banco · ${v.title}`, dist: .4, run: () => open(v) };
    return null;
  });

  // people are the city's own, there only while somebody is near
  let tick = 0, live = 0;
  // ---- Piazzale Ovest: the ticket machines of the hall, and what stands about in the covered forecourt
  { const y = baseOf({});
    for (let i = 0; i < 4; i++) put(group, y, -60.5 + i * 1.1, -35.2, 'kiosk', [0, 1]);
    put(group, y, -34.2, -35, 'bin', [-1, 0]); put(group, y, -62.6, -19.2, 'plant'); put(group, y, -34, -19.2, 'plant');
    for (const [u, d] of [[-49, -32.6], [-45.5, -32.6]]) put(group, y, u, d, 'bench', [0, -1]);
    put(group, y, -38, -31, 'suitcase'); put(group, y, -55, -22, 'redcase'); }
  // Piazzale Est: benches, ticket machines, a bin and plants, all loose
  { const y = estLevel((x, z) => geo.height?.(x, z) ?? 0, at);
    const v = S.venue({ name: 'Bologna Centrale · Piazzale Est' }); serve = { venue: v, counter: v, tables: false };
    for (const u of [263.5, 269, 274]) { put(group, y, u, -14.6, 'bench', [0, 1]); put(group, y, u, -10.4, 'bench', [0, -1]); }
    for (const u of [283.4, 284.6, 285.8]) put(group, y, u, -5.9, 'ticket', [0, -1]);
    put(group, y, 276.3, -19.9, 'bin'); for (const [u, d] of [[256.6, -19.8], [286.9, -19.8], [286.9, -6.4]]) put(group, y, u, d, 'plant');
    put(group, y, 268, -12.5, 'suitcase', [1, 0]); }

  let minute = -1;
  return dt => {
    if ((tick += dt) < .35) return; tick = 0;
    const m = Math.floor((((ctx.time % 24) + 24) % 24) * 60); if (m !== minute && ctx.trains) { minute = m; for (const t of timetables) t.paint(m, ctx.trains.departures); }
    const cam = ctx.camera.position, cap = ctx.quality > 1 ? 34 : ctx.quality ? 22 : 12;
    if (!panel.hidden && !venues.some(v => Math.hypot(ctx.player.x - at(v.u, v.d)[0], ctx.player.z - at(v.u, v.d)[1]) < 9)) close();
    for (const R of rooms) {
      const dist = Math.hypot(cam.x - R.cx, cam.z - R.cz); R.here.visible = dist < 130;
      if (dist > 60) { if (R.live.length) { for (const h of R.live) h.remove(); live -= R.live.length; R.live.length = 0; R.made = 0; } continue; }
      if (dist > 42 || !ctx.people) continue;
      let n = 0; while ((R.made ||= 0) < R.folk.length && live < cap && n++ < 5) {
        const s = R.folk[R.made], [x, z] = at(s.u, s.d); if (s.sit && ctx.sit?.mine(x, z)) { R.made++; continue; }
        const yaw = dir(s.du, s.dd), h = ctx.people.spawn({ x, z, yaw, seed: .13 + Math.abs(s.u * 3.7 + s.d * 1.3) % 7, age: 1 }); if (!h) break;
        h.set(x, z, yaw, R.base + (s.sit ? .05 : .03) - (geo.height?.(x, z) ?? 0)); h.setPose(s.sit ? 'sit' : 'stand'); R.live.push(h); R.made++; live++; }
    }
  };
}
