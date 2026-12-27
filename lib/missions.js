// The mission engine: what is on offer, the objective one is at, what each thing done brings. No DOM and no three.js:
// layers/missions.js shows it and feeds it the world. A mission is data (CONTRACT.md, "Missions").
import { createMessages } from './messages.js';

export const STEP_TYPES = ['goto', 'pickup', 'deliver', 'talk', 'choose', 'message', 'custom', 'stops'];
export const night = h => h >= 20 || h < 6;
const euro = n => n.toFixed(2).replace('.', ',') + ' €';
// a mission's title is the title of an Italian film: the year goes with it, so one knows it's a film
export const titleOf = def => def?.title ? def.filmYear ? `${def.title} (${def.filmYear})` : def.title : '';

export function problems(def) {
  const out = [];
  if (!def?.id || typeof def.id !== 'string') return ['manca l’id'];
  if (!def.title) out.push('manca il titolo');
  if (!Array.isArray(def.steps) || !def.steps.length) return [...out, 'nessun obiettivo'];
  const ids = new Set();
  for (const s of def.steps) {
    if (!s.id || ids.has(s.id)) out.push(`id di obiettivo mancante o ripetuto: ${s.id}`); ids.add(s.id);
    if (!STEP_TYPES.includes(s.type)) out.push(`${s.id}: tipo sconosciuto ${s.type}`);
    if (['goto', 'pickup', 'deliver', 'talk'].includes(s.type) && !s.at) out.push(`${s.id}: manca il luogo (at)`);
    if (s.type === 'choose' && !s.dialog) out.push(`${s.id}: manca il dialogo`);
    if (s.type === 'message' && !s.message) out.push(`${s.id}: manca il messaggio`);
    if (typeof s.dialog === 'string' && !def.dialogues?.[s.dialog]) out.push(`${s.id}: dialogo sconosciuto ${s.dialog}`);
    if (s.type === 'stops') {
      const stops = Array.isArray(s.stops) ? s.stops : [], names = new Set(stops.map(p => p.id));
      if (!stops.length || names.size !== stops.length || stops.some(p => !p.id || !p.at)) out.push(`${s.id}: servono tappe (stops) con un id diverso e un luogo`);
      for (const p of stops) if (typeof p.dialog === 'string' && !def.dialogues?.[p.dialog]) out.push(`${s.id}: dialogo sconosciuto ${p.dialog}`);
    }
  }
  if (def.repeat && def.start?.auto) out.push('una missione ripetibile non può partire da sola (auto)');
  for (const s of def.steps) if (typeof s.next === 'string' && s.next !== 'end' && !ids.has(s.next)) out.push(`${s.id}: next sconosciuto ${s.next}`);
  return out;
}

