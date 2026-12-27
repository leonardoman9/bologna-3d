// The newspaper one finds on café tables: an invented daily with invented news. No real people, firms or events.
const PAGES = [
  { head: 'Prima pagina', lead: ['Il portico più corto della città chiede di essere misurato di nuovo', 'Tre metri e dieci, secondo il geometra; quattro, secondo chi ci passa sotto quando piove',
      'La controversia, aperta lunedì davanti a un banco di frutta, ha già diviso il quartiere in due scuole di pensiero. I «corti» si affidano al metro a nastro, i «lunghi» contano i passi e aggiungono lo zoccolo dell’ultima colonna. «Sotto quel portico mi sono riparata per vent’anni», dice la signora Ersilia Bontempi, fioraia: «se fosse corto me ne sarei accorta». Una terza misura è annunciata per sabato, tempo permettendo.'],
    side: [['Gatto elegge domicilio in libreria', 'Si chiama Ragù, dorme tra i dizionari e non accetta di essere spostato. I clienti sono invitati a chiedere il volume accanto.'],
      ['Tortellini, il circolo non cede', 'Il Circolo della Sfoglia ribadisce: il ripieno si discute, il brodo no. Assemblea rinviata per eccesso di assaggi.'],
      ['Il tempo', 'Nebbia al mattino, schiarite dopo il secondo caffè. In serata umido quanto basta per dire che è umido.']] },
  { head: 'Cronaca dei portici', lead: ['Ritrovato un ombrello atteso dal mese scorso', 'Era appeso a una ringhiera a duecento metri da casa: «Non ci avevo mai guardato»',
      'L’oggetto, blu con un manico di legno, è stato riconosciuto dal proprietario grazie a una stecca piegata. Nel frattempo ne aveva comprati altri tre, tutti smarriti. L’associazione dei commercianti propone un cesto comune degli ombrelli, da usare e restituire; i più pessimisti prevedono che sparirà anche il cesto.'],
    side: [['Biciclette in gara di lentezza', 'Domenica vince chi arriva ultimo senza appoggiare il piede. Iscritti in ritardo: regolare.'],
      ['Campanello troppo educato', 'Un residente lamenta che il suo suona così piano da non sentirlo nemmeno lui. Il tecnico è passato, ma ha bussato.'],
      ['Lavori in corso', 'Il tombino di vicolo delle Tre Sedie sarà sollevato, osservato e rimesso al suo posto entro giovedì.']] },
  { head: 'Cultura e spettacoli', lead: ['Al teatrino di cortile va in scena «La sedia libera»', 'Due atti, un tavolino e un cameriere che non arriva mai',
      'La compagnia I Fuorisede porta in cortile una commedia sull’arte di aspettare. Il protagonista ordina un cappuccino al primo minuto e lo riceve all’ultimo, ormai nonno. Scene di Ottavio Lanzarini, musiche per fisarmonica e tazzine. Si consiglia di portarsi un cuscino: le sedie, a differenza di quella del titolo, sono occupate.'],
    side: [['Mostra di tovaglioli disegnati', 'Quarant’anni di scarabocchi da bar, in cornice. Ingresso libero, caffè no.'],
      ['Coro cerca tenore', 'Anche stonato, purché puntuale. Presentarsi fischiettando.'],
      ['Il libro', '«Manuale per leggere il giornale degli altri senza farsi notare», edizioni del Tavolo Accanto.']] },
  { head: 'Ultima pagina', lead: ['Annunci, giochi e cose perse', 'Si scambiano, si cercano, si regalano',
      'Cedo metà tagliere a chi porta l’altra metà della conversazione. — Cercasi il coinquilino che ha finito il latte: nessuna vendetta, solo una domanda. — Regalo pianta di basilico molto provata, astenersi ottimisti. — Smarrito il filo del discorso in zona universitaria, ricompensa al ritrovatore.'],
    side: [['Oroscopo del portico', 'Ariete: evitate le correnti. Toro: offrite voi. Gemelli: due brioche. Vergine: il resto è giusto, non ricontate. Gli altri: ripassate domani.'],
      ['Indovinello', 'Ha quattro gambe e non cammina, vi accoglie e non vi saluta. (Soluzione: ci siete sopra.)'],
      ['Proverbio inventato', '«Chi si siede presto trova il giornale intero.»']] },
];
const DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'], MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

