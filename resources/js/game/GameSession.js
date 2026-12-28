// GameSession — orquestador de un run del juego. Recibe el engine (Pixi),
// el AudioEngine, el audio decodificado y el chart, y conecta todas las piezas:
// monta Dino + spawner + HUD + emisor de bursts, suscribe Input (salto,
// salto variable, agacharse), registra el tick en el ticker global de Pixi,
// escucha pause/resume del audio y alimenta el pulso de beat del shader.
//
// Una sola sesión activa a la vez. `start()` arranca; `stop({reason})`
// limpia. Reiniciar = stop() + new GameSession(...).
//
// Ola 3 — la sesión es la ÚNICA dueña del tiempo de la partida: arranca ella
// misma la reproducción al final de `start()`, cuando todo está montado, y lee
// el instante de canción OÍDO (`getSongTime`, con la latencia de salida
// descontada) cada frame. Los obstáculos se colocan a partir de ese instante,
// no se integran, así que no hay deriva posible entre lo que suena y lo que se ve.
//
// Secuencia de muerte (rediseño Jul 2026): impacto → hit-stop (mundo
// congelado HITSTOP_S, audio cortado en seco, estallido de partículas,
// flash blanco) → screen shake con decay → _end('collision'). Total ~0.45s
// de "golpe" antes del game over — el juice que el placeholder no tenía.
//
// Ola 5 — la partida vive la ESTRUCTURA de la canción, no solo su volumen:
//   - La velocidad del mundo cambia por tramos (world.speedChanges).
//   - Todo late con los beats reales: fondo, línea del suelo y obstáculos; el
//     primer tiempo de cada compás, más.
//   - Cada tramo tiene su intensidad (fondo, ecualizador, partículas) y el
//     clímax se enciende también en el HUD.
//   - En un drop: destello, golpe de cámara y ola de partículas justo en el
//     primer tiempo, que es donde el charter pone la acción.
//   - El cielo cuenta la canción (T01): de la tarde al atardecer, la
//     noche con el clímax y el amanecer con el final (scenes/skyClock.js).
//   - Pulsar exactamente en el golpe suelta un destello a los pies del Dino.
//   - Pasado el último obstáculo, "¡Superado!" mientras la canción termina.
//
// Afinado de velocidad (Sep 2026) — el mundo sube de marcha hacia el clímax y
// se ve venir: la barra de progreso lleva el mapa de la canción con cada
// acelerón marcado; en los compases previos a uno, el suelo late a doble
// tiempo y su chevrón parpadea; al llegar, ráfaga de líneas de velocidad y
// marcha nueva, y las líneas siguen más cuanto más rápido va el nivel.
//
// Ola 6 — modos de movimiento: los portales del chart cambian las reglas del
// Dino en su paso de física (antigravedad, vuelo). El vuelo trae su túnel
// (systems/flightCourse.js): la misma geometría se dibuja (FlightTunnel), se
// choca aquí y la valida el charter.
//
// Ola 6c — activadores (anillos de salto): se colocan con los obstáculos y, en el
// paso de física, el que toca el hitbox se aplica con las reglas del modo
// (physics.applyTrigger), igual que en el simulador del charter.
//
// T13 — la embestida: un mamut lleva al Dino (entities/Mount.js) y lo que rompe se
// pregunta en el paso de física, antes de mirar choques (spawner.strikeAt).
//
// T03.1 — efectos: la sesión ya no decide qué efecto se ve. Cada fotograma le dice
// al engine lo que sabe de la música (`engine.setMusic`: pulso, estructura,
// velocidad, silencio de la historia) y el director de efectos (fx/director.js)
// decide. Para lo que pinta ella (el destello, el golpe de cámara y la ola de un
// drop, el rebote de los obstáculos) lee el nivel de cada efecto.
//
// T15 — la partida contesta: a cada golpe a ritmo responde la propia canción
// (audio/songAnswer.js, T22.1) y crece la racha (systems/streak.js), que suma cosas a lo de
// siempre. Dónde pulsar se ve en el suelo (entities/BeatMarks.js) y cómo ha caído se lee
// sobre el Dino (entities/Verdict.js), T22.2. Al chocar, la canción se ahoga y el mundo se queda en
// ceniza (entities/WorldVeil.js); al empezar, el color vuelve con la música.
//
// T11.1 — modo práctica: la sesión puede empezar a mitad de canción (`startAt`, un
// punto de control de systems/checkpoints.js). Todo lo que se lee del reloj de la
// canción sigue igual; lo que lleva la cuenta de lo que ya pasó (modos, momentos,
// acelerones) empieza en ese instante. Una partida de práctica, o en la que "Sin
// colisiones" ha perdonado un choque, no cuenta: no se guarda en ningún sitio.

import { Dino } from './entities/Dino.js';
import { Obstacle } from './entities/Obstacle.js';
import { createSpawner } from './systems/spawner.js';
import { BASE_LOOK, lookOf } from './assets/look.js';
import { eraOf } from './scenes/eras.js';
import { prewarm } from './systems/prewarm.js';
import { createBeatClock } from './systems/beatClock.js';
import { createSongDirector } from './systems/songDirector.js';
import { createSpeedCues } from './systems/speedCues.js';
import { SCORE_VERSION, createScore, scoreTargets, triggerTimes } from './systems/scoring.js';
import { VERDICTS, beatMarksOf, markToExplain } from './systems/beatMarks.js';
import { createStreak } from './systems/streak.js';
import { createWake } from './entities/Wake.js';
import { GHOST, createGhost } from './entities/Ghost.js';
import { createFarCallView } from './entities/FarCall.js';
import { createRiftWave } from './entities/RiftWave.js';
import { createFarCall, planCalls } from './systems/farCall.js';
import { createSilentRun, isSilent } from './audio/silence.js';
import { createBeatMarks } from './entities/BeatMarks.js';
import { createVerdict } from './entities/Verdict.js';
import { createTimingLog } from './systems/timingLog.js';
import { planSky } from './scenes/skyClock.js';
import { planRifts, riftAt, riftSong } from './scenes/rifts.js';
import { createStoryLights } from './entities/StoryLights.js';
import { createStoryCalls, planStoryCalls } from './systems/storyCalls.js';
import { resolveScene, sceneCycle } from './scenes/registry.js';
import { levelEndSec } from './scenes/stories/index.js';
import { speedProfileOf } from './systems/speedProfile.js';
import { obstacleEvents } from './levels/chartFormat.js';
import { createBurstEmitter } from './entities/ParticleLayer.js';
import { createModeGates } from './entities/ModeGates.js';
import { createFlightTunnel } from './entities/FlightTunnel.js';
import { createMount } from './entities/Mount.js';
import { UnseenObstacle, createDuel } from './entities/Duel.js';
import { DUEL, RING_X, duelsOf, turnAt } from './systems/duelPath.js';
import { createFossils } from './entities/Fossils.js';
import { fossilsOf } from './systems/fossils.js';
import { createFlightCourse } from './systems/flightCourse.js';
import { createHud } from '../ui/hud.js';
import { Input } from './systems/input.js';
import { bodyFigure, bodyHitbox, ceilingYOf, computeGroundY, enterMode, integrateBody } from './systems/physics.js';
import { createRunStep } from './systems/runStep.js';
import { createTapeRecorder, encodeTape } from './systems/tape.js';
import { createModeTimeline } from './systems/modeTimeline.js';
import { DEFAULT_MODE, MOVEMENT_MODES, movementMode } from './systems/modes/index.js';
import { DINO_CENTER_X } from './systems/geometry.js';
import { createFixedStepper } from './systems/fixedStep.js';
import { VIEW_CHANGE_EVENT } from './systems/worldView.js';
import { createInputTimeline, songTimeOfEvent } from './systems/inputTimeline.js';
import { addBeatHits, countMechanicSeen, countModeSeen, getBeatHits } from '../ui/settings.js';
import { createCoach } from './systems/coach.js';
import {
    DT_CAP_S, DINO_SIZE, MODE_COLORS,
    SHAKE, HITSTOP_S, DEATH_FLASH, SCENERY, RUN_DUST,
    PHYSICS_STEP_S, MAX_PHYSICS_CATCHUP_S, DROP_FX, ON_BEAT, GEAR_FX, MODE_FX, FLY_JET, JUMP_RING_FX, DOUBLE_JUMP_FX,
    CHARGE_MODE, ECHO_MODE, MOUNT, OBSTACLE_KIND, SMASH_FX, WALL, PIXEL_SCALE,
} from './config.js';
import { request as apiRequest } from '../api/client.js';
import { rgbToNumber } from './scenes/color.js';
import { Graphics } from 'pixi.js';

/** Niveles de los efectos si el engine no tiene director (pruebas con un engine de mentira). */
const FX_ON = new Proxy({}, { get: () => 1 });

/** En un duelo (T16), a quién le toca: lo dice el HUD. */
const DUEL_TURNS = Object.freeze({ call: 'Escucha', answer: 'Devuélvelas' });

/** Cómo se coge un fósil, por dónde está (systems/fossils.js). */
const FOSSIL_HINTS = Object.freeze({
    high: Object.freeze({ label: 'Fósil', hint: 'Salta y mantén pulsado: llegas más alto', color: 0xffd9a0 }),
    wall: Object.freeze({ label: 'Fósil', hint: 'Rompe su muro justo en el golpe y saldrá entero', color: 0xffd9a0 }),
});

/** Qué son las luces del suelo, las primeras veces; `afterS`: cuando ya se ha cogido el paso. */
const MARK_HINT = Object.freeze({ afterS: 7, label: 'A ritmo', hint: 'Pulsa justo al pisar la luz del suelo: más puntos' });

const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Lo que se adelanta el cambio de era al golpe (T17): dos fotogramas de trabajo y el primero de la abertura. */
const RIFT_LEAD_S = 0.05;
/** Lo que se queda el nombre de la otra era: en plena carrera no se lee de un vistazo. */
const RIFT_BANNER_S = 2.6;

/** Más despacio que esto no se levanta polvo. */
const DUST_MIN_PXS = 60;

/** Seguir dentro de lo mismo (una hilera larga) es un solo choque. */
const BUMP_GAP_S = 0.25;

