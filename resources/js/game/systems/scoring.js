// Puntos de una partida (T09, doc 10).
//
// Hasta el charter 15 los puntos eran segundos × 100: quien caía en el mismo cactus
// sacaba casi lo mismo (5948 y 5932 en One Day), y dos marcas ajenas casi iguales
// a la tuya parecían la tuya. Ahora un punto dice CÓMO se juega:
//
//   - cada acción superada (un obstáculo que pasa, una nota del vuelo que termina),
//     `action` puntos;
//   - pulsar EN el golpe, `precisionMin` más, hasta `precision` si se clava. Es la
//     misma ventana que el destello a los pies del Dino (ON_BEAT): lo que se ve
//     brillar es lo que suma.
//
// Hasta dónde llegaste lo sigue diciendo el porcentaje. Los puntos de precisión
// se cobran al superar la acción: pulsar bien y chocar no suma.
//
// El máximo de un nivel sale de su chart y el servidor lo calcula por su cuenta
// (app/Services/Scoring.php) para no aceptar más. Cambiar cualquier regla cambia lo
// que vale una marca guardada: sube SCORE_VERSION en los DOS sitios y reinicia las
// marcas con una migración.
//
// Puro: sin Pixi ni audio.

import { DINO_SIZE, OBSTACLE_KIND, ON_BEAT, PHYSICS_STEP_S } from '../config.js';
import { actionLeadS } from './physics.js';

/** Escala de los puntos: viaja con cada marca, y el servidor rechaza las de otra. */
export const SCORE_VERSION = 2;

export const SCORE_RULES = Object.freeze({
    /** Superar una acción. */
    action: 100,
    /** Lo que suma pulsar dentro de la ventana del golpe: justo en el borde, y clavado. */
    precisionMin: 50,
    precision: 100,
});

/**
 * @typedef {Object} ScoreTarget
 * @property {number} t           Instante de la acción.
 * @property {string} action      'jump' | 'duck' | 'flip' | 'charge' | 'echo' | 'hold'.
 * @property {number} doneAt      Instante en que ya se ha superado: su obstáculo ha pasado entero (o la nota termina).
 */

/**
 * Las acciones de un nivel, en orden. Un anillo no es una acción aparte: la cuenta
 * el obstáculo que salta.
 *
 * @param {{ events: Array<{ t: number, type: string, kind?: string, until?: number }> }} chart
 * @param {{ speedAt: (t: number) => number }} speed
 * @returns {ScoreTarget[]}
 */
export function scoreTargets(chart, speed) {
    const out = [];
    for (const e of chart.events) {
        if (e.type === 'hold') {
            out.push({ t: e.t, action: 'hold', doneAt: e.until });
            continue;
        }
        const def = e.type === 'obstacle' ? OBSTACLE_KIND[e.kind] : undefined;
        if (def === undefined || def.trigger !== undefined) continue;
        const cross = e.t + actionLeadS(def);
        // Un muro está superado cuando llega a la frente del mamut y ya no está.
        out.push({ t: e.t, action: def.action, doneAt: def.smash !== undefined ? cross + 2 * PHYSICS_STEP_S : cross + (def.w + DINO_SIZE.w) / 2 / speed.speedAt(cross) });
    }
    return out.sort((a, b) => a.t - b.t);
}

/** Lo más que se puede sacar con `actions` acciones: todas superadas y todas clavadas. */
export function maxPoints(actions) {
    return actions * (SCORE_RULES.action + SCORE_RULES.precision);
}

/** Lo que suma pulsar a `offsetS` del golpe (0 fuera de la ventana). */
export function precisionPoints(offsetS) {
    const off = Math.abs(offsetS);
    if (off > ON_BEAT.windowS + 1e-9) return 0;
    const { precisionMin, precision } = SCORE_RULES;
    return Math.round(precision - (precision - precisionMin) * Math.min(1, off / ON_BEAT.windowS));
}

/**
 * La cuenta de una partida.
 *
 * @param {ScoreTarget[]} targets  En orden (de `scoreTargets`).
 */
export function createScore(targets) {
    /** Puntos de precisión de cada acción; -1 = aún sin pulsar en su golpe. */
    const bonus = new Int16Array(targets.length).fill(-1);
    let pressCursor = 0;
    let doneCursor = 0;
    let points = 0;
    let onBeat = 0;
    let hitT = 0;

    // En antigravedad cualquier botón invierte, en vuelo cualquiera sube, montado cualquiera embiste y en el duelo cualquiera ruge.
    const anyButton = new Set(['flip', 'hold', 'charge', 'echo']);
    const matches = (action, input) => (anyButton.has(action) ? true : action === (input === 'duckStart' ? 'duck' : 'jump'));

    /** @returns {number} 1 si se superó sin clavarla. */
    const settle = (i) => {
        points += SCORE_RULES.action + Math.max(0, bonus[i]);
        if (bonus[i] <= 0) return 1;
        onBeat++;
        return 0;
    };

    return {
        /**
         * Una pulsación en el instante de canción `at`. Cuenta para la primera acción de
         * su tipo dentro de la ventana que aún no tenga la suya.
         *
         * @param {'jump' | 'duckStart'} input
         * @param {number} at
         * @returns {boolean} true si ha caído en un golpe.
         */
        press(input, at) {
            while (pressCursor < targets.length && targets[pressCursor].t < at - ON_BEAT.windowS) pressCursor++;
            for (let i = pressCursor; i < targets.length && targets[i].t <= at + ON_BEAT.windowS; i++) {
                if (bonus[i] >= 0 || !matches(targets[i].action, input)) continue;
                bonus[i] = precisionPoints(at - targets[i].t);
                hitT = targets[i].t;
                return true;
            }
            return false;
        },

        /** ¿Se pulsó en su golpe la acción del instante `t`? */
        onBeatAt(t) {
            const i = targets.findIndex((x) => Math.abs(x.t - t) < 1e-6);
            return i >= 0 && bonus[i] > 0;
        },

        /** El instante del golpe que acertó la última pulsación que lo hizo. */
        get hitT() {
            return hitT;
        },

        /**
         * Cobra lo que ya se ha superado en `songTime`. Solo mientras el Dino siga vivo.
         * @returns {number} Cuántas de ellas, sin clavarlas (con ellas baja la racha).
         */
        advance(songTime) {
            let loose = 0;
            while (doneCursor < targets.length && targets[doneCursor].doneAt <= songTime) loose += settle(doneCursor++);
            return loose;
        },

        /** El nivel se ha superado: no queda nada por pasar. */
        finish() {
            while (doneCursor < targets.length) settle(doneCursor++);
        },

        get points() {
            return points;
        },
        /** Acciones superadas, y cuántas de ellas en el golpe. */
        get cleared() {
            return doneCursor;
        },
        get onBeat() {
            return onBeat;
        },
    };
}
