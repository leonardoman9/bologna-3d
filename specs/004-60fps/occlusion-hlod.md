# Non disegnare ciò che è nascosto (occlusion) e semplificare il lontano (HLOD)

Misure del 30/12/2026 sul commit 62db73e. **È una proposta: nel gioco non è cambiato niente.** Si costruisce solo se la approvi.

## In breve

| Opzione | Risposta |
|---|---|
| A. Occlusion «al volo» (chiedendo alla scheda video cosa si vede) | **Sì**, prima come prova misurata sul Mac |
| B. Occlusion «precalcolata» (una tabella fatta prima, via per via) | **No** |
| C. HLOD (unire e semplificare gli isolati lontani) | **No** |

## Parole usate

- **Disegno** (draw call): un ordine alla scheda video. Ogni ordine costa tempo al processore.
- **Occlusion culling**: non mandare l'ordine per ciò che sta dietro un muro.
- **HLOD**: sostituire tanti oggetti lontani con uno solo più semplice.
- **ms**: millisecondi per fotogramma. A 60 fps ce ne sono 16,7 in tutto.

## Cosa è stato misurato

- PC Linux (GTX 970, 4 core), Chrome senza finestra, 1920×1080, «Elevata», ore 11.
- Sei punti: angolo di Ugo Bassi (-52,-143), tre punti lungo via Indipendenza, Piazza Maggiore (10,40), Verdi (590,-262).
- Scena ferma. Per ogni disegno si è chiesto alla scheda video: **ne esce almeno un pixel?** Poi la stessa domanda per la scatola che lo contiene (è ciò che un sistema vero può sapere).
- Poi la stessa scena disegnata più volte, con e senza i disegni nascosti, alternando.

**Limiti.** Sul PC giravano altri lavori: i tempi assoluti (20–45 fps) non valgono, valgono le differenze. Il Mac non è stato misurato. Nessuna prova di notte, con pioggia, in volo o in movimento.

## Quanto è nascosto

| Punto | Disegni | Nascosti (scatola) | Processore: prima → dopo | Scheda video: prima → dopo |
|---|---|---|---|---|
| Ugo Bassi | 482 | 302 | 10,7 → 8,5 ms | 12,2 → 10,0 ms |
| Indipendenza, inizio | 430 | 239 | 13,6 → 10,4 | 22,0 → 20,4 |
| Indipendenza, 1/3 | 430 | 238 | 14,6 → 10,4 | 32,4 → 28,8 |
| Indipendenza, 2/3 | 603 | 368 | 13,0 → 9,7 | 12,8 → 11,0 |
| Piazza Maggiore | 598 | 323 | 18,2 → 13,6 | 23,9 → 22,1 |
| Verdi | 448 | 207 | 13,8 → 11,9 | 21,1 → 19,6 |

- **Disegni nascosti: 46–63% (media 56%)**, con 33–43% dei triangoli.
- Limite teorico, se si sapesse al pixel: 67–76% dei disegni, circa metà dei triangoli.
- Le ombre sono a parte (33–104 disegni per fotogramma) e non cambiano: ciò che è nascosto a te può fare ombra dove guardi.

### Da dove vengono i disegni (media dei sei punti, senza le ombre)

| Origine | Disegni | di cui nascosti |
|---|---|---|
| Luoghi fatti a mano | 96 | 70 |
| Persone | 69 | 2 |
| Città lontana | 66 | 59 |
| Città: strade, alberi, insegne e il resto | 66 | 42 |
| Veicoli | 61 | 36 |
| Cose aggiunte dopo il caricamento (non classificate) | 50 | 30 |
| Riquadri di città vicina | 40 | 18 |
| Facciate dettagliate (celle) | 26 | 12 |
| Arredo di strada | 25 | 12 |

Le persone risultano quasi mai nascoste perché ogni loro disegno raccoglie persone sparse: la scatola è enorme.

## A. Occlusion al volo — sì

