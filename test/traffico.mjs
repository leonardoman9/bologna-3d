// node test/traffico.mjs — a blocked street and gunfire: queue length, overlapping vehicles, how long drivers sit
import { check } from './pagina.mjs';
await check('traffico-page.js', r => { for (const l of r.lines) console.log(l); process.exitCode = r.ok ? 0 : 1; });
