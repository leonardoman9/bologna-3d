# Palazzo Paleotti (via Zamboni 25) — piano (27/12/2026, **da approvare**: nessun codice toccato)

Richiesta del proprietario: «palazzo Paleotti. Interni ed esterni, usa modelli 3D, falla uguale e sostituisci quella
di ora che è fatta malino. Ci sono anche graffiti sovrapposti male all'esterno. Non rovinare il muro condiviso con
Piazza Verdi con tutti i graffiti.»

Legenda: **V** verificato (fonte e data) · **S** supposto o da misurare. Le immagini raccolte per il piano stanno
fuori dal repository (`/private/tmp/paleotti-ref/`) e servono **solo come riferimento**: non entrano nel gioco come
texture e si cancellano a lavoro finito (skill `decora-via`, `ricreare-interni`).

## 1. Scheda del palazzo

- **V** (OSM, 27/12/2026; libro Unibo *Palazzi e luoghi del sapere*; Archivio Storico Unibo; brochure Unibo) Palazzo
  Paleotti già Salaroli, via Zamboni 25. Occupa un intero isolato fra via Zamboni (fronte), Largo Alfredo Trombetti
  (lato est), Piazza Verdi (lato ovest) e il retro verso via San Sigismondo (ingresso disabili al civico 4).
- **V** (OSM) impronta a 7 vertici, nel sistema del layer attuale (origine al centro del fronte `(653.25, -289.7)`,
  `+x` verso Piazza Verdi, `+z` verso via Zamboni):

  | vertice | x,z sulla mappa | x,z locali |
  |---|---|---|
  | P1 angolo Piazza Verdi / via Zamboni | 639.1, -281.1 | +16.56, 0 |
  | P2 angolo Largo Trombetti / via Zamboni | 667.4, -298.3 | -16.56, 0 |
  | P3 Largo Trombetti / retro | 676.7, -289.0 | -19.68, -12.78 |
  | P4 retro | 657.4, -271.5 | +5.91, -17.71 |
  | P5 incasso | 654.9, -275.0 | +6.22, -13.42 |
  | P6–P7 angolo con le Scuderie | 649.2, -270.3 · 648.1, -271.2 | +14.01, -13.13 |

  Fronte su via Zamboni **33,12 m**; lato ovest (muro del murale) **14,1 m**; profondità utile circa **13–18 m**.
  Nel dato OSM l'edificio è `house`, `h = 16.8` (altezza totale stimata, tetto compreso), senza `gf`; i lati P3–P7 sono
  `w = 2` (muri condivisi con i vicini).
- **V** (foto Affluences 2024 e Archivio Storico): la gronda sta a circa **11–12 m** (basamento ~3,5 m, piano nobile
  con finestre alte, fascia sottotetto con aperture quadrate, gronda profonda a travi di legno, tetto a falde in
  coppi). Il dato OSM di 16,8 m comprende il tetto: non va usato come altezza della facciata.
- **V** (libro Unibo; Origine di Bologna): origini tardo-trecentesche; ricostruito in forme rinascimentali da Giovanni
  Filippo Salaroli dopo il 1481; nel 1621 i Paleotti acquistano il complesso e lo trasformano nella loro dimora.
  Resta il **cortile quattrocentesco porticato su tre lati con un'ampia loggia**, colonne in pietra scanalate con
  capitelli variati (come il vicino portico di San Giacomo Maggiore), fregio con putti giallo-ocra e stemma rosso a
  sei monti con i gigli dei Paleotti. Al piano nobile:
  - il **Salone** (oggi sala studio): pareti con archi in prospettiva, volte a botte a cassettoni e candelabre in
    finto rilievo (affresco quattrocentesco riscoperto da Guido Zucchini nel 1931, attribuito a Francesco del Cossa,
    rimasto a frammenti); fregio barocco a cartigli; soffitto a grandi cassettoni con sfondati e figure allegoriche
    (Girolamo Curti detto il Dentone con Domenico degli Ambrogi "Menghino del Brizio", ~1621); camino fra le due
    finestre con affresco del guerriero (Menghino del Brizio), stemma Paleotti/Pepoli e iscrizione
    «DONAVIT 1487 DIE 17 IULI HENRICUS REX ANGLIAE».
  - la **sala dei Paesaggi** (fregio con paesi e rovine, grottesche su fondo bianco, putti); la sala attigua, sede
    della Magna Charta Observatory, con camino e **Allegoria della Prudenza** di Prospero Fontana sopra il
    camino, fregio con putti e cammei.
