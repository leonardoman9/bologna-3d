// The railway round Bologna Centrale, from OpenStreetMap: node tools/build-rail.mjs <overpass.json> data/rail.json
// Query (© OpenStreetMap contributors, ODbL):
//   [out:json];way["railway"="rail"](44.498,11.325,44.515,11.360);out geom;
// Only the track in the open near the station; the high speed line underground is built by lib/binari-under.js.
import { readFileSync, writeFileSync } from 'node:fs';

const [,, src, out = 'data/rail.json'] = process.argv;
const LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0 * Math.PI / 180;
const MLAT = 111132.92 - 559.82 * Math.cos(2 * r0) + 1.175 * Math.cos(4 * r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3 * r0);
const O = [6.6, -1336.3], C = .9830, S = .1832;                    // the frame of lib/station-plan.js
const xz = p => [(p.lon - LON0) * MLON, -(p.lat - LAT0) * MLAT];
const local = ([x, z]) => [(x - O[0]) * C + (z - O[1]) * S, (x - O[0]) * S - (z - O[1]) * C];
const BOX = { u0: -900, u1: 900, d0: -130, d1: 230 };
const inside = p => { const [u, d] = local(p); return u > BOX.u0 && u < BOX.u1 && d > BOX.d0 && d < BOX.d1; };

const osm = JSON.parse(readFileSync(src)), nodes = new Map(osm.elements.filter(e => e.type === 'node').map(e => [e.id, e]));
const ways = [];
for (const e of osm.elements) {
  const t = e.tags || {}; if (e.type !== 'way' || t.railway !== 'rail' || (t.tunnel && t.tunnel !== 'no') || +t.layer < 0) continue;
  const pts = (e.geometry || e.nodes.map(n => nodes.get(n))).map(xz);
  let run = [];
  const end = () => { if (run.length > 1) ways.push(run); run = []; };
  for (let i = 0; i < pts.length; i++) {
    if (inside(pts[i]) || (i && inside(pts[i - 1])) || (pts[i + 1] && inside(pts[i + 1]))) run.push(pts[i].map(v => Math.round(v * 100) / 100)); else end();
  }
  end();
}
writeFileSync(out, JSON.stringify({ source: '© OpenStreetMap contributors (ODbL)', ways }));
console.log(`${ways.length} ways, ${Math.round(ways.reduce((s, w) => s + w.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - w[i][0], p[1] - w[i][1]), 0), 0))} m of track`);
