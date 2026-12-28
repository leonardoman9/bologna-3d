// Offline tests for the minimap exact-frame gate (pure module) and for the real layers/minimap.js update loop with a
// minimal canvas/DOM stub. No browser, no WebGL, no server.
import assert from "node:assert/strict";
import { createMinimapGate } from "../lib/minimap-key.js";

// ---- pure gate: identical state skips, every number/reference/count change redraws, arrays grow without per-frame state
{
  const g = createMinimapGate(2);
  assert.equal(g.valid, false);
  g.begin(); g.num(1); g.num(2); g.ref("a"); g.ref("b");
  assert.equal(g.changed(), true); assert.equal(g.valid, true);
  g.begin(); g.num(1); g.num(2); g.ref("a"); g.ref("b");
  assert.equal(g.changed(), false);
  g.begin(); g.num(1); g.num(2.0001); g.ref("a"); g.ref("b");
  assert.equal(g.changed(), true);
  g.begin(); g.num(1); g.num(2.0001); g.ref("a"); g.ref("c");
  assert.equal(g.changed(), true);
  g.begin(); g.num(1); g.num(2.0001); g.ref("a");
  assert.equal(g.changed(), true);
  g.begin(); g.num(1); g.num(2.0001); g.ref("a"); g.ref("c"); g.num(3); g.num(4); g.num(5); g.ref("d");
  assert.equal(g.changed(), true);
  g.begin(); g.num(1); g.num(2.0001); g.ref("a"); g.ref("c"); g.num(3); g.num(4); g.num(5); g.ref("d");
  assert.equal(g.changed(), false);
  g.begin(); g.num(3); g.num(4); g.num(5);
  assert.equal(g.changed(), true);
  const o = { x: 1 };
  g.begin(); g.ref(o); assert.equal(g.changed(), true);
  g.begin(); g.ref(o); assert.equal(g.changed(), false);
  g.begin(); g.ref({ x: 1 }); assert.equal(g.changed(), true);
  g.begin(); g.num(-0); assert.equal(g.changed(), true);
  g.begin(); g.num(0); assert.equal(g.changed(), true);
}

