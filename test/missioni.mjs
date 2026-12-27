// node test/missioni.mjs — the mission engine: its rules on their own (no browser), then the whole round in the game, with
// the demo mission of test/missione-demo.js (never seen by players). URL=http://… checks a server already running;
// SHOTS=/folder also saves screenshots, on a computer's window and a phone's.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';
import { createSave, toFile, fromFile, KEY, BACKUP } from '../lib/mission-save.js';
import { createEngine, problems } from '../lib/missions.js';
import { demo, prova2, promemoria, giro, invito, proposte } from './missione-demo.js';

let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };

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
  check('con un incarico in corso non se ne accetta un altro, e la risposta resta lì', !M.reply('prova', at('due:start'), 0) && !!M.repliesOf(M.thread('prova')[at('due:start')]));
  const warn = console.warn; console.warn = () => {}; post.update(.1); console.warn = warn;
  check('il codice rotto di una missione la fa fallire, non ferma il motore', !post.current);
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
  P.propose('prova', 'notte'); check('il contatto può dire di no', !town.current && /ora no/.test(P.thread('prova').at(-1).text));
  P.propose('prova', 'giro'); const under = town.current?.id; check('proporre avvia l’attività, e intanto non si propone altro', under === 'prova-giro' && !P.proposals('prova').length);
  town.api.vars.go = 1; town.update(.1); P.propose('prova', 'giro'); town.api.vars.go = 1; town.update(.1);
  check('un’attività ripetibile si rifà, e il salvataggio conta le volte', createSave(storage).data.missions['prova-giro'].runs === 2 && P.proposals('prova').length === 2);
  box.clear();
  let hour = 11; const clock = createEngine({ save: createSave(storage), host: { time: () => hour, money: () => 0, setTime: h => hour = h } });
  clock.register({ id: 'ore', title: 'Ore', when: { hours: [22, 4] }, steps: [{ id: 'leggi', type: 'message', message: { from: 'prova', text: 'Testo di prova da leggere.' } }, { id: 'mai', type: 'goto', at: [0, 0], if: { choice: 'mai' } }, { id: 'poi', type: 'goto', at: [0, 0], enter: [{ time: 10 }] }] });
  const shut = !clock.start('ore'); hour = 23; check('condizioni sull’ora', shut && clock.start('ore'));
  clock.messages.read('prova'); check('un messaggio senza risposte vale appena letto, gli obiettivi non dovuti si saltano, l’ora si può cambiare', clock.step?.id === 'poi' && hour === 10);
}

// ---------------------------------------------------------------- in the game
const root = fileURLToPath(new URL('..', import.meta.url));
let server = null, url = process.env.URL;
if (!url) {
  const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
  url = `http://127.0.0.1:${port}/`; await new Promise(r => setTimeout(r, 800));
}
const g = await open(url, { size: '1280,720' });
const AT = [20, 20];
const setup = `(async () => { window.b = bologna; window.sleep = ms => new Promise(r => setTimeout(r, ms));
  window.key = async (code, ms = 250) => { const t = document.activeElement || document.body; t.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })); (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); await sleep(ms); };
  window.go = async (x, z, ms = 500) => { b.placePlayer(x, z, 0); await sleep(ms); };
  window.$ = s => document.querySelector(s);
  window.seen = () => ({ talk: !$('#mission-talk').hidden, hud: $('#mission-hud').hidden ? '' : $('#mission-hud').textContent, act: $('#act').hidden ? '' : $('#act').textContent, menu: !$('#menu').hidden, journal: !$('#journal').hidden });
  window.D = await import('./test/missione-demo.js'); b.setTime(11); return 1; })()`;
const load = async () => { await g.until('window.bologna && bologna.farReady && !!bologna.missions', 300000); await g.evaluate(setup); };
const run = async (name, code) => { try { const r = await g.evaluate(`(async () => { ${code} })()`); check(name, r.ok, r.ok ? '' : JSON.stringify(r.note)); } catch (e) { check(name, false, e.message.split('\n')[0]); } };
const shot = async name => { if (!process.env.SHOTS) return; const { data } = await g.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(`${process.env.SHOTS}/${name}.jpg`, Buffer.from(data, 'base64')); };
const size = async (w, h, mobile) => { await g.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile }); await new Promise(r => setTimeout(r, 900)); };

await load();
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
await run('accettare avvia la missione', `await key('KeyE', 500); await key('Enter'); await key('Digit1', 900); const s = seen(); return { ok: b.missions.active === 'prova' && b.missions.step === 'ritiro' && b.missions.choice('prova.accettato') === true && /scatole di prova/.test(s.hud) && b.missions.markers[0]?.kind === 'goal', note: s };`);
await run('ritiro: le scatole in braccio', `await go(${AT[0]}, ${AT[1] - 3}, 900); await key('KeyE', 900); const arms = b.camera.children.some(o => o.visible && o.userData.show); return { ok: b.missions.items?.n === 3 && b.missions.step === 'via' && arms, note: [b.missions.step, b.missions.items, arms] };`);
await shot('scatole-e-obiettivo');
await run('arrivare in un posto', `await go(${AT[0]}, ${AT[1] - 30}, 900); return { ok: b.missions.step === 'consegna', note: b.missions.step };`);
await run('consegna con scelta, salto nel dialogo e paga', `await go(${AT[0]}, ${AT[1] - 33}, 900); await key('KeyE', 500); await key('Digit2', 500); const jumped = /dopo la seconda/.test($('#mission-talk').textContent); await key('KeyE', 900);
  return { ok: jumped && b.missions.choice('prova.scelta') === 'b' && b.missions.step === 'messaggio' && !b.missions.items && b.missions.earned === 8, note: [jumped, b.missions.step, b.missions.earned] };`);
