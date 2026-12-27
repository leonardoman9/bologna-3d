// node test/tavoli.mjs — every outdoor table, chair and seated person of the city (test/tavoli-page.js). Exit code 1 if
// any stands off the paving. With the server of tools/vivo.mjs already up:
// node tools/vivo.mjs 'return (await (await import("./test/tavoli-page.js")).default(b))'
import { check } from './pagina.mjs';
let bad = 0;
await check('tavoli-page.js', r => { console.log(`${r.luoghi} luoghi, ${r.rovesciati} mobili rovesciati, ${r.rimessi} rimessi a posto`); console.log(`arredo di strada: ${r.strada} sedie e tavoli, su pavimento rialzato ${r.rialzati.sedie} sedie e ${r.rialzati.tavoli} tavoli`); console.table(Object.fromEntries(Object.entries(r.count).map(([k, [all, off]]) => [k, { controllati: all, 'fuori posto': off }]))); for (const o of r.out) console.log('  ' + JSON.stringify(o)); bad = r.n; });
process.exit(bad ? 1 : 0);
