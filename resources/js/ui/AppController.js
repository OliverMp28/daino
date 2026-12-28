// AppController — máquina de estados de la UI.
//
// Centraliza el ciclo "menú ↔ partida" para que main.js sea solo un entry
// point. Estados:
//
//   MENU       Estado base. Menú visible, HUD oculto.
//   LOADING    Preparando la partida: audio (caché o red), chart (caché, red o
//              generado aquí). Hint visible con la fase y su progreso real.
//   PLAYING    Partida en curso. Menú oculto, HUD visible.
//   PAUSED     Pausa explícita (Esc o el botón del HUD). Panel de pausa.
//   RESULTS    La partida terminó (choque o victoria). Panel de resultados
//              sobre la escena: reintentar, niveles o menú.
//   GAME_OVER  Efímero: la transición de salida (a otra partida o al menú).
//
// Eventos consumidos:
//   - 'daino:play-request'  Alguien pidió jugar (ui/playRequests.js) → LOADING.
//   - 'daino:prefetch-request'  Se abrió la ficha de un nivel: precarga (Ola 2).
//   - 'daino:gamestate'     GameSession terminó (win/collision) → RESULTS.
//
// Ola 3: la preparación de la partida la hace `levelLoader`, que decide qué
// sale de la caché, qué se descarga y qué se analiza. Aquí solo se traduce eso
// a estados y mensajes, y se decide qué persistir en el servidor.
//
// Reintentos (Sep 2026): antes, al chocar se volvía al menú con un aviso y
// reintentar costaba JUGAR + buscar la canción + esperar la carga. Ahora el
// nivel cargado se guarda en `run` mientras se juega: reintentar solo crea otra
// GameSession con el mismo audio decodificado y el mismo chart (un fundido de
// 0.36 s, sin red ni análisis). "Niveles" vuelve al catálogo con ese nivel a la
// vista. Un reintento desde la pausa, igual que salir, no guarda progreso.
//
// Modo práctica (T11.1): "Seguir desde aquí" crea otra sesión que empieza en el último
// punto de control que se elija (`run.practice`). Mientras se practica, reintentar
// —también el automático— vuelve al punto de control; "Jugar entero", al principio y de verdad.
// Lo que se practica no deja marca en ningún sitio.
//
// Direcciones (T06): la URL es una proyección de todo esto. Aquí se dice dónde
// está la app (`currentPlace`: el menú, el catálogo, la ficha de un nivel, un reto, o
// jugando) y el router (ui/router.js) mantiene la dirección al día. Cuando es el
// navegador el que se mueve —atrás, adelante, un enlace—, `handleNavigate` decide:
// en el menú se va a ese sitio; jugando, "atrás" es una pausa y no se va a ningún
// lado (lo mismo que Esc).
//
// Retos (T20): si la partida es de un reto, `run.challenge` (challengeRun.js) dice contra quién
// se corre y se queda con cada carrera; de ahí se sale a la tabla del reto, no al catálogo.
//
// El AppController es el único dueño de `activeSession`.

import { readSeedFromUrl } from '../game/levels/Seed.js';
import { createLevelLoader, LevelLoadError, LOAD_STAGE } from '../game/levels/levelLoader.js';
import { createWorkerAnalyzer, spawnAnalysisWorker } from '../game/levels/analysisClient.js';
import { GameSession } from '../game/GameSession.js';
import { getAudioEngine, loadMusic, unlockAudio } from '../game/audio/sharedEngine.js';
import { FALL_DELAY_S, fallNote } from '../game/audio/fallTune.js';
import { ANALYSIS_SAMPLE_RATE } from '../game/audio/AudioEngine.js';
import { ownSongs, sharedLevelCache } from '../storage/ownSongs.js';
import { sha256Hex } from '../storage/hash.js';
import { mergeBest } from '../storage/localBests.js';
import { myBests } from './myBests.js';
import { myChallenges, myRuns } from './myChallenges.js';
import { watchChallenges } from './challengeNews.js';
import { routeBeforeSignIn } from './signIn.js';
import { createMenuLife, menuSkyAt } from './menuLife.js';
import { createMenuMusic } from './menuMusic.js';
import { followMyDino, keepFind, myDinoLook, myFalls, myFinds, myFossils } from './myDino.js';
import { KIN } from '../game/assets/kin.js';
import { TOGETHER_FIND, callFind } from '../game/finds.js';
import { SECRET_EVENT, secretLevel } from './secret.js';
import { ERAS } from '../game/scenes/eras.js';
import { OUTFITS, outfitsWon } from '../game/assets/outfits.js';
import { normalizeSkinId } from '../game/assets/pixelart.js';
import { isDevMode } from './devMode.js';
import * as menu from './menu.js';
import { fadeOverlay } from './transitions.js';
import { closeAllModals, openSettingsModal } from './modals.js';
import { catalogView, onCatalogView, openCatalog } from './catalog.js';
import { createRouter } from './router.js';
import { MENU } from './routeModel.js';
import { isBridgeEmbedded, isBridgeGuest } from '../iframe/bridge.js';
import { PLAY_REQUEST_EVENT, PREFETCH_REQUEST_EVENT } from './playRequests.js';
import { showToast } from './toast.js';
import { hideLoader, showLoader } from './loader.js';
import { Input } from '../game/systems/input.js';
import { SCENERY } from '../game/config.js';
import { START_POINT, chartFrom, lastCheckpoint } from '../game/systems/checkpoints.js';
import { openPracticePicker } from './practicePanel.js';
import { practiceSpots } from './practiceModel.js';
import { DEFAULT_SCENE, playSceneId, resolveScene } from '../game/scenes/registry.js';
import { riftScenesOf } from '../game/scenes/rifts.js';
import { resolveFxIdentity } from '../game/fx/identity.js';
import { fetchBinary, getUser, init as clientInit, isIdentityKnown, request as apiRequest } from '../api/client.js';
import { invalidateLevels } from '../api/levelsCache.js';
import {
    countLesson, getQuality, getVolume, setVolume, getAutoRetry, setAutoRetry, getPracticeSafe, setPracticeSafe, countRunAndShouldHint,
    getFxLevel, FX_LEVEL_EVENT, lastPlayed, markPlayed, openingSeen, getMenuMusic, setMenuMusic,
} from './settings.js';
import { openRunPanel, closeRunPanel, isRunPanelOpen } from './runPanel.js';
import { RUN_ACTION, runPanelView, createAttemptCounter } from './runPanelModel.js';
import { perfWanted } from './perfModel.js';
import { isTouchPortrait, shouldSuggestRotation, waitForLandscape } from './orientation.js';

const STATE = Object.freeze({
    MENU: 'MENU',
    LOADING: 'LOADING',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    RESULTS: 'RESULTS',
    GAME_OVER: 'GAME_OVER',
    /** El principio del juego (T15.5): el desierto mudo, antes del primer menú. */
    OPENING: 'OPENING',
});

let state = STATE.MENU;
let engineApi = null;
let activeSession = null;
let lastAudioEngine = null;   // AudioEngine de la partida en curso (Settings lo usa)
let onPlayRequest = null;
let onGameState = null;
let onPause = null;
let onViewportChange = null;
let loader = null;
let onPrefetch = null;
let onSecret = null;
const attempts = createAttemptCounter();

/**
 * La partida vigente y lo necesario para reintentarla sin volver a cargar.
 *
 * @type {{
 *   key: string,
 *   loaded: object,
 *   levelId: number | null,          progreso en el servidor (solo con sesión)
 *   catalogLevelId: number | null,   nivel del catálogo (marca local y "Niveles")
 *   catalogTab: import('./catalogModel.js').CatalogTab,
 *   published: boolean,              está en el catálogo: sus partidas se cuentan (T11.3)
 *   best: { points: number, percentage: number } | null,   marca antes del intento en curso
 *   attempt: number,
 *   practice: { checkpoint: import('../game/systems/checkpoints.js').Checkpoint, safe: boolean } | null,   qué se practica
 *   chartHash: string | null,        el nivel exacto que se juega, si se puede retar con él (T20)
 *   challenge: ReturnType<typeof import('./challengeRun.js').createChallengeRun> | null,   el reto que se juega
 *   sections: Array<object>,
 *   scene: string,                   escenario del nivel (T02), ya cargado
 * } | null}
 */
