// Points of interest: a collapsible menu on the left of the map. Each category can be shown on the big map
// and on the minimap, and its places can be opened as a list to jump straight there.
// Only places that really exist in the map as hand-made models or that can be explored on foot.
import { at } from '../lib/station-plan.js';
import { visitable } from '../lib/visitabili.js';
import { MODE } from '../lib/game-mode.js';
const LUOGHI = [
  ['Piazza Maggiore', 13, 11], ['Due Torri', 300, -45], ['Fontana del Nettuno', -27, -52], ['Palazzo Re Enzo', -13, -61.2, -Math.PI / 2], ['Voltone del Podestà', 19.6, -41, 0],
  ['Fontana Vecchia (via Ugo Bassi)', -83.2, -139, 2.9],
  ['Cinema Modernissimo', 48.7, -66.5],                     // the stair under Mario Nanni's canopy (layers/modernissimo.js)
  ['Piazza Verdi', 599, -299], ['Montagnola', 235, -927], ['Giardini Margherita', 780, 1220], ['San Luca', -3572, 1632],
  ['Memoriale della Shoah', 205, -1434], ['Torre Prendiparte', 138, -244], ['Torre Galluzzi', -65, 218], ['Torre dell\'Orologio', -64, 19],
  // Bologna Centrale (lib/station-plan.js): the clock stopped at 10:25 seen from the square, and the memorial waiting room
  ['Orologio fermo alle 10:25 (Stazione)', 2.4, -1314.7, -.18], ['Memoriale 2 agosto 1980 (sala d\'attesa)', -8.9, -1351.4, -.18],
];
// Churches and towers modelled one by one (lib/places-chiese.js, places-ordini.js, places-stefano.js, places-maggiore.js, places-cuore.js).
const CHIESE = [
  ['San Petronio', 1, 121], ['Sacro Cuore di Gesù', 270, -1556], ['Santo Stefano', 462, 202], ['San Domenico', 140, 473], ['San Francesco', -573, -103],
  ['San Giacomo Maggiore', 517, -201], ['Santa Maria dei Servi', 781, 252], ['Santa Maria della Vita', 128, 43], ['Cattedrale di San Pietro', 45, -216],
  ['San Giovanni in Monte', 459, 369], ['San Martino', 322, -359], ['Santi Bartolomeo e Gaetano', 345, -56],
];
const pts = l => l.map(([name, x, z, yaw]) => ({ name, x, z, yaw }));
// Railway stations (OpenStreetMap) and the coach station
const LAT0 = 44.4938 * Math.PI / 180, MLAT = 111132.92 - 559.82 * Math.cos(2 * LAT0) + 1.175 * Math.cos(4 * LAT0), MLON = 111412.84 * Math.cos(LAT0) - 93.5 * Math.cos(3 * LAT0);
// the parts of Bologna Centrale (layers/binari.js), in the station's own frame; `below` puts you on a level underground
const CENTRALE = [
  ['Alta Velocità · binari 16–19', -60, 123, 1.39, 'Bologna Centrale, −23 m', -23], ['Alta Velocità · atrio e biglietterie', -60, 132, -.18, '−15 m', -15],
  ['Kiss&Ride e taxi', -50, 122, 1.39, '−7 m', -7.5], ['Sottopassaggio dei binari', -12, 40, -.18, '−4 m', -4.2],
  ['Binari 6 · 7', -30, 62.2, 1.39, 'Bologna Centrale'], ['Piazzale Ovest', -126, -9, 1.39, 'binari 1–7 Ovest'], ['Piazzale Est', 249, 8, -1.75, 'binari 1–4 Est'],
  ['Ingresso AV di via de\' Carracci', -40, 176, 2.96, 'Bolognina'], ['Edicola della Stazione', 50.5, 0, -.18, 'ala est'],
  ['Atrio Ovest · biglietti, sala d\'attesa, Polfer', -82.5, -20, -.18, 'palazzo ovest'],
].map(([name, u, d, yaw, sub, y]) => { const [x, z] = at(u, d); return { name, x, z, yaw, sub, below: y === undefined ? undefined : [u, d, y] }; });
// the cafés and the burger restaurant in the pavilions of the station
const STATION_BARS = [['Bar della Stazione (padiglione ovest)', -41.8, -21], ['Caffetteria della Stazione (padiglione est)', 80.3, -21], ['Caffè del Piazzale (Stazione)', -41.8, -60], ['Burger Kong (Stazione)', 80.6, -61]]
  .map(([name, u, d]) => { const [x, z] = at(u, d); return { name, x, z, yaw: -.18, sub: 'Piazza delle Medaglie d\'Oro' }; });
