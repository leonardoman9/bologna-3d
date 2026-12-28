// «Prestazioni (telemetria)» in the debug panel (MODE.panel): a small window on the flight recorder (ctx.perf,
// lib/perf-recorder.js). Everything here is optional and read defensively: without ctx.perf the section stays in place
// with its buttons disabled, and any recorder error never breaks the Esc menu.
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const c of children) if (c != null && c !== false) e.append(c);
  return e;
};
const row = (label, ...controls) => el('div', { className: 'menu-field' }, el('span', { textContent: label }), el('div', {}, ...controls));
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const num = (v, d = 1) => isNum(v) ? v.toFixed(d).replace('.', ',') : '—';
const int = v => isNum(v) ? Math.round(v).toLocaleString('it-IT') : '—';
const sec = ms => isNum(ms) ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : '—';
const count = v => Array.isArray(v) ? v.length : isNum(v) ? Math.round(v) : v && typeof v === 'object' ? (typeof v.length === 'number' ? v.length : Object.keys(v).length) : '—';
const read = (o, key) => { try { return o?.[key]; } catch { return undefined; } };
const fmtEvent = e => {
  if (e == null) return '?';
  if (typeof e !== 'object') return String(e);
  const t = isNum(e.t) ? ` @ ${num(e.t)} s` : '';
  return `${e.type ?? '?'}${t}`;
};

const CSS = `#menu-perf { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px 12px; margin: 10px 0; }
#menu-perf h3 { margin: 0 0 8px; }
#menu-perf button { min-height: 30px; font: inherit; font-size: 13px; background: #ead9c1; padding: 0 10px; }
#menu-perf button:hover:not(:disabled) { background: #dfc9aa; }
#menu-perf button:disabled { opacity: .5; cursor: default; }
#menu-perf .menu-field div { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
#menu-perf .perf-val, #menu-perf .perf-note, #menu-perf .perf-list, #menu-perf .perf-events { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.4; }
#menu-perf .perf-val { color: #5c4a3c; text-align: right; }
#menu-perf .perf-note { margin: 4px 0 0; color: #7d3a25; }
#menu-perf .perf-block { margin-top: 8px; }
#menu-perf .perf-head { font-size: 12px; font-weight: 700; letter-spacing: .02em; }
#menu-perf .perf-list { margin: 4px 0 0; padding: 0; list-style: none; display: grid; gap: 4px; }
#menu-perf .perf-list li { background: var(--soft); border-radius: 7px; padding: 4px 8px; overflow-wrap: anywhere; }
#menu-perf .perf-dim { color: #6b5545; }
#menu-perf .perf-events { margin-top: 2px; color: #5c4a3c; overflow-wrap: anywhere; }`;

const REFRESH_MS = 750;
const MAX_SPIKES = 8;

