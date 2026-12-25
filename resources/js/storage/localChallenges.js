// Lo que este navegador sabe de los retos (T20): quién es sin cuenta, cómo iba cada uno la
// última vez que se miró y las carreras que no se pudieron mandar.
//
// La clave es un número al azar: no dice quién juega, solo que vuelve el mismo navegador. Sin
// ella, quien juega sin cuenta no podría mejorar su carrera ni saber que le han pasado.

const KEY = 'daino:guest_key';
const STATE = 'daino:challenges:1';
/** Los retos que se recuerdan. */
const MAX_SEEN = 60;

/** @typedef {{ who: string | null, hash: string, run: object }} Unsent */

/** @param {{ storage?: Storage | null, random?: () => string, who?: () => string | null }} [deps] */
export function createLocalChallenges(deps = {}) {
    const storage = deps.storage !== undefined ? deps.storage : safeLocalStorage();
    const random = deps.random ?? randomKey;
    const who = deps.who ?? (() => null);
    let state = { seen: {}, unsent: {} };
    let key = null;

    try {
        const saved = JSON.parse(storage?.getItem(STATE) ?? 'null');
        if (saved !== null && typeof saved === 'object') state = { seen: { ...saved.seen }, unsent: { ...saved.unsent } };
    } catch { /* roto o bloqueado: se empieza de nuevo */ }

    const save = () => {
        try {
            storage?.setItem(STATE, JSON.stringify(state));
        } catch { /* sin sitio: vale para esta visita */ }
    };

    return {
        /** La clave de este navegador; se crea la primera vez que hace falta. */
        key() {
            if (key !== null) return key;
            try {
                key = storage?.getItem(KEY) ?? null;
                if (key === null || !/^[0-9a-f]{32}$/.test(key)) {
                    key = random();
                    storage?.setItem(KEY, key);
                }
            } catch {
                key ??= random();
            }
            return key;
        },

        /** ¿Ha entrado ya en algún reto, o lo ha intentado? Si no, no hay nada que hablar con el servidor. */
        get any() {
            return Object.keys(state.seen).length > 0 || Object.keys(state.unsent).length > 0;
        },

        /** @returns {Record<string, { rank: number, total: number }>} */
        get seen() {
            return state.seen;
        },

        /** Así iba al mirarlo. */
        look(code, { rank, total }) {
            delete state.seen[code];
            state.seen[code] = { rank, total };
            for (const old of Object.keys(state.seen).slice(0, -MAX_SEEN)) delete state.seen[old];
            save();
        },

        forget(code) {
            delete state.seen[code];
            delete state.unsent[code];
            save();
        },

        /** Una carrera que no ha llegado: se guarda la mejor de cada reto. */
        keep(code, hash, run) {
            const had = state.unsent[code];
            if (had?.who === who() && had.hash === hash && had.run.points > run.points) return;
            state.unsent[code] = { who: who(), hash, run };
            save();
        },

        /** Ya ha llegado, o no va a llegar nunca. Si la que espera es mejor que esa, se queda. */
        sent(code, run) {
            const had = state.unsent[code];
            if (had === undefined || had.who !== who() || had.run.points > run.points) return;
            delete state.unsent[code];
            save();
        },

        /** Las que faltan por mandar de quien juega ahora. @returns {Array<[string, Unsent]>} */
        unsent() {
            return Object.entries(state.unsent).filter(([, u]) => u.who === who());
        },
    };
}

function randomKey() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeLocalStorage() {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
        return null;
    }
}
