// node test/auto.mjs — parked vehicles: what the data still has over poles, furniture, pavements or each other
// (tools/patch-parking.mjs --dry, the whole city), then what stands in the game around a few places (test/auto-page.js).
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './pagina.mjs';
execFileSync(process.execPath, [fileURLToPath(new URL('../tools/patch-parking.mjs', import.meta.url)), '--dry'], { stdio: 'inherit' });
await check('auto-page.js', r => { const { list, ...n } = r; console.table(n); for (const o of list) console.log('  ' + JSON.stringify(o)); });
