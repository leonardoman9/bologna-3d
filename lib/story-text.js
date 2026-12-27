// The words of the story, in Markdown files a person can edit by hand (lib/story/testi/, one per mission): each text is a
// list line `- key = text`; everything else (headings, quotes, blank lines) is notes for whoever writes. The code keeps
// only keys. Nothing here may stop the game: a line that is missing, empty or malformed (or the whole file) shows as
// [DA SCRIVERE: key] where it should have been read.
// Dialogue blocks use the script syntax described in DIALOGHI.md: `## Dialogo: <id>`, lines `who: text`, indented Markdown
// choices and optional [se ...] / [set ...] / [fine] / [stop] tags. They are parsed here and compiled into the node lists
// read by lib/mission-dialog.js. The old `- key = text` lines stay for short labels, objectives, notes and old dialogues.
const indentOf = raw => { let n = 0; for (const c of raw) { if (c === ' ') n++; else if (c === '\t') n += 4; else break; } return n; };
const tagName = /^[\p{L}][\p{L}\p{N}_.-]*$/u;

function addSet(parsed, spec) {
  for (const part of spec.split(',').map(x => x.trim()).filter(Boolean)) {
    const m = /^([\w.-]+)(?:=(.*))?$/.exec(part); if (!m) continue;
    let v = m[2] === undefined ? true : m[2].trim();
    if (v === 'true') v = true; else if (v === 'false') v = false; else if (/^-?\d+(?:\.\d+)?$/.test(v)) v = +v;
    parsed.set[m[1]] = v;
  }
}
function parseMarked(text) {
  let s = text.trim(); const conds = [], parsed = { text: '', conds, set: {}, endResult: null };
  for (;;) { const m = /^\[se\s+([^\]]+)\]\s*/i.exec(s); if (!m) break; conds.push(...m[1].split(',').map(x => x.trim()).filter(Boolean)); s = s.slice(m[0].length); }
  for (;;) {
    const m = /\[(fine|stop|set\s+[^\]]+)\]\s*$/i.exec(s); if (!m) break;
    const tag = m[1].trim();
    if (/^fine$/i.test(tag)) parsed.endResult = 'done';
    else if (/^stop$/i.test(tag)) parsed.endResult = 'stop';
    else addSet(parsed, tag.slice(3).trim());
    s = s.slice(0, m.index).trimEnd();
  }
  parsed.text = s.trim(); return parsed;
}
function scriptLine(raw, lineNo, dialogueId) {
  const indent = indentOf(raw), c = raw.trim(); if (!c || c.startsWith('>')) return null;
  const ph = suffix => `[DA SCRIVERE: ${dialogueId}.riga${lineNo}${suffix}]`;
  const opt = /^[-*+]\s+(.*)$/.exec(c);
  if (opt) {
    const p = parseMarked(opt[1]);
    return { type: 'option', indent, line: lineNo, text: p.text || ph(''), conds: p.conds, set: p.set, endResult: p.endResult };
  }
  const p = parseMarked(c);
  if (!p.text && p.endResult && !p.conds.length) return { type: 'end', indent, line: lineNo, result: p.endResult };
  const m = /^(\S[^:]*?)\s*:\s*(.*)$/.exec(p.text);
  if (!m) return null;
  const who = m[1].trim();
  if (!tagName.test(who)) return null;
  return { type: 'line', indent, line: lineNo, who, text: m[2].trim() || ph(''), conds: p.conds, set: p.set, endResult: p.endResult };
}
function scriptTree(tokens) {
  if (!tokens.length) return { type: 'seq', body: [] };
  const base = Math.min(...tokens.map(t => t.indent));
  for (const t of tokens) t.indent = Math.max(0, t.indent - base);
  let i = 0;
  function seq(level) {
    const body = [];
    while (i < tokens.length) {
      const t = tokens[i]; if (t.indent < level) break;
      if (t.type === 'option' && t.indent >= level) {
        const optLevel = t.indent, options = [];
        while (i < tokens.length && tokens[i].type === 'option' && tokens[i].indent === optLevel) {
          const o = tokens[i++]; let branch = [];
          if (i < tokens.length && tokens[i].indent > optLevel) {
            const sub = seq(tokens[i].indent); branch = sub;
          }
          options.push({ line: o.line, text: o.text, conds: o.conds, set: o.set, endResult: o.endResult, branch });
        }
        body.push({ type: 'choice', line: options[0]?.line, options });
        continue;
      }
      if (t.indent > level) { i++; continue; }      // stray over-indented line: ignored
      if (t.type === 'end') { body.push({ type: 'end', line: t.line, result: t.result }); i++; continue; }
      body.push(t); i++;
    }
    return body;
  }
  return { type: 'seq', body: seq(0) };
}

