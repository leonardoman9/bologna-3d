// Who is in San Petronio: priests in cassocks, friars in brown habits, veiled nuns and some faithful. They are people of
// the city's own system (layers/people.js), so they can be punched, knocked over by flying things and get up again;
// only their clothes, places and walks are decided here. Positions are (u, d) in the church plan, d towards the altar.
import { M, D0, pierD } from './sanpetronio-kit.js';
import { OUTFITS, PART } from './people-body.js';
import { POSE } from './people-pose.js';
import { ROW } from './people-shader.js';

const ALTAR = [0, 1], DOOR = [0, -1], EAST = [1, 0], WEST = [-1, 0];
// standing, kneeling and praying: [dress, u - M, d, facing, pose]
const STILL = [
  ['cassock', 0, 95.3, DOOR, 'pray'], ['cassock', 4.6, 87.4, DOOR, 'behind'],
  ['nun', -1.2, 82.8, ALTAR, 'kneel'], ['nun', 1.2, 82.8, ALTAR, 'kneel'],
  ['habit', -26.2, D0 + 32.2, WEST, 'kneel'], ['habit', -10.0, 32.0, ALTAR, 'pray'], ['any', -8.2, 31.9, ALTAR, 'kneel'],
  ['any', 16.5, D0 + 29.6, EAST, 'pray'], ['any', -17.4, 14.2, WEST, 'behind'], ['any', 3.4, 46.0, ALTAR, 'stand'],
  ['cassock', 6.2, 9.6, [.8, .6], 'behind'], ['habit', 7.0, 10.2, [-.8, -.6], 'crossed'],
  ['nun', 17.6, D0 + 66.8, EAST, 'pray'],
];
// walking there and back: [dress, speed, [[u - M, d], ...]]
const WALKS = [
  ['habit', .72, [[-.6, 8], [-.6, 40], [.5, 76]]],
  ['cassock', .80, [[-13.1, 10], [-13.1, 50], [-12.7, 80]]],
  ['nun', .66, [[12.7, 15], [12.7, 78]]], ['nun', .66, [[13.6, 15.4], [13.6, 78.4]]],
  ['habit', .60, [[-5.6, 88.4], [-5.6, 104]]],
  ['any', .75, [[13.2, 90], [13.2, 107], [14.6, 110]]],
  ['any', .85, [[.8, 66], [.8, 24], [13.4, 24], [13.4, 8]]],
  ['cassock', .70, [[5.4, 89], [5.4, 103]]],
];
// on the chairs: [dress, row from the front, chair from the middle, side]
const SEATED = [
  ['nun', 0, 1, -1], ['nun', 0, 2, -1], ['habit', 0, 0, 1], ['cassock', 2, 3, 1], ['any', 1, 0, -1], ['any', 1, 4, 1],
  ['any', 3, 2, -1], ['any', 4, 0, 1], ['any', 4, 1, 1], ['nun', 5, 3, -1], ['any', 6, 1, -1], ['habit', 7, 2, 1], ['any', 9, 0, 1], ['any', 12, 3, -1],
];
const CLOTH = { cassock: 0x17171c, habit: 0x4e3626, nun: 0x1b1d26 }, TRIM = { cassock: 0xeeeae0, habit: 0xd9d0b8, nun: 0xece8dc };