const STAZIONI = [
  ['Bologna Centrale (Marconi Express)', 44.5071879, 11.342818], ['Lazzaretto (Marconi Express)', 44.5178846, 11.3178738],
  ['Bologna Zanolini', 44.4978306, 11.3597377], ['Bologna San Vitale', 44.496028, 11.3730902], ['Bologna Rimesse', 44.4939573, 11.3736096], ['Bologna Santa Rita', 44.4956326, 11.3834116], ['Bologna Via Larga', 44.496754, 11.3925763], ['Bologna Roveri', 44.4982873, 11.4093454],
  ['Bologna Mazzini', 44.4826161, 11.3762573], ['Bologna San Ruffillo', 44.4626716, 11.3730831], ['Bologna Fiere', 44.5128098, 11.3686679], ['Bologna Corticella', 44.5519633, 11.3541735], ['Casteldebole', 44.5035645, 11.2745798], ['Bologna Borgo Panigale', 44.5151514, 11.2849781],
].map(([name, lat, lon]) => ({ name, x: (lon - 11.3430) * MLON, z: -(lat - 44.4938) * MLAT })).concat({ name: 'Bologna Centrale', x: 23.9, z: -1323.9, yaw: -.18, sub: 'Piazza delle Medaglie d\'Oro' }, { name: 'Autostazione', x: 228.4, z: -1158.8, yaw: -1.88, sub: 'Piazza XX Settembre · atrio e biglietterie' }, { name: 'Autostazione · pensiline', x: 331, z: -1137, yaw: -2.02, sub: '23 stalli dei pullman' }, { name: 'Autostazione', x: 268, z: -1147, sub: 'autobus' }, ...CENTRALE);
// Bus and tram stops, from the transit layer or, without it, from its data file. Stops with the same name standing close together
// (the two sides of the road) become one entry; its parts are shown one by one when the map is close enough.
function makeStops(ctx) {
  const out = { bus: [], tram: [] }; let ready = false, asked = false;
  const sorted = set => [...set].sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
  const fill = stops => {
    ready = true;
    for (const s of stops) {
      const all = out[s.tram ? 'tram' : 'bus']; let e = null; for (const q of all) if (q.name === s.name && Math.hypot(q.x - s.x, q.z - s.z) < 170) { e = q; break; }
      if (!e) all.push(e = { name: s.name, x: s.x, z: s.z, lines: new Set(), parts: [] }); e.parts.push({ x: s.x, z: s.z }); for (const l of s.lines) e.lines.add(l);
      e.x = e.parts.reduce((a, p) => a + p.x, 0) / e.parts.length; e.z = e.parts.reduce((a, p) => a + p.z, 0) / e.parts.length;
    }
    for (const e of [...out.bus, ...out.tram]) { const l = sorted(e.lines); e.sub = l.length ? (l.length > 1 ? 'linee ' : 'linea ') + l.join(', ') : ''; }
  };
  const load = () => {
    const net = ctx.transit?.net; if (net) { fill(net.stops.map(s => ({ x: s.x, z: s.z, name: s.name, tram: s.tram, lines: s.calls.map(c => c.r.line.ref) }))); return; }
    if (asked) return; asked = true;
    ctx.json('transit').then(d => { const l = []; for (let i = 0; i < d.stops.length; i += 6) l.push({ x: d.stops[i] / 10, z: d.stops[i+1] / 10, name: d.names[d.stops[i+3]], tram: d.stops[i+4] & 1, lines: [] }); for (const r of d.routes) for (let i = 0; i < r.st.length; i += 2) l[r.st[i]]?.lines.push(d.lines[r.l].ref); fill(l); ctx.poi?.refresh?.(); }).catch(e => console.warn('stops:', e.message));
  };
  return kind => { if (!ready) load(); return out[kind]; };
}
// icon: small round sign instead of a pill, with the name beside it below `names` metres of height; split: below this height the
// parts of an entry are shown; level: who gives way when there is no room (0 last)
// parts of the lists above that are places to walk into
const VISIT = ['Sottopassaggio dei binari', 'Kiss&Ride e taxi', 'Alta Velocità · atrio e biglietterie', 'Alta Velocità · binari 16–19', 'Edicola della Stazione',
  'Bar della Stazione (padiglione ovest)', 'Caffetteria della Stazione (padiglione est)', 'Memoriale 2 agosto 1980 (sala d\'attesa)', 'Memoriale della Shoah'];
