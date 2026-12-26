// Formato de chart — el contrato entre quien genera un nivel y quien lo juega.
//
// Ola 3. Hasta aquí el "nivel" era un objeto efímero que LevelGenerator
// devolvía y la GameSession consumía en la misma pestaña. A partir de ahora
// un chart es un ARTEFACTO: se persiste en el servidor, se cachea en el
// navegador, lo pueden producir generadores distintos (el JS de hoy, el
// analizador Python de la Ola 4, un editor manual en la Ola 7) y lo juegan
// clientes de versiones distintas. Por eso su forma está versionada y se
// valida al entrar, venga de donde venga.
//
// Semántica del tiempo — la decisión central de la Ola 3
// ------------------------------------------------------
// `event.t` es el instante MUSICAL, en segundos de canción, en el que el
// jugador debe ACTUAR (saltar, agacharse). No es cuándo aparece el obstáculo
// ni cuándo toca al Dino: el runtime coloca cada obstáculo para que su centro
// cruce al Dino `actionLeadS(kind)` después de `t`.
//
// Por qué así y no "tHit": medido con el simulador de física, el momento
// óptimo para pulsar ante un cactus está 0.355-0.36 s antes de que su centro
// cruce al Dino, a cualquier velocidad — exactamente el tiempo al ápice del
// salto. Si el chart guardara el cruce, el jugador tendría que adelantarse al
// beat. Guardando la acción, pulsar SOBRE el beat es lo correcto. Y como el
// adelanto se deriva de la física en runtime, retocar el salto no invalida
// ningún chart publicado: todos siguen cayendo en su beat.
//
// Tolerancia hacia delante
// ------------------------
// Un cliente viejo puede recibir un chart con tipos de evento que no conoce
// (`mode` en la Ola 6). Se CONSERVAN y el runtime ignora lo que no sabe
// interpretar: así un chart nuevo no rompe un cliente viejo. Lo que sí se
// descarta son obstáculos de un `kind` desconocido, porque instanciarlos haría
// que Obstacle leyera medidas de `undefined` a mitad de partida.
//
// Formato 2 (Ola 5)
// -----------------
// Añade lo que el charter musical decide además de los obstáculos:
//   - `world.speedChanges`  la velocidad cambia con la estructura de la canción.
//     Es un cambio de SEMÁNTICA (un cliente de formato 1 colocaría los
//     obstáculos a velocidad constante), por eso sube la versión mayor.
//   - `music.beats` / `music.downbeats`  el pulso real, para que el mundo
//     entero lata con la canción y no solo con los obstáculos.
//   - `difficulty`  la dificultad efectiva, la pedida y el techo de la canción.
//   - eventos `section` (nivel e intensidad de cada tramo) y `fx` (drops).
// Un chart de formato 1 se sigue leyendo igual: sin cambios de velocidad ni
// pulso propio.
//
// Formato 3 (Ola 6)
// -----------------
// Eventos `{ t, type: 'mode', mode }`: en `t` un portal cruza al Dino y cambian
// las reglas del cuerpo (systems/modes/). Todo nivel empieza corriendo. Cambia la
// semántica, así que sube la versión mayor: un cliente de formato 2 no sabría
// jugar los cristales de la antigravedad y se niega a cargar el chart en vez de
// jugar un nivel distinto. Un obstáculo de un modo que no rige en su instante se
// descarta con aviso (sería imposible de superar).
//
// Formato 4 (Ola 6b)
// ------------------
// El modo `fly` (vuelo) y sus eventos:
//   - `{ t, type: 'mode', mode: 'fly', margin }`  el portal lleva la holgura del
//     túnel en unidades de mundo (FLY_MARGIN_RANGE; sin ella, la máxima).
//   - `{ t, type: 'hold', until }`  una nota mantenida: de `t` a `until` el Dino
//     sube. El túnel entero se deriva de estas notas (systems/flightCourse.js).
//     Una nota fuera de un tramo de vuelo, que se solapa con la anterior o que
//     sigue tras el portal de salida se descarta con aviso.
// Un modo desconocido ya NO se descarta: el tramo se jugaría con otras reglas y
// sería otro nivel (o uno imposible). Un chart así lanza ChartError.
//
// Formato 5 (Ola 6c)
// ------------------
// Activadores: obstáculos de un kind con `trigger` (el anillo de salto, RING_JUMP)
// que no se chocan y cambian lo que hace una pulsación mientras el Dino los
// atraviesa. Cambia la semántica: un cliente de formato 4 descartaría el aro por
// kind desconocido y el obstáculo que lo acompaña sería imposible de salvar, así
// que sube la versión mayor y ese cliente se niega a cargarlo. Los efectos nuevos
// (`fx`: build, break, key) no cambian la semántica: un cliente que no los conoce
// los ignora.

