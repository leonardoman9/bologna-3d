// Church bells every third hour of the game (at 0, 3, 6 ...): real CC0 recordings are played at nearby mapped churches.
import * as THREE from 'three';
import { buffers, load } from '../lib/sound-bank.js';

const SOUNDS = ['church-bells-1', 'church-bells-2'], RANGE = 300, MAX_VOICES = 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Ignore clock adjustments and backwards jumps, including the wrap at midnight.
export function crossedHour(previous, current, dt, clock) {
  if (!Number.isFinite(previous) || !Number.isFinite(current) || !clock?.playing || clock.held) return false;
  const delta = (current - previous + 24) % 24;
  const allowance = Math.max(.002, Math.max(0, dt) * (clock.minutesPerSecond || 1) / 60 * 2 + .001);
  return delta > 0 && delta <= allowance && Math.floor(previous + delta) > Math.floor(previous);
}

export async function add(ctx) {
  let previous = ctx.time, pendingUntil = 0, loading = false;
  const voices = [], direction = new THREE.Vector3();
  function churchPositions() {
    const px = ctx.player.x, pz = ctx.player.z, positions = [];
    function add(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x - px, z - pz) > RANGE) return;
      if (positions.some(p => Math.hypot(p.x - x, p.z - z) < 70)) return;
      positions.push({ x, z, distance: Math.hypot(x - px, z - pz) });
    }
    for (const it of ctx.placeItems || []) if (it.p?.kind === 'church') add(it.x, it.z);
    for (const [key, tile] of ctx.tiles?.subs || []) {
      const [i, j] = key.split(',').map(Number);
      if (Math.max(i * 500 - px, 0, px - (i + 1) * 500) > RANGE || Math.max(j * 500 - pz, 0, pz - (j + 1) * 500) > RANGE) continue;
      for (const building of tile.b || []) {
        if (building.k !== 'church' || !building.p?.[0]?.length) continue;
        let x = 0, z = 0; const ring = building.p[0];
        for (const point of ring) { x += point[0]; z += point[1]; }
        add(x / ring.length, z / ring.length);
      }
    }
    positions.sort((a, b) => a.distance - b.distance);
    return positions.slice(0, MAX_VOICES);
  }
  function spatial(voice) {
    const c = ctx.camera.position, dx = voice.x - c.x, dz = voice.z - c.z;
    const d = Math.hypot(dx, dz, Math.max(0, c.y - 2));
    const pan = clamp((dx * -direction.z + dz * direction.x) / Math.max(5, Math.hypot(dx, dz)), -1, 1);
    const volume = d < RANGE ? .56 / (1 + (d / 190) ** 2) * Math.min(1, (RANGE - d) / 100) : 0;
    voice.gain.gain.setTargetAtTime(volume, voice.ac.currentTime, .12);
    voice.pan.pan.setTargetAtTime(pan, voice.ac.currentTime, .12);
  }
  function ring() {
    const audio = ctx.audio, ac = audio?.context;
    if (!ac || !audio.enabled || document.hidden) return;
    const sounds = SOUNDS.filter(name => buffers[name]);
    if (!sounds.length) return;
    const positions = churchPositions();
    positions.forEach((point, index) => {
      const source = ac.createBufferSource(), gain = ac.createGain(), pan = ac.createStereoPanner();
      source.buffer = buffers[sounds[index % sounds.length]];
      gain.gain.value = 0; source.connect(gain).connect(pan).connect(audio.bus?.('sfx') || audio.output);
      const voice = { ...point, source, gain, pan, ac }; voices.push(voice);
      source.onended = () => { const i = voices.indexOf(voice); if (i !== -1) voices.splice(i, 1); source.disconnect(); gain.disconnect(); pan.disconnect(); };
      source.start();
    });
  }
  return (dt, now) => {
    const audio = ctx.audio, ac = audio?.context;
    if (ac && !loading) { loading = true; for (const name of SOUNDS) load(ac, name); }
    const time = ctx.time;
    if (crossedHour(previous, time, dt, ctx.clock) && Math.floor(time) % 3 === 0 && ac && audio.enabled && !document.hidden) {
      pendingUntil = now + 5;
      for (let i = 0; i < SOUNDS.length; i++) if (!buffers[SOUNDS[i]]) load(ac, SOUNDS[i], true);   // in case the cache dropped them
    }
    previous = time;
    if (pendingUntil) {
      if (now > pendingUntil || !ac || !audio.enabled || document.hidden) pendingUntil = 0;
      else if (SOUNDS.some(name => buffers[name])) { pendingUntil = 0; ring(); }
    }
    if (voices.length) { ctx.camera.getWorldDirection(direction); for (const voice of voices) spatial(voice); }
  };
}
