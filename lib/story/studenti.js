// Pizza Mafia, mission 1: the students of via Zamboni. Only the structure is here: every word the player reads is in
// testi/01-studenti.md, written by the author. The ids (mission, objectives, message) and the keys of `set` stay in the
// saves: never rename them.

import { oldPhoto } from './foto.js';
import { dialogue } from '../story-text.js';

// a place of the pizzeria (layers/pizzamafia.js); null while the layer is not there, and nothing is offered
const spot = name => ctx => ctx.pizzamafia?.spot(name) ?? null;
// the three doors, one in each street: where one stands to hand over, and where the customer is
export const DOORS = {
  zamboni: { at: [701.2, -328.8], person: [700.7, -329.8], yaw: -2.65 },
  maggiore: { at: [447.9, 52.8], person: [447.6, 53.4], yaw: -.49 },
  torleone: { at: [1025, 184.3], person: [1024.4, 184], yaw: -2 },
};
// on a vehicle, of any kind, with the pizzas: the round begins
const aboard = ctx => !!(ctx.driver && (ctx.traffic?.driving?.api === ctx.driver || ctx.driver.controlledByPlayer) || ctx.transit?.riding);

// boxes carried on a two-wheeler that hits something are the worse for it: the customers and Marco say so (the pay is fixed)
const BUMPS = { crash: (m, e) => { if (m.items && e.speed > 3.5 && e.vehicle && e.vehicle === m.ctx.traffic?.driving?.v) m.vars.botte = (m.vars.botte || 0) + 1; } };
const bumped = m => m.vars.botte > 0, late = m => m.vars.late > 0;

// the papers of Marco's office (layers/pizzamafia.js draws them). All with this mission for now: `mission` moves one.
const paper = name => ctx => ctx.pizzamafia?.note(name) ?? null;
// the paragraphs written for a note (nota.<name>.1, .2, ...); none yet: the first is asked for
const paragraphs = (t, name) => { const out = [1, 2, 3, 4, 5, 6].filter(i => t.has(`nota.${name}.${i}`)).map(i => t(`nota.${name}.${i}`)); return out.length ? out : [t(`nota.${name}.1`)]; };
export function notes(t) {
  const note = (name, extra) => ({ id: `pm-${name}`, mission: 'pm-studenti', title: t(`nota.${name}.titolo`), text: paragraphs(t, name), at: paper(name), ...extra });
  return [
    note('bonifico'), note('banca'), note('volantino'),
    note('foto', { verb: 'Guarda', picture: oldPhoto }),
    note('lettera', { when: { notes: ['pm-bonifico', 'pm-banca', 'pm-volantino', 'pm-foto'] } }),
  ];
}

export const contacts = t => ({
  marco: { name: t('marco.nome'), role: t('marco.ruolo'), color: '#8a3b2f', face: 'models/people/faces/marco.webp', known: { choice: 'pm.marco' } },
  silvia: { name: t('silvia.nome'), role: t('silvia.ruolo'), color: '#2f6b5a', face: 'models/people/faces/silvia.webp', known: { choice: 'pm.silvia' } },
});