//
// Formato 6 (T13)
// ---------------
// El modo `charge` (embestida) y sus muros (WALL…): obstáculos que se ROMPEN pulsando en
// el golpe en vez de esquivarse. El tramo puede llegar hasta el final de la canción, sin
// portal de salida. Un cliente de formato 5 no conoce el modo y ya se negaría a cargarlo;
// la versión sube para que lo diga por lo que es.
//
// Formato 7 (T16)
// ---------------
// El modo `echo` (duelo de ecos) y sus rocas (SHARD…): obstáculos que se DEVUELVEN
// pulsando en el golpe. Cada uno lleva `call`, el instante en que el gigante tocó ese golpe
// una frase antes; es solo lo que se enseña y se oye. Una roca sin `call`, o con uno que
// no va antes que ella, se juega igual: aparece sin llamada, con aviso.

import { OBSTACLE_KIND } from '../config.js';
import { isMovementMode } from '../systems/modes/index.js';
import { createModeTimeline } from '../systems/modeTimeline.js';
import { FLY_MARGIN_RANGE } from '../systems/flightCourse.js';

/** Versión mayor del formato que este cliente sabe interpretar (y la que genera). */
export const CHART_FORMAT_VERSION = 7;

/**
 * Versión del algoritmo de charting de este cliente. Súbela cuando cambie
 * cualquier cosa que altere los eventos generados para la misma entrada:
 * así los charts cacheados o persistidos con una versión anterior se detectan
 * como obsoletos en lugar de mezclarse con los nuevos.
 *
 * 3: charter musical (Ola 5). 4: marchas de velocidad hacia el clímax, en la
 * anacrusa, y validación también para quien juega con la vista (afinado de
 * velocidad). 5: modos de movimiento con portales (antigravedad) y progresión de
 * velocidad más marcada (Ola 6a). 6: reparto de modos por el carácter de cada
 * tramo, cada modo una vez como mucho, y vuelo con notas mantenidas (Ola 6b).
 * 7: tramos en los cambios que se oyen (songChanges.js), clímax desde su drop y
 * modos que entran y salen con la música (tras el playtest de la 6b). 8: más
 * densidad, menos silencios de juego, más velocidad y techo por dificultad (la
 * dificultad que se siente, tras el mismo playtest). 9: acciones fuera del pulso
 * solo sobre golpes que suenan (con semicorcheas, groove del tramo y cambios de
 * acorde) y acentos con variantes que exigen precisión (hileras de cactus,
 * cristales afilados), calibrados con un jugador de referencia (tras el segundo
 * playtest de la dificultad). 10: progresión de velocidad más marcada en Normal,
 * Difícil y Extremo (marcha y nivel del arco más pronunciados, base y techo de
 * cada dificultad más altos); medido: no reduce por sí sola lo que supera el
 * jugador de referencia (el margen de un acento se recalcula contra la velocidad
 * de cada instante), así que sube el ritmo y baja el tiempo de lectura sin ser,
 * todavía, el ajuste de exigencia que pidió el segundo playtest. 11: anillos de
 * salto (un segundo salto en el aire sobre el golpe que sigue a un salto), vuelo
 * en frases encadenadas por el aire con la altura de la melodía (validado con un
 * jugador que corrige mirando el túnel) y efectos del plan (subida a un drop,
 * break, cambio de tonalidad) (Ola 6c). 12: la exigencia llega también a las
 * canciones cortas — hileras de cactus hasta 408 px (a 1000 px/s la de 328
 * perdonaba ±82 ms) y último escalón que cierra las aperturas del acento hasta
 * el margen mínimo de la dificultad, nunca por debajo (Ola 6c, calibración).
 * 13: la partida empieza con la música — el relleno de silencios de juego
 * cuenta también el principio (el tutorial llega con los primeros compases y el
 * reposo que abre una canción se rellena como la calma); antes una canción que
 * abría con un reposo largo dejaba el nivel vacío hasta que acababa (playtest de
 * One Day, T02.6: primera acción en el segundo 35). 14: colisiones que se ven —
 * el Dino de pie ya no choca por el hueco sobre su lomo y el ptero, el grupo de
 * cactus y los cristales chocan por su dibujo, no por la caja que lo envuelve
 * (playtest de Oct 2026: se moría sin tocarse). Los márgenes de esos obstáculos
 * crecen un poco y el charter los vuelve a medir. 15: la exigencia no depende
 * del gesto — se mide con un jugador con práctica (±30 ms, que mantiene el salto
 * donde le conviene) y la ponen sobre todo acentos de DOS lados: el paso de
 * medusa al correr y la pinza de cristales en antigravedad, que castigan igual
 * pulsar pronto que tarde, se mantenga o no (tercer playtest de la dificultad:
 * "el Extremo lo pasé al segundo intento"; una hilera, mantenida, solo castigaba
 * llegar tarde). Márgenes medidos sobre el rastro del salto (trackMargins.js) y
 * exigencia de lo que no son acentos sumada acción a acción. 16: en el primer
 * minuto pasan cosas distintas (T11.2, figurePlan.js) — cada dificultad estrena sus
 * figuras en él, con los cambios de la canción, y ninguna racha de saltos iguales
 * pasa de un tope; y un modo se busca antes en la primera mitad (modePlan.js,
 * `earlyBonus`). Playtest de dic 2026: "un cactus y un pájaro nomás" (One Day eran
 * 71 saltos seguidos). Ni la densidad ni la exigencia cambian. 17: la embestida (T13):
 * en el tramo más a golpes y más grande de la canción el Dino va montado en un mamut,
 * más deprisa, y rompe un muro en cada golpe. La tienen todas las dificultades (es el
 * primer modo de Relajado), puede ser el clímax y puede acabar con la canción. 18: el
 * duelo de ecos (T16): donde la canción repite un ritmo de una frase a otra, un gigante lo
 * toca y hay que devolvérselo (echoCharter.js). De Fácil en adelante, y nunca el clímax. 19: tras un salto o un doble
 * salto da tiempo a pisar antes de agacharse (patterns.js, PAIR_GAP): caer antes con ↓ en
 * el aire ayuda, pero ningún nivel lo exige.
 */
