// node test/missioni.mjs — the mission engine: its rules on their own (no browser), then the whole round in the game, with
// the demo mission of test/missione-demo.js (never seen by players). URL=http://… checks a server already running;
// SHOTS=/folder also saves screenshots, on a computer's window and a phone's.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';
import { createSave, toFile, fromFile, KEY, BACKUP } from '../lib/mission-save.js';
import { createEngine, problems } from '../lib/missions.js';
import { createWallet, START, KEY as WALLET } from '../lib/wallet.js';
import { MISSIONS, CONTACTS as STORY_CONTACTS } from '../lib/story/index.js';
import { parseTexts, loadTexts, dialogue } from '../lib/story-text.js';
import { runDialog } from '../lib/mission-dialog.js';
import * as studenti from '../lib/story/studenti.js';
import { createNotes } from '../lib/notes.js';
import { NOTES } from '../lib/story/index.js';
import { demo, prova2, promemoria, giro, invito, proposte } from './missione-demo.js';

let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };

// ---------------------------------------------------------------- the notes' rules
{
  const box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  const save = createSave(storage), engine = createEngine({ save, host: { time: () => 12, money: () => 0 } }), notes = createNotes({ save, engine });
  for (const n of NOTES) notes.register(n);
  const [first, second] = NOTES, locked = 'pm-lettera';
  check('note: cinque, tutte della missione 1, e nessuna trovata all’inizio', NOTES.length === 5 && NOTES.every(n => n.mission === 'pm-studenti' && n.text.length) && !notes.of('pm-studenti').found.length);
  check('note: la lettera non si legge prima delle altre quattro', notes.read(locked) === null && !notes.found(locked));
  notes.read(second.id); notes.read(first.id); notes.read(first.id);
  check('note: trovate nell’ordine, una volta sola, e salvate', notes.of('pm-studenti').found.map(n => n.id).join() === `${second.id},${first.id}` && createSave(storage).data.notes.length === 2);
  for (const n of NOTES) if (n.id !== locked) notes.read(n.id);
  check('note: trovate le quattro, la lettera si apre', !!notes.read(locked) && notes.of('pm-studenti').found.length === 5);
  const back = fromFile(toFile(save.data)).data;
  check('note: vanno nel file del salvataggio e tornano; l’azzeramento le toglie', back.notes.length === 5 && (save.reset(), !notes.found(first.id)));
  notes.register({ id: 'x', mission: 'pm-studenti', title: 'x', text: ['x'], at: () => null, when: { state: ['done'] } });
  const before = notes.read('x'); save.data.missions['pm-studenti'] = { state: 'idle', done: true };
  check('note: una può aspettare che la missione sia a un certo punto', before === null && !!notes.read('x'));
}

// ---------------------------------------------------------------- the rules alone
{
  const box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  {
    const a = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } }); a.register(demo([0, 0])); a.start('prova'); a.finish(); a.finish();
    const file = toFile(createSave(storage).data); a.reset();
    a.restore(fromFile(file).data);
    check('salvataggio su file: esportato e ricaricato torna com’era', a.current?.id === 'prova' && a.step?.id === 'consegna' && a.items?.n === 3 && a.api.choices !== null && createSave(storage).data.active === 'prova');
    const bad = [['rovinato', file.slice(0, 40)], ['di altro', '{"v":1,"money":3}'], ['di una versione più nuova', file.replace('"v": 1', '"v": 2')], ['enorme', ' '.repeat(3e6)]];
    check('file non validi: rifiutati con un motivo', bad.every(([, text]) => { const r = fromFile(text); return !r.data && r.error; }) && /più nuova/.test(fromFile(bad[2][1]).error));
    box.clear();
  }
  for (const [name, text] of [['non è JSON', '{oh'], ['versione sconosciuta', '{"v":99,"money":5}'], ['è un numero', '7']]) {
    box.clear(); box.set(KEY, text); const s = createSave(storage);
    check(`salvataggio rovinato (${name}): si ricomincia e l’originale è messo da parte`, s.data.money === 0 && s.data.active === null && box.get(BACKUP) === text);
  }
  box.clear(); box.set(KEY, JSON.stringify({ v: 1, money: 'tanti', missions: { a: 3, b: { state: 'boh' } }, active: 'b', weapons: [1, 'x'], threads: { q: [null, { ref: 'r', text: 't' }] }, choices: [] }));
  const s = createSave(storage).data;
  check('salvataggio con campi sbagliati: si tengono solo quelli buoni', s.money === 0 && !Object.keys(s.missions).length && s.active === null && s.weapons.join() === 'x' && s.threads.q.length === 1);
  check('missioni scritte male: rifiutate con il motivo', problems({ id: 'z', title: 'z', steps: [{ id: 'a', type: 'goto' }, { id: 'a', type: 'volo' }] }).length === 3 && !problems(demo([0, 0])).length && !problems(prova2()).length);
  { const e = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } });
    const a = { id: 'r', title: 'Prima', steps: [{ id: 's', type: 'goto', at: [0, 0], text: 'vecchio' }] };
    e.register(a); e.start('r'); const same = e.defs.get('r');
    e.replace({ id: 'r', title: 'Dopo', steps: [{ id: 's', type: 'goto', at: [0, 0], text: 'nuovo' }] });
    check('testi: rileggendo i testi la missione in corso prende le parole nuove senza perdere l’obiettivo', e.defs.get('r') === same && same.title === 'Dopo' && e.step.id === 's' && e.step.text === 'nuovo'); }
  box.clear();
  const engine = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } });
  engine.register(demo([0, 0])); engine.start('prova');
  engine.finish(); engine.finish(); check('obiettivi in ordine', engine.step.id === 'consegna' && engine.items.n === 3);
  const again = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } }); again.register(demo([0, 0]));
  check('ricaricando si riprende dallo stesso obiettivo, con le scatole', again.step?.id === 'consegna' && again.items?.n === 3);
  const orphan = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } }); orphan.register({ id: 'altra', title: 'Altra', steps: [{ id: 'a', type: 'goto', at: [0, 0] }] });
  check('una missione rimasta a metà e poi tolta non blocca le altre', orphan.start('altra'));
  box.clear();
  const post = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } });
  const byPost = id => ({ id, title: id, start: { message: { from: 'prova', text: 'Testo di prova ' + id, replies: [{ text: 'sì', effects: [{ start: id }] }] } }, steps: [{ id: 'a', type: 'custom', tick: () => { throw new Error('rotta di prova'); } }] });
  post.register(byPost('uno')); post.register(byPost('due')); post.update(1);
  const M = post.messages, at = ref => M.thread('prova').findIndex(m => m.ref === ref && !m.me);
  check('missione offerta con un messaggio', M.unread === 2 && !post.current && M.reply('prova', at('uno:start'), 0) && post.current?.id === 'uno');
  check('con un incarico in corso se ne accetta un altro, che aspetta', M.reply('prova', at('due:start'), 0) && post.current?.id === 'uno' && post.accepted('due'));
  const warn = console.warn; console.warn = () => {}; post.update(.1); const failedOne = post.current?.id !== 'uno'; post.update(1); post.update(1); console.warn = warn;
  check('il codice rotto di una missione la fa fallire, non ferma il motore', failedOne && !post.current);
  for (let i = 0; i < 12; i++) post.update(1);
  check('dopo un fallimento viene offerta di nuovo', M.thread('prova').filter(m => m.ref === 'uno:start' && !m.me).length === 2);
  box.clear();
  const town = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } });
  town.register(giro); town.addMessage(invito); town.messages.addContact('prova', proposte);
  const P = town.messages, asked = () => P.thread('prova').filter(m => m.ref === 'prova-invito' && !m.me).length, run = seconds => { for (let i = 0; i < seconds * 2; i++) town.update(.5); };
  run(20); const early = asked(); run(15); check('un invito ricorrente arriva dopo il suo tempo', early === 0 && asked() === 1);
  run(40); check('e non si accumula finché non si risponde', asked() === 1);
  P.reply('prova', P.thread('prova').findIndex(m => m.ref === 'prova-invito'), 1); run(31); check('rifiutato, torna più avanti', !town.current && asked() === 2);
  check('si propone solo ciò che è sbloccato', P.proposals('prova').map(p => p.id).join() === 'giro,notte' && P.list()[0].id === 'prova');
  P.propose('prova', 'notte'); run(6); check('il contatto può dire di no', !town.current && /ora no/.test(P.thread('prova').at(-1).text));
  P.propose('prova', 'giro'); const under = town.current?.id; check('proporre avvia l’attività, e intanto non si propone altro', under === 'prova-giro' && !P.proposals('prova').length);
  town.api.vars.go = 1; town.update(.1); P.propose('prova', 'giro'); town.api.vars.go = 1; town.update(.1);
  check('un’attività ripetibile si rifà, e il salvataggio conta le volte', createSave(storage).data.missions['prova-giro'].runs === 2 && P.proposals('prova').length === 2);
  box.clear();
  let hour = 11; const clock = createEngine({ save: createSave(storage), host: { time: () => hour, money: () => 0, setTime: h => hour = h } });
  clock.register({ id: 'ore', title: 'Ore', when: { hours: [22, 4] }, steps: [{ id: 'leggi', type: 'message', message: { from: 'prova', text: 'Testo di prova da leggere.' } }, { id: 'mai', type: 'goto', at: [0, 0], if: { choice: 'mai' } }, { id: 'poi', type: 'goto', at: [0, 0], enter: [{ time: 10 }] }] });
  const shut = !clock.start('ore'); hour = 23; check('condizioni sull’ora', shut && clock.start('ore'));
  clock.messages.read('prova'); check('un messaggio senza risposte vale appena letto, gli obiettivi non dovuti si saltano, l’ora si può cambiare', clock.step?.id === 'poi' && hour === 10);
}

