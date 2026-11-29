// Qué enseña la pestaña «Moderar» (T07), sin DOM. La vista es ui/moderation.js.
//
// Cuatro listas: lo que falta por revisar, lo publicado, lo retirado y los autores
// que no pueden publicar. En la primera va delante lo que espera aprobación (con
// "Revisar antes de publicar" encendido): hay alguien esperando.

import { difficultyView, formatDuration } from './catalogModel.js';
import { reasonLabel } from './moderationReasons.js';

/** @typedef {'new' | 'public' | 'removed' | 'authors'} ModerationFilter */

export const MODERATION_FILTERS = Object.freeze([
    { id: 'new', label: 'Nuevas' },
    { id: 'public', label: 'Publicadas' },
    { id: 'removed', label: 'Retiradas' },
    { id: 'authors', label: 'Autores' },
]);

/** @param {{ counts?: Record<string, number> } | null} summary */
export function filterViews(summary) {
    return MODERATION_FILTERS.map(({ id, label }) => {
        const count = summary?.counts?.[id];
        return { id, label, count: Number.isInteger(count) ? count : null };
    });
}

/** @param {number} bytes  "48 MB" */
export function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    if (n < 1024 ** 3) return `${Math.round(n / 1024 ** 2)} MB`;
    return `${(n / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;
}

/** @param {{ files: number, bytes: number, free_bytes: number | null } | null | undefined} storage */
export function storageText(storage) {
    if (!storage) return '';
    const songs = storage.files === 1 ? '1 canción' : `${storage.files} canciones`;
    const free = storage.free_bytes === null ? '' : ` Quedan ${formatBytes(storage.free_bytes)} en el disco.`;
    return `${songs} en el servidor, ${formatBytes(storage.bytes)}.${free}`;
}

/** Lo que hace el interruptor, dicho según esté. */
export function reviewHint(on) {
    return on
        ? 'Lo que publiquen los jugadores no sale en el catálogo hasta que lo apruebes aquí.'
        : 'Lo que publican los jugadores sale al momento, y aquí lo ves para revisarlo.';
}

/**
 * "28 nov 2026". Las fechas del servidor van en UTC y sin zona.
 * @param {string | null | undefined} at
 */
export function formatDate(at) {
    const date = typeof at === 'string' ? new Date(`${at.replace(' ', 'T')}Z`) : null;
    if (date === null || Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Una canción publicada o esperando.
 *
 * @param {object} level  Fila de GET /api/moderation/items.
 */
export function songRow(level) {
    const waiting = level.review_pending === true;
    const unseen = !waiting && level.reviewed_at == null;
    const players = Number(level.players) || 0;
    return {
        title: level.title,
        author: level.author?.username ?? '',
        meta: [
            level.artist,
            formatDuration(level.duration_ms ? level.duration_ms / 1000 : level.duration_sec),
            difficultyView(level.difficulty).name,
            players > 0 ? `${players} ${players === 1 ? 'jugador' : 'jugadores'}` : null,
            formatDate(level.published_at ?? level.updated_at),
        ].filter(Boolean).join(' · '),
        badge: waiting ? 'Espera tu aprobación' : (unseen ? 'Sin revisar' : null),
        badgeState: waiting ? 'review' : 'new',
        /** Lo que hace el botón principal de la fila, si hay algo que aprobar. */
        approve: waiting ? 'Aprobar' : (unseen ? 'Revisada' : null),
        removeLabel: waiting ? 'Rechazar' : 'Retirar',
        /** Quien modera no se bloquea a sí mismo. */
        canBlock: level.is_mine !== true && typeof level.author?.vout_id === 'string',
    };
}

/** Una canción retirada. @param {object} block */
export function removedRow(block) {
    return {
        title: block.title,
        author: block.author?.username ?? '',
        meta: [block.artist, `Motivo: ${reasonLabel(block.reason).toLowerCase()}`, formatDate(block.created_at)].filter(Boolean).join(' · '),
    };
}

/** Un autor bloqueado. @param {object} author */
export function authorRow(author) {
    return { title: author.username, meta: `Bloqueado el ${formatDate(author.blocked_at)}` };
}

/** Lo que se lee cuando una lista está vacía. @param {ModerationFilter} filter @param {string} query */
export function emptyText(filter, query) {
    if (query !== '') return 'Nada con ese texto.';
    switch (filter) {
        case 'new': return 'Todo revisado: no hay canciones nuevas.';
        case 'public': return 'Ningún jugador tiene canciones publicadas.';
        case 'removed': return 'No has retirado ninguna canción.';
        default: return 'No hay autores bloqueados.';
    }
}
