// node test/audio.mjs — the rules of who plays, steps back or goes silent (lib/audio-mix.js), without a browser.
// The table they follow is piani/audio-conflitti.md.
import { levels, onBoard, streetVoices, VENUE_HEARD, SHARE_ON } from '../lib/audio-mix.js';
import { createLevels, gainFor, TARGET } from '../lib/radio-level.js';
import { STATIONS, LIFT } from '../lib/radio-stations.js';

let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const at = s => levels({ stopped: false, phone: null, video: false, cab: null, venue: 0, deep: false, ...s });
const all = (o, v) => ['phone', 'cab', 'street', 'venue'].every(k => o[k] === v);

check('da soli, a piedi: tutto a volume pieno', all(at({}), 1));
for (const phone of ['radio', 'music']) { const m = at({ phone });
  check(`il telefono (${phone}) non zittisce radio altrui né locali`, m.phone === 1 && m.street > 0 && m.venue > 0, `strada ${m.street}, locali ${m.venue}`); }
check('entrando in un’auto con la radio accesa, la radio del telefono si spegne', onBoard('radio', true) === 'stop');
check('…e la musica propria va in pausa', onBoard('music', true) === 'pause');
check('in un’auto a radio spenta il telefono continua', onBoard('radio', false) === 'keep' && onBoard('music', false) === 'keep');
check('con la propria autoradio le radio altrui tacciono e i locali si attutiscono', at({ cab: 'on' }).street === 0 && at({ cab: 'on' }).cab === 1 && at({ cab: 'on' }).venue < .5);
check('in auto a radio spenta le altre si sentono', at({ cab: 'off' }).street === 1);
check('vicino a un locale le radio di passaggio si abbassano, il locale no', at({ venue: VENUE_HEARD * 2 }).street < 1 && at({ venue: VENUE_HEARD * 2 }).venue === 1);
check('un locale lontano non abbassa niente', at({ venue: VENUE_HEARD / 2 }).street === 1);
check('un video del telefono: tace la radio del telefono, il resto si abbassa', (m => m.phone === 0 && m.cab < .5 && m.street < .5 && m.venue < .5)(at({ video: true, phone: 'radio' })));
check('menu, scheda nascosta o audio spento: silenzio', all(at({ stopped: true, phone: 'radio', cab: 'on', video: true }), 0));
check('sotto il piano stradale niente autoradio di fuori', at({ deep: true }).street === 0);
check('l’auto lasciata con la radio accesa suona anche se in un’altra ho la mia', at({ cab: 'on' }).kept > 0 && at({}).kept === 1);
check('al massimo due radio di strada insieme', streetVoices(2) === 2 && streetVoices(1) === 2 && streetVoices(0) === 1);
check('il 70% delle auto ha la radio accesa', SHARE_ON === .7);
const db = g => 20 * Math.log10(g), out = (lufs, g) => lufs + db(g);
check('ogni emittente vera arriva allo stesso livello', STATIONS.every(s => Math.abs(out(s.lufs, gainFor(s.lufs)) - TARGET) < .01), STATIONS.map(s => `${s.lufs} → ${out(s.lufs, gainFor(s.lufs)).toFixed(1)}`).join(', '));
check('una radio che non si può leggere arriva al suo livello al volume di partenza (entro mezzo dB)', STATIONS.filter(s => s.raw).every(s => db(.7 * .58 * gainFor(s.lufs) * LIFT) < .5));
const power = l => 10 ** ((l + .691) / 10), L = createLevels([{ name: 'a', lufs: -10 }, { name: 'b' }, { name: 'c', lufs: -20, raw: true }], null);
for (let i = 0; i < 3000; i++) for (const k of [0, 1, 2]) L.feed(k, power(-22), .1);
check('l’ascolto dal vivo corregge la misura fissa', Math.abs(L.lufs(0) + 22) < 1.5 && Math.abs(L.lufs(1) + 22) < .1, `${L.lufs(0).toFixed(1)}, ${L.lufs(1).toFixed(1)}`);
check('…non per una radio che non si può leggere', L.lufs(2) === -20);
for (let i = 0; i < 600; i++) L.feed(1, power(-70), .1);
check('i silenzi non contano', Math.abs(L.lufs(1) + 22) < .1);
if (failed) process.exitCode = 1;