export class GameSession {
    /**
     * @param {object} cfg
     * @param {ReturnType<import('./engine.js').startEngine> extends Promise<infer T> ? T : never} cfg.engine
     * @param {import('./audio/AudioEngine.js').AudioEngine} cfg.audioEngine
     * @param {AudioBuffer} cfg.audioBuffer   Canción decodificada. La sesión la reproduce.
     * @param {import('./levels/chartFormat.js').Chart} cfg.chart  Ya normalizado.
     * @param {string} [cfg.title]            Nombre a mostrar en el HUD.
     * @param {number | null} [cfg.levelId]   Id del row `levels` en el servidor.
     *        Si != null y la run termina con 'win'|'collision', dispara
     *        POST /api/progress fire-and-forget. Anónimo: null → no llama.
     * @param {number} [cfg.startAt]          Modo práctica: instante de canción en el que se
     *        empieza. `chart` llega ya sin los obstáculos anteriores (checkpoints.chartFrom).
     * @param {boolean} [cfg.practice]        Partida de práctica: no se guarda.
     * @param {boolean} [cfg.safe]            Practicar sin choques: se dicen y se sigue.
     * @param {string | null} [cfg.outfitId]  La prenda que lleva el Dino (assets/outfits.js).
     * @param {number | null} [cfg.fossils]   Los fósiles de este nivel que ya se tenían (máscara,
     *        systems/fossils.js); null: aquí no se cuentan, así que no hay.
     * @param {(id: number) => void} [cfg.onFossil]  Uno nuevo, en el momento de cogerlo.
     * @param {(era: string) => void} [cfg.onCall]  Has contestado a la llamada de una era (T18).
     * @param {{ rival: import('./entities/Ghost.js').Rival | null, fallen: Array<{ name: string, t: number }> } | null} [cfg.challenge]
     *        Un reto (T20): contra quién se corre, y dónde cayeron los demás.
     * @param {{ create: typeof import('./Finale.js').createFinale, music: AudioBuffer | null, farewell: AudioBuffer | null, falls: { count: number, outfits: string[] } } | null} [cfg.finale]
     *        El último tramo de una historia que lo tiene (T21.5).
     * @param {() => void} [cfg.onGameOver]   Callback cuando el run termina (lose/win).
     */
    constructor(cfg) {
        this.engine = cfg.engine;
        this.audioEngine = cfg.audioEngine;
        this.audioBuffer = cfg.audioBuffer;
        this.chart = cfg.chart;
        this.title = cfg.title ?? '';
        this.levelId = cfg.levelId ?? null;
        this.skinId = cfg.skinId ?? 'classic';
        this.outfitId = cfg.outfitId ?? null;
        /** Fósiles (T14): los de antes, los de esta partida y a quién se le dice. */
        this._fossilsHad = cfg.fossils ?? null;
        this._fossilsFound = 0;
        this._onFossilFound = cfg.onFossil ?? (() => {});
        this._onCallAnswered = cfg.onCall ?? (() => {});
        this._fossils = null;
        /** Un reto (T20): el fantasma del rival, los que cayeron y por cuál se va. */
        this._challenge = this.practice ? null : (cfg.challenge ?? null);
        this._ghost = null;
        this._fallen = [...(this._challenge?.fallen ?? [])].sort((a, b) => a.t - b.t);
        this._passed = 0;
        this._sway = null;
        /** La estela del Dino (T15.3). */
        this._wake = null;
        /** Las luces del suelo y lo que se dice de cada pulsación (T22.2). */
        this._marks = null;
        this._verdict = null;
        /** …y cuándo se dice (T22.7): aprendiendo y en práctica. */
        this._coach = createCoach({ practice: cfg.practice === true, learned: getBeatHits });
        /** El último tramo de La primera canción (T21.5), y si su marca ya está guardada. */
        this._finaleParts = cfg.finale ?? null;
        this._finale = null;
        this._saved = false;
        /** Con qué chocó (el kind del obstáculo; null, el túnel del vuelo): lo explica el panel. */
        this._hitKind = null;
        this.onGameOver = cfg.onGameOver ?? (() => {});
        this.startAt = Math.max(0, cfg.startAt ?? 0);
        this.practice = cfg.practice === true;
        /** "Sin colisiones" ha perdonado algún choque: esta partida no cuenta. */
        this._assisted = false;
        /** Practicar «sin choques» (T22.4): se cuentan y se ven, y se sigue corriendo. */
        this._safe = cfg.safe === true;
        this._bumps = 0;
        this._bumpT = -Infinity;
        /** Número de intento de este nivel (reintentos sin salir): el HUD lo anuncia desde el 2. */
        this.attempt = cfg.attempt ?? 1;
        /** Enseñar los controles al empezar (primeras partidas del jugador). */
        this.showControls = cfg.showControls === true;

        this.dino = null;
        this.spawner = null;
        this.hud = null;
        this._bursts = null;
        this._flash = null;
        this._jumpHandler = null;
        this._jumpEndHandler = null;
        this._duckStartHandler = null;
        this._duckEndHandler = null;
        this._pauseHandler = null;
        this._resumeHandler = null;
        this._ticker = null;
        this._tickFn = null;
        this._isPaused = false;
        this._isRunning = false;
        /** Terminó (victoria o choque) pero sigue en pantalla bajo el panel de resultados. */
        this._ended = false;
        /** Suelo del frame anterior, en unidades de mundo (null antes de empezar). */
        this._groundY = null;
        /** Lo que se ha movido el suelo desde que la partida se quedó quieta (`_refit`). */
        this._groundShift = 0;
        this._viewHandler = null;
        this._hintsShown = false;
        this._attemptBanner = false;
        /** La cuenta de puntos (systems/scoring.js); se crea al arrancar, con el chart. */
        this._scoring = null;
        this._dying = false;
        this._dieT = 0;
        this._dustT = 0;
        this._finalSongTime = 0;
        // Perfil de velocidad del nivel (Ola 5): constante en charts de formato 1.
        this._speed = speedProfileOf(this.chart);
        this._speedPxS = this._speed.speedAt(this.startAt);
        // La partida dura lo que dura el audio REAL decodificado: es lo que
        // suena. El chart trae su propia duración, pero un decodificador
        // distinto puede diferir en unos ms de relleno del MP3.
        this._durationSec = this.audioBuffer.duration;
        // Lo que dura el NIVEL: hasta un momento después del último obstáculo
        // (systems/runEnd.js). Lo que la canción dure de más suena bajo el panel de
        // resultados; la barra, el porcentaje y la victoria se miden con esto.
        this._homeScene = this.engine.getScene?.() ?? resolveScene();
        this._playEndSec = levelEndSec(this.chart, this._durationSec, this._homeScene);
        // Pulso: los beats reales si el chart los trae (formato 2); si no, los
        // obstáculos, que ya caen sobre golpes (Ola 3).
        const beats = this.chart.music.beats ?? [];
        this._beatClock = beats.length >= 8
            ? createBeatClock(beats, this.chart.music.beatPeriodS, this.chart.music.downbeats ?? [])
            : createBeatClock(obstacleEvents(this.chart).map((e) => e.t), this.chart.music.beatPeriodS);
        this._director = createSongDirector(this.chart);
        // Hora del cielo de cada instante (T01): el plan se ancla a la
        // estructura del chart, con el ciclo de la escena vigente. Una historia
        // de autor (T02.6) lee también sus efectos de estructura (los drops).
        // El cielo cuenta el NIVEL: su final (el sol asomando) es el del nivel, no el
        // del archivo de audio.
        this._sky = planSky(
            {
                sections: this.chart.events.filter((e) => e.type === 'section' && e.t < this._playEndSec),
                fx: this.chart.events.filter((e) => e.type === 'fx' && e.t < this._playEndSec),
                modes: this.chart.events.filter((e) => e.type === 'mode'),
                durationSec: this._playEndSec,
            },
            sceneCycle(this._homeScene),
        );
        /** Las grietas (T17): cuándo se rasga el cielo y se pasa a otra era. Vacío, si no hay. */
        this._rifts = planRifts(riftSong(this.chart, this._playEndSec), this._homeScene, this._sky);
        /** La visita en la que se está (null: en casa). */
        this._riftAway = null;
        this._riftBannerT = 0;
        this._callView = null;
        this._riftWave = null;
        /** Solo en una canción que no suena (audio/silence.js). */
        this._silent = null;
        /** Rótulos de la historia de autor (T02.6): instante de canción, texto y duración. */
        this._captions = this._sky.story?.captions ?? [];
        this._captionAt = -1;
        /**
         * Sus instantes clave (el destello verde) y sus rótulos: ahí las líneas
         * de velocidad se apartan.
         */
        this._storyHolds = [
            ...(this._sky.story?.holds ?? []),
            ...this._captions.map((c) => ({ t0: c.t, t1: c.t + c.holdS })),
        ];
        /** Tras superar el nivel, el cielo sigue al paso que llevaba y se para. */
        this._skyEpilogue = null;
        /** Hora del cielo que se está viendo (de ella arranca el epílogo). */
        this._skyHourNow = this._sky.hourAt(this.startAt);
        this._skySongT = this.startAt;
        /** Para lo que pasa detrás: cuánto falta para una hora del cielo. */
        this._skyUntil = (hour) => this._sky.secondsUntil(hour, this._skySongT);
        // Marchas y acelerones (afinado de velocidad).
        this._speedCues = createSpeedCues(this.chart, this._speed);
        this._gearMomentAt = Infinity;
        /** Instantes de drops y lifts: una marcha que cae en uno no suma otro momento. */
        this._momentTimes = this.chart.events.filter((e) => e.type === 'fx').map((e) => e.t);
        // Modos de movimiento (Ola 6a): portales del chart, su línea de tiempo y
        // lo que el HUD anuncia antes de cada uno.
        this._modes = createModeTimeline(this.chart.events);
        this._modeIdx = 0;
        if (this.startAt > 0) {
            // Los portales de antes ya se cruzaron. Un punto de control está corriendo, que
            // es como nace el Dino, o a lomos del mamut (`start` lo monta).
            while (this._modeIdx < this._modes.changes.length && this._modes.changes[this._modeIdx].t <= this.startAt) this._modeIdx++;
            this._director.seek(this.startAt);
            this._speedCues.seek(this.startAt);
        }
        this._gates = null;
        /** Cómo se juega cada modo, solo para los que alguien aún está aprendiendo. */
        this._modeHints = {};
        this._modeCue = '';
        /**
         * Activadores que alguien aún está aprendiendo (Ola 6c): el primero de cada
         * kind, con su texto. Se anuncian como el portal de un modo.
         * @type {Array<{ t: number, label: string, hint: string, color: number }>}
         */
        this._mechanicCues = [];
        // Vuelo (Ola 6b): el túnel que dibujan las notas mantenidas.
        this._course = createFlightCourse(this.chart.events);
        this._tunnel = null;
        /** El mamut de la embestida (T13), si el nivel la tiene. */
        this._mount = null;
        /** El gigante de los duelos de ecos (T16) y sus tramos. */
        this._duel = null;
        this._duels = [];
        /** Golpe de cámara del último muro roto: cuánto y desde hace cuánto. */
        this._smashKick = 0;
        this._smashT = Infinity;
        this._kicked = false;
        this._jetT = 0;
        this._jetColor = 0;
        this._wasThrusting = false;
        this._nozzle = { x: 0, y: 0 };
        this._climaxGlow = 0;
        this._dropT = Infinity;       // segundos desde el último drop/lift (∞ = ninguno)
        this._momentStrength = 1;     // 1 drop, < 1 lift
        this._momentColor = DROP_FX.overlayColor;
        this._dropOverlay = undefined; // destello del drop, se crea en el primero
        this._cleared = false;        // ya no quedan obstáculos por cruzar
        /** Las acciones del nivel: con ellas se cuentan los puntos y se reconocen las pulsaciones en el golpe. */
        this._targets = scoreTargets(this.chart, this._speed);
        /** La llamada de lejos (T18): cuándo, y si se le contesta. */
        this._calls = createFarCall(planCalls({ ...riftSong(this.chart, this._playEndSec), beats: this.chart.music.beats }, this._homeScene, { sky: this._sky, rifts: this._rifts, targets: this._targets.map((x) => x.t) }));
        /** Quienes llaman en una historia de autor (T21.4), y las luces que se lleva de ellos. */
        const { callers = [] } = this._sky.story ?? {};
        this._storyCalls = callers.length === 0 ? null : createStoryCalls(planStoryCalls(callers, this.chart.music.beats, this.chart.music.beatPeriodS), this.startAt);
        this._lights = null;
        this._scoring = createScore(this._targets, { triggers: triggerTimes(this.chart) });
        /** Golpes clavados seguidos (T15.3): el mundo despierta con ellos. */
        this._streak = createStreak(this._targets.length);
        /** Precisión de las pulsaciones de esta partida (para calibrar la dificultad). */
        this._timing = createTimingLog(this._targets);
        /** La canción sigue sonando bajo el panel tras superar el nivel antes de su final. */
        this._tailAudio = false;
        // Física a paso fijo sincronizada con el reloj de la canción.
        this._physics = createFixedStepper({ stepS: PHYSICS_STEP_S, maxCatchUpS: MAX_PHYSICS_CATCHUP_S });
        this._hitbox = { x: 0, y: 0, w: 0, h: 0 };
        /** Lo que le pasa al Dino en un paso (systems/runStep.js), y la cinta con la que se repite (T20). */
        this._runStep = null;
        this._tape = this.practice ? null : createTapeRecorder();
        /** Pulsaciones pendientes, fechadas en tiempo de canción. */
        this._inputs = createInputTimeline();
    }

