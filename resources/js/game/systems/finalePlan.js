// Los tiempos del último tramo de La primera canción (T21.5): qué sale de cada muro, a qué paso
// va el mundo mientras se para y cuánto dura cada cosa cuando se acaba la canción. Lo que pasa
// con ello, en game/Finale.js.
//
// Puro.

export const FINALE = Object.freeze({
    /** Quien sale de un muro, en gris: cuándo le llega su luz, o cuándo vuelve en sí si no la tiene. */
    lightS: 0.22,
    wakeS: 0.5,
    /** Un muro que no se ha roto (practicando sin choques) suelta igual a quien llevara, algo después. */
    missedS: 0.35,
    /** Desde el alba: a qué paso se queda el mundo, en cuánto, y cuándo se despliegan todos. */
    calm: 0.62,
    calmS: 2.6,
    wideS: 0.9,
    /** Lo que tarda en sentarse. */
    sitS: 1.5,
});

export const CODA = Object.freeze({
    /** Lo que tarda el gris en cruzar la pantalla, y cuándo se puede pulsar. */
    greyS: 2,
    waitS: 2.5,
    /** Sin que nadie pulse, sigue solo. */
    idleS: 10,
    everyS: 0.85,
    /** Hasta dónde llega el color de cada nota, en anchos de pantalla. */
    pulse: Object.freeze([0.16, 0.26, 0.38]),
    pulseS: 1.6,
    /** De la tercera nota a la cuarta. */
    answerS: 0.78,
    bloomS: 1,
    /**
     * Desde la cuarta nota, con los compases de su música (scripts/music/cues.py, `answer`): lo que
     * dura cantada, cuándo echan a correr los de su orilla y los de la otra, y cuándo ya no queda
     * nadie más que él.
     */
    singS: 1.3,
    leaveS: 1.9,
    farS: 2.4,
    aloneS: 9.6,
    /** Con movimiento reducido no corre nadie: lo que tardan en dejar de verse. */
    fadeS: 3,
    /** Le toca a él. Si nadie pulsa, se va solo. */
    turnS: 6,
    /** Se va (`leave`): lo que tarda en coger carrera, cuándo sale de la pantalla y cuándo acaba todo. */
    runUpS: 0.95,
    goneS: 2.8,
    endS: 9,
    /** Y el tiempo vuelve a correr: lo que tarda el sol en despegar. */
    dayS: 15,
});

/** Lo que se oscurece quien tiene el sol detrás: desde el alba, y cuando el mundo echa a andar otra vez. */
export const BACKLIGHT = Object.freeze({ inS: 4.5, rest: 0.8, coda: 1, codaS: 3 });

/** Por dónde va al irse, `s` segundos después: arranca, y a `goneS` ya no se le ve. Pura. */
export function exitX(s, { from, to }, C = CODA) {
    const v = (to - from) / (C.goneS - C.runUpS / 2);
    return from + v * (s < C.runUpS ? (s * s) / (2 * C.runUpS) : s - C.runUpS / 2);
}

/**
 * Qué sale de cada muro: los cuatro, con las notas largas de la melodía; y desde que sale el
 * sol, uno por muro.
 *
 * @param {ReadonlyArray<number>} walls  Sus golpes, en orden.
 * @param {{ climaxT: number, sunriseT: number, frees: ReadonlyArray<{ who: string, bar: number }>, barS: number }} o
 * @returns {Array<{ t: number, who: string | null }>}  `who` null: el siguiente de los suyos.
 */
export function planFrees(walls, { climaxT, sunriseT, frees, barS }) {
    const out = [];
    for (const { who, bar } of frees) {
        const at = climaxT + bar * barS;
        const t = walls.filter((w) => w >= climaxT - 0.1 && !out.some((o) => o.t === w)).reduce((best, w) => (best === null || Math.abs(w - at) < Math.abs(best - at) ? w : best), null);
        out.push({ t: t ?? at, who });
    }
    for (const w of walls) if (w > sunriseT - 0.05 && !out.some((o) => o.t === w)) out.push({ t: w, who: null });
    return out.sort((a, b) => a.t - b.t);
}

/** A qué paso va el mundo en `t`, y lo que falta por recorrer en segundos a ese paso. Pura. */
export function paceAt(t, { dawnT, slowsT, restT }, F = FINALE) {
    if (t <= dawnT) return { k: 1, leftS: null };
    const eased = Math.min(1, (t - dawnT) / F.calmS);
    const calm = 1 - (1 - F.calm) * eased * eased * (3 - 2 * eased);
    if (t <= slowsT) return { k: calm, leftS: null };
    const u = Math.min(1, (t - slowsT) / (restT - slowsT));
    return { k: calm * (1 - u) ** 2, leftS: (calm * (restT - slowsT) * (1 - u) ** 3) / 3 };
}
