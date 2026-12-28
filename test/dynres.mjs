// node test/dynres.mjs — the adaptive rule of lib/dynamic-res.js, without a browser.
import { createDynRes } from '../lib/dynamic-res.js';

let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const run = (d, ms, dt) => { for (let i = 0, n = Math.ceil(ms / (dt || 16.7)); i < n; i++) d.frame(dt); };

// steady 60 fps: nothing moves at full scale
let d = createDynRes();
run(d, 12000, 16.7);
check('60 fps stabili: resta a 1', d.scale === 1, `scale ${d.scale}`);

// slow for two windows: it steps down, then stops at the floor
d = createDynRes();
run(d, 2100, 26);
check('dopo due finestre lente scende', d.scale < 1, `scale ${d.scale.toFixed(3)}`);
run(d, 60000, 26);
check('non scende sotto il minimo', Math.abs(d.scale - .55) < 1e-9, `scale ${d.scale}`);

// an isolated hitch does not move it
d = createDynRes();
run(d, 1000, 16.7); d.frame(85); run(d, 2000, 16.7);
check('un singolo scatto non lo muove', d.scale === 1, `scale ${d.scale}`);

// paused / hidden frames are ignored
d = createDynRes();
run(d, 5000, 0); run(d, 5000, 200);
check('dt fermi o enormi ignorati', d.scale === 1, `scale ${d.scale}`);

// back up slowly when fast, not immediately after a drop
d = createDynRes(); d.set(.7);
run(d, 4100, 16.7);
check('risale con calma quando c’è margine', d.scale > .7 && d.scale <= .73, `scale ${d.scale.toFixed(3)}`);
run(d, 60000, 16.7);
check('torna al massimo ma non oltre', d.scale === 1, `scale ${d.scale}`);

if (failed) process.exitCode = 1;
