// Publicaciones en curso de la sesión (Ola 4): conecta el seguimiento del
// análisis (`api/analysisWatcher.js`) con el navegador y el resto de la UI.
//
//   - Publicar → `trackPublish(level)`. Al terminar el análisis se actualiza la
//     caché del catálogo, se emite `daino:level-updated` (la vista abierta se
//     repinta) y se avisa con un toast: el nivel está LISTO para que su autor
//     elija la dificultad y lo publique.
//   - Elegir dificultad (`changeDifficulty`) y publicar (`confirmPublish`) son
//     inmediatos: el servidor ya generó el chart de cada dificultad al analizar.
//   - Elegir el escenario (`changeScene`, T02) también, y en cualquier estado.
//   - Recargar la página a mitad de un análisis no lo pierde: al iniciar sesión
//     se piden "Míos" y se retoma el seguimiento de los pendientes.
//   - Un aviso no interrumpe una partida: si llega jugando, espera a que se
//     vuelva al menú.
//   - Cerrar sesión detiene todo.

import { fetchBinary, request as apiRequest, upload as apiUpload } from '../api/client.js';
import { createAnalysisWatcher } from '../api/analysisWatcher.js';
import { getLevels, invalidateLevels, markLevelsStale, patchCachedLevel, removeCachedLevel } from '../api/levelsCache.js';
import { createLocalBests } from '../storage/localBests.js';
import { sha256Hex } from '../storage/hash.js';
import { ownSongs, sharedLevelCache } from '../storage/ownSongs.js';
import { DIFFICULTY_NAMES } from '../game/levels/difficulty.js';
import { failureView } from './publishModel.js';
import { showToast } from './toast.js';

/**
 * Evento en window cuando termina el análisis de un nivel que se publica:
 * `detail: { levelId, outcome, level: object|null, status: object|null }`.
 */
export const LEVEL_UPDATED_EVENT = 'daino:level-updated';

/** Estados de la app en los que un aviso molestaría (body[data-app-state]). */
const QUIET_STATES = new Set(['LOADING', 'PLAYING', 'PAUSED']);

/** Avisos ya dados, por trabajo: un mismo desenlace no se anuncia dos veces. */
const announced = new Set();
/** @type {Array<{ message: string, severity: 'info' | 'error' }>} */
const pendingToasts = [];

const localBests = createLocalBests();

const watcher = createAnalysisWatcher({
    fetchStatus: (id) => apiRequest('GET', `/api/levels/${id}/analysis`),
    fetchLevel: (id) => apiRequest('GET', `/api/levels/${id}`),
    isHidden: () => typeof document !== 'undefined' && document.hidden === true,
    onSettled: handleSettled,
});

/**
 * Sigue el análisis de un nivel que se publica (idempotente).
 * @param {{ id: number, title?: string }} level
 */
export function trackPublish(level) {
    watcher.track(level.id, { title: level.title });
}

/**
 * Retoma el seguimiento de los niveles de una lista que siguen analizándose.
 * @param {object[]} levels
 */
export function trackPending(levels) {
    for (const level of levels) {
        if (level?.is_mine === true && level.pending_public === true) trackPublish(level);
    }
}

/**
 * Elige la dificultad de un nivel propio listo para publicar. Inmediato.
 *
 * @param {{ id: number }} level
 * @param {'auto' | number} difficulty
 * @returns {Promise<{ ok: true, level: object } | { ok: false, message: string }>}
 */
export async function changeDifficulty(level, difficulty) {
    const res = await apiRequest('POST', `/api/levels/${level.id}/difficulty`, { body: { difficulty } });
    if (res.ok && res.data?.level) {
        const fresh = res.data.level;
        patchCachedLevel(fresh);
        // El servidor borró la marca de prueba (era de otro chart): la local también.
        localBests.forget(level.id);
        return { ok: true, level: fresh };
    }
    const message = res.data?.message
        ?? res.data?.fields?.difficulty
        ?? `No se pudo cambiar la dificultad (error ${res.status}).`;
    return { ok: false, message };
}

/**
 * Cambia el escenario de un nivel propio (T02.1). Inmediato y en cualquier
 * estado: no toca el chart ni las marcas.
 *
 * @param {{ id: number }} level
 * @param {string | null} scene  Id de un ambiente elegible, o null (Automático).
 * @returns {Promise<{ ok: true, level: object } | { ok: false, message: string }>}
 */
export async function changeScene(level, scene) {
    const res = await apiRequest('POST', `/api/levels/${level.id}/scene`, { body: { scene } });
    if (res.ok && res.data?.level) {
        patchCachedLevel(res.data.level);
        return { ok: true, level: res.data.level };
    }
    const message = res.data?.fields?.scene
        ?? res.data?.message
        ?? `No se pudo cambiar el escenario (error ${res.status}).`;
    return { ok: false, message };
}

/**
 * Publica un nivel propio listo, con la dificultad elegida. Inmediato.
 *
 * @param {{ id: number }} level
 * @returns {Promise<{ ok: true, level: object } | { ok: false, message: string }>}
 */
