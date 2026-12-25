// Bakes the dropkick into lib/dropkick-data.js: take-off and flight, the thirteen points of lib/ragdoll.js with the game
// body's own bone lengths (tools/mocap.mjs), hips over the origin, facing -z, 30 frames a second.
// Source: CMU Graphics Lab Motion Capture Database, subject 90 trial 07 ("jump kick"), BVH conversion by B. Hahne
// (github.com/una-dinosauria/cmu-mocap); free to use, funded by NSF EIA-0196217.
// Changes: no dropkick is in the database, so the flying kick is made into one: towards the contact the other leg joins the
// kicking one (the same recorded leg on both sides), both are brought level ahead and the trunk is laid back.
// Usage: node tools/bake-dropkick.mjs <path to 90_07.bvh>
import { readFileSync, writeFileSync } from 'node:fs';
import { parse, body, sub, add, mid, unit, len } from './mocap.mjs';
const OUT = 30, FROM = 5.55, TO = 5.92;
const { frames, dt } = parse(readFileSync(process.argv[2], 'utf8'));
const scale = .84 / (len(sub(frames[1].LeftUpLeg, frames[1].LeftLeg)) + len(sub(frames[1].LeftLeg, frames[1].LeftFoot)));
const at = t => body(frames[Math.round(t / dt)], scale);
// the contact: which foot is out, and which way the blow goes
const end = at(TO - .03), hip = mid(end[0], end[1]), far = i => Math.hypot(end[i][0] - hip[0], end[i][2] - hip[2]);
const K = far(11) > far(12) ? 0 : 1, fw = unit([end[11 + K][0] - hip[0], 0, end[11 + K][2] - hip[2]]);
const local = (p, o) => { const d = sub(p, o); return [-fw[2] * d[0] + fw[0] * d[2], p[1], -(d[0] * fw[0] + d[2] * fw[2])]; };      // x right, -z ahead
// turned in the plane of the kick (y up, -z ahead) about o: angle of v = atan2(y, -z)
const angle = v => Math.atan2(v[1], -v[2]), turn = (p, o, a) => { const y = p[1] - o[1], f = -(p[2] - o[2]), c = Math.cos(a), s = Math.sin(a); return [p[0], o[1] + y * c + f * s, o[2] - (f * c - y * s)]; };
const n = Math.round((TO - FROM) * OUT) + 1, data = new Int16Array(n * 39);
for (let i = 0; i < n; i++) {
  const raw = at(FROM + i / OUT), o = mid(raw[0], raw[1]), p = raw.map(q => local(q, o));
  const u = i / (n - 1), w = u * u * (3 - 2 * u), H = [0, (p[0][1] + p[1][1]) / 2, 0];
  const goal = p.map(q => q.slice());
  // the trunk laid back, a little above level
  const chest = mid(p[2], p[3]), back = (Math.PI - .28) - angle(sub(chest, H));
  for (let j = 2; j <= 8; j++) goal[j] = turn(p[j], H, Math.atan2(Math.sin(back), Math.cos(back)));
  // both legs: the kicking one, brought level, one on each side
  const h = p[K], level = .04 - angle(sub(p[11 + K], h));
  const knee = sub(turn(p[9 + K], h, level), h), foot = sub(turn(p[11 + K], h, level), h);
  for (const s of [0, 1]) { const x = s ? .11 : -.11; goal[9 + s] = add(p[s], [x * .2, knee[1], knee[2]]); goal[11 + s] = add(p[s], [x * .25, foot[1] + (s ? .04 : -.02), foot[2]]); }
  const y = H[1] + (.95 - H[1]) * w;                      // the height of the jump is the game's: the hips stay where they are
  p.forEach((q, j) => data.set(q.map((v, k) => v + (goal[j][k] - v) * w).map((v, k) => Math.round((k === 1 ? v - H[1] + y : v) * 1000)), i * 39 + j * 3));
}
console.log('frames', n, 'kicking leg', K, 'contact feet', data.slice((n - 1) * 39 + 33, n * 39).join(' '), 'head', data.slice((n - 1) * 39 + 12, (n - 1) * 39 + 15).join(' '));
writeFileSync(new URL('../lib/dropkick-data.js', import.meta.url), `// Written by tools/bake-dropkick.mjs from CMU motion capture 90_07 (free to use; CREDITS.md). Do not edit.\nexport const FPS = ${OUT};\nexport const CLIP = '${Buffer.from(data.buffer).toString('base64')}';\n`);
