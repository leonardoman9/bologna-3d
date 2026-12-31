---
name: decora-via
description: Ricreare in Bologna in 3D una via intera uguale a quella vera. Argomento: il nome della via. Raccoglie informazioni (rete, OpenStreetMap, Google Maps e Street View, foto degli utenti) e scrive un piano da discutere prima di toccare il codice.
---

# Decorare una via

Argomento: il nome della via (anche un solo tratto: «Via San Vitale, da piazza Aldrovandi alla porta»). Se manca o è
ambiguo, chiedere. Leggere prima AGENTS.md e CONTRACT.md.

**Tutto si rompe (richiesto da Leonardo, vale per OGNI cosa aggiunta o ritoccata):** il più possibile è distruttibile,
ogni singolo oggetto, senza creare bug (niente pezzi sospesi, muri invisibili, buchi su cose che reggono un piano,
cadute nel vuoto). Vale per strade, interni, sottoterra e stazioni, e anche per ciò che nel luogo c'era già.

**Regola d'oro:** la prima uscita è SOLO il piano in `piani/via-<nome>.md`, con un riassunto breve in chat. Non si tocca il
codice finché l'utente non lo approva.

## 1. Com'è oggi nel gioco
- Estrarre la via dai dati (`data/t/*.json`, `lib/roadgraph.js`, `lib/streets-data.js`): tracciato, lunghezza, larghezza,
  palazzi sui due lati, civici, portici, terreno (quota e pendenza, `geo.height`).
- Segnare ciò che esiste già (`layers/*.js`, `lib/places-*.js`, `lib/visitabili.js`) per non rifarlo.
- Screenshot dal gioco ogni 40-60 m, sui due lati (Playwright, porta di prova propria, un solo browser).

## 2. Raccolta
- Prima le fonti libere: OpenStreetMap (negozi, altezze, archi, ponti), Wikipedia e Wikimedia Commons, Mapillary, Comune di
  Bologna e Origine di Bologna, Unibo per le sedi.
- Google Maps e Street View **nel Chrome dell'utente** (skill `chrome-browser`): a mano, poche viste per tratto, foto degli
  utenti per vetrine e interni. Niente scaricamenti né estrazione automatica (le condizioni di Google la vietano); a un
  blocco o a un captcha ci si ferma. Non si annotano recensioni, nomi o volti di persone.
- Se Chrome non risponde, chiedere all'utente gli screenshot, elencando le viste che servono.
- Le immagini sono **solo riferimento**: fuori dal repository, mai come texture, cancellate a lavoro finito.
- Ogni dato è **verificato** (con fonte e data dello scatto) o **supposto**. Se Street View è vecchio o un locale sembra
  chiuso, dirlo.

## 3. Il piano (`piani/via-<nome>.md`)
1. Scheda della via: tracciato, lunghezza, carattere (portici, colori, pavimentazione, sensi di marcia, sosta, ciclabile,
   fermate).
2. Schema tratto per tratto e lato per lato, civico per civico.
3. Palazzi importanti: perché contano e **cosa copiare identico** (facciata, numero di arcate e finestre, capitelli,
   portoni, colori presi dalle foto, insegne).
4. Cosa rendere accessibile, e **come**: edificio o locale, cosa c'è dentro, cosa si fa (ordinare, studiare, sedersi,
   salire), orari veri, persone, voce in mappa e categoria. Priorità: subito / dopo / solo facciata.
5. Props e arredi (dehors, rastrelliere, cestini, fioriere, targhe, lampioni, manifesti, graffiti): quali esistono già,
   **quali vanno fatti nuovi**, quali sono fisici e si rompono.
6. Materiali: texture, pavimentazioni (cubetti, lastre, trottatoio, asfalto, pavimento dei portici), intonaci, soffitti a
   volta, serrande, insegne: cosa c'è già e cosa va creato.
   Per le luci vale la sezione «Luci della via»: prima i lampioni già nei dati, poi solo ciò che una foto mostra.
7. Vita: traffico, gente, ciclisti, suoni, differenze tra giorno, notte e fine settimana.
8. **Distruttibilità**, voce per voce, per tutto ciò che si aggiunge: cosa si rompe, con che cosa (pugni e calci, anche
   caricati, auto, bazooka, fuoco, una torre che crolla), come si rompe (in pezzi fisici, non sparendo), cosa resta solido,
   cosa regge o cade di ciò che ci sta sopra o appeso, quando torna a posto (lontano dalla vista). Ciò che resta
   indistruttibile va elencato con il perché (niente zone protette: anche i memoriali si rompono).
