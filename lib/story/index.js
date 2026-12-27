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