let run = null;

/** Lo que se ha pedido desde la pausa con el nivel ya superado: antes se cierra como victoria. @type {(() => void) | null} */
let pendingExit = null;

/** El router (T06) y la baja de su aviso del catálogo. */
let router = null;
/** Lo que el menú sabe de quien está delante (T18, menuLife.js). */
let menuLife = null;
/** Su música, si se quiere (T21.3, menuMusic.js), y quien le avisa de que se abre o se cierra algo. */
let menuMusic = null;
let offMenuMusic = null;
/** Quien mira si ha pasado algo en los retos (T20). */
let challengeWatch = null;
let offCatalogView = null;
/** El principio en marcha (T15.5): cómo se corta y cuándo ha terminado. */
let opening = null;
/**
 * Lo que se está cargando para jugar, antes de que exista `run`: el nivel del
 * catálogo (su dirección es la de la partida), un reto o una canción propia (`id` null).
 * @type {{ id: number | null, title: string | null, tab: import('./catalogModel.js').CatalogTab, challenge: { code: string, title: string } | null } | null}
 */
let loadingPlay = null;
/** Adónde se está saliendo de la partida, mientras dura el fundido. @type {import('./routeModel.js').Route | null} */
let leavingTo = null;
/** Lo que se espera a saber quién mira antes de abrir un enlace («Míos», un nivel propio sin publicar). */
const INITIAL_AUTH_WAIT_MS = 4000;
/** Lo que suena al final de La primera canción (T21.5; scripts/music/cues.py, `answer`). */
const FINALE_MUSIC = [new URL('../../audio/answer.mp3', import.meta.url).href, new URL('../../audio/leave.mp3', import.meta.url).href];
/** Lo que se espera, como mucho, a saber quién ha llegado al final de un nivel (T21.4). */
const ARRIVALS_WAIT_MS = 1200;

/** Cuenta atrás al reanudar desde la pausa: de cuánto, cada cuánto y cuándo se comprueba que el audio volvió. */
const RESUME_COUNTDOWN = Object.freeze({ from: 3, stepMs: 420, watchMs: 500 });
/** El audio no volvió tras una cuenta atrás: el siguiente "Reanudar" lo hace dentro del gesto. */
let resumeInGesture = false;
/** Temporizador de la cuenta atrás en marcha (0 = ninguna). */
let resumeTimer = 0;
let onAudioPause = null;

/**
 * Número de la petición de partida vigente. Si llega otra mientras la
 * anterior carga (soltar un MP3 con otro descargándose), la vieja descubre al
 * terminar que ya no es la vigente y se descarta en silencio.
 */
let playRequestSeq = 0;

/**
 * Análisis de canciones locales en un Web Worker (Ola 4), con el hilo principal
 * como respaldo. Mismo resultado en ambos: la caché de análisis no distingue.
 */
const localAnalyzer = createWorkerAnalyzer({
    spawn: typeof Worker === 'function' ? spawnAnalysisWorker : null,
    analyzeInline: async (audioBuffer, opts) => (await import('../game/levels/analyze.js')).analyzeAudio(audioBuffer, opts),
});

/**
 * @param {{ engine: any }} cfg
 */
export function start(cfg) {
    engineApi = cfg.engine;

    loader = createLevelLoader({
        cache: sharedLevelCache(),
        // Con el Bearer de la sesión: el autor juega su nivel listo para
        // publicar desde el audio del servidor (sin volver a elegir el MP3).
        fetchAudio: (url) => fetchBinary(url),
        getJson: (path) => apiRequest('GET', path),
        decode: (bytes) => getAudioEngine().decode(bytes),
        // La precarga decodifica sin tocar el AudioContext del juego: crearlo o
        // reanudarlo fuera de un gesto del usuario lo dejaría suspendido. Un
        // AudioBuffer no está atado a su contexto, así que el de un
        // OfflineAudioContext al mismo rate se reproduce igual.
        decodeDetached: typeof OfflineAudioContext === 'function'
            ? (bytes) => new OfflineAudioContext(2, 1, ANALYSIS_SAMPLE_RATE).decodeAudioData(bytes)
            : undefined,
        analyze: (audioBuffer, opts) => localAnalyzer.analyze(audioBuffer, opts),
        // El charter solo hace falta con una canción local (los niveles del
        // catálogo traen su chart hecho): se carga cuando toca, no en el arranque.
        buildChart: async (analysis, opts) => (await import('../game/levels/charter.js')).buildChart(analysis, opts),
        hash: sha256Hex,
    });

    // `onSettings` inyectado para pasar el getter del AudioEngine al modal: el
    // slider de volumen aplica en vivo cuando hay audio sonando.
    menu.mount({
        onSettings: () => openSettingsModal({ getActiveAudioEngine, replayOpening: engineApi.reducedMotion ? null : runOpening }),
        onMusic: () => menuMusic?.toggle(),
    });
    startMenuMusic();

    setState(STATE.MENU);

    onPlayRequest = (ev) => { void handlePlayRequest(ev.detail); };
    onGameState = (ev) => { handleGameState(ev); };
    window.addEventListener(PLAY_REQUEST_EVENT, onPlayRequest);
    window.addEventListener('daino:gamestate', onGameState);

    // Abrir la ficha de un nivel es intención de jugarlo: su audio y su chart
    // se van descargando para que JUGAR arranque sin esperar a la red.
    onPrefetch = (ev) => {
        if (state === STATE.MENU && ev.detail?.level) void loader.prefetchCatalog(ev.detail.level);
    };
    window.addEventListener(PREFETCH_REQUEST_EVENT, onPrefetch);
    onSecret = () => { void openSecret(); };
    window.addEventListener(SECRET_EVENT, onSecret);

    // ESC (o el botón de pausa del HUD) durante partida → pausa explícita.
    onPause = () => handlePauseRequested();
    Input.on('pause', onPause);

    // El audio se detuvo sin que nadie pausara (la pestaña se ocultó, el sistema
    // interrumpió el sonido: una llamada, otro audio en un móvil): es una pausa
    // como cualquier otra, con su panel. Sin él, al volver la canción arrancaba
    // sola con el jugador sin las manos puestas; y en un móvil que no reanuda el
    // audio por su cuenta, la partida se quedaba congelada sin nada que tocar.
    onAudioPause = () => { if (state === STATE.PLAYING) handlePauseRequested(); };
    window.addEventListener('audio:pause', onAudioPause);

    // Girar el móvil a vertical en plena partida la pausa: la escena se queda
    // diminuta y los toques caerían donde no toca. El panel sugiere volver a
    // girarlo.
    onViewportChange = () => {
        if (state === STATE.PLAYING && shouldSuggestRotation()) handlePauseRequested();
        // Ya en pausa, el panel dice lo que toca a cómo está el móvil ahora.
        else if (state === STATE.PAUSED && isRunPanelOpen() && pausedPortrait !== isTouchPortrait()) openPausePanel();
    };
    window.addEventListener('resize', onViewportChange);

    // Calidad gráfica persistida (Ola 1; T05.2). 'auto' deja que el engine baje
    // solo si mide fotogramas tardíos en la partida, y recuerda lo aprendido.
    // Elegir "Auto" en AJUSTES le hace empezar de cero (`fresh`).
    engineApi.setQualityTier?.(getQuality());
    window.addEventListener('daino:qualitychange', (ev) => {
        engineApi.setQualityTier?.(ev.detail?.quality ?? getQuality(), { fresh: true });
    });

    // El color y la ropa del Dino del menú, y en vivo al cambiarlos en «Tu Dino». La
    // GameSession los lee al arrancar cada partida.
    followMyDino((look) => {
        engineApi.setAmbientDinoLook?.(look);
        engineApi.setCompany?.(myFinds.has(TOGETHER_FIND));
    });

    // "Efectos visuales" (T03.1): cuánto de los efectos de la música quiere el
    // jugador (y, con los mínimos, sin los relámpagos del escenario), también en vivo.
    engineApi.setFxPref?.(getFxLevel());
    window.addEventListener(FX_LEVEL_EVENT, (ev) => {
        engineApi.setFxPref?.(ev.detail?.level ?? getFxLevel());
    });

    // Direcciones (T06). Incrustado en Vout el historial es el de su página: no se toca.
    router = createRouter({ place: currentPlace, navigate: handleNavigate, passive: isBridgeEmbedded() });
    offCatalogView = onCatalogView(() => router?.sync());
    const place = router.start();
    // De iniciar sesión se vuelve al menú: si se fue desde un reto o un nivel, a él.
    const before = place.route.name === 'menu' ? routeBeforeSignIn() : null;
    if (before !== null) place.route = before;
    // Un enlace a un nivel va a ese nivel; el principio, la primera vez que se llega al menú.
    menuLife = createMenuLife({ engine: engineApi, inMenu: () => state === STATE.MENU, say: (text) => showToast(text, 'info'), lastPlayed: lastPlayed() });
    challengeWatch = watchChallenges({
        inMenu: () => state === STATE.MENU && !catalogView().open,
        say: (text) => showToast(text, 'info', 9000, { label: 'Ver', onClick: () => { if (state === STATE.MENU) openCatalog({ tab: 'challenges' }); } }),
    });
    challengeWatch.look();
    if (place.route.name === 'menu' && !openingSeen() && !engineApi.reducedMotion) void runOpening();
    else {
        menuLife.enter({ first: place.route.name === 'menu' });
        void openInitialPlace(place);
    }
}

