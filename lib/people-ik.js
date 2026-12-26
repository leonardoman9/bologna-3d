// Solve an arm towards a grip: the upper arm and forearm/hand lengths match
// the shared 15-bone figure. The elbow pole turns outward with the grip.
const L1 = .30, L2 = .315;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function solveGrip(x, y, z, side, grip, out) {
  const length = Math.hypot(x, y, z), d = clamp(length, .12, L1 + L2 - .004), k = d / (length || 1);
  x *= k; y *= k; z *= k;
  const elbow = Math.acos(clamp((d*d-L1*L1-L2*L2)/(2*L1*L2), -1, 1));
  const twist = side*(.25+.5*grip), se = Math.sin(elbow)*L2;
  const qx = -Math.sin(twist)*se, qy = -(L1+Math.cos(elbow)*L2), qz = -Math.cos(twist)*se;
  const A = Math.hypot(qx,qy), ph = Math.atan2(qy,qx), ac = Math.acos(clamp(x/A,-1,1));
  let b = wrap(-ph-ac); const c = wrap(-ph+ac); if (Math.abs(c)<Math.abs(b)) b=c;
  const Y = qx*Math.sin(b)+qy*Math.cos(b);
  out[0] = wrap(Math.atan2(z,y)-Math.atan2(qz,Y)); out[1] = side*b; out[2] = twist; out[3] = elbow;
  return out;
}
