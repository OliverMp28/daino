// La voz de quien anda por el fondo, a la vista (T12.9): tres arcos que salen de la boca y
// se alejan creciendo. Con la canción sonando el juego no canta encima (T22), así que una
// llamada y su respuesta se tienen que VER. Puro y sin Pixi.

import { CALL_RULES } from '../../systems/farCall.js';

/** Medio alto y panza de cada arco, en celdas, del que sale de la boca al que llega lejos. */
const SHAPES = Object.freeze([[3, 1], [5, 2], [8, 3]]);

/**
 *   everyS   Cada cuánto sale un arco, y cuántos por llamada.
 *   lifeS    Lo que vive, y las unidades que se aleja.
 *   lengthS  Lo que dura una llamada entera; si sigue llamando, otra detrás.
 */
export const VOICE = Object.freeze({ arcs: 3, everyS: 0.2, lifeS: 0.95, reach: 46, lengthS: 1.9 });

/**
 * La llamada de lejos (T18, systems/farCall.js): cuánto antes de la primera luz se prepara
 * quien llama (el tren entra, la ballena sube, la trompa se levanta), y lo que aguanta así.
 */
export const FAR_CALL = Object.freeze({ aheadS: CALL_RULES.aheadS, poseS: 0.7, holdS: 5 });

/** El dibujo de un arco `)`, de dos celdas de grueso: se tiene que ver desde lejos. */
function arc([half, belly]) {
    const w = belly + 2;
    return Object.freeze(Array.from({ length: half * 2 + 1 }, (_, i) => {
        const x = Math.round(belly * (1 - ((i - half) / half) ** 2));
        return '.'.repeat(x) + 'OO' + '.'.repeat(w - x - 2);
    }));
}
export const VOICE_ROWS = Object.freeze(SHAPES.map(arc));

/**
 * Un arco de una llamada empezada hace `t` segundos.
 *
 * @param {number} t
 * @param {number} i  Cuál de ellos.
 * @param {{ size: number, dx: number, alpha: number }} out  `dx`, lo que se ha alejado.
 */
export function voiceArc(t, i, out) {
    const k = (t - i * VOICE.everyS) / VOICE.lifeS;
    if (!(k >= 0 && k < 1)) {
        out.alpha = 0;
        return out;
    }
    out.size = Math.min(SHAPES.length - 1, Math.floor(k * SHAPES.length));
    out.dx = VOICE.reach * (1 - (1 - k) ** 1.6);
    out.alpha = Math.min(1, k * 8) * Math.min(1, (1 - k) * 3);
    return out;
}
