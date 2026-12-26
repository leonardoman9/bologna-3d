# Piano: Bologna Centrale uguale a quella vera

## Contesto
La stazione c'è già (edificio, binari, sottopassaggi, Kiss&Ride, AV), ma i treni sono sagome ferme, l'uscita del Kiss&Ride è
sbagliata, i taxi sono auto parcheggiate e piazza delle Medaglie d'Oro non è rifatta. Obiettivo: strutture, piani, binari e
accessi come i veri, treni che sono veicoli veri, taxi vivi.

**Scelte tue:** treni che arrivano e partono (non guidabili); modelli liberi dalla rete, dove non ci sono li faccio io in
Blender e ne approvi uno prima degli altri; taxi in fila viva (per te resta «Guida il taxi»); foto con Street View nel tuo
Chrome più fonti libere.

## Com'è oggi e com'è davvero (OpenStreetMap, 26/12/2026)

| Cosa | Nel gioco | Vero | Da fare |
|---|---|---|---|
| Banchine | 1, 3·4, 6·7, 8·9, 10·11, Ovest, Est | uguali | misure e arredi su foto |
| Binari | disegnati solo sotto i treni fermi, tagliati a est | 1–11, 1–7 Ovest, 1–4 Est, 16–19 | tutti, sul tracciato vero, con scambi e catenaria |
| Kiss&Ride ingresso | solo via Svampa | anche dall'asse Nord-Sud (due rami) | aggiungere i due rami |
| Kiss&Ride uscita auto | su via de' Carracci | a est in galleria, poi a nord fino a **via Sebastiano Serlio** (imbocco parcheggio P1 lungo il percorso) | nuova uscita, circa 500 m |
| Rampa su Carracci | usata da tutti | **solo taxi e NCC** | resta, per i taxi |
| Taxi sotto | 22 auto ferme | posteggio con fila | fila viva |
| Taxi sopra | nessuno | corsia davanti alla facciata, posteggio sul lato ovest del piazzale | aggiungere |
| Piazzale | non rifatto | corsie bus a est, taxi, isole in cubetti | rifare |
| Ingresso Carracci | porte a u -70/-40/-12 | OSM: -67/-45/-14 | allineare e rifare su foto |
| Piani | -4,2 · -7,5 · -15 · -23 m | Kiss&Ride -7, AV -23 | arredi, scale mobili, ascensori |

