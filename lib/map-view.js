// World -> screen for the overlays of the big map, with exactly the matrices the frame will be rendered with.
// lib/terrain.js raises the camera by T.lift only while drawing; here the same shift is folded into the matrix, so the camera
// itself is never touched. Call update() once per frame, after the controls layer has moved the camera.
export class MapView {
  constructor(ctx) { this.ctx = ctx; this.m = new Float64Array(16); this.w = this.h = 1; this.x = this.y = this.d = 0; }
  update() {
    const cam = this.ctx.camera, lift = this.ctx.terrain?.lift ?? 0, m = this.m; cam.updateMatrixWorld();
    const a = cam.projectionMatrix.elements, b = cam.matrixWorldInverse.elements;
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m[c*4+r] = a[r]*b[c*4] + a[r+4]*b[c*4+1] + a[r+8]*b[c*4+2] + a[r+12]*b[c*4+3];
    for (let r = 0; r < 4; r++) m[12+r] -= m[4+r] * lift;
    this.w = innerWidth; this.h = innerHeight; this.near = cam.near;
  }
  // y is a real height (geo.height). Result in CSS pixels in this.x, this.y and distance in this.d; false when behind the camera
  at(x, y, z) {
    const m = this.m, d = this.d = m[3]*x + m[7]*y + m[11]*z + m[15]; if (d < this.near) return false;
    this.x = ((m[0]*x + m[4]*y + m[8]*z + m[12]) / d * .5 + .5) * this.w; this.y = (.5 - (m[1]*x + m[5]*y + m[9]*z + m[13]) / d * .5) * this.h; return true;
  }
}
