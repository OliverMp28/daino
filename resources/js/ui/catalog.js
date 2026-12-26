// Catálogo de niveles — pantalla de JUGAR (Ola 2).
//
// Sustituye al panel lateral "NIVELES" del Bloque 7, que era una lista de
// archivos en un cajón estrecho. Aquí los niveles tienen la presencia de un
// juego: rejilla a pantalla casi completa, tarjetas grandes con dificultad,
// tempo, duración, tu mejor marca y jugadores, y una ficha por nivel con su
// propio ranking.
//
// Doc 06 §4.1 queda modificado (doc 10, Ola 2): JUGAR abre ESTO. Jugar con
// música propia es una acción aparte y explícita ("Subir mi canción").
//
// Tras el playtest de la Ola 5:
//   - Una sola vista con todos los niveles jugables, oficiales y de la comunidad
//     (la insignia "Oficial" o el autor los distinguen), y "Míos" aparte.
//   - Pulsar una tarjeta JUEGA. La ficha (ranking, publicar, dificultad) se abre
//     con el botón de detalles de la tarjeta: jugar no pasa por ella.
//   - La dificultad solo se elige en un nivel propio listo para publicar.
//   - El escenario (T02) se elige en cualquier nivel propio, también publicado:
//     no cambia el nivel que se juega, solo lo que se ve.
//
// Canciones de jugadores (T07): la canción propia se guarda en este navegador
// (storage/ownSongs.js), así que un nivel privado se juega y se publica sin volver a
// elegir el MP3; se retira, se borra y se renombra desde su ficha. Quien modera
// tiene una pestaña más, «Moderar», que se carga aparte (ui/moderation.js).
//
// Su aspecto (T04, doc 12): la portada de cada nivel es una miniatura de su
// escenario a una hora del cielo (coverModel.js, pixel/cover.js), y bajo ella una
// línea dice hasta dónde has llegado. Las piezas (botones, etiquetas, dificultad)
// son las de toda la interfaz (kit.js).
//
// Arquitectura:
//   - Qué se enseña lo decide `catalogModel.js` / `publishModel.js` (puros,
//     testeados en Node).
//   - Los datos vienen de `levelsCache.js` (memoria, stale-while-revalidate).
//   - Jugar solo PIDE (`playRequests.js`); AppController carga y arranca.
//   - Es un `<dialog>` en #modal-root: foco atrapado y Esc nativos, y el
//     engine baja el presupuesto de render mientras está abierto (Ola 1).
//   - Tiene dirección (T06): `/niveles`, `/niveles/mios` y `/niveles/12-titulo`
//     para la ficha. El catálogo no toca el historial: dice qué enseña
//     (`catalogView`, `onCatalogView`) y el router pone la dirección; y abre la
//     ficha de un nivel por su número cuando alguien llega con un enlace.
//   - «Retos» y la pantalla de un reto (T20, `/reto/…`) son de challengeView.js, que se
//     carga aparte, como «Moderar».

import { init as whenIdentityKnown, isAuthenticated, request as apiRequest, getUser } from '../api/client.js';
import {
    getLevels, loadMoreLevels, peekLevels,
} from '../api/levelsCache.js';
import { requestCatalogPlay, requestPrefetch } from './playRequests.js';
import { canOpenFilePicker, pickFileViaInput, publishMaxMinutes, uploadMaxMb, validateMp3 } from './upload.js';
import { SONG_LENGTH } from '../game/levels/songLength.js';
import { myBests } from './myBests.js';
import { fossilRow, fossilSlots } from './fossilRow.js';
import { myFinds, myFossils } from './myDino.js';
import { kinEl } from './callStrip.js';
import { callersMet, secretLevel, secretOpen } from './secret.js';
import { callFind } from '../game/finds.js';
import { ERAS } from '../game/scenes/eras.js';
import { ownSongs } from '../storage/ownSongs.js';
import { cardView, catalogSections, emptyView, sceneChoiceView, tabsFor, PLAY_MODE, formatPoints } from './catalogModel.js';
import { button, closeButton, confirmButton, difficulty, difficultyMeter, el, labelOf, px, pxWords, setLabel, setTag, tag } from './kit.js';
import { paintCover } from './pixel/coverImage.js';
import { pixelText, setPixelText } from './pixel/text.js';
import { rankingGhosts, rankingRow } from './rankingRow.js';
import { SCORE_RULES } from '../game/systems/scoring.js';
import { DIFFICULTY_NAMES } from '../game/levels/difficulty.js';
import { createModal } from './modals.js';
import { showToast } from './toast.js';
import { signInNote } from './signIn.js';
import { routePath } from './routeModel.js';
import { shareLink } from './share.js';
import { analysisView, difficultyChoiceView, PUBLISH_STATE } from './publishModel.js';
import {
    LEVEL_UPDATED_EVENT, changeDetails, changeDifficulty, changeScene, confirmPublish, deleteLevel, retryAnalysis,
    submitSong, subscribeAnalysis, trackPending, withdrawPublish,
} from './publishTracker.js';
import { MODERATION_COUNT_EVENT, newSongsCount } from './moderationCount.js';
import { CHALLENGE_NEWS_EVENT, myChallenges } from './myChallenges.js';

const DIALOG_ID = 'modal-catalog';
const SKELETON_CARDS = 8;

/** Qué es un punto, dicho donde se comparan (systems/scoring.js). */
const POINTS_RULE = `Cada obstáculo que superas da ${SCORE_RULES.action} puntos, y hacerlo a ritmo, justo al pisar la luz del suelo, hasta ${SCORE_RULES.precision} más.`;

/** Estado de la pantalla. Una sola instancia: el diálogo se reutiliza. */
const ui = {
    /** @type {HTMLDialogElement | null} */
    dialog: null,
    /** @type {import('./catalogModel.js').CatalogTab} */
    tab: 'public',
    /** Pestaña pedida que aún no existe para quien mira: la sesión puede llegar tarde. */
    wantedTab: null,
    /** @type {object | null} nivel abierto en la ficha */
    detail: null,
    /** Contador para descartar respuestas de una vista que ya no está. */
    renderSeq: 0,
    /** Botón que abrió la ficha (selector), para devolverle el foco al volver. */
    returnFocus: null,
    /** Suscripciones al progreso del análisis de lo que hay pintado (Ola 4). */
    unsubscribers: [],
    /** Nivel cuya tarjeta debe recibir el foco en cuanto se pinte. */
    focusLevelId: null,
    /** Nivel recién jugado: su tarjeta se resalta mientras el catálogo siga abierto. */
    recentLevelId: null,
    /** Nivel cuya ficha se está abriendo por su número (un enlace) y aún no ha llegado. */
    pendingLevelId: null,
    /** El reto abierto (T20): su código, sus datos si ya se tienen y la canción, al saberla. */
    challenge: null,
};

/** Quien quiere saber cuándo cambia lo que enseña el catálogo (el router, T06). */
const viewListeners = new Set();

/**
 * Qué enseña el catálogo ahora: cerrado, la rejilla de una pestaña o la ficha de
 * un nivel (`level`; solo con su número mientras llega de un enlace), o un reto.
 *
 * @returns {{ open: boolean, tab: import('./catalogModel.js').CatalogTab, level: { id: number, title: string | null } | null,
 *             challenge: { code: string, title: string | null } | null }}
 */
export function catalogView() {
    const open = ui.dialog?.open === true;
    const level = ui.detail ?? (ui.pendingLevelId !== null ? { id: ui.pendingLevelId, title: null } : null);
    return { open, tab: ui.tab, level: open ? level : null, challenge: open ? ui.challenge : null };
}

/**
 * @param {() => void} fn  Se llama cada vez que cambia `catalogView()`.
 * @returns {() => void}   Deja de avisar.
 */
export function onCatalogView(fn) {
    viewListeners.add(fn);
    return () => viewListeners.delete(fn);
}

function viewChanged() {
    for (const fn of viewListeners) fn();
}