// the money and the story, on their own
{
  const box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  box.set('bologna-smoke', JSON.stringify({ money: 50 }));
  const w = createWallet(storage); check('portafoglio: 300 € per tutti, anche per chi giocava già', START === 300 && w.money === 300 && JSON.parse(box.get(WALLET)).money === 300);
  w.money -= 12.5; w.money = Infinity; const again = createWallet(storage); check('e da lì in poi è quello salvato', again.money === 287.5, String(again.money));
  again.money = -3; check('non va sotto zero', again.money === 0);
  const file = toFile(createSave(storage).data, 41.5); check('il file esportato porta anche i soldi', fromFile(file).wallet === 41.5 && fromFile(toFile(createSave(storage).data)).wallet === undefined);
  check('le missioni della storia sono scritte bene', MISSIONS.length > 0 && MISSIONS.every(m => !problems(m).length));
  check('ogni contatto della storia ha la sua faccia', Object.values(STORY_CONTACTS).every(c => c.face && existsSync(new URL('../' + c.face, import.meta.url))));
  box.clear();
  const soft = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0 } });
  soft.register({ id: 'molle', title: 'Molle', steps: [{ id: 'a', type: 'custom', limit: 2, soft: true }] }); soft.start('molle'); for (let i = 0; i < 10; i++) soft.update(.5);
  check('un tempo «morbido» scaduto non fa fallire: si è solo in ritardo', soft.current?.id === 'molle' && soft.api.vars.late === 1);
}

// accepting is not starting; one is followed
{
  const box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  let hour = 11; const make = () => { const e = createEngine({ save: createSave(storage), host: { time: () => hour, money: () => 0 } });
    for (const id of ['a', 'b']) e.register({ id, title: id, when: { hours: [10, 14] }, start: { at: [0, 0] }, steps: [{ id: 's', type: 'pickup', at: [5, 0], limit: 1, items: { kind: 'pizza', n: 1 } }] });
    return e; };
  const e = make(); e.accept('a'); e.accept('b'); for (let i = 0; i < 6; i++) e.update(1);
  check('accettare non avvia: le missioni aspettano, più d’una, e il tempo non corre', !e.current && !e.items && e.accepted('a') && e.accepted('b'));
  check('si segue la prima accettata, e si può cambiare o non seguire', e.follow === 'a' && (e.setFollow('b'), e.follow === 'b') && (e.setFollow(null), e.follow === null) && (e.setFollow('b'), true));
  const again = make(); check('accettate e seguita sono salvate', again.accepted('a') && again.accepted('b') && again.follow === 'b');
  hour = 20; const shut = !again.start('a'); hour = 11;
  check('si avvia nelle sue ore, una alla volta, e diventa quella seguita', shut && again.start('a') && again.follow === 'a' && !again.start('b') && again.accepted('b'));
  again.abandon(); check('lasciata, si può riaccettare', !again.accepted('a') && again.follow === null && again.accept('a'));
  box.set(KEY, JSON.stringify({ v: 1, missions: { a: { state: 'active', step: 's' } }, active: 'a' }));
  check('un salvataggio di prima segue la missione che era in corso', createSave(storage).data.follow === 'a');
}

// several stops in any order, with a clock that waits while someone talks
{
  const box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  let held = false; const def = { id: 'tre', title: 'Tre', steps: [{ id: 'giro', type: 'stops', limit: 100, soft: true, enter: [{ give: { kind: 'pizza', n: 3 } }], stops: ['a', 'b', 'c'].map(id => ({ id, at: [0, 0] })) }, { id: 'fine', type: 'goto', at: [0, 0] }] };
  const make = () => { const e = createEngine({ save: createSave(storage), host: { time: () => 11, money: () => 0, held: () => held } }); e.register(def); return e; };
  const e = make(); e.start('tre'); for (let i = 0; i < 20; i++) e.update(1); held = true; for (let i = 0; i < 20; i++) e.update(1); held = false;
  check('il tempo si ferma mentre si parla', Math.abs(e.left - 80) < 1e-6, String(e.left));
  check('le tappe si fanno in qualsiasi ordine', e.finishStop(e.step, 'c') && !e.finishStop(e.step, 'c') && e.stops.map(s => s.id).join() === 'a,b' && e.items.n === 2);
  const again = make(); check('ricaricando restano le tappe mancanti, le pizze e il tempo', again.stops.map(s => s.id).join() === 'a,b' && again.items.n === 2 && again.left > 79 && again.left <= 80.001, String(again.left));
  for (let i = 0; i < 100; i++) again.update(1);
  check('sforare non fa fallire', again.current?.id === 'tre' && again.api.vars.late === 1);
  again.finishStop(again.step, 'b'); again.finishStop(again.step, 'a');
  check('fatta l’ultima si va avanti', again.step?.id === 'fine' && !again.items && !again.stops.length);
}

// the words are in Markdown files the author writes: nothing there can break the game
{
  const t = parseTexts('# Titolo\n> **nota** = no\n- a.b = ciao = sì\n- va\\_bene = ok\\!\n- vuota =\n- riga storta\n');
  check('i testi: righe «- chiave = testo», il resto sono note', t['a.b'] === 'ciao = sì' && t.va_bene === 'ok!' && Object.keys(t).length === 2, JSON.stringify(t));
  { const raw = parseTexts('- offerta.1 = a\n- offerta.1b = b\n- offerta.2 = c\n- offerta.si = sì\n'), tt = k => raw[k] ?? `[DA SCRIVERE: ${k}]`; tt.keys = raw.keys; tt.has = k => Object.hasOwn(raw, k);
    const d = dialogue(tt, 'offerta', 'marco', [{ key: 'offerta.1' }, { key: 'offerta.2', choices: [{ text: tt('offerta.si'), end: true }] }]);
    check('testi: una riga nuova con lettera entra da sola fra le due vicine', d.length === 3 && d.map(n => n.text).join() === 'a,b,c' && d.every(n => n.who === 'marco') && d[2].choices?.length === 1, d.map(n => n.text).join()); }
  { const raw = parseTexts('- x.1 = a\n- x.1b = b\n- x.1c = c\n- x.si = sì\n'), tt = k => raw[k] ?? `[DA SCRIVERE: ${k}]`; tt.keys = raw.keys;
    const d = dialogue(tt, 'x', 'marco', [{ key: 'x.1', choices: [{ text: tt('x.si'), end: true }] }]);
    check('testi: le scelte restano in coda alle righe dello stesso numero', d.length === 3 && d.map(n => n.text).join() === 'a,b,c' && !d[0].choices && !d[1].choices && d[2].choices?.length === 1); }
  { const raw = parseTexts('- y.1 = a\n- y.1b =\n- y.2 = c\n'), tt = k => raw[k] ?? `[DA SCRIVERE: ${k}]`; tt.keys = raw.keys;
    const d = dialogue(tt, 'y', 'marco', [{ key: 'y.1' }, { key: 'y.2' }]);
    check('testi: una riga nuova vuota compare come DA SCRIVERE', d.map(n => n.text).join('|') === 'a|[DA SCRIVERE: y.1b]|c'); }
  { const raw = parseTexts(`# prova\n## Dialogo: prova\n> nota\nmarco: Uno.\nsilvia: Due.\n- Sì\n  silvia: Tre.\n- No [stop]\nmarco: Quattro.\n`);
    const tt = k => raw[k] ?? `[DA SCRIVERE: ${k}]`; tt.keys = raw.keys; tt.dialogues = raw.dialogues;
    const nodes = dialogue(tt, 'prova', '', [], {}), play = picks => { const r = runDialog(nodes, () => true), got = []; let i = 0; while (r.node) { got.push(`${r.node.who}:${r.node.text}${r.choices.length ? '?' : ''}`); if (r.choices.length) r.choose(picks[i++]); else r.advance(); } return { got: got.join(), result: r.result }; };
    const yes = play([0]), no = play([1]);
    check('dialoghi: copione con personaggi, scelta, ramo e ritorno insieme', yes.got === 'marco:Uno.,silvia:Due.?,silvia:Tre.,marco:Quattro.' && yes.result === 'done' && no.got === 'marco:Uno.,silvia:Due.?' && no.result === 'stop', yes.got + ' / ' + no.result); }
  { const raw = parseTexts(`## Dialogo: scelte\nmarco: Domanda.\n- A [set scelto]\n  marco: A1.\n  - X\n    marco: AX.\n  - Y\n    marco: AY.\n  marco: A2.\n- B\n  tu: Scelgo B.\nmarco: Fine.\n[se scelto] marco: Ricordo A.\n`);
    const tt = k => raw[k] ?? `[DA SCRIVERE: ${k}]`; tt.keys = raw.keys; tt.dialogues = raw.dialogues;
    const nodes = dialogue(tt, 'scelte', '', [], {}), test = (c, more) => c.choice ? !!(more && more[c.choice]) : c.all ? c.all.every(x => test(x, more)) : c.not ? !test(c.not, more) : true;
    const play = picks => { const r = runDialog(nodes, test), got = []; let i = 0; while (r.node) { got.push(`${r.node.who}:${r.node.text}${r.choices.length ? '?' : ''}`); if (r.choices.length) r.choose(picks[i++]); else r.advance(); } return { got: got.join(' | '), result: r.result, set: r.pending.set }; };
    const a = play([0, 0]), b = play([1]);
    check('dialoghi: scelte annidate, tu, set e se', a.got === 'marco:Domanda.? | marco:A1.? | marco:AX. | marco:A2. | marco:Fine. | marco:Ricordo A.' && b.got === 'marco:Domanda.? | tu:Scelgo B. | marco:Fine.' && a.set.scelto === true && b.result === 'done', a.got + ' / ' + b.got); }
  { const raw = parseTexts(`## Dialogo: fine\nmarco:\n- Sì\n  marco: Fatto.\n  [fine]\n- No [stop]\nmarco: Mai visto.\n`);
    const tt = k => raw[k] ?? `[DA SCRIVERE: ${k}]`; tt.keys = raw.keys; tt.dialogues = raw.dialogues;
    const nodes = dialogue(tt, 'fine', '', [], {}), play = pick => { const r = runDialog(nodes, () => true), got = []; while (r.node) { got.push(`${r.node.who}:${r.node.text}`); if (r.choices.length) r.choose(pick); else r.advance(); } return { got: got.join(' | '), result: r.result }; };
    const yes = play(0), no = play(1);
    check('dialoghi: riga vuota, [fine] e [stop] saltano il seguito comune', /^marco:\[DA SCRIVERE: fine\.riga2\] \| marco:Fatto\.$/.test(yes.got) && yes.result === 'done' && /riga2/.test(no.got) && no.result === 'stop' && !/Mai visto/.test(yes.got + no.got), yes.got + ' / ' + no.result); }
  { const mk = md => { const raw = parseTexts(md), tt = k => raw[k] ?? `[DA SCRIVERE: ${k}]`; tt.keys = raw.keys; tt.dialogues = raw.dialogues; return dialogue(tt, 'd', '', [], {}); };
    const r = runDialog(mk('## Dialogo: d\nmarco: Uno.\nmarco: Due.\n'), () => true); r.advance();
    const same = r.replace(mk('## Dialogo: d\nmarco: Uno.\nmarco: Due.\nmarco: Tre.\n')), stayed = !same && r.node.text === 'Due.'; r.advance();
    const next = r.node?.text === 'Tre.'; const r2 = runDialog(mk('## Dialogo: d\nmarco: Uno.\nmarco: Due.\n'), () => true); r2.advance();
    const changed = r2.replace(mk('## Dialogo: d\nmarco: Uno.\nmarco: Due cambiato.\n'));
    check('dialoghi: un dialogo aperto prende le battute nuove senza ricominciare', stayed && next && changed && r2.node.text === 'Due cambiato.', [stayed, next, changed, r2.node.text].join('/')); }
  const warn = console.warn; console.warn = () => {}; const none = await loadTexts(new URL('./non-esiste.md', import.meta.url)); console.warn = warn;
  const bare = studenti.mission(none);
  check('senza il file si gioca lo stesso, e si vede cosa manca', !problems(bare).length && bare.title === '[DA SCRIVERE: titolo]' && bare.dialogues.offerta[0].text === '[DA SCRIVERE: offerta.1]');
  const file = new URL('../lib/story/testi/01-studenti.md', import.meta.url);
  if (existsSync(file)) {
    const real = await loadTexts(file), keys = new Set([...readFileSync(file, 'utf8').matchAll(/^- ([\w.]+)\s*=/gm)].map(m => m[1])), asked = new Set(['lavagna.1', 'lavagna.2']);
    const spy = key => (asked.add(key), real(key)); Object.assign(spy, { has: real.has, keys: real.keys, dialogues: real.dialogues });
    studenti.contacts(spy); studenti.mission(spy);
    check('nel file c’è una riga per ogni testo che il gioco chiede', [...asked].every(k => keys.has(k)), [...asked].filter(k => !keys.has(k)).join(', '));
  }
}

