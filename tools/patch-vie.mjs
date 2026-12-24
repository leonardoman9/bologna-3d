// Usage: node tools/patch-vie.mjs [data-dir]   (idempotent; run after build-roadgraph and build-props)
// Via Zamboni, Via del Pratello, Via San Vitale and Via Petroni, against OpenStreetMap (checked December 2026):
// - gives motor traffic to the stretches that carry it in reality but were left without by the graph builder (Petroni,
//   the Torresotto of San Vitale) and to the resident-only Pratello, one-way the way the map's edges run;
// - takes away parked vehicles and planters that stood in the carriageway.
import fs from 'node:fs';
const dir = process.argv[2] || 'data';
const CAR = 1, PERMIT = 32;
// first and last point of each edge, extra flags
const EDGES = [
  [-951.1, -184.5, -803.1, -189.3, 32],   // Pratello
  [-803.1, -189.3, -673.1, -193.1, 32],   // Pratello
  [-643.9, -193.1, -587.9, -194.8, 32],   // Pratello
  [-587.9, -194.8, -493.1, -205.7, 32],   // Pratello
  [-493.1, -205.7, -483.1, -202.1, 32],   // Pratello
  [-1139.2, -179.7, -1144.8, -198.7, 32],   // Pratello, way out
  [-951.1, -184.5, -1054.9, -181.5, 32],   // Pratello
  [-1054.9, -181.5, -1128.3, -179.8, 32],   // Pratello
  [-1128.3, -179.8, -1139.2, -179.7, 32],   // Pratello
  [606.3, -239.5, 718.5, -42.7, 0],   // Petroni
  [701.2, -44.5, 691.3, -46.2, 0],   // San Vitale
  [686.7, -46.7, 620.8, -52, 0],   // San Vitale
];
// OpenStreetMap centre lines
const LINES = {
  zamboni: [[304.5,-81],[305,-82.1],[315.7,-102.3],[317.6,-105.4],[319.1,-107.4],[333.4,-121.2],[349,-132.9],[358,-140.6],[385.7,-153.3],[455.8,-191.1],[456.7,-191.6],[462.4,-194.8],[506.5,-218.1],[523.9,-227.7],[529.3,-230.6],[569.8,-252.1],[579.4,-257.2],[583.4,-259.6],[585.3,-260.8],[588.6,-262.4],[591.3,-263.5],[612.8,-273.6],[635.4,-285.8],[643.4,-290.4],[669.2,-305.1],[745.2,-347],[798.4,-375.3],[802.1,-377.3],[838.9,-397.1],[845.6,-400.7],[847.8,-402.8],[850,-404.2],[854.5,-405.6],[879.9,-417.2],[883.1,-419],[885.5,-420.4],[893,-424],[952.8,-451.4],[995.4,-474.5],[999,-476.4],[1003.3,-478.8],[1019.8,-486.2],[1032,-491.6]],
  pratello: [[-1139.2,-179.7],[-1128.3,-179.8],[-1054.9,-181.5],[-1044.7,-181.5],[-1014.5,-181.6],[-996.9,-181.6],[-989.9,-181.7],[-985.8,-181.7],[-982.4,-181.8],[-980,-181.9],[-975.6,-182.2],[-972,-182.5],[-954.2,-184.3],[-951.1,-184.5],[-947.3,-185],[-944.2,-185.3],[-922,-187],[-914,-187.5],[-906.7,-187.9],[-899.6,-188.2],[-891.9,-188.5],[-877.9,-188.9],[-858.4,-189.4],[-841.3,-189.4],[-821.6,-189.2],[-803.1,-189.3],[-776.9,-190.4],[-727.6,-191.4],[-722,-191.8],[-719.3,-192],[-673.1,-193.1],[-669.5,-193.2],[-665,-193.2],[-661.5,-193.2],[-643.9,-193.1],[-593.3,-194.2],[-590.8,-194.4],[-587.9,-194.8],[-578.4,-196.7],[-576.4,-197],[-554.2,-199.6],[-528.4,-204.7],[-520.5,-205.5],[-507,-206.4],[-500.1,-206.6],[-497.1,-206.6],[-495.6,-206.4],[-493.1,-205.7],[-483.1,-202.1]],
  sanvitale: [[321.9,-73],[323.3,-73.1],[326.7,-73.3],[345.9,-74.3],[395.7,-76.5],[412.6,-76.8],[433.6,-75.5],[494.6,-71.5],[510.7,-69.7],[552.3,-64],[586.1,-58.5],[620.8,-52],[634.2,-50.5],[686.7,-46.7],[691.3,-46.2],[694.4,-45.7],[701.2,-44.5],[718.5,-42.7],[723.1,-41.7],[765.4,-37.8],[814.2,-33.7],[854.7,-30.1],[876.7,-28.5],[910.6,-27.3],[948.5,-27.2],[983.2,-27.3],[1018.7,-27.4],[1029.6,-27.2],[1064.9,-26.6],[1069.2,-25.8],[1075.6,-24.7],[1077.4,-24.4],[1079.2,-24],[1083.3,-24]],
  petroni: [[588.6,-262.4],[590.5,-259.9],[602.3,-244.4],[603.6,-242.9],[606.3,-239.5],[611.8,-232.9],[627.8,-210.6],[649.2,-182],[667.1,-158],[669.2,-155.2],[692.5,-125.4],[703.2,-112.1],[706.4,-108.1],[708.1,-105.6],[710.9,-101.5],[712.2,-97.9],[717.6,-70.1],[718.4,-64.7],[719.2,-49.3],[718.9,-47.4],[718.5,-43.9],[718.5,-42.7]],
};
const segD = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1], u = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1))); return Math.hypot(x-a[0]-u*dx, z-a[1]-u*dz); };
const dist = (x, z, keys = Object.keys(LINES)) => Math.min(...keys.flatMap(k => LINES[k].slice(1).map((b, i) => segD(x, z, LINES[k][i], b))));
// Via Zamboni between Piazza Rossini and Piazza Verdi has a cycle lane and pavements, no parking
const noParking = (x, z) => x > 440 && x < 600 && z > -275 && z < -180 && dist(x, z, ['zamboni']) < 6;
const near = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]) < 1.5;