export const CHARTER_VERSION = 19;
export const CHARTER_NAME = 'daino-charter';

/** Techo defensivo de eventos: ~20 min de canción a 16 eventos/s. */
export const MAX_EVENTS = 20_000;

/** Techo de beats (~20 min a 250 BPM) y de cambios de velocidad. */
export const MAX_BEATS = 30_000;
export const MAX_SPEED_CHANGES = 400;

/** Rango sensato de velocidad de mundo. Fuera de esto no es un chart jugable. */
const SPEED_RANGE = Object.freeze({ min: 50, max: 2000 });

/** Rampa máxima de un cambio de velocidad. */
const MAX_RAMP_S = 10;

/** Precisión de serialización del tiempo: 1 ms es inferior a un frame. */
const TIME_DECIMALS = 3;

/**
 * @typedef {Object} ChartEvent
 * @property {number} t     Segundos de canción en los que el jugador actúa.
 * @property {string} type  'obstacle', 'section', 'fx'; otros se conservan sin interpretar.
 * @property {string} [kind] Clave de OBSTACLE_KIND cuando `type === 'obstacle'`.
 * @property {number} [call] En las rocas de un duelo: cuándo la tocó el gigante.
 */

/**
 * @typedef {Object} Chart
 * @property {number} formatVersion
 * @property {{ name: string, version: number }} charter
 * @property {number} seed
 * @property {{ sha256: string|null, durationSec: number, sampleRate: number }} audio
 * @property {{ bpm: number, bpmConfidence: number, beatPeriodS: number, beats: number[], downbeats: number[] }} music
 * @property {{ level: number, requested: 'auto'|number, ceiling: number|null } | null} difficulty
 * @property {{ speedPxS: number, speedChanges: Array<{ t: number, speedPxS: number, rampS: number }> }} world
 * @property {ChartEvent[]} events  Ordenados por `t` ascendente.
 */

export class ChartError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ChartError';
    }
}