    start() {
        if (this._isRunning) return;
        this._isRunning = true;

        const layers = this.engine.getLayers();
        const ticker = this.engine.getTicker();
        if (!layers || !ticker) {
            throw new Error('GameSession.start: engine sin layers/ticker — ¿startEngine se completó?');
        }
        this._ticker = ticker;
        this._layers = layers;

        const groundY = this._view().groundY;
        this._groundY = groundY;

        // Dino, con el color y la ropa que lleva («Tu Dino»).
        // El aspecto de la época (T12): otro dibujo para lo mismo.
        const look = this.engine.getLook?.() ?? BASE_LOOK;
        // La otra era, si esta canción tiene grietas y el equipo puede (engine.prepareRift).
        if (this._rifts.length > 0 && this.engine.prepareRift?.(this._rifts) !== true) this._rifts = [];
        const farLooks = new Map(this._rifts.map((r) => [r.to, lookOf(resolveScene(r.to))]));
        /** En qué era se está en `t`: su escena, o '' en casa. */
        const eraAt = (t) => { const { rift, away } = riftAt(this._rifts, t); return away ? rift.to : ''; };
        // Un obstáculo es de la era en la que se le va a encontrar: por eso los de la otra
        // asoman un poco antes de que el cielo se abra.
        const lookAt = (t) => farLooks.get(eraAt(t)) ?? look;
        this._lookAt = lookAt;
        this.dino = new Dino({ skinId: this.skinId, outfitId: this.outfitId, reducedMotion: this.engine.reducedMotion, look });
        this.dino.y = groundY - DINO_SIZE.h;
        layers.gameLayer.addChild(this.dino);
        const startMode = this.startAt > 0 ? this._modes.modeAt(this.startAt) : DEFAULT_MODE;
        if (startMode !== DEFAULT_MODE) {
            // Se empieza en mitad de un tramo montado: ya arriba, sin el brinco.
            enterMode(this.dino, startMode);
            for (let s = 0; s < MOVEMENT_MODES[startMode].settleS; s += PHYSICS_STEP_S) integrateBody(this.dino, PHYSICS_STEP_S, groundY);
        }

        // Spawner: coloca los obstáculos del chart a partir del tiempo de canción.
        this.spawner = createSpawner({
            events: this.chart.events,
            speed: this._speed,
            layer: layers.gameLayer,
            // Las rocas de un duelo las pinta el duelo: van por tiempo y no con el suelo.
            createObstacle: (kind, wear) => (OBSTACLE_KIND[kind].timed === true
                ? new UnseenObstacle()
                : new Obstacle(kind, farLooks.get(wear) ?? look, { still: this.engine.reducedMotion === true })),
            wearOf: eraAt,
        });

        this._runStep = createRunStep({
            body: this.dino,
            world: this.spawner,
            changes: this._modes.changes,
            from: this._modeIdx,
            drain: (t, press) => this._inputs.drainUntil(t, (action) => {
                this._tape?.input(action);
                press(action);
            }),
            on: {
                mode: (change) => this._onModeChange(change, this._groundY),
                gesture: (name) => this._onGesture(name),
                land: () => this._onLand(),
            },
        });

        // El mamut (T13), justo detrás del Dino.
        const rides = this._modes.segmentsOf('charge');
        if (rides.length > 0) {
            this._mount = createMount({ rides, reducedMotion: this.engine.reducedMotion === true });
            layers.gameLayer.addChildAt(this._mount.container, layers.gameLayer.getChildIndex(this.dino));
        }

        // El gigante del duelo (T16), detrás del Dino; lo que vuela, por delante de todo.
        this._duels = duelsOf(this.chart, this._modes.segmentsOf('echo'));
        if (this._duels.length > 0) {
            this._duel = createDuel({
                duels: this._duels,
                difficulty: this.chart.difficulty?.level ?? 3,
                reducedMotion: this.engine.reducedMotion === true,
                touch: isTouch(),
                on: {
                    call: (hit) => this._sound('blow', { songT: hit.call }),
                    blow: (x, y) => this._onBlow(x, y),
                    land: (x) => this._onGiantLands(x),
                    slip: (hit) => this._onSlip(hit),
                    home: (x, y, healed) => this._onShardHome(x, y, healed),
                    sing: (duel, x, y) => this._onGiantSings(duel, x, y),
                },
            });
            layers.gameLayer.addChildAt(this._duel.back, layers.gameLayer.getChildIndex(this.dino));
            layers.gameLayer.addChild(this._duel.front);
        }

        // Los fósiles (T14): ni en práctica ni en una canción que el catálogo no conoce.
        const fossils = this._fossilsHad === null || this.practice ? [] : fossilsOf(this.chart, this._playEndSec);
        if (fossils.length > 0) {
            this._fossils = createFossils({ fossils, had: this._fossilsHad, speed: this._speed, layer: layers.gameLayer, reducedMotion: this.engine.reducedMotion === true });
        }

        // Portales y techo de los modos, POR DETRÁS del Dino y los obstáculos:
        // el Dino atraviesa el portal, no pasa por delante.
        this._gates = createModeGates({ changes: this._modes.changes, speed: this._speed });
        layers.gameLayer.addChildAt(this._gates.container, 0);
        // Muros del vuelo, detrás de los portales (el aro se ve delante del túnel).
        this._tunnel = createFlightTunnel({ course: this._course, speed: this._speed });
        layers.gameLayer.addChildAt(this._tunnel.container, 0);

        // Las luces del suelo (T22.2), detrás de todo lo que se juega.
        const marks = beatMarksOf(this.chart);
        this._marks = createBeatMarks({ marks, speed: this._speed });
        layers.gameLayer.addChildAt(this._marks.container, 2);
        this._callView = createFarCallView({ still: this.engine.reducedMotion === true });
        layers.gameLayer.addChildAt(this._callView.container, 0);
        this.engine.setMet?.(this._storyCalls?.met ?? []);
        if (this._storyCalls !== null) {
            this._lights = createStoryLights({ still: this.engine.reducedMotion === true });
            layers.gameLayer.addChildAt(this._lights.container, layers.gameLayer.getChildIndex(this.dino));
        }
        // La ola de las grietas (T17.6), solo si las hay.
        if (this._rifts.length > 0) {
            this._riftWave = createRiftWave();
            layers.gameLayer.addChildAt(this._riftWave.container, 0);
        }

        // Bursts (polvo de aterrizaje, estallido de muerte) sobre el gameLayer.
        this._bursts = createBurstEmitter(layers.burstLayer ?? layers.gameLayer);
        if (this.engine.reducedMotion !== true) this._wake = createWake(this.dino, layers.gameLayer);
        if (this._challenge?.rival) {
            // Lo que trae un rival viene de fuera: si algo suyo falla, se juega sin él.
            try {
                this._ghost = createGhost({
                    rival: this._challenge.rival,
                    chart: this.chart,
                    speed: this._speed,
                    changes: this._modes.changes,
                    targets: this._targets,
                    look,
                    groundY,
                    reducedMotion: this.engine.reducedMotion === true,
                    onFall: (x, y) => this._onRivalFell(x, y),
                });
                // Entre el Dino y su estela: detrás de ella no se le vería.
                layers.gameLayer.addChildAt(this._ghost.container, layers.gameLayer.getChildIndex(this.dino));
                if (this._wake !== null) this._wake.container.alpha = GHOST.wakeAlpha;
            } catch (err) {
                console.error('[GameSession] el rival no puede correr:', err);
                this._ghost = null;
            }
        }
        this._verdict = createVerdict();
        (layers.burstLayer ?? layers.gameLayer).addChild(this._verdict.container);

        // HUD DOM (#hud-root). El hudLayer del canvas queda para el flash.
        this.hud = createHud();
        this.hud.setPractice?.(this.practice);
        this.hud.setFossils?.(fossils.map((f) => ({ id: f.id, state: this._fossilsHad & (1 << f.id) ? 'had' : 'missing' })));
        this.hud.setRival?.(this._ghost?.scored ? this._challenge.rival.name : null);
        this.hud.update(0, this.startAt, this._playEndSec);
        if (this.title) this.hud.setSong(this.title);
        this._startFinale();
        for (const who of this._storyCalls?.met ?? []) if (this._finale?.hasFreed(who) !== true) this._lights.gain(who, null);
        // Reintento: "Intento N" al arrancar (se retira solo en `_tick`).
        // La primera vez se lee dónde estás: la era de este escenario (T12).
        const era = eraOf(this.engine.getScene?.())?.label ?? '';
        const banner = this.practice ? (this._safe ? 'Sin choques' : 'Práctica') : this.attempt > 1 ? `Intento ${this.attempt}` : era;
        this._attemptBanner = banner !== '';
        if (this._attemptBanner) this.hud.setBanner?.(banner);
        if (this.showControls) {
            this.hud.setControls?.(true);
            this._hintsShown = true;
        }
        // Las primeras veces que alguien se encuentra un modo, su aviso explica
        // cómo se juega (en táctil, tocar; con teclado, la tecla). Cada modo lleva
        // su cuenta y su texto (systems/modes/).
        const touch = isTouch();
        for (const m of new Set(this._modes.changes.map((c) => c.mode))) {
            if (m === 'run' || countModeSeen(m) > MODE_FX.hintRuns) continue;
            const hint = MOVEMENT_MODES[m].hint;
            this._modeHints[m] = touch ? hint.touch : hint.keys;
        }
        // Lo mismo con cada mecánica del registro que trae su explicación (`hint`): el
        // orbe, el paso de medusa, la pinza. Varios kinds pueden ser la misma (`hint.id`).
        const firstOf = new Map();
        // (En práctica, lo que quedó antes del punto de control ya no está en el chart.)
        for (const e of obstacleEvents(this.chart)) {
            const hint = lookAt(e.t).hint(e.kind);
            if (hint === undefined) continue;
            const id = hint.id ?? e.kind;
            if (!firstOf.has(id)) firstOf.set(id, { t: e.t, hint });
        }
        for (const [id, { t, hint }] of firstOf) {
            if (countMechanicSeen(id) > MODE_FX.hintRuns) continue;
            this._mechanicCues.push({ t, label: hint.label, hint: touch ? hint.touch : hint.keys, color: hint.color });
        }
        // Y con los fósiles: cómo se coge el primero que falta de cada clase.
        for (const how of ['high', 'wall']) {
            const f = fossils.find((x) => x.how === how && !(this._fossilsHad & (1 << x.id)));
            if (f === undefined || countMechanicSeen(`fossil:${how}`) > MODE_FX.hintRuns) continue;
            this._mechanicCues.push({ t: f.t, ...FOSSIL_HINTS[how] });
        }
        // Y con las luces del suelo, en un momento sin otro aviso.
        const mark = markToExplain(marks, { fromS: this.startAt + MARK_HINT.afterS, busy: [...this._mechanicCues.map((c) => c.t), ...this._modes.changes.map((c) => c.t)] });
        if (mark !== null && countMechanicSeen('mark') <= MODE_FX.hintRuns) {
            const { label, hint } = MARK_HINT;
            this._mechanicCues.push({ t: mark.t, label, hint, color: ON_BEAT.color });
        }
        this._mechanicCues.sort((a, b) => a.t - b.t);
        this.hud.setRoadmap?.({
            durationSec: this._playEndSec,
            sections: this.chart.events.filter((e) => e.type === 'section'),
            speedUps: this._speedCues.ups.map((u) => u.at),
            // Los tramos con otras reglas, marcados en el mapa con su color.
            modes: this._modes.segments
                .filter((s) => s.mode !== 'run')
                .map((s) => ({ t0: s.t0, t1: Math.min(s.t1, this._playEndSec), color: MODE_COLORS[s.mode] })),
        });
        this.hud.setGear?.(this._speedCues.gearAt(this.startAt));

        // El mundo scrollea a la velocidad de la canción; el fondo arranca con
        // la intensidad del primer tramo y el cielo a la hora del principio.
        this.engine.setWorldSpeed(this._speedPxS);
        this.engine.setMusic?.({
            pulse: 0, worldPulse: 0, accent: 0,
            intensity: this._director.intensity, climax: 0, build: 0, calm: 0, hue: 0, flash: 0,
            lines: 0, hush: 0, clearAbove: 0,
        });
        // Practicar desde una visita: ya se está en la otra era.
        const start = riftAt(this._rifts, this.startAt);
        this._riftAway = start.away ? start.rift : null;
        if (start.away) this.engine.crossRift(start.rift.to, { now: true });
        this._setSky();

        // Input. Las pulsaciones NO se aplican al leerse: se fechan en tiempo de
        // canción y cada paso de física aplica las suyas (ver inputTimeline.js).
        Input.setup();
        this._jumpHandler = (p) => this._queueInput('jump', p);
        this._jumpEndHandler = (p) => this._queueInput('jumpEnd', p);
        this._duckStartHandler = (p) => this._queueInput('duckStart', p);
        this._duckEndHandler = (p) => this._queueInput('duckEnd', p);
        Input.on('jump', this._jumpHandler);
        Input.on('jumpEnd', this._jumpEndHandler);
        Input.on('duckStart', this._duckStartHandler);
        Input.on('duckEnd', this._duckEndHandler);

        // Pausa/resume vienen del AudioEngine (statechange + Page Visibility).
        // Al volver, nada se da por mantenido: una tecla soltada con la pestaña
        // oculta no llega, y el Dino subiría solo hasta el techo del túnel.
        this._pauseHandler = () => { this._isPaused = true; };
        this._resumeHandler = () => {
            if (!this._isPaused) return;
            this._isPaused = false;
            this._inputs.push('release', this.audioEngine.getSongTime());
        };
        window.addEventListener('audio:pause', this._pauseHandler);
        window.addEventListener('audio:resume', this._resumeHandler);
        this._viewHandler = () => this._refit();
        window.addEventListener(VIEW_CHANGE_EVENT, this._viewHandler);

        // Precalentado (T05.3): esto corre bajo el fundido a negro. Lo que el nivel
        // enseñará más tarde —un obstáculo de cada tipo, los portales, los muros del
        // propulsor, la mochila y la llama del Dino— se pinta ahora una vez en una
        // textura que nadie ve: su primera vez (texturas, geometría, programas) no
        // cae a mitad de canción.
        const app = this.engine.app;
        if (app?.renderer && !this.engine.reducedMotion) {
            prewarm(app.renderer, app.stage, [this._callView.container, ...(this._lights === null ? [] : [this._lights.container]), ...(this._riftWave === null ? [] : [this._riftWave.container]), this._marks.container, this._verdict.container, this._tunnel.container, this._gates.container, this._mount?.container, this._ghost?.container, this._duel?.back, this._duel?.front, this.dino, ...(this._fossils?.nodes ?? []), ...(this.engine.sceneryPrewarm?.() ?? []), ...this.spawner.prewarm()]);
        }

        // Ticker.
        this._tickFn = (t) => this._tick(t);
        ticker.add(this._tickFn);

        // El reloj de la partida arranca AQUÍ, con todo montado. Cualquier
        // trabajo previo (crear sprites, instalar listeners) queda fuera del
        // tiempo de canción en vez de comerse los primeros milisegundos.
        this.audioEngine.play(this.audioBuffer, { fromS: this.startAt });
        // El mundo está en ceniza hasta que suena la canción: el color sale del Dino.
        if (isSilent(this.audioBuffer) && this.engine.muteWorld?.() === true) {
            this._silent = createSilentRun({
                sound: (name, opts) => this._sound(name, opts),
                pulse: (reach, lengthS) => this.engine.pulseWorld?.(this.dino.x + DINO_SIZE.w / 2, this.dino.y + DINO_SIZE.h / 2, reach, lengthS),
            });
        }
        else this.engine.openWorld?.(this.dino.x + DINO_SIZE.w / 2, this.dino.y + DINO_SIZE.h / 2);
    }

