// Cuántas canciones de jugadores hay sin revisar (T07), para quien modera: el número
// de su pestaña y un aviso al entrar. Lo demás de moderar se carga aparte
// (ui/moderation.js); esto es lo único que está en el arranque.

import { getUser, request as apiRequest } from '../api/client.js';
import { showToast } from './toast.js';

/** `detail: { count: number }`, en window. */
export const MODERATION_COUNT_EVENT = 'daino:moderation-count';

/** @type {number | null} */
let count = null;
let announced = false;

/** @returns {number | null}  null si aún no se sabe (o no se modera). */
export function newSongsCount() {
    return count;
}

/** @param {number | null} next */
export function setNewSongsCount(next) {
    count = next;
    window.dispatchEvent(new CustomEvent(MODERATION_COUNT_EVENT, { detail: { count: next ?? 0 } }));
}

async function load() {
    if (getUser()?.can_moderate !== true) return;
    const res = await apiRequest('GET', '/api/moderation/summary');
    const n = res.data?.counts?.new;
    if (!res.ok || !Number.isInteger(n)) return;
    setNewSongsCount(n);
    // Una vez por visita, y solo en el menú: un aviso no interrumpe una partida.
    if (announced || n === 0 || document.body.dataset.appState !== 'MENU') return;
    announced = true;
    if (document.querySelector('.daino-mod') !== null) return;   // ya las está viendo
    showToast(n === 1 ? 'Hay una canción nueva sin revisar, en Niveles > Moderar.' : `Hay ${n} canciones nuevas sin revisar, en Niveles > Moderar.`, 'info', 6000);
}

if (typeof window !== 'undefined') {
    window.addEventListener('daino:auth:login', () => { void load(); });
    window.addEventListener('daino:auth:logout', () => {
        count = null;
        announced = false;
    });
}
