// Cualquier dibujo, en piedra (T21.5): la misma silueta con tres grises de la paleta, según lo
// clara que sea cada celda.
//
// Puro y sin Pixi.

import { PALETTE } from './palette.js';

const LIGHT = '6';
const MID = '7';
const DARK = ':';

const tones = new Map();
function toneOf(ink) {
    if (!tones.has(ink)) {
        const n = Number.parseInt(PALETTE[ink].slice(1), 16);
        const lum = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
        tones.set(ink, lum > 0.62 ? LIGHT : lum > 0.2 ? MID : DARK);
    }
    return tones.get(ink);
}

/** @param {ReadonlyArray<string>} rows  @returns {string[]} */
export const stoneRows = (rows) => rows.map((r) => [...r].map((c) => (c === '.' ? c : toneOf(c))).join(''));
