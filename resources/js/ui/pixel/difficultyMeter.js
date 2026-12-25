// La dificultad, dibujada (T22.3, doc 12): cinco cactus, cada uno más alto que el anterior.
// Encendidos, los que tiene el nivel.
//
// Hasta el T22 eran estrellas, y una estrella se lee como un premio: quien no conocía el
// juego creía que se las había ganado. Un cactus es lo que hay que saltar: más, y más
// altos, es más difícil. Va siempre con su nombre al lado (kit.difficulty).
//
// Puro (sin DOM).

import { cellsPath } from './font.js';

/** La copa del saguaro; debajo, tanto pie como toque. */
const CROWN = Object.freeze([
    '..##..',
    '..##.#',
    '#.##.#',
    '#.####',
    '####..',
]);
const TRUNK = '..##..';
/** El primero, un brote. */
const SPROUT = Object.freeze(['.##', '###', '.##']);
const GAP = 2;

export const METER_HEIGHT = 11;

const SHAPES = Object.freeze([SPROUT, ...[5, 7, 9, METER_HEIGHT].map((h) => [...CROWN, ...new Array(h - CROWN.length).fill(TRUNK)])]);

/**
 * @param {number} level  1-5.
 * @returns {{ on: string, off: string, width: number }}  Los dos trazos, en celdas.
 */
export function meterPaths(level) {
    let [on, off, x] = ['', '', 0];
    SHAPES.forEach((rows, i) => {
        const d = cellsPath(rows, x, METER_HEIGHT - rows.length);
        if (i < level) on += d;
        else off += d;
        x += rows[0].length + GAP;
    });
    return { on, off, width: x - GAP };
}
