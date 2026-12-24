// Makes the passage of Porta Galliera and its footbridge solid: for people, for vehicles and for whatever lies loose on them.
// What one sees is drawn by lib/places-galliera.js from the same heights (lib/galliera-deck.js).
import { at, lift, span, deck, DECK } from '../lib/galliera-deck.js';

export async function add(ctx) {
  const { geo } = ctx; if (!geo.height) return;
  const floor0 = geo.roadFloor;
  geo.roadFloor = (x, z) => Math.max(floor0?.(x, z) || 0, lift(x, z, geo.height));
  // loose things live in "height above the ground": give them the same floor and the footbridge railings, as solid wedges
  // (a thin surface would let them sink through), half a metre at a time
  const hulls = () => { const H = [];
  for (let w = DECK.south; w > DECK.end + .01; w -= .5) {
    const v = Math.max(DECK.end, w - .5), [a, b] = span((w + v) / 2);
    const P = (u, q) => { const [x, z] = at(u, q); return [x, Math.max(0, deck(q) - geo.height(x, z)) + .02, z]; };      // not lift(): these points sit on the very edge
    const top = [P(a, w), P(b, w), P(b, v), P(a, v)]; H.push([...top, ...top.map(([x, , z]) => [x, -.3, z])].flat());
    if (v >= DECK.far && w <= DECK.door + .5) for (const [u, o] of [[a, -.1], [b, .1]]) { const side = [P(u, w), P(u, v), P(u + o, v), P(u + o, w)]; H.push([...side, ...side.map(([x, y, z]) => [x, y + 1.1, z])].flat()); }
  }
    return H; };
  let done = false;
  return () => {
    if (done || !ctx.physics) return; done = true; const H = hulls();      // here, once every layer that shapes the ground is in
    import('../vendor/rapier.mjs').then(R => { for (const h of H) ctx.physics.world.createCollider(R.ColliderDesc.convexHull(new Float32Array(h)).setFriction(.8)); });
  };
}
