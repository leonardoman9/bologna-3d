// Walks through a conversation: a list of nodes read in order, with choices that jump about. Nothing a choice does takes
// effect while the conversation is open: it is all collected and handed over when it ends well, so that Esc changes nothing.
//   node   { id?, who, text, if?, set?, effects?, goto?, end?, stop?, choices?: [{ text, if?, set?, effects?, goto?, end?, stop? }] }
// `end` closes the conversation as done; `stop` closes it as not done (a refusal: the objective or offer stays where it was).
export function runDialog(nodes, test) {
  let list = nodes;
  const pending = { set: {}, effects: [] };
  const ok = c => c == null || test(c, pending.set);
  let i = -1, node = null, choices = [], result = null;
  function take(o) { Object.assign(pending.set, o.set); if (o.effects) pending.effects.push(...o.effects); }
  function enter(k) {
    for (let steps = 0; k < list.length && !ok(list[k].if);) {
      if (++steps > list.length) { k = list.length; break; }
      const n = list[k];
      if (n.stop) { result = 'stop'; node = null; return; }
      if (n.end) { result = 'done'; node = null; return; }
      if (n.goto) { const j = list.findIndex(x => x.id === n.goto); if (j < 0) { k = list.length; break; } k = j; } else k++;
    }
    if (k >= list.length) { result = 'done'; node = null; return; }
    i = k; node = list[k]; choices = (node.choices || []).filter(c => ok(c.if));
  }
  function leave(o) {
    if (o.stop) { result = 'stop'; node = null; return; }
    if (o.end) { result = 'done'; node = null; return; }
    if (o.goto) { const k = list.findIndex(n => n.id === o.goto); if (k >= 0) return enter(k); result = 'done'; node = null; return; }
    enter(i + 1);
  }
  enter(0);
  return {
    get node() { return node; },
    get choices() { return choices; },
    get result() { return result; },
    pending,
    advance() { if (!node || choices.length) return false; take(node); leave(node); return true; },
    choose(n) { const c = choices[n]; if (!node || !c) return false; take(node); take(c); leave(c); return true; },
    // The text file changed while the conversation is open: take the new node list, keeping the line under way (matched by
    // its line in the Markdown, or by speaker and text if lines moved). Returns true when what is on screen must be drawn again.
    replace(next) {
      const before = node, bt = before?.text, bw = before?.who || '', bc = choices.map(c => c.text).join('\u0001');
      let k = before?.line != null ? next.findIndex(n => n.line === before.line) : -1;
      if (k < 0 && before) k = next.findIndex(n => n.who === before.who && n.text === before.text);
      if (k < 0) k = Math.min(i, next.length - 1);
      list = next;
      if (k < 0 || !list.length) { result = 'done'; node = null; choices = []; return true; }
      enter(k);
      const after = node, ac = choices.map(c => c.text).join('\u0001');
      return !before || !!result || !after || after.text !== bt || (after.who || '') !== bw || ac !== bc;
    },
  };
}