// Run the mission and save rules in CI without starting a browser.
if (process.env.UNIT_ONLY === '1') {
  console.log(failed ? `${failed} prove fallite` : 'tutto bene');
  process.exit(failed ? 1 : 0);
}

// ---------------------------------------------------------------- in the game
const root = fileURLToPath(new URL('..', import.meta.url));
let server = null, url = process.env.URL;
if (!url) {
  const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
  url = `http://127.0.0.1:${port}/`; await new Promise(r => setTimeout(r, 800));
}
const g = await open(url + 'play/', { size: '1280,720' });      // the story, as played
// the city loads more than the 250 files the browser remembers by default: the checks on what was fetched need them all
await g.send('Page.addScriptToEvaluateOnNewDocument', { source: 'performance.setResourceTimingBufferSize(5000)' });
const AT = [20, 20];
const setup = `(async () => { window.b = bologna; window.sleep = ms => new Promise(r => setTimeout(r, ms));
  window.typingNow = () => !!document.querySelector('#mission-talk:not([hidden]) .mt-text span:not(.on)');
  window.dismissTutorial = () => { const d = $('#tutorial-modal'); if (d?.open) { d.querySelector('button')?.click(); return true; } return false; }; setInterval(dismissTutorial, 100);
  window.talkThrough = async (max = 24) => { for (let i = 0; i < max && !$('#mission-talk').hidden; i++) { if (typingNow()) { await raw('Space'); await sleep(80); } await raw('Space'); await sleep(260); } await sleep(300); };
  window.raw = async code => { document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })); };
  window.key = async (code, ms = 250) => { if (code !== 'Escape' && typingNow()) { document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true })); await sleep(220); } const t = document.activeElement || document.body; t.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })); (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); await sleep(ms); };
  window.go = async (x, z, ms = 500) => { b.placePlayer(x, z, 0); await sleep(ms); };
  window.$ = s => document.querySelector(s);
  window.unread = () => b.messages.thread('prova').filter(m => !m.read).length;      // (not the sample conversations' ones)
  window.seen = () => ({ talk: !$('#mission-talk').hidden, hud: $('#mission-hud').hidden ? '' : $('#mission-hud').textContent, act: $('#act').hidden ? '' : $('#act').textContent, menu: !$('#menu').hidden, journal: !$('#journal').hidden });
  window.D = await import('./test/missione-demo.js'); b.setTime(11); return 1; })()`;
const load = async () => { await g.until('window.bologna && bologna.farReady && bologna.bootDone && !!bologna.missions', 300000); await g.evaluate(setup); };
const run = async (name, code) => { try { const r = await g.evaluate(`(async () => { ${code} })()`); check(name, r.ok, r.ok ? '' : JSON.stringify(r.note)); } catch (e) { check(name, false, e.message.split('\n')[0]); } };
const shot = async name => { if (!process.env.SHOTS) return; const { data } = await g.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(`${process.env.SHOTS}/${name}.jpg`, Buffer.from(data, 'base64')); };
const size = async (w, h, mobile) => { await g.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile }); await new Promise(r => setTimeout(r, 900)); };

await load();
// the engine's own checks run with the demo mission only: the story is put aside until its turn
const aside = () => g.evaluate(`(bologna.missions.engine.defs.delete('pm-studenti'), 1)`);
await aside();
await run('senza missioni non si vede niente', `await go(${AT}, 1500); const s = seen(); return { ok: !s.hud && !s.talk && !b.missions.markers.length && !b.missions.active && !!b.messages, note: s };`);
await run('J apre le missioni, J ed Esc le chiudono senza aprire il menu', `await key('KeyJ'); const ok = seen().journal && !seen().menu && !!$('#journal-done li') && !!$('#quickhelp [data-help=journal]'); await key('KeyJ'); const shut = !seen().journal; await key('KeyJ'); await key('Escape'); const closed = !seen().journal && !seen().menu; await key('Escape'); const saves = seen().menu && !!$('#menu-mission-reset').getClientRects().length; await key('Escape'); return { ok: ok && shut && closed && saves, note: seen() };`);
await run('offerta: segnalino e azione', `b.missions.reset(); localStorage.setItem('bologna-muted', '1'); await go(${AT[0]}, ${AT[1] + 1.2});
  const ok = b.missions.register(D.demo([${AT}]), D.CONTACTS); b.missions.addMessage(D.promemoria); await sleep(900);
  return { ok: ok && b.missions.markers[0]?.kind === 'offer' && /Parla \\(prova\\)/.test(seen().act), note: seen() };`);
await run('Esc chiude il dialogo senza decidere e senza aprire il menu', `await key('KeyE', 500); const opened = seen().talk; await key('Escape', 400); const s = seen(); return { ok: opened && !s.talk && !s.menu && !b.missions.active, note: [opened, s] };`);
await run('mentre si parla il giocatore non si muove', `await key('KeyE', 500); const x = b.player.x, z = b.player.z; document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })); await sleep(600); document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
  return { ok: seen().talk && Math.hypot(b.player.x - x, b.player.z - z) < .05, note: b.player.z - z };`);
await shot('dialogo');
await run('rifiutare non avvia niente', `await key('KeyE'); await key('Digit2', 500); return { ok: !seen().talk && !b.missions.active && !b.missions.choice('prova.accettato'), note: seen() };`);
await run('accettare non avvia: la missione aspetta, seguita', `await key('KeyE', 500); await key('Enter'); await key('Digit1', 900); const s = seen(); return { ok: !b.missions.active && b.missions.engine.accepted('prova') && b.missions.engine.follow === 'prova' && b.missions.choice('prova.accettato') === true && /scatole di prova/.test(s.hud) && b.missions.markers[0]?.kind === 'goal', note: s };`);
await run('sul minimappa e mappa c’è il percorso fino a lì', `await sleep(2500); const r = b.nav.goalRoute; return { ok: r?.points?.length > 1 && !b.nav.waypoint, note: r?.points?.length };`);
await run('si avvia andando sul posto; lì le scatole in braccio', `await go(${AT[0]}, ${AT[1] - 3}, 900); const on = b.missions.active === 'prova' && b.missions.step === 'ritiro'; await key('KeyE', 900); const arms = b.camera.children.some(o => o.visible && o.children.some(c => c.userData.show)); return { ok: on && b.missions.items?.n === 3 && b.missions.step === 'via' && arms, note: [b.missions.step, b.missions.items, arms] };`);
await shot('scatole-e-obiettivo');
await run('arrivare in un posto', `await go(${AT[0]}, ${AT[1] - 30}, 900); return { ok: b.missions.step === 'consegna', note: b.missions.step };`);
await run('consegna con scelta, salto nel dialogo e paga', `await go(${AT[0]}, ${AT[1] - 33}, 900); await key('KeyE', 500); await key('Digit2', 500); const jumped = /dopo la seconda/.test($('#mission-talk').textContent); await key('KeyE', 900);
  return { ok: jumped && b.missions.choice('prova.scelta') === 'b' && b.missions.step === 'messaggio' && !b.missions.items && b.missions.earned === 8, note: [jumped, b.missions.step, b.missions.earned] };`);