9. Rischi e bug prevedibili (lista sotto).
10. Lavoro diviso in blocchi pubblicabili, con una stima, e **domande per l'utente** (foto che servono, scelte da fare).

**Prima si cerca, poi si crea (obbligatorio, per ogni prop):** prima di costruire un prop, un arredo o un oggetto nuovo si cerca in rete un modello 3D già pronto, bello e utilizzabile (Poly Haven, Kenney, Quaternius, OpenGameArt, Sketchfab e simili; skill `threejs-assets`). Vale solo con licenza che permette la redistribuzione (CC0, CC BY, pubblico dominio), verificata sulla pagina del modello, con i crediti; va alleggerito e deve rompersi come il resto. Si costruisce da zero solo se non si trova nulla di buono, e nel piano si scrive per ogni prop: modello trovato (link e licenza) oppure dove si è cercato senza esito. Se il modello giusto richiede un account per scaricarlo, si dà il link all’utente.

**Modelli: prima si cercano, poi semmai si fanno.** Per arredi, oggetti e props si cercano prima modelli 3D già pronti, gratuiti e con licenza che permette la redistribuzione (es. Poly Haven, Sketchfab CC0/CC BY, Quaternius), guardandone più d’uno e con i crediti; solo se non c’è niente di buono si fanno da zero, e bene (regola dell’autore, 27/12).

**Si può sviluppare tutto ciò che serve:** se quello che c'è nel gioco non basta a rendere la via uguale, si fanno props
nuovi, texture nuove, pavimentazioni nuove, modelli di lampioni, portoni, capitelli, insegne, arredi, suoni. Procedurali e
di qualità (niente modellini sbrigativi); asset scaricati solo con licenza che permette la redistribuzione, con i crediti.
Il nuovo si fa riusabile, per le vie successive. Meglio un pezzo nuovo fatto bene che uno generico che non assomiglia.

