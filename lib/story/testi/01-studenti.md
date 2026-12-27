# PIZZA MAFIA · missione 1 · i testi

## Come si compila

• **Valori brevi** (titolo, nomi, scritte del tasto `E`, obiettivi, note, messaggi): `- chiave = testo`. Non toccare la chiave.
• **Dialoghi**: blocchi `## Dialogo: id`. Ogni riga `personaggio: testo` è una battuta; `tu: testo` sei tu.
  Le scelte sono un elenco `- Testo opzione`, con il seguito **indentato** sotto; togliendo il rientro si torna al seguito comune.
  `[fine]` chiude bene, `[stop]` rifiuta; `[se botti]` / `[se ritardo]` mostrano la riga solo in quel caso;
  `[set pm.marco]` / `[set pm.silvia]` segnano il contatto conosciuto. Sintassi completa: `DIALOGHI.md`.
• Una riga vuota dopo `=` o `:` mostra `[DA SCRIVERE: ...]`; si gioca lo stesso.
• Salva: sul server locale il gioco rilegge da solo, anche con il dialogo aperto. Altrove ricarica la pagina.
• Tutto quello che comincia con `>` sono note per te: il gioco non le legge. Le battute le scrive l’autore.

## Scene da scrivere

1. **`offerta`** — MARCO in pizzeria: chi è (43 anni, veneto, «Mafia» è il suo cognome), il lavoro (consegne con lo scooter rosso, paga in nero), la richiesta di accettare. Scelta: accetti (`[set pm.marco]`, fine) / rifiuti per ora (`[stop]`).
2. **`banco`** — SILVIA al banco: si presenta; tre pizze, una per via (Zamboni, Strada Maggiore, Torleone), ordine libero, 5 minuti da quando sali su un mezzo; lascia capire che aspetta da tempo di essere pagata. Scelta: chiedere da quanto / lasciar correre (`[set pm.silvia]`).
3. **`primo`** — STUDENTESSA in via Zamboni: paga a spiccioli, va tutto bene. Varianti se `botti` o `ritardo`. Scelta: prendere gli spiccioli / chiedere la mancia (non c’è).
4. **`secondo`** — STUDENTE in Strada Maggiore: paga gli spiccioli, saluto. Varianti se `botti` o `ritardo`.
5. **`terzo`** — CLIENTE in via Torleone: paga e saluta (chi è lo decidi tu). Varianti se `botti` o `ritardo`.
6. **`cassa`** — MARCO al ritorno: se in ritardo non paga e chiude lì; altrimenti conta gli spiccioli e ti dà 30 €. Variante se `botti`.
7. **Messaggio finale** (`dopo.*`, app Messaggi): Marco scrive due messaggi; due risposte del giocatore, ognuna con la replica di Marco.
8. **Note dell’ufficio** (`nota.*`): cinque testi da leggere, ognuno con titolo e fino a 3 paragrafi (`.1`, `.2`, `.3`).

## Valori (già compilati, modificabili)

- titolo = Il posto
- marco.nome = Marco Mafia
- marco.ruolo = Pizza Mafia · titolare
- silvia.nome = Silvia
- silvia.ruolo = Pizza Mafia · banco
- studentessa.nome = Studentessa
- studente.nome = Studente
- cliente3.nome = Cliente
- lavagna.1 = Qui siamo
- lavagna.2 = una famiglia
- offerta.tasto = Parla con Marco
- banco.tasto = Ritira le pizze
- porta.tasto = Consegna le pizze
- cassa.tasto = Consegna gli incassi
- banco.obiettivo = Ritira le pizze al banco da Silvia
- porta1.obiettivo = Consegna una pizza in via Zamboni
- porta2.obiettivo = Consegna una pizza in Strada Maggiore
- porta3.obiettivo = Consegna una pizza in via Torleone
- mezzo.obiettivo = Sali su un mezzo con le pizze
- giro.obiettivo = Consegna le tre pizze, nell’ordine che vuoi
- cassa.obiettivo = Torna da Pizza Mafia

## Dialoghi

### `offerta` — MARCO in pizzeria

> `[se ...]` non serve qui. Accetta con `[set pm.marco]` e `[fine]`; rifiuta con `[stop]`.

## Dialogo: offerta

avviso: ATTENZIONE: da qua in poi i dialoghi devono essere ancora implementati.

marco: ciao broskiii, come va?
marco: mi puzza il bar
marco: sono pelato.
silvia: maddai??? non lo avevamo notato
tu: lol
- [DA SCRIVERE: accetto il lavoro] [set pm.marco] [fine]
- [DA SCRIVERE: rifiuto per ora] [stop]

### `banco` — SILVIA al banco

## Dialogo: banco

