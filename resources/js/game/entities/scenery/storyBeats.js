// Los momentos de una historia del fondo (T12.9): qué está pasando y desde hace cuántos
// segundos. Puro y sin Pixi.
//
// CUÁNDO pasa algo lo dice la hora del cielo, que pone la canción (skyClock.js). CUÁNTO DURA
// lo dice lo que se cuenta: una noche dura ocho segundos en una canción y cuarenta en otra, y
// quien anda por el fondo no puede correr cinco veces más para que le dé tiempo. Por eso cada
// momento empieza a su hora, pero no antes de que el anterior se haya podido ver (`minS`), y
// dentro de él todo va en segundos de verdad.

/** Segundos que se dan por pasados en un momento al que no se ha llegado viéndolo. */
export const SETTLED_S = 999;

/** Horas de cielo que, de un fotograma a otro, ya no son el paso del tiempo: otro intento, la práctica, el panel dev. */
const JUMP = Object.freeze({ ahead: 0.5, back: 0.05 });

/**
 * @typedef {object} Beat
 * @property {string} id
 * @property {number} hour    Desde qué hora (continua: las 5:00 son 29), si el anterior ya se ha visto.
 * @property {number} [minS]  Lo que dura como poco.
 * @property {{ hour: number, leadS: number }} [before]  Aunque no sea su hora, cuando falten `leadS`
 *   segundos para esta otra: lo que tiene que haber pasado antes de que acabe la canción.
 */

/** @param {ReadonlyArray<Beat>} beats  En orden; el primero vale desde siempre. */
export function createBeats(beats) {
    let index = 0;
    let s = SETTLED_S;
    let last = null;
    /** El momento de una hora, sin haberlo visto llegar. */
    function settle(hour) {
        last = hour;
        index = 0;
        while (index + 1 < beats.length && hour >= beats[index + 1].hour) index++;
        s = SETTLED_S;
    }
    return {
        settle,
        get id() { return beats[index].id; },
        /** Segundos que lleva este momento. */
        get s() { return s; },
        /**
         * @param {number} hour
         * @param {number} dt
         * @param {((hour: number) => number) | null} [until]  Cuántos segundos faltan para una hora, si se sabe.
         * @returns {boolean}  Si se ha llegado de golpe: hay que colocarlo todo en su sitio.
         */
        advance(hour, dt, until = null) {
            if (last === null || hour - last > JUMP.ahead || hour < last - JUMP.back) {
                settle(hour);
                return true;
            }
            last = hour;
            s += dt;
            const next = beats[index + 1];
            const due = next !== undefined && (hour >= next.hour || (until !== null && next.before !== undefined && until(next.before.hour) <= next.before.leadS));
            if (due && s >= (beats[index].minS ?? 0)) {
                index++;
                s = 0;
            }
            return false;
        },
    };
}

/** El valor de una lista `[segundo, valor]` a los `s` segundos: el último que ha empezado. */
export function cue(list, s) {
    let out = list[0][1];
    for (const [from, value] of list) if (s >= from) out = value;
    return out;
}