await run('il messaggio arriva, con avviso', `await sleep(300); return { ok: b.messages.unread === 1 && /Contatto di prova/.test($('#notices')?.textContent || ''), note: [b.messages.unread, $('#notices')?.textContent] };`);

// reload: the city again, the same save
await g.evaluate(`location.reload()`); await new Promise(r => setTimeout(r, 1500)); await load();
await run('dopo il ricaricamento si riprende', `await go(${AT[0] + 15}, ${AT[1]}, 800); const before = b.messages.unread; b.missions.register(D.demo([${AT}]), D.CONTACTS); b.missions.addMessage(D.promemoria); await sleep(900);
  return { ok: before === 1 && b.missions.active === 'prova' && b.missions.step === 'messaggio' && b.missions.earned === 8, note: [before, b.missions.active, b.missions.step, b.missions.earned] };`);
await run('telefono: app Messaggi con il numero da leggere', `await key('KeyP', 700); const ok = !!$('[data-app="messaggi"] .p-badge'); return { ok, note: $('#phone-app').textContent.slice(0, 80) };`);
await shot('telefono-home');
await run('leggere e rispondere', `$('[data-app="messaggi"]').click(); await sleep(300); const list = /Contatto di prova/.test($('#phone-app').textContent); $('[data-who="prova"]').click(); await sleep(400);
  return { ok: list && b.messages.unread === 0 && !!$('[data-reply="1"]') && b.missions.step === 'messaggio', note: [list, b.messages.unread, b.missions.step] };`);
await shot('telefono-conversazione');
await run('la risposta vale come scelta e chiude l’obiettivo', `$('[data-reply="0"]').click(); await sleep(900); return { ok: b.missions.choice('prova.risposta') === 1 && b.missions.step === 'fine' && /ricevuto/.test($('#phone-app').textContent) && !$('[data-reply]'), note: [b.missions.step, $('#phone-app').textContent] };`);
await run('fine: arma, trattenuta, messaggi tra una missione e l’altra', `await key('Escape', 400); await go(${AT}, 1500); await sleep(800);
  return { ok: !b.missions.active && b.missions.done('prova') && b.missions.owns('arma-di-prova') && b.missions.earned === 5.5 && b.messages.thread('prova').some(m => /tra una missione/.test(m.text)) && !seen().hud, note: [b.missions.active, b.missions.step, b.missions.earned, b.messages.thread('prova').map(m => m.text)] };`);
await run('a tempo: scaduto si fallisce e la paga torna indietro', `b.missions.register(D.prova2()); await sleep(300); const ok = b.missions.start('prova-tempo'); await sleep(600); const paid = b.missions.earned, hud = seen().hud; await sleep(3500);
  return { ok: ok && paid === 6.5 && /0:0\\d/.test(hud) && !b.missions.active && b.missions.earned === 5.5, note: [ok, paid, hud, b.missions.active, b.missions.earned] };`);
await run('obiettivo su misura con eventi, scelta che si apre da sola', `b.missions.start('prova-tempo'); await sleep(300); b.bus.emit('prova-evento', {}); b.bus.emit('prova-evento', {}); await sleep(900); return { ok: b.missions.step === 'scelta' && seen().talk, note: [b.missions.step, seen()] };`);
await run('Esc non decide; E riapre; scegliere di fallire', `await key('Escape', 500); const shut = !seen().talk && b.missions.step === 'scelta' && /Decidi/.test(seen().act); await key('KeyE', 500); await key('Digit1', 600); return { ok: shut && !b.missions.active && !b.missions.done('prova-tempo'), note: [shut, b.missions.step] };`);
await run('e riprovare fino in fondo', `b.missions.start('prova-tempo'); await sleep(200); b.bus.emit('prova-evento', {}); b.bus.emit('prova-evento', {}); await sleep(900); await key('Digit2', 600); return { ok: b.missions.done('prova-tempo'), note: b.missions.step };`);
await run('con un portafoglio vero la paga arriva nello zaino', `b.tobacco.state.money = 20; b.missions.register({ id: 'soldi', title: 'Soldi di prova', steps: [{ id: 'a', type: 'custom', tick: () => 'done', do: [{ pay: 2.5 }] }] }); b.missions.start('soldi'); await sleep(600);
  const m = b.tobacco.state.money; b.tobacco.state.money = Infinity; return { ok: m === 22.5 && b.missions.done('soldi'), note: m };`);
