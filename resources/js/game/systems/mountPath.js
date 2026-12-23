// El camino del mamut (T13): dónde está en cada instante de la canción.
//
// Llega al galope desde atrás, alcanza al Dino justo en el portal, lo lleva mientras dura
// el tramo y, al bajarse, se queda atrás despidiéndose. Sale solo del chart (los tramos
// del modo `charge`), así que una partida de práctica que empieza a mitad lo encuentra
// donde toca. En un tramo que llega al final de la canción no hay despedida.
//
// Puro: sin Pixi.

import { MOUNT } from '../config.js';

/**
 * @typedef {Object} MountPlace
 * @property {number} x  Borde izquierdo de su dibujo, en unidades de mundo.
 * @property {'arrive' | 'ride' | 'leave'} act
 */

/**
 * @param {Array<{ t0: number, t1: number }>} rides  Tramos montados, en orden.
 * @param {number} t
 * @returns {MountPlace | null}  null si no está a la vista.
 */
export function mountAt(rides, t) {
    const { xPx, offPx, arriveS, leaveS } = MOUNT;
    for (const { t0, t1 } of rides) {
        if (t < t0 - arriveS || t >= t1 + leaveS) continue;
        if (t < t0) {
            // Viene más deprisa que el Dino y se acompasa a él al llegar.
            const k = 1 - (t0 - t) / arriveS;
            return { x: offPx + (xPx - offPx) * (1 - (1 - k) ** 2), act: 'arrive' };
        }
        if (t < t1) return { x: xPx, act: 'ride' };
        const k = (t - t1) / leaveS;
        return { x: xPx + (offPx - xPx) * k * k, act: 'leave' };
    }
    return null;
}
