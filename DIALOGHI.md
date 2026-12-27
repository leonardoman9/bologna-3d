# Dialoghi delle missioni: sintassi nel Markdown

I dialoghi delle missioni si scrivono **solo nel file dei testi della missione** (`lib/story/testi/NN-missione.md`).
Ogni dialogo è un blocco che comincia con:

```md
## Dialogo: offerta
```

`offerta` è il nome del dialogo usato dalla missione (`dialog: 'offerta'`). Il blocco finisce alla riga di titolo
successiva (un altro `## Dialogo: ...` o qualsiasi altro titolo Markdown). Fuori dai blocchi `## Dialogo: ...` valgono
le vecchie righe `- chiave = testo` per titolo, nomi, obiettivi, scritte del tasto `E`, note e messaggi; dentro il blocco
si scrive solo il copione qui sotto.

## Battute

Una riga `personaggio: testo` è una battuta di quel personaggio:

```md
marco: Ehi, tu. Cerchi lavoro?
marco: Sono Marco Mafia, il titolare.
silvia: Ciao, sono Silvia.
marco: Ti va un giro di tre consegne?
```

- L’ordine delle battute è quello delle righe nel file.
- **Quando cambia il nome, cambia l’inquadratura**: `marco:` mette la camera in primo piano su Marco, `silvia:` su
  Silvia, poi di nuovo `marco:` torna su Marco. Due righe consecutive dello stesso personaggio non cambiano inquadratura.
- `marco` e `silvia` sono i personaggi con un modello e un volto propri (quelli della storia).
- Un altro nome, per esempio `studentessa`, `studente`, `cliente`, `personaggio1`, usa la persona presente in quella
  scena (quella del posto dell’obiettivo). Se in una scena ci sono più persone generiche con nomi diversi, vanno
  dichiarate nella definizione della missione con `person: { name: 'personaggio1', ... }`; altrimenti la camera usa la
  persona di riferimento del posto.
- **`tu: testo`** (oppure `io: testo`) è una battuta del giocatore: la camera torna alla visuale in prima persona e
  nessun altro muove la bocca.
- Una battuta vuota (`marco:`) mostra `[DA SCRIVERE: nome.rigaN]` finché non la scrivi.

## Scelte, rami e ritorno

Una scelta è un normale elenco Markdown: le righe `- Testo dell’opzione` mostrano i pulsanti di scelta. Le righe
**indentate** sotto un’opzione sono il seguito di quella scelta. Togliendo il rientro, i rami si ricongiungono al seguito
comune:

```md
marco: Ti va il giro?

- Sì, ci sto
  marco: Perfetto, parti da qui.
- No, per ora
  marco: Va bene, ripensaci.

marco: Comunque, buona giornata.
```

Qui `marco: Comunque, buona giornata.` si vede dopo entrambe le scelte, perché è fuori dal rientro.

Le scelte si possono annidare:

```md
marco: Da dove partiamo?

- Via Zamboni
  marco: Bene.
  - Prima la studentessa
    marco: Parti da lì.
  - Prima Strada Maggiore
    marco: Parti da lì.
  marco: E non fare tardi.
- Strada Maggiore
  marco: Parti da Strada Maggiore.
- Via Torleone
  marco: Parti da Torleone.

marco: Ci vediamo qui alle 13.
```

`marco: E non fare tardi.` (rientro di 2 spazi) si vede dopo le due sotto-scelte di Via Zamboni; l’ultima battuta
(rientro 0) dopo tutte le scelte. L’indentazione può usare 2 o 4 spazi (o tab), basta essere costanti nello stesso ramo.

## Chiudere un ramo: `[fine]` e `[stop]`

- `[fine]` chiude la conversazione come riuscita.
- `[stop]` la chiude come rifiuto (l’obiettivo o l’offerta restano dove erano).

Si possono mettere in due modi:

```md
- No, per ora [stop]
```

(chiude subito l’opzione, senza seguito) oppure su una riga da sola alla fine di un ramo:

```md
- Sì, ci sto
  marco: Perfetto.
  marco: Buon lavoro.
  [fine]
- No, per ora
  marco: Va bene, ripensaci.
  [stop]

marco: Comunque, buona giornata.
```

Un’opzione senza `[fine]`/`[stop]`, finito il suo ramo, continua con la riga fuori dal rientro (o chiude come riuscita se
non c’è altro). Un ramo che finisce con `[stop]`/`[fine]` salta invece il seguito comune.

## Condizioni e variabili: `[se ...]`, `[set ...]`

Servono per le battute che compaiono solo in certe situazioni e per ricordare una scelta.

- `[se nome]` prima della battuta o dell’opzione: compare solo se `nome` è vero. `[se !nome]` se è falso. Più condizioni
  vanno separate da virgola (`[se a, b]` = tutte vere).
- `[set nome]` alla fine di una battuta o di un’opzione: quando viene superata, salva `nome = true`. `[set nome=valore]`
  salva un valore (testo, numero, `true`/`false`).
- I nomi `botti` e `ritardo` sono già collegati alle condizioni della missione 1 (cartoni ammaccati e consegna in
  ritardo); gli altri nomi sono variabili salvate nelle scelte del giocatore.

```md
[se ritardo] studentessa: Scusa, è arrivata tardi.
marco: Ti è andata bene?
- Sì [set fortunato]
  marco: Meglio così.
- No
  marco: Pazienza.
[se fortunato] marco: Allora festeggiamo.
```

## Commenti e note

Dentro un blocco `## Dialogo: ...` le righe che cominciano con `>` e le righe vuote sono commenti per chi scrive: il
gioco le ignora. Fuori dai blocchi valgono le note e le righe `- chiave = testo` come sempre.

## Come viene letto e aggiornato

- Il file viene letto all’avvio e **sul server locale (`tools/serve.py`) riletto da solo** appena salvi: dialoghi, nomi,
  obiettivi e note si aggiornano senza ricaricare la pagina. Altrove (sito pubblicato) si ricarica la pagina.
- **Anche un dialogo già aperto segue il file**: se salvi mentre una battuta è sullo schermo e ne cambi il testo, la
  battuta si aggiorna; se aggiungi una riga dopo quella in corso, premendo `E`/Continua compare subito senza chiudere e
  riaprire il dialogo.
- Se un dialogo ha un blocco `## Dialogo: <nome>`, quel blocco sostituisce le vecchie righe numerate; se non c’è, la
  missione continua a usare le vecchie `offerta.1 = ...` e così via. Un dialogo nuovo basta scriverlo qui (e
  riferirlo con `dialog: 'nome'` nella definizione della missione).
- Le battute le scrive sempre l’autore: vedi la skill `questline`. Gli agenti preparano spazi e struttura, non inventano
  battute.
