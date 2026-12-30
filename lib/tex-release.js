// Posters, signs and paintings are drawn on canvases and stay on the graphics card from the first time they are seen:
// after a walk round town that is hundreds of megabytes for places far behind. A texture that nothing drawable has used
// for a while is taken off the card; its canvas stays, so three.js puts it back by itself the next time it is needed.
const EVERY = 4, SWEEPS = 4, PER_FRAME = 500;      // seconds between rounds, rounds without use before letting go, objects a frame

export function texRelease(ctx) {
  const known = new Map(), queue = [], seenMaterials = new Map(), released = new Set();      // texture -> the last round it was in use; released: already taken off the card, not to be disposed again while unused
  let at = 0, round = 0, wait = EVERY;
  const canvas = t => { const i = t.image; return i instanceof HTMLCanvasElement || (typeof OffscreenCanvas !== 'undefined' && i instanceof OffscreenCanvas); };
  const note = (t, used) => { if (!t?.isTexture || t.isRenderTargetTexture || !canvas(t)) return; if (used) { known.set(t, round); released.delete(t); } else if (!known.has(t)) known.set(t, round - 1); };
  const look = o => {
    const m = o.material; if (!m) return;
    let used = !o.userData.farOff; for (let p = o; used && p; p = p.parent) used = p.visible;      // hidden, or too far to be drawn (lib/far-cull.js)
    for (const M of Array.isArray(m) ? m : [m]) {
      // Many meshes share a material. Scan its textures at most once as hidden and once as visible per round.
      const seen = seenMaterials.get(M);
      if (seen === true || seen === used) continue;
      seenMaterials.set(M, used);
      for (const k in M) { const v = M[k]; if (v && v.isTexture) note(v, used); }
      if (M.uniforms) for (const k in M.uniforms) note(M.uniforms[k]?.value, used);
    }
  };
  return dt => {
    if (ctx.mode === 'fly') return;
    if (at < queue.length) {
      for (const end = Math.min(queue.length, at + PER_FRAME); at < end; at++) look(queue[at]);
      if (at === queue.length) { queue.length = at = 0; seenMaterials.clear(); for (const [t, seen] of known) if (round - seen >= SWEEPS && !released.has(t)) { t.dispose(); released.add(t); } }      // disposed once: three.js re-uploads it from its canvas on next use
      return;
    }
    if ((wait -= dt) > 0) return; wait = EVERY; round++;
    ctx.scene.traverse(o => { if (o.material) queue.push(o); });
  };
}
