// Qué enseña la pestaña «Moderar» (T07), sin DOM. La vista es ui/moderation.js.
//
// Cinco listas: lo que falta por revisar, lo publicado, lo retirado, los autores que no
// pueden publicar y cómo se juega cada nivel (T11.3, también los oficiales). En la primera va delante lo que espera aprobación (con
// "Revisar antes de publicar" encendido): hay alguien esperando.

import { difficultyView, formatDuration } from './catalogModel.js';
import { reasonLabel } from './moderationReasons.js';

/** @typedef {'new' | 'public' | 'removed' | 'authors' | 'runs'} ModerationFilter */

export const MODERATION_FILTERS = Object.freeze([
    { id: 'new', label: 'Nuevas' },
    { id: 'public', label: 'Publicadas' },
    { id: 'removed', label: 'Retiradas' },
    { id: 'authors', label: 'Autores' },
    { id: 'runs', label: 'Partidas' },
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

/** Lo que explica la lista de partidas, encima de ella. */
export const RUNS_HINT = 'Últimos 30 días, sin saber quién juega. Las barras dicen cuántas partidas llegan al 10 %, al 20 %… y al final.';

/**
 * Cómo se juega un nivel: cuántas partidas, hasta dónde llegan y cuántas son de práctica.
 *
 * @param {object} level  Fila con `runs: { buckets, practice }`: `buckets[i]` son las
 *        partidas que acabaron entre el i×10 % y el siguiente; la última, las completadas.
 */
export function runsRow(level) {
    const buckets = Array.from({ length: 11 }, (_, i) => Math.max(0, Number(level.runs?.buckets?.[i]) || 0));
    const practice = Math.max(0, Number(level.runs?.practice) || 0);
    const sum = (list) => list.reduce((a, n) => a + n, 0);
    const total = sum(buckets);
    const finished = buckets[10];
    // La decena en la que se queda la partida del medio.
    let seen = 0;
    const half = buckets.findIndex((n) => (seen += n) * 2 >= total);

    const parts = [];
    if (total > 0) {
        parts.push(`${total} ${total === 1 ? 'partida' : 'partidas'}`);
        parts.push(finished === 0 ? 'nadie lo completa' : `${finished === 1 ? 'una completa' : `${finished} completas`} (${Math.max(1, Math.round((100 * finished) / total))} %)`);
        if (total > 1 && half < 10) parts.push(`la mitad no llega al ${(half + 1) * 10} %`);
    }
    if (practice > 0) parts.push(`${practice} de práctica`);

    return {
        title: level.title,
        author: level.is_official === true ? '' : (level.author?.username ?? ''),
        meta: parts.join(' · '),
        /** Diez pasos: cuántas partidas llegan al 10 %, 20 %… 100 %. Vacío si solo hay de práctica. */
        reach: total === 0 ? [] : Array.from({ length: 10 }, (_, i) => {
            const count = sum(buckets.slice(i + 1));
            return { percent: (i + 1) * 10, share: count / total, label: `Llegan al ${(i + 1) * 10} %: ${count} de ${total}` };
        }),
    };
}

/** Lo que se lee cuando una lista está vacía. @param {ModerationFilter} filter @param {string} query */
export function emptyText(filter, query) {
    if (query !== '') return 'Nada con ese texto.';
    switch (filter) {
        case 'new': return 'Todo revisado: no hay canciones nuevas.';
        case 'public': return 'Ningún jugador tiene canciones publicadas.';
        case 'removed': return 'No has retirado ninguna canción.';
        case 'runs': return 'Todavía no hay partidas contadas en los últimos 30 días.';
        default: return 'No hay autores bloqueados.';
    }
}
