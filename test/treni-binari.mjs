// node test/treni-binari.mjs — broken rails: with room a train stops short, without it leaves; driven at 20 m/s no real
// bend of the station's lines throws a train off, flat out one does.
import { scene } from './treni-scene.mjs';
const { local, at } = await import('../lib/station-plan.js');
let fails = 0; const ok = (pass, what) => { console.log(pass ? 'ok  ' : 'NO  ', what); if (!pass) fails++; };
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// run 0 driven towards the east, a blast `gap` m beyond its leading end while it runs at `speed`
async function broken(gap, speed, driven = true) {
  const S = await scene(), { ctx, runs, drive } = S, r = runs.runs[0];
  const lead = () => r.own.reduce((a, c) => c.x > a.x ? c : a), c = lead(), [u] = local(c.x, c.z), [x, z] = at(u + c.L / 2 + gap, r.t.d + .5);
  const near = () => Object.assign(ctx.player, { x: lead().x, z: lead().z + 20 }); near(); ctx.camera.position.set(ctx.player.x, 2, ctx.player.z);
  if (driven) drive.take(r, 1); else { r.phase = 'leave'; r.manual = false; }
  r.v = speed; if (!driven) { drive.marks.blast(x, z, false); drive.update(1 / 60); } else ctx.bus.emit('impact', { x, z, r: 4, by: 'explosion' });
  let t = 0; while (t < 90 && !r.wreck && (Math.abs(r.v) > .05 || t < 1)) { drive.update(1 / 60); t += 1 / 60; near(); }
  const front = () => { const q = lead(); return local(q.x, q.z)[0] + q.L / 2; };
  return { S, r, marks: drive.marks.list.length, left: u + c.L / 2 + gap - front(), wreck: !!r.wreck, why: r.wreck?.why, held: !!r.drive };
}
let q = await broken(180, 20); ok(q.marks === 1 && !q.wreck && q.r.v === 0 && q.left > 2 && q.left < 25, `rotaia rotta 180 m avanti a 20 m/s: si ferma ${q.left.toFixed(0)} m prima`);
q = await broken(125, 20); ok(!q.wreck && q.left > 2, `a 125 m: si ferma ancora, ${q.left.toFixed(0)} m prima`);
q = await broken(50, 20); ok(q.wreck && q.why === 'Binario rotto', 'a 50 m e 20 m/s: non ce la fa e deraglia');
q = await broken(150, 18, false); ok(q.held && !q.wreck && q.left > 2, `un treno in orario a 18 m/s: frena e si ferma ${q.left.toFixed(0)} m prima`);
{ const x = q.r.own[0].x; for (let i = 0; i < 600; i++) q.S.drive.update(1 / 60); ok(q.r.v === 0 && Math.abs(q.r.own[0].x - x) < .1, 'e resta fermo davanti al guasto'); }

// every line of the station, both ways, held at a steady speed to its end
async function lines(speed) {
  const S0 = await scene(), out = [];
  for (const i of S0.runs.runs.map(r => r.i)) for (const end of [1, -1]) {
    const S = await scene(), { ctx, drive } = S, r = S.runs.runs[i]; if (r.phase === 'away') continue;
    for (const o of S.runs.runs) if (o !== r) o.phase = 'away';
    if (!drive.take(r, end)) continue; const dir = drive.state.end;
    let why = '';
    for (let k = 0; k < 60 * 60; k++) { r.v = dir * speed; const c = r.own[0]; Object.assign(ctx.player, { x: c.x, z: c.z + 20 }); drive.update(1 / 60); if (r.wreck) { why = r.wreck.why; break; } if (r.drive && r.drive.why === 'Fine del binario') break; }
    out.push({ i, end, why });
  }
  return out;
}
const at20 = await lines(20), bad = at20.filter(o => o.why === 'Curva troppo veloce');
ok(!bad.length, `a 20 m/s nessuna curva vera fa deragliare (${at20.length} corse, ${bad.map(o => o.i + ':' + o.end).join(' ') || 'nessuna fuori'})`);
const at44 = await lines(44), off = at44.filter(o => o.why === 'Curva troppo veloce');
ok(off.length > 0, `a 44 m/s si deraglia in curva in ${off.length} corse su ${at44.length}`);
console.log(fails ? `${fails} prove fallite` : 'tutto a posto'); process.exit(fails ? 1 : 0);