**Come funziona.** A fine fotogramma, per ogni oggetto, si disegna invisibile la sua scatola e la scheda video risponde «si vede» o «no» (lo fa di serie WebGL2). La risposta arriva uno o due fotogrammi dopo; chi è nascosto non si disegna.

**Guadagno.**
- Misurato, con risposte perfette e istantanee: processore −1,9/−4,6 ms (media 3,2), scheda video −1,5/−3,6 ms.
- Misurato: fare le 360–540 domande costa al processore 1,0–1,4 ms (il loro costo sulla scheda video non è misurato).
- **Stima del guadagno netto: circa 2 ms di processore** (da 1 a 3) e 1,5–3 ms di scheda video, cioè qualche fps (per esempio da 35 a circa 39). Non bastano da soli per i 60.
- Si può fare meglio chiedendo meno spesso e non chiedendo per gli oggetti da un disegno solo vicinissimi (stima).

**Cosa si rompe, e rimedio.**
- **Comparsa in ritardo** girando l'angolo: è il rischio vero. Rimedi: scatole un po' più grandi; nascondere solo dopo alcuni «no» di fila, mostrare al primo «sì»; mai nascondere entro circa 25 m; dopo teletrasporto, esplosione o cambio di visuale si mostra tutto.
- **Muri sfondati e palazzi crollati:** nessun caso speciale. La domanda si fa su ciò che è disegnato davvero, quindi un foro apre la vista da solo (con il ritardo di sopra).
- **Interni, portici, stazione sotto e sopra:** stessa cosa, funziona da sé. Va provato camminando (porte, scale, portici).
- **Persone e veicoli in movimento:** scatola aggiornata ogni volta; dove non è affidabile (persone, particelle) non si nasconde.
- **Volo, torri, foto, mappa:** spento all'inizio.
- **Mac:** la scheda video dei Mac lavora in modo diverso e le risposte possono costare o tardare di più. Per questo si prova lì prima di decidere.

**Lavoro:** medio. Un modulo nuovo (tipo `lib/occlusion-query.js`), un interruttore per confrontare, le prove in `test/`.

**Passi.** 1) Prova con interruttore, misurata sul Mac alternando acceso/spento. 2) Si tiene solo se il guadagno netto è di almeno 1,5 ms e non si vede niente comparire. 3) Prove su sfondamenti, crolli, portici, stazione.

**Variante non provata:** calcolare il «nascosto» nel processore, usando le piante dei palazzi. Nessun ritardo, ma portici, fori e crolli andrebbero gestiti a mano. Da considerare solo se la prova sopra fallisce sul Mac.

## B. Occlusion precalcolata — no

Si calcola prima, per ogni pezzo di via, l'elenco di ciò che si vede.

- Guadagno (stima): al massimo quello di A, senza il costo delle domande; vale solo per le cose ferme, quindi non per veicoli e parte dei luoghi.
- **La distruzione la invalida:** un muro sfondato o un palazzo crollato aprono viste che la tabella non prevede, e comparirebbero buchi nella città.
- Va rigenerata a ogni modifica della mappa o di un luogo; va contro la regola «un luogo nuovo funziona da sé».
- Lavoro: grande.

## C. HLOD — no

La città lontana è già unita (nove riquadri in un disegno). Si è contato quanti disegni si risparmierebbero unendo anche, per isolati di 200 m, le cose ferme oltre 100 m con lo stesso materiale.

- Senza occlusion: da 5 a 62 disegni su circa 500 (stima: meno di 0,5 ms).
- **Con l'occlusion: da 0 a 8 disegni.** Quasi tutto il lontano è già nascosto.
- Semplificare i triangoli: oltre 100 m ne restano visibili 40–350 mila su 3–4 milioni (stima del guadagno: meno di 0,5 ms di scheda video).
- Costi: geometrie duplicate in memoria, pause per costruirle, e ogni foro o crollo andrebbe riportato anche nella copia unita.
- Lavoro: grande. Non ne vale la pena.