- **V** (Unibo, 27/12/2026): oggi **sala studio multimediale** (circa 300 postazioni internet, 269 posti a sedere su
  Affluences). Orari: lun–ven 8:00–24:00, sab–dom 8:00–22:00. Ingresso via Zamboni 25, ingresso disabili via San
  Sigismondo 4. Reception, assistenza informatica, informazione bibliografica, postazioni numerate, armadietti.
  Proprietà Comune di Bologna/ER.GO; ospita anche uffici e il Magna Charta Observatory.
- **V** (foto Affluences della sala studio; libro Unibo; Archivio Storico): il Salone oggi ha i **banconi lunghi**
  chiari con divisori e schienali rossi, monitor, lampade snodate bianche, sedie in compensato piegato con gambe
  metalliche, pavimento arancio/terracotta, pareti crema con frammenti di affresco, finestre alte con scuri scuri.
- **S** (da vedere con le foto dell'utente): pianta esatta del piano terra, posizione e misure del cortile (dentro
  l'impronta: il cortile attuale del gioco sborda dietro di ~12 m), numero di arcate per lato (3–4), scala, atrio e
  portineria, armadietti, ascensore, altre aule, bagni.
- **Terreno**: la copia attuale usa `base = −10,2 m` rispetto a Piazza Maggiore (massimo del piano); lungo via
  Zamboni la strada scende verso est. Da misurare ai quattro angoli; tutto deve appoggiare al suolo (niente fessure
  né muri sospesi).

## 2. Com'è oggi nel gioco (screenshot del 27/12/2026)

- `layers/paleotti.js` (231 righe): tutto costruito con scatole di `lib/luoghi-kit.js`/`lib/verdi-kit.js`.
- **Facciata**: disegnata a mano fino a 12,45 m di gronda, ma l'edificio generico della mappa resta intero
  (16,8 m di pareti beige con finestre moderne): **spunta sopra la gronda e di lato**; il tetto è quello generico; i
  lati est e ovest sono quelli generici (beige, persiane blu) tranne il murale.
- **Fronte sbagliato nei numeri**: 8 finestre al primo piano (le foto ne mostrano 5), 6 inferriate (ne mostrano 5), il
  resto piatto. Mancano: bugnato d'angolo, cornice marcapiano in pietra, pluviali, tabelle bianche, fascia
  sottotetto con le sue aperture, il vero numero di arcate del portale.
- **Graffiti sovrapposti male**: `layers/graffiti.js` dipinge il fronte di via Zamboni come muro `east` (6 scritte
  grandi: `affitti`, `falce`, `libera`, `antifa`, `freeRed`, `tag6`; decine di tag, adesivi e fogli a caso; 2 drappi,
  fra cui una bandiera sopra il portale). Stanno 1–4 cm dietro/attraverso la facciata disegnata a mano: si vede una
  «SQUILIBRI…» tagliata dalle persiane, scritte rosse a metà fra porta e finestre, una bandiera appesa. Nella realtà
  il fronte è quasi pulito (solo piccoli manifesti rossi e tabelle vicino al portale e all'angolo).
- **Muro di Piazza Verdi** (murale «Storia partigiana», `muralL` del layer graffiti, più `muralR` sull'edificio
  accanto): è già dipinto bene dal layer `graffiti.js`; il palazzo nuovo deve **non toccarlo**.
- **Cortile**: inventato e sbagliato. `YARD` arriva a 29,9 m dietro il fronte (l'edificio finisce a ~17,7 m): sborda
  sui palazzi vicini. Una scala attraversa il cortile all'aperto, le pareti sono arancioni con persiane verdi
  disegnate, archi approssimativi, vasi e panche messi a caso. Non c'è il porticato su 3 lati con le colonne, la
  loggia, il fregio con i putti, il portale barocco in pietra.
- **Ingresso e portineria**: atrio scatola con scrivania banale; armadietti grigi a cubi; nessuna scala degna.
- **Salone**: una stanza di scatole con 10 banconi tutti uguali, cassettoni solo una texture ripetuta, camino
  barrato, 38 sedie in tutto; manca tutto il resto del piano nobile (sala dei Paesaggi, sala della Prudenza,
  corridoio, porte, finestre con scuri veri).
- **COLLISIONI e regole**: molte cose sono `v.prop` fuso o `v.block`; poche sedie davvero fisiche; nessun test di
  allagamento/glitch documentato; la bandiera in facciata è un drappo del layer graffiti.
- Punto mappa/POI: «Sala studio Palazzo Paleotti» esiste (categoria studio, `ctx.luoghi.studio`, visibile in
  `lib/visitabili.js`); da verificare dopo il rifacimento.

## 3. La realtà da copiare — esterni (V dalle foto, S dove indicato)

### 3.1 Fronte su via Zamboni (33,12 m, da est a ovest)
- **V** Basamento intonacato color sabbia/ocra chiaro fino a ~3,5 m, con cornice marcapiano in pietra chiara; sopra,
  mattoni faccia vista.
- **V** Piano terra: **5 finestre con inferriate** (4 prima del portale, la prima verso est più grande, e 1 dopo il
  portale) con cornice in mattoni e davanzale in pietra; **portale ad arco a tutto sesto in pietra chiara** a circa
  8 m dall'angolo di Piazza Verdi (porta lignea scura a due battenti); vicino al portale **piccoli manifesti rossi**
  e una tabella bianca; all'angolo est **bugne in pietra** solo nel basamento; un'altra tabella bianca al primo
  piano (fra le ultime due finestre).
- **V** Piano nobile: **5 finestre alte** con stipiti e davanzale in pietra, **persiane grigie a stecche** (alcune
  aperte, alcune chiuse; le due verso il portale risultano chiuse/schermate); passo ampio (~4,5–5 m).
- **V** Sotto la gronda: **fascia intonacata color sabbia** (~0,8–1 m) con **piccole aperture quadrate scure** in
  asse con le finestre; **gronda profonda** con travi di legno fitte e coppi in terracotta.
- **V** **2 pluviali** scuri (all'angolo est e vicino al portale), discesi sul mattone.
- **V** Nessuna scritta politica grande, nessuna bandiera, nessuna insegna: Palazzo Paleotti resta nome vero (palazzo
  storico); targhetta stradale «VIA ZAMBONI» all'angolo (V dal foto Commons).
- **S**: quota esatta di gronda, posizione in metri di ogni apertura (si misurano nel blocco 1 sulle foto), colore
  esatto di base e persiane.

### 3.2 Lato est (Largo Alfredo Trombetti, ~14 m)
- **V** (foto Affluences): 1 finestra grande con inferriata al piano terra (arco di scarico in mattoni), 1 finestra
  con persiane grigie chiuse al piano nobile, targhetta «LARGO ALFREDO TROMBETTI», pluviale all'angolo, stessa
  fascia/gronda. Oltre: la fiancata prosegue fino al retro (P3), dove c'è l'ingresso disabili.
- **S**: lato P3→P4 (retro/condiviso) e l'ingresso di via San Sigismondo 4: da fotografare.

### 3.3 Lato ovest (Piazza Verdi, 14,1 m) e murale
- **V** (Archivio Storico, Commons): sopra il basamento, 2 finestre con persiane grigie al piano nobile, fascia e
  gronda come sul fronte; in basso il murale copre il piano terra.
- **V** (gioco): il muro è `WALLS.muralL` di `layers/graffiti.js` (pannelli `left`, `sheet`, `yellow`), appoggiato
  al piano del terreno di **questo** edificio (`keyOf([639.1, −281.1])`, chiave del centro dell'impronta). Il muro
  dipinto e il suo graffito **restano identici**: stesse coordinate, stesso piano, stessi pannelli, stessi
  `scrape`/`strip`. Il nuovo modello disegna solo ciò che sta sopra il murale e il basamento dietro di esso
  (attingendo dalla stessa linea), senza coprirlo. `muralR` (edificio accanto, chiave dell'edificio vicino) resta
  com'è.

### 3.4 Tetti e alto
- **S** (nessuna foto dall'alto): tetto a falde in coppi, colmo arretrato, comignoli; abbaini da verificare. Il tetto
  nuovo chiude tutto l'isolato compreso il cortile (lucernari/loggia?) e sostituisce il tetto generico.

## 4. La realtà da copiare — interni (priorità)

### Subito (percorso principale, quello che si vede entrando)
1. **Ingresso e portineria** (via Zamboni 25): porta lignea, atrio, banco reception con operatore, pannello/totem
   informazioni, armadietti, bacheca. **S** aspetto esatto da foto; nel gioco: accesso libero negli orari veri (non
   c'è il badge), niente cibo (regolamento), silenzio nelle sale.
2. **Cortile quattrocentesco** (dentro l'impronta): porticato su 3 lati con archi a tutto sesto su **colonne in
   pietra scanalate con capitelli variati**, volte a crociera, pavimento in cotto, pareti ocra/crema con **fregio di
   putti giallo-ocra** e **stemma rosso a sei monti e gigli**; **ampia loggia** al piano superiore su un lato; su
   una testata il **portale barocco in pietra con stemma** (sovrapporta, stipiti, battenti lignei) e una porta ad
   arco con gradini in pietra; piante in vaso; luce dall'alto. **S** pianta, misure, numero di colonne: da misurare
   in blocco 1 (foto + brochure; il cortile sta ai piani terreni della porzione storica).
3. **Scala al piano nobile**: gradini in pietra, corrimano, pianerottolo, luce naturale; **S** forma (dritta/a
   tenaglia) da foto.
4. **Salone (sala studio, primo piano)**:
   - soffitto a **grandi cassettoni** con travi e pannelli dipinti (figure allegoriche, ornamenti);
   - pareti con **archi in prospettiva e candelabre** quattrocenteschi a frammenti e **fregio a cartigli**;
   - **camino** fra due finestre con affresco del **guerriero** (lancia, corona d'alloro, leone, scudo), stemma e
     iscrizione;
   - **2 finestre con scuri scuri** (parete del camino), porte bianche;
   - **banconi** chiari con divisori/schienali rossi, monitor, lampade snodate, sedie in compensato, pavimento
     arancio; studenti che studiano.
   - Prestazioni: 269 posti veri non servono tutti modellati uno per uno; ~40–60 postazioni visibili con sedie
     sedibili, il resto suggerito.
5. **Altre sale del piano nobile** (dopo, se si vogliono aprire): sala dei Paesaggi (fregio con paesi e grottesche,
   putti), sala della Prudenza/Magna Charta (camino con l'Allegoria della Prudenza, fregio con putti e cammei);
   corridoi, bagni, ascensore: solo muri/porte finché non ci sono foto.

### Da non fare
- Niente uffici veri, nomi di persone o loghi dell'università ricalcati; il materiale informativo del gioco usa i
  testi già nostri (postazioni, orari, regolamento) e un badge disegnato da noi.
- Niente ritratti o figure reali: gli affreschi e il guerriero si ridisegnano semplificati (canvas), non si ricalcano.

## 5. Props e arredi

| Cosa | C'è già? | Modello / fisico |
|---|---|---|
| Banconi con schermi, lampade, tastiere, sedie | sì, scatole fuse | **nuovi modelli 3D**: banconi fissi (`solid`), schermi/tastiere/lampade/sedie fisici (`registerProp`, si spostano e si rompono) |
| Reception, scrivania, sedia, monitor | sì, banale | nuovo modello 3D, scrivania fissa, sedia e monitor fisici |
| Armadietti | sì a cubi | nuovo modello 3D, fissi (antifurto), ante apribili se possibile |
| Colonne del cortile, capitelli, archi, volte | no (finti archi) | **modello 3D dedicato**; run in `layers/colonne.js` per romperle |
| Portale barocco, stemma, gradini, corrimano | no | modello 3D dedicato; architettura fissa |
| Piante in vaso (cortile e interno) | sì, cilindri | modello 3D, fisiche (`registerProp`) |
| Panche in pietra nel cortile | sì, scatole | modello 3D, fisse |
| Cestini, estintori, bacheca, totem | no | modelli 3D, cestini fisici, estintore fisico |
| Paracarri in pietra su via Zamboni | da verificare (`streetlife`) | riusare quelli veri del comune se ci sono; fisici |
| Persiane, inferriate, pluviali, gronde | no | modello 3D dedicato; inferriate/lastre si rompono con le esplosioni |
| Targhe «VIA ZAMBONI», «LARGO A. TROMBETTI», tabelle | solo targhe strade | modello 3D, come le altre targhe del gioco |
| Manifesti/adesivi veri del fronte | no (ci sono quelli sbagliati) | 4–6 piccoli pezzi dipinti nel modello, come le foto; niente bandiere |
| Bici appoggiate fuori, cestini | da verificare | usare i modelli bici già in `models/bikes/` |

## 6. Materiali e **modelli 3D**

- **Modello architettonico dedicato** (`lib/paleotti-plan.js` + `lib/paleotti-model.js`), sulla falsariga di
  `lib/asinelli-plan.js`/`lib/asinelli-model.js` e `lib/salaborsa-model.js`: una sola fonte di numeri per disegno e
  cammino. Geometria vera con spessore e profili, non scatole: bugne, cornice marcapiano, stipiti e archi a conci,
  persiane a stecche montate su cardini, inferriate a barre rotonde, gronda con travi, coppi, pluviali; colonne
  scanalate con base e capitale a calice, archi, volte a crociera, fregio in rilievo, portale con volute e stemma;
  cassettoni con travi e incavi, camino con mensole, corrimano.
- **Affreschi e dipinti**: procedure grafiche (canvas) con stile quattrocentesco/seicentesco semplificato, 512–1024
  px, caricate solo da vicino; macchie di intonaco, mattoni e fregi condivisi dove possibile.
- **Texture**: riusare gli shader/parametri mattoni e intonaco della città dove si può; una texture unica per il
  pavimento del cortile (cotto) e una per il pavimento della sala.
- **Props 3D**: modelli separati, leggeri, condivisi e istanziati dove non sono fisici; **fisici** (un Object3D o
  parti in `InstancedMesh` con `carveProps`/`registerProp` da `lib/indoor.js`) per tutto quello che si sposta.
  Dove esiste un modello libero CC0/CC BY di qualità (Poly Pizza, Kenney, Quaternius, Sketchfab CC, ecc.) per sedie
  compensato, lampade snodate, monitor, tastiera/mouse, armadietti, cestini, estintore, piante, scaffali, bici, si
  può prendere quello, **salvato in `models/paleotti/`**, compresso, con autore/fonte/licenza/modifiche in
  `CREDITS.md`, `models/CREDITS.txt` e, se serve, nel pannello Crediti. Altrimenti si modella da noi.
- **Niente servizi a pagamento** (Tripo, Gemini, ElevenLabs): regola scritta in `piani/prompt-grafica.md`. Vedi
  domanda 1.
- Budget: modello dell'edificio in pochi mesh per materiale (draw call unico per atlante), LOD/visibile solo entro
  ~260 m (come oggi), nessuna luce nuova con ombre, texture caricate per prossimità, niente `frustumCulled=false`,
  niente allocazioni per frame. Stelle `CONTRACT.md`.

## 7. Vita

- **V** Orari: lun–ven 8–24, sab–dom 8–22. Portiere/reception, studenti ai PC, qualcuno che entra/esce, qualcuno
  studia; nel cortile qualche pausa (sigaretta, telefono) e biciclette appoggiate fuori.
- Piazza Verdi e via Zamboni sono pedonali: nessun dehors inventato davanti al palazzo, nessun veicolo dentro.
- Di sera luci accese dentro; il murale resta com'è; niente musica nella sala studio.
- Suoni: quelli già del gioco (città, passi, voci, porta); eventuale ticchettio tastiere sotto volume.

## 8. Distruttibilità (voce per voce)

| Cosa | Con cosa si rompe | Come | Cosa resta / torna |
|---|---|---|---|
| Fronte nuovo (mattoni, basamento, cornici, bugne) | razzi, colpi forti? | **come per gli altri fronti disegnati a mano: non si sfonda** con i razzi (nessun breccia configurata); comparsa di schegge/intonaco da `crash` solo se già previsto per i luoghi (niente buchi) | facciata intera |
| Persiane, targhe, tabelle, gronda, pluviali | pugni/calci/proiettili/esplosioni | si staccano in pezzi fisici (props leggeri), non spariscono | tornano al loro posto lontano dalla vista (`indoor`/menders) |
| Inferriate, vetri delle finestre | pugni/calci, esplosioni | vetro rotto (`glass` event, si può scavallare con `openings`), inferriata si piega/stacca dove già lo fanno gli altri luoghi | vetro riparato dai `menders` già esistenti |
| Murale e muro Piazza Verdi | esplosioni (`scrape`/`strip` di `graffiti.js`) | come oggi: via il pezzo nel raggio, il muro resta | non si aggiunge nulla di nuovo lì |
| Colonne e archi del cortile | auto? (non entra), pugni/calci caricati, bazooka | fornire i run a `layers/colonne.js` (come i portici); crolla l'arco e volta di una campata | come per i portici |
| Volte, fregio, portale barocco, scala | — | architettura fissa | resta |
| Banconi, scrivania reception, armadietti | architettura fissa | non si spostano; le cose sopra sì | restano |
| Monitor, tastiere, lampade, sedie, cestini, estintore, piante | urti, pugni, calci, lanci, esplosioni | corpi fisici (`lib/indoor.js`), volano, cadono, si riprendono | tornano a casa lontano dalla vista |
| Persone sedute su sedie spostate | — | si alzano (già `lib/indoor.js`, `sitting`) | tornano a sedersi |

Nessun luogo della memoria da aggiungere. Niente props immortali oltre l'architettura e ciò che è fissato
(banconi, reception, armadietti, portale, colonne/archi architettonici).

## 9. Rischi e bug prevedibili

- **`ctx.sift` e il layer graffiti**: se il palazzo viene tolto dai tile in `data/t/0_-1.json` (chiave `1,-1`) con
  `ctx.sift`, `keyOf('east'/'muralL')` in `layers/graffiti.js` non trova il piano del terreno e **tutto il graffito
  della piazza sparisce** (`build()` torna `null`). Tenere l'edificio nel tile con i lati `bare`/`gf` svuotato (il
  piano del terreno e la chiave restano) oppure aggiornare `keyOf`; verificare dopo ogni modifica che `wall`,
  `banners`, `mural` esistano ancora.
- **Graffiti**: togliere `east` da `WALLS`/`PAINT`/`HUNG`/riempimento casuale di `layers/graffiti.js` (o
  disattivarlo solo per quel muro) e rifare i pochi adesivi veri nel modello; non toccare `muralL`, `muralR`,
  `west`, ecc. Controllare che `scrape`/`strip` funzionino ancora.
- **Doppioni**: il vecchio `layers/paleotti.js` va sostituito in blocco; `lib/luoghi-fronts.js` (FRONTS) e
  `lib/portico-trim.js` PAINTED vanno aggiornati solo se cambiano le linee (FRONTS serve a non far appendere insegne
  e tende generiche sul fronte).
- **Ordine dei layer**: oggi `paleotti` è caricato dopo `stream`; per il `ctx.sift` serve un layer prima di `stream`
  (come `galleria`) o agganciare il `sift` in un layer già caricato prima. Il layer interattivo può restare dov'è.
- **Altezze e pendenze**: il terreno scende lungo via Zamboni (base attuale −10,2 m): usare `geo.height`, non
  `geo.floor`; il palazzo nuovo deve seguire il suolo ai quattro angoli, senza fessure né scale staccate.
- **Cortile dentro l'impronta**: non rifare l'errore dello `YARD` che sbordava; tutte le pareti del cortile devono
  essere dentro P1–P7 e i muri condivisi con i vicini restano dove sono.
- **Interni**: niente porte chiuse con sedute attraverso; niente persone incastrate; `addLightRoom` per corte e sale;
  scale in `geo.floor`; controllo `tools/check-steps.js` (nessun gradino disegnato sconosciuto a `floor`).
- **Muro condiviso**: il lato ovest non deve ricevere facciata nuova davanti al murale né collisioni in più oltre
  all'architettura; `muralL` deve restare visibile e asportabile come oggi.
- **Prestazioni**: un solo modello per materiale, niente 500 sedie fisiche insieme (corpi solo vicino al giocatore:
  limite `lib/indoor.js`), texture 512 di norma, 1024 solo per gli affreschi, caricamento da vicino.
- **Distruzione**: razzo: provare che il fronte nuovo si comporti come gli altri fronti disegnati a mano (niente
  buchi); le colonne del cortile se rotte non devono lasciare volte sospese; vetri e `menders`.
- **Modelli esterni**: licenza chiara (CC0/CC BY/MIT/PD), crediti nello stesso commit, file in `models/paleotti/`,
  niente scaricamenti a runtime.
- **File di altri**: in questa copia di lavoro ci sono `TODO.md` modificato e `quest/`, `lib/story/`,
  `.claude/skills/questline/` non miei: non si toccano. Si lavora su un ramo proprio da `develop`, test su porta di
  prova (non 8017), niente pubblicazione senza richiesta.

## 10. Modelli 3D — cosa vuol dire qui

Su richiesta del proprietario («usa modelli 3D»), non solo scatole: 
- il palazzo (esterni + cortile + Salone) è un **modello 3D dedicato** con geometria in rilievo e spessore, come
  scritto al punto 6;
- gli arredi sono **modelli 3D separati** (fisici dove devono muoversi): modelli liberi CC0/CC BY dove sono belli e
  adatti, altrimenti modellati da noi;
- le **foto** non sono modelli né texture: solo riferimento.
- Generazione con servizi AI (Tripo): **non prevista** salvo tuo via libera (vedi domanda 1).

## 11. Lavoro in blocchi (stime del mio tempo, prove comprese)

| # | Blocco | Cosa | Stima |
|---|---|---|---|
| 0 | Basi | ramo da `develop`, screenshot prima/dopo, `sift` del palazzo (tenendo chiave/piano), togliere `east` da `graffiti.js` e verificare il murale, scheletro `paleotti-plan/model` | 0,5 h |
| 1 | Fronte e lati | modello 3D completo del fronte via Zamboni (bugne, basamento, 5 inferriate, portale, 5 finestre con persiane, tabelle, pluviali, fascia, gronda, tetto), lato est, lato ovest sopra il murale; via il generico che spunta | 1,5 h |
| 2 | Graffiti/adhesivi | 4–6 piccoli manifesti/tabelle veri del fronte; murale Piazza Verdi intatto; niente bandiera | 0,5 h |
| 3 | Cortile | porticato 3 lati dentro l'impronta, colonne e capitelli, archi, volte, cotto, fregio putti, loggia, portale barocco, scala in pietra, piante; collisioni, `geo.floor`, luci | 1,5 h |
| 4 | Ingresso e scala | atrio/portineria 3D, reception, armadietti, porta, scala al piano nobile, corridoio | 1,5 h |
| 5 | Salone | cassettoni 3D dipinti, pareti con archi e fregi, camino col guerriero, finestre con scuri, banconi 3D, schermi/lampade/sedie fisiche, studenti, pavimento | 2 h |
| 6 | Altre sale (opz.) | sala dei Paesaggi e sala della Prudenza/Magna Charta, se approvate e con foto | 1 h |
| 7 | Vita e regole | orari, luci, suoni, POI/mappa, distruttibilità (colonne in `colonne.js`, vetri, props), pulizia | 1 h |
| 8 | Prove e consegna | camminata dentro/fuori, allagamento di raggiungibilità, glitch, razzo, fps, `node test/run.mjs`, TODO, crediti, changelog, PR | 0,5 h |

Totale ~10 h (senza blocco 6 ~9 h). Ordine consigliato: 0 → 1 → 2 → 3 → 4 → 5 → 7 → 8; il 6 quando vuoi.

## Domande per te

1. **«Usa modelli 3D»**: va bene come al punto 6 (modello 3D dedicato scritto da noi + modelli liberi CC0/CC BY per
   gli arredi), oppure vuoi anche modelli **generati con Tripo** (servizio a pagamento; in `piani/prompt-grafica.md`
   c'era scritto di non usarli)? Se sì, dimmi quali pezzi.
2. **Foto che servono** (non ho accesso a Street View da qui): lato est/Largo Trombetti e ingresso disabili via San
   Sigismondo 4, cortile (i 3 lati porticati + il portale barocco + la loggia, anche dal telefono), atrio e
   portineria, scala, e — se vuoi aprire le altre sale — sala dei Paesaggi e stanza della Prudenza. Le foto della
   facciata e del Salone le ho già (Affluences + libro Unibo + Archivio Storico). Mandami gli screenshot o dimmi se
   posso usare le mie.
3. **Priorità**: parto dal blocco 0 e vado in ordine fino al 5 (esterni, cortile, ingresso, Salone)? Il blocco 6
   (altre sale) lo faccio dopo, solo se me lo dici.
4. **Iscrizioni e stemmi**: posso riprodurre l'iscrizione storica del camino («DONAVIT 1487 DIE 17 IULI HENRICUS
   REX ANGLIAE») e lo stemma Paleotti/Pepoli ridisegnati? Il murale «Storia partigiana» resta quello attuale del
   gioco, non lo tocco.
5. **Piano nobile**: solo il Salone visitabile (le altre stanze chiuse) o tutte le sale con foto? E l'accesso: libero
   negli orari veri, senza badge va bene?
6. **Approvazione**: posso partire dal blocco 0?

## Fonti

- © OpenStreetMap contributors (ODbL), interrogato il 27/12/2026 (impronta, strade, altezza, nomi).
- Università di Bologna, *Palazzi e luoghi del sapere*, cap. «Palazzo Paleotti Salaroli» (pp. 89–94): testo e foto
  del cortile e del Salone (riferimento).
- Università di Bologna, pagina e brochure «Sala studio multimediale di Palazzo Paleotti» (orari, posti, pianta del
  primo piano con postazioni 200–307, ingresso disabili).
- Archivio Storico dell'Università di Bologna, «Palazzo Paleotti» (21 foto storiche: esterno, cortile/loggia, sale,
  camino; riferimento).
- Affluences, scheda «Sala studio multimediale Pal. Paleotti» (foto del fronte 2024 e della sala; riferimento).
- Wikimedia Commons: «Angolo tra Piazza Verdi e via Zamboni», «Murales di Piazza Verdi», ecc. (riferimento; licenze
  CC BY-SA dei rispettivi autori; niente copiato nel repo).
- Origine di Bologna, «Via Zamboni 25 (N.2501) – Palazzo Paleotti»; Il Resto del Carlino / Zic (murale «Storia
  partigiana» su Palazzo Paleotti).

## Stato al 27/12

**Fatto**: piano; screenshot dello stato attuale; raccolta fonti e foto di riferimento (fuori dal repo); lezioni
annotate nella skill `decora-via`.

**Da fare**: tutto il resto, dopo l'approvazione (blocchi 0–8).
