// Via delle Moline as it stands (piani/via-delle-moline.md): plaster colours of the fronts from Street View, the two kinds of
// portico on the north-east side, and no generic cafe terraces in the street (the real ones are drawn by layers/moline*.js).
// Run after patch-portici.mjs "Via delle Moline" and after every build-city / build-props; running it twice is harmless.
import fs from 'node:fs';
const LINE = [[267.7, -532.3], [293.6, -520.1], [313.3, -510.6], [329.6, -497.2], [355.4, -480.2], [373.8, -467.8], [401.9, -448], [421, -431.9], [435.5, -415.5]];
const dist = (x, z) => LINE.slice(1).reduce((d, b, i) => { const a = LINE[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.min(d, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)); }, 1e9);
// [a point of the facade along the street, colour, portico style]
const FRONTS = [
  [[283.4, -532.9], '#c8693f'], [[293.6, -528.1], '#c8693f'], [[304.9, -523.3], '#d9825c'], [[326.4, -502.9], '#d9c29a'], [[333, -498], '#cf8a66', 'arch'],
  [[342.7, -491.7], '#cf8a66', 'arch'], [[353.6, -484.7], '#cf8a66', 'arch'], [[360, -480.6], '#d6a24e', 'beam'], [[366.7, -476.4], '#d6a24e', 'beam'],
  [[383.5, -465], '#a9765a'], [[396.6, -455.6], '#a9765a'], [[409.5, -446.2], '#a9765a'], [[419.3, -437.9], '#a9765a'], [[427.3, -429.4], '#a9765a'],
  [[276.8, -518], '#b4735a'], [[291, -514.7], '#c96f4a'], [[307.5, -507.2], '#d9795a'], [[323.2, -496.9], '#dd8f72'], [[341.7, -484.5], '#d98a74'], [[359.7, -472.7], '#e0955a'], [[381.7, -457.7], '#dcb473'], [[406.3, -439.2], '#d9b06a'],
];
const inPoly = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const onEdge = (b, [x, z]) => b.p[0].some((a, i) => { const c = b.p[0][(i + 1) % b.p[0].length], ex = c[0] - a[0], ez = c[1] - a[1], t = ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez); return t > 0 && t < 1 && Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) < .25; });
const dir = process.argv[2] || 'data'; let painted = 0, removed = 0; const done = new Set();
for (const f of fs.readdirSync(dir + '/t')) { const path = `${dir}/t/${f}`, T = JSON.parse(fs.readFileSync(path)); let changed = false;
  for (const cell of Object.values(T)) for (const b of cell.b) FRONTS.forEach(([p, col, style], i) => { if (done.has(i) || !onEdge(b, p)) return; done.add(i); painted++; b.col = col; if (style && b.gf) b.gf.style = style; changed = true; });
  if (changed) fs.writeFileSync(path, JSON.stringify(T)); }
for (const f of fs.readdirSync(dir + '/props')) { if (f === 'species.json') continue; const path = `${dir}/props/${f}`, d = JSON.parse(fs.readFileSync(path)); let changed = false;
  for (const [k, P] of Object.entries(d)) { const [ti, tj] = k.split(',').map(Number);
    for (const type of ['table', 'chair', 'parasol', 'menu', 'flowers', 'crate', 'box']) { const a = P.p?.[type]; if (!a) continue; const keep = [];
      for (let i = 0; i < a.length; i += 4) if (dist(ti * 500 + a[i] / 100, tj * 500 + a[i + 1] / 100) < (type === 'table' || type === 'chair' || type === 'parasol' ? 9.5 : 6.5)) removed++; else keep.push(a[i], a[i + 1], a[i + 2], a[i + 3]);
      if (keep.length !== a.length) { P.p[type] = keep; changed = true; } } }
  if (changed) fs.writeFileSync(path, JSON.stringify(d)); }
