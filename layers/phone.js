// A smartphone in the pocket (P): apps — Moviti for transport, RideBolo for bike sharing, photo mode and its gallery.
import { notify } from '../lib/notify.js';
import { scrollUI } from '../lib/phone-scroll.js';
import { musicUI } from '../lib/phone-music-ui.js';
import { fitMap, mountPhoneMap } from '../lib/phone-map.js';
import { listPhotos, deletePhoto } from '../lib/photo-store.js';
import { MESSAGES_CSS, renderMessages, renderContacts } from '../lib/phone-messages.js';
export async function add(ctx) {
  const css = document.createElement('style'); css.textContent = `
#phone { position: fixed; top: 0; right: 0; height: 100%; max-width: calc(100vw / var(--ui, 1)); z-index: 5; display: flex; align-items: center; padding: 12px max(14px, env(safe-area-inset-right)) 12px 0; pointer-events: none; }
#phone[hidden] { display: none; }
body.phone-open #quickhelp { opacity: 0; pointer-events: none; }
#phone-frame { pointer-events: auto; width: min(376px, calc(calc(100vw / var(--ui, 1)) - 28px)); height: min(744px, calc(calc(100vh / var(--ui, 1)) - 24px)); height: min(744px, calc(calc(100dvh / var(--ui, 1)) - 24px)); background: #141518; border-radius: 46px; padding: 11px; box-shadow: 0 24px 70px #000a, 0 0 0 2px #3a3d42 inset, 0 0 0 5px #0c0d0f; display: flex; }
#phone-screen { flex: 1 1 auto; min-width: 0; border-radius: 36px; overflow: hidden; background: #f4efe6; display: flex; flex-direction: column; position: relative; }
#phone-status { flex: 0 0 auto; display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 12px 4px 22px; font-size: 12px; font-weight: 700; color: #33261d; letter-spacing: .02em; }
#phone-sig { display: flex; align-items: center; gap: 4px; }
#phone-close { flex: 0 0 auto; width: 28px; height: 28px; min-height: 0; padding: 0; border-radius: 50%; background: #e8dcc9; color: #2b1d16; font-size: 19px; line-height: 1; display: grid; place-items: center; }
#phone-close:hover { background: #dccbb2; }
#phone-app { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; scrollbar-width: none; position: relative; }
#phone-app::-webkit-scrollbar { display: none; }
#phone-app :is(button,input[type=range],label[role=button]):focus-visible { outline: 3px solid #fff8ee; outline-offset: 2px; box-shadow: 0 0 0 5px #7b351d; position: relative; z-index: 3; }
#phone-bar { flex: 0 0 auto; height: 18px; display: grid; place-items: center; } #phone-bar::after { content: ''; width: 112px; height: 4px; border-radius: 3px; background: #2b1d16a0; }
.p-head { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 8px; padding: 8px 12px 10px; background: #f4efe6f2; backdrop-filter: blur(6px); border-bottom: 1px solid #d9c9b3; }
.p-head h2 { margin: 0; font-size: 19px; font-weight: 700; color: #2b1d16; line-height: 1.15; } .p-head small { display: block; font-size: 11.5px; color: #7d6654; font-weight: 500; }
.p-back { flex: 0 0 auto; width: 36px; min-height: 36px; padding: 0; border-radius: 50%; background: #e8dcc9; font-size: 24px; line-height: 1; color: #2b1d16; display: grid; place-items: center; padding-bottom: 3px; }
.p-back:hover { background: #dccbb2; }
.p-home { min-height: 100%; background: linear-gradient(180deg, #b9563a 0%, #d98d5f 38%, #f4efe6 78%); padding: 18px 10px 24px; box-sizing: border-box; }
.p-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px 6px; padding: 8px 2px; }
.p-app { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 4px 0; min-width: 0; background: none; min-height: 0; border-radius: 16px; white-space: normal; color: #2b1d16; } .p-app:hover { background: #ffffff50; }
.p-ic { width: min(78px, 100%); aspect-ratio: 1; border-radius: 22%; display: grid; place-items: center; font-size: clamp(26px, calc(7vw / var(--ui, 1)), 42px); line-height: 1; box-shadow: 0 6px 16px #2b1d1640; }
.p-ic { position: relative; } .p-badge { position: absolute; top: -6px; right: -6px; min-width: 21px; height: 21px; padding: 0 5px; box-sizing: border-box; border-radius: 11px; background: #e5252f; color: #fff; border: 2px solid #f4efe6; font: 700 12px/17px system-ui, sans-serif; text-align: center; }
.p-ic.scroll { background: linear-gradient(160deg, #2b2b33, #0d0d11); color: #fff; }
.p-ic.radio { background: linear-gradient(135deg, #3b1d6e, #d6317a); }
.p-ic.events { background: linear-gradient(160deg, #ab68e6, #6639ae); color: #fff; } .p-ic.moviti { background: linear-gradient(160deg, #ffd24a, #f29a24); color: #3a2208; } .p-ic.ridebolo { background: linear-gradient(160deg, #ee3a52, #b7132b); color: #fff; } .p-ic.photo { background: linear-gradient(160deg, #8fc7ff, #3d78c9); color: #fff; } .p-ic.gallery { background: linear-gradient(160deg, #f7b267, #d96c3b); color: #fff; } .p-ic.contacts { background: linear-gradient(160deg, #9bd0a0, #3f8a60); color: #fff; } .p-ic.call { background: linear-gradient(160deg, #7fe0a8, #1f9d63); color: #fff; }
.p-soon { padding: 34px 18px; text-align: center; color: #6b5748; } .p-soon b { display: block; font-size: 18px; color: #2b1d16; margin-bottom: 6px; }
.p-gallery { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 8px 12px 14px; } .p-shot { border-radius: 11px; overflow: hidden; padding: 0; min-height: 0; background: #d9cdb9; aspect-ratio: 4 / 3; box-shadow: 0 2px 8px #2b1d1630; } .p-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.p-viewer { padding: 8px 12px; } .p-viewer img { width: 100%; display: block; border-radius: 11px; box-shadow: 0 3px 14px #2b1d1640; } .p-viewer-confirm p { margin: 10px 12px 0; font-size: 13px; text-align: center; } [hidden].p-viewer-actions, [hidden].p-viewer-confirm { display: none; } .p-viewer-actions { display: flex; gap: 8px; padding: 10px 12px 4px; } .p-btn { flex: 1 1 0; min-height: 40px; border-radius: 9px; background: #b5532e; color: #fff8ee; font-weight: 700; font-size: 13px; padding: 0 10px; } .p-btn.ghost { background: #e8dcc9; color: #5c2a1c; } .p-btn:hover { background: #9c4326; } .p-btn.ghost:hover { background: #dccbb2; }
.p-app b { font-size: 12px; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.p-tabs { display: flex; gap: 6px; padding: 10px 12px 6px; } .p-tab { flex: 1; min-height: 36px; border-radius: 10px; background: #e8dcc9; font-weight: 600; font-size: 13.5px; color: #4a3a2e; } .p-tab[aria-pressed=true] { background: #2b1d16; color: #fff8ee; }
.p-list { padding: 2px 10px 16px; display: flex; flex-direction: column; gap: 2px; }
.p-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; text-align: left; padding: 9px 8px; min-height: 46px; border-radius: 10px; white-space: normal; border-bottom: 1px solid #e6dac8; }
.p-row:hover { background: #eadfce; } .p-col { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1 1 auto; } .p-col b { font-size: 14px; font-weight: 600; color: #2b1d16; }
.p-col small { font-size: 11.5px; color: #7d6654; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.p-end { flex: 0 0 auto; text-align: right; font-size: 12px; color: #5c4a3c; line-height: 1.3; max-width: 44%; } .p-end b { display: block; font-size: 13px; color: #2b1d16; } .p-end em { font-style: normal; font-weight: 700; color: #a8432a; }
.p-chip { display: inline-block; min-width: 24px; text-align: center; padding: 1px 6px; border-radius: 5px; font-size: 11px; font-weight: 700; line-height: 1.45; background: #ffcf4a; color: #33230a; }
.p-chip.red { background: #c8202a; color: #fff; } .p-chip.green { background: #2f8f46; color: #fff; }
.p-sec { padding: 12px 14px 4px; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #8a6f5c; }
.p-card { margin: 8px 12px 4px; background: #fffaf1; border-radius: 13px; padding: 12px 14px; box-shadow: 0 2px 10px #2b1d1618; }
.p-card h3 { margin: 0 0 2px; font-size: 17px; } .p-card p { margin: 4px 0 0; font-size: 12.5px; color: #6b5748; line-height: 1.45; }
.p-big { display: block; width: 100%; min-height: 44px; border-radius: 11px; background: #d81f3a; color: #fff; font-weight: 700; font-size: 14.5px; margin-top: 10px; } .p-big:hover { background: #b8162f; } .p-big.blue { background: #1f6fe0; } .p-big.blue:hover { background: #1859b8; } .p-big.ghost { background: #e8dcc9; color: #2b1d16; } .p-big.ghost:hover { background: #dccbb2; }
.p-mapline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 6px 0 0; }
.p-row.sel { background: #fbeee0; box-shadow: inset 0 0 0 1.5px #d81f3a; }
.p-empty { padding: 20px 16px; font-size: 13px; color: #7d6654; text-align: center; }
.p-note { margin: 10px 14px 18px; font-size: 11.5px; color: #8a6f5c; line-height: 1.5; } .p-note b { color: #5c4a3c; }
.p-canvas { display: block; width: 100%; border-radius: 12px; background: #e6dccb; touch-action: none; cursor: grab; }
.p-canvas:active { cursor: grabbing; }
.p-map { position: relative; overflow: hidden; border-radius: 12px; }
.p-mapcontrols { position: absolute; top: 8px; right: 7px; display: flex; flex-direction: column; gap: 4px; }
.p-mapcontrols button { min-width: 32px; min-height: 32px; padding: 2px 6px; border: 1px solid #d5cabc; background: #fffdf8; box-shadow: 0 1px 5px #34261520; font-size: 19px; color: #3a3127; }
.p-stopline { width: 100%; text-align: left; min-height: 34px; background: transparent; }
.p-stopline[aria-pressed=true] { background: #eadfce; }
.p-mapfoot { padding: 3px 4px 0; font-size: 10px; color: #7d6654; text-align: right; }
.p-mapwrap { padding: 8px 12px 4px; } .p-stoplist { padding: 0 12px 12px; display: flex; flex-direction: column; }
.p-stopline { display: flex; align-items: center; gap: 10px; padding: 7px 4px; font-size: 13.5px; border-bottom: 1px solid #e6dac8; } .p-stopline i { flex: 0 0 auto; width: 20px; height: 20px; border-radius: 50%; background: #e8dcc9; color: #5c4a3c; font-style: normal; font-size: 10.5px; font-weight: 700; display: grid; place-items: center; } .p-stopline:first-child i, .p-stopline:last-child i { background: #2b1d16; color: #fff8ee; }
.p-tag { display: inline-block; font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 6px; background: #e8dcc9; color: #5c4a3c; }
@media (max-width: 640px) { #phone { padding: 8px max(8px, env(safe-area-inset-right)) 8px 0; } #phone-frame { border-radius: 36px; padding: 8px; width: clamp(240px, calc(78vw / var(--ui, 1)), 340px); height: min(740px, calc(calc(100vh / var(--ui, 1)) - 16px)); height: min(740px, calc(calc(100dvh / var(--ui, 1)) - 16px)); } #phone-screen { border-radius: 29px; } }
@media (max-height: 560px) { #phone { padding-top: 6px; padding-bottom: 6px; } #phone-frame { height: calc(calc(100vh / var(--ui, 1)) - 12px); height: calc(calc(100dvh / var(--ui, 1)) - 12px); border-radius: 30px; padding: 7px; } #phone-screen { border-radius: 24px; } }`;
  css.textContent += MESSAGES_CSS;
  document.head.append(css);
  const tools = document.getElementById('tools'), btn = document.createElement('button'); btn.id = 'phone-btn'; btn.textContent = 'Phone'; btn.title = 'Telefono (P)'; btn.setAttribute('aria-haspopup', 'dialog'); tools?.append(btn);
  const el = document.createElement('div'); el.id = 'phone'; el.hidden = true;
  el.innerHTML = `<div id="phone-frame" role="dialog" aria-label="Telefono"><div id="phone-screen"><div id="phone-status"><span id="phone-clock">--:--</span><span id="phone-sig"><span>▮▮▮ 5G</span><button id="phone-close" type="button" aria-label="Chiudi telefono" title="Chiudi (Esc)">×</button></span></div><div id="phone-app"></div><div id="phone-bar"></div></div></div>`;
  document.body.append(el);
  const app = el.querySelector('#phone-app'), clockEl = el.querySelector('#phone-clock');
  el.querySelector('#phone-close').addEventListener('click', () => closePhone());
  let keyboardPhone = false, focusedView = '';
  let open = false, view = 'home', mvTab = 'stops', mvStop = null, mvLine = null, mvRoute = null, rbSel = null, rbFreeSel = null, routeStop = null;
  let bikeView = {}, routeView = {}, stopView = {}, routeMapId = null, stopMapId = null, mapHandle = null;
  const music = musicUI(ctx);
  const feed = scrollUI();
  const msgView = { who: null };      // the conversation open in Messaggi
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const etaText = t => t < 45 ? 'ora' : `${Math.max(1, Math.round(t / 60))} min`;
  const km = d => d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 5) * 5 + ' m';
  const chip = l => `<span class="p-chip ${l.ref === 'Rossa' ? 'red' : l.ref === 'Verde' ? 'green' : ''}">${esc(l.ref)}</span>`;
  const lineTitle = l => l.ref === 'Rossa' ? 'Linea Rossa' : l.ref === 'Verde' ? 'Linea Verde' : `Linea ${l.ref}`;
  const lineColor = l => l.ref === 'Rossa' ? '#c8202a' : l.ref === 'Verde' ? '#2f8f46' : '#b0631e';
  const setClock = () => { const minutes = Math.floor(ctx.time * 60) % 1440; clockEl.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`; };

  const mapHtml = id => `<div class="p-mapwrap"><div class="p-map"><canvas class="p-canvas" id="${id}" width="680" height="500" aria-label="Mappa di Bologna"></canvas><div class="p-mapcontrols"><button data-map-control="in" title="Ingrandisci" aria-label="Ingrandisci">+</button><button data-map-control="out" title="Riduci" aria-label="Riduci">−</button><button data-map-control="reset" title="Centra mappa" aria-label="Centra mappa">⌖</button></div></div><div class="p-mapfoot">© OpenStreetMap contributors</div></div>`;
  function preserveScroll() { const scroll = app.scrollTop; render(); app.scrollTop = scroll; }
  function renderHome() {
    app.innerHTML = `<div class="p-home">
      <div class="p-grid">
        ${ctx.messages ? `<button class="p-app" data-app="messaggi"><span class="p-ic messages">💬${ctx.messages.unread ? `<i class="p-badge">${ctx.messages.unread}</i>` : ''}</span><b>Messaggi</b></button>` : ''}
        <button class="p-app" data-app="parvenza"><span class="p-ic events">✦${liveEvents().length ? `<i class="p-badge">${liveEvents().length}</i>` : ''}</span><b>Parvenza</b></button>
        <button class="p-app" data-app="music"><span class="p-ic photo">♫</span><b>Musica</b></button>
        <button class="p-app" data-app="radio"><span class="p-ic radio">📻</span><b>Radio</b></button>
        <button class="p-app" data-app="moviti"><span class="p-ic moviti">🚌</span><b>Moviti</b></button>
        <button class="p-app" data-app="ridebolo"><span class="p-ic ridebolo">🚲</span><b>RideBolo</b></button>
        <button class="p-app" data-app="photo"><span class="p-ic photo">📷</span><b>Foto</b></button>
        <button class="p-app" data-app="gallery"><span class="p-ic gallery">🖼️</span><b>Galleria</b></button>
        <button class="p-app" data-app="contatti"><span class="p-ic contacts">👤</span><b>Contatti</b></button>
        <button class="p-app" data-app="telefono"><span class="p-ic call">📞</span><b>Telefono</b></button>
        <button class="p-app" data-app="scroll"><span class="p-ic scroll"><svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="p-it" x1="0" x2="1"><stop offset=".333" stop-color="#009246"/><stop offset=".333" stop-color="#fff"/><stop offset=".666" stop-color="#fff"/><stop offset=".666" stop-color="#ce2b37"/></linearGradient></defs><g transform="rotate(-40 50 50)"><rect x="17" y="34" width="66" height="32" rx="16" fill="url(#p-it)" stroke="#fff" stroke-width="3"/><rect x="24" y="39" width="30" height="5" rx="2.5" fill="#fff" opacity=".45"/></g></svg></span><b>Scroll</b></button>
      </div>
      </div>`;
    app.querySelectorAll('[data-app]').forEach(b => b.onclick = () => { if (b.dataset.app === 'photo') { closePhone(); ctx.photo?.open?.(); return; } view = b.dataset.app; msgView.who = null; if (view === 'gallery') { galleryList = null; gallerySel = null; } mvStop = null; mvLine = null; mvRoute = null; app.scrollTop = 0; render(); });
  }

  // Events take place on game time, even while the player is elsewhere. A new one goes in this list and gets card, badge and notification.
  const EVENTS = [{ id: 'scaravilli', name: 'Scaravilli di notte', where: 'Piazza Scaravilli', when: '23:00–05:00', what: 'DJ set, musica e bar nel cortile.', x: 723, z: -361, on: h => h >= 23 || h < 5 }];
  const liveEvents = () => { const h = ctx.time ?? 12; return EVENTS.filter(e => e.on(h)); };
  function renderParvenza() {
    const live = liveEvents(), can = !!ctx.nav?.setWaypoint;
    const cards = live.map(e => `<div class="p-card"><span class="p-tag">In corso</span><h3>${esc(e.name)}</h3><p>${esc(e.where)} · ${e.when}</p><p>${esc(e.what)}</p><button class="p-big" data-event-nav="${e.id}" ${can ? '' : 'disabled'}>Portami lì</button>${can ? '' : '<p>Navigatore non disponibile.</p>'}</div>`).join('');
    app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>Parvenza</h2><small>Eventi in città</small></div></div>${cards || '<div class="p-empty">Nessun evento in corso.</div>'}`;
    bind();
    app.querySelectorAll('[data-event-nav]').forEach(b => b.onclick = () => { const e = EVENTS.find(q => q.id === b.dataset.eventNav); if (!e || !ctx.nav?.setWaypoint) return; ctx.nav.setWaypoint(e.x, e.z); closePhone(); });
  }
  // an event that has just begun: the phone says so, wherever one is
  let going = new Set();
  function watchEvents() {
    const live = liveEvents(), ids = new Set(live.map(e => e.id)), changed = ids.size !== going.size || live.some(e => !going.has(e.id));
    for (const e of live) if (!going.has(e.id)) notify({ app: 'Parvenza', icon: '✦', color: 'linear-gradient(160deg, #ab68e6, #6639ae)', title: e.name, text: `In corso a ${e.where} · ${e.when}`, onClick: () => { openPhone(); view = 'parvenza'; render(); } });
    going = ids;
    if (changed && open && (view === 'home' || view === 'parvenza')) render();
  }

  // ---- Moviti: stops, live times, lines and routes
  function renderMoviti() {
    const net = ctx.transit?.net; if (!net) { app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><h2>Moviti</h2></div><div class="p-empty">Rete di trasporto non disponibile.</div>`; bind(); return; }
    if (mvStop != null) return renderStop(net);
    if (mvRoute != null) return renderRoute(net);
    if (mvLine != null) return renderLine(net);
    const px = ctx.player.x, pz = ctx.player.z;
    if (mvTab === 'stops') {
      const stops = net.stops.map(st => ({ st, d: Math.hypot(st.x - px, st.z - pz) })).sort((a, b) => a.d - b.d).slice(0, 34);
      app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>Moviti</h2><small>Fermate vicine · orari in tempo reale</small></div></div>
        <div class="p-tabs"><button class="p-tab" data-tab="stops" aria-pressed="true">Fermate</button><button class="p-tab" data-tab="lines" aria-pressed="false">Linee</button></div>
        <div class="p-list">${stops.map(({ st, d }) => {
          const lines = [...new Set(st.calls.map(c => c.r.line))].slice(0, 5), arr = ctx.transit.arrivals(st).slice(0, 1);
          const next = arr.length ? `<b>${esc(arr[0][1].line.ref)} → ${esc(arr[0][1].to)}</b><em>${etaText(arr[0][0])}</em>` : `<em>—</em>`;
          return `<button class="p-row" data-stop="${st.id}"><span class="p-col"><b>${esc(st.name)}</b><small>${st.tram ? 'Tram' : 'Bus'} · ${km(d)} ${lines.map(l => chip(l)).join(' ')}</small></span><span class="p-end">${next}</span></button>`;
        }).join('') || '<div class="p-empty">Nessuna fermata vicina.</div>'}</div>`;
    } else {
      const lines = net.lines.map((l, i) => ({ l, i, routes: net.routes.filter(r => r.line === l) }));
      lines.sort((a, b) => (a.l.veh === 4 ? 0 : 1) - (b.l.veh === 4 ? 0 : 1) || a.l.ref.localeCompare(b.l.ref, 'en', { numeric: true }));
      app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>Moviti</h2><small>Linee bus e tram · percorsi</small></div></div>
        <div class="p-tabs"><button class="p-tab" data-tab="stops" aria-pressed="false">Fermate</button><button class="p-tab" data-tab="lines" aria-pressed="true">Linee</button></div>
        <div class="p-list">${lines.map(({ l, i, routes }) => `<button class="p-row" data-line="${i}"><span class="p-col"><b>${chip(l)} ${lineTitle(l)}</b><small>${routes.map(r => esc(r.to)).join(' · ')}</small></span><span class="p-end"><b>ogni ~${Math.round(l.head)} min</b>${l.veh === 4 ? 'tram' : 'bus'}</span></button>`).join('')}</div>`;
    }
    bind();
  }
  function renderStop(net) {
    const st = net.stops[mvStop], arr = ctx.transit.arrivals(st).slice(0, 16), lines = [...new Set(st.calls.map(c => c.r.line))];
    const px = ctx.player.x, pz = ctx.player.z, d = Math.hypot(st.x - px, st.z - pz);
    app.innerHTML = `<div class="p-head"><button class="p-back" data-act="stops">‹</button><div><h2>${esc(st.name)}</h2><small>Fermata ${st.tram ? 'tram' : 'bus'} · ${km(d)} da te</small></div></div>
      ${mapHtml('p-stop-map')}<div class="p-card"><button class="p-big blue" data-stop-nav="${st.id}">Vai alla fermata</button><div class="p-mapline">${lines.map(l => `<button class="p-chiplink" data-line="${net.lines.indexOf(l)}" style="background:none;padding:0;min-height:0">${chip(l)}</button>`).join(' ')}</div><p>Tocca una linea per vederne il percorso e le fermate.</p></div>
      <div class="p-sec">Prossimi passaggi</div>
      <div class="p-list">${arr.map(([eta, r, late]) => `<div class="p-row" style="cursor:default"><span class="p-col"><b>${chip(r.line)} ${esc(r.to)}</b></span><span class="p-end"><em>${etaText(eta)}</em>${late > 90 ? `in ritardo di ${Math.round(late / 60)} min` : ''}</span></div>`).join('') || '<div class="p-empty">Nessun passaggio imminente.</div>'}</div>`;
    bind();
    if (stopMapId !== st.id) { stopMapId = st.id; stopView = {}; }
    mapHandle = mountPhoneMap(ctx, app.querySelector('#p-stop-map'), stopView, {
      initial: { x: st.x, z: st.z, scale: .8 }, kind: 'stop', color: '#b0631e',
      markers: () => [{ id: st.id, x: st.x, z: st.z, name: st.name, selected: true }], onSelect: () => {},
    });
  }
  function renderLine(net) {
    const line = net.lines[mvLine], routes = net.routes.filter(r => r.line === line);
    const nextOf = r => { const first = net.stops[r.stops[0].id], a = ctx.transit.arrivals(first).filter(q => q[1] === r)[0]; return a ? etaText(a[0]) : '—'; };
    app.innerHTML = `<div class="p-head"><button class="p-back" data-act="lines">‹</button><div><h2>${chip(line)} ${lineTitle(line)}</h2><small>${line.veh === 4 ? 'Tram' : 'Bus'} · passaggio ogni ~${Math.round(line.head)} min</small></div></div>
      <div class="p-sec">Direzioni e capolinea</div>
      <div class="p-list">${routes.map(r => `<button class="p-row" data-route="${r.id}"><span class="p-col"><b>→ ${esc(r.to)}</b><small>${r.stops.length} fermate · ${Math.round(r.dur / 60)} min di viaggio</small></span><span class="p-end"><b>${nextOf(r)}</b>al capolinea</span></button>`).join('')}</div>
      <div class="p-note"><b>Orari.</b> Le corse seguono il servizio simulato in città: di notte e all'alba passano meno spesso. I tempi mostrati sono calcolati dal capolinea tenendo conto dei mezzi in viaggio.</div>`;
    bind();
  }
  function renderRoute(net) {
    const r = net.routes[mvRoute], line = r.line, stops = r.stops.map(s => net.stops[s.id]), first = stops[0], arr = ctx.transit.arrivals(first).filter(q => q[1] === r).slice(0, 6);
    if (routeMapId !== r.id) { routeMapId = r.id; routeView = {}; routeStop = null; }
    const selectedStop = stops[routeStop];
    app.innerHTML = `<div class="p-head"><button class="p-back" data-act="line">‹</button><div><h2>${chip(line)} → ${esc(r.to)}</h2><small>${lineTitle(line)} · ${stops.length} fermate</small></div></div>
      ${mapHtml('p-route-map')}
      ${selectedStop ? `<div class="p-card"><h3>${esc(selectedStop.name)}</h3><button class="p-big blue" data-stop-nav="${selectedStop.id}">Vai alla fermata</button></div>` : ''}
      <div class="p-sec">Percorso</div>
      <div class="p-stoplist">${stops.map((s, i) => `<button class="p-stopline" data-route-stop="${i}" aria-pressed="${i === routeStop}"><i>${i + 1}</i><span>${esc(s.name)}</span></button>`).join('')}</div>
      <div class="p-sec">Prossime partenze da ${esc(first.name)}</div>
      <div class="p-list">${arr.map(([eta, rr, late]) => `<div class="p-row" style="cursor:default"><span class="p-col"><b>${esc(rr.to)}</b></span><span class="p-end"><em>${etaText(eta)}</em>${late > 90 ? `in ritardo di ${Math.round(late / 60)} min` : ''}</span></div>`).join('') || '<div class="p-empty">Nessuna corsa imminente in questo senso.</div>'}</div>`;
    bind();
    const path = Array.from(r.X, (x, i) => ({ x, z: r.Z[i] }));
    mapHandle = mountPhoneMap(ctx, app.querySelector('#p-route-map'), routeView, {
      initial: fitMap(path, 680, 500), kind: 'route', route: r, color: lineColor(line),
      markers: () => stops.map((s, i) => ({ id: i, x: s.x, z: s.z, name: s.name, selected: i === routeStop })),
      onSelect: marker => { routeStop = marker.id; preserveScroll(); },
    });
  }

  // ---- RideBolo: shared bikes and stations
  function renderRidebolo() {
    const bs = ctx.bikeshare;
    if (!bs || !bs.ready) {
      app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>RideBolo</h2><small>Bike sharing · Bologna</small></div></div><div class="p-empty">Cerco le stazioni RideBolo in città…</div>`;
      bind(); setTimeout(() => { if (open && view === 'ridebolo' && bs && bs.ready) { const sc = app.scrollTop; render(); app.scrollTop = sc; } }, 600); return;
    }
    const px = ctx.player.x, pz = ctx.player.z, stations = bs.stations.map(st => ({ st, d: Math.hypot(st.x - px, st.z - pz) })).sort((a, b) => a.d - b.d);
    const free = (bs.free ? bs.free() : []).map(f => ({ ...f, d: Math.hypot(f.x - px, f.z - pz) })).sort((a, b) => a.d - b.d);
    const total = stations.reduce((n, q) => n + q.st.bikes, 0) + free.length, withBikes = stations.filter(q => q.st.bikes > 0), nearest = withBikes[0] || null;
    if (rbSel != null && !bs.stations[rbSel]) rbSel = null;
    if (rbFreeSel != null && !free.some(f => f.id === rbFreeSel)) rbFreeSel = null;
    const sel = rbFreeSel == null ? (rbSel != null ? bs.stations[rbSel] : nearest?.st || null) : null;
    const selFree = rbFreeSel != null ? free.find(f => f.id === rbFreeSel) || null : null;
    const low = b => b <= 15;
    app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>RideBolo</h2><small>${total} bici disponibili · ${stations.length} stazioni · ${free.length} in giro</small></div></div>
      ${mapHtml('p-rb-map')}
      ${selFree ? `<div class="p-card"><h3>${esc(selFree.name)}</h3><p><b style="color:${low(selFree.battery) ? '#a8432a' : '#b7132b'}">⚡ ${selFree.battery}% di batteria</b> · ${km(selFree.d)} da te · fuori stazione${low(selFree.battery) ? ' · assistenza ridotta' : ''}</p><button class="p-big blue" data-free-nav="${selFree.id}">Portami qui · indica sulla mappa</button></div>`
        : sel ? `<div class="p-card"><h3>${esc(sel.name)}</h3><p><b style="color:${sel.bikes ? '#b7132b' : '#7d6654'}">${sel.bikes} bici</b> · ${sel.cap - sel.bikes} stalli liberi · ${km(Math.hypot(sel.x - px, sel.z - pz))} da te</p>${sel.bikes > 0 ? `<button class="p-big blue" data-nav="${sel.id}">Portami qui · indica sulla mappa</button>` : `<p>Nessuna bici qui: scegli una stazione vicina con bici disponibili.</p>`}</div>` : ''}
      <div class="p-sec">Stazioni vicine</div>
      <div class="p-list">${stations.map(({ st, d }) => `<button class="p-row ${st === sel ? 'sel' : ''}" data-station="${st.id}"><span class="p-col"><b>${esc(st.name)}</b><small>${km(d)} · ${st.cap} stalli</small></span><span class="p-end"><em style="color:${st.bikes ? '#b7132b' : '#9a9187'}">${st.bikes} bici</em><small>${st.cap - st.bikes} liberi</small></span></button>`).join('')}</div>
      ${free.length ? `<div class="p-sec">In giro · e-bike fuori stazione</div>
      <div class="p-list">${free.slice(0, 16).map(f => `<button class="p-row ${f.id === rbFreeSel ? 'sel' : ''}" data-free="${f.id}"><span class="p-col"><b>${esc(f.name)}</b><small>${km(f.d)} · batteria ${f.battery}%${low(f.battery) ? ' · quasi scarica' : ''}</small></span><span class="p-end"><em style="color:${low(f.battery) ? '#a8432a' : '#b7132b'}">⚡ ${f.battery}%</em><small style="display:block">${esc(f.zone || 'in giro')}</small></span></button>`).join('')}</div>
      ${free.length > 16 ? `<div class="p-note" style="margin:6px 14px 0">Mostro le 16 e-bike in giro più vicine su ${free.length}: sposta la mappa per vederle tutte.</div>` : ''}` : ''}
      <div class="p-note"><b>Come funziona.</b> Vai a una stazione RideBolo o a una e-bike parcheggiata in giro e premi <b>E</b> per prenderla: la pedalata assistita è più veloce delle bici normali. Pedala con <b>W</b>, sterza con <b>A</b>/<b>D</b>, frena con <b>S</b>. Le e-bike sparse in città hanno batteria più scarica (10–45%): sotto il 15% l'assistenza cala fino a spegnersi. Premi <b>E</b> vicino a una stazione per restituirla e ricaricarla; altrove resta dove l'hai lasciata, con la sua carica.</div>`;
    bind();
    mapHandle = mountPhoneMap(ctx, app.querySelector('#p-rb-map'), bikeView, {
      initial: { x: px, z: pz, scale: .48 }, kind: 'bike', color: '#d81f3a',
      markers: () => bs.stations.map(st => ({ id: st.id, x: st.x, z: st.z, name: st.name, selected: st === sel, count: st.bikes, color: st.bikes > 0 ? '#d81f3a' : '#9a9187' }))
        .concat(free.map(f => ({ id: f.id, x: f.x, z: f.z, name: f.name, selected: f.id === rbFreeSel, free: true, count: f.battery, color: low(f.battery) ? '#b06a1f' : '#d81f3a' }))),
      onSelect: marker => { if (marker.free) { rbFreeSel = marker.id; rbSel = null; } else { rbSel = marker.id; rbFreeSel = null; } preserveScroll(); },
    });
  }

  function bind() {
    app.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'home') { view = 'home'; mvStop = mvLine = mvRoute = null; }
      else if (a === 'stops') mvStop = null;
      else if (a === 'lines') { mvStop = null; mvLine = null; mvRoute = null; mvTab = 'lines'; }
      else if (a === 'line') mvRoute = null;
      app.scrollTop = 0; render();
    });
    app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { mvTab = b.dataset.tab; mvStop = mvLine = mvRoute = null; app.scrollTop = 0; render(); });
    app.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => { mvStop = +b.dataset.stop; app.scrollTop = 0; render(); });
    app.querySelectorAll('[data-line]').forEach(b => b.onclick = () => { mvLine = +b.dataset.line; mvStop = null; mvRoute = null; app.scrollTop = 0; render(); });
    app.querySelectorAll('[data-route]').forEach(b => b.onclick = () => { mvRoute = +b.dataset.route; app.scrollTop = 0; render(); });
    app.querySelectorAll('[data-station]').forEach(b => b.onclick = () => {
      rbSel = +b.dataset.station; rbFreeSel = null; const st = ctx.bikeshare?.stations?.find(s => s.id === rbSel);
      if (st) { bikeView.x = st.x; bikeView.z = st.z; bikeView.scale = Math.max(.48, bikeView.scale || .48); }
      preserveScroll();
    });
    app.querySelectorAll('[data-free]').forEach(b => b.onclick = () => {
      rbFreeSel = +b.dataset.free; rbSel = null; const f = ctx.bikeshare?.free?.().find(q => q.id === rbFreeSel);
      if (f) { bikeView.x = f.x; bikeView.z = f.z; bikeView.scale = Math.max(.48, bikeView.scale || .48); }
      preserveScroll();
    });
    app.querySelectorAll('[data-free-nav]').forEach(b => b.onclick = () => {
      const f = ctx.bikeshare?.free?.().find(q => q.id === +b.dataset.freeNav);
      if (f && ctx.nav?.setWaypoint) { ctx.nav.setWaypoint(f.x, f.z); closePhone(); }
    });
    app.querySelectorAll('[data-route-stop]').forEach(b => b.onclick = () => {
      routeStop = +b.dataset.routeStop;
      const st = ctx.transit.net.stops[ctx.transit.net.routes[mvRoute].stops[routeStop].id];
      routeView.x = st.x; routeView.z = st.z; routeView.scale = Math.max(.5, routeView.scale || .5);
      preserveScroll();
    });
    app.querySelectorAll('[data-stop-nav]').forEach(b => b.onclick = () => {
      const st = ctx.transit?.net?.stops[+b.dataset.stopNav];
      if (st && ctx.nav?.setWaypoint) { ctx.nav.setWaypoint(st.x, st.z); closePhone(); }
    });
    app.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
      const st = ctx.bikeshare?.stations?.[+b.dataset.nav]; if (!st) return;
      if (ctx.nav?.setWaypoint) { ctx.nav.setWaypoint(st.x, st.z); closePhone(); }
    });
  }
  // ---- Gallery: photos taken in photo mode, kept on the phone; one can be downloaded to the computer
  let galleryList = null, gallerySel = null;
  function bindGallery() {
    app.querySelectorAll('[data-shot]').forEach(b => b.onclick = () => { gallerySel = b.dataset.shot; app.scrollTop = 0; render(); });
    app.querySelectorAll('[data-gal]').forEach(b => b.onclick = async () => {
      const a = b.dataset.gal;
      if (a === 'list') { gallerySel = null; app.scrollTop = 0; render(); }
      else if (a === 'download') { const r = (galleryList || []).find(x => x.id === gallerySel); if (!r) return; const dt = new Date(r.at).toISOString().replace(/[:.]/g, '-').slice(0, 19), l = document.createElement('a'); l.href = r.url; l.download = `bologna-in-3d-${dt}.png`; document.body.append(l); l.click(); l.remove(); }
      else if (a === 'delete') { const row = b.closest('.p-viewer-actions'); row.hidden = true; const ask = row.nextElementSibling; ask.hidden = false; ask.querySelector('[data-gal="keep"]').focus({ preventScroll: true }); }
      else if (a === 'keep') { const ask = b.closest('.p-viewer-confirm'); ask.hidden = true; const row = ask.previousElementSibling; row.hidden = false; row.querySelector('[data-gal="delete"]').focus({ preventScroll: true }); }
      else if (a === 'erase') { if (!gallerySel) return; await deletePhoto(gallerySel); galleryList = (galleryList || []).filter(x => x.id !== gallerySel); gallerySel = null; app.scrollTop = 0; render(); }
    });
  }
  function renderGallery() {
    if (gallerySel) { const r = (galleryList || []).find(x => x.id === gallerySel); if (!r) { gallerySel = null; return renderGallery(); } const when = new Date(r.at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); app.innerHTML = `<div class="p-head"><button class="p-back" data-gal="list">‹</button><div><h2>Foto</h2><small>${when}${r.filter && r.filter !== 'none' ? ' · filtro' : ''}</small></div></div><div class="p-viewer"><img src="${r.url}" alt="Foto scattata a Bologna"></div><div class="p-viewer-actions"><button class="p-btn" data-gal="download">Scarica sul PC</button><button class="p-btn ghost" data-gal="delete">Elimina</button></div><div class="p-viewer-confirm" hidden role="alertdialog" aria-label="Conferma cancellazione"><p>Cancellare questa foto? Non si può recuperare.</p><div class="p-viewer-actions"><button class="p-btn" data-gal="keep">Annulla</button><button class="p-btn ghost" data-gal="erase">Elimina</button></div></div>`; bindGallery(); return; }
    if (!galleryList) { app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>Galleria</h2><small>Foto scattate col telefono</small></div></div><div class="p-empty">Carico le foto…</div>`; bind(); listPhotos().then(l => { if (view === 'gallery' && !gallerySel && window.bologna) { galleryList = l; if (open) render(); } }); return; }
    if (!galleryList.length) { app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>Galleria</h2><small>Foto scattate col telefono</small></div></div><div class="p-empty">Nessuna foto. Apri <b>Foto</b>, inquadra Bologna e tocca “Salva sul telefono”.</div>`; bind(); return; }
    app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>Galleria</h2><small>${galleryList.length === 1 ? '1 foto' : galleryList.length + ' foto'} · tocca per aprirla</small></div></div><div class="p-gallery">${galleryList.map(r => `<button class="p-shot" data-shot="${r.id}" aria-label="Apri foto"><img src="${r.url}" alt=""></button>`).join('')}</div>`; bind(); bindGallery();
  }
  function renderSoon(title) { app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>${esc(title)}</h2><small>App del telefono</small></div></div><div class="p-soon"><b>Momentaneamente non disponibile</b><span>Stiamo lavorando a questa app: torna più tardi.</span></div>`; bind(); }
  function phoneItems() {
    return [...app.querySelectorAll('button:not(:disabled), input[type=range]:not(:disabled), label[role=button][tabindex]')].filter(node => node.getClientRects().length && !node.closest('[hidden]'));
  }
  function focusPhone(node) { if (!node) return; node.focus({ preventScroll: true }); node.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  function movePhone(items, current, key) {
    const rect = current.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight', sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    let best = null, score = Infinity;
    for (const item of items) {
      if (item === current) continue;
      const r = item.getBoundingClientRect(), dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y;
      const forward = (horizontal ? dx : dy) * sign, sideways = Math.abs(horizontal ? dy : dx);
      if (forward < 2) continue;
      const rank = forward + sideways * 2.5;
      if (rank < score) { score = rank; best = item; }
    }
    focusPhone(best);
  }
  function render() {
    const oldFocus = app.contains(document.activeElement) ? document.activeElement : null;
    const oldItems = oldFocus ? phoneItems() : []; const oldIndex = oldItems.indexOf(oldFocus); const oldView = focusedView;
    mapHandle = null;
    if (view !== 'music' && view !== 'radio') music.deactivate();
    if (view === 'music') { music.render(app); bind(); } else if (view === 'radio') { music.renderRadio(app); bind(); } else if (view === 'home') renderHome(); else if (view === 'parvenza') renderParvenza(); else if (view === 'scroll') feed.render(app, bind, () => { if (open && view === 'scroll') render(); }); else if (view === 'moviti') renderMoviti(); else if (view === 'gallery') renderGallery(); else if (view === 'messaggi' && ctx.messages) renderMessages(app, ctx, msgView, bind, () => render()); else if (view === 'contatti' && ctx.messages) renderContacts(app, ctx, bind, who => { view = 'messaggi'; msgView.who = who; app.scrollTop = 0; render(); app.scrollTop = app.scrollHeight; }); else if (view === 'contatti') renderSoon('Contatti'); else if (view === 'telefono') renderSoon('Telefono'); else renderRidebolo();
    if (open && keyboardPhone) { const items = phoneItems(); const index = oldView === view && oldIndex >= 0 ? Math.min(oldIndex, items.length - 1) : 0; if (items[index]) items[index].focus({ preventScroll: true }); focusedView = view; }
  }
  function openPhone() {
    if (open) return;
    if (ctx.handsBusy) return notify({ app: 'Telefono', icon: '✋', title: 'Hai le mani occupate' });
    open = true; keyboardPhone = false; focusedView = ''; view = 'home'; mvStop = mvLine = mvRoute = null; rbSel = rbFreeSel = routeStop = null; bikeView = {}; routeView = {}; stopView = {}; routeMapId = stopMapId = null; galleryList = null; gallerySel = null; el.hidden = false; document.body.classList.add('phone-open'); setClock(); app.scrollTop = 0; render();
    ctx.setPhoneLook?.(true);   // free the mouse for the buttons without pausing the game or leaving the vehicle
  }
  function closePhone() {
    if (!open) return; open = false; el.hidden = true; document.body.classList.remove('phone-open');
    if (el.contains(document.activeElement)) document.activeElement.blur();
    ctx.setPhoneLook?.(false);
  }
  btn.addEventListener('click', () => open ? closePhone() : openPhone());
  const typing = t => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  addEventListener('keydown', e => {
    if (document.querySelector('.p-full')) return;      // a post over the whole screen has the keys (lib/phone-scroll.js)
    if (e.code === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); closePhone(); return; }
    if (open && !e.ctrlKey && !e.altKey && !e.metaKey && (/^Arrow(Up|Down|Left|Right)$/.test(e.code) || e.code === 'Enter')) {
      e.stopPropagation();
      const target = e.target;
      if (target?.isContentEditable || /^(TEXTAREA|SELECT)$/.test(target?.tagName || '') || (target?.tagName === 'INPUT' && target.type !== 'range')) return;
      keyboardPhone = true; focusedView = view;
      const items = phoneItems(), current = items.includes(document.activeElement) ? document.activeElement : null;
      if (!current) { e.preventDefault(); focusPhone(items[0]); return; }
      if (current.matches('input[type=range]') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return;
      e.preventDefault();
      if (e.code === 'Enter') { if (!e.repeat && !current.matches('input[type=range]')) current.click(); return; }
      movePhone(items, current, e.code); return;
    }
    if (typing(e.target)) return;                       // letters typed in a field stay in the phone
    if (e.code === 'KeyP' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); open ? closePhone() : openPhone(); }
  }, true);
  let tick = 0, refreshT = 0, clockT = 0;
  // keep the view fresh while open (times, bikes, moving vehicles)
  setInterval(() => { if (open && !mapHandle?.busy && (view === 'moviti' || view === 'ridebolo')) { const sc = app.scrollTop; render(); app.scrollTop = sc; } }, 4500);
  ctx.phone = { open: openPhone, close: closePhone, openHome() { view = 'home'; render(); }, get isOpen() { return open; },
    openMessages(who = null) { if (!ctx.messages) return; openPhone(); view = 'messaggi'; msgView.who = who; render(); app.scrollTop = app.scrollHeight; },
    // something new has arrived while the phone is in the hand
    refresh() { if (!open || view !== 'messaggi' && view !== 'home') return; const end = app.scrollHeight - app.scrollTop - app.clientHeight < 40, top = app.scrollTop; render(); app.scrollTop = view === 'messaggi' && msgView.who && end ? app.scrollHeight : top; } };
  return dt => {
    if ((clockT += dt) > .5) { clockT = 0; if (open) setClock(); watchEvents(); }
  };
}
