// La mejor carrera de cada nivel, entera (T20): con ella se reta a alguien en cualquier
// momento, no solo justo después de jugarla.
//
// Es la cinta (systems/tape.js), un par de KB, y es de quien la hizo, como las marcas
// (localBests.js). Va con el hash del nivel: si el nivel cambia, ya no vale.

const STORAGE_KEY = 'daino:runs:1';
const ANONYMOUS = 'anon';
/** Los niveles de los que se recuerda; al pasar de ahí se olvida lo jugado hace más tiempo. */
export const MAX_RUNS = 40;
/** Lo que espera una carrera ofrecida (`offer`) a que su dueño vuelva con su cuenta. */
const OFFER_MS = 60 * 60_000;

/**
 * @typedef {Object} SavedRun
 * @property {string} hash        El chart con el que se jugó (`chart_hash` del nivel).
 * @property {number} points
 * @property {number} percentage
 * @property {number} reached_ms
 * @property {string} tape
 * @property {string} skin
 * @property {string | null} outfit
 */

/**
 * @param {{ storage?: Storage | null, now?: () => number, who?: () => string | null }} [deps]
 */
export function createLocalRuns(deps = {}) {
    const storage = deps.storage !== undefined ? deps.storage : safeLocalStorage();
    const now = deps.now ?? (() => Date.now());
    const who = deps.who ?? (() => null);
    const keyFor = (levelId) => `${who() ?? ANONYMOUS}/${levelId}`;
    /** Lo de esta visita, por si el navegador no deja guardar nada. */
    let memory = {};

    function readAll() {
        if (storage === null) return memory;
        try {
            const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
            return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
            return memory;
        }
    }

    /** Si no cabe, se va soltando lo más viejo. */
    function writeAll(map) {
        const keys = Object.keys(map).sort((a, b) => (map[b].at ?? 0) - (map[a].at ?? 0));
        for (let keep = Math.min(MAX_RUNS, keys.length); keep > 0; keep = Math.floor(keep / 2)) {
            const kept = Object.fromEntries(keys.slice(0, keep).map((k) => [k, map[k]]));
            memory = kept;
            if (storage === null) return;
            try {
                storage.setItem(STORAGE_KEY, JSON.stringify(kept));
                return;
            } catch { /* cuota: con la mitad */ }
        }
    }

    return {
        /**
         * @param {number} levelId
         * @param {string | null} hash  El del nivel ahora.
         * @returns {SavedRun | null}
         */
        get(levelId, hash) {
            const map = readAll();
            const fits = (run) => run !== undefined && run.hash === hash && typeof run.tape === 'string';
            const run = map[keyFor(levelId)];
            // Se hizo sin cuenta, y quien la hizo se fue a entrar con la suya para retar con ella.
            const offered = map[`${ANONYMOUS}/${levelId}`];
            if (who() !== null && fits(offered) && now() - (offered.offered ?? -Infinity) < OFFER_MS && !(fits(run) && run.points >= offered.points)) return offered;
            return fits(run) ? run : null;
        },

        /** Quien juega sin cuenta va a iniciar sesión para retar con esta carrera. */
        offer(levelId) {
            const map = readAll();
            const run = map[`${ANONYMOUS}/${levelId}`];
            if (who() !== null || run === undefined) return;
            run.offered = now();
            writeAll(map);
        },

        /**
         * Guarda una carrera si es la mejor de ese nivel.
         * @param {number} levelId
         * @param {SavedRun} run
         */
        record(levelId, run) {
            const map = readAll();
            const key = keyFor(levelId);
            const had = map[key];
            if (had?.hash === run.hash && (had.points > run.points || (had.points === run.points && had.reached_ms >= run.reached_ms))) return;
            map[key] = { ...run, at: now() };
            writeAll(map);
        },
    };
}

function safeLocalStorage() {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
        return null;
    }
}
