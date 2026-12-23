// What one stands on at the Montagnola: levels of the paved upper sides, landings, terraces and flights of steps, in metres above the zero of the map.
// Needs data/terrain-montagnola.json (tools/build-terrain-detail.mjs). The far smaller surfaces between the walls are exact polygons of the survey.
import { LV, ZONES, FLIGHTS, CARRAMP, inRing, portico, rampY } from './montagnola-plan.js';
const J = await fetch('data/terrain-montagnola.json').then(r => r.json()), D = Math.hypot;
export const covered = (x, z) => x > J.x0 && z > J.z0 && x < J.x0+(J.w-1)*5 && z < J.z0+(J.h-1)*5;
export function top(x, z) { const u = Math.max(0, Math.min(J.w-1.001, (x-J.x0)/5)), v = Math.max(0, Math.min(J.h-1.001, (z-J.z0)/5)), i = Math.floor(u), j = Math.floor(v), a = u-i, b = v-j, k = j*J.w+i, h = J.values; return J.q*(a+b <= 1 ? h[k]+(h[k+1]-h[k])*a+(h[k+J.w]-h[k])*b : h[k+J.w+1]+(h[k+J.w]-h[k+J.w+1])*(1-a)+(h[k+1]-h[k+J.w+1])*(1-b)); }

// ---- polygons of one level
export const COURT = [[186.7,-1089.6],[186.9,-1089.7],[190.8,-1084.3],[186.6,-1081.6],[185.7,-1081],[184.3,-1072.9],[186.9,-1068.8],[217.6,-1088.4],[215.1,-1092.6],[206.9,-1094.6],[206.2,-1094.5],[201.9,-1091.6],[198.5,-1097.4]];
export const TERRACE = [[163.1,-1031.7],[169.4,-1062.4],[174,-1061.5],[175.7,-1061.2],[181.6,-1064.9],[186.9,-1068.8],[217.6,-1088.4],[223,-1091.9],[228.9,-1095.8],[230.2,-1102],[237.2,-1100.4],[235.1,-1091.6],[235.8,-1084.8],[225.1,-1077.8],[221.1,-1083.7],[213.2,-1078.6],[198.5,-1069],[190,-1063.5],[193.7,-1057.2],[183.2,-1050.4],[186,-1047.5],[182.5,-1043.2],[178.6,-1037.4],[174.4,-1030.9],[167.8,-1031.5]];
export const TERRACE2 = [[156.8,-1001.2],[163.3,-1001.2],[162.7,-995.6],[162.2,-990.5],[161.9,-984.2],[161.9,-977.8],[162.2,-973],[157.7,-973],[156.1,-973.4],[146.9,-928.2],[141.9,-929.2]];
export const ROOF = [[157.93,-1006.4],[163.1,-1031.7],[167.8,-1031.5],[166.9,-1025.4],[171.6,-1024.5],[171.6,-1019],[170.5,-1015.1],[170,-1012],[164.4,-1007.6],[164.3,-1007.56],[158.7,-1006.56]];
export const PLAZA = [[202.2,-1062.8],[198.5,-1069],[213.2,-1078.6],[217,-1072.5]];
export const ARCADE = [[141.9,-929.2],[157.1,-1002.7],[163.1,-1031.7],[169.4,-1062.4],[174,-1061.5],[167.8,-1030.8],[161.8,-1001.6],[156.1,-973.4],[146.9,-928.2]];
export const YARD = [[156.1,-973.4],[157.7,-973],[158.2,-967.7],[159.7,-957.3],[160.9,-951.7],[162.9,-944.5],[165.7,-936.1],[169.3,-927.7],[171.6,-923],[146.9,-928.2]];
export const LAND = [[[160.9,-951.7],[165.9,-950.5],[167.3,-945.6],[162.9,-944.5]], LV.landing];
export const HEAD = [[171.6,-923],[175.5,-924.9],[177.9,-919.9],[175.1,-917.2],[170.3,-918.2]];
export const LANDINGS = [[[[186.6,-1081.6],[182.9,-1087],[180.3,-1085.2],[179.5,-1082],[185.6,-1080.8],[185.7,-1081]], -13.42], [[[184.3,-1073.2],[177.8,-1074.5],[177.1,-1071.6],[178.8,-1068.7],[179.1,-1068.3],[184.7,-1072.3],[184.3,-1072.9]], -9.92],
  [[[205.7,-1094.2],[206.2,-1094.5],[207.1,-1094.6],[208.5,-1100.9],[204.9,-1101.6],[202.3,-1100]], -13.42], [[[214.6,-1092.7],[216.1,-1099.3],[218.8,-1098.7],[220.8,-1096.1],[221,-1095.6],[215.5,-1091.9],[215.1,-1092.6]], -9.92], LAND];
