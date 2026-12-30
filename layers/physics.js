// Starts the rigid-body engine (lib/physics.js) before the layers that drop things; without it they keep their simple solver.
import { startPhysics } from '../lib/physics.js';
import { startVehicles } from '../lib/vehicle-world.js';
export async function add(ctx) {
  const world = await startPhysics(ctx);
  await startVehicles(ctx);
  ctx.indoorProps?.support?.rebind?.();
  return dt => world.update(Math.min(dt, .1));
}
