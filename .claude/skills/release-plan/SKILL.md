---
name: release-plan
description: Gestisce il piano delle release future (piani/release/*.json e ROADMAP.md) e i changelog target: aggiunge voci, le segna fatte, sposta quelle che slittano alla release dopo, prepara una release e controlla che il piano sia coerente. Uso: /release-plan <testo>. Da usare quando l'autore parla di release future, roadmap, changelog target, 0.5.0/0.6.0/1.0.0, o quando una voce del TODO deve entrare o slittare in una release.
---

# Release plan: dalle voci al traguardo

Argomento: una richiesta dell'autore sul piano delle release future (es. «metti questa cosa nella 0.5.0», «questa slitta alla 0.6.0», «prepariamo la 0.5.0», «controlla il piano»).

Questa skill gestisce **`piani/release/*.json`**, **`ROADMAP.md`** e i comandi di **`tools/release-plan.mjs`**. Non riscrive il codice del gioco, non aggiorna `TODO.md` al posto della skill `/todo`, non apre PR e non pubblica release da sola. Lavora in italiano, con lo stile del progetto.

**L'autore non usa il terminale:** fa richieste in italiano naturale (es. «metti questa voce nella 0.5.0», «segna fatta quella voce», «questa slitta alla 0.6.0», «prepara la 0.5.0»). I comandi qui sotto li esegue **l'agente**, che poi aggiorna i file, lancia i controlli e riferisce in poche righe cosa ha fatto. L'autore non deve copiare né lanciare `node ...`.

## Regole d'oro

- **`piani/release/*.json` è la fonte di verità del piano**, `ROADMAP.md` è generato: non modificare `ROADMAP.md` a mano, corri sempre `node tools/release-plan.mjs render`.
- **Le voci non si cancellano mai.** Se una voce non entra più nella release prevista si sposta con `move <id> <versione>`: resta nel diff e ricompare nella release successiva. Una voce già `done` non si sposta; se serve, se ne aggiunge una nuova per il seguito.
- **Un piano `released` non si modifica più**: è storico. Per aggiungere qualcosa dopo si usa il piano successivo.
- **Le voci `post-1.0` non bloccano nessuna release**: sono il parcheggio per personaggi/animazioni, interni e contributi della community, da fare con calma. Non metterle in 0.5.0/0.6.0/1.0.0 se non è l'autore a chiederlo.
- **Una voce `done` deve avere la sua riga `changelog`**, scritta per chi giocherà, in italiano, senza spoiler di missioni (vedi `AGENTS.md`): è quella che finirà nella versione.
- **La release in corso (0.4.3) ha il suo piano in `piani/release/0.4.3.json`** per le voci bloccanti ancora aperte o aggiunte in corsa (es. `dev-speckit-skills`); le righe già presenti in `CHANGELOG-next.json` restano lì e `prepare 0.4.3` le unisce alle righe delle voci `done`. I dettagli e le priorità di ogni release restano anche in `TODO.md`.
- Il piano machine-readable delle release future parte dalla 0.4.3; non aggiungere versioni nuove a `piani/release/` senza richiesta esplicita dell'autore.
- Prima di consegnare: `node tools/release-plan.mjs check` e `node test/release-plan.mjs` verdi. Se tocchi anche `TODO.md`, segui la skill `/todo`.

## 1. Leggi il contesto

- Leggi `AGENTS.md` (regole su TODO, changelog, PR e crediti), `TODO.md` (almeno le sezioni collegate), `ROADMAP.md`, i file `piani/release/*.json` esistenti e `tools/release-plan.mjs`.
- Guarda `CHANGELOG-next.json`, `CHANGELOG.json` e `tools/changelog.mjs` per capire a che punto è la release in corso.
- Se la richiesta tocca una voce già nel piano, **non duplicarla**: aggiorna quella.

## 2. Scegli il comando giusto

Tutti i comandi si lanciano dalla radice del repo. Per il significato completo: `node tools/release-plan.mjs --help`.

### Aggiungere una voce a una release
```sh
node tools/release-plan.mjs add 0.5.0 "Titolo breve della voce" \
  --area grafica --kind feature \
  --todo "Titolo del blocco in TODO.md" \
  --changelog "Riga per il changelog della 0.5.0"
```
- `--kind`: `feature` (cosa nuova) o `fix` (cosa corretta), come nel changelog.
- `--area`: `grafica`, `veicoli`, `città`, `personaggi`, `interni`, `comunità`, `rilascio`, ecc.
- `--todo`: il titolo del blocco `###` di `TODO.md` (se il lavoro non è ancora in TODO, prima crea la voce con `/todo`).
- `--changelog`: puoi lasciarlo vuoto finché la voce non è finita, ma è meglio scriverlo subito.
- `--nonblocking`: solo per voci che non devono impedire la release; normalmente non serve.
- Se il piano della versione non esiste, crea prima `piani/release/<versione>.json` con la struttura di quelli esistenti e poi lancia `render`.

### Segnare una voce come finita
```sh
node tools/release-plan.mjs done <id> --changelog "Riga definitiva per il changelog"
```
La voce deve essere già unita in `develop` e verificata secondo i criteri del TODO. Se il lavoro è solo in stage o non ancora verificato, **non** segnarla `done`: aggiornala con `/todo` o usa `in-progress` modificando il JSON con cautela, oppure lasciala `todo`.

### Spostare una voce alla release dopo
```sh
node tools/release-plan.mjs move <id> 0.6.0 --reason "Serve più tempo / dipende da ..."
```
Non cancella la voce: la aggiunge alla release destinazione con `movedFrom` e il motivo in `note`. La release di partenza non è più bloccata da quella voce.

### Preparare una release
```sh
node tools/release-plan.mjs check
node tools/release-plan.mjs prepare 0.5.0
```
`prepare` controlla che tutte le voci bloccanti siano `done` e che i piani precedenti siano `released`/`cancelled`, unisce le righe già presenti in `CHANGELOG-next.json` con quelle delle voci `done` e chiama `tools/changelog.mjs --release --version <versione> ...`; poi marca il piano `released`. Dopo: commit, push, PR verso `main`, verifica del check su `main`.

### Controllare e generare
```sh
node tools/release-plan.mjs render   # rigenera ROADMAP.md dopo ogni modifica ai JSON
node tools/release-plan.mjs check    # valida piani e ROADMAP.md
node tools/release-plan.mjs list     # elenco leggibile delle voci
node tools/release-plan.mjs --check <base> <head> develop|main   # usato da hook e Action
node test/release-plan.mjs           # test del tool
```

**Lavori fatti con Spec Kit:** la voce del piano tiene solo stato e riga di changelog; specifica e task stanno in `specs/<nome>/`. Si segna `done` dopo la verifica; i task rimandati si spostano in un'altra voce e si dichiarano in `tasks.md`.

## 3. Cosa NON deve fare il controllo automatico

- Non modifica da solo i file: gli hook e la GitHub Action eseguono solo `--check`.
- Su `develop`: rifiuta un piano già rilasciato modificato, rifiuta una voce sparita senza essere spostata in un altro piano, rifiuta JSON/ROADMAP incoerenti.
- Su `main`: rifiuta una release nuova (>= 0.5.0) senza piano, con voci bloccanti aperte, con voci `done` senza la loro riga nel changelog, con piani precedenti non ancora rilasciati o annullati, o con `ROADMAP.md` non aggiornato.
- Se il push a `develop` contiene solo modifiche a piano/TODO/documentazione, **il hook del changelog richiede comunque una riga nuova in `CHANGELOG-next.json`**: aggiungila con `node tools/changelog.mjs --next --fix "Aggiornato il piano delle release"` o simile, senza inventare feature.

## 4. Alla fine

Esegui tu `render`, `check` e `node test/release-plan.mjs`; non chiedere all'autore di lanciare comandi. Rispondi con poche righe: quale versione hai toccato, quali voci hai aggiunto/spostato/segnato `done`, se i controlli sono passati e quali decisioni restano aperte. Non modificare `TODO.md` se non richiesto: se serve una voce nuova, ricorda di usare `/todo`.
