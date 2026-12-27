---
name: crea-arma
description: Progetta, integra e verifica un'arma utilizzabile in Bologna in 3D, con modello, meccaniche, effetti e interazioni coerenti con il gioco.
---

# Crea arma per Bologna in 3D

Usa questa skill quando l'utente chiede di aggiungere o sviluppare un'arma nel gioco. Segui AGENTS.md e leggi nell'ordine TODO.md, README.md, NOTES.md e CONTRACT.md; aggiorna il TODO prima del lavoro. Le istruzioni dell'utente prevalgono sulle scelte predefinite qui sotto. Non creare un gioco separato né sostituire i sistemi esistenti.

## Progetto e modello

- Definisci tipo, aspetto, funzionamento, comandi, disponibilità e, se pertinenti, munizioni, capacità e ricarica. Se mancano dettagli, scegli una soluzione coerente e dichiarala; chiedi solo quando la scelta è indispensabile o l'utente vuole approvarla.
- Esamina l'implementazione attuale, in particolare `layers/weapons.js`, le armi esistenti, l'inventario, la ruota e gli eventi di impatto descritti in CONTRACT.md. Integra l'arma attraverso le interfacce effettivamente presenti, senza duplicare la logica.
- Se serve un modello, usa `threejs-assets` e `threejs-model-inspect`; usa `threejs-model-fix`, `threejs-model-optimize` e `threejs-model-animate` quando pertinenti. Scegli un asset di qualità con licenza che consenta la redistribuzione secondo AGENTS.md, verifica fonte e licenza del singolo asset e delle texture e registra autore, URL, licenza e modifiche nei crediti richiesti. Salva gli asset localmente; niente asset remoti a runtime. Se un modello adatto non è reperibile, riferisci il limite senza inventare provenienza o licenza.
- Valuta visivamente più modelli candidati: per un’arma realistica scegli un modello dettagliato e credibile anche visto da vicino in prima persona. Non accontentarti di un asset mediocre solo perché la licenza è adatta; se non trovi un modello adeguato e ridistribuibile, segnala il limite.
- Per caratteristiche dichiarate realistiche, verifica quelle del modello scelto da fonti attendibili. Se non verificabili, esplicita l'assunzione. L'arma non deve diventare disponibile o usare munizioni infinite salvo richiesta o convenzioni del gioco.

## Implementazione

