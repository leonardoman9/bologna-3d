// Esc -> Comandi: the controls of the game, grouped by what one is doing. Every row was checked against the code
// (layers/controls.js, lib/driving.js, lib/transit-driving.js, lib/train-drive.js, layers/weapons.js, layers/carry.js,
// layers/phone.js, layers/items...); sections and rows that do not exist in the current mode are left out.
import { SLOW_LABEL } from './walk-pace.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const FIGHT_COMBOS = [
  { name: 'Jab, cross, calcio al corpo', keys: ['S', 'S', 'D'], aim: 'busto' },
  { name: 'Jab, cross, calcio basso', keys: ['S', 'S', 'D'], aim: 'gambe' },
  { name: 'Jab, cross, calcio alto', keys: ['S', 'S', 'D'], aim: 'testa' },
  { name: 'Jab, cross, gancio, calcio', keys: ['S', 'S', 'S', 'D'], aim: 'busto o gambe' },
  { name: 'Spinta, cross (anche su auto e oggetti)', keys: ['D', 'S'], aim: 'busto' },
  { name: 'Jab, calcio basso, cross', keys: ['S', 'D', 'S'], aim: 'gambe sul calcio' },
  { name: 'Calcio basso, cross, calcio al corpo', keys: ['D', 'S', 'D'], aim: 'gambe, poi busto' },
  { name: 'Calcio al corpo, calcio alto', keys: ['D', 'D'], aim: 'busto' },
  { name: 'Dropkick (calcio volante, meglio in corsa)', keys: ['Space', 'D'], aim: 'davanti a te', desktopOnly: true },
];

const rows = (list, touch) => list.filter(Boolean).map(([name, keys, note]) => ({ name, keys: [].concat(keys || []), note: note || '' }));
const rowHTML = r => `<li class="cmd-row" data-cmd><span class="cmd-text"><b>${esc(r.name)}</b>${r.note ? `<small>${esc(r.note)}</small>` : ''}</span><span class="cmd-keys">${r.keys.map(k => `<kbd>${esc(k)}</kbd>`).join('')}</span></li>`;

function combosHTML(touch) {
  const label = k => touch ? ({ S: 'Tocco', D: 'Premi' }[k] || k) : k === 'Space' ? 'Spazio' : k;
  const list = FIGHT_COMBOS.filter(c => !touch || !c.desktopOnly);
  const legend = touch
    ? '<kbd>Tocco</kbd> = Punch, <kbd>Premi</kbd> = Punch tenuto premuto. Ogni colpo entro circa un secondo dal precedente.'
    : '<kbd>S</kbd> = pugno (clic sinistro o <kbd>Q</kbd>), <kbd>D</kbd> = calcio (clic destro); tieni premuto per caricare il colpo. Ogni colpo entro circa un secondo dal precedente.';
  return `<div class="cmd-combos" data-cmd><p class="cmd-legend">${legend}</p><table><caption class="sr-only">Combinazioni di lotta</caption><tbody>${list.map(c => `<tr><th scope="row">${esc(c.name)}<small>mira: ${esc(c.aim)}</small></th><td>${c.keys.map(k => `<kbd>${esc(label(k))}</kbd>`).join(' ')}</td></tr>`).join('')}</tbody></table></div>`;
}

