import { STEPS, setUiScale, uiChosen, uiScale } from '../lib/ui-scale.js';
import { walkStep, perchedStep } from '../lib/treads.js';
import { planClimb, stepClimb, surface, supportAt, climbValid, jumpReason, landOn } from '../lib/parkour.js';
import * as Slide from '../lib/slide.js';
import * as Dropkick from '../lib/dropkick.js';
import * as THREE from 'three';
import { MapCamera } from '../lib/map-camera.js';
import { createFpFight, MOVES } from '../lib/fp-fight.js';
import { makeHeldPhone } from '../lib/held-phone.js';
import { punchSurface, punchSound, loadGround } from '../lib/punch-hit.js';
import { createVehiclePunch } from '../lib/vehicle-punch.js';
import { panes } from '../lib/panes.js';
import { savePhoto as storePhoto } from '../lib/photo-store.js';
import { MODE, saveKey } from '../lib/game-mode.js';
import { tutorialModal } from '../lib/tutorial-modal.js';
import { VOLUMES, getVolumes, setVolume, resetVolumes } from '../lib/audio-settings.js';
import { mountCommands } from '../lib/commands-menu.js';
import { createDynRes } from '../lib/dynamic-res.js';
import { installGfx, OPTIONS, encodeGfxValue, parseGfxValue } from '../lib/gfx-settings.js';
import { destructionOn, setDestruction } from '../lib/damage-switch.js';
import { goreLevel, setGore } from '../lib/gore.js';
import { SLOW_KEY, SLOW_LABEL, riding, slowAfterKey, walkSpeed } from '../lib/walk-pace.js';
import { notify } from '../lib/notify.js';
const EYE = 1.7, R = .4, PRESET_Q = { bassa: 0, media: 1, alta: 2, elevata: 3 }, Q_PRESET = { 0: 'bassa', 1: 'media', 2: 'alta', 3: 'elevata' };
// walk: stand at [x, z] looking at [x, y, z]; fly: camera and target
const PLACES = [
  { n: 'Piazza Maggiore', walk: [[-18, 2], [16, 13, 58]], fly: [[-60, 75, -125], [8, 5, 20]] },
  { n: 'Two Towers', walk: [[224, -60.2], [299, 33, -54]], fly: [[195, 85, -130], [298, 42, -52]] },
  { n: 'San Petronio', walk: [[24, 12], [15, 17, 58]], fly: [[95, 75, -40], [10, 14, 95]] },
  { n: 'Neptune', walk: [[-32, -36], [-26.9, 6, -51.7]], fly: [[-52, 20, -25], [-27, 5, -52]] },
  { n: 'Porta Saragozza', walk: [[-1078, 372], [-1046, 8, 365]], fly: [[-1130, 60, 440], [-1046, 5, 365]] },
  { n: 'Porta Galliera', walk: [[175, -1112], [140, 8, -1142]], fly: [[70, 60, -1230], [140, 5, -1135]] },
  { n: 'Giardini Margherita', walk: [[759, 1294], [700, 4, 1240]], fly: [[1100, 160, 1650], [759, 0, 1250]] },
  { n: 'Whole city', walk: null, fly: [[-900, 1900, 3300], [60, 0, 250]] },
  { n: 'San Luca', walk: [[-3622, 1634], [-3590, 14, 1631]], fly: [[-3705, 44, 1572], [-3572, 16, 1630]] },
];
export async function add(ctx) {
  const { camera, renderer, geo, touch, terrain: T } = ctx, cv = renderer.domElement, ui = document.getElementById('ui');
  if (!ctx.gfx) installGfx(ctx, { touch });
  let tutorialResume = false, tutorialWasPaused = false;
  ctx.tutorial = tutorialModal({
    pause() {
      tutorialResume = playing();
      tutorialWasPaused = !!ctx.paused;
      pause(true);
      release();
      drawBack(); fight.cancel(); clearTimeout(holdT);
      joy.x = joy.y = 0;
      for (const id of ptr.keys()) if (cv.hasPointerCapture?.(id)) cv.releasePointerCapture(id);
      ptr.clear(); down = null;
      $('#stick').classList.remove('on'); $('#stick i').style.transform = '';
    },
    resume() {
      pause(menuOpen || tutorialWasPaused);
      if (tutorialResume && !ctx.paused) lock();
      tutorialResume = tutorialWasPaused = false;
      hint();
    },
  });
  ui.innerHTML = `
  <aside id="quickhelp" aria-label="Comandi rapidi"><b>Comandi rapidi</b>
    <button type="button" data-help="menu"><kbd>Esc</kbd><span>Menu e impostazioni</span></button>
    <button type="button" data-help="bag"><kbd>I</kbd><span>Inventario</span></button>
    <button type="button" data-help="phone"><kbd>P</kbd><span>Telefono</span></button>
    <button type="button" data-help="journal"><kbd>J</kbd><span>Missioni</span></button>
    <button type="button" data-help="map"><kbd>M</kbd><span>Mappa</span></button><button type="button" id="help-spawn"><kbd>Z</kbd><span>Crea veicolo</span></button>
  </aside>
  <div id="stick" hidden><i></i></div><div id="dot" hidden></div><p id="hint" role="status" hidden></p><p id="act" hidden></p><button id="punch" hidden>Punch</button>
  <div id="pin" hidden><button id="here">Walk here</button><i></i></div>`;
  // ---- pause menu, opened with Esc (or the Menu button): views for settings, commands, credits and changelog
  const menu = document.createElement('div'); menu.id = 'menu'; menu.hidden = true;
  const volFields = VOLUMES.map(v => `<label class="menu-field menu-slider"><span>${v.label} <output id="vol-${v.id}-out" for="vol-${v.id}">${getVolumes()[v.id]}%</output></span><input id="vol-${v.id}" data-vol="${v.id}" type="range" min="0" max="100" step="5" value="${getVolumes()[v.id]}" aria-label="Volume ${v.label.toLowerCase()}"></label>`).join('');
  const gfxRows = OPTIONS.map(o => `<div class="menu-field"><span title="${o.title}">${o.label}</span><div id="menu-gfx-${o.key}" class="seg" role="group" aria-label="${o.label}">${o.values.map(v => `<button type="button" data-g="${o.key}" data-gv="${encodeGfxValue(v.v)}"${v.title ? ` title="${v.title}"` : ''}>${v.label}</button>`).join('')}</div></div>`).join('');
  menu.innerHTML = `
  <section id="menu-panel" role="dialog" aria-modal="true" aria-labelledby="menu-title" data-view="main">
    <header class="menu-head"><h2 id="menu-title">Bologna in 3D</h2><button id="menu-x" type="button" aria-label="Chiudi menu" title="Chiudi (Esc)">×</button></header>
    <div id="menu-main" class="menu-view">
      <div class="menu-top">
        <button id="menu-resume" class="menu-big primary" type="button">Riprendi</button>
        <a id="menu-home" class="menu-big ghost" href="./">Menu principale</a>
        <div id="menu-leave-confirm" class="reset-confirm" hidden role="alertdialog" aria-labelledby="leave-title">
          <p id="leave-title"><b>Sei sicuro?</b> Uscirai dal gioco.</p>
          <div class="reset-actions"><button id="menu-leave-no" type="button">No</button><button id="menu-leave-yes" type="button">Sì</button></div>
        </div>
        <div class="menu-two">
          <button id="menu-settings-btn" class="menu-big" type="button" aria-controls="menu-settings" aria-expanded="false">Impostazioni</button>
          <button id="menu-cmds-btn" class="menu-big" type="button" aria-controls="menu-cmds" aria-expanded="false">Comandi</button>
        </div>
        <div class="menu-two">
          <button id="menu-credits-btn" class="menu-big ghost" type="button" aria-controls="menu-credits" aria-expanded="false">Crediti</button>
          <button id="menu-log-btn" class="menu-big ghost" type="button" aria-controls="menu-log" aria-expanded="false">Changelog</button>
        </div>
      </div>
      <div id="menu-save-slot"></div>
      <section id="menu-go-section" class="menu-card">
        <h3 id="menu-go">Vai a</h3>
        <div id="menu-places">${PLACES.map((p, i) => `<button type="button" data-p="${i}">${p.n}</button>`).join('')}</div>
      </section>
    </div>
    <div id="menu-settings" class="menu-view" hidden>
      <div class="menu-subhead"><button id="menu-settings-back" class="menu-back" type="button">← Indietro</button><h3>Impostazioni</h3></div>
      <div class="settings-scroll">
        <section class="settings-sec" aria-labelledby="set-gfx">
          <h4 id="set-gfx">Grafica</h4>
          <div class="menu-field"><span title="Preset da Bassa a Elevata; modificando una singola voce la qualità diventa Personalizzato">Qualità grafica <em id="menu-gfx-custom" style="font-style:normal;font-size:11.5px;font-weight:700;color:var(--brick);margin-left:6px" hidden>Personalizzato</em></span><div id="menu-quality" class="seg" role="group" aria-label="Qualità grafica"><button type="button" data-q="0">Bassa</button><button type="button" data-q="1">Media</button><button type="button" data-q="2">Alta</button><button type="button" data-q="3">Elevata</button></div></div>
          ${gfxRows}
          <div class="menu-field"><span title="Quanta gente in giro: livelli più leggeri, il massimo «Elevata» corrisponde alla vecchia «Bassa»">Densità pedoni</span><div id="menu-density" class="seg" role="group" aria-label="Densità pedoni"><button type="button" data-d="0">Bassa</button><button type="button" data-d="1">Media</button><button type="button" data-d="2">Alta</button><button type="button" data-d="3">Elevata</button></div></div>
          <div class="menu-field"><span title="Quante auto e moto in giro, separata dai pedoni: «Elevata» corrisponde alla vecchia densità «Media» del traffico">Densità veicoli</span><div id="menu-traffic" class="seg" role="group" aria-label="Densità veicoli"><button type="button" data-td="0">Bassa</button><button type="button" data-td="1">Media</button><button type="button" data-td="2">Alta</button><button type="button" data-td="3">Elevata</button></div></div>
          <div class="menu-field"><span title="Righe disegnate (la larghezza segue la forma della finestra): meno è più veloce, più sfocato">Risoluzione</span><div id="menu-res" class="seg" role="group" aria-label="Risoluzione"><button type="button" data-r="0"></button><button type="button" data-r="2160"></button><button type="button" data-r="1440"></button><button type="button" data-r="1080"></button><button type="button" data-r="720"></button></div></div>
          <div class="menu-field"><span title="Più veloce: disegna al 70% e ingrandisce tenendo i bordi nitidi">Nitida veloce</span><div id="menu-sharp" class="seg" role="group" aria-label="Nitida veloce"><button type="button" data-r="-70" title="Più veloce: disegna al 70% e ingrandisce tenendo i bordi nitidi"></button></div></div>
          <div class="menu-field"><span title="Scelta esplicita: quando il gioco non tiene i 60 fps abbassa da solo la risoluzione di disegno (fino al 55%) e la rialza appena c’è margine; con l’occlusione ambientale attiva ingrandisce con Nitida veloce">Risoluzione dinamica</span><div id="menu-dynres" class="seg" role="group" aria-label="Risoluzione dinamica"><button type="button" data-dyn="1">On</button><button type="button" data-dyn="0">Off</button></div></div>
          <div class="menu-field"><span title="Solo mentre guidi: disegna all’85%, senza i dettagli delle facciate e con la vista un po’ più corta. A piedi torna tutto come prima. Accesa di partenza">Guida fluida</span><div id="menu-fluid" class="seg" role="group" aria-label="Guida fluida"><button type="button" data-fluid="1">On</button><button type="button" data-fluid="0">Off</button></div></div>
          <div class="menu-field"><span title="Legenda, mappa, scritte, finestre: tutto ciò che sta sopra la città">Dimensione interfaccia</span><div id="menu-ui" class="seg" role="group" aria-label="Dimensione interfaccia">${STEPS.map(v => `<button type="button" data-u="${v}">${v}%</button>`).join('')}</div></div>
          <p class="menu-hint">Preset e voci singole cambiano e si salvano subito; se una voce non corrisponde più al preset compare «Personalizzato». La distanza visuale è adattiva: in strada tra i palazzi si accorcia da sola (la nebbia nasconde il taglio), in alto o in volo si allunga fino al massimo scelto. Con «Risoluzione dinamica» accesa, la risoluzione si adatta da sola per tenere i 60 fps, restando tra il 55% e il 100% di quella scelta. Su schermi piccoli la dimensione dell’interfaccia si riduce da sola per restare dentro lo schermo.</p>
        </section>
        <section class="settings-sec" aria-labelledby="set-audio">
          <h4 id="set-audio">Audio</h4>
          <div class="menu-field"><span>Audio generale</span><button id="menu-sound" type="button" aria-pressed="true">Attivo</button></div>
          ${volFields}
          <p class="menu-hint">I volumi si salvano su questo dispositivo e si applicano subito. «Musica» regola i brani del telefono e la musica in città; «Radio» tutte le radio, del telefono e delle auto.</p>
        </section>
        <section class="settings-sec" aria-labelledby="set-controls">
          <h4 id="set-controls">Comandi</h4>
          <div class="menu-field"><span>Tasti, veicoli, mezzi pubblici e combinazioni di lotta</span><button id="menu-settings-cmds" type="button" aria-controls="menu-cmds">Apri i comandi</button></div>
          <p class="menu-hint">Tutto quello che si può fare, diviso per sezioni: camminare, lotta, armi, veicoli, mezzi pubblici, mappa, telefono, zaino e altro.</p>
        </section>
        <section class="settings-sec" aria-labelledby="set-game">
          <h4 id="set-game">Gioco</h4>
          <div class="menu-field"><span title="Sicura: segue sensi unici, divieti e viabilità. Fretta: la strada più veloce da A a B, anche contromano e senza le altre regole.">Modalità navigatore</span><div id="menu-navmode" class="seg" role="group" aria-label="Modalità navigatore"><button type="button" data-n="safe" title="Segue sensi unici, divieti e viabilità">Sicura</button><button type="button" data-n="fast" title="La strada più veloce, anche contromano e ignorando le altre regole">Fretta</button></div></div>
          <div class="menu-field"><span title="No: muri, strada, torri e monumenti restano interi; arredi, vetri e cartelli si rompono lo stesso">Distruzione</span><div id="menu-destruction" class="seg" role="group" aria-label="Distruzione"><button type="button" data-x="1">Sì</button><button type="button" data-x="0">No</button></div></div>
          <div class="menu-field"><span title="Leggero: metà sangue e niente arti staccati. No: niente sangue. I bambini non si feriscono in nessun caso">Sangue</span><div id="menu-gore" class="seg" role="group" aria-label="Sangue"><button type="button" data-blood="full">Completo</button><button type="button" data-blood="light">Leggero</button><button type="button" data-blood="off">No</button></div></div>
          <div class="menu-field"><span>Mappa</span><div id="menu-modes" class="seg" role="group" aria-label="Mappa"><button type="button" data-m="fly">Apri la mappa (M)</button></div></div>
          <label class="menu-field menu-slider" id="menu-time-field"><span>Ora del giorno <output id="menu-hour"></output></span><input id="menu-time" type="range" min="5.5" max="23" step="0.05" aria-label="Ora del giorno"></label>
          <div id="settings-weather-slot"></div>
        </section>
        <div class="settings-reset">
          <button id="menu-reset-settings" class="menu-wide" type="button">Ripristina predefiniti</button>
          <div id="menu-reset-confirm" class="reset-confirm" hidden role="alertdialog" aria-labelledby="reset-title">
            <p id="reset-title"><b>Ripristinare i valori iniziali?</b> Grafica, audio, comandi e gioco tornano come all’inizio. Missioni e salvataggi non cambiano.</p>
            <div class="reset-actions"><button id="menu-reset-no" type="button">Annulla</button><button id="menu-reset-yes" type="button">Sì, ripristina</button></div>
          </div>
          <p id="menu-settings-status" role="status" aria-live="polite"></p>
        </div>
      </div>
    </div>
    <div id="menu-cmds" class="menu-view" hidden>
      <div class="menu-subhead"><button id="menu-cmds-back" class="menu-back" type="button">← Indietro</button><h3>Comandi</h3></div>
      <div id="menu-cmds-body"></div>
    </div>
    <div id="menu-log" class="menu-view" hidden>
      <div class="menu-subhead"><button id="menu-log-back" class="menu-back" type="button">← Indietro</button><h3>Changelog</h3></div>
      <p id="menu-log-notice" style="margin:0 0 12px;padding:10px 12px;border-radius:10px;background:#ffe9c9;color:#6b2d16;border:1px solid #e0b07a;font-size:13px;line-height:1.4"><b>Avviso:</b> la prima missione è implementata, ma i dialoghi non sono ancora stati scritti: al loro posto compaiono i segnaposto «DA SCRIVERE».</p>
      <div class="credit-list" id="menu-log-list"><p>Caricamento…</p></div>
    </div>
    <div id="menu-credits" hidden>
      <h3>Crediti</h3>
      <div class="credit-list">
        <p><b>Dati della città</b> © OpenStreetMap contributors, licenza <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">ODbL</a>.</p>
        <p><b>Terreno</b> DTM 5×5 LiDAR della <a href="https://geoportale.regione.emilia-romagna.it/" target="_blank" rel="noopener">Regione Emilia-Romagna</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
        <p><b>Motore</b> Three.js (MIT, © three.js authors) · Rapier 3D (Apache 2.0, © Dimforge) · GLTFLoader, SkeletonUtils e BufferGeometryUtils (Three.js, MIT) · cannon-es (MIT) · meshoptimizer (MIT, © Arseny Kapoulkine) · FidelityFX Super Resolution 1 (MIT, © Advanced Micro Devices, Inc.).</p>
        <p><b>Veicoli</b> (auto, due ruote, furgoni, camion): modelli di <a href="https://vinish.dev/free-3d-models/" target="_blank" rel="noopener">Vinish.Dev</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Modificati: alleggeriti, ricolorati, divisi in parti (dettagli in models/CREDITS.txt). Auto di tutti i giorni: “<a href="https://sketchfab.com/3d-models/ace-11-low-poly-model-055ff8a21b8d4d279debca089e2fafcd" target="_blank" rel="noopener">Ace ’11</a>”, “<a href="https://sketchfab.com/3d-models/compact-07-low-poly-model-25c6874d173a4f6ca63e150bbd505686" target="_blank" rel="noopener">Compact ’07</a>”, “<a href="https://sketchfab.com/3d-models/kiri-10-low-poly-model-7fd6e15785fa4aa9bfd6e31eb7c97ba6" target="_blank" rel="noopener">Kiri ’10</a>”, “<a href="https://sketchfab.com/3d-models/urban-10-low-poly-model-2866efdfa943484391ef8313768e074d" target="_blank" rel="noopener">Urban ’10</a>”, “<a href="https://sketchfab.com/3d-models/sialia-sw-68-low-poly-model-eea2291a90f04a4b860c9e74be14f2d6" target="_blank" rel="noopener">Sialia SW ’68</a>”, “<a href="https://sketchfab.com/3d-models/fairheaven-sw-84-low-poly-model-aa0becb6e854422596cac6b21bf79787" target="_blank" rel="noopener">Fairheaven SW ’84</a>”, “<a href="https://sketchfab.com/3d-models/fairheaven-sw-80-low-poly-model-ff4cf29564094dc7bd18a8c18e988dc4" target="_blank" rel="noopener">Fairheaven SW ’80</a>” di Daniel Zhabotinsky, “<a href="https://sketchfab.com/3d-models/audi-a4-b55-avant-2f6aea1435bd4ad093146c019c8e0fb6" target="_blank" rel="noopener">Audi A4 B5.5 Avant</a>” di Tomasoo e “<a href="https://sketchfab.com/3d-models/kei-truck-13dc5e2aad2e4d00af57e8d99d7095e9" target="_blank" rel="noopener">Kei Truck</a>” di grs (sgrosjean), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Modificate: marchi e targhe tolti, tinte piatte, divise in parti.</p>
        <p><b>Treni</b>: High-Speed Train, Passenger Coach, Commuter Train, Electric Locomotive di <a href="https://vinish.dev/free-3d-models/trains" target="_blank" rel="noopener">Vinish.Dev</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Modificati: alleggeriti, ridipinti e adattati alla stazione. Automotrice ALn 663: <a href="https://sketchfab.com/3d-models/simple-italian-train-3d-model-2ce6f009744b4807a25ef5f7b4e36b8b" target="_blank" rel="noopener">Simple Italian Train 3D model</a> di <a href="https://sketchfab.com/pasticciona" target="_blank" rel="noopener">pasticcia</a>, CC BY 4.0, con texture ridotte.</p>
        <p><b>Cani 3D</b>: Labrador Retriever, Golden Retriever, German Shepherd, Border Collie, Beagle, Dachshund, Corgi, French Bulldog by <a href="https://vinish.dev/free-3d-models/" target="_blank" rel="noopener">vinish.dev</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> — <a href="https://vinish.dev/free-3d-models/dogs" target="_blank" rel="noopener">sorgente</a>. Modificati: orientamento e LOD per il gioco, scala reale.</p>
        <p><b>Piccioni 3D</b>: "Pigeon" by <a href="https://vinish.dev/free-3d-models/" target="_blank" rel="noopener">vinish.dev</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> — <a href="https://vinish.dev/free-3d-models/birds#pigeon" target="_blank" rel="noopener">sorgente</a>. Modificato: ridotto/riscalato per il gioco, LOD.</p>
        <p><b>Animazioni per pugni, calci e calcio volante, per rialzarsi, per caricarsi in spalla e per scansare i veicoli</b>: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), conversione BVH di B. Hahne; finanziamento NSF EIA-0196217.</p>
        <p><b>Bici elettrica</b>: “Cargo bike drive turn clean-constant” di Eelke, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> (tagliata e amplificata), freesound.org/s/523605.</p>
        <p><b>Magnum</b>: “<a href="https://sketchfab.com/3d-models/gameready-colt-python-revolver-3def6e3980e64dfa832f298004ce1b94" target="_blank" rel="noopener">GameReady: Colt Python Revolver</a>” di HYQQM, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>; adattato da SuperactiveGames e con materiali modificati.</p>
        <p><b>Braccia Magnum</b>: “<a href="https://sketchfab.com/3d-models/fps-pistol-animations-0d7a343dcb6f401197a73c91aee93f6d" target="_blank" rel="noopener">FPS pistol animations</a>” di Cransh, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>; texture, materiali e posa adattati.</p>
        <p><b>Molotov</b>: “<a href="https://poly.pizza/m/jsmWZYqVlM" target="_blank" rel="noopener">Molotov</a>” di CreativeTrio, <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0 1.0</a>; lancio adattato da “<a href="https://anim.gameasset.net/a/a-person-throws-molotov-cocktail-aggressively" target="_blank" rel="noopener">A Person Throws Molotov Cocktail Aggressively</a>” (gameasset.net, CC0 1.0).</p>
        <p><b>Suoni</b>: registrazioni da freesound.org (CC0 e CC BY), autori elencati in <a href="sounds/CREDITS.txt" target="_blank" rel="noopener">sounds/CREDITS.txt</a>; canto gregoriano di pubblico dominio (Internet Archive).</p>
        <p><b>Radio</b> (telefono e veicoli), in diretta dai loro server: <a href="https://www.radiocittafujiko.it/" target="_blank" rel="noopener">Radio Città Fujiko</a>, <a href="https://www.radiosanluchino.it/" target="_blank" rel="noopener">Radio San Luchino</a>, <a href="https://neuradio.it/" target="_blank" rel="noopener">Neu Radio</a>, <a href="https://www.ondarossa.info/" target="_blank" rel="noopener">Radio Onda Rossa</a>, <a href="https://www.radiondadurto.org/" target="_blank" rel="noopener">Radio Onda d’Urto</a>, <a href="https://www.sherwood.it/" target="_blank" rel="noopener">Radio Sherwood</a>. I loghi nella ruota delle radio appartengono alle rispettive radio e si caricano dai loro siti.</p>
        <p><b>Musica techno</b> (Piazza Scaravilli e casse in strada; estratti tagliati e livellati): “Terror and torture”, “What went wrong in Roswell”, “Fireeee” di Volvo Motorboys (<a href="https://archive.org/details/onmp120" target="_blank" rel="noopener">ON-Mix</a>, <a href="https://creativecommons.org/licenses/by/3.0/nl/" target="_blank" rel="noopener">CC BY 3.0 NL</a>) · “Tetotas” di F5 (<a href="https://archive.org/details/onmp194" target="_blank" rel="noopener">ON-Mix</a>), “OUT” di Woopekken on Babbochjas (<a href="https://archive.org/details/onmp171" target="_blank" rel="noopener">ON-Mix</a>), “Sklave” di Spoiled Egg (<a href="https://archive.org/details/onmp179" target="_blank" rel="noopener">ON-Mix</a>), <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a> · “Abducted 1” di Raszia (<a href="https://archive.org/details/ZIMMER080" target="_blank" rel="noopener">Zimmer</a>, <a href="https://creativecommons.org/licenses/by/3.0/de/" target="_blank" rel="noopener">CC BY 3.0 DE</a>).</p>
        <p><b>Suoni CC BY</b> (tagliati, in mono e livellati): “spring accordion_180312.wav” di miastodzwiekow, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, freesound.org/s/149254 · “accordion street musician 01 121205_00.wav” di klankbeeld, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, freesound.org/s/172314 · “Urban Arrow Ebike drive” di Eelke, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, freesound.org/s/523601 · “Electric bicycle in forest 0108 PM 250304_1053” di klankbeeld, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, freesound.org/s/791973 · “Electric bicycle in forest 0109 PM 250304_1053” di klankbeeld, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, freesound.org/s/791978 · “Motorcycle riding on Plymouth st.” di j.choi03, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, freesound.org/s/868514 · “street violinist Rade Jovanovic Vrcinac.wav” di Tomlija, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, freesound.org/s/98263 · “26.07.19- Street Ambiance - Street Violinist, Traffic, Birdsongs, and Pedestrians” di Valerie-Vivegnis, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, freesound.org/s/864399.</p>
        <p><b>Graffiti</b> ritagliati da fotografie di Wikimedia Commons (prospettiva, muro tolto, luce): “<a href="https://commons.wikimedia.org/wiki/File:Graffiti_BZ_NORD.jpg" target="_blank" rel="noopener">Graffiti BZ NORD</a>” di Bartleby08, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · “Bombs” di Vitoria F Silva (CC0) e “Garage door graffiti-vandalism” di Francki (pubblico dominio).</p>
        <p><b>Suoni di treni e stazione</b> (tagliati, in mono e livellati): “Fast Freight Train Clickety-Clack over Track Joint” di WeenyBeany, CC BY 4.0, freesound.org/s/769890 · “Skytrain Acceleration FS.wav” di Sailor55, CC BY 4.0, freesound.org/s/87317 · “Porta Nuova Railway Station Atrium - Turin” di lucavitt, CC BY 3.0, freesound.org/s/403322.</p>
        <p><b>Altri crediti</b>: <a href="CREDITS.md" target="_blank" rel="noopener">CREDITS.md</a> · <a href="README.md" target="_blank" rel="noopener">README.md</a>.</p>
      </div>
      <button id="menu-credits-back" class="menu-big">← Indietro</button>
    </div>

  </section>`;
  document.body.append(menu);
  // what only free play and the test bench offer: choosing the hour, being taken somewhere. The menu leads back to the choice of game
  if (!MODE.tools) for (const s of ['#menu-time-field', '#menu-go-section']) menu.querySelector(s).style.display = 'none';
  const $menu = s => menu.querySelector(s);
  { const st = document.createElement('style'); st.textContent = 'body.map-open #drive, body.map-open #drivekeys, body.map-open #drivepad, body.map-open #transit-hud, body.map-open #rb-status, body.map-open #tobacco-hud { display: none !important; }'; document.head.append(st); }
  // ---- photo mode: free camera around the player, filters, time of day and a clean PNG
  const photoUI = document.createElement('div'); photoUI.id = 'photo-ui'; photoUI.hidden = true;
  photoUI.innerHTML = `<div class="ph-row"><b>Foto</b><div class="ph-modes" role="group" aria-label="Vista"><button type="button" data-pmode="fp" aria-pressed="true">Prima persona</button><button type="button" data-pmode="ext" aria-pressed="false">Estesa</button></div><button id="photo-exit" type="button">Esci (K)</button></div>
    <div class="ph-row"><label>FOV <input id="photo-fov" type="range" min="25" max="95" step="1" value="62"><output id="photo-fovv">62</output></label><label>Ora <input id="photo-time" type="range" min="0" max="24" step="0.05"><output id="photo-timev"></output></label><label>Sfocatura <input id="photo-dof" type="range" min="0" max="1" step="0.05" value="0"><output id="photo-dofv">0</output></label></div>
    <div class="ph-filters" id="photo-filters" role="group" aria-label="Filtro"></div>
    <div class="ph-row"><span class="ph-help" id="photo-help">Trascina per guardare · rotella per FOV · K/Esc per uscire</span><span id="photo-msg" class="ph-msg" aria-live="polite"></span><button id="photo-save" type="button">Salva sul telefono</button></div>`;
  document.body.append(photoUI);
  if (!MODE.tools) photoUI.querySelector('#photo-time').closest('label').style.display = 'none';
  { const st = document.createElement('style'); st.textContent = `body.photo-mode #quickhelp, body.photo-mode #street-now, body.photo-mode #tobacco-hud, body.photo-mode #poi-menu, body.photo-mode #minimap, body.photo-mode #minimap-info, body.photo-mode #act, body.photo-mode #punch, body.photo-mode #hint, body.photo-mode #dot, body.photo-mode #pin, body.photo-mode #transit-hud, body.photo-mode #rb-status, body.photo-mode #menu, body.photo-mode #phone, body.photo-mode #eat-bar, body.photo-mode #verdi-hud { display: none !important; }
    #photo-ui { position: fixed; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 8; display: flex; flex-direction: column; gap: 8px; width: min(540px, calc(calc(100vw / var(--ui, 1)) - 24px)); padding: 10px 12px; background: #1c1714e6; color: #fff8ee; border-radius: 12px; box-shadow: 0 8px 34px #0008; font-size: 13px; }
    #photo-ui[hidden] { display: none; } #photo-ui label[hidden] { display: none; } #photo-ui .ph-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    #photo-ui .ph-row b { margin-right: auto; font-size: 14px; letter-spacing: .02em; } #photo-ui label { display: flex; align-items: center; gap: 6px; flex: 1 1 150px; min-width: 0; color: #f1e6d8; }
    #photo-ui input[type=range] { flex: 1 1 auto; min-width: 0; accent-color: #e07b4f; height: 24px; } #photo-ui output { width: 2.8em; text-align: right; font-variant-numeric: tabular-nums; color: #ffd9b8; }
    #photo-ui .ph-filters { display: flex; flex-wrap: wrap; gap: 6px; } #photo-ui .ph-filters button, #photo-ui #photo-exit, #photo-ui #photo-save { min-height: 32px; padding: 0 10px; border-radius: 7px; background: #3a2f28; color: #fff8ee; font-size: 12.5px; font-weight: 600; }
    #photo-ui .ph-filters button[aria-pressed=true], #photo-ui .ph-modes button[aria-pressed=true] { background: #b5532e; } #photo-ui .ph-filters button:hover, #photo-ui .ph-modes button:hover, #photo-ui #photo-exit:hover, #photo-ui #photo-save:hover { background: #5a463a; }
    #photo-ui .ph-modes { display: flex; gap: 6px; } #photo-ui .ph-modes button { min-height: 30px; padding: 0 10px; border-radius: 7px; background: #3a2f28; color: #fff8ee; font-size: 12.5px; font-weight: 600; }
    #photo-ui #photo-save { background: #a8432a; margin-left: auto; } #photo-ui .ph-help { color: #cdbfb0; font-size: 11.5px; flex: 1 1 200px; } #photo-ui .ph-msg { color: #ffd9b8; font-size: 12px; }
    #photo-flash { position: fixed; inset: 0; background: #fff; opacity: 0; pointer-events: none; z-index: 9; transition: opacity .25s; }
    @media (max-width: 640px) { #photo-ui { bottom: calc(8px + env(safe-area-inset-bottom)); padding: 8px; gap: 6px; } #photo-ui .ph-help { display: none; } }`; document.head.append(st); }
  const flash = document.createElement('div'); flash.id = 'photo-flash'; document.body.append(flash);
  const $ = s => ui.querySelector(s);
  const punchButton = $('#punch');
  const map = new MapCamera(camera, cv, { bounds: ctx.city.bounds, lift: () => T?.lift ?? 0, pick: (o, d) => T ? T.hit(o, d) : null, floor: (a, b) => Math.max(3, H(a, b) - (T?.lift || 0) + 3) }); map.zoomToCursor = !touch; map.minDistance = 260; ctx.mapCamera = map;      // closer than this the map would just be the street view
  // Everything here is flat: heights are measured from the local ground. In Fly the whole view stands on the ground below its
  // target, so it glides over the hills in one piece; T.lift is that ground level, and T.before() adds it while drawing.
  const H = (a, b) => T ? T.height(a, b) : 0, land0 = () => { if (T) T.lift = H(map.target.x, map.target.z); };
  let yaw = 0, pitch = 0, x = 0, z = 0, lift = 0, rise = 0; const keys = new Set(), joy = { x: 0, y: 0 }, v = new THREE.Vector3(), q = new THREE.Vector3();
  // the controller (lib/gamepad.js) writes here what is analogue; everything else reaches the game as keys and clicks
  const pad = ctx.padInput = { x: 0, y: 0, run: false, active: false };
  if (!camera.parent) ctx.scene.add(camera);
  let winded = 0, calm = 0;                                  // blows thrown in a row: after a flurry one is out of breath
  const fight = createFpFight(ctx, camera, {
    onStart: name => {
      const heavy = !!MOVES[name].leg || name === 'uppercut' || fight.state.power > 1.6;
      ctx.audio?.play?.(heavy ? 'swingHeavy' : 'swing');
      if (heavy || Math.random() < (name === 'jab' ? .2 : .55)) ctx.audio?.play?.('effort', heavy ? 1 : .6);      // the grunt of the effort
      winded++;
    },
    onHit: (name, mv) => strike(name, mv),
    aim: () => kickAim(),
  });
  // where the kick goes: by what part of somebody the aiming dot is on, else just by how high one looks
  function kickAim() {
    const z = ctx.people?.aimZone?.(yaw, pitch);
    if (z) return { down: 'down', head: 'high', body: 'mid', legs: 'low' }[z];
    return pitch > .15 ? 'high' : pitch < -.5 ? 'low' : 'mid';
  }
  loadGround(ctx);
  const fists = createVehiclePunch(ctx), glazing = panes(ctx);
  // indoors one may be walked by a room's own driver (stairs, cinema, station): fists work there as in the street
  const afoot = () => ctx.mode === 'walk' && !ctx.falling && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated);
  // what a wound-up blow gives back: one is pushed off what one has hit, more off a wall or a car than off a body
  const recoil = { x: 0, z: 0 };
  const rebound = v => { recoil.x = Math.sin(yaw) * v; recoil.z = Math.cos(yaw) * v; };
  // the blow has arrived: somebody (or a pigeon), else whatever solid thing is there, else only air
  function strike(name, mv) {
    const side = name === 'cross' || name === 'uppercut' ? 1 : -1;
    const at = !mv.leg || name === 'highkick' ? pitch : Math.min(pitch, name === 'lowkick' ? -.6 : -.3);
    const power = fight.state.power, times = 1 + Math.round((power - 1) * 1.5);      // a wound-up blow counts for several
    ctx.blowBonus = fight.state.bonus * power; ctx.blowPower = power;
    if (mv.leg && name !== 'highkick') ctx.carry?.boot?.(yaw, power);      // what lies about is sent flying
    const person = ctx.people.punch(yaw, pitch, name); ctx.blowBonus = ctx.blowPower = 1; fight.state.struck = person;
    if (person) { rebound((power - 1) * 1.2); return fight.connect(mv.daze * power, side); }
    if (ctx.stationKick?.(yaw, mv.leg)) { fight.connect(mv.daze * power, side); return rebound((power - 1) * 2); }
    let hit = punchSurface(ctx, yaw, at); if (!hit && name === 'lowkick') hit = punchSurface(ctx, yaw, Math.min(pitch, -.3));
    ctx.punched = hit; if (!hit) return;
    fight.connect(mv.daze * power, side); rebound((power - 1) * 2.8);
    punchSound(ctx, hit);
    if (mv.leg) ctx.audio?.play?.(mv.sound, .5, { x: hit.x, z: hit.z });
    for (let i = 0; i < times; i++) ctx.colonne?.punch?.(hit);        // masonry gives way to enough blows
    glazing.punch(hit);                                               // and glass to one
    ctx.stationStrike?.(hit, mv.leg ? times * 2 : times);             // the station underground too
    if (hit.vehicle) for (let i = 0; i < times; i++) fists.punch({ ...hit.vehicle, x: hit.x, y: hit.y, z: hit.z, shove: name === 'teep' || power > 2 });
    if (hit.bike && hit.bike.state === 0) ctx.props?.knock?.(hit.bike, -Math.sin(yaw) * 1.3 * power, -Math.cos(yaw) * 1.3 * power, 0, .6);      // over it goes
  }
  // which hands are taken: cigarette, joint, food or drink in the right one, the phone in the one that took it out
  function takenHands() {
    fight.state.rightBusy = !!ctx.food?.held || !!ctx.tobacco?.smoking || ctx.phoneHand === 1;
    fight.state.leftBusy = ctx.phoneHand === -1;
  }
  function punch(power = 1) {
    if (drop) return;
    if (ctx.carry?.holding || ctx.handsBusy) return;                     // while carrying, E throws and G puts down (Q does not punch)
    if (ctx.weapons?.armed) { ctx.weapons.fire(); return; }              // a weapon in hand: the same click and Q fire it
    if (!afoot() || !ctx.people?.punch) return;
    takenHands(); fight.press({ low: pitch < -.5, power });   // looking well down: at somebody on the ground
  }
  // the right button (or Punch held down, on a touch screen)
  function kick(power = 1) {
    if (ctx.carry?.holding || ctx.handsBusy || ctx.weapons?.armed || !afoot() || !ctx.people?.punch) return;
    if (drop) return;
    if (airborne() && !vault && lift > .12) return dropkick(power);      // in the air: both feet
    takenHands(); fight.press({ kick: true, power });
  }
  // ---- blows are wound up while the button is held and given when it is let go: a quick click is the ordinary blow
  const TAP = .18, FULL = 1.1; let charge = null;
  const meter = document.createElement('i'); meter.style.cssText = 'position:fixed;left:50%;top:calc(50% + 26px);width:60px;height:5px;margin-left:-30px;border-radius:3px;background:#0007;pointer-events:none;z-index:4;overflow:hidden'; meter.hidden = true;
  meter.append(document.createElement('b')); meter.firstChild.style.cssText = 'display:block;height:100%;background:#ffb02e'; document.body.append(meter);
  const power = () => Math.max(0, Math.min(1, ((performance.now() - charge.at) / 1000 - TAP) / (FULL - TAP)));
  const drawBack = () => { charge = null; meter.hidden = true; fight.windup(0); };
  function begin(kind) {
    if (kind === 'punch' && ctx.weapons?.current === 'molotov' && ctx.weapons?.drawn && !ctx.paused && !ctx.frozen) { charge ||= { kind, at: performance.now(), weapon: 'molotov' }; return; }
    // Other weapons fire immediately; an airborne kick does not wind up.
    if (ctx.weapons?.armed || ctx.carry?.holding || ctx.handsBusy || drop || !afoot() || !ctx.people?.punch || (kind === 'kick' && airborne() && !vault && lift > .12)) return kind === 'kick' ? kick() : punch();
    charge ||= { kind, at: performance.now() };
  }
  function letGo(kind) {
    if (charge?.kind !== kind) return; const c = power(), weapon = charge.weapon; drawBack(); if (ctx.mode !== 'walk' || ctx.paused || ctx.frozen) return;
    if (weapon) { if (ctx.weapons?.current === weapon && ctx.weapons?.drawn) ctx.weapons.fire(c); return; }
    (kind === 'kick' ? kick : punch)(1 + 1.6 * c);
  }
  addEventListener('mouseup', e => { if (e.button === 0) letGo('punch'); else if (e.button === 2) letGo('kick'); });
  addEventListener('keyup', e => { if (e.code === 'KeyQ') letGo('punch'); });
  addEventListener('blur', drawBack);
  function winding() {
    if (!charge) return;
    if (!afoot() || ctx.paused || ctx.frozen || ctx.carry?.holding || ctx.handsBusy || (charge.weapon ? ctx.weapons?.current !== charge.weapon || !ctx.weapons?.drawn : ctx.weapons?.armed)) return drawBack();
    const c = power(); if (!charge.weapon) { takenHands(); fight.windup(c); } meter.hidden = !c; meter.firstChild.style.width = c * 100 + '%'; meter.firstChild.style.background = c >= 1 ? '#ff4a2e' : '#ffb02e';
  }
  // ---- the dropkick: the jump carries on along the way one looks, at the speed one had (lib/dropkick.js)
  let drop = null;
  function dropkick(power = 1) {      // wound up on the ground and let go in the air, it flies farther and hits harder
    const v = Math.max(4.5, Math.min(11, Math.hypot(vel.x, vel.z) + 1.5)) * (1 + (power - 1) * .2);
    fight.cancel(); crouched = false; slide = momentum = null;
    drop = Dropkick.start(-Math.sin(yaw), -Math.cos(yaw), v); drop.power = power;
    rise = Math.max(rise, 1.6 + (power - 1) * .35);
    ctx.audio?.play?.('swingHeavy'); ctx.audio?.play?.('effort', 1);
  }
  // the feet have reached something: once, whoever is there, else whatever is there
  function dropStrike(blocked) {
    if (drop.phase !== 'fly' || drop.hit || drop.t < .1) return;
    const power = drop.power || 1;
    if (!drop.booted && drop.t > .3) { drop.booted = true; ctx.carry?.boot?.(drop.yaw, power); }
    ctx.blowPower = power; const felled = ctx.people?.dropkick?.(drop.ux, drop.uz); ctx.blowPower = 1;
    if (felled) { drop.hit = true; drop.v *= .2; fight.connect(2.4 * power, 1); return; }
    // looking for objects walks the whole scene: only a couple of times, and on running into something
    if (!blocked && !(drop.probes < 2 && drop.t > (drop.probes ? .36 : .2))) return;
    drop.probes++;
    let hit = null;
    if (ctx.people?.punch?.(drop.yaw, -.1, 'highkick')) drop.hit = true;      // pigeons, and the figures other layers own
    else if (ctx.stationKick?.(drop.yaw, true)) drop.hit = true;
    else if ((hit = punchSurface(ctx, drop.yaw, -.35)) && hit.t < 1.45) {
      drop.hit = true; ctx.punched = hit; punchSound(ctx, hit); ctx.audio?.play?.('hitKick', 1, { x: hit.x, z: hit.z });
      for (let i = 0; i < Math.round(3 * power); i++) ctx.colonne?.punch?.(hit);
      glazing.punch(hit); ctx.stationStrike?.(hit, Math.round(4 * power));
      if (hit.vehicle) for (let i = 0; i < Math.round(2 * power); i++) fists.punch({ ...hit.vehicle, x: hit.x, y: hit.y, z: hit.z, shove: true });
      if (hit.bike && hit.bike.state === 0) ctx.props?.knock?.(hit.bike, drop.ux * 4, drop.uz * 4, 0, .6);
    }
    if (drop.hit) { drop.v = hit ? 0 : drop.v * .2; fight.connect(2.4, 1); }
  }
  // after the player has moved: meant and done are this frame's metres
  function dropStep(dt, done, meant) {
    if (!drop) return;
    const was = drop.phase;
    if (!Dropkick.step(drop, dt, airborne(), done, meant)) { drop = ctx.player.slide = null; return; }
    if (was === 'fly' && drop.phase === 'down') { ctx.audio?.play?.('bodyFall', 1); fight.connect(1.6, -1); }
    if (drop.stuck > .06) { dropStrike(true); drop.v = 0; } else dropStrike(false);
  }
  let holdT = 0, held = false;
  punchButton.style.cssText += ';user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
  punchButton.addEventListener('pointerdown', e => { held = false; clearTimeout(holdT); if (ctx.weapons?.current === 'molotov' && ctx.weapons?.drawn) { held = true; begin('punch'); try { punchButton.setPointerCapture(e.pointerId); } catch {} } else if (!ctx.weapons?.armed) holdT = setTimeout(() => { held = true; kick(); }, 230); });
  punchButton.addEventListener('pointerup', () => { if (charge?.weapon === 'molotov') letGo('punch'); });
  punchButton.addEventListener('pointercancel', () => { if (charge?.weapon === 'molotov') drawBack(); });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) punchButton.addEventListener(n, () => clearTimeout(holdT));
  punchButton.addEventListener('contextmenu', e => e.preventDefault());
  function animatePunch(dt) {
    glazing.update(dt); winding();
    // one's own arms go only when the fists are there instead
    ctx.punching = fight.active && fight.drawn ? 2 : 0;
    ctx.kicking = fight.drawn && !!MOVES[fight.state.move]?.leg;
    if (touch) { const hidden = !afoot() || !ctx.people?.punch || !!ctx.carry?.holding || !!ctx.handsBusy; if (punchButton.hidden !== hidden) punchButton.hidden = hidden; const word = ctx.weapons?.armed ? 'Fuoco' : 'Punch'; if (punchButton.textContent !== word) punchButton.textContent = word; }
    if (!afoot() || ctx.carry?.holding || ctx.handsBusy || ctx.weapons?.armed) { if (fight.active) fight.cancel(); return; }
    takenHands(); fight.update(dt);
    if (fight.state.move) calm = 0; else if (winded && (calm += dt) > .7) { if (winded > 3) ctx.audio?.play?.('breath'); winded = 0; }
  }

  // ---- mouse look: the cursor is captured, as in a game, until Esc
  // If the browser refuses or drops the capture, "soft" mode does the same job: the view follows the
  // mouse without any button, and keeps turning while the cursor rests near the edge of the window.
  let pin = null, picking = false, soft = false, gotAt = -1e9, mouse = null, menuOpen = false, wasLocked = false, unlockAt = -1e9; const locked = () => document.pointerLockElement === cv, playing = () => locked() || soft || pad.active;
  let mine = false; const unlock = () => { unlockAt = performance.now(); if (document.pointerLockElement) { mine = true; document.exitPointerLock(); } };
  // Firefox-based browsers (Zen included) can leave the whole computer's mouse stuck after a real capture, so they never get one.
  // Any panel of any layer that frees the mouse does it on purpose: that is not an Esc, and must not bring up the menu.
  const exit = document.exitPointerLock?.bind(document);
  if (exit) document.exitPointerLock = () => { if (document.pointerLockElement) { mine = true; unlockAt = performance.now(); } exit(); };
  const CAPTURE = !/Firefox\//.test(navigator.userAgent);
  let want = false;                              // false after Esc: nothing may grab the mouse again until the next click
  // The phone is a side panel: the game and the keyboard keep running, only the mouse is freed so its buttons can be clicked.
  let phoneLook = false, phoneResume = false;
  const goSoft = () => { if (!want || pad.active || ctx.tutorial?.open || phoneLook || photo || touch || ctx.mode !== 'walk' || locked()) return; soft = true; hint(); };
  function lock() {
    if (pad.active || ctx.tutorial?.open || phoneLook || photo || touch || ctx.mode !== 'walk' || locked()) return;
    want = true; if (!CAPTURE) return goSoft();
    try { cv.requestPointerLock()?.catch?.(goSoft); setTimeout(goSoft, 400); } catch { goSoft(); }
  }
  function setPhoneLook(on) {
    if (on === phoneLook) return;
    phoneLook = on;
    if (on) { for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']) keys.delete(key); phoneResume = locked() || soft; if (locked()) unlock(); want = soft = false; mouse = null; hint(); }
    else { const resume = phoneResume; phoneResume = false; hint(); if (resume && !menuOpen) lock(); }
  }
  ctx.setPhoneLook = setPhoneLook;
  document.addEventListener('pointerlockchange', () => {
    if (locked()) { if (!want) { unlock(); return; } gotAt = performance.now(); soft = false; wasLocked = true; }
    else {
      const was = wasLocked && !mine; wasLocked = mine = false;
      const panel = document.getElementById('mission-talk')?.hidden === false || document.getElementById('journal')?.hidden === false || document.getElementById('note')?.hidden === false || document.getElementById('tobacco-panel')?.hidden === false || document.getElementById('verdi-panel')?.hidden === false || document.getElementById('shop-panel')?.hidden === false || document.getElementById('phone')?.hidden === false || document.getElementById('dealer-panel')?.hidden === false || document.getElementById('bar-panel')?.hidden === false || document.getElementById('rave-bar')?.hidden === false || document.getElementById('caffe-panel')?.hidden === false || document.getElementById('cinema-bar')?.hidden === false || document.getElementById('sit-menu')?.hidden === false || document.getElementById('sit-paper')?.hidden === false || document.getElementById('sb-bar')?.hidden === false;
      // the browser can swallow Esc while the mouse is captured: losing the capture without us asking means "open the menu"
      if (was && !menuOpen && !ctx.tutorial?.open && performance.now() - unlockAt > 300 && !panel) openMenu();
      else if (performance.now() - gotAt < 500) goSoft();
    }
    hint();
  });
  document.addEventListener('pointerlockerror', goSoft);
  const release = () => { want = soft = false; phoneResume = false; mouse = null; keys.clear(); unlock(); hint(); };
  for (const n of ['blur', 'pagehide']) addEventListener(n, release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  function hint(text) {
    const h = $('#hint'), walk = ctx.mode === 'walk';
    if (menuOpen) text = '';
    else if (!text) text = '';
    h.textContent = text; h.hidden = !text;
    $('#dot').hidden = !(walk && playing()); ui.classList.toggle('playing', walk && playing()); if (!picking) cv.style.cursor = walk && soft ? 'none' : '';
  }
  // ---- choose a starting point from above
  const KEY = saveKey('bologna-start'), save = s => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {} };
  const saved = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && [s.x, s.z, s.yaw].every(Number.isFinite) ? s : null; } catch { return null; } };
  function openMap() {
    const cx = ctx.mode === 'walk' ? x : clampX(map.target.x), cz = ctx.mode === 'walk' ? z : clampZ(map.target.z);
    unlock(); camera.position.set(cx, 330, cz + 40); map.target.set(cx, 0, cz); apply('fly'); picking = true; cv.style.cursor = MODE.tools ? 'crosshair' : ''; hint();
  }
  // The old Fly view is now simply the map: M (or the Map button) opens and closes it
  const toggleMap = () => { if (ctx.mode === 'fly' || picking) { ctx.perf?.mark?.('map', { on: false }); apply('walk'); lock(); } else { ctx.perf?.mark?.('map', { on: true }); openMap(); } };
  ctx.toggleMap = toggleMap;
  // ---- photo mode state and controls
  const PHOTO_FILTERS = [['Nessuno', 'none'], ['Caldo', 'saturate(1.12) contrast(1.04) sepia(.16)'], ['B/n', 'grayscale(1) contrast(1.12)'], ['Vintage', 'sepia(.55) contrast(1.05) saturate(.85) brightness(1.03)'], ['Vivido', 'saturate(1.42) contrast(1.08)'], ['Blu notte', 'contrast(1.08) saturate(1.1) hue-rotate(-8deg) brightness(1.03)']];
  let photo = null, photoFilter = 'none', standIn = null;
  const inHand = makeHeldPhone(); ctx.scene.add(inHand.root);
  const pdrag = new Map(), pFov = photoUI.querySelector('#photo-fov'), pFovV = photoUI.querySelector('#photo-fovv'), pTime = photoUI.querySelector('#photo-time'), pTimeV = photoUI.querySelector('#photo-timev'), pFilterBox = photoUI.querySelector('#photo-filters');
  for (const [name, css] of PHOTO_FILTERS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.f = css; b.setAttribute('aria-pressed', String(css === 'none')); b.addEventListener('click', () => setPhotoFilter(css)); pFilterBox.append(b); }
  const syncPhotoTime = () => { const t = ((ctx.time % 24) + 24) % 24; pTime.value = t; const h = Math.floor(t + 1e-6), m = Math.floor((t - h) * 60 / 5 + 1e-6) * 5; pTimeV.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
  function setPhotoFilter(css) { photoFilter = css; cv.style.filter = css === 'none' ? '' : css; pFilterBox.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === css))); }
  const pDof = photoUI.querySelector('#photo-dof'), setDof = v => { pDof.value = v; ctx.photoDof = +pDof.value; photoUI.querySelector('#photo-dofv').textContent = Math.round(ctx.photoDof * 100); };      // depth of field (lib/fine-pass.js)
  pDof.addEventListener('input', () => setDof(pDof.value));
  pFov.addEventListener('input', () => { pFovV.textContent = pFov.value; if (photo) { photo.fov = +pFov.value; } });
  pTime.addEventListener('input', () => { ctx.setTime(+pTime.value); syncPhotoTime(); });
  photoUI.querySelector('#photo-exit').addEventListener('click', () => leavePhoto());
  photoUI.querySelector('#photo-save').addEventListener('click', () => savePhoto());
  photoUI.querySelectorAll('.ph-modes [data-pmode]').forEach(b => b.addEventListener('click', () => setPhotoMode(b.dataset.pmode)));
  function ensureStandIn() {
    if (!photo) return; if (standIn) { standIn.show(true); return; }
    if (!ctx.people?.spawn) return;
    const faceYaw = photo.aim;                                                  // towards what one was looking at: that is what is being photographed
    standIn = ctx.people.spawn({ x: photo.px, z: photo.pz, yaw: faceYaw, seed: .42, me: true });
    if (standIn) { standIn.setPose?.(ctx.player.duck > .3 ? 'crouch' : ctx.handsBusy ? 'carry' : ctx.carry?.holding ? 'stand' : 'shoot'); try { standIn.face?.(faceYaw); } catch {} if (ctx.player.duck > .3 && ctx.player.lift > 0) standIn.set?.(photo.px, photo.pz, faceYaw, ctx.player.lift); }
  }
  function setPhotoMode(m) {
    if (!photo) return; const mode = m === 'ext' ? 'ext' : 'fp'; if (photo.mode === mode) return; photo.mode = mode;
    photoUI.querySelectorAll('.ph-modes [data-pmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pmode === mode)));
    const help = photoUI.querySelector('#photo-help'); if (help) help.textContent = mode === 'ext' ? 'Trascina per ruotare · rotella per zoomare · K/Esc per uscire' : 'Trascina per guardare · rotella per FOV · K/Esc per uscire';
    if (mode === 'ext') {
      // the figure faces where the eyes were; the camera starts behind its right shoulder, where the phone and its screen show
      photo.aim = photo.aim0 + photo.lookYaw; photo.yaw = photo.aim + .55; photo.el = .1; photo.dist = 3.6;
      ensureStandIn(); standIn?.face?.(photo.aim);
    } else { if (standIn) standIn.show(false); inHand.hide(); }
  }
  function togglePhoto() {
    if (photo) { leavePhoto(); return; }
    if (ctx.mode !== 'walk' || menuOpen || document.getElementById('phone')?.hidden === false) return;
    photo = { mode: 'fp', yaw, aim0: yaw, aim: yaw, el: .2, dist: 7, fov: camera.fov, anchorY: camera.position.y - .15, px: x, pz: z, savedFov: camera.fov, fpPos: camera.position.clone(), fpQuat: camera.quaternion.clone(), lookYaw: 0, lookPitch: 0 };
    want = soft = false; unlock(); keys.clear(); mouse = null; joy.x = joy.y = 0; fight.cancel();
    if (!ctx.driver || ctx.driver.kind === 'walk') { ctx.tobacco?.stopSmoking?.(); ctx.food?.away?.(); }      // in a vehicle the figure goes on holding it
    document.body.classList.add('photo-mode'); photoUI.hidden = false; cv.style.cursor = 'grab';
    photoUI.querySelectorAll('.ph-modes [data-pmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pmode === 'fp')));
    const help = photoUI.querySelector('#photo-help'); if (help) help.textContent = 'Trascina per guardare · rotella per FOV · K/Esc per uscire';
    pFov.value = Math.round(camera.fov); pFovV.textContent = pFov.value; syncPhotoTime();
    setDof(0); pDof.closest('label').hidden = !ctx.fine;      // it needs the depth of the post pass
  }
  function leavePhoto() {
    if (!photo) return; photo = null; pdrag.clear(); ctx.photoDof = 0;
    if (standIn) { standIn.remove?.(); standIn = null; }
    inHand.hide();
    document.body.classList.remove('photo-mode'); photoUI.hidden = true; cv.style.filter = ''; photoFilter = 'none'; pFilterBox.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === 'none')));
    cv.style.cursor = ''; camera.fov = camera.aspect < .8 ? 75 : 62; camera.updateProjectionMatrix(); camera.rotation.set(pitch, yaw, 0, 'YXZ'); hint();
  }
  const peul = new THREE.Euler(), pq1 = new THREE.Quaternion();
  function stepPhoto() {
    const p = photo;
    if (p.mode === 'fp') { camera.position.copy(p.fpPos); camera.quaternion.copy(p.fpQuat); if (p.lookYaw || p.lookPitch) { pq1.setFromEuler(peul.set(p.lookPitch, p.lookYaw, 0, 'YXZ')); camera.quaternion.multiply(pq1); } }
    else { const ce = Math.cos(p.el), se = Math.sin(p.el), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw); camera.position.set(p.px + sy * ce * p.dist, p.anchorY + se * p.dist + .15, p.pz + cy * ce * p.dist); camera.rotation.order = 'YXZ'; camera.lookAt(p.px, p.anchorY + .15, p.pz); }
    const clip = slide || drop, sliding = clip && clip.k > .5 && standIn?.person;      // caught mid-slide: the figure is in the pose of the clip
    if (p.mode === 'ext' && sliding) ctx.people.figure?.(standIn.person, Slide.worldPoints(clip, p.px, p.pz, figurePts).map((v, i) => i % 3 === 1 && drop ? v + (ctx.player.lift || 0) : v));
    if (p.mode === 'ext' && !ctx.carry?.holding && !ctx.handsBusy && !sliding) inHand.follow(ctx, standIn?.person); else inHand.hide();
    if (Math.abs(camera.fov - p.fov) > .01) { camera.fov = p.fov; camera.updateProjectionMatrix(); }
  }
  function savePhoto() {
    if (!photo) return '';
    const gl = renderer.domElement, w = gl.width, h = gl.height, out = document.createElement('canvas'); out.width = w; out.height = h; const g = out.getContext('2d');
    ctx.terrain?.before(ctx);
    try { ctx.render ? ctx.render() : ctx.drawScene ? ctx.drawScene() : renderer.render(ctx.scene, camera); } finally { ctx.terrain?.after(ctx); }      // drawScene: the post pass, depth of field included
    if (photoFilter !== 'none') { try { g.filter = photoFilter; } catch {} } g.drawImage(gl, 0, 0, w, h);
    let url = ''; try { url = out.toDataURL('image/png'); } catch {}
    flash.style.opacity = '.7'; requestAnimationFrame(() => { flash.style.opacity = '0'; });
    ctx.photo.last = url;
    if (url) { const msg = photoUI.querySelector('#photo-msg'); storePhoto(url, { filter: photoFilter, time: ctx.time }).then(() => { if (msg) { msg.textContent = 'Salvata nella galleria del telefono'; setTimeout(() => { if (msg.textContent.startsWith('Salvata')) msg.textContent = ''; }, 2600); } }).catch(() => { if (msg) msg.textContent = 'Impossibile salvare la foto'; }); }
    return url;
  }
  ctx.photo = { get open() { return !!photo; }, open() { if (!photo) togglePhoto(); }, close() { if (photo) leavePhoto(); }, toggle: togglePhoto, save: savePhoto, get filter() { return photoFilter; }, setFilter: setPhotoFilter, setMode: setPhotoMode, get hasStandIn() { return !!standIn; }, get figure() { return standIn?.person; }, setOrbit(yy, el, dist) { if (!photo) return; if (yy !== undefined) photo.yaw = yy; if (el !== undefined) photo.el = Math.max(-.12, Math.min(1.35, el)); if (dist !== undefined) photo.dist = Math.max(1.8, Math.min(60, dist)); }, get state() { return photo ? { mode: photo.mode, yaw: photo.yaw, el: photo.el, dist: photo.dist, fov: photo.fov, lookYaw: photo.lookYaw, lookPitch: photo.lookPitch } : null; } };
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const solids = () => { const l = []; ctx.scene.traverseVisible(o => { if (o.isMesh && !o.isInstancedMesh && o.castShadow) l.push(o); }); return l; };
  function pickAt(px, py) {
    if (!MODE.tools) return;      // the story: the map shows, it does not carry one there
    ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), camera);
    let hit;
    if (T) { const o = ray.ray.origin; o.y += T.lift; const g = T.hit(o, ray.ray.direction), b = T.pick(ray.ray, solids(), g ?? 1e9), d = b ?? g; hit = d === null ? null : ray.ray.at(d, new THREE.Vector3()); }
    else hit = ray.intersectObjects(solids(), false)[0]?.point || ray.ray.intersectPlane(ground, new THREE.Vector3());
    if (hit) { const a = clampX(hit.x), b = clampZ(hit.z), id = ++trip; ctx.tiles.ensure(a, b).then(() => { if (id !== trip || ctx.mode !== 'fly') return; pin = geo.spawn(a, b, R); placePin(); hint(); }); }
  }
  // Ground point under a screen position, used by the right-click waypoint on the big map
  ctx.screenToGround = (px, py) => {
    ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), camera);
    let hit = null;
    if (T) { const o = ray.ray.origin; o.y += T.lift; const g = T.hit(o, ray.ray.direction); if (g !== null) hit = ray.ray.at(g, new THREE.Vector3()); }
    else hit = ray.ray.intersectPlane(ground, new THREE.Vector3());
    return hit ? [clampX(hit.x), clampZ(hit.z)] : null;
  };
  // The pin marks where you will really land: the clicked spot, or the nearest street if it is built over
  function placePin() {
    const el = $('#pin'); if (!pin || ctx.mode !== 'fly') { el.hidden = true; return; }
    camera.updateMatrixWorld(); q.set(pin.x, H(pin.x, pin.z) - (T?.lift || 0), pin.z).project(camera); el.hidden = q.z > 1;
    el.style.transform = `translate(${(q.x + 1) / 2 * innerWidth}px, ${(1 - q.y) / 2 * innerHeight}px)`;
  }
  function startAt(a, b) { if (ctx.driver) ctx.driver.leave?.(); return travel(a, b, () => { const s = geo.spawn(a, b, R); x = s.x; z = s.z; yaw = s.yaw; pitch = 0; save(s); apply('walk'); lock(); }); }
  ctx.startAt = startAt; ctx.openMap = openMap;

  function lookAt([tx, ty, tz]) { const dx = tx - x, dz = tz - z; yaw = Math.atan2(-dx, -dz); pitch = Math.atan2(ty - EYE, Math.hypot(dx, dz)); }
  function setMode(m) {
    if (m === 'walk' && ctx.mode === 'fly' && !pin) return travel(clampX(map.target.x), clampZ(map.target.z), () => land('walk'));
    land(m);
  }
  function land(m) {
    if (ctx.driver) ctx.driver.leave?.();
    if (m === ctx.mode && map.enabled === (m === 'fly')) return;
    if (m === 'walk' && pin) return startAt(pin.x, pin.z);
    if (m === 'walk') { const s = geo.spawn(clampX(map.target.x), clampZ(map.target.z), R); x = s.x; z = s.z; camera.getWorldDirection(v); yaw = Math.atan2(-v.x, -v.z); pitch = 0; }
    else { unlock(); camera.getWorldDirection(v); v.setY(0).normalize(); map.target.set(x + v.x * 40, 0, z + v.z * 40); camera.position.set(x - v.x * 45, 70, z - v.z * 45); }
    apply(m);
  }
  function apply(m) { picking = false; pin = null; $('#pin').hidden = true; if (m === 'fly') want = soft = false; cv.style.cursor = ''; ctx.mode = m; document.body.classList.toggle('map-open', m === 'fly'); map.enabled = m === 'fly'; if (m === 'fly') { camera.rotation.order = 'XYZ'; land0(); map.update(); } $('#stick').hidden = !(touch && m === 'walk'); ui.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); hint(); }
  const [bx0, bz0, bx1, bz1] = ctx.city.bounds, clampX = n => Math.max(bx0, Math.min(bx1, n)), clampZ = n => Math.max(bz0, Math.min(bz1, n));
  let trip = 0;                                  // newest journey wins if several are requested while tiles load
  const travel = (tx, tz, then) => { const id = ++trip; return ctx.tiles.ensure(tx, tz).then(() => { if (id === trip) { then(); ctx.focus.set(x, 0, z); } }); };
  ctx.goTo = (i, m = ctx.mode) => { ctx.perf?.mark?.('teleport', { place: i }); const p = PLACES[i]; if (ctx.driver) ctx.driver.leave?.();
    if (m === 'walk' && p.walk) return travel(...p.walk[0], () => { [x, z] = geo.nearestFree(...p.walk[0], R); lookAt(p.walk[1]); lift = rise = 0; apply('walk'); });
    { trip++; unlock(); camera.position.set(...p.fly[0]); if (camera.aspect < .8) camera.position.sub(v.set(...p.fly[1])).multiplyScalar(1.35).add(v); map.target.set(...p.fly[1]); apply('fly'); } };
  ctx.flyTo = (c, t) => { ctx.perf?.mark?.('teleport', { x: c[0], z: c[2] }); trip++; unlock(); camera.position.set(...c); map.target.set(...t); apply('fly'); };
  // Jump on foot to any point of interest: stand on the nearest free spot and look at it
  ctx.goToPlace = (px, pz) => { ctx.perf?.mark?.('teleport', { x: px, z: pz }); if (ctx.driver) ctx.driver.leave?.(); const id = ++trip; return ctx.tiles.ensure(px, pz).then(() => { if (id !== trip) return; const [nx, nz] = geo.nearestFree(px, pz, R); x = nx; z = nz; const dx = px - nx, dz = pz - nz; yaw = Math.hypot(dx, dz) > .05 ? Math.atan2(-dx, -dz) : ctx.player.yaw; pitch = 0; lift = rise = 0; ctx.focus.set(x, 0, z); apply('walk'); lock(); }); };
  ctx.setMode = setMode; ctx.walker = { get: () => ({ x, z, yaw, pitch }), set: (a, b, y = yaw, p = 0) => { x = a; z = b; yaw = y; pitch = p; } };

  ui.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m === 'fly') { toggleMap(); return; } if (b.dataset.i !== undefined) acts[+b.dataset.i]?.run(); if (b.id === 'here' && pin) startAt(pin.x, pin.z); if (b.id === 'punch') { if (!held) punch(); held = false; }
    if (b.id === 'menubtn' || b.dataset.help === 'menu') { openMenu(); return; }
    if (b.dataset.help === 'bag') { ctx.tobacco?.openInv?.(); return; }
    if (b.dataset.help === 'phone') { ctx.phone?.open?.(); return; }
    if (b.dataset.help === 'journal') { ctx.journal?.open(); return; }
    if (b.dataset.help === 'map') { toggleMap(); return; }
    else if (e.detail) cv.focus({ preventScroll: true }); });
  // ---- menu behaviour: live time slider, sound, graphics quality, modes and places
  function syncTime() {
    const t = ((ctx.time % 24) + 24) % 24; $menu('#menu-time').value = t;
    const h = Math.floor(t + 1e-6), m = Math.floor((t - h) * 60 / 5 + 1e-6) * 5; $menu('#menu-hour').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  $menu('#menu-time').addEventListener('input', e => { ctx.setTime(+e.target.value); syncTime(); });
  const pressUi = () => { for (const b of menu.querySelectorAll('[data-u]')) b.setAttribute('aria-pressed', String(+b.dataset.u === uiChosen())); };
  for (const b of menu.querySelectorAll('[data-u]')) b.onclick = () => { setUiScale(+b.dataset.u); pressUi(); };
  pressUi();
  // resolution: 0 = the screen's own pixels (the usual, with any quality level); 2160, 1440, 1080, 720 = that many rows, the
  // width following the window's shape; -70 = «Nitida veloce»: the city drawn at 70% and enlarged by lib/upscale.js
  // when the post pass is on, otherwise just the smaller picture
  const SHARP = -70, ROWS = [2160, 1440, 1080, 720], rows = () => Math.floor(innerHeight * devicePixelRatio);
  let res = 0; try { res = +localStorage.getItem('bologna-res') || 0; } catch {}
  if (res === 100) res = 0;
  else if (res > 0 && res <= 100) {      // a percentage chosen before: the nearest of today's sizes
    const want = rows() * res / 100, near = [rows(), ...ROWS.filter(r => r < rows())].reduce((a, c) => Math.abs(c - want) < Math.abs(a - want) ? c : a);
    res = near === rows() ? 0 : near; try { localStorage.setItem('bologna-res', String(res)); } catch {}
  }
  const shown = () => res > 0 && res >= rows() ? 0 : res;      // a size the window does not reach is drawn native
  // the pixel ratio for a choice; half a row more, or rounding can lose one
  const ratio = (r, q) => r > 0 ? (r + .5) / innerHeight : r < 0 && q !== 3 ? devicePixelRatio * -r / 100 : devicePixelRatio;
  let applied = 0, dyn = 1, dynApplied = 1;      // applied: the base pixel ratio of the chosen resolution (not the dynamic factor); dynApplied: the dynamic factor in use
  let dynOn = false; try { const q = new URLSearchParams(location.search).get('dynres'); dynOn = q !== null ? q === '1' : localStorage.getItem('bologna-dynres') === '1'; } catch {}
  const dynRes = createDynRes({ target: 60, min: .55 });      // explicit choice, off unless the player turns it on
  // «Guida fluida», on unless the player turns it off (the author's choice, every quality): only at the wheel, fewer pixels (85%), and elsewhere (ctx.fluidDrive) no facade trim
  // and a shorter view (the near shadows stay: without them the car's own shadow trailed behind). On foot everything is as chosen.
  let fluidOn = true; try { const q = new URLSearchParams(location.search).get('guidafluida'); fluidOn = q !== null ? q === '1' : localStorage.getItem('bologna-guida-fluida') !== '0'; } catch {}
  const DRIVE_SCALE = .85, atWheel = () => fluidOn && !!ctx.traffic?.driving?.v;
  let fluid = false;      // in force now
  ctx.fluidDrive = { get on() { return fluidOn; }, get active() { return fluid; } };
  function setFluid(on) { fluidOn = !!on; try { localStorage.setItem('bologna-guida-fluida', fluidOn ? '1' : '0'); } catch {} }
  const resQ = () => ctx.fine ? 3 : ctx.quality;      // 3 = post pass on (fine-pass target and FSR path); otherwise layers' 0..2
  // The chosen resolution and quality, times the dynamic factor when on: with the post pass on the city is drawn at the
  // smaller size and lib/fine-pass.js enlarges it with FSR1 (lib/upscale.js); without it the canvas ratio is lowered.
  function applyResolution(q, notify = true) {
    const base = ratio(shown(), q), s = (dynOn ? dyn : 1) * (fluid ? DRIVE_SCALE : 1);
    applied = base; dynApplied = s;
    if (q === 3) { ctx.upscale = (shown() === SHARP ? -SHARP / 100 : 1) * s; renderer.setPixelRatio(base); }
    else { ctx.upscale = 1; renderer.setPixelRatio(base * s); }
    if (notify) dispatchEvent(new Event('resize'));
  }
  // a step of the dynamic factor alone: the chosen base resolution does not change and no window resize is fired
  function applyDyn(q) {
    const s = (dynOn ? dyn : 1) * (fluid ? DRIVE_SCALE : 1);
    if (q === 3) ctx.upscale = (shown() === SHARP ? -SHARP / 100 : 1) * s;
    else renderer.setPixelRatio(ratio(shown(), q) * s);
    if (s !== dynApplied) { dynApplied = s; ctx.perf?.mark?.('dynres', { scale: s, quality: q }); }
  }
  function sharpen(q) { dynRes.reset(); applyResolution(q); }
  function setDynRes(on, quiet) {
    dynOn = !!on;
    if (!quiet) { try { localStorage.setItem('bologna-dynres', dynOn ? '1' : '0'); } catch {} }
    if (!dynOn) { dyn = 1; dynRes.set(1); } else dyn = dynRes.scale;
    dynRes.reset(); applyResolution(resQ()); labelRes();
  }
  ctx.dynRes = { get on() { return dynOn; }, get scale() { return dynOn ? dyn : 1; }, get min() { return dynRes.min; }, get target() { return dynRes.target; }, get suspended() { return dynOn && dynRes.suspended; }, get ratio() { return renderer.getPixelRatio(); }, get upscale() { return ctx.upscale; } };
  // each button says the pixels it draws in this window (rounded as three.js and lib/fine-pass.js do)
  function labelRes() {
    const q = resQ();
    for (const b of menu.querySelectorAll('[data-r]')) {
      const r = +b.dataset.r, k = ratio(r, q), size = v => r === SHARP && q === 3 ? Math.round(Math.floor(v * k) * -SHARP / 100) : Math.floor(v * k), px = `${size(innerWidth)} × ${size(innerHeight)}`;
      b.innerHTML = r === SHARP ? `disegna ${px}` : `${r ? r + 'p' : 'Nativa'} <small>${px}</small>`;
      b.hidden = r > 0 && r >= rows();
      b.setAttribute('aria-pressed', String(r === shown()));
    }
  }
  // the window resized, full screen, another screen: the labels change, and what is drawn if it no longer fits the choice
  // (only then: tools/perf-page.js sets a ratio of its own and resizes)
  function refit() { const q = resQ(); if (Math.abs(ratio(shown(), q) - applied) > 1e-6) sharpen(q); labelRes(); }
  addEventListener('resize', refit);
  (function watch() { matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { refit(); watch(); }, { once: true }); })();
  function setRes(r) { res = r; try { localStorage.setItem('bologna-res', String(r)); } catch {} sharpen(resQ()); }
  sharpen(resQ());
  // gfx presets/options are loaded by sky.js; when the post pass turns on or off the resolution path changes too
  let postApplied = !!ctx.fine;
  ctx.gfx.subscribe(() => {
    const post = !!ctx.fine;
    if (post !== postApplied) { postApplied = post; sharpen(resQ()); }
    labelRes();
    if (menuOpen) syncMenu();
  });
  function setDensity(d, quiet) {
    ctx.density = Math.max(0, Math.min(3, Math.round(+d || 0)));
    if (!quiet) { try { localStorage.setItem('bologna-density', String(ctx.density)); } catch {} }
  }
  function setTrafficDensity(d, quiet) {
    ctx.trafficDensity = Math.max(0, Math.min(3, Math.round(+d || 0)));
    if (!quiet) { try { localStorage.setItem('bologna-traffic', String(ctx.trafficDensity)); } catch {} }
  }
  { let d = null; try { const v = localStorage.getItem('bologna-density'); if (v !== null && v !== '') d = +v; } catch {}
    if (d !== null && Number.isFinite(d)) setDensity(d, true); }
  { let d = null; try { const v = localStorage.getItem('bologna-traffic'); if (v !== null && v !== '') d = +v; } catch {}
    if (d !== null && Number.isFinite(d)) setTrafficDensity(d, true); }
  // Navigator mode: «sicura» (one-way streets, restrictions and traffic rules: what there always was) or «fretta»
  // (the quickest way along the streets from A to B, both directions and ignoring the other rules)
  ctx.navMode = 'safe';
  { try { const v = localStorage.getItem('bologna-navmode'); if (v === 'fast' || v === 'safe') ctx.navMode = v; } catch {} }
  function setNavMode(n) {
    n = n === 'fast' ? 'fast' : 'safe'; if (ctx.navMode === n) return;
    ctx.navMode = n; try { localStorage.setItem('bologna-navmode', n); } catch {} ctx.nav?.recalc?.();
  }
  // ---- views inside the menu (main, settings, commands, credits, changelog)
  const panel = $menu('#menu-panel');
  const VIEWS = ['main', 'settings', 'cmds', 'credits', 'log'];
  function showView(view, focusSel) {
    for (const v of VIEWS) $menu('#menu-' + v).hidden = v !== view;
    panel.dataset.view = view;
    for (const [btn, v] of [['#menu-settings-btn', 'settings'], ['#menu-cmds-btn', 'cmds'], ['#menu-credits-btn', 'credits'], ['#menu-log-btn', 'log']]) $menu(btn).setAttribute('aria-expanded', String(view === v));
    if (view === 'log') showLog();
    panel.scrollTop = 0;
    const target = focusSel && $menu(focusSel); if (target) target.focus({ preventScroll: true });
  }
  mountCommands($menu('#menu-cmds-body'), { touch, MODE });
  function updateVolUi() {
    const vols = getVolumes();
    for (const v of VOLUMES) { const inp = $menu('#vol-' + v.id), out = $menu('#vol-' + v.id + '-out'); if (inp && document.activeElement !== inp) inp.value = vols[v.id]; if (out) out.textContent = vols[v.id] + '%'; }
  }
  function syncMenu() {
    syncTime();
    const sound = $menu('#menu-sound'), a = document.getElementById('audio-toggle');
    if (!a) sound.hidden = true; else { sound.hidden = false; const on = a.getAttribute('aria-pressed') !== 'false'; sound.setAttribute('aria-pressed', String(on)); sound.textContent = on ? 'Attivo' : 'Disattivo'; }
    updateVolUi();
    menu.querySelectorAll('#menu-modes [data-m]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === ctx.mode)));
    const gfx = ctx.gfx, vals = gfx.values, preset = gfx.preset;
    menu.querySelectorAll('#menu-quality [data-q]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.q === PRESET_Q[preset])));
    $menu('#menu-gfx-custom').hidden = preset !== 'custom';
    menu.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gv === encodeGfxValue(vals[b.dataset.g]))));
    menu.querySelectorAll('#menu-dynres [data-dyn]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.dyn === '1') === dynOn)));
    menu.querySelectorAll('#menu-fluid [data-fluid]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.fluid === '1') === fluidOn)));
    labelRes();
    menu.querySelectorAll('#menu-density [data-d]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.d === ctx.density)));
    const td = Math.max(0, Math.min(3, Math.round(Number(ctx.trafficDensity ?? ctx.density ?? 3) || 0)));
    menu.querySelectorAll('#menu-traffic [data-td]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.td === td)));
    menu.querySelectorAll('#menu-navmode [data-n]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.n === ctx.navMode)));
    menu.querySelectorAll('#menu-destruction [data-x]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.x === '1') === destructionOn())));
    menu.querySelectorAll('#menu-gore [data-blood]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.blood === goreLevel())));
  }
  let resetT = 0;
  function resetSettings() {
    if (ctx.audio?.setEnabled) ctx.audio.setEnabled(true);
    else if (document.getElementById('audio-toggle')?.getAttribute('aria-pressed') === 'false') document.getElementById('audio-toggle').click();
    resetVolumes();
    ctx.gfx?.reset();
    setRes(0);
    setDynRes(false);
    setFluid(true);
    setUiScale(100); pressUi();
    setDensity(3); setTrafficDensity(3);
    try { localStorage.removeItem('bologna-density'); localStorage.removeItem('bologna-traffic'); } catch {}
    setNavMode('safe');
    setDestruction(true);
    setGore('full');
    if (MODE.tools) ctx.weather?.set?.('auto');
    syncMenu();
    $menu('#menu-reset-confirm').hidden = true; const rb = $menu('#menu-reset-settings'); rb.hidden = false; rb.focus({ preventScroll: true });
    const st = $menu('#menu-settings-status'); st.textContent = 'Impostazioni riportate ai valori iniziali.';
    clearTimeout(resetT); resetT = setTimeout(() => { if (st.textContent.startsWith('Impostazioni')) st.textContent = ''; }, 3500);
  }
  // The changelog (CHANGELOG.json, written at every push: tools/changelog.mjs); its first entry is the version being played
  let log = null;
  const changelog = () => log ||= fetch('CHANGELOG.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject()).catch(e => { log = null; throw e; });
  const RELEASES = 'https://github.com/leonardoman9/bologna-3d/releases';
  function logMore(total) {
    const p = document.createElement('p'); p.className = 'menu-log-more';
    if (total > 5) p.append(Object.assign(document.createElement('span'), { textContent: `Mostrati gli ultimi 5 aggiornamenti su ${total}.` }));
    const a = document.createElement('a'); a.href = RELEASES; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Tutti gli aggiornamenti su GitHub ↗';
    p.append(a); return p;
  }
  async function showLog() {
    const box = $menu('#menu-log-list');
    try {
      const all = await changelog(), list = all.slice(0, 5);
      const lines = l => { const ul = document.createElement('ul'); ul.style.cssText = 'margin:0 0 14px;padding-left:18px;font-size:13px;line-height:1.45'; for (const c of l) { const li = document.createElement('li'); li.textContent = c; ul.append(li); } return ul; };
      const nodes = list.flatMap((e, i) => {
        const h = document.createElement('p'), b = document.createElement('b'); b.textContent = `Versione ${e.version}${e.title ? ` — ${e.title}` : ''}`; h.append(b, ` · ${e.date.split('-').reverse().join('/')}${i ? '' : ' · attuale'}`);
        if (e.changes) return [h, lines(e.changes)];      // versions before new things and fixes were kept apart
        return [h, ...[['Novità', e.features], ['Correzioni', e.fixes]].filter(([, l]) => l.length).flatMap(([name, l]) => { const t = document.createElement('p'); t.textContent = name; t.style.cssText = 'margin:6px 0 4px;font-weight:700'; return [t, lines(l)]; })];
      });
      box.replaceChildren(...nodes, logMore(all.length));
    } catch {
      box.replaceChildren(Object.assign(document.createElement('p'), { textContent: 'Changelog non disponibile.' }), logMore(0));
    }
  }
  // After an update the changelog opens by itself once the city has loaded. Somebody who never played has nothing to catch up on.
  const played = (() => { try { return Object.keys(localStorage).some(k => k.startsWith('bologna')); } catch { return false; } })();
  ctx.loaded = () => changelog().then(l => {
    const v = l[0].version, seen = localStorage.getItem('bologna-version'); localStorage.setItem('bologna-version', v);
    if (seen === v || !seen && !played) return;
    openMenu(); $menu('#menu-log-btn').click();
  }).catch(() => {});
  // Which version and commit is being played, bottom right in the menu. GitHub Pages stamps every file with the time of its deployment:
  // the deployment of that moment names the commit. Served from this computer there is none.
  let versionAsked = false;
  async function showVersion() {
    if (versionAsked) return; versionAsked = true;
    const el = document.createElement('p'); el.id = 'menu-version'; el.style.cssText = 'position:fixed;right:10px;bottom:6px;margin:0;font:11px monospace;color:#fff;background:#0008;padding:3px 7px;border-radius:5px;z-index:40'; el.textContent = 'versione …'; menu.append(el);
    const v = await changelog().then(l => l[0].version).catch(() => ''); el.textContent = `versione ${v}`;
    if (/^(localhost|127\.|192\.168\.)/.test(location.hostname)) { el.textContent = `versione ${v} · locale`; return; }
    try {
      const built = Date.parse((await fetch('main.js', { method: 'HEAD' })).headers.get('last-modified'));
      const list = await (await fetch('https://api.github.com/repos/leonardoman9/bologna-3d/deployments?environment=github-pages&per_page=20')).json();
      const d = list.find(d => Date.parse(d.created_at) <= built + 60000) || list[0];
      el.textContent = `versione ${v} · ${d.sha.slice(0, 7)} · ${new Date(d.created_at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
    } catch { el.textContent = `versione ${v}`; }
  }
  function openMenu() {
    showVersion();
    if (menuOpen) return;
    menuOpen = true; pause(true); release(); menu.hidden = false;
    $menu('#menu-reset-confirm').hidden = true; $menu('#menu-reset-settings').hidden = false; $menu('#menu-settings-status').textContent = '';
    $menu('#menu-leave-confirm').hidden = true;
    syncMenu(); hint(); showView('main', '#menu-resume');
  }
  // the menu is the pause: the city, its sounds and what one was listening to all stand still until it is closed
  function pause(on) {
    const was = !!ctx.paused;
    ctx.paused = on; ctx.carRadio?.closeWheel?.(); ctx.audio?.pause?.(on); ctx.audioMix?.pause(on);      // (the phone and the videos: lib/audio-mix.js)
    if (was !== !!on) ctx.perf?.mark?.('pause', { on: !!on });
  }
  function closeMenu() {
    if (!menuOpen) return; menuOpen = false; pause(false); menu.hidden = true; hint();
    $menu('#menu-reset-confirm').hidden = true; $menu('#menu-reset-settings').hidden = false; $menu('#menu-leave-confirm').hidden = true;
  }
  menu.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset?.vol) { setVolume(t.dataset.vol, +t.value); updateVolUi(); }
  });
  menu.addEventListener('click', e => {
    if (e.target.closest('#menu-home')) { e.preventDefault(); $menu('#menu-leave-confirm').hidden = false; $menu('#menu-leave-no').focus({ preventScroll: true }); return; }
    if (!e.target.closest('#menu-leave-confirm')) $menu('#menu-leave-confirm').hidden = true;
    const b = e.target.closest('button'); if (!b) { if (e.target === menu) { closeMenu(); if (ctx.mode === 'walk') lock(); } return; }
    if (b.id === 'menu-leave-no') { $menu('#menu-leave-confirm').hidden = true; $menu('#menu-home').focus({ preventScroll: true }); return; }
    if (b.id === 'menu-leave-yes') { location.href = $menu('#menu-home').href; return; }
    if (b.id === 'menu-x' || b.id === 'menu-resume') { closeMenu(); if (ctx.mode === 'walk') lock(); }
    else if (b.id === 'menu-settings-btn') showView('settings', '#menu-settings-back');
    else if (b.id === 'menu-settings-back') showView('main', '#menu-settings-btn');
    else if (b.id === 'menu-cmds-btn') showView('cmds', '#menu-cmds-back');
    else if (b.id === 'menu-cmds-back') showView('main', '#menu-cmds-btn');
    else if (b.id === 'menu-settings-cmds') showView('cmds', '#menu-cmds-back');
    else if (b.id === 'menu-credits-btn') showView('credits', '#menu-credits-back');
    else if (b.id === 'menu-log-btn') showView('log', '#menu-log-back');
    else if (b.id === 'menu-log-back') showView('main', '#menu-log-btn');
    else if (b.id === 'menu-credits-back') showView('main', '#menu-credits-btn');
    else if (b.id === 'menu-reset-settings') { $menu('#menu-reset-settings').hidden = true; $menu('#menu-reset-confirm').hidden = false; $menu('#menu-reset-no').focus({ preventScroll: true }); }
    else if (b.id === 'menu-reset-no') { $menu('#menu-reset-confirm').hidden = true; const rb = $menu('#menu-reset-settings'); rb.hidden = false; rb.focus({ preventScroll: true }); }
    else if (b.id === 'menu-reset-yes') resetSettings();
    else if (b.dataset.r !== undefined) { setRes(+b.dataset.r); syncMenu(); }
    else if (b.dataset.fluid !== undefined) { setFluid(b.dataset.fluid === '1'); syncMenu(); }
    else if (b.dataset.dyn !== undefined) { setDynRes(b.dataset.dyn === '1'); syncMenu(); }
    else if (b.id === 'menu-sound') { if (ctx.audio?.setEnabled) ctx.audio.setEnabled(!ctx.audio.enabled); else document.getElementById('audio-toggle')?.click(); syncMenu(); }
    else if (b.dataset.q !== undefined) { ctx.gfx.setPreset(Q_PRESET[+b.dataset.q] || 'elevata'); syncMenu(); }
    else if (b.dataset.g !== undefined) { ctx.gfx.set(b.dataset.g, parseGfxValue(b.dataset.g, b.dataset.gv)); syncMenu(); }
    else if (b.dataset.d !== undefined) { setDensity(+b.dataset.d); syncMenu(); }
    else if (b.dataset.td !== undefined) { setTrafficDensity(+b.dataset.td); syncMenu(); }
    else if (b.dataset.n !== undefined) { setNavMode(b.dataset.n); syncMenu(); }
    else if (b.dataset.x !== undefined) { setDestruction(b.dataset.x === '1'); syncMenu(); }
    else if (b.dataset.blood !== undefined) { setGore(b.dataset.blood); syncMenu(); }
    else if (b.dataset.m) { closeMenu(); toggleMap(); }
    else if (b.dataset.p !== undefined) { const i = +b.dataset.p; closeMenu(); ctx.goTo(i, 'walk'); if (i === 0) save(null); }
  });
  // keyboard inside the menu: focus stays in the dialog, arrows move inside button groups and change the choice
  menu.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Tab') {
      const all = [...panel.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.getClientRects().length && !el.closest('[hidden]'));
      if (!all.length) return;
      const i = all.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : (i < 0 || i === all.length - 1 ? 0 : i + 1);
      e.preventDefault(); all[n].focus({ preventScroll: true }); return;
    }
    if (!/^Arrow(Up|Down|Left|Right)$/.test(e.code)) return;
    const t = e.target;
    if (t.tagName === 'INPUT' && t.type === 'range') return;      // native range keys
    const group = t.closest?.('[role="group"]'); if (!group) return;
    const buttons = [...group.querySelectorAll('button')].filter(b => !b.hidden && b.getClientRects().length); if (!buttons.length) return;
    const i = buttons.indexOf(t); if (i < 0) return;
    const step = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1;
    const next = buttons[(i + step + buttons.length) % buttons.length];
    e.preventDefault(); next.focus({ preventScroll: true }); if (next.getAttribute('aria-pressed') !== null || next.dataset.r !== undefined || next.dataset.q !== undefined || next.dataset.g !== undefined || next.dataset.d !== undefined || next.dataset.td !== undefined || next.dataset.blood !== undefined || next.dataset.n !== undefined || next.dataset.u !== undefined || next.dataset.m !== undefined) next.click();
  });

  // Caps Lock is a switch: running stays on until it is pressed again
  let run = 0, slowWalk = false;           // lift = height above the ground, rise = upward speed
  for (const n of ['keydown', 'keyup', 'pointermove', 'pointerdown']) addEventListener(n, e => { if (e.getModifierState) run = e.getModifierState('CapsLock') ? 1 : 0; }, true);
  // what is being read or chosen: the pace does not change under it (the phone is not one: one walks with it open)
  const PANELS = ['mission-talk', 'journal', 'note', 'tobacco-panel', 'verdi-panel', 'shop-panel', 'dealer-panel', 'bar-panel', 'rave-bar', 'caffe-panel', 'cinema-bar', 'sit-menu', 'sit-paper', 'sb-bar', 'gel-panel', 'station-bar', 'calzolari-lift-panel'];
  const slowKeyDown = e => {
    const next = slowAfterKey(slowWalk, e.code, { mode: ctx.mode, driver: ctx.driver, repeat: e.repeat, typing: isTyping(e.target), menu: menuOpen, photo: !!photo, paused: !!ctx.paused,
      wheel: !!ctx.wheels?.some(w => w.open), panel: PANELS.some(id => document.getElementById(id)?.hidden === false) });
    if (next === slowWalk) return;
    slowWalk = next; notify({ key: 'pace', stay: 1800, icon: SLOW_LABEL, color: '#a8432a', title: next ? 'Passo lento' : 'Passo normale' });
  };
  addEventListener('keydown', e => {
    if (e.code !== 'Escape') return;
    if (photo) { e.preventDefault(); e.stopPropagation(); leavePhoto(); return; }
    const panel = document.getElementById('mission-talk')?.hidden === false || document.getElementById('journal')?.hidden === false || document.getElementById('note')?.hidden === false || document.getElementById('tobacco-panel')?.hidden === false || document.getElementById('verdi-panel')?.hidden === false || document.getElementById('shop-panel')?.hidden === false || document.getElementById('phone')?.hidden === false || document.getElementById('dealer-panel')?.hidden === false || document.getElementById('bar-panel')?.hidden === false || document.getElementById('rave-bar')?.hidden === false || document.getElementById('caffe-panel')?.hidden === false || document.getElementById('cinema-bar')?.hidden === false || document.getElementById('sit-menu')?.hidden === false || document.getElementById('sit-paper')?.hidden === false || document.getElementById('sb-bar')?.hidden === false;
    if (panel) return;                                   // the bag, shop or phone closes itself on Esc
    if (ctx.wheels?.some(w => w.open)) return;           // and so does the radio or weapon wheel
    e.preventDefault();
    if (menuOpen) {
      if (!$menu('#menu-leave-confirm').hidden) { $menu('#menu-leave-confirm').hidden = true; $menu('#menu-home').focus({ preventScroll: true }); }
      else closeMenu();
    } else openMenu();
  }, true);
  const isTyping = t => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  addEventListener('keydown', e => { if (photo) { if (e.code === 'KeyK' && !e.repeat) { e.preventDefault(); leavePhoto(); } return; }
    if (phoneLook && (e.code.startsWith('Arrow') || e.code === 'Enter')) return;
    if (menuOpen || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return; if (e.code.startsWith('Arrow') && e.target === $menu('#menu-time')) return; keys.add(e.code);
    // the phone keeps the game running: its keys still walk, run and drive, but never type into focused phone buttons
    if (ctx.mode === 'walk' && (playing() || phoneLook) && (e.code === SLOW_KEY || /^(Key[WASDFMEQT]|Shift|Digit|Space|Quote|Slash)/.test(e.code))) e.preventDefault();   // no browser shortcuts while playing
    if (!e.repeat) { if (e.code === 'KeyM') { toggleMap(); return; }
      slowKeyDown(e); if (e.code === SLOW_KEY) return;
      if (e.code === 'Space' && ctx.mode === 'walk' && (phoneLook || e.target.tagName !== 'BUTTON')) {
        // one place decides the jump; debug records every refusal with the full motion state and support quota
        const floorNow = geo.floor?.(x, z) ?? 0, supportNow = Math.max(ctx.spaces?.floor ? ctx.spaces.floor(x, z, lift) : 0, supportAt(ctx, x, z, lift, .55));
        jumpProbe.mode = ctx.mode; jumpProbe.falling = ctx.falling; jumpProbe.driver = ctx.driver; jumpProbe.seated = !!ctx.driver?.seated;
        jumpProbe.lift = lift; jumpProbe.rise = rise; jumpProbe.perched = perched; jumpProbe.vault = vault; jumpProbe.drop = drop;
        jumpProbe.support = supportNow; jumpProbe.floor = floorNow;
        const jr = jumpReason(jumpProbe); ctx.jumpDebug = jr;
        const debugJump = /[?&]debug(?:=|\b)/.test(location.search) || MODE.name === 'debug';
        if (debugJump && !jr.ok) console.debug('[jump] refused', jr);
        if (jr.ok) {
          if (crouched) standUp();                               // first stand up
          else { if (!ctx.driver && !ctx.carry?.noRun) vault = planClimb(ctx, x, z, yaw, lift); if (!vault) takeoff = lift, rise = 4.9 * (ctx.high?.jump ?? 1) * (ctx.carry?.jump ?? 1); }
        } }
      if (e.code === 'KeyC' && afoot() && !acts.some(a => a.key === 'c')) { crouchKey(); return; }
      if (e.code.startsWith('Shift') && crouched && afoot()) standUp();      // break into a run straight from a crouch
      if (ctx.carry?.key(e.code)) { e.preventDefault(); return; }      // something in one's hands, or looked at to be picked up
      if (!ctx.driver) { const hit = acts.find(a => String(a.key || 'e').toLowerCase() === e.code.replace(/^Key/, '').toLowerCase()); if (hit) { hit.run(); e.preventDefault(); return; } }
      if (e.code === 'KeyQ' && afoot()) { if (!e.repeat) begin('punch'); return; }
      if (ctx.driver) { if (/^(Shift|Space|KeyE|KeyC)/.test(e.code)) { ctx.driver.key?.(e.code); e.preventDefault?.(); e.stopImmediatePropagation?.(); } return; }
      if (e.code === 'KeyF') { toggleMap(); return; } if (e.code === 'Enter' && pin && e.target.tagName !== 'BUTTON') startAt(pin.x, pin.z); }
    if (e.code.startsWith('Arrow')) e.preventDefault(); });
  // with Cmd held a Mac browser never says that a letter was let go: what is still down comes back with the key's own repeat
  addEventListener('keyup', e => { if (e.code === 'MetaLeft' || e.code === 'MetaRight') keys.clear(); else keys.delete(e.code); }); addEventListener('blur', () => keys.clear());
  document.addEventListener('focusin', e => { if (isTyping(e.target)) { keys.clear(); joy.x = joy.y = 0; } });   // typing in a field must not move the player
  const turn = (dx, dy, k) => { yaw -= dx * k; pitch = Math.max(-1.45, Math.min(1.45, pitch - dy * k)); };
  const ptr = new Map();                         // walk-mode pointers: thumbstick or look
  let down = null;
  cv.addEventListener('pointerdown', e => { if (photo) { if (e.button !== 0 && e.pointerType === 'mouse') return; try { cv.setPointerCapture(e.pointerId); } catch {} pdrag.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.style.cursor = 'grabbing'; e.preventDefault(); return; } down = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null; if (ctx.mode !== 'walk') return; if (e.pointerType === 'mouse') { if (playing() && e.button === 0) begin('punch'); lock(); } const stick = e.pointerType !== 'mouse' && e.clientX < innerWidth * .45 && ![...ptr.values()].some(p => p.stick); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, stick }); if (e.pointerType !== 'mouse') try { cv.setPointerCapture(e.pointerId); } catch {}
    if (stick) { const s = $('#stick'); s.style.left = e.clientX / uiScale() + 'px'; s.style.top = e.clientY / uiScale() + 'px'; s.classList.add('on'); } });
  // kicks: the right button. mousedown, not pointerdown, so it is heard while the left one is held too
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousedown', e => { if (e.button === 2 && !photo && ctx.mode === 'walk' && playing()) { e.preventDefault(); begin('kick'); } });
  cv.addEventListener('pointermove', e => { if (photo) { const p = pdrag.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (photo.mode === 'fp') { photo.lookYaw -= dx * .003; photo.lookPitch = Math.max(-1.2, Math.min(1.2, photo.lookPitch - dy * .003)); } else { photo.yaw -= dx * .006; photo.el = Math.max(-.12, Math.min(1.35, photo.el + dy * .004)); } return; } if (ctx.mode !== 'walk') return; if (locked()) { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 400) turn(e.movementX, e.movementY, .0022); return; }
    if (soft && e.pointerType === 'mouse') { if (mouse) turn(e.clientX - mouse[0], e.clientY - mouse[1], .0032); mouse = [e.clientX, e.clientY]; return; } const p = ptr.get(e.pointerId); if (!p) return;
    if (p.stick) { let a = (e.clientX - p.x0) / 48, b = (e.clientY - p.y0) / 48; const l = Math.max(1, Math.hypot(a, b)); joy.x = a / l; joy.y = b / l; $('#stick i').style.transform = `translate(${joy.x * 34}px,${joy.y * 34}px)`; }
    else turn(e.clientX - p.x, e.clientY - p.y, e.pointerType === 'mouse' ? .0035 : .0055); p.x = e.clientX; p.y = e.clientY; });
  cv.addEventListener('pointerleave', () => { mouse = null; });
  cv.addEventListener('wheel', e => { if (!photo) return; e.preventDefault(); if (photo.mode === 'fp') { photo.fov = Math.max(25, Math.min(95, photo.fov - e.deltaY * .03)); pFov.value = Math.round(photo.fov); pFovV.textContent = pFov.value; } else photo.dist = Math.max(1.8, Math.min(60, photo.dist * Math.exp(e.deltaY * .0012))); }, { passive: false });
  const edge = (p, size) => { const f = p / size * 2 - 1, a = Math.abs(f); return a > .7 ? Math.sign(f) * (a - .7) / .3 : 0; };
  const up = e => { if (photo) { if (pdrag.delete(e.pointerId) && !pdrag.size) cv.style.cursor = 'grab'; return; } if (ctx.mode === 'fly' && e.type === 'pointerup' && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) return pickAt(e.clientX, e.clientY);
    const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId);
    if (p.stick) { joy.x = joy.y = 0; $('#stick').classList.remove('on'); $('#stick i').style.transform = ''; $('#stick').style.left = $('#stick').style.top = ''; }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  // Start on foot: at the last chosen spot, otherwise in Piazza Maggiore
  await ctx.goTo(0, 'walk');
  {
    // a first visit starts in front of the door of Sala Borsa, on the road side, looking towards Piazza Maggiore
    const s = saved() || { x: -37, z: -94, yaw: Math.atan2(-10, -74) };
    await travel(s.x, s.z, () => { if (geo.free(s.x, s.z, R)) ({ x, z, yaw } = s), pitch = 0; });
  }
  const input = { x: 0, y: 0, run: false, brake: false, yaw: 0, pitch: 0 };
  pad.takeOver = () => { soft = false; mouse = null; hint(); };
  pad.look = (dx, dy) => { if (ctx.mode === 'walk' && !photo && !menuOpen) turn(dx, dy, 1); };
  // the big map: the right stick turns and tilts, the triggers zoom (`zoom` over 1 draws back)
  pad.map = (dx, dy, zoom) => { if (ctx.mode !== 'fly') return; if (dx || dy) map.turn(dx, dy); if (zoom !== 1) map.scale(zoom); };
  // A on the big map: a first press marks the point at the centre, a second one goes there (only where the map carries one)
  pad.pick = () => { if (ctx.mode !== 'fly') return; if (pin) startAt(pin.x, pin.z); else pickAt(innerWidth / 2, innerHeight / 2); };
  pad.photo = (lx, ly, ox, oy, zoom, dt) => {
    if (!photo) return;
    if (photo.mode === 'fp') { photo.lookYaw -= lx * 2.2 * dt; photo.lookPitch = Math.max(-1.2, Math.min(1.2, photo.lookPitch - ly * 1.6 * dt)); if (zoom) { photo.fov = Math.max(25, Math.min(95, photo.fov + zoom * 35 * dt)); pFov.value = Math.round(photo.fov); pFovV.textContent = pFov.value; } }
    else { photo.yaw -= (lx + ox) * 2.2 * dt; photo.el = Math.max(-.12, Math.min(1.35, photo.el + (ly + oy) * 1.4 * dt)); if (zoom) photo.dist = Math.max(1.8, Math.min(60, photo.dist * Math.exp(zoom * 1.4 * dt))); }
  };
  // Things you can do here with E: each entry of ctx.actions is a function returning { label, dist, run } or null
  let acts = [], actT = 0; ctx.placePlayer = (a, b, y = yaw, up = 0) => { x = a; z = b; yaw = y; lift = up; rise = 0; perched = up > 0; /* up: standing on a floor above the street */ vault = null; slide = momentum = null; ctx.player.slide = null; ctx.focus.set(x, 0, z); drop = null; }; ctx.look = (y, p) => { yaw = y; if (p !== undefined) pitch = p; };
  const findAction = dt => { if ((actT += dt) < .12) return; actT = 0; const by = {}, later = []; if (ctx.mode === 'walk') for (const f of ctx.actions) { const a = f(); if (!a) continue; if (a.alt) { later.push(a); continue; } const k = String(a.key || 'e').toLowerCase(); if (!by[k] || a.dist < by[k].dist) by[k] = a; }
    for (const a of later) { if (!by.e && !ctx.driver) by.e = a; else by[a.alt] = { ...a, key: a.alt }; }      // `alt`: gives way on E to anything else there, and takes another key
    acts = Object.values(by).sort((a, b) => a.dist - b.dist); const el = $('#act'); el.hidden = !acts.length; if (acts.length) el.innerHTML = acts.map((a, i) => `<button data-i="${i}"><b>${String(a.key || 'E').toUpperCase()}</b> ${a.label}</button>`).join(''); };
  const nearPlane = n => { if (Math.abs(camera.near - n) > camera.near * .2) { camera.near = n; camera.updateProjectionMatrix(); } };
  const on = (a, b, c) => (keys.has(a) || keys.has(b) || keys.has(c)) ? 1 : 0; let bob = 0;
  const dot = $('#dot');
  let crouched = false, duck = 0, vault = null, perched = false, takeoff = 0;      // takeoff: the height the jump left from      // perched: standing on top of something
  // C: in the air the legs are drawn up and one flies on as one was going; at a run it is a slide; otherwise a crouch.
  // vel: the way one moved in the last frame (m/s), pace: the speed asked for by the keys, before slopes
  let slide = null, momentum = null, pace = 0; const vel = { x: 0, z: 0 }, figurePts = new Float32Array(39);
  // reusable state / buffers (no allocation in the frame path)
  const supportBuf = [], jumpProbe = {}, landState = { lift: 0, rise: 0, perched: false, vault: null, drop: null };
  const supportUnder = (px, pz, at) => Math.max(ctx.spaces?.floor ? ctx.spaces.floor(px, pz, at) : 0, surface(ctx, px, pz, at, supportBuf, .55));
  const airborne = () => !vault && (rise !== 0 || !perched && lift > 0);
  function standUp() { crouched = false; slide = momentum = drop = null; ctx.player.slide = null; }
  function crouchKey() {
    if (drop) return;
    if (crouched) return standUp();
    crouched = true;
    const v = Math.hypot(vel.x, vel.z), going = ctx.player.speed || 0;
    if (airborne()) { if (v > 1 && going > 1) momentum = { x: vel.x, z: vel.z }; }
    else if (!vault && pace >= Slide.RUNNING && going > 5 && v > 1 && !ctx.carry?.noRun && !ctx.driver?.deck) slide = Slide.startSlide(vel.x / v, vel.z / v, Math.max(v, Math.min(going, pace)));
  }
  // moves the slide's pose on, for the body and the eyes (lib/slide.js)
  function animateSlide(dt) {
    if (slide && !Slide.animate(slide, dt)) slide = null;
    ctx.player.slide = slide || drop;
  }
  // eyes back a little in flight, up at the sky on one's back
  const tilt = () => { if (drop) camera.rotation.x += (drop.phase === 'fly' ? .1 : drop.phase === 'down' ? .5 : .5 * Math.max(0, 1 - drop.t / .7)) * drop.k; if (slide) { camera.rotation.x -= .09 * slide.k; camera.rotation.z += .075 * slide.k; } };
  return dt => {
    // dynamic resolution: only when the player turned it on, and only while the game really runs (the menu pauses it)
    if (dt > 0 && dynOn && dynRes.frame(dt * 1000)) { dyn = dynRes.scale; applyDyn(resQ()); }
    if (atWheel() !== fluid) { fluid = !fluid; applyDyn(resQ()); ctx.shadowsDirty = true; }
    // no aiming dot aboard anything, driven or ridden
    const noDot = !(ctx.mode === 'walk' && playing() && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated)); if (dot.hidden !== noDot) dot.hidden = noDot;
    if (photo) { stepPhoto(); return; }
    if (menuOpen) { input.x = input.y = 0; input.run = input.brake = false; if (ctx.mode === 'fly') { map.push(0, 0); map.update(dt); } return; }   // the phone never pauses the game
    const sx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + joy.x + pad.x, sz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + joy.y + pad.y;
    const P = ctx.player; input.x = Math.max(-1, Math.min(1, sx)); input.y = Math.max(-1, Math.min(1, -sz)); input.run = !!run || pad.run; input.brake = !!on('Space'); input.yaw = yaw; input.pitch = pitch;
    findAction(dt); animatePunch(dt);
    if (slowWalk && riding(ctx.driver)) slowWalk = false;      // boarding or sitting down ends the slow walk
    if (!afoot()) { standUp(); vault = null; if (perched) { perched = false; lift = 0; } }
    duck += ((Slide.moving(slide) ? .98 : crouched ? .68 : 0) - duck) * Math.min(1, dt * 10); if (duck < .002) duck = 0; if (drop) duck = drop.duck; ctx.player.duck = duck;
    if (ctx.mode !== 'fly' && ctx.driver) {  // someone else moves the player (car, bus, tram) and may place the camera
      if (soft && mouse) turn(edge(mouse[0], innerWidth) * 2.2 * dt, edge(mouse[1], innerHeight) * 1.1 * dt, 1);
      // rooms that walk you on their own floors (driver.kind 'walk') run and jump exactly as the street does
      const indoors = ctx.driver.kind === 'walk';
      if (indoors) { const running = (!!run || pad.run || keys.has('ShiftLeft') || keys.has('ShiftRight')) && !ctx.carry?.noRun, air = rise !== 0 || lift > 0; input.run = running; input.speed = walkSpeed(crouched, air, slowWalk, running) * (ctx.high?.pace ?? 1) * (ctx.carry?.pace ?? 1);
        pace = sx || sz ? input.speed : 0;
        if (!air) momentum = null;
        // sliding, or flying on tucked: the room's own driver is told to go that way, at that speed
        const on = drop ? { x: drop.ux * drop.v, z: drop.uz * drop.v } : Slide.moving(slide) ? { x: slide.ux * slide.v, z: slide.uz * slide.v } : momentum;
        if (on) { const s = Math.sin(yaw), c = Math.cos(yaw), v = Math.hypot(on.x, on.z) || 1; input.x = (on.x * c - on.z * s) / v; input.y = -(on.x * s + on.z * c) / v; input.speed = v; }
        { const l = Math.max(1, Math.hypot(input.x, input.y)), s = Math.sin(input.yaw), c = Math.cos(input.yaw), v = input.speed / l; vel.x = (input.x * c - input.y * s) * v; vel.z = (-input.y * c - input.x * s) * v; }
        if (rise || lift) { lift += rise * dt; rise -= 12.5 * dt; if (lift <= 0 || ctx.driver.seated) lift = rise = 0; if (lift > (ctx.driver.ceil ?? Infinity)) { lift = ctx.driver.ceil; rise = Math.min(rise, 0); } } }
      else lift = rise = 0;
      ctx.driver.update(dt, input);
      if (indoors && Slide.moving(slide)) { Slide.blocked(slide, (P.speed || 0) * dt, slide.v * dt, dt); Slide.slow(slide, dt); }
      if (indoors) { dropStep(dt, (P.speed || 0) * dt, drop ? drop.v * dt : 0); animateSlide(dt); tilt(); fight.sway(camera); } else standUp();
      if (indoors && (lift || duck) && ctx.driver) { camera.position.y += lift - duck; P.lift = lift; }
      x = P.x; z = P.z; ctx.focus.set(x, 0, z); nearPlane(ctx.driver?.near ?? .2); return;
    }
    if (ctx.mode === 'walk') {
      const x0 = x, z0 = z;
      if (soft && mouse) turn(edge(mouse[0], innerWidth) * 2.2 * dt, edge(mouse[1], innerHeight) * 1.1 * dt, 1);
      const l = Math.max(1, Math.hypot(sx, sz)), s = Math.sin(yaw), c = Math.cos(yaw), air = airborne(); const running = (!!run || pad.run || keys.has('ShiftLeft') || keys.has('ShiftRight')) && !ctx.carry?.noRun; const want = walkSpeed(crouched, air, slowWalk, running) * (ctx.high?.pace ?? 1) * (ctx.carry?.pace ?? 1); let sp = want * dt / l;
      pace = sx || sz ? want : 0;
      const up = (ux, uz) => T ? ((H(x + ux * 2, z + uz * 2) + (geo.floor?.(x + ux * 2, z + uz * 2) || 0)) - (H(x, z) + (geo.floor?.(x,z) || 0))) / 2 : 0;
      if (sx || sz) { const u = up((sx * c + sz * s) / l, (sz * c - sx * s) / l); sp /= 1 + (u > 0 ? 1.8 * u : -.35 * Math.max(-.4, u) * .5); }      // climbing is slower
      let mx = 0, mz = 0;
      if (!vault) {
        if (drop) { mx = drop.ux * drop.v * dt; mz = drop.uz * drop.v * dt; }
        else if (Slide.moving(slide)) { mx = slide.ux * slide.v * dt; mz = slide.uz * slide.v * dt; }
        else if (momentum) { mx = momentum.x * dt; mz = momentum.z * dt; }      // tucked in the air: on as one was going
        else if (sx || sz) { mx = (sx * c + sz * s) * sp; mz = (sz * c - sx * s) * sp; }
        if (dt) { vel.x = mx / dt; vel.z = mz / dt; }
        if (recoil.x || recoil.z) { mx += recoil.x * dt; mz += recoil.z * dt; const k = Math.exp(-9 * dt); recoil.x *= k; recoil.z *= k; if (Math.hypot(recoil.x, recoil.z) < .05) recoil.x = recoil.z = 0; }
      }
      if (mx || mz) { const go = ctx.tiles.ready(x + mx * 20, z + mz * 20), open = (a, b) => supportUnder(a, b, lift) <= lift + .55, [mx1, mz1] = !go ? [x, z] : !perched ? geo.move(x, z, mx, mz, R, lift + .4) : perchedStep(geo, x, z, mx, mz, R, lift + .4, open), [nx, nz] = perched ? [mx1, mz1] : walkStep(geo, P, x, z, mx1, mz1, lift); if (!slide) bob += Math.hypot(nx - x, nz - z) * 2.1; x = clampX(nx); z = clampZ(nz); }
      if (Slide.moving(slide)) { Slide.blocked(slide, Math.hypot(x - x0, z - z0), Math.hypot(mx, mz), dt); Slide.slow(slide, dt, up(slide.ux, slide.uz)); }
      if (vault) { const at = stepClimb(vault, dt); x = clampX(at.x); z = clampZ(at.z); lift = at.lift; rise = 0;
        // the thing climbed may have been blown away mid-climb: cancel and fall
        if (vault && !climbValid(ctx, vault)) { vault = null; perched = false; rise = Math.min(rise, 0); }
        else if (at.done) { lift = vault.top; perched = !vault.hop; vault = null; } }
      else if (perched || rise || lift) {      // the dropkick falls like any jump
        // one landing rule for street, slabs, heaps, crater rims and vehicles: stop at the first support under the feet
        const sup = supportUnder(x, z, lift);
        if (perched && sup < lift - .08 && rise <= 0) perched = false;
        lift += rise * dt; rise -= 12.5 * dt;
        const next = supportUnder(x, z, lift);
        landState.lift = lift; landState.rise = rise; landState.perched = perched; landState.vault = vault; landState.drop = null;
        landOn(landState, next, 0);
        lift = landState.lift; rise = landState.rise; perched = landState.perched;
        if (lift <= 0 && rise <= 0) { lift = 0; rise = 0; perched = false; }
      }
      // jumped from further off: whatever one reaches while still in the air is caught hold of, within the same 3 m
      if (!vault && !drop && rise && lift > 0 && !ctx.driver && !ctx.carry?.noRun) { const p = planClimb(ctx, x, z, yaw, lift); if (p && p.top - takeoff <= 3) { vault = p; rise = 0; momentum = null; } }
      if (!airborne()) momentum = null;
      else if (Slide.moving(slide)) { momentum = { x: slide.ux * slide.v, z: slide.uz * slide.v }; slide = null; }      // slid off an edge
      dropStep(dt, Math.hypot(x - x0, z - z0), Math.hypot(mx, mz));
      animateSlide(dt);
      const floor = geo.floor?.(x,z) ?? 0; P.x = x; P.z = z; P.yaw = yaw; P.floor = floor; P.lift = lift; P.perched = perched || !!vault; P.speed = dt ? Math.hypot(x - x0, z - z0) / dt : 0;
      // over an opening in the street (stairwell, trench) the storey below takes over from here (lib/geo.js)
      if (lift < .05 && !ctx.driver) for (let i = 0; i < (geo.storeys?.length || 0); i++) if (geo.storeys[i].fall?.(x, z, floor)) return;
      camera.position.set(x, floor + EYE - duck + lift + (lift || slide ? 0 : Math.sin(bob) * .025), z); camera.rotation.set(pitch - (vault ? Math.sin(Math.PI * vault.t) * .28 : 0), yaw, vault ? Math.sin(Math.PI * vault.t) * .06 : 0, 'YXZ'); tilt(); fight.sway(camera); ctx.focus.set(x, 0, z); nearPlane(.2);
    } else {
      // lib/map-camera.js eases everything over time; the ground level under the view must change before it, never after
      { const sp = Math.max(25, camera.position.y) * ((run || pad.run || keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 2 : .9), c = Math.cos(map.th), s = Math.sin(map.th); map.push((sx * c + sz * s) * sp, (sz * c - sx * s) * sp); }
      if (T) T.lift += (H(map.target.x, map.target.z) - T.lift) * (1 - Math.exp(-dt * 4));
      map.update(dt); placePin();
      ctx.focus.copy(map.target).setY(0); nearPlane(Math.max(.4, Math.min(20, camera.position.y * .03)));
    }
  };
}
