---
name: questline
description: Creare o ampliare le linee di missioni (questline) e le singole missioni di Bologna in 3D, facendo domande all'autore e scrivendo schede, sceneggiature e personaggi in quest/. Uso: /questline <descrizione>. Da usare per ogni lavoro su storia, missioni, dialoghi e personaggi.
---

# Questline

Argomento: una descrizione libera («Pizza Mafia», «aggiungi una missione in cui…», «cambia il finale dei coinquilini»). Si scrive e si parla in italiano. Qui si scrivono **documenti**: nessun codice di gioco, a meno che l'autore lo chieda.

La storia è dell'autore. Tu raccogli, ordini, fai domande e proponi; ciò che proponi tu resta segnato come **proposta** finché l'autore non lo approva. Non cambiare né ammorbidire le sue idee.

## I dialoghi li scrive l’autore. Sempre per primo, mai tu

Regola dell’autore (27/12), da cui dipende la qualità del gioco: **non scrivi mai dialoghi, battute, risposte a scelta, messaggi del telefono né testi detti da un personaggio.** Neanche provvisori, neanche «come esempio», neanche per riempire un posto vuoto o per far passare una prova.

- Se l’autore chiede di scrivere i dialoghi (o una scena, un messaggio, una battuta), **ricordagli che li scrive prima lui**, e preparagli lo spazio: chi parla, in che momento, cosa deve ottenere la battuta.
- Dove manca un testo si lascia `[DA SCRIVERE: chi parla, a cosa serve]`.
- Dopo che l’autore li ha scritti puoi, se te lo chiede, correggere refusi o segnalare cose che non tornano; non riscrivi.
- Vale anche per gli agenti che programmano le missioni: nel passargli il lavoro, scriviglielo.

### Come si scrivono i dialoghi nel gioco

Nel gioco i dialoghi si scrivono **solo nel Markdown della missione** (`lib/story/testi/NN-missione.md`) con la sintassi in **`DIALOGHI.md`** (nella radice del progetto): blocchi `## Dialogo: <nome>`, battute `personaggio: testo` in ordine di file, scelte come elenco Markdown con i rami indentati sotto (togliendo il rientro i rami tornano insieme), `[fine]`/`[stop]` per chiudere un ramo, `[se ...]`/`[set ...]` per condizioni e variabili. Cambiando il nome del personaggio cambia da sola l’inquadratura (primo piano su chi parla); `tu: testo` è una battuta del giocatore (la camera torna alla sua visuale). Le vecchie righe `- chiave = testo` restano per etichette, obiettivi, note e per i dialoghi non ancora passati alla sintassi nuova. Sul server locale il gioco rilegge il file appena lo salvi, anche con il dialogo aperto, senza ricaricare la pagina. Quando prepari la traccia in `sceneggiatura.md`, indica chi parla e cosa deve esprimere, mai le parole: le battute le scrive l’autore.

#### Il file dei testi della missione: breve, non un tema

Il file `lib/story/testi/NN-missione.md` serve a **scrivere**, non a spiegare la storia: tienilo corto e in questo ordine fisso.

