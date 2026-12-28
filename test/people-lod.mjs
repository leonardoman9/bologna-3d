// node test/people-lod.mjs — lib/people-lod.js (pure pedestrian LOD selection + trim protection), no browser.
import { PeopleLod, canTrim, lodRadii, EXIT_FACTOR, NEAR_CAP, MID_CAP, VISIBLE_GRACE } from '../lib/people-lod.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const rng = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const shuffle = (a, seed) => { const r = rng(seed), b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
// one frame: cands [{bid, d, actor?}], curTier by bid -> { tiers: Map(bid->tier), stats }
function frame(lod, Q, cands, cur, seed = 0) {
  const list = seed ? shuffle(cands, seed) : cands;
  lod.begin(Q);
  for (const c of list) lod.add(c.bid, c.d, cur.get(c.bid) ?? 2, !!c.actor);
  lod.solve();
  const tiers = new Map();
  for (let k = 0; k < lod.count; k++) tiers.set(lod.bid[k], lod.tier(k));
  return { tiers, stats: lod.stats() };
}
const countTiers = t => { const h = { 0: 0, 1: 0, 2: 0 }; for (const v of t.values()) h[v]++; return h; };
const sameMap = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

// 1. tables and constants
{
  check('1a soglie Q0 = 0/12', JSON.stringify(lodRadii(0)) === JSON.stringify({ n0: 0, n1: 12 }), JSON.stringify(lodRadii(0)));
  check('1b soglie Q1 = 6/22', JSON.stringify(lodRadii(1)) === JSON.stringify({ n0: 6, n1: 22 }), JSON.stringify(lodRadii(1)));
  check('1c soglie Q2 = 11/34', JSON.stringify(lodRadii(2)) === JSON.stringify({ n0: 11, n1: 34 }), JSON.stringify(lodRadii(2)));
  check('1d cap e costanti invariati (14, 48, 1.15, grazia 2 s)', NEAR_CAP === 14 && MID_CAP === 48 && EXIT_FACTOR === 1.15 && VISIBLE_GRACE === 2);
}

// 2. shuffled candidate order with constant positions: same result by persistent identity
{
  const lod = new PeopleLod(2048), cands = [];
  for (let i = 0; i < 20; i++) cands.push({ bid: 1000 + i, d: 3 + i * 0.001 });
  const base = frame(lod, 1, cands, new Map());
  const c = countTiers(base.tiers);
  check('2a 20 persone entro n0=6: cap near 14 e mid 6', c[0] === 14 && c[1] === 6 && c[2] === 0, JSON.stringify(c));
  let diffs = 0;
  for (let s = 1; s <= 50; s++) if (!sameMap(base.tiers, frame(lod, 1, cands, new Map(), s).tiers)) diffs++;
  check('2b 50 ordini mescolati: 0 assegnazioni diverse per bid', diffs === 0, `diff=${diffs}`);
  const expect0 = cands.slice(0, 14).map(x => x.bid).sort((a, b) => a - b);
  const got0 = [...base.tiers].filter(([, t]) => t === 0).map(([b]) => b).sort((a, b) => a - b);
  check('2c sono i 14 piu vicini (a parita di distanza, bid piu basso)', JSON.stringify(got0) === JSON.stringify(expect0));
  // exact ties resolved by bid
  const ties = Array.from({ length: 20 }, (_, i) => ({ bid: 20 - i, d: 3 }));
  const t = frame(lod, 1, ties, new Map(), 7);
  const nearBids = [...t.tiers].filter(([, v]) => v === 0).map(([b]) => b).sort((a, b) => a - b);
  check('2d pareggio esatto di distanza: vincono i bid piu bassi (1..14)', JSON.stringify(nearBids) === JSON.stringify(Array.from({ length: 14 }, (_, i) => i + 1)), JSON.stringify(nearBids));
}

