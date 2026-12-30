# Bologna in 3D · Regole per l’interfaccia

**La città resta in primo piano.** Camminando devo capire dove sono, davanti a un oggetto cosa posso fare, in pausa come tornare al gioco.

## Dalla strada allo schermo

- **Targhe** — riprendi fondo chiaro, filetto e nome scuro di `layers/signs.js`. Seconda riga solo se utile, come «area pedonale».
- **Paline** — numero, direzione e destinazione sempre nello stesso ordine. Stesso simbolo per la fermata su mappa, minimappa e Moviti. Affianca al colore una forma o una parola.
- **Botteghe** — materiali, cornici e lettere diversi per ogni insegna. Parti da un riferimento bolognese verificato, inventa il nome, evita marchi e loghi reali.

Nel mondo stanno indirizzi, vetrine e telefono in mano. Sullo schermo azioni, percorso, avvisi e telefono ingrandito. I due orologi devono coincidere. Nessuna informazione indispensabile solo su un oggetto 3D.

## Valori da riusare da `style.css`

| Uso | Valori |
|---|---|
| Superfici | Carta `--paper #f6ecdd`, interno `--card #fffaf1`, pulsante secondario `--soft #ead9c1`, bordo `--line #d9c5aa` |
| Lettura | Inchiostro `--ink #2b1d16`, nota `--muted #7d6654` su carta piena, mattone `--brick #a8432a` per azione principale e selezione, testo chiaro `#fff8ee` sul mattone |
| Caratteri | Optima, Candara, Gill Sans, Noto Sans, sans-serif, in quest’ordine. Corpo 14 px con interlinea 1,45, azioni 16, titolo 24, 12 solo per note. Verifica anche l’ultimo carattere disponibile |
| Distanze e angoli | 4 px fra elementi legati, 8 fra comandi, 12 fra gruppi, 16 dentro il pannello. Raggio 4 per tasti, 6 per pulsanti, 8 per legenda, 16 per finestra |
| Profondità e movimento | Ombra breve `0 2px 12px #2b1d1630` sui comandi sospesi, `0 16px 56px #2b1d1688` sulla finestra. Selezione 120 ms, comparsa 250 ms, dissolvenza iniziale 600 ms. Con movimento ridotto mostra subito lo stato finale |

## Pezzi comuni

- **Comando** — tasto del dispositivo e verbo italiano. Al tocco almeno 44 × 44 px utili. Tastiera e controller hanno un contorno da 2 px distanziato di 2 px. Distingui la scelta attiva con un segno.
- **Radio** — dovunque compare il nome di un’emittente (ruota, app Radio, riquadro in alto al cambio di stazione e ogni punto nuovo) c’è anche il suo logo: senza riquadro, con ombra esterna (chiara per i loghi scuri, scura per i chiari), preso con `lib/radio-logo.js`, nessuna emoji 📻 a schermo (se il logo manca resta il nome), sempre in uno spazio suo che non tocca le scritte. Quando cambia un punto, controlla gli altri.
- **Finestra** — titolo e uscita visibili, corpo scorrevole, una sola azione principale. Conferma separata da «Annulla». Restituisci la selezione a chi ha aperto. Esc libera il mouse.
- **Avviso** — in basso a destra sopra gli strumenti di guida (`lib/notify.js`). Salvataggio in alto al centro. Usa `lib/tutorial-modal.js` solo se serve fermarsi. Accompagna i suoni con un esito visibile.
- **Mappa** — posizione e meta prima dei luoghi secondari. Lascia libera la freccia. **Telefono** — intestazione e ritorno comuni alle app.

Italiano anche negli errori e negli aiuti. Evita pannelli annidati, sfumature decorative, bagliori, vetro sfocato, pillole per ogni dato, emoji casuali, stelle riempitive e torri su ogni pulsante.

## Proposte da approvare

Finché l’autore non sceglie, conserva le soluzioni esistenti.

- **Nome in primo piano** — «Bologna in 3D» ovunque, «Grand Theft Bolo» ovunque, oppure titolo e sottotitolo abbinati all’avvio.
- **Caricamento** — targa su carta, veduta di Piazza Maggiore già usata all’ingresso, oppure ritaglio della mappa del gioco.
- **Icone** — segni a tratto come sulle paline oppure sagome piene come sui cartelli. Confrontarle alla misura reale di una fermata sulla minimappa.
- **Aiuto a riposo** — legenda compatta sempre aperta oppure richiamo singolo dopo il primo uso, riapribile.

## Prima di consegnare

Confronta [le foto](piani/ui-review/ANALISI.md) prima e dopo, giorno e notte. Prova mouse, tastiera, solo controller a 1280 × 800 e tocco nei due orientamenti. Verifica 75, 100 e 150% (`lib/ui-scale.js`), nome lungo, errore, ritorno, avviso in guida e movimento ridotto. Documenta le prove e i dubbi.
