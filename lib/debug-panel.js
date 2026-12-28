// The test bench of the story (/play/debug/, MODE.panel): in the Esc menu, every mission as completed, any one of them
// put back to do and followed, and the variables one tries it with: money, hour, the choices made, how a mission went.
// Its save is its own (lib/game-mode.js): nothing here touches the story's.
import { titleOf } from './missions.js';
import { perfPanel } from './perf-panel.js';
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const record = state => ({ state, step: null, runs: state === 'done' ? 1 : 0, done: state === 'done', offered: state === 'done', delta: 0, vars: {}, items: null });

export function debugPanel(ctx, { engine, save, section, refresh }) {
  // every change goes through restore: the engine takes the save again as if it had just been loaded
  const change = edit => { const d = structuredClone(save.data); edit(d); engine.restore(d); refresh(); draw(); };
  const complete = d => { for (const def of engine.defs.values()) d.missions[def.id] ||= record('done'); };
  const box = el('div', { id: 'menu-debug' });
  section.before(box);
  perfPanel(ctx, { section, after: box });
  document.head.append(el('style', { textContent: '#menu-debug button, #menu-debug input, #menu-debug select { min-height: 30px; font: inherit; font-size: 13px; } #menu-debug button { background: #ead9c1; padding: 0 10px; } #menu-debug input { width: 8em; } #menu-debug .menu-field div { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }' }));
  const row = (label, ...controls) => el('div', { className: 'menu-field' }, el('span', { textContent: label }), el('div', {}, ...controls));
  const button = (text, run) => el('button', { type: 'button', textContent: text, onclick: run });
  const value = text => { try { return JSON.parse(text); } catch { return text; } };      // true, 3 or a word
  // the variables the dialogues set, found by reading them
  const keys = () => {
    const found = new Set(Object.keys(save.data.choices)), walk = o => { if (!o || typeof o !== 'object') return; if (o.set) for (const k in o.set) found.add(k); for (const v of Object.values(o)) walk(v); };
    for (const def of engine.defs.values()) walk(def);
    return [...found].sort();
  };
  function draw() {
    const rows = [el('h3', { textContent: 'Debug' })];
    for (const def of engine.defs.values()) {
      const m = save.data.missions[def.id], state = engine.current?.id === def.id ? 'in corso' : { done: 'completata', failed: 'fallita', accepted: 'accettata', idle: 'da fare' }[m?.state] || 'da fare';
      rows.push(row(`${titleOf(def)} · ${state}`,
        button('Da fare e segui', () => { change(d => { d.missions[def.id] = record('idle'); if (d.active === def.id) d.active = null; }); engine.setFollow(def.id); refresh(); draw(); }),
        button('Completata', () => change(d => { d.missions[def.id] = record('done'); if (d.active === def.id) d.active = null; if (d.follow === def.id) d.follow = null; })),
        button('Fallita', () => change(d => { d.missions[def.id] = record('failed'); if (d.active === def.id) d.active = null; }))));
    }
    const money = el('input', { type: 'number', min: 0, step: 10, value: ctx.tobacco?.state?.money ?? 0 });
    rows.push(row('Soldi (€)', money, button('Imposta', () => { if (ctx.tobacco) { ctx.tobacco.state.money = +money.value || 0; ctx.tobacco.refreshHud?.(); } })));
    const hour = el('input', { type: 'number', min: 0, max: 23.9, step: .5, value: Math.round((ctx.time % 24) * 10) / 10 });
    rows.push(row('Ora', hour, button('Imposta', () => { ctx.setTime?.(+hour.value || 0); refresh(); })));
    for (const k of keys()) {
      const input = el('input', { value: k in save.data.choices ? JSON.stringify(save.data.choices[k]) : '', placeholder: 'non fatta' });
      input.onchange = () => change(d => { if (input.value.trim() === '') delete d.choices[k]; else d.choices[k] = value(input.value.trim()); });
      rows.push(row(k, input));
    }
    const name = el('input', { placeholder: 'nome' }), val = el('input', { placeholder: 'valore' });
    rows.push(row('Altra scelta o esito', name, val, button('Aggiungi', () => { if (name.value.trim()) change(d => { d.choices[name.value.trim()] = value(val.value.trim()); }); })));
    rows.push(row('Tutto', button('Tutte completate', () => change(d => { d.missions = {}; d.active = d.follow = null; complete(d); })), button('Azzera le scelte', () => change(d => { d.choices = {}; }))));
    // what is typed here must not reach the game's keys
    for (const r of rows) for (const i of r.querySelectorAll('input')) for (const n of ['keydown', 'keyup']) i.addEventListener(n, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    box.replaceChildren(...rows);
  }
  // a mission the save knows nothing about is shown as completed, also one written after the last visit
  if ([...engine.defs.keys()].some(id => !save.data.missions[id])) change(complete); else draw();
  // drawn again each time the menu opens, with what has happened meanwhile
  const menu = document.getElementById('menu'); if (menu) new MutationObserver(() => { if (!menu.hidden) draw(); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
}
