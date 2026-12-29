// Runs inside the game: node tools/vivo.mjs test/torri-page.js
// Every blow on a tower shows (a hole with broken brick, dust, bricks); what brings it down is counted as before.
import { holes } from '../lib/holes.js';
import { edge } from '../lib/towers-list.js';
export default async function (b) {
  const T = b.towers, out = [], near = (d, y, side) => { const r = d.ring(y), a = r[side], c = r[(side + 1) % r.length]; return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; };
  for (const t of T.list) {
    const d = t.def, n0 = holes.length, rubble = () => T.fall.chunks.slots.length;
    let shots = 0, holed = 0, dusted = 0, falls = 0;
    for (let i = 0; t.state === 'standing' && i < 40; i++) {
      const y = 9 + (i % 4) * 4 < d.H - 2 ? 9 + (i % 4) * 4 : d.H / 2, side = i % d.ring(y).length, [x, z] = near(d, y, side), e = edge(d.ring(y), x, z);
      const before = rubble(), h = holes.length; if (!T.hit(x, y, z, e.nx, e.nz)) break; shots++;
      if (holes.length > h) holed++; if (rubble() > before) dusted++;
    }
    out.push({ name: d.name, need: d.need, shots, damage: t.damage, holed, bricks: dusted, state: t.state, holesLeft: holes.length - n0 });
  }
  // the hit that brings it down is the need-th one, every blow before it showed, and nothing is left in the air after
  const bad = out.filter(q => q.shots !== q.need || q.damage !== q.need || !q.holed || q.bricks !== q.shots || q.state !== 'falling' || q.holesLeft);
  return { ok: !bad.length, bad, towers: out.length };
}
