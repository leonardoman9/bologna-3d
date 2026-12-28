// node test/traffic-lod.mjs — lib/traffic-lod.js (pure vehicle LOD quota with hysteresis), no browser.
import { TrafficLod, capFor, CAPS, TWO_FACTOR, MAX_NEAR, EXIT_FACTOR } from '../lib/traffic-lod.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const rng = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const shuffle = (a, seed) => { const r = rng(seed), b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
// one frame: cands [{id, d, two}] in any order; prev: Map id -> wasNear -> { near: Map(id->bool), count }
function frame(lod, Q, cands, prev, seed = 0) {
  const list = seed ? shuffle(cands, seed) : cands; lod.begin(Q);
  for (const c of list) { const k = lod.add(c.id, c.d, !!c.two, !!prev?.get(c.id)); if (k < 0) throw new Error('capacity'); }
  const count = lod.solve(), near = new Map();
  for (let k = 0; k < lod.count; k++) near.set(lod.idAt(k), lod.near(k) === 1);
  return { near, count };
}
const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const nearIds = m => [...m.near].filter(([, v]) => v).map(([k]) => k).sort((a, b) => a - b);
const car = (id, d, two = false) => ({ id, d, two });

// 1. constants unchanged: caps 14/30/62, two-wheelers 0.7, max radius 46, exit 1.15
{
  check('1a cap per qualita: Q0=14, Q1=30, Q2=62', capFor(0) === 14 && capFor(1) === 30 && capFor(2) === 62 && JSON.stringify(CAPS) === JSON.stringify([14, 30, 62]));
  check('1b fattore due-ruote 0.7, raggio massimo 46, uscita 1.15', TWO_FACTOR === .7 && MAX_NEAR === 46 && EXIT_FACTOR === 1.15);
}

// 2. the old near0 limit cycle fixture, with FIXED distances: 19 cars at 5 m + 12 cars at 20 m, Q1 cap 30
{
  const lod = new TrafficLod(512), cands = [...Array.from({ length: 19 }, (_, i) => car(i, 5)), ...Array.from({ length: 12 }, (_, i) => car(100 + i, 20))];
  let prev = null, flips = 0, maxNear = 0, first = null, last = null;
  for (let f = 0; f < 400; f++) {
    const out = frame(lod, 1, cands, prev, f);
    if (prev) for (const [id, v] of out.near) if (prev.get(id) !== v) flips++;
    maxNear = Math.max(maxNear, out.count);
    if (f === 0) first = out.near; last = out;
    prev = out.near;
  }
  check('2a 400 frame a distanze fisse: 0 flip dopo il primo frame (niente ciclo limite)', flips === 0, `flips=${flips}`);
  check('2b cap 30 mai superato, near=30', maxNear === 30 && last.count === 30, `max=${maxNear} last=${last.count}`);
  const n = nearIds(last); const expect = [...Array.from({ length: 19 }, (_, i) => i), ...Array.from({ length: 11 }, (_, i) => 100 + i)];
  check('2c near = 19 auto a 5 m + 11 a 20 m (pareggio: restano i bid piu bassi; la 12a resta LOD1)', JSON.stringify(n) === JSON.stringify(expect.sort((a, b) => a - b)), JSON.stringify(n));
  let diffs = 0; for (let s = 1; s <= 25; s++) if (!same(last.near, frame(lod, 1, cands, first, s).near)) diffs++;
  check('2d 25 ordini mescolati: stesso esito per id', diffs === 0, `diff=${diffs}`);
}

// 3. the same fixture at Q2 (cap 62) and Q0 (cap 14): exact cap, no oscillation
{
  const lod = new TrafficLod(512);
  const f2 = [...Array.from({ length: 40 }, (_, i) => car(i, 5)), ...Array.from({ length: 30 }, (_, i) => car(100 + i, 20))];
  let prev = null, flips = 0, c = 0;
  for (let f = 0; f < 300; f++) { const o = frame(lod, 2, f2, prev); if (prev) for (const [id, v] of o.near) if (prev.get(id) !== v) flips++; c = o.count; prev = o.near; }
  check('3a Q2 cap 62: near 62 (40+22), 0 flip in 300 frame', c === 62 && flips === 0, `count=${c} flips=${flips}`);
  const f0 = [...Array.from({ length: 10 }, (_, i) => car(i, 5)), ...Array.from({ length: 10 }, (_, i) => car(100 + i, 20))];
  prev = null; flips = 0; c = 0;
  for (let f = 0; f < 300; f++) { const o = frame(lod, 0, f0, prev); if (prev) for (const [id, v] of o.near) if (prev.get(id) !== v) flips++; c = o.count; prev = o.near; }
  check('3b Q0 cap 14: near 14 (10+4), 0 flip in 300 frame', c === 14 && flips === 0, `count=${c} flips=${flips}`);
}