    /** Vista del mundo vigente (engine); sin engine con vista, la de la ventana a escala 1. */
    _view() {
        const v = this.engine.getView?.();
        if (v) return v;
        return { width: window.innerWidth, height: window.innerHeight, groundY: computeGroundY(window.innerHeight), scale: 1 };
    }

    /**
     * La pantalla cambió de tamaño con la partida quieta (en pausa, en la cuenta atrás, tras
     * un choque o bajo los resultados): nadie recoloca lo que se juega hasta el próximo paso,
     * y al girar un móvil el Dino se quedaba fuera de la pantalla. Todo ello cuelga del suelo:
     * se mueve la capa entera. Jugando, lo hace cada fotograma (`_followGround`).
     */
    _refit() {
        if (this._groundY === null || !this._layers) return;
        if (this._isRunning && !this._isPaused && !this._dying) return;
        this._shiftGround(this._view().groundY - this._groundY);
    }

    _shiftGround(shift) {
        if (shift === this._groundShift) return;
        this._groundShift = shift;
        this._layers.gameLayer.position.y = shift;
        if (this._layers.burstLayer) this._layers.burstLayer.position.y = shift;
    }

    /**
     * Jugando: el suelo se mueve en unidades de mundo y el Dino con él, en el aire o no. Sin
     * esto, al subir el suelo quedaría enterrado un paso y al bajar caería solo.
     */
    _followGround(groundY) {
        if (this._groundY !== null && groundY !== this._groundY) this.dino.y += groundY - this._groundY;
        this._groundY = groundY;
        this._shiftGround(0);
    }

    _tick(tickerArg) {
        // Cap del dt — al volver de bg el deltaMS puede ser enorme y meter
        // al Dino bajo el suelo de un salto. DT_CAP_S protege la integración.
        const dt = Math.min(DT_CAP_S, tickerArg.deltaMS / 1000);

        // Terminada, bajo el panel de resultados: la escena no se congela a
        // medias. Las partículas del choque terminan de caer y, tras superar el
        // nivel, el Dino sigue trotando.
        if (this._ended) {
            this._bursts?.tick(dt);
            if (this.dino !== null) this._verdict?.tick(dt, this.dino, { groundY: this._groundY, still: true });
            this.dino?.tickVisual(dt, this._finale !== null ? 1 : SCENERY.menuSpeed * 2);
            this._tickMount(this._finalSongTime, dt, SCENERY.menuSpeed * 2);
            this._ghost?.idle(dt, SCENERY.menuSpeed * 2);
            this._fossils?.tick(this._finalSongTime, dt, { width: this._view().width, groundY: this._groundY });
            this._tickSkyEpilogue(dt);
            return;
        }
        if (!this._isRunning || this._isPaused) return;

        // ---------- Secuencia de muerte (mundo congelado) ----------
        if (this._dying) {
            this._dieT += dt;

            // El estallido de partículas sigue animando durante el freeze.
            this._bursts.tick(dt);
            this._verdict.tick(dt, this.dino, { groundY: this._groundY, still: true });
            this._lights?.tick(dt, this.dino, { phase: 1, dead: true });
            this.dino.tickVisual(dt, this._speedPxS);

            // Flash blanco con fade.
            if (this._flash) {
                const k = Math.min(1, this._dieT / DEATH_FLASH.durationS);
                this._flash.alpha = DEATH_FLASH.alpha * (1 - k);
            }

            // Screen shake tras el hit-stop, con decay lineal.
            if (this._dieT > HITSTOP_S) {
                const shakeT = this._dieT - HITSTOP_S;
                const k = Math.max(0, 1 - shakeT / SHAKE.durationS);
                const mag = SHAKE.magnitudePx * k;
                const dx = (Math.random() * 2 - 1) * mag;
                const dy = (Math.random() * 2 - 1) * mag;
                this._layers.gameLayer.position.set(dx, dy + this._groundShift);
                this._layers.sceneryLayer.position.set(dx * 0.6, dy * 0.6);
                this.engine.shakeVeil?.(dx, dy);

                if (shakeT >= SHAKE.durationS) {
                    this._layers.gameLayer.position.set(0, this._groundShift);
                    this._layers.sceneryLayer.position.set(0, 0);
                    this.engine.shakeVeil?.(0, 0);
                    this._end('collision');
                }
            }
            return;
        }

        // ---------- La canción se ha acabado, y la historia no (T21.5) ----------
        if (this._finale?.inCoda) {
            const { groundY } = this._view();
            this._followGround(groundY);
            this._bursts.tick(dt);
            const over = this._finale.tickCoda(dt, { groundY });
            this._skyHourNow = this._finale.hour ?? this._skyHourNow;
            if (over) this._end('win');
            return;
        }

        // ---------- Frame normal ----------
        const songTime = this.audioEngine.getSongTime();
        const shownTime = Math.max(0, songTime);
        const view = this._view();
        const groundY = view.groundY;
        this._followGround(groundY);

        // Rótulo del intento y controles: fuera antes de que llegue la primera acción.
        const sinceStart = shownTime - this.startAt;
        if (this._attemptBanner && sinceStart > 1.6) {
            this._attemptBanner = false;
            if (!this._cleared) this.hud.setBanner?.('');
        }
        if (this._hintsShown && (sinceStart > 2.6 || this._inputs.size > 0)) {
            this._hintsShown = false;
            this.hud.setControls?.(false);
        }

        // Física a PASO FIJO hasta el instante de canción actual. Cada paso
        // integra el Dino y comprueba la colisión con los obstáculos en ese
        // mismo instante. Un frame de 160 ms ejecuta ~19 pasos; uno de 8 ms,
        // ninguno o uno. Así el salto nunca se queda atrás de la música.
        //
        // Va ANTES de `spawner.tick`: el spawner recicla al final del frame los
        // obstáculos que ya salieron por la izquierda, y un paso anterior de
        // este mismo frame todavía podría necesitarlos para la colisión.
        const collided = this._physics.advance(songTime, (t) => this._physicsStep(t, groundY));

        // Spawner: coloca cada sprite donde el tiempo de canción dice; los
        // portales y el techo del modo, con la misma fórmula.
        //
        // Si hubo choque, el mundo se dibuja en el instante del GOLPE (el paso
        // de física que lo detectó), no en el del fotograma: es la imagen que se
        // queda congelada bajo el panel, y tiene que enseñar el choque. Con el
        // del fotograma el obstáculo salía hasta un fotograma más allá (más, si
        // hubo un tirón) y parecía que no se habían tocado.
        const worldT = collided ? this._physics.time : songTime;
        this.spawner.tick(worldT, dt, { width: view.width, groundY, rider: this.dino.mode === 'charge' ? this.dino : null });
        this._fossils?.tick(worldT, dt, { width: view.width, groundY, beat: { phase: this._beatClock.phaseAt(worldT), periodS: this.chart.music.beatPeriodS } });
        this._gates.tick(worldT, dt, { width: view.width, groundY });
        this._tunnel.tick(worldT, { width: view.width, groundY });
        // El orbe al alcance del Dino en el aire se ilumina: "pulsa ahora".
        this.spawner.armTrigger(this.dino.grounded
            ? null
            : this.spawner.triggerAt(bodyHitbox(this.dino, this._hitbox), worldT, groundY));

        if (collided) {
            this._startDeath();
            return;
        }

        // Velocidad del mundo en este instante (portales de velocidad, Ola 5).
        this._speedPxS = this._speed.speedAt(shownTime) * (this._finale?.pace(shownTime) ?? 1);
        this.engine.setWorldSpeed(this._speedPxS);

        // Visual del Dino (frames de carrera, squash) y bursts vivos.
        this.dino.tickVisual(dt, this._speedPxS);
        this._tickMount(songTime, dt, this._speedPxS);
        this._ghost?.tick(songTime, dt, { groundY, speed: this._speedPxS, sway: this._sway });
        this._duel?.tick(songTime, dt, { width: view.width, groundY, rider: this.dino.mode === 'echo' ? this.dino : null });
        const cool = this.engine.getFxColors?.()?.cool;
        this._wake?.tick(dt, { level: this._streak.level, speed: this._speedPxS, tint: cool ? rgbToNumber(cool) : ON_BEAT.color });
        this._marks.tick(songTime, { width: view.width, groundY });
        this._verdict.tick(dt, this.dino, { groundY, still: this.engine.reducedMotion === true });
        this._bursts.tick(dt);

        this._tickStructure(songTime, shownTime, dt, groundY);

        // Polvo al correr: motita en los pies a intervalo fijo mientras pisa una
        // superficie — vende la velocidad sin coste (1 sprite por emisión).
        // Cabeza abajo, el polvo cae hacia el techo.
        if (this.dino.grounded && !this.dino.resting && this._speedPxS > DUST_MIN_PXS) {
            this._dustT += dt;
            if (this._dustT >= RUN_DUST.periodS) {
                this._dustT = 0;
                const dir = this.dino.gravityDir;
                this._bursts.burst({
                    x: this.dino.x + 16,
                    y: dir > 0 ? groundY - 2 : ceilingYOf(groundY) + 2,
                    // Un mamut levanta más.
                    count: this.dino.mode === 'charge' ? 3 : 1,
                    color: RUN_DUST.color,
                    speedMin: 15,
                    speedMax: 55,
                    gravity: 220 * dir,
                    lifeS: 0.3,
                    upBias: 0.35 * dir,
                });
            }
        }

        this._tickJetpack(dt);

        // Lo que ya ha pasado entero, cobrado (systems/scoring.js).
        for (let loose = this._scoring.advance(songTime); loose > 0; loose--) this._onLoose();
        this._tickChallenge(songTime);
        this._tickFarCall(songTime, dt, view);
        this._tickStory(songTime, dt, view);
        this._silent?.tick(dt);
        this.hud.setStreak?.(this._streak.count, this._streak.level);
        this.hud.update(this.score, Math.min(shownTime, this._playEndSec), this._playEndSec);

        // Victoria: el nivel terminó (un momento después del último obstáculo, o al
        // acabar la canción si llega antes: systems/runEnd.js) Y no queda nada por
        // cruzar. Hasta Oct 2026 se esperaba siempre al final del audio: en Dawn of
        // Faith eran 14 s mirando al Dino correr por un nivel ya superado.
        if (songTime >= this._playEndSec && !this.spawner.hasPendingCrossing(songTime) && songTime >= this._course.lastEnd) {
            this._finalSongTime = this._playEndSec;
            if (this._finale === null || this.practice) this._end('win');
            else this._startCoda();
        }
    }