export function dispose() {
    if (onPlayRequest) window.removeEventListener(PLAY_REQUEST_EVENT, onPlayRequest);
    if (onGameState) window.removeEventListener('daino:gamestate', onGameState);
    if (onPrefetch) window.removeEventListener(PREFETCH_REQUEST_EVENT, onPrefetch);
    if (onSecret) window.removeEventListener(SECRET_EVENT, onSecret);
    onSecret = null;
    if (onPause) Input.off('pause', onPause);
    if (onAudioPause) window.removeEventListener('audio:pause', onAudioPause);
    cancelResume();
    if (onViewportChange) window.removeEventListener('resize', onViewportChange);
    menuLife?.dispose();
    menuLife = null;
    offMenuMusic?.();
    offMenuMusic = null;
    menuMusic?.dispose();
    menuMusic = null;
    challengeWatch?.dispose();
    challengeWatch = null;
    offCatalogView?.();
    offCatalogView = null;
    router?.dispose();
    router = null;
    onPlayRequest = null;
    onGameState = null;
    onPrefetch = null;
    onPause = null;
    onAudioPause = null;
    onViewportChange = null;
    closeRunPanel();
    run = null;
    if (activeSession) {
        try { activeSession.stop(); } catch { /* ignore */ }
        activeSession = null;
    }
    menu.dispose();
}

export function getState() {
    return state;
}

export function getActiveSession() {
    return activeSession;
}

/**
 * AudioEngine de la partida en curso (o null). El modal Settings lo consume
 * para aplicar volumen en vivo cuando hay audio sonando.
 */
export function getActiveAudioEngine() {
    return lastAudioEngine;
}

// --------------------------- Direcciones (T06) ---------------------------

/**
 * Dónde está la app ahora mismo. La dirección del navegador sale de aquí.
 *
 * @returns {import('./routeModel.js').Place}
 */
function currentPlace() {
    // Saliendo de una partida: ya se está donde se va (el fundido es solo eso).
    if (leavingTo !== null) return { route: leavingTo, playing: false };

    // Cargando manda lo que se carga (puede quedar la partida anterior en `run`).
    let play = null;
    if (state === STATE.LOADING) play = loadingPlay;
    else if (run !== null) play = { id: run.catalogLevelId, title: run.loaded.title ?? null, tab: run.catalogTab, challenge: run.challenge };
    if (state !== STATE.MENU && state !== STATE.OPENING && play !== null) {
        let route = MENU;
        if (play.challenge) route = challengeRoute(play.challenge);
        else if (play.id !== null) route = { name: 'level', id: play.id, title: play.title, tab: play.tab };
        return { route, playing: true };
    }

    const view = catalogView();
    if (!view.open) return { route: MENU, playing: false };
    if (view.challenge !== null) return { route: challengeRoute(view.challenge), playing: false };
    if (view.level !== null) return { route: { name: 'level', id: view.level.id, title: view.level.title, tab: view.tab }, playing: false };
    return { route: { name: 'levels', tab: view.tab }, playing: false };
}

/** @returns {import('./routeModel.js').Route} */
const challengeRoute = ({ code, title }) => ({ name: 'challenge', code, title });

/**
 * El navegador ha ido a otra entrada (atrás, adelante). Qué se hace depende de lo
 * que se esté haciendo: en plena partida, "atrás" es una pausa —lo mismo que Esc—
 * y no se sale de ella; el router repone la entrada de la partida al ver que la
 * app sigue ahí.
 *
 * @param {import('./routeModel.js').Place} place
 */
function handleNavigate(place) {
    switch (state) {
        case STATE.OPENING:
            void leaveOpening().then(() => showPlace(place));
            return;
        case STATE.PLAYING:
            handlePauseRequested();
            return;
        case STATE.PAUSED:
        case STATE.GAME_OVER:
            return;
        case STATE.RESULTS:
            if (place.route.name === 'challenge' && run?.challenge) void leaveTo('challenge');
            else void leaveTo(place.route.name === 'menu' ? 'menu' : 'levels');
            return;
        case STATE.LOADING:
            cancelLoading();
            break;
        default:
            break;
    }
    showPlace(place);
}

/** Enseña un lugar desde el menú: lo cierra todo, abre el catálogo, la ficha de un nivel o un reto. */
function showPlace(place) {
    const { route } = place;
    const view = catalogView();
    if (route.name === 'levels') {
        if (!view.open || view.level !== null || view.challenge !== null || view.tab !== route.tab) openCatalog({ tab: route.tab });
    } else if (route.name === 'level') {
        if (!view.open || view.level?.id !== route.id) openCatalog({ levelId: route.id });
    } else if (route.name === 'challenge') {
        if (!view.open || view.challenge?.code !== route.code) openCatalog({ challenge: { code: route.code } });
    } else {
        closeAllModals();
    }
}

/** La música del menú: dónde puede sonar y quién le dice que algo ha cambiado. */
function startMenuMusic() {
    const audio = getAudioEngine();
    menuMusic = createMenuMusic({
        audio: { playBed: (buffer, o) => audio.playBed(buffer, o), unlock: unlockAudio, running: () => audio.state === 'running' },
        load: loadMusic,
        // Con el mundo en gris (sin internet) tampoco: sin canción no hay sonido.
        canSound: () => state === STATE.MENU && !document.hidden && navigator.onLine !== false && document.querySelector('dialog[open]') === null,
        isNight: () => menuSkyAt(new Date()).hour !== null,
        getChoice: getMenuMusic,
        setChoice: setMenuMusic,
        onChange: (on) => menu.setMusic(on),
    });
    menu.setMusic(getMenuMusic() === true);
    const refresh = () => { if (state === STATE.MENU) menuMusic?.refresh(); };
    const gesture = () => { if (state === STATE.MENU) menuMusic?.gesture(); };
    // Los paneles son <dialog>, cada uno en su módulo: se mira el atributo que ponen todos.
    const panels = new MutationObserver(refresh);
    panels.observe(document.body, { subtree: true, attributeFilter: ['open'] });
    const heard = [[document, 'visibilitychange', refresh], [window, 'online', refresh], [window, 'offline', refresh], [window, 'pointerup', gesture], [window, 'keyup', gesture]];
    for (const [target, type, fn] of heard) target.addEventListener(type, fn, { passive: true });
    offMenuMusic = () => {
        panels.disconnect();
        for (const [target, type, fn] of heard) target.removeEventListener(type, fn);
    };
}

