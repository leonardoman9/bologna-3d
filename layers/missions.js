// The missions in the city (CONTRACT.md, "Missions"): offers and objectives with their marker, the E action, the
// conversations, what is carried, the progress and its menu entry, the text messages of the phone. The rules are in
// lib/missions.js; the missions themselves in lib/story/.
import { createSave, toFile, fromFile } from '../lib/mission-save.js';
import { createEngine } from '../lib/missions.js';
import { missionUI } from '../lib/mission-ui.js';
import { missionWorld } from '../lib/mission-world.js';
import { notify } from '../lib/notify.js';
import { prewarm } from '../lib/prewarm.js';
import * as STORY from '../lib/story/index.js';

const LABEL = { pickup: 'Ritira', deliver: 'Consegna', talk: 'Parla', choose: 'Decidi' };
const near = { goto: 3, pickup: 2.2, deliver: 2.2, talk: 2.2 };

export async function add(ctx) {
  const save = createSave(), ui = missionUI(ctx), world = missionWorld(ctx);
  const markers = [];      // read by the minimap and the big map: { x, z, kind: 'goal'|'offer', label }
  const offers = [];       // { def, x, z }
  let target = null, dirty = true, warm = false;

  const host = {
    time: () => ctx.time ?? 12,
    // the wallet is the bag's (layers/tobacco.js); while it is endless, only the ledger of the save moves
    money(amount) {
      const st = ctx.tobacco?.state; if (!st || !Number.isFinite(st.money)) return 0;
      const was = st.money; st.money = Math.max(0, Math.round((was + amount) * 100) / 100); ctx.tobacco.save?.(); ctx.tobacco.refreshHud?.(); return st.money - was;
    },
    notify, setTime: h => ctx.setTime?.(h),
    emit: (name, data) => ctx.bus?.emit(name, data),
    message(c, text) { ctx.audio?.play?.('door', .12); notify({ app: 'Messaggi', icon: '💬', color: 'linear-gradient(160deg, #5ad06a, #1f9e47)', title: c.name, text, onClick: () => ctx.phone?.openMessages?.(c.id) }); },
    changed() { dirty = true; ctx.phone?.refresh?.(); },
  };
  const engine = createEngine({ save, host, ctx }), messages = ctx.messages = engine.messages;
  // `who` of a line: a contact's id (lower case) or a name written out
  const speaker = id => /^[a-z]/.test(id) ? messages.contact(id).name : id;

  // a place is [x, z] in metres, or a function of ctx that gives one (a door of a layer that may move)
  const place = at => { try { const p = typeof at === 'function' ? at(ctx) : at; return Array.isArray(p) && p.every(Number.isFinite) ? p : null; } catch { return null; } };

  // ---- who stands at a place of a mission: there while the player is near
  const people = new Map();
  function cast() {
    const wanted = new Map(), P = ctx.player;
    const s = engine.step;
    if (s?.person && target) wanted.set(target.x + '/' + target.z, [s.person, target.x, target.z]);      // by place: the same one stays on
    for (const o of offers) if (o.def.start.person) wanted.set(o.x + '/' + o.z, [o.def.start.person, o.x, o.z]);
    // whoever is no longer needed leaves only once the player has walked away: nobody vanishes under one's eyes
    for (const [key, p] of people) if (Math.hypot(P.x - p.x, P.z - p.z) > (wanted.has(key) ? 90 : 45)) { p.who.remove(); people.delete(key); }
    for (const [key, [spec, x, z]] of wanted) {
      if (people.has(key) || Math.hypot(P.x - x, P.z - z) > 60) continue;
      const [px, pz] = place(spec.at) || [x, z], who = ctx.people?.spawn?.({ seed: .5, ...spec, x: px, z: pz });
      if (who) { who.setPose?.(spec.pose || 'stand'); people.set(key, { who, x, z }); }
    }
  }

  // ---- what is marked, worked out again only when something has changed
  function refresh() {
    const changed = dirty; dirty = false; markers.length = 0; offers.length = 0; target = null;
    const s = engine.step, def = engine.current;
    if (def && s?.at) { const p = place(s.at); if (p) { target = { x: p[0], z: p[1] }; markers.push({ x: p[0], z: p[1], kind: 'goal', label: def.title }); } }
    if (!def) for (const d of engine.defs.values()) {
      if (!d.start?.at || !engine.available(d)) continue;
      const p = place(d.start.at); if (!p) continue;
      offers.push({ def: d, x: p[0], z: p[1] }); markers.push({ x: p[0], z: p[1], kind: 'offer', label: d.title });
    }
    if (offers.length > 1) { const P = ctx.player, far = o => Math.hypot(o.x - P.x, o.z - P.z); offers.sort((a, b) => far(a) - far(b)); markers.sort((a, b) => far(a) - far(b)); }
    world.marks(markers);
    if (!warm && markers.length) { warm = true; setTimeout(() => prewarm(ctx, world.parts()).catch(() => {}), 1500); }
    if (changed) menuDraw();
  }

  // ---- talking, and the E action
  const afoot = () => ctx.mode === 'walk' && !ctx.falling && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated);
  const dist = (x, z) => Math.hypot(ctx.player.x - x, ctx.player.z - z);
  let talkAt = null;      // where the open conversation takes place: it closes if one is taken away from there
  function converse(nodes, at, end) {
    talkAt = at;
    return ui.open(nodes, { test: engine.test, names: speaker, end: (done, pending) => { talkAt = null; if (done) end(pending); } });
  }
  function settle(pending) { Object.assign(save.data.choices, pending.set); if (pending.effects.length) engine.api.apply(pending.effects); save.write(); }
  function act(s) {
    const def = engine.current, nodes = engine.dialogOf(def, s.dialog);
    if (!nodes) return void engine.finish(s);
    converse(nodes, s.type === 'choose' || !target ? null : [target.x, target.z], pending => {
      if (engine.step !== s) return;
      const goes = pending.effects.some(e => e.goto || e.fail || e.complete);
      settle(pending); if (!goes) engine.finish(s);
    });
  }
  function offer(o) {
    const def = o.def, nodes = engine.dialogOf(def, def.start.dialog);
    if (!nodes) return void engine.start(def.id);
    converse(nodes, [o.x, o.z], pending => { if (engine.current) return; Object.assign(save.data.choices, pending.set); if (engine.start(def.id) && pending.effects.length) engine.api.apply(pending.effects); });
  }
  const action = { label: '', dist: 0, run: null };
  let acting = null;
  const runStep = () => { if (engine.step === acting) act(acting); }, runOffer = () => offer(acting);
  ctx.actions.push(() => {
    if (ui.talking || !afoot()) return null;
    const s = engine.step;
    if (s) {
      if (s.type === 'choose') { acting = s; action.label = s.label || LABEL.choose; action.dist = 50; action.run = runStep; return action; }      // anywhere, after anything else
      if (!LABEL[s.type] || !target) return null;
      const d = dist(target.x, target.z); if (d > (s.r ?? near[s.type])) return null;
      acting = s; action.label = s.label || LABEL[s.type]; action.dist = d * .1; action.run = runStep; return action;
    }
    for (const o of offers) {
      const d = dist(o.x, o.z); if (d > (o.def.start.r ?? 2.2)) continue;
      acting = o; action.label = o.def.start.label || 'Parla'; action.dist = d * .1; action.run = runOffer; return action;
    }
    return null;
  });

  // ---- events a custom objective listens to
  const listening = new Set();
  function listen(def) {
    for (const s of def.steps) for (const name of Object.keys(s.on || {})) {
      if (listening.has(name)) continue; listening.add(name);
      ctx.bus?.on(name, e => {
        const now = engine.step, f = now?.on?.[name]; if (!f) return;
        try { const r = f(engine.api, e); if (r === 'done') engine.finish(now); else if (r === 'fail') engine.fail(); } catch (err) { console.warn('mission event', name, err); engine.fail(); }
      });
    }
  }

  // ---- the journal (J), a panel of its own: what is under way, what is done, the saved progress
  const journal = document.createElement('div'); journal.id = 'journal'; journal.hidden = true;
  journal.innerHTML = `<div id="journal-box" role="dialog" aria-modal="true" aria-label="Missioni"><div id="journal-head"><h2>Missioni</h2><button id="journal-x" type="button" aria-label="Chiudi" title="Chiudi (J o Esc)">×</button></div><h3>In corso</h3><div class="menu-field"><span id="menu-mission-name"></span><button id="menu-mission-drop" type="button">Abbandona</button></div><p id="journal-goal"></p><h3>Completate</h3><ul id="journal-done"></ul></div>`;
  document.body.append(journal);
  { const st = document.createElement('style'); st.textContent = '#journal { position: fixed; inset: 0; z-index: 7; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; background: #2b1d1666; } #journal[hidden] { display: none; } #journal-box { width: min(520px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; background: var(--paper, #f6ecdd); color: var(--ink, #2b1d16); border-radius: 14px; box-shadow: 0 12px 48px #2b1d1690; padding: 14px 18px 16px; } #journal-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; } #journal h2 { margin: 0; font-size: 20px; } #journal h3 { margin: 14px 0 6px; font-size: 11px; letter-spacing: .09em; text-transform: uppercase; color: var(--brick, #a8432a); } #journal .menu-field { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin: 6px 0; } #journal .menu-field div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; } #journal button { background: #ead9c1; min-height: 34px; padding: 0 12px; } #journal button:hover { background: #dfc9aa; } #journal button[hidden] { display: none; } #journal-x { width: 34px; padding: 0; border-radius: 50%; font-size: 19px; } #journal-goal { margin: 0; font-size: 14px; line-height: 1.4; } #journal-goal:empty { display: none; } #journal-done { margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.5; }'; document.head.append(st); }
  // the canvas below must not be reached
  for (const n of ['pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu']) journal.addEventListener(n, e => e.stopPropagation());
  // the saved progress stays in the Esc menu, with the other settings
  const section = document.createElement('div'); section.id = 'menu-missions';
  section.innerHTML = `<h3>Salvataggio</h3><div class="menu-field"><span>Progressi salvati</span><button id="menu-mission-reset" type="button">Azzera</button></div><div class="menu-field"><span>Salvataggio su file</span><div><button id="menu-mission-export" type="button">Esporta salvataggio</button> <button id="menu-mission-import" type="button">Importa salvataggio</button><input id="menu-mission-file" type="file" accept=".json,application/json" hidden></div></div><div id="menu-mission-ask" hidden><p></p><div class="menu-field"><span></span><div><button id="menu-mission-yes" type="button">Sì, sostituisci</button> <button id="menu-mission-no" type="button">Annulla</button></div></div></div><p id="menu-mission-note" role="status"></p>`;
  document.querySelector('#menu-places')?.previousElementSibling?.before(section);
  { const st = document.createElement('style'); st.textContent = '#menu-missions button { background: #ead9c1; min-height: 34px; padding: 0 12px; } #menu-missions button:hover { background: #dfc9aa; } #menu-missions .menu-field div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; } #menu-mission-ask[hidden], #menu-mission-note:empty { display: none; } #menu-mission-ask p, #menu-mission-note { margin: 6px 0; font-size: 13px; line-height: 1.4; color: #7d3a25; }'; document.head.append(st); }
  const $m = s => journal.querySelector(s) || section.querySelector(s);
  let sure = false;
  function menuDraw() {
    const def = engine.current, done = [...engine.defs.values()].filter(d => save.data.missions[d.id]?.done);
    $m('#menu-mission-name').textContent = def ? def.title : 'Nessuna missione in corso';
    $m('#journal-goal').textContent = def && engine.step ? engine.step.text || LABEL[engine.step.type] || '' : '';
    $m('#journal-done').replaceChildren(...(done.length ? done.map(d => d.title) : ['Ancora nessuna']).map(t => Object.assign(document.createElement('li'), { textContent: t })));
    $m('#menu-mission-drop').hidden = !def;
    sure = false; $m('#menu-mission-reset').textContent = 'Azzera';
  }
  // ---- the save as a file: out as a download, back in through the file picker, asked about before it overwrites
  let incoming = null;
  function unask(note = '') { incoming = null; $m('#menu-mission-ask').hidden = true; $m('#menu-mission-note').textContent = note; }
  $m('#menu-mission-export').addEventListener('click', () => {
    const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const link = document.createElement('a'), url = URL.createObjectURL(new Blob([toFile(save.data)], { type: 'application/json' }));
    link.href = url; link.download = `bologna3d-salvataggio-${day}.json`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    unask(`Scaricato ${link.download}`);
  });
  const file = $m('#menu-mission-file');
  $m('#menu-mission-import').addEventListener('click', () => { unask(); file.value = ''; file.click(); });
  file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    let read; try { read = f.size > 2e6 ? fromFile(null) : fromFile(await f.text()); } catch { read = { error: 'Non riesco a leggere il file.' }; }
    if (read.error) return unask(read.error + ' I progressi di adesso restano come sono.');
    unask(); incoming = read.data;
    const done = Object.values(incoming.missions).filter(m => m.done).length;
    $m('#menu-mission-ask p').textContent = `Nel file: missioni completate ${done}${incoming.active ? ', una in corso' : ''}. Sostituire i progressi salvati?`;
    $m('#menu-mission-ask').hidden = false; $m('#menu-mission-no').focus();
  });
  $m('#menu-mission-no').addEventListener('click', () => unask('Niente è cambiato.'));
  $m('#menu-mission-yes').addEventListener('click', () => { if (!incoming) return; ui.close(false); engine.restore(incoming); refresh(); unask('Salvataggio caricato.'); });
  function openJournal() {
    if (!journal.hidden || ui.talking || document.getElementById('menu')?.hidden === false || document.body.classList.contains('photo-mode')) return;
    ctx.phone?.close?.(); menuDraw(); journal.hidden = false; ctx.setPhoneLook?.(true);      // frees the mouse, the city going on meanwhile
    $m('#journal-x').focus({ preventScroll: true });
  }
  function closeJournal() {
    if (journal.hidden) return;
    journal.hidden = true; if (journal.contains(document.activeElement)) document.activeElement.blur(); ctx.setPhoneLook?.(false);
  }
  ctx.journal = { open: openJournal, close: closeJournal, toggle: () => journal.hidden ? openJournal() : closeJournal(), get isOpen() { return !journal.hidden; } };
  $m('#journal-x').addEventListener('click', closeJournal);
  journal.addEventListener('click', e => { if (e.target === journal) closeJournal(); });
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const open = !journal.hidden;
    if (e.code === 'KeyJ' && !e.repeat && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); ctx.journal.toggle(); return; }
    if (!open) return;
    e.stopImmediatePropagation();      // the game gets no keys meanwhile; Tab, Enter and Space still work the buttons
    if (e.code === 'Escape') { e.preventDefault(); closeJournal(); }
  }, true);
  // closing the menu (Esc too) drops a question left unanswered
  { const menu = document.getElementById('menu'); if (menu) new MutationObserver(() => { if (menu.hidden) { unask(); menuDraw(); } }).observe(menu, { attributes: true, attributeFilter: ['hidden'] }); }
  menuDraw();
  $m('#menu-mission-drop').addEventListener('click', () => { engine.abandon(); refresh(); });
  $m('#menu-mission-reset').addEventListener('click', () => {
    if (!sure) { sure = true; $m('#menu-mission-reset').textContent = 'Sicuro? Cancella tutto'; return; }      // two presses: it cannot be undone
    ui.close(false); engine.reset(); refresh(); $m('#menu-mission-reset').textContent = 'Fatto';
  });

  function register(def, contacts) {
    for (const [id, c] of Object.entries(contacts || {})) messages.addContact(id, c);
    if (!engine.register(def)) return false;
    listen(def); dirty = true; return true;
  }
  for (const [id, c] of Object.entries(STORY.CONTACTS)) messages.addContact(id, c);
  for (const def of STORY.MISSIONS) register(def);
  for (const m of STORY.MESSAGES) engine.addMessage(m);
  // until the story writes to the player: a few made-up conversations, to judge the layout of the app
  if (STORY.MISSIONS.length || STORY.MESSAGES.length) for (const id of ['anna', 'capo', 'coinqui']) delete save.data.threads[id];
  else if (!save.data.threads.anna) {
    messages.addContact('anna', { name: 'Anna (prova)', color: '#2f6b8a' }); messages.addContact('capo', { name: 'Capo (prova)', color: '#8a3b2f' }); messages.addContact('coinqui', { name: 'Coinquilino con un nome molto lungo (prova)', color: '#4d6138' });
    messages.send({ id: 'demo-coinqui', from: 'coinqui', text: 'Hai finito tu il latte?', replies: [{ text: 'Sì, scusa', answer: 'Allora lo ricompri tu.' }, { text: 'Non sono stato io', answer: 'Certo. Come sempre.' }] });
    messages.send({ id: 'demo-capo', from: 'capo', text: ['Messaggio di prova.', 'Questo invece è molto lungo, per vedere come va a capo una nuvoletta: domani passa presto, ci sono tre consegne da fare, una in centro, una fuori porta e una che ancora non so dove sia. Non fare tardi come al solito, che poi mi tocca spiegare a tutti perché la pizza è fredda.'], replies: [{ text: 'Va bene', answer: 'Bravo.' }, { text: 'E gli straordinari?', answer: 'Qui siamo una squadra.' }] });
    messages.send({ id: 'demo-anna', from: 'anna', text: ['Ciao! (prova)', 'Stasera in Scaravilli? 🍕'], replies: [{ text: 'Ci sono', answer: 'Perfetto, alle nove.' }, { text: 'Non posso, devo studiare per un esame che ho rimandato due volte', answer: 'Terza volta porta bene.' }, { text: 'Forse' }] });
  }

  ctx.missions = {
    engine, markers, register,
    addMessage: m => engine.addMessage(m),
    addContact: (id, c) => messages.addContact(id, c),
    talk: (nodes, end) => converse(nodes, null, pending => { settle(pending); end?.(pending); }),
    start: id => engine.start(id),
    done: id => !!save.data.missions[id]?.done,
    owns: id => save.data.weapons.includes(id),
    choice: key => save.data.choices[key],
    get active() { return engine.current?.id || null; },
    get step() { return engine.step?.id || null; },
    get items() { return engine.items; },
    get earned() { return save.data.money; },
    reset() { ui.close(false); engine.reset(); refresh(); },
  };

  let slow = 1, chosen = null, goal = '', more = '';
  const clockText = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  return dt => {
    engine.update(dt);
    if (dirty) { refresh(); slow = 1; }
    const s = engine.step;
    if (s) {
      if (s.type === 'goto' && target && ctx.mode === 'walk' && !ctx.falling && dist(target.x, target.z) < (s.r ?? near.goto) && (s.vehicle === 'foot' ? afoot() : s.vehicle === 'two' ? !!ctx.traffic?.driving?.v?.t.two && ctx.traffic.driving.api === ctx.driver : true)) engine.finish(s);
      else if (s.type === 'choose' && chosen !== s && afoot() && !ui.talking && !ctx.phone?.isOpen) { chosen = s; act(s); }      // comes up by itself once; E brings it back
    } else chosen = null;
    if (ui.talking && (!afoot() || talkAt && dist(talkAt[0], talkAt[1]) > 7)) ui.close(false);
    world.update(dt, engine.items);
    if ((slow += dt) < .25) return; slow = 0;
    if (!engine.current && engine.defs.size) refresh();      // hours and choices change what is on offer
    cast();
    const now = engine.step, def = engine.current;
    goal = ''; more = '';
    if (def && now) {
      goal = now.text || LABEL[now.type] || 'Raggiungi il posto';
      if (target) { const d = dist(target.x, target.z); more = d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : d > 8 ? Math.round(d / 5) * 5 + ' m' : ''; if (ctx.driver && !afoot() && d < 25 && LABEL[now.type]) more = 'Scendi dal mezzo'; }
      if (now.limit) more += (more ? ' · ' : '') + clockText(Math.max(0, engine.left));
    }
    ui.hud(def?.title || '', ui.talking ? '' : goal, more);
  };
}
