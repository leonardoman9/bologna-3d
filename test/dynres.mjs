// node test/dynres.mjs — the adaptive rule of lib/dynamic-res.js, without a browser.
import { createDynRes } from '../lib/dynamic-res.js';

let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const run = (d, ms, dt) => { for (let i = 0, n = Math.ceil(ms / (dt || 16.7)); i < n; i++) d.frame(dt); };

// target defaults to 60 fps, thresholds are derived from it unless given
let d = createDynRes();
check('target predefinito 60 fps e soglie da target', d.target === 60 && Math.abs(d.targetMs - 1000 / 60) < 1e-6 && Math.abs(d.slow - 1000 / 60 * 1.1) < 1e-6 && Math.abs(d.fast - 1000 / 60 * 1.03) < 1e-6,
  `target ${d.target}, slow ${d.slow.toFixed(2)}, fast ${d.fast.toFixed(2)}`);

// steady 60 fps: nothing moves at full scale
run(d, 12000, 16.7);
check('60 fps stabili: resta a 1', d.scale === 1, `scale ${d.scale}`);

// a different target moves the thresholds: 33 ms is fine at 30 fps, 45 ms is slow
d = createDynRes({ target: 30 });
run(d, 6000, 33);
check('target 30: 33 ms (~30 fps) resta a 1', d.scale === 1, `scale ${d.scale}, slow ${d.slow.toFixed(1)} ms`);
run(d, 2600, 45);
check('target 30: 45 ms scende', d.scale < 1, `scale ${d.scale.toFixed(3)}`);

// slow for two windows: it steps down, and keeps going while fewer pixels really pay off (GPU-bound model:
// frame time = cpu + gpu * scale², with a clear gain at every step) until the floor
d = createDynRes();
for (let i = 0; i < 3600; i++) d.frame(14 + 22 * d.scale * d.scale);
check('dopo due finestre lente scende', d.scale < 1, `scale ${d.scale}`);
check('se la risoluzione aiuta scende fino al minimo, non oltre', Math.abs(d.scale - .55) < 1e-9, `scale ${d.scale}`);

// CPU-bound 50 fps constant (20 ms, no gain when the scale drops): it tries one step, sees no benefit, puts the
// scale back and suspends adaptation instead of staying at 55%
d = createDynRes();
let minScale = 1, atFull = 0, frames = 0, dropped = false;
for (let i = 0; i < 3600; i++) {
  d.frame(20);
  minScale = Math.min(minScale, d.scale);
  if (d.scale < 1) dropped = true;
  if (d.scale === 1) atFull++;
  frames++;
}
check('50 fps costanti CPU-bound: prova una discesa', dropped);
check('50 fps costanti CPU-bound: mai sotto un passo e non resta al 55%', minScale >= .88 - 1e-9 && d.scale > .9, `min ${minScale.toFixed(3)}, fine ${d.scale.toFixed(3)}`);
check('50 fps costanti CPU-bound: quasi sempre a piena risoluzione', atFull / frames > .75, `${(100 * atFull / frames).toFixed(1)}% a scala 1`);

// the probe and the CPU-bound cooldown in detail
d = createDynRes();
run(d, 2100, 20);
check('dopo due finestre lente scende di un passo', Math.abs(d.scale - .88) < 1e-9, `scale ${d.scale.toFixed(3)}`);
check('dopo la discesa misura il guadagno', d.probing);
run(d, 2100, 20);
check('senza guadagno torna alla scala precedente', d.scale === 1 && !d.probing, `scale ${d.scale}`);
check('senza guadagno sospende l’adattamento', d.suspended);
run(d, 2000, 16.7);
check('la salita resta normale quando la scala è stata ripristinata', d.scale === 1, `scale ${d.scale}`);

// when fewer pixels help, the drop is kept and the rule can go further down
d = createDynRes();
run(d, 2100, 26);
check('prima discesa a 0,88', Math.abs(d.scale - .88) < 1e-9, `scale ${d.scale.toFixed(3)}`);
for (let i = 0, n = Math.ceil(2100 / 23); i < n; i++) d.frame(23);      // next windows improve: 26 ms → 23 ms
check('con guadagno misurabile non torna indietro', d.scale <= .88 + 1e-9 && !d.suspended, `scale ${d.scale.toFixed(3)}`);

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

// A scene that was GPU-limited can become CPU-limited after explosions or dense traffic.
d = createDynRes();
d.set(.55);
run(d, 185000, 50);
check('CPU-bound al minimo: recupera la nitidezza anche sotto il target FPS', d.scale > .95, `scale ${d.scale.toFixed(3)}`);

// When pixels still cost time, the upward probe must be reversed.
d = createDynRes();
d.set(.55);
let atFloor = 0;
for (let i = 0; i < 3000; i++) { d.frame(20 + 100 * d.scale * d.scale); if (Math.abs(d.scale - .55) < 1e-9) atFloor++; }
check('GPU-bound al minimo: ripristina la scala efficace', atFloor / 3000 > .8, `${(atFloor / 30).toFixed(1)}% al minimo`);

// Long GPU-bound run at the floor: failed recovery probes lengthen the cooldown, so the scale does not climb
// repeatedly and oscillate; it stays at the minimum almost all the time.
d = createDynRes();
d.set(.55);
let longFloor = 0, upMoves = 0, prevScale = d.scale;
for (let i = 0; i < 12000; i++) {
  d.frame(20 + 100 * d.scale * d.scale);
  if (d.scale > prevScale + 1e-9) upMoves++;
  prevScale = d.scale;
  if (Math.abs(d.scale - .55) < 1e-9) longFloor++;
}
check('GPU-bound lungo: resta al minimo per la maggior parte del tempo', longFloor / 12000 > .9, `${(100 * longFloor / 12000).toFixed(1)}% al minimo`);
check('GPU-bound lungo: non sale ripetutamente', upMoves <= 10, `${upMoves} risalite in 12000 frame`);

// A real change of bottleneck (frames at the floor improve by 4% for two windows) resets the backoff and lets the
// CPU-bound scene recover its sharpness even after failed GPU probes.
d = createDynRes();
d.set(.55);
for (let i = 0; i < 3000; i++) d.frame(20 + 100 * d.scale * d.scale);
const failedBefore = d.failedRecovery;
run(d, 2000, 10);             // now CPU-bound and faster than the failed low-scale baseline
run(d, 120000, 20);           // detailed frames still slow, but resolution no longer matters
check('cambio di collo di bottiglia: il recupero riparte e recupera la nitidezza', failedBefore >= 2 && d.scale > .95, `falliti ${failedBefore}, scala ${d.scale.toFixed(3)}`);

if (failed) process.exitCode = 1;