/**
 * Valida y normaliza un chart de origen no confiable (red, caché, otro
 * generador). Nunca muta la entrada.
 *
 * Los errores estructurales (versión desconocida, duración inválida, nada que
 * jugar) lanzan `ChartError`: no hay forma segura de jugar ese chart. Los
 * problemas recuperables (un evento con `kind` desconocido) se reportan en
 * `warnings` y el evento se descarta.
 *
 * @param {unknown} raw
 * @returns {{ chart: Chart, warnings: string[] }}
 */
export function normalizeChart(raw) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new ChartError('El chart no es un objeto.');
    }
    const warnings = [];

    const formatVersion = raw.formatVersion;
    if (!Number.isInteger(formatVersion) || formatVersion < 1) {
        throw new ChartError(`formatVersion inválido: ${String(formatVersion)}.`);
    }
    if (formatVersion > CHART_FORMAT_VERSION) {
        // Una versión MAYOR cambia la semántica: interpretarla a ciegas podría
        // desincronizar el nivel sin que nadie lo note. Mejor fallar claro.
        throw new ChartError(`Chart de formato ${formatVersion}; este cliente solo entiende hasta ${CHART_FORMAT_VERSION}.`);
    }

    const durationSec = raw.audio?.durationSec;
    if (!isFiniteNumber(durationSec) || durationSec <= 0) {
        throw new ChartError('audio.durationSec debe ser un número positivo.');
    }

    const speedPxS = raw.world?.speedPxS;
    if (!isFiniteNumber(speedPxS) || speedPxS < SPEED_RANGE.min || speedPxS > SPEED_RANGE.max) {
        throw new ChartError(`world.speedPxS fuera de rango: ${String(speedPxS)}.`);
    }

    if (!Array.isArray(raw.events)) {
        throw new ChartError('events debe ser un array.');
    }
    if (raw.events.length > MAX_EVENTS) {
        throw new ChartError(`Demasiados eventos (${raw.events.length} > ${MAX_EVENTS}).`);
    }

    let events = [];
    let droppedKinds = 0;
    let droppedMalformed = 0;
    let clampedMargins = 0;
    let lostCalls = 0;
    for (const e of raw.events) {
        if (e === null || typeof e !== 'object' || !isFiniteNumber(e.t) || typeof e.type !== 'string') {
            droppedMalformed++;
            continue;
        }
        if (e.t < 0 || e.t > durationSec) {
            droppedMalformed++;
            continue;
        }
        if (e.type === 'obstacle') {
            if (typeof e.kind !== 'string' || OBSTACLE_KIND[e.kind] === undefined) {
                droppedKinds++;
                continue;
            }
            const obstacle = { t: e.t, type: 'obstacle', kind: e.kind };
            if (OBSTACLE_KIND[e.kind].timed === true) {
                if (isFiniteNumber(e.call) && e.call >= 0 && e.call < e.t) obstacle.call = e.call;
                else lostCalls++;
            }
            events.push(obstacle);
        } else if (e.type === 'mode') {
            if (!isMovementMode(e.mode)) {
                throw new ChartError(`Modo de movimiento desconocido en t=${e.t}: ${String(e.mode)}.`);
            }
            const mode = { t: e.t, type: 'mode', mode: e.mode };
            if (e.mode === 'fly' && e.margin !== undefined) {
                if (!isFiniteNumber(e.margin)) {
                    droppedMalformed++;
                    continue;
                }
                const margin = Math.min(FLY_MARGIN_RANGE.max, Math.max(FLY_MARGIN_RANGE.min, e.margin));
                if (margin !== e.margin) clampedMargins++;
                mode.margin = margin;
            }
            events.push(mode);
        } else if (e.type === 'hold') {
            if (!isFiniteNumber(e.until) || e.until <= e.t || e.until > durationSec) {
                droppedMalformed++;
                continue;
            }
            events.push({ t: e.t, type: 'hold', until: e.until });
        } else {
            // Tipo futuro: se conserva tal cual (copia superficial) para no
            // perder información si este chart se reenvía o se reguarda.
            events.push({ ...e });
        }
    }
    if (droppedKinds > 0) warnings.push(`${droppedKinds} obstáculo(s) de tipo desconocido descartados.`);
    if (droppedMalformed > 0) warnings.push(`${droppedMalformed} evento(s) mal formados descartados.`);
    if (lostCalls > 0) warnings.push(`${lostCalls} roca(s) de un duelo sin su llamada.`);
    if (clampedMargins > 0) warnings.push(`${clampedMargins} holgura(s) de túnel fuera de rango ajustadas.`);

    // Orden estable por t: `Array.prototype.sort` es estable desde ES2019,
    // así que eventos simultáneos conservan su orden relativo.
    events.sort((a, b) => a.t - b.t);

    // Cada obstáculo pertenece a un modo: fuera de él no se puede superar.
    const modes = createModeTimeline(events);
    const inMode = events.filter((e) => e.type !== 'obstacle' || (OBSTACLE_KIND[e.kind].mode ?? 'run') === modes.modeAt(e.t));
    if (inMode.length < events.length) {
        warnings.push(`${events.length - inMode.length} obstáculo(s) fuera de su modo de movimiento descartados.`);
        events = inMode;
    }
    const holdsOk = validHolds(events, modes);
    if (holdsOk.length < events.length) {
        warnings.push(`${events.length - holdsOk.length} nota(s) mantenida(s) fuera de un tramo de vuelo o solapadas descartadas.`);
        events = holdsOk;
    }

    const bpm = isFiniteNumber(raw.music?.bpm) && raw.music.bpm > 0 ? raw.music.bpm : 120;
    const beatPeriodS = isFiniteNumber(raw.music?.beatPeriodS) && raw.music.beatPeriodS > 0
        ? raw.music.beatPeriodS
        : 60 / bpm;

    // Formato 2. Todo opcional: un chart sin estos campos se juega como uno de
    // formato 1. Lo mal formado se descarta entero con aviso (un pulso o un
    // perfil de velocidad a medias es peor que ninguno).
    const beats = timeList(raw.music?.beats, durationSec, 'music.beats', warnings);
    const downbeats = timeList(raw.music?.downbeats, durationSec, 'music.downbeats', warnings);
    const speedChanges = speedChangeList(raw.world?.speedChanges, durationSec, warnings);
    const difficulty = difficultyInfo(raw.difficulty);

    const sha = raw.audio?.sha256;
    const chart = {
        formatVersion,
        charter: {
            name: typeof raw.charter?.name === 'string' ? raw.charter.name : 'unknown',
            version: Number.isInteger(raw.charter?.version) ? raw.charter.version : 0,
        },
        seed: Number.isInteger(raw.seed) ? raw.seed : 0,
        audio: {
            sha256: typeof sha === 'string' && /^[0-9a-f]{64}$/.test(sha) ? sha : null,
            durationSec,
            sampleRate: isFiniteNumber(raw.audio?.sampleRate) ? raw.audio.sampleRate : 44100,
        },
        music: {
            bpm,
            bpmConfidence: isFiniteNumber(raw.music?.bpmConfidence) ? raw.music.bpmConfidence : 0,
            beatPeriodS,
            beats,
            downbeats,
        },
        difficulty,
        world: { speedPxS, speedChanges },
        events,
    };

    return { chart, warnings };
}