/** El principio del juego (T15.5): el mundo mudo, tres saltos y el color. Después, el menú. */
async function runOpening() {
    if (state !== STATE.MENU) return;
    closeAllModals();
    menu.setVisible(false);
    engineApi.muteWorld();
    setState(STATE.OPENING);
    const stop = new AbortController();
    let finished = () => {};
    opening = { stop: () => stop.abort(), done: new Promise((resolve) => { finished = resolve; }) };
    let whole = false;
    const showMenu = () => {
        setState(STATE.MENU);
        menu.setVisible(true);
    };
    try {
        const { playOpening } = await import('./opening.js');
        ({ whole } = await playOpening({
            engine: engineApi,
            look: myDinoLook(),
            stop: stop.signal,
            onBloom: () => {
                menu.playEntrance();
                menu.setVisible(true);
            },
        }));
    } catch (err) {
        // Sin su trozo de código (sin red), se entra al menú como siempre.
        console.warn('[AppController] no se pudo enseñar el principio:', err);
        engineApi.clearVeil();
    }
    opening = null;
    showMenu();
    if (whole) menuMusic?.afterOpening();
    finished();
}

/** Corta el principio, si está en marcha, y espera a que no quede nada suyo en el mundo. */
async function leaveOpening() {
    if (opening === null) return;
    const { stop, done } = opening;
    stop();
    await done;
}

/** La página se ha abierto en una dirección que no es la del menú: se enseña. */
async function openInitialPlace(place) {
    if (place.route.name === 'menu') return;
    // «Míos» y la ficha de un nivel propio sin publicar dependen de quién mira.
    await Promise.race([clientInit(), new Promise((resolve) => { window.setTimeout(resolve, INITIAL_AUTH_WAIT_MS); })]);
    if (state !== STATE.MENU || catalogView().open) return;   // ya está en otra cosa
    showPlace(place);
}

/** Deja de preparar la partida que se estaba cargando (se fue atrás durante la carga). */
function cancelLoading() {
    playRequestSeq++;
    loadingPlay = null;
    run = null;
    engineApi.setRenderPaused(false);
    hideHint();
    closeAllModals();
    menu.setVisible(true);
    setState(STATE.MENU);
}

// --------------------------- Handlers ---------------------------

/**
 * @param {{ source: 'local', file: File, level?: object | null }
 *   | { source: 'catalog', level: object, practice?: boolean, challenge?: { data: import('./challengeModel.js').Challenge, rivalId: number | null } | null }} request
 *        `local` con `level`: nivel privado propio jugado con su archivo (D11).
 */
async function handlePlayRequest(request) {
    if (request?.source !== 'local' && request?.source !== 'catalog') return;

    // Durante el fundido de fin de partida el menú todavía no está listo:
    // arrancar otra encima dejaría dos transiciones pisándose.
    if (state === STATE.GAME_OVER) return;

    const seq = ++playRequestSeq;
    // Una canción soltada durante el principio: primero se acaba, o correrían dos mundos a la vez.
    if (opening !== null) {
        await leaveOpening();
        if (seq !== playRequestSeq) return;
    }
    const dared = request.challenge ?? null;
    // Dónde se va a jugar (para la dirección): en la de su reto, en la de su nivel, o en la del menú.
    loadingPlay = request.level
        ? { id: request.level.id, title: request.level.title ?? null, tab: catalogTabFor(request.level), challenge: dared === null ? null : { code: dared.data.code, title: request.level.title } }
        : { id: null, title: null, tab: 'public', challenge: null };

    // El estado cambia ANTES de parar la partida que hubiera: si no, su `stopped` se leería
    // como que se sale al menú, y el menú asomaría en mitad de la carga.
    setState(STATE.LOADING);
    if (activeSession) {
        activeSession.stop();
        activeSession = null;
        engineApi.detachAudio();
    }
    lastAudioEngine?.release('pause');
    closeAllModals();
    menu.setVisible(false);
    showHintWithText(request.source === 'local' ? 'Leyendo tu canción…' : 'Preparando nivel…');

    // Lo que ya se sabe que va a hacer falta se prepara mientras llega la canción: el
    // escenario y, en el último nivel, quiénes han llegado antes (T21.4).
    engineApi.setFallen?.(myFalls.get());
    if (request.level) preloadScenes(request.level);
    const arriving = request.level?.is_secret === true ? loadArrivals(request.level.id) : null;
    const finaleParts = arriving === null ? null : loadFinale();

    // La carrera del rival viaja mientras se prepara el nivel.
    const preparingChallenge = dared === null ? null : prepareChallenge(dared);
    let challenge = null;
    /** De vuelta a donde se pidió jugar: al reto, o al catálogo (en la misma pestaña). */
    const reopen = (opts = {}) => {
        if (dared !== null) openCatalog({ challenge: { code: dared.data.code, data: challenge?.data ?? dared.data } });
        else if (request.level) openCatalog({ tab: catalogTabFor(request.level), ...opts });
    };

    let loaded;
    let renderPaused = false;
    const onStage = (stage, progress) => {
        if (seq !== playRequestSeq) return;
        // Si el análisis corre en el hilo principal (sin Web Worker), mientras
        // dura se congela el render para darle toda la CPU y no animar a
        // trompicones. En el Worker (Ola 4) no compite y el fondo sigue vivo.
        const analyzing = stage === LOAD_STAGE.ANALYZING && !localAnalyzer.offThread;
        if (analyzing !== renderPaused) {
            engineApi.setRenderPaused(analyzing);
            renderPaused = analyzing;
        }
        showHintWithText(stageText(stage, progress));
    };

    try {
        loaded = request.source === 'local'
            ? await loader.loadLocal(request.file, {
                onStage,
                seed: readSeedFromUrl() ?? undefined,
                level: request.level ?? undefined,
            })
            : await loader.loadCatalog(request.level, { onStage });
        if (preparingChallenge !== null) {
            challenge = await preparingChallenge;
            // Con un nivel generado aquí (el servidor no dio el suyo) no se puede comparar nada.
            if (challenge === null || loaded.analysis !== null) throw new LevelLoadError('challenge_failed', 'No se ha podido preparar el reto. Prueba otra vez.');
        }
    } catch (err) {
        if (renderPaused) engineApi.setRenderPaused(false);
        if (seq !== playRequestSeq) return;
        if (err instanceof LevelLoadError) {
            // Error esperado y explicado al jugador (otro MP3, nivel retirado):
            // no es un fallo del programa.
            console.warn('[AppController] no se pudo preparar la partida:', err.code, err.message);
        } else {
            console.error('[AppController] no se pudo preparar la partida:', err);
        }
        hideHint();
        menu.setVisible(true);
        setState(STATE.MENU);
        // La canción propia ya no estaba aquí: el catálogo tiene que pedirla.
        if (err instanceof LevelLoadError && err.code === 'audio_not_here') await ownSongs.refresh();
        // Se vuelve a donde se estaba: el jugador reintenta (o elige el archivo
        // correcto) sin buscar el nivel otra vez.
        reopen();
        // DESPUÉS de abrir el catálogo: la top layer apila por orden de
        // apertura, y un aviso abierto antes quedaría debajo del diálogo.
        showToast(err instanceof LevelLoadError ? err.message : 'No se pudo preparar el nivel. Inténtalo de nuevo.');
        return;
    }
    if (renderPaused) engineApi.setRenderPaused(false);
    if (seq !== playRequestSeq) return;   // llegó otra petición mientras cargaba

    console.info('[daino] nivel listo:', {
        origen: request.source,
        eventos: loaded.chart.events.length,
        bpm: loaded.chart.music.bpm.toFixed(1),
        velocidad: loaded.chart.world.speedPxS.toFixed(0),
        seed: loaded.chart.seed,
        cache: loaded.fromCache,
    });

    // `levelId` para la GameSession solo sirve para GUARDAR PROGRESO, así que
    // únicamente existe con sesión iniciada. Un nivel del catálogo jugado sin
    // sesión se juega igual, pero sin intentar un POST que el servidor
    // rechazaría con 401. Canción local con sesión: se registra (o se recupera,
    // si ya se jugó) para poder guardar el progreso.
    let levelId = loaded.levelId;
    // El nivel tal como lo da la API (su escenario, entre otras cosas): el del
    // catálogo, o el tuyo si la canción local ya era un nivel tuyo.
    let levelMeta = request.level ?? null;
    if (getUser() === null) {
        levelId = null;
    } else if (levelId === null) {
        const saved = await persistLocalLevel(loaded);
        if (seq !== playRequestSeq) return;
        levelId = saved?.id ?? null;
        if (saved !== null) levelMeta = saved.level;
        if (saved !== null && !saved.created) {
            // La canción ya era un nivel tuyo (publicado, listo para publicar con
            // la dificultad elegida…): se juega SU chart y no el recién generado
            // en Automática, o la marca se guardaría en un nivel distinto del que
            // se ha jugado.
            try {
                loaded = await loader.loadLocal(request.file, { onStage, level: saved.level });
            } catch (err) {
                console.warn('[AppController] no se pudo usar el chart de tu nivel; se juega sin guardar progreso:', err);
                levelId = null;
            }
            if (renderPaused) {
                engineApi.setRenderPaused(false);
                renderPaused = false;
            }
            if (seq !== playRequestSeq) return;
        }
    }
    if (seq !== playRequestSeq) return;

    // Una canción propia con su nivel registrado se guarda aquí (T07): jugarla otra vez
    // y publicarla no vuelven a pedir el archivo. Sin esperar: no retrasa la partida.
    if (loaded.audioBlob && levelMeta?.is_mine === true) void ownSongs.add(loaded.sha256, loaded.audioBlob);

    // El escenario del nivel (T02): sus capas se descargan con el aviso de carga aún en
    // pantalla (si no lo estaban ya), y se pone al empezar, bajo el fundido.
    const scene = await engineApi.loadScene(playSceneId(levelMeta));
    if (seq !== playRequestSeq) return;
    // Y el de las otras eras, si en esta canción se rasga el cielo (T17).
    await Promise.all(riftScenesOf(loaded.chart, loaded.audioBuffer.duration, resolveScene(scene)).map((across) => engineApi.loadScene(across)));
    if (arriving !== null) await Promise.race([arriving.ready, new Promise((resolve) => { window.setTimeout(resolve, ARRIVALS_WAIT_MS); })]);
    const ending = arriving?.ending ?? null;
    const finale = await finaleParts;
    if (seq !== playRequestSeq) return;

    const backToCatalog = () => {
        menu.setVisible(true);
        setState(STATE.MENU);
        reopen({ focusLevelId: request.level?.id });
    };

    // Practicar desde la ficha: primero, qué trozo.
    let practice = null;
    if (request.practice === true) {
        hideHint();
        practice = await pickPractice(loaded, 0);
        if (seq !== playRequestSeq) return;
        if (practice === null) {
            backToCatalog();
            return;
        }
    }

    // Móvil en vertical: antes de empezar, sugerir girarlo (la canción no
    // arranca hasta que se gira o se elige jugar así).
    if (shouldSuggestRotation()) {
        hideHint();
        const choice = await waitForLandscape();
        if (seq !== playRequestSeq) return;
        if (choice === 'cancel') {
            backToCatalog();
            return;
        }
    }

    const published = loaded.levelId !== null && levelMeta?.is_public === true;
    run = {
        key: loaded.levelId !== null ? `level:${loaded.levelId}` : `audio:${loaded.sha256}`,
        loaded,
        levelId,
        catalogLevelId: loaded.levelId,
        catalogTab: catalogTabFor(levelMeta),
        published,
        /** Solo en La primera canción (T21.4): cuántas personas habían llegado a su final. */
        ending,
        /** …y lo que hace falta para contarlo (T21.5); null, no hay o no ha llegado. */
        finale,
        /** En qué tono está la canción (null: no se sabe). */
        tone: levelMeta?.tone ?? null,
        // Solo si es el nivel del servidor: uno generado aquí no es el que juegan los demás.
        chartHash: published && loaded.analysis === null ? (levelMeta.chart_hash ?? null) : null,
        challenge,
        best: loaded.levelId !== null ? mergeBest(request.level?.my_best, myBests.get(loaded.levelId)) : null,
        attempt: 0,
        /** Ropa conseguida con los fósiles de este intento, aún sin anunciar (T14). */
        won: [],
        /** A quién se ha contestado en este intento (T18): su era, y si es la primera vez. */
        heard: null,
        practice,
        sections: loaded.chart.events.filter((e) => e.type === 'section'),
        scene,
        // La identidad de los efectos de la canción (T03.3): su paleta y su firma,
        // repartidas por el servidor. Una canción local lleva lo de siempre.
        fx: resolveFxIdentity(levelMeta),
    };

    await fadeOverlay({
        totalMs: 600,
        onMidpoint: () => {
            if (seq !== playRequestSeq) return;
            hideHint();
            closeAllModals();
            startAttempt();
        },
    });
}