export function parseTexts(text) {
  const out = {}, seen = [], dialogues = {};
  let block = null;
  const finish = () => { if (!block) return; dialogues[block.id] = scriptTree(block.tokens); block = null; };
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n|\r/);
  for (let k = 0; k < lines.length; k++) {
    const raw = lines[k], lineNo = k + 1;
    const head = /^\s*#{1,6}\s*(.*?)\s*$/.exec(raw);
    if (head) {
      const dm = /^Dialogo\s*:\s*([\p{L}\p{N}_.-]+)\s*$/iu.exec(head[1]);
      finish(); if (dm) block = { id: dm[1], tokens: [] };
      continue;
    }
    if (block) {
      const tok = scriptLine(raw, lineNo, block.id); if (tok) block.tokens.push(tok);
      continue;
    }
    const line = raw.trim(), m = /^(?:[-*+]\s+)?((?:\w|\\?[._])+)\s*=(.*)$/.exec(line);
    if (!m) { if (/^[-*+]\s/.test(line)) console.warn('testi: riga non capita:', line.slice(0, 80)); continue; }
    // (some Markdown editors put a backslash before punctuation)
    const key = m[1].replaceAll('\\', ''), value = m[2].replace(/\\([\\`*_{}[\]()#+\-.!~>])/g, '$1').trim();
    if (!seen.includes(key)) seen.push(key);
    if (value) out[key] = value;
  }
  finish();
  // Every key written in the file, including empty lines that show as [DA SCRIVERE: …]; not enumerable so JSON.stringify and Object.keys stay as before.
  Object.defineProperty(out, 'keys', { value: seen, enumerable: false });
  Object.defineProperty(out, 'dialogues', { value: dialogues, enumerable: false });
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
  t.dialogues = out.dialogues || {};      // script blocks by id
  return t;
}

function condition(raw, tests = {}) {
  const c = raw.trim(), neg = c.startsWith('!'), name = neg ? c.slice(1).trim() : c;
  const base = tests && Object.hasOwn(tests, name) ? tests[name] : { choice: name };
  return neg ? { not: base } : base;
}
function resolvedIf(conds, tests) {
  const list = (conds || []).map(c => condition(c, tests));
  return list.length === 0 ? undefined : list.length === 1 ? list[0] : { all: list };
}
// Compile a parsed script block into the flat node list of lib/mission-dialog.js.
export function compileDialogue(id, tree, tests = {}) {
  const nodes = [], byId = new Map(); let n = 0;
  const emit = node => { node.id = `${id}#${++n}`; nodes.push(node); byId.set(node.id, node); return node; };
  const target = (o, t) => {
    if (!t || t.end) o.end = true; else if (t.stop) o.stop = true; else if (t.goto) o.goto = t.goto; else o.end = true;
    return o;
  };
  function compileSeq(body, after) {
    const stmts = [];
    for (let i = 0; i < body.length; i++) {
      const st = body[i];
      if (st.type === 'line' && body[i + 1]?.type === 'choice') { stmts.push({ ...st, choices: body[i + 1].options }); i++; }
      else stmts.push(st);
    }
    let next = after;
    for (let i = stmts.length - 1; i >= 0; i--) {
      const st = stmts[i];
      if (st.type === 'end') { next = st.result === 'stop' ? { stop: true } : { end: true }; continue; }
      if (st.type === 'line' || st.type === 'choice') {
        const prompt = st.type === 'line' ? { who: st.who, text: st.text, line: st.line } : { who: '', text: '', line: st.line };
        const cond = resolvedIf(st.conds, tests); if (cond !== undefined) prompt.if = cond;
        if (st.set && Object.keys(st.set).length) prompt.set = st.set;
        if (st.choices) {
          prompt.choices = st.choices.map(opt => {
            const c = { text: opt.text };
            const ci = resolvedIf(opt.conds, tests); if (ci !== undefined) c.if = ci;
            if (opt.set && Object.keys(opt.set).length) c.set = opt.set;
            const optNext = opt.endResult === 'stop' ? { stop: true } : opt.endResult === 'done' ? { end: true } : next;
            const entry = opt.branch && opt.branch.length ? compileSeq(opt.branch, optNext) : optNext;
            return target(c, entry);
          });
          // the target is also the skip path if this line has a condition and is not shown
          target(prompt, next);
        } else if (st.endResult === 'stop') prompt.stop = true;
        else if (st.endResult === 'done') prompt.end = true;
        else target(prompt, next);
        const node = emit(prompt); next = { goto: node.id };
      }
    }
    return next;
  }
  const entry = compileSeq(tree.body || [], { end: true });
  const first = entry?.goto ? byId.get(entry.goto) : null;
  return first ? [first, ...nodes.filter(x => x !== first)] : nodes;
}
export function scriptDialogue(t, id, tests = {}) {
  const tree = t.dialogues && t.dialogues[id]; return tree ? compileDialogue(id, tree, tests) : null;
}

// A dialogue from the Markdown file. If a `## Dialogo: id` script block exists it is compiled (with `opts.tests` for
// conditions); otherwise the old `- key = text` lines are used: `base` lists the core nodes in order (key plus choices,
// conditions, goto, id…), and any extra numbered key under the same prefix (`offerta.1b`, `porta1.1b`, …) is inserted
// automatically between its neighbours. Lines are sorted by number and then by the letters after it. If a core node carries
// choices and lines of the same number follow it (`offerta.3` → `offerta.3b`), the choices stay after the last of them.
export function dialogue(t, prefix, who, base, opts = {}) {
  const script = scriptDialogue(t, opts.id || prefix, opts.tests);
  if (script) return script;
  const body = typeof base === 'function' ? base() : base;
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), rx = new RegExp(`^${esc}\\.(\\d+)([a-z]*)$`);
  const info = key => { const m = rx.exec(key); return m ? { n: +m[1], s: m[2] || '' } : null; };
  const cmp = (a, b) => a.n - b.n || (a.s < b.s ? -1 : a.s > b.s ? 1 : 0);
  const make = (key, extra) => ({ ...extra, who: extra.who || who, text: t(key) });
  const list = body.map(b => { const { key, ...rest } = b; return { key, info: info(key), node: make(key, rest) }; });
  const used = new Set(body.map(b => b.key));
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
