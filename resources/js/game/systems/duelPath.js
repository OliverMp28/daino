// Dónde está cada cosa de un duelo de ecos en cada instante de la canción (T16): el
// gigante, sus puños y las astillas.
//
// Todo sale del chart y del reloj de la canción, sin estado: una partida de práctica que
// empieza a mitad lo encuentra donde toca, y un tirón no desajusta nada. Quién lo pinta,
// entities/Duel.js.
//
// LAS ASTILLAS SON LA PARTITURA. En la llamada cada golpe deja la suya en el aire, de
// izquierda a derecha, tan separadas como sus golpes: el ritmo se ve escrito. En la
// respuesta salen en ese orden y todas tardan lo mismo en llegar, así que llegan a ritmo.
// Cuánto tardan depende de la dificultad (`flightS`): en Extremo casi no da tiempo a
// mirarlas, y hay que haber escuchado.
//
// Puro: sin Pixi.

import { OBSTACLE_KIND } from '../config.js';
import { DINO_CENTER_X } from './geometry.js';
import { movementMode } from './modes/index.js';
import { actionLeadS } from './physics.js';

export const DUEL = Object.freeze({
    /** Cuánto vuela una astilla, por dificultad (1-5). */
    flightS: Object.freeze([0, 1.05, 0.95, 0.78, 0.62, 0.5]),
    /** Desde cuándo se va encendiendo, antes de que un rugido la alcance. */
    warnS: 0.3,
    /** Una astilla sin llamada (un chart de otro) aparece tanto antes de su golpe. */
    uncalledS: 1.5,
    /** De la grieta a su sitio en el aire. */
    tossS: 0.16,

    /** El gigante: a qué distancia del borde derecho flota (y nunca más allá de `maxX`), y su altura. */
    edgePx: 158,
    maxX: 900,
    hoverPx: 184,
    /** Cae del cielo en el portal, y tarda en volver a levantarse del golpe. */
    fallS: 0.36,
    settleS: 0.55,
    /** Al acabar, lo que canta antes de irse y lo que tarda en irse. */
    singS: 1.1,
    leaveS: 1.3,

    /** Sus puños, desde el centro de la cabeza; lo que los levanta y lo que tardan. */
    fists: Object.freeze([Object.freeze([-168, 62]), Object.freeze([112, 78])]),
    raisePx: 118,
    raiseS: 0.34,
    slamS: 0.06,
    restS: 0.1,
    backS: 0.24,

    /** Dónde cuelgan las astillas: la primera, a tanto del Dino; la última, a tanto del gigante. */
    firstPx: 210,
    lastPx: 268,
    hangPx: 208,
    archPx: 34,
    zigzagPx: 27,
    /** A qué altura llegan: la boca del Dino. */
    mouthPx: 58,
});

/**
 * @typedef {Object} DuelHit
 * @property {number} t        Su golpe en la respuesta.
 * @property {number} call     …y en la llamada.
 * @property {number} arriveT  Cuándo toca al Dino.
 * @property {number} opensT   Desde cuándo la devuelve un rugido.
 * @property {boolean} hard
 * @property {number} round    Su ronda.
 * @property {number} at       Su sitio en la frase [0,1].
 * @property {number} nth      Qué golpe de la frase es.
 *
 * @typedef {Object} Duel
 * @property {number} t0
 * @property {number} t1
 * @property {number} singT  Cuándo se pone a cantar: el primer tiempo tras el portal de salida.
 * @property {DuelHit[]} hits
 * @property {Array<{ callT: number, askT: number, endT: number }>} rounds  Cuándo empieza la llamada, cuándo acaba y cuándo llega la última.
 */

/**
 * Los duelos de un chart.
 * @param {{ events: Array<{ t: number, type: string, kind?: string, call?: number }>, music?: { beats?: number[] } }} chart
 * @param {Array<{ t0: number, t1: number }>} segments  Los tramos del modo `echo`.
 * @returns {Duel[]}
 */
export function duelsOf(chart, segments) {
    return segments.map(({ t0, t1 }) => {
        const hits = [];
        for (const e of chart.events) {
            const def = e.type === 'obstacle' ? OBSTACLE_KIND[e.kind] : undefined;
            if (def?.timed !== true || e.t < t0 || e.t >= t1) continue;
            const arriveT = e.t + actionLeadS(def);
            hits.push({ t: e.t, call: e.call ?? e.t - DUEL.uncalledS, arriveT, opensT: arriveT - def.smash.windowS, hard: def.precision === true, round: 0, at: 0, nth: 0 });
        }
        hits.sort((a, b) => a.t - b.t);
        const rounds = [];
        for (const h of hits) {
            const last = rounds[rounds.length - 1];
            // Una llamada que suena después de la última respuesta es de la ronda siguiente.
            if (last === undefined || h.call > last.hits[last.hits.length - 1].t) rounds.push({ hits: [h] });
            else last.hits.push(h);
        }
        rounds.forEach(({ hits: own }, round) => {
            const first = Math.min(...own.map((h) => h.call));
            own.forEach((h, nth) => Object.assign(h, { round, nth, at: Math.min(1, (h.call - first) / Math.max(0.1, h.t - h.call)) }));
        });
        return {
            t0,
            t1,
            singT: chart.music?.beats?.find((b) => b >= t1 + 0.02 && b < t1 + 1) ?? t1,
            hits,
            rounds: rounds.map(({ hits: own }) => ({ callT: own[0].call, askT: Math.max(...own.map((h) => h.call)), endT: own[own.length - 1].arriveT })),
        };
    });
}

