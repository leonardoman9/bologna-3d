// While the controller is in use, the keyboard/mouse key names shown on screen read as controller buttons
// (mapping: specs/002-controller-steam-deck/contracts/mappatura.md). gamepad.js calls set(true, style) / set(false)
// and toggles the body classes `pad` and `pad-ps`. Only key badges and known phrases are rewritten: dialogue,
// notes, messages and the keyboard reference in Esc -> Comandi are left alone. Everything is restored on set(false).

const NAMES = {
  deck: { A: 'A', B: 'B', X: 'X', Y: 'Y', L1: 'L1', R1: 'R1', L2: 'L2', R2: 'R2' },
  xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', L1: 'LB', R1: 'RB', L2: 'LT', R2: 'RT' },
  ps: { A: '✕', B: '○', X: '□', Y: '△', L1: 'L1', R1: 'R1', L2: 'L2', R2: 'R2' },
};

// key name (lower case) -> button; {A} etc. are filled in per style. `foot` is the default, the others override it.
const FOOT = {
  w: 'Stick sx', a: 'Stick sx', s: 'Stick sx', d: 'Stick sx', shift: 'L3', space: '{A}', spazio: '{A}', c: '{B}', e: '{X}', g: '{Y}',
  q: '{R2}', 'clic sinistro': '{R2}', 'clic destro': '{L2}', tab: '{L1}', r: '{R1}', i: 'R3', z: 'R3 tieni', t: '✚←', o: '✚←', x: '✚←',
  b: '✚→', m: '⧉', f: '⧉', j: '⧉ tieni', p: '✚↑', n: '✚↓', u: '✚↑ tieni', v: '{Y}', h: 'L3', k: '{B}', esc: '☰', invio: '{A}', enter: '{A}',
};
const KEYS = {
  foot: FOOT,
  drive: { ...FOOT, w: '{R2}', s: '{L2}', a: 'Stick ◀', d: 'Stick ▶', q: '{L1}', c: '{B}', r: 'R3 tieni', shift: '{R1}', h: 'L3', v: '{Y}', e: '{X}' },
  train: { ...FOOT, w: '{R2}', s: '{L2}', a: '{L1}', d: '{R1}', o: '✚←', l: '✚→', h: 'L3', v: '{Y}', e: '{X}' },
  talk: { ...FOOT, e: '{A}', esc: '{B}' },
};

const KEY_B = '#drivekeys b, #trainkeys b, #transit-hud b, #rb-status b, #rb-toast b, #stunt b, #phone .p-note b, #act button > b';
const DRIVE = '#drivekeys, #transit-hud, #rb-status, #rb-toast, #stunt, #phone .p-note';
const UNTOUCHED = '#menu-cmds, .note-body, .mt-text, .mt-say, script, style, textarea';

