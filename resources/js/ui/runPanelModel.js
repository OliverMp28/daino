// Modelo del panel de partida: pausa y resultados (reintentos, Sep 2026).
//
// Antes, al chocar, un "GAME OVER" de medio segundo y vuelta al menú: para
// reintentar había que pulsar JUGAR y buscar la canción otra vez. Ahora la
// partida termina en un panel sobre la escena congelada (donde caíste, como en
// Geometry Dash) con REINTENTAR como acción principal —una tecla o un toque, sin
// cargar nada—, lo lejos que llegaste en el mapa de la canción, tu marca y el
// número de intento. La pausa usa el mismo panel con Reanudar delante.
//
// Modo práctica (T11.1, T22.4): «Practicar» está siempre, y abre dónde (practicePanel.js).
// Una partida de práctica no deja marca, así que su panel no habla de puntos, récords ni
// intentos: su acción principal es repetir el tramo y, al llegar al final, jugar el nivel
// de verdad.
//
// Aquí se decide QUÉ enseña (textos, acciones, teclas, la marca); la vista
// (`runPanel.js`) solo lo pinta. Puro: se prueba en Node.

import { formatDuration, formatPoints } from './catalogModel.js';
import { perfStat } from './perfModel.js';

export const RUN_ACTION = Object.freeze({
    RESUME: 'resume',
    RETRY: 'retry',
    /** Elegir qué trozo se practica. */
    PRACTICE: 'practice',
    /** El mismo tramo, otra vez. */
    REPEAT: 'repeat',
    /** Retar a alguien con la mejor carrera o, corriendo ya un reto, verlo (T20). */
    DARE: 'dare',
    CHALLENGE: 'challenge',
    LEVELS: 'levels',
    MENU: 'menu',
});

/** Lo que se puede corregir para la próxima, dicho donde hay tiempo de leerlo (T22.7). */
const HABIT_NOTE = Object.freeze({
    early: 'Sueles pulsar un poco pronto.',
    late: 'Sueles pulsar un poco tarde.',
});

/**
 * @typedef {Object} RunInfo
 * @property {'pause' | 'results'} mode
 * @property {'win' | 'collision'} [kind]      Solo en resultados.
 * @property {number} percentage               0-100: lo jugado (pausa) o lo alcanzado.
 * @property {number} points
 * @property {number} reachedSec
 * @property {number} durationSec
 * @property {number} attempt
 * @property {{ points: number, percentage: number } | null} [previousBest]  Marca ANTES de esta partida.
 * @property {string} title
 * @property {Array<{ t: number, level?: number, climax?: boolean }>} [sections]
 * @property {boolean} [rotate]                Móvil en vertical: sugerir girarlo.
 * @property {boolean} [guest]                 Dentro del portal sin cuenta (VOUT_GUEST).
 * @property {number | null} [checkpointSec]   En práctica, desde dónde se repetiría (systems/checkpoints.js).
 * @property {boolean} [practice]              La partida es de práctica.
 * @property {number | null} [bumps]           Practicando «sin choques», cuántos habrían sido.
 * @property {boolean} [counts]                `false`: no deja marca (práctica, o "Sin colisiones").
 * @property {{ hits: number, cleared: number } | null} [onBeat]
 *           Obstáculos superados y cuántos de ellos en el golpe (systems/scoring.js).
 * @property {'early' | 'late' | null} [habit]  Hacia dónde se va al pulsar, si se nota (systems/timingLog.js).
 * @property {{ had: number, found: number } | null} [fossils]
 *           Fósiles del nivel (máscaras, systems/fossils.js): los de antes y los de esta partida.
 * @property {{ total: number | null, signedIn: boolean } | null} [ending]  Ha llegado al final de La primera canción (T21.4).
 * @property {{ id: string, label: string } | { call: { id: string, got: number, of: number } } | null} [reward]   Ropa que se
 *           acaba de conseguir, o a quién se acaba de contestar (T18, assets/kin.js).
 * @property {boolean} [dare]                  Se puede retar con este nivel: está publicado (T20).
 * @property {boolean} [inChallenge]           Se juega un reto, también al practicar: se sale a él.
 * @property {ReturnType<typeof import('./challengeModel.js').resultView> | null} [challenge]
 *           Cómo ha quedado la carrera frente a su rival.
 * @property {boolean} [nameless]              En un reto, quien juega no tiene cuenta ni se ha puesto nombre.
 * @property {{ label: string, text: string } | null} [lesson]
 *           Por qué se chocó, si es algo que se aprende y aún toca explicarlo.
 * @property {{ presses: number, biasMs: number, sigmaMs: number } | null} [timing]
 *           Precisión de las pulsaciones de la partida (systems/timingLog.js); solo en desarrollo.
 * @property {object | null} [perf]
 *           Rendimiento del intento (`engine.getPerf()`); en desarrollo o con `?perf=1`.
 */

