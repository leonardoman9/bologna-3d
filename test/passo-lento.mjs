// node test/passo-lento.mjs — the slow walk switch (lib/walk-pace.js) and the keys that reach the browser, no browser.
import { readFileSync } from 'node:fs';
import { SLOW_KEY, riding, slowAfterKey, walkSpeed } from '../lib/walk-pace.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const foot = { mode: 'walk', driver: null };
const press = (slow, code, extra) => slowAfterKey(slow, code, { ...foot, ...extra });

check('il tasto accende e spegne', press(false, SLOW_KEY) === true && press(true, SLOW_KEY) === false);
check('la ripetizione non conta', press(false, SLOW_KEY, { repeat: true }) === false && press(true, SLOW_KEY, { repeat: true }) === true);
check('Maiusc spegne', press(true, 'ShiftLeft') === false && press(true, 'ShiftRight') === false && press(false, 'ShiftLeft') === false);
check('gli altri tasti non toccano il passo', ['KeyW', 'KeyC', 'ControlLeft', 'MetaLeft', 'AltLeft'].every(c => press(false, c) === false && press(true, c) === true));
for (const [name, extra] of [['campo di testo', { typing: true }], ['menu', { menu: true }], ['foto', { photo: true }], ['tutorial', { paused: true }], ['mappa', { mode: 'fly' }], ['ruota', { wheel: true }], ['pannello', { panel: true }], ['veicolo', { driver: { kind: 'car' } }], ['seduto', { driver: { kind: 'walk', seated: true } }]])
  check(`ignorato: ${name}`, press(false, SLOW_KEY, extra) === false && press(true, SLOW_KEY, extra) === true);
check('interni dove si cammina', press(false, SLOW_KEY, { driver: { kind: 'walk' } }) === true);
check('veicolo e sedia sono "non a piedi"', riding({ kind: 'bus' }) && riding({ kind: 'walk', seated: true }) && !riding({ kind: 'walk' }) && !riding(null));
check('velocità come prima', walkSpeed(false, false, false, false) === 5.2 && walkSpeed(false, false, true, false) === 1.8 && walkSpeed(false, false, true, true) === 1.8 && walkSpeed(false, false, false, true) === 9.5 && walkSpeed(true, false, false, false) === 2.2 && walkSpeed(true, true, false, true) === 9.5);

// what the game really listens to
const src = readFileSync(new URL('../layers/controls.js', import.meta.url), 'utf8');
check('nessun Ctrl, Cmd o Alt legato alla velocità', !/ControlLeft|ControlRight|AltLeft|AltRight|\bslowKey\b/.test(src));
check('Cmd compare solo al rilascio, per svuotare i tasti', src.split('\n').filter(l => l.includes('MetaLeft')).length === 1 && /keyup.*MetaLeft.*keys\.clear\(\)/.test(src));
check('perdere il fuoco non tocca il passo', !/blur[^\n]*slowWalk/.test(src));
check('salire o sedersi spegne', /if \(slowWalk && riding\(ctx\.driver\)\) slowWalk = false/.test(src));
check('cambiare passo non mostra avvisi', !/key: ['"]pace['"]|Passo lento|Passo normale/.test(src));
check('il tasto è scritto in un posto solo', !src.includes(`'${SLOW_KEY}'`) && readFileSync(new URL('../lib/commands-menu.js', import.meta.url), 'utf8').includes(`['Vai piano', SLOW_LABEL,`));

console.log(failed ? `${failed} falliti` : 'tutto a posto');
process.exit(failed ? 1 : 0);