await run('il messaggio arriva, con avviso', `await sleep(300); return { ok: b.messages.unread === 1 && /Contatto di prova/.test($('#notices')?.textContent || ''), note: [b.messages.unread, $('#notices')?.textContent] };`);

// reload: the city again, the same save
await g.evaluate(`location.reload()`); await new Promise(r => setTimeout(r, 1500)); await load(); await aside();
await run('dopo il ricaricamento si riprende', `await go(${AT[0] + 15}, ${AT[1]}, 800); const before = unread(); b.missions.register(D.demo([${AT}]), D.CONTACTS); b.missions.addMessage(D.promemoria); await sleep(900);
  return { ok: before === 1 && b.missions.active === 'prova' && b.missions.step === 'messaggio' && b.missions.earned === 8, note: [before, b.missions.active, b.missions.step, b.missions.earned] };`);
await run('telefono: app Messaggi con il numero da leggere', `await key('KeyP', 700); const ok = !!$('[data-app="messaggi"] .p-badge'); return { ok, note: $('#phone-app').textContent.slice(0, 80) };`);
await shot('telefono-home');
await run('leggere e rispondere', `$('[data-app="messaggi"]').click(); await sleep(300); const list = /Contatto di prova/.test($('#phone-app').textContent); $('[data-who="prova"]').click(); await sleep(400);
  return { ok: list && unread() === 0 && !!$('[data-reply="1"]') && b.missions.step === 'messaggio', note: [list, unread(), b.missions.step] };`);
await shot('telefono-conversazione');
await run('la risposta vale come scelta e chiude l’obiettivo, e arriva dopo qualche secondo', `$('[data-reply="0"]').click(); await sleep(300); const before = b.missions.choice('prova.risposta') === 1 && b.missions.step === 'fine' && /sta scrivendo/.test($('#phone-app').textContent) && !/ricevuto/.test($('#phone-app').textContent); await sleep(5200); return { ok: before && b.missions.choice('prova.risposta') === 1 && b.missions.step === 'fine' && /ricevuto/.test($('#phone-app').textContent) && !$('[data-reply]'), note: [b.missions.step, $('#phone-app').textContent] };`);
await run('fine: arma, trattenuta, messaggi tra una missione e l’altra', `await key('Escape', 400); await go(${AT}, 1500); await sleep(800);
  return { ok: !b.missions.active && b.missions.done('prova') && b.missions.owns('arma-di-prova') && b.missions.earned === 5.5 && b.messages.thread('prova').some(m => /tra una missione/.test(m.text)) && !seen().hud, note: [b.missions.active, b.missions.step, b.missions.earned, b.messages.thread('prova').map(m => m.text)] };`);
await run('a tempo: scaduto si fallisce e la paga torna indietro', `b.missions.register(D.prova2()); await sleep(300); const ok = b.missions.start('prova-tempo'); await sleep(600); const paid = b.missions.earned, hud = seen().hud; await sleep(3500);
  return { ok: ok && paid === 6.5 && /0:0\\d/.test(hud) && !b.missions.active && b.missions.earned === 5.5, note: [ok, paid, hud, b.missions.active, b.missions.earned] };`);
await run('diario: le missioni fallite compaiono in «Fallite» e si possono riprovare', `await key('KeyJ'); await sleep(250); const sec = !$('#journal-failed-sec').hidden, row = $('#journal-failed [data-mission="prova-tempo"]'), ok = sec && !!row && /Fallita/.test(row.textContent) && /Si può riprovare/.test(row.textContent); await key('KeyJ'); return { ok, note: [sec, row?.textContent] };`);
await run('obiettivo su misura con eventi, scelta che si apre da sola', `b.missions.start('prova-tempo'); await sleep(300); b.bus.emit('prova-evento', {}); b.bus.emit('prova-evento', {}); await sleep(900); return { ok: b.missions.step === 'scelta' && seen().talk, note: [b.missions.step, seen()] };`);
await run('Esc non decide; E riapre; scegliere di fallire', `await key('Escape', 500); const shut = !seen().talk && b.missions.step === 'scelta' && /Decidi/.test(seen().act); await key('KeyE', 500); await key('Digit1', 600); return { ok: shut && !b.missions.active && !b.missions.done('prova-tempo'), note: [shut, b.missions.step] };`);
await run('e riprovare fino in fondo', `b.missions.start('prova-tempo'); await sleep(200); b.bus.emit('prova-evento', {}); b.bus.emit('prova-evento', {}); await sleep(900); await key('Digit2', 600); return { ok: b.missions.done('prova-tempo'), note: b.missions.step };`);
await run('con un portafoglio vero la paga arriva nello zaino', `b.tobacco.state.money = 20; b.missions.register({ id: 'soldi', title: 'Soldi di prova', steps: [{ id: 'a', type: 'custom', tick: () => 'done', do: [{ pay: 2.5 }] }] }); b.missions.start('soldi'); await sleep(600);
  const m = b.tobacco.state.money; b.tobacco.state.money = 300; return { ok: m === 22.5 && b.missions.done('soldi'), note: m };`);
await run('mappa grande: si apre con un segnalino senza errori', `b.missions.register({ id: 'mappa', title: 'Segnalino di prova', start: { at: [${AT[0] + 40}, ${AT[1]}] }, steps: [{ id: 'a', type: 'goto', at: [0, 0] }] }); await sleep(600); await key('KeyM', 1500); return { ok: b.mode === 'fly' && b.missions.markers.length === 1, note: [b.mode, b.missions.markers] };`);
await shot('mappa');
await run('minimappa e scooter: le scatole stanno sul portapacchi', `await key('KeyM', 800); b.missions.register({ id: 'moto', title: 'Scooter di prova', steps: [{ id: 'a', type: 'custom', enter: [{ give: { kind: 'pizza', n: 4 } }], text: 'Obiettivo di prova' }] }); await go(${AT}, 600); b.missions.start('moto'); await sleep(300);
  const { TYPES } = await import('./lib/vehicles.js'); const made = b.spawner.spawn(TYPES.findIndex(t => t.n === 'scooter')); await sleep(600); const v = b.traffic.dropped.at(-1); await go(v.x + 1, v.z, 900); const offered = seen().act; await key('KeyE', 2500);
  const rack = b.scene.children.filter(o => o.userData.show); return { ok: !!b.driver && rack.some(o => o.visible), note: [made, offered, !!b.driver, rack.map(o => o.visible)] };`);
await shot('scooter');
await run('proporre un’attività dal telefono', `b.missions.reset(); b.missions.register(D.giro); b.missions.addContact('prova', D.proposte); await sleep(300); b.phone.openMessages('prova'); await sleep(500); const before = !!$('[data-propose="giro"]') && !$('[data-propose="chiuso"]'); window.ideas = before; return { ok: before, note: $('#phone-app').textContent };`);
await shot('telefono-proposte');
await run('la proposta accettata avvia l’attività', `$('[data-propose="giro"]').click(); await sleep(700); const started = b.missions.active === 'prova-giro' && /sta scrivendo/.test($('#phone-app').textContent); await sleep(5200); const ok = started && /arrivo/.test($('#phone-app').textContent) && !$('[data-propose]'); b.missions.engine.abandon(); b.phone.close(); await sleep(300); return { ok, note: [started, b.missions.active, $('#phone-app').textContent] };`);
await run('chi consegna l’incarico è sul posto, e accettando non sparisce', `b.missions.reset(); b.driver?.leave(); await sleep(400); await go(${AT[0] + 3}, ${AT[1]}, 300); const spawn = b.people.spawn; let who = null;
  b.people.spawn = o => { const h = spawn.call(b.people, o); if (o.seed === .31) who = h; return h; };      // the very handle the layer is given
  b.missions.register({ id: 'gente', title: 'Gente di prova', start: { at: [${AT[0] + 6}, ${AT[1]}], person: { seed: .31, reactive: false } }, steps: [{ id: 'a', type: 'custom' }] }); await sleep(900); const there = !!who?.alive;
  b.missions.start('gente'); await sleep(900); const still = !!who?.alive; await go(${AT[0] + 80}, ${AT[1]}, 2500); const gone = !who?.alive; b.people.spawn = spawn; b.missions.engine.abandon(); return { ok: there && still && gone, note: [there, still, gone] };`);
await run('esportare dal menu scarica un file con la data', `b.missions.reset(); b.missions.register(D.demo([${AT}]), D.CONTACTS); b.missions.start('prova'); b.messages.send({ id: 'f', from: 'prova', text: 'Testo di prova nel file.' }); await key('Escape', 400);
  const make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click; let blob = null, name = ''; URL.createObjectURL = o => { blob = o; return make(o); }; HTMLAnchorElement.prototype.click = function () { if (this.download) name = this.download; else click.call(this); };
  $('#menu-mission-export').click(); URL.createObjectURL = make; HTMLAnchorElement.prototype.click = click; window.saved = await blob.text();
  return { ok: /^bologna3d-salvataggio-\\d{4}-\\d\\d-\\d\\d\\.json$/.test(name) && JSON.parse(window.saved).active === 'prova', note: [name, window.saved.slice(0, 80)] };`);