    /**
     * Estructura de la canción en este frame (Ola 5): pulso con acento, rebote
     * de obstáculos, drops, intensidad y progreso del fondo, fase del HUD y el
     * momento en que ya no quedan obstáculos.
     */
    _tickStructure(songTime, shownTime, dt, groundY) {
        const fx = this.engine.getFxLevels?.() ?? FX_ON;
        let pulse = 0;
        let phase = 0;
        let accent = 0;
        if (songTime >= 0) {
            phase = this._beatClock.phaseAt(songTime);
            const onAccent = this._beatClock.isAccentAt(songTime);
            pulse = Math.exp(-phase * 4.5) * (onAccent ? 1 : 0.7);
            accent = onAccent ? pulse : 0;
        }
        // Subida hacia un acelerón: en sus compases previos el suelo y el fondo
        // laten también a contratiempo, cada vez más. Los obstáculos no: su
        // rebote sigue marcando solo el pulso, que es donde se juega.
        const { ahead, next } = this._speedCues.aheadAt(shownTime);
        // Lo mismo en la subida hacia un drop (Ola 6c, efecto `build` del charter).
        const rise = Math.max(ahead, this._director.build);
        let worldPulse = pulse;
        if (rise > 0 && songTime >= 0) {
            const offbeat = Math.exp(-((phase * 2) % 1) * 4.5) * GEAR_FX.riserPulse;
            worldPulse = Math.max(pulse, offbeat * rise);
        }
        const bounce = pulse * fx.obstacleBounce;
        const active = this.spawner.getActive();
        for (let i = 0; i < active.length; i++) active[i].setBeat?.(bounce);
        this._gates.setBeat(bounce);
        this._tunnel.setBeat(bounce);
        this._tickModeCue(shownTime);

        this._tickCaptions(shownTime);
        const fired = this._director.update(shownTime, dt);
        for (let i = 0; i < fired.length; i++) {
            if (fired[i].fx === 'drop') this._triggerMoment(groundY, 1);
            else if (fired[i].fx === 'lift') this._triggerMoment(groundY, DROP_FX.liftStrength);
        }

        // Acelerón: ráfaga de líneas y marcha nueva al instante (la pulsación
        // previa al primer tiempo); en ese primer tiempo, un momento discreto
        // si allí no cae ya un drop o un lift.
        const ups = this._speedCues.update(shownTime);
        for (let i = 0; i < ups.length; i++) {
            this.engine.speedBurst?.();
            this.hud.bumpGear?.();
            if (!this._momentTimes.some((t) => Math.abs(t - ups[i].at) < 0.05)) this._gearMomentAt = ups[i].at;
        }
        if (shownTime >= this._gearMomentAt) {
            this._gearMomentAt = Infinity;
            this._triggerMoment(groundY, GEAR_FX.strength);
        }
        this.hud.setGear?.(this._speedCues.gearAt(shownTime), { next: next?.gear ?? null, blink: ahead > 0 && phase < 0.5 });

        const climaxTarget = this._director.climax ? 1 : 0;
        const rate = climaxTarget > this._climaxGlow ? 5 : 1.5;
        this._climaxGlow += (climaxTarget - this._climaxGlow) * (1 - Math.exp(-dt * rate));

        // Destello (y, en un drop, golpe de cámara), con caída rápida.
        let flash = 0;
        let kick = 0;
        if (this._dropT < DROP_FX.flashS) {
            this._dropT += dt;
            const k = Math.max(0, 1 - this._dropT / DROP_FX.flashS);
            flash = k * k * this._momentStrength;
            const full = this._momentStrength >= 1;
            if (this._dropOverlay && full) this._dropOverlay.alpha = DROP_FX.overlayAlpha * flash * fx.dropFlash;
            if (full && !this.engine.reducedMotion) kick = DROP_FX.kickPx * fx.dropKick * Math.max(0, 1 - this._dropT / DROP_FX.kickS);
            if (this._dropT >= DROP_FX.flashS && this._dropOverlay) this._dropOverlay.alpha = 0;
        }
        if (this._smashT < SMASH_FX.kickS) {
            this._smashT += dt;
            kick = Math.max(kick, this._smashKick * fx.dropKick * Math.max(0, 1 - this._smashT / SMASH_FX.kickS));
        }
        if (kick > 0 || this._kicked) {
            this._layers.gameLayer.position.y = kick;
            this._layers.sceneryLayer.position.y = kick * 0.6;
            this._kicked = kick > 0;
        }

        this._tickRift(shownTime, dt, phase);
        this._skySongT = shownTime;
        this._skyHourNow = this._sky.hourAt(shownTime);
        this._setSky();
        // Lo que la partida sabe de la música en este fotograma. Qué efecto hace
        // qué con ello lo decide el director (fx/director.js).
        //   - Con el pasillo de un modo en pantalla, las líneas de velocidad se
        //     quedan por encima de él: una raya a la altura del techo se leería como
        //     un obstáculo.
        //   - En un break (Ola 6c) el mundo contiene la respiración: sin líneas.
        //   - `hush`: los instantes clave de una historia de autor (T02.6); su
        //     escena dice qué efectos se apartan (fx/policy.js).
        this.engine.setMusic?.({
            pulse,
            worldPulse,
            accent,
            intensity: this._director.intensity,
            climax: this._climaxGlow,
            flash,
            build: this._director.build,
            calm: this._director.calm,
            hue: this._director.hue,
            lines: this._speedCues.linesAt(shownTime) * (1 - this._director.calm),
            hush: this._storyHushAt(shownTime),
            clearAbove: this._corridorNear(shownTime) ? MODE_FX.linesClearPx : 0,
        });
        this.hud.setPhase?.(this._cleared ? 'cleared' : (this._director.climax ? 'climax' : ''));

        // ¡Superado! Ningún obstáculo por cruzar: la canción termina de sonar.
        // (Un túnel de vuelo también hay que cruzarlo entero.)
        if (!this._cleared && this._targets.length > 0 && !this.spawner.hasPendingCrossing(songTime - 0.15) && songTime - 0.15 >= this._course.lastEnd) {
            this._onCleared();
        }
        // En una canción en silencio no hay nada que cruzar: el color vuelve al final.
        if (!this._cleared && this._silent !== null && songTime > this._playEndSec - 2.5) this._onCleared();
    }

    /**
     * Aviso del próximo cambio de reglas y estado del modo vigente (Ola 6a). El
     * portal ya se ve venir por el mundo; el HUD lo nombra y, las primeras veces
     * que alguien juega un modo, dice cómo se juega.
     */
    _tickModeCue(shownTime) {
        if (this._modes.constant && this._mechanicCues.length === 0) return;
        const mode = this._modes.modeAt(shownTime);
        const next = this._modes.nextChange(shownTime);
        const beat = this.chart.music.beatPeriodS || 0.5;
        // Entrar en un modo se avisa con dos compases; volver a correr, con un
        // par de beats: si no, media antigravedad se pasa anunciando su final.
        let state = mode === 'run' ? '' : 'on';
        let shown = mode;
        const warnS = next?.mode === 'run' ? Math.max(1.5, 3 * beat) : Math.max(MODE_FX.warnMinS, MODE_FX.warnBeats * beat);
        // En un duelo, a quién le toca: es lo único que hay que saber hasta la última roca,
        // aunque ya asome la salida.
        const turn = mode === 'echo' ? turnAt(this._duels.find((d) => shownTime < d.t1) ?? this._duels[0], shownTime) : null;
        if (turn === null && next !== null && next.t - shownTime <= warnS) {
            state = 'warn';
            shown = next.mode;
        }
        // Sin cambio de reglas a la vista, el primer anillo de alguien que aún no
        // lo conoce se anuncia igual, un par de compases antes. También dentro de un
        // modo: hasta el T14 solo corriendo, y ni el muro duro ni la pinza se explicaban nunca.
        let mechanic = null;
        if (turn === 'call') {
            // En un duelo se explica mientras toca él: es cuando hay tiempo de leer.
            const round = this._duels.flatMap((d) => d.rounds).find((r) => shownTime < r.endT);
            mechanic = this._mechanicCues.find((c) => c.t > round.callT && c.t <= round.endT) ?? null;
        } else if (state !== 'warn' && turn === null) {
            const ahead = Math.max(MODE_FX.warnMinS, MODE_FX.warnBeats * beat);
            mechanic = this._mechanicCues.find((c) => shownTime >= c.t - ahead && shownTime <= c.t + 0.3) ?? null;
        }
        const cue = mechanic !== null ? `mechanic:${mechanic.label}` : `${state}:${shown}:${turn ?? ''}`;
        if (cue === this._modeCue) return;
        this._modeCue = cue;
        if (mechanic !== null) {
            this.hud.setMode?.({ state: 'warn', label: mechanic.label, color: mechanic.color, hint: mechanic.hint });
            return;
        }
        this.hud.setMode?.({
            state,
            label: turn !== null ? DUEL_TURNS[turn] : state === '' ? '' : MOVEMENT_MODES[shown].label,
            color: MODE_COLORS[shown] ?? MODE_COLORS.run,
            hint: state === 'warn' && shown !== 'run' ? (this._modeHints[shown] ?? '') : '',
        });
    }

    /** ¿Está el pasillo de un modo en pantalla o a punto de entrar? */
    _corridorNear(shownTime) {
        for (const s of this._modes.segments) {
            if (MOVEMENT_MODES[s.mode].corridor !== true) continue;
            if (shownTime >= s.t0 - 4 && shownTime <= s.t1 + 1) return true;
        }
        return false;
    }

    /** El Dino cruza un portal: cambian las reglas y se nota. */
    _onModeChange(change, groundY) {
        this._sound('gate');
        const color = MODE_COLORS[change.mode] ?? MODE_COLORS.run;
        this._triggerMoment(groundY, MODE_FX.strength, color);
        if (this.engine.reducedMotion || this.dino === null) return;
        // Una columna de chispas en el portal, del suelo al techo del pasillo (si lo tiene).
        const top = MOVEMENT_MODES[change.mode].corridor === true ? ceilingYOf(groundY) : groundY - 120;
        for (let k = 0; k < 5; k++) {
            this._bursts.burst({
                x: this.dino.x + DINO_SIZE.w * 0.5,
                y: groundY - (groundY - top) * (k / 4),
                count: 4,
                color,
                speedMin: 80,
                speedMax: 240,
                gravity: 0,
                lifeS: 0.5,
                upBias: 0,
            });
        }
    }

    /**
     * Momento de la estructura en el primer tiempo de un tramo.
     *   drop (strength 1): destello de pantalla, golpe de cámara y ola de partículas.
     *   lift (strength < 1): el fondo se aviva y una ola más pequeña, sin destello
     *   ni golpe (entrar en un estribillo no debe sentirse como un clímax).
     *   portal (Ola 6a): lo mismo, con el color del modo que empieza.
     */
    _triggerMoment(groundY, strength, color = DROP_FX.overlayColor) {
        // Un drop que cae en el destello verde (T02.6) destella en verde.
        if (color === DROP_FX.overlayColor && (this.engine.getSky?.().flash ?? 0) > DROP_FX.greenFlashMin) color = DROP_FX.greenFlashColor;
        this._dropT = 0;
        this._momentStrength = strength;
        this._momentColor = color;
        if (this.engine.reducedMotion) return;
        // Cuánto se ve cada parte del momento lo dice su efecto (la escena, la
        // preferencia del jugador y el panel dev: fx/director.js).
        const fx = this.engine.getFxLevels?.() ?? FX_ON;
        const colors = this.engine.getFxColors?.();
        // El destello cubre la PANTALLA (hudLayer, px); la ola recorre el MUNDO visible.
        const w = this._view().width;
        const full = strength >= 1;
        if (full && fx.dropFlash > 0.05) {
            if (this._dropOverlay === undefined) {
                this._dropOverlay = new Graphics();
                this._dropOverlay.blendMode = 'add';
                this._layers.hudLayer.addChild(this._dropOverlay);
            }
            // Se redibuja en cada drop: la ventana puede haber cambiado de tamaño.
            this._dropOverlay.clear().rect(0, 0, window.innerWidth, window.innerHeight).fill(color);
            this._dropOverlay.alpha = DROP_FX.overlayAlpha * fx.dropFlash;
        }
        // La ola, en los dos colores de los efectos (los de la escena o los de la canción).
        const warm = colors ? rgbToNumber(colors.warm) : 0xff5d7e;
        const cool = colors ? rgbToNumber(colors.cool) : 0x8fe0ff;
        const bursts = Math.round((full ? DROP_FX.waveBursts : Math.ceil(DROP_FX.waveBursts / 2)) * Math.min(1, fx.dropWave));
        for (let k = 1; k <= bursts; k++) {
            this._bursts.burst({
                x: (w * k) / (bursts + 1),
                y: groundY - 2,
                count: 4,
                color: k % 2 === 0 ? warm : cool,
                speedMin: 90,
                speedMax: 280,
                gravity: 420,
                lifeS: 0.6,
                upBias: 0.9,
            });
        }
    }

    /** El mamut en este fotograma, y el Dino con él. */
    _tickMount(songTime, dt, speed) {
        if (this._mount === null || this.dino === null) return;
        this._sway = this._mount.tick(songTime, dt, { groundY: this._groundY, speed, body: this.dino });
        this.dino.ride(this._sway);
    }

    /**
     * Un reto (T20): cuánto se le saca al rival en este instante, y a quién se acaba de dejar
     * atrás. Pasar por donde alguien cayó se nota en los pies, que es donde se está mirando.
     */
    _tickChallenge(songTime) {
        if (this._challenge === null) return;
        if (this._ghost?.scored) this.hud.setRivalGap?.(this.score - this._ghost.pointsAt(songTime));
        const from = this._passed;
        while (this._passed < this._fallen.length && this._fallen[this._passed].t < songTime) this._passed++;
        if (this._passed === from) return;
        const [first, ...more] = this._fallen.slice(from, this._passed);
        this._onFurther(`Pasas a ${first.name}${more.length > 0 ? ` y ${more.length} más` : ''}`);
    }

    /** Se ha llegado más lejos que alguien: se dice donde está el rival, y salta oro de los pies. */
    _onFurther(text) {
        this.hud.setRivalNote?.(text);
        if (this.engine.reducedMotion) return;
        this._bursts.burst({ x: this.dino.x + DINO_SIZE.w * 0.4, y: this._groundY - 4, count: 12, color: 0xffd24a, speedMin: 90, speedMax: 300, gravity: 420, lifeS: 0.5, upBias: 0.7 });
    }

    /** El rival cae a tu espalda. */
    _onRivalFell(x, y) {
        if (this._wake !== null) this._wake.container.alpha = 1;
        this._onFurther(this._challenge.rival.fellText);
        if (this.engine.reducedMotion) return;
        this._bursts.burst({ x, y, count: 14, color: GHOST.tint, speedMin: 80, speedMax: 300, gravity: 800, lifeS: 0.5, upBias: 0.5 });
    }