/** Lista de instantes estrictamente creciente dentro de la canción, o [] con aviso. */
/**
 * Eventos sin las notas mantenidas que no se pueden jugar: fuera de un tramo de
 * vuelo, terminando tras su portal de salida o empezando antes de que acabe la
 * anterior. Los eventos llegan ordenados por t.
 */
function validHolds(events, modes) {
    const flights = modes.segmentsOf('fly');
    let lastUntil = -Infinity;
    return events.filter((e) => {
        if (e.type !== 'hold') return true;
        const span = flights.find((s) => e.t >= s.t0 && e.t < s.t1);
        if (span === undefined || e.until > span.t1 || e.t < lastUntil) return false;
        lastUntil = e.until;
        return true;
    });
}

function timeList(raw, durationSec, name, warnings) {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw) || raw.length > MAX_BEATS) {
        warnings.push(`${name} descartado: no es una lista acotada.`);
        return [];
    }
    let prev = -Infinity;
    for (const t of raw) {
        if (!isFiniteNumber(t) || t < 0 || t > durationSec + 0.001 || t <= prev) {
            warnings.push(`${name} descartado: instantes fuera de la canción o desordenados.`);
            return [];
        }
        prev = t;
    }
    return raw.slice();
}

function speedChangeList(raw, durationSec, warnings) {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw) || raw.length > MAX_SPEED_CHANGES) {
        warnings.push('world.speedChanges descartado: no es una lista acotada.');
        return [];
    }
    const out = [];
    let prev = -Infinity;
    for (const c of raw) {
        const ok = c !== null && typeof c === 'object'
            && isFiniteNumber(c.t) && c.t >= 0 && c.t <= durationSec && c.t >= prev
            && isFiniteNumber(c.speedPxS) && c.speedPxS >= SPEED_RANGE.min && c.speedPxS <= SPEED_RANGE.max
            && (c.rampS === undefined || (isFiniteNumber(c.rampS) && c.rampS >= 0 && c.rampS <= MAX_RAMP_S));
        if (!ok) {
            // A velocidad equivocada los obstáculos siguen cruzando en su
            // instante, pero el nivel validado era otro: mejor ninguno.
            warnings.push('world.speedChanges descartado: cambio de velocidad inválido.');
            return [];
        }
        out.push({ t: c.t, speedPxS: c.speedPxS, rampS: c.rampS ?? 0 });
        prev = c.t;
    }
    return out;
}

