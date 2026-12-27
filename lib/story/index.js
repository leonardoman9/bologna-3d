// The missions players can play, and who writes to them. layers/missions.js registers everything listed here; the format is
// in CONTRACT.md, "Missions". A new mission is a file in this folder, its words in testi/, and an entry below: the engine
// needs no change.
import { loadTexts } from '../story-text.js';
import * as studenti from './studenti.js';
export const TEXTS = { studenti: await loadTexts(new URL('./testi/01-studenti.md', import.meta.url)) };
export const CONTACTS = { ...studenti.contacts(TEXTS.studenti) };      // id -> { name, color, face?, role?, known? }
export const QUESTLINES = { 'pizza-mafia': 'Pizza Mafia' };      // stable mission group id -> name in the journal
export const MISSIONS = [studenti.mission(TEXTS.studenti)];
export const NOTES = studenti.notes(TEXTS.studenti);      // papers to find (lib/notes.js)
export const MESSAGES = [];      // sent between missions: { id, from, when, text, replies? }
// Read the Markdown files again and rebuild what the mission layer uses, in place: lib/story-live.js calls this while the
// author is editing the text on the local server.
export async function refreshStory() {
  const texts = { studenti: await loadTexts(new URL('./testi/01-studenti.md', import.meta.url)) };
  const fresh = { texts, contacts: studenti.contacts(texts.studenti), missions: [studenti.mission(texts.studenti)], notes: studenti.notes(texts.studenti) };
  TEXTS.studenti = texts.studenti;
  for (const k of Object.keys(CONTACTS)) delete CONTACTS[k]; Object.assign(CONTACTS, fresh.contacts);
  MISSIONS.splice(0, MISSIONS.length, ...fresh.missions);
  NOTES.splice(0, NOTES.length, ...fresh.notes);
  return { texts, contacts: fresh.contacts, missions: fresh.missions, notes: fresh.notes };
}