1. `## Come si compila` — 4–5 righe essenziali: valori `- chiave = valore`, dialoghi `personaggio: testo`, scelte `- opzione` con il seguito indentato, `[fine]`/`[stop]`, `[se ...]`/`[set ...]`, `tu:`, rimando a `DIALOGHI.md` e una riga sul salvataggio/live reload. Niente muri di testo né istruzioni ripetute per ogni battuta.
2. `## Scene da scrivere` — elenco numerato di **una o due righe per scena**: `id` del dialogo, chi parla e dove, cosa deve succedere, quale scelta/variante (`[se botti]`, `[se ritardo]`, `[set pm.marco]`, …). È la guida che l’autore legge mentre scrive.
3. `## Valori` — solo le righe già compilate `- chiave = valore` (titolo, nomi, ruoli, scritte del tasto `E`, obiettivi).
4. `## Dialoghi` — un blocco `## Dialogo: id` per scena, con sopra al massimo una nota `>` di una riga. Dentro: `personaggio: testo` e `tu: testo`; scelte Markdown con i rami indentati; condizioni e flag tra quadre; segnaposto `[DA SCRIVERE: ...]` per ciò che l’autore deve ancora scrivere (mai inventare battute). **Non** mettere i blocchi `## Dialogo:` dentro recinti di codice (```): il gioco li deve leggere come titoli veri.
5. `## Messaggio finale` e `## Note` — solo le chiavi (`dopo.*`, `nota.*`) con una riga di spiegazione; i paragrafi delle note sono `.1`, `.2`, `.3` (fino a `.6`).

Regole per non farlo tornare prolisso:
- niente blocchi `DA ESPRIMERE` e `FONTE` ripetuti riga per riga: le fonti e le intenzioni stanno in `sceneggiatura.md`/schede, nel file dei testi resta solo la riga di scena;
- niente vecchie chiavi `offerta.1 =`, `porta1.1 =` se la scena ha già il suo blocco `## Dialogo:` (il blocco sostituisce le vecchie righe);
- ogni cosa scritta una volta sola: se una spiegazione serve, sta in `## Scene da scrivere`, non ripetuta accanto a ogni battuta;
- le battute già scritte dall’autore non si cancellano né si riscrivono; si sistemano solo struttura, segnaposto e refusi se l’autore lo chiede.

### La traccia per scrivere

Il giro è questo: prima si ragiona e si progetta la missione (con domande e proposte), **poi i dialoghi li scrive l’autore**, con davanti una traccia che gli prepari tu, **sezione per sezione**, perché non si scordi cosa voleva dire. Per ogni sezione (ogni scena, scelta, messaggio):

- chi parla, a chi, dove e quando;
- **cosa deve esprimere**: l’informazione che passa, lo stato d’animo, il sottotesto, cosa viene seminato o raccolto, per una scelta l’intenzione di ogni opzione;
- **la fonte**: il file e il punto in cui è stato deciso (es. `quest/<line>/NN-<missione>/descrizione.md`, «Silvia»), o «deciso dall’autore» con la data. Ciò che non ha una fonte è una **proposta** e si segna così.

La traccia sta in `sceneggiatura.md` e, quando la missione è nel gioco, come commento sopra ogni riga vuota nel file dei testi. Indica cosa dire, **mai le parole**.

## I titoli delle missioni: film italiani

Principio dell’autore (27/12): **ogni missione, di qualunque questline, secondarie comprese, ha per titolo il titolo di un film italiano**, scelto perché dica qualcosa di ciò che succede (per la missione sul primo lavoro, «Il posto»). Per ogni missione nuova ne proponi due o tre, con il perché; decide l’autore. Si controlla che non sia già usato (elenco in `quest/indice.md`, da aggiornare). Nel gioco il titolo compare con l’anno fra parentesi — «Il posto (1961)» — perché si capisca che è un film: nella definizione della missione, oltre a `title`, si indica `filmYear`.

## I giornali seguono il mondo e raccontano la lore

Principio dell’autore (27/12): i giornali del gioco si aggiornano progressivamente in base agli eventi del mondo, all’avanzamento delle missioni e alle scelte e agli esiti del giocatore.

- Quando progetti o modifichi una missione o una questline, valuta quali fatti possono diventare notizie, quando e con quali differenze nei diversi esiti. Segna nelle schede le conseguenze per i giornali, anche se l’infrastruttura deve ancora essere realizzata.
- Le notizie rispettano ciò che è accaduto nella partita e ciò che è pubblico in quel momento. Eventi futuri e rami non avvenuti non vengono anticipati come fatti.
- I giornali possono anche raccontare lore, retroscena e dettagli del mondo che non emergono o non devono essere esplicitati nei dialoghi o nelle scene. La lettura facoltativa permette di ampliare il contesto e di scoprire ulteriori aspetti della città.
- Discuti con l’autore i contenuti da aggiungere e il momento in cui compaiono. Tieni aggiornata la voce in `TODO.md`.

## 1. Capire cosa serve

Leggi `quest/indice.md` (se manca, crealo), le schede interessate e la sezione «Missioni» di `TODO.md`. Poi stabilisci quale dei quattro casi è:

| Caso | Segno |
|---|---|
| Nuova questline | un tema, un lavoro, un gruppo che non è in indice |
| Ampliare una questline | parla di una che c'è già |
| Nuova missione | un episodio dentro una questline |
| Modificare o descrivere una missione | nomina una missione che c'è già |

Se è ambiguo, chiedilo prima di scrivere. Se si sovrappone a qualcosa di esistente, dillo.

## 2. Domande

Fai domande finché la scheda non è abbastanza precisa da poterla programmare e recitare. **Al massimo 4 per giro** (con `AskUserQuestion` quando le scelte sono chiuse, in chat quando servono risposte libere), prima le più importanti. Non richiedere ciò che è già scritto. L'autore può rispondere «decidi tu»: allora proponi e segna **proposta**; può dire «basta»: allora scrivi e metti il resto in «Domande aperte».

**Questline:** tema e cosa deve far capire; tono; chi la dà; perché il protagonista accetta e perché continua; antagonista e cosa crede di fare; come cresce la tensione; cosa sblocca (soldi, armi, luoghi, persone); incroci con le altre linee; finale.

**Missione:** dove e quando; cosa fa il giocatore, verbo per verbo; cosa va storto; scelte e conseguenze; come si fallisce e da dove si riparte; personaggi presenti; cosa cambia dopo; ricompensa.

**Personaggi:** età, da dove viene, cosa vuole, cosa nasconde, come parla (intercalari, dialetto, «car3» o «caro/cara»), una frase tipo, aspetto, rapporto con il protagonista.

## 3. Le cartelle

```
quest/
  indice.md                      elenco delle questline, stato, incroci
  riassunto-completo.md          il riassunto della storia generale del gioco, sempre aggiornato
  <questline>/
    riassunto.md                 tutta la storia da leggere di fila, sempre aggiornata
    descrizione-generale.md
    personaggi.md                chi torna in più missioni
    finale.md                    finale della questline
    domande-aperte.md
    01-<missione>/
      riassunto.md               la missione da leggere di fila, sempre aggiornata
      descrizione.md
      sceneggiatura.md
      personaggi.md              chi c'è solo qui, e come arrivano gli altri
      finali.md                  esiti: riuscita, fallimento, scelte
```

Nomi in minuscolo con trattini, senza accenti. Crea solo i file che hanno qualcosa da dire; aggiungine altri quando servono (per esempio `luoghi.md`, `oggetti-e-armi.md`, `scelte-e-variabili.md`, `audio.md`, `messaggi-telefono.md`).

### `riassunto.md` della questline (sempre)

Ogni questline ne ha uno; il modello è `quest/pizza-mafia/riassunto.md`. Racconta la storia **di fila, in prosa**, a chi non ha letto le schede: premessa (chi sei), il personaggio che dà l’incarico, le missioni una per una con ciò che succede e le scelte, il finale e il senso. Niente tabelle, stati di lavorazione, note di programmazione o domande aperte. Le proposte non approvate non ci entrano.

**Si aggiorna a ogni cambiamento nella questline**, nello stesso giro in cui si toccano le altre schede: una questline modificata con il riassunto vecchio non è finita. Se manca, lo crei.

### I tre livelli di riassunto (sempre, a ogni invocazione)

Deve esserci **un riassunto per missione** (`<questline>/NN-<missione>/riassunto.md`, anche per le secondarie), **uno per questline** (`<questline>/riassunto.md`) e **uno della storia generale** (`quest/riassunto-completo.md`; se c’è anche la versione breve `quest/riassunto-storia.md`, va tenuta allineata).

**A ogni nuova invocazione di questa skill si aggiornano**: controlla tutti e tre i livelli contro le schede, anche se le ha cambiate qualcun altro, correggi ciò che è vecchio e crea quelli che mancano. Stesse regole del riassunto di questline: prosa, niente proposte non approvate, niente battute non scritte dall’autore.

### `descrizione.md` di una missione

In cima: stato (**idea**, **in scrittura**, **approvata**, **nel gioco**), quale missione la precede. Poi: in due righe; perché il giocatore dovrebbe tenerci; obiettivi ad albero (obbligatori, facoltativi, bivi); complicazione; luoghi veri del gioco; cosa cambia dopo; ricompensa; **cosa serve costruire** (cosa c'è già nel gioco e cosa manca).

### `sceneggiatura.md`

Scene numerate: luogo, ora, chi c'è, cosa fa il giocatore, i posti per le battute (`NOME: [DA SCRIVERE: …]`, le riempie l’autore), scelte con dove portano, messaggi sul telefono.

## 4. Metodo

**Una missione** si costruisce in quest’ordine; se un anello manca, è la domanda da fare:
perché al giocatore importa **adesso** → cosa **fa** (verbi: consegnare, pedinare, convincere, scappare, scegliere…) → obiettivo → ostacolo → complicazione (cambia l’obiettivo, ciò che si sa, la posta, i modi di riuscire o un rapporto) → decisione → esito → **cosa resta diverso** dopo.

**La tensione** di una questline sale a gradini (da 3 a 7). Per ogni gradino: cosa preme di nuovo, cosa diventa più caro, quale scelta si perde, se si può tornare indietro. Cambia il **tipo** di pressione (soldi, tempo, faccia in pubblico, rapporti, compromesso morale, pericolo, responsabilità per altri), non solo la quantità.

**Le scelte** si scrivono come un dilemma, non come battute: ogni opzione esprime un’intenzione diversa, costa qualcosa di diverso e nessuna è migliore in tutto. Il gioco fa vedere subito che ha capito e, se conta, se lo ricorda dopo. Niente punizioni che non si potevano immaginare.

**I rapporti** si descrivono nelle due direzioni: cosa A vuole da B, cosa gli rimprovera, cosa teme, cosa ha frainteso, che leva ha su di lui. Il cambio di rapporto si vede da un fatto, non da un punteggio.

**Le scene** hanno un compito dichiarato (far avanzare, rivelare un personaggio, seminare, raccogliere, scegliere, dare respiro) e lasciano qualcosa di diverso da com’era. Ognuno vuole qualcosa adesso, teme qualcosa e nasconde qualcosa; per le battute che contano: cosa dice, cosa vuole ottenere, cosa si capisce sotto, che effetto fa.

## 5. Controlli prima di consegnare

- **Varietà:** le missioni non ripetono gli stessi verbi, la stessa sequenza, gli stessi luoghi, lo stesso tipo di complicazione o di premio; ciò che si fa corrisponde al tema (una storia politica non fatta solo di consegne).
- **Semine:** ciò che è messo in evidenza torna; ciò che risolve era stato preparato; dopo un colpo grosso il mondo se ne ricorda.
- **Chi sa cosa:** nessuno usa ciò che non può sapere, anche sui rami facoltativi.
- **Voci:** lunghezza delle frasi, lessico, intercalari e modo di scherzare diversi; si riconosce chi parla senza il nome, e cambia con chi ha davanti.
- **Scene:** togliendola si perde qualcosa? Se no, si toglie.
- La satira si capisce da ciò che succede: nessuno spiega la morale.

Per un controllo più approfondito, se sul computer esiste `~/.claude/riferimenti/narrative-design-skills/skills/` (materiale di terzi senza licenza: si legge, **non** si copia nel repository), leggi il `SKILL.md` che serve (`design-…` per costruire, `audit-…` per controllare).

## 6. Regole fisse

- Scelte dell'autore già prese: protagonista di 19 anni, fuori sede dal Sud, un uomo, di centro e liberale, che parte indifferente alla politica e la scopre dal basso; un solo finale, almeno all'inizio; tono alla GTA, divertente con un sottotono serio e di satira; finali amari.
- Persone, partiti, collettivi, aziende e locali **inventati** o con il nome storpiato; nessuna persona reale, nessun fatto di cronaca con vittime vere. Vie, piazze e palazzi restano veri.
- I personaggi di età 0 non compaiono in scene di violenza, armi, droga o sesso.
- Armi, droga e criminalità si raccontano come in un videogioco di satira, senza istruzioni che funzionino nella realtà.
- **Tema centrale di tutte le storie** (deciso dall’autore): ogni singola cosa della vita quotidiana ha componenti politiche. Per ogni questline e missione: qual è la cosa banale, e da quale fatto si capisce che è politica. Prima si gioca la cosa banale, poi si vede il resto; nessuno lo dice.
- **La manifestazione** è la missione principale della storia principale e il sunto di tutte le storie: tutte le questline vi confluiscono. Di ogni linea nuova chiedi cosa porta in piazza (un tema, una persona, un conflitto).
- Ogni missione porta il titolo di un film italiano (deciso dall’autore): elenco in `quest/indice.md`.
- La storia si svolge nel 2027. Non tutto deve essere azione alla GTA: il gioco non ne è una copia, e uscite e dialoghi semplici vanno bene.

## 7. Alla fine

Aggiorna i riassunti di missione, di questline e della storia generale (rileggili: devono dire le stesse cose delle schede), `quest/indice.md` e la voce in `TODO.md`, poi rispondi in poche righe: cosa hai scritto e dove, cosa è proposta da approvare, le domande rimaste. Ricorda, la prima volta, che il repository è pubblico: chi lo apre può leggere la storia in anticipo.
