// The two wheels with a controller: a pretend pad in headless Chrome. The middle can be taken, and letting the stick go
// together with the button keeps the slice.  node test/pad-wheel.mjs [url]
import { open } from './chrome.mjs';
const url = process.argv[2] || 'http://127.0.0.1:8150/play/?modo=prova&zona=stazione';
const g = await open(url);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (name, got, want) => { const ok = got === want; if (!ok) failed++; console.log(`${ok ? 'ok ' : 'NO '} ${name}: ${got}${ok ? '' : ` (expected ${want})`}`); };
try {
  await g.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__pad = { id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];` });
  await g.send('Page.navigate', { url });
  await g.until('!!(window.bologna?.weapons && window.bologna.wheels?.length >= 2)', 180000);
  await sleep(4000);
  const press = (i, on) => g.evaluate(`__pad.buttons[${i}] = { pressed: ${on}, value: ${+on} }; true`);
  const stick = (x, y, n = 0) => g.evaluate(`__pad.axes[${n}] = ${x}; __pad.axes[${n + 1}] = ${y}; true`);
  const lit = id => g.evaluate(`(() => { const b = document.getElementById('${id}'); return !b || b.hidden ? 'closed' : b.querySelector('[data-i].on')?.dataset.i ?? 'none'; })()`);
  const tap = async i => { await press(i, true); await sleep(80); await press(i, false); await sleep(200); };
  await tap(0);      // the pad takes over (and whatever A does on the first screen)
  await g.evaluate(`document.querySelector('#menu-x')?.click(); true`); await sleep(500);      // the menu the game opens with
  const run = async (id, button) => {
    const up = async () => { await press(button, true); await sleep(700); };
    const off = async () => { await press(button, false); await sleep(300); };
    // what was taken, told by where the wheel opens next (letting go there takes the same again)
    const taken = async () => { await up(); const v = await lit(id); await off(); return v; };
    await up(); check(`${id} opens`, await lit(id) !== 'closed', true);
    await stick(1, -1, 2); await sleep(150); check(`${id} right stick up and right`, await lit(id), '1');
    await stick(0, 0, 2); await press(button, false); await sleep(300);      // both let go together
    check(`${id} stick and button let go together keep the slice`, await taken(), '1');
    await up(); await sleep(600); check(`${id} untouched stick keeps the choice`, await lit(id), '1');
    await stick(1, 0); await sleep(150); check(`${id} left stick right`, await lit(id), '2');
    await stick(0, 0); await sleep(700); check(`${id} stick back: middle`, await lit(id), '-1');
    await off(); check(`${id} middle taken`, await taken(), '-1');
  };
  await run('weapon-wheel', 4);      // L1 held
  await run('radio-wheel', 13);      // D-pad down held
  check('console errors', g.errors.filter(e => !e.startsWith('warning')).length, 0);
  if (g.errors.length) console.log(g.errors.slice(0, 8));
} finally { await g.close(); }
process.exit(failed ? 1 : 0);
