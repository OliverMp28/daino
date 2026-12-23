// El mamut que lleva al Dino en la embestida (T13): el de la Era glacial, a pie de
// juego. Su color no depende de la hora ni del sitio (es de los que se juegan), lleva
// una manta en el lomo y va siempre perfilado. Es el mismo en todas las eras: el amigo
// que lo acompaña en el viaje. Puro y sin Pixi.

import { MOUNT_POSES, mammothRows } from './scenery/mammothArt.js';

/** De las tintas del paisaje a la paleta del juego. */
const INKS = Object.freeze({ F: '<', f: '>', k: '!', W: 'S', w: 'w', E: 'K' });

/** La manta: columnas que ocupa y cuánto cuelga en cada una. */
const BLANKET = Object.freeze({ x0: 11, drops: Object.freeze([7, 9, 10, 10, 10, 11, 11, 10, 10, 10, 9, 7]) });

/** @returns {ReadonlyArray<string>} El dibujo de una postura, con una celda de aire por cada lado para su contorno. */
export function mountRows(pose) {
    const art = mammothRows('adult', pose).map((row) => [...row].map((c) => INKS[c] ?? c));
    BLANKET.drops.forEach((drop, i) => {
        const x = BLANKET.x0 + i;
        const top = art.findIndex((row) => row[x] !== '.');
        for (let k = 0; k < drop; k++) {
            const edge = k >= drop - 2;
            art[top + k][x] = edge ? (k === drop - 1 && i % 2 === 1 ? '+' : '$') : k === 0 || (i > 7 && k < 4) ? '(' : k % 4 === 3 ? '(' : ')';
        }
    });
    const [w, h] = [art[0].length, art.length];
    const on = (x, y) => (art[y]?.[x] ?? '.') !== '.';
    return Array.from({ length: h + 2 }, (_, j) => Array.from({ length: w + 2 }, (__, i) => {
        const [x, y] = [i - 1, j - 1];
        if (on(x, y)) return art[y][x];
        return on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) ? '|' : '.';
    }).join(''));
}

/** Todas, por su nombre: van en una sola textura (pixelart.js, `artSheet`). */
export const mountDrawings = () => Object.fromEntries(MOUNT_POSES.map((pose) => [pose, mountRows(pose)]));