await run('importare: un file rovinato è rifiutato, i progressi restano', `window.give = async text => { const t = new DataTransfer(); t.items.add(new File([text], 'x.json', { type: 'application/json' })); const f = $('#menu-mission-file'); f.files = t.files; f.dispatchEvent(new Event('change')); await sleep(300); };
  const was = localStorage.getItem('bologna-missioni'); await give('{rotto'); return { ok: /rovinato/.test($('#menu-mission-note').textContent) && $('#menu-mission-ask').hidden && localStorage.getItem('bologna-missioni') === was, note: $('#menu-mission-note').textContent };`);
await run('importare: chiede prima, Annulla ed Esc non toccano nulla', `$('#menu-mission-no'); b.missions.engine.abandon(); const was = localStorage.getItem('bologna-missioni'); await give(window.saved); const asked = !$('#menu-mission-ask').hidden; $('#menu-mission-no').click(); const kept = localStorage.getItem('bologna-missioni') === was;
  await give(window.saved); await key('Escape', 400); const shut = !seen().menu; await key('Escape', 400); const gone = $('#menu-mission-ask').hidden && !b.missions.active; return { ok: asked && kept && shut && gone, note: [asked, kept, shut, gone] };`);
await run('importare: confermando si torna dove si era', `await give(window.saved); $('#menu-mission-yes').scrollIntoView({ block: 'center' }); await sleep(100); window.asked = 1; return { ok: !$('#menu-mission-ask').hidden, note: '' };`);
await shot('menu-importa');
await run('e la missione riprende, con i messaggi', `$('#menu-mission-yes').click(); await key('Escape', 500); return { ok: b.missions.active === 'prova' && b.missions.step === 'ritiro' && b.messages.thread('prova').some(m => /nel file/.test(m.text)) && !seen().menu, note: [b.missions.active, b.missions.step] };`);
await run('azzerare dal menu, in due passi, senza toccare il resto', `b.driver?.leave(); await sleep(300); await key('Escape', 400); const r = $('#menu-mission-reset'); r.click(); const still = !!localStorage.getItem('bologna-missioni'); r.click(); await sleep(300);
  const ok = still && !localStorage.getItem('bologna-missioni') && !b.missions.done('prova') && !b.messages.thread('prova').length && !b.missions.earned && b.tobacco.state.money === 300 && localStorage.getItem('bologna-muted') === '1' && !!localStorage.getItem('bologna-smoke'); await key('Escape', 300); return { ok, note: [still, localStorage.getItem('bologna-missioni')] };`);

// a phone: touch only
await size(390, 844, true);
await run('telefono piccolo: i pulsanti del salvataggio stanno nel menu', `await key('Escape', 400); $('#menu-mission-export').scrollIntoView({ block: 'center' }); await sleep(200); const p = $('#menu-panel').getBoundingClientRect(), ok = ['#menu-mission-export', '#menu-mission-import', '#menu-mission-reset'].every(s => { const r = $(s).getBoundingClientRect(); return r.width && r.left >= p.left && r.right <= p.right; }); window.menuOk = ok; return { ok, note: '' };`);
await shot('telefonino-menu');
await g.evaluate(`(async () => { await key('Escape', 400); return 1; })()`);
await run('telefono piccolo: offerta, dialogo a tocco, obiettivo', `b.missions.reset(); await go(${AT[0]}, ${AT[1] + 1.2}, 900); $('#act button')?.click(); await sleep(500); const box = $('#mission-talk .mt-box').getBoundingClientRect();
  const fit = box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight; return { ok: seen().talk && fit, note: [seen(), box.left, box.right, innerWidth] };`);
await shot('telefonino-dialogo');
await run('telefono piccolo: si accetta toccando', `for (let i = 0; i < 8 && !$('#mission-talk').hidden; i++) { $('#mission-talk .mt-choices button').click(); await sleep(260); } await sleep(700); const h = $('#mission-hud').getBoundingClientRect(), hit = s => { const r = $(s)?.getBoundingClientRect(); return !!r && !!r.width && getComputedStyle($(s)).opacity !== '0' && r.left < h.right && r.right > h.left && r.top < h.bottom && r.bottom > h.top; };
  const over = ['#quickhelp', '#street-now', '#tobacco-hud', '#minimap', '#poi-menu'].filter(hit); return { ok: b.missions.engine.accepted('prova') && !over.length && h.width > 0, note: [b.missions.active, over] };`);
await shot('telefonino-obiettivo');
await run('telefono piccolo: messaggi', `b.messages.send({ id: 'x', from: 'prova', text: 'Messaggio di prova piuttosto lungo, per vedere che va a capo come si deve nella conversazione.', replies: [{ text: 'Risposta di prova uno' }, { text: 'Risposta di prova due' }] }); await sleep(600); b.phone.openMessages('prova'); await sleep(600); return { ok: !!$('[data-reply]'), note: '' };`);
await shot('telefonino-messaggi');

// ---------------------------------------------------------------- mission 1 of the story, from a fresh start
await size(1280, 720);
// (the changelog seen is kept: otherwise it opens by itself, with the city paused behind it)
await g.evaluate(`(window.seenLog = localStorage.getItem('bologna-version'), localStorage.clear(), localStorage.setItem('bologna-version', window.seenLog), localStorage.setItem('bologna-muted', '1'), localStorage.setItem('bologna-smoke', JSON.stringify({ money: 50, papers: 3 })),
  localStorage.setItem('bologna-missioni', JSON.stringify({ v: 1, threads: { anna: [{ ref: 'demo-anna', text: 'prova' }] } })), location.reload())`); await new Promise(r => setTimeout(r, 1500)); await load();
const story = `window.P = b.pizzamafia; window.S = await import('./lib/story/studenti.js'); window.T = (await import('./lib/story/index.js')).TEXTS.studenti; window.spot = k => P.spot(k);
  window.to = async (k, ms = 900) => go(...spot(k), ms); window.has = f => performance.getEntriesByType('resource').some(e => e.name.includes(f));
  window.say = async (...codes) => { for (const c of codes) await key(c, 450); };
  window.scooter = () => b.traffic.dropped.filter(v => v.model === 'food-delivery-scooter' && !v.burnt);
  b.setTime(12); return 1;`;
const tell = () => g.evaluate(`(async () => { ${story} })()`); await tell();
await run('i messaggi di prova spariscono da soli, e si parte con 300 €', `return { ok: !b.messages.thread('anna').length && b.tobacco.state.money === 300 && /300,00/.test($('#tobacco-hud').textContent), note: [b.messages.thread('anna').length, b.tobacco.state.money] };`);
await run('lontano dalla pizzeria i due personaggi non sono scaricati', `await go(-37, -94, 2000); return { ok: !has('Business_Male_04') && !has('Female_Adult_13') && b.missions.markers[0]?.kind === 'offer', note: b.missions.markers };`);
await run('in pizzeria ci sono Marco e Silvia', `await to('boss', 6000); const chars = b.people.list.filter(p => ['shirt', 'tee'].includes(p.oname) && p.script && !p.flags && Math.hypot(p.x - spot('boss')[0], p.z - spot('boss')[1]) < 6).length;
  return { ok: has('Business_Male_04.glb') && has('Female_Adult_13.glb') && chars === 2 && !scooter().length && seen().act.includes(T('offerta.tasto')), note: [chars, scooter().length, seen().act] };`);
// ---------------------------------------------------------------- what one sees while somebody talks (lib/talk.js)
// throwaway words, put in by the test only: the story's are the author's
const LONG = 'Testo di prova lungo abbastanza da vedere le lettere che scorrono una per una, la bocca che si muove e le mani che gesticolano. Ancora un poco di testo di prova, per avere il tempo di guardare.';
await g.evaluate(`(async () => { window.K = (await import('./lib/people-pose.js')).K; const d = b.missions.engine.defs.get('pm-studenti').dialogues;
  for (const n of [...d.offerta, ...d.banco, ...d.primo, ...d.secondo]) { n.text = ${JSON.stringify(LONG)}; (n.choices || []).forEach((c, i) => c.text = 'Scelta di prova ' + (i + 1)); }
  window.eyeAt = () => { const c = b.camera.position; return [c.x, c.y, c.z]; };
  window.watch = async ms => { const s = b.shot.speaker, out = { mouth: 0, lo: Array(4).fill(9), hi: Array(4).fill(-9) }; for (let t = 0; t < ms; t += 60) { out.mouth = Math.max(out.mouth, b.shot.mouth); [K.aRp, K.aRe, K.aLp, K.aLe].forEach((k, i) => { out.lo[i] = Math.min(out.lo[i], s.pose[k]); out.hi[i] = Math.max(out.hi[i], s.pose[k]); }); await sleep(60); } out.hands = Math.max(...out.hi.map((h, i) => h - out.lo[i])); return out; };
  return 1; })()`);
await run('il testo scorre lettera per lettera; un tasto lo completa, il successivo va avanti', `await raw('KeyE'); await sleep(700); const n = () => document.querySelectorAll('#mission-talk .mt-text span.on').length, all = () => document.querySelectorAll('#mission-talk .mt-text span').length;
  const a = n(); await sleep(400); const c = n(), more = c > a && c < all(); await raw('Space'); await sleep(100); const full = n() === all(), line = b.shot.speaker?.id; await sleep(250); await raw('Space'); await sleep(200); const next = n() < all();
  return { ok: more && full && next, note: [a, c, all(), full, next] };`);
