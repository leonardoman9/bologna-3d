// Stub with the common interface for loose indoor objects: the full module (rigid bodies) comes with the interiors work
// and replaces this file at merge.
export function registerProp(ctx, object3d, opt = {}) { object3d.userData.own = true; return null; }
