// Usage: node tools/build-far-traffic.mjs [data-dir]   (no network; run after build-roadgraph and its patches)
// From <data-dir>/graph writes <data-dir>/traffic-far.bin (lib/far-data.js): the streets of class tertiary and up where
// cars drive in the open, with the lanes each way, the speed, the width and the straightest way on past each end.
import fs from 'node:fs';
import { Graph, CAR, HIDDEN } from '../lib/roadgraph.js';
import { layout, MAGIC, VERSION, UNIT } from '../lib/far-data.js';
const dir = process.argv[2] || 'data', MAIN = 7, SHARP = -.35;

// the game's own reader of the graph: the same cuts (ramps) and the same bridges brought back into the open
const G = new Graph({}); for (const k of JSON.parse(fs.readFileSync(`${dir}/graph/index.json`))) G.add(k, JSON.parse(fs.readFileSync(`${dir}/graph/${k}.json`)));
const E = [...G.edges.values()].filter(e => e.k >= MAIN && e.flags & CAR && !(e.flags & HIDDEN) && e.lf + e.lb > 0).sort((a, b) => a.id - b.id);
const index = new Map(E.map((e, i) => [e, i]));
const onward = (e, n) => {      // having driven e up to node n
  const back = G.heading(e, n); let best = -1, bd = SHARP;
  for (const o of n.es) {
    if (o === e || !index.has(o)) continue;
    const way = o.a === n && o.lf ? 1 : o.b === n && o.lb ? -1 : 0; if (!way) continue;      // one-way the other way
    const h = G.heading(o, n), dot = -back[0] * h[0] - back[1] * h[1]; if (dot > bd) { bd = dot; best = index.get(o) * 2 + (way < 0 ? 1 : 0); }
  }
  return best;
};
const points = E.reduce((a, e) => a + e.p.length / 2, 0), d = layout(E.length, points);
new Uint32Array(d.buffer, 0, 4).set([MAGIC, VERSION, E.length, points]);
let at = 0, km = 0;
E.forEach((e, i) => {
  d.id[i] = e.id; d.first[i] = at; d.count[i] = e.p.length / 2; km += e.L / 1000;
  d.nextB[i] = e.lf ? onward(e, e.b) : -1; d.nextA[i] = e.lb ? onward(e, e.a) : -1;
  d.kmh[i] = Math.min(255, Math.round(e.v * 3.6)); d.w[i] = Math.min(255, Math.round(e.w * 10)); d.pl[i] = Math.round(e.pl * 10); d.pr[i] = Math.round(e.pr * 10); d.lf[i] = e.lf; d.lb[i] = e.lb;
  for (let j = 0; j < e.p.length; j++) { const q = Math.round(e.p[j] / UNIT); if (Math.abs(q) > 32767) throw new Error(`edge ${e.id}: too far from the centre`); d.p[at * 2 + j] = q; }
  at += e.p.length / 2;
});
fs.writeFileSync(`${dir}/traffic-far.bin`, new Uint8Array(d.buffer));
console.log({ edges: E.length, points, km: Math.round(km), bytes: d.buffer.byteLength });
