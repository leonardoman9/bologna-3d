// Shared by the bake-*.mjs tools: reads a BVH file and rebuilds each frame as the thirteen points of lib/ragdoll.js
// with the game body's own bone lengths, grounded.
const RAD = [.11, .11, .09, .09, .11, .06, .06, .05, .05, .07, .07, .06, .06];

export function parse(text) {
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
export const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], mid = (a, b) => [(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2], mulS = (a, k) => [a[0]*k, a[1]*k, a[2]*k];
export const len = a => Math.hypot(...a), unit = a => mulS(a, 1/(len(a)||1)), dir = (a, b) => unit(sub(b, a));

// one recorded frame -> the thirteen points of the game body
export function body(f, k) {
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