/** Lo que hace falta para correr un reto (T20): su rival. null si no se puede. */
async function prepareChallenge({ data, rivalId }) {
    try {
        const { createChallengeRun } = await import('./challengeRun.js');
        const challenge = createChallengeRun({ data, rivalId, api: myChallenges, runs: myRuns, say: (text) => showToast(text, 'info', 6000) });
        await challenge.ready();
        return challenge;
    } catch (err) {
        console.warn('[AppController] no se pudo preparar el reto:', err);
        return null;
    }
}

/**
 * Pestaña del catálogo de la que viene un nivel: un nivel propio sin publicar vive en
 * «Míos», y el que se juega moderando vuelve a «Moderar» (T07).
 */
function catalogTabFor(level) {
    if (level?.from_moderation === true) return 'moderate';
    return level?.is_mine === true && level.is_public !== true ? 'mine' : 'public';
}

/**
 * Arranca un intento de la partida vigente (`run`): el primero o un reintento.
 * No carga nada: audio decodificado y chart ya están en `run.loaded`.
 */
function startAttempt() {
    const audioEngine = getAudioEngine();
    lastAudioEngine = audioEngine;
    // Partida nueva: ninguna pausa pendiente (por si se salió en mitad de una).
    cancelResume();
    resumeInGesture = false;
    audioEngine.release('pause');

    // El shader lee el FFT del audio activo; se desconecta al volver al menú.
    engineApi.attachAudio(audioEngine);

    // Practicar no gasta intentos.
    const { practice } = run;
    if (practice === null) run.attempt = attempts.next(run.key);
    // El escenario del nivel ANTES de crear la sesión: su plan del cielo usa el
    // ciclo de la escena vigente. En un reintento es la misma (no hace nada).
    engineApi.setScene(run.scene);
    engineApi.setFxIdentity?.(run.fx);
    // Empieza un intento: bajo el fundido, la calidad automática puede probar un
    // escalón más si el intento anterior fue limpio (T05.2; nunca a mitad de partida).
    engineApi.beginAttempt?.();
    // La sesión arranca ella misma la reproducción cuando termina de
    // montarse: es la única dueña del reloj de la partida.
    const look = myDinoLook();
    run.look = look;
    activeSession = new GameSession({
        engine: engineApi,
        audioEngine,
        audioBuffer: run.loaded.audioBuffer,
        chart: practice !== null ? chartFrom(run.loaded.chart, practice.checkpoint) : run.loaded.chart,
        startAt: practice?.checkpoint.t ?? 0,
        practice: practice !== null,
        safe: practice?.safe === true,
        title: run.loaded.title,
        levelId: run.levelId,
        skinId: look.skin,
        outfitId: look.outfit,
        // Solo donde se pueden guardar: una canción propia sin cuenta no tiene número.
        fossils: run.catalogLevelId !== null ? myFossils.get(run.catalogLevelId) : null,
        onFossil: (id) => {
            const before = myFossils.total();
            if (myFossils.add(run.catalogLevelId, id)) run.won.push(...outfitsWon(before, before + 1));
        },
        onCall: (era) => {
            run.heard = { era, first: keepFind(callFind(era)) };
        },
        attempt: run.attempt,
        showControls: practice === null && countRunAndShouldHint(),
        challenge: practice === null ? (run.challenge?.start() ?? null) : null,
        finale: run.finale === null ? null : { ...run.finale, falls: myFalls.get() },
    });
    markPlayed();
    activeSession.start();
    setState(STATE.PLAYING);
}

/**
 * Registra en el servidor una canción local jugada con sesión iniciada.
 *
 * Idempotente por hash del audio (defecto D1): la misma canción devuelve el
 * mismo nivel en vez de crear otro. Se envían el chart y el análisis para que,
 * si el usuario la publica sin analizador en el servidor, los demás jueguen
 * exactamente este nivel. Un fallo aquí no impide jugar: solo no se guardará el
 * progreso.
 *
 * @returns {Promise<{ id: number, level: object, created: boolean } | null>}
 */