/** Suelta las suscripciones de la vista anterior antes de pintar otra. */
function releaseSubscriptions() {
    for (const off of ui.unsubscribers) off();
    ui.unsubscribers = [];
}

/** Las pestañas de quien mira ahora. */
function availableTabs() {
    return tabsFor(isAuthenticated(), getUser()?.can_moderate === true);
}

/** Qué enseña un nivel: su marca guardada aquí y si su canción está en este navegador. */
function viewOf(level) {
    return cardView(level, myBests.get(level.id), { localAudio: ownSongs.has(level.audio_sha256) });
}

// --------------------------- API pública ---------------------------

/**
 * Abre el catálogo, en la rejilla o directamente en la ficha de un nivel.
 *
 * @param {{ tab?: import('./catalogModel.js').CatalogTab, level?: object, levelId?: number, focusLevelId?: number | null,
 *           challenge?: { code: string, data?: object | null } }} [opts]
 *        `focusLevelId`: tarjeta que recibe el foco y se trae a la vista (al
 *        volver de una partida con "Niveles", el nivel que se acaba de jugar).
 *        `levelId`: abre la ficha de ese nivel sin tenerlo aún (un enlace).
 *        `challenge`: abre un reto (con sus datos, si ya se tienen).
 */
export function openCatalog(opts = {}) {
    const dialog = ensureDialog();
    const wanted = opts.challenge ? 'challenges' : opts.tab ?? ui.tab;
    ui.tab = availableTabs().some((t) => t.id === wanted) ? wanted : 'public';
    ui.wantedTab = wanted === ui.tab ? null : wanted;
    ui.detail = null;
    ui.pendingLevelId = null;
    ui.challenge = null;
    ui.focusLevelId = opts.focusLevelId ?? null;
    ui.recentLevelId = opts.focusLevelId ?? null;
    renderShell();
    if (!dialog.open) dialog.showModal();
    if (opts.level) {
        ui.returnFocus = `.daino-card__open[data-level-id="${CSS.escape(String(opts.level.id))}"]`;
        openDetail(opts.level, null);
    } else if (opts.challenge) {
        void openChallenge(opts.challenge);
    } else if (opts.levelId != null) {
        void openDetailById(opts.levelId);
    } else {
        void renderGrid();
    }
    viewChanged();
}

/**
 * La ficha de un nivel del que solo se sabe el número: alguien abrió su enlace.
 * Si no existe (o es privado y no es de quien mira), se dice y queda el catálogo.
 *
 * @param {number} id
 * @param {{ fresh?: boolean }} [opts]  `fresh`: pedirlo siempre (cambió la sesión).
 */
async function openDetailById(id, opts = {}) {
    const show = (level) => {
        // Un nivel propio sin publicar vive en «Míos»: "Volver" lleva ahí.
        const tab = level.is_mine === true && level.is_public !== true ? 'mine' : 'public';
        if (tab !== ui.tab && availableTabs().some((t) => t.id === tab)) {
            ui.tab = tab;
            renderShell();
        }
        ui.returnFocus = `.daino-card__open[data-level-id="${CSS.escape(String(level.id))}"]`;
        openDetail(level, null);
    };

    // Antes de esperar a nada: la dirección ya es la de este nivel, y no la del catálogo.
    ui.detail = null;
    ui.pendingLevelId = id;
    const seq = ++ui.renderSeq;
    await ownSongs.ready();
    if (seq !== ui.renderSeq || ui.dialog?.open !== true) return;   // ya se está en otra cosa
    // ¿Está ya entre lo que se ha cargado? (volver con "adelante" a una ficha).
    for (const tab of opts.fresh ? [] : ['public', 'mine', 'secret']) {
        const known = peekLevels(tab)?.items.find((l) => l.id === id);
        if (known) {
            show(known);
            return;
        }
    }

    releaseSubscriptions();
    paintSkeleton(mainEl());
    const res = await apiRequest('GET', `/api/levels/${id}`);
    if (seq !== ui.renderSeq || ui.dialog?.open !== true) return;   // ya se está en otra cosa
    ui.pendingLevelId = null;
    if (res.ok && res.data && typeof res.data.id === 'number') {
        show(res.data);
    } else {
        void renderGrid();
        // Mismo aviso si no existe que si es privado: no se dice cuál de los dos.
        showToast(res.status === 404 ? 'Ese nivel no existe o no está publicado.' : 'No se pudo abrir ese nivel.');
    }
    viewChanged();
}

/** La pantalla de un reto (T20). */
async function openChallenge({ code, data = null }) {
    ui.detail = null;
    ui.pendingLevelId = null;
    ui.challenge = { code, title: data?.level.title ?? null };
    viewChanged();
    const seq = ++ui.renderSeq;
    releaseSubscriptions();
    const main = mainEl();
    main.scrollTop = 0;
    main.replaceChildren();
    const { mountChallenge } = await import('./challengeView.js');
    if (seq !== ui.renderSeq) return;
    ui.unsubscribers.push(mountChallenge(main, { code, data }, {
        onBack: closeChallenge,
        onLevels: () => openCatalog({ tab: 'public' }),
        onTitle: (title) => {
            if (seq !== ui.renderSeq) return;
            ui.challenge = { code, title };
            viewChanged();
        },
    }));
}

/** De un reto se vuelve a la lista de los míos. */
function closeChallenge() {
    ui.challenge = null;
    viewChanged();
    void renderGrid();
}

/**
 * Diálogo "Subir mi canción": explica qué pasa con el archivo ANTES de abrir
 * el selector, para que nadie se encuentre un diálogo de archivos por sorpresa.
 */
export function openUploadSong() {
    const body = document.createElement('div');
    body.className = 'daino-upload';

    const lead = el('p', 'daino-upload__lead', 'Juega un nivel creado al momento a partir de tu propio MP3.');
    const points = document.createElement('ul');
    points.className = 'daino-upload__points';
    for (const text of [
        'Se analiza en tu navegador: el archivo no sale de tu equipo.',
        isAuthenticated()
            ? `Queda guardado en «Míos», y desde ahí puedes publicarlo para que lo juegue cualquiera${publishMaxMinutes() > 0 ? ` (canciones de hasta ${publishMaxMinutes()} minutos)` : ''}.`
            : 'Inicia sesión si quieres guardarlo en «Míos» y publicarlo después.',
        `MP3 de hasta ${uploadMaxMb()} MB, de ${SONG_LENGTH.minS} segundos a ${SONG_LENGTH.maxS / 60} minutos.`,
    ]) {
        points.appendChild(el('li', null, text));
    }

    // Un botón, no una zona donde soltar: el MP3 se puede soltar en cualquier parte
    // de la ventana, y una zona marcada haría creer que solo vale ahí.
    const pick = button('Elegir MP3', 'daino-btn daino-btn--primary daino-btn--lg daino-upload__pick', { before: '♪' });
    pick.addEventListener('click', () => {
        // El selector se abre DENTRO del clic: gesto de usuario para el audio.
        pickFileViaInput();
    });

    body.append(lead, points, pick, el('p', 'daino-upload__drop-hint', 'o suelta el archivo sobre la ventana'));

    const dialog = createModal('upload-song', { title: 'Subir mi canción', body });
    dialog.classList.add('daino-modal--center');
    if (!dialog.open) dialog.showModal();
    queueMicrotask(() => pick.focus());
}

// --------------------------- Estructura ---------------------------

