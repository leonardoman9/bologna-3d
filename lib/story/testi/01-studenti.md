# PIZZA MAFIA · missione 1 · i testi

> **Come si scrive:** ogni testo è una riga `- chiave = testo`. Scrivi dopo il segno `=`, tutto sulla stessa riga. La chiave non va toccata. Poi salva: sul server locale il gioco rilegge il file da solo in un secondo, senza ricaricare la pagina (su un altro server ricarica la pagina del gioco).
>
> Tutto il resto (titoli e riquadri come questo) sono note: il gioco non le legge.
>
> Sopra ogni battuta c’è cosa deve esprimere (non le parole) e la fonte nelle schede; «proposta» vuol dire che non è scritto in nessuna scheda né deciso: decidi tu.
>
> Finché una riga è vuota, nel gioco al suo posto compare `[DA SCRIVERE: chiave]` e tutto si gioca lo stesso.
>
> Per aggiungere una battuta fra due già scritte, scrivi una riga nuova con lo stesso inizio e una lettera in più: `- offerta.1b = ...` entra da sola fra `offerta.1` e `offerta.2` (poi `offerta.1c`, `offerta.2b`, …). Se una battuta ha delle scelte, le risposte restano dopo l’ultima riga dello stesso numero (`offerta.3`, poi `offerta.3b`).

## NOMI E SCRITTE (già compilate, cambiabili)

> **il titolo della missione (diario J, avvisi, mappa)**
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md (titolo, provvisorio nella scheda)*

- titolo = Il posto

> **nomi e ruoli: in rubrica, nei messaggi e sopra le battute**
>
> *FONTE: quest/pizza-mafia/personaggi.md «Marco Mafia, il proprietario», «Silvia»; la dicitura dei ruoli: proposta*

- marco.nome = Marco Mafia
- marco.ruolo = Pizza Mafia · titolare
- silvia.nome = Silvia
- silvia.ruolo = Pizza Mafia · banco

> **chi ritira le pizze: via Zamboni (studentessa), Strada Maggiore (studente), via Torleone (cliente3). Tre pizze, una per via**
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md (studenti); «Studentessa», «Studente», «Cliente»: proposta; tre vie: deciso dall’autore, 27/12*

- studentessa.nome = Studentessa
- studente.nome = Studente
- cliente3.nome = Cliente

