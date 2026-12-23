// Camera of the big map (M). It replaces MapControls, whose damping ran once per mouse event as well as once per frame: speed
// depended on the mouse and the screen, and every wheel notch was a jump. Here input only sets goals, and update(dt) moves
// towards them with time-based easing, once per frame.
// Controls are the same: left drag moves, right drag (or Shift/Ctrl + left) turns, wheel or middle drag zooms, one finger moves, two zoom and turn.
import * as THREE from 'three';
const TAU = Math.PI * 2, ease = (dt, k) => 1 - Math.exp(-dt * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class MapCamera {
  // o.lift(): ground level the whole view stands on; o.pick(origin, dir): distance to the real ground or null; o.floor(x, z): lowest height allowed; o.bounds: [x0, z0, x1, z1]
  constructor(camera, dom, o) {
    Object.assign(this, { camera, dom, o, target: new THREE.Vector3(), minDistance: 6, maxDistance: 9000, maxPolarAngle: 1.5, zoomToCursor: true, on: false });
    this.th = this.ph = 0; this.r = 100; this.gth = this.gph = 0; this.gr = 100;      // current and goal: heading, tilt, distance
    this.vx = this.vz = 0; this.kx = this.kz = this.wx = this.wz = 0;                 // glide after a drag; keyboard speed and wanted keyboard speed
    this.P = new THREE.Vector3(1e9, 0, 0); this.T = new THREE.Vector3();               // what was written last: if it differs, somebody jumped
    this.d = new THREE.Vector3(); this.q = new THREE.Vector3(); this.ptr = new Map(); this.mode = null; this.ctrl = false;
    this.grab = { on: false, x: 0, y: 0, z: 0, px: 0, py: 0 }; this.zoom = { on: false, x: 0, y: 0, z: 0, px: 0, py: 0 };
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    dom.style.touchAction = 'none';
    dom.addEventListener('contextmenu', e => { if (this.on) e.preventDefault(); });
    dom.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.move(e));
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => this.up(e));
    dom.addEventListener('wheel', e => this.wheel(e), { passive: false });
    for (const n of ['keydown', 'keyup']) addEventListener(n, e => { if (e.key === 'Control') this.ctrl = n === 'keydown'; }, true);
    addEventListener('blur', () => { this.ctrl = false; this.stop(); });
  }
  get enabled() { return this.on; } set enabled(v) { if (v === this.on) return; this.on = v; this.stop(); }
  stop() { this.ptr.clear(); this.mode = null; this.grab.on = this.zoom.on = false; this.vx = this.vz = this.kx = this.kz = this.wx = this.wz = 0; this.gth = this.th; this.gph = this.ph; this.gr = this.r; }
  sync() {                                   // the camera was placed from outside (opening the map, jumping to a place)
    const q = this.q.copy(this.camera.position).sub(this.target); this.r = clamp(q.length(), this.minDistance, this.maxDistance);
    this.th = Math.atan2(q.x, q.z); this.ph = clamp(Math.acos(clamp(q.y / (q.length() || 1), -1, 1)), 1e-4, this.maxPolarAngle); this.stop();
  }
  // Direction through a screen point. Kept at least 10 degrees below the horizon: up there one pixel is worth kilometres
  ray(px, py) {
    const t = Math.tan(this.camera.fov * Math.PI / 360), nx = (px / innerWidth * 2 - 1) * t * this.camera.aspect, ny = (1 - py / innerHeight * 2) * t;
    const s = Math.sin(this.ph), c = Math.cos(this.ph), a = Math.sin(this.th), b = Math.cos(this.th), d = this.d;
    d.set(-s*a + b*nx - c*a*ny, -c + s*ny, -s*b - a*nx - c*b*ny); d.y = Math.min(d.y, -.18 * Math.hypot(d.x, d.z)); return d;
  }
  hold(g, px, py) {                          // remember the piece of ground under the cursor
    const L = this.o.lift(), q = this.q.copy(this.camera.position), d = this.ray(px, py).normalize(); q.y += L;
    const t = this.o.pick(q, d) ?? (q.y - L - this.target.y) / -d.y; g.x = q.x + d.x*t; g.y = q.y + d.y*t; g.z = q.z + d.z*t; g.px = g.tx = px; g.py = g.ty = py; g.on = true;
  }
  keep(g) {                                  // move the target so that this piece of ground is under the cursor again
    const d = this.ray(g.px, g.py), s = Math.sin(this.ph), h = this.target.y + this.r * Math.cos(this.ph) - (g.y - this.o.lift()); if (h < .5) return;
    const t = h / -d.y; this.target.x = g.x - d.x*t - this.r*s*Math.sin(this.th); this.target.z = g.z - d.z*t - this.r*s*Math.cos(this.th);
  }
  scale(f, px, py) {
    const g = clamp(this.gr * f, this.minDistance, this.maxDistance); if (g === this.gr) return; this.gr = g; const Z = this.zoom;
    if (this.zoomToCursor && px !== undefined && !this.grab.on && (!Z.on || Math.hypot(Z.px - px, Z.py - py) > 3)) this.hold(Z, px, py);
  }
  wheel(e) {
    if (!this.on) return; e.preventDefault(); this.vx = this.vz = 0;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1) * (e.ctrlKey && !this.ctrl ? 10 : 1);      // a trackpad pinch arrives as a wheel with ctrlKey and tiny steps
    this.scale(Math.pow(.95, -dy * .01), e.clientX, e.clientY);
  }
  down(e) {
    if (!this.on) return; try { this.dom.setPointerCapture(e.pointerId); } catch {}
    this.vx = this.vz = 0; this.zoom.on = false; this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType === 'touch') return this.fingers();
    if (this.mode) return; const turn = e.shiftKey || e.ctrlKey || e.metaKey; this.mode = e.button === 1 ? 'dolly' : e.button === 2 || turn ? 'turn' : 'pan'; this.id = e.pointerId;
    if (e.button === 1) e.preventDefault(); if (this.mode === 'pan') this.hold(this.grab, e.clientX, e.clientY);
  }
  fingers() {                                // touch: one finger moves, two zoom and turn
    const p = [...this.ptr.values()]; this.grab.on = false; this.mode = null;
    if (p.length === 1) { this.mode = 'pan'; this.hold(this.grab, p[0].x, p[0].y); }
    else if (p.length === 2) { this.mode = 'pinch'; this.dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1; this.mx = (p[0].x + p[1].x) / 2; this.my = (p[0].y + p[1].y) / 2; }
  }
  turn(dx, dy) { this.gth -= TAU * dx / innerHeight; this.gph = clamp(this.gph - TAU * dy / innerHeight, 1e-4, this.maxPolarAngle); }
  move(e) {
    const p = this.ptr.get(e.pointerId); if (!p || !this.on) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (this.mode === 'pan') { this.grab.tx = p.x; this.grab.ty = p.y; }
    else if (this.mode === 'turn') this.turn(dx, dy);
    else if (this.mode === 'dolly') this.scale(Math.pow(.95, -dy * .01));
    else if (this.mode === 'pinch') { const [a, b] = [...this.ptr.values()], D = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; this.scale(this.dist / D, mx, my); this.turn(mx - this.mx, my - this.my); this.dist = D; this.mx = mx; this.my = my; }
  }
  up(e) {
    if (!this.ptr.delete(e.pointerId)) return; if (e.pointerType === 'touch' && this.ptr.size) return this.fingers();
    this.mode = null; this.grab.on = false; if (this.calm) this.vx = this.vz = 0;
  }
  push(x, z) { this.wx = x; this.wz = z; }   // keyboard: wanted speed over the ground, m/s
  update(dt = 0) {
    const { camera: C, target: T, o } = this; if (C.position.distanceToSquared(this.P) > 1e-10 || T.distanceToSquared(this.T) > 1e-10) this.sync();
    T.y = clamp(T.y, 0, 90); const x0 = T.x, z0 = T.z, Z = this.zoom, G = this.grab;
    if (dt > 0) {
      const a = ease(dt, 17); this.th += (this.gth - this.th) * a; this.ph += (this.gph - this.ph) * a;
      this.r *= Math.pow(this.gr / this.r, ease(dt, 12)); if (Math.abs(Math.log(this.gr / this.r)) < 4e-4) { this.r = this.gr; if (this.mode !== 'pinch') Z.on = false; }
      const k = ease(dt, 10); this.kx += (this.wx - this.kx) * k; this.kz += (this.wz - this.kz) * k; if (Math.hypot(this.kx, this.kz) < .02) this.kx = this.kz = 0;
      if (G.on) { const f = ease(dt, 32); G.px += (G.tx - G.px) * f; G.py += (G.ty - G.py) * f; this.keep(G);      // mouse events and frames do not beat together: 30 ms of smoothing hide it
        const j = ease(dt, 24), m = this.r * 5; this.vx += (clamp((T.x - x0) / dt, -m, m) - this.vx) * j; this.vz += (clamp((T.z - z0) / dt, -m, m) - this.vz) * j; }
      else {
        const l = Math.exp(-dt * 5.5), g = (1 - l) / 5.5, mx = this.kx * dt + this.vx * g, mz = this.kz * dt + this.vz * g; this.vx *= l; this.vz *= l; if (Math.hypot(this.vx, this.vz) < this.r * .002) this.vx = this.vz = 0;
        if (Z.on) { Z.x += mx; Z.z += mz; this.keep(Z); } else { T.x += mx; T.z += mz; }
      }
    }
    const b = o.bounds, bx = clamp(T.x, b[0], b[2]), bz = clamp(T.z, b[1], b[3]); if (bx !== T.x) this.vx = 0; if (bz !== T.z) this.vz = 0; T.x = bx; T.z = bz;
    const s = Math.sin(this.ph) * this.r; C.position.set(T.x + s * Math.sin(this.th), T.y + this.r * Math.cos(this.ph), T.z + s * Math.cos(this.th));
    C.position.y = Math.max(C.position.y, o.floor(C.position.x, C.position.z)); C.lookAt(T); this.P.copy(C.position); this.T.copy(T);
  }
}
