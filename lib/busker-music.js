// The music of the street players of Piazza Maggiore: recordings (sounds/CREDITS.txt) of an accordion, a guitar and a violin,
// several pieces each, one after another at random. bpm and per only drive the players' movements.
import { load, chooser, series } from './sound-bank.js';
export const TUNES = {
  waltz: { bpm: 150, per: 3, takes: series('busk-accordion', 5) },
  rumba: { bpm: 104, per: 4, takes: series('busk-guitar', 5) },
  air: { bpm: 72, per: 4, takes: series('busk-violin', 5) },
};
const next = Object.fromEntries(Object.entries(TUNES).map(([k, t]) => [k, chooser(t.takes)]));
export const render = (ac, name) => load(ac, next[name](), true);
