import { riser, climbOf, groundOf } from './treads.js';
import * as THREE from 'three';
import { ON, TYPES } from './vehicles.js';
import { Boarding } from './boarding.js';
import { boxes, unstick } from './vehicle-hit.js';
import { unstick as standClear } from './unstick.js';
import { speedView, speedBow, closer } from './speed-view.js';
import { damageVehicle, STREET, engineHealth, repairVehicle, FIRE } from './vehicle-damage.js';
import { LOST } from './vehicles.js';
import { snapPost } from './vehicle-hit.js';
import { Stunts } from './stunts.js';
import { tumble, upright, sprung } from './rollover.js';
import { struck, touch } from './blow.js';
import { hornHold } from './horn.js';
import { cycleLamps, lampsOn } from './lamps-switch.js';
import { MODE } from './game-mode.js';
import { MODELS } from './model-cars.js';
// Driving any vehicle: arcade handling on a bicycle model, collisions, chase and driver's-eye camera, small HUD.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
// Bicycles moved by legs alone: the cruising speed, and what a sprint reaches. The e-bike needs this only with a flat battery: heavy, and no motor
const LEGS = { bike: [6.4, 11.4], cargo: [5.2, 8] }, FLAT = [3.8, 6.2];
// Motor assistance of an e-bike: full down to 15% charge, then it fades, and is gone once the display reads 0%
const ELECTRIC = {}, motor = v => v.t.n === 'ebike' || !!v.t.electric, assistOf = v => clamp(((v.battery ?? 100) - .5) / 14.5, 0, 1), flat = v => motor(v) && assistOf(v) === 0, legsOf = v => (motor(v) ? null : LEGS[v.t.n]) || (flat(v) ? FLAT : null);
const gear = c => c < 9 ? c : 9 + (c - 9) * .5;      // rad/s of the cranks: past 85 turns a minute one changes up
const t2 = v => v.t.two && v.t.kind === 'bike', CELL = 16, hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, back = { x: 0, z: 0 }, near = [], STEP = 1 / 120;
export { boxes };

