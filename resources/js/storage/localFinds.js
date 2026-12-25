// Lo encontrado que no es de un nivel (T18, game/finds.js), en este navegador. La misma regla
// que los fósiles (localFossils.js): cada cosa es de quien la encontró, se guarda en el acto
// y lo que diga el servidor se suma, nunca quita.

const STORAGE_KEY = 'daino:finds';
const ANONYMOUS = 'anon';

/**
 * @param {{ storage?: Storage | null, who?: () => string | null, onChange?: () => void }} [deps]  Como en localFossils.js.
 */
export function createLocalFinds(deps = {}) {
    const storage = deps.storage !== undefined ? deps.storage : safeLocalStorage();
    const who = deps.who ?? (() => null);
    const changed = deps.onChange ?? (() => {});
    const key = () => who() ?? ANONYMOUS;

    /** De cada persona, su lista. Copia en memoria: sin almacenamiento, al menos dura la visita. */
    let map = read();

    function read() {
        if (storage === null) return {};
        try {
            const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
            return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
            return {};
        }
    }

    const mine = () => (Array.isArray(map[key()]) ? map[key()].filter((id) => typeof id === 'string') : []);

    /** @returns {boolean} true si había alguno nuevo. */
    function sum(ids) {
        const now = [...new Set([...mine(), ...ids.filter((id) => typeof id === 'string')])];
        if (now.length === mine().length) return false;
        map = { ...map, [key()]: now };
        try {
            storage?.setItem(STORAGE_KEY, JSON.stringify(map));
        } catch {
            // Cuota o bloqueado: quedan en memoria (y, con sesión, en el servidor).
        }
        changed();
        return true;
    }

    return {
        all: mine,
        has: (id) => mine().includes(id),
        /** @returns {boolean} true si no lo tenía. */
        add(id) {
            // Otra pestaña puede haber guardado algo mientras tanto.
            map = { ...map, ...read() };
            return sum([id]);
        },
        /** Lo que dice el servidor que tiene quien juega. */
        merge(ids) {
            if (Array.isArray(ids)) sum(ids);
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
