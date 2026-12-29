# Costituzione di Bologna in 3D

Qui ci sono solo i principi che bloccano un piano se violati. I dettagli stanno in `AGENTS.md`
e `CONTRACT.md`, che restano la fonte e non vanno copiati nelle specifiche.

## Core Principles

### I. Tutto come la strada
Ogni luogo, dentro, fuori e sottoterra, DEVE essere fisico e distruttibile, senza muri
invisibili, oggetti sospesi o cadute nel vuoto.

### II. Una sola fonte, la regola prima del caso
Ciò che si vede e ciò che è solido DEVONO derivare dagli stessi dati. Un bug si corregge nel
punto comune. Un luogo nuovo DEVE funzionare senza registrazioni a mano.

### III. Prestazioni misurate
Il piano DEVE dichiarare il costo previsto, e si misura prima e dopo nella stessa sessione.
Niente allocazioni per frame, nuove luci con ombre o `discard` sui materiali grandi.

### IV. Verificato nel gioco
Un test verde non basta: si DEVE provare nel gioco vero, da ogni lato, su ogni piano e sui casi
difficili, guardando le immagini.

### V. Pezzi piccoli
Ogni passo DEVE potersi provare e annullare da solo, per capire cosa ha rotto cosa.

### VI. Le scelte sono dell'autore
Specifica e piano DEVONO essere approvati dall'autore prima di scrivere codice. Dialoghi e
storia li scrive solo l'autore, segnaposto compresi.

### VII. Autonomo e pulito
Niente risorse remote a runtime, salvo le eccezioni di `AGENTS.md` (meme e radio). Ogni asset o
libreria DEVE avere una licenza che permette la redistribuzione e il suo credito.

### VIII. A ciascun agente il suo lavoro
- **Claude**: lavori complicati, cose 3D e creazione di luoghi, con la skill di progetto adatta.
- **GPT Astra**: revisore e analisi profonde.
- **DeepSeek su OpenCode** (consigliato): esecutore di task semplici, o lunghi ma ben definiti,
  anche divisi tra subagent.

Nel file dei task, ogni task DEVE indicare l'agente consigliato. Un task va a un esecutore solo
se ha file, risultato atteso e prova già scritti.

### IX. Prima si decide come lavorare
Per ogni task, anche piccolo, il primo passo DEVE essere valutare quali modelli usare, come
dividere il lavoro e quale workflow seguire (diretto o Spec Kit). La scelta si dichiara prima
di cominciare.

### X. I progressi del giocatore non si perdono
Una modifica ai salvataggi o alle missioni DEVE continuare a leggere quelli vecchi.

### XI. Niente di brutto o improvvisato
Grafica di qualità, senza modellini rozzi, comparse o sparizioni a vista. I luoghi veri sono
fedeli alla realtà, verificata prima di costruirli.

### XII. Il gioco non decide per il giocatore
Impostazioni grafiche e opzioni non cambiano mai da sole.

### XIII. Un guasto non ferma la mappa
Se un layer «vivo» fallisce, il resto DEVE continuare a funzionare.

### XIV. Autori umani
Nel gioco NON DEVONO MAI entrare modelli 3D, veicoli, musica o suoni generati da IA. Quando è
possibile si preferisce sempre l'opera di un autore umano: modelli, suoni o progetti scaricati
con una licenza che ne permette il riuso, prima di farne di nuovi.

## Quando si usa il flusso

Refactor, sistemi nuovi e lavori che toccano più moduli. Correzioni e ritocchi passano solo da
`TODO.md`.

## Flusso e approvazioni

`TODO.md` → specifica (approvata) → piano (approvato) → task → implementazione → revisione →
prova nel gioco. I dettagli vivono nella specifica, che `TODO.md` richiama; il piano delle
release tiene solo stato e riga di changelog. Branch, changelog e release seguono `AGENTS.md`.

## Governance

Si cambia solo con l'approvazione dell'autore. Versione semantica: MAJOR se un principio viene
tolto o ribaltato, MINOR se se ne aggiunge o amplia uno, PATCH per i chiarimenti. Ogni piano e
ogni revisione controllano il rispetto dei principi.

**Version**: 1.0.0 | **Ratified**: 2026-12-29 | **Last Amended**: 2026-12-29