const OVER = new THREE.Quaternion(), GAZE = new THREE.Quaternion(), LEAN = new THREE.Euler(), HEAD = new THREE.Vector3();
export class Driving {
  constructor(ctx, traffic, graph) {
    this.ctx = ctx; this.traffic = traffic; this.graph = graph; this.v = null; this.first = false; this.episodes = new WeakMap(); this.colStep = 0; this.off = 0; this.tilt = 0; this.idle = 0; this.dist = 6; this.good = { x: 0, z: 0, yaw: 0 }; this.blend = 0; this.from = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.mid = new THREE.Vector3(); this.imp = { x: 0, z: 0, r: 1, vx: 0, vz: 0, mass: 1, by: 'player' }; this.run = 0; this.hiT = 0; this.hiSteer = 0; this.board = new Boarding(ctx, this); this.hud(); this.stunts = new Stunts(ctx, this); this.pads = { brake: false };
    this.horn = hornHold(ctx, () => this.v && ctx.driver === this.api && !this.board.active ? this.v : null);
    // V, H and R are ours only while driving; controls.js forwards E, Shift and Space
    addEventListener('keydown', e => { const t = e.target; if (this.ctx.phone?.isOpen && e.code.startsWith('Arrow')) return; if (!this.v || this.ctx.driver !== this.api || e.metaKey || e.ctrlKey || e.altKey || e.repeat || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))) return; if (e.code === 'KeyV') { this.first = !this.first; this.off = this.tilt = 0; } else if (e.code === 'KeyH') this.horn.press('key'); else if (e.code === 'KeyL') cycleLamps(this.v, !!(this.v.flags & ON.LIGHTS)); else if (e.code === 'KeyR') this.reset(); else if (e.code === 'KeyQ' || e.code === 'KeyC') this.stunts.key(e.code, true); else if (e.code === 'KeyW' || e.code === 'ArrowUp') this.tap('w'); else return; e.preventDefault(); });
    addEventListener('keyup', e => { if (this.v && (e.code === 'KeyQ' || e.code === 'KeyC')) this.stunts.key(e.code, false); }); addEventListener('blur', () => this.stunts.release());
    ctx.bus.on('pedhit', e => this.thud(e)); ctx.bus.on('runover', e => this.bumpOver(e));
    this.api = { update: (dt, i) => this.update(dt, i), leave: () => this.leave(), key: c => { if (c === 'KeyE') this.requestLeave(); else if (c.startsWith('Shift')) this.tap('shift'); } };
  }
  // Somebody went under the bumper: a heavy thud that dents the car, takes speed off it and shakes the driver.
  thud(e) {
    const v = this.v; if (!v || this.ctx.driver !== this.api || this.board.active) return; const s = Math.hypot(e.vx, e.vz);
    if (Math.hypot(e.x - v.x, e.z - v.z) > v.hl + 1.2 || v.vx * e.vx + v.vz * e.vz < s * s * .4) return;      // somebody else's collision
    const two = v.t.two, keep = 1 - clamp(230 / (v.t.mass + 230), .04, .4); v.vx *= keep; v.vz *= keep;
    damageVehicle(v, 4 + Math.min(s, 18) * .3, e.x, e.z);
    this.shake = Math.min(.32, .1 + s * .016); this.heaveV += Math.min(.9, .25 + s * .05); this.nodV += two ? 0 : Math.min(1.1, s * .08); this.rollV += (Math.random() - .5) * Math.min(1.4, s * .12); this.bump = Math.max(this.bump, s);
    this.ctx.audio?.play?.('thud', clamp(s / 9, .5, 1), e);
    if (two && s > (v.t.kind === 'bike' ? 6.2 : 8.5) && !this.thrown) this.thrown = { vx: v.vx * .3 - Math.sin(v.yaw) * s * .45, vz: v.vz * .3 - Math.cos(v.yaw) * s * .45, up: 1.6 + Math.min(2, s * .1) };
  }
  // wheels going over somebody lying there: the car hops, nothing more
  bumpOver(e) { if (!this.v || e.m !== this.v.m) return; const s = Math.hypot(e.vx, e.vz); this.heaveV += .55; this.rollV += (Math.random() - .5) * .9; this.shake = Math.max(this.shake, .12); this.v.vx *= .9; this.v.vz *= .9; this.ctx.audio?.play?.('thud', clamp(s / 14, .3, .7), e); }
  hud() {
    const touch = this.ctx.touch, st = document.createElement('style'); st.textContent = `
#drive { position: fixed; right: calc(18px + env(safe-area-inset-right)); bottom: calc(40px + env(safe-area-inset-bottom)); z-index: 2; text-align: right; color: #fff8ee; text-shadow: 0 1px 6px #000a; pointer-events: none; }
@media (max-width: 640px) { #drive { bottom: auto; top: calc(72px + env(safe-area-inset-top)); } }
#drive[hidden], .driving #keys, .driving #hint, .driving #act { display: none; }
#drive b { display: block; font-size: 58px; line-height: .95; font-weight: 500; font-variant-numeric: tabular-nums; } #drive span { font-size: 15px; } #drive[data-damage="damaged"]::after, #drive[data-damage="critical"]::after { display: block; content: "Motore danneggiato"; color: #ffd5a0; font-size: 13px; margin-top: 6px; } #drive[data-damage="critical"]::after { content: "Danni gravi"; color: #ff9a79; } #drive[data-damage="fire"]::after { display: block; content: "Motore in fiamme! E scendi"; color: #ff9a79; font-size: 15px; margin-top: 6px; }
#drive em { display: block; font-style: normal; font-size: 16px; margin: 0 0 8px; padding: 6px 12px; border-radius: 8px; background: #a8432ae6; color: #fff8ee; text-shadow: none; } #drive em[hidden] { display: none; }
#drive i { display: block; width: 104px; height: 4px; margin: 8px 0 0 auto; border-radius: 2px; background: #0006; overflow: hidden; } #drive i[hidden] { display: none; } #drive i::after { content: ""; display: block; height: 100%; width: calc(var(--left, 1) * 100%); background: var(--tone, #e9dcc6); border-radius: 2px; transition: width .25s; }
#drivekeys { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); margin: 0; padding: 5px 12px; border-radius: 7px; background: #2b1d16b3; color: #fff8ee; font-size: 13px; width: max-content; max-width: calc(94vw / var(--ui, 1)); box-sizing: border-box; text-align: center; pointer-events: none; transition: opacity .6s; } #drivekeys b { margin: 0 4px 0 12px; } #drivekeys b:first-child { margin-left: 0; } #ui:not(.playing) #drivekeys { bottom: calc(78px + env(safe-area-inset-bottom)); } #drivekeys[hidden] { display: none; }
#drivepad { position: fixed; right: 18px; bottom: max(var(--corner, 0px), calc(150px + env(safe-area-inset-bottom))); z-index: 3; display: grid; gap: 12px; justify-items: end; } #drivepad[hidden] { display: none; }
#drivepad button { background: #f6ecddd9; min-width: 84px; min-height: 48px; font-size: 16px; box-shadow: 0 2px 12px #2b1d1640; touch-action: none; user-select: none; -webkit-user-select: none; } #drivepad [data-k=brake] { min-width: 104px; min-height: 104px; border-radius: 50%; background: #a8432ad9; color: #fff8ee; } #drivepad button.on { filter: brightness(.8); }`;
    document.head.append(st); const ui = this.ui = document.getElementById('ui'), el = this.el = document.createElement('div'); el.id = 'drive'; el.hidden = true; el.innerHTML = '<b>0</b><span>km/h</span><i hidden></i>'; this.num = el.firstChild; this.bar = el.lastChild; this.fixMe = document.createElement('em'); this.fixMe.textContent = 'Premi "R" per riparare il veicolo'; this.fixMe.hidden = true; el.prepend(this.fixMe);
    const k = this.keys = document.createElement('p'); k.id = 'drivekeys'; k.hidden = true; k.innerHTML = '<b>W</b>vai <b>S</b>frena, retro <b>Spazio</b>freno a mano <b>V</b>visuale <b>H</b>clacson <b>L</b>fari <b>N</b>radio' + (MODE.tools ? ' <b>R</b>ripara' : '') + ' <b>E</b>scendi';
    const p = this.pad = document.createElement('div'); p.id = 'drivepad'; p.hidden = true; p.innerHTML = '<button data-k="exit">Scendi</button><button data-k="view">Visuale</button><button data-k="horn">Clacson</button><button data-k="lamps">Fari</button><button data-k="pedal" hidden>Pedala!</button><button data-k="wheelie" hidden>Impenna</button><button data-k="hop" hidden>Salta</button><button data-k="brake">Freno</button>'; ui.append(el, k, p); this.touch = touch;
    p.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); b.classList.add('on'); const q = b.dataset.k; if (q === 'brake') this.pads.brake = true; else if (q === 'pedal') this.tap('w'); else if (q === 'horn') this.horn.press(e.pointerId); else if (q === 'view') this.first = !this.first; else if (q === 'lamps') { if (this.v) cycleLamps(this.v, !!(this.v.flags & ON.LIGHTS)); } else if (q === 'wheelie') this.stunts.key('KeyQ', true); else if (q === 'hop') this.stunts.key('KeyC', true); });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave']) p.addEventListener(n, e => { e.target.classList?.remove('on'); this.pads.brake = false; const k = e.target.dataset?.k; if (k === 'wheelie') this.stunts.key('KeyQ', false); else if (k === 'hop') this.stunts.key('KeyC', false); else if (k === 'horn') this.horn.release(e.pointerId); }); p.addEventListener('click', e => { if (e.target.dataset?.k === 'exit') this.requestLeave(); });
  }
  // Quick taps on Shift, or on W, are kicks on the pedals. Only a second press soon after the first counts, so holding a key does nothing;
  // the effort leaks away all the time, so it settles at a level that follows how fast one taps.
  tap(key) { const v = this.v, now = performance.now() / 1000, last = this.taps ||= { w: 0, shift: 0 }, quick = now - last[key] < .65; last[key] = now; if (!v || !legsOf(v) || this.board.active || !quick) return; v.sprint = Math.min(1, (v.sprint || 0) + .17); }

  enter(v) {
    if (v.burnt || this.v || this.board.active) return; if (MODELS[v.model]?.electric && !v.t.electric) v.t = ELECTRIC[v.t.n] ||= { ...v.t, electric: true, acc: v.t.n === 'cargo' ? 2.6 : 3.8, max: v.t.n === 'cargo' ? 10.5 : 13.5 };      // the delivery bikes have a motor and a battery, like the RideBolo ones
    standClear(this.ctx, v); const c = this.ctx, occupied = !!(v.flags & ON.DRIVER) && v.driver !== false || !v.t.two && v.shotHealth?.driver <= 0; if (!v.deep) this.board.enter(v, occupied); const roll = v.u;
    this.traffic.take(v); this.traffic.drop(v, false); v.mode = 2; v.driver = false; v.m.ref = 'player'; v.hid = false; this.traffic.reg(v, true); this.v = v; v.vx = v.vz = 0; v.u = roll; v.lost = false; this.slopeF = this.traffic.slope(v.x, v.z, v.yaw, v); this.slopeR = this.traffic.slope(v.x, v.z, v.yaw - Math.PI / 2, v); v.r = v.w = 0; v.latT = v.lat = 0; this.good.x = v.x; this.good.z = v.z; this.good.yaw = v.yaw; this.off = this.tilt = 0; this.yaw = v.yaw; this.last = null; this.first = false; this.gas = this.bite = this.drift = this.slip = this.cut = this.pull = this.ped = this.rollV = this.nodV = this.heaveV = this.acc = this.curbD = 0; this.gear = 1; this.rev = .1; this.hiT = 0; this.hiSteer = 0; v.roll ||= 0; v.nod ||= 0; v.heave = 0; v.crank ||= 0; v.pitch = Math.atan(this.slopeF); v.rollS = Math.atan(this.slopeR); if (!v.t.two) v.steer *= .3; this.curb = this.offRoad(v.x, v.z); this.yRest = v.t.two ? 0 : v.y || 0; v.y = v.t.two ? 0 : v.y || 0;
    v.sur = 0; this.stunts.reset(v); c.driver = this.api; this.el.hidden = false; this.pad.hidden = !this.touch; this.keys.hidden = true; this.ui.classList.add('driving');
    if (v.deep) this.begun(v, c.camera.position);
  }
  // seated: from here on the player drives; the camera glides from where the boarding left it to its place behind
  begun(v, eye) { this.last = null; this.dist = Math.max(1.5, Math.min(v.t.cam * .7, Math.hypot(eye.x - v.x, eye.z - v.z))); this.from.copy(eye); this.fromQ = (this.fromQ || new THREE.Quaternion()).copy(this.ctx.camera.quaternion); this.blend = 1; this.keys.hidden = this.touch && !this.ctx.padInput?.active; this.keys.style.opacity = 1; this.keyT = 14; v.sprint = 0; this.hints(v); v.foot = v.t.two ? 1 : 0; }
  // the keys (and the phone's pedal button) for what moves this vehicle: an e-bike changes when its battery dies
  hints(v) { const legs = !!legsOf(v); this.legsShown = legs; this.keys.innerHTML = (legs ? '<b>W</b>pedala <b>W W W</b>oppure <b>Shift</b>a colpetti: scatto' : '<b>W</b>vai') + ' <b>S</b>frena, retro <b>Spazio</b>' + (v.t.two ? 'freno dietro' : 'freno a mano') + (this.stunts.can(v) ? ' <b>Q</b>impennata' + (this.stunts.hops(v) ? ' <b>C</b>salto' : '') : '') + ' <b>V</b>visuale <b>H</b>clacson <b>L</b>fari <b>N</b>radio' + (MODE.tools ? ' <b>R</b>ripara' : '') + ' <b>E</b>scendi' + (v.t.electric ? ` · batteria ${Math.round(v.battery ??= 55 + Math.random() * 45)}%` : ''); this.pad.querySelector('[data-k=pedal]').hidden = !legs; this.pad.querySelector('[data-k=wheelie]').hidden = !this.stunts.can(v); this.pad.querySelector('[data-k=hop]').hidden = !this.stunts.hops(v); }
  requestLeave() {
    const v = this.v; this.horn.stop(); if (this.board.active) return this.board.skip(); if (!v) return;
    if (Math.hypot(v.vx, v.vz) > 2.6 && !v.deep) { this.first = false; this.board.jump(v); this.keys.hidden = true; return; }
    this.first = false; v.vx = v.vz = v.u = 0; if (this.ctx.geo.under?.(v)) return this.leave();      // below the street: at once
    this.keys.hidden = true; if (v.tip && !v.t.two && v.tip.up < .6) return this.board.crawl(v);      // on its side or its roof
    this.board.exit(v, this.exitSpot(v));
  }
  // the vehicle goes on without anybody in it
  release(v) {
    this.v = null; this.stunts.reset(v); v.flags &= ~ON.DRIVER; v.driver = false; v.foot = 0; v.heave = 0; v.m.ref = v; v.steer *= .4; this.traffic.drop(v, true); this.traffic.knock(v, v.vx, v.vz, (v.r || 0) * .35 + (v.t.two ? (Math.random() - .5) * 1.2 : 0)); v.roll2 = v.t.two ? (Math.random() < .5 ? -1 : 1) : 0; v.free = true; v.lost = true; this.shut();
  }
  shut() { const c = this.ctx; this.el.hidden = this.keys.hidden = this.pad.hidden = true; this.ui.classList.remove('driving'); this.pads.brake = false; this.slip = 0; this.hiT = 0; this.hiSteer = 0; c.camera.fov = c.camera.aspect < .8 ? 75 : 62; c.camera.updateProjectionMatrix(); }
  landed(x, z, yaw, from) { const c = this.ctx, v = this.v; const G = c.geo.under?.(v) || c.geo; if (G.keepFree) [x, z] = G.keepFree(x, z, .4, from?.x ?? x, from?.z ?? z); else if (!G.free(x, z, .4)) [x, z] = G.nearestFree(x, z, .4); c.driver = null; this.shut(); c.camera.rotation.set(0, yaw, 0, 'YXZ'); c.placePlayer(x, z, yaw); c.look(yaw, 0); if (v?.deep) c.below?.(x, z, yaw); }
  leave(at) {                                // at once, without any movement (a jump on the map, the end of an exit)
    const v = this.v, c = this.ctx, b = this.board; this.horn.stop(); if (b.a) { if (b.a.p) c.people?.drop?.(b.a.p); b.a.v.act = null; b.a.v.door = 0; b.a = null; } c.driver = null; this.shut(); if (!v) return; this.v = null; this.stunts.reset(v); v.flags &= ~ON.DRIVER; v.driver = false;
    v.heave = 0; if (!v.t.two) v.roll = v.nod = 0; else if (Math.hypot(v.vx, v.vz) <= 1) v.roll = .1; v.foot = 0; v.m.ref = v; this.traffic.drop(v, true); if (Math.hypot(v.vx, v.vz) > 1) { v.mode = 1; v.rest = 0; } else { v.mode = 3; v.vx = v.vz = 0; this.traffic.sync(v); }
    const spot = at || this.exitSpot(v); c.camera.rotation.set(0, spot.yaw, 0, 'YXZ'); c.placePlayer(spot.x, spot.z, spot.yaw); c.look(spot.yaw, 0); if (v.deep) c.below?.(spot.x, spot.z, spot.yaw, v);
  }
  // the car explodes with the player still in it: thrown clear, nothing worse
  blownOut() { const v = this.v; if (!v || this.board.active) { if (v) this.leave(); return; } const a = v.yaw + Math.PI / 2 + (Math.random() - .5); v.vx *= .4; v.vz *= .4; this.board.jump(v, { vx: v.vx - Math.sin(a) * 7, vz: v.vz - Math.cos(a) * 7, up: 3.4 }); this.board.step(.001, v); }
  exitSpot(v) {
    const c=this.ctx;
    // driver's side first, then the other side, behind, in front; never into a wall or another vehicle
    let X = 0, Z = 0, ok = false; const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw); for (const [r, f] of [[-(v.hw + .75), .2], [v.hw + .75, .2], [-(v.hw + .75), -1.2], [v.hw + .75, -1.2], [0, -(v.hl + .8)], [0, v.hl + .8]]) { X = v.x + cy * r - sy * f; Z = v.z - sy * r - cy * f; const G = c.geo.under?.(v) || c.geo, room = G.indoors?.(v.x, v.z); if (G.free(X, Z, .42, room) && (!room || G.indoors(X, Z)) && !this.blocked(X, Z, v)) { ok = true; break; } }
    if (!ok) { const G = c.geo.under?.(v) || c.geo; [X, Z] = G.keepFree ? G.keepFree(v.x, v.z, .4) : G.nearestFree(v.x, v.z, .4); } const y = this.first ? v.yaw + this.off : this.yaw; return {x:X,z:Z,yaw:y};
  }
  blocked(x, z, v) { for (const m of this.ctx.movers.near(x, z, 7, near)) { if (m === v.m || m.kind === 'ped' || this.ctx.geo.apart?.(v, m)) continue; const dx = x - m.x, dz = z - m.z, f = -dx*Math.sin(m.yaw) - dz*Math.cos(m.yaw), r = dx*Math.cos(m.yaw) - dz*Math.sin(m.yaw); if (Math.abs(f) < m.hl + .4 && Math.abs(r) < m.hw + .4) return true; } return false; }
  reset() { if (!MODE.tools) return; const v = this.v, q = v && this.graph.nearest(v.x, v.z, 300, v.t.kind === 'bike' ? 3 : 1); if (!q) return; v.x = q.x; v.z = q.z; v.yaw = this.yaw = q.yaw; v.vx = v.vz = v.r = 0; repairVehicle(v); this.off = this.tilt = 0; this.good.x = v.x; this.good.z = v.z; this.good.yaw = v.yaw; this.traffic.clear(v); }

  update(dt, input) {
    const c = this.ctx, v = this.v; if (c.mode !== 'walk') { this.last = null; return; } if (this.board.active) { if (this.board.a.kind === 'crawl') tumble(this.board.a.v, dt, c); this.board.step(dt, v || this.board.a.v); return; } if (!v) { c.driver = null; return; }       // map open: stay in the vehicle, ready to drive on when it closes
    if (this.last === null) { this.last = input.yaw; this.lastP = input.pitch; } const my = wrap(input.yaw - this.last), mp = input.pitch - this.lastP; this.last = input.yaw; this.lastP = input.pitch;
    if (Math.abs(my) + Math.abs(mp) > .0008) this.idle = 0; else this.idle += dt; this.off = wrap(this.off + my); this.tilt = clamp(this.tilt + mp, -.5, .9);
    // --- physics in small fixed-size steps
    let left = Math.min(dt, .1); this.slopeF = this.traffic.slope(v.x, v.z, v.yaw, v); this.slopeR = this.traffic.slope(v.x, v.z, v.yaw - Math.PI / 2, v); this.gather(); this.bump = 0;
    if (!this.move(v, dt, input)) while (left > 1e-5) { const h = Math.min(STEP, left); left -= h; this.sub(v, h, input); }
    if (v.t.two) this.stunts.vertical(Math.min(dt, .1), v, input);
    // a blow that tips a two-wheeler over takes the rider with it (past about 50° there is no holding it up)
    if (v.t.two && v.tip && v.tip.up < .65) this.stunts.fall(v, 'tipped', v.vx * .6, v.vz * .6, .7);
    if (this.thrown && v.deep) this.thrown = null;         // no flying off below the street: there is no room for it
    if (this.thrown) { const q = this.thrown; this.thrown = null; this.first = false; this.board.jump(v, q); this.board.step(.001, v); return; }
    const G = c.geo.under?.(v) || c.geo, g = this.good; if (G.inBuilding(v.x, v.z) && !G.walkIn?.some(f => f(v.x, v.z)) && !this.passage(v.x, v.z)) { v.x = g.x; v.z = g.z; v.yaw = g.yaw; v.vx *= -.2; v.vz *= -.2; v.r = 0; } else if (!this.touching) { g.x = v.x; g.z = v.z; g.yaw = v.yaw; }
    const [a, b, d, e] = c.city.bounds; v.x = clamp(v.x, a, d); v.z = clamp(v.z, b, e);
    this.traffic.sync(v); c.player.x = v.x; c.player.z = v.z; c.player.yaw = v.yaw; c.player.speed = Math.hypot(v.vx, v.vz); c.player.lift = 0;
    // whatever stands in front of the bumper gets the news (props break, people jump aside)
    const sp = c.player.speed; if ((this.run += sp * dt) > .35 && sp > 2 && !(v.air > .3)) { this.run = 0; const q = this.imp, s = v.u < 0 ? -1 : 1; q.x = v.x - Math.sin(v.yaw) * (v.hl + .1) * s; q.z = v.z - Math.cos(v.yaw) * (v.hl + .1) * s; q.r = v.hw + .3; q.vx = v.vx; q.vz = v.vz; q.mass = v.t.mass; q.veh = v; c.bus.emit('impact', q); }
    // --- looks
    { const rise = (v.stepY || 0) - (this.lastStep || 0); this.lastStep = v.stepY || 0; if (Math.abs(rise) > .012 && !v.t.two) { this.heaveV += clamp(rise * 3, -.35, .45); this.shake = Math.max(this.shake || 0, Math.min(.03, Math.abs(rise) * .3)); if (Math.abs(rise) > .03) this.ctx.audio?.play?.('curb', .35, { x: v.x, z: v.z }); } }
    this.springs(dt, v); this.tyres(dt, v, input); this.kerb(dt, v, sp);
    if (sprung(v)) this.jolts(v);
    tumble(v, dt, c); if (this.first && v.t.two && !upright(v)) this.first = false;
    const night = c.uniforms.uNight.value > .22, two = v.t.two; v.spin = (v.spin + v.u * dt / v.t.wr) % 6283.185;
    if (two) this.legs(dt, v); if (!!legsOf(v) !== this.legsShown) this.hints(v); v.pitch = Math.atan(this.slopeF) + (v.t.two ? v.wheelie || 0 : 0); v.rollS = Math.atan(this.slopeR);
    if (v.t.two) v.y = this.stunts.lift(v) + v.heave * .7; this.stunts.pose(dt, v);
    const state = v.fire !== undefined ? "fire" : v.dmg > .78 ? "critical" : v.dmg > .42 ? "damaged" : ""; if (state !== this.state) this.el.dataset.damage = this.state = state;
    // nearly done for, or a wheel gone: say how to mend it (there is no R key on a phone)
    const broken = MODE.tools && !this.touch && (state === 'critical' || state === 'fire' || !!v.punctured || !!v.lostWheel || !!((v.missing || 0) & (LOST.WHEEL_FL | LOST.WHEEL_FR | LOST.WHEEL_RL | LOST.WHEEL_RR))); if (this.fixMe.hidden === broken) this.fixMe.hidden = !broken;
    const ok = Math.round((1 - Math.min(1, (v.dmg || 0) / FIRE)) * 40); if (ok !== this.ok) { this.ok = ok; this.bar.hidden = ok > 39; this.bar.style.setProperty("--left", ok / 40); this.bar.style.setProperty("--tone", ok < 9 ? '#ff6a45' : ok < 23 ? '#ffbe73' : '#e9dcc6'); }
    const wantTurn = Math.abs(v.steer) > .32 && Math.abs(v.u) < 9; this.api.near = this.first ? .08 : undefined;      // the roof lining and the pillars are closer than arm's length
    v.flags = (this.first ? ON.COCKPIT : ON.DRIVER) | (v.taxi ? ON.TAXI : 0) | (v.box ? ON.DELIVERY : 0) | (lampsOn(v, night || (two && v.t.kind !== 'bike')) ? ON.LIGHTS : 0) | (this.braking && v.t.kind !== 'bike' ? ON.BRAKE : 0) | (wantTurn && v.t.kind !== 'bike' && performance.now() % 700 < 350 ? (v.steer < 0 ? ON.RIGHT : ON.LEFT) : 0);
    this.camera(dt, v); const n = Math.round(Math.abs(v.u) * 3.6); if (n !== this.shown) this.num.textContent = this.shown = n; if (this.keyT > 0 && (this.keyT -= dt) <= 0) this.keys.style.opacity = 0;
  }
  // a car is a body among the others (lib/vehicle-world.js): `sub` says what the tyres do, the world does the rest
  move(v, dt, input) {
    const W = this.ctx.vehicles; if (!W?.takes(v)) return false; if (!(v.rig || W.enter(v))) return false; this.steps = true; this.touching = false; this.in_ = input;
    this.control ||= h => { const q = this.v; if (!q) return; this.dv = this.dw = this.dr = 0; this.sub(q, h, this.in_); }; W.advance(this.traffic, dt, this.control, input.x, input.y);
    const r = v.rig; if (r) { this.touching = !!r.wall; if (r.rub > (this.scrape || 0)) { this.scrape = r.rub; this.sx = r.rx; this.sz = r.rz; this.snx = r.nx; this.snz = r.nz; } } return true;
  }
  sub(v, h, input) {
    const x0 = v.x, z0 = v.z, yaw0 = v.yaw, r0 = v.r, rig = v.rig;
    const t = v.t, c = this.ctx, bike = t.kind === 'bike', fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), rx = -fz, rz = fx; let u = v.vx*fx + v.vz*fz, w = v.vx*rx + v.vz*rz; const u0 = u, pad = this.pads.brake, hand = input.brake, ST = this.stunts, legs = legsOf(v), effort = legs ? v.sprint || 0 : 0; let thr = pad ? 0 : input.y; if (effort > .04 && thr >= 0 && !pad && !hand) thr = Math.max(thr, Math.min(1, .5 + effort));
    // on its side or roof: it only slides
    if (rig && rig.load < .04) { this.gas = this.bite = 0; this.braking = false; v.u = u; this.w = 0; v.steer += clamp(-input.x * t.lock * .5 - v.steer, -h * 2, h * 2); return; }
    if (!rig && !upright(v)) { this.gas = this.bite = 0; this.braking = false; v.r *= 1 - h * 3; v.u = u; this.w = 0; v.x += v.vx * h; v.z += v.vz * h; this.collide(v, h); return; }
    // both wheels off the ground: nothing to push against, the bars turn but the path does not
    if (ST.air && v.t.two) { const want = -input.x * t.lock; v.steer += clamp(want - v.steer, -h * 1.6, h * 1.6); if (!input.x) v.steer *= 1 - h * 3; v.r *= 1 - h * 3; this.gas = this.bite = 0; this.braking = false; v.u = u; this.w = 0; v.yaw += v.r * h; v.x += v.vx * h; v.z += v.vz * h; this.collide(v, h); return; }
    // substances: slower and wandering hands, delayed and uneven pedals, weaker brakes; all zero when sober
    const hd = c.high?.drive, hk = hd ? hd.amount : 0, gasK = hk ? hd.gas : 0, brK = hk ? hd.brake : 0, steerK = hk ? hd.steer : 0, wobK = hk ? hd.wobble : 0, driftK = hk ? hd.drift : 0;
    this.hiT += h; const ht = this.hiT;
    // never outrun the city data: ease off when the ground ahead is still loading
    const health = engineHealth(v);
    const ebike = motor(v), assist = ebike ? assistOf(v) : 0, pedal = ebike ? FLAT[0] + (FLAT[1] - FLAT[0]) * effort : legs ? legs[0] + (legs[1] - legs[0]) * effort : t.max;
    const flatCount = (v.punctured & 1 ? 1 : 0) + (v.punctured & 2 ? 1 : 0) + (v.punctured & 4 ? 1 : 0) + (v.punctured & 8 ? 1 : 0);
    const topSpeed = (ebike ? pedal + (t.max - pedal) * assist : pedal) * Math.max(.68, 1 - flatCount * .12);
    const acceleration = ebike ? 1.3 * (1 + 1.25 * effort) + (t.acc - 1.3 * (1 + 1.25 * effort)) * assist : t.acc * (1 + 1.25 * effort);
    let max = topSpeed * (v.burnt ? .18 : .7 + .3 * health);      // a battered car still goes: at worst it loses under a third
    // never outrun the city data: ask for the road early, and if it has not come ease off, gently, down to 9 m/s
    let lift = 0; if (Math.abs(u) > 9 && c.tiles) { if ((this.roadAsk = (this.roadAsk || 0) - h) <= 0) { this.roadAsk = .4; c.tiles.fetch(v.x, v.z, v.vx, v.vz); } lift = c.tiles.lift(v.x, v.z, v.vx, v.vz); }
    this.easeOff = (this.easeOff || 0) + clamp(lift - (this.easeOff || 0), -h * 4, h * 3);
    if (t.electric) v.battery = Math.max(0, (v.battery ??= 55 + Math.random() * 45) - Math.abs(u) * h * .012);
    // the pedals: a key is on or off, a foot is not; under substances the foot reacts late and pushes unevenly
    const press = clamp(Math.abs(thr), 0, 1), go = thr > .05 && u >= -.4, stop = thr < -.05 && u > .4 || thr > .05 && u < -.4;
    const gWant = go ? press * (1 - .22 * gasK) : 0, bWant = pad ? 1 : stop ? press * (1 - .12 * brK) : 0;
    this.gas += clamp(gWant - this.gas, -h * 9 * (1 - .25 * gasK), h * (bike ? 4 : 5) * (1 - .62 * gasK)); this.bite += clamp(bWant - this.bite, -h * 12 * (1 - .2 * brK), h * 6 * (1 - .55 * brK)); if (this.cut > 0) this.cut -= h;
    let a = 0; this.braking = false; const brk = t.brk * (1 - .25 * (v.dmg || 0)) * (1 - .22 * brK), fast = Math.abs(u) > 4.5;
    if (stop) { a = -Math.sign(u) * brk * this.bite * (1 - .16 * brK * (.5 + .5 * Math.sin(ht * 4.3 + 1))); this.braking = true; }
    else if (thr > .05) { a = this.gas * acceleration * (v.burnt ? .12 : .6 + .4 * health) * Math.max(0, 1 - Math.pow(Math.max(u, 0) / max, 1.7)) * (u < 5 ? 1.18 : 1) * (this.cut > 0 ? .3 : 1); if (gasK) a *= (1 - .34 * gasK) * (1 - .22 * gasK * (.5 + .5 * Math.sin(ht * 5.7 + Math.sin(ht * 1.9) * 2))); if (v.dmg > .7 && Math.sin(this.traffic.now * 9) + Math.sin(this.traffic.now * 23.7) > 1.1) a *= .25; }      // a dying engine misfires
    else if (thr < -.05) a = thr * (flat(v) ? acceleration : t.acc) * .6 * Math.max(0, 1 + u / (bike ? 1.4 : 7));
    else { const k = (bike ? .35 : .7) + Math.abs(u) * .04; a = Math.abs(u) < k * h ? -u / h : -Math.sign(u) * k; }
    // the handbrake locks the rear wheels: at speed the car keeps sliding instead of just stopping
    if (hand) { const k = bike ? 3.5 : fast ? thr > .05 ? 1.6 : 3.4 : 5.4; a = Math.abs(u) < 6 * h ? -u / h : -Math.sign(u) * k; this.braking = true; } else if (pad) { a = Math.abs(u) < brk * h ? -u / h : -Math.sign(u) * brk * this.bite * (c.weather?.grip ?? 1); this.braking = true; }      // the button on a phone: the ordinary brakes, down to a standstill
    if (u > max) a = Math.min(a, (ebike ? assist < 1 : legs) && health > .9 && max > (ebike ? FLAT : legs)[0] - .1 ? -.5 : -5);      // tired legs: the bicycle just rolls on
    if (this.easeOff > 0 && Math.abs(u) > 9) a = u > 0 ? Math.min(a, -this.easeOff) : Math.max(a, this.easeOff);
    const hill = 9.81 * this.slopeF; if (Math.abs(u) > .15 && !(pad && Math.abs(u) < .5) || Math.abs(thr) > .05) a -= hill * (bike ? .75 : .9); u += a * h; this.acc = (this.acc || 0) + (a - (this.acc || 0)) * h * 10;
    // steering: the faster, the less lock, so that full lock is just about what the tyres can hold
    const hurtL = v.panels?.[2] || 0, hurtR = v.panels?.[3] || 0, S = Math.abs(u), lim = Math.min(t.lock * (1 - .35 * Math.max(hurtL, hurtR)), Math.atan(t.grip * (c.weather?.grip ?? 1) * 1.15 * t.wb / Math.max(u*u, .1)) + .012) * (1 + this.drift * .7);
    // hands follow the wheel through a slower filter and wander a little; without substances the input passes straight through
    if (hk) this.hiSteer += (input.x - this.hiSteer) * (1 - Math.exp(-h * 15 / (1 + 2.4 * steerK))); else this.hiSteer = input.x;
    const wob = wobK ? wobK * (Math.sin(ht * 1.27) * .55 + Math.sin(ht * 2.63 + 1.1) * .3 + Math.sin(ht * .57 + 2.4) * .75) : 0, sx = this.hiSteer * (1 - .3 * steerK) + wob;
    const want = clamp(-sx * lim + (S > 1 ? (hurtL - hurtR) * .035 : 0), -t.lock, t.lock);
    const back = Math.abs(want) < Math.abs(v.steer) || want * v.steer < 0, rate = (t.two ? 3.2 : 2.7) * (back ? 1.7 : 1) / (1 + S * .03) * (1 - .45 * steerK); v.steer += clamp(want - v.steer, -h * rate, h * rate);
    // sliding: the handbrake breaks the rear loose, as does a heavy right foot in a strong rear-driven car
    const loose = hand && S > 4.5 || t.slide > 1.3 && this.gas > .95 && Math.abs(v.steer) > .12 && S > 5 && S < 17; this.drift += clamp((loose ? 1 : 0) - this.drift, -h * 1.9, h * (hand ? 6 : 1.4)); const D = this.drift * t.slide, slide = Math.abs(w) > 1.6, beta = Math.atan2(w, Math.max(S, 1));
    let turn = u * Math.tan(v.steer) / t.wb * (1 + .28 * D) - sx * Math.min(D, 1.2) * .85 * clamp(S / 9, 0, 1) * Math.sign(u || 1); if (Math.abs(beta) > .7 && turn * beta > 0) turn *= Math.max(0, 1 - (Math.abs(beta) - .7) * 3.2);      // never quite spins round
    if (driftK) turn += driftK * clamp(S / 5, 0, 1) * (Math.sin(ht * .73) + .45 * Math.sin(ht * 1.61 + 1.7));      // a slow pull to one side that comes and goes
    if (v.wheelie > 0) turn *= 1 - .7 * clamp(v.wheelie / .4, 0, 1);      // the steering wheel is in the air
    if (v.t.two) ST.balance(v, h, this.braking || pad, this.gas);
    v.r += (turn - v.r) * Math.min(1, h * (D > .3 ? 5.5 : slide ? 7 : 15 / (.55 + .45 * t.sway))); if (S < .05) v.r *= 1 - Math.min(1, h * 12);
    const grip = t.grip * (c.weather?.grip ?? 1) * (slide ? .85 : 1.12) * (1 - Math.min(.76, this.drift * .7 * Math.min(1.1, t.slide))) * Math.max(.72, 1 - flatCount * .09), w0 = w; w += clamp(-w, -grip * h, grip * h); if (slide && this.gas > .2 && u > 0) u += (Math.abs(w0) - Math.abs(w)) * .42;      // with the throttle open a slide turns back into speed
    // a wheel short: the corner drags, the car pulls to that side, can hardly go and will not hold its tail
    if (v.punctured) { const side = !!(v.punctured & 5) - !!(v.punctured & 10), go = clamp(Math.abs(u) / 8, 0, 1); v.r += (side * .10 * Math.sign(u || 1) - v.r * .1) * go * h; u -= Math.sign(u) * Math.min(Math.abs(u), (.22 + .08 * flatCount) * go * h); }
    const gone = v.noWheel;
    if (gone) {
      const n = (gone & 1) + (gone >> 1 & 1) + (gone >> 2 & 1) + (gone >> 3 & 1), left = !!(gone & 5) - !!(gone & 10), go = clamp(Math.abs(u) / 6, 0, 1);
      if (t.two) { u -= Math.sign(u) * Math.min(Math.abs(u), h * 9); if (Math.abs(u0) > 3 && !this.thrown) this.thrown = { vx: v.vx * .5, vz: v.vz * .5, up: 1.8 }; }      // on one wheel nobody stays up
      else {
        const top = Math.max(1.5, 8 - 3 * (n - 1));
        u -= Math.sign(u) * Math.min(Math.abs(u), h * (.8 + .9 * n + Math.max(0, Math.abs(u) - top) * 2.5) * go);
        v.r += (left * .55 * go * Math.sign(u || 1) + Math.sin(this.hiT * 11) * .18 * go - v.r * (gone & 12 ? -.25 : .1) * go) * Math.min(1, h * 4);
        if (gone & 12) w += Math.sin(this.hiT * 7) * go * h * 3;
        if (go > .2) { this.shake = Math.max(this.shake || 0, .03 + .04 * go); this.scraped = (this.scraped || 0) + h; if (this.scraped > .06) { this.scraped = 0; const side = left || 1, end = gone & 3 ? .65 : -.65; c.fx?.sparks?.(v.x + fx * v.hl * end - rx * side * v.hw, .08, v.z + fz * v.hl * end - rz * side * v.hw, -fx, -fz, 3, 3); } }
      }
    }
    v.u = u; this.w = w; if (rig) { const r = v.r; v.r = r0; rig.drive(fx*u + rx*w - v.vx, fz*u + rz*w - v.vz, r - r0); return; }
    v.vx = fx*u + rx*w; v.vz = fz*u + rz*w; v.yaw += v.r * h; v.x += v.vx * h; v.z += v.vz * h; this.collide(v, h); this.stair(v, x0, z0, yaw0);
  }
  // a riser too tall for these wheels is a wall; lower ones are climbed, and felt
  stair(v, x0, z0, yaw0) {
    const G = this.ctx.geo, q = riser(G, v, x0, z0, yaw0, climbOf(v.t) + (v.t.two ? (v.air || 0) + ((v.wheelie || 0) > .2 ? .22 : 0) : 0), v); if (!q) return;
    v.x = x0; v.z = z0; v.yaw = yaw0; const vn = v.vx * q.nx + v.vz * q.nz; if (vn >= 0) { v.r *= -.3; return; }
    this.wall(v, q.nx, q.nz, 0, q.x, q.z, null, null, q.rise);
  }
  // Body on its springs: leans out of bends, dives when braking, squats when pulling away
  springs(dt, v) {
    const two = v.t.two, lat = v.u * v.r, G = v.t.gears, S = Math.abs(v.u), hd = this.ctx.high?.drive, sw = hd ? hd.sway : 0, ht = this.hiT; if (two) { const lean = clamp(Math.atan2(lat, 9.81) * 1.04 + (S > .6 && S < 3.4 ? v.steer * .1 : 0) + (v.sprint ? Math.sin(v.crank) * .15 * v.sprint * this.ped : 0), -.7, .7) + (sw ? sw * .028 * Math.sin(ht * .9) : 0); v.roll += (lean - v.roll) * (1 - Math.exp(-dt * 7.5)); }
    else if (sprung(v)) v.roll = v.nod = v.heave = 0;
    else { const h = Math.min(dt, .04), k = 105, c = 12.5; this.rollV += (k * (clamp(-lat * .0088 * v.t.sway, -.115, .115) + (sw ? sw * .012 * Math.sin(ht * .74) : 0) - v.roll) - c * this.rollV) * h; v.roll += this.rollV * h; }
    if (!sprung(v)) { const h = Math.min(dt, .04); this.nodV += (120 * (clamp(-this.acc * .0062 * v.t.sway, -.05, .062) + (sw ? sw * .004 * Math.sin(ht * .9 + 1) : 0) - v.nod) - 13 * this.nodV) * h; v.nod += this.nodV * h; this.heaveV += (-190 * v.heave - 15 * this.heaveV) * h; v.heave = clamp(v.heave + this.heaveV * h, -.09, .12); }
    if (G) { let g = this.gear; if (g < G.length && v.u > G[g] * (.8 + .22 * this.gas)) { this.gear = g + 1; this.cut = .17; } else if (g > 1 && v.u < G[g-1] * .72) this.gear = g - 1; g = this.gear; const lo = G[g-1], hi = G[g] ?? v.t.max, f = clamp((S - lo * .55) / (hi - lo * .55), 0, 1); this.rev += (clamp(.12 + f * .78 + this.gas * .16 * (this.cut > 0 ? 0 : 1), .1, 1.08) - this.rev) * Math.min(1, dt * 11); }
  }
  // what kerbs, steps and knocks gave the springs becomes movement of the body itself
  jolts(v) { v.rig?.jolt(this.heaveV * .8, this.rollV * .6, this.nodV * .6); this.rollV = this.nodV = this.heaveV = 0; }
  // Feet turn the pedals only while pushing on; then they wait, level. At a standstill one foot goes down.
  legs(dt, v) {
    const bike = v.t.kind === 'bike' && v.t.n !== 'kick', S = Math.abs(v.u), on = bike && this.gas > .08 && v.u > -.2 && !this.stunts.air && !(v.hop < -.1), rest = S < .7 && !on; v.crank ||= 0; v.foot = clamp((v.foot || 0) + (rest ? dt * 4.5 : -dt * 6), 0, 1); if (!bike) return; if (v.sprint) v.sprint = Math.max(0, v.sprint - dt * (.05 + v.sprint * .85)); this.ped += ((on ? 1 : 0) - this.ped) * Math.min(1, dt * 7);
    if (on) v.crank += Math.max(1.6 + 3 * (v.sprint || 0), gear(v.u / v.t.wr * (v.t.n === 'ebike' ? .34 : .42)) * (1 + .4 * (v.sprint || 0) * clamp(1 - v.u / 11, 0, 1))) * this.ped * dt; else { const left = ((Math.PI / 2 - v.crank) % Math.PI + Math.PI) % Math.PI; if (left > .02 && left < Math.PI - .02) v.crank += Math.min(left, dt * 2.6); } v.crank %= Math.PI * 2;
  }
  // marks, smoke and squeal: how much each axle slides
  tyres(dt, v, input) {
    const S = Math.hypot(v.vx, v.vz), w = Math.abs(this.w || 0), t = v.t, bike = t.kind === 'bike'; let front = 0, rear = 0; if (S > 3) { if (w > 1.5) rear = clamp(w / 4.5, .25, 1); if (w > 3.4) front = clamp((w - 3) / 5, 0, .7); if (input.brake && S > 4) rear = Math.max(rear, .6); if (this.braking && this.bite > .9 && S > 8) { front = Math.max(front, .42); rear = Math.max(rear, .32); } const g = Math.abs(v.u * v.r); if (g > t.grip * .98) front = Math.max(front, .3); }
    if (this.gas > .9 && t.acc > 7 && v.u > .3 && v.u < 6.5 && !input.brake) rear = Math.max(rear, .62 - v.u * .06);
    if (bike) { front *= .5; rear *= .6; } this.slip = Math.max(front, rear); const fx = this.ctx.fx; if (fx) fx.tyres(v, front, rear, dt);
    if ((this.scrapeT = (this.scrapeT || 0) - dt) < 0 && this.scrape > 3.5) { this.scrapeT = .05; fx?.sparks(this.sx, .35 + Math.random() * .4, this.sz, this.snx, this.snz, 2, 2.5 + this.scrape * .2); } this.grind = this.scrape || 0; this.scrape = 0;
  }
  // The kerb: mounting or leaving the pavement gives the springs a knock
  offRoad(x, z) { let any = false; for (const e of this.graph.near(x, z, 14, this.edges ||= [])) { if (!(e.flags & 1)) continue; any = true; const p = e.p, r = (e.w / 2 + .15) ** 2; for (let i = 2; i < p.length; i += 2) { const ax = p[i-2], az = p[i-1], dx = p[i] - ax, dz = p[i+1] - az, u = clamp(((x-ax)*dx + (z-az)*dz) / (dx*dx + dz*dz || 1), 0, 1); if ((x-ax-u*dx) ** 2 + (z-az-u*dz) ** 2 < r) return false; } } return any; }
  kerb(dt, v, sp) {
    if ((this.curbD += sp * dt) < .5) return; this.curbD = 0; const f = v.u < 0 ? -1 : 1, on = this.offRoad(v.x - Math.sin(v.yaw) * v.t.wb * .5 * f, v.z - Math.cos(v.yaw) * v.t.wb * .5 * f); if (on === this.curb) return; this.curb = on; if (sp < 1.4 || v.air > .05) return;
    const k = clamp(.3 + sp * .055, 0, 1.15); this.heaveV += k * (on ? 1 : -.8); this.nodV += (on ? -1 : 1) * f * k * .5; this.shake = Math.max(this.shake || 0, .012 * k); this.ctx.audio?.play?.('curb', .35 + k * .4, { x: v.x, z: v.z });
  }
  // Nearby walls, posts and vehicles are collected once per frame; the steps below only test these
  gather() {
    const v = this.v, G = this.ctx.geo.under?.(v) || this.ctx.geo, W = this.walls ||= [], P = this.posts ||= [], R = v.hl + 1.5 + Math.hypot(v.vx, v.vz) * .12; W.length = P.length = 0;
    for (let i = Math.floor((v.x-R)/CELL); i <= Math.floor((v.x+R)/CELL); i++) for (let j = Math.floor((v.z-R)/CELL); j <= Math.floor((v.z+R)/CELL); j++) { const k = i*4096+j, a = G.walls.m.get(k), b = G.posts.m.get(k); if (a) for (const q of a) if (!q.off) W.push(q); if (b) for (const q of b) if (!q.off) P.push(q); }
    const s = G === this.ctx.geo && this.ctx.props?.solidNear?.(v.x, v.z, R); if (s) for (const q of s) P.push(q);
    this.ctx.movers.near(v.x, v.z, R + 8, this.mov ||= []);
  }
  collide(v, h) {
    this.colStep = (this.colStep || 0) + 1;
    this.touching = false; const n = v.t.two ? 2 : v.hl > 3 ? 5 : 3, r = v.hw, L = v.hl - r;
    for (let i = 0; i < n; i++) { const k = (i / (n - 1) * 2 - 1) * L, cx = v.x - Math.sin(v.yaw) * k, cz = v.z - Math.cos(v.yaw) * k;
      for (const wall of this.walls) { const { a, b } = wall; const dx = b[0]-a[0], dz = b[1]-a[1], u = clamp(((cx-a[0])*dx + (cz-a[1])*dz) / (dx*dx + dz*dz || 1), 0, 1), X = cx - a[0] - u*dx, Z = cz - a[1] - u*dz, d2 = X*X + Z*Z; if (d2 < r*r && d2 > 1e-8) { const d = Math.sqrt(d2); this.wall(v, X/d, Z/d, r - d, a[0] + u*dx, a[1] + u*dz, wall); } }
      for (const p of this.posts) { if (p.r <= 0 || p.off || (v.air > 0 && p.h !== undefined && v.air + .12 > p.h) || (p.owner && p.owner.state !== 0) || (p.M && p.state !== 0)) continue; const X = cx - p.x, Z = cz - p.z, m = r + (p.r || .1), d2 = X*X + Z*Z; if (d2 < m*m && d2 > 1e-8) { const d = Math.sqrt(d2); const nx = X/d, nz = Z/d, speed = Math.max(0, -v.vx*nx - v.vz*nz), prop = p.owner || (p.M ? p : null);
        if ((p.tree || p.col) && this.ctx.breakables?.hit(p, v, speed, nx, nz, p.x + nx * p.r, p.z + nz * p.r)) { this.hurt(v, speed * .5 + 3, p.x, p.z, STREET); continue; }
        if (prop && this.ctx.props?.hit?.(prop, v.vx, v.vz, v.t.mass * speed, v)) { this.hurt(v, speed * Math.min(.32, prop.mass / v.t.mass), p.x, p.z, STREET); continue; }
        // street lamps and traffic lights: a hard enough hit snaps them, and costs speed according to how much they held
        const need = p.pole ? p.need : p.lamp !== undefined ? 4200 : p.stopHit ? p.stopHit.need : p.wireHit ? p.wireHit.need : p.signHit ? p.signHit.need : p.snap ? p.snap.need : 0, power = v.t.mass * speed; if (need && power > need && !t2(v)) { const keep = 1 - clamp(need / power * .6, .1, .62); this.hurt(v, speed * (1 - keep) + 3.2, p.x, p.z, STREET); snapPost(this.ctx, v, p, need, speed, nx, nz); continue; }
        this.wall(v, nx, nz, m - d, p.x, p.z, null, p); } } }
    this.meets(v, h);
  }
  // people, vehicles, buses and trams in the way
  meets(v, h = 1 / 60) {
    const me = v.m; me.x = v.x; me.z = v.z; me.yaw = v.yaw;
    for (const m of this.mov) { if (v.rig && m.rigid) continue; if (m === me || this.ctx.geo.apart?.(v, m) || (m.x-v.x)**2 + (m.z-v.z)**2 > (m.hl + v.hl + .5) ** 2 || !boxes(me, m, hit)) continue;
      // people: thrown by a real blow; at a crawl they hold the car back instead of being driven through
      if (m.kind === 'ped') { if (m.state === 'fall' || m.hidden) continue; const into = v.vx * hit.nx + v.vz * hit.nz; if (Math.hypot(v.vx, v.vz) >= 2.2) { this.ctx.people?.hitByVehicle?.(m, v.vx, v.vz); v.vx *= 1 - h * .6; v.vz *= 1 - h * .6; } else if (into < -.02 && !(v.t.kind !== 'bike' && this.ctx.people?.nudge?.(m, -hit.nx, -hit.nz, hit.d, v))) { v.x += hit.nx * hit.d; v.z += hit.nz * hit.d; v.vx -= into * hit.nx; v.vz -= into * hit.nz; } continue; }
      let o = m.ref; if (o && o.slot) { o = this.traffic.wake(o); this.mov[this.mov.indexOf(m)] = o.m; } if (m.kind === 'bus') o = this.ctx.transit?.body?.(m.ref, m) || o; else if (m.kind === 'tram' && this.v) { const into = -((this.v.vx - m.vx) * hit.nx + (this.v.vz - m.vz) * hit.nz); if (into > 2.5) this.ctx.transit?.dent(m.ref, hit.x, hit.z, into); } const mine = v.t.mass, his = o && o.t ? o.t.mass : 1e9, sh = his / (mine + his), lane = his < 1e8 && (o.bus || !o.mode) && (o.bus || (v.vx - m.vx) * hit.nx + (v.vz - m.vz) * hit.nz > -.5) && !(v.bus && !o.bus && his < mine);      // (a bus does not give way whole to a car: by mass)
           // a car held in its lane by its driver does not budge for a nudge
      const part = lane ? 1 : sh; v.x += hit.nx * hit.d * part; v.z += hit.nz * hit.d * part; if (his < 1e8 && !lane) { o.x -= hit.nx * hit.d * (1 - sh); o.z -= hit.nz * hit.d * (1 - sh); if (!o.bus && unstick(this.traffic, o, back)) { v.x += back.x; v.z += back.z; } o.m.x = o.x; o.m.z = o.z; this.ctx.movers.update(o.m); }
      const ax = hit.x - v.x, az = hit.z - v.z, solid = his < 1e8, bx = solid ? hit.x - o.x : 0, bz = solid ? hit.z - o.z : 0, ow = solid && o.mode === 1 ? o.w || 0 : 0;
      const X0 = v.vx + v.r * az - m.vx - ow * bz, Z0 = v.vz - v.r * ax - m.vz + ow * bx, vn = X0 * hit.nx + Z0 * hit.nz; if (vn >= 0) continue;
      const Ia = mine * (v.hl * v.hl + v.hw * v.hw) / 3, Ib = solid ? his * (o.hl * o.hl + o.hw * o.hw) / 3 : 1, k = (ux, uz) => { const a = az * ux - ax * uz, b = bz * ux - bx * uz; return 1 / mine + a * a / Ia + (solid ? 1 / his + b * b / Ib : 0); };
      const j = -1.22 * vn / k(hit.nx, hit.nz), tx = -hit.nz, tz = hit.nx, f = clamp(-(X0 * tx + Z0 * tz) / k(tx, tz), -.3 * j, .3 * j), jx = j * hit.nx + f * tx, jz = j * hit.nz + f * tz;
      const dirX = v.vx, dirZ = v.vz, high = touch(v, hit.x, hit.z, o?.t ? o : m), lost = -.39 * j * vn; struck(v, jx, jz, high, solid ? lost / 2 : lost); if (solid && !o.bus) struck(o, -jx, -jz, high, lost / 2);
      v.vx += jx / mine; v.vz += jz / mine; v.r += (az * jx - ax * jz) / Ia; this.hurt(v, -vn * sh, hit.x, hit.z);
      this.crash(v, -vn, hit.x, hit.z, hit.nx, hit.nz, "vehicle", null, null, { x: dirX, z: dirZ });
      if (solid) { const w = -(bz * jx - bx * jz) / Ib, X = m.vx - jx / his, Z = m.vz - jz / his; if (-vn > .5 || o.mode === 1 || v.bus && -vn > .1) { if (o.bus) o.knock(X, Z, (o.mode === 1 ? o.w : 0) + w, -vn); else this.traffic.knock(o, X, Z, (o.mode === 1 ? o.w : 0) + w); if (o.t.two && -vn > 4 && o.flags & ON.DRIVER && o.driver !== false) { o.driver = false; this.ctx.bus.emit('eject', { x: o.x, z: o.z, yaw: o.yaw, vx: X, vz: Z, ux: m.vx, uz: m.vz }); } } if (o.bus) { o.bus.damage = clamp((o.bus.damage || 0) + Math.max(0, -vn - 2.5) * .02, 0, .8); this.ctx.transit.dent(o.bus, hit.x, hit.z, -vn); } else damageVehicle(o, -vn * (1 - sh), hit.x, hit.z); if (!o.bus || o.bus.slid) { m.vx = X; m.vz = Z; } } }
  }
  wall(v, nx, nz, depth, px, pz, wall = null, post = null, tall = wall?.y1 ?? post?.h) {
    this.touching = true; const dirX = v.vx, dirZ = v.vz; v.x += nx * depth; v.z += nz * depth; const ax = px - v.x, az = pz - v.z, X = v.vx + v.r * az, Z = v.vz - v.r * ax, vn = X*nx + Z*nz; if (vn >= 0) return; const I = v.hl * v.hl * .55, arm = az*nx - ax*nz, j = -1.18 * vn / (1 + arm*arm / I);
    const tx = -nz, tz = nx, vt = X*tx + Z*tz, f = clamp(-vt * .12, -j * .35, j * .35), m = v.t.mass; struck(v, (j * nx + f * tx) * m, (j * nz + f * tz) * m, touch(v, px, pz, null, tall), -.41 * j * vn * m);
    v.vx += j * nx; v.vz += j * nz; v.r += j * arm / I; v.vx += f * tx; v.vz += f * tz; if (Math.abs(vt) > (this.scrape || 0)) { this.scrape = Math.abs(vt); this.sx = px; this.sz = pz; this.snx = nx; this.snz = nz; } this.hurt(v, -vn, px, pz, post ? STREET : 1);
    this.crash(v, -vn, px, pz, nx, nz, wall ? 'wall' : 'post', wall, post, { x: dirX, z: dirZ });
  }
  hurt(v, s, x, z, scale = 1) { damageVehicle(v, s, x, z, scale); if (s > 3.5) { this.shake = Math.min(.25, s * .016); if (!sprung(v)) { this.heaveV += Math.min(.8, s * .05); this.rollV += (Math.random() - .5) * Math.min(1.6, s * .12); } } this.bump = Math.max(this.bump, s);
    // hard enough on two wheels, and the rider goes over the handlebar
    if (v === this.v && v.t.two && s > (v.t.kind === 'bike' ? 6.2 : 8.5) * (this.stunts.shaky(v) ? .55 : 1) && !this.board.active && !this.thrown) this.thrown = { vx: v.vx * .3 - Math.sin(v.yaw) * s * .55, vz: v.vz * .3 - Math.cos(v.yaw) * s * .55, up: 1.6 + Math.min(2.2, s * .12) }; }
  crash(v, speed, x, z, nx, nz, kind, wall = null, post = null, incoming = null) {
    if (speed < 3.5) return;
    // Local bumper height (never the terrain height), real footprint and stable surface id travel with the event, so
    // breach and the store hit the exact record at the right local elevation with the car's contact patch.
    const t = v.t || {}, belt = Number.isFinite(t.belt) ? t.belt : Number.isFinite(t.h) ? t.h * .42 : 1;
    const up = clamp((t.two ? .9 : belt * .55) + (Number.isFinite(v.y) ? v.y : 0), .25, 2.4);
    const mass = Number.isFinite(t.mass) ? t.mass : Number.isFinite(v.mass) ? v.mass : 1200;
    // Separate collision episodes: consecutive physics steps pressed against the same collider share one contact token
    // (processed by the store peak rule); bouncing off and hitting again starts a new token and full energy.
    const key = wall || post || null, step = this.colStep || 0;
    let ep = this.episodes?.get(v);
    if (!ep || ep.key !== key || step - ep.step > 1) { ep = { step, key }; this.episodes?.set(v, ep); }
    else ep.step = step;
    const dirX = incoming ? incoming.x : (v.vx || 0), dirZ = incoming ? incoming.z : (v.vz || 0);
    const kinetic = kind === 'wall' || kind === 'vehicle';
    this.ctx.bus.emit('crash', { x, z, nx, nz, speed, kind, source: kind === 'wall' ? 'crash' : kind, kinetic, wall, post,
      vehicle: v, mass, contact: ep, surfaceId: wall?.surfaceId ?? wall?._surfaceId ?? null, up,
      hw: Number.isFinite(v.hw) ? v.hw : t.hw, hl: Number.isFinite(v.hl) ? v.hl : t.hl,
      dir: { x: dirX, y: 0, z: dirZ } });
  }
  passage(x, z) { for (const e of this.graph.near(x, z, 6)) if (e.flags & 1) for (let i = 2; i < e.p.length; i += 2) { const ax = e.p[i-2], az = e.p[i-1], dx = e.p[i]-ax, dz = e.p[i+1]-az, u = clamp(((x-ax)*dx + (z-az)*dz) / (dx*dx + dz*dz || 1), 0, 1); if ((x-ax-u*dx)**2 + (z-az-u*dz)**2 < 4) return true; } return false; }   // archways count as street

  // (`ground`: what is under the car, unless the eye already stands on the bodywork itself)
  roadCameraLift(v,x,z,ground=groundOf(this.ctx.geo,v)) { const g=this.ctx.geo, h=g.height || (()=>0); return h(v.x,v.z)-h(x,z)+g.vfloor(v,v.x,v.z)+ground; }
  camera(dt, v) {
    const c = this.ctx, cam = c.camera, sp = Math.abs(v.u), t = v.t, two = t.two; this.shake = (this.shake || 0) * Math.exp(-6 * dt); this.sh = (this.sh || 0) + dt; const q = this.sh, jx = (Math.sin(q * 71) + Math.sin(q * 43 + 1)) * .3 * this.shake, jy = (Math.sin(q * 59 + 2) + Math.sin(q * 37)) * .3 * this.shake;
    const hd = c.high?.drive, hk = hd ? hd.amount : 0, ht = this.hiT || 0, swayR = hk ? hd.sway * .007 * Math.sin(ht * .87 + .4) : 0;
    if (this.idle > 1.6 && sp > 2) { const k = Math.min(1, dt * 2.2); this.off -= this.off * k; this.tilt -= this.tilt * k; } this.pull += (this.acc - this.pull) * Math.min(1, dt * 3); this.view = (this.view ?? this.slopeF) + (this.slopeF - (this.view ?? this.slopeF)) * Math.min(1, dt * 4);
    const fov = (cam.aspect < .8 ? 75 : 62) + (this.first ? 6 : 0) + speedView(v.u, two, t.mass > 2000, !this.first) + (hk ? hk * .9 * Math.sin(ht * .61) : 0); if (Math.abs(cam.fov - fov) > .02) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3.5); cam.updateProjectionMatrix(); } this.bow = (this.bow || 0) + (speedBow(v.u, two, t.mass > 2000, !this.first) - (this.bow || 0)) * Math.min(1, dt * 3.5); c.lens = this.bow < .004 ? 0 : this.bow; const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw);
    if (this.first && v.rig) this.seated(dt, v, cam, jx, jy, swayR);
    else if (this.first) { const [ex, ey, ez] = v.view || t.view, lean = two ? v.roll : v.roll * 1.5, push = two ? 0 : clamp(v.u * v.r * -.007, -.07, .07), X = ex + push - Math.sin(lean) * ey, W = two ? v.wheelie || 0 : 0, hop = two ? v.hop || 0 : 0, EY = ey + hop * (hop > 0 ? .09 : .1), EZ = ez - Math.max(0, W) * .4, S = two ? 0 : v.pitch || 0, Z = (two ? EY * Math.sin(W) + EZ * Math.cos(W) : ey * Math.sin(S) + ez * Math.cos(S)) - clamp(this.pull * -.008, -.05, .06);      /* on a slope the eyes go with the car */ this.pos.set(v.x + cy * X + sy * Z, (two ? (EY * Math.cos(W) - EZ * Math.sin(W)) * Math.cos(lean) + (v.y || 0) : (ey * Math.cos(S) - ez * Math.sin(S)) * Math.cos(lean) + v.heave) + jy * .4, v.z - sy * X + cy * Z); cam.rotation.set((v.pitch - W) * .95 + W * .55 - v.nod * .8 + this.tilt - (two ? .26 : v.model && v.cab ? .17 : t.view[1] > 1.6 ? .14 : .06) + jy * .2, v.yaw + this.off + v.steer * (sp > 1 ? .13 : .05), v.rollS + (two ? v.roll * .6 : v.roll * .8) + jx * .3 + swayR, 'YXZ'); this.yaw = v.yaw; this.dist = t.cam * .7; if (!two && v.tip) { this.pos.x += v.tip.ox || 0; this.pos.y += v.tip.y || 0; this.pos.z += v.tip.oz || 0; this.over(v, cam, ex, ey, ez); } }
    else {
      // swing behind the car with a little delay, looking where it moves rather than where it points
      const go = sp > 3 && v.u > 0 ? Math.atan2(-v.vx, -v.vz) : v.yaw, aim = v.yaw + clamp(wrap(go - v.yaw), -.9, .9) * .5; this.yaw += wrap(aim - this.yaw) * (1 - Math.exp(-dt * (2.3 + sp * .2)));
      const want = (t.cam + sp * .06) * closer(v.u, two, t.mass > 2000) + clamp(this.pull * .07, -.45, .55), tight = clamp(1 - this.dist / want, 0, .6), y = this.yaw + this.off, p = clamp(-.2 - tight * .3 + this.tilt + this.view * .5, -1.2, .12), H = Math.max(1.15, t.h * .72), dx = Math.sin(y) * Math.cos(p), dz = Math.cos(y) * Math.cos(p), dy = -Math.sin(p);
      // walls push the camera in quickly, open space lets it out slowly; a wall that jumps in between is followed at once
      const free = this.clear(v.x, H, v.z, dx, dy, dz, want); this.dist += (free - this.dist) * (free < this.dist ? free < this.dist - 1.6 ? 1 : 1 - Math.exp(-dt * 16) : 1 - Math.exp(-dt * 2.6)); const d = this.dist; this.pos.set(v.x + dx * d, Math.max(.45, H + dy * d) + .25 + (v.heave || 0) * .25 + (two ? (v.sur || 0) + (v.air || 0) * .7 : 0), v.z + dz * d); const roof = this.ctx.lowRoof?.(v.x, v.z) || this.ctx.lowRoof?.(this.pos.x, this.pos.z); if (roof) this.pos.y = Math.min(this.pos.y, roof - .3); cam.rotation.set(p + .02 + jy * .5 + (roof ? .06 : 0), y + jx * .5, (two ? v.roll * .1 : 0) + swayR, 'YXZ'); }
    if (v.sprint) { const k = v.sprint * this.ped; this.pos.y += Math.sin(v.crank * 2) * .014 * k; cam.rotation.z += Math.sin(v.crank) * .009 * k; }
    this.pos.y += this.roadCameraLift(v,this.pos.x,this.pos.z, this.first && v.rig ? 0 : undefined);
    // from outside, never under the floor where the eye itself is (a church floor, a portico, steps behind the car)
    if (!this.first) { const g = c.geo, f = g.floor?.(this.pos.x, this.pos.z, g.vfloor(v, v.x, v.z) + groundOf(g, v)); if (this.pos.y < f + .35) this.pos.y = f + .35; }
    if (this.blend > 0) { this.from.x += (v.vx || 0) * dt; this.from.z += (v.vz || 0) * dt; this.blend = Math.max(0, this.blend - dt * 1.5); const k = this.blend * this.blend * (3 - 2 * this.blend); this.pos.lerp(this.from, k); if (this.fromQ) cam.quaternion.slerp(this.fromQ, k); } else this.fromQ = null; cam.position.copy(this.pos);
  }
  // At the wheel of a car the head belongs to the cabin: it goes exactly where the body is drawn (lib/model-cars.js), heeling,
  // diving and climbing with it, and only the neck gives a little under braking and in bends.
  seated(dt, v, cam, jx, jy, sway) {
    const [ex, ey, ez] = v.view || v.t.view, t = v.tip, g = v.noWheel && t.up > .6 ? v.noWheel : 0, front = !!(g & 3) - !!(g & 12), left = !!(g & 5) - !!(g & 10), k = Math.min(1, dt * 7), N = this.neck ||= { x: 0, z: 0 };
    N.x += (clamp(v.u * v.r * -.004, -.045, .045) - N.x) * k; N.z += (clamp(this.pull * -.005, -.035, .035) - N.z) * k;
    OVER.setFromEuler(LEAN.set((v.pitch || 0) + t.p - front * .055, v.yaw, (v.rollS || 0) + (v.roll || 0) + t.a + left * .075, 'YXZ')); HEAD.set(ex + N.x, ey - Math.abs(N.x) * .2, ez - N.z).applyQuaternion(OVER);
    this.pos.set(v.x + (t.ox || 0) + HEAD.x, (v.heave || 0) + (v.y || 0) + (t.y || 0) - (g ? .07 : 0) + HEAD.y + jy * .15, v.z + (t.oz || 0) + HEAD.z);
    const steer = Math.abs(v.u) > 1 ? .13 : .05; cam.quaternion.copy(OVER).multiply(GAZE.setFromEuler(LEAN.set(this.tilt - (v.model && v.cab ? .15 : v.t.view[1] > 1.6 ? .14 : .06) + jy * .2, this.off + v.steer * steer, N.x * .5 + jx * .3 + sway, 'YXZ')));
    this.yaw = v.yaw; this.dist = v.t.cam * .7;
  }
  // going over with the car: past a few degrees the eyes are fixed to the seat and turn with the cabin
  over(v, cam, ex, ey, ez) {
    const t = v.tip, k = clamp((.985 - t.up) / .07, 0, 1); if (k <= 0) return;
    OVER.setFromEuler(LEAN.set((v.pitch || 0) + t.p, v.yaw, (v.rollS || 0) + (v.roll || 0) + t.a, 'YXZ')); HEAD.set(ex, ey, ez - .05).applyQuaternion(OVER);
    HEAD.x += v.x + (t.ox || 0); HEAD.y += (v.heave || 0) + (t.y || 0); HEAD.z += v.z + (t.oz || 0); this.pos.lerp(HEAD, k);
    cam.quaternion.slerp(OVER.multiply(GAZE.setFromEuler(LEAN.set(this.tilt - .17, this.off, 0, 'YXZ'))), k);
  }
  clear(x, y, z, dx, dy, dz, d) {            // how far the camera can move back before it meets a house
    let best = d; const X = dx * d, Z = dz * d; const i0 = Math.floor(Math.min(x, x + X) / CELL), i1 = Math.floor(Math.max(x, x + X) / CELL), j0 = Math.floor(Math.min(z, z + Z) / CELL), j1 = Math.floor(Math.max(z, z + Z) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = (this.ctx.geo.under?.(this.v) || this.ctx.geo).walls.m.get(i*4096+j); if (l) for (const w of l) { if (w.off) continue; const ex = w.b[0]-w.a[0], ez = w.b[1]-w.a[1], q = X*ez - Z*ex; if (Math.abs(q) < 1e-6) continue; const t = ((w.a[0]-x)*ez - (w.a[1]-z)*ex) / q, u = ((w.a[0]-x)*Z - (w.a[1]-z)*X) / q; if (t > 0 && t < 1 && u > -.02 && u < 1.02 && y + dy*d*t < (w.building?.h ?? 5)) best = Math.min(best, t * d - .35); } } return Math.max(.9, best);
  }
}