const PHRASES = [
  ['Premi N per accendere la radio o cambiare stazione. Tieni premuto N per aprire la ruota delle radio. Puoi regolare il volume con + e −.',
    'Premi ✚↓ per accendere la radio o cambiare stazione. Tieni premuto ✚↓ per aprire la ruota delle radio. Puoi regolare il volume dall’app Radio del telefono.'],
  ['Premi W per accelerare, S per frenare e fare retromarcia, A e D per sterzare. Spazio aziona il freno posteriore, V cambia visuale, H suona il clacson ed E ti fa scendere.',
    'Premi {R2} per accelerare, {L2} per frenare e fare retromarcia, muovi lo stick sinistro per sterzare. {A} aziona il freno posteriore, {Y} cambia visuale, L3 suona il clacson e {X} ti fa scendere.'],
  ['Trascina per guardare · rotella per FOV · K/Esc per uscire', 'Stick destro per guardare · {L2}/{R2} zoom · {B} per uscire'],
  ['Trascina per ruotare · rotella per zoomare · K/Esc per uscire', 'Stick sinistro per girare attorno · {L2}/{R2} zoom · {B} per uscire'],
  ['Scegli il piano (o premi 0–7). Esc per chiudere.', 'Scegli il piano e conferma con {A}. {B} per chiudere.'],
  ['apri il menu con Esc', 'apri il menu con ☰'],
  ['N cambia', '✚↓ cambia'],
  ['Premi B per', 'Premi ✚→ per'],
  ['B per mangiare', '✚→ per mangiare'],
  ['X per metterlo via', '✚← per metterlo via'],
  ['nello zaino (I)', 'nello zaino (R3)'],
  ['G o Esc per posarlo', '{B} per posarlo'],
];
const TITLES = [[/\((?:J o )?Esc\)/, '({B})'], [/^Telefono \(P\)$/, 'Telefono (✚↑)'], [/^Inventory \(I\)$/, 'Inventory (R3)'], [/ \([0456+-]\)$/, '']];
// keys named in plain sentences: «premi R», «tieni premuto N», «B per bere», «(M)», «Radio spenta · N»
const PLAIN = /\b((?:[Pp]remi|[Tt]ieni premuto|[Tt]ieni|[Tt]asto) )(Spazio|Shift|Esc|[A-Z])(?![\wÀ-ÿ’'])|()\b([BEGNRX])(?= per )|(\()([IMBNJP])(?=\))|( · )(N)$/g;
const PREFIX = /^E · /;      // "E · Siediti", "E · Chiama l’ascensore"
const HINT = new RegExp(`^E · |${PLAIN.source}|${PHRASES.map(p => p[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}`);

const CSS = `
body.pad #stick, body.pad #punch, body.pad #drivepad, body.pad #trainpad, body.pad #weapon-reload, body.pad .pad-touch,
body.pad .pad-nokey { display: none !important; }
body.pad .pad-key.pad-key { display: inline-block !important; box-sizing: border-box; min-width: 1.9em; margin: 0 4px !important; padding: 1px 7px !important;
  border: 1px solid #fff8ee !important; border-radius: 999px !important; background: #2b1d16 !important; color: #fff8ee !important; opacity: 1 !important;
  font: 700 13px/1.45 system-ui, sans-serif !important; text-align: center; text-transform: none !important; letter-spacing: 0 !important; white-space: nowrap; }
body.pad #drivekeys, body.pad #trainkeys { box-sizing: border-box; width: max-content; max-width: calc(94vw / var(--ui, 1)) !important; white-space: normal !important;
  overflow: visible !important; height: auto !important; font-size: 14px; line-height: 2; text-align: center; }
`;

export function initPadGlyphs() {
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  let on = false, names = NAMES.deck, limit = 500;
  let touched = new Set();      // WeakRef to the text nodes and titled elements rewritten

  const fill = s => s.replace(/\{(\w+)\}/g, (m, k) => names[k] || m);

  function remember(node) {
    touched.add(new WeakRef(node));
    if (touched.size > limit) { touched = new Set([...touched].filter(r => r.deref()?.isConnected)); limit = Math.max(500, touched.size * 2); }
  }

  function keyLabel(el, key) {
    const map = el.closest('#trainkeys') ? KEYS.train : el.closest(DRIVE) ? KEYS.drive : el.closest('#mission-talk') ? KEYS.talk : KEYS.foot;
    const k = key.trim().toLowerCase();
    let label = k === 'esc' && !el.closest('#quickhelp') ? '{B}' : map[k];
    // "W+Q", "W W W"
    if (!label && /^[a-z]([+ ][a-z])+$/.test(k)) label = k.split(/([+ ])/).map(p => map[p] || p).join('');
    return label ? fill(label) : null;
  }

  function text(node) {
    const el = node.parentElement;
    if (!el || (node.__padShown !== undefined && node.data === node.__padShown)) return;
    const raw = node.data, kbd = el.tagName === 'KBD';
    let next = null;
    if (kbd || el.tagName === 'B') {
      if ((kbd || el.matches(KEY_B) || /^(Spazio|Shift|Esc|[A-Z]|W\+Q)$/.test(raw.trim())) && !el.closest(UNTOUCHED) && el.childNodes.length === 1 && !el.closest('#menu-cmds')) {
        const nokey = kbd && /^[0-9+\-−]$/.test(raw.trim());
        el.classList.toggle('pad-nokey', nokey);
        if (!nokey) next = keyLabel(el, raw);
        el.classList.toggle('pad-key', next !== null);
      }
    }
    if (next === null) {
      if (!HINT.test(raw) || el.closest(UNTOUCHED) || el.closest('#mission-talk')) return;
      next = raw.replace(PREFIX, `${names.X} · `);
      for (const [from, to] of PHRASES) if (next.includes(from)) next = next.replace(from, fill(to));
      const map = el.closest(DRIVE) ? KEYS.drive : KEYS.foot;
      next = next.replace(PLAIN, (m, ...g) => {
        const i = [0, 2, 4, 6].find(j => g[j + 1] !== undefined), k = g[i + 1].toLowerCase();
        return map[k] ? g[i] + fill(k === 'r' && /ripar/i.test(next) ? 'R3 tenuto' : map[k]) : m;
      });
    }
    if (next === raw) return;
    if (node.__padShown === undefined) remember(node);
    node.__padOrig = raw; node.data = node.__padShown = next;
  }

  function title(el) {
    const raw = el.getAttribute('title');
    if (!raw || raw === el.__padTitleShown || el.closest('#menu-cmds')) return;
    for (const [from, to] of TITLES) {
      if (!from.test(raw)) continue;
      if (el.__padTitleShown === undefined) remember(el);
      el.__padTitle = raw; el.title = el.__padTitleShown = raw.replace(from, fill(to));
      return;
    }
  }

  function element(el) {
    if (el.hasAttribute('title')) title(el);
    // the magnum's aim button has no id
    if (el.tagName === 'BUTTON' && !el.id && el.parentElement === document.body && el.textContent === 'Mira') el.classList.add('pad-touch');
  }

  function scan(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1 || root.tagName === 'SCRIPT' || root.tagName === 'STYLE' || root.tagName === 'CANVAS') return;
    element(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeType === 3) text(n); else element(n);
  }

  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'childList') { for (const n of r.addedNodes) if (n.isConnected) scan(n); }
      else if (r.type === 'characterData') text(r.target);
      else title(r.target);
    }
    observer.takeRecords();      // our own changes
  });

  function restore() {
    observer.disconnect();
    for (const ref of touched) {
      const n = ref.deref();
      if (!n) continue;
      if (n.nodeType === 3) { if (n.data === n.__padShown) n.data = n.__padOrig; delete n.__padOrig; delete n.__padShown; }
      else { if (n.getAttribute('title') === n.__padTitleShown) n.title = n.__padTitle; delete n.__padTitle; delete n.__padTitleShown; }
    }
    touched = new Set(); limit = 500;
  }

  return {
    set(active, style) {
      const next = NAMES[style] || NAMES.deck;
      if (!active) { if (on) restore(); on = false; return; }
      if (on && next === names) return;
      if (on) restore();
      on = true; names = next;
      scan(document.body);
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title'] });
    },
  };
}