function ensureDialog() {
    if (ui.dialog !== null && ui.dialog.isConnected) return ui.dialog;
    const root = document.getElementById('modal-root');
    if (root === null) throw new Error('catalog: #modal-root no existe');

    const dialog = document.createElement('dialog');
    dialog.id = DIALOG_ID;
    dialog.className = 'daino-catalog';
    dialog.setAttribute('aria-labelledby', `${DIALOG_ID}-title`);

    // Esc dentro de la ficha vuelve a la rejilla en vez de cerrar todo.
    dialog.addEventListener('cancel', (ev) => {
        if (ui.detail !== null) {
            ev.preventDefault();
            closeDetail();
        } else if (ui.challenge !== null) {
            ev.preventDefault();
            closeChallenge();
        }
    });
    dialog.addEventListener('click', (ev) => {
        if (ev.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
        // El aviso llega después: si ya se ha vuelto a abrir, lo que se enseña es lo nuevo.
        if (dialog.open) return;
        ui.detail = null;
        ui.pendingLevelId = null;
        ui.challenge = null;
        ui.renderSeq++;
        // El seguimiento del análisis continúa (publishTracker); solo se deja de pintar.
        releaseSubscriptions();
        viewChanged();
    });

    root.appendChild(dialog);
    ui.dialog = dialog;

    // Una sesión que llega tarde (iframe: el token de Vout puede tardar) o que
    // se cierra cambia las pestañas disponibles.
    const onAuthChange = () => {
        if (!dialog.open) return;
        const tabs = availableTabs();
        if (ui.wantedTab !== null && ui.detail === null && tabs.some((t) => t.id === ui.wantedTab)) {
            ui.tab = ui.wantedTab;
            ui.wantedTab = null;
            viewChanged();
        }
        if (!tabs.some((t) => t.id === ui.tab)) ui.tab = 'public';
        const levelId = ui.detail?.id ?? ui.pendingLevelId;
        renderShell();
        if (ui.challenge !== null) {
            // Con otra sesión cambia quién es uno en la tabla.
            void openChallenge(ui.challenge);
            return;
        }
        // Con una ficha abierta se vuelve a pedir el nivel: con otra sesión cambia lo
        // que es tuyo (tu marca, si el nivel es tuyo), o deja de poder verse.
        if (levelId != null) void openDetailById(levelId, { fresh: true });
        else void renderGrid();
    };
    window.addEventListener('daino:auth:login', onAuthChange);
    window.addEventListener('daino:auth:logout', onAuthChange);

    // Un nivel terminó de analizarse (listo, publicado o fallido): la vista
    // abierta se repinta con el nivel nuevo. La caché ya viene actualizada.
    window.addEventListener(LEVEL_UPDATED_EVENT, (ev) => {
        if (!dialog.open) return;
        const { levelId, level, status } = ev.detail;
        if (ui.detail !== null) {
            if (ui.detail.id !== levelId) return;
            const fresh = level ?? {
                is_public: status?.is_public === true,
                publish_ready: status?.publish_ready === true,
                analysis: status?.analysis ?? null,
            };
            openDetail({ ...ui.detail, ...fresh, pending_public: false }, null);
            return;
        }
        if (ui.tab !== 'challenges') void renderGrid();
    });
    return dialog;
}

function renderShell() {
    const dialog = ui.dialog;

    const shell = el('div', 'daino-panel daino-catalog__shell');
    const header = el('header', 'daino-catalog__header');

    const title = pixelText('Niveles', { tag: 'h2', className: 'daino-catalog__title' });
    title.id = `${DIALOG_ID}-title`;

    // Sin sesión hay una sola colección: sin pestañas que no llevan a ningún sitio.
    const available = availableTabs();
    const tabs = el('div', 'daino-catalog__tabs');
    if (available.length > 1) {
        tabs.setAttribute('role', 'tablist');
        tabs.setAttribute('aria-label', 'Colecciones de niveles');
        for (const tab of available) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'daino-catalog__tab';
            btn.dataset.interactive = 'true';
            btn.appendChild(pixelText(tab.label));
            if (tab.id === 'moderate') paintCount(btn, 'Moderar', newSongsCount());
            if (tab.id === 'challenges') paintCount(btn, 'Retos', myChallenges.newsCount);
            btn.setAttribute('role', 'tab');
            btn.dataset.tab = tab.id;
            btn.setAttribute('aria-selected', String(tab.id === ui.tab));
            btn.addEventListener('click', () => {
                if (ui.tab === tab.id && ui.detail === null && ui.challenge === null) return;
                ui.tab = tab.id;
                ui.wantedTab = null;
                ui.detail = null;
                ui.pendingLevelId = null;
                ui.challenge = null;
                for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === tab.id));
                void renderGrid();
                viewChanged();
            });
            tabs.appendChild(btn);
        }
    } else {
        tabs.hidden = true;
    }

    const actions = el('div', 'daino-catalog__header-actions');
    // En una pantalla estrecha queda solo su "+": el nombre lo lleva la etiqueta.
    const uploadBtn = button('Subir mi canción', 'daino-btn daino-btn--sm daino-catalog__upload', { before: '+' });
    uploadBtn.setAttribute('aria-label', 'Subir mi canción');
    uploadBtn.title = 'Subir mi canción';
    uploadBtn.addEventListener('click', () => openUploadSong());
    const close = closeButton(() => ui.dialog.close());
    close.classList.add('daino-catalog__close');
    actions.append(uploadBtn, close);

    header.append(title, tabs, actions);

    const main = el('main', 'daino-catalog__main daino-scroll');
    main.id = `${DIALOG_ID}-main`;
    if (available.length > 1) main.setAttribute('role', 'tabpanel');

    shell.append(header, main);
    dialog.replaceChildren(shell);
}

/** Lo que hay sin mirar en una pestaña (null: aún no se sabe): canciones que revisar, retos con algo nuevo. */
function paintCount(tabBtn, name, count) {
    tabBtn.querySelector('.daino-catalog__count')?.remove();
    if (count > 0) tabBtn.appendChild(px(String(count), 'daino-catalog__count'));
    tabBtn.setAttribute('aria-label', count > 0 ? `${name}: ${count} sin ver` : name);
}

for (const [event, id, name] of [[MODERATION_COUNT_EVENT, 'moderate', 'Moderar'], [CHALLENGE_NEWS_EVENT, 'challenges', 'Retos']]) {
    window.addEventListener(event, (ev) => {
        const tabBtn = ui.dialog?.querySelector(`.daino-catalog__tab[data-tab="${id}"]`);
        if (tabBtn) paintCount(tabBtn, name, ev.detail.count);
    });
}

function mainEl() {
    return ui.dialog.querySelector(`#${DIALOG_ID}-main`);
}

// --------------------------- Rejilla ---------------------------

async function renderGrid() {
    const seq = ++ui.renderSeq;
    const tab = ui.tab;
    const main = mainEl();

    if (tab === 'moderate') {
        releaseSubscriptions();
        main.replaceChildren();
        const { mountModeration } = await import('./moderation.js');
        if (seq !== ui.renderSeq) return;
        ui.unsubscribers.push(mountModeration(main));
        return;
    }
    if (tab === 'challenges') {
        releaseSubscriptions();
        main.replaceChildren();
        const { mountChallengeList } = await import('./challengeView.js');
        if (seq !== ui.renderSeq) return;
        ui.unsubscribers.push(mountChallengeList(main, {
            onOpen: (code) => { void openChallenge({ code }); },
            onLevels: () => openCatalog({ tab: 'public' }),
        }));
        return;
    }
    // Qué hace pulsar una tarjeta depende de si su canción está guardada aquí.
    await ownSongs.ready();
    if (seq !== ui.renderSeq) return;

    // Lo cacheado se pinta YA (aunque esté pasado); la red solo lo refresca.
    const stale = peekLevels(tab);
    if (stale !== null) paintGrid(main, tab, stale);
    else paintSkeleton(main);

    const [res] = await Promise.all([getLevels(tab), tab === 'public' && secretOpen() ? secretLevel() : null]);
    if (seq !== ui.renderSeq) return;
    if (res.ok) {
        paintGrid(main, tab, res.data);
    } else if (stale === null) {
        paintError(main, res.error ?? 'No se pudo cargar el catálogo.', () => { void renderGrid(); });
    }
}

function paintSkeleton(main) {
    main.innerHTML = '';
    main.setAttribute('aria-busy', 'true');
    const grid = el('ul', 'daino-catalog__grid');
    grid.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < SKELETON_CARDS; i++) {
        const li = el('li', 'daino-card daino-card--skeleton');
        li.append(el('div', 'daino-card__cover'), el('div', 'daino-card__mark'), el('div', 'daino-card__body'));
        grid.appendChild(li);
    }
    main.appendChild(grid);
}