// 4. boundary oscillation 2 cm: car (entry 46, exit 52.9) and two-wheeler (entry 32.2, exit 37.03)
{
  const lod = new TrafficLod(64); let prev = null, flips = 0, v = null;
  let o = frame(lod, 2, [car(1, 45.99)], prev); prev = o.near; v = o.near.get(1);
  for (let f = 0; f < 100; f++) { o = frame(lod, 2, [car(1, f % 2 ? 45.95 : 46.05)], prev); if (o.near.get(1) !== v) flips++; v = o.near.get(1); prev = o.near; }
  check('4a auto 45,95/46,05 m per 100 frame: entra una volta e non oscilla (0 flip)', flips === 0 && v === true, `flips=${flips} near=${v}`);
  const seq = []; let ok = true;
  for (const [d, want] of [[52.8, true], [53.0, false], [46.5, false], [45.9, true]]) { o = frame(lod, 2, [car(1, d)], prev); prev = o.near; seq.push(`${d}->${o.near.get(1)}`); if (o.near.get(1) !== want) ok = false; }
  check('4b attraversamenti auto: 52,8 resta near; 53,0 esce; 46,5 resta fuori; 45,9 rientra', ok, seq.join(' '));
  prev = null; flips = 0;
  o = frame(lod, 2, [car(2, 32.1, true)], prev); prev = o.near; v = o.near.get(2);
  for (let f = 0; f < 100; f++) { o = frame(lod, 2, [car(2, f % 2 ? 32.15 : 32.25, true)], prev); if (o.near.get(2) !== v) flips++; v = o.near.get(2); prev = o.near; }
  check('4c due-ruote 32,15/32,25 m (soglia 32,2): 0 flip dopo l\'ingresso', flips === 0 && v === true, `flips=${flips} near=${v}`);
  const seq2 = []; ok = true;
  for (const [d, want] of [[36.9, true], [37.1, false], [33.0, false], [31.9, true]]) { o = frame(lod, 2, [car(2, d, true)], prev); prev = o.near; seq2.push(`${d}->${o.near.get(2)}`); if (o.near.get(2) !== want) ok = false; }
  check('4d attraversamenti due-ruote: 36,9 resta near; 37,1 esce; 33,0 resta fuori; 31,9 rientra', ok, seq2.join(' '));
}

// 5. same distance, car vs two-wheeler (cap not binding)
{
  const lod = new TrafficLod(64);
  const o = frame(lod, 2, [car(1, 45.9, false), car(2, 45.9, true), car(3, 31.9, false), car(4, 31.9, true), car(5, 46.1, false), car(6, 32.3, true)], null);
  check('5a a 45,9 m: auto near, due-ruote far; a 31,9 m: entrambi near; 46,1 auto far; 32,3 due-ruote far', o.near.get(1) === true && o.near.get(2) === false && o.near.get(3) === true && o.near.get(4) === true && o.near.get(5) === false && o.near.get(6) === false, JSON.stringify([...o.near]));
}

// 6. cap competition: a newcomer needs to be >13% closer than incumbents; ties go to the lower id
{
  const lod = new TrafficLod(64), inc = Array.from({ length: 14 }, (_, i) => car(100 + i, 40));
  const prev = new Map(inc.map(c => [c.id, true]));
  let o = frame(lod, 0, [...inc, car(9, 36)], prev);
  check('6a nuovo a 36 m non scalza gli incumbenti a 40 m (chiave 36 > 40/1,15=34,78)', o.near.get(9) === false && o.count === 14, nearIds(o).join(','));
  o = frame(lod, 0, [...inc, car(9, 33)], prev);
  check('6b nuovo a 33 m (chiave 33) scalza un incumbente solo: quello con id piu alto (113)', o.near.get(9) === true && o.near.get(113) === false && o.near.get(112) === true && o.count === 14, nearIds(o).join(','));
  const again = frame(lod, 0, shuffle([...inc, car(9, 33)], 4), prev);
  check('6c esito indipendente dall\'ordine', same(o.near, again.near));
}