    /**
     * Un muro roto (T13): sus trozos los lanza él mismo (Obstacle.onSmashed); aquí, la
     * estocada del mamut, el polvo y un golpe de cámara según lo alto que era. Sin
     * destello: son varios por segundo.
     */
    _onSmash({ def, x, t }, groundY) {
        this._mount?.onSmash();
        this._sound('smash');
        this._finale?.onSmash(t, { x: x + def.smash.faceX, up: def.h * 0.4 });
        if (this.engine.reducedMotion) return;
        this._smashT = 0;
        this._smashKick = SMASH_FX.kickPx * (def.h / (WALL.heights.tall * PIXEL_SCALE)) ** 2;
        for (const up of [0.2, 0.7]) {
            this._bursts.burst({
                x: x + def.smash.faceX,
                y: groundY - def.h * up,
                count: SMASH_FX.dust,
                color: SMASH_FX.dustColor,
                speedMin: 60,
                speedMax: 300,
                gravity: 300,
                lifeS: 0.35,
                upBias: 0.3,
            });
        }
    }

    /** Una roca devuelta (T16): el rugido ya ha sonado; aquí, la chispa donde se cruzan. */
    _onReturn({ t }, songTime) {
        this._duel?.giveBack(t, songTime);
        if (this.engine.reducedMotion) return;
        this._bursts.burst({
            x: RING_X,
            y: this._groundY - DUEL.mouthPx,
            count: 14,
            color: 0xffd24a,
            speedMin: 160,
            speedMax: 460,
            gravity: 260,
            lifeS: 0.32,
            upBias: 0.25,
        });
    }

    /** Un golpe de la llamada: el gigante da en el suelo (su sonido va encargado de antes). */
    _onBlow(x, y) {
        if (this.engine.reducedMotion) return;
        this._smashT = 0;
        this._smashKick = SMASH_FX.kickPx * 0.5;
        this._bursts.burst({ x, y: y - 4, count: 8, color: 0x9d98b8, speedMin: 70, speedMax: 240, gravity: 520, lifeS: 0.4, upBias: 0.55 });
    }

    /** El gigante ha caído del cielo: el suelo lo nota. */
    _onGiantLands(x) {
        this._sound('land');
        if (this.engine.reducedMotion) return;
        this._smashT = 0;
        this._smashKick = SMASH_FX.kickPx * 2.2;
        for (const dx of [-90, -30, 30, 90]) {
            this._bursts.burst({ x: x + dx, y: this._groundY - 4, count: 9, color: dx % 60 === 0 ? 0xf2f5ff : 0x9d98b8, speedMin: 90, speedMax: 360, gravity: 560, lifeS: 0.55, upBias: 0.6 });
        }
    }

    /** Una roca de ensayo se ha escapado: rebota en él y no pasa nada más (T16.7). */
    _onSlip({ t }) {
        this._scoring.forfeit(t);
        this._say('late', t);
        if (this.engine.reducedMotion) return;
        this._bursts.burst({ x: DINO_CENTER_X + ECHO_MODE.frontPx, y: this._groundY - DUEL.mouthPx, count: 9, color: 0x9d98b8, speedMin: 80, speedMax: 260, gravity: 700, lifeS: 0.4, upBias: 0.5 });
    }

    /** Una roca ha vuelto a su grieta, que se cierra en oro. */
    _onShardHome(x, y, healed) {
        if (this.engine.reducedMotion) return;
        this._bursts.burst({ x, y, count: 10, color: 0xffd24a, speedMin: 80, speedMax: 260, gravity: 420, lifeS: 0.45, upBias: 0.3 });
    }

    /** Ya no le queda ninguna grieta: la canción sale de él, entera, y el mundo le contesta. */
    _onGiantSings({ singT }, x, y) {
        this._songAnswers(singT, { open: true });
        this.engine.answerWorld?.(4);
        if (this.engine.reducedMotion) return;
        for (const [count, color] of [[16, 0xffd24a], [8, 0xffffff]]) {
            this._bursts.burst({ x, y, count, color, speedMin: 90, speedMax: 320, gravity: 120, lifeS: 0.9, upBias: 0.5 });
        }
    }

    /** Un fósil cogido (T14): se anota al momento, así que chocar después no lo quita. */
    _onFossil({ id, x, y, owned }) {
        if (!owned && !this._assisted) {
            this._fossilsFound |= 1 << id;
            this.hud.setFossil?.(id, 'new');
            this._onFossilFound(id);
            this._sound('fossil');
        }
        if (this.engine.reducedMotion) return;
        for (const [count, color] of owned ? [[5, 0xd9bd92]] : [[12, 0xffd9a0], [6, 0xffffff]]) {
            this._bursts.burst({ x, y, count, color, speedMin: 90, speedMax: 260, gravity: 380, lifeS: 0.55, upBias: 0.3 });
        }
    }

    /**
     * Por qué se ha chocado, si es algo que se aprende: lo que mató cuando el
     * obstáculo tiene explicación, o cómo se juega el modo. El HUD ya lo dijo antes,
     * pero en plena carrera no se lee; aquí sí.
     * @returns {{ id: string, label: string, text: string } | null}
     */
    _lesson() {
        const touch = isTouch();
        // Como se llama donde se ha chocado: de visita en otra era, lo de allí.
        const hint = this._hitKind === null ? undefined : this._lookAt(this._finalSongTime).hint(this._hitKind);
        if (hint?.air !== undefined && !this.dino.grounded) {
            return { id: `${hint.id ?? this._hitKind}:air`, label: hint.label, text: touch ? hint.air.touch : hint.air.keys };
        }
        if (hint !== undefined) {
            const early = hint.early !== undefined && (this.dino.chargeT >= 0 || this.dino.restT > 0);
            return { id: hint.id ?? this._hitKind, label: hint.label, text: early ? hint.early : touch ? hint.touch : hint.keys };
        }
        const mode = MOVEMENT_MODES[this.dino.mode];
        if (mode.id === DEFAULT_MODE) return null;
        const early = mode.hint.early !== undefined && (mode.tooSoon?.(this.dino) ?? this.dino.restT > 0);
        return { id: `mode:${mode.id}`, label: mode.label, text: early ? mode.hint.early : touch ? mode.hint.touch : mode.hint.keys };
    }

    /** Pasado el último obstáculo: rótulo y estallido de celebración. */
    _onCleared() {
        this._cleared = true;
        // Donde aún queda lo que ver, sin rótulo ni confeti.
        if (this._finale !== null) return;
        this.hud.setBanner?.('¡Superado!');
        if (this._silent !== null) {
            // El color vuelve, y se queda.
            this._silent.end();
            this.engine.openWorld?.(this.dino.x + DINO_SIZE.w / 2, this.dino.y + DINO_SIZE.h / 2, { delayS: 0, lengthS: 0.9, all: true });
        }
        this._songAnswers(this._physics.time ?? this._playEndSec, { open: true });
        if (this.engine.reducedMotion || this.dino === null) return;
        const x = this.dino.x + DINO_SIZE.w * 0.5;
        const y = this.dino.y + DINO_SIZE.h * 0.3;
        for (const color of [0x8fe0ff, 0xff5d7e, 0xffd166]) {
            this._bursts.burst({ x, y, count: 12, color, speedMin: 120, speedMax: 380, gravity: 520, lifeS: 0.9, upBias: 0.8 });
        }
    }

    /**
     * ¿La pulsación cae en el golpe de un obstáculo de su tipo? Se dice cómo ha caído, si
     * hace falta (Perfecto, Bien, Pronto, Tarde, Cansado), y, si ha caído, suma puntos de precisión
     * (systems/scoring.js), se enciende su luz del suelo y destella a los pies del Dino.
     */
    _checkOnBeat(input, at) {
        const verdict = this._scoring.judge(input, at, ({ t, kind }) => {
            const mode = movementMode(this.dino?.mode);
            const def = OBSTACLE_KIND[kind];
            return mode.spent?.(this.dino, def, t + mode.leadS(def) - at, this._speed.speedAt(at)) === true;
        });
        if (verdict !== null) this._say(verdict, at, { ducking: input === 'duckStart' && this.dino?.mode === 'run' });
        if (verdict !== 'perfect' && verdict !== 'good') return;
        this._onHit(this._scoring.hitT);
        this._marks?.hit(this._scoring.hitT, at, VERDICTS[verdict].color);
        if (this.engine.reducedMotion || this.dino === null) return;
        // A los pies del Dino; montado, en la punta de los colmillos.
        const riding = this.dino.mode === 'charge';
        this._bursts.burst({
            x: riding ? DINO_CENTER_X + CHARGE_MODE.frontPx + MOUNT.lungePx : this.dino.x + DINO_SIZE.w * 0.5,
            y: riding ? this._groundY - CHARGE_MODE.saddlePx / 2 : this.dino.y + DINO_SIZE.h - 4,
            count: 8,
            color: VERDICTS[verdict].color,
            speedMin: 110,
            speedMax: 190,
            gravity: 0,
            lifeS: 0.28,
            upBias: 0.05,
        });
    }

    /** Escribe cómo ha caído una pulsación, si toca (systems/coach.js) y no tapa a quien acaba de salir (T21.5). */
    _say(verdict, t, opts) {
        if (this._finale?.frees(t) === true) return;
        if (this._coach.speaks(verdict, this.dino?.mode ?? DEFAULT_MODE, t)) this._verdict?.say(verdict, opts);
    }

    /** Un golpe a ritmo (T15): la canción contesta, crece la racha y, con ella, el mundo. */
    _onHit(t) {
        const { level, answer } = this._streak.hit();
        this._songAnswers(t, { level });
        if (answer) this.engine.answerWorld?.(level);
        if (this._calls.hit(t)) this._onAnswered(t);
        this._callView?.answered(this._calls.now?.answered ?? 0);
    }

    /** Uno que se ha pasado sin clavarlo. */
    _onLoose() {
        this._streak.miss();
        this._calls.miss();
        this._callView?.answered(this._calls.now?.answered ?? 0);
    }

    /** La llamada de lejos (T18): quien llama se prepara, sus luces salen y se quedan esperando. */
    _tickFarCall(t, dt, view) {
        const step = this._calls.tick(t);
        if (step === 'stirs') this.engine.callWorld?.();
        else if (step === 'starts') this._callView.begin(this.engine.getCallSpot?.() ?? null, view);
        else if (step === 'fades') {
            this._callView.fade();
            this.engine.endCall?.(false);
        }
        if (step === 'starts' || step === 'note') this._callView.note(this.engine.getCallSpot?.() ?? null);
        this._callView.tick(dt, { width: view.width, height: view.height, groundY: view.groundY, phase: this._beatClock.phaseAt(t) });
    }

    /** La historia de autor (T21.4): quien llama entra, enciende sus luces y se las da a Daino. */
    _tickStory(t, dt, view) {
        this._storyCalls?.advance(t, (act, who) => {
            const spot = this.engine.getCallSpot?.() ?? null;
            if (act === 'enters') this.engine.callWorld?.(who);
            else if (act === 'starts') this._callView.begin(spot, view);
            if (act === 'starts' || act === 'note') this._callView.note(spot);
            if (act !== 'answered') return;
            this._callView.answered(4);
            this._callView.take(this.dino);
            this.engine.endCall?.(true, true);
            this.engine.answerWorld?.(4);
            this._lights?.gain(who, spot ?? { x: this.dino.x, y: this.dino.y });
            // Detrás de él ahora va alguien: la estela los taparía.
            if (this._wake !== null) this._wake.container.alpha = GHOST.wakeAlpha;
        });
        this._finale?.tick(t, { groundY: this._groundY, speed: this._speed.speedAt(t) });
        this._lights?.tick(dt, this.dino, { phase: this._beatClock.phaseAt(t), speed: this._speedPxS });
    }

    /** Lo que solo tiene el final de esta historia (game/Finale.js), si se ha podido cargar. */
    _startFinale() {
        const { story } = this._sky;
        const def = this._homeScene.story?.finale ?? null;
        if (this._finaleParts === null || def === null || !story) return;
        const { create, music, farewell, falls } = this._finaleParts;
        const outfits = [...new Set([this.outfitId, null, ...falls.outfits])];
        this._finale = create({
            engine: this.engine, audio: this.audioEngine, hud: this.hud, dino: this.dino, lights: this._lights,
            callView: this._callView, bursts: this._bursts, story, def, chart: this.chart, music, farewell,
            mine: { count: falls.count, looks: outfits.map((outfit) => ({ skin: this.skinId, outfit })) },
            still: this.engine.reducedMotion === true, startAt: this.startAt,
            day: { from: this._sky.hourAt(this._playEndSec), to: this._homeScene.story.epilogueHour },
        });
    }

    /** La canción se apaga: el nivel ya está superado, y se guarda antes de lo que queda por ver. */
    _startCoda() {
        this._speedPxS = 0;
        this.engine.setWorldSpeed(0);
        this.engine.setMusic?.({ pulse: 0, worldPulse: 0, accent: 0, lines: 0, flash: 0, build: 0, hush: 0, clearAbove: 0 });
        this.hud.setCaption?.('');
        if (this._wake !== null) this._wake.container.alpha = 0;
        this._scoring?.finish();
        this._save(100);
        this._finale.startCoda();
    }

