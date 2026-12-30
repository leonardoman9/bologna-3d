// What lies on the ground (lib/lying.js) is checked against vehicles and walkers once they have all moved this frame.
// When the flight recorder is active, each of the three subsystems is timed under its own breakdown key (the layer
// total above stays the single 'loose' total from main.js; no extra total is recorded here).
export async function add(ctx) {
  return dt => {
    const prof = ctx.perf?.prof || ctx.prof;
    if (!prof) {
      ctx.loose?.update(dt); ctx.fittings?.update(Math.min(dt, .05)); ctx.indoorProps?.update(Math.min(dt, .1));
      return;
    }
    let t0 = performance.now();
    ctx.loose?.update(dt);
    prof._looseUpdate = (prof._looseUpdate || 0) + performance.now() - t0;
    t0 = performance.now();
    ctx.fittings?.update(Math.min(dt, .05));
    prof._fittingsUpdate = (prof._fittingsUpdate || 0) + performance.now() - t0;
    t0 = performance.now();
    ctx.indoorProps?.update(Math.min(dt, .1));      // room furniture: lib/indoor.js
    prof._indoorPropsUpdate = (prof._indoorPropsUpdate || 0) + performance.now() - t0;
  };
}
