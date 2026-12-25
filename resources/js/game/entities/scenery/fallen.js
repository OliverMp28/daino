// Lo que las partidas de quien juega dejan en el paisaje (T18): cuántas veces ha chocado y
// qué ropa llevaba. Lo pone la interfaz antes de montar un escenario (engine.setFallen) y lo
// leen las piezas que lo enseñan. No se explica en el juego, y no cambia nada de lo que se juega.
//
// Puro.

import { dressedRows } from '../../assets/outfits.js';
import { SPRITES } from '../../assets/sprites.js';

/** Con cuántos choques aparece cada uno de los que faltan (el primero está siempre). */
export const FALLEN_AT = Object.freeze([0, 12, 40]);

let state = Object.freeze({ count: 0, outfits: Object.freeze([]) });

/** @param {{ count: number, outfits: ReadonlyArray<string | null> }} s  Las últimas ropas, la más reciente primero. */
export function setFallen({ count, outfits }) {
    state = Object.freeze({ count: Math.max(0, count | 0), outfits: Object.freeze([...outfits]) });
}

/** El que hace `i`: si está y qué lleva puesto. */
export const fallenAt = (i) => ({ here: state.count >= FALLEN_AT[i], outfit: state.outfits[i] ?? null });

/** Cada celda, de dos por dos. */
const twice = (rows) => rows.flatMap((r) => {
    const wide = [...r].map((c) => c + c).join('');
    return [wide, wide];
});

/**
 * El Dino corriendo, en dos dibujos con el mismo ancla (los pies, en el centro): su sombra
 * entera y solo la ropa, con sus colores.
 *
 * @param {string | null} outfit
 * @param {boolean} [big]  A doble tamaño.
 */
export function fallenRows(outfit, big = true) {
    const pose = 'dinoRunA';
    const bare = SPRITES[pose];
    const dressed = dressedRows(pose, bare, outfit);
    const cols = dressed[0].length;
    const side = (cols - bare[0].length) / 2;
    const top = dressed.length - bare.length;
    const worn = dressed.map((r, y) => [...r].map((c, x) => (c !== '.' && c !== (bare[y - top]?.[x - side] ?? '.') ? c : '.')).join(''));
    const size = big ? twice : (rows) => rows;
    return {
        shadow: size(dressed.map((r) => r.replace(/[^.]/g, 'O'))),
        clothes: outfit === null ? null : size(worn),
    };
}

/**
 * Solo lo que cae dentro de una pieza: `rows` con los pies a `up` celdas y centrado en la
 * columna `cx`; fuera de `inks` no se ve nada.
 */
export function insideOf(piece, inks, rows, cx, up) {
    const x0 = Math.round(cx - rows[0].length / 2);
    const h = piece.rows.length;
    return rows.map((r, y) => [...r].map((c, x) => (inks.includes(piece.rows[h - 1 - (up + rows.length - 1 - y)]?.[x0 + x] ?? '.') ? c : '.')).join(''));
}
