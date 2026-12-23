// Starts the rigid-body engine (lib/physics.js) before the layers that drop things; without it they keep their simple solver.
import { startPhysics } from '../lib/physics.js';
export async function add(ctx) {
  const world = await startPhysics(ctx);
  return dt => world.update(Math.min(dt, .1));
}