function paintError(main, message, retry) {
    main.removeAttribute('aria-busy');
    main.innerHTML = '';
    const box = el('div', 'daino-catalog__state');
    box.setAttribute('role', 'alert');
    const again = button('Reintentar');
    again.addEventListener('click', retry);
    box.append(el('p', null, message), again);
    main.appendChild(box);
}

/**
 * @param {HTMLElement} main
 * @param {string} tab
 * @param {{ items: object[], total: number }} page
 */
function paintGrid(main, tab, page) {
    main.removeAttribute('aria-busy');
    const scroll = main.scrollTop;
    const active = document.activeElement;
    const focusedId = active instanceof HTMLElement && main.contains(active) && active.matches('.daino-card__open')
        ? active.dataset.levelId
        : null;
    main.innerHTML = '';
    releaseSubscriptions();
    // Pendientes de una sesión anterior (recarga a mitad de análisis): se retoman.
    trackPending(page.items);

    if (page.items.length === 0) {
        const view = emptyView(tab);
        const box = el('div', 'daino-catalog__state');
        box.append(pixelText(view.title, { tag: 'h3' }), el('p', null, view.body));
        if (view.action === 'upload') {
            const cta = button('Subir mi canción', 'daino-btn daino-btn--primary');
            cta.addEventListener('click', () => openUploadSong());
            box.appendChild(cta);
        }
        main.appendChild(box);
        return;
    }

    const gridOf = (levels) => {
        const grid = el('ul', 'daino-catalog__grid');
        for (const level of levels) grid.appendChild(renderCard(level));
        return grid;
    };
    if (tab === 'public') {
        // El viaje (T12): los oficiales por era y, después, los de los jugadores.
        const { intro, sections } = catalogSections(page.items, (level) => viewOf(level).best?.completed === true);
        if (intro !== null) main.appendChild(el('p', 'daino-catalog__intro', intro));
        const own = secretSection(gridOf);
        for (const s of sections) {
            if (s.id === 'players' && own !== null) main.appendChild(own);
            main.appendChild(renderSection(s, gridOf(s.items)));
        }
        if (own !== null && own.parentNode === null) main.appendChild(own);
    } else {
        main.appendChild(gridOf(page.items));
    }

    if (page.items.length < page.total) {
        const more = button(`Cargar más (${page.total - page.items.length})`, 'daino-btn daino-catalog__more');
        more.addEventListener('click', async () => {
            more.disabled = true;
            setLabel(more, 'Cargando…');
            const seq = ui.renderSeq;
            const res = await loadMoreLevels(tab);
            if (seq !== ui.renderSeq) return;
            if (res.ok) {
                paintGrid(main, tab, res.data);
            } else {
                more.disabled = false;
                setLabel(more, 'Reintentar');
            }
        });
        main.appendChild(more);
    }
    main.scrollTop = scroll;

    // Se ve cuál acabas de jugar aunque el foco no pinte anillo (ratón/táctil).
    if (ui.recentLevelId !== null) {
        main.querySelector(`.daino-card__open[data-level-id="${CSS.escape(String(ui.recentLevelId))}"]`)
            ?.closest('.daino-card')?.setAttribute('data-recent', 'true');
    }
    // Foco: la tarjeta pedida al abrir o, si esto es un repintado (la red
    // refresca lo cacheado), la que lo tenía antes. Sin esto el repintado dejaba
    // el foco en <body> y el teclado perdía su sitio.
    const focusId = ui.focusLevelId ?? focusedId;
    if (focusId !== null) {
        const card = main.querySelector(`.daino-card__open[data-level-id="${CSS.escape(String(focusId))}"]`);
        if (card instanceof HTMLElement) {
            if (ui.focusLevelId !== null) card.scrollIntoView({ block: 'nearest' });
            ui.focusLevelId = null;
            card.focus({ preventScroll: true });
        }
    }
}

/**
 * Lo que hay al final del viaje (T21.4). A quien no ha contestado a nadie no se le dice nada; a
 * quien va por la mitad, cuántos le faltan; y a quien ya los tiene a todos, su nivel.
 */
function secretSection(gridOf) {
    const [met, of] = [callersMet(), ERAS.length];
    if (met === 0) return null;
    if (met === of) {
        const level = peekLevels('secret')?.items[0];
        return level === undefined ? null : renderSection({ id: 'secret', label: 'Cuatro luces', line: 'Te esperan donde empezó todo.', done: null, items: [level] }, gridOf([level]));
    }
    const row = el('div', 'daino-secret daino-cut');
    const who = el('span', 'daino-secret__who');
    for (const { id } of ERAS) who.appendChild(kinEl(id, myFinds.has(callFind(id)), 'daino-secret__kin'));
    row.append(who, px(`${met} de ${of}`, 'daino-secret__count'), el('p', null, 'Alguien más te está llamando desde otra era. Cuando los encuentres a todos, aquí habrá algo.'));
    return renderSection({ id: 'secret', label: 'Cuatro luces', line: '', done: null }, row);
}

/** Una era del viaje: su nombre, su frase, cuántos de sus niveles has superado y las tarjetas. */
function renderSection(section, grid) {
    const box = el('section', 'daino-era');
    const id = `${DIALOG_ID}-era-${section.id}`;
    box.dataset.era = section.id;
    box.setAttribute('aria-labelledby', id);
    const head = el('header', 'daino-era__head');
    const name = pxWords(section.label, 'daino-era__name', 'h3');
    name.id = id;
    head.append(name, el('p', 'daino-era__line', section.line));
    if (section.done !== null) {
        const count = px(`${section.done} de ${section.total} superados`, 'daino-era__count');
        if (section.done === section.total) count.dataset.done = 'true';
        head.appendChild(count);
    }
    box.append(head, grid);
    return box;
}

/**
 * Una tarjeta son dos botones hermanos (nunca uno dentro de otro): la tarjeta
 * entera, que JUEGA, y el de detalles, que abre la ficha.
 */
function renderCard(level) {
    const view = viewOf(level);
    const li = el('li', 'daino-card');
    li.dataset.mode = view.playMode;

    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'daino-card__open daino-cut';
    play.dataset.interactive = 'true';
    play.dataset.levelId = String(level.id);
    play.setAttribute('aria-label', view.actionLabel);
    play.addEventListener('click', () => playFromCatalog(level, view.playMode, play));

    // La portada: el escenario del nivel, a la hora de su dificultad.
    const cover = paintCover(el('div', 'daino-card__cover'), view.cover);
    if (view.badge) {
        const badge = tag(view.badge, view.publish.state);
        badge.classList.add('daino-card__badge');
        cover.appendChild(badge);
        if (view.publish.state === PUBLISH_STATE.ANALYZING) {
            // Porcentaje en la etiqueta mientras se analiza. Solo texto: el
            // progreso detallado (y anunciado) está en la ficha.
            ui.unsubscribers.push(subscribeAnalysis(level.id, (status) => {
                const v = analysisView(status.analysis);
                setTag(badge, v?.progress != null ? `Analizando ${Math.round(v.progress * 100)} %` : 'En cola');
            }));
        }
    }
    // Tu marca: la línea bajo la portada, llena hasta donde llegaste.
    const mark = el('div', 'daino-card__mark');
    const needsFile = view.playMode === PLAY_MODE.NEEDS_FILE;
    if (view.best && !needsFile) {
        mark.style.setProperty('--best', String(view.best.ratio));
        if (view.best.completed) mark.dataset.done = 'true';
    }

    const body = el('div', 'daino-card__body');
    body.append(el('strong', 'daino-card__title', view.title));
    // Siempre presente (aunque vacía) para que todas las tarjetas alineen.
    body.append(el('span', 'daino-card__meta', view.meta || ' '));

    const rank = el('div', 'daino-card__rank');
    rank.append(difficulty(view.difficulty));
    if (view.players) rank.append(el('span', 'daino-card__players', view.players));
    body.append(rank);

    const foot = el('div', 'daino-card__foot');
    if (needsFile) {
        foot.append(px('Falta su MP3', 'daino-card__best is-empty'));
    } else if (view.best) {
        const pct = px(view.best.percentage, 'daino-card__best');
        if (view.best.completed) pct.dataset.done = 'true';
        foot.append(pct, px(view.best.points, 'daino-card__points'));
    } else {
        foot.append(px('Sin jugar', 'daino-card__best is-empty'));
    }
    body.append(foot);

    play.append(cover, mark, body);
    if (view.playMode !== PLAY_MODE.UNAVAILABLE) {
        // Qué hace pulsar la tarjeta, sin leer nada: ▶ juega, ♪ pide tu MP3. En el
        // pie, junto al botón de detalles: las dos cosas que se pueden hacer.
        const glyph = el('span', 'daino-card__play daino-cut');
        glyph.setAttribute('aria-hidden', 'true');
        glyph.appendChild(pixelText(view.playMode === PLAY_MODE.NEEDS_FILE ? '♪' : '▶'));
        play.appendChild(glyph);
    }

    const details = button('ℹ', 'daino-btn daino-btn--icon daino-card__details');
    details.dataset.levelId = String(level.id);
    details.setAttribute('aria-label', `Detalles de «${view.title}»`);
    details.title = 'Detalles y ranking';
    details.addEventListener('click', () => openDetail(level, details));

    li.append(play, details);
    return li;
}