    /** Cuatro seguidos: te ha oído, y corre un rato contigo (scenery/Kin.js). */
    _onAnswered(t) {
        this._callView.answered(this._calls.now.answered);
        this._callView.take(this.dino);
        this._songAnswers(t, { open: true });
        this.engine.answerWorld?.(4);
        // Quién era y qué se sabe de él lo dice el panel: en plena carrera no se lee.
        this.engine.endCall?.(true);
        const era = eraOf(this._homeScene)?.id;
        if (era !== undefined && !this._assisted && !this.practice) this._onCallAnswered(era);
        if (this.engine.reducedMotion) return;
        this._bursts.burst({ x: this.dino.x + DINO_SIZE.w * 0.5, y: this.dino.y + DINO_SIZE.h * 0.4, count: 14, color: 0xffd24a, speedMin: 90, speedMax: 300, gravity: 120, lifeS: 0.8, upBias: 0.5 });
    }

    /** La propia canción contesta a lo que se hace a ritmo (audio/songAnswer.js). */
    _songAnswers(t, opts) {
        this.audioEngine.answer?.({ t, beatS: this.chart.music.beatPeriodS || 0.5, ...opts });
    }

    /** Un sonido del juego (audio/SoundKit.js), si hay con qué. */
    _sound(name, opts) {
        this.audioEngine.sound?.(name, opts);
    }

    /** La cinta de esta carrera (systems/tape.js), o null. */
    _tapeText() {
        const tape = this._tape?.finish(this._scoring.ledger()) ?? null;
        return tape === null ? null : encodeTape(tape);
    }

    /** Puntos de la partida hasta ahora. */
    get score() {
        return this._scoring?.points ?? 0;
    }

    /** Acciones superadas y cuántas de ellas, pulsadas en su golpe. */
    get onBeat() {
        return { hits: this._scoring?.onBeat ?? 0, cleared: this._scoring?.cleared ?? 0 };
    }

    /** true cuando ya no queda ningún obstáculo por cruzar (la canción puede seguir sonando). */
    get cleared() {
        return this._cleared;
    }

    /**
     * ¿Cuenta esta partida? Las de práctica y las que "Sin colisiones" ha salvado de
     * un choque no dejan marca, ni en el servidor ni en el navegador.
     */
    get counts() {
        return !this.practice && !this._assisted;
    }

    /** Lo que dura el nivel (systems/runEnd.js): la escala de la barra y del porcentaje. */
    get lengthSec() {
        return this._playEndSec;
    }

    /**
     * Termina como victoria una partida ya superada (salir desde la pausa
     * durante la outro no debe perder el nivel completado).
     * @returns {boolean} true si se dio por ganada.
     */
    finishCleared() {
        if (!this._isRunning || !this._cleared || this._dying) return false;
        this._finalSongTime = this._playEndSec;
        this._end('win');
        return true;
    }

    /**
     * Encola una acción del jugador fechada en el instante en que se pulsó.
     *
     * @param {'jump'|'jumpEnd'|'duckStart'|'duckEnd'} action
     * @param {{ timeStamp?: number, remote?: boolean }} [payload]  Marca del evento
     *        del navegador. `remote`: viene del control facial de Vout; su salto
     *        se mantiene con la regla de los gestos (GESTURE_JUMP), no la del teclado.
     * @param {number} [songT]  Instante de canción explícito (herramientas y
     *        pruebas); si se da, sustituye a la conversión desde `timeStamp`.
     */
    _queueInput(action, payload, songT) {
        if (!this._isRunning || this.dino === null) return;
        // Empezar un salto o agacharse requiere partida viva; SOLTAR siempre se
        // registra, o un botón soltado durante la pausa quedaría "pulsado".
        const starts = action === 'jump' || action === 'duckStart';
        if (starts && (this._isPaused || this._dying)) return;
        if (this._finale?.inCoda) {
            if (starts) this._finale.press();
            else this.dino.input(action);
            return;
        }

        const nowMs = performance.now();
        const at = songT ?? songTimeOfEvent(
            this.audioEngine.getSongTime(),
            payload?.timeStamp ?? nowMs,
            nowMs,
            this._physics.time ?? -Infinity,
        );
        this._inputs.push(action === 'jump' && payload?.remote === true ? 'jumpGesture' : action, at);
        if (starts) this._checkOnBeat(action, at);
        if (this._silent !== null && action === 'jump' && this.dino.grounded) this._silent.jump();
        if (action === 'jump') this._timing.record(at);
    }

    /**
     * Un paso fijo de física en el instante de canción `t`: lo que le pasa al cuerpo
     * (systems/runStep.js) y, después, lo que se cobra, lo que se coge y el choque.
     *
     * @returns {boolean} true si el Dino chocó en este paso.
     */
    _physicsStep(t, groundY) {
        const dino = this.dino;
        this._tape?.step(t);
        const struck = this._runStep.step(t, groundY);
        const { box } = this._runStep;
        // Muro de la embestida (T13), roto en este paso. Una roca (T16), devuelta.
        const smashed = dino.mode === 'charge' ? struck : null;
        if (smashed !== null) this._onSmash(smashed, groundY);
        else if (struck !== null) this._onReturn(struck, t);
        if (struck !== null) this._scoring.done(struck.t);
        // Fósiles (T14): el alto lo coge el cuerpo; el de un muro, romperlo en el golpe. No
        // tocan nada de lo que se juega: por eso el simulador no los tiene.
        if (this._fossils !== null) {
            const found = smashed !== null
                ? this._fossils.smash(smashed.t, t, groundY, this._scoring.onBeatAt(smashed.t))
                : dino.mode === DEFAULT_MODE ? this._fossils.touch(box, t, groundY) : null;
            if (found !== null) this._onFossil(found);
        }
        this._hitKind = this.spawner.collisionAt(box, t, groundY, bodyFigure(dino));
        const hit = this._hitKind !== null
            // Muros del túnel del vuelo, con la anchura del hitbox (flightCourse.js).
            || (!this._course.empty && this._course.collisionAt(box, t, groundY, this._speed.speedAt(t)));
        // Herramienta de dev (ui/devTools.js, solo en la copia local): con
        // el interruptor activo el choque igual se detecta (el destello y el
        // resto de feedback de "en el golpe" siguen vivos) pero no corta la
        // partida — así se puede probar un nivel entero sin que la primera
        // colisión lo corte. Se lee en vivo, así el panel puede activarlo o
        // desactivarlo a mitad de partida sin tocar GameSession.
        if (hit && (this._safe || window.__daino?.godMode === true)) {
            this._assisted = true;
            this._onBump(t);
            return false;
        }
        return hit;
    }

    /** Lo que se ve y se oye de cada gesto del Dino, pulsado ahora o guardado de antes. */
    _onGesture(name) {
        this.dino.onGesture(name);
        if (name === 'jump') this._finale?.onJump();
        if (name === 'roar') this._duel?.roar();
        else if (name === 'ring') this._onTriggerFired();
    }

    /** Aterrizaje (en el suelo o en el techo): squash y polvo. */
    _onLand() {
        const { dino } = this;
        dino.onLand();
        const dir = dino.gravityDir;
        this._bursts.burst({
            x: dino.x + DINO_SIZE.w * 0.5,
            y: dir > 0 ? dino.y + DINO_SIZE.h : ceilingYOf(this._groundY),
            count: 6,
            color: 0x8b9aff,
            speedMin: 30,
            speedMax: 120,
            gravity: 500 * dir,
            lifeS: 0.35,
            upBias: 0.4 * dir,
        });
    }

    /** Un choque que no acaba la partida: se dice, una vez por golpe. */
    _onBump(t) {
        const again = t - this._bumpT < BUMP_GAP_S;
        this._bumpT = t;
        if (again) return;
        this._bumps++;
        this._say('bump', t);
        this._onLoose();
        if (this.engine.reducedMotion || this.dino === null) return;
        this._bursts.burst({ x: this.dino.x + DINO_SIZE.w * 0.6, y: this.dino.y + DINO_SIZE.h * 0.5, count: 12, color: VERDICTS.bump.color, speedMin: 120, speedMax: 320, gravity: 700, lifeS: 0.4, upBias: 0.4 });
    }

    /**
     * Propulsor (modo vuelo): chispas desde la tobera mientras se mantiene, una
     * llamarada al encenderlo y humo al soltar. La llama del sprite la lleva el Dino.
     */
    _tickJetpack(dt) {
        const dino = this.dino;
        const thrusting = dino.mode === 'fly' && dino.flyHeld > 0 && !dino.dead;
        const was = this._wasThrusting;
        this._wasThrusting = thrusting;
        if (this.engine.reducedMotion || dino.mode !== 'fly') return;
        const n = dino.jetNozzle(this._nozzle);
        const flame = (count) => {
            this._jetColor = (this._jetColor + 1) % FLY_JET.colors.length;
            this._bursts.burst({
                x: n.x,
                y: n.y,
                count,
                color: FLY_JET.colors[this._jetColor],
                speedMin: FLY_JET.speedMin,
                speedMax: FLY_JET.speedMax,
                gravity: 260,
                lifeS: FLY_JET.lifeS,
                upBias: -0.6,
            });
        };
        if (thrusting && !was) flame(FLY_JET.ignition);
        if (!thrusting && was) {
            this._bursts.burst({
                x: n.x,
                y: n.y,
                count: FLY_JET.cutoff,
                color: FLY_JET.smokeColor,
                speedMin: 20,
                speedMax: 70,
                gravity: -60,
                lifeS: 0.5,
                upBias: 0.3,
            });
        }
        if (!thrusting) return;
        this._jetT += dt;
        if (this._jetT >= FLY_JET.periodS) {
            this._jetT = 0;
            flame(1);
        }
    }

    /**
     * El orbe vuelve a impulsar al Dino (doble salto): chispas en su color
     * alrededor del cuerpo y un soplo de aire bajo los pies, como si pisara el aire.
     * La voltereta la hace el Dino (onGesture 'ring').
     */
    _onTriggerFired() {
        if (this.engine.reducedMotion || this.dino === null) return;
        const puff = DOUBLE_JUMP_FX.puff;
        this._bursts.burst({
            x: this.dino.x + DINO_SIZE.w * 0.5,
            y: this.dino.y + DINO_SIZE.h,
            count: puff.count,
            color: puff.color,
            speedMin: puff.speedMin,
            speedMax: puff.speedMax,
            gravity: 0,
            lifeS: puff.lifeS,
            upBias: -0.45,
        });
        this._bursts.burst({
            x: this.dino.x + DINO_SIZE.w * 0.5,
            y: this.dino.y + DINO_SIZE.h * 0.5,
            count: JUMP_RING_FX.sparks,
            color: JUMP_RING_FX.color,
            speedMin: 120,
            speedMax: 300,
            gravity: 0,
            lifeS: 0.32,
            upBias: 0,
        });
    }

    /** Impacto: congela el mundo, corta el audio en seco y arma el juice. */
    _startDeath() {
        this._dying = true;
        this._dieT = 0;
        this._inputs.clear();
        // Hasta donde se llegó: el instante del golpe.
        this._finalSongTime = Math.max(0, this._physics.time ?? this.audioEngine.getSongTime());

        this.dino.setDead();
        // Un drop a medias no se mezcla con la sacudida de la muerte.
        this._dropT = Infinity;
        if (this._dropOverlay) this._dropOverlay.alpha = 0;
        this.engine.setMusic?.({ pulse: 0, worldPulse: 0, accent: 0, lines: 0, flash: 0 });

        // La canción muere contigo: se frena y se ahoga, y el Silencio se come el mundo
        // desde donde caíste (T15.4). El panel sale igual de pronto que siempre.
        this._sound('crash');
        if (this.audioEngine.choke?.() !== true) {
            try {
                if (this.audioEngine.source) this.audioEngine.source.stop();
            } catch { /* idempotente */ }
        }
        this.engine.silenceWorld?.(this.dino.x + DINO_SIZE.w, this.dino.y + DINO_SIZE.h / 2);

        // Estallido de partículas en el Dino.
        this._bursts.burst({
            x: this.dino.x + DINO_SIZE.w * 0.5,
            y: this.dino.y + DINO_SIZE.h * 0.5,
            count: 26,
            color: 0xff5d7e,
            speedMin: 120,
            speedMax: 420,
            gravity: 900,
            lifeS: 0.6,
            upBias: 0.5,
        });
        this._bursts.burst({
            x: this.dino.x + DINO_SIZE.w * 0.5,
            y: this.dino.y + DINO_SIZE.h * 0.5,
            count: 10,
            color: 0xf2f5ff,
            speedMin: 60,
            speedMax: 260,
            gravity: 700,
            lifeS: 0.5,
            upBias: 0.5,
        });

        // Flash blanco full-viewport en el hudLayer del canvas.
        this._flash = new Graphics()
            .rect(0, 0, window.innerWidth, window.innerHeight)
            .fill(0xffffff);
        this._flash.alpha = DEATH_FLASH.alpha;
        this._layers.hudLayer.addChild(this._flash);
    }

