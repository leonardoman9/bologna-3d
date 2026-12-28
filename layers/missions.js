// The missions in the city (CONTRACT.md, "Missions"): offers and objectives with their marker, the E action, the
// conversations, what is carried, the progress and its menu entry, the text messages of the phone. The rules are in
// lib/missions.js; the missions themselves in lib/story/.
import { Color, Vector3 } from 'three';
import { createSave, toFile, fromFile } from '../lib/mission-save.js';
import { createEngine, titleOf } from '../lib/missions.js';
import { createAutosave } from '../lib/autosave.js';
import { createNotes } from '../lib/notes.js';
import { noteReader } from '../lib/note-reader.js';
import { reward } from '../lib/reward.js';
import { lettering } from '../lib/lettering.js';
import { missionUI } from '../lib/mission-ui.js';
import { missionWorld } from '../lib/mission-world.js';
import { talkScene } from '../lib/talk.js';
import { START } from '../lib/wallet.js';
import { MODELS } from '../lib/model-cars.js';
import { T } from '../lib/vehicles.js';
import { notify } from '../lib/notify.js';
import { prewarm, deferBoot } from '../lib/prewarm.js';
import * as STORY from '../lib/story/index.js';
import { MODE } from '../lib/game-mode.js';
import { debugPanel } from '../lib/debug-panel.js';

const LABEL = { pickup: 'Ritira', deliver: 'Consegna', talk: 'Parla', choose: 'Decidi', stops: 'Consegna' };
const near = { goto: 3, pickup: 2.2, deliver: 2.2, talk: 2.2 };

