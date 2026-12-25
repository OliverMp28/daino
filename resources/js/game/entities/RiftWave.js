// La ola de una grieta (T17.6, doc 14): al pasar de una era a otra, un aro de luz se
// abre desde el Dino y el suelo se enciende a los dos lados, en el golpe.
//
// Quien juega mira al Dino y no al cielo: el cambio tiene que notarse donde está mirando.
// Sale de él y se aleja a propósito: una luz que viniera por la derecha se leería como algo
// que esquivar. Va detrás de todo lo que se juega, y no se repite.

import { Container, Sprite, Texture } from 'pixi.js';
import { artSheet } from '../assets/pixelart.js';
import { PIXEL_SCALE } from '../config.js';
import { DINO_CENTER_X } from '../systems/geometry.js';

export const RIFT_WAVE = Object.freeze({
    /** Lo que tarda en irse, y hasta dónde llega (fracción del ancho de la vista). */
    lengthS: 0.9,
    reach: 0.9,
});
/** La cresta de cada lado, de delante a atrás: alto en celdas y cuánto se ve. */
const COLUMNS = Object.freeze([[7, 1], [15, 1], [11, 0.85], [7, 0.65]]);
const COLUMN_CELLS = 3;
/** El suelo que deja encendido detrás. */
const TRAIL_CELLS = 4;
const CREST = 0xffffff;
const GLOW = 0xffd24a;
/** El aro: sus radios, en celdas, y lo que tarda en abrirse. */
const RING = Object.freeze({ radii: Object.freeze([9, 15, 21, 27, 32, 36, 39]), lengthS: 0.5 });

/** Un aro de dos celdas de grueso, con el filo blanco por fuera. */
function ringRows(r) {
    const n = r * 2 + 1;
    return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (__, x) => {
        const d = Math.hypot(x - r, y - r);
        return d > r + 0.4 ? '.' : d > r - 1.2 ? 'O' : d > r - 3 ? '$' : '.';
    }).join(''));
}

export function createRiftWave() {
    const container = new Container({ label: 'rift-wave' });
    const w = COLUMN_CELLS * PIXEL_SCALE;
    const make = (tint, anchorX) => {
        const s = new Sprite(Texture.WHITE);
        s.anchor.set(anchorX, 1);
        s.tint = tint;
        s.alpha = 0;
        container.addChild(s);
        return s;
    };
    const rings = artSheet('rift:ring', Object.fromEntries(RING.radii.map((r, i) => [i, ringRows(r)])));
    const ring = new Sprite(rings[0]);
    ring.anchor.set(0.5);
    ring.scale.set(PIXEL_SCALE);
    ring.alpha = 0;
    container.addChild(ring);
    const trail = make(GLOW, 0);
    const columns = [-1, 1].flatMap((side) => COLUMNS.map(([cells, k], i) => ({ s: make(i < 2 ? CREST : GLOW, 0.5), side, i, cells, k })));
    let t = Infinity;
    let force = 1;

    return {
        container,
        /** @param {number} y  A qué altura está el Dino. @param {number} [strength]  Al ir, entera; al volver a casa, menos. */
        start(y, strength = 1) {
            t = 0;
            ring.position.set(DINO_CENTER_X, y);
            force = strength;
        },
        /** @param {number} dt  @param {{ width: number, groundY: number }} view */
        tick(dt, { width, groundY }) {
            if (t > RIFT_WAVE.lengthS) return;
            t += dt;
            const k = Math.min(1, t / RIFT_WAVE.lengthS);
            const open = t / RING.lengthS;
            ring.alpha = open >= 1 ? 0 : force * (1 - open ** 2);
            ring.texture = rings[Math.min(RING.radii.length - 1, Math.floor(open * RING.radii.length))];
            const front = width * RIFT_WAVE.reach * (1 - (1 - k) ** 2);
            const fade = k >= 1 ? 0 : 1 - k ** 3;
            const left = Math.max(0, DINO_CENTER_X - front);
            trail.position.set(left, groundY);
            trail.setSize(Math.max(1, DINO_CENTER_X + front - left), TRAIL_CELLS * PIXEL_SCALE);
            trail.alpha = 0.9 * force * (k >= 1 ? 0 : 1 - k);
            for (const { s, side, i, cells, k: seen } of columns) {
                const far = front - i * w;
                // A saltos de una celda, como todo lo que se dibuja.
                s.position.set(DINO_CENTER_X + side * Math.round(far / PIXEL_SCALE) * PIXEL_SCALE, groundY);
                s.setSize(w, Math.max(1, Math.round(cells * (1 - 0.4 * k) * force)) * PIXEL_SCALE);
                s.alpha = far < 0 ? 0 : seen * fade;
            }
        },
        dispose() {
            container.parent?.removeChild(container);
            container.destroy({ children: true });
        },
    };
}
