// What lies on the ground (lib/lying.js) is checked against vehicles and walkers once they have all moved this frame.
export async function add(ctx) {
  return dt => { ctx.loose?.update(dt); ctx.fittings?.update(Math.min(dt, .05)); ctx.indoorProps?.update(Math.min(dt, .1)); };      // room furniture: lib/indoor.js
}