// 3. >48 mid candidates, caps respected and deterministic
{
  const lod = new PeopleLod(2048), cands = [];
  for (let i = 0; i < 10; i++) cands.push({ bid: i, d: 3 });
  for (let i = 0; i < 60; i++) cands.push({ bid: 100 + i, d: 10 + i * 0.01 });
  const base = frame(lod, 1, cands, new Map());
  const c = countTiers(base.tiers);
  check('3a 10 entro n0 + 60 tra n0 e n1: near 10, mid 48, far 12', c[0] === 10 && c[1] === 48 && c[2] === 12, JSON.stringify(c));
  const midIds = [...base.tiers].filter(([, v]) => v === 1).map(([b]) => b).sort((a, b) => a - b);
  const expect = Array.from({ length: 48 }, (_, i) => 100 + i);
  check('3b i 48 mid sono i 48 piu vicini', JSON.stringify(midIds) === JSON.stringify(expect));
  let diffs = 0; for (let s = 1; s <= 30; s++) if (!sameMap(base.tiers, frame(lod, 1, cands, new Map(), s).tiers)) diffs++;
  check('3c 30 ordini mescolati: 0 differenze', diffs === 0, `diff=${diffs}`);
}

// 4. stationary crowd churn: input order reshuffled every frame, positions constant -> zero tier swaps after frame 1
{
  const lod = new PeopleLod(2048), r = rng(99), cands = [];
  for (let i = 0; i < 70; i++) cands.push({ bid: 500 + i, d: 1 + r() * 40 });
  let cur = new Map(), flips = 0, prev = null;
  for (let f = 0; f < 200; f++) {
    const out = frame(lod, 1, cands, cur, f + 1).tiers;
    if (prev) for (const [bid, tier] of out) if (prev.get(bid) !== tier) flips++;
    prev = out; cur = out;
  }
  check('4a 70 persone ferme, 200 frame con ordine mescolato: 0 flip dopo il primo frame', flips === 0, `flips=${flips}`);
  const c = countTiers(prev); check('4b cap rispettati (near<=14, mid<=48)', c[0] <= 14 && c[1] <= 48, JSON.stringify(c));
}

// 5. boundary oscillation (2 cm) and intentional crossings in both directions
{
  const lod = new PeopleLod(64);
  // near band: entry at n0=6, exit at 6.9
  let cur = new Map([[7, 2]]);
  let t = frame(lod, 1, [{ bid: 7, d: 5.95 }], cur).tiers; cur = t;
  check('5a entrata in near sotto 6 m (da lontano)', t.get(7) === 0, `tier=${t.get(7)}`);
  let flips = 0, prev = t.get(7);
  for (let f = 0; f < 100; f++) { const d = f % 2 ? 6.02 : 6.08; t = frame(lod, 1, [{ bid: 7, d }], cur).tiers; cur = t; if (t.get(7) !== prev) flips++; prev = t.get(7); }
  check('5b oscillazione 6,02/6,08 m per 100 frame: 0 flip, resta LOD0 nella banda', flips === 0 && prev === 0, `flips=${flips} tier=${prev}`);
  const seq = [[6.5, 0], [6.95, 1], [22.5, 1], [22.9, 1], [25.5, 2], [21.9, 1], [5.9, 0]];
  let ok = true, log = [];
  for (const [d, want] of seq) { t = frame(lod, 1, [{ bid: 7, d }], cur).tiers; cur = t; log.push(`${d}->${t.get(7)}`); if (t.get(7) !== want) ok = false; }
  check('5c attraversamenti intenzionali: 6,5 resta 0; 6,95->1; 22,9 resta 1; 25,5->2; 21,9->1; 5,9->0', ok, log.join(' '));
  // mid boundary oscillation (n1=22, exit 25.3)
  cur = new Map([[8, 2]]); t = frame(lod, 1, [{ bid: 8, d: 21.9 }], cur).tiers; cur = t;
  flips = 0; prev = t.get(8);
  for (let f = 0; f < 100; f++) { t = frame(lod, 1, [{ bid: 8, d: f % 2 ? 22.1 : 22.4 }], cur).tiers; cur = t; if (t.get(8) !== prev) flips++; prev = t.get(8); }
  check('5d oscillazione 22,1/22,4 m attorno a n1=22: 0 flip, resta LOD1', flips === 0 && prev === 1, `flips=${flips} tier=${prev}`);
}

