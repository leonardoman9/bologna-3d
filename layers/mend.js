// What has been destroyed far away, and out of sight, is put back as it was and what it took is freed: walls, towers,
// monuments and their rubble. Each of those layers says how in ctx.menders: far(x, z) => is that spot far enough to do it.
import * as THREE from 'three';
import { damageStore } from '../lib/breach-store.js';

const FAR = 500, UNSEEN = 800;      // metres: behind one's back beyond FAR, anywhere beyond UNSEEN
export async function add(ctx) {
  const look = new THREE.Vector3(), store = damageStore(ctx); let t = 0;
  const far = (x, z) => {
    const c = ctx.camera.position, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), f = ctx.focus;
    if (d < FAR || Math.hypot(x - f.x, z - f.z) < FAR) return false;
    return d > UNSEEN || dx * look.x + dz * look.z < d * .2;
  };
  // for what goes back to its place by itself, closer by: only when it cannot be seen doing it
  ctx.outOfSight = (x, z) => { const c = ctx.camera.position, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d > 220) return true; ctx.camera.getWorldDirection(look); return dx * look.x + dz * look.z < -d * .2; };
  let held = [];      // walls restored in slices, not yet told to the layers
  ctx.mendFar = budget => {
    ctx.camera.getWorldDirection(look);
    // unified store first: repairs each group of owners atomically only when every owner is far and out of sight.
    // The same restored ids go to the layers (no second store.mend pass, no double rooms/props).
    let restored = store.mend(far, budget);
    if (budget !== undefined && store.mendMore) { held.push(...restored); if (restored.length) ctx.shadowsDirty = true; return restored; }      // the rest at the next frame
    if (held.length) { restored = held.concat(restored); held = []; }
    for (const mend of ctx.menders || []) { try { mend(far, restored); } catch { /* one mender must not stop the others */ } }
    try { ctx.indoorProps?.support?.rebind?.(); } catch { /* D optional */ }
    if (restored.length) ctx.shadowsDirty = true;      // nothing put back, nothing casts differently
    return restored;
  };
  // by itself a few walls a frame: a whole wrecked street at once would stall the frame
  return dt => { if (((t += dt) < 2 && !store.mendMore) || ctx.mode === 'fly') return; t = 0; ctx.mendFar(3); };
}