- Usa `threejs-gameplay-systems` e `design-action-combat` quando utili per tempi, input, collisioni e riscontro. Collega l'arma a inventario e ruota secondo la richiesta e il contratto. Definisci chiaramente sparo o attacco, cadenza, capacità, ricarica e indicazioni a schermo quando pertinenti.
- Per le armi da fuoco prevedi la mira tenendo premuto il tasto destro: allinea realmente tacca e mirino al centro della visuale, con transizione fluida e visuale coerente; al rilascio torna alla posa normale. Non interferire con il calcio a mani nude; interrompi la mira quando l’arma non è utilizzabile e prevedi un comando touch equivalente.
- Gestisci input ripetuti, munizioni esaurite, cambio arma, pausa, utilizzo in veicolo e mani occupate secondo il comportamento già previsto dal gioco; verifica che ricarica e attacchi non producano duplicazioni o stati bloccati.
- Prima di animare ricarica, sparo e impugnatura cerca online modelli e animazioni già realizzati e royalty-free, verificando per ciascuno licenza di redistribuzione, compatibilità con modello, rig e mani, e crediti. Preferisci clip adatte e di buona qualità; ispezionale e provale nel gioco. Usa animazioni procedurali solo se la ricerca non trova una soluzione adatta, e dichiarane il limite: una semplice rotazione dell’arma o del tamburo non basta a rappresentare una ricarica credibile.
- Prevedi una posa e un’animazione di corsa riconoscibili, con transizioni coerenti verso mira, sparo e ricarica. Le mani devono impugnare davvero l’arma e restare ancorate alle impugnature durante i movimenti; verifica visivamente polsi, dita e compenetrazioni.
- Aggiungi posa e animazioni appropriate, rinculo e feedback per sparo, impatto e ricarica quando pertinenti. Usa `threejs-model-animate` per clip esistenti; crea movimenti procedurali se necessario. Per effetti visivi consulta `threejs-aaa-vfx-builder` quando pertinente, adattando complessità e tecnologia al progetto. Usa registrazioni locali royalty-free con licenza che consenta la redistribuzione e crediti verificati. Per lo sparo cerca più varianti adatte e alternale quando disponibili; prevedi anche suoni di ricarica e arma scarica pertinenti. Verifica che il sistema audio li carichi e li riproduca davvero nel gioco, anche dopo lo sblocco audio del browser; ascoltali quando possibile e segnala eventuali prove d’ascolto non eseguite.
- Le armi devono danneggiare anche i veicoli in base al punto e al tipo di colpo: carrozzeria, vetri e ruote devono poter essere colpiti e, quando appropriato, rompersi o perdere funzionalità. Usa e amplia i sistemi condivisi di danno e fisica; distingui i componenti effettivamente colpiti, mantieni coerenti disegno, collisioni e guida e non distruggere indiscriminatamente il veicolo. Verifica danno progressivo, rottura dei vetri, danno alle ruote e conseguenze sul movimento.
- Le armi devono poter colpire e danneggiare anche conducenti e passeggeri nei veicoli quando la traiettoria raggiunge la persona: considera posizione, vetri e carrozzeria come ostacoli effettivi, evitando danni attraverso parti solide. Rispetta le protezioni esistenti, incluse quelle dei bambini e dei luoghi protetti; verifica sia un colpo che raggiunge un occupante sia un colpo fermato dal veicolo.
- Integra le reazioni alle categorie pertinenti: persone, veicoli, oggetti fisici, arredi, elementi della strada ed edifici. Rispetta protezioni, interfacce di danno e fisica, convenzioni degli interni e budget in CONTRACT.md. Non introdurre danni o distruzione non supportati senza implementare e verificare la relativa integrazione.
- Considera anche gli animali presenti nel gioco, inclusi piccioni e cani: verifica che il proiettile li colpisca solo lungo la traiettoria e attivi le loro reazioni esistenti. Per un revolver scarico verifica un clic meccanico udibile a ogni pressione compatibile con la cadenza dell'arma.
- Controlla visivamente nel gioco scala, impugnatura, orientamento, altezza e posizione dell’arma sia a riposo sia in mira: deve essere ben visibile senza coprire il bersaglio e il mirino deve coincidere con il punto colpito. Verifica anche animazione e leggibilità degli effetti. Limita luci, particelle, suoni simultanei e allocazioni; rispetta le prestazioni e le dipendenze del progetto.

## Mani, braccia e presa (requisiti emersi con la Magnum)

- Le braccia sono quelle del giocatore: stessa pelle e stessa manica (`#b98666` e `#354151` in `lib/fp-kit.js`), non guanti militari o mani di un altro personaggio. Se il modello di braccia trovato ha altri colori, ricolora per vertici in base ai pesi dello scheletro (pelle sulle ossa di mano e dita, stoffa sul resto).
- Mani curate: un po' di ombra fissa (occlusione) nelle pieghe, pelle più calda e chiara su nocche e polpastrelli, luce propria con bordo caldo e luce morbida dall'alto, perché le forme si leggano di giorno, col cielo coperto e di notte.
- Tenuta a una mano senza mira, a due mani in mira, con transizioni fluide. Posizione normale né troppo alta né troppo bassa: l'arma si vede bene, il fianco è leggibile e non copre il bersaglio.
- L'arma è **figlia dell'osso della mano destra**, non un oggetto che le segue: così non può mai sfasarsi. La mano sinistra segue la clip della presa a due mani oppure una cinematica inversa a due ossa verso un punto dato; il polso sinistro va orientato (dita e palmo) secondo la fase della ricarica.
- Non fidarti delle dita di un'animazione fatta per un'altra arma: pose le dita osso per osso attorno al manico del modello. Metodo che ha funzionato: scegli i punti dove devono stare le punte (indice sul grilletto, medio, anulare e mignolo sul fronte del manico, pollice sul telaio), poi cerca per ogni dito gli angoli delle falangi che li raggiungono (ricerca a coordinate) e posiziona l'arma nel palmo in modo che l'errore sia minimo. Verifica da sinistra, destra, sopra e davanti che le dita tocchino il legno e non lo attraversino.
- Corsa a una mano: di traverso sul petto, muso a sinistra, con oscillazione orizzontale come il bazooka (`lib/weapon-bazooka.js`). Il braccio non si deve "spezzare" né staccare dalla spalla: niente monconi o bordi tagliati in vista, e la spalla non deve comparire nell'inquadratura.
- Ancoraggio: in ogni stato (riposo, mira, corsa, cammino, ricarica, dopo uno sparo, durante il cambio visuale) l'avambraccio deve finire dove sta la mano. Nel rig di Cransh le mani pendono da ossa di controllo separate dagli avambracci: l'IK deve avere come punto finale l'osso di fine avambraccio e limitare il bersaglio alla portata del braccio, altrimenti la mano si stacca dalla manica.

