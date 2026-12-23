// Bakes motion-capture get-ups into lib/getup-data.js: the thirteen points of lib/ragdoll.js, rebuilt with the game
// body's own bone lengths from the recorded bone directions, grounded, 15 frames a second.
// Source: CMU Graphics Lab Motion Capture Database, BVH conversion by B. Hahne (github.com/una-dinosauria/cmu-mocap).
// Usage: node tools/bake-getup.mjs <folder with the .bvh files>
import { readFileSync, writeFileSync } from 'node:fs';
const DIR = process.argv[2], CLIPS = ['139_16', '139_17', '139_18', '140_01', '140_02', '140_03', '140_04', '140_08', '140_09'];
// the useful part of each recording, in seconds, chosen by looking at it
const CUT = { '139_16': [1, 4], '139_17': [1, 5.2], '139_18': [1, 4.8], '140_01': [1.2, 4.6], '140_02': [1, 5.2], '140_03': [1.2, 6.2], '140_04': [2.2, 7], '140_08': [1.2, 5.2], '140_09': [.3, 4.8] };
const RAD = [.11, .11, .09, .09, .11, .06, .06, .05, .05, .07, .07, .06, .06], OUT = 15;

function parse(text) {
  const t = text.split(/\s+/).filter(Boolean), joints = [], stack = []; let i = 0, cur = null;
  while (t[i] !== 'MOTION') {
    if (t[i] === 'ROOT' || t[i] === 'JOINT') { const j = { name: t[i+1], parent: cur, ch: [], off: [0, 0, 0] }; joints.push(j); stack.push(cur); cur = j; i += 2; }
    else if (t[i] === 'End') { stack.push(cur); cur = { name: cur.name + 'End', parent: cur, ch: [], off: [0, 0, 0] }; joints.push(cur); i += 2; }
    else if (t[i] === 'OFFSET') { cur.off = [+t[i+1], +t[i+2], +t[i+3]]; i += 4; }
    else if (t[i] === 'CHANNELS') { const n = +t[i+1]; cur.ch = t.slice(i+2, i+2+n); i += 2 + n; }
    else if (t[i] === '}') { cur = stack.pop(); i++; }
    else i++;
  }
  const n = +t[i+2], dt = +t[i+5]; i += 6; const frames = [];
  for (let f = 0; f < n; f++) { const pos = {}; const world = new Map();
    for (const j of joints) { let p = [...j.off], R = [1,0,0, 0,1,0, 0,0,1];
      for (const c of j.ch) { const v = +t[i++]; if (c === 'Xposition') p[0] = v; else if (c === 'Yposition') p[1] = v; else if (c === 'Zposition') p[2] = v; else R = mul(R, rot(c[0], v * Math.PI / 180)); }
      const P = j.parent && world.get(j.parent); const at = P ? add(P.p, apply(P.R, p)) : p; world.set(j, { p: at, R: P ? mul(P.R, R) : R }); pos[j.name] = at; }
    frames.push(pos); }
  return { frames, dt };
}
const rot = (a, v) => { const c = Math.cos(v), s = Math.sin(v); return a === 'X' ? [1,0,0, 0,c,-s, 0,s,c] : a === 'Y' ? [c,0,s, 0,1,0, -s,0,c] : [c,-s,0, s,c,0, 0,0,1]; };
const mul = (a, b) => [0,1,2,3,4,5,6,7,8].map(k => { const r = k/3|0, c = k%3; return a[r*3]*b[c] + a[r*3+1]*b[3+c] + a[r*3+2]*b[6+c]; });
const apply = (R, v) => [R[0]*v[0]+R[1]*v[1]+R[2]*v[2], R[3]*v[0]+R[4]*v[1]+R[5]*v[2], R[6]*v[0]+R[7]*v[1]+R[8]*v[2]];
const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], mid = (a, b) => [(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2], mulS = (a, k) => [a[0]*k, a[1]*k, a[2]*k];
const len = a => Math.hypot(...a), unit = a => mulS(a, 1/(len(a)||1)), dir = (a, b) => unit(sub(b, a));

// one recorded frame -> the thirteen points of the game body
function body(f, k) {
  const hip = mid(f.LeftUpLeg, f.RightUpLeg), sh = mid(f.LeftArm, f.RightArm), up = dir(hip, sh), across = dir(f.LeftUpLeg, f.RightUpLeg), shx = dir(f.LeftArm, f.RightArm);
  const c = mulS(hip, k), chest = add(c, mulS(up, .49)), out = [];
  out[0] = add(c, mulS(across, -.092)); out[1] = add(c, mulS(across, .092)); out[2] = add(chest, mulS(shx, -.19)); out[3] = add(chest, mulS(shx, .19));
  out[4] = add(chest, mulS(dir(sh, f.HeadEnd || f.Head), .25));
  for (const [s, side] of [['Left', 0], ['Right', 1]]) {
    out[5+side] = add(out[2+side], mulS(dir(f[s+'Arm'], f[s+'ForeArm']), .295)); out[7+side] = add(out[5+side], mulS(dir(f[s+'ForeArm'], f[s+'Hand']), .287));
    out[9+side] = add(out[side], mulS(dir(f[s+'UpLeg'], f[s+'Leg']), .43)); out[11+side] = add(out[9+side], mulS(dir(f[s+'Leg'], f[s+'Foot']), .41));
  }
  const low = Math.min(...out.map((p, i) => p[1] - RAD[i]));
  for (const p of out) p[1] -= low;
  return out;
}

const clips = [];
for (const name of CLIPS) {
  const { frames, dt } = parse(readFileSync(`${DIR}/${name}.bvh`, 'utf8'));
  const f0 = frames[1], leg = len(sub(f0.LeftUpLeg, f0.LeftLeg)) + len(sub(f0.LeftLeg, f0.LeftFoot)), k = .84 / leg;   // frame 0 is the T pose
  const step = Math.max(1, Math.round(1 / dt / OUT)), all = [];
  for (let f = 1; f < frames.length; f += step) all.push(body(frames[f], k));
  const hipY = a => (a[0][1] + a[1][1]) / 2, upY = a => ((a[2][1] + a[3][1]) / 2 - hipY(a)) / .49;
  const [a, b] = CUT[name].map(t => Math.min(all.length - 1, Math.round(t / (step * dt))));
  const clip = all.slice(a, b + 1), o = mid(clip[0][0], clip[0][1]);
  const s = clip[0], up = unit(sub(mid(s[2], s[3]), mid(s[0], s[1]))), across = unit(sub(s[1], s[0])), back = [across[1]*up[2]-across[2]*up[1], across[2]*up[0]-across[0]*up[2], across[0]*up[1]-across[1]*up[0]];
  console.log(name, 'seconds', (clip.length / OUT).toFixed(1), 'starts: hip', hipY(s).toFixed(2), 'up', up[1].toFixed(2), 'back', back[1].toFixed(2), 'across', across[1].toFixed(2));
  const data = new Int16Array(clip.length * 39);
  clip.forEach((pts, i) => pts.forEach((p, j) => data.set([Math.round((p[0]-o[0])*1000), Math.round(p[1]*1000), Math.round((p[2]-o[2])*1000)], i*39 + j*3)));
  clips.push({ name, data: Buffer.from(data.buffer).toString('base64') });
}
writeFileSync(new URL('../lib/getup-data.js', import.meta.url), `// Generated by tools/bake-getup.mjs from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu),\n// BVH conversion by B. Hahne. The data is free to use; created with funding from NSF EIA-0196217.\nexport const FPS = ${OUT};\nexport const CLIPS = ${JSON.stringify(clips)};\n`);