export function people(ctx, { at, furniture, sitters }) {
  const q = ctx.quality ?? 2, keep = (list, i) => q >= 2 || i % (q === 1 ? 4 : 2) !== (q === 1 ? 3 : 1);
  let seed = 4177; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const yawTo = (u, d, du, dd) => { const a = at(u, d), b = at(u + du, d + dd); return Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); };
  const cast = [];
  STILL.forEach((s, i) => keep(STILL, i) && cast.push({ kind: s[0], u: M + s[1], d: s[2], face: s[3], pose: s[4] }));
  WALKS.forEach((s, i) => keep(WALKS, i) && cast.push({ kind: s[0], speed: s[1], path: s[2].map(([u, d]) => [M + u, d]), u: M + s[2][0][0], d: s[2][0][1], face: ALTAR, pose: 'stand' }));
  SEATED.forEach((s, i) => { const [kind, row, col, side] = s, chair = (row * furniture.cols + Math.min(col, furniture.cols - 1)) * 2 + (side > 0 ? 1 : 0), seat = furniture.seats[chair];
    if (keep(SEATED, i) && row * furniture.cols * 2 < furniture.seats.length - 14 && seat) cast.push({ kind, u: seat[0], d: seat[1], face: ALTAR, pose: 'sit', chair }); });
  cast.forEach(c => { c.h = null; c.rand = R(); c.wait = 1 + R() * 6; c.leg = 1; c.step = 1; c.startle = 0; });

  function dress(c, p) {
    let flags = p.flags;
    if (c.kind !== 'any') {
      const o = OUTFITS.findIndex(x => x.n === c.kind), r = p.row;
      p.outfit = o; p.oname = c.kind; p.woman = c.kind === 'nun'; p.age = c.rand < .25 ? 2 : 1;
      p.scale = (p.woman ? .93 : .99) + (c.rand - .5) * .08; r[ROW.scale] = p.scale; r[ROW.head] = 1; r[ROW.build] = .98 + c.rand * .08; r[ROW.belly] = c.kind === 'habit' ? .5 : .2;
      r[ROW.top] = CLOTH[c.kind]; r[ROW.bottom] = CLOTH[c.kind]; r[ROW.accent] = TRIM[c.kind]; r[ROW.shoe] = c.kind === 'habit' ? 0x4a3222 : 0x141414; r[ROW.style] = o;
      if (p.age === 2) r[ROW.hair] = 0xb5b2ad;
      // nothing carried: only glasses now and then, and a beard on some friars
      flags = (c.kind === 'nun' ? 0 : (c.kind === 'habit' ? 7 : c.rand < .5 ? 0 : 7) << 12) | (c.kind === 'habit' && c.rand > .35 ? 1 << (PART.beard - 1) : 0) | (c.rand > .7 ? 1 << (PART.glasses - 1) : 0);
    } else flags &= ~((1 << (PART.phone - 1)) | (1 << (PART.shopping - 1)));
    p.flags = flags; p.row[ROW.flags] = flags;
  }
  function settle(c) {
    const p = c.h.person, pose = c.pose === 'sit' ? POSE.sit : POSE[c.pose];
    p.idle = pose; p.base = pose; p.pose.set(pose); p.lockPose = true; p.gest = 0; p.path = null; p.wantYaw = yawTo(c.u, c.d, ...c.face); p.yaw = p.wantYaw;
  }
  function spawn(c) {
    const [x, z] = at(c.u, c.d), h = ctx.people.spawn({ x, z, yaw: yawTo(c.u, c.d, ...c.face), seed: 3 + c.rand * 5, age: 1 }); if (!h) return false;
    c.h = h; c.down = false; dress(c, h.person); settle(c);
    if (c.path) { h.person.lockPose = false; h.person.idle = POSE.stand; h.person.base = POSE.stand; c.leg = 1; c.step = 1; }
    h.person.v0 = c.speed || .7; return true;
  }
  const byChair = new Map(cast.filter(c => c.chair !== undefined).map(c => [c.chair, c]));
  sitters.moved = i => { const c = byChair.get(i), p = c?.h?.person; if (!p?.on || c.down) return; c.down = true;
    // the chair goes from under them: they drop, get up and stay standing until it is back in its place
    const P = ctx.player, dx = p.x - P.x, dz = p.z - P.z, l = Math.hypot(dx, dz) || 1; ctx.people.knock(p, dx / l * 1.6, dz / l * 1.6); p.idle = POSE.stand; c.h.setPose('stand'); };
  sitters.back = i => { const c = byChair.get(i), p = c?.h?.person; if (!p?.on || !c.down) return; c.down = false;
    const [x, z] = at(c.u, c.d); p.home = null; p.state = 'script'; p.script = true; c.h.set(x, z, yawTo(c.u, c.d, ...c.face)); settle(c); };

  let shown = true, punched = 0, pending = 0;
  return (dt, visible, near) => {
    const P = ctx.people; if (!P?.spawn) return;
    if (!near) { for (const c of cast) if (c.h) { c.h.remove(); c.h = null; } return; }
    // a few at a time, so arriving never costs a long frame
    let made = 0; for (const c of cast) { if (c.h && !c.h.alive) c.h = null; if (!c.h && made < 3 && spawn(c)) { made++; if (!shown) c.h.show(false); } }
    if (visible !== shown) { shown = visible; for (const c of cast) c.h?.show(visible); }
    const me = ctx.player, hit = P.stats.punched !== punched; punched = P.stats.punched;
    for (const c of cast) {
      const p = c.h?.person; if (!p || p.state !== 'script' || p.home) continue;
      const dist = Math.hypot(p.x - me.x, p.z - me.z);
      // a punch nearby: whoever is on their feet turns round, startled
      if (hit && dist < 9 && c.pose !== 'sit' && c.pose !== 'kneel') { c.startle = 2.5 + c.rand; p.idle = p.base = POSE.startle; p.lockPose = true; p.path = null; }
      if (c.startle > 0) { p.wantYaw = Math.atan2(p.x - me.x, p.z - me.z); if ((c.startle -= dt) <= 0) { if (c.path) { p.idle = p.base = POSE.stand; p.lockPose = false; } else settle(c); } continue; }
      if (!c.path) continue;
      const blocked = !ctx.driver && dist < .9;
      if (p.path) { if (blocked) p.path = null; continue; }
      p.wantYaw = null;
      if ((c.wait -= dt) > 0 || blocked) continue;
      const [u, d] = c.path[c.leg], [x, z] = at(u, d);
      if (Math.hypot(x - p.x, z - p.z) < .35) { if (c.leg + c.step < 0 || c.leg + c.step >= c.path.length) { c.step = -c.step; c.wait = 3 + R() * 7; } c.leg += c.step; continue; }
      p.path = [x, z]; p.pi = 0; p.t = 6 + Math.hypot(x - p.x, z - p.z) / p.v0 * 1.6; c.wait = 0;
    }
  };
}
