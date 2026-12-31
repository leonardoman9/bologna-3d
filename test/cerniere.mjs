// node test/cerniere.mjs — loose doors and lids move like things in the wind (lib/loose-parts.js).
import { hinge, swingHinge } from '../lib/loose-parts.js';
let fails = 0; const ok = (pass, what) => { console.log(pass ? 'ok  ' : 'NO  ', what); if (!pass) fails++; };
const car = (o = {}) => ({ u: 0, lat: 0, ax: 0, ay: 0, az: 0, ...o });
// run a part for `t` seconds, from angle `from`; the samples, the mean of the second half and the bangs
function run(name, c, { t = 20, fps = 60, from, seed = 7 } = {}) {
  const H = hinge(name, seed); if (from !== undefined) H.a = from;
  const all = []; let bangs = 0, off = false;
  for (let i = 0; i < t * fps && !off; i++) { const r = swingHinge(H, c, 1 / fps); if (r < 0) off = true; else if (r > 1) bangs++; all.push(H.a); }
  const half = all.slice(all.length >> 1), mean = half.reduce((s, x) => s + x, 0) / half.length, dev = Math.sqrt(half.reduce((s, x) => s + (x - mean) ** 2, 0) / half.length);
  return { H, all, mean, dev, bangs, off, min: Math.min(...half), max: Math.max(...half) };
}
const NAMES = ['doorL', 'doorR', 'rearL', 'rearR', 'hood', 'boot', 'tailgate', 'slide'];
for (const n of NAMES) { const H = hinge(n); H.a = H.K.min + (H.K.max - H.K.min) * .05; const a = H.a; for (let i = 0; i < 600; i++) swingHinge(H, car(), 1 / 60);
  const hangs = n === 'hood' || n === 'boot' || n === 'tailgate'; ok(hangs ? H.a === H.K.min && H.w === 0 : H.a === a && H.w === 0, `${n} a macchina ferma: ${hangs ? 'appeso col suo peso' : 'fermo'} (${H.a.toFixed(2)})`); }
const show = (name, q) => `${name}: media ${q.mean.toFixed(2)} rad, tra ${q.min.toFixed(2)} e ${q.max.toFixed(2)}, ${q.bangs} botti`;
for (const u of [15, 35]) {
  let q = run('doorL', car({ u }), { from: .9 }); ok(q.mean < .5, show(`portiera avanti a ${u}, l’aria la chiude`, q));
  q = run('doorL', car({ u: -u / 3 }), { from: .3 }); ok(q.mean > .8, show(`in retro a ${(u / 3).toFixed(0)}, la apre`, q));
  q = run('rearL', car({ u }), { from: .1 }); ok(q.mean > .5 && q.dev > .02, show(`porta posteriore del furgone a ${u}, aperta in scia`, q));
  q = run('boot', car({ u })); ok(q.mean < .7 && q.dev > .005, show(`bagagliaio a ${u}, giù e vibra`, q));
  q = run('tailgate', car({ u })); ok(q.mean < .7 && q.dev > .005, show(`portellone a ${u}`, q));
}
let lo = run('hood', car({ u: 12 })), hi = run('hood', car({ u: 35 }));
ok(lo.mean < .25 && hi.mean > 1.1, `cofano: a 12 m/s trema appena (${lo.mean.toFixed(2)}), a 35 sta contro il parabrezza (${hi.mean.toFixed(2)})`);
ok(run('hood', car({ u: -8 }), { from: .9 }).mean < .2, 'in retromarcia l’aria lo richiude');
// no fixed period: the autocorrelation of the motion dies away and stays low
for (const [n, u] of [['rearL', 25], ['boot', 25], ['doorL', 25]]) {
  const q = run(n, car({ u }), { t: 60 }), x = q.all.slice(600).map(v => v - q.mean), e = x.reduce((s, v) => s + v * v, 0);
  let worst = 0; for (let lag = 120; lag < 600; lag++) { let c = 0; for (let i = 0; i + lag < x.length; i++) c += x[i] * x[i + lag]; worst = Math.max(worst, c / e); }
  ok(e > 0 && worst < .35, `${n}: nessun periodo fisso (autocorrelazione massima da 2 a 10 s: ${worst.toFixed(2)})`);
}
// braking hard throws an open door forward; a bend opens the outer one
const b = hinge('doorR'); b.a = .5; let top = .5; for (let i = 0; i < 60; i++) { swingHinge(b, car({ u: 8, ax: -9 }), 1 / 60); top = Math.max(top, b.a); }
ok(top >= 1.19, `frenata: la portiera sbatte in avanti fino al fermo (${top.toFixed(2)})`);
const right = run('doorR', car({ u: 8, ay: -5 }), { t: 4, from: .4 }), left = run('doorL', car({ u: 8, ay: -5 }), { t: 4, from: .4 });
ok(right.mean > left.mean + .3, `curva a sinistra: si apre quella di destra (${right.mean.toFixed(2)} contro ${left.mean.toFixed(2)})`);
ok(run('slide', car({ u: 10, ax: -6 }), { t: 3 }).H.a === 0 && run('slide', car({ u: 10, ax: 4 }), { t: 3 }).H.a === 1, 'porta scorrevole: frenando si chiude, accelerando si apre');
ok(run('hood', car({ u: 70 }), { t: 5 }).off, 'oltre la forza (cofano a 70 m/s) si strappa');
ok(!run('doorR', car({ u: 25, ax: -9 }), { t: 5 }).off, 'una frenata non strappa niente');
// the same at any frame rate
for (const n of NAMES) { const a = run(n, car({ u: 22, ay: 2 }), { t: 6, fps: 30 }).H.a, m = run(n, car({ u: 22, ay: 2 }), { t: 6, fps: 60 }).H.a, f = run(n, car({ u: 22, ay: 2 }), { t: 6, fps: 120 }).H.a;
  if (Math.abs(a - m) > 1e-6 || Math.abs(f - m) > 1e-6) ok(false, `${n}: 30/60/120 fps diversi ${a} ${m} ${f}`); }
ok(true, 'stesso esito a 30, 60 e 120 fps');
console.log(fails ? `${fails} prove fallite` : 'tutto a posto'); process.exit(fails ? 1 : 0);
