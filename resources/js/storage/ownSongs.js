// Las canciones propias guardadas en este navegador (T07).
//
// Un nivel privado no tiene su audio en el servidor (Local-First): lo tiene quien lo
// creó. Aquí se guarda el MP3 al crear el nivel, para que jugarlo y publicarlo no
// vuelvan a pedir el archivo. La vista necesita saber AL PINTAR si la canción está
// (cambia qué hace pulsar la tarjeta), así que se lleva la lista de hashes en
// memoria; los bytes viven en la caché (levelCache, almacén `own`).

import { createLevelCache } from './levelCache.js';

/** @type {import('./levelCache.js').LevelCache | null} */
let shared = null;

/** La caché de niveles de la app: una sola (cargar, guardar y borrar hablan de lo mismo). */
export function sharedLevelCache() {
    shared ??= createLevelCache();
    return shared;
}

/**
 * @param {() => import('./levelCache.js').LevelCache} getCache
 */
export function createOwnSongs(getCache) {
    /** @type {Set<string>} */
    let hashes = new Set();
    /** @type {Promise<void> | null} */
    let loading = null;

    async function refresh() {
        hashes = new Set(await getCache().ownHashes());
    }

    return {
        /** Resuelve cuando `has` ya dice la verdad. Solo lee la primera vez. */
        ready() {
            loading ??= refresh();
            return loading;
        },
        refresh() {
            loading = refresh();
            return loading;
        },
        /** @param {string | null | undefined} sha */
        has(sha) {
            return typeof sha === 'string' && hashes.has(sha);
        },
        /**
         * @param {string | null | undefined} sha
         * @param {Blob} blob
         */
        async add(sha, blob) {
            if (typeof sha !== 'string') return;
            await getCache().putOwn(sha, blob);
            // Se relee: guardar una puede haber desalojado otra, o no haber cabido.
            await this.refresh();
        },
        /** @param {string | null | undefined} sha @returns {Promise<Blob | null>} */
        async blob(sha) {
            if (typeof sha !== 'string') return null;
            const blob = await getCache().getOwn(sha);
            if (blob === null && hashes.has(sha)) await this.refresh();
            return blob;
        },
        /** @param {string | null | undefined} sha */
        async remove(sha) {
            if (typeof sha !== 'string') return;
            await getCache().dropOwn(sha);
            hashes.delete(sha);
        },
        /** Cuántas hay (tras `ready`). */
        get size() {
            return hashes.size;
        },
    };
}

export const ownSongs = createOwnSongs(sharedLevelCache);
