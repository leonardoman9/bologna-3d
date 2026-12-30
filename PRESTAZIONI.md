# Prestazioni per versione

Generato da `tools/release-perf.mjs`, non si modifica a mano. Sul Mac dell'autore, a 1080 righe, qualità «Elevata»,
senza il limite dello schermo, mediana di 3 giri. In ogni casella: **fotogrammi al secondo** (e differenza dalla
versione prima) · fotogrammi oltre 33 ms · blocco peggiore. Una versione più lenta di oltre il 10% non va in `main`.

| Versione | Data | Indipendenza, fermo | Indipendenza, in guida | Guida con scoppi | Piazza Maggiore, razzi | Piazza Maggiore | Memoria | Eccezione |
|---|---|---|---|---|---|---|---|---|
| 0.4.4 | 2026-12-30 | 63.4 · 4.2% · 36 ms | 48.3 · 5.7% · 90 ms | 51.7 · 6.1% · 185 ms | 42.3 · 5.5% · 56 ms | 70.8 · 0.2% · 68 ms | 2021 MB |  |
