// Puntos de control del modo práctica (T11.1).
//
// Al chocar se vuelve al principio, así que quien cae siempre al 40 % no ve nunca
// el resto del nivel. En práctica se sigue desde el último punto de control al que
// se llegó, con la música en marcha. Aquí se decide DÓNDE están y qué se quita del
// chart para empezar ahí; la partida (GameSession) solo recibe un instante y un chart.
//
// Dónde: donde la canción respira. El principio de cada tramo, la entrada y la
// salida de cada modo, y entre medias un primer tiempo de compás cada pocos
// segundos. Nunca dentro de un modo en el que importe lo de antes: en antigravedad, por
// qué lado se corre depende de todo lo que se ha pulsado, y en el vuelo la altura
// también. A lomos del mamut (T13) se va siempre igual (`steady`): ahí sí, y hacen falta,
// porque puede entrar encadenado con otro modo y sumar un minuto. En un duelo de ecos (T16)
// también, pero solo donde el gigante empieza a tocar: sin su llamada no hay qué devolver.
//
// Cómo se empieza: un compás antes (se oye el pulso y se ve venir lo primero), en el
// suelo (o ya montado) y sin nada encima. Lo que quedaba antes del punto de control no se coloca;
// del punto en adelante el nivel es exactamente el mismo.
//
// Puro: sin Pixi, sin audio, sin DOM.

import { createModeTimeline } from './modeTimeline.js';
import { movementMode } from './modes/index.js';
import { OBSTACLE_KIND } from '../config.js';

export const CHECKPOINT_RULES = Object.freeze({
    /** Antes de esto, seguir desde un punto de control es lo mismo que volver a empezar. */
    firstS: 8,
    /** Un tramo largo lleva uno más cada tantos segundos, en un primer tiempo… */
    everyS: 10,
    /** …y nunca dos más juntos que esto. */
    minGapS: 6,
    /** Entrada limpia antes de la primera acción: un compás, entre estos límites. */
    leadBeats: 4,
    leadMinS: 1.6,
    leadMaxS: 2.4,
    /** Ante la llamada de un duelo basta con esto: la llamada entera ya es la espera. */
    callLeadS: 1.2,
    /** La acción de un primer tiempo puede ir unas centésimas antes que él. */
    slackS: 0.05,
    /** Con menos de esto por jugar no merece un punto de control. */
    tailS: 3,
});

/**
 * @typedef {Object} Checkpoint
 * @property {number} at    Instante al que hay que haber llegado para tenerlo.
 * @property {number} t     Instante de canción en el que se empieza.
 * @property {number} from  Primera acción que se juega: las anteriores no se colocan.
 */

/** El principio de la canción: también se puede practicar desde ahí. */
export const START_POINT = Object.freeze({ at: 0, t: 0, from: 0 });

/**
 * Puntos de control de un chart, en orden.
 *
 * @param {{ events: Array<{ t: number, type: string, until?: number }>, music: { beatPeriodS?: number, downbeats?: number[] } }} chart
 * @param {typeof CHECKPOINT_RULES} [rules]
 * @returns {Checkpoint[]}
 */