/**
 * Lo que hace pulsar un nivel. Dentro del clic: el audio se desbloquea con el
 * gesto (playRequests) y el selector de archivos también lo necesita.
 */
function playFromCatalog(level, mode, fromButton) {
    if (mode === PLAY_MODE.CATALOG) requestCatalogPlay(level);
    else if (mode === PLAY_MODE.NEEDS_FILE) pickFileViaInput({ level });
    else openDetail(level, fromButton);
}

// --------------------------- Ficha ---------------------------

/**
 * @param {object} level
 * @param {HTMLElement | null} fromButton  Lo que la abrió (el foco vuelve ahí).
 * @param {{ focus?: string }} [opts]  `focus`: selector a enfocar al pintarla.
 */
function openDetail(level, fromButton, opts = {}) {
    ui.detail = level;
    ui.pendingLevelId = null;
    viewChanged();
    if (fromButton?.dataset.levelId) {
        // Volver deja el foco en el MISMO botón (el de detalles o la tarjeta).
        const kind = fromButton.classList.contains('daino-card__details') ? '.daino-card__details' : '.daino-card__open';
        ui.returnFocus = `${kind}[data-level-id="${CSS.escape(fromButton.dataset.levelId)}"]`;
    }
    const seq = ++ui.renderSeq;
    const view = viewOf(level);
    const publish = view.publish;
    const main = mainEl();
    main.innerHTML = '';
    main.scrollTop = 0;
    releaseSubscriptions();

    // Intención clara de jugar: se adelanta la descarga de audio y chart.
    if (view.playMode === PLAY_MODE.CATALOG) requestPrefetch(level);

    const detail = el('section', 'daino-detail');

    const back = button('Volver', 'daino-btn daino-btn--ghost daino-btn--sm daino-detail__back', { before: '←' });
    back.addEventListener('click', () => closeDetail());

    const hero = el('div', 'daino-detail__hero');
    const cover = paintCover(el('div', 'daino-detail__cover daino-cut'), view.cover);
    if (view.badge) {
        const badge = tag(view.badge, view.publish.state);
        badge.classList.add('daino-card__badge');
        cover.appendChild(badge);
    }

    const info = el('div', 'daino-detail__info');
    info.append(el('h3', 'daino-detail__title', view.title));
    if (view.byline) info.append(el('p', 'daino-detail__byline', view.byline));

    const stats = el('dl', 'daino-detail__stats');
    addStat(stats, 'Dificultad', [difficulty(view.difficulty)]);
    if (view.bpm) addStat(stats, 'Tempo', view.bpm);
    addStat(stats, 'Duración', view.duration);
    // Un nivel tuyo lo enseña (y lo cambia) en su selector, más abajo.
    if (level.is_mine !== true) addStat(stats, 'Escenario', view.scene);
    addStat(stats, 'Fósiles', [fossilRow(fossilSlots(myFossils.get(level.id)))]);
    if (level.is_public === true) addStat(stats, 'Jugadores', level.players > 0 ? String(level.players) : '—');
    info.appendChild(stats);

    // Tu marca, en el color de lo tuyo (verde si lo superaste).
    let bestBox;
    if (view.best) {
        bestBox = el('p', 'daino-detail__best');
        if (view.best.completed) bestBox.dataset.done = 'true';
        bestBox.append(px('Tu marca', 'daino-detail__best-label'), px(view.best.percentage), px(`${view.best.points} puntos`));
        // Sin sesión solo la ve quien juega aquí: que no se busque en el ranking de abajo.
        const where = el('span', 'daino-detail__best-where');
        bestBox.append(where);
        void whenIdentityKnown().then(() => { if (!isAuthenticated()) where.textContent = 'Solo en este navegador'; });
    } else {
        bestBox = el('p', 'daino-detail__best is-empty', 'Aún no lo has jugado.');
    }
    info.appendChild(bestBox);

    const actions = el('div', 'daino-detail__actions');
    const status = el('p', 'daino-detail__status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    /** Botones que no se pueden pulsar mientras se aplica una dificultad. */
    const guarded = [];

    if (view.playMode !== PLAY_MODE.UNAVAILABLE) {
        const play = button(view.playLabel, 'daino-btn daino-btn--primary daino-btn--lg daino-detail__play', {
            before: view.playMode === PLAY_MODE.NEEDS_FILE ? '♪' : '▶',
        });
        play.addEventListener('click', () => playFromCatalog(level, view.playMode, play));
        actions.appendChild(play);
        guarded.push(play);
        // Con la canción a mano, también un trozo suelto (T22.4).
        if (view.playMode === PLAY_MODE.CATALOG) {
            const practice = button('Practicar', 'daino-btn daino-detail__practice');
            practice.addEventListener('click', () => requestCatalogPlay(level, { practice: true }));
            actions.appendChild(practice);
            guarded.push(practice);
        }
    } else if (publish.state !== PUBLISH_STATE.ANALYZING) {
        status.textContent = 'Este nivel no tiene audio publicado.';
    }
    if (view.playMode === PLAY_MODE.NEEDS_FILE) {
        status.textContent = 'Su canción no está en este navegador: creaste el nivel en otro, o se borraron sus datos. Elige el mismo MP3 (otro no vale) y queda guardada.';
    }

    // Un nivel publicado tiene una dirección que cualquiera puede abrir (T06). El que hay que
    // encontrar no se manda: un enlace se saltaría lo de encontrarlo.
    if (level.is_public === true && level.is_secret !== true) {
        const share = button('Compartir', 'daino-btn daino-detail__share');
        share.addEventListener('click', () => { void shareLevel(level, status); });
        const dare = button('Retar', 'daino-btn daino-detail__dare');
        dare.addEventListener('click', () => { void dareWith(level); });
        actions.append(dare, share);
    }

    if (publish.canRetry) {
        const retry = button('Reintentar análisis');
        retry.addEventListener('click', () => { void retryLevelAnalysis(level, retry, status); });
        actions.appendChild(retry);
    }
    if (publish.canPublish) {
        const failed = publish.state === PUBLISH_STATE.FAILED;
        const start = button(failed ? 'Publicar de nuevo' : 'Publicar');
        start.addEventListener('click', () => { void publishLevel(level, start, status, guarded); });
        actions.appendChild(start);
        guarded.push(start);
    }

    let choice = null;
    if (publish.canConfirm) {
        const name = DIFFICULTY_NAMES[view.difficulty.value];
        const confirm = button(`Publicar en ${name}`, 'daino-btn daino-btn--strong daino-detail__confirm');
        confirm.addEventListener('click', () => { void confirmLevelPublish(level, confirm, status, guarded); });
        actions.appendChild(confirm);
        guarded.push(confirm);
        choice = renderDifficultyChoice(level, guarded, status);
    }

    // Orden de lectura: primero la dificultad (se elige antes de jugar o publicar).
    if (choice !== null) info.appendChild(choice);
    info.append(actions, status);
    if (publish.notice !== null) {
        const notice = el('p', 'daino-detail__notice', publish.notice);
        notice.dataset.state = publish.state;
        info.appendChild(notice);
    }
    if (publish.canPublish && publish.state === PUBLISH_STATE.PRIVATE) {
        info.appendChild(el('p', 'daino-detail__hint', serverAnalysisOn()
            ? 'Publicar sube tu canción y la analizamos a fondo. Después eliges su dificultad —solo las que admita— y lo confirmas.'
            : 'Publicar sube tu canción y la publica al momento, tal como la juegas ahora. El análisis a fondo en el servidor no está activo: por ahora no se puede elegir otra dificultad.'));
    }
    if (publish.canConfirm) {
        info.appendChild(el('p', 'daino-detail__hint',
            'Pruébalo con Jugar si quieres. Una vez publicado, su dificultad queda fija para todos.'));
    }
    // El progreso del análisis va antes que el escenario: es lo que se viene a mirar.
    if (publish.analysis !== null) {
        info.appendChild(renderAnalysisPanel(level, publish));
    }
    const manage = renderManage(level, publish, status, guarded);
    if (manage !== null) info.appendChild(manage);
    const sceneChoice = renderSceneChoice(level, status);
    if (sceneChoice !== null) info.appendChild(sceneChoice);

    hero.append(cover, info);
    detail.append(back, hero);

    // El ranking solo existe para lo publicado: lo privado solo lo juega su autor.
    if (level.is_public === true) {
        const rankingBox = el('section', 'daino-detail__ranking');
        rankingBox.setAttribute('aria-labelledby', `${DIALOG_ID}-ranking`);
        const rankingTitle = pixelText('Ranking del nivel', { tag: 'h4' });
        rankingTitle.id = `${DIALOG_ID}-ranking`;
        const rankingList = el('ol', 'daino-ranking__list');
        rankingList.setAttribute('aria-busy', 'true');
        rankingList.append(...rankingGhosts(3));
        const rankingNote = el('p', 'daino-ranking__note');
        rankingNote.hidden = true;
        rankingBox.append(rankingTitle, el('p', 'daino-ranking__rule', POINTS_RULE), rankingList, rankingNote);
        detail.appendChild(rankingBox);
        void loadLevelRanking(level, rankingList, rankingNote, seq);
    }

    main.appendChild(detail);
    queueMicrotask(() => {
        const target = (opts.focus && detail.querySelector(opts.focus)) || detail.querySelector('.daino-detail__play, button:not(.daino-detail__back)');
        target?.focus();
    });
}

/**
 * Comparte la dirección de un nivel: por la hoja de compartir del sistema si la
 * hay (un móvil) o copiándola. Si no se puede ni eso, se enseña para copiarla a mano.
 */
async function shareLevel(level, status) {
    const url = new URL(routePath({ name: 'level', id: level.id, title: level.title }), window.location.origin).href;
    const result = await shareLink({ title: `${level.title} · Daino`, text: `Juega «${level.title}» en Daino`, url });
    if (result === 'copied') showToast('Enlace copiado.');
    else if (result === 'failed') status.textContent = url;
}

/** Retar con la mejor carrera en este nivel (T20). */
async function dareWith(level) {
    const { openDareDialog } = await import('./dareDialog.js');
    await openDareDialog({
        level,
        onPlay: () => requestCatalogPlay(level),
        onSee: (challenge) => openCatalog({ challenge: { code: challenge.code, data: challenge } }),
    });
}

function closeDetail() {
    ui.detail = null;
    ui.pendingLevelId = null;
    viewChanged();
    void renderGrid().then(() => {
        if (ui.returnFocus !== null) mainEl()?.querySelector(ui.returnFocus)?.focus();
    });
}

/**
 * Un dato de la ficha: su nombre y su valor, los dos en la letra del juego.
 *
 * @param {HTMLElement} dl
 * @param {string} label
 * @param {string | Node[]} value  Texto, o los nodos ya montados (la dificultad).
 */
function addStat(dl, label, value) {
    const wrap = el('div', 'daino-detail__stat');
    const dd = el('dd', null);
    if (Array.isArray(value)) dd.append(...value);
    else dd.appendChild(pixelText(value));
    wrap.append(pixelText(label, { tag: 'dt' }), dd);
    dl.appendChild(wrap);
}

async function loadLevelRanking(level, list, note, seq) {
    const res = await apiRequest('GET', `/api/levels/${level.id}/ranking?limit=10`);
    if (seq !== ui.renderSeq) return;
    list.removeAttribute('aria-busy');
    list.replaceChildren();
    const say = (...nodes) => {
        note.replaceChildren(...nodes);
        note.hidden = false;
    };

    if (!res.ok) {
        say('No se pudo cargar el ranking.');
        return;
    }
    const { items = [], me = null } = res.data ?? {};
    const myVoutId = getUser()?.vout_id ?? null;
    const row = (entry, isMe) => rankingRow({
        rank: entry.rank,
        user: entry.user,
        score: formatPoints(entry.points),
        detail: `${entry.percentage} %`,
        isMe,
    });

    for (const entry of items) {
        list.appendChild(row(entry, entry.user?.vout_id === myVoutId && myVoutId !== null));
    }
    if (me !== null && !items.some((e) => e.user?.vout_id === myVoutId)) {
        list.appendChild(row({ rank: me.rank, user: getUser(), points: me.points, percentage: me.percentage }, true));
    }
    // "Inicia sesión" solo cuando se sabe que no la hay (T10); si llega, la ficha se repinta.
    await whenIdentityKnown();
    if (seq !== ui.renderSeq) return;
    if (!isAuthenticated()) {
        say(...(items.length === 0 ? ['Nadie ha dejado marca todavía. '] : []), ...signInNote(' para que tus partidas entren en el ranking.'));
    } else if (items.length === 0) {
        say('Nadie ha dejado marca todavía. La primera puede ser la tuya.');
    }
}

// --------------------------- Publicar ---------------------------

/**
 * Si el servidor analiza lo que se publica (`ANALYZER_ENABLED`). Sin él, publicar
 * es inmediato con el chart de este navegador y no hay dificultades que elegir.
 */
function serverAnalysisOn() {
    return document.querySelector('meta[name="daino:server-analysis"]')?.getAttribute('content') !== 'off';
}

/**
 * Paso 1: sube la canción para que el servidor la analice. La guardada en este
 * navegador, sin preguntar nada; solo si no está se pide el archivo.
 */
async function publishLevel(level, btn, status, guarded) {
    status.textContent = '';
    // El selector solo se abre dentro del clic: primero lo que se sabe sin esperar.
    let blob = null;
    if (ownSongs.has(level.audio_sha256)) blob = await ownSongs.blob(level.audio_sha256);
    if (blob === null) {
        blob = await pickSong();
        if (blob === null) return;
        const problem = validateMp3(blob);
        if (problem !== null) {
            status.textContent = problem;
            return;
        }
    }

    for (const b of guarded) b.disabled = true;
    const original = labelOf(btn);
    setLabel(btn, 'Subiendo…');
    const res = await submitSong(level, blob);
    if (!res.ok) {
        for (const b of guarded) b.disabled = false;
        setLabel(btn, original);
        status.textContent = res.message;
        return;
    }
    // La ficha pasa a enseñar el progreso; el tracker sigue aunque se cierre.
    if (ui.detail?.id === level.id) openDetail({ ...level, ...res.level }, null);
    if (res.analyzing) showToast('Subida. La estamos analizando: cuando termine, eliges su dificultad y la publicas.', 'info');
    else announcePublished(res.level);
}

/** Lo que pasó al publicar: ya está en el catálogo, o espera a que la aprueben. */
function announcePublished(level, difficultyName = '') {
    showToast(level.is_public === true
        ? `¡Publicado${difficultyName ? ` en ${difficultyName}` : ''}! Ya aparece en el catálogo.`
        : 'Enviado. Aparecerá en el catálogo cuando lo revisen.', 'info');
}

/** El MP3 que elija el jugador, o null. */
function pickSong() {
    if (!canOpenFilePicker()) return Promise.resolve(null);
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'audio/mpeg,.mp3';
        input.onchange = () => resolve(input.files?.[0] ?? null);
        input.oncancel = () => resolve(null);
        input.click();
    });
}

