// Openings in the paving (stairs going down): nobody of the crowd stands or walks over them. geo.pits are rectangles
// { x, z (centre), ax, az (unit axis), hl, hw (half length and width) }.
export function addPit(geo, corners) {
  const [a, b, , d] = corners, cx = (corners[0][0] + corners[2][0]) / 2, cz = (corners[0][1] + corners[2][1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.hypot(d[0] - a[0], d[1] - a[1]);
  (geo.pits ||= []).push({ x: cx, z: cz, ax: (b[0] - a[0]) / l, az: (b[1] - a[1]) / l, hl: l / 2, hw: w / 2, r: Math.hypot(l, w) / 2 });
}
// whoever is over one is put back at its nearest edge
export function offPits(geo, p, m = .2) {
  for (const q of geo.pits || []) {
    const dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(dx) > q.r + 1 || Math.abs(dz) > q.r + 1) continue;
    const u = dx * q.ax + dz * q.az, w = dz * q.ax - dx * q.az, a = q.hl + m - Math.abs(u), b = q.hw + m - Math.abs(w); if (a <= 0 || b <= 0) continue;
    if (a < b) { const k = (u < 0 ? -a : a); p.x += q.ax * k; p.z += q.az * k; } else { const k = (w < 0 ? -b : b); p.x -= q.az * k; p.z += q.ax * k; }
    return true;
  }
  return false;
}