/** Dificultad medida de un chart sin dificultad declarada (charts anteriores a la Ola 5). */
async function measuredDifficulty(chart) {
    const { chartStats, difficultyFromStats } = await import('../game/levels/chartStats.js');
    return difficultyFromStats(chartStats(chart));
}

async function persistLocalLevel(loaded) {
    if (getUser() === null) return null;
    try {
        const res = await apiRequest('POST', '/api/levels', {
            body: {
                title: loaded.title.slice(0, 120),
                audio_sha256: loaded.sha256,
                // Ola 5: la dificultad con la que el charter generó el nivel;
                // medida del chart solo para charts sin ella (anteriores).
                difficulty: loaded.chart.difficulty?.level ?? await measuredDifficulty(loaded.chart),
                generator_seed: String(loaded.chart.seed),
                chart: loaded.chart,
                analysis: loaded.analysis ?? undefined,
            },
        });
        if (res.ok && typeof res.data?.id === 'number') {
            const created = res.status === 201;
            // "Mis niveles" cambió si el nivel es nuevo.
            if (created) invalidateLevels('mine');
            return { id: res.data.id, level: res.data, created };
        }
        // «Míos» está lleno: se juega igual, pero que no lo descubra al buscarla.
        if (res.data?.error === 'quota_mine') showToast(`${res.data.message} Esta se juega, pero no se guarda.`, 'info', 6000);
        console.warn('[AppController] POST /api/levels falló:', res.status, res.data);
    } catch (err) {
        console.warn('[AppController] POST /api/levels error:', err);
    }
    return null;
}

function stageText(stage, progress) {
    const pct = Number.isFinite(progress) ? ` ${Math.round(progress * 100)} %` : '';
    switch (stage) {
        case LOAD_STAGE.READING: return 'Leyendo tu canción…';
        case LOAD_STAGE.DOWNLOADING: return `Descargando nivel…${pct}`;
        case LOAD_STAGE.DECODING: return 'Preparando el audio…';
        case LOAD_STAGE.ANALYZING: return `Analizando la canción…${pct}`;
        case LOAD_STAGE.CHARTING: return 'Colocando obstáculos…';
        default: return 'Cargando…';
    }
}

function handlePauseRequested() {
    if (!lastAudioEngine || activeSession === null || run === null) return;
    // Pausar otra vez durante la cuenta atrás: se cancela y vuelve el panel.
    if (state === STATE.PAUSED) {
        if (cancelResume()) openPausePanel();
        return;
    }
    // Solo aplica durante PLAYING.
    if (state !== STATE.PLAYING) return;

    setState(STATE.PAUSED);

    // Detener el audio congela todo: dispatcha 'audio:pause', la GameSession
    // congela su tick y el reloj de la canción no avanza.
    lastAudioEngine.hold('pause');
    openPausePanel();
}

/** ¿Estaba el móvil de pie al pintar el panel de pausa? */
let pausedPortrait = false;

function openPausePanel() {
    pausedPortrait = isTouchPortrait();
    const durationSec = activeSession.lengthSec;
    const reachedSec = Math.min(durationSec, Math.max(0, lastAudioEngine.getSongTime()));
    showRunPanel(runPanelView({
        mode: 'pause',
        percentage: durationSec > 0 ? (reachedSec / durationSec) * 100 : 0,
        points: activeSession.score,
        reachedSec,
        durationSec,
        attempt: run.attempt,
        previousBest: run.best,
        title: run.loaded.title,
        sections: run.sections,
        practice: run.practice !== null,
        checkpointSec: checkpointAt(reachedSec)?.at ?? null,
        rotate: pausedPortrait,
        inChallenge: run.challenge !== null,
    }), {
        onAction: (action) => handleRunAction(action, reachedSec),
        volume: { value: getVolume(), onInput: (v) => setVolume(v, lastAudioEngine) },
    });
}

function handleGameState(ev) {
    const detail = ev.detail ?? {};
    const { kind } = detail;
    if (kind !== 'win' && kind !== 'collision' && kind !== 'stopped') return;

    // Guard de re-entry: solo si veníamos de PLAYING o PAUSED. Toda salida
    // voluntaria (reintentar, niveles, menú) cambia de estado ANTES de parar la
    // sesión, así que su `_end('stopped')` se ignora aquí.
    if (state !== STATE.PLAYING && state !== STATE.PAUSED) return;
    if (kind === 'stopped' || run === null) {
        void leaveTo('menu');
        return;
    }

    // La marca antes de esta partida (para "¡Nuevo récord!") y la nueva. Anónimo
    // o no, la del catálogo se recuerda en el navegador para su tarjeta.
    const points = detail.score ?? 0;
    const percentage = detail.percentage ?? 0;
    const previous = run.best;
    const reachedSec = detail.reachedSec ?? 0;
    const counts = detail.counts !== false;
    /** En un reto, cómo ha quedado frente a su rival. */
    let versus = null;
    if (counts) {
        if (run.catalogLevelId !== null) myBests.record(run.catalogLevelId, { points, percentage });
        run.best = mergeBest(previous, { points, percentage });
        // La carrera entera, para retar con ella o dejarla en el reto que se está jugando (T20).
        const ran = { points, percentage, reached_ms: Math.round(reachedSec * 1000), tape: detail.tape ?? null, ...run.look };
        if (run.chartHash !== null && ran.tape !== null && points > 0) myRuns.record(run.catalogLevelId, { hash: run.chartHash, ...ran });
        versus = run.challenge?.finish(ran) ?? null;
    }
    if (counts || run.practice !== null) countRun(percentage);
    if (run.ending !== null && kind === 'win' && counts) keepFind(TOGETHER_FIND);

    // Salir desde la pausa con el nivel ya superado: se cerró como victoria y
    // ahora se va adonde se pidió.
    if (pendingExit !== null) {
        const go = pendingExit;
        pendingExit = null;
        go();
        return;
    }

    if (kind === 'collision') {
        myFalls.add(myDinoLook().outfit);
        // Una nota, cuando la canción se calla. Si se reintenta solo, no: la siguiente ya empieza.
        if (!getAutoRetry() && lastAudioEngine?.sound('fall', { ...fallNote(myFalls.notes(), run.tone, reachedSec), delayS: FALL_DELAY_S })) myFalls.heard();
    }
    const checkpoint = checkpointAt(reachedSec);
    const reward = run.won.at(-1) ?? null;
    run.won = [];
    const { heard } = run;
    run.heard = null;
    const answered = ERAS.filter((e) => myFinds.has(callFind(e.id))).length;
    // El panel enseña una cosa cada vez.
    const told = heard !== null && (heard.first || reward === null);
    if (reward !== null && (told || (kind === 'collision' && getAutoRetry()))) showToast(`Ropa nueva para tu Dino: ${OUTFITS[reward].label}.`, 'info');
    if (kind === 'collision' && getAutoRetry()) {
        if (heard?.first) showToast(`${KIN[heard.era].name} te ha oído: ${answered} de ${ERAS.length}. Mira «Tu Dino».`, 'info');
        if (versus?.passed) showToast(`${versus.title} ${versus.text}`, 'info');
        // Practicando, el reintento es del tramo: vuelve al punto de control.
        void retry(run.practice !== null ? { ...run.practice, checkpoint } : null);
        return;
    }

    setState(STATE.RESULTS);
    showRunPanel(runPanelView({
        mode: 'results',
        kind,
        percentage,
        points,
        reachedSec,
        durationSec: detail.durationSec ?? 0,
        attempt: run.attempt,
        previousBest: previous,
        title: run.loaded.title,
        sections: run.sections,
        practice: run.practice !== null,
        bumps: run.practice?.safe === true ? (detail.bumps ?? 0) : null,
        counts,
        onBeat: detail.onBeat ?? null,
        habit: detail.habit ?? null,
        fossils: detail.fossils ?? null,
        // El último nivel no se manda en un enlace: hay que encontrarlo.
        dare: run.chartHash !== null && run.ending === null,
        inChallenge: run.challenge !== null,
        challenge: versus,
        nameless: isIdentityKnown() && getUser() === null && myChallenges.name === null,
        reward: told ? { call: { id: heard.era, got: answered, of: ERAS.length } } : reward === null ? null : { id: reward, label: OUTFITS[reward].label },
        ending: run.ending === null ? null : { ...run.ending, signedIn: getUser() !== null },
        lesson: detail.lesson && countLesson(detail.lesson.id) ? detail.lesson : null,
        checkpointSec: checkpoint?.at ?? null,
        // Invitado del portal: se le dice que su marca solo queda en este navegador.
        // Si entrase a mitad de carga (no debería: el portal recarga), ya no lo es.
        guest: isBridgeGuest() && getUser() === null,
        // En desarrollo, la precisión de la partida: con ella se calibra la dificultad.
        timing: isDevMode() ? (detail.timing ?? null) : null,
        // El rendimiento del intento (T05.4): en desarrollo, o con `?perf=1` (para
        // quien prueba en un móvil y dice qué le sale).
        perf: perfWanted(window.location.search, isDevMode()) ? (detail.perf ?? null) : null,
    }), {
        onAction: (action) => handleRunAction(action, reachedSec),
        autoRetry: { checked: getAutoRetry(), onChange: setAutoRetry },
        onName: (text) => run?.challenge?.rename(text) ?? null,
    });
}