// 6. cap competition: incumbents keep an edge (need >13% closer newcomer), displacement deterministic by (key, bid)
{
  const lod = new PeopleLod(64), cands = [];
  for (let i = 0; i < 14; i++) cands.push({ bid: 100 + i, d: 6.8 });
  cands.push({ bid: 9, d: 5.95 });
  const cur = new Map(cands.map(c => [c.bid, c.bid === 9 ? 2 : 0]));
  const r1 = frame(lod, 1, cands, cur).tiers;
  const near1 = [...r1].filter(([, v]) => v === 0).map(([b]) => b).sort((a, b) => a - b);
  check('6a nuovo a 5,95 m non scalza l\'incumbente a 6,8 m (chiave 5,95 > 6,8/1,15=5,91)', r1.get(9) === 1 && near1.every(b => b >= 100 && b < 114), JSON.stringify(near1));
  cands[cands.length - 1].d = 5.8;
  const r2 = frame(lod, 1, cands, cur).tiers;
  const near2 = [...r2].filter(([, v]) => v === 0).map(([b]) => b).sort((a, b) => a - b);
  check('6b nuovo a 5,8 m (chiave 5,8) scalza un solo incumbente, il piu alto di bid (113)', r2.get(9) === 0 && r2.get(113) === 1 && r2.get(112) === 0, JSON.stringify(near2));
  const again = frame(lod, 1, shuffle(cands, 3), cur).tiers;
  check('6c esito indipendente dall\'ordine anche sul cap', sameMap(r2, again));
}

// 7. actors: always LOD0, do not consume caps, do not displace
{
  const lod = new PeopleLod(64), cands = [{ bid: 1, d: 80, actor: true }];
  for (let i = 0; i < 15; i++) cands.push({ bid: 10 + i, d: 2 });
  const cur = new Map(); const r = frame(lod, 1, cands, cur);
  check('7a attore a 80 m resta LOD0', r.tiers.get(1) === 0);
  check('7b 14 near + 1 mid tra i non-attori; stats near=15 di cui 1 attore', r.stats.near === 15 && r.stats.mid === 1 && r.stats.actors === 1 && r.tiers.get(24) === 1, JSON.stringify(r.stats));
  const only = frame(lod, 1, [{ bid: 1, d: 80, actor: true }], new Map());
  check('7c attore da solo: LOD0', only.tiers.get(1) === 0 && only.stats.near === 1);
}

// 8. Q0: near tier disabled (n0=0), mid 12, exit band 1.15x
{
  const lod = new PeopleLod(64);
  let cur = new Map(), t = frame(lod, 0, [{ bid: 1, d: 1 }, { bid: 2, d: 11.9 }, { bid: 3, d: 12.1 }, { bid: 4, d: 5, actor: true }], cur).tiers;
  check('8a Q0 senza tier near: d=1 -> mid, 11,9 -> mid, 12,1 -> far, attore -> 0', t.get(1) === 1 && t.get(2) === 1 && t.get(3) === 2 && t.get(4) === 0, JSON.stringify([...t]));
  cur = new Map([[2, 1]]); t = frame(lod, 0, [{ bid: 2, d: 13.7 }], cur).tiers;
  const t2 = frame(lod, 0, [{ bid: 2, d: 13.9 }], cur).tiers;
  check('8b Q0 banda di uscita 13,8: 13,7 resta mid, 13,9 -> far', t.get(2) === 1 && t2.get(2) === 2, `${t.get(2)} ${t2.get(2)}`);
}

// 9. quality change Q2 -> Q1 keeps incumbents inside the band and degrades gracefully
{
  const lod = new PeopleLod(64), cur = new Map([[1, 0], [2, 1], [3, 1], [4, 1]]), cands = [{ bid: 1, d: 8 }, { bid: 2, d: 21 }, { bid: 3, d: 24 }, { bid: 4, d: 26 }];
  const q2 = frame(lod, 2, cands, cur).tiers;
  check('9a in Q2: 8->near, 21->mid, 24->mid, 26->mid', q2.get(1) === 0 && q2.get(2) === 1 && q2.get(3) === 1 && q2.get(4) === 1, JSON.stringify([...q2]));
  const q1 = frame(lod, 1, cands, q2).tiers;
  check('9b in Q1: 8->mid (8/1,15=6,96>=6), 21->mid, 24->mid (20,9<22), 26->far (22,6>=22)', q1.get(1) === 1 && q1.get(2) === 1 && q1.get(3) === 1 && q1.get(4) === 2, JSON.stringify([...q1]));
}