function sections({ touch, MODE }) {
  const out = [];
  if (touch) {
    out.push({ id: 'walk', title: 'Camminare', rows: rows([
      ['Muoviti', 'Stick sinistro', 'Il pollice sinistro muove il personaggio.'],
      ['Guarda intorno', 'Trascina a destra', 'Il pollice destro gira lo sguardo.'],
      ['Interagisci', 'Pulsante azione', 'Parla, entra, sali o usa ciò che il gioco propone in basso.'],
      ['Menu e impostazioni', 'Menu e impostazioni', 'Tocca la voce in alto a destra.'],
    ]) });
    out.push({ id: 'fight', title: 'Lotta', rows: rows([
      ['Pugni', 'Punch', 'Tocca Punch.'],
      ['Calcio', 'Punch tenuto premuto', 'Alto, al corpo o basso secondo dove miri.'],
    ]), combos: true });
    out.push({ id: 'weapons', title: 'Armi', rows: rows([
      ['Cambia arma', 'Etichetta arma in basso', 'Tocca l’etichetta per passare all’arma successiva.'],
      ['Spara o attacca', 'Fuoco', 'Con le mani libere il pulsante diventa Punch.'],
      ['Carica e lancia (Molotov)', 'Fuoco tenuto premuto', 'Rilascia per lanciare: più carichi, più lontano va.'],
      ['Mira (Magnum)', 'Mira', 'Tieni premuto Mira, poi tocca Fuoco.'],
      ['Ricarica (Magnum)', 'Ricarica', 'Riempie il tamburo da sei colpi.'],
    ]), note: (MODE.endless ? 'In questa modalità le munizioni sono infinite.' : 'Le munizioni sono limitate.') + (MODE.arsenal ? '' : ' In Storia si usano solo le armi sbloccate dalle missioni.') });
    out.push({ id: 'vehicles', title: 'Veicoli', rows: rows([
      ['Sali o scendi', ['Pulsante azione', 'Scendi'], 'Il pulsante azione compare vicino a un veicolo.'],
      ['Guida', ['Freno', 'Visuale', 'Clacson', 'Fari'], 'Alla guida compaiono i pulsanti a schermo.'],
      ['Bici e moto', ['Pedala', 'Impenna', 'Salta'], 'Su bici e moto compaiono anche Pedala, Impenna e Salta.'],
    ]), note: MODE.tools ? '' : 'In Storia il mezzo si ripara da solo entrando e uscendo, se serve.' });
    out.push({ id: 'transit', title: 'Mezzi pubblici', rows: rows([
      ['Alla fermata sali o scendi', 'Pulsante azione', 'Sali come passeggero e scendi alla tua fermata.'],
      ['Treno', ['Scendi', 'Visuale', 'Porte', 'Fari', 'Fischio', 'Scambio'], 'I pulsanti del treno compaiono quando prendi i comandi.'],
      ['Bici RideBolo', 'Pulsante azione', 'Prendi una bici a una stazione o lasciala lì per restituirla.'],
    ]) });
    out.push({ id: 'map', title: 'Mappa', rows: rows([
      ['Apri o chiudi la mappa', 'Mappa', 'Tocca Mappa in alto a destra.'],
      ['Muovi la mappa', 'Un dito', 'Trascina con un dito.'],
      ['Zoom e rotazione', 'Due dita', 'Pizzica per lo zoom, ruota con due dita.'],
      MODE.tools ? ['Vai lì a piedi', ['Tocca un punto', 'Walk here'], 'Scegli Walk here sul punto toccato.'] : null,
    ]) });
    out.push({ id: 'phone', title: 'Telefono', rows: rows([
      ['Apri o chiudi il telefono', 'Telefono', 'Tocca Telefono in alto a destra.'],
      ['Naviga tra le app', 'Tocco', 'Tocca un’app per aprirla; ‹ torna alla schermata iniziale.'],
      ['Radio', 'App Radio', 'Scegli la stazione dall’app Radio.'],
      ['Musica', 'App Musica', 'Aggiungi brani dal dispositivo e regola il volume.'],
      ['Foto', 'App Foto', 'Apre la modalità foto; le scatti finiscono in Galleria.'],
    ]), note: `App: ${['Moviti', 'RideBolo', 'Musica', 'Radio', 'Foto', 'Galleria', 'Contatti', 'Parvenza', 'Scroll', ...(MODE.missions ? ['Messaggi'] : [])].join(', ')}.` });
    out.push({ id: 'bag', title: 'Zaino e oggetti', rows: rows([
      ['Apri lo zaino', 'Inventario', 'Tocca Inventario in alto a destra.'],
      ['Prendi o posa oggetti e persone', ['Prendi', 'Lascia'], 'Compare il pulsante azione quando guardi qualcosa da prendere.'],
      ['Lancia quello che tieni', 'Lancia', 'Tieni premuto per caricare il lancio.'],
    ]) });
    out.push({ id: 'other', title: 'Altro', rows: rows([
      MODE.missions ? ['Missioni e diario', 'Missioni', 'Tocca Missioni in alto a destra.'] : null,
      ['Chiudi pannelli e menu', '×', 'Tocca × oppure fuori dal pannello.'],
      ['Impostazioni', 'Menu e impostazioni', 'Tocca Menu e impostazioni in alto a destra.'],
    ]) });
    return out;
  }
  out.push({ id: 'walk', title: 'Camminare', rows: rows([
    ['Muoviti', ['W', 'A', 'S', 'D'], 'Valgono anche le frecce.'],
    ['Corri', 'Shift', 'Tieni premuto Shift, oppure attiva Caps Lock come interruttore.'],
    ['Vai piano', SLOW_LABEL, 'Un tocco accende, un altro spegne. Con Shift torni a correre.'],
    ['Salta o scavalca', 'Space', 'Davanti a un’auto, un muretto o un ostacolo alto ci si aggrappa e ci si sale.'],
    ['Accovacciati, scivola', 'C', 'Mentre corri fa una scivolata; in volo raccoglie le gambe.'],
    ['Guarda intorno', 'Mouse', 'Clicca la vista per catturare il mouse.'],
    ['Interagisci', 'E', 'Parla, entra, sali, usa o leggi ciò che è in vista.'],
  ]) });
  out.push({ id: 'fight', title: 'Lotta', rows: rows([
    ['Pugni', ['Clic sinistro', 'Q'], 'Tieni premuto per caricare il colpo e rilascia.'],
    ['Calci', 'Clic destro', 'Alto, al corpo o basso secondo dove miri; tieni premuto per caricare.'],
  ]), combos: true });
  out.push({ id: 'weapons', title: 'Armi', rows: rows([
    ['Cambia arma', ['Rotellina', 'Tab'], 'Un tocco di Tab passa all’arma successiva.'],
    ['Ruota delle armi', 'Tab tenuto premuto', 'Il gioco si ferma: punta col mouse e lascia.'],
    ['Spara o attacca', ['Clic sinistro', 'Q'], 'Con un’arma in mano il clic e Q sparano.'],
    ['Carica e lancia (Molotov)', ['Clic sinistro', 'Q'], 'Tieni premuto per caricare, rilascia per lanciare.'],
    ['Mira (Magnum)', 'Clic destro', 'Tieni premuto per mirare.'],
    ['Ricarica (Magnum)', 'R', 'Riempie il tamburo da sei colpi.'],
  ]), note: (MODE.endless ? 'In questa modalità le munizioni sono infinite.' : 'Magnum: sei colpi nel tamburo, con una riserva limitata. ') + (MODE.arsenal ? '' : 'In Storia si usano solo le armi sbloccate dalle missioni.') });
  out.push({ id: 'vehicles', title: 'Veicoli', rows: rows([
    ['Sali o scendi', 'E', 'Accanto a un veicolo lento o parcheggiato.'],
    ['Accelera', 'W', ''],
    ['Frena, retromarcia', 'S', ''],
    ['Sterza', ['A', 'D'], ''],
    ['Freno a mano', 'Space', ''],
    ['Cambia visuale', 'V', 'Prima persona o vista esterna.'],
    ['Clacson', 'H', 'Tieni premuto per suonare.'],
    ['Fari', 'L', 'Automatici, accesi o spenti.'],
    MODE.tools ? ['Ripara e rimetti in strada', 'R', 'Rimette il veicolo sulla strada e lo ripara.'] : null,
    ['Scatto in bici', ['W', 'W', 'W'], 'Colpi rapidi di W o di Shift mentre pedali.'],
    ['Impennata (bici, moto)', 'Q', 'Tieni premuto; in moto serve anche W. Dosa il tasto per restare in equilibrio.'],
    ['Rimetti giù la ruota', ['Space', 'S'], ''],
    ['Salto (bici)', 'C', 'Tieni premuto un attimo per saltare più in alto.'],
  ]) });
  out.push({ id: 'transit', title: 'Mezzi pubblici', rows: rows([
    ['Alla fermata sali o scendi', 'E', 'Sale come passeggero; E scende.'],
    ['Guida bus o tram', 'T', 'Vicino a un bus o tram prendi il volante; E scende.'],
    ['Bus e tram: guida', ['W', 'S'], 'Accelera e frena; Space è il freno a mano, V la visuale, H il clacson, L i fari.'],
    MODE.tools ? ['Bus e tram: torna in linea', 'R', 'Rimette il mezzo sulla sua linea.'] : null,
    ['Treno: prendi i comandi', 'E', 'Alla testa o in coda del treno, dal marciapiede o da dentro.'],
    ['Treno: guida', ['W', 'S'], 'W va, S frena e poi va in retromarcia; Space è la frenata rapida.'],
    ['Treno: scambio', ['A', 'D'], 'Scelgono il prossimo scambio.'],
    ['Treno: porte', 'O', 'Si aprono e si chiudono con il treno fermo.'],
    ['Treno: fari e fischio', ['L', 'H'], 'L accende i fari, H suona il fischio.'],
    ['Treno: visuale e uscita', ['V', 'E'], 'V cambia visuale, E scende.'],
    ['Bici RideBolo', 'E', 'Prendi una bici a una stazione o a una e-bike in giro; lasciala a una stazione per restituirla.'],
  ]) });
  out.push({ id: 'map', title: 'Mappa', rows: rows([
    ['Apri o chiudi la mappa', ['M', 'F'], 'La mappa dall’alto.'],
    ['Muovi la mappa', ['Trascina', 'W', 'A', 'S', 'D'], 'Trascina col mouse oppure usa i tasti.'],
    ['Ruota la mappa', 'Tasto destro trascina', ''],
    ['Zoom', 'Rotellina', ''],
    ['Metti o togli una destinazione', 'Tasto destro', 'Un clic destro senza trascinare sulla mappa.'],
    MODE.tools ? ['Vai lì a piedi', ['Clic', 'Invio'], 'Clicca un punto e scegli Walk here (o premi Invio sul segnaposto).'] : null,
  ]), note: MODE.tools ? '' : 'In Storia la mappa mostra la città, i segnalini e il percorso della missione seguita.' });
  out.push({ id: 'phone', title: 'Telefono', rows: rows([
    ['Apri o chiudi il telefono', 'P', 'Il gioco continua: puoi camminare, guidare e usare la radio.'],
    ['Naviga tra le app', ['Frecce', 'Invio'], 'O tocca le icone col mouse.'],
    ['Radio (telefono o auto)', 'N', 'Tocca per accendere o cambiare stazione; tieni premuto per la ruota delle radio.'],
    ['Musica: comandi del banner', ['4', '5', '6'], '4 precedente, 5 pausa o riproduci, 6 successivo.'],
    ['Musica: volume e chiusura', ['-', '+', '0'], '− e + regolano il volume, 0 ferma e chiude.'],
  ]), note: `App: ${['Moviti', 'RideBolo', 'Musica', 'Radio', 'Foto', 'Galleria', 'Contatti', 'Parvenza', 'Scroll', ...(MODE.missions ? ['Messaggi'] : [])].join(', ')}.` });
  out.push({ id: 'bag', title: 'Zaino e oggetti', rows: rows([
    ['Apri o chiudi lo zaino', 'I', 'Oggetti, armi, cibo e bevande.'],
    ['Prendi o posa oggetti e persone', 'G', 'Guarda un oggetto o una persona caduta e premi G.'],
    ['Lancia quello che tieni', 'E', 'Anche persone prese in spalla.'],
    ['Metti via ciò che hai in mano', 'X', 'Cibo, bevande o sigaretta.'],
    ['Consuma ciò che tieni in mano', 'B', 'Cibo o bevanda; vale anche al tavolo.'],
    ['Compra in tabaccheria o in un negozio', 'E', 'Vicino al banco o alla vetrina.'],
  ]) });
  out.push({ id: 'other', title: 'Altro', rows: rows([
    MODE.missions ? ['Missioni e diario', 'J', 'Apre e chiude il menu delle missioni.'] : null,
    ['Al tavolo: ordina', 'O', 'Quando sei seduto a un tavolo o al banco.'],
    ['Al tavolo: giornale', 'G', 'Leggi «La Gazzetta del Portico».'],
    ['Al tavolo: chiacchiera', 'C', 'Con chi è seduto accanto a te.'],
    ['Al tavolo: alzati', 'E', 'Ti alzi dal posto.'],
    MODE.tools ? ['Crea un veicolo', 'Z', 'Scegli il veicolo da far comparire davanti a te.'] : null,
    ['Chiudi pannelli o menu', 'Esc', 'Chiude il pannello aperto, libera il mouse e apre o chiude questo menu.'],
  ]) });
  return out;
}