const files = fs.readdirSync(`${dir}/graph`).filter(f => f !== 'index.json').map(f => ({ f, d: JSON.parse(fs.readFileSync(`${dir}/graph/${f}`)) }));
let edges = 0, parked = 0, planters = 0;
const gained = new Map();                    // node id -> car edges it has gained
for (const { d } of files) {
  for (const e of d.e) {
    const p = e[13], a = [p[0]/10, p[1]/10], b = [p[p.length-2]/10, p[p.length-1]/10];
    if (noParking(a[0]/2+b[0]/2, a[1]/2+b[1]/2)) e[9] = e[10] = 0;
    const s = EDGES.find(s => near(a, [s[0], s[1]]) && near(b, [s[2], s[3]])); if (!s || e[4] & CAR) continue;
    e[4] |= CAR | s[4]; e[5] = 1; e[6] = 0; edges++;
    for (const n of [e[1], e[2]]) gained.set(n, (gained.get(n) || 0) + 1);
  }
  const keep = []; for (let i = 0; i < d.p.length; i += 3) { const x = d.p[i]/10, z = d.p[i+1]/10; if (dist(x, z) < 1.7 || noParking(x, z)) parked++; else keep.push(d.p[i], d.p[i+1], d.p[i+2]); } d.p = keep;
}
for (const { f, d } of files) { for (const n of d.n) n[3] += gained.get(n[0]) || 0; fs.writeFileSync(`${dir}/graph/${f}`, JSON.stringify(d)); }
for (const f of fs.readdirSync(`${dir}/props`)) {
  if (f === 'species.json') continue; const d = JSON.parse(fs.readFileSync(`${dir}/props/${f}`)); let changed = false;
  for (const [k, t] of Object.entries(d)) { const l = t.p?.planter; if (!l) continue; const [i, j] = k.split(',').map(Number), keep = [];
    for (let n = 0; n < l.length; n += 4) { if (dist(i*500 + l[n]/100, j*500 + l[n+1]/100) < 2) { planters++; changed = true; } else keep.push(...l.slice(n, n+4)); } t.p.planter = keep; }
  if (changed) fs.writeFileSync(`${dir}/props/${f}`, JSON.stringify(d));
}
console.log({ edges, parked, planters });
