---
name: questline
description: Creare o ampliare le linee di missioni (questline) e le singole missioni di Bologna in 3D, facendo domande all'autore e scrivendo schede, sceneggiature e personaggi in quest/. Uso: /questline <descrizione>. Da usare per ogni lavoro su storia, missioni, dialoghi e personaggi.
---

# Questline

Argomento: una descrizione libera («Pizza Mafia», «aggiungi una missione in cui…», «cambia il finale dei coinquilini»). Si scrive e si parla in italiano. Qui si scrivono **documenti**: nessun codice di gioco, a meno che l'autore lo chieda.

La storia è dell'autore. Tu raccogli, ordini, fai domande e proponi; ciò che proponi tu resta segnato come **proposta** finché l'autore non lo approva. Non cambiare né ammorbidire le sue idee.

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
  <questline>/
    descrizione-generale.md
    personaggi.md                chi torna in più missioni
    finale.md                    finale della questline
    domande-aperte.md
    01-<missione>/
      descrizione.md
      sceneggiatura.md
      personaggi.md              chi c'è solo qui, e come arrivano gli altri
      finali.md                  esiti: riuscita, fallimento, scelte
```

Nomi in minuscolo con trattini, senza accenti. Crea solo i file che hanno qualcosa da dire; aggiungine altri quando servono (per esempio `luoghi.md`, `oggetti-e-armi.md`, `scelte-e-variabili.md`, `audio.md`, `messaggi-telefono.md`).

### `descrizione.md` di una missione

In cima: stato (**idea**, **in scrittura**, **approvata**, **nel gioco**), quale missione la precede. Poi: in due righe; perché il giocatore dovrebbe tenerci; obiettivi ad albero (obbligatori, facoltativi, bivi); complicazione; luoghi veri del gioco; cosa cambia dopo; ricompensa; **cosa serve costruire** (cosa c'è già nel gioco e cosa manca).

### `sceneggiatura.md`

Scene numerate: luogo, ora, chi c'è, cosa fa il giocatore, battute (`NOME: battuta`), scelte con dove portano, messaggi sul telefono. Battute brevi, si leggono a schermo mentre si gioca.

## 4. Controlli prima di consegnare

- Il giocatore **fa** qualcosa: non è solo andare da un punto a un altro ad ascoltare.
- Dentro la questline le missioni non si somigliano, e la tensione sale (costo, rischio, cose che non si possono più disfare), non solo il rumore.
- Ogni cosa seminata viene raccolta; nessun personaggio sa ciò che non può sapere.
- La satira si capisce da ciò che succede: nessuno spiega la morale.
- Ogni voce dei personaggi si riconosce senza leggere il nome.

## 5. Regole fisse

- Scelte dell'autore già prese: protagonista di 19 anni, fuori sede dal Sud, senza genere («car3»), parte indifferente alla politica e la scopre dal basso; un solo finale, almeno all'inizio; tono alla GTA, divertente con un sottotono serio e di satira; finali amari.
- Persone, partiti, collettivi, aziende e locali **inventati** o con il nome storpiato; nessuna persona reale, nessun fatto di cronaca con vittime vere. Vie, piazze e palazzi restano veri.
- I personaggi di età 0 non compaiono in scene di violenza, armi, droga o sesso.
- Armi, droga e criminalità si raccontano come in un videogioco di satira, senza istruzioni che funzionino nella realtà.

## 6. Alla fine

Aggiorna `quest/indice.md` e la voce in `TODO.md`, poi rispondi in poche righe: cosa hai scritto e dove, cosa è proposta da approvare, le domande rimaste. Ricorda, la prima volta, che il repository è pubblico: chi lo apre può leggere la storia in anticipo.
