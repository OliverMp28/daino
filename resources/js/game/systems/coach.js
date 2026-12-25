// Cuándo se escribe cómo ha caído una pulsación (T22.7, doc 14).
//
// PERFECTO, BIEN, PRONTO y TARDE son para aprender. Quien ya sabe tiene la luz del suelo,
// que se enciende dorada o celeste, y una palabra en cada salto de cada nivel es ruido encima
// de la canción. Así que se callan solas, sin ningún ajuste que buscar:
//
//   - Aprendiendo un modo (hasta `learnHits` golpes a ritmo en él, contando los de otros
//     días) y en práctica: todas.
//   - Después, solo PRONTO y TARDE, y solo si se repite: `trend` seguidas hacia el mismo
//     lado es una costumbre que se puede corregir; una suelta no dice nada.
//   - Siempre, lo que explica algo que si no parecería un fallo del juego: que se ha pulsado
//     cansado, o que ahí se habría chocado (practicando sin choques).
//
// Cada modo se aprende por su cuenta: quien salta con los ojos cerrados es nuevo en su primer
// duelo.
//
// Puro: sin Pixi, sin almacenamiento.

export const COACH = Object.freeze({
    learnHits: 12,
    trend: 2,
    /** Lo que se calla tras avisar de una costumbre. */
    quietS: 8,
});

const ALWAYS = new Set(['spent', 'bump']);
const NAILED = new Set(['perfect', 'good']);

/**
 * @param {{ practice?: boolean, learned?: (mode: string) => number }} [o]
 *        `learned`: los golpes a ritmo que ya llevaba dados en ese modo.
 */
export function createCoach({ practice = false, learned = () => 0 } = {}) {
    /** Golpes a ritmo por modo: los de antes y los de esta partida. */
    const hits = new Map();
    let side = null;
    let run = 0;
    let quietUntil = -Infinity;
    const of = (mode) => {
        if (!hits.has(mode)) hits.set(mode, { before: learned(mode), now: 0 });
        return hits.get(mode);
    };

    return {
        /**
         * ¿Se escribe esto? Cuenta la pulsación.
         * @param {keyof typeof import('./beatMarks.js').VERDICTS} verdict
         * @param {string} mode  Modo de movimiento en el que ha caído.
         * @param {number} t     Instante de canción.
         */
        speaks(verdict, mode, t) {
            if (ALWAYS.has(verdict)) return true;
            const h = of(mode);
            const learning = practice || h.before + h.now < COACH.learnHits;
            if (NAILED.has(verdict)) {
                h.now++;
                side = null;
                return learning;
            }
            run = side === verdict ? run + 1 : 1;
            side = verdict;
            if (learning) return true;
            if (run < COACH.trend || t < quietUntil) return false;
            quietUntil = t + COACH.quietS;
            return true;
        },

        /** Lo aprendido en esta partida, para guardarlo: golpes a ritmo de cada modo. */
        gained() {
            return [...hits].filter(([, h]) => h.now > 0).map(([mode, h]) => ({ mode, hits: h.now }));
        },
    };
}