## Mira (dettagli)

- Il mirino davanti e quello dietro del modello devono cadere **esattamente sul pallino** al centro dello schermo, con la pistola centrata: misura la proiezione dei due punti (devono essere a poche frazioni di pixel dal centro) e correggi con un anello chiuso che alza o abbassa le mani e gira un poco l'arma a ogni frame.
- In mira il manico è tenuto dalle mani (le dita lo avvolgono), non resta dietro o sopra di esse, e si vedono sopra le mani martello, mirino e tamburo.
- Colpi: in mira vanno esattamente dove punta il mirino; sparando senza mira si disperdono in un cono (circa 2,5° da fermi, fino a circa 4° correndo). Il clic sinistro spara anche con la mira attiva. Arma scarica: clic meccanico udibile.

## Ricarica (dettagli)

- La ricarica è una sequenza scritta a tempi (progresso 0–1), con la mano sinistra su punti dati rispetto al tamburo e il muso che sale e scende secondo la fase. Per un revolver: avvicinamento, apertura del tamburo, muso in su e pressione sull'estrattore con i sei bossoli che cadono (visibili, che ruotano e cadono), muso a un angolo comodo, la mano sinistra prende il caricatore rapido, lo porta e lo inserisce **dritto sull'asse del tamburo** (mai di lato o sporgente), poi chiude il tamburo e si ritira. Scatti in apertura e chiusura.
- Il tamburo aperto non deve sembrare staccato dalla pistola (non allontanarlo troppo; se il modello non ha il braccio che lo regge, limita l'apertura invece di aggiungere pezzi non voluti).
- Durante tutta la ricarica pistola e mani restano in vista e non coprono lo schermo: porta l'arma più al centro e a un'altezza che permetta alla sinistra di raggiungerla (le spalle sono vicine alla camera, la portata è corta). Le dita della sinistra cambiano: stese per toccare, chiuse per tenere il caricatore.
- Guarda **ogni fase** (almeno dodici fotogrammi, in più viste), non solo l'inizio e la fine.

## Danni e reazioni (dettagli)

- Un colpo abbatte le persone, compresi gli occupanti dei veicoli, senza duplicare il corpo (caso già visto: motociclista sdoppiato). Conducenti e passeggeri si colpiscono dal parabrezza **e dal finestrino laterale**; un colpo sul fianco all'altezza dei finestrini conta come finestrino (il vetro disegnato delle auto con modello 3D non coincide con quello procedurale usato per i colpi), e ciò che c'è tra il vetro e la persona va cercato dal punto in cui il colpo entra, non dall'occhio.
- Morti con animazione: sangue nell'abitacolo, il conducente smette di guidare, e rubando l'auto il cadavere viene estratto con animazione e resta a terra.
- Ruote colpite: si sgonfiano e si deformano visibilmente (anche sui modelli 3D caricati da file). Con gomme sgonfie l'auto si guida peggio (un po' meno velocità e aderenza, tira da un lato), non diventa inguidabile; l'effetto cresce con il numero di gomme.
- Moto e bici: il guidatore è colpibile. Piccioni e cani sono colpibili lungo la traiettoria con le loro reazioni esistenti.

