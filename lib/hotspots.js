// Where the city is alive, by place and by hour: a pure multiplier on top of lib/crowd-density.js (Density.at).
// It does not depend on density or graphics quality: those only decide how many people there are in all.
// Coordinates are real metres from Piazza Maggiore (x east, z south), taken from the game's own plans and data:
// Via delle Moline/Borgo (lib/moline-plan.js), Piazza Verdi/Via Zamboni (layers/studentlife.js, layers/graffiti.js,
// data/streetnames.json), Piazza Maggiore (layers/pigeons.js, layers/controls.js), Quadrilatero (lib/quadrilatero-faces.js),
// Stazione (lib/station-plan.js), Mercato delle Erbe (layers/pigeons.js, layers/nightlife.js), Giardini Margherita
// (layers/controls.js), Montagnola (lib/montagnola-plan.js), San Luca/portico (lib/terrain-sanluca.js), Via Indipendenza
// and Via del Pratello (data/streetnames.json), Via Lodovico Berti as a quiet residential control (data/streetnames.json).

export const HOTSPOT_MAX = 8;      // maximum extra weight (weight stays in [1, 1 + HOTSPOT_MAX])
export const clampHour = h => { const n = Number(h); return Number.isFinite(n) ? Math.max(0, Math.min(24, n)) : 12; };

const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const fade = (d, r0, r1) => d <= r0 ? 1 : d >= r1 ? 0 : 1 - smooth(r0, r1, d);
const segDist = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - ax - dx * u, z - az - dz * u);
};

// Piecewise linear daily profile, [hour, value] from 0 to 24; the ends match so 0 and 24 are the same midnight.
const profile = (pts, h) => {
  for (let i = 1; i < pts.length; i++) {
    if (h <= pts[i][0]) {
      const a = pts[i - 1], b = pts[i], w = b[0] - a[0] || 1;
      return a[1] + (b[1] - a[1]) * (h - a[0]) / w;
    }
  }
  return pts[pts.length - 1][1];
};

const shapeAt = (shape, x, z) => {
  if (shape.kind === 'disc') return fade(Math.hypot(x - shape.x, z - shape.z), shape.r0, shape.r1);
  let d = Infinity;
  for (let i = 1; i < shape.pts.length; i++) {
    const a = shape.pts[i - 1], b = shape.pts[i];
    d = Math.min(d, segDist(x, z, a[0], a[1], b[0], b[1]));
  }
  return fade(d, shape.r0, shape.r1);
};