/** Paso 2: publica ya, con la dificultad elegida. */
async function confirmLevelPublish(level, btn, status, guarded) {
    for (const b of guarded) b.disabled = true;
    status.textContent = 'Publicando…';
    const res = await confirmPublish(level);
    if (!res.ok) {
        for (const b of guarded) b.disabled = false;
        status.textContent = res.message;
        return;
    }
    if (ui.detail?.id === level.id) openDetail({ ...level, ...res.level }, null);
    announcePublished(res.level, DIFFICULTY_NAMES[res.level.difficulty] ?? '');
}

/**
 * Lo que se puede hacer con un nivel propio además de jugarlo y publicarlo:
 * cambiarle el nombre, retirarlo o borrarlo. Debajo de jugar y publicar, más pequeño
 * y sin color de acción: no es a lo que se viene.
 *
 * @returns {HTMLElement | null}
 */
function renderManage(level, publish, status, guarded) {
    if (!publish.canRename && !publish.canWithdraw && !publish.canDelete) return null;
    const box = el('div', 'daino-manage');
    const row = el('div', 'daino-manage__row');
    const note = el('p', 'daino-manage__note');
    note.setAttribute('role', 'status');
    const explain = (text) => {
        note.textContent = text;
        // Lo que se va a perder tiene que leerse antes de la segunda pulsación.
        if (text !== '') note.scrollIntoView({ block: 'nearest' });
    };
    const busy = (on) => { for (const b of guarded) b.disabled = on; };

    if (publish.canRename) {
        const rename = button('Cambiar nombre', 'daino-btn daino-btn--sm');
        rename.addEventListener('click', () => { openRename(level, box, row); });
        row.appendChild(rename);
        guarded.push(rename);
    }
    if (publish.canWithdraw) {
        const what = withdrawTexts(publish.state);
        const withdraw = confirmButton({
            label: publish.withdrawLabel,
            confirm: what.confirm,
            className: 'daino-btn daino-btn--sm daino-btn--danger',
            onArm: () => explain(what.explain),
            onDisarm: () => explain(''),
            onConfirm: async () => {
                busy(true);
                explain('');
                status.textContent = '';
                const res = await withdrawPublish(level);
                if (!res.ok) {
                    busy(false);
                    status.textContent = res.message;
                    return;
                }
                if (ui.detail?.id === level.id) openDetail({ ...level, ...res.level, analysis: null }, null);
                showToast(what.done, 'info');
            },
        });
        row.appendChild(withdraw);
        guarded.push(withdraw);
    }
    if (publish.canDelete) {
        const remove = confirmButton({
            label: 'Borrar',
            confirm: 'Sí, borrar',
            className: 'daino-btn daino-btn--sm daino-btn--danger',
            onArm: () => explain('Se borran el nivel, sus marcas y la canción guardada en este navegador. Pulsa otra vez para confirmar.'),
            onDisarm: () => explain(''),
            onConfirm: async () => {
                busy(true);
                explain('');
                const res = await deleteLevel(level);
                if (!res.ok) {
                    busy(false);
                    status.textContent = res.message;
                    return;
                }
                showToast(`«${level.title}» se ha borrado.`, 'info');
                if (ui.detail?.id === level.id) closeDetail();
            },
        });
        row.appendChild(remove);
        guarded.push(remove);
    }
    box.append(row, note);
    return box;
}

