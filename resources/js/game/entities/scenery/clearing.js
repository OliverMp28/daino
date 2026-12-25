// Que lo de delante no tape la historia (T12.9). Puro y sin Pixi.
//
// La manada anda por el horizonte y el paisaje cercano le pasa por delante: en el playtest la
// cría se quedaba atrás justo detrás de un arco de hielo. Un plano que cede el paso (`yields`,
// landKit.js) no saca piezas altas mientras se cuenta algo, ni las que seguirían delante cuando
// empiece. Las que ya están a la vista no se quitan: se van por la izquierda como todas.

/** Cada cuánto se corrige a qué paso corre la hora, en segundos. */
const PACE_S = 1.2;
/** Un cambio de hora así, de un fotograma a otro, no es el paso del tiempo (storyBeats.js). */
const JUMP = 0.5;

/** @param {ReadonlyArray<readonly [number, number]>} hours  Las horas (continuas) que tienen que verse. */
export function createClearing(hours) {
    let last = null;
    /** Segundos hasta una hora, si el plan de la canción lo dice; si no, al paso que lleva la hora. */
    let until = null;
    let pace = 0;
    return {
        /**
         * @param {number} hour
         * @param {number} dt
         * @returns {boolean}  Si se ha llegado de golpe (otro intento, la práctica): lo de la vista se decide de nuevo.
         */
        advance(hour, dt) {
            const jumped = last !== null && (hour < last - 0.05 || hour > last + JUMP);
            if (last !== null && !jumped && dt > 0) pace += ((hour - last) / dt - pace) * Math.min(1, dt / PACE_S);
            last = hour;
            return jumped;
        },
        setForecast(fn) {
            until = fn;
        },
        /** Si una pieza que tarda `transitS` segundos en cruzar taparía algo de lo que hay que ver. */
        blocks(transitS) {
            if (until !== null) return hours.some(([from, to]) => until(to) > 0 && until(from) <= transitS);
            return last !== null && hours.some(([from, to]) => last < to && last + pace * transitS >= from);
        },
    };
}