// The controller (specs/002-controller-steam-deck/contracts/mappatura.md), with Steam Deck names.
function padSections(MODE) {
  const list = (id, title, r, note) => ({ id: `pad-${id}`, title: `Controller: ${title}`, rows: rows(r), note, pad: true });
  return [
    list('walk', 'A piedi', [
      ['Cammina', 'Stick sinistro'],
      ['Guarda intorno', 'Stick destro'],
      ['Corsa sì o no', 'L3'],
      ['Salta o scavalca', 'A'],
      ['Accovacciati, scivola', 'B', 'Al tavolo: chiacchiera.'],
      ['Interagisci', 'X', 'Al tavolo: alzati.'],
      ['Prendi o posa', 'Y', 'Al tavolo: giornale.'],
      ['Pugno, fuoco', 'R2', 'Tieni premuto per caricare.'],
      ['Calcio', 'L2', 'Tieni premuto per caricare; con la Magnum mira.'],
      ['Arma successiva, ruota delle armi', 'L1', 'Tocca per l’arma dopo, tieni premuto per la ruota.'],
      ['Ricarica', 'R1'],
      ['Zaino', 'R3'],
      MODE.tools ? ['Crea un veicolo', 'R3 tenuto'] : null,
      ['Guida tram o bus, ordina al tavolo, metti via il cibo', '✚ sinistra'],
      ['Mangia e bevi', '✚ destra'],
    ], 'Nelle combinazioni di lotta, il pugno (S) è R2 e il calcio (D) è L2.'),
    list('drive', 'Alla guida', [
      ['Accelera', 'R2'],
      ['Frena, retromarcia', 'L2'],
      ['Sterza', 'Stick sinistro'],
      ['Visuale libera', 'Stick destro'],
      ['Freno a mano', 'A'],
      ['Scendi', 'X'],
      ['Cambia visuale', 'Y'],
      ['Salto (bici, moto)', 'B'],
      ['Impennata', 'L1'],
      ['Colpo di pedale', 'R1'],
      ['Clacson', 'L3'],
      ['Fari', 'Y tenuto'],
      ['Zaino', 'R3'],
      MODE.tools ? ['Ripara', 'R3 tenuto'] : null,
      ['Mangia e bevi', '✚ destra'],
      ['Metti via il cibo', '✚ sinistra'],
      ['A bordo: siediti o alzati', 'B'],
      ['A bordo: scendi', 'X'],
      ['A bordo: guida', '✚ sinistra'],
    ]),
    list('train', 'Treno', [
      ['Trazione e freno', ['R2', 'L2']],
      ['Frenata rapida', 'A'],
      ['Scambio', ['L1', 'R1']],
      ['Porte', '✚ sinistra'],
      ['Fari', '✚ destra'],
      ['Fischio', 'L3'],
      ['Visuale', 'Y'],
      ['Scendi', 'X'],
    ]),
    list('screens', 'Schermate', [
      ['Sposta la selezione', ['✚', 'Stick sinistro'], 'Sui cursori sinistra e destra cambiano il valore. Col telefono aperto si continua a camminare: si sceglie con la croce.'],
      ['Scegli', 'A', 'Tieni premuto dove serve, come per rollare.'],
      ['Indietro, chiudi', 'B'],
      ['Scorri; sposta la mappa del telefono', 'Stick destro'],
      ['Mappa del telefono: allontana, avvicina', ['L2', 'R2']],
      ['Chiudi', '☰'],
    ]),
    list('map', 'Mappa', [
      ['Sposta', 'Stick sinistro'],
      ['Ruota e inclina', 'Stick destro'],
      ['Allontana, avvicina', ['L2', 'R2']],
      ['Scegli il punto al centro', 'A', 'Di nuovo: vai lì, dove si può.'],
      ['Metti o togli la tappa al centro', 'X'],
      ['Punti di interesse', 'Y'],
      ['Chiudi', ['B', '⧉']],
    ]),
    list('photo', 'Foto', [
      ['Guarda', 'Stick destro'],
      ['Gira attorno', 'Stick sinistro'],
      ['Zoom', ['L2', 'R2']],
      ['Pulsanti', ['✚', 'A']],
      ['Esci', 'B'],
    ]),
    list('always', 'Sempre', [
      ['Menu di pausa', '☰'],
      ['Rapporto di bug (solo server locale)', '✚ su tenuto'],
      ['Mappa', '⧉'],
      MODE.missions ? ['Diario delle missioni', '⧉ tenuto'] : null,
      ['Telefono', '✚ su'],
      ['Radio', '✚ giù', 'Tocca per cambiare stazione, tieni premuto per la ruota e scegli con uno stick.'],
    ], 'Sui controller Xbox L1, R1, L2 e R2 sono LB, RB, LT e RT.'),
  ];
}

