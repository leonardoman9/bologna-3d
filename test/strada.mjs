// node test/strada.mjs — poles, signs, stops and lamps in the carriageway (test/strada-page.js). A count and a list to
// read, not a pass or fail. With the server of tools/vivo.mjs already up: node tools/vivo.mjs 'return (await (await import("./test/strada-page.js")).default(b)).count'
import { check } from './pagina.mjs';
await check('strada-page.js', r => { console.table(r.count); for (const o of r.out) console.log('  ' + JSON.stringify(o)); });
