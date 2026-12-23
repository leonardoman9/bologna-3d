// Build the independent multimodal map from the same OSM ways as build-city.mjs.
// Usage: node tools/build-navigation.mjs <OSM directory> <data directory>
// Distances in decimetres and speeds in km/h. Directions have masks 1 car, 2 bike, 4 walking.
import fs from 'node:fs';
const [,, raw, data] = process.argv;
const input = JSON.parse(fs.readFileSync(`${raw}/r2.json`, 'utf8')).elements;
const LAT = 44.4938, LON = 11.3430, rad = LAT * Math.PI / 180;
const MLAT = 111132.92 - 559.82 * Math.cos(2 * rad) + 1.175 * Math.cos(4 * rad);
const MLON = 111412.84 * Math.cos(rad) - 93.5 * Math.cos(3 * rad);
const coords = p => [Math.round((p.lon - LON) * MLON * 10), Math.round(-(p.lat - LAT) * MLAT * 10)];
const pair = (a, b) => `${a[0]},${a[1]},${b[0]},${b[1]}`;
const permitted = new Map();
// Keep the game traffic network's collision-aware car and bike permissions.
for (const k of JSON.parse(fs.readFileSync(`${data}/graph/index.json`))) {
  const tile = JSON.parse(fs.readFileSync(`${data}/graph/${k}.json`));
  for (const e of tile.e) {
    const p = e[13], mask = e[4] & 3;
    for (let i = 2; i < p.length; i += 2) {
      const a = p.slice(i - 2, i), b = p.slice(i, i + 2);
      for (const id of [pair(a, b), pair(b, a)]) permitted.set(id, (permitted.get(id) || 0) | mask);
    }
  }
}
const CLASS = { path: 0, footway: 0, steps: 0, cycleway: 1, pedestrian: 2, service: 3, track: 3, living_street: 4, residential: 5, unclassified: 6, tertiary: 7, secondary: 8, primary: 9, trunk: 10, motorway: 11, busway: 7, road: 5 };
const SPEED = [5, 20, 12, 15, 15, 30, 40, 40, 50, 50, 90, 110];
const denied = v => /^(no|private|customers|delivery|military|emergency|dismount)$/.test(v || '');
const explicit = v => /^(yes|designated|permissive)$/.test(v || '');
function access(t, k) {
  const general = t.access;
  const car = k >= 3 && !['track', 'busway'].includes(t.highway) && !denied(t.motorcar || t.motor_vehicle || t.vehicle || general);
  const bike = k < 11 && (k > 0 || explicit(t.bicycle)) && t.highway !== 'steps' && !denied(t.bicycle || t.vehicle || general) && (k < 10 || explicit(t.bicycle));
  const foot = (k < 10 || explicit(t.foot)) && (!denied(t.foot || general)) && (k !== 1 || t.foot !== 'no');
  return (car ? 1 : 0) | (bike ? 2 : 0) | (foot ? 4 : 0);
}
function directions(t, k, allowed) {
  let forward = allowed, backward = allowed;
  const oneway = t.oneway || (t.junction === 'roundabout' || t.junction === 'circular' || k === 11 ? 'yes' : 'no');
  const restrict = (mask, dir) => {
    if (dir === '-1') forward &= ~mask;
    else if (/^(yes|1|true)$/.test(dir)) backward &= ~mask;
  };
  restrict(1, t['oneway:motor_vehicle'] || oneway);
  const contra = Object.entries(t).some(([key, val]) => key.startsWith('cycleway') && /^opposite/.test(val));
  restrict(2, t['oneway:bicycle'] || (contra ? 'no' : oneway));
  restrict(4, t['oneway:foot'] || 'no');
  return [forward, backward];
}
const ways = [], uses = new Map();
for (const e of input) {
  const t = e.tags || {}, highway = t.highway?.replace(/_link$/, ''), k = CLASS[highway];
  if (e.type !== 'way' || k == null || !e.nodes || !e.geometry || t.area === 'yes' || t.indoor === 'yes' || t.tunnel === 'yes' || (+t.layer < 0 && t.tunnel !== 'building_passage')) continue;
  const points = e.geometry.map(coords), allowed = access(t, k), [f, b] = directions(t, k, allowed);
  // Access differences along collision-filtered traffic edges must remain separate edges.
  const segments = [];
  for (let i = 1; i < points.length; i++) {
    const allow = (permitted.get(pair(points[i - 1], points[i])) || 0) | 4;
    segments.push([f & allow, b & allow]);
  }
  const speed = Math.max(5, Math.min(130, parseInt(t.maxspeed) || SPEED[k]));
  ways.push({ ids: e.nodes, points, segments, k, speed, steps: highway === 'steps', permit: /destination|permit/.test(t.motor_vehicle || t.access || '') });
  e.nodes.forEach(n => uses.set(n, (uses.get(n) || 0) + 1));
}
const nodes = [], edges = [], ids = new Map();
const node = (id, p) => {
  if (!ids.has(id)) { ids.set(id, nodes.length / 2); nodes.push(...p); }
  return ids.get(id);
};
let counts = [0, 0, 0];
for (const w of ways) {
  let start = 0;
  for (let i = 1; i < w.points.length; i++) {
    const [f, b] = w.segments[i - 1], next = w.segments[i];
    if (i !== w.points.length - 1 && uses.get(w.ids[i]) === 1 && next[0] === f && next[1] === b) continue;
    const p = w.points.slice(start, i + 1), a = node(w.ids[start], p[0]), z = node(w.ids[i], p.at(-1)); start = i;
    if (p.every(q => q[0] === p[0][0] && q[1] === p[0][1])) continue;
    for (let j = 0; j < 3; j++) if ((f | b) & (1 << j)) counts[j]++;
    edges.push([a, z, f, b, w.k, w.speed, (w.steps ? 1 : 0) | (w.permit ? 2 : 0), p.flat()]);
  }
}
fs.writeFileSync(`${data}/navigation.json`, JSON.stringify({ nodes, edges }));
console.log({ nodes: nodes.length / 2, edges: edges.length, car: counts[0], bike: counts[1], foot: counts[2] });