const PS_NAMES = { A: '✕', B: '○', X: '□', Y: '△' };

export function mountCommands(host, { touch = false, MODE = {} } = {}) {
  const data = [...sections({ touch, MODE }), ...padSections(MODE)];
  host.innerHTML = `<div class="cmd-toolbar">
      <label class="cmd-search-wrap"><span class="sr-only">Cerca un comando</span><input id="cmd-search" class="cmd-search" type="search" placeholder="Cerca un comando o un tasto…" autocomplete="off" spellcheck="false"></label>
      <nav class="cmd-nav" aria-label="Sezioni dei comandi">${data.map(s => `<button type="button" data-jump="${s.id}">${esc(s.title)}</button>`).join('')}</nav>
    </div>
    <div class="cmd-content">
      ${data.map(s => `<section class="cmd-sec"${s.pad ? ' data-pad' : ''} id="cmd-sec-${s.id}" data-sec="${s.id}" aria-labelledby="cmd-h-${s.id}">
        <h3 id="cmd-h-${s.id}">${esc(s.title)}</h3>
        <ul class="cmd-list">${s.rows.map(rowHTML).join('')}</ul>
        ${s.combos ? combosHTML(touch) : ''}
        ${s.note ? `<p class="cmd-note">${esc(s.note)}</p>` : ''}
      </section>`).join('')}
    </div>
    <p class="cmd-empty" hidden>Nessun comando trovato.</p>`;
  const search = host.querySelector('#cmd-search'), empty = host.querySelector('.cmd-empty');
  const secs = [...host.querySelectorAll('.cmd-sec')], navBtns = [...host.querySelectorAll('[data-jump]')];
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function filter() {
    const q = fold(search.value.trim());
    let shown = 0;
    for (const sec of secs) {
      let any = false;
      for (const el of sec.querySelectorAll('[data-cmd]')) {
        const hit = !q || fold(el.textContent).includes(q) || fold(el.dataset.keys || '').includes(q);
        el.hidden = !hit; if (hit) any = true;
      }
      sec.hidden = !any; if (any) shown++;
      const btn = navBtns.find(b => b.dataset.jump === sec.dataset.sec); if (btn) btn.hidden = !any;
    }
    empty.hidden = shown > 0;
  }
  search.addEventListener('input', filter);
  // The controller's sections come first while the controller is in use (body.pad), with its names (body.pad-ps).
  const nav = host.querySelector('.cmd-nav'), content = host.querySelector('.cmd-content');
  const padSecs = secs.filter(s => 'pad' in s.dataset), padBtns = padSecs.map(s => navBtns.find(b => b.dataset.jump === s.dataset.sec));
  const padKeys = padSecs.flatMap(s => [...s.querySelectorAll('.cmd-keys kbd')]).map(k => [k, k.textContent]);
  let device = '';
  function arrange() {
    const pad = document.body.classList.contains('pad'), ps = document.body.classList.contains('pad-ps');
    const now = `${pad}:${ps}`; if (now === device) return; device = now;
    if (pad) { content.prepend(...padSecs); nav.prepend(...padBtns); } else { content.append(...padSecs); nav.append(...padBtns); }
    for (const [k, name] of padKeys) k.textContent = ps ? PS_NAMES[name] || name : name;
    filter();
  }
  arrange();
  new MutationObserver(arrange).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-jump]'); if (!b) return;
    const sec = host.querySelector(`#cmd-sec-${b.dataset.jump}`); if (!sec) return;
    sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const first = sec.querySelector('.cmd-row b'); if (first) { first.tabIndex = -1; first.focus({ preventScroll: true }); }
  });
  return { filter };
}