## Lezioni tecniche di questo gioco

- Terreno: `lib/terrain.js` sostituisce `Material.prototype.onBeforeCompile` per aggiungere `NO_TERRAIN`. Qualsiasi materiale tenuto in mano con `onBeforeCompile` proprio deve **prima chiamare quello del prototipo** (`THREE.Material.prototype.onBeforeCompile.call(this, s, r)`), altrimenti il terreno rialza pistola e braccia di quantità diverse e non risultano più solidali nel gioco (nel banco di prova isolato non si vede). Imposta anche `userData.noTerrain = true`.
- Piano vicino della camera a 0,2 m: ciò che è più vicino viene tagliato, e le spalle sono quasi sulla camera. Le armi tenute in mano comprimono la profondità (`gl_Position.z`) per non entrare nei muri.
- Le spalle e i bordi tagliati dei manicotti non devono mai vedersi: taglia i triangoli delle clavicole e, se serve, sposta le clavicole a ogni stato (e poi riallinea l'IK).
- Disegnare l'arma sopra le mani (senza test di profondità) nasconde le dita e rovina l'impugnatura: preferisci alzare l'arma nelle mani.

## Verifica e consegna

Usa gli strumenti e i test della repo; consulta `threejs-qa-release` quando utile. Verifica nel browser selezione, posizione e impugnatura dell’arma a riposo e in corsa, mira tenuta e rilasciata, allineamento del mirino e del punto d’impatto, sparo, impatti rappresentativi inclusi carrozzeria, vetri, ruote, occupanti di veicoli e colpi bloccati dalla carrozzeria, eventuali esaurimento e ricarica, compresa la qualità visiva della sequenza di apertura, rimozione e inserimento delle munizioni e chiusura quando applicabili, cambio arma e casi di interruzione, oltre a console e prestazioni. Verifica esplicitamente che i suoni di sparo e ricarica siano caricati e riprodotti; quando possibile ascoltali. Per armi con caricatore prova la sequenza selezione → sparo → caricatore vuoto → ricarica → nuovo sparo. Riporta eventuali verifiche non eseguibili senza dichiararle superate.

Aggiorna TODO, crediti e changelog secondo AGENTS.md e segui il workflow di pubblicazione autorizzato. Comunica modello e licenza, scelte fatte, verifiche, limiti e cosa provare a mano. Non promettere pubblicazione o test non effettivamente completati.

### Come provare davvero (metodo che ha funzionato)

- Un Chromium headless con SwiftShader non carica la città in tempo: usa un banco di prova isolato per le pose e un Chromium **con la GPU sullo schermo dell'utente** per il gioco vero. Carica in circa 100 s: aspetta `bologna.farReady`, poi comanda la pagina via protocollo di debug (seleziona l'arma con `bologna.weapons.select`, mira inviando `mousedown` con tasto destro sul canvas `bologna.renderer.domElement`, spara con `bologna.weapons.fire()`, ricarica con `bologna.weapons.reload()`) e salva screenshot. Imposta la finestra a circa 1220×606, come quella dell'utente.
- Guarda uno screenshot per ogni stato: riposo, mira, corsa, spari, ricarica a più momenti, e il cambio visuale. Misura la distanza tra fine avambraccio e mano in ogni stato (sotto 1 cm) e la proiezione dei mirini sul centro.
- Non aprire due carichi del gioco insieme e non lasciare processi in vista: il PC dell'utente si impalla (il caricamento si ferma su «Releasing the pigeons»). Chiudi Chromium e i server di prova appena finito, lasciando solo quello che sta usando l'utente.
- `gh` può essere rotto sul PC dell'utente; se non puoi fare il push, lascia i commit sul ramo e dai all'utente i comandi esatti.
