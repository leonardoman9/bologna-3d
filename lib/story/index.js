// The missions players can play, and who writes to them. layers/missions.js registers everything listed here; the format is
// in CONTRACT.md, "Missions". A new mission is a file in this folder and one entry below: the engine needs no change.
export const CONTACTS = {};      // id -> { name, color }
export const MISSIONS = [];
export const MESSAGES = [];      // sent between missions: { id, from, when, text, replies? }