await run('primo piano su Marco: la camera va al suo volto, lui guarda il giocatore e gesticola muovendo la bocca', `await sleep(900); const s = b.shot.speaker, w = await watch(1500), P = b.player;
  const facing = Math.abs(Math.atan2(Math.sin(Math.atan2(s.x - P.x, s.z - P.z) - s.yaw), Math.cos(Math.atan2(s.x - P.x, s.z - P.z) - s.yaw)));
  return { ok: b.shot.weight === 1 && !!s && Math.hypot(s.x - spot('marco')[0], s.z - spot('marco')[1]) < .4 && facing < .3 && w.mouth > .3 && w.hands > .25 && b.shot.speaker === s, note: [b.shot.weight, facing, w.mouth, w.hands] };`);
await shot('talk-marco');
await run('finita la riga la bocca si chiude e le mani si calmano', `if (typingNow()) await raw('Space'); await sleep(900); return { ok: b.shot.mouth < .02 && !typingNow(), note: b.shot.mouth };`);
await shot('talk-marco-fine');
await run('la camera del gioco non cambia: il primo piano c’è solo mentre si disegna', `const P = b.player, [x, y, z] = eyeAt(); return { ok: Math.hypot(x - P.x, z - P.z) < .05, note: [x, z, P.x, P.z] };`);
await run('Esc: la camera torna alla visuale e Marco al suo posto', `await raw('Escape'); await sleep(200); const mid = b.shot.weight; await sleep(800); const busy = b.people.list.some(p => p.actor);
  return { ok: !seen().talk && !seen().menu && mid > 0 && mid < 1 && b.shot.weight === 0 && !busy && !b.shot.speaker, note: [mid, b.shot.weight, busy] };`);
await run('passandogli accanto Marco segue con la testa', `const [mx, mz] = spot('marco'); const at = async dx => { const P = [spot('boss')[0] + dx, spot('boss')[1]]; await go(...P, 900); const m = b.people.list.find(p => Math.hypot(p.x - mx, p.z - mz) < .4); return m.pose[K.turn]; };
  const l = await at(-.9), r = await at(.9); await to('boss', 600); return { ok: Math.abs(l - r) > .25 && Math.abs(l) < 1.2 && Math.abs(r) < 1.2, note: [l, r] };`);
await run('rifiutare, poi accettare: non parte, aspetta in diario', `await say('KeyE', 'Space', 'Space', 'Digit2'); const no = !b.missions.engine.accepted('pm-studenti'); await say('KeyE', 'Space', 'Space', 'Digit1'); await say('KeyJ'); const row = $('#journal-waiting [data-mission="pm-studenti"]')?.textContent || ''; await say('KeyJ');
  return { ok: no && !b.missions.active && b.missions.engine.accepted('pm-studenti') && b.missions.engine.follow === 'pm-studenti' && row.includes(T('titolo')) && row.includes('Non seguire') && !scooter().length, note: [no, row] };`);
await run('diario: dettaglio della missione accettata e scheda missione con la «i»', `await say('KeyJ'); await sleep(200); const row = $('#journal-waiting [data-mission="pm-studenti"]'), sel = row?.classList.contains('selected'), status = $('#journal-detail-status').textContent, meta = $('#journal-detail-meta').textContent, req = $('#journal-requirements').textContent;
  const detail = $('#menu-mission-name').textContent; row.querySelector('[data-info="pm-studenti"]').click(); await sleep(300); const sheetOpen = !$('#journal-sheet').hidden, secs = [...$('#journal-sheet-body').querySelectorAll('h3')].map(e => e.textContent), expl = $('#journal-sheet-body').textContent;
  await say('Escape'); const onlySheet = $('#journal-sheet').hidden && b.journal.isOpen; await say('Escape');
  return { ok: sel && status === 'Accettata in attesa' && /Marco/.test(meta) && /Per avviarla/.test(req) && detail === T('titolo') + ' (1961)' && sheetOpen && secs.join('|') === 'Spiegazione|Stato e obiettivi|Ricompense|Prerequisiti e note|Documenti trovati' && expl.includes('Pizza Mafia') && expl.includes(T('banco.obiettivo')) && onlySheet && !b.journal.isOpen && !seen().menu, note: [sel, status, meta, detail, sheetOpen, secs, onlySheet] };`);
await g.evaluate(`(async () => { b.placePlayer(spot('boss')[0], spot('boss')[1] - 1.2, Math.PI); await sleep(1500); return 1; })()`); await shot('pm-marco');
await run('andando al banco parte; J la mostra in corso, con lo scooter fuori', `await to('counter', 3000); const on = b.missions.active === 'pm-studenti' && b.missions.step === 'banco'; await say('KeyJ'); const name = $('#menu-mission-name').textContent, goal = $('#journal-goal').textContent; $('#menu-mission-follow').click(); await sleep(400); const off = b.missions.engine.follow === null && !b.missions.markers.some(m => m.kind === 'goal'); $('#menu-mission-follow').click(); await sleep(400); await say('KeyJ');
  return { ok: on && name === T('titolo') + ' (1961)' && goal === T('banco.obiettivo') && off && b.missions.engine.follow === 'pm-studenti' && scooter().length === 1, note: [on, name, goal, off, scooter().length] };`);
await run('lo scooter è accanto al locale, fuori dai muri', `const v = scooter()[0]; const free = [-1, 0, 1].every(k => b.geo.free(v.x - Math.sin(v.yaw) * k * v.hl, v.z - Math.cos(v.yaw) * k * v.hl, v.hw)); return { ok: free && Math.hypot(v.x - P.door[0], v.z - P.door[1]) < 8, note: [free, v.x, v.z, P.door] };`);
await run('Silvia parla: il primo piano è su di lei, e le scatole in mano non si vedono', `await to('counter', 600); await raw('KeyE'); await sleep(1500); const s = b.shot.speaker, w = await watch(900);
  const her = !!s && Math.hypot(s.x - spot('silvia')[0], s.z - spot('silvia')[1]) < .4; return { ok: her && b.shot.weight === 1 && w.mouth > .3 && w.hands > .2, note: [her, b.shot.weight, w.mouth, w.hands] };`);
await shot('talk-silvia');
await size(390, 844, true); await run('telefono piccolo: riquadro grande e dentro lo schermo', `await sleep(300); if (typingNow()) await raw('Space'); await sleep(300); await raw('Space'); await sleep(2500); if (typingNow()) await raw('Space'); await sleep(300); await raw('Space'); await sleep(2500); if (typingNow()) await raw('Space'); await sleep(900);
  const r = $('#mission-talk .mt-box').getBoundingClientRect(), f = parseFloat(getComputedStyle($('#mission-talk .mt-text')).fontSize); return { ok: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top > innerHeight * .3 && f >= 20, note: [r.top, r.bottom, f] };`);
await shot('talk-telefonino');
await size(1280, 720); await g.evaluate(`(async () => { await key('Escape', 900); return 1; })()`);
await run('Silvia al banco: tre pizze in braccio', `await key('KeyE', 500); await talkThrough(); return { ok: b.missions.step === 'mezzo' && b.missions.items?.n === 3 && b.missions.choice('pm.silvia') === true, note: [b.missions.step, b.missions.items, seen()] };`);
await g.evaluate(`(async () => { const [x, z] = spot('counter'), [a, c] = spot('silvia'); b.placePlayer(x, z - .3, Math.atan2(x - a, z - c)); await sleep(1500); return 1; })()`); await shot('pm-silvia-pizze');
await run('salendo sullo scooter con le pizze si accendono le tre consegne e il tempo, senza percorso', `await to('scooter', 3000); const v = scooter()[0]; await go(v.x, v.z - 1, 900); await key('KeyE', 3000); const on = b.traffic.driving?.v === v;
  const m = b.missions.markers.filter(m => m.kind === 'goal'); return { ok: on && b.missions.step === 'giro' && m.length === 3 && !b.nav.goalRoute && b.missions.engine.left > 285 && /3 da consegnare · [45]:\\d\\d/.test(seen().hud), note: [on, b.missions.step, m.length, !!b.nav.goalRoute, seen().hud] };`);
await shot('pm-giro');
await run('nei punti di interesse c’è «Missioni», con le tre consegne', `await say('KeyM'); await sleep(1500); $('#poi-toggle').click(); const row = $('[aria-label="Elenco Missioni"]'); row.click(); await sleep(400); const list = row.closest('.poi-row').nextElementSibling.textContent;
  return { ok: !row.closest('.poi-row').hidden && ['porta1', 'porta2', 'porta3'].every(k => list.includes(T(k + '.obiettivo'))), note: list };`);
await shot('pm-mappa-missioni');
await g.evaluate(`(async () => { $('#poi-toggle').click(); await key('KeyM', 1200); b.driver?.leave(); await sleep(1500); return 1; })()`);
const atDoor = k => g.evaluate(`(async () => { b.setTime(13); const D = S.DOORS.${k}; const [x, z] = D.at, [a, c] = D.person; b.placePlayer(x + (x - a) * .8, z + (z - c) * .8, Math.atan2(x - a, z - c)); await sleep(5000); b.placePlayer(x, z, Math.atan2(x - a, z - c)); await sleep(1500); return 1; })()`);
const customer = k => `const [a, c] = S.DOORS.${k}.person, there = b.people.list.some(p => p.on && Math.hypot(p.x - a, p.z - c) < .5)`;
await atDoor('maggiore'); await shot('pm-porta-maggiore');
await run('chi aspetta la consegna è immortale: né danni, né urti, né panico', `const [a, c] = S.DOORS.maggiore.person, p = b.people.list.find(p => p.on && Math.hypot(p.x - a, p.z - c) < .5); if (!p) return { ok: false, note: 'nessuno' };
  const hp = p.hp, hurt = b.people.hurt(p, 500, 1, 0); b.people.hitByVehicle(a, c, 0, 14, 0, 2); b.people.panic(a, c, 6); await sleep(1500);
  return { ok: p.immortal && !hurt && p.hp === hp && p.state !== 'fall' && !(p.fleeT > 0) && Math.hypot(p.x - a, p.z - c) < .5, note: [p.immortal, hurt, p.state, p.fleeT] };`);