export function checkpointsOf(chart, rules = CHECKPOINT_RULES) {
    const beat = chart.music.beatPeriodS > 0 ? chart.music.beatPeriodS : 0.5;
    const lead = Math.min(rules.leadMaxS, Math.max(rules.leadMinS, rules.leadBeats * beat));
    const downbeats = chart.music.downbeats ?? [];
    const sections = chart.events.filter((e) => e.type === 'section').map((e) => e.t);
    let lastAction = -Infinity;
    for (const e of chart.events) {
        if (e.type === 'obstacle') lastAction = Math.max(lastAction, e.t);
        else if (e.type === 'hold') lastAction = Math.max(lastAction, e.until ?? e.t);
    }

    /** @type {Checkpoint[]} */
    const out = [];
    const segments = createModeTimeline(chart.events).segments;
    segments.forEach((seg, i) => {
        const before = segments[i - 1];
        // La entrada de un modo: se empieza corriendo, un compás antes del portal.
        const fromRun = seg.mode !== 'run' && before?.mode === 'run';
        if (fromRun) out.push({ at: seg.t0, t: Math.max(before.t0, seg.t0 - lead), from: seg.t0 });
        for (const r of callsIn(chart.events, seg, rules.minGapS)) out.push({ at: r.callT, t: r.callT - Math.min(lead, rules.callLeadS), from: r.from });
        if (movementMode(seg.mode).steady !== true) return;
        // La salida de un modo (a correr, o al mamut): ya en el siguiente, con el compás
        // limpio después del portal.
        if (seg.t0 > 0 && !fromRun) out.push({ at: seg.t0, t: seg.t0, from: seg.t0 + lead });
        const inRun = (at) => at - lead >= seg.t0 && at <= seg.t1 - rules.minGapS;
        const marks = [seg.t0];
        for (const at of sections) if (inRun(at) && at - marks[marks.length - 1] >= rules.minGapS) marks.push(at);
        // Relleno: un primer tiempo cada `everyS` entre una marca y la siguiente.
        const all = [];
        marks.forEach((mark, k) => {
            if (k > 0) all.push(mark);
            const next = marks[k + 1] ?? Math.min(seg.t1, lastAction);
            let last = mark;
            for (const d of downbeats) {
                if (d - last < rules.everyS || next - d < rules.minGapS || !inRun(d)) continue;
                all.push(d);
                last = d;
            }
        });
        for (const at of all) out.push({ at, t: at - lead, from: at - rules.slackS });
    });
    return out
        .filter((c) => c.at >= rules.firstS && lastAction - c.from >= rules.tailS)
        .sort((a, b) => a.at - b.at);
}

/**
 * Las llamadas de un duelo desde las que se puede empezar: cuándo suena su primer golpe y
 * cuál es la primera respuesta. La primera no: ya está la entrada del modo.
 */
function callsIn(events, seg, minGapS) {
    const out = [];
    let answered = -Infinity;
    let mark = seg.t0;
    for (const e of events) {
        if (e.call === undefined || e.t < seg.t0 || e.t >= seg.t1) continue;
        if (e.call > answered && e.call - mark >= minGapS) {
            out.push({ callT: e.call, from: e.t });
            mark = e.call;
        }
        answered = e.t;
    }
    return out;
}

/**
 * El último punto de control al que se ha llegado, o null si aún no hay ninguno.
 *
 * @param {Parameters<typeof checkpointsOf>[0]} chart
 * @param {number} reachedS
 */
export function lastCheckpoint(chart, reachedS) {
    let found = null;
    for (const c of checkpointsOf(chart)) {
        if (c.at > reachedS) break;
        found = c;
    }
    return found;
}

/**
 * El mismo chart, sin los obstáculos anteriores al punto de control.
 *
 * Un orbe se juega desde el aire del salto anterior: si ese salto se queda fuera, se
 * quitan también el orbe y el obstáculo que lo hace necesario (van en el mismo golpe).
 *
 * @template {{ events: Array<{ t: number, type: string, kind?: string }> }} C
 * @param {C} chart
 * @param {Checkpoint} checkpoint
 * @returns {C}
 */
export function chartFrom(chart, checkpoint) {
    const obstacles = chart.events.filter((e) => e.type === 'obstacle' && e.t >= checkpoint.from).sort((a, b) => a.t - b.t);
    let from = checkpoint.from;
    while (obstacles.length > 0) {
        const t = obstacles[0].t;
        const together = obstacles.filter((e) => Math.abs(e.t - t) < 1e-6);
        if (!together.some((e) => OBSTACLE_KIND[e.kind]?.trigger !== undefined)) break;
        obstacles.splice(0, together.length);
        from = t + 1e-6;
    }
    return { ...chart, events: chart.events.filter((e) => e.type !== 'obstacle' || e.t >= from) };
}
