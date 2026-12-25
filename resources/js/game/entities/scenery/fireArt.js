// Fuego, humo y resplandores en pixel art (T12.5): lo que usan el volcán y la Gran Roca.
//
// Todo en grises (O entero, o medio, q oscuro) para teñirlo con el color de la hora, y
// con las luces en trama: una luz suave de verdad desentona al lado del pixel art. Datos
// puros, sin Pixi.

import { hash2 } from './artKit.js';

const DITHER = [[0.125, 0.625], [0.875, 0.375]];
const LEVELS = ['.', 'q', 'o', 'O'];

/** El tono de una intensidad [0,1], tramado entre los dos más cercanos. */
export function ditherTone(v, x, y) {
    const f = Math.max(0, Math.min(1, v)) * (LEVELS.length - 1);
    const i = Math.floor(f);
    return LEVELS[Math.min(LEVELS.length - 1, i + (f - i > DITHER[y & 1][x & 1] ? 1 : 0))];
}

/** Un resplandor redondo (o medio, apoyado en su base). `r`: radio en píxeles del arte. */
export function glowRows(r, { half = false, flat = 1 } = {}) {
    const H = Math.round(r * flat);
    const rows = [];
    for (let y = -H; y < (half ? 0 : H); y++) {
        let row = '';
        for (let x = -r; x < r; x++) {
            const d = Math.hypot((x + 0.5) / r, (y + 0.5) / H);
            row += ditherTone(d < 1 ? (1 - d) ** 1.5 : 0, x + 64, y + 64);
        }
        rows.push(row);
    }
    return Object.freeze(rows);
}

/** Una bocanada de humo: una bola de borde roto, clara arriba a la derecha. */
export function puffRows(r, seed) {
    const rows = [];
    for (let y = -r; y <= r; y++) {
        let row = '';
        for (let x = -r; x <= r; x++) {
            const d = (x * x + y * y) / (r * r) + (hash2(x >> 1, y >> 1, seed) - 0.5) * 0.35;
            const lit = (x - y) / r + (hash2(x, y, seed + 1) - 0.5) * 0.5;
            row += d > 1 ? '.' : lit > 0.35 ? 'O' : 'o';
        }
        rows.push(row);
    }
    return Object.freeze(rows);
}

/** Un haz que sube: vivo en el centro y abajo, y se deshace hacia los lados y hacia arriba. `half`: medio ancho. */
export function beamRows(half, tall) {
    const rows = [];
    for (let y = 0; y < tall; y++) {
        const up = 1 - (y + 0.5) / tall;
        let row = '';
        for (let x = -half; x < half; x++) {
            const side = Math.abs(x + 0.5) / half;
            row += ditherTone((1 - side ** 1.6) * (1 - up ** 2.2) * 1.05, x + 64, y);
        }
        rows.push(row);
    }
    return Object.freeze(rows);
}

/** Un disco macizo de radio `r` (las bolas de fuego de la cola de la Roca). */
export function discRows(r) {
    const n = Math.ceil(r);
    const rows = [];
    for (let y = -n; y < n; y++) {
        let row = '';
        for (let x = -n; x < n; x++) row += (x + 0.5) ** 2 + (y + 0.5) ** 2 <= r * r ? 'O' : '.';
        rows.push(row);
    }
    return Object.freeze(rows);
}

/** La luz de un hueco redondo: fuerte abajo, donde está el fuego, y muere hacia el borde. */
export function hollowRows(rx, ru) {
    const rows = [];
    for (let y = -ru; y < ru; y++) {
        let row = '';
        for (let x = -rx; x < rx; x++) {
            const inside = ((x + 0.5) / rx) ** 2 + ((y + 0.5) / ru) ** 2 < 1;
            row += inside ? ditherTone(1.05 - Math.hypot((x + 0.5) / (rx * 1.15), (y - ru * 0.7) / (ru * 1.7)), x + 64, y + 64) : '.';
        }
        rows.push(row);
    }
    return Object.freeze(rows);
}
