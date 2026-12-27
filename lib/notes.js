// NOTES: papers, photos and letters found in the city and read on screen (CONTRACT.md, "Notes"). The rules only: no DOM
// and no three.js. A note is data:
//   { id, mission, title, text: [paragraph...], at: ctx => [x, z], when?: { notes?: [ids], state?: [..], if?: condition },
//     verb?: 'Leggi', picture?: (g, w, h) => {} }
// What has been found is in the missions' save (`notes`), so it is exported, imported and cleared with everything else.
export function createNotes({ save, engine }) {
  const defs = new Map();
  const found = id => !!save.data.notes?.includes(id);
  const stateOf = id => save.data.missions[id]?.done ? 'done' : save.data.missions[id]?.state || 'idle';
  function available(n) {
    if (found(n.id)) return true;
    const w = n.when; if (!w) return true;
    return (!w.notes || w.notes.every(found)) && (!w.state || w.state.includes(stateOf(n.mission))) && (w.if == null || engine.test(w.if));
  }
  return {
    defs, found, available,
    register(n) {
      if (!n?.id || !n.mission || !n.title || !Array.isArray(n.text) || defs.has(n.id)) { console.warn('note refused:', n?.id); return false; }
      defs.set(n.id, n); return true;
    },
    // read for the first time or again -> the note, or null if it cannot be read yet
    read(id) {
      const n = defs.get(id); if (!n || !available(n)) return null;
      if (!found(id)) { (save.data.notes ||= []).push(id); save.write(); }
      return n;
    },
    // the notes of one mission: those found, in the order they were found, and how many there are
    of(mission) {
      const all = [...defs.values()].filter(n => n.mission === mission);
      return { found: (save.data.notes || []).map(id => defs.get(id)).filter(n => n?.mission === mission), total: all.length };
    },
  };
}