// racks with their bikes, glass bells at the corner of Via Oberdan, planters along the walls: ordinary physical props
// [type, point of a wall, metres out from it towards the street, facing, variant]
const ADD = [['rack', [277.5, -517.9], .7], ['bike', [277.5, -517.9], .7], ['rack', [278.5, -517.8], .7], ['rack', [397, -455.3], .6], ['bike', [397, -455.3], .6], ['rack', [397.8, -454.7], .6], ['bike', [397.8, -454.7], .6],
  ['recycle', [269.7, -511], .9, 2], ['recycle', [269.5, -509.3], .9, 0], ['planter', [279.8, -534.7], .5, 1], ['planter', [287, -531.2], .5, 2], ['planter', [400.5, -442.6], .45, 4], ['planter', [412.5, -434.1], .45, 0], ['bin', [332.5, -490.6], .5], ['menu', [404.5, -440.6], .5],
  // bikes against the walls, crates of the greengrocer, menu boards, flower boxes (points already off the wall)
  ['crate', [352.7, -477.8], 0, 0], ['crate', [353.4, -477.4], 0, 1], ['crate', [354.0, -476.9], 0, 2], ['flowers', [354.9, -476.3], 0, 1], ['bike', [312.1, -504.8], 0, 3], ['bike', [320.6, -499.1], 0, 5], ['bike', [321.2, -498.7], 0, 1], ['bike', [342.0, -484.8], 0, 2], ['bike', [389.3, -452.8], 0, 6], ['bike', [412.6, -434.9], 0, 0], ['bike', [413.3, -434.4], 0, 4], ['bike', [384.5, -463.7], 0, 2], ['bike', [398.7, -453.6], 0, 7], ['bike', [399.3, -453.2], 0, 3], ['bike', [412.3, -443.7], 0, 5], ['planter', [375.6, -462.6], 0, 1], ['planter', [419.4, -429.8], 0, 3], ['planter', [280.1, -534.1], 0, 2], ['planter', [309.0, -520.5], 0, 0], ['bin', [328.9, -493.5], 0, 0], ['bin', [379.6, -467.2], 0, 0], ['bin', [392.8, -450.2], 0, 0], ['menu', [304.7, -522.1], 0, 0], ['menu', [361.7, -473.1], 0, 1], ['menu', [410.7, -437.4], 0, 2], ['menu', [377.2, -462.4], 0, 0], ['box', [295.2, -514.0], 0, 0], ['box', [323.9, -496.9], 0, 0], ['box', [406.7, -447.9], 0, 0], ['flowers', [388.1, -453.6], 0, 2], ['flowers', [324.8, -503.7], 0, 3]];
const near = (p, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez))); return [a[0] + ex * t, a[1] + ez * t]; };
let added = 0; const files = new Map();
for (const [type, p, out, v = 0] of ADD) {
  // towards the closest point of the street's line, whichever side the wall is on
  const q = LINE.slice(1).map((b, i) => near(p, LINE[i], b)).sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]))[0], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const x = p[0] + n[0] * out, z = p[1] + n[1] * out, ti = Math.floor(x / 500), tj = Math.floor(z / 500), k = `${ti},${tj}`, yaw = Math.round(Math.atan2(n[0], n[1]) * 57.2958);
  for (const f of fs.readdirSync(dir + '/props')) { if (f === 'species.json') continue; const path = `${dir}/props/${f}`, d = files.get(path) || JSON.parse(fs.readFileSync(path)); if (!d[k]) continue; files.set(path, d);
    const a = d[k].p[type] ||= [], cx = Math.round((x - ti * 500) * 100), cz = Math.round((z - tj * 500) * 100); let there = false; for (let i = 0; i < a.length; i += 4) if (Math.hypot(a[i] - cx, a[i + 1] - cz) < 60) there = true;
    if (!there) { a.push(cx, cz, yaw, v); added++; } break; } }
for (const [path, d] of files) fs.writeFileSync(path, JSON.stringify(d));
console.log({ propsAdded: added });
console.log({ frontsPainted: painted, missing: FRONTS.map((f, i) => done.has(i) ? null : f[0].join()).filter(Boolean), propsRemoved: removed });