await run('con le pizze in mano non si fa nient’altro', `b.food.add('margherita'); await key('KeyP', 400); b.phone.open(); await sleep(300); const phone = b.phone.isOpen; await key('Digit1', 400);
  return { ok: b.handsBusy === true && !phone && !b.weapons?.drawn && !b.food.held && !b.food.hold('margherita'), note: [b.handsBusy, phone, b.weapons?.drawn, b.food.held] };`);
await run('al portone: primo piano sul cliente, senza muri in mezzo', `await raw('KeyE'); await sleep(1500); const s = b.shot.speaker, w = await watch(900); const [a, c] = S.DOORS.maggiore.person;
  return { ok: !!s && Math.hypot(s.x - a, s.z - c) < .5 && b.shot.weight === 1 && w.mouth > .3 && w.hands > .1, note: [b.shot.weight, w.mouth, w.hands] };`);
await shot('talk-porta');
await g.evaluate(`(async () => { await key('Escape', 900); return 1; })()`);
await run('in Strada Maggiore il cliente è al portone; mentre si parla il tempo è fermo', `${customer('maggiore')}; const act = seen().act.includes(T('porta.tasto')); await say('KeyE'); const was = b.missions.engine.left; await sleep(2500); const still = b.missions.engine.left === was; await talkThrough();
  return { ok: there && act && still && b.missions.step === 'giro' && b.missions.items?.n === 2 && b.missions.engine.stops.length === 2, note: [there, act, still, b.missions.items, b.missions.engine.stops.length] };`);
await shot('pm-consegnata');

// half way: the page is loaded again
const before = await g.evaluate(`bologna.missions.engine.left`);
await g.evaluate(`location.reload()`); await new Promise(r => setTimeout(r, 1500)); await load(); await tell();
await run('ricaricando a metà: due consegne, due pizze, stesso tempo, soldi e scelte', `await sleep(300); const left = b.missions.engine.left; return { ok: b.missions.active === 'pm-studenti' && b.missions.step === 'giro' && b.missions.engine.stops.length === 2 && b.missions.items?.n === 2 && b.tobacco.state.money === 300 && b.missions.choice('pm.silvia') === true && left < ${before} + 6 && left > ${before} - 40, note: [left, ${before}, b.missions.items] };`);
await run('un urto con lo scooter viene ricordato, e sforare non fa fallire', `await to('scooter', 3000); const made = b.spawner.spawn((await import('./lib/vehicles.js')).TYPES.findIndex(t => t.n === 'scooter')); await sleep(900); const v = b.traffic.dropped.at(-1); await go(v.x + 1, v.z, 900); b.phoneMusic.stop(); await key('KeyE', 3000); const on = b.traffic.driving?.v === v, music = b.phoneMusic.radio && !b.handsBusy; b.bus.emit('crash', { speed: 8, vehicle: v }); await sleep(200);
  b.missions.engine.update(400); await sleep(600); const hud = seen().hud; b.driver?.leave(); await sleep(1500); return { ok: on && music && b.missions.active === 'pm-studenti' && /in ritardo/.test(hud), note: [on, music, hud] };`);
await atDoor('torleone'); await shot('pm-porta-torleone');
await run('via Torleone, con la protesta per i cartoni', `${customer('torleone')}; await key('KeyE', 350); const t = $('#mission-talk').textContent; await talkThrough(); return { ok: there && t.includes(T('porta3.ammaccati')) && b.missions.engine.stops.length === 1, note: [there, t, b.missions.engine.stops.length] };`);
await atDoor('zamboni'); await shot('pm-porta-zamboni');
await run('via Zamboni per ultima: poi si torna da Marco', `${customer('zamboni')}; await key('KeyE', 400); await talkThrough(); await sleep(600); return { ok: there && b.missions.step === 'cassa' && !b.missions.items && b.missions.markers.filter(m => m.kind === 'goal').length === 1, note: [there, b.missions.step, b.missions.items] };`);
await run('da Marco dopo aver sforato: missione compiuta, nessuna paga, l’altro discorso', `b.setTime(14); await to('boss', 6000); await key('KeyE', 350); const t = $('#mission-talk').textContent; await talkThrough();
  return { ok: t.includes(T('cassa.tardi.1')) && b.missions.done('pm-studenti') && !b.missions.active && b.tobacco.state.money === 300 && !b.missions.earned && !document.querySelector('.reward'), note: [t, b.tobacco.state.money, b.missions.earned] };`);
// and on time: the same mission again, from the till
await run('in tempo: 30 €, che salgono sullo schermo', `const m = b.missions.engine; b.missions.reset(); b.setTime(12); await to('boss', 3000); m.accept('pm-studenti'); await to('counter', 1500); m.start('pm-studenti'); m.api.apply({ set: { 'pm.marco': true, 'pm.silvia': true } }); await sleep(300); m.finish(); await sleep(600); for (let i = 0; i < 6 && b.missions.step !== 'cassa'; i++) { m.finish(); await sleep(600); }
  await to('boss', 6000); await key('KeyE', 350); const t = $('#mission-talk').textContent; let rise = ''; for (let i = 0; i < 30 && seen().talk; i++) { if (typingNow()) { await raw('Space'); await sleep(60); } await raw('Space'); await sleep(220); rise ||= document.querySelector('.reward')?.textContent || ''; } await sleep(400); rise ||= document.querySelector('.reward')?.textContent || '';
  return { ok: t.includes(T('cassa.1')) && !t.includes(T('cassa.tardi.1')) && b.missions.done('pm-studenti') && b.tobacco.state.money === 330 && b.missions.earned === 30 && rise === '+€30' && /330,00/.test($('#tobacco-hud').textContent), note: [t, rise, b.tobacco.state.money, b.missions.step] };`);
await shot('pm-pagato');
await run('arriva il messaggio di Marco, con la sua faccia', `await sleep(300); b.phone.openMessages(); await sleep(500); const img = $('#phone-app [data-who="marco"] .p-who img'); await img?.decode(); return { ok: !!img && img.naturalWidth > 0, note: $('#phone-app').textContent.slice(0, 120) };`);
await shot('pm-messaggi');
await run('la risposta è salvata', `$('[data-who="marco"]').click(); await sleep(400); $('[data-reply="0"]').click(); await sleep(400); return { ok: b.missions.choice('pm.risposta1') === 'grazie' && /pm\.risposta1/.test(localStorage.getItem('bologna-missioni')), note: b.missions.choice('pm.risposta1') };`);
await shot('pm-conversazione');

// ---------------------------------------------------------------- Marco's office and the notes
await g.evaluate(`(async () => { b.phone.close(); b.setTime(14); window.at = async (x, z, tx, tz, ms = 1800) => { const [a, c] = P.at(x, z), [d, e] = P.at(tx, tz); b.placePlayer(a, c, Math.atan2(a - d, c - e)); await sleep(ms); };
  window.sheet = () => !$('#note').hidden; window.label = () => b.actions.map(f => f()).filter(Boolean).map(a => a.label).join(' | '); await at(.3, -2.2, 2.4, -6, 3000); return 1; })()`);
await shot('pm-ufficio-porta');
await run('dal locale si arriva a piedi in ufficio e alla scrivania', `let [x, z] = P.at(2.4, -2); const left = []; for (const [lx, lz] of [[2.4, -5.2], [2.4, -6.8], [-.9, -7.6], [-2.6, -7.7]]) { const [tx, tz] = P.at(lx, lz); for (let i = 0; i < 200 && Math.hypot(tx - x, tz - z) > .08; i++) { const d = Math.hypot(tx - x, tz - z), st = Math.min(.08, d), r = b.geo.move(x, z, (tx - x) / d * st, (tz - z) / d * st, .3); if (Array.isArray(r)) [x, z] = r; else ({ x, z } = r); } left.push(+Math.hypot(tx - x, tz - z).toFixed(2)); }
  const [wx, wz] = P.at(-1.5, -5.2), [ox, oz] = P.at(-1.5, -7); let [u, w] = [wx, wz]; for (let i = 0; i < 40; i++) { const r = b.geo.move(u, w, (ox - wx) / 30, (oz - wz) / 30, .3); if (Array.isArray(r)) [u, w] = r; else ({ x: u, z: w } = r); }
  return { ok: left.every(d => d < .2) && P.to(u, w)[1] > -6.1, note: [left, P.to(u, w)] };`);
await g.evaluate(`(async () => { await at(-.9, -6.6, -.9, -9, 2500); return 1; })()`); await shot('pm-ufficio');
await run('prima della prima nota il diario non ne parla', `await say('KeyJ'); const n = $('#journal .journal-notes'); await say('KeyJ'); return { ok: !n, note: n?.textContent };`);
await run('E legge il foglio davanti; Esc lo chiude senza aprire il menu', `await at(-1.75, -7.6, -1.75, -8.45); const offer = label(); await say('KeyE'); const open = sheet(), title = $('#note h2').textContent, text = $('#note .note-body').textContent; await say('Escape');
  return { ok: offer.includes(T('nota.banca.titolo')) && open && title === T('nota.banca.titolo') && /DA SCRIVERE: nota\\.banca\\.1|\\S/.test(text) && !sheet() && !seen().menu, note: [offer, open, title, text, seen().menu] };`);