/**
 * Suma la partida a la cuenta anónima de su nivel (T11.3): hasta dónde se llega y si
 * era de práctica, nada más. Sin credenciales a propósito, para que el servidor no
 * pueda saber de quién es. Se ve en «Moderar»; si falla, no pasa nada.
 */
function countRun(percentage) {
    if (run?.published !== true) return;
    fetch(`/api/levels/${run.catalogLevelId}/runs`, {
        method: 'POST',
        credentials: 'omit',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ percentage: Math.round(percentage), practice: run.practice !== null }),
    }).catch(() => {});
}

/**
 * Con el nivel ya superado, dejarlo desde la pausa lo cierra antes como victoria, y después se va
 * a donde se pidió. @param {() => void} go  @returns {boolean}  false: no había nada que cerrar.
 */
function finishFirst(go) {
    if (pendingExit !== null) return false;
    pendingExit = go;
    if (activeSession.finishCleared()) return true;
    pendingExit = null;
    return false;
}

/** Dejar una partida a medias desde la pausa también dice hasta dónde se llegó. */
function countAbandoned() {
    // La ya superada se ha contado al cerrarla (finishFirst).
    if (state !== STATE.PAUSED || activeSession === null || activeSession.cleared || lastAudioEngine === null) return;
    const reached = lastAudioEngine.getSongTime() / activeSession.lengthSec;
    countRun(Math.min(99, Math.max(0, Math.floor(reached * 100) || 0)));
}

/** Lo último que enseñó el panel de partida, para volver a él. */
let lastPanel = null;

function showRunPanel(...args) {
    lastPanel = args;
    openRunPanel(...args);
}

/**
 * Practicando, el punto de control desde el que se repite: el último al que se llegó, y
 * nunca uno anterior al de salida (se empieza un compás antes de él). Sin practicar, null.
 */
function checkpointAt(reachedSec) {
    if (run === null || run.practice === null) return null;
    return lastCheckpoint(run.loaded.chart, Math.max(reachedSec, run.practice.checkpoint.at)) ?? START_POINT;
}

/** Elegir qué se practica de un nivel ya cargado. */
function pickPractice(loaded, reachedS) {
    return openPracticePicker({
        title: loaded.title,
        spots: practiceSpots(loaded.chart, { reachedS }),
        safe: { checked: getPracticeSafe(), onChange: setPracticeSafe },
    });
}

/** «Practicar» en la pausa o en los resultados. Si se vuelve atrás, el mismo panel. */
async function practiceFromPanel(reachedSec) {
    if (run === null) return;
    const [before, session, panel] = [state, activeSession, lastPanel];
    const pick = await pickPractice(run.loaded, Math.max(reachedSec, run.practice?.checkpoint.at ?? 0));
    if (state !== before || activeSession !== session || run === null) return;   // ya está en otra cosa
    if (pick === null) openRunPanel(...panel);
    else void retry(pick);
}

/** «Retar» en los resultados (T20). Al cerrarlo, el mismo panel. */
async function dareFromPanel() {
    if (run === null || run.catalogLevelId === null) return;
    const [before, session, panel] = [state, activeSession, lastPanel];
    const level = { id: run.catalogLevelId, title: run.loaded.title, chart_hash: run.chartHash };
    let seen = null;
    try {
        const { openDareDialog } = await import('./dareDialog.js');
        await openDareDialog({ level, onSee: (challenge) => { seen = challenge; } });
    } catch (err) {
        console.warn('[AppController] no se pudo abrir «Retar»:', err);
        showToast('No hay conexión con el servidor. Prueba otra vez.');
    }
    if (state !== before || activeSession !== session || run === null) return;   // ya está en otra cosa
    if (seen !== null) void leaveTo('challenge', seen);
    else openRunPanel(...panel);
}

/**
 * @param {string} action      RUN_ACTION
 * @param {number} reachedSec  Hasta dónde se llegó: de ahí sale el punto de control.
 */
function handleRunAction(action, reachedSec) {
    switch (action) {
        case RUN_ACTION.RESUME:
            if (state !== STATE.PAUSED) return;
            if (resumeInGesture) {
                // El navegador no dejó reanudar el audio fuera de un gesto: se
                // reanuda aquí mismo, dentro del toque, sin cuenta atrás.
                resumeInGesture = false;
                setState(STATE.PLAYING);
                lastAudioEngine?.release('pause');
                watchResume();
                return;
            }
            resumeAfterCountdown();
            return;
        case RUN_ACTION.RETRY: void retry(); return;
        case RUN_ACTION.PRACTICE: void practiceFromPanel(reachedSec); return;
        case RUN_ACTION.REPEAT: void retry(run?.practice ? { ...run.practice, checkpoint: checkpointAt(reachedSec) } : null); return;
        case RUN_ACTION.DARE: void dareFromPanel(); return;
        case RUN_ACTION.CHALLENGE: void leaveTo('challenge'); return;
        case RUN_ACTION.LEVELS: void leaveTo('levels'); return;
        case RUN_ACTION.MENU: void leaveTo('menu'); return;
        default: return;
    }
}

/**
 * Reanudar con cuenta atrás: 3, 2, 1 y la canción sigue. Reanudar de golpe era
 * volver a un obstáculo ya encima con las manos todavía en el ratón (o el dedo
 * en el botón, en un móvil); la cuenta da tiempo a colocarse y a recordar el
 * pulso. Pausar durante la cuenta la cancela (`handlePauseRequested`).
 */
function resumeAfterCountdown() {
    cancelResume();
    let left = RESUME_COUNTDOWN.from;
    const step = () => {
        resumeTimer = 0;
        if (state !== STATE.PAUSED || activeSession === null) return;
        if (left === 0) {
            activeSession.hud?.setCountdown?.('');
            setState(STATE.PLAYING);
            lastAudioEngine?.release('pause');
            watchResume();
            return;
        }
        activeSession.hud?.setCountdown?.(String(left));
        left--;
        resumeTimer = window.setTimeout(step, RESUME_COUNTDOWN.stepMs);
    };
    step();
}

/**
 * Tras reanudar, comprueba que el audio ha vuelto de verdad. Algún navegador
 * móvil solo deja reanudarlo dentro de un gesto (y la cuenta atrás termina en un
 * temporizador): si medio segundo después sigue detenido, vuelve el panel y el
 * siguiente "Reanudar" lo hace dentro del toque. Sin esto la partida se
 * quedaría congelada sin nada que pulsar.
 */
function watchResume() {
    const engine = lastAudioEngine;
    window.setTimeout(() => {
        if (state !== STATE.PLAYING || engine !== lastAudioEngine || activeSession === null) return;
        if (document.hidden || engine?.ctx == null || engine.ctx.state === 'running') return;
        resumeInGesture = true;
        handlePauseRequested();
    }, RESUME_COUNTDOWN.watchMs);
}

/** @returns {boolean} true si había una cuenta atrás en marcha. */
function cancelResume() {
    if (resumeTimer === 0) return false;
    window.clearTimeout(resumeTimer);
    resumeTimer = 0;
    activeSession?.hud?.setCountdown?.('');
    return true;
}

