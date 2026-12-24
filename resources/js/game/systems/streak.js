// La racha (T15.3, doc 14): golpes clavados seguidos, y cuánto despierta con ellos el
// mundo.
//
// Hasta aquí jugar bien o mal se veía igual: el fondo contaba su historia sin mirarte.
// Ahora cada nivel de la racha SUMA algo a lo que ya se ve y se oye; sin racha, el juego
// es exactamente el de siempre. Nadie pierde nada por no clavarlos.
//
// Un golpe que se supera sin clavarlo no lo borra todo: baja un nivel y se sigue desde
// ahí. Volver a cero por un descuido castiga más de lo que enseña.
//
// No son puntos: los puntos ya cuentan la precisión (scoring.js).
//
// Puro.

export const STREAK_RULES = Object.freeze({
    /** Golpes seguidos con los que se llega a cada nivel (1…4). */
    levels: Object.freeze([4, 9, 16, 26]),
    /**
     * En un nivel corto o con pocos golpes, el último llega como mucho con esta parte
     * de ellos: si no, media canción no lo vería nadie.
     */
    maxShare: 0.4,
    /** Desde el tercer nivel el fondo contesta: una vez de cada tantos golpes. */
    answerEvery: 4,
});

/** Los umbrales de un nivel con `actions` acciones. */
export function streakLevels(actions, rules = STREAK_RULES) {
    const last = rules.levels.at(-1);
    const k = Math.min(1, (actions * rules.maxShare) / last);
    // Encogidos, siguen siendo crecientes y nunca a la primera.
    let prev = 1;
    return rules.levels.map((n) => (prev = Math.max(prev + 1, Math.round(n * k))));
}

/** @param {number} actions  Acciones del nivel. */
export function createStreak(actions, rules = STREAK_RULES) {
    const levels = streakLevels(actions, rules);
    let count = 0;
    let best = 0;
    const levelOf = (n) => levels.filter((x) => n >= x).length;

    return {
        /**
         * Un golpe clavado.
         * @returns {{ count: number, level: number, up: boolean, answer: boolean }}
         *   `up`: acaba de subir de nivel. `answer`: el fondo contesta a este.
         */
        hit() {
            const before = levelOf(count);
            count++;
            best = Math.max(best, count);
            const level = levelOf(count);
            const since = count - levels[2];
            return { count, level, up: level > before, answer: since >= 0 && since % rules.answerEvery === 0 };
        },

        /**
         * Una acción superada sin clavarla.
         * @returns {boolean} true si la racha ha bajado de nivel.
         */
        miss() {
            const level = levelOf(count);
            // El principio del nivel anterior.
            count = level >= 2 ? levels[level - 2] : 0;
            return level > levelOf(count);
        },

        get count() {
            return count;
        },
        get level() {
            return levelOf(count);
        },
        /** La más larga de la partida. */
        get best() {
            return best;
        },
    };
}
