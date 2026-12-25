// Bakes boxing and kicking motion capture into lib/fight-data.js: the player's punches and kick in first person
// (lib/fp-fight.js). For each move: shoulder, elbow and wrist of both arms (hip, knee and ankle for the kick), in
// metres from the base of the neck, x right, y up, z back, turned so that the blow goes straight ahead, 60 frames a second.
// Source: CMU Graphics Lab Motion Capture Database, BVH conversion by B. Hahne (github.com/una-dinosauria/cmu-mocap).
// Usage: node tools/bake-fight.mjs <folder with the .bvh files>
import { readFileSync, writeFileSync } from 'node:fs';
import { parse, add, sub, mid, unit, len, mulS } from './mocap.mjs';
const DIR = process.argv[2], FPS = 60, ARM = .30 + .262, LEG = .41 + .405;
// move: recording, window in seconds [start of the wind-up, contact, back on guard], which side strikes
const MOVES = {
  jab:      { f: '14_02', t: [1.99, 2.22, 2.52], side: 'Left' },
  cross:    { f: '14_01', t: [8.36, 8.62, 8.95], side: 'Right' },
  hook:     { f: '14_01', t: [17.62, 17.91, 18.14], side: 'Left' },
  uppercut: { f: '14_02', t: [34.66, 35.05, 35.36], side: 'Right' },
  kick:     { f: '135_04', t: [0, 0, 0], side: 'Right', leg: true },
};
const cache = {}, out = {};
for (const [name, m] of Object.entries(MOVES)) {
  const { frames, dt } = cache[m.f] ||= parse(readFileSync(`${DIR}/${m.f}.bvh`, 'utf8'));
  const chain = m.leg ? ['UpLeg', 'Leg', 'Foot'] : ['Arm', 'ForeArm', 'Hand'], S = m.side;
  let [a, hit, b] = m.t.map(t => Math.round(t / dt));
  if (m.leg) {                                          // the contact is where the foot is furthest from the hip, forwards
    const reach = f => { const d = sub(f[S + 'Foot'], f[S + 'UpLeg']); return Math.hypot(d[0], d[2]) + Math.max(0, d[1]) * .5; };
    hit = 1; for (let i = 1; i < frames.length; i++) if (reach(frames[i]) > reach(frames[hit])) hit = i;
    a = Math.max(1, hit - Math.round(.55 / dt)); b = Math.min(frames.length - 1, hit + Math.round(.6 / dt));
  }
  const H = frames[hit], d = sub(H[S + chain[2]], H[S + chain[0]]), z = unit([-d[0], 0, -d[2]]), x = [z[2], 0, -z[0]];      // z = away from the blow
  const L = f => len(sub(f[S + chain[1]], f[S + chain[0]])) + len(sub(f[S + chain[2]], f[S + chain[1]]));
  const k = (m.leg ? LEG : ARM) / L(H), base = mid(frames[a].LeftArm, frames[a].RightArm);
  const sides = m.leg ? [S] : ['Left', 'Right'], rows = [];
  const step = 1 / FPS / dt;
  for (let i = a; i <= b + 1e-6; i += step) {
    const f = frames[Math.round(i)], row = [];
    for (const s of sides) for (const j of chain) { const p = mulS(sub(f[s + j], base), k); row.push(...[p[0]*x[0] + p[2]*x[2], p[1], p[0]*z[0] + p[2]*z[2]].map(v => Math.round(v * 1000))); }
    rows.push(row);
  }
  out[name] = { src: m.f, side: S === 'Left' ? -1 : 1, hit: Math.round((hit - a) / step), d: rows };
  const at = rows[out[name].hit], o = m.leg ? 0 : S === 'Left' ? 0 : 9;
  console.log(name, m.f, rows.length, 'frames, contact', out[name].hit, 'striking end at contact (mm):', at.slice(o + 6, o + 9).join(' '), 'start:', rows[0].slice(o + 6, o + 9).join(' '));
}
writeFileSync(new URL('../lib/fight-data.js', import.meta.url), `// Written by tools/bake-fight.mjs from CMU motion capture (free to use; CREDITS.md). Do not edit.\nexport const FPS = ${FPS};\nexport const CLIPS = ${JSON.stringify(out)};\n`);
