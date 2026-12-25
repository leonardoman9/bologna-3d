// Build the daily-rhythm places from the same OSM query used for city props and crowds.
// Usage: node tools/build-daily-places.mjs <r6.json> <data directory>
import fs from 'node:fs';
const [, , source, out] = process.argv;
if (!source || !out) throw new Error('uso: node tools/build-daily-places.mjs <r6.json> <data>');
const elements = JSON.parse(fs.readFileSync(source, 'utf8')).elements;
const lat0 = 44.4938, lon0 = 11.3430, a = lat0 * Math.PI / 180;
const mlat = 111132.92 - 559.82 * Math.cos(2*a) + 1.175 * Math.cos(4*a), mlon = 111412.84 * Math.cos(a) - 93.5 * Math.cos(3*a);
const places = [];
for (const e of elements) {
  const amenity = e.tags?.amenity;
  const type = /^(school|kindergarten)$/.test(amenity) ? 'school' : /^(bar|pub|nightclub)$/.test(amenity) ? 'nightlife' : null;
  if (!type) continue;
  const g = e.center ? [e.center] : e.lat != null ? [e] : (e.geometry || []).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (!g.length) continue;
  const lat = g.reduce((s, p) => s + p.lat, 0) / g.length, lon = g.reduce((s, p) => s + p.lon, 0) / g.length;
  const x = Math.round((lon-lon0)*mlon*10)/10, z = Math.round(-(lat-lat0)*mlat*10)/10;
  if (!Number.isFinite(x) || !Number.isFinite(z) || places.some(p => p.type === type && Math.hypot(p.x-x,p.z-z) < 20)) continue;
  places.push({ x, z, type });
}
fs.writeFileSync(`${out}/daily-places.json`, JSON.stringify(places));
console.log(`daily-places.json: ${places.length} luoghi`);
