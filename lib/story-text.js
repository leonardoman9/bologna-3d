// The words of the story, in Markdown files a person can edit by hand (lib/story/testi/, one per mission): each text is a
// list line `- key = text`; everything else (headings, quotes, blank lines) is notes for whoever writes. The code keeps
// only keys. Nothing here may stop the game: a line that is missing, empty or malformed (or the whole file) shows as
// [DA SCRIVERE: key] where it should have been read.
export function parseTexts(text) {
  const out = {}, seen = [];
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n|\r/)) {
    const line = raw.trim(), m = /^(?:[-*+]\s+)?((?:\w|\\?[._])+)\s*=(.*)$/.exec(line);
    if (!m) { if (/^[-*+]\s/.test(line)) console.warn('testi: riga non capita:', line.slice(0, 80)); continue; }
    // (some Markdown editors put a backslash before punctuation)
    const key = m[1].replaceAll('\\', ''), value = m[2].replace(/\\([\\`*_{}[\]()#+\-.!~>])/g, '$1').trim();
    if (!seen.includes(key)) seen.push(key);
    if (value) out[key] = value;
  }
  // Every key written in the file, including empty lines that show as [DA SCRIVERE: …]; not enumerable so JSON.stringify and Object.keys stay as before.
  Object.defineProperty(out, 'keys', { value: seen, enumerable: false });
  return out;
}
// -> t(key). Read again at every load of the page, never from the cache: an edit shows after a reload.
export async function loadTexts(url) {
  let out = {};
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') out = parseTexts(await (await import('node:fs/promises')).readFile(u, 'utf8'));      // (the tests)
    else { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); out = parseTexts(await r.text()); }
  } catch (e) { console.warn('testi non letti:', String(url), e?.message || e); }
  const t = key => Object.hasOwn(out, key) ? out[key] : `[DA SCRIVERE: ${key}]`;
  t.has = key => Object.hasOwn(out, key);
  t.keys = out.keys || Object.keys(out);      // every key written in the file, even an empty one
  return t;
}

// A dialogue from the Markdown file: `base` lists the core nodes in order (key plus choices, conditions, goto, id…), and any
// extra numbered key under the same prefix found in the file (`offerta.1b`, `offerta.2c`, `porta1.1b`, …) is inserted
// automatically between its neighbours. Lines are sorted by number and then by the letters after it. If a core node carries
// choices and lines of the same number follow it (`offerta.3` → `offerta.3b`), the choices stay after the last of them.
export function dialogue(t, prefix, who, base) {
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), rx = new RegExp(`^${esc}\\.(\\d+)([a-z]*)$`);
  const info = key => { const m = rx.exec(key); return m ? { n: +m[1], s: m[2] || '' } : null; };
  const cmp = (a, b) => a.n - b.n || (a.s < b.s ? -1 : a.s > b.s ? 1 : 0);
  const make = (key, extra) => ({ ...extra, who: extra.who || who, text: t(key) });
  const list = base.map(b => { const { key, ...rest } = b; return { key, info: info(key), node: make(key, rest) }; });
  const used = new Set(base.map(b => b.key));
  const extra = ((t.keys || []).filter(k => rx.test(k) && !used.has(k))).map(key => ({ key, info: info(key) }));
  extra.sort((a, b) => cmp(a.info, b.info) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  for (const e of extra) {
    let pos = 0, found = false;
    for (let i = 0; i < list.length; i++) {
      const ci = list[i].info; if (!ci) continue;
      if (cmp(ci, e.info) <= 0) { pos = i + 1; found = true; } else if (!found) { pos = i; break; }
    }
    list.splice(pos, 0, { key: e.key, info: e.info, node: make(e.key, {}) });
  }
  // choices of a numbered core node move to the last line of its group (same number, later letters)
  for (const b of list) {
    const ch = b.node.choices; if (!ch || !b.info) continue;
    let last = null;
    for (const x of list) if (x !== b && x.info && x.info.n === b.info.n && x.info.s > b.info.s && (!last || cmp(x.info, last.info) > 0)) last = x;
    if (last) { last.node.choices = ch; delete b.node.choices; }
  }
  return list.map(x => x.node);
}