> **la lavagna appesa in pizzeria, su due righe (frase della scheda dell'autore)**
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «In pizzeria»; quest/pizza-mafia/descrizione-generale.md «Il mondo attorno a Marco»*

- lavagna.1 = Qui siamo
- lavagna.2 = una famiglia

> **scritte accanto al tasto E**
>
> *FONTE: proposta*

- offerta.tasto = Parla con Marco
- banco.tasto = Ritira le pizze
- porta.tasto = Consegna le pizze
- cassa.tasto = Consegna gli incassi

> **obiettivi sullo schermo e nel diario**
>
> *FONTE: proposta (tre consegne, in via Zamboni, Strada Maggiore e via Torleone, 5 minuti da quando sali su un mezzo: deciso dall’autore, 27/12; quest/pizza-mafia/01-gli-studenti/descrizione.md)*

- banco.obiettivo = Ritira le pizze al banco da Silvia
- porta1.obiettivo = Consegna una pizza in via Zamboni
- porta2.obiettivo = Consegna una pizza in Strada Maggiore
- porta3.obiettivo = Consegna una pizza in via Torleone
- mezzo.obiettivo = Sali su un mezzo con le pizze
- giro.obiettivo = Consegna le tre pizze, nell’ordine che vuoi
- cassa.obiettivo = Torna da Pizza Mafia 

## LE BATTUTE (da scrivere)

### 1. l'offerta: MARCO, in pizzeria

> **MARCO · primo incontro**
>
> DA ESPRIMERE: chi è: il titolare, 43 anni, veneto (accento leggero), «Mafia» è il suo vero cognome e ci tiene a chiarirlo, un po’ offeso da chi pensa male. Il protagonista ha 19 anni, è appena arrivato dal Sud e ha bisogno di soldi per l’affitto.
>
> *FONTE: quest/pizza-mafia/personaggi.md «Marco Mafia, il proprietario»; quest/pizza-mafia/descrizione-generale.md «Il proprietario»; quest/pizza-mafia/riassunto.md «La premessa»*

- offerta.1 =

> **MARCO · il lavoro**
>
> DA ESPRIMERE: sono consegne, con lo scooter della pizzeria qui fuori (rosso); la paga è in nero, in contanti, e lui la presenta come un favore che conviene a tutti e due. Per lui è normale: si semina chi è, senza spiegare la morale.
>
> *FONTE: quest/pizza-mafia/descrizione-generale.md «Come reggono i prezzi», «Tema»; quest/pizza-mafia/personaggi.md «Marco Mafia, il proprietario»; scooter della pizzeria: deciso dall’autore*

- offerta.2 =

> **MARCO · l’ordine**
>
> DA ESPRIMERE: c’è un giro di tre pizze in tre vie (Zamboni, Strada Maggiore, Torleone): consegne semplici, di tutti i giorni. Chiede se ci stai. Tono cordiale, sicuro di sé.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md (introduzione); quest/pizza-mafia/riassunto.md «1. Gli studenti»*

- offerta.3 =

> **TU · scelta: accetti**
>
> DA ESPRIMERE: intenzione: prendere il lavoro, senza entusiasmo da eroe: ti servono i soldi.
>
> *FONTE: quest/pizza-mafia/riassunto.md «La premessa» (il perché); la scelta in sé: proposta*

- offerta.si =

> **TU · scelta: rifiuti per ora**
>
> DA ESPRIMERE: intenzione: rimandare senza chiudere la porta (si può tornare da Marco).
>
> *FONTE: proposta*

- offerta.no =

### 2. al banco: SILVIA, mentre ritiri le pizze

> **SILVIA · primo incontro**
>
> DA ESPRIMERE: chi è: la collega, lavora lì da un anno, fa la pizza al taglio e sta al banco. Primo contatto tra chi c’è da tempo e il nuovo arrivato.
>
> *FONTE: quest/pizza-mafia/personaggi.md «Silvia»; quest/pizza-mafia/01-gli-studenti/descrizione.md «Silvia»*

- banco.1 =

> **SILVIA · l’incarico**
>
> DA ESPRIMERE: informazioni pratiche: tre pizze, una per via (Zamboni, Strada Maggiore, Torleone), nell’ordine che vuoi; cinque minuti da quando sali su un mezzo; lo scooter fuori è della pizzeria: le consegne (e il tempo) partono quando sali su un mezzo.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca» (consegne); tre vie e cinque minuti: deciso dall’autore, 27/12; scooter: deciso dall’autore*

- banco.2 =

> **SILVIA · i soldi**
>
> DA ESPRIMERE: lascia cadere che aspetta da tanto di essere pagata. Detto di passaggio, da una che ci è abituata: è il primo segnale che qualcosa non va, senza farne un discorso.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Silvia»; quest/pizza-mafia/personaggi.md «Silvia»; quest/pizza-mafia/descrizione-generale.md «Tema»*

- banco.3 =

> **TU · scelta: approfondire**
>
> DA ESPRIMERE: intenzione: curiosità o un primo dubbio su come si viene pagati.
>
> *FONTE: proposta*

- banco.chiedi =

> **TU · scelta: lasciar correre**
>
> DA ESPRIMERE: intenzione: prendere nota e partire, pensare al lavoro.
>
> *FONTE: proposta*

- banco.vado =

> **SILVIA · risposta a «da quanto»**
>
> DA ESPRIMERE: da molto, abbastanza da non sorprendersene più; poi chiude e ti manda via perché le pizze si raffreddano.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Silvia» (l’attesa lunga); la battuta di chiusura: proposta*

- banco.quanto =

### 3. via Zamboni: la STUDENTESSA

> **STUDENTESSA · solo se hai preso botte con lo scooter**
>
> DA ESPRIMERE: i cartoni sono rovinati; la fa notare, senza drammi.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca»*

- porta1.ammaccati =

> **STUDENTESSA · solo se ci hai messo troppo**
>
> DA ESPRIMERE: si aspettava prima: un rimprovero leggero.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca» (timer morbido)*

- porta1.ritardo =

> **STUDENTESSA · paga**
>
> DA ESPRIMERE: paga a spiccioli; vita da studenti, pochi soldi. Va tutto bene.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca»*

- porta1.1 =

> **TU · scelta: accetti gli spiccioli**
>
> DA ESPRIMERE: intenzione: nessun problema, chiudere in fretta.
>
> *FONTE: proposta*

- porta1.va_bene =

> **TU · scelta: chiedi la mancia**
>
> DA ESPRIMERE: intenzione: provare a tirare su qualcosa in più.
>
> *FONTE: proposta*

- porta1.mancia =

> **STUDENTESSA · sulla mancia**
>
> DA ESPRIMERE: non c’è mancia; con simpatia, e saluta.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca» (poca mancia o nessuna)*

- porta1.mancia.risposta =

### 4. Strada Maggiore: lo STUDENTE

> **STUDENTE · solo se hai preso botte con lo scooter**
>
> DA ESPRIMERE: la sua pizza è arrivata malconcia.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca»*

- porta2.ammaccati =

> **STUDENTE · solo se ci hai messo troppo**
>
> DA ESPRIMERE: aveva fame da un pezzo.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca» (timer morbido)*

- porta2.ritardo =

> **STUDENTE · paga**
>
> DA ESPRIMERE: conta gli spiccioli: ci sono tutti, più o meno.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca»*

- porta2.1 =

> **STUDENTE · saluto**
>
> DA ESPRIMERE: poca mancia o niente; consegna andata liscia.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md (introduzione), «Come si gioca»*

- porta2.2 =

### 4 bis. via Torleone: il terzo cliente

> **CLIENTE · solo se hai preso botte con lo scooter**
>
> DA ESPRIMERE: la pizza è arrivata malconcia.
>
> *FONTE: consegna in via Torleone: deciso dall’autore, 27/12; il contenuto: proposta*

- porta3.ammaccati =

> **CLIENTE · solo se i cinque minuti sono scaduti**
>
> DA ESPRIMERE: è tardi: lo fa notare.
>
> *FONTE: tempo di 5 minuti, sforare non fa fallire: deciso dall’autore, 27/12*

- porta3.ritardo =

> **CLIENTE · paga**
>
> DA ESPRIMERE: paga la sua pizza; chi è e come ti tratta lo decidi tu (le prime due porte sono studenti).
>
> *FONTE: proposta*

- porta3.1 =

> **CLIENTE · saluto**
>
> DA ESPRIMERE: chiude e saluta.
>
> *FONTE: proposta*

- porta3.2 =

### 5. il ritorno: MARCO, in pizzeria

> **MARCO · solo se hai preso botte con lo scooter**
>
> DA ESPRIMERE: ha saputo dei cartoni rovinati e gli dà fastidio per l’immagine del suo locale.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca» (cartoni rovinati); che Marco se ne lamenti: proposta*

- cassa.ammaccati =

> **MARCO · solo se ci hai messo troppo**
>
> DA ESPRIMERE: per lui il tempo è denaro.
>
> *FONTE: proposta (timer: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca»)*

- cassa.ritardo =

> (Dal 27/12 la riga cassa.ritardo qui sopra non si usa più: se sfori i cinque minuti Marco non paga, e parla con le righe cassa.tardi qui sotto.)

> **MARCO · solo se non hai consegnato tutto in tempo · prima battuta**
>
> DA ESPRIMERE: il tempo è scaduto, e lui lo sa.
>
> *FONTE: deciso dall'autore, 27/12*

- cassa.tardi.1 =

> **MARCO · solo se non hai consegnato tutto in tempo · seconda battuta**
>
> DA ESPRIMERE: per questa consegna non ti paga.
>
> *FONTE: deciso dall'autore, 27/12*

- cassa.tardi.2 =

> **TU · l’unica risposta, quando non ti paga**
>
> DA ESPRIMERE: come prendi il fatto di non essere pagato.
>
> *FONTE: deciso dall'autore, 27/12*

- cassa.tardi.risposta =

> **MARCO · riceve i soldi degli studenti**
>
> DA ESPRIMERE: conta gli spiccioli; è andato tutto bene. Traspare da che parte guarda: i conti.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md (va tutto bene); quest/pizza-mafia/descrizione-generale.md «Il proprietario»*

- cassa.1 =

> **MARCO · ti paga**
>
> DA ESPRIMERE: i tuoi 30 €, in contanti e subito; lo presenta come un trattamento di favore.
>
> *FONTE: 30 €: deciso dall’autore; quest/pizza-mafia/descrizione-generale.md «Come reggono i prezzi»*

- cassa.2 =

> **TU · chiudi**
>
> DA ESPRIMERE: intenzione: incassare e salutare; il primo giorno è andato.
>
> *FONTE: proposta*

- cassa.grazie =

### 6. dopo la missione: MARCO ti scrive (app Messaggi)

> **MARCO · messaggio a fine missione**
>
> DA ESPRIMERE: finto amichevole: complimenti per il primo giro.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «Come si gioca»; quest/pizza-mafia/descrizione-generale.md «I messaggi di Marco» (scrive, non chiama)*

- dopo.messaggio.1 =

> **MARCO · seconda nuvoletta**
>
> DA ESPRIMERE: sotto l’amicizia c’è il padrone: qui si è «una famiglia», e da te si aspetta disponibilità.
>
> *FONTE: quest/pizza-mafia/01-gli-studenti/descrizione.md «In pizzeria», «Come si gioca»; quest/pizza-mafia/descrizione-generale.md «Il mondo attorno a Marco»*

- dopo.messaggio.2 =

> **TU · prima risposta**
>
> DA ESPRIMERE: intenzione: ringraziare, stare al gioco.
>
> *FONTE: proposta*

- dopo.risposta1 =

> **MARCO · replica alla prima**
>
> DA ESPRIMERE: si mostra generoso: da lui chi ha voglia di lavorare trova posto.
>
> *FONTE: proposta (carattere: quest/pizza-mafia/personaggi.md «Marco Mafia, il proprietario»)*

- dopo.risposta1.replica =

> **TU · seconda risposta**
>
> DA ESPRIMERE: intenzione: cortese ma distaccata, senza legarti.
>
> *FONTE: proposta*

- dopo.risposta2 =

> **MARCO · replica alla seconda**
>
> DA ESPRIMERE: resta amichevole, ma vuole saperti a disposizione.
>
> *FONTE: proposta*

- dopo.risposta2.replica =

## Note dell'ufficio di Marco

> Ogni nota si legge a schermo e si ritrova nel diario. Il testo è tuo: ogni riga scritta (.1, .2, .3, fino a .6) è un paragrafo; le righe lasciate vuote non compaiono, se ne scrivi almeno una. Il titolo è un'etichetta messa per provare: cambialo se vuoi.

### Bonifico (appuntato accanto alla lavagna «siamo una famiglia»)

> **NOTA · testo**
>
> DA ESPRIMERE: i soldi vengono da casa, e gli pesa. È un bonifico di suo padre, con un commento umiliante.
>
> *FONTE: deciso dall'autore (quest/pizza-mafia/note-ufficio.md, tabella)*

- nota.bonifico.titolo = Bonifico

- nota.bonifico.1 =

- nota.bonifico.2 =

- nota.bonifico.3 =

### Lettera della banca (sulla scrivania)

> **NOTA · testo**
>
> DA ESPRIMERE: dove scarica la stretta. È il rifiuto della banca, con la stessa data del primo stipendio non pagato.
>
> *FONTE: deciso dall'autore (quest/pizza-mafia/note-ufficio.md, tabella)*

- nota.banca.titolo = Lettera della banca

- nota.banca.1 =

- nota.banca.2 =

- nota.banca.3 =

### Volantino (sulla scrivania, sopra i conti che non tornano)

> **NOTA · testo**
>
> DA ESPRIMERE: la concorrenza e la sua incapacità. È il volantino della catena rivale.
>
> *FONTE: deciso dall'autore (quest/pizza-mafia/note-ufficio.md, tabella)*

- nota.volantino.titolo = Volantino

- nota.volantino.1 =

- nota.volantino.2 =

- nota.volantino.3 =

### Foto (incorniciata sul muro)

> **NOTA · testo**
>
> DA ESPRIMERE: com’era all’inizio. La foto (disegnata) mostra il locale e i dipendenti di allora: queste righe sono la didascalia.
>
> *FONTE: deciso dall'autore (quest/pizza-mafia/note-ufficio.md, tabella)*

- nota.foto.titolo = Foto

- nota.foto.1 =

- nota.foto.2 =

- nota.foto.3 =

### Lettera mai spedita (sulla scrivania; si apre solo dopo le altre quattro)

> **NOTA · testo**
>
> DA ESPRIMERE: ciò che non dice a nessuno. È una lettera a suo padre, mai spedita.
>
> *FONTE: deciso dall'autore (quest/pizza-mafia/note-ufficio.md, tabella)*

- nota.lettera.titolo = Lettera mai spedita

- nota.lettera.1 =

- nota.lettera.2 =

- nota.lettera.3 =