// amp is the bonus at the peak of the curve (weight = 1 + sum of zone bonus, capped at HOTSPOT_MAX).
export const hotspotZones = [
  { id: 'moline', name: 'Via delle Moline', amp: 3.2,
    shape: { kind: 'line', pts: [[270.6, -518.8], [331.8, -491.1], [391, -451.1], [431.4, -424.8]], r0: 16, r1: 42 },
    hours: [[0, .95], [2, .85], [5, .3], [8, .16], [11, .28], [14, .55], [17, .85], [20, 1], [24, .95]] },
  { id: 'borgo', name: 'Via del Borgo di San Pietro', amp: 1.4,
    shape: { kind: 'line', pts: [[379, -485], [433, -597], [490, -713], [511, -754]], r0: 12, r1: 32 },
    hours: [[0, .85], [2, .7], [5, .2], [8, .18], [11, .3], [14, .5], [17, .8], [20, .98], [24, .85]] },
  { id: 'verdi', name: 'Piazza Verdi', amp: 2.4,
    shape: { kind: 'disc', x: 608, z: -262, r0: 40, r1: 75 },
    hours: [[0, .85], [2, .55], [5, .2], [8, .35], [11, .55], [14, .6], [17, .75], [19, .9], [22, 1], [24, .85]] },
  { id: 'zamboni', name: 'Via Zamboni', amp: 1.4,
    shape: { kind: 'line', pts: [[512, -221], [556, -245], [594, -265], [635, -286], [690, -320], [760, -360]], r0: 15, r1: 38 },
    hours: [[0, .8], [2, .5], [5, .18], [8, .35], [11, .6], [14, .65], [17, .8], [20, .95], [22, 1], [24, .8]] },
  { id: 'maggiore', name: 'Piazza Maggiore', amp: 2.2,
    shape: { kind: 'disc', x: 5, z: 0, r0: 42, r1: 80 },
    hours: [[0, .25], [5, .15], [8, .6], [10, .9], [12, 1], [16, .95], [19, .85], [21, .6], [22, .5], [24, .25]] },
  { id: 'quadrilatero', name: 'Quadrilatero', amp: 2.2,
    shape: { kind: 'disc', x: 135, z: 30, r0: 45, r1: 88 },
    hours: [[0, .12], [5, .1], [7, .5], [9, .95], [12, 1], [14, .9], [16, .7], [18.5, .95], [22, .8], [24, .12]] },
  { id: 'stazione', name: 'Stazione Centrale', amp: 1.8,
    shape: { kind: 'disc', x: 10, z: -1300, r0: 65, r1: 110 },
    hours: [[0, .45], [4, .4], [6, .55], [8, 1], [11, .85], [14, .85], [17, .95], [19.5, 1], [22, .7], [24, .45]] },
  { id: 'erbe', name: 'Mercato delle Erbe', amp: 2.0,
    shape: { kind: 'disc', x: -405, z: -85, r0: 30, r1: 60 },
    hours: [[0, .12], [5, .15], [7, .55], [9, 1], [12, 1], [14, .75], [16.5, .65], [18.5, .9], [21, .95], [23, .5], [24, .12]] },
  { id: 'giardini', name: 'Giardini Margherita', amp: 1.5,
    shape: { kind: 'disc', x: 770, z: 1260, r0: 70, r1: 170 },
    hours: [[0, .03], [6, .15], [8.5, .7], [11, .95], [15, .85], [18, .8], [20, .4], [22, .05], [24, .03]] },
  { id: 'montagnola', name: 'Montagnola', amp: 1.5,
    shape: { kind: 'disc', x: 270.3, z: -980, r0: 88, r1: 125 },
    hours: [[0, .03], [6, .15], [8.5, .7], [11, .95], [15, .85], [18, .8], [20, .4], [22, .05], [24, .03]] },
  { id: 'sanluca', name: 'San Luca', amp: 1.4,
    shape: { kind: 'disc', x: -3590, z: 1630, r0: 28, r1: 85 },
    hours: [[0, .02], [6, .1], [8, .6], [10, .95], [14, .9], [18, .85], [20, .4], [22, .05], [24, .02]] },
  { id: 'portico', name: 'Portico di San Luca', amp: 1.1,
    shape: { kind: 'line', pts: [[-2545, 413], [-2640, 449], [-2711, 528], [-2781, 605], [-2882, 646], [-2983, 688], [-3076, 742], [-3154, 819], [-3231, 896], [-3258, 993], [-3233, 1100], [-3210, 1206], [-3237, 1301], [-3311, 1387], [-3385, 1473], [-3463, 1547], [-3564, 1590], [-3594, 1603]], r0: 14, r1: 40 },
    hours: [[0, .02], [6, .1], [8, .6], [10, .95], [14, .9], [18, .85], [20, .4], [22, .05], [24, .02]] },
  { id: 'indipendenza', name: "Via dell'Indipendenza", amp: 1.0,
    shape: { kind: 'line', pts: [[-16, -200], [23, -391], [54, -542], [106, -767], [134, -912]], r0: 12, r1: 35 },
    hours: [[0, .1], [7, .4], [9, .75], [11, .95], [17, .95], [19, .75], [21, .5], [22, .35], [24, .1]] },
  { id: 'pratello', name: 'Via del Pratello', amp: 1.4,
    shape: { kind: 'line', pts: [[-572, -198], [-743, -191], [-882, -189], [-1028, -182], [-1097, -181]], r0: 12, r1: 34 },
    hours: [[0, .85], [2, .5], [5, .15], [8, .15], [11, .35], [14, .5], [17, .7], [19, .9], [22, 1], [24, .85]] },
];

// Weight multiplier at (x, z, hour): 1 = ordinary residential street, up to 1 + HOTSPOT_MAX in the liveliest place.
// Depends only on place and hour; it never looks at density or graphics quality. Non-finite input is harmless.
export function hotspotWeight(x, z, hour) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 1;
  const h = clampHour(hour);
  let bonus = 0;
  for (let i = 0; i < hotspotZones.length; i++) {
    const zone = hotspotZones[i], f = shapeAt(zone.shape, x, z);
    if (f > 0) bonus += zone.amp * f * profile(zone.hours, h);
  }
  bonus = Math.max(0, Math.min(HOTSPOT_MAX, bonus));
  return 1 + (Number.isFinite(bonus) ? bonus : 0);
}

// Normalised bonus in [0, 1] (0 ordinary street, 1 strongest hotspot), for tools and tests.
export const hotspotNorm = (x, z, hour) => (hotspotWeight(x, z, hour) - 1) / HOTSPOT_MAX;