// ---- minimal DOM / canvas / Path2D environment to run the production minimap layer
let now = 1000;
Object.defineProperty(globalThis, "performance", { value: { now: () => now }, configurable: true });
const listeners = {};
globalThis.addEventListener = (t, f) => (listeners[t] ||= []).push(f);
globalThis.dispatchEvent = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.innerWidth = 1200; globalThis.innerHeight = 800; globalThis.devicePixelRatio = 1;
globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} arc() {} };
let mainOps = 0; const canvasByEl = new WeakMap();
function makeCtx(canvas, isMain) {
  const special = {
    measureText: s => ({ width: String(s).length * 7 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  };
  return new Proxy({}, {
    get(_, k) {
      if (k === "canvas") return canvas;
      if (special[k]) return special[k];
      return () => { if (isMain) mainOps++; };
    },
    set() { return true; },
  });
}
let boxEl = null;
function makeEl(tag) {
  const el = { tag, children: [], style: {}, hidden: false, textContent: "", width: 0, height: 0, classList: { toggle() {}, add() {}, remove() {} }, setAttribute() {}, append(...a) { this.children.push(...a); }, getBoundingClientRect: () => ({ width: el.w || 188, height: el.h || 188 }), w: 188, h: 188, getContext() { if (!this._ctx) this._ctx = makeCtx(this, this === globalThis.__mainCanvas); return this._ctx; } };
  return el;
}
globalThis.document = {
  createElement(tag) { const el = makeEl(tag); if (tag === "canvas") canvasByEl.set(el, true); return el; },
  head: { append() {} }, body: { append(el) { this.children ||= []; this.children.push(el); if (el.id === "minimap") { boxEl = el; globalThis.__mainCanvas = el.children[0]; } } },
  documentElement: { style: { setProperty() {} } },
};

const { add } = await import("../layers/minimap.js");
const places = [];
const tile = { b: [{ p: [[[-20, -20], [20, -20], [20, 20], [-20, 20]]] }], a: [], s: [{ k: "residential", n: "Via Test", w: 8, p: [[-80, 0], [80, 0]] }] };
const camera = { matrixWorld: { elements: new Array(16).fill(0) }, updateMatrixWorld() {} };
camera.matrixWorld.elements[10] = 1; // yaw 0 -> c=1, s=0
const ctx = {
  mode: "walk", player: { x: 0, z: 0 }, driver: null, camera,
  tiles: { subs: new Map([["0,0", tile]]) },
  poi: { cats: [{ id: "visitabili", always: true, list: () => places }, { id: "negozi", icon: "sign:N", color: "#a8432a", list: [{ x: 10, z: 10 }] }], active: new Set(["negozi"]) },
  nav: { route: null, goalRoute: null, waypoint: null, transit: null },
  missions: { markers: [] }, transit: { list: [] },
  geo: { height: () => 0, inBuilding: () => null },
  tobacco: { shops: [] }, visitable: [],
};
const update = await add(ctx);
function frame(dt = .05) { mainOps = 0; update(dt); return mainOps; }
function settle(label) {
  let zero = 0;
  for (let i = 0; i < 160; i++) { const n = frame(); if (n === 0) { zero++; if (zero >= 2) return; } else zero = 0; }
  assert.fail("minimap never settled: " + label);
}
settle("initial");
assert.equal(frame(), 0, "identical frame must skip the canvas");
// movement
ctx.player.x = 1; assert.ok(frame() > 0, "movement redraws"); assert.equal(frame(), 0, "new position settles");
ctx.player.z = 2; assert.ok(frame() > 0, "z movement redraws"); assert.equal(frame(), 0);
// heading (camera yaw)
camera.matrixWorld.elements[8] = Math.sin(.02); camera.matrixWorld.elements[10] = Math.cos(.02);
assert.ok(frame() > 0, "heading redraws"); settle("heading");
// zoom / driver (range eases towards RIDE)
ctx.driver = {}; assert.ok(frame() > 0, "driver zoom redraws"); settle("driver zoom");
ctx.driver = null; assert.ok(frame() > 0, "leaving vehicle redraws"); settle("driver back");
// resize / DPR / base invalidation
boxEl.w = 200; for (const f of listeners.resize || []) f(); assert.ok(frame() > 0, "resize redraws base and picture"); settle("resize");
// route / goalRoute / waypoint
ctx.nav.route = { points: [[0, 0], [10, 0]], legs: [{ points: [[0, 0], [10, 0]], mode: "walk" }] };
assert.ok(frame() > 0, "route redraws"); assert.equal(frame(), 0);
ctx.nav.goalRoute = { points: [[0, 0], [0, 10]] }; assert.ok(frame() > 0, "goal route redraws"); assert.equal(frame(), 0);
ctx.nav.waypoint = { x: 20, z: 5 }; assert.ok(frame() > 0, "waypoint redraws"); assert.equal(frame(), 0);
ctx.nav.waypoint.x = 21; assert.ok(frame() > 0, "moved waypoint redraws"); assert.equal(frame(), 0);
// missions markers (add, move, remove)
ctx.missions.markers.push({ x: 5, z: 5, kind: "goal", label: "A" });
assert.ok(frame() > 0, "marker added redraws"); assert.equal(frame(), 0);
ctx.missions.markers[0].x = 6; assert.ok(frame() > 0, "marker moved redraws"); assert.equal(frame(), 0);
ctx.missions.markers[0].kind = "offer"; assert.ok(frame() > 0, "marker kind redraws"); assert.equal(frame(), 0);
ctx.missions.markers.length = 0; assert.ok(frame() > 0, "marker removed redraws"); assert.equal(frame(), 0);
// POI active toggle and cached POI list refresh (advance the 1 s cache clock)
ctx.poi.active.clear(); assert.ok(frame() > 0, "POI category off redraws"); assert.equal(frame(), 0);
ctx.poi.active.add("negozi"); assert.ok(frame() > 0, "POI category on redraws"); assert.equal(frame(), 0);
now += 1100; ctx.poi.cats[1].list = [{ x: 12, z: 12 }];
assert.ok(frame() > 0, "POI cache refresh redraws"); // cache resets every second: redraw once, then settles
settle("poi refresh");
// enterable list change (visitable cache reference)
places.push({ name: "Test", x: 3, z: 3, poly: [[0, 0], [4, 0], [4, 4], [0, 4]], h: 5 });
now += 1100; assert.ok(frame() > 0, "enterable list redraws"); settle("enterable");
// transit moving in range, then leaving range
const bus = { sec: [{ x: 5, z: 5 }], r: { type: { tram: false }, line: { ref: "X" } } };
ctx.transit.list = [bus]; assert.ok(frame() > 0, "transit appears redraws"); assert.equal(frame(), 0);
bus.sec[0].x = 5.25; assert.ok(frame() > 0, "moving transit redraws"); assert.equal(frame(), 0);
bus.sec[0].x = 1000; assert.ok(frame() > 0, "transit leaving redraws"); assert.equal(frame(), 0);
// map mode: fly hides the canvas (no drawing), returning to walk redraws
ctx.mode = "fly"; assert.equal(frame(), 0, "fly draws nothing");
ctx.mode = "walk"; assert.ok(frame() > 0, "returning to walk redraws"); settle("walk back");
console.log("ok: minimap gate exact-state skip and every invalidation (movement, heading, zoom, resize, route/waypoint, markers, POI, enterable, transit, mode)");