await run('la lettera resta chiusa finché mancano le altre', `await at(-.15, -7.6, -.15, -8.45); const l = label(); return { ok: !l.includes(T('nota.lettera.titolo')) && !b.missions.notes.available(b.missions.notes.defs.get('pm-lettera')), note: l };`);
await g.evaluate(`(async () => { await at(-.95, -7.6, -.95, -8.45); await say('KeyE', 'Escape'); await at(-2.6, -7.7, -3.52, -7.7); await say('KeyE'); return 1; })()`); await shot('pm-nota-foto');
await run('volantino, foto e bonifico si leggono dove sono', `const photo = sheet() && !!$('#note canvas'); await say('Escape'); await at(2.6, -3.35, 3.5, -3.35); await say('KeyE'); const slip = sheet() && $('#note h2').textContent; await say('Escape');
  const got = ['pm-volantino', 'pm-foto', 'pm-bonifico'].map(id => b.missions.notes.found(id)); return { ok: photo && slip === T('nota.bonifico.titolo') && got.every(Boolean), note: [photo, slip, got] };`);
await run('trovate le quattro, la lettera si apre', `await at(-.15, -7.6, -.15, -8.45); await say('KeyE'); const ok = sheet() && $('#note h2').textContent === T('nota.lettera.titolo'); await say('Escape'); return { ok: ok && b.missions.notes.found('pm-lettera'), note: label() };`);
await run('dal diario, sotto la missione completata, si rileggono; Esc chiude prima il foglio', `await say('KeyJ'); const box = $('#journal-done .journal-notes'), n = box?.querySelectorAll('button').length; box?.querySelector('[data-note="pm-banca"]').click(); await sleep(400); const open = sheet(); await say('Escape'); const still = !sheet() && b.journal.isOpen; await say('Escape');
  return { ok: n === 5 && /Note 5 di 5/.test(box.textContent) && open && still && !b.journal.isOpen && !seen().menu, note: [n, box?.textContent, open, still] };`);
await size(390, 844, true); await g.evaluate(`(async () => { b.journal.open(); await sleep(600); return 1; })()`); await shot('pm-telefonino-note');
await run('sul telefonino il foglio sta nello schermo e si chiude col dito', `$('#journal-done [data-note="pm-foto"]').click(); await sleep(500); const r = $('#note .note-box').getBoundingClientRect(); return { ok: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, note: [r.left, r.right, r.bottom] };`);
await shot('pm-telefonino-foto');
await run('il tasto × chiude il foglio', `$('#note button').click(); await sleep(400); const ok = !sheet() && b.journal.isOpen; b.journal.close(); return { ok, note: sheet() };`);
await run('scheda missione: i cinque documenti trovati si rileggono da lì', `await say('KeyJ'); await sleep(300); const row = $('#journal-done [data-mission="pm-studenti"]'); row.querySelector('.j-row-main').click(); await sleep(200); row.querySelector('[data-info="pm-studenti"]').click(); await sleep(300); const box = $('#journal-sheet .journal-notes'), n = box?.querySelectorAll('button').length; box?.querySelector('[data-note="pm-foto"]').click(); await sleep(400); const open = sheet() && !!$('#note canvas'); await say('Escape'); const stillSheet = !$('#journal-sheet').hidden && b.journal.isOpen && !sheet(); await say('Escape'); const onlyJournal = $('#journal-sheet').hidden && b.journal.isOpen; await say('Escape'); return { ok: n === 5 && /Note 5 di 5/.test(box.textContent) && open && stillSheet && onlyJournal && !b.journal.isOpen, note: [n, open, stillSheet, onlyJournal] };`);

await run('sul telefonino il diario sta nello schermo e il dettaglio si apre e si chiude', `b.journal.open(); await sleep(500); const box = $('#journal-box').getBoundingClientRect(), inside = box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1 && box.bottom <= innerHeight + 1 && $('#journal-box').scrollWidth <= $('#journal-box').clientWidth + 1;
  const row = $('#journal-done [data-mission="pm-studenti"] .j-row-main'); row.click(); await sleep(300); const detail = $('#journal-box').classList.contains('detail-open') && !!$('#journal-detail-back').getClientRects().length && $('#menu-mission-name').textContent === T('titolo') + ' (1961)';
  $('#journal-detail-back').click(); await sleep(250); const back = !$('#journal-box').classList.contains('detail-open'); b.journal.close(); return { ok: inside && detail && back, note: [inside, detail, back, box.left, box.right, box.top, box.bottom] };`);
await size(1280, 720);
await g.evaluate(`location.reload()`); await new Promise(r => setTimeout(r, 1500)); await load(); await tell();
await run('ricaricando le note restano', `await sleep(300); return { ok: b.missions.notes.of('pm-studenti').found.length === 5, note: b.missions.notes.of('pm-studenti').found.length };`);
await run('rubrica: Marco e Silvia con le loro facce', `b.phone.close(); await sleep(300); await key('KeyP', 500); $('[data-app="contatti"]').click(); await sleep(500); const imgs = [...document.querySelectorAll('#phone-app [data-contact] img')]; await Promise.all(imgs.map(i => i.decode()));
  return { ok: imgs.length === 2 && imgs.every(i => i.naturalWidth > 0), note: $('#phone-app').textContent };`);
await shot('pm-contatti');
await size(390, 844, true); await shot('pm-telefonino-contatti');
await run('telefono piccolo: la rubrica ci sta, e da lì si scrive', `const r = $('[data-contact="silvia"]').getBoundingClientRect(); $('[data-contact="silvia"]').click(); await sleep(500); window.th = $('#phone-app').textContent; return { ok: r.width > 200 && r.right <= innerWidth && /Silvia/.test(window.th) && !!$('#phone-app .p-head .p-who img'), note: [r.width, window.th] };`);
await run('telefono piccolo: messaggi', `b.phone.openMessages(); await sleep(500); return { ok: !!$('[data-who="marco"] img'), note: '' };`);
await shot('pm-telefonino-messaggi');
await g.evaluate(`(bologna.phone.close(), 1)`); await size(1280, 720);
await run('J: la missione risulta completata', `await key('KeyJ', 500); const t = $('#journal-done').textContent; await key('KeyJ'); return { ok: t.includes(T('titolo')), note: t };`);
await run('esporta, azzera, importa: missione e soldi tornano', `const make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click; let blob = null; URL.createObjectURL = o => { blob = o; return make(o); }; HTMLAnchorElement.prototype.click = function () { if (!this.download) click.call(this); };
  await key('Escape', 400); $('#menu-mission-export').click(); URL.createObjectURL = make; HTMLAnchorElement.prototype.click = click; const text = await blob.text();
  const chats = () => JSON.stringify(Object.entries(JSON.parse(localStorage.getItem('bologna-missioni') || '{}').threads || {}).map(([k, v]) => [k, v])), before = chats();
  b.missions.reset(); const fresh = b.tobacco.state.money === 300 && !b.missions.done('pm-studenti') && !chats().includes('"text"');
  const t = new DataTransfer(); t.items.add(new File([text], 'x.json', { type: 'application/json' })); const f = $('#menu-mission-file'); f.files = t.files; f.dispatchEvent(new Event('change')); await sleep(400); $('#menu-mission-yes').click(); await sleep(300); await key('Escape', 400);
  return { ok: JSON.parse(text).wallet === 330 && fresh && b.missions.done('pm-studenti') && b.tobacco.state.money === 330 && before.includes('marco') && chats() === before, note: [JSON.parse(text).wallet, fresh, b.tobacco.state.money, before.length, chats().length] };`);
await run('senza abbastanza soldi si rifiuta, anche se si ha già la stessa cosa nello zaino', `const had = b.tobacco.state.money; b.food.add('pizza'); b.tobacco.state.money = 1; b.setTime(14); await to('counter', 1200); b.actions.map(f => f()).find(a => a && /^Ordina/.test(a.label))?.run(); await sleep(500); const btn = [...document.querySelectorAll('button')].find(x => x.textContent === 'Ordina' && x.getClientRects().length); btn?.click(); await sleep(300);
  const t = document.body.textContent; await say('Escape'); const ok = !!btn && /Non hai abbastanza soldi/.test(t) && !/Trancio di margherita: ecco a te/.test(t) && b.tobacco.state.money === 1; b.tobacco.state.money = had; return { ok, note: [!!btn, b.tobacco.state.money] };`);
await run('lasciata a metà si può rifare, senza paga, con lo scooter di nuovo al suo posto', `b.missions.reset(); b.setTime(12); await to('boss', 4000); await say('KeyE', 'Space', 'Space', 'Digit1'); await to('counter', 3000); const v = scooter()[0]; const at = spot('scooter');
  b.missions.engine.abandon(); await sleep(600); const offered = !b.missions.active && b.missions.markers[0]?.kind === 'offer' && b.tobacco.state.money === 300;
  v.x += 60; b.traffic.sync(v); await to('boss', 1500); await say('KeyE', 'Space', 'Space', 'Digit1'); await to('counter', 3000);
  const near = scooter().filter(s => Math.hypot(s.x - at[0], s.z - at[1]) < 3).length; return { ok: offered && b.missions.active === 'pm-studenti' && near === 1, note: [offered, b.missions.active, near, scooter().map(s => [s.x, s.z])] };`);

const errors = g.errors.filter(e => !/tobacconists placed/.test(e));
check('nessun errore in console', !errors.length, errors.slice(0, 5).join(' | '));
await g.close(); server?.kill();
console.log(failed ? `${failed} prove fallite` : 'tutto bene');
process.exit(failed ? 1 : 0);