/** Qué se avisa y qué se dice al dar marcha atrás, según en qué punto estaba. */
function withdrawTexts(state) {
    if (state === PUBLISH_STATE.PUBLIC) {
        return {
            confirm: 'Sí, retirar',
            explain: 'Sale del catálogo: su audio se borra del servidor, su ranking deja de verse y sus puntos dejan de contar en el global. Si la vuelves a publicar, el ranking empieza de cero. Pulsa otra vez para confirmar.',
            done: 'Retirado del catálogo. Sigue en «Míos», solo para ti.',
        };
    }
    if (state === PUBLISH_STATE.ANALYZING) {
        return {
            confirm: 'Sí, cancelar',
            explain: 'Deja de analizarse y su audio se borra del servidor. Pulsa otra vez para confirmar.',
            done: 'Cancelado: sigue siendo privado.',
        };
    }
    return {
        confirm: 'Sí, no publicar',
        explain: 'Vuelve a ser privado y su audio se borra del servidor. Pulsa otra vez para confirmar.',
        done: 'No se publicará: vuelve a ser privado y su audio se ha borrado del servidor.',
    };
}

/** El nombre de un nivel nace siendo el del archivo: aquí se corrige, en la propia ficha. */
function openRename(level, box, row) {
    row.hidden = true;
    const editor = el('div', 'daino-manage__editor');
    const title = textInput('Título', level.title, 120);
    const artist = textInput('Artista', level.artist ?? '', 120);
    const error = el('p', 'daino-manage__note');
    error.setAttribute('role', 'alert');
    const save = button('Guardar', 'daino-btn daino-btn--sm daino-btn--strong');
    const cancel = button('Cancelar', 'daino-btn daino-btn--sm');
    const close = () => {
        editor.remove();
        row.hidden = false;
        row.querySelector('button')?.focus();
    };
    const submit = async () => {
        save.disabled = true;
        error.textContent = '';
        const res = await changeDetails(level, { title: title.input.value.trim(), artist: artist.input.value.trim() });
        if (!res.ok) {
            save.disabled = false;
            error.textContent = res.message;
            return;
        }
        if (ui.detail?.id === level.id) openDetail({ ...level, ...res.level }, null, { focus: '.daino-manage button' });
    };
    save.addEventListener('click', () => { void submit(); });
    cancel.addEventListener('click', close);
    // Sin <form>: el iframe de Vout no deja enviarlos. Enter guarda; Esc deja de editar
    // (y no cierra la ficha).
    editor.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && ev.target instanceof HTMLInputElement) void submit();
        if (ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopPropagation();
            close();
        }
    });
    const buttons = el('div', 'daino-manage__row');
    buttons.append(save, cancel);
    editor.append(title.field, artist.field, buttons, error);
    box.prepend(editor);
    title.input.focus();
    title.input.select();
}

function textInput(label, value, maxLength) {
    const field = el('label', 'daino-manage__field');
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'daino-input';
    input.value = value;
    input.maxLength = maxLength;
    input.autocomplete = 'off';
    input.dataset.interactive = 'true';
    field.append(px(label, 'daino-manage__label'), input);
    return { field, input };
}

async function retryLevelAnalysis(level, btn, status) {
    btn.disabled = true;
    status.textContent = '';
    const res = await retryAnalysis(level);
    if (!res.ok) {
        btn.disabled = false;
        status.textContent = res.message;
        return;
    }
    if (ui.detail?.id === level.id) {
        openDetail({ ...level, pending_public: true, publish_ready: false, analysis: { status: 'queued', attempts: 0, queue_position: null } }, null);
    }
}

/**
 * Selector de dificultad de un nivel propio listo para publicar. Qué opciones
 * hay lo decide `difficultyChoiceView`; aquí solo se pinta y se envía. Aplicar
 * una es inmediato (el servidor ya tiene el chart de cada una), pero mientras
 * dura la petición nada que dependa del chart se puede pulsar.
 *
 * @param {object} level
 * @param {HTMLButtonElement[]} guarded  Jugar / Publicar / No publicar.
 * @param {HTMLElement} status
 * @returns {HTMLElement | null}
 */
