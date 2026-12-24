// «Moderar» (T07): las canciones de los jugadores, gestionadas desde el propio juego.
//
// Se monta dentro del catálogo y en su propio chunk: solo la descarga quien modera.
// Qué enseña cada fila lo decide `moderationModel.js`; aquí se pinta y se envía. Quién
// puede hacerlo lo decide el servidor (ModeratorMiddleware): esconder la pestaña no es
// la protección.
//
// Todo se confirma en la propia fila, sin diálogos del sistema (el iframe de Vout no
// los deja): retirar pide el motivo, bloquear pide una segunda pulsación.

import { request as apiRequest } from '../api/client.js';
import { invalidateLevels } from '../api/levelsCache.js';
import { coverSpec } from './coverModel.js';
import { button, confirmButton, el, labelOf, px, pxWords, segmented, tag } from './kit.js';
import { setNewSongsCount } from './moderationCount.js';
import {
    authorRow, emptyText, filterViews, removedRow, reviewHint, RUNS_HINT, runsRow, songRow, storageText,
} from './moderationModel.js';
import { REMOVAL_REASONS } from './moderationReasons.js';
import { paintCover } from './pixel/coverImage.js';
import { requestCatalogPlay } from './playRequests.js';
import { showToast } from './toast.js';

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 250;

/** Dónde se estaba: al volver de jugar una canción se sigue en la misma lista. */
const ui = {
    /** @type {import('./moderationModel.js').ModerationFilter} */
    filter: 'new',
    query: '',
};

/**
 * @param {HTMLElement} main  Donde se pinta (vacío).
 * @returns {() => void}      Deja de pintar (se ha ido a otra vista).
 */