export function mission(t) {
  const her = t('studentessa.nome'), him = t('studente.nome');
  const door = (id, seed, student, extra) => ({
    id, at: DOORS[id].at, r: 2.6, label: t('porta.tasto'),
    // (immortal: nothing harms, moves or frightens who waits for a delivery)
    person: { at: DOORS[id].person, yaw: DOORS[id].yaw, seed, student, age: student ? 1 : 2, pose: 'pockets', immortal: true }, ...extra,
  });
  const third = t('cliente3.nome');
  const tests = { botti: bumped, ritardo: late };
  // Every dialogue can be written as a `## Dialogo: <id>` block in the Markdown file (DIALOGHI.md); if there is none, the
  // old numbered keys below still work. Extra script blocks with a new id are added automatically.
  const dialogues = {
    offerta: dialogue(t, 'offerta', 'marco', () => [
      { key: 'offerta.1' },
      { key: 'offerta.2' },
      { key: 'offerta.3', choices: [{ text: t('offerta.si'), set: { 'pm.marco': true }, end: true }, { text: t('offerta.no'), stop: true }] },
    ], { tests }),
    banco: dialogue(t, 'banco', 'silvia', () => [
      { key: 'banco.1' },
      { key: 'banco.2' },
      { key: 'banco.3', choices: [{ text: t('banco.chiedi'), goto: 'quanto' }, { text: t('banco.vado'), set: { 'pm.silvia': true }, end: true }] },
      { key: 'banco.quanto', id: 'quanto', set: { 'pm.silvia': true } },
    ], { tests }),
    primo: dialogue(t, 'porta1', her, () => [
      { key: 'porta1.ammaccati', if: bumped },
      { key: 'porta1.ritardo', if: late },
      { key: 'porta1.1', choices: [{ text: t('porta1.va_bene'), end: true }, { text: t('porta1.mancia'), goto: 'mancia' }] },
      { key: 'porta1.mancia.risposta', id: 'mancia' },
    ], { id: 'primo', tests }),
    secondo: dialogue(t, 'porta2', him, () => [
      { key: 'porta2.ammaccati', if: bumped },
      { key: 'porta2.ritardo', if: late },
      { key: 'porta2.1' },
      { key: 'porta2.2' },
    ], { id: 'secondo', tests }),
    terzo: dialogue(t, 'porta3', third, () => [
      { key: 'porta3.ammaccati', if: bumped },
      { key: 'porta3.ritardo', if: late },
      { key: 'porta3.1' },
      { key: 'porta3.2' },
    ], { id: 'terzo', tests }),
    // over the five minutes there is no pay, and another talk
    cassa: dialogue(t, 'cassa', 'marco', () => [
      { key: 'cassa.tardi.1', if: late },
      { key: 'cassa.tardi.2', if: late, choices: [{ text: t('cassa.tardi.risposta'), end: true }] },
      { key: 'cassa.ammaccati', if: bumped },
      { key: 'cassa.1' },
      { key: 'cassa.2', choices: [{ text: t('cassa.grazie'), end: true }] },
    ], { tests }),
  };
  for (const id of Object.keys(t.dialogues || {})) if (!dialogues[id]) dialogues[id] = dialogue(t, id, '', [], { tests });
  return {
    id: 'pm-studenti', questline: 'pizza-mafia', title: t('titolo'), filmYear: 1961,      // «Il posto», Ermanno Olmi
    when: { hours: [11, 1] },      // the pizzeria's hours
    radio: true,      // music comes on at the first ride
    start: { giver: 'marco', at: spot('boss'), r: 1.5, label: t('offerta.tasto'), dialog: 'offerta' },
    // the pizzeria's own delivery scooter, in its red, parked under the portico while the job is on offer or under way
    ride: { at: spot('scooter'), yaw: ctx => (ctx.pizzamafia?.yaw ?? 0) + Math.PI / 2, type: 'scooter', model: 'food-delivery-scooter', paint: '#c22a1e', lettering: 'mafia' },
    dialogues,
    steps: [
      { id: 'banco', type: 'pickup', text: t('banco.obiettivo'), at: spot('counter'), r: 1.6, label: t('banco.tasto'), dialog: 'banco', items: { kind: 'pizza', n: 3 } },
      // no boxes on a vehicle, no round: the pizzeria's scooter is outside, but anything that moves will do
      { id: 'mezzo', type: 'custom', text: t('mezzo.obiettivo'), at: spot('scooter'), tick: m => aboard(m.ctx) ? 'done' : undefined },
      // three doors in the order one likes, five minutes to make them (late is only remembered), and no way drawn to them
      { id: 'giro', type: 'stops', text: t('giro.obiettivo'), limit: 300, soft: true, route: false, on: BUMPS, stops: [
        door('zamboni', .41, true, { text: t('porta1.obiettivo'), dialog: 'primo' }),
        door('maggiore', .77, true, { text: t('porta2.obiettivo'), dialog: 'secondo' }),
        door('torleone', .23, false, { text: t('porta3.obiettivo'), dialog: 'terzo' }),
      ] },
      { id: 'cassa', type: 'talk', text: t('cassa.obiettivo'), at: spot('boss'), r: 1.6, label: t('cassa.tasto'), dialog: 'cassa', do: [{ pay: 30, if: { not: late } }] },
    ],
    onComplete: [{ message: { id: 'pm-studenti:dopo', from: 'marco', text: [t('dopo.messaggio.1'), t('dopo.messaggio.2')], replies: [
      { text: t('dopo.risposta1'), set: { 'pm.risposta1': 'grazie' }, answer: t('dopo.risposta1.replica') },
      { text: t('dopo.risposta2'), set: { 'pm.risposta1': 'prossima' }, answer: t('dopo.risposta2.replica') },
    ] } }],
  };
}