export async function confirmPublish(level) {
    const res = await apiRequest('POST', `/api/levels/${level.id}/visibility`, { body: { is_public: true } });
    if (res.ok && res.data?.is_public === true) {
        patchCachedLevel(res.data);
        invalidateLevels('public');
        markLevelsStale();
        return { ok: true, level: res.data };
    }
    // Con la revisión encendida no sale todavía: espera a que se apruebe (T07).
    if (res.ok && res.data?.moderation?.state === 'review') {
        patchCachedLevel(res.data);
        return { ok: true, level: res.data };
    }
    const message = res.status === 409 && res.data?.error === 'duplicate_title'
        ? 'Ya tienes un nivel público con ese título. Cámbiale el nombre a este.'
        : (res.data?.message ?? `No se pudo publicar (error ${res.status}).`);
    return { ok: false, message };
}

/**
 * Paso 1 de publicar: sube la canción para que el servidor la analice. Sin
 * analizador, la publica (o la deja esperando revisión) ya.
 *
 * @param {{ id: number, title: string, audio_sha256?: string | null }} level
 * @param {Blob} blob  La canción: la guardada aquí, o el archivo recién elegido.
 * @returns {Promise<{ ok: true, level: object, analyzing: boolean } | { ok: false, message: string }>}
 */
export async function submitSong(level, blob) {
    // El nivel es de ESE audio: con otro, cada obstáculo caería fuera de su golpe. El
    // servidor lo comprueba también; aquí se dice antes de subir megas para nada.
    if (typeof level.audio_sha256 === 'string' && await sha256Hex(await blob.arrayBuffer()) !== level.audio_sha256) {
        return { ok: false, message: `Ese MP3 no es el de «${level.title}». Tiene que ser el mismo archivo; otra canción es otro nivel.` };
    }
    // Queda guardada: no se vuelve a pedir.
    void ownSongs.add(level.audio_sha256, blob);

    const fd = new FormData();
    fd.append('file', blob, 'cancion.mp3');
    const res = await apiUpload(`/api/levels/${level.id}/upload`, fd);
    if (res.ok && res.data?.id === level.id) {
        patchCachedLevel(res.data);
        if (res.status === 202) trackPublish(res.data);
        else invalidateLevels('public');
        return { ok: true, level: res.data, analyzing: res.status === 202 };
    }
    let message = res.data?.message ?? `No se pudo publicar (error ${res.status}).`;
    if (res.status === 409 && res.data?.error === 'duplicate_title') message = 'Ya tienes un nivel público con ese título. Cámbiale el nombre a este.';
    else if (res.status === 413) message = 'Archivo demasiado grande.';
    else if (res.status === 422) message = res.data?.fields?.file ?? 'El archivo no es válido.';
    else if (res.status === 0) message = 'No hay conexión con el servidor.';
    return { ok: false, message };
}

/**
 * Guarda aquí la canción de un nivel propio antes de que su audio desaparezca del
 * servidor. Lo hace posible volver a jugarlo o publicarlo. Si no se puede, se sigue:
 * su autor tiene el archivo original.
 *
 * @param {{ id: number, audio_sha256?: string | null }} level
 */
async function keepSong(level) {
    const sha = level.audio_sha256;
    if (typeof sha !== 'string' || ownSongs.has(sha)) return;
    try {
        let bytes = await sharedLevelCache().getAudio(sha);
        if (bytes === null) {
            const res = await fetchBinary(`/api/levels/${level.id}/file`);
            if (!res.ok) return;
            bytes = await res.arrayBuffer();
        }
        if (await sha256Hex(bytes) === sha) await ownSongs.add(sha, new Blob([bytes], { type: 'audio/mpeg' }));
    } catch (err) {
        console.info('[publishTracker] no se pudo guardar la canción:', err?.message ?? err);
    }
}

/**
 * Renuncia a publicar un nivel listo (o retira uno publicado): vuelve a ser
 * privado y su audio se borra del servidor.
 *
 * @param {{ id: number }} level
 * @returns {Promise<{ ok: true, level: object } | { ok: false, message: string }>}
 */
export async function withdrawPublish(level) {
    await keepSong(level);
    const res = await apiRequest('POST', `/api/levels/${level.id}/visibility`, { body: { is_public: false } });
    if (res.ok && res.data?.id === level.id) {
        patchCachedLevel({ ...res.data, analysis: null });
        invalidateLevels('public');
        return { ok: true, level: res.data };
    }
    return { ok: false, message: res.data?.message ?? `No se pudo retirar (error ${res.status}).` };
}

/**
 * Borra un nivel propio sin publicar: su ficha, sus marcas y la canción guardada aquí.
 *
 * @param {{ id: number, audio_sha256?: string | null }} level
 * @returns {Promise<{ ok: true } | { ok: false, message: string }>}
 */
