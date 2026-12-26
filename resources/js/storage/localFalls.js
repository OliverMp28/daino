// Cuántas veces ha chocado quien juega y con qué ropa, en este navegador (T18), y por qué nota
// va (T21.3). Solo sirve para lo que enseñan entities/scenery/fallen.js y audio/fallTune.js: no
// es una marca y no sale de aquí.

const STORAGE_KEY = 'daino:falls';
const KEEP = 3;

/** @param {{ storage?: Storage | null, who?: () => string | null }} [deps]  Como en localFossils.js. */
export function createLocalFalls(deps = {}) {
    const storage = deps.storage !== undefined ? deps.storage : safeLocalStorage();
    const key = () => (deps.who ?? (() => null))() ?? 'anon';
    let map = {};
    try {
        const parsed = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}');
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) map = parsed;
    } catch {
        // Vacío, y ya está.
    }

    const get = () => {
        const own = map[key()];
        return {
            count: Number.isInteger(own?.count) && own.count > 0 ? own.count : 0,
            outfits: Array.isArray(own?.outfits) ? own.outfits.filter((o) => typeof o === 'string').slice(0, KEEP) : [],
        };
    };
    const notes = () => {
        const n = map[key()]?.notes;
        return Number.isInteger(n) && n > 0 ? n : 0;
    };
    const save = (own) => {
        map[key()] = own;
        try {
            storage?.setItem(STORAGE_KEY, JSON.stringify(map));
        } catch {
            // Cuota o bloqueado: dura la visita.
        }
    };
    return {
        get,
        /** Cuántas notas han sonado ya al chocar. */
        notes,
        /** Ha sonado una más. */
        heard() {
            save({ ...get(), notes: notes() + 1 });
        },
        /** Un choque más. @param {string | null} outfit */
        add(outfit) {
            const { count, outfits } = get();
            save({ count: count + 1, outfits: outfit === null ? outfits : [outfit, ...outfits.filter((o) => o !== outfit)].slice(0, KEEP), notes: notes() });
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
