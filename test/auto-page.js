// Runs inside the game (from tools/vivo.mjs or test/auto.mjs): the parked vehicles as they stand around a few places,
// with their real models: over each other, over a wall, or over a post.
import { boxes } from '../lib/vehicle-hit.js';
import { clear } from '../lib/unstick.js';
const SPOTS = [[-600, 300], [900, -900], [1500, 600], [-1800, -300], [300, 1600], [-2600, -1200], [2800, -600], [200, -2400]];
export default async function (b) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), o = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, out = { veicoli: 0, sovrapposti: 0, nel_muro: 0, list: [] };
  for (const [x, z] of SPOTS) {
    b.placePlayer(x, z, 0); await b.tiles.ensure(x, z, 400); await b.traffic.graph.ensure(x, z); await sleep(2500);
    const l = b.traffic.parkedNear.filter(p => !p.gone); out.veicoli += l.length;
    for (let i = 0; i < l.length; i++) { const p = l[i], m = p.m;
      if (!clear(b.geo, m.x, m.z, m.yaw, { hw: m.hw - .05, hl: m.hl - .08 })) { out.nel_muro++; if (out.list.length < 30) out.list.push(['muro o palo', +m.x.toFixed(1), +m.z.toFixed(1), p.model]); }
      for (let j = i + 1; j < l.length; j++) if (Math.abs(l[j].m.x - m.x) < 8 && Math.abs(l[j].m.z - m.z) < 8 && boxes(m, l[j].m, o) && o.d > .08) { out.sovrapposti++; if (out.list.length < 30) out.list.push(['auto', +m.x.toFixed(1), +m.z.toFixed(1), p.model, l[j].model, +o.d.toFixed(2)]); } }
  }
  return out;
}