    _end(reason) {
        if (!this._isRunning) return;
        this._isRunning = false;

        // Detener el audio (idempotente si la muerte ya lo cortó). Tras superar el
        // nivel antes del final de la canción, no: lo que le queda suena bajo el panel
        // de resultados (`stop` lo corta al salir o reintentar).
        this._tailAudio = reason === 'win' && this.audioEngine.getSongTime() < this._durationSec - 0.05;
        if (!this._tailAudio && reason !== 'collision') {
            try {
                if (this.audioEngine.source) this.audioEngine.source.stop();
            } catch { /* idempotente */ }
        }

        // La escena se queda bajo el panel de resultados (reintentos, Sep 2026):
        // tras un choque el mundo se detiene donde caíste; tras superar el nivel
        // el suelo sigue corriendo al ritmo del menú. El tick propio sigue vivo
        // solo para lo visual (ver `_tick`) hasta `stop()`.
        this._ended = reason !== 'stopped';
        // Donde la historia se ha parado, parado se queda.
        this.engine.setWorldSpeed(reason === 'collision' || this._finale !== null ? 0 : SCENERY.menuSpeed);
        // Tras superar el nivel, el cielo sigue bajo el panel al paso que llevaba y se
        // va parando; tras chocar, se queda donde caíste.
        // Arranca de la hora que se está viendo: al salir ganando desde la pausa
        // (finishCleared) la canción aún no ha terminado.
        if (reason === 'win') this._skyEpilogue = { ...this._sky.epilogue(this._skyHourNow, this._finalSongTime), t: 0 };
        this.engine.setMusic?.({ pulse: 0, worldPulse: 0, accent: 0, lines: 0, flash: 0, build: 0, hush: 0, clearAbove: 0 });
        this.hud.setControls?.(false);
        this.hud.setMode?.({ state: '', label: '', hint: '' });
        this.hud.setCaption?.('');
        this._captionAt = -1;
        if (reason !== 'win') this.hud.setBanner?.('');

        // Bloque 7: persistir progreso fire-and-forget si hay levelId
        // (sesión activa). 'stopped' NO persiste — salir o reintentar desde la
        // pausa no cuenta como un intento real. La UI no espera la respuesta;
        // si falla, log a consola — el panel de resultados ya muestra la marca.
        const reached = this._finalSongTime || Math.max(0, this.audioEngine.getSongTime());
        // El 100 % es superarlo: chocar con el último obstáculo se queda en 99.
        const percentage = reason === 'win' ? 100 : (this._playEndSec > 0
            ? Math.min(99, Math.max(0, Math.round((reached / this._playEndSec) * 100)))
            : 0);
        if (reason === 'win') this._scoring?.finish();
        // Precisión de las pulsaciones (systems/timingLog.js): con ella se calibra la dificultad.
        const timing = this._timing.summary();
        for (const { mode, hits } of this._coach.gained()) addBeatHits(mode, hits);
        if (import.meta.env?.DEV && timing !== null) {
            console.info(`[Daino] Precisión de la partida: ±${timing.sigmaMs} ms de dispersión, ${timing.biasMs >= 0 ? '+' : ''}${timing.biasMs} ms de media (${timing.presses} pulsaciones).`);
        }
        if (reason === 'win' || reason === 'collision') this._save(percentage);

        // Bloque 6: dispatch desacoplado para que el AppController orqueste
        // la transición a MENU sin acoplarse al callback. `onGameOver` se
        // mantiene como fallback para callers que prefieran el camino directo.
        // `percentage` (Ola 2): la mejor marca local de los jugadores sin sesión.
        window.dispatchEvent(new CustomEvent('daino:gamestate', {
            detail: {
                kind: reason,
                score: this.score,
                onBeat: this.onBeat,
                percentage,
                durationSec: this._playEndSec,
                reachedSec: Math.min(reached, this._playEndSec),
                attempt: this.attempt,
                practice: this.practice,
                counts: this.counts,
                bumps: this._bumps,
                timing,
                habit: this._timing.habit(),
                fossils: this._fossils === null ? null : { had: this._fossilsHad, found: this._fossilsFound },
                // Con lo que se repite esta carrera (T20); null si no cuenta o no cabe.
                tape: this.counts && reason !== 'stopped' ? this._tapeText() : null,
                lesson: reason === 'collision' ? this._lesson() : null,
                // Rendimiento del intento (T05.4): fotogramas, tardíos, JS y calidad.
                perf: this.engine.getPerf?.() ?? null,
            },
        }));

        this.onGameOver({ reason, score: this.score });
    }

    /** La marca de este intento, al servidor: una vez, si hay cuenta y si cuenta. */
    _save(percentage) {
        const { levelId } = this;
        if (this._saved || levelId === null || !this.counts) return;
        this._saved = true;
        apiRequest('POST', '/api/progress', {
            body: {
                level_id: levelId,
                percentage,
                points: this.score,
                scoring: SCORE_VERSION,
                // Con qué aspecto se llegó (T21.4).
                skin: this.skinId,
                outfit: this.outfitId,
                // Los que se tienen de este nivel: el servidor los suma a los suyos.
                ...(this._fossilsHad !== null ? { fossils: this._fossilsHad | this._fossilsFound } : {}),
            },
        }).then((res) => {
            if (!res.ok) {
                console.warn('[GameSession] POST /api/progress falló:', res.status, res.data);
                return;
            }
            // Ola 2: la marca y los jugadores del catálogo pueden haber
            // cambiado. Se avisa DESPUÉS de guardar para que quien revalide
            // no lea el estado anterior.
            window.dispatchEvent(new CustomEvent('daino:progress-saved', { detail: { levelId } }));
        }).catch((err) => {
            console.warn('[GameSession] POST /api/progress error:', err);
        });
    }

    /**
     * Cuánto se apartan los efectos en un instante clave de la historia (T02.6):
     * 1 dentro de su ventana (cámara lenta o rótulo), con medio segundo de rampa a
     * cada lado.
     */
    _storyHushAt(t) {
        let hush = 0;
        for (let i = 0; i < this._storyHolds.length; i++) {
            const h = this._storyHolds[i];
            const k = Math.min((t - h.t0 + 0.5) / 0.5, (h.t1 + 0.5 - t) / 0.5);
            if (k > hush) hush = Math.min(1, k);
        }
        return hush;
    }

    /** Rótulos de la historia (T02.6): cada uno a su instante de canción, unos segundos. */
    _tickCaptions(t) {
        if (this._captions.length === 0) return;
        let active = -1;
        for (let i = 0; i < this._captions.length; i++) {
            const c = this._captions[i];
            if (t >= c.t && t < c.t + c.holdS && (c.only === undefined || this._finale?.says(c.only) === true)) active = i;
        }
        if (active === this._captionAt) return;
        this._captionAt = active;
        const text = active >= 0 ? this._captions[active].text : '';
        this.hud.setCaption?.(this._finale?.tells(text) ?? text);
    }

    /** La hora del cielo: la del nivel o, en la otra era, la suya, que está quieta. */
    _setSky() {
        if (this._riftAway !== null) this.engine.setSkyHour?.(this._riftAway.hour);
        else this.engine.setSkyHour?.(this._skyHourNow, this._skyUntil);
    }

    /**
     * Las grietas (T17): la raja crece con cada golpe, se abre en el cambio de la canción y se
     * cierra en el siguiente.
     * @param {number} phase  Por dónde va el pulso (0..1).
     */
    _tickRift(t, dt, phase) {
        if (this._rifts.length === 0) return;
        this._riftWave?.tick(dt, { width: this.engine.getView().width, groundY: this._groundY });
        if (this._riftBannerT > 0) {
            this._riftBannerT -= dt;
            if (this._riftBannerT <= 0 && !this._cleared) this.hud.setBanner?.('');
        }
        // El cambio tarda dos fotogramas en estar listo: se pide un pelo antes para que caiga en el golpe.
        const { rift, away, k } = riftAt(this._rifts, t + RIFT_LEAD_S);
        const now = away ? rift : null;
        if (now !== this._riftAway) {
            this._riftAway = now;
            this.engine.crossRift(now?.to ?? null);
            // Que se note donde se está mirando, y se oiga en la propia canción.
            this._riftWave?.start(this.dino.y + DINO_SIZE.h * 0.5, away ? 1 : 0.6);
            this._bursts.burst({ x: DINO_CENTER_X, y: this._groundY - 6, count: away ? 20 : 10, color: 0xffd24a, speedMin: 140, speedMax: 420, gravity: 420, lifeS: 0.6, upBias: 0.7 });
            this._songAnswers(t, { open: true });
            if (away) {
                this._smashT = 0;
                this._smashKick = SMASH_FX.kickPx * 1.5;
                this.hud.setBanner?.(eraOf(resolveScene(rift.to))?.label ?? '');
                this._attemptBanner = false;
                this._riftBannerT = RIFT_BANNER_S;
            }
            return;
        }
        if (rift === null || away) return;
        // A saltos, con el pulso: en cada golpe se abre un poco más.
        const steps = Math.max(1, Math.round((rift.openT - rift.crackT) / (this.chart.music.beatPeriodS || 0.5)));
        const n = Math.round(k * steps - phase);
        this.engine.crackRift?.(Math.max(0, Math.min(1, (n + Math.min(1, phase * 5)) / steps)));
    }

    /** El cielo bajo el panel de resultados: arranca al paso que llevaba y llega parado. */
    _tickSkyEpilogue(dt) {
        const ep = this._skyEpilogue;
        if (ep === null || ep.durationS <= 0 || ep.t >= ep.durationS) return;
        ep.t = Math.min(ep.durationS, ep.t + dt);
        const k = ep.t / ep.durationS;
        this.engine.setSkyHour?.(ep.from + (ep.to - ep.from) * k * (2 - k));
    }

    stop() {
        if (this._isRunning) this._end('stopped');
        if (this._tailAudio) {
            // La cola de la canción seguía sonando bajo el panel de resultados.
            this._tailAudio = false;
            try {
                if (this.audioEngine.source) this.audioEngine.source.stop();
            } catch { /* ya terminó sola */ }
        }
        this._ended = false;
        this._skyEpilogue = null;
        this._finale?.dispose();
        this._finale = null;
        this.engine.clearVeil?.();
        this.engine.clearRift?.();
        this.engine.clearCall?.();
        if (this._ticker && this._tickFn) {
            this._ticker.remove(this._tickFn);
            this._tickFn = null;
        }
        // Despide listeners.
        if (this._jumpHandler) Input.off('jump', this._jumpHandler);
        if (this._jumpEndHandler) Input.off('jumpEnd', this._jumpEndHandler);
        if (this._duckStartHandler) Input.off('duckStart', this._duckStartHandler);
        if (this._duckEndHandler) Input.off('duckEnd', this._duckEndHandler);
        if (this._pauseHandler) window.removeEventListener('audio:pause', this._pauseHandler);
        if (this._resumeHandler) window.removeEventListener('audio:resume', this._resumeHandler);
        if (this._viewHandler) window.removeEventListener(VIEW_CHANGE_EVENT, this._viewHandler);
        this._viewHandler = null;

        // Restaurar offsets del shake por si el stop llegó a mitad de secuencia.
        if (this._layers) {
            this._shiftGround(0);
            this._layers.gameLayer.position.set(0, 0);
            this._layers.sceneryLayer.position.set(0, 0);
        }
        if (this._flash) {
            this._layers.hudLayer.removeChild(this._flash);
            this._flash.destroy();
            this._flash = null;
        }
        if (this._dropOverlay) {
            this._layers.hudLayer.removeChild(this._dropOverlay);
            this._dropOverlay.destroy();
            this._dropOverlay = undefined;
        }

        if (this.spawner) this.spawner.dispose();
        if (this._gates) this._gates.dispose();
        if (this._tunnel) this._tunnel.dispose();
        this._callView?.dispose();
        this._callView = null;
        this._lights?.dispose();
        this._lights = null;
        this._riftWave?.dispose();
        this._riftWave = null;
        if (this._fossils) this._fossils.dispose();
        this._fossils = null;
        if (this._mount) this._mount.dispose();
        this._duel?.dispose();
        this._duel = null;
        this._wake?.dispose();
        this._wake = null;
        this._ghost?.dispose();
        this._ghost = null;
        this._marks?.dispose();
        this._marks = null;
        this._verdict?.dispose();
        this._verdict = null;
        if (this._bursts) this._bursts.dispose();
        if (this.hud) this.hud.dispose();
        if (this.dino) {
            const layers = this.engine.getLayers();
            if (layers) layers.gameLayer.removeChild(this.dino);
            this.dino.destroy({ children: true });
        }

        this.dino = null;
        this.spawner = null;
        this.hud = null;
        this._bursts = null;
        this._gates = null;
        this._tunnel = null;
        this._mount = null;
    }
}
