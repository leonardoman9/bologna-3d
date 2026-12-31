// node test/strada.mjs — the road ahead of a fast car: asked for four seconds early, and only if it has not come the
// foot lifts, a little when it is 2.5 s ahead and more when 1 s ahead.
import { Tiles } from '../lib/tiles.js';
let fails = 0; const ok = (pass, what) => { console.log(pass ? 'ok  ' : 'NO  ', what); if (!pass) fails++; };
const asked = [], files = []; for (let i = -1; i < 6; i++) files.push(`${i}_0`);
const T = new Tiles({ city: { files }, geo: { add() {} }, json: k => { asked.push(k); return new Promise(() => {}); } });
T.done.add('0_0'); T.files.set('0_0', Promise.resolve());
T.fetch(880, 500, 40, 0); ok(asked.join() === 't/1_0', `a 880 m andando a 40 m/s si chiede il blocco davanti 3-4 s prima (${asked.join()})`);
T.fetch(880, 500, 40, 0); ok(asked.length === 1, 'una volta sola');
ok(T.lift(500, 500, 40, 0) === 0, 'strada tutta arrivata: niente');
ok(T.lift(970, 500, 40, 0) === 3.5 && T.lift(940, 500, 40, 0) === 1.5, 'manca: 1,5 m/s² a 2,5 s, 3,5 a 1 s');
ok(T.lift(5990, 500, 40, 0) === 0, 'dove la città finisce non c’è niente da aspettare');
process.exit(fails ? 1 : 0);