/**
 * Otro intento del mismo nivel, sin cargar nada. Desde resultados, desde la
 * pausa (no guarda progreso, como salir) o al chocar con el reintento
 * automático activado.
 *
 * @param {{ checkpoint: import('../game/systems/checkpoints.js').Checkpoint, safe: boolean } | null} [practice]
 *        Qué se practica. Sin él, desde el principio y de verdad.
 */
async function retry(practice = null) {
    if (run === null || activeSession === null) return;
    if (state !== STATE.RESULTS && state !== STATE.PAUSED && state !== STATE.PLAYING) return;
    if (state === STATE.PAUSED && activeSession.cleared && finishFirst(() => void retry(practice))) return;

    countAbandoned();
    // GAME_OVER antes de parar: el `_end('stopped')` de la sesión se ignora.
    setState(STATE.GAME_OVER);
    closeRunPanel();
    await fadeOverlay({
        totalMs: 360,
        onMidpoint: () => {
            // Desde la pausa el audio está detenido: se suelta la pausa (sigue
            // detenido si además la pestaña está oculta).
            lastAudioEngine?.release('pause');
            if (activeSession) {
                try { activeSession.stop(); } catch { /* ya parado */ }
                activeSession = null;
            }
            if (run === null) return;
            run.practice = practice;
            startAttempt();
        },
    });
}

/** Empieza a preparar el escenario de un nivel y las eras por las que pasa su historia. */
function preloadScenes(level) {
    const home = resolveScene(playSceneId(level));
    for (const id of [home.id, ...(home.story?.visits ?? []).map((v) => v.to)]) void engineApi.loadScene(id);
}

/**
 * Quienes han llegado al final de un nivel (T21.4): sus Dinos salen al alba. Si tarda, se empieza
 * sin esperarlo y entra cuando llegue; sin conexión se juega igual y no se dice cuántos son.
 *
 * @returns {{ ending: { total: number | null }, ready: Promise<void> }}
 */
function loadArrivals(id) {
    const ending = { total: null };
    engineApi.setArrivals?.([]);
    const ready = apiRequest('GET', `/api/levels/${id}/arrivals`).then((res) => {
        if (!res.ok || !Array.isArray(res.data?.looks)) return;
        ending.total = Number(res.data.total) || 0;
        engineApi.setArrivals?.(res.data.looks.map(({ skin, outfit }) => ({ skin: normalizeSkinId(skin), outfit: Object.hasOwn(OUTFITS, outfit ?? '') ? outfit : null })));
    }).catch(() => { /* sin conexión: no se sabe */ });
    return { ending, ready };
}

/** Lo que solo tiene el final de La primera canción (T21.5). Si no llega, se corre hasta el amanecer y ya está. */
async function loadFinale() {
    try {
        const [{ createFinale }, music, farewell] = await Promise.all([import('../game/Finale.js'), ...FINALE_MUSIC.map((url) => loadMusic(url).catch(() => null))]);
        return { create: createFinale, music, farewell };
    } catch {
        return null;
    }
}

/** «Ir con ellos», desde «Tu Dino» o desde los resultados. */
async function openSecret() {
    const level = await secretLevel();
    if (level === null) {
        showToast('No hay conexión con el servidor. Prueba otra vez.');
        return;
    }
    if (state === STATE.MENU) {
        closeAllModals();
        openCatalog({ level });
    } else if (state === STATE.RESULTS) void leaveTo('levels', null, level);
}

/**
 * Deja la partida: al menú, al catálogo con el nivel jugado a la vista o al reto.
 * @param {'menu' | 'levels' | 'challenge'} destination
 * @param {import('./challengeModel.js').Challenge | null} [created]  Un reto recién creado, si se va a él.
 * @param {object | null} [level]  La ficha con la que se abre el catálogo.
 */
async function leaveTo(destination, created = null, level = null) {
    // Ola 5: si ya no quedaba ningún obstáculo ("¡Superado!") y solo faltaba
    // que la canción terminase, salir no pierde el nivel: se cierra como
    // victoria (handleGameState guarda la marca y vuelve aquí).
    if (state === STATE.PAUSED && activeSession?.cleared && finishFirst(() => void leaveTo(destination, created, level))) return;

    const challenge = destination === 'challenge' ? (created ?? run?.challenge?.data ?? null) : null;
    let catalogOpts = null;
    // La dirección pasa ya a la del destino: el fundido no es un sitio.
    let route = MENU;
    if (challenge !== null) {
        catalogOpts = { challenge: { code: challenge.code, data: challenge } };
        route = challengeRoute({ code: challenge.code, title: challenge.level.title });
    } else if (destination !== 'menu') {
        catalogOpts = level !== null ? { level } : { tab: run?.catalogTab, focusLevelId: run?.catalogLevelId };
        route = { name: 'levels', tab: catalogOpts.tab ?? 'public' };
    }

    countAbandoned();
    leavingTo = route;
    setState(STATE.GAME_OVER);
    // El panel, o elegir qué se practica si se ha ido atrás desde ahí.
    closeAllModals();
    await transitionToMenu(() => {
        // Bajo el negro del fundido: el catálogo aparece ya abierto al aclarar.
        if (catalogOpts !== null) openCatalog(catalogOpts);
    });
}

/** @param {() => void} [onMenu]  Se llama ya en MENU, antes de aclarar el fundido. */
async function transitionToMenu(onMenu) {
    await fadeOverlay({
        totalMs: 600,
        onMidpoint: () => {
            // Si venimos de la pausa el audio está detenido; sin soltarla el
            // ticker del engine seguiría congelado en el menú.
            lastAudioEngine?.release('pause');

            if (activeSession) {
                try { activeSession.stop(); } catch { /* ya parado */ }
                activeSession = null;
            }

            // Shader a modo idle y el mundo al paso del menú.
            engineApi.detachAudio();
            engineApi.setWorldSpeed?.(SCENERY.menuSpeed);
            lastAudioEngine = null;
            run = null;
            leavingTo = null;

            closeAllModals();
            menu.setVisible(true);
            engineApi.setCompany?.(myFinds.has(TOGETHER_FIND));

            // setState dentro del negro del fundido: el chip de auth arranca
            // su transición oculto y no hace "pop" al aparecer.
            setState(STATE.MENU);
            onMenu?.();
        },
    });
}

// --------------------------- Helpers ---------------------------

function setState(next) {
    const from = state;
    state = next;
    // `<body data-app-state>` permite al CSS mostrar/ocultar UI por modo. También
    // en <html>: los gestos del navegador (tirar para recargar) se permiten o no
    // según el estado, y eso se decide en el elemento raíz (base.css).
    document.body.dataset.appState = next;
    document.documentElement.dataset.appState = next;

    // Fuera del menú, el chip de sesión no solo se ve transparente: no recibe
    // clics ni foco (una capa invisible encima del juego no debe hacer nada).
    const authAnchor = document.getElementById('auth-anchor');
    if (authAnchor !== null) authAnchor.inert = next !== STATE.MENU;

    // El dino ambiente del scenery solo corre en el menú.
    engineApi?.setAmbientDinoVisible?.(next === STATE.MENU);
    if (next === STATE.MENU) challengeWatch?.look();
    // En el menú, la escena de siempre (T02) con el cielo de su menú (T01): la
    // partida ya no empuja su hora. Se llega aquí bajo el fundido a negro: no se
    // ve el salto.
    if (next === STATE.MENU) {
        engineApi?.setScene?.(DEFAULT_SCENE);
        engineApi?.setFxIdentity?.(null);
        engineApi?.setSkyHour?.(null);
        // Recién salido el sol del principio, no se hace de noche de golpe.
        menuLife?.enter({ sky: from !== STATE.OPENING });
        menuMusic?.refresh();
    } else {
        menuLife?.leave();
        menuMusic?.leave();
    }

    // Presupuesto de render del estado (Ola 1). Las claves de STATE y de
    // RENDER_PROFILES coinciden a propósito.
    engineApi?.setRenderProfile?.(next);

    // La dirección del navegador, al día con el estado nuevo (T06).
    router?.sync();
}

// El aviso de "preparando nivel" (el Dino que trota y la fase) vive en ui/loader.js.
function showHintWithText(text) {
    showLoader(text);
}

function hideHint() {
    hideLoader();
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => dispose());
}
