// node test/run.mjs — loads the game headless from a server of its own and checks the main things. Exit code 1 if any fails.
// URL=http://127.0.0.1:8017/ node test/run.mjs checks a server already running instead.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const IGNORE = [/tobacconists placed/];      // said on purpose at every load
let server = null, url = process.env.URL;
if (!url) {      // a free port: a server left running elsewhere would serve another copy
  const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
  url = `http://127.0.0.1:${port}/`; await new Promise(r => setTimeout(r, 800));
}
let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const g = await open(url + 'play/?modo=prova', { size: '900,600' });
try {
  await g.until('window.bologna && bologna.farReady && bologna.bootDone', +process.env.BOOT_MS || 90000);
  check('il gioco si carica', true);
  await g.evaluate(`(()=>{ const b = bologna; b.setTime(11); b.placePlayer(325, -494, -2.11); window.sleep = ms => new Promise(r => setTimeout(r, ms)); return 1; })()`);
  await new Promise(r => setTimeout(r, 8000));
  const run = async (name, code) => { try { const r = await g.evaluate(`(async()=>{ const b = bologna; ${code} })()`); check(name, r.ok, r.note); } catch (e) { check(name, false, e.message.split('\n')[0]); } };
  await run('i layer principali ci sono', `const want = ['people','traffic','transit','props','carry','weapons','audio','indoorProps','lights','terrain'];
    const miss = want.filter(k => !b[k]); return { ok: !miss.length, note: miss.join(', ') };`);
  await run('passanti e traffico', `return { ok: b.people.list.length > 20 && b.traffic.cars.length > 5, note: b.people.list.length + ' persone, ' + b.traffic.cars.length + ' veicoli' };`);
  await run('si cammina', `b.placePlayer(20, 20, 0); await sleep(1500); const x = b.player.x, z = b.player.z; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' })); await sleep(900); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }));
    const d = Math.hypot(b.player.x - x, b.player.z - z); return { ok: d > .5, note: d.toFixed(1) + ' m' };`);
  // (on four of them: one that flies into a wall or its neighbour stops there, and that is right)
  await run('il calcio fa volare un paletto', `const list = b.indoorProps.props.filter(p => p.mass === 35).sort((a, c) => Math.hypot(a.at.x - 325, a.at.z + 494) - Math.hypot(c.at.x - 325, c.at.z + 494)).slice(0, 4), far = []; let hit = 0;
    for (const p of list) { b.placePlayer(p.at.x, p.at.z + 1.1, 0); await sleep(1500); const x = p.at.x, z = p.at.z; hit += b.carry.boot(0, 2.6) > 0; await sleep(1500); far.push(Math.hypot(p.at.x - x, p.at.z - z)); if (far.at(-1) > 1) break; }
    return { ok: hit === far.length && Math.max(...far) > 1, note: far.map(d => d.toFixed(1) + ' m').join(', ') };`);
  await run('chi è a terra vola con un calcio', `const h = b.people.spawn({ x: b.player.x, z: b.player.z - 3, yaw: 0, age: 1 }); if (!h) return { ok: false, note: 'nessun posto libero' };
    await sleep(300); b.people.knock(h.person, .1, -.1); await sleep(2500); const p = h.person, x = p.x, z = p.z; b.placePlayer(x, z + 1, 0); const n = b.people.boot(x, z + 1, 0, -1, 8, 4, 2); await sleep(1500); const d = Math.hypot(p.x - x, p.z - z); return { ok: n > 0 && d > 1, note: d.toFixed(1) + ' m' };`);
  await run('bus e tram si ammaccano', `const v = b.transit.list[0]; if (!v) return { ok: false, note: 'nessun mezzo' }; const s = v.sec[0]; return { ok: b.transit.dent(v, s.x + 1.3, s.z, 9, 1.2) };`);
  await run('la mappa si apre e si chiude', `const key = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', key: 'm', bubbles: true })); key(); await sleep(600); const fly = b.mode; key(); await sleep(600); return { ok: fly === 'fly' && b.mode === 'walk', note: fly + ' -> ' + b.mode };`);
  await run('la ruota delle armi si apre e sceglie', `b.placePlayer(20, 20, 0); await sleep(500); const key = t => document.body.dispatchEvent(new KeyboardEvent(t, { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true }));
    key('keydown'); await sleep(500); const open = b.weapons.wheel.open && b.frozen; dispatchEvent(new PointerEvent('pointermove', { movementY: -120 })); key('keyup'); await sleep(200);
    const got = b.weapons.current; b.weapons.select('hands'); return { ok: open && got === 'bazooka' && !b.frozen, note: got };`);
  await run('Magnum: sei colpi, ricarica e interruzione', `b.placePlayer(20, 20, 0); b.weapons.select('magnum'); await sleep(900); const w = b.weapons.get('magnum'); if (!w.ready) return { ok:false, note:'modello non caricato' };
    const until = async f => { for (let k = 0; k < 300 && !f(); k++) await sleep(100); };
    for (let i=0; i<6; i++) { let shot = false; await until(() => shot = b.weapons.fire()); if (!shot) return { ok:false, note:'sparo ' + i }; }
    const empty = w.rounds === 0 && !b.weapons.fire(); const started = b.weapons.reload(); await sleep(300); b.weapons.select('hands'); b.weapons.select('magnum'); await sleep(3700); const cancelled = w.rounds === 0 && !w.reloading;
    const restart = b.weapons.reload(); await until(() => !w.reloading); const full = w.rounds === 6 && w.spare === 188; let again = false; await until(() => again = b.weapons.fire()); const fired = again && w.rounds === 5; b.weapons.select('hands'); return { ok:empty && started && cancelled && restart && full && fired, note: [empty,started,cancelled,restart,full,fired].join('/') };`);
  await run('Molotov: si lancia, si rompe e brucia', `b.placePlayer(20, 20, 0); b.look(0, -.2); b.weapons.select('molotov'); const w = b.weapons.get('molotov'); for (let i = 0; i < 100 && !w.ready; i++) await sleep(100); if (!w.ready) return { ok:false, note:'modello non caricato' };
    await sleep(500); const m0 = b.fire.stats.molotovs || 0, a0 = w.ammoLabel; const fired = b.weapons.fire();
    for (let i = 0; i < 250 && (b.fire.stats.molotovs || 0) <= m0; i++) await sleep(50); await sleep(400);
    const burned = (b.fire.stats.molotovs || 0) > m0 && b.fire.fires.length > 0 && w.ammoLabel !== a0, n = b.fire.fires.length;
    b.fire.fires.splice(0);      // the fires of this check must not warm the checks that follow
    b.weapons.select('hands'); b.look(0, 0); return { ok: fired && burned, note: [fired, a0 + ' -> ' + w.ammoLabel, n].join('/') };`);
  await run('furgone in retromarcia: il cicalino suona', `const before = b.reverseBeep.stats.beeps; b.audio.start?.(); for (let i = 0; i < 40; i++) b.reverseBeep.update(.1, { u: -2, t: { n: 'van' } });
    b.reverseBeep.update(.1, { u: -2, t: { n: 'hatch' } }); const n = b.reverseBeep.stats.beeps - before; return { ok: n >= 3 && n <= 6, note: n + ' bip in 4 s' };`);
  await run('il fruscio della radio è leggibile', `b.audio.start?.(); const a = await b.audio.context.decodeAudioData(await (await fetch('sounds/radio-static.mp3')).arrayBuffer()); return { ok: a.duration > 20, note: a.duration.toFixed(0) + ' s' };`);
  await run('radio: due dalle auto vicine; telefono, autoradio, musica e menu non si pestano', `const { STATIONS } = await import('./lib/radio-stations.js');      // (the streams are stood in for by a file of the game: no network)
    const kept = STATIONS.map(s => [s.stream, s.now]); for (const s of STATIONS) { s.stream = 'sounds/radio-static.mp3'; s.now = null; }
    const P = b.phoneMusic, C = b.carRadio, T = b.traffic, wait = () => new Promise(r => setTimeout(r, 400)), got = {};
    b.placePlayer(20, 20, 0); await wait(); b.audio.start(); await wait(); b.frozen = true;
    const cars = T.cars.filter(c => c.t.kind === 'car' && !c.burnt).slice(0, 4), fake = [], atEye = b.camera.position;
    while (cars.length < 4) { const c = { t: { kind: 'car', two: false }, x: atEye.x + 20 + cars.length * 4, z: atEye.z, vx: 0, vz: 0, radio: null, hid: false, burnt: false }; T.cars.push(c); fake.push(c); cars.push(c); }
    const was = T.cars.filter(c => !fake.includes(c)).map(c => [c, c.radio, c.x, c.z]), dropped = T.dropped.map(c => [c, c.radio]);
    const step = () => { C.update(.1); C.update(.1); };
    try {
      for (const [c] of was) c.radio = null; for (const [c] of dropped) c.radio = null;
      const eye = b.camera.position; cars.slice(0, 3).forEach((c, i) => { c.x = eye.x + 5 + i * 3; c.z = eye.z; c.radio = i; c.hid = false; });
      await wait(); step(); const on = () => C.voices.filter(v => v.playing >= 0 && v.mix.gain > 0).map(v => v.playing).sort().join();
      got.due = on() === '0,1';
      P.playRadio(3); await wait(); step(); got.telefonoNonZittisce = !P.audio.paused && on() === '0,1';
      const mine = cars[3]; mine.radio = 4; T.driving.v = mine; step(); got.salendoSiSpegne = P.audio.paused && !P.radio && C.own === 4;
      step(); got.soloAutoradio = C.voices[1].playing === -1;
      P.playRadio(3); await wait(); step(); got.telefonoDopo = C.own === null && !P.audio.paused;
      P.stop(); T.driving.v = null; step();
      await P.add([new File([await (await fetch('sounds/radio-static.mp3')).blob()], 'prova.mp3', { type: 'audio/mpeg' })]); await P.play(P.tracks.findIndex(t => t.name === 'prova'));
      mine.radio = 4; T.driving.v = mine; step(); got.musicaInPausa = P.audio.paused && P.index >= 0; T.driving.v = null; step();
      P.toggle(); await wait(); b.audioMix.pause(true); const held = P.audio.paused; b.audioMix.pause(false); await wait(); got.menu = held && !P.audio.paused;
      await P.remove(P.tracks.find(t => t.name === 'prova').id);
    } finally {
      T.driving.v = null; P.stop(); for (const [c, radio, x, z] of was) { c.radio = radio; c.x = x; c.z = z; } for (const [c, radio] of dropped) c.radio = radio; for (const c of fake) { const k = T.cars.indexOf(c); if (k >= 0) T.cars.splice(k, 1); }
      STATIONS.forEach((s, i) => { [s.stream, s.now] = kept[i]; }); b.frozen = false;
    }
    const no = Object.keys(got).filter(k => !got[k]); return { ok: !no.length && Object.keys(got).length === 7, note: no.join(' ') };`);
  await run('le radio escono tutte allo stesso volume, anche con file di livello molto diverso', `const { STATIONS, LIFT } = await import('./lib/radio-stations.js'), { radioLevels, meter, TARGET } = await import('./lib/radio-level.js');
    // (three tones made here, 18 dB apart, stand in for the streams)
    const tone = db => { const sr = 22050, n = sr * 12, a = 10 ** (db / 20) * 32767, v = new DataView(new ArrayBuffer(44 + n * 2)); const text = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
      text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, a * Math.sin(2 * Math.PI * 440 * i / sr), true); return URL.createObjectURL(new Blob([v], { type: 'audio/wav' })); };
    const P = b.phoneMusic, at = [-6, -16, -24], before = [], after = [], kept = STATIONS.map(s => ({ ...s })), volume = P.volume, wait = ms => new Promise(r => setTimeout(r, ms));
    b.audio.start(); radioLevels.reset(); let probe = null, out = null;
    try {
      for (const [i, s] of at.entries()) { Object.assign(STATIONS[i], { stream: tone(s), now: null }); delete STATIONS[i].lufs; }
      for (const i of [0, 1, 2]) { await P.playRadio(i); await wait(7000); if (!probe) { probe = meter(b.audio.context, P.even); }
        await wait(600); const lufs = -.691 + 10 * Math.log10(probe.read()); after.push(lufs); before.push(lufs - 20 * Math.log10(P.even.gain.value)); }
      Object.assign(STATIONS[3], { stream: tone(-12), now: null }); P.setVolume(.5); await P.playRadio(3); await wait(400);
      out = P.audio.volume / (.5 * .58 * b.audioMix.now().phone);
    } finally { P.stop(); P.setVolume(volume); STATIONS.forEach((s, i) => Object.assign(s, kept[i])); radioLevels.reset(); }
    const even = after.every(l => Math.abs(l - TARGET) < 1.2), raw = Math.abs(out - LIFT * 10 ** ((TARGET - kept[3].lufs) / 20)) < .07;
    return { ok: even && raw, note: 'prima ' + before.map(l => l.toFixed(1)).join(' ') + ', dopo ' + after.map(l => l.toFixed(1)).join(' ') + ' LUFS, fuori mixer x' + out.toFixed(2) };`);
  await run('la radio lasciata accesa in un’auto resta accesa anche accendendo quella di un’altra', `const { STATIONS } = await import('./lib/radio-stations.js'), kept = STATIONS.map(s => [s.stream, s.now]); for (const s of STATIONS) { s.stream = 'sounds/radio-static.mp3'; s.now = null; }
    const C = b.carRadio, T = b.traffic, wait = () => new Promise(r => setTimeout(r, 400)), got = {};
    b.placePlayer(20, 20, 0); await wait(); b.audio.start(); await wait(); b.frozen = true;
    const cars = T.cars.filter(c => c.t.kind === 'car' && !c.burnt).slice(0, 2), was = T.cars.map(c => [c, c.radio, c.x, c.z, c.lastRadio]), dropped = T.dropped.map(c => [c, c.radio]);
    const step = () => { C.update(.1); C.update(.1); }, key = type => dispatchEvent(new KeyboardEvent(type, { code: 'KeyN', key: 'n' })), n = () => { key('keydown'); key('keyup'); };
    try {
      for (const [c] of was) c.radio = null; for (const [c] of dropped) c.radio = null;
      const [A, B] = cars, eye = b.camera.position, on = c => C.voices.some(v => v.car === c && v.playing === c.radio && v.mix.gain > 0);
      A.lastRadio = B.lastRadio = 0;
      A.x = eye.x + 5; A.z = eye.z; B.x = eye.x - 5; B.z = eye.z; A.hid = B.hid = false;
      T.driving.v = A; step(); n(); step(); got.accesaNellaPrima = A.radio === 0;
      T.driving.v = null; step(); got.sceso = on(A);
      T.driving.v = B; step(); n(); step(); got.accesaNellaSeconda = B.radio === 0; got.laPrimaContinua = A.radio === 0 && on(A) && on(B);
      n(); step(); got.cambioStazione = B.radio === 1 && A.radio === 0 && on(A);
      T.driving.v = null; step(); got.tutteEDue = on(A) && on(B);
      T.driving.v = A; step(); got.stessaStazione = C.own === 0 && B.radio === 1 && on(B);
      T.driving.v = null; step();
    } finally {
      for (const c of cars) c.radio = null; T.driving.v = null; step(); for (const [c, radio, x, z, lastRadio] of was) { c.radio = radio; c.x = x; c.z = z; c.lastRadio = lastRadio; } for (const [c, radio] of dropped) c.radio = radio;
      STATIONS.forEach((s, i) => { [s.stream, s.now] = kept[i]; }); b.frozen = false;
    }
    const no = Object.keys(got).filter(k => !got[k]); return { ok: !no.length && Object.keys(got).length === 7, note: no.join(' ') };`);
  await run('il primo tocco di N riaccende la stazione scelta, dopo l’ultima si riparte dalla prima', `const { STATIONS } = await import('./lib/radio-stations.js'), kept = STATIONS.map(s => [s.stream, s.now]); for (const s of STATIONS) { s.stream = 'sounds/radio-static.mp3'; s.now = null; }
    const P = b.phoneMusic, key = type => dispatchEvent(new KeyboardEvent(type, { code: 'KeyN', key: 'n' })), n = () => { key('keydown'); key('keyup'); }, got = [];
    const at = () => P.radio ? P.station : null;
    try { b.placePlayer(20, 20, 0); b.audio.start(); await new Promise(r => setTimeout(r, 400)); P.stop();
      P.playRadio(2); P.stop(); n(); got.push(at()); n(); got.push(at());
      for (let i = 4; i < STATIONS.length; i++) n(); n(); got.push(at()); n(); got.push(at());
    } finally { P.stop(); STATIONS.forEach((s, i) => { [s.stream, s.now] = kept[i]; }); }
    return { ok: got.join() === '2,3,,0', note: got.join() };`);
  await run('qualità Elevata: riflessi accesi e spenti', `b.setTime(11); b.setFine(true); await sleep(2500); const on = !!b.facade.envMap; b.setTime(22); await sleep(2500); b.setFine(false); await sleep(1000); return { ok: on && !b.facade.envMap && !b.fine };`);
  await run('ogni scala della stazione: saltandoci dentro si scende', `for (let i = 0; i < 100 && !b.binari; i++) await sleep(500);
    const P = await import('./lib/binari-plan.js'), S = b.binari.stairs.filter(S => !S.indoor && (S.surf || S.street)), no = [];
    for (const [i, s] of S.entries()) { const al = s.a0 + (s.a1 - s.a0) * .25, mid = (s.b0 + s.b1) / 2, u = s.axis === 'u' ? al : mid, d = s.axis === 'u' ? mid : al;
      b.binari.leave(); b.placePlayer(20, 20, 0); await sleep(500); if (b.binari.state.inside) return { ok: false, note: 'non si torna in strada' };
      b.placePlayer(...P.at(u, d), 0); await sleep(700); const q = b.binari.state; if (!q.inside || Math.hypot(q.u - u, q.d - d) > 2 || Math.abs(q.y - P.stairY(s, al)) > .6) no.push(i); }
    b.binari.leave(); b.placePlayer(20, 20, 0); return { ok: S.length > 0 && !no.length, note: no.length ? 'restano su: ' + no.join(' ') + ' di ' + S.length : S.length + ' scale' };`);
  await run('da sotto, ai piedi di ogni uscita: sopra si vede quello che c\'è, non un buco bianco', `b.binari.leave(); const P = await import('./lib/binari-plan.js'), S = P.STAIRS.filter(S => S.surf || S.street), no = [];
    for (const s of S) { const up = Math.sign(s.a1 - s.a0), a = s.a0 - up * 1.5, m = (s.b0 + s.b1) / 2, u = s.axis === 'u' ? a : m, d = s.axis === 'u' ? m : a;
      if (!b.binari.state.inside) b.binari.enter(u, d, s.y0); b.binari.resume(u, d, s.y0); await sleep(150); if (!(b.camera.layers.mask & 1)) no.push(P.STAIRS.indexOf(s)); }
    b.binari.leave(); return { ok: !no.length, note: no.length ? 'cieche: ' + no.join(' ') : S.length + ' uscite' };`);
  await run('su ogni scala, con una persona in spalla si cammina e la si lancia o posa', `const P = await import('./lib/binari-plan.js'), B = b.binari, no = [];
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    const until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await sleep(100); return f(); };
    for (const [i, s] of P.STAIRS.entries()) {
      const up = Math.sign(s.a1 - s.a0), m = s.esc && s.b1 - s.b0 < 3 ? s.b0 + .65 : (s.b0 + s.b1) / 2, a = (s.a0 + s.a1) / 2, u = s.axis === 'u' ? a : m, d = s.axis === 'u' ? m : a, y = P.stairY(s, a);
      b.carry.release(); b.setTime(11); if (!B.state.inside) B.enter(u, d, y); B.resume(u, d, y);
      const [x0, z0] = P.at(0, 0), [x1, z1] = s.axis === 'u' ? P.at(-up, 0) : P.at(0, -up), yaw = Math.atan2(x0 - x1, z0 - z1); b.look(yaw, -.5); await sleep(300);
      const x = b.player.x - Math.sin(yaw) * .9, z = b.player.z - Math.cos(yaw) * .9, [U, D] = P.local(x, z), h = P.floorAt(U, D, y) ?? y;
      const c = B.crowd.people.find(p => !p.out && p.age === 1 && p.case < 0 && Math.hypot(p.u - u, p.d - d) > 25); c.u = U; c.d = D; c.y = h; c.wait = 30; await sleep(150);
      b.people.wake(x, z, .4, h + B.base - b.geo.height(x, z));
      const q = b.people.list.find(p => p.own && p.on && p.age !== 0 && Math.hypot(p.x - x, p.z - z) < .7); if (!q) { no.push(i + ' nessuno'); continue; }
      b.people.knock(q, -Math.sin(yaw), -Math.cos(yaw)); await sleep(200); q.lie = 60; await sleep(900);
      const aim = () => { const r = q.rag?.x, e = b.camera.position, bx = r ? (r[0] + r[6]) / 2 : q.x, bz = r ? (r[2] + r[8]) / 2 : q.z; b.look(Math.atan2(e.x - bx, e.z - bz), Math.atan2((r ? r[1] : .2) + (q.fl || 0) - e.y, Math.hypot(bx - e.x, bz - e.z))); };
      aim(); if (!await until(() => (aim(), b.carry.target?.p === q), 30)) { no.push(i + ' non si prende'); continue; }
      b.carry.pick(); await until(() => b.carry.held?.shoulder?.phase === 'carry'); b.look(yaw, -.1);
      let far = 0; for (const code of ['KeyS', 'KeyW']) { const u0 = B.state.u, d0 = B.state.d; key(code, 'keydown'); await sleep(400); key(code, 'keyup'); far = Math.max(far, Math.hypot(B.state.u - u0, B.state.d - d0)); }
      const code = i % 2 ? 'KeyG' : 'KeyE'; key(code, 'keydown'); key(code, 'keyup'); const free = await until(() => !b.carry.holding);
      if (far < .3 || !free) no.push(i + (far < .3 ? ' fermi' : ' non si libera'));
    }
    b.carry.release(); B.leave(); b.placePlayer(20, 20, 0); return { ok: !no.length, note: no.length ? no.join(', ') + ' di ' + P.STAIRS.length : P.STAIRS.length + ' scale' };`);
  await run('un treno si guida: parte con W e si ferma', `for (let i = 0; i < 100 && !b.trains?.drive?.take; i++) await sleep(500); const D = b.trains.drive; b.placePlayer(20, 20, 0); await sleep(300);
    const r = b.trains.run.runs.find(r => !r.t.av && r.phase === 'stop' && !r.off), wall = r.own[1].walls[0], from = [wall.a[0], wall.a[1]]; D.take(r, 1);
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true })); key('KeyW', 'keydown'); for (let i = 0; i < 100 && Math.abs(r.v) < 2; i++) await sleep(200); key('KeyW', 'keyup');
    const fast = Math.abs(r.v); key('Space', 'keydown'); for (let i = 0; i < 100 && r.v; i++) await sleep(200); key('Space', 'keyup'); const moved = Math.hypot(wall.a[0] - from[0], wall.a[1] - from[1]), driving = b.driver?.kind === 'train';
    key('KeyE', 'keydown'); await sleep(500); return { ok: driving && fast >= 2 && !r.v && moved > 2 && b.driver?.kind !== 'train', note: fast.toFixed(1) + ' m/s, muri spostati di ' + moved.toFixed(1) + ' m' };`);
  await run('risoluzione: nativa di partenza, altezze standard più piccole, senza doppioni', `b.setFine(false); const c = b.renderer.domElement, all = [...document.querySelectorAll('#menu-res [data-r]')]; all[0].click();
    const native = c.width === Math.floor(innerWidth * devicePixelRatio), h = all.filter(x => !x.hidden && +x.dataset.r).map(x => +x.dataset.r);
    all.find(x => +x.dataset.r === 720)?.click(); const low = innerHeight * devicePixelRatio <= 720 || c.height === 720; all[0].click();
    return { ok: native && low && h.every(r => r < innerHeight * devicePixelRatio), note: all.filter(x => !x.hidden).map(x => x.textContent).join(', ') };`);
  await run('razzi: sotto terra il piano è il loro, anche guardando dalla strada', `for (let i = 0; i < 100 && !b.binari; i++) await sleep(500); b.binari.leave(); b.placePlayer(20, 20, 0); await sleep(400);
    b.weapons.select('bazooka'); const w = b.weapons.get('bazooka'); for (let i = 0; i < 100 && !w.ready; i++) await sleep(100); b.weapons.select('hands');
    const P = await import('./lib/binari-plan.js'), H = (x, z) => b.geo.height(x, z), base = b.binari.base, U = P.LEVEL.under;
    const probe = (u, d, y, u0 = u - .3, d0 = d, y0 = y) => { const [x, z] = P.at(u, d), [px, pz] = P.at(u0, d0); return w.probe(x, y + base - H(x, z), z, px, pz, y0 + base - H(px, pz))?.kind || 'aria'; };
    const got = [probe(-97, 50, U + 1.5), probe(-97, 50, U - .3), probe(-93.6, 50, U + 1.5, -94.5), probe(-97, 50, 2.5), probe(-97, 122, P.LEVEL.kiss + 2)];
    { const S = P.STAIRS.find(S => S.surf && S.corridor === 1 && S.platform === P.ISLANDS[0]), m = (S.b0 + S.b1) / 2, a = S.a0 + (S.a1 - S.a0) * .75; got.push(probe(a, m, P.LEVEL.top - .1, a - .3)); }
    return { ok: got[0] === 'aria' && got[1] === 'room' && got[2] !== 'aria' && got[3] === 'aria' && got[4] === 'aria' && got[5] === 'aria', note: got.join(' ') };`);
  await run('scoppi: quello sotto terra non si sente in strada, quello in strada non arriva sotto', `for (let i = 0; i < 100 && !(b.binari && b.fire); i++) await sleep(500); b.binari.leave();
    const P = await import('./lib/binari-plan.js'), U = P.LEVEL.under, [x, z] = P.at(-97, 50), [px, pz] = P.at(-97, 52); b.placePlayer(px, pz, 0); await sleep(1200);
    const h = b.people.spawn({ x, z, yaw: 0, age: 1 }); await sleep(300); const down = b.people.spawn({ x, z, yaw: 0, age: 1 }); if (!h || !down) return { ok: false, note: 'nessun posto libero' };
    const q = down.person; b.people.carriedTo(q, { floor: () => U + b.binari.base - b.geo.height(q.x, q.z), deep: true }); await sleep(600);
    b.hurt.health = 1; b.fire.blast(x, z, { power: 1.7, height: U + b.binari.base - b.geo.height(x, z), deep: true }); await sleep(700);
    const up = h.person.state === 'fall', low = q.state === 'fall', me = b.hurt.health; 
    b.people.drop(q); b.people.drop(h.person); await sleep(300); b.hurt.health = 1;
    return { ok: !up && low && me > .99, note: 'su ' + up + ', sotto ' + low + ', salute ' + me.toFixed(2) };`);
  await run('sotto terra ciò che si lascia o si lancia resta sul suo piano, non risale in strada', `for (let i = 0; i < 100 && !(b.binari && b.physics && b.dropped); i++) await sleep(500);
    const P = await import('./lib/binari-plan.js'), [x, z] = P.at(-97, 50), U = P.LEVEL.under + b.binari.base - b.geo.height(x, z); b.binari.enter(-97, 52, P.LEVEL.under) || b.binari.resume(-97, 52, P.LEVEL.under); await sleep(600);
    const it = b.dropped.drop('phone', x, 0, z, 0, 0); it.y = U + 1; it.rest = false;
    const pool = b.physics.pool(1), body = pool.add({ x: x + .8, y: U + .8, z }, { min: { x: -.2, y: -.2, z: -.2 }, max: { x: .2, y: .2, z: .2 } }, 5, 0, 0, 0, 0, 0, 0);
    for (let i = 0; i < 25; i++) { await sleep(100); if (body.on) pool.step(.1); }
    const a = it.y - U, c = body.py - U; b.dropped.remove(it); pool.sleep(body); b.physics.forget(body.o); b.binari.leave(); b.placePlayer(20, 20, 0);
    return { ok: a > -.1 && a < .4 && c > 0 && c < .5, note: 'oggetto a ' + a.toFixed(2) + ' m dal pavimento, corpo a ' + c.toFixed(2) };`);
  await run('chi è posato in un treno che parte va con il treno', `for (let i = 0; i < 100 && !b.trains?.board; i++) await sleep(500); b.binari?.leave(); b.placePlayer(20, 20, 0); await sleep(300);
    const c = b.trains.walk.find(c => !c.av && c.run.phase === 'stop' && !c.run.manual); if (!c) return { ok: false, note: 'nessun treno fermo' };
    b.trains.board(c, 0, 0); await sleep(800); const h = b.people.spawn({ x: b.player.x, z: b.player.z, yaw: 0, age: 1 }); if (!h) return { ok: false, note: 'nessun posto' };
    const p = h.person; p.x = b.player.x; p.z = b.player.z; b.people.carriedTo(p, b.driver.floors?.() || null); await sleep(500);
    const from = [c.x, c.z], gap = Math.hypot(p.x - c.x, p.z - c.z); c.run.timer = -20; let startled = false; for (let i = 0; i < 150 && Math.hypot(c.x - from[0], c.z - from[1]) < 8; i++) { await sleep(100);
      // (startled as it pulls out: the spot they go back to afterwards is in the car, not where the car was)
      if (!startled && c.run.phase === 'leave') { startled = true; b.bus.emit('impact', { x: p.x + .9, z: p.z, r: .5, vx: -1.8, vz: 0 }); } }
    for (let i = 0; i < 60 && p.state === 'dodge'; i++) await sleep(100); await sleep(2500);
    const moved = Math.hypot(c.x - from[0], c.z - from[1]), drift = Math.abs(Math.hypot(p.x - c.x, p.z - c.z) - gap);
    b.people.drop(p); b.placePlayer(20, 20, 0); return { ok: moved >= 8 && drift < .5, note: 'treno ' + moved.toFixed(0) + ' m, scarto ' + drift.toFixed(2) };`);
  await run('i pugni arrivano anche alle auto ferme sotto terra', `for (let i = 0; i < 100 && !b.binari; i++) await sleep(500); const P = await import('./lib/binari-plan.js'), { punchSurface } = await import('./lib/punch-hit.js');
    b.binari.leave(); b.binari.enter(-112, 135, P.LEVEL.kiss); await sleep(2500);
    const m = [...b.movers.all].find(m => m.kind === 'car' && m.ref?.deep && Math.abs(P.local(m.x, m.z)[0] + 112) < 6); if (!m) return { ok: false, note: 'nessuna auto' };
    const [u, d] = P.local(m.x, m.z); b.binari.resume(u, d - m.hw - .7, P.LEVEL.kiss); await sleep(300); const yaw = Math.atan2(b.player.x - m.x, b.player.z - m.z); b.look(yaw, -.55); await sleep(600);
    const hit = punchSurface(b, yaw, -.55); b.binari.leave(); b.placePlayer(20, 20, 0); return { ok: !!hit && /vehicle/.test(hit.what), note: hit ? hit.what + ' ' + hit.surface : 'niente' };`);
  await run('crateri: formazione sincronizzata in 0,30 s, geometria e geo.floor coincidono', `b.placePlayer(20, 20, 0); await sleep(300);
    let spot = null; for (let d = 0; d < 40 && !spot; d++) for (let a = 0; a < 12 && !spot; a++) { const x = 20 + Math.cos(a * .52) * d, z = 20 + Math.sin(a * .52) * d;
      if (!b.geo.inBuilding(x, z) && !b.geo.indoors(x, z) && !b.craters.at(x, z, 6) && Math.abs(b.geo.roadFloor?.(x, z) || 0) < .01 && Math.abs(b.geo.floor(x, z) || 0) < .04) spot = [x, z]; }
    if (!spot) return { ok: false, note: 'nessun posto libero' };
    const [x, z] = spot, c = b.craters.make(x, z, 2.4); if (!c) return { ok: false, note: 'crater refused' };
    const d0 = b.craters.depth(x, z), forming0 = b.craters.forming.length; await sleep(150); const d1 = b.craters.depth(x, z), forming1 = b.craters.forming.length;
    await sleep(250); const d2 = b.craters.depth(x, z), forming2 = b.craters.forming.length, y = c.mesh.geometry.attributes.position.getY(0), f = b.geo.floor(x, z);
    const ok = forming0 === 1 && d0 === 0 && d1 < -0.05 && d1 > d2 && d2 < -0.2 && Math.abs(d2 - c.mesh.geometry.attributes.position.getY(0) * 1) < .25 && Math.abs(f - d2) < 1e-4 && Math.abs(y - d2) < 1e-4 && forming2 === 0;
    return { ok, note: 'depth 0 / ' + d1.toFixed(2) + ' / ' + d2.toFixed(2) + ', forming ' + forming0 + '/' + forming1 + '/' + forming2 };`);
  await run('nessun razzo attraverso un solido: il probe colpisce il muro prima di attraversarlo', `b.placePlayer(20, 20, 0); await sleep(200);
    const w0 = b.weapons.get('bazooka'); if (!w0) return { ok: false, note: 'bazooka assente' };
    let best = null; for (const w of b.geo.walls.near(20, 20, 160)) { if (w.off || !w.building || (w.building.h ?? 8) < 3.5) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L > 3.5) { best = w; break; } }
    if (!best) return { ok: false, note: 'nessun muro di prova' };
    const w = best, mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2, ring = w.building.p[0];
    let cx = 0, cz = 0; for (const q of ring) { cx += q[0]; cz += q[1]; } cx /= ring.length; cz /= ring.length;
    let nx = mx - cx, nz = mz - cz; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const y = 1.6, sx = mx + nx * 7, sz = mz + nz * 7, ex = mx - nx * 1.4, ez = mz - nz * 1.4;
    const hit = w0.probe(ex, y, ez, sx, sz, y);
    const ok = !!hit && hit.kind !== 'ground' && hit.kind !== 'person' && hit.kind !== 'vehicle';
    return { ok, note: hit ? hit.kind : 'nessun impatto' };`);
  await run('nessun doppio danno: un razzo su un muro produce un solo commit per quel bersaglio', `b.placePlayer(20, 20, 0); await sleep(200);
    const store = b.breach?.store || b.damageStore || b.store; if (!store?.commit) return { ok: false, note: 'PREREQUISITO MANCANTE: store danni di A non integrato su ctx.breach.store' };
    const w0 = b.weapons.get('bazooka'); if (!w0) return { ok: false, note: 'bazooka assente' };
    let hit = null;
    for (const w of b.geo.walls.near(20, 20, 160)) { if (w.off || !w.building || (w.building.h ?? 8) < 3.5) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L < 3.5) continue;
      const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2, ring = w.building.p[0]; let cx = 0, cz = 0; for (const q of ring) { cx += q[0]; cz += q[1]; } cx /= ring.length; cz /= ring.length;
      let nx = mx - cx, nz = mz - cz; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const y = 1.8, h = w0.probe(mx - nx * 1.4, y, mz - nz * 1.4, mx + nx * 7, mz + nz * 7, y);
      if (h && h.source === 'store' && h.hit) { hit = h; break; } }
    if (!hit) return { ok: false, note: 'PREREQUISITO MANCANTE: nessuna superficie migrata dal registro trovata vicino a (20,20)' };
    const orig = store.commit.bind(store), events = []; store.commit = ev => { events.push(ev); return orig(ev); };
    try {
      w0._burst({ hit, p: { x: hit.x, y: hit.y, z: hit.z }, y: hit.y }, { dir: { x: -hit.nx, y: 0, z: -hit.nz }, id: 'test-double' });
      await sleep(900);
    } finally { store.commit = orig; }
    const target = hit.hit.id || hit.surface?.id, mine = events.filter(e => e.hit?.id === target), seen = new Set(), dup = events.filter(e => { const k = (e.id || '') + '|' + (e.hit?.id || ''); if (seen.has(k)) return true; seen.add(k); return false; }).length;
    return { ok: mine.length === 1 && dup === 0, note: 'commit sul bersaglio ' + mine.length + ', duplicati ' + dup };`);
  await run('nessun effetto tra piani separati: scoppio in strada non tocca chi è sotto terra', `for (let i = 0; i < 100 && !b.binari; i++) await sleep(500); if (!b.binari) return { ok: false, note: 'PREREQUISITO MANCANTE: binari non caricati' }; b.binari.leave();
    const P = await import('./lib/binari-plan.js'), U = P.LEVEL.under, [x, z] = P.at(-97, 50), [px, pz] = P.at(-97, 52); b.placePlayer(px + 12, pz, 0); await sleep(1200);
    const up = b.people.spawn({ x, z, yaw: 0, age: 1 }), down = b.people.spawn({ x, z, yaw: 0, age: 1 }); if (!up || !down) return { ok: false, note: 'nessun posto libero' };
    const q = down.person; b.people.carriedTo(q, { floor: () => U + b.binari.base - b.geo.height(q.x, q.z), deep: true }); await sleep(600);
    b.hurt.health = 1; b.fire.blast(px, pz, { power: 1.7, height: 0, deep: false }); await sleep(700);
    const streetFall = up.person.state === 'fall', deepFall = q.state === 'fall', me = b.hurt.health;
    b.people.drop(q); b.people.drop(up.person); await sleep(300); b.hurt.health = 1;
    return { ok: streetFall && !deepFall && me > .99, note: 'strada ' + streetFall + ', sotto ' + deepFall + ', salute ' + me.toFixed(2) };`);
  await run('dopo vari razzi il salto funziona ancora', `b.binari?.leave(); b.placePlayer(20, 20, 0); b.look(0, .05); await sleep(400);
    b.weapons.select('bazooka'); const w = b.weapons.get('bazooka'); for (let i = 0; i < 100 && !w.ready; i++) await sleep(100);
    if (!w.ready) return { ok: false, note: 'PREREQUISITO MANCANTE: bazooka non pronto' };
    let shots = 0;
    for (let i = 0; i < 3; i++) { let fired = false; for (let k = 0; k < 30 && !fired; k++) { fired = b.weapons.fire(); if (!fired) await sleep(100); } if (!fired) return { ok: false, note: 'razzo ' + i + ' non sparato' }; shots++; await sleep(1500); }
    b.weapons.select('hands'); await sleep(200);
    // no placePlayer here: keep the real state left by the rockets to reproduce the jump bug
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })); await sleep(50); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
    await sleep(160); const lift = b.player.lift; await sleep(900); const landed = b.player.lift;
    return { ok: shots === 3 && lift > .15 && landed < .05 && !b.driver, note: 'razzi ' + shots + ', salto ' + lift.toFixed(2) + ' -> ' + landed.toFixed(2) };`);
  await run('impostazioni rifatte: sezioni, volumi separati, comandi, changelog breve e ripristino', `document.querySelector('#quickhelp [data-help=menu]').click(); await sleep(250);
    const mainOpen = !document.querySelector('#menu').hidden; document.querySelector('#menu-settings-btn').click(); await sleep(200);
    const secs = [...document.querySelectorAll('#menu-settings .settings-sec h4')].map(e => e.textContent);
    b.audio.start?.(); await sleep(200); const sfx = document.querySelector('#vol-sfx'); sfx.value = 40; sfx.dispatchEvent(new Event('input', { bubbles: true })); await sleep(300);
    const volOk = localStorage.getItem('bologna-vol-sfx') === '40' && document.querySelector('#vol-sfx-out').textContent === '40%' && Math.abs((b.audio.bus?.('sfx')?.gain.value ?? 1) - .4) < .06;
    document.querySelector('#menu-density [data-d="1"]').click(); document.querySelector('#menu-traffic [data-td="1"]').click(); document.querySelector('#menu-navmode [data-n="fast"]').click(); await sleep(100);
    const changed = b.density === 1 && b.trafficDensity === 1 && b.navMode === 'fast' && localStorage.getItem('bologna-density') === '1' && localStorage.getItem('bologna-traffic') === '1';
    document.querySelector('#menu-settings-cmds').click(); await sleep(200);
    const titles = [...document.querySelectorAll('.cmd-sec:not([data-pad]) h3')].map(e => e.textContent.trim()), pad = document.querySelectorAll('.cmd-sec[data-pad]').length;
    const cmdOk = pad > 0 && titles.join('|') === 'Camminare|Lotta|Armi|Veicoli|Mezzi pubblici|Mappa|Telefono|Zaino e oggetti|Altro';
    const search = document.querySelector('#cmd-search'); search.value = 'clacson'; search.dispatchEvent(new Event('input', { bubbles: true })); await sleep(100);
    const filtered = [...document.querySelectorAll('.cmd-row')].filter(e => !e.hidden).length > 0 && [...document.querySelectorAll('.cmd-sec:not([data-pad])')].filter(e => !e.hidden).length === 2;
    search.value = ''; search.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#menu-cmds-back').click(); await sleep(120); document.querySelector('#menu-settings-btn').click(); await sleep(150);
    document.querySelector('#menu-panel').scrollTop = 99999; document.querySelector('#menu-reset-settings').click(); await sleep(120);
    const confirm = !document.querySelector('#menu-reset-confirm').hidden; document.querySelector('#menu-reset-yes').click(); await sleep(350);
    const reset = b.density === 3 && b.trafficDensity === 3 && b.navMode === 'safe' && localStorage.getItem('bologna-density') === null && localStorage.getItem('bologna-traffic') === null && localStorage.getItem('bologna-vol-sfx') === null && document.querySelector('#vol-sfx').value === '100' && localStorage.getItem('bologna-ui') === '100';
    document.querySelector('#menu-settings-back').click(); await sleep(100); document.querySelector('#menu-log-btn').click(); await sleep(600);
    const log = document.querySelector('#menu-log-list'), versions = [...log.querySelectorAll('b')].filter(b => /^Versione /.test(b.textContent)).length, link = log.querySelector('.menu-log-more a');
    const logOk = versions <= 5 && versions > 0 && !!link && /github\\.com\\/leonardoman9\\/bologna-3d\\/releases/.test(link.href);
    document.querySelector('#menu-x').click(); await sleep(200);
    return { ok: mainOpen && secs.join('|') === 'Grafica|Audio|Comandi|Gioco' && volOk && changed && cmdOk && filtered && confirm && reset && logOk && document.querySelector('#menu').hidden, note: [secs.join(','), volOk, changed, cmdOk, filtered, confirm, reset, versions, !!link].join('/') };`);
  const errors = g.errors.filter(e => !IGNORE.some(r => r.test(e)));
  check('console senza errori né avvisi', !errors.length, errors.slice(0, 5).join(' | '));
} catch (e) { check('il gioco si carica', false, e.message + ' ' + g.errors.slice(0, 3).join(' | ')); }
await g.close(); server?.kill();
console.log(failed ? `\n${failed} prove fallite` : '\ntutto a posto'); process.exit(failed ? 1 : 0);