/**
 * @param {RunInfo} run
 */
export function runPanelView(run) {
    const pct = clampPct(run.percentage);
    const prev = run.previousBest ?? null;
    const prevPct = prev === null ? 0 : clampPct(prev.percentage);
    const results = run.mode === 'results';
    const win = results && run.kind === 'win';
    // Récord = superar una marca que ya había (la primera partida no "bate" nada).
    const practice = run.practice === true;
    const counts = run.counts !== false && !practice;
    const newBest = results && counts && prevPct > 0 && pct > prevPct;

    // El porcentaje es el protagonista; el rótulo solo lo introduce.
    let tone = 'pause';
    let heading = 'Pausa';
    if (win) {
        tone = 'win';
        heading = practice ? '¡Llegaste al final!' : run.ending ? 'Otra vez cinco' : '¡Nivel superado!';
    } else if (results) {
        tone = newBest ? 'record' : 'fail';
        heading = newBest ? '¡Nuevo récord!' : 'Llegaste al';
    }

    /** @type {string | null} */
    let note = null;
    if (run.rotate) {
        note = 'Gira el móvil: Daino se juega en horizontal.';
    } else if (practice) {
        if (win && run.bumps > 0) note = `Te habrías chocado ${run.bumps} ${run.bumps === 1 ? 'vez' : 'veces'}.`;
        else if (win) note = Number.isFinite(run.bumps) ? '¡Sin un solo choque! Ahora, de verdad.' : 'Ya lo conoces entero. Ahora, de principio a fin.';
        else note = 'En práctica no se guarda la marca.';
    } else if (results && !counts) {
        note = 'Sin colisiones: esta partida no deja marca.';
    } else if (win && run.ending) {
        note = endingText(run.ending);
    } else if (win) {
        // Completado ya, lo que queda por mejorar son los puntos.
        if (prevPct < 100) note = 'Primera vez que lo completas.';
        else if (run.points > (prev?.points ?? 0)) note = `Superas tus ${formatPoints(prev?.points ?? 0)} puntos.`;
        else if (run.habit) note = HABIT_NOTE[run.habit];
    } else if (results) {
        const inClimax = sectionAt(run.sections ?? [], run.reachedSec)?.climax === true;
        if (newBest) note = `Superas tu marca del ${prevPct} %.`;
        else if (pct >= 90) note = '¡Te faltaba muy poco!';
        else if (run.habit) note = HABIT_NOTE[run.habit];
        else if (inClimax) note = 'Caíste en pleno clímax.';
        else if (prevPct > 0) note = `Tu mejor marca: ${prevPct} %.`;
    }

    // Por qué se chocó (T14) es lo único que hay que leer: sin otra frase al lado.
    const lesson = results && !win ? (run.lesson ?? null) : null;
    if (lesson !== null && !newBest && !run.rotate && counts) note = null;

    // En un reto, lo que cuenta es cómo se queda frente a los demás, y va en su recuadro.
    if (run.challenge && !run.rotate) note = null;

    // Invitado del portal (VOUT_GUEST): su marca se queda en este navegador. Se le
    // dice cuando hay algo que guardar (la primera marca, una mejor o completarlo),
    // no en cada caída. El botón "Entrar" lo pone el portal encima del juego.
    const firstMark = prevPct === 0 && pct > 0;
    // Si ya hay dos cosas que contar, el nombre espera al intento siguiente.
    const askName = results && run.challenge != null && run.challenge.rank > 0 && run.nameless === true && !(lesson !== null && run.reward != null);
    const signInHint = !askName && results && counts && run.guest === true && (firstMark || pct > prevPct || (win && prevPct < 100))
        ? 'Guardado solo en este navegador. Entra con tu cuenta de Vout para guardar tus récords y salir en el ranking.'
        : null;

    // En práctica, repetir el tramo es lo de siempre (Espacio) y volver al principio es
    // jugarlo entero y de verdad (R). Practicar otro trozo, siempre en la misma tecla (P).
    // El rótulo del botón principal va en letra grande: hasta unos 14 caracteres.
    const keepPractising = practice && !win;
    let primary;
    if (!results) primary = { action: RUN_ACTION.RESUME, label: 'Reanudar', key: 'Esc' };
    else if (keepPractising) primary = { action: RUN_ACTION.REPEAT, label: 'Repetir', key: 'Espacio' };
    else primary = { action: RUN_ACTION.RETRY, label: practice ? 'Jugar entero' : (win ? 'Otra vez' : 'Reintentar'), key: 'Espacio' };

    const secondary = [];
    if (!results || keepPractising) {
        secondary.push({ action: RUN_ACTION.RETRY, label: practice ? 'Jugar entero' : 'Reintentar', key: 'R' });
    }
    secondary.push({ action: RUN_ACTION.PRACTICE, label: practice ? 'Otro tramo' : 'Practicar', key: 'P' });
    if (results && !practice && run.dare === true && run.inChallenge !== true) secondary.push({ action: RUN_ACTION.DARE, label: 'Retar', key: null });
    // En un reto, salir es volver a su tabla; el catálogo queda detrás de ella.
    const exit = run.inChallenge === true ? { action: RUN_ACTION.CHALLENGE, label: 'El reto' } : { action: RUN_ACTION.LEVELS, label: 'Niveles' };
    secondary.push({ ...exit, key: results ? 'Esc' : null }, { action: RUN_ACTION.MENU, label: 'Menú', key: null });

    return {
        mode: run.mode,
        tone,
        heading,
        title: run.title ?? '',
        percentage: pct,
        percentLabel: `${pct} %`,
        newBest,
        note,
        /** Lo primero que se lee tras chocar con algo que no se conoce (T14). */
        lesson,
        reward: results ? (run.reward ?? null) : null,
        challenge: results ? (run.challenge ?? null) : null,
        /** Ya está en la tabla del reto, y nadie sabe quién es: se le pide un nombre (T20.9). */
        askName,
        exit: exit.action,
        signInHint,
        /** Móvil en vertical: el panel ofrece ponerlo en horizontal (ui/screenLock.js). */
        rotate: run.rotate === true,
        bar: {
            fill: pct / 100,
            best: prevPct > 0 && prevPct < 100 ? prevPct / 100 : null,
            /** En práctica, desde dónde se repite. */
            checkpoint: keepPractising && Number.isFinite(run.checkpointSec) && run.durationSec > 0 ? Math.min(1, run.checkpointSec / run.durationSec) : null,
            segments: roadSegments(run.sections ?? [], run.durationSec),
        },
        stats: [
            ...(practice ? [] : [{ label: 'Puntos', value: formatPoints(run.points) }]),
            // De dónde salen: cuánto de lo superado fue justo en el golpe.
            ...(results && run.onBeat?.cleared > 0 ? [{ label: 'A ritmo', value: `${run.onBeat.hits} de ${run.onBeat.cleared}` }] : []),
            ...(results && run.fossils ? [{ label: 'Fósiles', value: '', fossils: run.fossils }] : []),
            { label: 'Tiempo', value: `${formatDuration(run.reachedSec)} / ${formatDuration(run.durationSec)}` },
            ...(practice ? [] : [{ label: 'Intento', value: String(Math.max(1, Math.floor(run.attempt || 1))) }]),
            ...(run.timing ? [{ label: 'Precisión', value: `±${run.timing.sigmaMs} ms (${run.timing.biasMs >= 0 ? '+' : ''}${run.timing.biasMs})` }] : []),
            ...(perfStat(run.perf) ? [perfStat(run.perf)] : []),
        ],
        primary,
        secondary,
        /** Solo tras chocar: el interruptor de reintento automático (estilo Geometry Dash). */
        offerAutoRetry: results && !win,
    };
}

