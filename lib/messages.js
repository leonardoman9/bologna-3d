// The text messages: one conversation per contact, kept with the saved progress. People write, they never call.
// A message that offers replies keeps only its `ref`: the replies are looked up in the definition registered under it, so
// that the save holds words and nothing that runs.
const KEEP = 200;      // per conversation
export function createMessages({ save, clock, apply, received, changed }) {
  const defs = new Map(), contacts = new Map();
  const threads = () => save.data.threads;
  const contact = id => contacts.get(id) || { id, name: id.charAt(0).toUpperCase() + id.slice(1), color: '#6b5748' };
  const repliesOf = m => !m.me && !m.closed && m.replied === undefined ? defs.get(m.ref)?.replies || null : null;
  function define(def) { if (def?.id) defs.set(def.id, def); return def?.id; }
  // def: { id, from, text: string | [strings], replies?: [{ text, set?, effects?, answer? }] }, or the id of one already defined
  function send(def) {
    if (typeof def === 'string') def = defs.get(def);
    if (!def?.from || !def.text) return false;
    if (!def.id) def.id = `msg:${def.from}:${[].concat(def.text).join(' ').slice(0, 60)}`;
    define(def);
    const list = threads()[def.from] || [], texts = [].concat(def.text);
    delete threads()[def.from]; threads()[def.from] = list;      // the latest to write comes last
    for (const m of list) if (m.ref === def.id && m.replied === undefined) m.closed = true;      // asked again: only the newest waits for an answer
    texts.forEach((text, k) => list.push({ ref: k === texts.length - 1 ? def.id : def.id + '#' + k, text, at: clock(), me: false, read: false }));
    if (list.length > KEEP) list.splice(0, list.length - KEEP);
    save.write(); received?.(contact(def.from), texts.at(-1)); changed?.();
    return true;
  }
  function read(who) {
    const list = threads()[who]; if (!list) return;
    const news = list.filter(m => !m.read); if (!news.length) return;
    for (const m of news) m.read = true;
    save.write(); changed?.();
    for (const m of news) apply?.('read', m.ref);
  }
  // a reply to one's own words does not come at once: the contact writes it after a few seconds
  const pending = () => save.data.pending ||= [];
  function answerLater(who, id, text) {
    if (!text) return;
    pending().push({ id, from: who, text: typeof text === 'string' ? text : [].concat(text), left: 3 + Math.random() * 2 });
    save.write(); changed?.();
  }
  function update(dt) {
    const list = pending(); if (!list.length || !(dt > 0)) return;
    for (let i = 0; i < list.length;) {
      const p = list[i]; if ((p.left -= dt) > 0) { i++; continue; }
      list.splice(i, 1); send(p);      // (it writes the save and tells the phone)
    }
  }
  function reply(who, index, n) {
    const m = threads()[who]?.[index], r = m && repliesOf(m)?.[n]; if (!r) return false;
    if (apply?.('allow', m.ref, r) === false) return false;
    m.replied = n; m.read = true;
    threads()[who].push({ ref: m.ref, text: r.text, at: clock(), me: true, read: true });
    save.write(); changed?.();
    apply?.('reply', m.ref, r);
    if (r.answer) answerLater(who, m.ref + ':' + n, r.answer);
    return true;
  }
  // one's own words, with no message of theirs to answer: a proposal (lib/missions.js)
  function say(who, ref, text) {
    const list = threads()[who] || []; delete threads()[who]; threads()[who] = list;
    list.push({ ref, text, at: clock(), me: true, read: true });
    if (list.length > KEEP) list.splice(0, list.length - KEEP);
    save.write(); changed?.();
  }
  return {
    define, send, say, read, reply, repliesOf, contact, update,
    sayLater: (who, m) => answerLater(who, m.id, m.text),
    // somebody is about to answer this conversation
    writing: who => pending().some(p => p.from === who),
    waiting: ref => Object.values(threads()).some(l => l.some(m => m.ref === ref && !m.me && m.replied === undefined && !m.closed)),
    addContact(id, c) { contacts.set(id, { id, color: '#6b5748', ...c }); changed?.(); },
    def: id => defs.get(id),
    // the replies still waiting under this message are withdrawn (its mission is over)
    close(ref) { let hit = false; for (const list of Object.values(threads())) for (const m of list) if (m.ref === ref && !m.me && m.replied === undefined && !m.closed && defs.get(ref)?.replies) { m.closed = true; hit = true; } if (hit) { save.write(); changed?.(); } },
    thread: who => threads()[who] || [],
    // newest conversation first; after them, whoever one has something to propose to and has never written
    list() {
      const out = Object.entries(threads()).map(([id, l]) => ({ ...contact(id), last: l.at(-1), unread: l.reduce((n, m) => n + (m.read ? 0 : 1), 0) })).reverse();
      for (const id of contacts.keys()) if (!threads()[id] && this.proposals(id).length) out.push({ ...contact(id), last: null, unread: 0 });
      return out;
    },
    // the address book (the Contatti app): who has written, and who is known by now (contacts[id].known, a condition)
    book(test) { return [...contacts.values()].filter(c => threads()[c.id] || c.known && test(c.known)); },
    // what one can propose to a contact right now, and proposing it: both given by the engine
    proposals: () => [], propose: () => false,
    get unread() { let n = 0; for (const l of Object.values(threads())) for (const m of l) if (!m.read) n++; return n; },
  };
}
