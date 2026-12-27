# Prompt per la chat notturna sulla grafica

Copia tutto quello che sta sotto la riga in una chat nuova aperta in questa cartella.

---

Lavori su «Bologna in 3D» (questa cartella). Obiettivo di stanotte: **la grafica più bella possibile**.
Il mio giudizio su com'è adesso: fa schifo, piatta, da prototipo. Il primo tentativo (solo riflessi) non si vedeva.
Voglio un salto che si noti a colpo d'occhio, camminando per strada, senza cercarlo.

**Tempo: hai tutta la notte, circa 7-8 ore. Prendi tutto il tempo che serve.** Non consegnare il primo risultato
decente: itera finché il tempo non è usato bene. Io non ci sono: non farmi domande, non fermarti a un piano,
non chiudere con «vuoi che continui?». Se un dubbio resta, scegli la strada più prudente e annotalo.
Rispondimi in italiano, breve.

## Prima di tutto
- Leggi AGENTS.md, CONTRACT.md, TODO.md (voce «Migliorare la grafica e la pipeline di rendering»), README.md,
  NOTES.md e `piani/grafica-rendering.md`.
- `git status` e ListAgents: controlla che nessun'altra chat stia lavorando qui.
- Parti dal ramo `grafica-rendering`.

## Skill (già installate in ~/.claude/skills: usale davvero)
- Comincia da `threejs-skill-router` e `threejs-aaa-graphics-builder` (compresa la scorecard a 10 voci).
- Poi, secondo il bisogno: `threejs-visual-validation` (misure e prima/dopo), `threejs-lighting-and-gi`,
  `threejs-shadow-systems`, `threejs-screen-space-ambient-occlusion`, `threejs-image-pipeline`,
  `threejs-exposure-color-grading`, `threejs-bloom`, `threejs-atmosphere-aerial-perspective`,
  `threejs-procedural-materials`, `threejs-procedural-fields`, `threejs-parallax-occlusion-mapping`,
  `threejs-procedural-architecture`, `threejs-procedural-geometry`, `threejs-procedural-vegetation`,
  `threejs-precipitation-surfaces`, `threejs-temporal-stability`, `threejs-debug-profiler`.
- Molti esempi di quelle skill sono per WebGPU/TSL e Vite/TypeScript. Qui è WebGL2, moduli ES semplici, senza build
  né CDN: prendi il metodo, riscrivi il codice. Niente WebGPU, niente lightmap di tutta la città.
- Le skill che generano immagini, modelli o audio con servizi a pagamento (Gemini, Tripo, ElevenLabs): non usarle.
  Texture e modelli nuovi solo se CC0/CC BY, salvati nel repo e accreditati in CREDITS.md.
- Puoi cercare online progetti simili belli e leggerne il codice (es. StrandedKitty/streets-gl, MIT: CSM, SSAO,
  atmosfera). Accredita ciò che riusi.

## Cosa far vedere (in quest'ordine, salvo che la scorecard dica altro)
1. Superfici: intonaco, mattoni, selciato, asfalto, portici con rilievo, ruvidità, variazione, sporco, usura.
2. Ombre: nette e stabili vicino (cascate o una seconda shadow map vicina), ombre di contatto, occlusione ambientale.
3. Luce e colore: sole/cielo bilanciati, ombre fredde e luce calda, prospettiva aerea, tramonto e notte curati.
4. Geometria vicina: cornici, davanzali, infissi, gronde, comignoli, tende, vasi, verde, arredo di strada.
5. Finiture: riflessi, bagliori, pioggia e bagnato.

## Stato di partenza (leggilo, ti risparmia ore)
- In Impostazioni > Qualità grafica c'è **Elevata** (`ctx.fine`, `ctx.setFine`): riflessi del cielo su vernici e vetri
  (`lib/env-light.js`) e un passaggio finale (`lib/fine-pass.js`: contrasto, colore, bagliore).
- L'occlusione ambientale in `fine-pass.js` è **spenta** (`AO_AMOUNT = 0`): disegna righe su pavimenti e muri.
  Va risolta o riscritta.
- Da controllare: in Elevata un tombino a terra spariva e le strisce blu cambiavano aspetto (ordine e profondità
  degli strati piatti del suolo, disegnati senza depthWrite).
- Il target del passaggio finale è marcato `isXRRenderTarget` così three applica tone mapping e sRGB come sullo
  schermo; serve `texture.internalFormat = 'RGBA8'`, altrimenti con MSAA lo schermo è nero.
- Errori degli shader: si vedono solo con `?debug` nell'indirizzo.
- `lib/terrain.js` alza tutto negli shader; meteo, crateri, interni e luci si agganciano con `onBeforeCompile` e
  `customProgramCacheKey`: estendili, non sostituirli. Se avvolgi un materiale, dagli una chiave sua.
- Misure: `node tools/bench-graphics.mjs <cartella> alta|elevata` (ms per fotogramma, draw call, screenshot; in
  Elevata il conteggio delle draw call vede solo l'ultimo passaggio).
- Per giudicare un effetto confronta **sempre la stessa identica inquadratura** (gioco fermo con `ctx.frozen`,
  `setFine(false)` poi `setFine(true)`, due screenshot affiancati) e guardali. Se la differenza non salta all'occhio,
  non è abbastanza.

## Prestazioni
- Effetti nuovi in **Elevata**, puntando comunque a 60+ fps.
- **Alta** fra 50 e 60 fps. **Media** 60+.
- Se gli fps calano `main.js` spegne Elevata da solo: deve continuare a funzionare.
- Gli fps del Chrome senza finestra non valgono per il mio Mac: misura i ms prima e dopo e dillo.

## Come consegnare
- Un commit per miglioramento, ciascuno funzionante; righe con `tools/changelog.mjs` (--feature / --fix) e TODO.md.
- `node test/run.mjs` verde; porta tua, non la 8017 (è la mia).
- Autorizzo commit, push e PR verso `develop`. NON unirla, NON toccare main, NON pubblicare.
- Lascia la cartella sul tuo ramo, provo su http://127.0.0.1:8017/.
- Tieni in `piani/` una cartella di prima/dopo e alla fine scrivi: fatto / non fatto / non verificato, scorecard
  prima e dopo, cosa devo guardare e dove, link della PR.
