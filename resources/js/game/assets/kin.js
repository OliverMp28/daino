// Los que llaman a Daino, uno por era (T18.7, doc 14): cómo se llama cada uno, cómo es, qué
// luz lleva y lo que se lee de él cuando se le contesta. Son como Daino, cada uno con sus
// colores: los del dibujo, cambiados por otros de la misma paleta.
//
// Puro y sin Pixi: lo usan el escenario (entities/scenery/Kin.js) y la interfaz.

import { dressedRows } from './outfits.js';
import { SPRITES } from './sprites.js';

/**
 * @typedef {object} Kin
 * @property {string} id      El de su era (scenes/eras.js).
 * @property {string} name
 * @property {string} line    Lo que se sabe de él. Sin decir si es él o ella.
 * @property {Record<string, string>} inks   Color del dibujo del Dino → el suyo (assets/palette.js).
 * @property {string | null} outfit          Lo que lleva puesto (assets/outfits.js).
 * @property {{ x: number, y: number, rows: ReadonlyArray<string> }} [sprig]  Lo que le crece en la cabeza.
 * @property {'torch' | 'lantern' | 'sparkler' | 'ember'} light
 * @property {boolean} [boat]                Va en su barca.
 */

/** @type {Readonly<Record<string, Readonly<Kin>>>} */
export const KIN = Object.freeze({
    ice: Object.freeze({
        id: 'ice', name: 'Brasa', outfit: 'scarf', light: 'torch',
        line: 'Lleva mil inviernos sin dormir. Si la hoguera se apaga, no la verás al pasar.',
        inks: Object.freeze({ W: 'l', w: 'f', C: 'r' }),
    }),
    pirate: Object.freeze({
        id: 'pirate', name: 'Marea', outfit: 'pirate', light: 'lantern', boat: true,
        line: 'Cada noche enciende el faro. Los barcos creen que es para ellos.',
        inks: Object.freeze({ W: 'I', w: 'i', C: 'S' }),
    }),
    city: Object.freeze({
        id: 'city', name: 'Chispa', outfit: 'cap', light: 'sparkler',
        line: '¿El dinosaurio de neón que corre en un tejado? Eres tú. Lo enciende cada noche.',
        inks: Object.freeze({ W: 'Y', w: 'U', C: '$' }),
    }),
    prehistory: Object.freeze({
        id: 'prehistory', name: 'Raíz', outfit: null, light: 'ember',
        line: 'No volviste. Los otros tres salieron a buscarte, y Raíz se quedó por si acaso.',
        inks: Object.freeze({ W: 'L', w: 'G', C: '$' }),
        sprig: Object.freeze({ x: 12, y: -4, rows: Object.freeze(['.22.11', '2112.1', '.2222.', '...2..']) }),
    }),
});

/** El color de la luz de cada uno. */
export const KIN_LIGHT = Object.freeze({ ice: 0xffc86a, pirate: 0x86e4ff, city: 0xe4ccff, prehistory: 0xa6ffbe });

/** Cuando ya se ha contestado a los cuatro. */
export const ALL_KIN_LINE = 'Creías que los buscabas tú. Llevan todo este tiempo buscándote a ti.';

/**
 * Uno de ellos en una postura del Dino. `plain`: sin lo que lleva puesto.
 * @param {string} id @param {string} pose @param {boolean} [plain]  @returns {ReadonlyArray<string>}
 */
export function kinRows(id, pose, plain = false) {
    const { inks, outfit, sprig } = KIN[id];
    const bare = SPRITES[pose].map((r) => [...r].map((c) => inks[c] ?? c).join(''));
    if (sprig === undefined) return plain ? bare : dressedRows(pose, bare, outfit);
    const out = [...Array.from({ length: -sprig.y }, () => '.'.repeat(bare[0].length)), ...bare].map((r) => [...r]);
    sprig.rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') out[y][sprig.x + x] = c; }));
    return out.map((r) => r.join(''));
}

/** El mismo dibujo con su contorno: una celda más por cada lado. */
export function outlinedRows(rows) {
    const at = (y, x) => (rows[y]?.[x] ?? '.') !== '.';
    return Array.from({ length: rows.length + 2 }, (_, j) => Array.from({ length: rows[0].length + 2 }, (__, i) => {
        const [y, x] = [j - 1, i - 1];
        if (at(y, x)) return rows[y][x];
        return at(y - 1, x) || at(y + 1, x) || at(y, x - 1) || at(y, x + 1) ? '|' : '.';
    }).join(''));
}
