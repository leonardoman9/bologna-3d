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
import { prewarm } from '../lib/prewarm.js';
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
    if (!warm && markers.length) { warm = true; setTimeout(() => prewarm(ctx, world.parts()).catch(() => {}), 1500); }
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

  // ---- the journal (J), a panel of its own: what is under way, what is done, the saved progress
  const journal = document.createElement('div'); journal.id = 'journal'; journal.hidden = true;
  journal.innerHTML = `<div id="journal-box" role="dialog" aria-modal="true" aria-label="Missioni"><div id="journal-head"><h2>Missioni</h2><button id="journal-x" type="button" aria-label="Chiudi" title="Chiudi (J o Esc)">×</button></div><div id="journal-lines-box" hidden><h3>Questline</h3><nav id="journal-lines" aria-label="Questline"></nav></div><h3>In corso</h3><div class="menu-field"><span id="menu-mission-name"></span><div><button id="menu-mission-follow" type="button"></button><button id="menu-mission-drop" type="button">Abbandona</button></div></div><p id="journal-goal"></p><div id="journal-mine"></div><h3>Accettate</h3><div id="journal-waiting"></div><h3>Da accettare</h3><div id="journal-open"></div><h3>Completate</h3><ul id="journal-done"></ul><div id="journal-resources" hidden><h3>Note e risorse</h3><div id="journal-other-notes"></div></div></div>`;
  document.body.append(journal);
  { const st = document.createElement('style'); st.textContent = '#journal { position: fixed; inset: 0; z-index: 7; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; background: #2b1d1666; } #journal[hidden] { display: none; } #journal-box { width: min(520px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; background: var(--paper, #f6ecdd); color: var(--ink, #2b1d16); border-radius: 14px; box-shadow: 0 12px 48px #2b1d1690; padding: 14px 18px 16px; } #journal-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; } #journal h2 { margin: 0; font-size: 20px; } #journal-lines-box { margin: 12px 0 8px; padding-bottom: 12px; border-bottom: 1px solid var(--line, #d9c5aa); } #journal-lines-box[hidden], #journal-resources[hidden] { display: none; } #journal-lines-box h3 { margin: 0 0 6px; } #journal-lines { display: flex; flex-wrap: wrap; gap: 6px; } #journal-lines button { font-weight: 600; white-space: normal; text-align: left; border-radius: 999px; } #journal h3 { margin: 14px 0 6px; font-size: 11px; letter-spacing: .09em; text-transform: uppercase; color: var(--brick, #a8432a); } #journal .menu-field { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin: 6px 0; } #journal .menu-field div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; } #journal button { background: #ead9c1; min-height: 34px; padding: 0 12px; } #journal button:hover { background: #dfc9aa; } #journal button[hidden] { display: none; } #journal-x { width: 34px; padding: 0; border-radius: 50%; font-size: 19px; } #journal-goal { margin: 0; font-size: 14px; line-height: 1.4; } #journal-goal:empty { display: none; } #journal-waiting p, #journal-open p { margin: 0; font-size: 14px; } #journal .menu-field small { display: block; font-size: 12px; color: #7d6654; } #journal button.on { background: var(--brick, #a8432a); color: #fff8ee; } #journal-done { margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.5; } #journal .journal-notes { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 4px 0 8px; } #journal .journal-notes small { width: 100%; font-size: 12px; color: #7d6654; } #journal-mine:empty { display: none; } #journal-other-notes > div { margin: 6px 0; font-size: 14px; }'; document.head.append(st); }
  // the canvas below must not be reached
  for (const n of ['pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu']) journal.addEventListener(n, e => e.stopPropagation());
  // the saved progress stays in the Esc menu, with the other settings
  const section = document.createElement('div'); section.id = 'menu-missions';
  section.innerHTML = `<h3>Salvataggio</h3><div class="menu-field"><span>Progressi salvati</span><div><button id="menu-mission-quicksave" type="button">Salvataggio veloce</button><button id="menu-mission-reset" type="button">Azzera</button></div></div><div class="menu-field"><span>Salvataggio su file</span><div><button id="menu-mission-export" type="button">Esporta salvataggio</button> <button id="menu-mission-import" type="button">Importa salvataggio</button><input id="menu-mission-file" type="file" accept=".json,application/json" hidden></div></div><div id="menu-mission-ask" hidden><p></p><div class="menu-field"><span></span><div><button id="menu-mission-yes" type="button">Sì, sostituisci</button> <button id="menu-mission-no" type="button">Annulla</button></div></div></div><p id="menu-mission-note" role="status"></p>`;
  document.querySelector('#menu-places')?.previousElementSibling?.before(section);
  { const st = document.createElement('style'); st.textContent = '#menu-missions button { background: #ead9c1; min-height: 34px; padding: 0 12px; } #menu-missions button:hover { background: #dfc9aa; } #menu-missions .menu-field div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; } #menu-mission-ask[hidden], #menu-mission-note:empty { display: none; } #menu-mission-ask p, #menu-mission-note { margin: 6px 0; font-size: 13px; line-height: 1.4; color: #7d3a25; }'; document.head.append(st); }
  const $m = s => journal.querySelector(s) || section.querySelector(s);
  let sure = false;
  // «Segui» and its opposite: the followed mission is the one with the marker and the way on the maps
  function followButton(b, id) {
    const on = engine.follow === id;
    b.textContent = on ? 'Non seguire' : 'Segui'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    b.onclick = () => { engine.setFollow(on ? null : id); refresh(); };
  }
  const oclock = h => `${String(h).padStart(2, '0')}:00`;
  const closed = d => d.when?.hours && !engine.test(d.when) ? `Dalle ${oclock(d.when.hours[0])} alle ${oclock(d.when.hours[1])}` : '';
  function rows(box, list, note) {
    box.replaceChildren(...(list.length ? list.map(d => {
      const row = document.createElement('div'), name = document.createElement('span'), b = document.createElement('button');
      row.className = 'menu-field'; row.dataset.mission = d.id; name.textContent = titleOf(d); b.type = 'button'; followButton(b, d.id);
      const why = note(d); if (why) name.append(Object.assign(document.createElement('small'), { textContent: why }));
      row.append(name, b); const found = noteList(d.id); if (!found) return row;
      const both = document.createElement('div'); both.append(row, found); return both;
    }) : [Object.assign(document.createElement('p'), { textContent: 'Nessuna' })]));
  }
  // The line is metadata on the definition, independent of the saved mission id.
  const lineOf = def => typeof def?.questline === 'string' ? def.questline : '';
  function lineName(id) {
    if (!id) return 'Altre missioni';
    if (Object.hasOwn(STORY.QUESTLINES || {}, id)) return STORY.QUESTLINES[id];
    return id[0].toUpperCase() + id.slice(1).replace(/-/g, ' ');
  }
  const lines = $m('#journal-lines'), linesBox = $m('#journal-lines-box');
  let selectedLine = null, listedLines = '';
  function groups() {
    const out = new Map();
    for (const d of engine.defs.values()) {
      // As before, only known missions are shown, even if a note belonging to
      // an as-yet unavailable mission has already been found.
      if (d !== engine.current && !engine.accepted(d.id) && !(d.start?.at && engine.unlocked(d)) &&
          !save.data.missions[d.id]?.done && !notes.of(d.id).found.length) continue;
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
        b.type = 'button'; b.dataset.questline = id; b.textContent = lineName(id); b.title = `Questline: ${lineName(id)}`;
        b.onclick = () => { selectedLine = id; menuDraw(); };
        return b;
      }));
    }
    linesBox.hidden = !ids.length;
    for (const b of lines.children) {
      const on = b.dataset.questline === selectedLine;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
  }
  // (the journal is redrawn only when something in it has changed, so that a button does not move from under the pointer)
  const state = () => [engine.current?.id, engine.step?.id, engine.stops.length, engine.follow, save.data.notes?.length, ...[...engine.defs.values()].map(d => `${d.id}:${+engine.accepted(d.id)}${+engine.unlocked(d)}${+engine.test(d.when)}${+!!save.data.missions[d.id]?.done}`)].join();
  let drawn = '';
  function menuDraw() {
    drawn = state();
    const grouped = groups(), preferred = engine.current || engine.defs.get(engine.follow);
    if (!grouped.has(selectedLine)) selectedLine = preferred && grouped.has(lineOf(preferred)) ? lineOf(preferred) : grouped.keys().next().value ?? null;
    drawLines(grouped);
    const all = grouped.get(selectedLine) || [];
    const def = all.includes(engine.current) ? engine.current : null;
    const accepted = all.filter(d => engine.accepted(d.id));
    const offered = all.filter(d => d.start?.at && engine.unlocked(d));
    const done = all.filter(d => save.data.missions[d.id]?.done);
    const elsewhere = new Set([def, ...accepted, ...offered, ...done]);
    $m('#menu-mission-name').textContent = def ? titleOf(def) : 'Nessuna missione in corso';
    $m('#journal-goal').textContent = def && engine.step ? [engine.step.text || LABEL[engine.step.type] || '', ...engine.stops.map(p => p.text)].filter(Boolean).join(' · ') : '';
    const mine = def && noteList(def.id); $m('#journal-mine').replaceChildren(...(mine ? [mine] : []));
    $m('#journal-done').replaceChildren(...(done.length ? done : [null]).map(d => {
      const li = Object.assign(document.createElement('li'), { textContent: d ? titleOf(d) : 'Ancora nessuna' });
      // A repeatable mission keeps its notes in the waiting or available row when it has one.
      const found = d && d !== def && !accepted.includes(d) && !offered.includes(d) && noteList(d.id);
      if (found) li.append(found); return li;
    }));
    $m('#menu-mission-drop').hidden = !def;
    $m('#menu-mission-follow').hidden = !def; if (def) followButton($m('#menu-mission-follow'), def.id);
    rows($m('#journal-waiting'), accepted, d => closed(d) || d.steps[0].text || '');
    rows($m('#journal-open'), offered, closed);
    // Keep resources readable even if their mission cannot appear in one of
    // the lists yet (e.g. a paper found before the mission is unlocked).
    const otherNotes = [];
    for (const d of all) if (!elsewhere.has(d)) {
      const found = noteList(d.id); if (!found) continue;
      const row = document.createElement('div'), title = document.createElement('strong');
      title.textContent = titleOf(d); row.append(title, found); otherNotes.push(row);
    }
    $m('#journal-other-notes').replaceChildren(...otherNotes);
    $m('#journal-resources').hidden = !otherNotes.length;
    sure = false; $m('#menu-mission-reset').textContent = 'Azzera';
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
    if (preferred) selectedLine = lineOf(preferred);
    menuDraw(); journal.hidden = false; ctx.setPhoneLook?.(true);      // frees the mouse, the city going on meanwhile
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
  $m('#menu-mission-drop').addEventListener('click', () => { engine.abandon(); world.empty(); refresh(); });
  $m('#menu-mission-quicksave').addEventListener('click', () => { unask(); autosave.run({ label: 'Salvataggio veloce', explain: false }); });
  $m('#menu-mission-reset').addEventListener('click', () => {
    if (!sure) { sure = true; $m('#menu-mission-reset').textContent = 'Sicuro? Cancella tutto'; return; }      // two presses: it cannot be undone
    wipe(); $m('#menu-mission-reset').textContent = 'Fatto';
  });

  // everything saved starts again, the money too
  function wipe() { ui.close(false); reader.close(); world.empty(); if (ctx.tobacco) ctx.tobacco.state.money = START; engine.reset(); if (MODE.panel) seedDemo(); refresh(); }

  function register(def, contacts) {
    for (const [id, c] of Object.entries(contacts || {})) messages.addContact(id, c);
    if (!engine.register(def)) return false;
    listen(def); dirty = true; return true;
  }
  for (const [id, c] of Object.entries(STORY.CONTACTS)) messages.addContact(id, c);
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
    for (const [id, c] of Object.entries(fresh.contacts)) messages.addContact(id, c);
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
    addContact: (id, c) => messages.addContact(id, c),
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
