// Photos taken in photo mode are kept in the phone gallery (IndexedDB on this device); the gallery can download one to the computer.
import { saveKey } from './game-mode.js';
const DB = saveKey('bologna-in-3d-photos'), STORE = 'photos';
let dbp = null, memory = [];
function db() {
  if (!dbp) dbp = new Promise((res, rej) => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
  return dbp;
}
const run = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode), s = t.objectStore(STORE), r = fn(s); t.oncomplete = () => res(r ? r.result : undefined); t.onerror = () => rej(t.error); }); };
export async function savePhoto(url, meta = {}) {
  const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: Date.now(), url, ...meta };
  try { await run('readwrite', s => s.put(rec)); } catch { memory.unshift(rec); }
  return rec;
}
export async function listPhotos() {
  try { const l = await run('readonly', s => s.getAll()); return (l || []).sort((a, b) => b.at - a.at); } catch { return memory.slice(); }
}
export async function deletePhoto(id) {
  try { await run('readwrite', s => s.delete(id)); } catch { memory = memory.filter(r => r.id !== id); }
}