// host: { time(), money(amount) -> what really changed, notify(card), setTime(h), emit(name, data), changed() }
export function createEngine({ save, host, ctx = null }) {
  const defs = new Map(), extras = [];      // extras: messages sent between missions, when their time comes
  const data = () => save.data, clock = () => { const t = Math.round((host.time() % 24) * 60) % 1440; return `${String(t / 60 | 0).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  const messages = createMessages({ save, clock, apply: onMessage, received: (c, text) => host.message?.(c, text), changed: () => host.changed?.() });
  let jump = null, stepState = null, left = 0, wait = 0;
  let open = [];      // the stops still to be made of the objective under way (none: an empty list)
  const later = new Map();      // messages that come back: seconds still to go
  const record = id => data().missions[id] ||= { state: 'idle', step: null, runs: 0, done: false, offered: false, delta: 0, vars: {}, items: null, before: null };
  // a mission left under way whose definition is gone stays in the save, but keeps nobody waiting
  const current = () => data().active ? defs.get(data().active) || null : null;
  const step = () => current() ? stepState : null;      // (asked every frame: nothing is searched or made)
  const dialogOf = (def, d) => typeof d === 'string' ? def?.dialogues?.[d] : d;

  // ---- conditions
  function test(c, more) {
    if (c == null) return true;
    if (typeof c === 'function') { try { return !!c(api); } catch (e) { console.warn('mission condition', e); return false; } }
    if (c.all) return c.all.every(x => test(x, more));
    if (c.any) return c.any.some(x => test(x, more));
    if (c.not !== undefined) return !test(c.not, more);
    if (c.choice !== undefined) { const v = more && c.choice in more ? more[c.choice] : data().choices[c.choice]; return c.is === undefined ? !!v : v === c.is; }
    if (c.done !== undefined) return !!data().missions[c.done]?.done;
    if (c.night !== undefined) return night(host.time() % 24) === c.night;
    if (c.hours) { const h = host.time() % 24, [a, b] = c.hours; return a <= b ? h >= a && h < b : h >= a || h < b; }
    if (c.has !== undefined) return data().weapons.includes(c.has);
    return false;
  }

  // ---- effects. A jump (goto, complete, fail) is kept aside and carried out by whoever called
  function money(amount, id) {
    const got = host.money(amount); data().money = Math.max(0, Math.round((data().money + amount) * 100) / 100);
    if (id) record(id).delta = Math.round((record(id).delta + amount) * 100) / 100;
    host.notify?.({ app: amount < 0 ? 'Trattenuta' : 'Paga', icon: '€', color: amount < 0 ? '#8f3722' : '#2f7a3a', title: (amount < 0 ? '−' : '+') + euro(Math.abs(amount)), text: titleOf(current()) });
    return got;
  }
  function apply(list, owner = data().active) {
    for (const e of [].concat(list || [])) {
      if (typeof e === 'function') { e(api); continue; }
      if (e.if !== undefined && !test(e.if)) continue;
      if (e.pay) money(e.pay, owner);
      if (e.dock) money(-e.dock, owner);
      if (e.set) Object.assign(data().choices, e.set);
      if (e.weapon && !data().weapons.includes(e.weapon)) data().weapons.push(e.weapon);
      if (e.give && data().active) record(data().active).items = { kind: e.give.kind || 'pizza', n: e.give.n || 1 };
      if (e.take && data().active) { const r = record(data().active); if (r.items) { r.items.n -= e.take === true ? r.items.n : e.take; if (r.items.n <= 0) r.items = null; } }
      if (e.message) messages.send(e.message);
      if (e.notify) host.notify?.(e.notify);
      if (e.time !== undefined) host.setTime?.(e.time);
      if (e.emit) host.emit?.(e.emit, { mission: owner });
      if (e.start) accept(e.start);      // (it is the player who goes and starts it)
      if (e.goto) jump = { goto: e.goto };
      if (e.complete) jump = { complete: true };
      if (e.fail) jump = { fail: e.fail === true ? '' : e.fail };
    }
  }
  function follow() {      // carries out a pending jump; true if there was one
    const j = jump; jump = null; if (!j || !current()) return false;
    if (j.fail !== undefined) fail(j.fail); else if (j.complete) complete(); else enter(current().steps.findIndex(s => s.id === j.goto));
    return true;
  }

  // ---- the life of a mission
  // unlocked: it can be had, now or later (the journal lists it); available: it can be accepted now
  const unlocked = def => {
    const r = data().missions[def.id];
    if (r?.state === 'active' || r?.state === 'accepted' || r?.done && !def.repeat) return false;
    return (def.requires || []).every(id => data().missions[id]?.done);
  };
  const available = def => unlocked(def) && test(def.when);
  const accepted = id => data().missions[id]?.state === 'accepted';
  // Accepting is not starting: an accepted mission waits, any number of them, until the player gets to the place of its
  // first objective (layers/missions.js calls start). One with no place to go to starts as soon as nothing else runs.
  function accept(id) {
    const def = defs.get(id); if (!def || !available(def)) return false;
    Object.assign(record(id), { state: 'accepted', offered: true });
    if (!defs.has(data().follow)) data().follow = id;      // followed, unless something else already is
    if (def.start?.message) messages.close(typeof def.start.message === 'string' ? def.start.message : def.start.message.id);
    if (!def.steps[0].at && !current()) start(id);
    else host.notify?.({ app: 'Missione', icon: '★', color: '#a8432a', title: titleOf(def), text: 'Accettata' });
    save.write(); host.changed?.();
    return true;
  }
  // the one whose marker and way are shown: one at most, or none
  function setFollow(id) { data().follow = id && defs.has(id) ? id : null; save.write(); host.changed?.(); }
  function start(id) {
    const def = defs.get(id); if (!def || current() || !(accepted(id) ? test(def.when) : available(def))) return false;
    if (data().active) record(data().active).state = 'idle';
    const r = record(id);
    Object.assign(r, { state: 'active', step: null, delta: 0, vars: {}, items: null, before: { choices: { ...data().choices }, weapons: [...data().weapons] } });
    data().active = id; data().follow = id;
    if (def.start?.message) messages.close(typeof def.start.message === 'string' ? def.start.message : def.start.message.id);
    host.notify?.({ app: 'Missione', icon: '★', color: '#a8432a', title: titleOf(def), text: 'Cominciata' });
    host.emit?.('mission', { type: 'start', id });
    apply(def.onStart);
    if (!follow()) enter(0);
    return true;
  }
  function enter(k) {
    leaveStep();
    const def = current(); if (!def) return;
    const r = record(def.id);
    while (k >= 0 && k < def.steps.length && !test(def.steps[k].if)) k++;
    if (k < 0 || k >= def.steps.length) return complete();
    const s = def.steps[k]; r.step = s.id; delete r.got; delete r.left;
    host.emit?.('mission', { type: 'step', id: def.id, step: s.id });
    apply(s.enter);
    if (follow()) return;
    begin(s);
    save.write(); host.changed?.();
  }
  function begin(s) {
    stepState = s; left = s.limit || 0; stopsOf(s);
    if (s.type === 'message') messages.send(s.message);
    if (s.type === 'custom') guard(() => s.begin?.(api));
  }
  function stopsOf(s) { const got = s.type === 'stops' && record(data().active).got; open = s.type === 'stops' ? s.stops.filter(p => !got || !got.includes(p.id)) : []; }
  // one stop of several, in whatever order: it takes its share of what is carried (take, 1) and the last one closes the objective
  function finishStop(from, id) {
    const def = current(), s = step(), stop = s && s === from && open.find(p => p.id === id); if (!def || !stop) return false;
    const r = record(def.id); (r.got ||= []).push(id); stopsOf(s);
    if (stop.take !== 0) apply({ take: stop.take || 1 });
    apply(stop.do);
    host.objective?.(def);      // (each stop of several is an objective of its own)
    if (follow()) return true;
    if (!open.length) return finishStep(s);
    if (s.limit) r.left = Math.max(0, left);
    save.write(); host.changed?.();
    return true;
  }
  function leaveStep() { open = []; const s = stepState; stepState = null; if (s?.type === 'custom') { try { s.end?.(api); } catch (e) { console.warn('mission step', s.id, e); } } }
  function finishStep(from) {
    const def = current(), s = step(); if (!def || !s || from && s !== from) return false;
    if (s.type === 'pickup' && s.items) apply({ give: s.items });
    if (s.type === 'deliver') apply({ take: s.items?.n || true });
    apply(s.do);
    if (follow()) return true;
    const next = typeof s.next === 'function' ? s.next(api) : s.next, k = next === 'end' ? def.steps.length : next ? def.steps.findIndex(x => x.id === next) : def.steps.indexOf(s) + 1;
    if (s.type !== 'stops' && k < def.steps.length) host.objective?.(def);      // (the last one is the mission's own sound)
    enter(k);
    return true;
  }
  function close(def) { for (const s of def.steps) if (s.message) messages.close(typeof s.message === 'string' ? s.message : s.message.id); }
  function complete() {
    const def = current(); if (!def) return;
    leaveStep();
    const r = record(def.id);
    apply(def.onComplete); jump = null;
    // (a repeatable one is not written about again by itself: that is what `every` and proposals are for)
    Object.assign(r, { state: 'done', done: true, step: null, items: null, before: null, offered: !!def.repeat && r.offered, runs: r.runs + 1 });
    data().active = null; if (data().follow === def.id) data().follow = null; close(def);
    host.notify?.({ app: 'Missione', icon: '✓', color: '#2f7a3a', title: titleOf(def), text: 'Completata' });
    host.completed?.(def, r.delta);      // (what this run really paid: nothing, if a condition withheld it)
    host.emit?.('mission', { type: 'done', id: def.id });
    save.write(); host.changed?.();
  }
  // whatever the run had brought (pay, choices, weapons) is taken back: it can be tried again from the start
  function fail(reason) {
    const def = current(); if (!def) return;
    leaveStep();
    const r = record(def.id);
    apply(def.onFail); jump = null;
    if (r.delta) { host.money(-r.delta); data().money = Math.max(0, Math.round((data().money - r.delta) * 100) / 100); }
    if (r.before) { data().choices = r.before.choices; data().weapons = r.before.weapons; }
    Object.assign(r, { state: 'failed', step: null, items: null, before: null, delta: 0, offered: false, vars: {} });
    data().active = null; if (data().follow === def.id) data().follow = null; close(def); wait = -4;      // a moment before it is offered again
    host.notify?.({ app: 'Missione fallita', icon: '✕', color: '#8f3722', title: titleOf(def), text: reason || 'Si può riprovare' });
    host.emit?.('mission', { type: 'fail', id: def.id });
    save.write(); host.changed?.();
  }

  function onMessage(kind, ref, reply) {
    const s = step(), mine = s?.type === 'message' && (typeof s.message === 'string' ? s.message : s.message.id) === ref;
    if (kind === 'reply') {
      if (reply.set) Object.assign(data().choices, reply.set);
      apply(reply.effects, mine ? data().active : null);
      if (!follow() && mine) finishStep(s);
      save.write(); host.changed?.();
    } else if (mine && !(typeof s.message === 'string' ? messages.def(s.message) : s.message)?.replies) finishStep(s);      // nothing to answer: reading it is enough
  }

  // a mission's own code that throws ends that mission, not the engine
  const broken = e => { console.warn('mission', data().active, e); fail('Qualcosa è andato storto'); };
  function guard(f) { try { return f(); } catch (e) { broken(e); } }

  const api = {
    ctx, messages,
    get id() { return data().active; },
    get vars() { return data().active ? record(data().active).vars : {}; },
    get items() { return data().active ? record(data().active).items : null; },
    get choices() { return data().choices; },
    test, apply: list => { apply(list); follow(); save.write(); host.changed?.(); },
    done: () => finishStep(), fail: reason => fail(reason),
    save: () => save.write(),
  };

  // ---- what one can propose to a contact (contacts[id].proposals): nothing while a mission is under way
  //   { id, text, when?, start?: missionId, refuse?: { when, text }, answer?, set?, effects? }
  function proposals(who) {
    if (current()) return [];
    return (messages.contact(who).proposals || []).filter(p => test(p.when) && (!p.start || defs.has(p.start) && available(defs.get(p.start))));
  }
  function propose(who, id) {
    const p = proposals(who).find(p => p.id === id); if (!p) return false;
    const ref = `proposal:${who}:${p.id}`;
    messages.say(who, ref, p.text);
    if (p.refuse && test(p.refuse.when)) { messages.sayLater(who, { id: ref + ':no', text: p.refuse.text }); return true; }
    if (p.answer) messages.sayLater(who, { id: ref + ':yes', text: p.answer });
    if (p.set) Object.assign(data().choices, p.set);
    apply(p.effects, null);
    if (p.start) accept(p.start); else follow();
    save.write(); host.changed?.();
    return true;
  }
  messages.proposals = proposals; messages.propose = propose;
  const known = messages.book; messages.book = () => known(test);

  // Once per frame (not while paused). dt in seconds; allocates nothing while an objective is simply under way
  function update(dt) {
    messages.update(dt);
    const s = stepState;
    if (s) {
      // a soft limit does not fail: when it runs out the run is only remembered as late (api.vars.late)
      // the clock waits while the game says so (someone is talking); what is left is written down every few seconds
      if (s.limit && left > 0 && !host.held?.()) {
        const was = Math.ceil(left / 5);
        if ((left -= dt) <= 0) {
          if (!s.soft) return fail('Tempo scaduto');
          const r = record(data().active); r.left = 0; r.vars.late = (r.vars.late || 0) + 1; save.write(); host.changed?.();
        } else if (Math.ceil(left / 5) !== was) { record(data().active).left = left; save.write(); }
      }
      if (s.type === 'custom' && s.tick) {
        let r; try { r = s.tick(api, dt); } catch (e) { broken(e); }
        if (r === 'done') finishStep(s); else if (r === 'fail') fail(api.vars.reason); else if (jump) follow();
      }
    }
    if ((wait += dt) < .5) return;
    const passed = wait; wait = 0;
    for (const m of extras) {
      if (!test(m.when)) continue;
      if (!m.every) { if (!data().sent[m.id]) { data().sent[m.id] = 1; messages.send(m); } continue; }
      // an invitation that comes back: every so many seconds of play, never on top of a mission or of one still unanswered
      if (current() || messages.waiting(m.id)) continue;
      const t = (later.get(m.id) ?? m.every) - passed;
      if (t > 0) later.set(m.id, t); else { later.set(m.id, m.every); messages.send(m); }
    }
    // nowhere to go to: its turn has come
    for (const def of defs.values()) if (!current() && accepted(def.id) && !def.steps[0].at) start(def.id);
    if (current()) return;
    for (const def of defs.values()) {
      if (!def.start?.message && !def.start?.auto) continue;
      if (!available(def)) continue;
      if (def.start.auto) return void accept(def.id);
      const r = record(def.id); if (!r.offered) { r.offered = true; messages.send(def.start.message); save.write(); }
    }
  }

  // left half way in an earlier session: taken up again at the same objective
  function resume(def) {
    const r = data().missions[def.id], s = def.steps.find(x => x.id === r.step);
    if (s) { stepState = s; left = s.limit ? r.left ?? s.limit : 0; stopsOf(s); if (s.type === 'custom') guard(() => s.begin?.(api)); } else enter(0);
  }

  function defineMessages(def) {
    const collect = (m, auto) => { if (m && typeof m === 'object') { m.id ||= auto; messages.define(m); } };
    collect(def.start?.message, def.id + ':start');
    for (const s of def.steps) {
      collect(s.message, `${def.id}:${s.id}`);
      for (const [k, list] of [['enter', s.enter], ['do', s.do]]) [].concat(list || []).forEach((e, i) => collect(e.message, `${def.id}:${s.id}:${k}${i}`));
      for (const n of [s, ...s.stops || []].flatMap(p => [].concat(dialogOf(def, p.dialog) || []))) for (const o of [n, ...n.choices || []]) (o.effects || []).forEach((e, i) => collect(e.message, `${def.id}:${s.id}:${n.id || ''}:${i}`));
    }
    for (const k of ['onStart', 'onComplete', 'onFail']) [].concat(def[k] || []).forEach((e, i) => collect(e.message, `${def.id}:${k}${i}`));
  }
  function register(def) {
    const bad = problems(def); if (bad.length) { console.warn(`mission ${def?.id}: ${bad.join('; ')}`); return false; }
    defs.set(def.id, def); defineMessages(def);
    if (data().active === def.id && !stepState) resume(def);
    host.changed?.();
    return true;
  }
  // The same mission with its words read again (the local server calls this while the author edits the Markdown): keeps the
  // object identity so markers and menus still point to it, and keeps the objective under way.
  function replace(def) {
    const bad = problems(def); if (bad.length) { console.warn(`mission ${def?.id}: ${bad.join('; ')}`); return false; }
    const old = defs.get(def.id); if (!old) return register(def);
    const active = data().active === def.id && stepState, sid = active ? stepState.id : null;
    for (const k of Object.keys(old)) delete old[k];
    Object.assign(old, def); defineMessages(old);
    if (active) { const ns = old.steps.find(s => s.id === sid); if (ns) { stepState = ns; stopsOf(ns); } }
    host.changed?.();
    return true;
  }

  return {
    api, messages, register, replace, start, accept, accepted, setFollow, fail, test, update, available, unlocked, dialogOf,
    get follow() { return data().follow; },
    finish: finishStep, finishStop,
    get stops() { return open; },
    addMessage(m) { if (!m?.id) return console.warn('a message between missions needs an id'); messages.define(m); extras.push(m); },
    abandon() { if (current()) fail('Hai lasciato perdere'); },
    reset() { leaveStep(); save.reset(); jump = null; wait = 0; later.clear(); host.changed?.(); },
    // a save read from a file takes the place of the one under way
    restore(next) { leaveStep(); save.replace(next); jump = null; wait = 0; later.clear(); const def = current(); if (def) resume(def); host.changed?.(); },
    get defs() { return defs; }, get current() { return current(); }, get step() { return step(); }, get left() { return left; },
    get items() { return api.items; },
  };
}
