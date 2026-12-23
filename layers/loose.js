// What lies on the ground (lib/lying.js) is checked against vehicles and walkers once they have all moved this frame.
export async function add(ctx) {
  return dt => ctx.loose?.update(dt);
}
