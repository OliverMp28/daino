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
 * @property {string} [kind]      Su obstáculo (una nota del vuelo no lo tiene).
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
        out.push({ t: e.t, kind: e.kind, action: def.action, doneAt: def.smash !== undefined ? cross + 2 * PHYSICS_STEP_S : cross + (def.w + DINO_SIZE.w) / 2 / speed.speedAt(cross) });
    }
    return out.sort((a, b) => a.t - b.t);
}

/** Los instantes de los activadores: se pulsan aparte y no son una acción (el orbe del doble salto). */
export function triggerTimes(chart) {
    return chart.events.filter((e) => e.type === 'obstacle' && OBSTACLE_KIND[e.kind]?.trigger !== undefined).map((e) => e.t);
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
 * @param {{ triggers?: number[] }} [opts]  Lo que se pulsa sin ser una acción (`triggerTimes`).
 */
export function createScore(targets, { triggers = [] } = {}) {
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

    /** Las que ni se superaron ni se chocaron (una roca de ensayo que se escapa): no valen nada. */
    const forfeited = new Set();

    /** @returns {number} 1 si se superó sin clavarla. */
    const settle = (i) => {
        if (forfeited.has(i)) return 1;
        points += SCORE_RULES.action + Math.max(0, bonus[i]);
        if (bonus[i] <= 0) return 1;
        onBeat++;
        return 0;
    };

    /**
     * Una pulsación en el instante de canción `at`. Cuenta para la primera acción de
     * su tipo dentro de la ventana que aún no tenga la suya.
     *
     * @param {'jump' | 'duckStart'} input
     * @param {number} at
     * @returns {boolean} true si ha caído en un golpe.
     */
    const press = (input, at) => {
        while (pressCursor < targets.length && targets[pressCursor].t < at - ON_BEAT.windowS) pressCursor++;
        for (let i = pressCursor; i < targets.length && targets[i].t <= at + ON_BEAT.windowS; i++) {
            if (bonus[i] >= 0 || !matches(targets[i].action, input)) continue;
            bonus[i] = precisionPoints(at - targets[i].t);
            hitT = targets[i].t;
            return true;
        }
        return false;
    };

    /** La acción sin pulsar más cercana a `at`, si está claro que era para ella. */
    const nearest = (input, at) => {
        if (triggers.some((t) => Math.abs(t - at) <= ON_BEAT.nearS)) return null;
        let best = null;
        for (let i = doneCursor; i < targets.length && targets[i].t <= at + ON_BEAT.nearS; i++) {
            const { t, action } = targets[i];
            if (bonus[i] >= 0 || at - t > ON_BEAT.nearS || !matches(action, input) || action === 'hold') continue;
            if (best === null || Math.abs(t - at) < Math.abs(best.t - at)) best = targets[i];
        }
        return best;
    };

    return {
        press,

        /**
         * Una pulsación, y qué decir de ella (T22.2). Pronto y tarde, solo cuando está claro
         * de qué golpe se habla: agacharse antes y aguantar es jugar bien, en el vuelo se
         * corrige a cada momento, y la segunda pulsación de un doble salto no es de nadie.
         *
         * @param {'jump' | 'duckStart'} input
         * @param {number} at
         * @param {(target: ScoreTarget) => boolean} [spent]  ¿Está el cuerpo tan cansado que con
         *        esa acción no va a poder? Ni suma ni se dice «Perfecto» de una pulsación que no
         *        ha servido (T22.7).
         * @returns {'perfect' | 'good' | 'early' | 'late' | 'spent' | null}
         */
        judge(input, at, spent = () => false) {
            const meant = nearest(input, at);
            if (meant !== null && spent(meant)) return 'spent';
            if (press(input, at)) return Math.abs(at - hitT) <= ON_BEAT.perfectS + 1e-9 ? 'perfect' : 'good';
            if (meant === null || (meant.t > at && meant.action === 'duck')) return null;
            return meant.t > at ? 'early' : 'late';
        },

        /**
         * La acción del instante `t` ya está hecha (su muro roto, su roca devuelta): si fue
         * fuera del golpe, otra pulsación encima del golpe no la mejora.
         */
        done(t) {
            const i = targets.findIndex((x) => Math.abs(x.t - t) < 1e-6);
            if (i >= 0 && bonus[i] < 0) bonus[i] = 0;
        },

        /** La acción del instante `t` se ha escapado sin chocar: no se cobra. */
        forfeit(t) {
            const i = targets.findIndex((x) => Math.abs(x.t - t) < 1e-6);
            if (i >= 0) forfeited.add(i);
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

        /**
         * Lo cobrado en cada acción, para repetir la partida (tape.js): 0 si no se cobró (no
         * se llegó, o se escapó), y si no, 1 + sus puntos de precisión.
         * @returns {Uint8Array}
         */
        ledger() {
            return Uint8Array.from(targets, (_, i) => (i >= doneCursor || forfeited.has(i) ? 0 : 1 + Math.max(0, bonus[i])));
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
