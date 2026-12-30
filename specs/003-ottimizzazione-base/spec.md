# Ottimizzazione di base (0.4.4)

Richiesta dell'autore del 30/12: ottimizzare subito, prima della 0.5.0. Specifica approvata con il piano della notte.

## Traguardo
MacBook Air M4, «Elevata»: 45 fps stabili, nessuno scatto oltre 50 ms, meno memoria. Priorità a scatti e memoria.
Stima prima di cominciare (`research.md`): 45 fps ovunque sono improbabili con soli interventi locali.

## Vincoli
- Grafica identica, verificata a scena ferma.
- Niente cambi di qualità, risoluzione, densità o distanza; niente nuovi `discard`, `frustumCulled = false`, luci con ombra, dipendenze.
- Niente refactor o sistemi nuovi: vanno in «Proposte» e li approva l'autore.

## Requisiti
- **R1** Un pezzo di città scaricato non resta in memoria.
- **R2** La costruzione dei pezzi di città non rifà calcoli già fatti.
- **R3** Il comportamento non cambia: stesse facciate colpibili, stessi fori, stesse quote.
