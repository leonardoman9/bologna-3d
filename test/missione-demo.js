// A mission for test/missioni.mjs only: nothing imports it in the game. Every text is a placeholder.
export const CONTACTS = { prova: { name: 'Contatto di prova', color: '#2f6b8a' } };
export function demo([x, z]) {
  return {
    id: 'prova', title: 'Missione di prova',
    start: { at: [x, z], label: 'Parla (prova)', dialog: 'offerta' },
    dialogues: {
      offerta: [
        { who: 'prova', text: 'Testo di prova: una riga qualsiasi.' },
        { who: 'prova', text: 'Testo di prova: accetti l’incarico?', choices: [{ text: 'Risposta di prova: sì', set: { 'prova.accettato': true }, end: true }, { text: 'Risposta di prova: no', stop: true }] },
      ],
      porta: [
        { who: 'Persona di prova', text: 'Testo di prova alla porta.', choices: [{ text: 'Prima scelta di prova', set: { 'prova.scelta': 'a' }, effects: [{ pay: 5 }], end: true }, { text: 'Seconda scelta di prova', set: { 'prova.scelta': 'b' }, goto: 'b' }] },
        { if: { choice: 'prova.scelta', is: 'a' }, who: 'Persona di prova', text: 'Non si legge.' },
        { id: 'b', who: 'Persona di prova', text: 'Testo di prova dopo la seconda scelta.' },
      ],
    },
    steps: [
      { id: 'ritiro', type: 'pickup', text: 'Ritira le scatole di prova', at: [x, z - 4], items: { kind: 'pizza', n: 3 } },
      { id: 'via', type: 'goto', text: 'Raggiungi il punto di prova', at: [x, z - 30], r: 4 },
      { id: 'consegna', type: 'deliver', text: 'Consegna le scatole di prova', at: [x, z - 34], dialog: 'porta', do: [{ pay: 8 }] },
      { id: 'messaggio', type: 'message', text: 'Rispondi al messaggio di prova', message: { from: 'prova', text: 'Messaggio di prova: rispondi.', replies: [{ text: 'Risposta di prova uno', set: { 'prova.risposta': 1 }, answer: 'Messaggio di prova: ricevuto.' }, { text: 'Risposta di prova due', set: { 'prova.risposta': 2 } }] } },
      { id: 'fine', type: 'goto', text: 'Torna al punto di partenza', at: [x, z], r: 4, do: [{ weapon: 'arma-di-prova' }, { dock: 2.5 }] },
    ],
    onComplete: [{ message: { from: 'prova', text: 'Messaggio di prova: missione finita.' } }],
  };
}

// a second one: a time limit, a custom objective and an event, to be failed and tried again
export function prova2() {
  return {
    id: 'prova-tempo', title: 'Missione di prova a tempo', requires: ['prova'],
    steps: [
      { id: 'attesa', type: 'custom', text: 'Obiettivo di prova', limit: 3, begin: m => { m.vars.n = 0; }, on: { 'prova-evento': m => ++m.vars.n >= 2 ? 'done' : undefined } },
      { id: 'scelta', type: 'choose', text: 'Scegli (prova)', dialog: [{ who: 'prova', text: 'Testo di prova.', choices: [{ text: 'Rinuncia (prova)', effects: [{ fail: 'Fallita per prova' }] }, { text: 'Continua (prova)' }] }] },
    ],
    onStart: [{ pay: 1 }],
  };
}
export const promemoria = { id: 'prova-promemoria', from: 'prova', when: { done: 'prova' }, text: 'Messaggio di prova tra una missione e l’altra.' };

// repeatable: proposed by the contact every so often, or by the player from the conversation
export const giro = { id: 'prova-giro', title: 'Giro di prova', repeat: true, steps: [{ id: 'a', type: 'custom', text: 'Giro di prova', tick: m => m.vars.go ? 'done' : undefined }] };
export const invito = { id: 'prova-invito', from: 'prova', every: 30, text: 'Invito di prova: ti va un giro?', replies: [{ text: 'Sì (prova)', effects: [{ start: 'prova-giro' }] }, { text: 'No (prova)', answer: 'Va bene (prova).' }] };
export const proposte = { name: 'Contatto di prova', color: '#2f6b8a', proposals: [
  { id: 'giro', text: 'Proposta di prova: un giro?', answer: 'Risposta di prova: arrivo.', start: 'prova-giro' },
  { id: 'notte', text: 'Proposta di prova: di notte?', refuse: { when: { night: false }, text: 'Risposta di prova: ora no.' } },
  { id: 'chiuso', text: 'Non ancora sbloccata', when: { done: 'mai' } },
] };
