import { STATIONS, live, onAir, rawVolume } from './radio-stations.js';
import { radioLevels, meter } from './radio-level.js';
import { volume as busVolume } from './audio-settings.js';
// New music is read from the selected local files; only directory handles are persisted.
const DB = 'bologna-phone-music', STORE = 'tracks';
function database() { return new Promise((resolve, reject) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); }
async function transaction(mode, action) { const db = await database(); return new Promise((resolve, reject) => { const tx = db.transaction(STORE, mode), req = action(tx.objectStore(STORE)); tx.oncomplete = () => { db.close(); resolve(req?.result); }; tx.onerror = () => { db.close(); reject(tx.error); }; tx.onabort = () => { db.close(); reject(tx.error); }; }); }
export function createPhoneMusic(ctx, changed) {
  const main = new Audio(); main.preload = 'metadata'; main.crossOrigin = 'anonymous';      // or a stream from elsewhere would be silent through the game's mixer
  const raw = new Audio(); raw.preload = 'none';      // for the stations that do not allow that: beside the mixer
  let audio = main;      // the one in use
  let duck = null;      // what lib/audio-mix.js leaves of the phone's volume (a video is playing)
  const share = () => ctx.audioMix?.now().phone ?? 1;
  let volume = .7, even = null, heard = null;      // one's own volume; the radio's share of the levelling (lib/radio-level.js) and its meter
  const level = () => { raw.volume = rawVolume(ctx, volume * radioLevels.gain(station) * (ctx.audioMix ? share() : 1) * busVolume('radio')); };
  // own songs go through the music bus, the radio through the radio bus (lib/audio-settings.js)
  function route() { if (!duck) return; try { duck.disconnect(); } catch {} const out = ctx.audio?.bus?.(radio ? 'radio' : 'music') || ctx.audio?.output; if (out) duck.connect(out); }
  const use = next => { if (next === audio) return; const old = audio; audio = next; old.pause(); old.removeAttribute('src'); old.load(); };
  setInterval(() => {
    if (audio === raw) return level(); if (!duck) return; const t = ctx.audio.context.currentTime;
    duck.gain.setTargetAtTime(volume * share(), t, .08);
    if (radio && !main.paused) { radioLevels.feed(station, heard.read(), .1); even.gain.setTargetAtTime(radioLevels.gain(station), t, 1.5); }
  }, 100);
  // the level of the next thing played, at once: a station's own gain, none for one's own songs
  const levelled = g => { if (!even) return; const t = ctx.audio.context.currentTime; even.gain.cancelScheduledValues(t); even.gain.setValueAtTime(g, t); };
  let radio = false, station = 0; let tracks = [], folders = [], temporary = [], index = -1, url = '', history = [], error = '', notice = '', shuffle = false, node = null, playbackId = 0;
  try { shuffle = localStorage.getItem('bologna-music-shuffle') === '1'; volume = Math.max(0, Math.min(1, +(localStorage.getItem('bologna-music-volume') ?? .7))); main.volume = volume; } catch {}
  const notify = () => changed?.();
  function connect() { if (node) { route(); return; } ctx.audio?.start?.(); if (!ctx.audio?.context || !ctx.audio?.output) return; const ac = ctx.audio.context; node = ac.createMediaElementSource(main); even = ac.createGain(); duck = ac.createGain(); duck.gain.value = volume; node.connect(even).connect(duck); route(); heard = meter(ac, node);
    main.volume = 1; }
  const isAudio = file => file.type?.startsWith('audio/') || !file.type?.startsWith('video/') && /\.(mp3|m4a|ogg|opus|wav|flac|aac|aif|aiff|webm|mka)$/i.test(file.name);
  async function scan(folder) {
    const result = [];
    async function visit(dir, path) {
      for await (const entry of dir.values()) {
        const name = path + entry.name;
        if (entry.kind === 'directory') await visit(entry, name + '/');
        else if (isAudio(entry)) result.push({ id: folder.id + ':' + name, name: entry.name.replace(/\.[^.]+$/, ''), handle: entry, folder: folder.id });
      }
    }
    await visit(folder.handle, ''); return result;
  }
  async function refresh() {
    const current = tracks[index]?.id;
    try {
      const saved = await transaction('readonly', s => s.getAll());
      folders = saved.filter(t => t.directory);
      let all = saved.filter(t => t.blob).concat(temporary);
      for (const folder of folders) {
        try { folder.allowed = await folder.handle.queryPermission({ mode: 'read' }) === 'granted'; if (folder.allowed) all.push(...await scan(folder)); } catch { folder.allowed = false; }
      }
      tracks = all.sort((a, b) => a.name.localeCompare(b.name)); index = current ? tracks.findIndex(t => t.id === current) : -1; error = '';
    } catch { error = 'Impossibile leggere la libreria su questo dispositivo.'; }
    notify();
  }
  async function add(files) {
    const existing = new Set(temporary.map(t => t.sourceKey));
    let count = 0;
    for (const file of Array.from(files || []).filter(isAudio)) {
      const key = JSON.stringify([file.webkitRelativePath || file.name, file.size, file.lastModified]);
      if (existing.has(key)) continue; existing.add(key); count++;
      temporary.push({ id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), file, sourceKey: key });
    }
    await refresh(); notice = count ? `${count} ${count === 1 ? 'brano aggiunto' : 'brani aggiunti'} per questa sessione.` : 'Nessun nuovo file audio trovato.'; notify();
  }
  async function addFolder() {
    try {
      const handle = await window.showDirectoryPicker({ mode: 'read' });
      for (const folder of folders) if (await folder.handle.isSameEntry(handle)) { notice = 'Cartella già presente.'; notify(); return; }
      const folder = { id: 'folder:' + crypto.randomUUID(), directory: true, name: handle.name, handle };
      await transaction('readwrite', store => store.put(folder)); await refresh(); notice = 'Cartella collegata.'; notify();
    } catch (e) { if (e.name !== 'AbortError') { error = 'Impossibile collegare la cartella.'; notify(); } }
  }
  async function reconnect(id) {
    const folder = folders.find(f => f.id === id); if (!folder) return;
    try { if (await folder.handle.requestPermission({ mode: 'read' }) === 'granted') { await refresh(); notice = 'Cartella ricollegata.'; } else error = 'Accesso alla cartella non concesso.'; }
    catch { error = 'Impossibile accedere alla cartella. Selezionala di nuovo.'; } notify();
  }
  async function removeFolder(id) { try { if (tracks[index]?.folder === id) stop(); await transaction('readwrite', s => s.delete(id)); await refresh(); } catch { error = 'Impossibile rimuovere la cartella.'; notify(); } }
  async function play(i, remember = true) {
    if (!tracks[i]) return; quitRadio(); use(main); route(); const track = tracks[i], request = ++playbackId;
    if (remember && index >= 0 && i !== index) history.push(tracks[index].id);
    index = i; levelled(1); audio.pause(); if (url) URL.revokeObjectURL(url); url = '';
    try {
      const file = track.handle ? await track.handle.getFile() : track.file || track.blob;
      if (request !== playbackId) return; url = URL.createObjectURL(file); audio.src = url; connect(); await audio.play();
      if (request !== playbackId) return; error = '';
    } catch { if (request !== playbackId) return; error = 'File non disponibile: verifica che esista e ricollega la cartella.'; }
    notify();
  }
  async function playRadio(i = station) {
    quitRadio(); station = i; use(STATIONS[i].raw ? raw : main);
    const request = ++playbackId; audio.pause(); if (url) URL.revokeObjectURL(url); url = ''; index = -1; history = []; radio = true; error = '';
    audio.src = live(STATIONS[station]); connect(); route(); levelled(radioLevels.gain(station)); level(); notify();      // a fresh address each time: live, not where one left off
    try { await audio.play(); } catch { if (request === playbackId) error = 'Radio non raggiungibile: riprova più tardi.'; }
    notify();
  }
  function quitRadio() { radio = false; }
  function stop() { quitRadio(); route(); ++playbackId; use(main); audio.pause(); audio.removeAttribute('src'); audio.load(); if (url) URL.revokeObjectURL(url); url = ''; index = -1; history = []; error = ''; notify(); }
  function next() { if (radio || !tracks.length) return; let i = (index + 1) % tracks.length; if (shuffle && tracks.length > 1) { i = Math.floor(Math.random() * (tracks.length - 1)); if (i >= index && index >= 0) i++; } play(i); }
  function previous() { if (radio) return; const id = history.pop(), i = tracks.findIndex(t => t.id === id); if (i >= 0) play(i, false); else if (tracks.length) play((index - 1 + tracks.length) % tracks.length, false); }
  async function remove(id) { try { const current = tracks[index]?.id; if (current === id) stop(); const t = tracks.find(x => x.id === id); if (t?.folder) { error = 'Per rimuovere i brani scollega la cartella.'; notify(); return; } if (t?.file) temporary = temporary.filter(x => x.id !== id); else await transaction('readwrite', s => s.delete(id)); await refresh(); history = history.filter(h => h !== id); notify(); } catch { error = 'Impossibile eliminare il brano.'; notify(); } }
  main.addEventListener('ended', next);
  for (const el of [main, raw]) {
    for (const e of ['play', 'pause', 'timeupdate', 'durationchange']) el.addEventListener(e, notify);
    el.addEventListener('error', () => { if (el === audio && el.src) { error = radio ? 'Radio non raggiungibile: riprova più tardi.' : 'Impossibile riprodurre questo file.'; notify(); } });
  }
  refresh(); return { get tracks() { return tracks; }, get folders() { return folders; }, get index() { return index; }, get audio() { return audio; }, get volume() { return volume; }, get even() { return even; }, get error() { return error; }, get notice() { return notice; }, get shuffle() { return shuffle; }, add, addFolder, reconnect, removeFolder, remove, play, playRadio, get radio() { return radio; }, get station() { return station; }, get onAir() { return radio ? onAir(station) : ''; }, next, previous, stop, toggle() { if (radio) { if (audio.paused) playRadio(); else { ++playbackId; audio.pause(); audio.removeAttribute('src'); audio.load(); notify(); } return; }      // paused: nothing is downloaded
    if (audio.paused) { if (index < 0) play(0); else { connect(); const request = ++playbackId; audio.play().catch(() => { if (request !== playbackId) return; error = 'Tocca play per riprovare.'; notify(); }); } } else audio.pause(); }, setShuffle(v) { shuffle = v; try { localStorage.setItem('bologna-music-shuffle', v ? '1' : '0'); } catch {} notify(); }, setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (!node) main.volume = volume; level(); try { localStorage.setItem('bologna-music-volume', volume); } catch {} }, seek(v) { if (Number.isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(audio.duration, v)); } };
}
