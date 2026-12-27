// Cómo se dibuja a quienes corren al final de La primera canción (T21.6), los de cerca (Pack.js)
// y los de la otra orilla (Crowd.js): cada uno con sus posturas en una sola textura, de carne, de
// piedra y su filo a contraluz.

import { KIN, kinRows, outlinedRows } from '../../assets/kin.js';
import { dressedRows } from '../../assets/outfits.js';
import { OUTLINE_INK } from '../../assets/palette.js';
import { artSheet, artTexture, outlinedTexture, packTextures } from '../../assets/pixelart.js';
import { backlitRows, rimRows } from '../../assets/rim.js';
import { SPRITES } from '../../assets/sprites.js';
import { stoneRows } from '../../assets/stone.js';
import { HALO, LIGHTS } from './Kin.js';

export const POSES = Object.freeze({ a: 'dinoRunA', b: 'dinoRunB', air: 'dinoJump', sit: 'dinoSit', sing: 'dinoRoarA' });

/** Lo que oscurece a cada uno tener el sol detrás (a contraluz del todo). */
export const SHADE = Object.freeze([0.4, 0.33, 0.5]);
export const shaded = (row, amount) => row.map((c, i) => c * (1 + (SHADE[i] - 1) * amount));

const sheets = new Map();
/** Un Dino con su color y su ropa. @param {{ skin: string, outfit: string | null }} look */
export function lookSheet({ skin, outfit }) {
    const key = `${skin}/${outfit ?? ''}`;
    if (!sheets.has(key)) {
        const drawn = Object.entries(POSES).flatMap(([k, pose]) => {
            const rows = dressedRows(pose, SPRITES[pose], outfit);
            const id = `${pose}/${outfit ?? ''}`;
            return [
                [k, outlinedTexture(id, rows, OUTLINE_INK, skin)],
                [`${k}Stone`, outlinedTexture(`stone:${id}`, stoneRows(rows), OUTLINE_INK)],
                [`${k}Rim`, artTexture(`rim:${id}`, rimRows(rows))],
                [`${k}RimL`, artTexture(`rimL:${id}`, rimRows(rows, -1))],
            ];
        });
        sheets.set(key, packTextures(Object.fromEntries(drawn)));
    }
    return sheets.get(key);
}

/** Uno de los cuatro. */
export const kinSheet = (who) => artSheet(`scene:pack:${who}`, {
    ...Object.fromEntries(Object.entries(POSES).flatMap(([k, pose]) => {
        const rows = outlinedRows(kinRows(who, pose));
        return [[k, rows], [`${k}Stone`, outlinedRows(stoneRows(kinRows(who, pose)))], [`${k}Rim`, rimRows(rows)], [`${k}RimL`, rimRows(rows, -1)]];
    })),
    light0: outlinedRows(LIGHTS[KIN[who].light][0]), light1: outlinedRows(LIGHTS[KIN[who].light][1]), halo: HALO,
});

/** La sombra de los de la otra orilla: cuanto más atrás, más aire hay delante. */
const FAR_INKS = Object.freeze(['3', ':', ':']);
/** Uno de ellos en cada fila (`a0`, `b0`, `a1`…): solo su sombra y su filo. @param {string | null} outfit */
export const farSheet = (outfit) => artSheet(`scene:crowd:${outfit ?? ''}`, Object.fromEntries(FAR_INKS.flatMap((ink, row) => ['a', 'b'].map((k) => [`${k}${row}`, backlitRows(dressedRows(POSES[k], SPRITES[POSES[k]], outfit), ink)]))));

/** El filo del Dino en cualquier postura suya. @param {string | null} outfit */
export const rimOf = (outfit) => (pose) => artTexture(`rim:${pose}/${outfit ?? ''}`, rimRows(dressedRows(pose, SPRITES[pose], outfit)));