export function perfPanel(ctx, { section, after } = {}) {
  if (!document.getElementById('menu-perf-style')) {
    document.head.append(el('style', { id: 'menu-perf-style', textContent: CSS }));
  }
  const root = el('div', { id: 'menu-perf', 'aria-labelledby': 'menu-perf-title' });
  const stateBox = el('div', { id: 'menu-perf-state' });
  const btnToggle = el('button', { type: 'button', textContent: 'Registra On' });
  const btnClear = el('button', { type: 'button', textContent: 'Svuota' });
  const btnDownload = el('button', { type: 'button', textContent: 'Scarica registrazione' });
  const btnRefresh = el('button', { type: 'button', textContent: 'Aggiorna riassunto' });
  const summaryBox = el('div', { id: 'menu-perf-summary' });
  const spikesBox = el('div', { id: 'menu-perf-spikes' });
  root.append(
    el('h3', { id: 'menu-perf-title', textContent: 'Prestazioni (telemetria)' }),
    stateBox,
    row('Telemetria', btnToggle, btnClear),
    row('Registrazione dati', btnDownload, btnRefresh),
    summaryBox,
    spikesBox);
  if (after?.parentNode) after.after(root);
  else if (section?.parentNode) section.before(root);
  else section?.before(root);

  const getPerf = () => {
    try {
      const p = ctx?.perf;
      return p && (typeof p === 'object' || typeof p === 'function') ? p : null;
    } catch { return null; }
  };
  const setButtons = (perf, active) => {
    const has = m => !!perf && typeof perf[m] === 'function';
    btnToggle.disabled = !has('toggle');
    btnClear.disabled = !has('clear');
    btnDownload.disabled = !has('download');
    btnRefresh.disabled = !perf;
    btnToggle.textContent = active ? 'Registra Off' : 'Registra On';
    btnToggle.setAttribute('aria-pressed', String(active));
    btnToggle.title = active ? 'Ferma la registrazione della telemetria' : 'Avvia la registrazione della telemetria';
  };
  function unavailable(message = 'Telemetria non disponibile.') {
    stateBox.replaceChildren(el('p', { className: 'perf-note', textContent: message }));
    summaryBox.replaceChildren();
    spikesBox.replaceChildren();
    setButtons(null, false);
  }
  function draw() {
    try {
      const perf = getPerf();
      if (!perf) { unavailable(); return; }
      const active = !!read(perf, 'active');
      const live = read(perf, 'live');
      const liveObj = live && typeof live === 'object' ? live : null;
      const rawSpikes = read(perf, 'spikes');
      const spikes = Array.isArray(rawSpikes) ? rawSpikes.filter(s => s && typeof s === 'object') : [];
      let sum = null;
      try { sum = typeof perf.summary === 'function' ? perf.summary() : null; } catch { sum = null; }
      const s = sum && typeof sum === 'object' ? sum : null;
      setButtons(perf, active);

      const liveSpikes = liveObj ? count(liveObj.spikes) : '—';
      const heap = liveObj && isNum(liveObj.heapMB) ? ` · heap ${num(liveObj.heapMB)} MB` : '';
      const tris = liveObj && isNum(liveObj.tris) ? ` · ${int(liveObj.tris)} triangoli` : '';
      stateBox.replaceChildren(
        row('Registrazione', el('span', { className: 'perf-val', textContent: `${active ? 'attiva' : 'ferma'} · ${int(liveObj?.frames)} frame · ${sec(liveObj?.durationMs)} · ${liveSpikes} spike` })),
        row('Adesso', el('span', { className: 'perf-val', textContent: liveObj ? `${num(liveObj.fps)} fps · ${num(liveObj.ms)} ms · ${int(liveObj.calls)} draw call${tris}${heap}` : 'in attesa di misure' })));

      const summaryRow = row('Riassunto', el('span', { className: 'perf-val', textContent: s ? `${num(s.fpsAvg)} fps medi · ${int(s.frames)} frame · ${sec(s.durationMs)} · capacità ${int(s.capacity)} · ${count(s.spikes)} spike · ${count(s.events)} eventi` : 'riassunto non disponibile' }));
      const layers = Array.isArray(s?.topLayers) ? s.topLayers.filter(l => l && typeof l === 'object').slice().sort((a, b) => (isNum(b.avgMs) ? b.avgMs : -Infinity) - (isNum(a.avgMs) ? a.avgMs : -Infinity)).slice(0, 5) : [];
      const layersBlock = el('div', { className: 'perf-block' },
        el('div', { className: 'perf-head', textContent: 'Top 5 layer per costo medio' }),
        layers.length
          ? el('ol', { className: 'perf-list' }, ...layers.map((l, i) => el('li', { textContent: `${i + 1}. ${l.name ?? '?'} · medio ${num(l.avgMs)} ms · max ${num(l.maxMs)} ms · tot ${num(l.totalMs)} ms` })))
          : el('p', { className: 'perf-note', textContent: 'Nessun layer registrato.' }));
      const recentEvents = Array.isArray(s?.events) ? s.events.slice(-5) : [];
      const eventsBlock = recentEvents.length
        ? el('div', { className: 'perf-block' },
          el('div', { className: 'perf-head', textContent: 'Ultimi eventi' }),
          el('div', { className: 'perf-events', textContent: recentEvents.map(fmtEvent).join(' · ') }))
        : null;
      summaryBox.replaceChildren(summaryRow, layersBlock, ...(eventsBlock ? [eventsBlock] : []));

      const slowest = spikes.slice().sort((a, b) => (isNum(b.dt) ? b.dt : -Infinity) - (isNum(a.dt) ? a.dt : -Infinity)).slice(0, MAX_SPIKES);
      const spikeHead = `Spike più lenti (${spikes.length} in totale)`;
      const spikeList = slowest.length
        ? el('ul', { className: 'perf-list' }, ...slowest.map(sp => {
          const head = [`t ${num(sp.t)} s`];
          if (isNum(sp.dt)) head.push(`${num(sp.dt)} ms`);
          if (isNum(sp.fps)) head.push(`${num(sp.fps)} fps`);
          if (sp.street != null && sp.street !== '') head.push(String(sp.street));
          if (isNum(sp.x) && isNum(sp.z)) head.push(`x ${num(sp.x)} z ${num(sp.z)}`);
          const top = Array.isArray(sp.top)
            ? sp.top.slice(0, 3).map(t => Array.isArray(t) ? `${t[0]} ${num(t[1])} ms` : t && typeof t === 'object' ? `${t.name ?? '?'} ${num(t.ms)} ms` : String(t)).join(' · ')
            : '';
          const evs = Array.isArray(sp.events) ? sp.events.slice(-3).map(fmtEvent).join(' · ') : '';
          return el('li', {},
            el('div', { textContent: head.join(' · ') }),
            top ? el('div', { className: 'perf-dim', textContent: `layer: ${top}` }) : null,
            evs ? el('div', { className: 'perf-dim', textContent: `eventi: ${evs}` }) : null);
        }))
        : el('p', { className: 'perf-note', textContent: 'Nessuno spike registrato.' });
      spikesBox.replaceChildren(el('div', { className: 'perf-block' }, el('div', { className: 'perf-head', textContent: spikeHead }), spikeList));
    } catch {
      unavailable();
    }
  }

  const menu = document.getElementById('menu');
  const visible = () => {
    try { return !!menu && !menu.hidden && root.isConnected && root.getClientRects().length > 0; } catch { return false; }
  };
  let timer = 0;
  const stop = () => { if (timer) { clearInterval(timer); timer = 0; } };
  const start = () => {
    if (timer || !visible()) return;
    timer = setInterval(() => {
      if (!visible()) { stop(); return; }
      draw();
    }, REFRESH_MS);
  };
  const tick = () => {
    if (visible()) { draw(); start(); }
    else stop();
  };
  btnToggle.addEventListener('click', () => { try { getPerf()?.toggle?.(); } catch {} draw(); });
  btnClear.addEventListener('click', () => { try { getPerf()?.clear?.(); } catch {} draw(); });
  btnDownload.addEventListener('click', () => { try { getPerf()?.download?.(); } catch {} });
  btnRefresh.addEventListener('click', () => { draw(); });

  draw();
  if (visible()) start();
  if (menu && typeof MutationObserver === 'function') {
    try { new MutationObserver(tick).observe(menu, { attributes: true, subtree: true, attributeFilter: ['hidden'] }); } catch {}
  }
  return { root, draw, stop };
}