silvia: ciao bello <3 <3
tu: ciao fregna
marco: cazzo fate???
tu: sono ebreo
silvia: taci scemo
- [DA SCRIVERE: chiedi da quanto aspetta] [set pm.silvia]
  silvia: [DA SCRIVERE: da molto; poi chiude e ti manda via]
  [fine]
- [DA SCRIVERE: lasciar correre e partire] [set pm.silvia] [fine]

### `primo` — STUDENTESSA in via Zamboni

## Dialogo: primo

> Studentessa, via Zamboni. Se `botti` i cartoni sono rovinati; se `ritardo` è un rimprovero leggero.

[se botti] studentessa: [DA SCRIVERE: i cartoni sono rovinati]
[se ritardo] studentessa: [DA SCRIVERE: si aspettava prima]
studentessa: [DA SCRIVERE: paga a spiccioli; va tutto bene]
- [DA SCRIVERE: va bene, prendi gli spiccioli] [fine]
- [DA SCRIVERE: chiedi la mancia]
  studentessa: [DA SCRIVERE: non c’è mancia; con simpatia saluta]
  [fine]

### `secondo` — STUDENTE in Strada Maggiore

## Dialogo: secondo

> Studente, Strada Maggiore. Varianti `botti` e `ritardo`.

[se botti] studente: [DA SCRIVERE: la pizza è arrivata malconcia]
[se ritardo] studente: [DA SCRIVERE: aveva fame da un pezzo]
studente: [DA SCRIVERE: conta gli spiccioli; ci sono tutti]
studente: [DA SCRIVERE: saluto, poca mancia o niente]

### `terzo` — CLIENTE in via Torleone

## Dialogo: terzo

> Cliente, via Torleone: chi è e come tratta lo decidi tu. Varianti `botti` e `ritardo`.

[se botti] cliente: [DA SCRIVERE: la pizza è arrivata malconcia]
[se ritardo] cliente: [DA SCRIVERE: è tardi, lo fa notare]
cliente: [DA SCRIVERE: paga la sua pizza]
cliente: [DA SCRIVERE: chiude e saluta]

### `cassa` — MARCO al ritorno

## Dialogo: cassa

> Se `ritardo` Marco non paga e chiude lì. Altrimenti conta gli spiccioli e ti dà 30 €. Se `botti` lamenta i cartoni rovinati.

[se ritardo] marco: [DA SCRIVERE: il tempo è scaduto]
[se ritardo] marco: [DA SCRIVERE: per questa consegna non ti pago]
[se ritardo] tu: [DA SCRIVERE: come la prendi]
[se !ritardo, botti] marco: [DA SCRIVERE: ha saputo dei cartoni rovinati]
[se !ritardo] marco: [DA SCRIVERE: conta gli spiccioli degli studenti]
[se !ritardo] marco: [DA SCRIVERE: i tuoi 30 €, in contanti]
- [DA SCRIVERE: incassi e saluti] [fine]

## Messaggio finale (app Messaggi)

> Marco scrive due messaggi dopo la missione; il giocatore può rispondere in due modi, ognuno con la replica di Marco.

- dopo.messaggio.1 =
- dopo.messaggio.2 =
- dopo.risposta1 =
- dopo.risposta1.replica =
- dopo.risposta2 =
- dopo.risposta2.replica =

## Note dell’ufficio di Marco

> Ogni nota si legge a schermo e si ritrova nel diario. `.1`, `.2`, `.3` sono i paragrafi (fino a `.6`); le righe vuote non compaiono. Il titolo è già compilato.

**Bonifico** — appuntato accanto alla lavagna; i soldi vengono da casa, con un commento umiliante.

- nota.bonifico.titolo = Bonifico
- nota.bonifico.1 =
- nota.bonifico.2 =
- nota.bonifico.3 =

**Lettera della banca** — sulla scrivania; il rifiuto della banca, stessa data del primo stipendio non pagato.

- nota.banca.titolo = Lettera della banca
- nota.banca.1 =
- nota.banca.2 =
- nota.banca.3 =

**Volantino** — sulla scrivania; la concorrenza della catena rivale.

- nota.volantino.titolo = Volantino
- nota.volantino.1 =
- nota.volantino.2 =
- nota.volantino.3 =

**Foto** — incorniciata sul muro; com’era all’inizio, didascalia della foto.

- nota.foto.titolo = Foto
- nota.foto.1 =
- nota.foto.2 =
- nota.foto.3 =

**Lettera mai spedita** — sulla scrivania; si apre dopo le altre quattro. Una lettera al padre, mai spedita.

- nota.lettera.titolo = Lettera mai spedita
- nota.lettera.1 =
- nota.lettera.2 =
- nota.lettera.3 =