const named = () => { const all = [...CENTRALE, ...STATION_BARS, ...pts(LUOGHI)]; return VISIT.map(n => all.find(p => p.name === n)).filter(Boolean); };
const makeCats = (ctx, stops = makeStops(ctx)) => [
  // where the missions are (ctx.missions.places()). own: they are drawn by their own pins, which this box shows or hides;
  // the row is there only while there is at least one
  { id: 'missioni', glyph: '◆', name: 'Missioni', color: '#e8590c', own: true, transient: true, maxH: 9000, list: () => ctx.missions?.places?.() || [] },
  // always on: the map shows every place you can go into
  { id: 'visitabili', glyph: '🚪', name: 'Da visitare (si entra)', color: '#ffaa28', ink: '#7a4a00', always: true, maxH: 9000, list: () => visitable(ctx, named()) },
  { id: 'luoghi', glyph: '🏛️', name: 'Monumenti e luoghi', color: '#a8432a', maxH: 9000, list: pts(LUOGHI) },
  { id: 'chiese', glyph: '⛪', name: 'Chiese', color: '#6b4fa8', maxH: 780, list: pts(CHIESE) },
  { id: 'biblioteche', glyph: '📚', name: 'Biblioteche e sale studio', color: '#2f6b8a', maxH: 9000, list: () => (ctx.salaborsa ? [ctx.salaborsa.poi] : []).concat(ctx.luoghi?.studio || []) },
  { id: 'tabacchi', glyph: '🚬', icon: 'sign:T', names: 0, name: 'Tabaccherie', color: '#a8791c', maxH: 480, list: () => (ctx.tobacco?.shops || []).map(s => ({ name: s.name, x: s.x, z: s.z })) },
  { id: 'locali', glyph: '🍷', icon: 'sign:🍷', names: 0, name: 'Bar e locali', color: '#1d7f86', maxH: 2500, list: () => (ctx.scuderia ? [{ name: 'La Scuderia', x: ctx.scuderia.door[0], z: ctx.scuderia.door[1], sub: 'Piazza Verdi 2' }] : []).concat(ctx.freud ? [{ name: 'Bar Freud', x: ctx.freud.door[0], z: ctx.freud.door[1], sub: 'Piazza Verdi 4/a' }] : [], ctx.giannino ? [{ name: 'Gelateria Giannino', x: ctx.giannino.door[0], z: ctx.giannino.door[1], sub: 'via San Vitale 2/a' }] : [], STATION_BARS, ctx.salaborsa ? [ctx.salaborsa.bar] : [], ctx.caffe?.spots() || [], ctx.luoghi?.locali || []) },
  { id: 'negozi', glyph: '🛍️', icon: 'sign:🛍️', names: 0, name: 'Negozi', color: '#9c2a22', maxH: 1600, list: () => (ctx.unibostore ? [{ name: 'UniBo Store', x: ctx.unibostore.door[0], z: ctx.unibostore.door[1], sub: 'Piazza Verdi 2/a' }] : []) },
  { id: 'bici', glyph: '🚲', icon: 'sign:🚲', names: 0, name: 'Bici RideBolo', color: '#d81f3a', maxH: 640, list: () => (ctx.bikeshare?.stations || []).map(s => ({ name: s.name, x: s.x, z: s.z, sub: `${s.bikes} bici` })).concat((ctx.bikeshare?.free?.() || []).map(f => ({ name: f.name, x: f.x, z: f.z, sub: `⚡ ${f.battery}% · in giro` }))) },
  { id: 'bus', name: 'Fermate bus', color: '#1f6f54', ink: '#1a4d3c', icon: 'bus', names: 0, split: 190, level: 2, maxH: 9000, list: () => stops('bus') },
  { id: 'tram', name: 'Fermate tram', color: '#c8202a', ink: '#8c1a20', icon: 'tram', names: 0, split: 190, level: 1, maxH: 9000, list: () => stops('tram') },
  { id: 'stazioni', name: 'Stazioni', color: '#28527a', ink: '#1e3d5b', icon: 'train', names: 3200, maxH: 9000, list: STAZIONI },
  { id: 'spacciatori', glyph: '🌿', icon: 'sign:🌿', names: 0, name: 'Spacciatori', color: '#4f7a28', maxH: 9000, list: () => (ctx.studentlife?.dealers || []).map(d => ({ name: d.name, x: d.x, z: d.z, sub: d.place })) },
];
const LIST_MAX = 40, plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export async function add(ctx) {
  const css = document.createElement('style'); css.textContent = `
#poi-menu { position: fixed; left: 14px; top: calc(104px + env(safe-area-inset-top)); z-index: 2; width: min(264px, calc(calc(100vw / var(--ui, 1)) - 28px)); font-size: 14px; transition: opacity .25s; }
#poi-toggle { display: flex; align-items: center; gap: 8px; width: 100%; justify-content: space-between; background: var(--paper); color: var(--ink); box-shadow: 0 2px 14px #2b1d1640; min-height: 40px; font-weight: 600; }
#poi-toggle:hover { background: #ead9c1; } #poi-toggle .caret { transition: transform .2s; } #poi-toggle[aria-expanded=true] .caret { transform: rotate(180deg); }
#poi-panel { margin-top: 6px; background: var(--paper); color: var(--ink); border-radius: 9px; box-shadow: 0 2px 14px #2b1d1640; padding: 6px; max-height: min(calc(52vh / var(--ui, 1)), 440px); overflow-y: auto; }
#poi-panel[hidden] { display: none; }
.poi-row { display: flex; align-items: center; gap: 2px; }
.poi-check { display: flex; align-items: center; gap: 8px; flex: 1 1 auto; padding: 6px 6px; min-height: 38px; border-radius: 6px; cursor: pointer; user-select: none; }
.poi-check:hover { background: #ead9c1; } .poi-check input { width: 16px; height: 16px; accent-color: var(--brick); margin: 0; flex: 0 0 auto; }
.poi-check .dot { width: 10px; height: 10px; border-radius: 50%; flex: 0 0 auto; box-shadow: 0 0 0 2px #fffaf1; }
.poi-check em { margin-left: auto; font-style: normal; font-size: 12px; color: #8a6f5c; padding-right: 4px; }
.poi-more { background: none; padding: 0; min-height: 34px; width: 32px; color: #6b5748; } .poi-more:hover { background: #ead9c1; } .poi-more[aria-expanded=true] { transform: rotate(90deg); }
.poi-list { padding: 2px 4px 8px 30px; display: flex; flex-direction: column; gap: 1px; } .poi-list[hidden] { display: none; } .poi-rows { display: flex; flex-direction: column; gap: 1px; }
.poi-all { display: flex; gap: 6px; padding: 2px 2px 6px; } .poi-all button { flex: 1 1 0; background: #ead9c1; min-height: 36px; padding: 0 8px; font-size: 13px; font-weight: 600; border-radius: 6px; } .poi-all button:hover { background: #dfc9aa; }
.poi-find { width: 100%; height: 32px; margin: 2px 0 4px; padding: 0 9px; border: 1px solid var(--line); border-radius: 6px; background: #fffaf1; font-size: 13px; }
.poi-list button em { font-style: normal; display: block; font-size: 11px; color: #8a6f5c; }
.poi-list button { text-align: left; padding: 5px 8px; min-height: 32px; font-size: 13px; white-space: normal; display: flex; justify-content: space-between; gap: 8px; align-items: baseline; border-radius: 5px; }
.poi-list button:hover { background: #ead9c1; } .poi-list button small { color: #8a6f5c; font-size: 11px; white-space: nowrap; } .poi-list .empty { font-size: 12px; color: #8a6f5c; padding: 4px 8px; }
@media (max-width: 640px) { #poi-menu { left: 8px; top: calc(104px + env(safe-area-inset-top)); width: min(238px, calc(calc(100vw / var(--ui, 1)) - 16px)); } #poi-panel { max-height: calc(40vh / var(--ui, 1)); } }
@media (max-height: 560px) and (min-width: 641px) { #poi-menu { top: calc(96px + env(safe-area-inset-top)); } #poi-panel { max-height: calc(34vh / var(--ui, 1)); } }`;
  document.head.append(css);
  const CATS = makeCats(ctx);
  ctx.poi = { cats: CATS, active: new Set(CATS.map(c => c.id)) };      // everything is on the map until one unticks it
  const box = document.createElement('div'); box.id = 'poi-menu';
  box.innerHTML = `<button id="poi-toggle" aria-expanded="false" aria-controls="poi-panel"><span><b style="color:var(--brick)">◎</b> Punti di interesse</span><span class="caret">▾</span></button>
  <div id="poi-panel" hidden></div>`;
  document.body.append(box);
  const panel = box.querySelector('#poi-panel'), toggle = box.querySelector('#poi-toggle');
  const rows = new Map();
  const closePanel = () => { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); };
  const allRow = document.createElement('div'); allRow.className = 'poi-all';
  allRow.innerHTML = `<button type="button" data-all="1">Seleziona tutto</button><button type="button" data-all="0">Deseleziona tutto</button>`;
  panel.append(allRow);
  const setAll = on => { for (const c of CATS) { if (on || c.always) ctx.poi.active.add(c.id); else ctx.poi.active.delete(c.id); } for (const r of rows.values()) { r.input.checked = on || r.input.disabled; r.refresh(); } };
  allRow.querySelector('[data-all="1"]').addEventListener('click', () => setAll(true));
  allRow.querySelector('[data-all="0"]').addEventListener('click', () => setAll(false));
  for (const c of CATS) {
    const row = document.createElement('div'); row.className = 'poi-row';
    row.innerHTML = `<label class="poi-check"><input type="checkbox" ${ctx.poi.active.has(c.id) ? 'checked' : ''} aria-label="${c.name}">${c.glyph ? `<span class="glyph" aria-hidden="true">${c.glyph}</span>` : `<span class="dot" style="background:${c.color}"></span>`}<span>${c.name}</span><em></em></label><button class="poi-more" aria-expanded="false" aria-label="Elenco ${c.name}">▸</button>`;
    panel.append(row);
    const list = document.createElement('div'); list.className = 'poi-list'; list.hidden = true; panel.append(list);
    const find = document.createElement('input'), out = document.createElement('div'); find.type = 'search'; find.className = 'poi-find'; find.placeholder = 'Cerca…'; find.autocomplete = 'off'; find.setAttribute('aria-label', `Cerca in ${c.name}`); out.className = 'poi-rows'; list.append(find, out);
    // what is typed here must not reach the game's keyboard commands (M closes the map, WASD move it)
    for (const n of ['keydown', 'keyup', 'keypress']) find.addEventListener(n, e => e.stopPropagation()); find.addEventListener('input', () => fill());
    if (c.always) row.querySelector('input').disabled = true;
    const input = row.querySelector('input'), more = row.querySelector('.poi-more'), count = row.querySelector('em');
    const items = () => { try { return typeof c.list === 'function' ? c.list() : c.list; } catch { return []; } };
    let shown = [], drawn = '';
    out.addEventListener('click', e => { const p = shown[+e.target.closest('button')?.dataset.i]; if (!p) return; closePanel(); if (!MODE.tools) return void ctx.nav?.setWaypoint?.(p.x, p.z);      // the story: the way there, not the jump
      ctx.goToPlace?.(p.x, p.z, p.name)?.then(() => { if (p.yaw !== undefined) { const w = ctx.walker?.get(); if (w) ctx.walker.set(w.x, w.z, p.yaw); } if (p.below) ctx.binari?.jump(...p.below, p.yaw); }); });     // some places say which way to look
    const fill = () => {
      const arr = items(); count.textContent = arr.length || ''; find.hidden = arr.length < 12;
      const px = ctx.player?.x ?? 0, pz = ctx.player?.z ?? 0, words = plain(find.value).split(/\s+/).filter(Boolean), far = p => Math.hypot(p.x - px, p.z - pz);
      const hits = words.length ? arr.filter(p => { const t = plain(p.name + ' ' + (p.sub || '')); return words.every(w => t.includes(w)); }) : arr.slice(); hits.sort((a, b) => far(a) - far(b)); shown = hits.slice(0, LIST_MAX);
      let html = shown.map((p, i) => { const m = far(p), d = m > 950 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m / 10) * 10 + ' m', long = p.sub && p.sub.length > 10; return `<button data-i="${i}"><span>${esc(p.name)}${long ? `<em>${esc(p.sub)}</em>` : ''}</span><small>${p.sub && !long ? esc(p.sub) + ' · ' : ''}${d}</small></button>`; }).join('');
      if (!shown.length) html = `<div class="empty">${words.length ? 'Nessun risultato.' : 'Nessun elemento per ora.'}</div>`; else if (hits.length > shown.length) html += `<div class="empty">I ${shown.length} più vicini su ${hits.length}: usa la ricerca per gli altri.</div>`;
      if (html !== drawn) { drawn = html; out.innerHTML = html; }          // an unchanged list keeps its scroll and focus
    };
    const refresh = () => {
      if (c.transient) { const none = !items().length; row.hidden = none; if (none) { list.hidden = true; more.setAttribute('aria-expanded', 'false'); } }
      if (!list.hidden) fill(); else { const arr = items(); count.textContent = arr.length || ''; }
    };
    input.addEventListener('change', () => { if (input.checked) ctx.poi.active.add(c.id); else ctx.poi.active.delete(c.id); refresh(); });
    more.addEventListener('click', () => { const open = list.hidden; list.hidden = !open; more.setAttribute('aria-expanded', String(open)); panel.querySelectorAll('.poi-list').forEach(l => { if (l !== list) { l.hidden = true; const m = l.previousElementSibling?.querySelector('.poi-more'); if (m) m.setAttribute('aria-expanded', 'false'); } }); if (open) fill(); });
    if (c.transient) row.hidden = !items().length;
    rows.set(c.id, { input, more, list, fill, refresh });
  }
  toggle.addEventListener('click', () => { const open = panel.hidden; panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); if (open) for (const r of rows.values()) r.refresh(); });
  setInterval(() => { if (!panel.hidden) for (const r of rows.values()) r.refresh(); }, 2500);
  ctx.poi.refresh = () => { for (const r of rows.values()) r.refresh(); };
  ctx.poi.close = closePanel;
  // The menu belongs to the big map: on foot there is no POI layer on the minimap, so the menu stays out of the way
  let shown = null;
  return () => { const on = ctx.mode === 'fly'; if (on === shown) return; shown = on; box.style.display = on ? '' : 'none'; if (!on) closePanel(); };
}
