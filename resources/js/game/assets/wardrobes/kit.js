// Lo común de los vestuarios (T12): con qué se hacen los obstáculos de una época.
//
// Un vestuario es otro dibujo para los obstáculos de siempre: mismo kind, misma rejilla
// y la misma caja de colisión (tests/js/hitboxes.test.mjs los mide igual que a los de
// siempre). `wardrobe()` arma los que salen de otros —las hileras y los 84 pasos— la
// primera vez que se piden. Datos puros, sin Pixi.

import { CACTUS_ROW_CELLS, GATE } from '../../config.js';
import { gateRows, standingRow } from '../sprites.js';
import { wallSprites } from '../wallArt.js';

/** Hoja de dibujo por filas (y hacia abajo). */
export function sheet(w, h) {
    const g = Array.from({ length: h }, () => new Array(w).fill('.'));
    return {
        put(x, y, c) {
            if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c;
        },
        get: (x, y) => g[y]?.[x] ?? '.',
        rows: () => Object.freeze(g.map((r) => r.join(''))),
    };
}

/** Estampa unas filas en una hoja, con su esquina de arriba a la izquierda en (x0, y0). */
export const stampOn = (s, rows, x0, y0) => rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') s.put(x0 + i, y0 + j, c); }));

/**
 * @param {object} def
 * @param {string} def.id
 * @param {readonly [ReadonlyArray<string>, ReadonlyArray<string>]} def.standing
 *   Lo que está de pie (12×24, como el saguaro): el suelto y su pareja en las hileras.
 * @param {ReadonlyArray<string>} def.wide              El ancho (25×17).
 * @param {readonly [ReadonlyArray<string>, ReadonlyArray<string>]} def.floater
 *   Lo que cuelga en los pasos (14×34), en sus dos fotogramas.
 * @param {(h: number, hard: boolean) => ReadonlyArray<string>} def.wall  El muro que rompe el
 *   mamut, de `h` celdas de alto, y su versión dura, más oscura (assets/wallArt.js).
 * @param {Record<string, ReadonlyArray<string>>} [def.sprites]  Los demás que cambian, por su nombre.
 * @param {ReadonlyArray<string>} def.hanger            De qué cuelga: un dibujo que sube desde su centro.
 * @param {Record<string, string>} def.bodies           El color que domina cada dibujo (un carácter de la paleta), para el guardián.
 * @param {Record<string, object>} def.hints            Cómo se explican aquí (los demás, como siempre): por el `hint.id` o el kind.
 */
export function wardrobe({ id, standing, wide, floater, wall, sprites: extra = {}, hanger, bodies, hints }) {
    const sprites = { cactusSmall: standing[0], cactusWide: wide, ...extra };
    const lazy = (name, make) => {
        let rows = null;
        Object.defineProperty(sprites, name, { enumerable: true, get: () => (rows ??= make()) });
    };
    for (const cells of CACTUS_ROW_CELLS) lazy(`cactusRow${cells}`, () => standingRow(cells, ...standing));
    for (const cells of GATE.gapCells) {
        lazy(`gate${cells}A`, () => gateRows(cells, floater[0], standing[0]));
        lazy(`gate${cells}B`, () => gateRows(cells, floater[1], standing[0]));
    }
    for (const [name, make] of Object.entries(wallSprites(wall))) lazy(name, make);
    return Object.freeze({
        id,
        /** Otro dibujo para el mismo nombre de sprite; lo que no está aquí no cambia. */
        sprites: Object.freeze(sprites),
        hanger: Object.freeze(hanger),
        bodies: Object.freeze(bodies),
        hints: Object.freeze(hints),
    });
}

/** Un dibujo que se repite hacia arriba hasta salirse de la vista (una cadena, una liana). */
export const hangerOf = (link, rows = 112) => Array.from({ length: rows }, (_, y) => link[y % link.length]);
