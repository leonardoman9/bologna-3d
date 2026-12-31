// The scene of test/derail.mjs: a three-wagon tram struck on the flank, with a lamp, a car and a house in its way.
export function scene() {
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const events = [], post = { x: .9, z: -.5, r: .2, lamp: 1 };
  const car = { x: 2.5, z: -2, hw: .9, hl: 2, t: { mass: 1300 } };
  const wall = { a: [3.6, -40], b: [3.6, 40], building: { h: 12 } };
  const geo = { posts: { near: () => [post] }, walls: { near: () => [wall] }, inBuilding: (x, z) => x > 3.6 && z > -40 && z < 40 };
  const ctx = {
    bus: { emit: (n, e) => events.push([n, Math.round((e.x ?? 0) * 1e6), Math.round((e.z ?? 0) * 1e6)]) }, movers: { near: (x, z, r, out) => { out.push(car); return out; } },
    traffic: { knock: (m, vx, vz, w) => events.push(['knock', Math.round(vx * 1e6), Math.round(vz * 1e6), Math.round(w * 1e6)]) }, audio: { play() {} }, fx: { sparks() {} },
  };
  const sec = [{ a: 0, b: 11 }, { a: 11.5, b: 20 }, { a: 20.5, b: 31 }];
  const v = { r: { type: { name: 'tram', tram: true, w: 2.4, sec } }, v: 9, sec: [[0, 5.5], [0, 15.7], [0, 26]].map(([x, z]) => ({ x, z, yaw: 0, dx: 0, dz: -1 })) };
  return { geo, ctx, v, events, random };
}
export const blow = [-1.3, 5, 1, -.2, 6];      // x, z, nx, nz, dv
export function record(v, events) { return { wagons: v.off.map(o => [o.x, o.z, o.yaw, o.vx, o.vz, o.w].map(n => Math.round(n * 1e7) / 1e7)), v: Math.round(v.v * 1e7) / 1e7, events }; }
