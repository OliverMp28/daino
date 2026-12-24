// Los fósiles encontrados, en este navegador (T14.1).
//
// La misma regla que las marcas (localBests.js): cada uno es de quien lo encontró, así
// que los de quien juega sin sesión y los de cada cuenta van aparte. Con sesión, el
// servidor guarda los suyos y aquí se suman (`merge`): uno cogido sin conexión no se
// pierde, y sube con la siguiente partida de ese nivel.
//
// Se guardan al cogerlos, no al terminar: chocar después no los quita. El
// almacenamiento se inyecta, y puede lanzar (modo privado, cuota, bloqueado).

import { ALL_FOSSILS, fossilCount } from '../game/systems/fossils.js';

const STORAGE_KEY = 'daino:fossils';
const ANONYMOUS = 'anon';

/**
 * @param {{ storage?: Storage | null, who?: () => string | null, onChange?: () => void }} [deps]
 *        `who`: quién juega ahora (su `vout_id`), o null sin sesión. `onChange`: cuando
 *        cambia lo que tiene.
 */
export function createLocalFossils(deps = {}) {
    const storage = deps.storage !== undefined ? deps.storage : safeLocalStorage();
    const who = deps.who ?? (() => null);
    const changed = deps.onChange ?? (() => {});
    const prefix = () => `${who() ?? ANONYMOUS}/`;

    /** Copia en memoria: sin almacenamiento, al menos duran la visita. */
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

    /** Suma una máscara a un nivel. @returns {boolean} true si había alguno nuevo. */
    function sum(levelId, mask) {
        const key = prefix() + levelId;
        const had = (Number(map[key]) || 0) & ALL_FOSSILS;
        const now = had | (mask & ALL_FOSSILS);
        if (now === had) return false;
        map[key] = now;
        return true;
    }

    function save() {
        try {
            storage?.setItem(STORAGE_KEY, JSON.stringify(map));
        } catch {
            // Cuota o bloqueado: quedan en memoria (y, con sesión, en el servidor).
        }
        changed();
    }

    return {
        /** Los de un nivel, como máscara. */
        get(levelId) {
            return (Number(map[prefix() + levelId]) || 0) & ALL_FOSSILS;
        },

        /** Uno cogido. @returns {boolean} true si no lo tenía. */
        add(levelId, id) {
            if (!Number.isInteger(levelId) || levelId <= 0) throw new Error('localFossils: levelId inválido');
            // Otra pestaña puede haber guardado los suyos mientras tanto.
            for (const [key, mask] of Object.entries(read())) map[key] = (Number(map[key]) || 0) | (Number(mask) || 0);
            const isNew = sum(levelId, 1 << id);
            if (isNew) save();
            return isNew;
        },

        /** Los que dice el servidor que tiene quien juega. @param {Record<string, number>} levels */
        merge(levels) {
            let any = false;
            for (const [levelId, mask] of Object.entries(levels ?? {})) any = sum(levelId, Number(mask) || 0) || any;
            if (any) save();
        },

        /** Cuántos tiene en total quien juega ahora. */
        total() {
            const own = prefix();
            return Object.entries(map).reduce((n, [key, mask]) => (key.startsWith(own) ? n + fossilCount(Number(mask) || 0) : n), 0);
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
