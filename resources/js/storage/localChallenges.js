// Lo que este navegador sabe de los retos (T20): quién es sin cuenta y cómo se llama, cómo iba
// cada uno la última vez que se miró y las carreras que no se pudieron mandar.
//
// La clave es un número al azar: no dice quién juega, solo que vuelve el mismo navegador. Sin
// ella, quien juega sin cuenta no podría mejorar su carrera ni saber que le han pasado.
//
// En un mismo navegador puede jugar más de una persona, o la misma con cuenta y sin ella. Lo
// que se recuerda de un reto es de quien lo jugó: si no, al cerrar la sesión saldría «te han
// pasado» sin que nadie haya pasado a nadie.

const KEY = 'daino:guest_key';
const STATE = 'daino:challenges:2';
const ANONYMOUS = 'anon';
/** Los retos que se recuerdan. */
const MAX_SEEN = 60;
/** Lo que espera una carrera hecha sin cuenta a que su dueño vuelva con ella. */
const OFFER_MS = 60 * 60_000;

/** @typedef {{ hash: string, run: object }} Unsent */

/** @param {{ storage?: Storage | null, random?: () => string, who?: () => string | null, now?: () => number }} [deps] */
export function createLocalChallenges(deps = {}) {
    const storage = deps.storage !== undefined ? deps.storage : safeLocalStorage();
    const random = deps.random ?? randomKey;
    const who = deps.who ?? (() => null);
    const now = deps.now ?? (() => Date.now());
    /**
     * `seen` y `unsent`, por persona y reto. `name`: el que se ha puesto quien juega sin
     * cuenta. `accounts`: con qué cuenta se jugó aquí cada reto. `offered`: de cuáles se fue a
     * iniciar sesión. `others`: en cuáles la carrera sin cuenta no es de quien ha entrado.
     */
    let state = { name: null, nameSent: true, seen: {}, unsent: {}, accounts: {}, offered: {}, others: {} };
    let key = null;

    try {
        const saved = JSON.parse(storage?.getItem(STATE) ?? 'null');
        if (saved !== null && typeof saved === 'object') state = { ...state, ...saved };
    } catch { /* roto o bloqueado: se empieza de nuevo */ }

    const save = () => {
        for (const map of [state.seen, state.accounts, state.offered, state.others]) {
            for (const old of Object.keys(map).slice(0, -MAX_SEEN)) delete map[old];
        }
        try {
            storage?.setItem(STATE, JSON.stringify(state));
        } catch { /* sin sitio: vale para esta visita */ }
    };
    const at = (code, by = who()) => `${by ?? ANONYMOUS}/${code}`;
    /** De un mapa por persona y reto, lo de quien juega ahora, por reto. */
    const mine = (map) => {
        const prefix = at('');
        return Object.fromEntries(Object.entries(map).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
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

        /** Cómo se llama quien juega aquí sin cuenta. */
        get name() {
            return state.name;
        },
        setName(name) {
            if (name === state.name) return;
            state.name = name;
            state.nameSent = false;
            save();
        },
        /** ¿Falta decírselo al servidor? */
        get nameWaits() {
            return !state.nameSent;
        },
        nameArrived(name) {
            if (name !== state.name) return;
            state.nameSent = true;
            save();
        },

        /** ¿Ha entrado ya en algún reto, o lo ha intentado? Si no, no hay nada que hablar con el servidor. */
        get any() {
            return Object.keys(mine(state.seen)).length > 0 || Object.keys(mine(state.unsent)).length > 0;
        },

        /** @returns {Record<string, { rank: number, total: number }>} */
        get seen() {
            return mine(state.seen);
        },

        /** Así iba al mirarlo. */
        look(code, { rank, total }) {
            delete state.seen[at(code)];
            state.seen[at(code)] = { rank, total };
            save();
        },

        forget(code) {
            delete state.seen[at(code)];
            delete state.unsent[at(code)];
            if (who() !== null) delete state.accounts[code];
            save();
        },

        /** Quien ha entrado con su cuenta juega este reto con ella. */
        joined(code, username) {
            if (state.accounts[code] === username) return;
            delete state.accounts[code];
            state.accounts[code] = username;
            save();
        },
        /** Sin cuenta: quién jugó este reto aquí con la suya. */
        accountIn: (code) => (who() === null ? (state.accounts[code] ?? null) : null),
        /** ¿Hay retos jugados con una cuenta que ahora no está? */
        get accountsAway() {
            return who() === null && Object.keys(state.accounts).length > 0;
        },

        /** Quien juega sin cuenta se va a iniciar sesión desde este reto: lo que hizo es suyo. */
        offer(code) {
            if (who() !== null) return;
            state.offered[code] = now();
            save();
        },
        /** ¿Venía de iniciar sesión desde aquí? Una vez. */
        takeOffer(code) {
            if (who() === null || state.offered[code] === undefined) return false;
            const fresh = now() - state.offered[code] < OFFER_MS;
            delete state.offered[code];
            save();
            return fresh;
        },

        /** «No era yo»: la carrera que se hizo aquí sin cuenta es de otra persona. */
        disown(code) {
            state.others[at(code)] = true;
            save();
        },
        disowned: (code) => who() !== null && state.others[at(code)] === true,

        /**
         * Una carrera que no ha llegado: se guarda la mejor de cada reto.
         * @param {string | null} [by]  De quién es, si ya no es quien juega ahora.
         */
        keep(code, hash, run, by = who()) {
            const had = state.unsent[at(code, by)];
            if (had?.hash === hash && had.run.points > run.points) return;
            state.unsent[at(code, by)] = { hash, run };
            save();
        },

        /** Ya ha llegado, o no va a llegar nunca. Si la que espera es mejor que esa, se queda. */
        sent(code, run, by = who()) {
            const had = state.unsent[at(code, by)];
            if (had === undefined || had.run.points > run.points) return;
            delete state.unsent[at(code, by)];
            save();
        },

        /** Las que faltan por mandar de quien juega ahora. @returns {Array<[string, Unsent]>} */
        unsent: () => Object.entries(mine(state.unsent)),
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
