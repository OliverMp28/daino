// Dónde se enciende el suelo (T22.2, doc 14): una luz por cada golpe en el que hay que
// saltar, agacharse o invertirse, que pasa bajo el centro del Dino justo en ese instante.
//
// Hasta el T22 pulsar en el golpe daba puntos y un destello, pero solo se sabía después de
// hacerlo: nadie entendía por qué unas veces sí y otras no. Ahora se ve venir. No puede
// mentir: sale del mismo instante que cobra los puntos (scoring.js) y viaja con el suelo.
//
// Los demás modos ya enseñan su golpe con lo suyo: el muro del mamut, el túnel del
// propulsor y la diana del duelo.
//
// Puro: lo pinta entities/BeatMarks.js.

import { OBSTACLE_KIND, ON_BEAT, PIXEL_SCALE } from '../config.js';

/**
 * Lo que se puede decir de cada pulsación (`judge` de scoring.js) y, practicando sin choques,
 * de lo que habría sido uno: solo eso va en el rosa de lo que mata. Cuándo se dice, coach.js.
 */
export const VERDICTS = Object.freeze({
    perfect: Object.freeze({ word: 'Perfecto', color: 0xffd97a }),
    good: Object.freeze({ word: 'Bien', color: ON_BEAT.color }),
    early: Object.freeze({ word: 'Pronto', color: 0xb4bce0 }),
    late: Object.freeze({ word: 'Tarde', color: 0xb4bce0 }),
    spent: Object.freeze({ word: 'Cansado', color: 0xb4bce0 }),
    bump: Object.freeze({ word: 'Choque', color: 0xff5d7e }),
});

/** Anchos de losa que se dibujan, en celdas: impares, para que la flecha quede en el centro. */
export const SLAB_CELLS = Object.freeze({ min: 13, max: 33 });

/**
 * Cuántas celdas mide una losa a esa velocidad: lo que dura la ventana del golpe. Mientras
 * el centro del Dino la pisa, pulsar vale.
 */
export function slabCells(speedPxS) {
    const cells = Math.round((2 * ON_BEAT.windowS * speedPxS) / PIXEL_SCALE);
    return Math.min(SLAB_CELLS.max, Math.max(SLAB_CELLS.min, cells - (cells % 2 === 0 ? 1 : 0)));
}

const MARKED = new Set(['jump', 'duck', 'flip']);

/**
 * @typedef {Object} BeatMark
 * @property {number} t         Instante de la acción.
 * @property {boolean} down     true: hacia abajo (agacharse, o dejarse caer del techo).
 * @property {boolean} ceiling  Va en el techo del pasillo.
 */

/**
 * @param {{ events: Array<{ t: number, type: string, kind?: string }> }} chart
 * @returns {BeatMark[]}  En orden.
 */
export function beatMarksOf(chart) {
    const out = [];
    for (const e of chart.events) {
        const def = e.type === 'obstacle' ? OBSTACLE_KIND[e.kind] : undefined;
        // Un orbe es la segunda pulsación de un salto que ya está en el aire: lo enseña él.
        if (def === undefined || def.trigger !== undefined || !MARKED.has(def.action)) continue;
        const ceiling = def.surface === 'ceiling';
        out.push({ t: e.t, down: def.action === 'duck' || ceiling, ceiling });
    }
    return out.sort((a, b) => a.t - b.t);
}

/**
 * En cuál se explica, las primeras veces: con la partida ya en marcha y sin otra cosa que
 * leer cerca.
 *
 * @param {BeatMark[]} marks
 * @param {{ fromS: number, busy: number[], quietS?: number }} o  `busy`: instantes con aviso propio.
 * @returns {BeatMark | null}
 */
export function markToExplain(marks, { fromS, busy, quietS = 5 }) {
    return marks.find((m) => m.t >= fromS && !m.ceiling && busy.every((t) => Math.abs(t - m.t) > quietS)) ?? null;
}