function difficultyInfo(raw) {
    if (raw === null || typeof raw !== 'object') return null;
    const level = Number.isInteger(raw.level) && raw.level >= 1 && raw.level <= 5 ? raw.level : null;
    if (level === null) return null;
    const requested = raw.requested === 'auto' || (Number.isInteger(raw.requested) && raw.requested >= 1 && raw.requested <= 5)
        ? raw.requested
        : 'auto';
    const ceiling = Number.isInteger(raw.ceiling) && raw.ceiling >= 1 && raw.ceiling <= 5 ? raw.ceiling : null;
    return { level, requested, ceiling };
}

/**
 * Forma serializable y compacta de un chart: tiempos redondeados a 1 ms.
 *
 * Los tiempos crudos son fracciones del hop del análisis (`i / 86.13…`) y se
 * serializan con 17 dígitos significativos — casi un tercio del payload era
 * ruido por debajo de la resolución de un frame.
 *
 * @param {Chart} chart
 * @returns {Chart}
 */
export function compactChart(chart) {
    const out = {
        ...chart,
        audio: { ...chart.audio, durationSec: round(chart.audio.durationSec, TIME_DECIMALS) },
        music: {
            bpm: round(chart.music.bpm, 3),
            bpmConfidence: round(chart.music.bpmConfidence, 3),
            beatPeriodS: round(chart.music.beatPeriodS, 5),
        },
        world: { speedPxS: round(chart.world.speedPxS, 2) },
        events: chart.events.map((e) => ({ ...e, t: round(e.t, TIME_DECIMALS) })),
    };
    if (chart.music.beats?.length > 0) out.music.beats = chart.music.beats.map((t) => round(t, TIME_DECIMALS));
    if (chart.music.downbeats?.length > 0) out.music.downbeats = chart.music.downbeats.map((t) => round(t, TIME_DECIMALS));
    if (chart.world.speedChanges?.length > 0) {
        out.world.speedChanges = chart.world.speedChanges.map((c) => ({
            t: round(c.t, TIME_DECIMALS),
            speedPxS: round(c.speedPxS, 2),
            rampS: round(c.rampS ?? 0, TIME_DECIMALS),
        }));
    }
    if (chart.difficulty === null || chart.difficulty === undefined) delete out.difficulty;
    return out;
}

/** Eventos de estructura del chart (`section`), en orden. */
export function sectionEvents(chart) {
    return chart.events.filter((e) => e.type === 'section' && isFiniteNumber(e.level));
}

/** Solo los eventos jugables de obstáculo, en orden. */
export function obstacleEvents(chart) {
    return chart.events.filter((e) => e.type === 'obstacle');
}

/**
 * Deriva una seed de 32 bits estable a partir del hash del audio.
 *
 * Un mismo archivo produce siempre el mismo nivel — en cualquier navegador, al
 * rejugarlo y al publicarlo. Así un "probar mi canción" que se publica después
 * conserva exactamente el chart con el que se probó, y reintentar un nivel
 * permite aprenderlo en vez de enfrentarse a otro distinto cada vez.
 *
 * @param {string} sha256Hex
 * @returns {number} int32
 */
export function seedFromSha256(sha256Hex) {
    return Number.parseInt(sha256Hex.slice(0, 8), 16) | 0;
}

function isFiniteNumber(v) {
    return typeof v === 'number' && Number.isFinite(v);
}

function round(v, decimals) {
    const f = 10 ** decimals;
    return Math.round(v * f) / f;
}