function renderDifficultyChoice(level, guarded, status) {
    const view = difficultyChoiceView(level);
    if (view === null) return null;

    const box = el('fieldset', 'daino-choice daino-difficulty');
    const legend = pixelText('Dificultad al publicar', { tag: 'legend', className: 'daino-choice__legend' });
    const group = el('div', 'daino-seg daino-difficulty__options');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', 'Dificultad al publicar');
    const note = el('p', 'daino-choice__note', view.resetsBest
        ? `${view.note} Cambiarla borra tu marca de prueba.`
        : view.note);

    for (const option of view.options) {
        const selected = option.value === view.current;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'daino-seg__option daino-choice__option daino-difficulty__option';
        b.dataset.interactive = 'true';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(selected));
        b.dataset.value = String(option.value);
        // Debajo del nombre, sus cactus; Automática dice cuál es.
        b.append(px(option.label, 'daino-choice__label'), option.hint === undefined ? difficultyMeter(option.value) : px(option.hint, 'daino-choice__hint'));
        b.addEventListener('click', () => {
            if (b.getAttribute('aria-checked') !== 'true') void applyDifficulty(level, option.value, box, guarded, status);
        });
        group.appendChild(b);
    }
    box.append(legend, group, note);
    return box;
}

async function applyDifficulty(level, value, box, guarded, status) {
    const options = [...box.querySelectorAll('.daino-difficulty__option')];
    const previous = options.find((b) => b.getAttribute('aria-checked') === 'true') ?? null;
    // La elección se ve YA; jugar o publicar esperan a que el servidor la aplique.
    for (const b of options) {
        b.setAttribute('aria-checked', String(b.dataset.value === String(value)));
        b.disabled = true;
    }
    for (const b of guarded) b.disabled = true;
    box.setAttribute('aria-busy', 'true');
    box.dataset.busy = 'true';
    status.textContent = '';

    const res = await changeDifficulty(level, value);
    if (!res.ok) {
        for (const b of options) {
            b.setAttribute('aria-checked', String(b === previous));
            b.disabled = false;
        }
        for (const b of guarded) b.disabled = false;
        box.removeAttribute('aria-busy');
        box.dataset.busy = 'false';
        status.textContent = res.message;
        return;
    }
    if (ui.detail?.id === level.id) {
        // Ficha con el nivel nuevo (dificultad, "Publicar en…", marca), con el
        // foco donde estaba: en la opción elegida.
        openDetail({ ...level, ...res.level, my_best: res.level.my_best ?? null }, null, {
            focus: `.daino-difficulty__option[data-value="${CSS.escape(String(value))}"]`,
        });
    }
}

/**
 * Selector del escenario de un nivel propio (T02.1). Qué opciones hay lo decide
 * `sceneChoiceView`; aquí se pinta (con una muestra del cielo de cada ambiente)
 * y se envía. No toca el chart: jugar y publicar siguen disponibles mientras se
 * aplica.
 *
 * @param {object} level
 * @param {HTMLElement} status
 * @returns {HTMLElement | null}
 */
function renderSceneChoice(level, status) {
    const view = sceneChoiceView(level, { serverAnalysis: serverAnalysisOn() });
    if (view === null) return null;

    const box = el('fieldset', 'daino-choice daino-scene');
    const legend = pixelText('Escenario', { tag: 'legend', className: 'daino-choice__legend' });
    const group = el('div', 'daino-choice__scenes daino-scene__options');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', 'Escenario del nivel');

    for (const option of view.options) {
        const selected = option.value === view.current;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'daino-seg__option daino-scene__option';
        b.dataset.interactive = 'true';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(selected));
        b.dataset.value = option.value;
        // La muestra de cada ambiente es su portada: lo que se va a ver al jugar.
        const thumb = paintCover(el('span', 'daino-scene__thumb'), option.cover);
        thumb.setAttribute('aria-hidden', 'true');
        const text = el('span', 'daino-scene__text');
        text.append(pxWords(option.label, 'daino-scene__label'), el('span', 'daino-scene__hint', option.hint));
        b.append(thumb, text);
        b.addEventListener('click', () => {
            if (b.getAttribute('aria-checked') !== 'true') void applyScene(level, option.value, box, status);
        });
        group.appendChild(b);
    }
    box.append(legend, group, el('p', 'daino-choice__note', 'Solo cambia lo que se ve: el nivel y las marcas son los mismos.'));
    return box;
}

async function applyScene(level, value, box, status) {
    const options = [...box.querySelectorAll('.daino-scene__option')];
    const previous = options.find((b) => b.getAttribute('aria-checked') === 'true') ?? null;
    for (const b of options) {
        b.setAttribute('aria-checked', String(b.dataset.value === value));
        b.disabled = true;
    }
    box.setAttribute('aria-busy', 'true');
    box.dataset.busy = 'true';
    status.textContent = '';

    const res = await changeScene(level, value === 'auto' ? null : value);
    if (!res.ok) {
        for (const b of options) {
            b.setAttribute('aria-checked', String(b === previous));
            b.disabled = false;
        }
        box.removeAttribute('aria-busy');
        box.dataset.busy = 'false';
        status.textContent = res.message;
        return;
    }
    if (ui.detail?.id === level.id) {
        openDetail({ ...level, ...res.level }, null, {
            focus: `.daino-scene__option[data-value="${CSS.escape(value)}"]`,
        });
    }
}

/**
 * Progreso del análisis en la ficha, en vivo. El título y la etapa se anuncian
 * (cambian pocas veces); el porcentaje no, que cambia cada segundo.
 *
 * @param {object} level
 * @param {{ state: string, analysis: object | null }} publish  `publishView(level)`
 */
function renderAnalysisPanel(level, publish) {
    const panel = el('div', 'daino-analysis');
    const head = el('div', 'daino-analysis__head');
    const title = el('strong', 'daino-analysis__title');
    const pct = px('', 'daino-analysis__pct');
    pct.setAttribute('aria-hidden', 'true');
    head.append(title, pct);

    const bar = el('div', 'daino-analysis__bar');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.appendChild(el('span', 'daino-analysis__fill'));

    const detail = el('p', 'daino-analysis__detail');
    detail.setAttribute('role', 'status');
    detail.setAttribute('aria-live', 'polite');
    const note = el('p', 'daino-analysis__note');

    panel.append(head, bar, detail, note);

    const paint = (view) => {
        if (view === null) return;
        panel.dataset.tone = view.tone;
        if (title.textContent !== view.title) title.textContent = view.title;
        if (detail.textContent !== view.detail) detail.textContent = view.detail;
        const working = view.progress !== null;
        bar.hidden = view.tone === 'error';
        bar.dataset.indeterminate = String(!working);
        setPixelText(pct, working ? `${Math.round(view.progress * 100)} %` : '');
        if (working) {
            bar.style.setProperty('--progress', String(view.progress));
            bar.setAttribute('aria-valuenow', String(Math.round(view.progress * 100)));
        } else {
            bar.removeAttribute('aria-valuenow');
        }
        note.textContent = view.tone === 'error'
            ? ''
            : 'Cuando termine, eliges su dificultad y lo publicas. Puedes cerrar esto y seguir jugando: te avisaremos.';
    };

    paint(publish.analysis);
    if (publish.state === PUBLISH_STATE.ANALYZING) {
        // Solo estados en curso: el desenlace (listo o fallido) lo pinta la
        // ficha entera al recibir LEVEL_UPDATED_EVENT, con sus acciones nuevas.
        ui.unsubscribers.push(subscribeAnalysis(level.id, (s) => {
            const view = analysisView(s.analysis);
            if (view?.active) paint(view);
        }));
    }
    return panel;
}

if (import.meta.hot) {
    import.meta.hot.accept(() => {
        ui.dialog?.close();
        ui.dialog?.remove();
        ui.dialog = null;
    });
}