// 10. pooled identity reset: same slot, new lifetime (new bid, tier reset to 2) is treated as a newcomer
{
  const lod = new PeopleLod(64);
  const a = frame(lod, 1, [{ bid: 100, d: 5.9 }], new Map()).tiers;
  const b = frame(lod, 1, [{ bid: 101, d: 6.8 }], new Map([[100, 0]])).tiers; // old history under bid 100 must not apply to 101
  check('10a vita precedente near a 5,9; nuova vita (bid 101, tier 2) a 6,8 non eredita near', a.get(100) === 0 && b.get(101) === 1, `a=${a.get(100)} b=${b.get(101)}`);
}

// 11. camera turn: leaving the candidate set and coming back keeps history within the band
{
  const lod = new PeopleLod(64); let cur = new Map();
  let t = frame(lod, 1, [{ bid: 5, d: 5.8 }], cur); cur = t.tiers;
  for (let f = 0; f < 10; f++) { /* behind the camera: not in the candidate list at all */ }
  t = frame(lod, 1, [{ bid: 5, d: 6.6 }], cur); cur = t.tiers; // 6.6 < 6.9: still near
  check('11a rientro nella banda: conserva LOD0', t.tiers.get(5) === 0, `tier=${t.tiers.get(5)}`);
  t = frame(lod, 1, [{ bid: 5, d: 7.4 }], cur);
  check('11b fuori banda: scende a LOD1', t.tiers.get(5) === 1, `tier=${t.tiers.get(5)}`);
}

// 12. trim protection: recently visible people get 2 s grace; layer-owned people are never soft-trimmed
{
  const now = 100;
  check('12a visto 0,5 s fa: protetto', canTrim({ layer: false, visT: now - .5 }, now) === false);
  check('12b visto 1,99 s fa: protetto', canTrim({ layer: false, visT: now - 1.99 }, now) === false);
  check('12c visto 2 s fa: eleggibile', canTrim({ layer: false, visT: now - 2 }, now) === true);
  check('12d visto 10 s fa / mai visto: eleggibile', canTrim({ visT: -1e9 }, now) === true && canTrim({}, now) === true);
  check('12e pressione (relief): il non-layer visto di recente torna eleggibile', canTrim({ layer: false, visT: now - .5 }, now, true) === true);
  check('12f persona di layer (moline): mai nel trim morbido, nemmeno con relief', canTrim({ layer: true, visT: now - 99 }, now) === false && canTrim({ layer: true, visT: now - .1 }, now, true) === false);
  check('12g vita nuova (visT azzerato): subito eleggibile', canTrim({ layer: false, visT: -1e9 }, now, false) === true);
}

// 14. stable fixture: 0 repeated tier flips in 300 frames, no exceptions, counters coherent
{
  const lod = new PeopleLod(2048), r = rng(7), cands = [];
  for (let i = 0; i < 70; i++) cands.push({ bid: 900 + i, d: 0.8 + r() * 45, actor: i % 23 === 0 });
  let cur = new Map(), prev = null, flips = 0;
  for (let f = 0; f < 300; f++) { const out = frame(lod, 2, cands, cur, f + 11).tiers; if (prev) for (const [b, t] of out) if (prev.get(b) !== t) flips++; prev = out; cur = out; }
  check('14a Q2, 70 persone (attori inclusi), 300 frame: 0 flip dopo il primo frame', flips === 0, `flips=${flips}`);
  const nonActors = [...prev].filter(([b]) => (b - 900) % 23 !== 0).map(([, t]) => t), h = { 0: 0, 1: 0, 2: 0 }; for (const t of nonActors) h[t]++;
  check('14b cap non-attori rispettati in Q2', h[0] <= 14 && h[1] <= 48, JSON.stringify(h));
}

console.log(failed ? `\n${failed} controlli falliti` : '\ntutti i controlli superati');
process.exitCode = failed ? 1 : 0;
