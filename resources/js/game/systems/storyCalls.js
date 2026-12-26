// Quién llama a Daino en una historia de autor, y cuándo (T21.4): entra, enciende sus cuatro
// luces con el pulso y se le contesta solo. Lo dibujan la capa de la era en la que se esté
// (scenery/Kin.js, scenery/Crew.js) y entities/FarCall.js.
//
// Puro.

export const STORY_CALL = Object.freeze({
    /** Lo que se le deja para entrar corriendo antes de su primera luz. */
    enterS: 1.7,
    /** Golpes desde la última luz hasta que se le contesta. */
    waitBeats: 2,
});

/**
 * @param {ReadonlyArray<{ t: number, who: string }>} callers
 * @param {ReadonlyArray<number>} beats  Los golpes de la canción.
 */
export function planStoryCalls(callers, beats, beatS = 0.5, R = STORY_CALL) {
    return callers.map(({ t, who }) => {
        const at = beats.findIndex((b) => b >= t + R.enterS);
        const beat = (i) => (at >= 0 ? beats[at + i] : undefined) ?? t + R.enterS + i * beatS;
        return Object.freeze({ who, t, notes: Object.freeze([0, 1, 2, 3].map(beat)), answerT: beat(3 + R.waitBeats) });
    });
}

/**
 * @param {ReturnType<typeof planStoryCalls>} calls
 * @param {number} from  Por dónde se empieza (práctica): a quien ya se encontró, se le lleva.
 */
export function createStoryCalls(calls, from = 0) {
    const steps = calls.flatMap((c) => [
        { t: c.t, act: 'enters', who: c.who },
        ...c.notes.map((t, i) => ({ t, act: i === 0 ? 'starts' : 'note', who: c.who })),
        { t: c.answerT, act: 'answered', who: c.who },
    ]);
    const met = calls.filter((c) => c.t < from).map((c) => c.who);
    let next = steps.findIndex((s) => s.t >= from && !met.includes(s.who));
    if (next < 0) next = steps.length;
    return {
        /** A quién se había encontrado ya al empezar. */
        met,
        /** Lo que pasa hasta `t`, en orden. @param {(act: string, who: string) => void} fn */
        advance(t, fn) {
            while (next < steps.length && steps[next].t <= t) {
                const s = steps[next++];
                fn(s.act, s.who);
            }
        },
    };
}
