// Points of interest: a collapsible menu on the left of the map. Each category can be shown on the big map
// and on the minimap, and its places can be opened as a list to jump straight there.
const LUOGHI = [
  ['Piazza Maggiore', 13, 11], ['Due Torri', 300, -45], ['Fontana del Nettuno', -27, -52], ['Palazzo Re Enzo', 15, -57],
  ['Archiginnasio', 42, 202], ['Teatro Comunale', 599, -299], ['Cinema Modernissimo', 76, -80], ['Montagnola', 235, -927],
  ['Giardini Margherita', 780, 1220], ['San Luca', -3572, 1632], ['Stadio Dall\'Ara', -2614, 157], ['Certosa', -3250, 250],
  ['Memoriale della Shoah', 205, -1434], ['Autostazione', 268, -1147], ['Stazione Centrale', -5, -1352], ['Porta Saragozza', -1046, 365], ['Porta Galliera', 139, -1145],
  ['Porta Santo Stefano', 1055, 1009], ['Porta San Donato', 1066, -513], ['Porta San Vitale', 1099, -22], ['Porta Maggiore', 1136, 415],
  ['Porta Lame', -771, -947], ['Porta Mascarella', 770, -925], ['Porta San Felice', -1254, -605], ['Torre Prendiparte', 138, -244],
  ['Torre Galluzzi', -65, 218], ['Torre dell\'Orologio', -64, 19],
];
const CHIESE = [
  ['San Petronio', 1, 121], ['Sacro Cuore di Gesù', 270, -1556], ['Santo Stefano', 462, 202], ['San Domenico', 140, 473], ['San Francesco', -573, -103],
  ['San Giacomo Maggiore', 517, -201], ['Santa Maria dei Servi', 781, 252], ['Santa Maria della Vita', 128, 43], ['Cattedrale di San Pietro', 45, -216],
  ['San Paolo Maggiore', -246, 329], ['San Giovanni in Monte', 459, 369], ['Santa Maria Maggiore', -125, -478], ['San Michele in Bosco', -79, 1311],
  ['San Martino', 322, -359], ['Santi Bartolomeo e Gaetano', 345, -56], ['San Donato', 346, -166], ['Santa Maria Maddalena', 885, -394],
  ['San Sigismondo', 740, -235], ['Santa Cristina', 965, 572], ['San Giuliano', 990, 975], ['Santa Maria della Misericordia', 499, 1034],
  ['Santi Vitale e Agricola', 482, 174], ['Santa Maria della Pioggia', -105, -569], ['San Salvatore', -303, -3], ['Sant\'Isaia', -730, -7],
  ['Santa Maria della Carità', -926, -412], ['Santa Caterina di Strada Maggiore', 957, 293], ['Santa Maria Incoronata', 1076, -278],
  ['Sant\'Antonio (Antoniano)', 1289, 849], ['Chiesa del Baraccano', 855, 983], ['Santa Maria della Pietà', 994, -57],
];
const MUSEI = [
  ['Pinacoteca Nazionale', 798, -456], ['Museo Civico Archeologico', 68, 121], ['Museo Civico Medievale', -75, -275], ['Museo di Palazzo Poggi', 763, -313],
  ['Museo della Specola', 754, -319], ['Museo Morandi', 965, 506], ['Museo Ebraico', 393, -233], ['Palazzo Fava', -51, -277],
  ['Palazzo Albergati', -683, 429], ['Palazzo Pallavicini', -683, -307], ['Orto Botanico', 773, -656], ['Museo della Storia di Bologna', 288, 135],
  ['Museo della Musica', 577, 104], ['Raccolta Lercaro', -431, -546], ['Casa Lucio Dalla', -86, 152], ['Museo Carducci', 1141, 630],
  ['Biblioteca Salaborsa', -125, -108],
];
const pts = l => l.map(([name, x, z]) => ({ name, x, z }));
// Railway stations (OpenStreetMap) and the coach station
const LAT0 = 44.4938 * Math.PI / 180, MLAT = 111132.92 - 559.82 * Math.cos(2 * LAT0) + 1.175 * Math.cos(4 * LAT0), MLON = 111412.84 * Math.cos(LAT0) - 93.5 * Math.cos(3 * LAT0);
const STAZIONI = [
  ['Bologna Centrale', 44.5058779, 11.3433433], ['Bologna Centrale Alta Velocità', 44.507242, 11.3429171], ['Bologna Centrale (Marconi Express)', 44.5071879, 11.342818], ['Lazzaretto (Marconi Express)', 44.5178846, 11.3178738],
  ['Bologna Zanolini', 44.4978306, 11.3597377], ['Bologna San Vitale', 44.496028, 11.3730902], ['Bologna Rimesse', 44.4939573, 11.3736096], ['Bologna Santa Rita', 44.4956326, 11.3834116], ['Bologna Via Larga', 44.496754, 11.3925763], ['Bologna Roveri', 44.4982873, 11.4093454],
  ['Bologna Mazzini', 44.4826161, 11.3762573], ['Bologna San Ruffillo', 44.4626716, 11.3730831], ['Bologna Fiere', 44.5128098, 11.3686679], ['Bologna Corticella', 44.5519633, 11.3541735], ['Casteldebole', 44.5035645, 11.2745798], ['Bologna Borgo Panigale', 44.5151514, 11.2849781],
].map(([name, lat, lon]) => ({ name, x: (lon - 11.3430) * MLON, z: -(lat - 44.4938) * MLAT })).concat({ name: 'Autostazione', x: 268, z: -1147, sub: 'autobus' });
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
const makeCats = (ctx, stops = makeStops(ctx)) => [
  { id: 'luoghi', name: 'Monumenti e luoghi', color: '#a8432a', maxH: 9000, list: pts(LUOGHI) },
  { id: 'chiese', name: 'Chiese', color: '#6b4fa8', maxH: 780, list: pts(CHIESE) },
  { id: 'musei', name: 'Musei', color: '#2d6f86', maxH: 660, list: pts(MUSEI) },
  { id: 'tabacchi', name: 'Tabaccherie', color: '#a8791c', maxH: 480, list: () => (ctx.tobacco?.shops || []).map(s => ({ name: s.name, x: s.x, z: s.z })) },
  { id: 'bici', name: 'Bici RideBolo', color: '#d81f3a', maxH: 640, list: () => (ctx.bikeshare?.stations || []).map(s => ({ name: s.name, x: s.x, z: s.z, sub: `${s.bikes} bici` })) },
  { id: 'bus', name: 'Fermate bus', color: '#1f6f54', ink: '#1a4d3c', icon: 'bus', names: 430, split: 190, level: 2, maxH: 9000, list: () => stops('bus') },
  { id: 'tram', name: 'Fermate tram', color: '#c8202a', ink: '#8c1a20', icon: 'tram', names: 900, split: 190, level: 1, maxH: 9000, list: () => stops('tram') },
  { id: 'stazioni', name: 'Stazioni', color: '#28527a', ink: '#1e3d5b', icon: 'train', names: 3200, maxH: 9000, list: STAZIONI },
  { id: 'spacciatori', name: 'Spacciatori', color: '#4f7a28', maxH: 9000, list: () => (ctx.studentlife?.dealers || []).map(d => ({ name: d.name, x: d.x, z: d.z, sub: d.place })) },
];
const LIST_MAX = 40, plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export async function add(ctx) {
  const css = document.createElement('style'); css.textContent = `
#poi-menu { position: fixed; left: 14px; top: calc(104px + env(safe-area-inset-top)); z-index: 2; width: min(264px, calc(100vw - 28px)); font-size: 14px; transition: opacity .25s; }
#poi-toggle { display: flex; align-items: center; gap: 8px; width: 100%; justify-content: space-between; background: var(--paper); color: var(--ink); box-shadow: 0 2px 14px #2b1d1640; min-height: 40px; font-weight: 600; }
#poi-toggle:hover { background: #ead9c1; } #poi-toggle .caret { transition: transform .2s; } #poi-toggle[aria-expanded=true] .caret { transform: rotate(180deg); }
#poi-panel { margin-top: 6px; background: var(--paper); color: var(--ink); border-radius: 9px; box-shadow: 0 2px 14px #2b1d1640; padding: 6px; max-height: min(52vh, 440px); overflow-y: auto; }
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
@media (max-width: 640px) { #poi-menu { left: 8px; top: calc(104px + env(safe-area-inset-top)); width: min(238px, calc(100vw - 16px)); } #poi-panel { max-height: 40vh; } }
@media (max-height: 560px) and (min-width: 641px) { #poi-menu { top: calc(96px + env(safe-area-inset-top)); } #poi-panel { max-height: 34vh; } }`;
  document.head.append(css);
  const CATS = makeCats(ctx);
  ctx.poi = { cats: CATS, active: new Set(['luoghi']) };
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
  const setAll = on => { for (const c of CATS) { if (on) ctx.poi.active.add(c.id); else ctx.poi.active.delete(c.id); } for (const r of rows.values()) { r.input.checked = on; r.refresh(); } };
  allRow.querySelector('[data-all="1"]').addEventListener('click', () => setAll(true));
  allRow.querySelector('[data-all="0"]').addEventListener('click', () => setAll(false));
  for (const c of CATS) {
    const row = document.createElement('div'); row.className = 'poi-row';
    row.innerHTML = `<label class="poi-check"><input type="checkbox" ${ctx.poi.active.has(c.id) ? 'checked' : ''} aria-label="${c.name}"><span class="dot" style="background:${c.color}"></span><span>${c.name}</span><em></em></label><button class="poi-more" aria-expanded="false" aria-label="Elenco ${c.name}">▸</button>`;
    panel.append(row);
    const list = document.createElement('div'); list.className = 'poi-list'; list.hidden = true; panel.append(list);
    const find = document.createElement('input'), out = document.createElement('div'); find.type = 'search'; find.className = 'poi-find'; find.placeholder = 'Cerca…'; find.autocomplete = 'off'; find.setAttribute('aria-label', `Cerca in ${c.name}`); out.className = 'poi-rows'; list.append(find, out);
    // what is typed here must not reach the game's keyboard commands (M closes the map, WASD move it)
    for (const n of ['keydown', 'keyup', 'keypress']) find.addEventListener(n, e => e.stopPropagation()); find.addEventListener('input', () => fill());
    const input = row.querySelector('input'), more = row.querySelector('.poi-more'), count = row.querySelector('em');
    const items = () => { try { return typeof c.list === 'function' ? c.list() : c.list; } catch { return []; } };
    let shown = [], drawn = '';
    out.addEventListener('click', e => { const p = shown[+e.target.closest('button')?.dataset.i]; if (!p) return; closePanel(); ctx.goToPlace?.(p.x, p.z, p.name); });
    const fill = () => {
      const arr = items(); count.textContent = arr.length || ''; find.hidden = arr.length < 12;
      const px = ctx.player?.x ?? 0, pz = ctx.player?.z ?? 0, words = plain(find.value).split(/\s+/).filter(Boolean), far = p => Math.hypot(p.x - px, p.z - pz);
      const hits = words.length ? arr.filter(p => { const t = plain(p.name + ' ' + (p.sub || '')); return words.every(w => t.includes(w)); }) : arr.slice(); hits.sort((a, b) => far(a) - far(b)); shown = hits.slice(0, LIST_MAX);
      let html = shown.map((p, i) => { const m = far(p), d = m > 950 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m / 10) * 10 + ' m', long = p.sub && p.sub.length > 10; return `<button data-i="${i}"><span>${esc(p.name)}${long ? `<em>${esc(p.sub)}</em>` : ''}</span><small>${p.sub && !long ? esc(p.sub) + ' · ' : ''}${d}</small></button>`; }).join('');
      if (!shown.length) html = `<div class="empty">${words.length ? 'Nessun risultato.' : 'Nessun elemento per ora.'}</div>`; else if (hits.length > shown.length) html += `<div class="empty">I ${shown.length} più vicini su ${hits.length}: usa la ricerca per gli altri.</div>`;
      if (html !== drawn) { drawn = html; out.innerHTML = html; }          // an unchanged list keeps its scroll and focus
    };
    const refresh = () => { if (!list.hidden) fill(); else { const arr = items(); count.textContent = arr.length || ''; } };
    input.addEventListener('change', () => { if (input.checked) ctx.poi.active.add(c.id); else ctx.poi.active.delete(c.id); refresh(); });
    more.addEventListener('click', () => { const open = list.hidden; list.hidden = !open; more.setAttribute('aria-expanded', String(open)); panel.querySelectorAll('.poi-list').forEach(l => { if (l !== list) { l.hidden = true; const m = l.previousElementSibling?.querySelector('.poi-more'); if (m) m.setAttribute('aria-expanded', 'false'); } }); if (open) fill(); });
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