/** ¿A quién le toca? 'call', el gigante; 'answer', el Dino; null fuera de un duelo. */
export function turnAt(duel, t) {
    if (t < duel.t0 || t >= duel.t1) return null;
    for (const r of duel.rounds) if (t <= r.endT) return t <= r.askT + 0.12 ? 'call' : 'answer';
    return null;
}

const smooth = (k) => {
    const x = Math.max(0, Math.min(1, k));
    return x * x * (3 - 2 * x);
};
const mix = (a, b, k) => a + (b - a) * k;

/** El centro de la cabeza, quieta, en una vista de `width`. */
export const giantX = (width) => Math.min(width - DUEL.edgePx, DUEL.maxX);

/**
 * El gigante en `t`, o null si no está.
 * @param {Duel} duel
 * @param {number} t
 * @param {{ width: number, groundY: number }} view
 * @param {boolean} [still]  Movimiento reducido: ni cae ni se mece.
 * @returns {{ x: number, y: number, act: 'fall' | 'stand' | 'sing' | 'leave' } | null}  Centro de la cabeza.
 */
export function giantAt(duel, t, { width, groundY }, still = false) {
    const x = giantX(width);
    const rest = groundY - DUEL.hoverPx;
    const down = groundY - 118;
    if (t < duel.t0 - DUEL.fallS || t >= duel.singT + DUEL.singS + DUEL.leaveS) return null;
    if (t < duel.t0) {
        const k = 1 - (duel.t0 - t) / DUEL.fallS;
        return { x, y: still ? rest : mix(-260, down, k * k), act: 'fall' };
    }
    const bob = still ? 0 : 6 * Math.sin((t - duel.t0) * 2.6);
    if (t < duel.singT) return { x, y: (still ? rest : mix(down, rest, smooth((t - duel.t0) / DUEL.settleS))) + bob, act: 'stand' };
    const k = Math.max(0, (t - duel.singT - DUEL.singS) / DUEL.leaveS);
    return { x: x + 150 * k * k, y: rest + bob - (rest + 300) * k * k, act: k > 0 ? 'leave' : 'sing' };
}

/**
 * Lo levantado que está un puño: 1 arriba del todo, 0 en su sitio, −1 en el suelo. Los
 * golpes de la llamada se reparten entre los dos, por turnos.
 * @param {Duel} duel
 * @param {0 | 1} fist
 * @param {number} t
 */
export function fistLift(duel, fist, t) {
    let since = Infinity;
    let until = Infinity;
    for (let i = fist; i < duel.hits.length; i += 2) {
        const d = duel.hits[i].call - t;
        if (d <= 0) since = -d;
        else {
            until = d;
            break;
        }
    }
    if (since < DUEL.restS) return -1;
    const back = since < DUEL.restS + DUEL.backS ? -1 + smooth((since - DUEL.restS) / DUEL.backS) : 0;
    if (until > DUEL.raiseS) return back;
    if (until < DUEL.slamS) return mix(-1, 1, until / DUEL.slamS);
    return mix(back, 1, smooth((DUEL.raiseS - until) / (DUEL.raiseS - DUEL.slamS - 0.06)));
}

/** El centro de un puño. `lift`: de `fistLift`. */
export function fistAt(fist, lift, giant, groundY, out) {
    const [dx, dy] = DUEL.fists[fist];
    const hover = giant.y + dy;
    const floor = groundY - 36;
    out.x = giant.x + dx + (lift > 0 ? -14 * lift : 0);
    out.y = lift >= 0 ? hover - DUEL.raisePx * lift : mix(hover, floor, -lift);
    return out;
}

/** Dónde cuelga una astilla. */
function hangAt(hit, { width, groundY }, out) {
    const x0 = DINO_CENTER_X + DUEL.firstPx;
    const x1 = giantX(width) - DUEL.lastPx;
    out.x = mix(x0, Math.max(x0 + 160, x1), hit.at);
    out.y = groundY - DUEL.hangPx - DUEL.archPx * Math.sin(Math.PI * hit.at) + (hit.nth % 2 === 0 ? 1 : -1) * DUEL.zigzagPx;
    return out;
}

/**
 * Una astilla en `t` (sin devolver), o null si no está en el aire.
 *
 * @param {DuelHit} hit
 * @param {number} t
 * @param {{ width: number, groundY: number }} view
 * @param {number} flightS
 * @param {{ x: number, y: number }} from  De dónde sale: el puño que la soltó.
 * @param {{ x: number, y: number, heat: number, coming: boolean }} out
 * @param {{ restT: number } | null} [rider]  Quien ruge: si está cansado y no llega, no se enciende.
 */
export function shardAt(hit, t, view, flightS, from, out, rider = null) {
    if (t < hit.call || t > hit.arriveT) return null;
    hangAt(hit, view, out);
    out.heat = 0;
    out.coming = false;
    const tossed = (t - hit.call) / DUEL.tossS;
    if (tossed < 1) {
        const k = 1 - (1 - tossed) ** 2;
        out.x = mix(from.x, out.x, k);
        out.y = mix(from.y, out.y, k);
        return out;
    }
    const left = hit.arriveT - t;
    if (left < flightS) {
        // Sale despacio y llega lanzada, pero casi recta: se tiene que poder calcular a ojo.
        const u = 1 - left / flightS;
        out.x = mix(out.x, DINO_CENTER_X + movementMode('echo').frontPx + 14, u ** 1.25);
        out.y = mix(out.y, view.groundY - DUEL.mouthPx, smooth(u));
        out.coming = true;
    }
    const tired = rider !== null && t + rider.restT > hit.arriveT;
    out.heat = tired ? 0 : Math.max(0, Math.min(1, 1 - (hit.opensT - t) / DUEL.warnS));
    return out;
}