/**
 * El final de La primera canción (T21.4): lo que queda dicho, y de quién son los Dinos que había
 * junto al fuego. Nunca se dice que hay alguien si no lo hay.
 *
 * @param {{ total: number | null, signedIn: boolean }} ending  `total`: cuántas personas habían
 *        llegado antes; null, no se sabe (sin conexión).
 */
export function endingText({ total, signedIn }) {
    const lore = 'Desde entonces, el tiempo solo corre mientras suena una canción.';
    const mine = signedIn ? 'El tuyo se queda allí, para quien venga detrás.' : 'Juégalo con tu cuenta y el tuyo se quedará allí, para quien venga detrás.';
    if (total === null) return lore;
    if (total === 0) return `${lore} Nadie había llegado antes a ese fuego. ${mine}`;
    return `${lore} ${total === 1 ? 'El Dino que esperaba junto al fuego es de otra persona que también los encontró' : `Los Dinos que esperaban junto al fuego son de otras personas que también los encontraron: ya van ${total.toLocaleString('es-ES')}`}. ${mine}`;
}

/**
 * Qué acción dispara una tecla en el panel. `null` = la tecla hace lo suyo
 * (Tab, Enter sobre un botón con el foco…).
 *
 * @param {'pause' | 'results'} mode
 * @param {{ key: string, code?: string, repeat?: boolean }} ev
 * @param {{ focusedSecondary?: boolean, primary?: string, exit?: string }} [ctx]
 *        `focusedSecondary`: el foco está en un botón que no es el principal; Espacio
 *        y Enter lo pulsan a él. `primary`: la acción principal del panel, la de
 *        Espacio y Enter (reintentar si no se dice). `exit`: la de Esc en los resultados
 *        (el catálogo si no se dice).
 */