export async function add(ctx) {
  if (!MODE.missions) {
    document.querySelector('#quickhelp [data-help=journal]')?.remove();
    return;
  }
  const save = createSave(), ui = missionUI(ctx), world = missionWorld(ctx), reader = noteReader(ctx);      // (the reader before the journal: it takes Esc first)
  const paid = reward(ctx), signs = lettering(ctx);
  const autosave = ctx.autosave = createAutosave(ctx, () => { save.write(); ctx.tobacco?.save?.(); });
  const scene = ctx.shot = talkScene(ctx, ui);
  const markers = [];      // read by the minimap and the big map: { x, z, kind: 'goal'|'offer', label }
  const offers = [];       // { def, x, z }
  const waiting = [];      // accepted, to be started by getting there
  let target = null, followed = null, dirty = true, warm = false, listed = '';

  const host = {
    time: () => ctx.time ?? 12,
    // the wallet is the bag's (layers/tobacco.js, lib/wallet.js); the save keeps a ledger of what missions paid
    money(amount) {
      const st = ctx.tobacco?.state; if (!st || !Number.isFinite(st.money)) return 0;
      const was = st.money; st.money = Math.max(0, Math.round((was + amount) * 100) / 100); ctx.tobacco.save?.(); ctx.tobacco.refreshHud?.(); return st.money - was;
    },
    notify, setTime: h => ctx.setTime?.(h), completed: (def, earned) => paid(earned), objective: () => paid.objective(), held: () => ui.talking || reader.isOpen || ctx.mode === 'fly',      // no clock runs while one talks, reads or looks at the map
    emit(name, data) { ctx.bus?.emit(name, data); if (name === 'mission' && data?.type === 'done') autosave.run(); },
    message(c, text) { ctx.audio?.play?.('door', .12); notify({ app: 'Messaggi', icon: '💬', image: c.face, color: 'linear-gradient(160deg, #5ad06a, #1f9e47)', title: c.name, text, onClick: () => ctx.phone?.openMessages?.(c.id) }); },
    changed() { dirty = true; ctx.phone?.refresh?.(); },
  };
  const engine = createEngine({ save, host, ctx }), messages = ctx.messages = engine.messages;
  // `who` of a line: a contact's id (lower case) or a name written out
  const speaker = id => id === 'tu' || id === 'io' ? 'Tu' : /^[a-z]/.test(id) ? messages.contact(id).name : id;

  // a place is [x, z] in metres, or a function of ctx that gives one (a door of a layer that may move)
  const place = at => { try { const p = typeof at === 'function' ? at(ctx) : at; return Array.isArray(p) && p.every(Number.isFinite) ? p : null; } catch { return null; } };

  // ---- who stands at a place of a mission: there while the player is near
  const people = new Map();
  function cast() {
    const wanted = new Map(), P = ctx.player;
    const s = engine.step;
    if (s?.person && target) wanted.set(target.x + '/' + target.z, [s.person, target.x, target.z]);      // by place: the same one stays on
    for (const stop of engine.stops) { const p = stop.person && place(stop.at); if (p) wanted.set(p[0] + '/' + p[1], [stop.person, p[0], p[1]]); }
    for (const o of offers) if (o.def.start.person) wanted.set(o.x + '/' + o.z, [o.def.start.person, o.x, o.z]);
    // an accepted mission: who gave it is still where they were, and who is met at its first objective is already there
    for (const w of waiting) {
      const giver = w.def.start?.person, at = giver && place(w.def.start.at);
      if (at) wanted.set(at[0] + '/' + at[1], [giver, at[0], at[1]]);
      if (w.def.steps[0].person) wanted.set(w.x + '/' + w.z, [w.def.steps[0].person, w.x, w.z]);
    }
    // whoever is no longer needed leaves only once the player has walked away: nobody vanishes under one's eyes
    for (const [key, p] of people) if (Math.hypot(P.x - p.x, P.z - p.z) > (wanted.has(key) ? 90 : 45)) { p.who.remove(); people.delete(key); }
    for (const [key, [spec, x, z]] of wanted) {
      if (Math.hypot(P.x - x, P.z - z) > 60) continue;
      const there = people.get(key);
      if (there) {      // whoever must be there is there: put back if lost or pushed away
        if (!spec.immortal) continue;
        if (there.who.alive) { const [hx, hz] = place(spec.at) || [x, z]; if (Math.hypot(there.who.x - hx, there.who.z - hz) > .35) there.who.set(hx, hz, spec.yaw); continue; }
        people.delete(key);
      }
      const [px, pz] = place(spec.at) || [x, z], who = ctx.people?.spawn?.({ seed: .5, ...spec, x: px, z: pz });
      if (who) { if (who.person) who.person.mission = true; who.bare?.(); who.setPose?.(spec.pose || 'stand'); people.set(key, { who, x, z }); }
    }
  }

  // ---- the vehicle of a mission: parked at its place once the mission is under way (def.ride)
  let ride = null, rideOf = null, lastRun = null;
  function park() {
    const def = engine.current, want = def?.ride, traffic = ctx.traffic;
    if (!def) lastRun = null;
    if (!want || !traffic || ctx.mode !== 'walk') return;
    const p = place(want.at); if (!p) return;
    const mine = traffic.driving?.v === ride, wreck = !!ride && (ride.burnt || ride.dmg > .7), run = def.id;
    // a new run finds it at its place and in one piece: one left elsewhere or smashed is replaced
    if (run !== lastRun) { lastRun = run; if (ride && !mine && (wreck || Math.hypot(ride.x - p[0], ride.z - p[1]) > 12)) ride = null; }
    // otherwise the one there is stays until it is lost for good: burnt, taken far away, or gone from the city
    if (ride && rideOf === def.id && (mine || !ride.burnt && traffic.dropped.includes(ride) && Math.hypot(ride.x - ctx.player.x, ride.z - ctx.player.z) < 150)) return;
    // never appears before one's eyes: far off, behind the camera, or with a building round the player
    const dx = p[0] - ctx.player.x, dz = p[1] - ctx.player.z, d = Math.hypot(dx, dz), e = ctx.camera.matrixWorld.elements;
    if (d > 120 || d < 60 && -e[8] * dx - e[10] * dz > 0 && !ctx.geo.inBuilding?.(ctx.player.x, ctx.player.z)) return;
    const M = MODELS[want.model], v = traffic.make(T[want.type], p[0], p[1], typeof want.yaw === 'function' ? want.yaw(ctx) : want.yaw || 0);
    v.mode = 3; v.driver = false; v.flags = 0; if (M) { v.model = want.model; v.hl = v.m.hl = M.length / 2; v.hw = v.m.hw = M.width / 2; }
    if (want.paint) v.paint = new Color(want.paint);
    if (want.lettering) signs.add(v, want.lettering);
    v.keepParts = { load: true };      // the delivery box stays on a mission's ride: the lettering is on it
    traffic.clear?.(v); traffic.reg(v, true); traffic.drop(v, true); ride = v; rideOf = def.id;
  }

  // ---- what is marked, worked out again only when something has changed
  function refresh() {
    const changed = dirty; dirty = false; markers.length = 0; offers.length = 0; target = null;
    // marks: 'goal' the followed one (with its way on the maps), 'accepted' the others waiting, both also in the city;
    // 'offer' what has not been accepted yet, small and on the maps only
    const s = engine.step, def = engine.current, mine = engine.follow;
    followed = null; waiting.length = 0;
    if (def && s?.at) { const p = place(s.at); if (p) { target = { x: p[0], z: p[1] }; if (mine === def.id) markers.push({ x: p[0], z: p[1], kind: 'goal', label: titleOf(def) }); } }
    if (def && mine === def.id) for (const stop of engine.stops) { const p = place(stop.at); if (p) markers.push({ x: p[0], z: p[1], kind: 'goal', label: stop.text || titleOf(def) }); }
    for (const d of engine.defs.values()) {
      if (d === def) continue;
      const taken = engine.accepted(d.id), follows = mine === d.id;
      // the followed one is marked also outside its hours, so that one can get there and wait
      if (!taken && !(d.start?.at && (follows ? engine.unlocked(d) : engine.available(d)))) continue;
      const p = place(taken ? d.steps[0].at : d.start.at); if (!p) continue;
      const entry = { def: d, x: p[0], z: p[1], text: taken ? d.steps[0].text : d.start.label };
      if (taken) waiting.push(entry); else if (engine.available(d)) offers.push(entry);
      if (follows) followed = entry;
      markers.push({ x: p[0], z: p[1], kind: follows ? 'goal' : taken ? 'accepted' : 'offer', label: titleOf(d) });
    }
    const far = o => Math.hypot(o.x - ctx.player.x, o.z - ctx.player.z);
    if (offers.length > 1) offers.sort((a, b) => far(a) - far(b));
    if (waiting.length > 1) waiting.sort((a, b) => (b.def.id === mine) - (a.def.id === mine) || far(a) - far(b));
    world.marks(markers.filter(m => m.kind !== 'offer'));
    ctx.nav?.follow?.(def && mine === def.id && s?.route === false ? null : markers.find(m => m.kind === 'goal') || null);
    const now = markers.map(m => m.kind + m.x + m.z).join();
    if (now !== listed) { listed = now; ctx.poi?.refresh?.(); }
    if (!warm && markers.length) { warm = true; deferBoot(ctx, 1500, () => prewarm(ctx, world.parts()).catch(() => {})); }
    if (changed) menuDraw();
  }

  // ---- talking, and the E action
  const afoot = () => ctx.mode === 'walk' && !ctx.falling && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated);
  const dist = (x, z) => Math.hypot(ctx.player.x - x, ctx.player.z - z);
  let talkAt = null, talking = null;      // where the open conversation takes place, and which mission dialogue it is (for live edits)
  function converse(nodes, at, end, meta = null) {
    if (ui.talking) return false;
    talkAt = at; talking = meta;
    scene.begin(at && people.get(at[0] + '/' + at[1])?.who);      // who stands there, for the lines of nobody with a face of their own
    const opened = ui.open(nodes, { test: engine.test, names: speaker, end: (done, pending) => { talkAt = null; if (talking === meta) talking = null; scene.end(); if (done) end(pending); } });
    if (!opened) talking = null;
    return opened;
  }
  function settle(pending) { Object.assign(save.data.choices, pending.set); if (pending.effects.length) engine.api.apply(pending.effects); save.write(); }
  // handing over to somebody standing there: they are left holding what they were given
  function finish(s) {
    const items = engine.items, who = s.type === 'deliver' && s.person && target ? people.get(target.x + '/' + target.z)?.who : null;
    const kind = items?.kind, n = Math.min(items?.n || 0, s.items?.n || items?.n || 0);
    if (engine.finish(s) && who && n) world.hand(who, kind, n);
  }
  function act(s) {
    const def = engine.current, nodes = engine.dialogOf(def, s.dialog);
    if (!nodes) return void finish(s);
    converse(nodes, s.type === 'choose' || !target ? null : [target.x, target.z], pending => {
      if (engine.step !== s) return;
      const goes = pending.effects.some(e => e.goto || e.fail || e.complete);
      settle(pending); if (!goes) finish(s);
    }, { defId: def.id, dialog: s.dialog });
  }
  function offer(o) {
    const def = o.def, nodes = engine.dialogOf(def, def.start.dialog);
    if (!nodes) return void engine.accept(def.id);
    converse(nodes, [o.x, o.z], pending => { if (!engine.available(def)) return; Object.assign(save.data.choices, pending.set); if (engine.accept(def.id) && pending.effects.length) engine.api.apply(pending.effects); }, { defId: def.id, dialog: def.start.dialog });
  }
  // one of several stops: its own talk, its own customer, its own share of the boxes
  function stopRun(s, stop) {
    const def = engine.current, p = place(stop.at), nodes = engine.dialogOf(def, stop.dialog);
    const hand = () => {
      if (engine.step !== s || !p) return;
      const who = people.get(p[0] + '/' + p[1])?.who, kind = engine.items?.kind;
      if (engine.finishStop(s, stop.id) && who && kind) world.hand(who, kind, stop.take || 1);
    };
    if (!nodes) return hand();
    converse(nodes, p, pending => { if (engine.step !== s) return; const goes = pending.effects.some(e => e.goto || e.fail || e.complete); settle(pending); if (!goes) hand(); }, { defId: def.id, dialog: stop.dialog });
  }
  const action = { label: '', dist: 0, run: null };
  let acting = null, actingStop = null;
  const runStop = () => { if (engine.step === acting && engine.stops.includes(actingStop)) stopRun(acting, actingStop); };
  const runStep = () => { if (engine.step === acting) act(acting); }, runOffer = () => offer(acting);
  const offered = () => {
    if (ui.talking || !afoot()) return null;
    const s = engine.step;
    if (s) {
      if (s.type === 'choose') { acting = s; action.label = s.label || LABEL.choose; action.dist = 50; action.run = runStep; return action; }      // anywhere, after anything else
      const stops = engine.stops;
      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i], at = place(stop.at); if (!at) continue;
        const d = dist(at[0], at[1]);
        if (d <= (stop.r ?? near.deliver)) { acting = s; actingStop = stop; action.label = stop.label || LABEL.deliver; action.dist = d * .1; action.run = runStop; return action; }
      }
      if (LABEL[s.type] && target) {
        const d = dist(target.x, target.z);
        if (d <= (s.r ?? near[s.type])) { acting = s; action.label = s.label || LABEL[s.type]; action.dist = d * .1; action.run = runStep; return action; }
      }
    }
    for (const o of offers) {
      const d = dist(o.x, o.z); if (d > (o.def.start.r ?? 2.2)) continue;
      acting = o; action.label = o.def.start.label || 'Parla'; action.dist = d * .1; action.run = runOffer; return action;
    }
    return null;
  };
  ctx.actions.push(offered);

  // ---- notes: the paper in front of one, read with E (lib/notes.js)
  const notes = createNotes({ save, engine }), look = new Vector3();
  const reading = { label: '', dist: 0, run: null };
  let inHand = null;
  const readNow = () => { const n = notes.read(inHand); if (!n) return; reader.open(n); dirty = true; };
  const readable = () => {
    if (ui.talking || reader.isOpen || !notes.defs.size || !afoot()) return null;
    ctx.camera.getWorldDirection(look); const flat = Math.hypot(look.x, look.z) || 1;
    let best = .8;      // (the cosine of how far to one side it may be)
    let found = null;
    for (const n of notes.defs.values()) {
      const p = place(n.at); if (!p) continue;
      const dx = p[0] - ctx.player.x, dz = p[1] - ctx.player.z, d = Math.hypot(dx, dz); if (d > 1.7 || d < .01) continue;
      const along = (dx * look.x + dz * look.z) / (d * flat);
      if (along > best && notes.available(n)) { best = along; found = n; reading.dist = d * .1; }
    }
    if (!found) return null;
    inHand = found.id; reading.label = `${found.verb || 'Leggi'}: ${found.title}`; reading.run = readNow; return reading;
  };
  ctx.actions.push(readable);
  // in the journal: under its mission, what has been found of it (nothing is said before the first)
  function noteList(id) {
    const { found, total } = notes.of(id); if (!found.length) return null;
    const box = document.createElement('div'); box.className = 'journal-notes'; box.dataset.notes = id;
    box.append(Object.assign(document.createElement('small'), { textContent: `Note ${found.length} di ${total}` }),
      ...found.map(n => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n.title; b.dataset.note = n.id; b.onclick = () => reader.open(n, true); return b; }));
    return box;
  }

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

  // ---- the journal (J), a panel of its own: missions by questline and state, a detail pane, the mission sheet and saved progress
  const journal = document.createElement('div'); journal.id = 'journal'; journal.hidden = true;
  journal.innerHTML = `<div id="journal-box" role="dialog" aria-modal="true" aria-labelledby="journal-title">
    <header id="journal-head">
      <div class="journal-title"><small>Diario</small><h2 id="journal-title">Missioni</h2></div>
      <button id="journal-x" type="button" aria-label="Chiudi missioni" title="Chiudi (J o Esc)">×</button>
    </header>
    <div id="journal-lines-box" hidden><h3>Questline</h3><nav id="journal-lines" aria-label="Questline"></nav></div>
    <div id="journal-body">
      <div id="journal-list">
        <section class="j-sec" aria-labelledby="j-h-active"><h3 id="j-h-active">In corso <span class="j-count" id="journal-active-count"></span></h3><div id="journal-active"></div></section>
        <section class="j-sec" aria-labelledby="j-h-waiting"><h3 id="j-h-waiting">Accettate in attesa <span class="j-count" id="journal-waiting-count"></span></h3><div id="journal-waiting"></div></section>
        <section class="j-sec" aria-labelledby="j-h-open"><h3 id="j-h-open">Disponibili / Da accettare <span class="j-count" id="journal-open-count"></span></h3><div id="journal-open"></div></section>
        <section class="j-sec" aria-labelledby="j-h-done"><h3 id="j-h-done">Completate <span class="j-count" id="journal-done-count"></span></h3><ul id="journal-done"></ul></section>
        <section class="j-sec" id="journal-failed-sec" aria-labelledby="j-h-failed" hidden><h3 id="j-h-failed">Fallite <span class="j-count" id="journal-failed-count"></span></h3><div id="journal-failed"></div></section>
        <section class="j-sec" id="journal-resources" hidden><h3>Note e risorse</h3><div id="journal-other-notes"></div></section>
      </div>
      <aside id="journal-detail" aria-label="Dettaglio missione">
        <button id="journal-detail-back" type="button">← Elenco missioni</button>
        <div id="journal-detail-empty" class="j-empty">Seleziona una missione per vederne i dettagli.</div>
        <div id="journal-detail-body" hidden>
          <div class="j-detail-head">
            <div class="j-detail-titles"><span id="journal-detail-line" class="j-line-tag"></span><h3 id="menu-mission-name"></h3><div class="j-badges"><span id="journal-detail-status" class="j-badge"></span><span id="journal-detail-followed" class="j-followed" hidden>★ Seguita</span><span id="journal-detail-repeat" class="j-badge" hidden></span></div></div>
            <button id="journal-info" type="button" class="j-info-btn" title="Scheda missione" aria-label="Apri scheda missione">i</button>
          </div>
          <p id="journal-detail-meta" class="j-meta"></p>
          <div class="j-detail-actions"><button id="menu-mission-follow" type="button"></button><button id="menu-mission-drop" type="button">Abbandona</button></div>
          <div class="j-block"><h4>Obiettivi e progresso</h4><div id="journal-objectives"></div><p id="journal-goal"></p></div>
          <div class="j-block"><h4>Ricompense</h4><div id="journal-rewards"></div></div>
          <div class="j-block"><h4>Prerequisiti e note</h4><div id="journal-requirements"></div></div>
          <div class="j-block"><h4>Documenti trovati</h4><div id="journal-mine"></div></div>
        </div>
      </aside>
    </div>
    <div id="journal-sheet" hidden>
      <div id="journal-sheet-box" role="dialog" aria-modal="true" aria-labelledby="journal-sheet-title">
        <header id="journal-sheet-head"><div><small>Missione</small><h2 id="journal-sheet-title"></h2></div><button id="journal-sheet-close" type="button" aria-label="Chiudi scheda missione" title="Chiudi (Esc)">×</button></header>
        <div id="journal-sheet-body"></div>
      </div>
    </div>
  </div>`;
  document.body.append(journal);
  // the canvas below must not be reached
  for (const n of ['pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu']) journal.addEventListener(n, e => e.stopPropagation());
  // the saved progress stays in the Esc menu, with the other settings
  const section = document.createElement('div'); section.id = 'menu-missions'; section.className = 'menu-card menu-save-card';
  section.innerHTML = `<h3>Salvataggio</h3><div class="menu-field"><span>Progressi salvati</span><div><button id="menu-mission-quicksave" type="button">Salvataggio veloce</button><button id="menu-mission-reset" type="button">Azzera</button></div></div><div class="menu-field"><span>Salvataggio su file</span><div><button id="menu-mission-export" type="button">Esporta salvataggio</button> <button id="menu-mission-import" type="button">Importa salvataggio</button><input id="menu-mission-file" type="file" accept=".json,application/json" hidden></div></div><div id="menu-mission-ask" hidden><p></p><div class="menu-field"><span></span><div><button id="menu-mission-yes" type="button">Sì, sostituisci</button> <button id="menu-mission-no" type="button">Annulla</button></div></div></div><p id="menu-mission-note" role="status"></p>`;
  const saveSlot = document.querySelector('#menu-save-slot');
  if (saveSlot) saveSlot.replaceWith(section); else document.querySelector('#menu-places')?.previousElementSibling?.before(section);
  const $m = s => journal.querySelector(s) || section.querySelector(s);
  const sheet = $m('#journal-sheet'), sheetBox = $m('#journal-sheet-box');
  let sure = false, selectedLine = null, listedLines = '', drawn = '', selectedId = null, sheetId = null, sheetOpener = null;
  // «Segui» and its opposite: the followed mission is the one with the marker and the way on the maps
  function followButton(b, id) {
    const on = engine.follow === id;
    b.textContent = on ? 'Non seguire' : 'Segui'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Non seguire più questa missione' : 'Segui questa missione su mappa, minimappa e schermo';
    b.onclick = e => { e?.stopPropagation?.(); engine.setFollow(on ? null : id); refresh(); };
  }
  const oclock = h => `${String(h).padStart(2, '0')}:00`;
  const closed = d => d.when?.hours && !engine.test(d.when) ? `Dalle ${oclock(d.when.hours[0])} alle ${oclock(d.when.hours[1])}` : '';
  const euro = n => n.toFixed(2).replace('.', ',') + ' €';
  // The line is metadata on the definition, independent of the saved mission id.
  const lineOf = def => typeof def?.questline === 'string' ? def.questline : '';
  function lineName(id) {
    if (!id) return 'Altre missioni';
    if (Object.hasOwn(STORY.QUESTLINES || {}, id)) return STORY.QUESTLINES[id];
    return id[0].toUpperCase() + id.slice(1).replace(/-/g, ' ');
  }
  const contactNames = new Map(Object.entries(STORY.CONTACTS).map(([id, c]) => [id, c.name]));
  function giverOf(def) {
    if (def.start?.giver && contactNames.has(def.start.giver)) return contactNames.get(def.start.giver);
    const nodes = def.start?.dialog ? engine.dialogOf(def, def.start.dialog) : null;
    if (!Array.isArray(nodes)) return '';
    const known = nodes.find(n => contactNames.has(n.who)); if (known) return contactNames.get(known.who);
    const named = nodes.find(n => n.who && !['tu', 'io', 'Tu', 'Io'].includes(n.who) && !/^[a-z]/.test(n.who));
    return named ? named.who : '';
  }
  const STATUS = { active: 'In corso', accepted: 'Accettata in attesa', available: 'Disponibile', done: 'Completata', failed: 'Fallita' };
  function statusOf(def) {
    const r = save.data.missions[def.id];
    if (def === engine.current) return 'active';
    if (engine.accepted(def.id)) return 'accepted';
    if (r?.state === 'failed') return 'failed';
    if (r?.done && !def.repeat) return 'done';
    if (def.start?.at && engine.unlocked(def)) return 'available';
    if (r?.done) return 'done';
    return 'available';
  }
  function timerText(def) {
    const s = def === engine.current ? engine.step : null;
    if (!s?.limit) return '';
    if (engine.left <= 0) return s.soft ? 'Tempo scaduto (in ritardo)' : 'Tempo scaduto';
    const t = Math.max(0, Math.ceil(engine.left));
    return `Tempo: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }
  const WEAPON_NAMES = { bazooka: 'Bazooka', magnum: 'Magnum', molotov: 'Molotov' };
  const ITEM_NAMES = { pizza: 'Pizze', box: 'Scatole' };
  function rewardsOf(def) {
    const out = { pay: 0, payConditional: false, dock: 0, dockConditional: false, weapons: [], items: new Map() };
    const take = list => {
      for (const e of [].concat(list || [])) {
        if (!e || typeof e !== 'object') continue;
        const cond = e.if !== undefined;
        if (e.pay) { out.pay += +e.pay || 0; if (cond) out.payConditional = true; }
        if (e.dock) { out.dock += +e.dock || 0; if (cond) out.dockConditional = true; }
        if (e.weapon && !out.weapons.includes(e.weapon)) out.weapons.push(e.weapon);
        if (e.give?.kind) out.items.set(e.give.kind, (out.items.get(e.give.kind) || 0) + (e.give.n || 1));
      }
    };
    for (const k of ['onStart', 'onComplete', 'onFail']) take(def[k]);
    for (const step of def.steps || []) { take(step.enter); take(step.do); for (const stop of step.stops || []) take(stop.do); }
    return out;
  }
  function rewardsNode(def) {
    const r = rewardsOf(def), rec = save.data.missions[def.id], lines = [];
    if (r.pay) lines.push(`Paga: ${r.payConditional ? 'fino a ' : ''}${euro(r.pay)}`);
    if (r.dock) lines.push(`Trattenuta: ${r.dockConditional ? 'fino a ' : '−'}${euro(r.dock)}`);
    for (const w of r.weapons) lines.push(`Arma: ${WEAPON_NAMES[w] || w}`);
    for (const [kind, n] of r.items) lines.push(`${ITEM_NAMES[kind] || kind}: ${n}`);
    if (rec?.done && rec.delta) lines.push(`Guadagno effettivo: ${rec.delta > 0 ? '+' : '−'}${euro(Math.abs(rec.delta))}`);
    if (!lines.length) return Object.assign(document.createElement('p'), { className: 'j-empty', textContent: 'Nessuna ricompensa indicata.' });
    const ul = document.createElement('ul'); ul.className = 'j-plain-list';
    for (const line of lines) { const li = document.createElement('li'); li.textContent = line; ul.append(li); }
    return ul;
  }
  function metaText(def, status) {
    const bits = [lineName(lineOf(def))];
    const giver = giverOf(def); if (giver) bits.push(`Incarico di ${giver}`);
    if (status === 'available' && closed(def)) bits.push(closed(def));
    if (status === 'accepted') bits.push('In attesa: si avvia andando sul posto');
    else if (status === 'active') bits.push('In corso');
    else if (status === 'done') bits.push('Completata');
    else if (status === 'failed') bits.push('Fallita: si può riprovare');
    return bits.join(' · ');
  }
  function requirementsNode(def, status) {
    const items = [], rec = save.data.missions[def.id];
    if (def.requires?.length) items.push(`Richiede prima: ${def.requires.map(id => titleOf(engine.defs.get(id)) || id).join(', ')}.`);
    if (def.when?.hours) items.push(`Orario: dalle ${oclock(def.when.hours[0])} alle ${oclock(def.when.hours[1])}${engine.test(def.when) ? '' : ' (adesso è fuori orario)'}.`);
    if (def.repeat) { const runs = rec?.runs || 0; items.push(runs ? `Ripetibile: già completata ${runs} ${runs === 1 ? 'volta' : 'volte'}.` : 'Ripetibile: si può rifare più volte.'); }
    if (status === 'available') items.push(def.start?.label ? `Per accettarla: ${def.start.label}.` : 'Disponibile da accettare.');
    else if (status === 'accepted') { const first = def.steps?.[0]; items.push(`Per avviarla: raggiungi il posto${first?.text ? ` — ${first.text}` : ''}. Seguendola, mappa e minimappa mostrano il percorso.`); }
    else if (status === 'active') items.push('Missione in corso: gli obiettivi si aggiornano qui e a schermo.');
    else if (status === 'failed') items.push('Fallita: torna sul posto per riaccettarla e riprovare.');
    else if (status === 'done') items.push('Già completata.');
    if (def.radio) items.push('Alla prima salita su un mezzo parte la radio.');
    if (!items.length) items.push('Nessun prerequisito.');
    const ul = document.createElement('ul'); ul.className = 'j-plain-list';
    for (const line of items) { const li = document.createElement('li'); li.textContent = line; ul.append(li); }
    return ul;
  }
  function objectivesNode(def) {
    const wrap = document.createElement('div'); wrap.className = 'j-objectives';
    const rec = save.data.missions[def.id], active = def === engine.current, status = statusOf(def), steps = def.steps || [];
    const curIdx = active ? steps.indexOf(engine.step) : -1, got = new Set(rec?.got || []);
    let doneCount = 0;
    const list = document.createElement('ol'); list.className = 'j-obj-list';
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      let state = 'todo';
      if (active) { if (step === engine.step) state = 'current'; else if (curIdx >= 0 && i < curIdx) state = 'done'; }
      else if (status === 'done') state = 'done';
      if (state === 'done') doneCount++;
      const li = document.createElement('li'); li.className = `j-obj ${state}`;
      const mark = document.createElement('span'); mark.className = 'j-obj-mark'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = state === 'done' ? '✓' : state === 'current' ? '●' : '○';
      const text = document.createElement('span'); text.className = 'j-obj-text'; text.textContent = step.text || LABEL[step.type] || step.id || 'Obiettivo';
      li.append(mark, text);
      if (active && step === engine.step && step.type === 'stops') {
        const stops = step.stops || [];
        const sub = document.createElement('ul'); sub.className = 'j-stops';
        for (const stop of stops) {
          const done = got.has(stop.id);
          const sli = document.createElement('li'); sli.className = done ? 'done' : 'open';
          const smark = document.createElement('span'); smark.className = 'j-stop-mark'; smark.setAttribute('aria-hidden', 'true'); smark.textContent = done ? '✓' : '○';
          const stxt = document.createElement('span'); stxt.textContent = stop.text || stop.id;
          sli.append(smark, stxt); sub.append(sli);
        }
        const progress = document.createElement('p'); progress.className = 'j-progress'; progress.textContent = `${got.size} di ${stops.length} tappe completate`;
        li.append(sub, progress);
      }
      if (active && step === engine.step && step.limit) {
        const timer = document.createElement('span'); timer.className = 'j-timer'; timer.dataset.timer = def.id; timer.textContent = timerText(def);
        li.append(timer);
      }
      list.append(li);
    }
    if (steps.length) {
      const head = document.createElement('p'); head.className = 'j-progress';
      head.textContent = status === 'done' ? `Completata · ${steps.length} di ${steps.length} obiettivi`
        : active && engine.step?.type === 'stops' ? `Obiettivi: ${engine.step.stops?.length || 0} tappe`
        : `Obiettivi completati: ${doneCount} di ${steps.length}`;
      wrap.append(head, list);
    } else wrap.append(Object.assign(document.createElement('p'), { className: 'j-empty', textContent: 'Nessun obiettivo indicato.' }));
    return wrap;
  }
  function explain(def) {
    if (typeof def.description === 'string' && def.description.trim()) return def.description;
    if (typeof def.summary === 'string' && def.summary.trim()) return def.summary;
    const parts = [`Missione${lineName(lineOf(def)) === 'Altre missioni' ? '' : ` della questline ${lineName(lineOf(def))}`} «${titleOf(def)}».`];
    const giver = giverOf(def); if (giver) parts.push(`Incarico di ${giver}.`);
    if (def.repeat) parts.push('Si può rifare più volte.');
    if (def.requires?.length) parts.push(`Richiede prima: ${def.requires.map(id => titleOf(engine.defs.get(id)) || id).join(', ')}.`);
    if (def.when?.hours) parts.push(`Orario: dalle ${oclock(def.when.hours[0])} alle ${oclock(def.when.hours[1])}.`);
    if (def.start?.label) parts.push(`Per accettarla: ${def.start.label}.`);
    return parts.join(' ');
  }
  const notesBlock = id => noteList(id) || Object.assign(document.createElement('p'), { className: 'j-empty', textContent: 'Nessun documento trovato.' });
  function rows(box, list, status, noteFn) {
    box.replaceChildren(...(list.length ? list.map(d => {
      const row = document.createElement('div'); row.className = 'j-row' + (selectedId === d.id ? ' selected' : '') + (engine.follow === d.id ? ' followed' : ''); row.dataset.mission = d.id; row.dataset.status = status;
      const main = document.createElement('button'); main.type = 'button'; main.className = 'j-row-main'; main.setAttribute('aria-pressed', String(selectedId === d.id)); main.dataset.focusKey = 'row-' + d.id;
      const title = document.createElement('span'); title.className = 'j-title'; title.textContent = titleOf(d);
      const meta = document.createElement('span'); meta.className = 'j-row-meta';
      const bits = [lineName(lineOf(d))]; const giver = giverOf(d); if (giver) bits.push(giver);
      const why = noteFn?.(d); if (why) bits.push(why);
      meta.textContent = bits.join(' · ');
      const badges = document.createElement('span'); badges.className = 'j-badges';
      const badge = document.createElement('span'); badge.className = `j-badge ${status}`; badge.textContent = STATUS[status]; badges.append(badge);
      if (engine.follow === d.id) { const f = document.createElement('span'); f.className = 'j-followed'; f.textContent = '★ Seguita'; badges.append(f); }
      main.append(title, meta, badges);
      main.onclick = () => selectMission(d.id, true);
      const actions = document.createElement('div'); actions.className = 'j-row-actions';
      if (status !== 'done' || d.repeat) { const fb = document.createElement('button'); fb.type = 'button'; fb.className = 'j-follow-btn'; fb.dataset.focusKey = 'follow-' + d.id; followButton(fb, d.id); actions.append(fb); }
      const info = document.createElement('button'); info.type = 'button'; info.className = 'j-info-btn'; info.textContent = 'i'; info.title = 'Scheda missione'; info.setAttribute('aria-label', `Scheda missione: ${titleOf(d)}`); info.dataset.focusKey = 'info-' + d.id; info.dataset.info = d.id; info.onclick = e => { e.stopPropagation(); openSheet(d.id, info); };
      actions.append(info);
      const top = document.createElement('div'); top.className = 'j-row-top'; top.append(main, actions);
      row.append(top);
      const found = noteList(d.id); if (found) row.append(found);
      return row;
    }) : [Object.assign(document.createElement('p'), { className: 'j-empty', textContent: status === 'active' ? 'Nessuna missione in corso' : 'Nessuna' })]));
  }
  const lines = $m('#journal-lines'), linesBox = $m('#journal-lines-box');
  // Abandoning a mission the player is doing
  function selectMission(id, openDetail = false) {
    selectedId = id;
    for (const row of journal.querySelectorAll('.j-row')) {
      const on = row.dataset.mission === id;
      row.classList.toggle('selected', on);
      const main = row.querySelector('.j-row-main'); if (main) main.setAttribute('aria-pressed', String(on));
    }
    if (openDetail) $m('#journal-box').classList.add('detail-open');
    renderDetail();
  }
  function renderDetail() {
    const def = selectedId ? engine.defs.get(selectedId) : null;
    const body = $m('#journal-detail-body'), empty = $m('#journal-detail-empty');
    if (!def) { body.hidden = true; empty.hidden = false; return; }
    body.hidden = false; empty.hidden = true;
    const status = statusOf(def), rec = save.data.missions[def.id];
    $m('#journal-detail-line').textContent = lineName(lineOf(def));
    $m('#menu-mission-name').textContent = titleOf(def);
    const st = $m('#journal-detail-status'); st.textContent = STATUS[status] || status; st.className = `j-badge ${status}`;
    $m('#journal-detail-followed').hidden = engine.follow !== def.id;
    const rep = $m('#journal-detail-repeat');
    if (def.repeat) { rep.hidden = false; const runs = rec?.runs || 0; rep.textContent = runs ? `Ripetibile · ${runs} ${runs === 1 ? 'volta' : 'volte'}` : 'Ripetibile'; } else rep.hidden = true;
    $m('#journal-detail-meta').textContent = metaText(def, status);
    const followBtn = $m('#menu-mission-follow');
    if (status === 'done' && !def.repeat) followBtn.hidden = true;
    else { followBtn.hidden = false; followButton(followBtn, def.id); }
    $m('#menu-mission-drop').hidden = def !== engine.current;
    const info = $m('#journal-info'); info.setAttribute('aria-label', `Apri scheda missione: ${titleOf(def)}`); info.dataset.info = def.id;
    $m('#journal-objectives').replaceChildren(objectivesNode(def));
    const goal = $m('#journal-goal');
    goal.textContent = def === engine.current && engine.step ? [engine.step.text || LABEL[engine.step.type] || '', ...engine.stops.map(p => p.text)].filter(Boolean).join(' · ') : '';
    goal.hidden = !goal.textContent;
    $m('#journal-rewards').replaceChildren(rewardsNode(def));
    $m('#journal-requirements').replaceChildren(requirementsNode(def, status));
    $m('#journal-mine').replaceChildren(notesBlock(def.id));
  }
  function renderSheet() {
    const def = sheetId ? engine.defs.get(sheetId) : null;
    if (!def) { sheet.hidden = true; return; }
    $m('#journal-sheet-title').textContent = titleOf(def);
    const body = $m('#journal-sheet-body'), status = statusOf(def);
    body.replaceChildren();
    const head = document.createElement('div'); head.className = 'j-sheet-status';
    const badge = document.createElement('span'); badge.className = `j-badge ${status}`; badge.textContent = STATUS[status] || status; head.append(badge);
    if (engine.follow === def.id) { const f = document.createElement('span'); f.className = 'j-followed'; f.textContent = '★ Seguita'; head.append(f); }
    if (def.repeat) { const f = document.createElement('span'); f.className = 'j-badge'; f.textContent = 'Ripetibile'; head.append(f); }
    const sec = (title, ...children) => { const s = document.createElement('section'); s.className = 'j-sheet-sec'; s.append(Object.assign(document.createElement('h3'), { textContent: title }), ...children); return s; };
    const p = (className, textContent) => Object.assign(document.createElement('p'), { className, textContent });
    body.append(
      head,
      sec('Spiegazione', p('', explain(def))),
      sec('Stato e obiettivi', p('j-meta', metaText(def, status)), objectivesNode(def)),
      sec('Ricompense', rewardsNode(def)),
      sec('Prerequisiti e note', requirementsNode(def, status)),
      sec('Documenti trovati', notesBlock(def.id))
    );
  }
  function openSheet(id, opener) {
    const def = engine.defs.get(id); if (!def) return;
    sheetId = id; sheetOpener = opener || null; renderSheet(); sheet.hidden = false;
    $m('#journal-sheet-close').focus({ preventScroll: true });
  }
  function closeSheet() {
    if (sheet.hidden) return;
    const opener = sheetOpener; sheetId = null; sheetOpener = null; sheet.hidden = true;
    if (opener && journal.contains(opener) && opener.getClientRects().length) opener.focus({ preventScroll: true });
    else if (journal.contains(document.activeElement)) document.activeElement.blur();
  }
  function groups() {
    const out = new Map();
    for (const d of engine.defs.values()) {
      // As before, only known missions are shown, even if a note belonging to
      // an as-yet unavailable mission has already been found.
      if (d !== engine.current && !engine.accepted(d.id) && !(d.start?.at && engine.unlocked(d)) &&
          !save.data.missions[d.id]?.done && save.data.missions[d.id]?.state !== 'failed' && !notes.of(d.id).found.length) continue;
      const line = lineOf(d);
      if (!out.has(line)) out.set(line, []);
      out.get(line).push(d);
    }
    return out;
  }
  function drawLines(grouped) {
    // Reuse the tabs while their set is unchanged, so focus stays on a clicked tab.
    const ids = [...grouped.keys()], signature = JSON.stringify(ids);
    if (signature !== listedLines) {
      listedLines = signature;
      lines.replaceChildren(...ids.map(id => {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.questline = id; b.textContent = lineName(id); b.title = `Questline: ${lineName(id)}`; b.dataset.focusKey = 'line-' + id;
        b.onclick = () => {
          selectedLine = id;
          const list = groups().get(id) || [];
          if (!list.some(d => d.id === selectedId)) selectedId = (list.find(d => d === engine.current) || list.find(d => d.id === engine.follow) || list[0])?.id || null;
          menuDraw();
        };
        return b;
      }));
    }
    linesBox.hidden = !ids.length;
    for (const b of lines.children) {
      const on = b.dataset.questline === selectedLine;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
  }
  const state = () => [engine.current?.id, engine.step?.id, engine.stops.length, engine.follow, save.data.notes?.length,
    ...[...engine.defs.values()].map(d => `${d.id}:${statusOf(d)}:${+engine.accepted(d.id)}${+engine.unlocked(d)}${+!!save.data.missions[d.id]?.done}:${save.data.missions[d.id]?.runs || 0}:${save.data.missions[d.id]?.got?.length || 0}`)].join();
  // (the journal is redrawn only when something in it has changed, so that a button does not move from under the pointer)
  function menuDraw() {
    drawn = state();
    const focusKey = (() => { const a = document.activeElement; return a && journal.contains(a) ? a.dataset?.focusKey || (a.id ? '#' + a.id : '') : ''; })();
    const grouped = groups(), preferred = engine.current || engine.defs.get(engine.follow);
    if (!grouped.has(selectedLine)) selectedLine = preferred && grouped.has(lineOf(preferred)) ? lineOf(preferred) : grouped.keys().next().value ?? null;
    if (selectedLine !== null && !grouped.has(selectedLine)) selectedLine = grouped.keys().next().value ?? null;
    drawLines(grouped);
    const all = grouped.get(selectedLine) || [];
    if (selectedId && !all.some(d => d.id === selectedId)) selectedId = null;
    if (!selectedId) { const pick = all.find(d => d === engine.current) || all.find(d => d.id === engine.follow) || all[0]; selectedId = pick?.id || null; }
    const active = all.filter(d => statusOf(d) === 'active');
    const accepted = all.filter(d => statusOf(d) === 'accepted');
    const offered = all.filter(d => statusOf(d) === 'available');
    const done = all.filter(d => statusOf(d) === 'done');
    const failed = all.filter(d => statusOf(d) === 'failed');
    const sortFollow = list => [...list].sort((a, b) => (b.id === engine.follow) - (a.id === engine.follow) || (a.title || '').localeCompare(b.title || ''));
    const count = (sel, n) => { const el = $m(sel); if (el) el.textContent = n ? String(n) : ''; };
    count('#journal-active-count', active.length); count('#journal-waiting-count', accepted.length); count('#journal-open-count', offered.length); count('#journal-done-count', done.length); count('#journal-failed-count', failed.length);
    rows($m('#journal-active'), active, 'active', d => d === engine.current && engine.step ? (engine.step.text || LABEL[engine.step.type] || '') : '');
    rows($m('#journal-waiting'), sortFollow(accepted), 'accepted', d => closed(d) || d.steps[0]?.text || '');
    rows($m('#journal-open'), sortFollow(offered), 'available', d => closed(d));
    $m('#journal-done').replaceChildren(...(done.length ? done : [null]).map(d => {
      const li = document.createElement('li'); li.className = d ? 'j-done-item' : 'j-empty';
      if (!d) li.textContent = 'Ancora nessuna';
      else {
        const wrap = document.createElement('div'); rows(wrap, [d], 'done', () => '');
        li.append(wrap.firstChild);
      }
      return li;
    }));
    const failedSec = $m('#journal-failed-sec'); failedSec.hidden = !failed.length;
    if (failed.length) rows($m('#journal-failed'), failed, 'failed', () => 'Si può riprovare');
    // Keep resources readable even if their mission cannot appear in one of
    // the lists yet (e.g. a paper found before the mission is unlocked).
    const shown = new Set([...active, ...accepted, ...offered, ...done, ...failed]);
    const otherNotes = [];
    for (const d of all) if (!shown.has(d)) {
      const found = noteList(d.id); if (!found) continue;
      const row = document.createElement('div'), title = document.createElement('strong');
      title.textContent = titleOf(d); row.append(title, found); otherNotes.push(row);
    }
    $m('#journal-other-notes').replaceChildren(...otherNotes);
    $m('#journal-resources').hidden = !otherNotes.length;
    renderDetail();
    if (!sheet.hidden) { if (sheetId && engine.defs.has(sheetId)) renderSheet(); else closeSheet(); }
    if (focusKey) {
      const next = focusKey[0] === '#' ? journal.querySelector(focusKey) : [...journal.querySelectorAll('[data-focus-key]')].find(el => el.dataset.focusKey === focusKey);
      if (next && next.getClientRects().length) next.focus({ preventScroll: true });
    }
  }
  // ---- the save as a file: out as a download, back in through the file picker, asked about before it overwrites
  let incoming = null;
  function unask(note = '') { incoming = null; $m('#menu-mission-ask').hidden = true; $m('#menu-mission-note').textContent = note; }
  $m('#menu-mission-export').addEventListener('click', () => {
    const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const link = document.createElement('a'), url = URL.createObjectURL(new Blob([toFile(save.data, ctx.tobacco?.state?.money)], { type: 'application/json' }));
    link.href = url; link.download = `bologna3d-salvataggio-${day}.json`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    unask(`Scaricato ${link.download}`);
  });
  const file = $m('#menu-mission-file');
  $m('#menu-mission-import').addEventListener('click', () => { unask(); file.value = ''; file.click(); });
  file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    let read; try { read = f.size > 2e6 ? fromFile(null) : fromFile(await f.text()); } catch { read = { error: 'Non riesco a leggere il file.' }; }
    if (read.error) return unask(read.error + ' I progressi di adesso restano come sono.');
    unask(); incoming = read;
    const done = Object.values(incoming.data.missions).filter(m => m.done).length;
    $m('#menu-mission-ask p').textContent = `Nel file: missioni completate ${done}${incoming.data.active ? ', una in corso' : ''}${incoming.wallet !== undefined ? `, €${incoming.wallet.toFixed(2).replace('.', ',')}` : ''}. Sostituire i progressi salvati?`;
    $m('#menu-mission-ask').hidden = false; $m('#menu-mission-no').focus();
  });
  $m('#menu-mission-no').addEventListener('click', () => unask('Niente è cambiato.'));
  $m('#menu-mission-yes').addEventListener('click', () => { if (!incoming) return; ui.close(false); reader.close(); world.empty(); if (incoming.wallet !== undefined && ctx.tobacco) ctx.tobacco.state.money = incoming.wallet; engine.restore(incoming.data); refresh(); unask('Salvataggio caricato.'); });
  function openJournal() {
    if (!journal.hidden || ui.talking || document.getElementById('menu')?.hidden === false || document.body.classList.contains('photo-mode')) return;
    ctx.phone?.close?.();
    const preferred = engine.current || engine.defs.get(engine.follow);
    if (preferred) { selectedLine = lineOf(preferred); selectedId = preferred.id; }
    $m('#journal-box').classList.remove('detail-open');
    sheet.hidden = true; sheetId = null; sheetOpener = null;
    menuDraw(); journal.hidden = false; ctx.setPhoneLook?.(true);      // frees the mouse, the city going on meanwhile
    const row = [...journal.querySelectorAll('.j-row-main')].find(b => b.closest('.j-row')?.dataset.mission === selectedId);
    (row || $m('#journal-x')).focus({ preventScroll: true });
  }
  function closeJournal() {
    if (journal.hidden) return;
    journal.hidden = true; sheet.hidden = true; sheetId = null; sheetOpener = null; $m('#journal-box').classList.remove('detail-open');
    if (journal.contains(document.activeElement)) document.activeElement.blur(); ctx.setPhoneLook?.(false);
  }
  ctx.journal = { open: openJournal, close: closeJournal, toggle: () => journal.hidden ? openJournal() : closeJournal(), get isOpen() { return !journal.hidden; }, openSheet: (id) => openSheet(id, null), closeSheet };
  $m('#journal-x').addEventListener('click', closeJournal);
  $m('#journal-detail-back').addEventListener('click', () => {
    $m('#journal-box').classList.remove('detail-open');
    const row = [...journal.querySelectorAll('.j-row-main')].find(b => b.closest('.j-row')?.dataset.mission === selectedId);
    if (row) row.focus({ preventScroll: true });
  });
  $m('#journal-info').addEventListener('click', () => { if (selectedId) openSheet(selectedId, $m('#journal-info')); });
  $m('#journal-sheet-close').addEventListener('click', closeSheet);
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
  journal.addEventListener('click', e => { if (e.target === journal) closeJournal(); });
  $m('#journal-sheet-box').addEventListener('click', e => e.stopPropagation());
  setInterval(() => {
    if (journal.hidden) return;
    for (const el of journal.querySelectorAll('[data-timer]')) { const def = engine.defs.get(el.dataset.timer); if (def) { const txt = timerText(def); if (txt && el.textContent !== txt) el.textContent = txt; } }
  }, 250);
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const open = !journal.hidden;
    if (e.code === 'KeyJ' && !e.repeat && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); ctx.journal.toggle(); return; }
    if (!open) return;
    e.stopImmediatePropagation();      // the game gets no keys meanwhile; Tab, Enter and Space still work the buttons
    if (e.code === 'Escape') { e.preventDefault(); if (!sheet.hidden) closeSheet(); else closeJournal(); return; }
    if (e.code === 'Tab') {
      const root = sheet.hidden ? $m('#journal-box') : sheetBox;
      const all = [...root.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.getClientRects().length && !el.closest('[hidden]'));
      if (!all.length) return;
      const i = all.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : (i < 0 || i === all.length - 1 ? 0 : i + 1);
      e.preventDefault(); all[n].focus({ preventScroll: true }); return;
    }
    if (!sheet.hidden) return;
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      const targets = [...journal.querySelectorAll('#journal-list .j-row-main')]; if (!targets.length) return;
      const i = targets.indexOf(document.activeElement);
      if (i < 0 && document.activeElement !== $m('#journal-x')) return;
      e.preventDefault(); const step = e.code === 'ArrowDown' ? 1 : -1;
      targets[(i + step + targets.length) % targets.length].focus({ preventScroll: true });
    }
  }, true);
  // closing the menu (Esc too) drops a question left unanswered
  { const menu = document.getElementById('menu'); if (menu) new MutationObserver(() => { if (menu.hidden) { unask(); menuDraw(); } }).observe(menu, { attributes: true, attributeFilter: ['hidden'] }); }
  menuDraw();
  $m('#menu-mission-drop').addEventListener('click', () => { engine.abandon(); world.empty(); refresh(); });
  $m('#menu-mission-quicksave').addEventListener('click', () => { unask(); autosave.run({ label: 'Salvataggio veloce', explain: false }); });
  $m('#menu-mission-reset').addEventListener('click', () => {
    if (!sure) { sure = true; $m('#menu-mission-reset').textContent = 'Sicuro? Cancella tutto'; return; }      // two presses: it cannot be undone
    wipe(); $m('#menu-mission-reset').textContent = 'Fatto';
  });

  // everything saved starts again, the money too
  function wipe() { ui.close(false); reader.close(); world.empty(); if (ctx.tobacco) ctx.tobacco.state.money = START; engine.reset(); if (MODE.panel) seedDemo(); refresh(); }

  function register(def, contacts) {
    for (const [id, c] of Object.entries(contacts || {})) { messages.addContact(id, c); if (c?.name) contactNames.set(id, c.name); }
    if (!engine.register(def)) return false;
    listen(def); dirty = true; return true;
  }
  for (const [id, c] of Object.entries(STORY.CONTACTS)) { messages.addContact(id, c); if (c?.name) contactNames.set(id, c.name); }
  for (const def of STORY.MISSIONS) register(def);
  for (const n of STORY.NOTES || []) notes.register(n);
  for (const m of STORY.MESSAGES) engine.addMessage(m);
  // until the story writes to the player: a few made-up conversations, to judge the layout of the app.
  // In debug they arrive at every start, even with the story missions there, so the Messages app is never empty.
  const demo = [
    ['coinqui', { name: 'Coinquilino con un nome molto lungo (prova)', color: '#4d6138', proposals: [
      { id: 'latte', text: 'Lo compro io il latte, poi mi rimborsi', answer: 'Va bene, te lo ridò stasera.' },
      { id: 'piatti', text: 'Stasera tocca a te lavare i piatti', answer: 'Sì, ma solo perché hai cucinato tu.' },
    ] }, { id: 'demo-coinqui', from: 'coinqui', text: 'Hai finito tu il latte?', replies: [{ text: 'Sì, scusa', answer: 'Allora lo ricompri tu.' }, { text: 'Non sono stato io', answer: 'Certo. Come sempre.' }] }],
    ['capo', { name: 'Capo (prova)', color: '#8a3b2f', proposals: [
      { id: 'libero', text: 'Domani posso prendermi il pomeriggio libero?', answer: 'Va bene, ma le consegne le fai prima.' },
      { id: 'anticipo', text: 'Mi anticipi 20 € sulla paga?', refuse: { when: () => true, text: 'No, i conti li facciamo a fine mese.' } },
    ] }, { id: 'demo-capo', from: 'capo', text: ['Messaggio di prova.', 'Questo invece è molto lungo, per vedere come va a capo una nuvoletta: domani passa presto, ci sono tre consegne da fare, una in centro, una fuori porta e una che ancora non so dove sia. Non fare tardi come al solito, che poi mi tocca spiegare a tutti perché la pizza è fredda.'], replies: [{ text: 'Va bene', answer: 'Bravo.' }, { text: 'E gli straordinari?', answer: 'Qui siamo una squadra.' }] }],
    ['anna', { name: 'Anna (prova)', color: '#2f6b8a', proposals: [
      { id: 'caffe', text: 'Ci prendiamo un caffè domani?', answer: 'Volentieri, ci vediamo alle dieci in Zamboni.' },
    ] }, { id: 'demo-anna', from: 'anna', text: ['Ciao! (prova)', 'Stasera in Scaravilli? 🍕'], replies: [{ text: 'Ci sono', answer: 'Perfetto, alle nove.' }, { text: 'Non posso, devo studiare per un esame che ho rimandato due volte', answer: 'Terza volta porta bene.' }, { text: 'Forse' }] }],
    // (a contact who has not written yet: one opens the chat and sends first, from the ideas under «Proponi»)
    ['sara', { name: 'Sara (prova)', color: '#7a4d8a', proposals: [
      { id: 'studio', text: 'Ci mettiamo a studiare insieme?', answer: 'Sì! Porto io gli appunti.' },
      { id: 'ritardo', text: 'Scusa il ritardo, arrivo tra dieci minuti', answer: 'Tranquillo, ti aspetto.' },
    ] }, null],
  ];
  const hasDemo = ref => Object.values(save.data.threads).some(l => l.some(m => m.ref === ref));
  function seedDemo() { for (const [id, c, m] of demo) { messages.addContact(id, c); if (m && !hasDemo(m.id)) messages.send(m); } }
  if (MODE.panel) seedDemo();
  else {
    if (STORY.MISSIONS.length || STORY.MESSAGES.length) for (const id of ['anna', 'capo', 'coinqui']) delete save.data.threads[id];
    else if (!save.data.threads.anna) seedDemo();
  }

  if (MODE.panel) debugPanel(ctx, { engine, save, section, refresh: () => { world.empty(); refresh(); } });
  // The author's Markdown is read again on the local server while it is being edited: the mission definitions, contacts and
  // notes already in the engine take the new words, without reloading the page or losing where one is.
  async function reloadStory() {
    const fresh = await STORY.refreshStory();
    for (const [id, c] of Object.entries(fresh.contacts)) { messages.addContact(id, c); if (c?.name) contactNames.set(id, c.name); }
    for (const def of fresh.missions) {
      if (engine.defs.has(def.id)) engine.replace(def); else register(def);
      listen(def);
    }
    for (const n of fresh.notes) {
      const old = notes.defs.get(n.id); if (old) Object.assign(old, n); else notes.register(n);
      reader.refresh(n);
    }
    ctx.pizzamafia?.reloadTexts?.();
    dirty = true; refresh();
    if (ui.talking && talking) {
      const def = engine.defs.get(talking.defId), nodes = def && engine.dialogOf(def, talking.dialog);
      if (Array.isArray(nodes)) ui.reloadNodes(nodes);
    }
    if (!journal.hidden) menuDraw();
    ctx.phone?.refresh?.();
    return true;
  }
  if (['127.0.0.1', 'localhost'].includes(location.hostname)) {
    let seen = null;
    const watch = async () => {
      try {
        const r = await fetch('/__texts', { cache: 'no-store' }); if (!r.ok) return;      // another kind of server: no live texts
        const { stamp } = await r.json();
        if (seen !== null && stamp !== seen) { try { await reloadStory(); } catch (e) { console.warn('testi non aggiornati:', e?.message || e); } }
        seen = stamp;
      } catch { return; }
      setTimeout(watch, 800);
    };
    watch();
  }
  ctx.missions = {
    engine, markers, register, notes, reader, reloadStory,
    addNote(n) { const registered = notes.register(n); if (registered) dirty = true; return registered; },
    addMessage: m => engine.addMessage(m),
    addContact: (id, c) => { messages.addContact(id, c); if (c?.name) contactNames.set(id, c.name); },
    talk: (nodes, end) => converse(nodes, null, pending => { settle(pending); end?.(pending); }),
    start: id => engine.start(id),
    accept: id => engine.accept(id),
    done: id => !!save.data.missions[id]?.done,
    owns: id => save.data.weapons.includes(id),
    choice: key => save.data.choices[key],
    get active() { return engine.current?.id || null; },
    get step() { return engine.step?.id || null; },
    // a mission has something to do with E right here: a chair one happens to look at waits (layers/sit.js)
    claimsE: () => { const a = offered() || readable(); return !!a && a.dist < 1; },
    // for the points of interest: where the missions are, the followed one first
    places() {
      const state = { goal: 'Seguita', accepted: 'Accettata', offer: 'Disponibile' };
      return markers.map(m => ({ name: m.label, x: m.x, z: m.z, sub: state[m.kind] }));
    },
    get items() { return engine.items; },
    get earned() { return save.data.money; },
    reset() { wipe(); },
  };

  let slow = 1, chosen = null, goal = '', more = '';
  const clockText = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  // BOTH HANDS BUSY: whatever a mission has one carrying, on foot. The others ask ctx.handsBusy (CONTRACT.md, "Missions").
  function hands() {
    const busy = !!engine.items && ctx.mode === 'walk' && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated);
    if (busy === !!ctx.handsBusy) return;
    ctx.handsBusy = busy; if (!busy) return;      // what was in them is put away
    ctx.carry?.release?.(); ctx.food?.away?.(); ctx.tobacco?.stopSmoking?.(); ctx.phone?.close?.();
  }
  // a mission with `radio`: the first time one gets on a vehicle during it, music comes on (N still changes or stops it)
  let tuned = null;
  function radio() {
    const def = engine.current; if (!def) { tuned = null; return; }
    if (!def.radio || tuned === def.id || !(ctx.driver && (ctx.traffic?.driving?.api === ctx.driver || ctx.driver.controlledByPlayer))) return;
    tuned = def.id; ctx.carRadio?.play?.();
  }
  return dt => {
    engine.update(dt); hands(); radio(); signs.update();
    if (dirty) { refresh(); slow = 1; }
    const s = engine.step;
    if (s) {
      if (s.type === 'goto' && target && ctx.mode === 'walk' && !ctx.falling && dist(target.x, target.z) < (s.r ?? near.goto) && (s.vehicle === 'foot' ? afoot() : s.vehicle === 'two' ? !!ctx.traffic?.driving?.v?.t.two && ctx.traffic.driving.api === ctx.driver : true)) engine.finish(s);
      else if (s.type === 'choose' && chosen !== s && afoot() && !ui.talking && !ctx.phone?.isOpen) { chosen = s; act(s); }      // comes up by itself once; E brings it back
    } else chosen = null;
    if (ui.talking && (!afoot() || talkAt && dist(talkAt[0], talkAt[1]) > 7)) ui.close(false);
    // getting to the place of an accepted mission starts it (the followed one first)
    if (!engine.current && waiting.length && ctx.mode === 'walk' && !ctx.falling && !ui.talking) for (let i = 0; i < waiting.length; i++) {
      const w = waiting[i], first = w.def.steps[0];
      if (dist(w.x, w.z) < (first.r ?? near[first.type] ?? 3) && engine.start(w.def.id)) break;
    }
    scene.update(dt);
    world.update(dt, engine.items);
    if ((slow += dt) < .25) return; slow = 0;
    if (engine.defs.size) { refresh(); if (!journal.hidden && state() !== drawn) menuDraw(); }      // hours and choices change what is on offer
    cast(); park();
    let now = engine.step, def = engine.current;
    goal = ''; more = '';
    if (def && engine.follow !== def.id) now = def = null;      // not followed: no objective on screen
    if (!def && followed) {      // followed and not under way: where to go for it
      const d = dist(followed.x, followed.z);
      def = followed.def; goal = followed.text || 'Raggiungi il posto';
      more = d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : d > 8 ? Math.round(d / 5) * 5 + ' m' : '';
      if (def.when?.hours && !engine.test(def.when)) more += (more ? ' · ' : '') + `dalle ${oclock(def.when.hours[0])}`;
    } else if (def && now) {
      goal = now.text || LABEL[now.type] || 'Raggiungi il posto';
      if (now.type === 'stops') more = engine.stops.length + ' da consegnare';
      if (target) { const d = dist(target.x, target.z); more = d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : d > 8 ? Math.round(d / 5) * 5 + ' m' : ''; if (ctx.driver && !afoot() && d < 25 && LABEL[now.type]) more = 'Scendi dal mezzo'; }
      if (now.limit) more += (more ? ' · ' : '') + (engine.left > 0 ? clockText(engine.left) : 'in ritardo');
    }
    ui.hud(def ? titleOf(def) : '', ui.talking ? '' : goal, more);
  };
}
