// Deterministic visual scenarios for the destruction comparison (QA).
// Each scenario: prepare (place camera/player and aim, no damage), trigger (one impact),
// optional repeat/gap (cumulative impacts) and optional alternate view after the timeline.
// All coordinates/light/quality are set the same way for every version; the chosen wall/spot is
// recorded in the manifest so the three versions can be compared on the same target.

const FIND_WALL = `
  function findWall() {
    // Fixed ordinary facade near Via Clavature (same building in a4726df, 88094aa and the candidate):
    // midpoint about (69.55, 39.22), plain house h=11.1 m; loaded tile close to Piazza Maggiore.
    for (const w of b.geo.walls.near(69.55, 39.22, 3)) {
      if (!w || w.off || !w.building) continue;
      const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
      if (Math.hypot(mx - 69.55, mz - 39.22) > .6) continue;
      return w;
    }
    return null;
  }
  function frame(w) {
    const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
    const ring = w.building.p[0]; let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
    let nx = mx - cx, nz = mz - cz; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl; // outward
    let tx = -nz, tz = nx; // along the wall
    return { mx, mz, nx, nz, tx, tz, L: Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) };
  }
  function aimAt(x, z, tx, ty, tz) {
    const gy = (b.geo.floor(x, z) || 0) + 1.7;
    const dx = tx - x, dz = tz - z, dh = Math.hypot(dx, dz) || 1;
    b.look(Math.atan2(x - tx, z - tz), Math.atan2(ty - gy, dh));
  }
  async function readyBazooka() {
    b.weapons.select('bazooka'); const w = b.weapons.get('bazooka');
    for (let i = 0; i < 160 && !w.ready; i++) await sleep(100);
    return w;
  }
`;

const wallPrepare = (angleDeg = 0, dist = 7) => `
  ${FIND_WALL}
  b.setTime(11); b.weapons?.select?.('hands');
  const w = findWall(); if (!w) throw new Error('no ordinary facade wall found near (20,20)');
  const F = frame(w);
  const ang = ${angleDeg} * Math.PI / 180;
  const px = F.mx + F.nx * Math.cos(ang) * ${dist} + F.tx * Math.sin(ang) * ${dist};
  const pz = F.mz + F.nz * Math.cos(ang) * ${dist} + F.tz * Math.sin(ang) * ${dist};
  b.placePlayer(px, pz, 0); await sleep(2500);
  const ty = 1.65;
  aimAt(px, pz, F.mx, ty, F.mz); await sleep(600);
  await readyBazooka(); b.weapons.select('bazooka'); await sleep(500);
  aimAt(px, pz, F.mx, ty, F.mz); await sleep(300);
  window.__sc = { wall: { a: w.a, b: w.b, mx: F.mx, mz: F.mz, nx: F.nx, nz: F.nz, tx: F.tx, tz: F.tz }, player: [px, pz], target: [F.mx, ty, F.mz], angle: ${angleDeg} };
  return window.__sc;
`;

const wallTrigger = () => `const fired = b.weapons.fire(); return { fired: !!fired };`;

const wallAlternate = () => `
  ${FIND_WALL}
  const sc = window.__sc; if (!sc) return null;
  const F = sc.wall;
  const px = F.mx + F.nx * 4.5 + F.tx * 4.5, pz = F.mz + F.nz * 4.5 + F.tz * 4.5;
  b.placePlayer(px, pz, 0); await sleep(500);
  aimAt(px, pz, F.mx, 1.65, F.mz); await sleep(900);
  return { view: 'laterale' };
`;

export const SCENARIOS = [
  {
    id: 'muro-0', title: 'Muro ordinario — impatto frontale (0°)',
    prepare: wallPrepare(0), trigger: wallTrigger(), timeline: [100, 300, 1000, 5000], alternate: wallAlternate,
  },
  {
    id: 'muro-60', title: 'Muro ordinario — impatto obliquo (60°)',
    prepare: wallPrepare(60), trigger: wallTrigger(), timeline: [100, 300, 1000, 5000], alternate: wallAlternate,
  },
  {
    id: 'muro-cumulativo', title: 'Stessa facciata — due impatti ravvicinati (cumulativo)',
    prepare: wallPrepare(0), trigger: wallTrigger(), repeat: 2, gap: 1600, timeline: [100, 300, 1000, 5000], alternate: wallAlternate,
  },
  {
    id: 'crateri', title: 'Crateri — esplosioni sovrapposte sulla strada',
    prepare: `
      ${FIND_WALL}
      b.setTime(11); b.weapons?.select?.('hands'); b.placePlayer(20, 20, 0); await sleep(500);
      let spot = null; for (let d = 0; d < 40 && !spot; d++) for (let a = 0; a < 12 && !spot; a++) {
        const x = 20 + Math.cos(a * .52) * d, z = 20 + Math.sin(a * .52) * d;
        if (!b.geo.inBuilding(x, z) && !b.geo.indoors(x, z) && !b.craters.at(x, z, 6) && Math.abs(b.geo.roadFloor?.(x, z) || 0) < .01 && Math.abs(b.geo.floor(x, z) || 0) < .04) spot = [x, z];
      }
      if (!spot) throw new Error('no flat street spot near (20,20)');
      const px = spot[0] + 6.5, pz = spot[1] + .4; b.placePlayer(px, pz, 0); await sleep(800);
      const ty = b.geo.floor(spot[0], spot[1]) || 0;
      aimAt(px, pz, spot[0], ty, spot[1]); await sleep(400);
      await readyBazooka(); b.weapons.select('bazooka'); await sleep(400);
      aimAt(px, pz, spot[0], ty, spot[1]); await sleep(300);
      window.__sc = { spot, player: [px, pz], target: [spot[0], ty, spot[1]] };
      return window.__sc;`,
    trigger: `const sc = window.__sc; const x = sc.target[0] + (Math.random() - .5) * .7, z = sc.target[2] + (Math.random() - .5) * .7;
      aimAt(sc.player[0], sc.player[1], x, sc.target[1], z); await sleep(120); const fired = b.weapons.fire(); return { fired: !!fired };`,
    repeat: 5, gap: 1600, timeline: [100, 300, 1000, 5000],
  },
];

export const PLAYER_PRELUDE = `${FIND_WALL}`;
