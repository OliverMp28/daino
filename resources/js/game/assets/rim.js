// A contraluz (T21.6): con el sol detrás, de un dibujo solo se ve el filo que le da la luz.
//
// Puro y sin Pixi.

const EMPTY = new Set(['.', '|', undefined]);
/** De lleno, y de refilón. */
const LIT = 'l';
const GRAZED = 'T';

/** Las celdas a las que les da la luz. @param {ReadonlyArray<string>} rows @param {1 | -1} side  Por dónde viene. */
export function rimRows(rows, side = 1) {
    const at = (y, x) => !EMPTY.has(rows[y]?.[x]);
    return rows.map((r, y) => [...r].map((_, x) => {
        if (!at(y, x)) return '.';
        if (!at(y, x + side)) return LIT;
        return !at(y - 1, x) && !at(y - 1, x + side) ? GRAZED : '.';
    }).join(''));
}

/** El dibujo entero a contraluz y de lejos: la sombra, de la tinta que se diga, y luz solo donde le da de lleno. */
export function backlitRows(rows, dark, side = 1) {
    const rim = rimRows(rows, side);
    return rows.map((r, y) => [...r].map((c, x) => (rim[y][x] === LIT ? LIT : EMPTY.has(c) ? '.' : dark)).join(''));
}