export function keyAction(mode, ev, ctx = {}) {
    if (ev.repeat) return null;
    const code = ev.code ?? '';
    if (code === 'KeyR') return RUN_ACTION.RETRY;
    if (code === 'KeyP') return RUN_ACTION.PRACTICE;
    if (ev.key === 'Escape') return mode === 'pause' ? RUN_ACTION.RESUME : ctx.exit ?? RUN_ACTION.LEVELS;
    if (mode === 'results' && !ctx.focusedSecondary && (code === 'Space' || code === 'ArrowUp' || ev.key === 'Enter')) {
        return ctx.primary ?? RUN_ACTION.RETRY;
    }
    return null;
}

/**
 * Número de intento de un nivel en esta visita (como el "Attempt N" de Geometry
 * Dash). En memoria: se cuenta lo que se reintenta ahora, no un histórico.
 */
export function createAttemptCounter() {
    const counts = new Map();
    return {
        /** @param {string} key  Id del nivel o hash del audio. */
        next(key) {
            const n = (counts.get(key) ?? 0) + 1;
            counts.set(key, n);
            return n;
        },
        peek(key) {
            return counts.get(key) ?? 0;
        },
    };
}

function clampPct(v) {
    return Math.min(100, Math.max(0, Math.round(Number(v) || 0)));
}

function sectionAt(sections, t) {
    let found = null;
    for (const s of sections) {
        if (s.t <= t) found = s;
        else break;
    }
    return found;
}

/** Tramos de la canción como fracciones [0,1] para el mapa de la barra. */
function roadSegments(sections, durationSec) {
    if (!(durationSec > 0)) return [];
    const out = [];
    for (let i = 0; i < sections.length; i++) {
        const from = Math.max(0, sections[i].t / durationSec);
        const to = Math.min(1, (sections[i + 1]?.t ?? durationSec) / durationSec);
        if (to <= from) continue;
        out.push({ from, to, level: sections[i].level ?? 0, climax: sections[i].climax === true });
    }
    return out;
}