export function mountModeration(main) {
    let alive = true;
    let seq = 0;
    let searchTimer = 0;
    /** @type {object | null} */
    let summary = null;
    /** @type {object[]} */
    let items = [];
    let total = 0;

    main.removeAttribute('aria-busy');
    const root = el('div', 'daino-mod');
    const bar = el('div', 'daino-mod__bar');
    const filters = el('div', 'daino-seg daino-mod__filters');
    filters.setAttribute('role', 'radiogroup');
    filters.setAttribute('aria-label', 'Qué canciones se ven');

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'daino-input daino-mod__search';
    search.placeholder = 'Buscar por título, artista o autor';
    search.setAttribute('aria-label', 'Buscar por título, artista o autor');
    search.value = ui.query;
    search.autocomplete = 'off';
    search.dataset.interactive = 'true';
    search.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            ui.query = search.value.trim();
            void load();
        }, SEARCH_DELAY_MS);
    });

    const status = el('p', 'daino-mod__status');
    status.setAttribute('role', 'status');
    const list = el('ul', 'daino-mod__list');
    const more = el('div', 'daino-mod__more');
    root.append(bar, filters, search, status, list, more);
    main.replaceChildren(root);

    paintBar();
    paintFilters();
    void loadSummary();
    void load();

    return () => {
        alive = false;
        clearTimeout(searchTimer);
    };

    // --------------------------- Datos ---------------------------

    async function loadSummary() {
        const res = await apiRequest('GET', '/api/moderation/summary');
        if (alive && res.ok) applySummary(res.data);
    }

    function applySummary(next) {
        if (!next?.counts) return;
        summary = next;
        setNewSongsCount(next.counts.new);
        paintBar();
        paintFilters();
    }

    /** Pide la lista desde el principio (o la página siguiente, con `append`). */
    async function load({ append = false } = {}) {
        const mine = ++seq;
        const offset = append ? items.length : 0;
        list.setAttribute('aria-busy', 'true');
        status.textContent = append || items.length > 0 ? '' : 'Cargando…';
        const params = new URLSearchParams({ filter: ui.filter, q: ui.query, limit: String(PAGE_SIZE), offset: String(offset) });
        const res = await apiRequest('GET', `/api/moderation/items?${params}`);
        if (!alive || mine !== seq) return;
        list.removeAttribute('aria-busy');
        if (!res.ok || !Array.isArray(res.data?.items)) {
            items = append ? items : [];
            paintList();
            status.textContent = 'No se pudo cargar la lista.';
            const again = button('Reintentar', 'daino-btn daino-btn--sm');
            again.addEventListener('click', () => { void load({ append }); });
            more.replaceChildren(again);
            return;
        }
        const known = new Set(items.map(keyOf));
        items = append ? [...items, ...res.data.items.filter((i) => !known.has(keyOf(i)))] : res.data.items;
        total = Number(res.data.total) || 0;
        paintList();
    }

    /**
     * Envía una acción de una fila. Si sale bien, aplica lo que devuelve el servidor y
     * vuelve a pedir la lista (la fila puede haberse ido a otra).
     */
    async function act(row, path, body, done) {
        const controls = [...row.querySelectorAll('button')];
        for (const b of controls) b.disabled = true;
        const res = await apiRequest('POST', path, { body: body ?? {} });
        if (!alive) return;
        if (!res.ok) {
            for (const b of controls) b.disabled = false;
            const note = row.querySelector('.daino-mod__note');
            note.textContent = res.data?.message ?? (res.status === 404 ? 'Ya no existe.' : `No se pudo hacer (error ${res.status}).`);
            // La lista puede estar vieja (su autor la retiró mientras tanto).
            if (res.status === 404 || res.status === 409) void loadSummary();
            return;
        }
        // Lo que ven los jugadores ha cambiado.
        invalidateLevels('public');
        invalidateLevels('mine');
        showToast(done(res.data), 'info');
        applySummary(res.data.summary);
        const index = [...list.children].indexOf(row);
        items = items.filter((_, i) => i !== index);
        await load();
        // El foco, en la fila que ha quedado en su sitio: se revisan varias seguidas.
        if (alive) (list.children[Math.min(index, list.children.length - 1)]?.querySelector('button') ?? search).focus();
    }

    // --------------------------- Pintado ---------------------------

    /** Con su alto desde el principio: si llegara después, movería la lista bajo el dedo. */
    function paintBar() {
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.className = 'daino-check';
        toggle.id = 'daino-mod-review';
        toggle.dataset.interactive = 'true';
        toggle.checked = summary?.review_before_publish === true;
        toggle.disabled = summary === null;
        const label = el('label', 'daino-mod__switch');
        label.htmlFor = toggle.id;
        label.append(toggle, pxWords('Revisar antes de publicar', 'daino-mod__switch-label'));
        const hint = el('p', 'daino-mod__hint', summary === null ? ' ' : reviewHint(toggle.checked));
        toggle.addEventListener('change', async () => {
            toggle.disabled = true;
            const res = await apiRequest('POST', '/api/moderation/settings', { body: { review_before_publish: toggle.checked } });
            if (!alive) return;
            if (res.ok) {
                applySummary(res.data.summary);
                document.getElementById('daino-mod-review')?.focus();
            } else {
                toggle.disabled = false;
                toggle.checked = !toggle.checked;
                showToast('No se pudo cambiar. Inténtalo de nuevo.');
            }
        });
        bar.replaceChildren(label, hint, el('p', 'daino-mod__hint', storageText(summary?.storage) || ' '));
    }

    function paintFilters() {
        const focused = filters.contains(document.activeElement);
        filters.replaceChildren(...filterViews(summary).map((view) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'daino-seg__option';
            b.dataset.interactive = 'true';
            b.setAttribute('role', 'radio');
            b.setAttribute('aria-checked', String(view.id === ui.filter));
            b.appendChild(px(view.label));
            if (view.count !== null) b.appendChild(px(String(view.count), 'daino-mod__count'));
            b.addEventListener('click', () => {
                if (ui.filter === view.id) return;
                ui.filter = view.id;
                items = [];
                paintFilters();
                list.replaceChildren();
                more.replaceChildren();
                void load();
            });
            return b;
        }));
        if (focused) filters.querySelector('[aria-checked="true"]')?.focus();
    }

    function paintList() {
        status.textContent = items.length === 0 ? emptyText(ui.filter, ui.query) : (ui.filter === 'runs' ? RUNS_HINT : '');
        list.replaceChildren(...items.map((item) => {
            if (ui.filter === 'removed') return removedItem(item);
            if (ui.filter === 'authors') return authorItem(item);
            if (ui.filter === 'runs') return runsItem(item);
            return songItem(item);
        }));
        more.replaceChildren();
        if (items.length < total) {
            const next = button(`Cargar más (${total - items.length})`, 'daino-btn daino-btn--sm');
            next.addEventListener('click', () => {
                next.disabled = true;
                void load({ append: true });
            });
            more.appendChild(next);
        }
    }

    function baseRow(view, { cover = null } = {}) {
        const row = el('li', 'daino-mod__row');
        if (cover !== null) row.appendChild(paintCover(el('div', 'daino-mod__cover'), cover));
        const text = el('div', 'daino-mod__text');
        const head = el('div', 'daino-mod__head');
        head.appendChild(el('strong', 'daino-mod__title', view.title));
        if (view.badge) head.appendChild(tag(view.badge, view.badgeState));
        text.append(head, el('span', 'daino-mod__meta', [view.author ? `por ${view.author}` : null, view.meta].filter(Boolean).join(' · ')));
        const actions = el('div', 'daino-mod__actions');
        const note = el('p', 'daino-mod__note');
        note.setAttribute('role', 'status');
        row.append(text, actions, note);
        return { row, text, actions, note };
    }

    function songItem(level) {
        const view = songRow(level);
        const { row, actions, note } = baseRow(view, { cover: coverSpec(level) });

        actions.appendChild(playButton(level));

        if (view.approve !== null) {
            const approve = button(view.approve, 'daino-btn daino-btn--sm daino-btn--strong');
            approve.addEventListener('click', () => {
                void act(row, `/api/moderation/levels/${level.id}/approve`, null, () => (level.review_pending
                    ? `«${view.title}» ya está en el catálogo.`
                    : `«${view.title}», revisada.`));
            });
            actions.appendChild(approve);
        }

        const remove = button(view.removeLabel, 'daino-btn daino-btn--sm daino-btn--danger');
        remove.addEventListener('click', () => openRemoval(row, actions, note, level, view));
        actions.appendChild(remove);

        if (view.canBlock) {
            actions.appendChild(confirmButton({
                label: 'Bloquear autor',
                confirm: 'Sí, bloquear',
                className: 'daino-btn daino-btn--sm daino-btn--danger',
                onArm: () => { note.textContent = `${view.author} no podrá publicar más, y todas sus canciones salen del catálogo. Se puede deshacer en Autores. Pulsa otra vez para confirmar.`; note.scrollIntoView({ block: 'nearest' }); },
                onDisarm: () => { note.textContent = ''; },
                onConfirm: () => {
                    void act(row, `/api/moderation/authors/${level.author.vout_id}/block`, { blocked: true },
                        (data) => `${view.author} ya no puede publicar. Canciones retiradas: ${data.removed}.`);
                },
            }));
        }
        return row;
    }

    function playButton(level) {
        const play = button('Jugar', 'daino-btn daino-btn--sm', { before: '▶' });
        play.addEventListener('click', () => requestCatalogPlay({ ...level, from_moderation: true }));
        return play;
    }

    /** Cómo se juega un nivel (T11.3): hasta dónde llegan, en diez barras. */
    function runsItem(level) {
        const view = runsRow(level);
        const { row, text, actions } = baseRow(view, { cover: coverSpec(level) });
        if (view.reach.length > 0) {
            const strip = el('div', 'daino-mod__reach');
            strip.setAttribute('role', 'img');
            strip.setAttribute('aria-label', view.reach.map((r) => r.label).join('. '));
            for (const step of view.reach) {
                // La columna entera responde al puntero: una barra baja también se consulta.
                const col = el('span', 'daino-mod__reach-col');
                col.title = step.label;
                const bar = el('span', 'daino-mod__reach-bar');
                bar.style.height = `${(100 * step.share).toFixed(1)}%`;
                col.appendChild(bar);
                strip.appendChild(col);
            }
            text.appendChild(strip);
        }
        actions.appendChild(playButton(level));
        return row;
    }

    /** Retirar pide el motivo: es lo que lee su autor. Elegirlo es la confirmación. */
    function openRemoval(row, actions, note, level, view) {
        const original = [...actions.children];
        let reason = REMOVAL_REASONS[0].id;
        const choice = segmented({
            label: 'Motivo',
            options: REMOVAL_REASONS.map((r) => ({ value: r.id, label: r.label })),
            value: reason,
            onChange: (value) => { reason = value; },
        });
        choice.classList.add('daino-mod__reasons');
        const confirm = button(view.removeLabel, 'daino-btn daino-btn--sm daino-btn--danger');
        const cancel = button('Cancelar', 'daino-btn daino-btn--sm');
        const close = () => {
            delete actions.dataset.choosing;
            actions.replaceChildren(...original);
            note.textContent = '';
            original.find((b) => labelOf(b) === view.removeLabel)?.focus();
        };
        confirm.addEventListener('click', () => {
            void act(row, `/api/moderation/levels/${level.id}/remove`, { reason },
                () => `«${view.title}» ya no está en el catálogo y no se puede volver a publicar.`);
        });
        cancel.addEventListener('click', close);
        actions.dataset.choosing = 'true';
        actions.replaceChildren(choice, confirm, cancel);
        note.textContent = 'Su audio se borra del servidor y nadie podrá volver a publicar ese archivo. Su autor verá el motivo. Se puede deshacer en Retiradas.';
        note.scrollIntoView({ block: 'nearest' });
        choice.querySelector('[aria-checked="true"]')?.focus();
    }

    function removedItem(block) {
        const { row, actions } = baseRow(removedRow(block));
        const allow = button('Permitir de nuevo', 'daino-btn daino-btn--sm');
        allow.addEventListener('click', () => {
            void act(row, `/api/moderation/audio/${block.audio_sha256}/allow`, null,
                () => `«${block.title}» se puede volver a publicar: lo tiene que hacer su autor.`);
        });
        actions.appendChild(allow);
        return row;
    }

    function authorItem(author) {
        const { row, actions } = baseRow(authorRow(author));
        const allow = button('Desbloquear', 'daino-btn daino-btn--sm');
        allow.addEventListener('click', () => {
            void act(row, `/api/moderation/authors/${author.vout_id}/block`, { blocked: false },
                () => `${author.username} puede volver a publicar.`);
        });
        actions.appendChild(allow);
        return row;
    }
}

/** Lo que identifica una fila de cualquiera de las listas. */
function keyOf(item) {
    return item.id ?? item.audio_sha256 ?? item.vout_id;
}