## Rischi da controllare
- Altezze e pendenze: porte sospese o interrate; `geo.height` (terreno) non è `geo.floor`.
- Portici e archi: colonne in strada, architravi trasparenti o attraversabili, buchi dopo un razzo.
- Ponti, torresotti, voltoni, sottopassi, canali: collisioni su due livelli, camera che buca il soffitto.
- Palazzo generico sotto quello nuovo: doppioni, z-fighting, muri fantasma (`ctx.sift`, `b.bare`, `b.gf`), e il generico che spunta sopra o di lato (altezza della gronda disegnata contro l'altezza OSM, tetto, lati non disegnati).
- Altri layer sulla facciata nuova: `layers/graffiti.js` (`PAINT`, `HUNG`, riempimento casuale del muro), lanterne, cartelli, targhe, insegne. Se il fronte nuovo non è quello che il layer generico dipinge, togliere da lì la voce di quel muro e rifarci nel modello solo ciò che si vede nelle foto; i muri dipinti da altri (per esempio il murale di Piazza Verdi: `muralL`/`muralR`) si lasciano come sono, con le stesse coordinate, lo stesso piano del terreno (`keyOf`) e gli stessi pannelli.
- Interni: niente sedute o oggetti presi attraverso porte chiuse, nessuno resta chiuso dentro, vetrine rompibili e
  scavalcabili.
- Traffico, bus e tram: dehors o pali sulla carreggiata (`ctx.transit.onRoute`), fermate coperte.
- Pedoni e navigatore dopo nuovi muri (`data/navigation.json`).
- Prestazioni: draw call, geometrie unite e instancing, budget di CONTRACT.md, carico solo da vicino.
- Distruzione: le facciate nuove si rompono, bruciano e tornano a posto; niente props immortali, pezzi sospesi nel vuoto
  o muri invisibili dove qualcosa è caduto.

## 4. Dopo l'approvazione
- Ogni cosa nuova nasce rompibile: arredi con `registerProp` o nel sistema degli arredi di strada (`layers/streetlife.js`),
  vetri con `lib/panes.js`, muri con lo sfondamento (`lib/breach.js`). Mesh fisse fuse solo per ciò che regge altro.
- Un blocco alla volta. Per locali e palazzi con interni usare la skill `ricreare-interni`; per i veicoli `auto-veicoli`.
- Confronto foto/gioco dalla stessa inquadratura, poi passeggiata nei due sensi, di giorno e di notte.
- Aggiornare il piano (fatto / non fatto / non verificato), TODO.md, crediti e changelog. Si pubblica solo se lo chiede
  l'utente. Niente agenti paralleli se non li chiede.

## Nomi e graffiti (regole fisse)
- **Nomi storpiati, sempre:** ogni locale, negozio, albergo, teatro e marchio va modificato leggermente (si riconosce ma non
  è quello: «Bounty Pub» → «Bounce Pub», «Le Stanze» → «Le Stanzette»), ovunque compaia: insegne, tende, menu, banco, mappa,
  notifiche. Restano veri i nomi di vie, piazze, palazzi storici e i civici. Nel piano: tabella nome vero → nome nel gioco.
- **Graffiti come li fanno i writer:** mai scritte in un font di sistema o macchie colorate. Si usa `lib/graffiti-styles.js`:
  tag a mano (tratto a scalpello, inclinato, lettere sovrapposte, sottolineature, frecce, corone, colature), throw-up
  (lettere gonfie con riempimento, bordo, ombra e riflessi), stencil, adesivi e manifesti strappati, stratificati uno
  sull'altro, fitti su serrande e zoccoli. Guardare prima i muri veri della via (colori, densità, altezza); sigle e disegni
  restano inventati, senza copiare i writer veri.

## Graffiti
Seguire la skill `graffiti`: ritagli da foto a licenza libera, post-prodotti, con i crediti.

## La skill si migliora da sola (obbligatorio per ogni chat che la usa)
Ogni cosa che l'utente chiede **dopo** il piano o durante i lavori è una cosa che l'analisi non aveva visto. Appena la dice,
prima di farla, la si annota qui sotto, in «Lezioni», con la data, la via e la domanda che l'analisi avrebbe dovuto farsi.
Se è generale (vale per altre vie), la si porta anche nel passo giusto qui sopra o nella lista dei rischi, così la volta
dopo è nel piano. Non si cancellano lezioni: si accorpano le doppie. Prima di scrivere un piano nuovo, rileggerle tutte.

## Luci della via (regola dell'autore, 31/12/2026)

La tecnica della luce è già nel gioco e vale per tutta la città: una via non ne inventa una sua. Qui si decide solo **quali**
luci ci sono davvero.

- **Prima i dati che esistono:** i lampioni di `data/lamps.json` (generati da `tools/build-lamps.mjs`: quelli veri dove sono
  mappati, plausibili altrove), i semafori, le fermate. Si guarda la via di notte com'è oggi, prima di aggiungere.
- **Mai luci a caso.** Nel piano una tabella: ogni luce nuova o da correggere con il punto, il tipo (lanterna a muro, sospesa,
  palo, vetrina, insegna accesa), il colore, la foto che la prova. Senza prova non si mette. La approva l'autore.
- Un lampione sbagliato si corregge nei dati (posizione, altezza, tipo), non se ne mette un altro sopra.
- **Luci ferme** (vetrina, insegna, lanterna di un locale): `ctx.lights.add({ x, y, z, color, intensity, radius, night, glow })`.
  Dopo un secondo ferme vengono dipinte una volta sola insieme ai lampioni e non costano niente. Chi lampeggia o si muove costa.
- **Luci che si muovono o durano poco** (fari, fuochi, lampeggianti): `ctx.near.light(...)` e `ctx.near.show(...)`
  (`lib/near-lights.js`). Non servono per arredare una via.
- Mai `PointLight` o `SpotLight` di Three.js: pesano su ogni punto dello schermo.
- Prova: stessa inquadratura di notte accanto alla foto, all'asciutto e con la pioggia.

## Insegne e cartelli (regola fissa, 2026-12-26, Quadrilatero)
- **Mai una scritta piatta su fondo piatto.** Ogni insegna, targa, lavagna e menu ha: un **carattere diverso** (serif, sans, corsivo, a mano, stretto, largo, maiuscolo, maiuscoletto), **colori diversi**, **fondi diversi** (legno, righe, piastrelle, marmo, metallo, assi, losanghe, intonaco scrostato), **cornici diverse**, **disegni** coerenti con ciò che si vende (pane, pesce, formaggio, bottiglia, forchetta, libro, gioiello, fiore…), scritte in rilievo con ombra, usura e colature.
- **Prima si copia lo stile vero** (colori della fascia, tipo di lettera, righe, medaglione) da foto o Street View, poi si storpia il nome. Ciò che non si è visto si marca «supposto» nel piano e si dice all'utente.
- Lavagne: gesso scritto a mano con prezzi e puntini; cartelli dipinti con punti di guida. Ogni nome ha il suo aspetto (si decide dal nome, non a caso).
- Strumento riusabile: `lib/quadrilatero-sign.js` (`signEntry`, `boardEntry`), stili veri in `lib/quadrilatero-styles.js`.
- Le insegne non devono finire coperte da tende o sporgenze: tende sotto, insegna sopra.

## Sempre
- Fedeltà prima di tutto: proporzioni e disposizione, poi materiali, poi dettagli.
- Niente lapidi o targhe inventate, niente ritratti di persone reali, niente loghi ricalcati dalle immagini.

## Lezioni (ciò che l'analisi non aveva previsto)
Formato: `- AAAA-MM-GG, via: cosa ha chiesto l'utente → cosa controllare in analisi`
- 2026-12-26, Quadrilatero: «le insegne devono copiare lo stile vero, non essere generiche; font, colori, sfondi, disegni diversi» → raccogliere in analisi la foto di ogni insegna (anche solo i 20 negozi più visibili) e scrivere nel piano lo stile per ciascuna; ogni cartello e lavagna ha un aspetto proprio.
- 2026-12-26, Quadrilatero: «tavolini e sedie attaccati non mi piacciono» → ogni arredo è un modello separato e fisico (tavolo, sedia, sgabello), mai fusi in un solo pezzo.
- 2026-12-26, Quadrilatero: «i commessi sono compenetrati» → in analisi disegnare la pianta di ogni locale con ingombri (forno, banco, scaffali) e controllare che commesso e clienti stiano fuori da ogni mobile; le tende non coprono le insegne.
- 2026-12-26, Quadrilatero: un difetto già presente (cielo visibile dal passaggio dei Banchi) emerge solo dalla nuova via → guardare in analisi anche i palazzi storici già fatti che la via attraversa.
- 2026-12-25, in generale: chiesta la distruttibilità → ragionarla nel piano per ogni cosa aggiunta (punto 8).
- 2026-12-25, via delle Moline: «i graffiti sono troppo banali, non in stile writer» → guardare i muri veri da vicino e scrivere nel piano quali tipi di graffito ci sono, dove e quanto fitti.
- 2026-12-25, via delle Moline: «i nomi dei locali vanno modificati come tutti quelli del gioco» → mettere nel piano la tabella dei nomi storpiati.
- 2026-12-25, via delle Moline: «mancano props e tavolini di fuori» → per ogni locale segnare nel piano il dehors vero (quanti tavoli, sedie, menu, piante, casse) e metterlo, non solo davanti a qualcuno.
- 2026-12-25, via delle Moline: «c'è poca gente, sono le 21.30» → decidere nel piano quanta gente ha la via a ogni ora (la sera in zona universitaria è piena: capannelli davanti ai locali, gente che passa) e verificarlo nel gioco di sera.
- 2026-12-25, via delle Moline: «rendi visitabili anche la crêperie e il libanese» → proporre come visitabili tutti i posti dove si mangia o si beve, anche i più piccoli, non solo i locali con sala.
- 2026-12-25, via delle Moline: «i graffiti copiali dalle foto online con un po' di post-produzione» → cercare in analisi foto libere dei muri, con licenza e crediti.
- 2026-12-26, Stazione Centrale: «se sono treni italiani e hanno la licenza libera, preferisco quelli piuttosto che crearli da zero» (e i modelli di TurboSquid e Cults3D?) → in analisi cercare i modelli su più siti (non solo Sketchfab), elencare quelli trovati con la licenza e perché gli altri non si possono usare; i modelli veri scaricati vengono prima di quelli fatti in casa.
- 2026-12-26, Stazione Centrale (prova dei treni): binari alla stessa quota delle pensiline → in analisi misurare i dislivelli veri (ferro, banchina, pavimento del treno) e scriverli nel piano; rampe e piani sotterranei: controllare quota per quota anche salto, sgommate, persone sedute e tabelloni vuoti.
- 2026-12-26, stazione centrale: «rendi il più possibile le cose distruttibili, senza buggare nulla, ogni singola cosa; ricontrolla anche Kiss&Ride, AV e stazione» → in analisi fare l'inventario di tutto ciò che è fisso (anche di quello già fatto) e dire per ogni voce come si rompe o perché regge; alla fine provarlo davvero (razzo, auto, pugni) in ogni piano.
- 2026-12-26, stazione centrale: «cancella tutte le zone protette, eliminalo come principio» → non prevedere zone indistruttibili; anche memoriali e lapidi si rompono.
- 2026-12-26, stazione centrale: «cammino in mezzo al pavimento, i razzi non partono sottoterra, l'atrio non si rompe» → in analisi e a fine blocco misurare dove stanno i piedi e sparare un razzo su ogni piano, non fidarsi del caricamento senza errori.
- 2026-12-27, Palazzo Paleotti: «ci sono anche graffiti sovrapposti male all'esterno» → prima di ridisegnare un fronte, controllare quali altri layer ci dipingono sopra (`layers/graffiti.js`): le scritte generiche vanno tolte da quel muro e rifatte nel modello solo quelle vere delle foto.
- 2026-12-27, Palazzo Paleotti: «non rovinare il muro condiviso con piazza Verdi con tutti i graffiti» → distinguere i muri dell'edificio da quelli già dipinti da altri layer (murale `muralL`/`muralR`): non cambiarne coordinate, piano del terreno né pannelli, e verificare che il graffito compaia ancora.
- 2026-12-27, Palazzo Paleotti: «usa modelli 3d, falla uguale e sostituisci quella di ora che è fatta malino» → per un palazzo non bastano scatole piatte: serve un modello 3D dedicato (spessori, profili, colonne, volte, cassettoni, cornici) e props 3D separati; controllare tutti i lati e che il generico non spunti sopra o dietro.
- 2026-12-28, Via Alfredo Calzolari 34: il prototipo aveva un modello brutto, entrata sul lato errato, scale e ascensore spostati, appartamento irriconoscibile e struttura procedurale senza adeguato confronto di modelli → verificare direzione e posizione di ogni accesso, nucleo scale/ascensore e pianta dalle fonti; cercare prima modelli adatti anche per l’edificio e non sostituire i dettagli mancanti con supposizioni.
- 2026-12-28, Via Alfredo Calzolari: «è tutto sbagliato» sulla prima versione → non presentare una ricostruzione ipotetica come riscontro fedele: verificare dalle immagini collocazione, esterno e pianta prima di collegarla, e distinguere chiaramente eventuali prototipi.
- 2026-12-28, Via Alfredo Calzolari: «rendere visitabile il 34, usando gli annunci di affitto per gli appartamenti» → individuare già nell’analisi gli edifici residenziali da rendere accessibili e cercare annunci con planimetrie e fotografie degli interni, distinguendo ciò che è verificato dalle ricostruzioni per analogia.
- 2026-12-28, Via Alfredo Calzolari 34: «non scrivere nel changelog che è visitabile: è un easter egg» → annotare nel piano i luoghi segreti e ometterne l’esistenza dal changelog del gioco e del sito, rispettando le richieste dell’autore.
- 2026-12-28, Via Alfredo Calzolari 34: «Street View può essere precedente al palazzo nuovo: usa le foto degli annunci» → confrontare sempre la data di Street View con l’anno dell’edificio e cercare foto aggiornate negli annunci, separando ciò che è visibile da ciò che non si può verificare.
- 2026-12-28, Via Alfredo Calzolari 34: «i balconi sono sul lato sbagliato; il cancelleto è a destra delle cassette postali e poi c’è il cancello grande per auto» → nella foto di strada la facciata su Via Calzolari è quella bianca a fessure verticali, senza balconi; i balconi a cassetta sono sui fianchi corti (est e ovest) su più piani, non sul fronte strada. Da est a ovest sul fronte: muretto basso, cassette postali, cancelleto pedonale a destra delle cassette, portone carraio grande sulla facciata strada, siepe d’angolo, pila con targa, muretto bianco e rete verde, pilastro bianco col citofono, cancello verde scorrevole per auto con corte parcheggio a ovest. Verificare sempre il lato di ogni elemento rispetto al punto di vista della foto, non solo la pianta; prima di affidarsi a un dettaglio, ingrandire la foto con un crop.