await run('mappa grande: si apre con un segnalino senza errori', `b.missions.register({ id: 'mappa', title: 'Segnalino di prova', start: { at: [${AT[0] + 40}, ${AT[1]}] }, steps: [{ id: 'a', type: 'goto', at: [0, 0] }] }); await sleep(600); await key('KeyM', 1500); return { ok: b.mode === 'fly' && b.missions.markers.length === 1, note: [b.mode, b.missions.markers] };`);
await shot('mappa');
await run('minimappa e scooter: le scatole stanno sul portapacchi', `await key('KeyM', 800); b.missions.register({ id: 'moto', title: 'Scooter di prova', steps: [{ id: 'a', type: 'custom', enter: [{ give: { kind: 'pizza', n: 4 } }], text: 'Obiettivo di prova' }] }); await go(${AT}, 600); b.missions.start('moto'); await sleep(300);
  const { TYPES } = await import('./lib/vehicles.js'); const made = b.spawner.spawn(TYPES.findIndex(t => t.n === 'scooter')); await sleep(600); const v = b.traffic.dropped.at(-1); await go(v.x + 1, v.z, 900); const offered = seen().act; await key('KeyE', 2500);
  const rack = b.scene.children.filter(o => o.userData.show); return { ok: !!b.driver && rack.some(o => o.visible), note: [made, offered, !!b.driver, rack.map(o => o.visible)] };`);
await shot('scooter');
await run('proporre un’attività dal telefono', `b.missions.reset(); b.missions.register(D.giro); b.missions.addContact('prova', D.proposte); await sleep(300); b.phone.openMessages('prova'); await sleep(500); const before = !!$('[data-propose="giro"]') && !$('[data-propose="chiuso"]'); window.ideas = before; return { ok: before, note: $('#phone-app').textContent };`);
await shot('telefono-proposte');
await run('la proposta accettata avvia l’attività', `$('[data-propose="giro"]').click(); await sleep(700); const ok = b.missions.active === 'prova-giro' && /arrivo/.test($('#phone-app').textContent) && !$('[data-propose]'); b.missions.engine.abandon(); b.phone.close(); await sleep(300); return { ok, note: [b.missions.active, $('#phone-app').textContent] };`);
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
  const ok = still && !localStorage.getItem('bologna-missioni') && !b.missions.done('prova') && !b.messages.thread('prova').length && !b.missions.earned && localStorage.getItem('bologna-muted') === '1' && !!localStorage.getItem('bologna-smoke'); await key('Escape', 300); return { ok, note: [still, localStorage.getItem('bologna-missioni')] };`);

// a phone: touch only
await size(390, 844, true);
await run('telefono piccolo: i pulsanti del salvataggio stanno nel menu', `await key('Escape', 400); $('#menu-mission-export').scrollIntoView({ block: 'center' }); await sleep(200); const p = $('#menu-panel').getBoundingClientRect(), ok = ['#menu-mission-export', '#menu-mission-import', '#menu-mission-reset'].every(s => { const r = $(s).getBoundingClientRect(); return r.width && r.left >= p.left && r.right <= p.right; }); window.menuOk = ok; return { ok, note: '' };`);
await shot('telefonino-menu');
await g.evaluate(`(async () => { await key('Escape', 400); return 1; })()`);
await run('telefono piccolo: offerta, dialogo a tocco, obiettivo', `b.missions.reset(); await go(${AT[0]}, ${AT[1] + 1.2}, 900); $('#act button')?.click(); await sleep(500); const box = $('#mission-talk .mt-box').getBoundingClientRect();
  const fit = box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight; return { ok: seen().talk && fit, note: [seen(), box.left, box.right, innerWidth] };`);
await shot('telefonino-dialogo');
await run('telefono piccolo: si accetta toccando', `$('#mission-talk .mt-choices button').click(); await sleep(300); $('#mission-talk .mt-choices button').click(); await sleep(900); const h = $('#mission-hud').getBoundingClientRect(), hit = s => { const r = $(s)?.getBoundingClientRect(); return !!r && !!r.width && getComputedStyle($(s)).opacity !== '0' && r.left < h.right && r.right > h.left && r.top < h.bottom && r.bottom > h.top; };
  const over = ['#quickhelp', '#street-now', '#tobacco-hud', '#minimap', '#poi-menu'].filter(hit); return { ok: b.missions.active === 'prova' && !over.length, note: [b.missions.active, over] };`);
await shot('telefonino-obiettivo');
await run('telefono piccolo: messaggi', `b.messages.send({ id: 'x', from: 'prova', text: 'Messaggio di prova piuttosto lungo, per vedere che va a capo come si deve nella conversazione.', replies: [{ text: 'Risposta di prova uno' }, { text: 'Risposta di prova due' }] }); await sleep(600); b.phone.openMessages('prova'); await sleep(600); return { ok: !!$('[data-reply]'), note: '' };`);
await shot('telefonino-messaggi');

const errors = g.errors.filter(e => !/tobacconists placed/.test(e));
check('nessun errore in console', !errors.length, errors.slice(0, 5).join(' | '));
await g.close(); server?.kill();
console.log(failed ? `${failed} prove fallite` : 'tutto bene');
process.exit(failed ? 1 : 0);
