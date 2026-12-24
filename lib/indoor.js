// Stub of the shared indoor physics (the real one comes with the "interiors" work and replaces this file when merged):
// same signatures, nothing moves here.
export function registerProp(ctx, object3d, opt = {}) { object3d.userData.own = true; return null; }
export function carveProps(ctx, root, specs) { return []; }
