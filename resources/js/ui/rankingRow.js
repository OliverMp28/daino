// Una fila de ranking (T04): el puesto, quién y su marca. La comparten el ranking
// global (modals.js) y el de cada nivel (catalog.js); su aspecto, en dialogs.css.

import { renderAvatar } from './avatar.js';
import { el, px, tag } from './kit.js';

/**
 * @param {{ rank: number, user?: { username: string, avatar_url?: string | null } | null,
 *           score: string, detail: string, isMe?: boolean }} row
 *        `score`: lo que va en la letra del juego (puntos). `detail`: la línea pequeña de debajo.
 * @returns {HTMLLIElement}
 */
export function rankingRow({ rank, user, score, detail, isMe = false }) {
    const row = el('li', isMe ? 'daino-ranking__row is-me' : 'daino-ranking__row');
    row.dataset.rank = String(rank);

    const face = user ? renderAvatar(user.avatar_url, user.username, 32, { tag: 'span' }) : el('span');
    face.classList.add('daino-ranking__face');
    row.append(
        px(String(rank), 'daino-ranking__rank'), face, nameCell(user?.username ?? '—', isMe),
        px(score, 'daino-ranking__points'), el('span', 'daino-ranking__detail', detail),
    );
    return row;
}

/** El nombre y, en tu fila, que eres tú: dos marcas parecidas no se confunden. */
function nameCell(username, isMe) {
    const cell = el('span', 'daino-ranking__who');
    cell.appendChild(el('span', 'daino-ranking__username', username));
    if (isMe) cell.appendChild(tag('Tú', 'me'));
    return cell;
}

/** Filas vacías del mismo alto, mientras llega el ranking: nada salta al llenarse. */
export function rankingGhosts(count) {
    return Array.from({ length: count }, () => el('li', 'daino-ranking__row daino-ranking__row--ghost'));
}
