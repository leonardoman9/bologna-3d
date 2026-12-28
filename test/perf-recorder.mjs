// Verify the recording format without starting the browser or a WebGL context.
import assert from 'node:assert/strict';
import { createPerfRecorder } from '../lib/perf-recorder.js';

const ctx = { quality: 2, density: 3, player: { x: 1, z: 2 } };
const recorder = createPerfRecorder(ctx);
let now = performance.now() + 100;
recorder.start();

function frame(ms, timings) {
  now += ms;
  recorder.beginFrame();
  Object.assign(recorder.prof, timings);
  recorder.endFrame(ms, { now });
}

frame(16, { original: 12, zero: 0 });
const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => ['layer' + i, 1 + i]));
frame(100, many);
frame(16, { _render: 3 });
let data = recorder.export();
assert.equal(data.meta.version, 2);
assert.equal(data.frames[0].dt, 100);
assert.equal(data.frames[0].layers.original, 12);
assert.equal(data.frames[0].layers.zero, 0);
assert.equal(data.frames[1].dt, 16);
assert.equal(data.frames[1].layers.layer79, 80);
assert(!('original' in data.frames[1].layers));
assert.equal(data.frames.at(-1).dt, null);
assert.equal(data.spikes[0].dt, 100);
assert.equal(data.spikes[0].top[0][0], 'original');
assert.equal(data.seconds.reduce((n, s) => n + s.frames, 0), 2);

recorder.stop();
recorder.start();
frame(1000, { restarted: 1 });
data = recorder.export();
assert.equal(data.frames[2].dt, null, 'must not span stopped recording');
assert.equal(data.frames[3].dt, null);

recorder.clear();
for (let i = 0; i < recorder.capacity + 5; i++) frame(16, { _render: 1 });
data = recorder.export();
assert.equal(data.meta.droppedFrames, 5);
assert.equal(data.frames.length, recorder.capacity);
assert.equal(data.meta.totalFrames, recorder.capacity + 5);
assert(data.meta.firstFrameMs > 0);
assert.equal(data.seconds.reduce((n, s) => n + s.frames, 0), data.meta.totalFrames - 1);
assert.equal(data.seconds.reduce((n, s) => n + s.layers._render, 0), data.meta.totalFrames - 1);
// hidden vs interrupted: the last visible frame before a hidden tab keeps its visibility and stays active; the
// interrupted interval (which spans the hidden gap) never becomes a spike or a baseline sample.
const doc = { hidden: false, listener: null, addEventListener(type, cb) { if (type === 'visibilitychange') this.listener = cb; }, querySelector() { return null; } };
globalThis.document = doc;
const toggleHidden = hidden => { doc.hidden = hidden; doc.listener?.(); };
const hiddenRec = createPerfRecorder(ctx);
let hnow = performance.now() + 1000;
hiddenRec.start();
function hframe(ms, timings) {
  hnow += ms;
  hiddenRec.beginFrame();
  Object.assign(hiddenRec.prof, timings || { _render: 1 });
  hiddenRec.endFrame(ms, { now: hnow });
}
hframe(16); hframe(16); hframe(16);
toggleHidden(true);
toggleHidden(false);
hframe(5000);                 // first frame after returning: the 5 s gap belongs to the interrupted interval
hframe(16);
let hdata = hiddenRec.export();
assert.equal(hdata.frames[2].hidden, 0, 'last visible frame is not marked hidden');
assert.equal(hdata.frames[2].dt, 16, 'interrupted hidden gap is not attributed to the visible frame');
assert.equal(hdata.spikes.length, 0, 'interrupted interval does not create a false spike');
assert.equal(hdata.seconds.reduce((n, s) => n + s.framesActive, 0), 4, 'last visible frame enters framesActive');
const active = hdata.frames.filter(f => !f.paused && !f.hidden && f.dt > 0);
assert.equal(active.length, 4);
assert.equal(1000 / (active.reduce((n, f) => n + f.dt, 0) / active.length), 62.5, 'active fps includes the last visible frame');

toggleHidden(true);
hframe(8000);                 // hidden frame: excluded from active stats, its arrival interrupts the visible frame's gap
hframe(16);
toggleHidden(false);
hframe(16);
hframe(16);
hdata = hiddenRec.export();
assert.equal(hdata.frames[4].hidden, 0, 'visible frame before hiding stays visible');
assert.equal(hdata.frames[4].dt, 16, 'hidden gap skipped for the visible frame');
assert.equal(hdata.frames[5].hidden, 1, 'frame drawn while hidden stays hidden');
assert.equal(hdata.frames[6].hidden, 1, 'frame drawn while hidden stays hidden');
assert.equal(hdata.spikes.length, 0, 'no spike from hidden gaps');
assert.equal(hdata.seconds.reduce((n, s) => n + s.framesActive, 0), 6, 'hidden frames stay out of framesActive');

console.log('perf recorder: all checks passed');
