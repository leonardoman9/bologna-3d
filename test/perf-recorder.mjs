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
console.log('perf recorder: all checks passed');