export function makePaper(onClose) {
  const css = document.createElement('style'); css.textContent = `
#sit-paper { position: fixed; left: 50%; top: 46%; transform: translate(-50%,-50%) rotate(-.3deg); z-index: 8; width: min(760px, calc(calc(100vw / var(--ui, 1)) - 24px)); max-height: calc(82vh / var(--ui, 1)); overflow: auto; background: #efe9da; color: #23201b; box-shadow: 0 18px 60px #0008; padding: 18px 26px 12px; font: 15px/1.45 Georgia, "Times New Roman", serif; }
#sit-paper[hidden] { display: none; }
#sit-paper header { text-align: center; border-bottom: 3px double #23201b; padding-bottom: 6px; } #sit-paper h1 { margin: 0; font: 900 clamp(24px, calc(5vw / var(--ui, 1)), 40px)/1.05 Georgia, serif; letter-spacing: .01em; } #sit-paper header p { margin: 4px 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: .12em; }
#sit-paper h2 { margin: 10px 0 2px; font-size: clamp(19px, calc(3.2vw / var(--ui, 1)), 27px); line-height: 1.12; } #sit-paper h3 { margin: 0 0 3px; font-size: 15px; line-height: 1.2; } #sit-paper .sub { margin: 0 0 8px; font-style: italic; color: #5a5347; }
#sit-paper .cols { display: grid; grid-template-columns: 1.7fr 1fr; gap: 20px; } #sit-paper .lead p.body { columns: 2; column-gap: 16px; text-align: justify; hyphens: auto; margin: 0; }
#sit-paper aside { border-left: 1px solid #23201b55; padding-left: 16px; } #sit-paper aside div { border-bottom: 1px solid #23201b33; padding: 8px 0; font-size: 14px; } #sit-paper aside p { margin: 0; }
#sit-paper nav { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; border-top: 1px solid #23201b; padding-top: 8px; font: 13px/1.2 sans-serif; }
#sit-paper button { font: inherit; border: 1px solid #23201b88; background: none; border-radius: 6px; padding: 6px 12px; cursor: pointer; color: inherit; } #sit-paper button:disabled { opacity: .3; }
@media (max-width: 640px) { #sit-paper .cols { grid-template-columns: 1fr; } #sit-paper aside { border: 0; padding: 0; } #sit-paper .lead p.body { columns: 1; } }`;
  document.head.append(css);
  const el = document.createElement('div'); el.id = 'sit-paper'; el.lang = 'it'; el.hidden = true; document.body.append(el); el.addEventListener('pointerdown', e => e.stopPropagation());
  let page = 0, date = '';
  function draw() {
    const P = PAGES[page], [title, sub, body] = P.lead;
    el.innerHTML = `<header><h1>La Gazzetta del Portico</h1><p>${date} · ${P.head} · un euro, gratis al tavolo</p></header>
<div class="cols"><div class="lead"><h2>${title}</h2><p class="sub">${sub}</p><p class="body">${body}</p></div><aside>${P.side.map(([t, x]) => `<div><h3>${t}</h3><p>${x}</p></div>`).join('')}</aside></div>
<nav><button type="button" data-p="-1"${page ? '' : ' disabled'}>← Pagina prima</button><span>${page + 1} di ${PAGES.length} · G o Esc per posarlo</span><button type="button" data-p="1"${page < PAGES.length - 1 ? '' : ' disabled'}>Gira pagina →</button></nav>`;
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => turn(+b.dataset.p));
    el.querySelector('nav span').onclick = () => close();
  }
  function turn(k) { const n = Math.max(0, Math.min(PAGES.length - 1, page + k)); if (n !== page) { page = n; draw(); el.scrollTop = 0; } }
  function open() { const d = new Date(); date = `Bologna, ${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; page = 0; draw(); el.hidden = false; document.exitPointerLock?.(); }
  function close() { if (el.hidden) return; el.hidden = true; onClose?.(); }
  return { open, close, turn, get isOpen() { return !el.hidden; } };
}