// 7. camera advancing with stationary cars: no flips of uninvolved vehicles; approaching newcomer displaces once
{
  const lod = new TrafficLod(512), base = Array.from({ length: 40 }, (_, i) => 5 + i), cands = base.map((d, i) => car(i, d));
  let prev = null, flipsAfter = 0, flipsFirst = 0;
  for (let f = 0; f < 200; f++) {
    const cs = cands.map(c => ({ ...c, d: Math.max(.5, c.d - .05 * f) }));
    const o = frame(lod, 1, cs, prev);
    if (prev) for (const [id, v] of o.near) if (prev.get(id) !== v) { if (f <= 1) flipsFirst++; else flipsAfter++; }
    prev = o.near;
  }
  check('7a 40 auto ferme, camera avanti 0,05 m/frame, 200 frame: 0 flip dopo il primo frame', flipsAfter === 0, `first=${flipsFirst} after=${flipsAfter}`);
  const lod2 = new TrafficLod(64), inc = Array.from({ length: 14 }, (_, i) => car(100 + i, 40));
  let p2 = new Map(inc.map(c => [c.id, true])), appFlips = 0, was = false;
  for (let f = 0; f < 120; f++) {
    const d = 60 - f * 0.5; const o = frame(lod2, 0, [...inc, car(7, d)], p2); const now = o.near.get(7); if (now !== was) appFlips++; was = now; p2 = o.near;
    if (f === 0) appFlips = 0; // ignore the first placement
    if (was && f > 0 && d > 52) appFlips++; // must never leave again while approaching
  }
  check('7b auto in avvicinamento che scalza un incumbente: un solo passaggio a near, poi resta', appFlips === 1 && was === true, `flips=${appFlips} near=${was}`);
}

// 8. new identity reset: the same state does not inherit the previous vehicle's near status
{
  const lod = new TrafficLod(64);
  const prev = new Map([[1, true]]);
  const o = frame(lod, 2, [car(1, 47), car(2, 47)], null);
  check('8a nuovo veicolo a 47 m (wasNear=false): far; a 47 m un incumbente resterebbe near', o.near.get(1) === false && o.near.get(2) === false, JSON.stringify([...o.near]));
  const stay = frame(lod, 2, [car(1, 47)], prev);
  check('8b lo stesso id con wasNear=true a 47 m resta near (banda 46..52,9)', stay.near.get(1) === true);
}

// 9. long random run: cap never exceeded, invariant under shuffle, no flapping on tiny jitter
{
  const lod = new TrafficLod(512), r = rng(31), cars = [];
  for (let i = 0; i < 100; i++) cars.push({ id: i + 1, d: 2 + r() * 60, two: r() < .35, v: (r() - .5) * .4 });
  let prev = null, maxNear = 0, bad = 0, totalFlips = 0, jitterFlips = 0;
  for (let f = 0; f < 600; f++) {
    for (const c of cars) c.d = Math.max(1, Math.min(70, c.d + c.v + (r() - .5) * .02));
    const o = frame(lod, 1, cars, prev, f + 1);
    maxNear = Math.max(maxNear, o.count);
    if (o.count > 30) bad++;
    if (prev) for (const [id, v] of o.near) if (prev.get(id) !== v) totalFlips++;
    if (f > 0 && f % 50 === 0) {
      const alt = frame(lod, 1, cars, prev, f + 7);
      if (!same(o.near, alt.near)) bad++;
    }
    prev = o.near;
  }
  check('9a 100 veicoli in movimento, 600 frame Q1: cap 30 mai superato e shuffle-invariante', bad === 0 && maxNear === 30, `max=${maxNear} bad=${bad} flips=${totalFlips}`);
  check('9b nessun flip eccessivo (flip totali < 600 su 100 veicoli in 600 frame)', totalFlips < 600, `flips=${totalFlips}`);
  // pure jitter fixture: fixed cars with +-2 cm noise, 200 frames -> zero flips after settling
  const lod3 = new TrafficLod(512), fixed = Array.from({ length: 60 }, (_, i) => car(i + 1, 3 + i * .8));
  let p3 = null, jf = 0;
  for (let f = 0; f < 200; f++) {
    const cs = fixed.map(c => ({ ...c, d: c.d + (f % 2 ? .02 : -.02) }));
    const o = frame(lod3, 1, cs, p3); if (p3) for (const [id, v] of o.near) if (p3.get(id) !== v) jf++; p3 = o.near;
  }
  check('9c 60 veicoli fissi con rumore ±2 cm per 200 frame: 0 flip', jf === 0, `flips=${jf}`);
}

console.log(failed ? `\n${failed} controlli falliti` : '\ntutti i controlli superati');
process.exitCode = failed ? 1 : 0;
