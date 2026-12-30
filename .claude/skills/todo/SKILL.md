---
name: todo
description: Aggiunge a TODO.md una voce dettagliata e verificabile a partire da una richiesta libera (descrizione, obiettivi, criticità, file coinvolti, criteri di accettazione, prove). Uso: /todo <testo>. Da usare quando l'autore chiede di segnare in TODO.md un lavoro da fare o di dettagliare una voce esistente.
---

# TODO: dal testo alla voce

Argomento: una richiesta libera dell'autore (es. «i vetri si rompono male», «sistemare i cartelli del sottopasso», «aggiungi…»). Si scrive in italiano, nello stile di `TODO.md`: concreto, breve, senza gergo inutile né marketing.

Questa skill scrive **solo `TODO.md`**: non implementa codice, non apre PR, non aggiorna il changelog, non segna `[x]` né `[~]`, non tocca la sezione «Da fare per PRIMA da Claude» (riservata alla sessione principale).

## 1. Leggi il contesto

- Leggi `AGENTS.md` (regole su `TODO.md` e sul progetto) e `TODO.md`, almeno gli argomenti `##` e le voci che somigliano alla richiesta.
- Se la richiesta tocca missioni, salvataggi, fisica, distruzione, veicoli, luci, livelli o sotterranei, leggi in `CONTRACT.md` le parti pertinenti: le interfacce condivise non si inventano.
- Non serve leggere tutto il progetto: guarda solo ciò che la richiesta tocca.

## 2. Trova i file veri e controlla i doppioni

- Cerca nel codice con `grep`/`glob` i moduli, i simboli e i test realmente coinvolti: cita percorsi che esistono (`layers/…`, `lib/…`, `test/…`, `tools/…`). Se un modulo non esiste o è da creare, scrivilo chiaramente.
- Controlla se la richiesta è già in `TODO.md` (anche con parole diverse): se c'è, **non duplicare**. Aggiorna la voce esistente con i dettagli mancanti e cita le voci collegate con «Vedi anche».
- Controlla le regole del progetto che la richiesta deve rispettare (`AGENTS.md`, `CONTRACT.md`): prestazioni e budget, dislivelli (`geo.floor`/`addStorey`), tutto si rompe, tutto come la strada, crediti obbligatori, dialoghi scritti solo dall'autore, niente pointer lock su Firefox/Zen, modalità e salvataggi separati.

## 3. Scegli dove metterla

- Ogni voce va sotto l'argomento giusto, mai in fondo al file: usa una delle sezioni `##` già esistenti di `TODO.md` (Prossima versione, Da fare per prima, Gameplay, Meccaniche, Missioni, Audio e radio, Grafica, Luoghi ed edifici, Veicoli e traffico, Personaggi e animali, Interfaccia e telefono, Prestazioni e motore, Infrastruttura e pubblicazione, Storico e voci miste). Se nessuna calza, aggiungi una nuova sezione `##` nel punto sensato.
- Aggiungi un blocco `### <Titolo breve> (richiesta del <giorno>/<mese>)` in fondo alla sezione scelta (prima del prossimo `##`). Se esiste già un blocco per la stessa richiesta, aggiungi la riga dentro quel blocco.
- Data: il giorno di oggi, come gli altri (es. «richiesta del 28/12»).

## 4. Scrivi la voce

Dentro il blocco `###`, una riga `- [ ] **<obiettivo in una frase>**: <descrizione>`, poi i dettagli rientrati di 2 spazi:

```markdown
### Titolo breve del lavoro (richiesta del 28/12)

- [ ] **Obiettivo in una frase**: com'è adesso e cosa deve cambiare (2–5 frasi concrete). Se serve, un esempio di ciò che il giocatore vede o fa.

  - **Obiettivi:** elenco puntato di risultati visibili al giocatore o verificabili.
  - **Cosa fare:** i passi tecnici in ordine, se aiutano (non serve se è un fix piccolo).
  - **Criticità e cose da non rompere:** punti fragili trovati nel codice, sistemi esistenti da riusare, regole di `AGENTS.md`/`CONTRACT.md` a rischio, prestazioni (draw call, allocazioni, texture, shader, `discard`), casi limite e modalità (Storia / Gioco Libero / Debug, desktop / touch, Chrome / Firefox).
  - **File da guardare:** `layers/…`, `lib/…` (solo percorsi veri).
  - **Criteri di accettazione:** elenco di comportamenti verificabili, uno per riga (es. «caricando `?zona=…` la console è pulita», «premendo E succede…», «nessun errore in `node test/run.mjs`», «fps invariati o migliori nella scena X»).
  - **Prove:** come si verifica (test esistenti, `tools/vivo.mjs`, `?zona=…`, cosa provare a mano e dove).
  - **Dipendenze / decisioni aperte:** solo se servono (cosa manca dall'autore, altri lavori da cui dipende).
```

Regole:

- I **criteri di accettazione** sono la parte più importante: devono dire *come si vede che è fatto*, senza ambiguità, includendo console pulita e prestazioni quando si toccano layer caldi.
- Scrivi solo ciò che sai dal codice e dalla richiesta: dove tiri a indovinare, mettilo sotto «decisioni aperte» invece di inventare.
- Niente dialoghi, testi di missione o nomi nuovi di personaggi: se servono, metti `[DA SCRIVERE: …]` (i dialoghi li scrive solo l'autore).
- Mantieni lo stile delle voci vicine: frasi brevi, grassetti per le parole chiave, niente tabelle se non servono; una voce piccola resta piccola (non gonfiarla di sezioni vuote).

## 5. Se la richiesta è troppo vaga

Se da «<testo>» non si riesce a capire nemmeno *cosa* deve cambiare (es. «sistemare quella cosa in piazza»), fai all'autore al massimo 2–3 domande brevi e fermati. Se invece l'obiettivo si capisce ma mancano dettagli, scrivi la voce con le assunzioni dichiarate sotto «decisioni aperte» e non bloccare.

## 6. Collegamento al piano release

- `TODO.md` resta il posto dei dettagli (obiettivi, criteri, prove). Il **piano delle release** (`piani/release/*.json` + `ROADMAP.md`) è separato e si gestisce con la skill `/release-plan`.
- Se l'autore dice che la richiesta appartiene a una release futura (es. «mettila nella 0.5.0», «questa è per la 1.0.0»), dopo aver scritto il blocco in `TODO.md` aggiungi o aggiorna **tu** la voce nel piano con `node tools/release-plan.mjs add <versione> "<titolo>" --todo "<titolo del blocco>" --changelog "..."` (o usa la skill `/release-plan`); non duplicare i dettagli tecnici nel JSON e non modificare `ROADMAP.md` a mano. L'autore non deve lanciare comandi da terminale.
- Se non è indicata una release, lascia la voce solo in `TODO.md`: sarà `/release-plan` a portarla in un piano quando l'autore lo decide. Le voci da fare con calma con la community (personaggi, animazioni, interni, contributi) vanno in `post-1.0`, non nelle release normali.
- La release in corso (0.4.3) ha il suo piano in `piani/release/0.4.3.json` per le voci bloccanti ancora aperte o aggiunte in corsa; se l'autore chiede di mettere subito una cosa in questa release, aggiungila lì con `/release-plan` e aggiorna anche `TODO.md`. Le righe già in `CHANGELOG-next.json` restano lì fino a `prepare 0.4.3`.

## Lavori difficili: Spec Kit

Se la voce è un refactor, un sistema nuovo o tocca più moduli, scrivi sotto «Cosa fare» che si parte da `/speckit-specify`: specifica e piano in `specs/<nome>/`, approvati dall'autore prima del codice. I dettagli stanno nella specifica, che la voce richiama senza copiarli. Correzioni e ritocchi restano solo in `TODO.md`.

## 7. Alla fine

Rispondi con poche righe: in quale sezione e sotto quale titolo hai aggiunto la voce, se l'hai collegata a una voce del piano release, quali file hai controllato e le decisioni aperte (se ci sono). La copia in stage (`/private/tmp/bologna-work/stage`) si riallinea quando si pubblica: non modificarla se non richiesto.
