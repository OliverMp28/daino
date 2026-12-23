// Variedad de un chart — cuántas cosas distintas pasan, y cuándo (T11.2, doc 13).
//
// Quien prueba Daino por primera vez decide en un minuto si sigue. One Day, el
// primer nivel del catálogo, eran 70 obstáculos en 2:28 y todos el mismo cactus:
// "un cactus y un pájaro nomás". `chartStats.js` mide lo que un chart EXIGE; esto
// mide lo que ENSEÑA.
//
// Una FIGURA es lo que se ve y se hace de otra manera, no cada kind del registro:
// una hilera de dos cactus y otra de cinco son la misma figura. Sale del propio
// registro (config.js), así que una mecánica nueva cuenta sin tocar nada aquí.
//
// Función pura, sin DOM: la usan el charter (sus reglas de estreno), el informe
// del horneado y los tests.

import { OBSTACLE_KIND } from '../config.js';

/** Lo que dura la primera impresión. */
export const FIRST_MINUTE_S = 60;

/** Figura de un vuelo: sus notas son un solo gesto (mantener y soltar). */
const FLY_FIGURE = 'fly:hold';

/**
 * Figura de un kind del registro: `modo:gesto`. Las variantes de acento de un
 * lado (hileras, cristal afilado) son una figura; las de dos lados (medusa,
 * pinza), otra; un anillo, la suya.
 *
 * @param {string} kind
 * @returns {string | null}  null si el kind no existe.
 */
export function figureOf(kind) {
    const def = OBSTACLE_KIND[kind];
    if (def === undefined) return null;
    const gesture = def.trigger !== undefined ? 'ring' : def.gate === true ? 'gate' : def.accentOf !== undefined ? 'accent' : def.action;
    return `${def.mode ?? 'run'}:${gesture}`;
}

/**
 * Las acciones de un chart con la figura de cada una, en orden. Un anillo y el
 * obstáculo que salta son UNA acción, la del anillo.
 *
 * @param {{ events: Array<{ t: number, type: string, kind?: string }> }} chart
 * @returns {Array<{ t: number, figure: string }>}
 */
export function chartFigures(chart) {
    const rings = new Set(chart.events.filter((e) => e.type === 'obstacle' && OBSTACLE_KIND[e.kind]?.trigger !== undefined).map((e) => e.t));
    const out = [];
    for (const e of chart.events) {
        if (e.type === 'hold') out.push({ t: e.t, figure: FLY_FIGURE });
        if (e.type !== 'obstacle') continue;
        const figure = figureOf(e.kind);
        // El obstáculo de un anillo va en su mismo instante: cuenta el anillo.
        if (figure === null || (rings.has(e.t) && OBSTACLE_KIND[e.kind].trigger === undefined)) continue;
        out.push({ t: e.t, figure });
    }
    return out.sort((a, b) => a.t - b.t);
}

/**
 * @typedef {Object} ChartVariety
 * @property {string[]} figures         Figuras distintas del nivel, en el orden en que se estrenan.
 * @property {Record<string, number>} debuts  Segundo en que aparece cada una.
 * @property {number} firstMinute       Cuántas se han visto en el primer minuto.
 * @property {number | null} noveltyS   Segundo de la primera figura distinta de la que abre el nivel; null si no hay.
 * @property {{ figure: string, count: number, t0: number, t1: number } | null} longestRun
 *           La racha más larga de acciones seguidas de la misma figura.
 */

/**
 * @param {{ events: object[] }} chart
 * @param {number} [windowS]
 * @returns {ChartVariety}
 */
export function chartVariety(chart, windowS = FIRST_MINUTE_S) {
    const actions = chartFigures(chart);
    const debuts = {};
    let longestRun = null;
    let run = null;
    for (const a of actions) {
        debuts[a.figure] ??= a.t;
        run = run !== null && run.figure === a.figure
            ? { ...run, count: run.count + 1, t1: a.t }
            : { figure: a.figure, count: 1, t0: a.t, t1: a.t };
        if (longestRun === null || run.count > longestRun.count) longestRun = run;
    }
    const figures = Object.keys(debuts);
    return {
        figures,
        debuts,
        firstMinute: figures.filter((f) => debuts[f] <= windowS).length,
        noveltyS: figures.length > 1 ? debuts[figures[1]] : null,
        longestRun,
    };
}
