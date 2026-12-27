// The saved progress of the missions: one versioned entry of localStorage, apart from every other setting of the game.
// Whatever is found there is checked field by field: a broken or foreign value must never stop the city from loading.
import { saveKey } from './game-mode.js';
export const KEY = saveKey('bologna-missioni'), BACKUP = saveKey('bologna-missioni-bak'), VERSION = 1;
export const fresh = () => ({ v: VERSION, money: 0, missions: {}, active: null, follow: null, choices: {}, weapons: [], notes: [], threads: {}, sent: {}, pending: [] });
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const obj = o => isObj(o) ? o : {};
const strings = a => Array.isArray(a) ? a.filter(s => typeof s === 'string') : [];
const STATES = ['active', 'accepted', 'done', 'failed', 'idle'];
// MIGRATE[n] turns a save of version n into one of version n + 1
const MIGRATE = {};

export function clean(raw) {
  let s = raw;
  while (isObj(s) && s.v < VERSION && MIGRATE[s.v]) s = MIGRATE[s.v](s);
  if (!isObj(s) || s.v !== VERSION) return null;
  const out = fresh();
  if (Number.isFinite(s.money)) out.money = Math.max(0, s.money);
  for (const [id, m] of Object.entries(obj(s.missions))) {
    if (!isObj(m) || !STATES.includes(m.state)) continue;
    out.missions[id] = { state: m.state, step: typeof m.step === 'string' ? m.step : null, runs: Number.isFinite(m.runs) ? m.runs : 0, done: !!m.done, offered: !!m.offered,
      delta: Number.isFinite(m.delta) ? m.delta : 0, vars: obj(m.vars), items: isObj(m.items) && typeof m.items.kind === 'string' && m.items.n > 0 ? { kind: m.items.kind, n: m.items.n } : null,
      before: isObj(m.before) ? { choices: obj(m.before.choices), weapons: strings(m.before.weapons) } : null };
    // an objective with several stops: which are done, and the time still left
    if (Array.isArray(m.got)) out.missions[id].got = strings(m.got);
    if (Number.isFinite(m.left)) out.missions[id].left = Math.max(0, m.left);
  }
  if (typeof s.active === 'string' && out.missions[s.active]?.state === 'active') out.active = s.active;
  // the mission one follows; a save from before there was such a thing follows the one under way
  out.follow = typeof s.follow === 'string' ? s.follow : s.follow === null ? null : out.active;
  out.choices = { ...obj(s.choices) }; out.weapons = strings(s.weapons); out.notes = [...new Set(strings(s.notes))]; out.sent = { ...obj(s.sent) };
  for (const [who, list] of Object.entries(obj(s.threads))) {
    if (!Array.isArray(list)) continue;
    const msgs = list.filter(m => isObj(m) && typeof m.text === 'string' && typeof m.ref === 'string').map(m => ({ ref: m.ref, text: m.text, at: typeof m.at === 'string' ? m.at : '', me: !!m.me, read: !!m.read,
      ...(Number.isInteger(m.replied) ? { replied: m.replied } : {}), ...(m.closed ? { closed: true } : {}) }));
    if (msgs.length) out.threads[who] = msgs;
  }
  // an answer on its way from a contact (seconds left, then the message)
  for (const p of Array.isArray(s.pending) ? s.pending : []) {
    if (!isObj(p) || !Number.isFinite(p.left) || typeof p.from !== 'string' || typeof p.id !== 'string') continue;
    const text = typeof p.text === 'string' ? p.text : Array.isArray(p.text) && p.text.every(t => typeof t === 'string') ? p.text : null;
    if (text) out.pending.push({ id: p.id, from: p.from, text, left: Math.max(0, p.left) });
  }
  return out;
}

// The progress as a file one can keep, and read back (also on another computer or phone). Nothing leaves the machine.
const GAME = 'bologna-3d', MAX_FILE = 2e6;
export const toFile = (data, wallet) => JSON.stringify({ game: GAME, ...data, ...(Number.isFinite(wallet) ? { wallet } : {}) }, null, 1);
// { data, wallet? } from a file of ours (the money is the wallet's, lib/wallet.js), or { error } in the player's words
export function fromFile(text) {
  if (typeof text !== 'string' || text.length > MAX_FILE) return { error: 'Il file è troppo grande: non è un salvataggio del gioco.' };
  let raw = null; try { raw = JSON.parse(text); } catch { return { error: 'Il file è rovinato o non è un salvataggio.' }; }
  if (!isObj(raw) || raw.game !== GAME) return { error: 'Questo file non è un salvataggio di Bologna in 3D.' };
  if (raw.v > VERSION) return { error: 'Il salvataggio viene da una versione più nuova del gioco: ricarica la pagina e riprova.' };
  const data = clean(raw);
  return data ? { data, ...(Number.isFinite(raw.wallet) && raw.wallet >= 0 ? { wallet: raw.wallet } : {}) } : { error: 'Il salvataggio non si può leggere.' };
}

export function createSave(storage = (() => { try { return globalThis.localStorage; } catch { return null; } })()) {
  let data = null;
  function load() {
    let text = null; try { text = storage?.getItem(KEY); } catch {}
    if (!text) return fresh();
    try { const s = clean(JSON.parse(text)); if (s) return s; } catch {}
    try { storage.setItem(BACKUP, text); } catch {}      // unreadable: kept aside, and one starts again
    return fresh();
  }
  data = load();
  return {
    get data() { return data; },
    write() { try { storage?.setItem(KEY, JSON.stringify(data)); } catch {} },
    reset() { data = fresh(); try { storage?.removeItem(KEY); storage?.removeItem(BACKUP); } catch {} },
    replace(next) { data = next; this.write(); },
  };
}