export async function deleteLevel(level) {
    const res = await apiRequest('DELETE', `/api/levels/${level.id}`);
    // Un 404 es que ya no estaba (borrado en otra pestaña): el resultado es el mismo.
    if (!res.ok && res.status !== 404) {
        return { ok: false, message: res.data?.message ?? `No se pudo borrar (error ${res.status}).` };
    }
    removeCachedLevel(level.id);
    markLevelsStale();
    localBests.forget(level.id);
    await ownSongs.remove(level.audio_sha256);
    return { ok: true };
}

/**
 * Cambia el título y el artista de un nivel propio sin publicar.
 *
 * @param {{ id: number }} level
 * @param {{ title: string, artist: string }} details
 * @returns {Promise<{ ok: true, level: object } | { ok: false, message: string }>}
 */
export async function changeDetails(level, details) {
    const res = await apiRequest('POST', `/api/levels/${level.id}/details`, { body: details });
    if (res.ok && res.data?.level) {
        patchCachedLevel(res.data.level);
        return { ok: true, level: res.data.level };
    }
    const message = res.status === 422 ? 'El título no puede quedar vacío (ni pasar de 120 letras).'
        : (res.data?.message ?? `No se pudo cambiar el nombre (error ${res.status}).`);
    return { ok: false, message };
}

/**
 * Estado del análisis de un nivel, en vivo.
 * @param {number} levelId
 * @param {(status: object) => void} fn
 * @returns {() => void}
 */
export function subscribeAnalysis(levelId, fn) {
    return watcher.subscribe(levelId, fn);
}

/**
 * Reintenta el análisis de un nivel propio cuyo análisis falló.
 * @param {{ id: number, title?: string }} level
 * @returns {Promise<{ ok: boolean, message?: string }>}
 */
export async function retryAnalysis(level) {
    const res = await apiRequest('POST', `/api/levels/${level.id}/analysis`);
    if (res.ok) {
        // El nivel vuelve a estar pendiente: la caché lo refleja ya, sin esperar.
        patchCachedLevel({ id: level.id, pending_public: true, publish_ready: false, analysis: res.data?.analysis ?? null });
        trackPublish(level);
        return { ok: true };
    }
    if (res.status === 409 && res.data?.error === 'already_active') {
        trackPublish(level);
        return { ok: true };
    }
    return { ok: false, message: res.data?.message ?? `No se pudo reintentar (error ${res.status}).` };
}

function handleSettled({ levelId, outcome, level, status, title }) {
    if (level !== null) {
        patchCachedLevel(level);
    } else if (status !== null) {
        // Sin el nivel completo (fallo de red puntual): al menos que la caché no
        // lo siga dando por pendiente, o una vista volvería a seguirlo.
        patchCachedLevel({
            id: levelId, is_public: status.is_public, pending_public: false,
            publish_ready: status.publish_ready === true, analysis: status.analysis,
        });
    }
    if (outcome === 'published') invalidateLevels('public');
    markLevelsStale();
    window.dispatchEvent(new CustomEvent(LEVEL_UPDATED_EVENT, { detail: { levelId, outcome, level, status } }));

    const jobKey = `${levelId}:${status?.analysis?.created_at ?? ''}:${outcome}`;
    if (announced.has(jobKey)) return;
    announced.add(jobKey);
    const name = title ? `«${title}»` : 'Tu nivel';
    if (outcome === 'ready') {
        notify(`${name} está analizado: elige su dificultad en «Míos» y publícalo.`, 'info');
    } else if (outcome === 'published') {
        notify(`${name} ya está publicado${level?.difficulty ? ` en ${DIFFICULTY_NAMES[level.difficulty]}` : ''}.`, 'info');
    } else if (outcome === 'failed') {
        const { retryable } = failureView(status?.analysis?.error?.code);
        notify(`No se pudo analizar ${name}. ${retryable ? 'Puedes reintentarlo desde «Míos».' : 'Revisa el archivo en «Míos».'}`, 'error');
    }
}

function notify(message, severity) {
    if (QUIET_STATES.has(document.body?.dataset.appState ?? '')) {
        pendingToasts.push({ message, severity });
        return;
    }
    showToast(message, severity, 6000);
}

function flushToasts() {
    if (QUIET_STATES.has(document.body?.dataset.appState ?? '')) return;
    while (pendingToasts.length > 0) {
        const { message, severity } = pendingToasts.shift();
        showToast(message, severity, 6000);
    }
}

if (typeof window !== 'undefined') {
    window.addEventListener('daino:auth:login', () => {
        void getLevels('mine').then((res) => {
            if (res.ok) trackPending(res.data.items);
        });
    });
    window.addEventListener('daino:auth:logout', () => {
        watcher.stopAll();
        pendingToasts.length = 0;
    });
    document.addEventListener('visibilitychange', () => {
        // Al volver a la pestaña, el estado real ya, no dentro de 15 s.
        if (!document.hidden) watcher.refresh();
    });
    const observeState = () => {
        new MutationObserver(flushToasts).observe(document.body, { attributes: true, attributeFilter: ['data-app-state'] });
    };
    if (document.body) observeState();
    else document.addEventListener('DOMContentLoaded', observeState, { once: true });
}