const FLAT = [[COURT, LV.court], ...LANDINGS, [PLAZA, LV.upper], [ROOF, LV.roof], [TERRACE, LV.terrace], [TERRACE2, LV.terrace], [HEAD, LV.stairhead], [YARD, -15.18]];

// ---- flights: the nosing lines from bottom to top, each a row of points
const along = (l, t) => { let L = 0; const s = l.map((p, i) => i ? L += D(p[0]-l[i-1][0], p[1]-l[i-1][1]) : 0), d = t*L; let i = 1; while (i < l.length-1 && s[i] < d) i++; const k = (d-s[i-1])/(s[i]-s[i-1]||1); return [l[i-1][0]+(l[i][0]-l[i-1][0])*k, l[i-1][1]+(l[i][1]-l[i-1][1])*k]; };
const mean = l => l.length > 2 ? l[l.length>>1] : [l.reduce((s, p) => s+p[0], 0)/l.length, l.reduce((s, p) => s+p[1], 0)/l.length];
let list = null;
export function flights(geo) {
  if (list) return list; const ground = (x, z) => ZONES.some(q => inRing(x, z, q.apron) && !(q.hole && inRing(x, z, q.hole))) ? top(x, z) : geo.height?.(x, z) ?? 0;
  return list = FLIGHTS.map(f => { const m = f.path ? 2 : Math.max(f.a.length, f.b.length) > 2 ? 9 : 2, L = [];
    for (let k = 0; k <= f.n; k++) { const t = k/f.n; if (f.path) L.push([along(f.path, t), along(f.other, t)]); else L.push(Array.from({ length: m }, (_, i) => { const p = along(f.a, i/(m-1)), q = along(f.b, i/(m-1)); return [p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t]; })); }
    const push = (p, q) => { const d = D(p[0]-q[0], p[1]-q[1]); return [p[0]+(p[0]-q[0])/d*.5, p[1]+(p[1]-q[1])/d*.5]; };
    let y0 = f.y0 ?? ground(...push(mean(L[0]), mean(L.at(-1)))), y1 = f.y1 ?? ground(...push(mean(L.at(-1)), mean(L[0]))); if (y1 < y0) { L.reverse(); [y0, y1] = [y1, y0]; }
    const all = L.flat(), box = [Math.min(...all.map(p => p[0]))-.1, Math.min(...all.map(p => p[1]))-.1, Math.max(...all.map(p => p[0]))+.1, Math.max(...all.map(p => p[1]))+.1], cells = [];
    for (let k = 0; k < f.n; k++) for (let i = 0; i < L[0].length-1; i++) cells.push({ k, q: [L[k][i], L[k][i+1], L[k+1][i+1], L[k+1][i]] });
    return { ...f, L, y0, y1, box, cells, dy: (y1-y0)/f.n }; });
}
// Height of the steps at a spot, as the smooth line a foot follows (never more than half a step off), or null
function onFlight(x, z, list) { for (const f of list) { if (x < f.box[0] || z < f.box[1] || x > f.box[2] || z > f.box[3]) continue; for (const { k, q } of f.cells) if (inRing(x, z, q)) { const da = lineD(x, z, q[0], q[1]), db = lineD(x, z, q[3], q[2]); return Math.min(f.y1, Math.max(f.y0, f.y0 + (k + .5 + da/(da+db||1))*f.dy)); } } return null; }
const lineD = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1]; return Math.abs((x-a[0])*dz-(z-a[1])*dx)/(D(dx, dz)||1); };
// Level of the hand-made ground at a spot, or null where the plain terrain is the ground. upper: on the roof of the portico instead of inside it
export function levelAt(geo, x, z, upper = false) {
  if (x < 135 || x > 312 || z < -1108 || z > -640) return null;
  if (!upper && inRing(x, z, ARCADE)) return portico(z);
  const s = onFlight(x, z, flights(geo)); if (s !== null) return s; for (const [r, y] of FLAT) if (inRing(x, z, r)) return y;
  if (inRing(x, z, CARRAMP)) return rampY(x, z); for (const q of ZONES) if (inRing(x, z, q.apron)) return top(x, z); return null;
}