Fonti: OpenStreetMap; [Comune di Bologna, Kiss&Ride](http://www.comune.bologna.it/trasporti/servizi/2:2983/31525/) (notizie
non recenti, da ricontrollare su Street View); [Wikipedia](https://it.wikipedia.org/wiki/Stazione_di_Bologna_Centrale).
**Non ancora verificato:** stato attuale del gioco a schermo, facciata e interni su foto, arredi del piazzale.

## Blocchi (ognuno: stage, prove, PR verso `develop`)

Partenza: ramo `stazione-centrale` da `origin/develop`. La copia principale ora è su `grafica-rendering` (PR #77): si lavora in
`/private/tmp/bologna-work/stage`.

**0. Rilievo** (piccolo). Questo piano in `piani/stazione-centrale.md`; voce in `TODO.md`. Screenshot del gioco (piazzale,
facciata, ogni piano, ogni banchina); Street View e Wikimedia Commons, solo riferimento, fuori dal repo. Scheda per ogni
piano e lato: verificato / supposto. Ciò che sottoterra non si vede da nessuna parte te lo chiedo in foto.

**1. Kiss&Ride** (medio). Uscita via Serlio, rami dall'asse Nord-Sud, rampa Carracci riservata ai taxi (segnaletica).
`lib/binari-plan.js` (`DRIVE` passa da una linea a un grafo di rami), `lib/binari-drive.js` (pareti, pavimenti, maschere),
`lib/binari-under.js`. Zone disegnate a pezzi, per non pagare 500 m di galleria quando non si vede.

**2. Taxi vivi** (medio). Nuovo `lib/taxi-rank.js`, sotto e nel piazzale: tassista al volante; il primo carica un passante
(cammina, sale), parte; gli altri avanzano; i nuovi arrivano da fuori vista. Veicoli veri del gioco (si rompono, bruciano; se
ne rubi uno il tassista scende, evento `eject`). Niente comparse o sparizioni a vista.

**3. Binari** (medio). `tools/build-rail.mjs` → `data/rail.json` da OSM; `lib/rail-net.js` disegna massicciata, traverse,
rotaie, scambi, pali e catenaria per zone. Sostituisce i binari finti di `layers/treni.js`. Controllo che palazzi e strade
generici non li coprano.

**4. Treno campione** (grande, **si ferma per la tua approvazione**). Il Rokk (ETR 421, due piani): cerco un modello CC0/CC BY,
altrimenti Blender su disegni e foto. Musi, carrelli, porte scorrevoli, vetri veri, interni, cabina, pantografo, fari.
Parti separate: porte che si aprono, vetri e fari che si rompono, pannelli che si ammaccano. Ti mando le immagini.

**5. Tutti i treni, in movimento** (grande).
- Modelli: Frecciarosa 1000 e 500, Frecciabanca (verificare che passi ancora), Intercittà, E.464, Vivalta, Popp, OBBB
  Reiljet e nightget, Taurus. Sostituiscono `lib/trains.js`.
- Nuovo `lib/train-run.js`: entra, frena, apre le porte, carica e scarica gente, fischia, chiude, riparte; tabelloni e
  annunci coerenti; di notte meno treni.
- Tutte le carrozze percorribili e collegate: il camminatore nelle coordinate della carrozza di `lib/train-deck.js` esteso a
  ogni treno, così a bordo si viaggia. Fuori dalla stazione il treno gira lontano e torna.
- Ostacolo mobile per persone e veicoli (`ctx.movers`, `lib/train-body.js`); chi sta sul binario sente il fischio e viene
  buttato a terra (mai ucciso il giocatore, `ctx.hurt`).

**6. Piazzale e facciata** (grande). Corsie taxi e bus come OSM, isole, pavimentazione, pensiline, paletti, rastrelliere,
cestini, orologi, insegne; facciata e pensilina rifinite dalla stessa inquadratura delle foto (`layers/stazione.js`,
`lib/station-model.js`). I bus di linea si fermano alle fermate vere.

**7. Piani interni** (grande). Uno alla volta: atrio e ali, sottopassaggi, Kiss&Ride, sala AV, banchine AV, ingresso
Carracci, piazzali Ovest ed Est. Scale mobili in movimento, ascensori usabili, segnaletica, negozi, sedute, folla
(`lib/station-crowd.js`, `lib/station-furnish.js`, `lib/rooms.js`).

**8. Passata finale.** Tutti i percorsi nei due sensi, giorno e notte; prestazioni; crediti; changelog; mappa
(`lib/visitabili.js`).

## Nomi (sempre storpiati)
Restano quelli già in uso (Frecciarosa, Rokk, Popp, Vivalta, OBBB, Tperr, Itallo, VYTTA). Da correggere: l'insegna e il locale
«Burger King» → **«Burger Kong»**. Ogni nuovo marchio del rilievo si aggiunge alla tabella.

## Distruttibilità
| Cosa | Come |
|---|---|
| Treni | vetri, fari, porte si rompono; pannelli ammaccati; non bruciano né deragliano (46–74 t per carrozza); tornano a posto lontano dalla vista |
| Taxi | come ogni auto |
| Pensiline bus, paletti, cartelli, arredi, barriere | a pezzi fisici (auto, razzi, calci) |
| Vetrate degli ingressi | si rompono (`lib/panes.js`) |
| Muri, solai, gallerie, colonne portanti, catenaria | restano: reggono i livelli sopra e sotto |
| Ala della sala d'attesa, squarcio, lapidi, orologio fermo | **mai** (memoria, `lib/protected.js`) |

## Rischi
- Treni in moto e collisioni: oggi muri e pavimenti dei treni sono fissi; vanno tolti e rifatti nel sistema della carrozza.
- Galleria lunga: griglie di collisione sotto terra (`geo.under`), rampa a Serlio che non deve bucare palazzi o strade.
- Prestazioni: il limite ora è la CPU (ogni disegno conta). Treni in `BatchedMesh`/istanze per zona, interni solo per le
  carrozze vicine, niente nuove luci con ombra né `discard`, al massimo 60 draw call per layer e 1,5 ms.
- Muri invisibili, sfarfallii sui pavimenti, persone che camminano sui binari o in corsia.

## Fuori da questo lavoro
People Mover/Marconi Express (voce a sé in TODO), interno del parcheggio P1 (solo l'imbocco).

## Verifica (per ogni blocco)
- `node test/run.mjs`, console senza errori, stage su `http://127.0.0.1:8150/`.
- Playwright: allagamento con `geo.move` di ogni piano fino a tutte le uscite; auto da via Svampa e dall'asse Nord-Sud fino a
  Serlio; taxi fino a Carracci; salire su un treno, viaggiare, scendere; `tools/check-steps.js`.
- Confronto foto/gioco dalla stessa inquadratura.
- `node tools/perf.mjs` prima e dopo, stessa sessione, sul piazzale e sulle banchine.
- Si pubblica su `main` solo se lo chiedi; alla fine ti dico cosa provare su `http://127.0.0.1:8017/`.

## Coda di lavoro (26/12): a subagent, poi un solo collaudo finale

Regole del proprietario: al massimo **due** agenti insieme (il Mac è lento), un blocco a testa in una copia propria, poi si
unisce e si controlla. Nessuna prova chiesta al proprietario fino alla fine: collauda tutto insieme.

1. In corso: distruzione della struttura sotterranea (`stazione-rotture`) · glitch di scale e piani (`stazione-glitch`).
2. Dopo il secondo: atrio e cortile della lapide dalle foto del proprietario (`stazione-atrio`).
3. Scale mobili e ascensori usabili.
4. Ingresso di via de' Carracci.
5. Sala e banchine AV (arredi).
6. Sottopassaggi e Kiss&Ride (arredi, segnaletica, folla).
7. Edifici esterni della stazione.
8. Passaggio piazza XX Settembre – viale Pietramellara (senza nome).
9. Piazzale: lampioni alti, cartelli, totem biglietti, defibrillatore.
10. Treni: carrozze collegate, salita e discesa, tabelloni e annunci, meno treni di notte, AV in movimento, vagone sospeso al binario 3 da controllare.
11. **Treni guidabili** (richiesta 26/12, cambia la scelta «arrivano e partono, non guidabili»): si sale in cabina e si guida sui binari veri (accelera, frena, scambi, fermate, porte, fischio), con gli altri treni che restano in servizio. Dopo il blocco 10. **Fatto** nel ramo `stazione-guida` (26/12): vedi `lib/train-drive.js`.
12. Passata finale: unire `origin/develop`, `tools/perf.mjs`, percorsi giorno e notte, crediti, changelog, mappa, `node test/run.mjs`.

### Rimasti dai blocchi fatti
Passata finale fatta il 26/12 notte (ramo `stazione-finale`): chiusi distruzione con pugni, calci e auto, colonne vuote,
balaustre, striscia di cielo verso via Serlio, pali sovrapposti, tabelloni inventati, cielo dalle scale, pedoni sopra le
scale aperte. Restano:
- unire `origin/develop` e `tools/perf.mjs` a Mac fermo (fps non misurati);
- suoni (treni, stazione) mai ascoltati con le orecchie;
- percorsi controllati con schermate, allagamento della mappa e controlli di geometria, non camminati né guidati a mano;
- vetrine sotto la pensilina ovest non entrabili; lapidi della facciata da confrontare con foto;
- non fatti: scale mobili AV a u -147…-262, ascensori a u -203 e u 174, seconde scale mobili e scale esterne di Carracci,
  Marconi Express, tornelli;
- il test delle scale può fallire col Mac molto carico.

## Dopo la stazione (richiesta 26/12 sera: il proprietario non c'è, si va avanti fino in fondo)
Prestazioni CPU (TODO, sezione «Prestazioni»): persone, traffico e piccioni lontani o fuori vista aggiornati meno spesso;
interni e dettagli non visibili non disegnati, per zone; unione degli oggetti (prima una prova piccola). Misure prima e dopo
con `tools/perf.mjs` a Mac fermo (nessun agente al lavoro). Ramo a sé, niente pubblicazione su `main`.

### Stato al 26/12, 20:00 (limite d'uso raggiunto, lavoro fermato)
- Uniti su `stazione-centrale`: distruzione sotterranea, glitch scale, atrio, edifici esterni, scale mobili e ascensori, piazzale e passaggio.
- A metà, fermi nelle loro copie (non uniti, forse non committati): `../stazione-carracci`, `../stazione-av`.
- Da fare: rifiniture treni (`../stazione-treni`, creata e vuota), treni guidabili, passata finale, poi prestazioni CPU.
