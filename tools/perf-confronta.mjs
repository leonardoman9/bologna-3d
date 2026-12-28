// node tools/perf-confronta.mjs <prima.json> <dopo.json> — compares two results of tools/perf.mjs (piani/perf/*.json)
// and prints, scenario by scenario, how fps, p95, total CPU and the main layers, draw calls, triangles, heap,
// allocations and GC counts changed. Read-only helper for reading measurements, not a test (exit code 0 on success).
// Missing scenarios or metrics are shown as such instead of failing. Optional: TOP=8 sets how many CPU layers per
// scenario are listed (default 6).
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (args.length !== 2 || args.some(a => a === '-h' || a === '--help')) {
  console.log('uso: node tools/perf-confronta.mjs <prima.json> <dopo.json>');
  process.exit(args.length === 2 ? 0 : 1);
}
const TOP = Math.max(1, +(process.env.TOP || 6));
const read = file => {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { console.error(`non posso leggere ${file}: ${e.message}`); process.exit(1); }
};
const A = read(args[0]), B = read(args[1]);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const show = (v, o = {}) => { const n = num(v); if (n === null) return '-'; return (o.scale ? n / o.scale : n).toFixed(o.digits ?? 1) + (o.unit ?? ''); };

// One metric line: before → after, with absolute and percentage change (dashes when a side is missing).
function line(label, a, b, { digits = 1, scale = 0, unit = '' } = {}) {
  const opts = { digits, scale, unit }, x = num(a), y = num(b);
  const head = `${label.padEnd(12)} ${show(a, opts).padStart(10)} → ${show(b, opts).padStart(10)}`;
  if (x === null || y === null) return `${head}   (n/d)`;
  const d = y - x, pct = x !== 0 ? ` (${d >= 0 ? '+' : ''}${(100 * d / x).toFixed(1)}%)` : '';
  const s = v => (scale ? v / scale : v).toFixed(digits) + unit;
  return `${head}   ${d >= 0 ? '+' : ''}${s(d)}${pct}`;
}

const meta = (label, j) => {
  const size = Array.isArray(j.size) ? j.size.join('×') : '-';
  return `  ${String(label).padEnd(12)} fine=${j.fine ?? '-'}  ratio=${j.ratio ?? '-'}  qualità=${j.quality ?? '-'}  densità=${j.density ?? '-'}  schermo ${size}`;
};
console.log(`confronto prestazioni: ${A.label || args[0]} → ${B.label || args[1]}\n`);
console.log(meta(A.label || args[0], A));
console.log(meta(B.label || args[1], B));

const names = [...new Set([...Object.keys(A.scenarios || {}), ...Object.keys(B.scenarios || {})])];
let shared = 0, missing = 0;
for (const name of names) {
  const a = A.scenarios?.[name], b = B.scenarios?.[name];
  console.log(`\nscenario ${name}`);
  if (!a || !b) {
    missing++;
    const there = a ? 'prima' : 'dopo', s = a || b;
    console.log(`  mancante in «${a ? B.label || args[1] : A.label || args[0]}» (presente solo ${there}: fps ${show(s.fps)}, p95 ${show(s.p95)} ms, draw call ${show(s.calls, { digits: 0 })})`);
    continue;
  }
  shared++;
  const rows = [];
  rows.push(line('fps', a.fps, b.fps));
  rows.push(line('p95 (ms)', a.p95, b.p95));
  rows.push(line('draw call', a.calls, b.calls, { digits: 0 }));
  rows.push(line('triangoli', a.tris, b.tris, { digits: 2, scale: 1e6, unit: ' M' }));
  rows.push(line('heap (MB)', a.heapMB, b.heapMB, { digits: 0 }));
  rows.push(line('alloc (KB/s)', a.allocKBs, b.allocKBs, { digits: 0 }));
  rows.push(line('GC', a.collections, b.collections, { digits: 0 }));

  // CPU: total of all layers and the heaviest ones.
  const ca = a.cpu && typeof a.cpu === 'object' ? a.cpu : {}, cb = b.cpu && typeof b.cpu === 'object' ? b.cpu : {};
  const sum = o => { const v = Object.values(o).map(num).filter(v => v !== null); return v.length ? v.reduce((s, v) => s + v, 0) : null; };
  rows.push(line('CPU totale', sum(ca), sum(cb), { digits: 2 }));
  const keys = [...new Set([...Object.keys(ca), ...Object.keys(cb)])];
  const rank = k => Math.max(num(ca[k]) ?? -Infinity, num(cb[k]) ?? -Infinity);
  const layers = keys.filter(k => num(ca[k]) !== null || num(cb[k]) !== null).sort((x, y) => rank(y) - rank(x));
  for (const k of layers.slice(0, TOP)) rows.push(line(`  ${k}`, ca[k], cb[k], { digits: 2 }));
  if (layers.length > TOP) rows.push(`  … altri ${layers.length - TOP} layer minori (${layers.slice(TOP).map(k => k).join(', ')})`);
  for (const r of rows) console.log('  ' + r);
}
console.log(`\n${shared} scenari confrontati, ${missing} mancanti in uno dei due file`);
process.exit(0);
