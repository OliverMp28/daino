// «Retos» (T20): la lista de los míos y la pantalla de uno, dentro del catálogo.
//
// La de un reto es lo que ve quien abre el enlace de un amigo: quién le reta, en qué canción,
// cuánto hay que superar y un botón para jugar. Debajo, la tabla de todos los que lo han
// jugado; tocar a alguien es correr contra su carrera.
//
// Va en su propio trozo: se descarga al abrir un reto o la pestaña. Qué se dice lo decide
// `challengeModel.js`; los datos, `myChallenges.js`.

import { init as whenIdentityKnown, isAuthenticated } from '../api/client.js';
import { challengeView, itemView, pickRival, rowView, shareText } from './challengeModel.js';
import { cardView } from './catalogModel.js';
import { button, confirmButton, difficulty, el, px, pxWords, setLabel, tag } from './kit.js';
import { myChallenges } from './myChallenges.js';
import { paintCover } from './pixel/coverImage.js';
import { runningDinoEl, spriteEl } from './pixel/sprite.js';
import { supportsText } from './pixel/font.js';
import { pixelText } from './pixel/text.js';
import { requestCatalogPlay, requestPrefetch } from './playRequests.js';
import { sendChallenge, sendLabel } from './dareDialog.js';
import { signInNote } from './signIn.js';
import { showToast } from './toast.js';

/** Con la pantalla de un reto abierta, cada cuánto se mira si alguien ha jugado. */
const REFRESH_MS = 20_000;

/** Lo más largo que se escribe en letra de celdas: ni se parte ni encoge. */
const WORD_MAX = 12;

/** Quién reta. Un nombre es de quien es: si no cabe o no está dibujado, en la letra del sistema. */
function headingEl(text) {
    const drawn = supportsText(text) && text.split(' ').every((word) => word.length <= WORD_MAX);
    return drawn ? pxWords(text, 'daino-dare__heading', 'h3') : el('h3', 'daino-dare__heading daino-dare__heading--plain', text);
}

/** Un aviso centrado, con lo que se puede hacer. */
function stateBox({ title, text, action, onAction }) {
    const box = el('div', 'daino-catalog__state');
    box.append(pxWords(title, undefined, 'h3'), el('p', null, text));
    if (action) {
        const b = button(action, 'daino-btn daino-btn--primary');
        b.addEventListener('click', onAction);
        box.appendChild(b);
    }
    return box;
}

/**
 * La lista de los retos de quien juega.
 *
 * @param {HTMLElement} main
 * @param {{ onOpen: (code: string) => void, onLevels: () => void }} on
 * @returns {() => void}  Deja de pintar.
 */
export function mountChallengeList(main, { onOpen, onLevels }) {
    let alive = true;
    main.setAttribute('aria-busy', 'true');
    main.replaceChildren(el('p', 'daino-dare__status', 'Cargando…'));
    void load();
    return () => { alive = false; };

    async function load() {
        await whenIdentityKnown();
        const res = await myChallenges.mine();
        if (!alive) return;
        main.removeAttribute('aria-busy');
        if (!res.ok) {
            main.replaceChildren(stateBox({ title: 'Sin conexión', text: res.message, action: 'Reintentar', onAction: () => { void load(); } }));
            return;
        }
        const { items } = res.data;
        if (items.length === 0) {
            main.replaceChildren(stateBox({
                title: 'Reta a un amigo',
                text: 'Juega un nivel y pulsa «Retar»: le mandas un enlace y corre contra tu carrera, tal como la hiciste. Vale para un grupo entero, con cuenta o sin ella. Tus retos salen aquí.',
                action: 'Elegir un nivel',
                onAction: onLevels,
            }));
            return;
        }
        const list = el('ul', 'daino-dare__list');
        list.append(...items.map(itemRow));
        main.replaceChildren(list);
        // Ya se han visto: los que tenían algo nuevo siguen marcados hasta salir de aquí.
        myChallenges.markSeen(items);
    }

    function itemRow(item) {
        const view = itemView(item);
        const li = el('li');
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'daino-dare__item';
        open.dataset.interactive = 'true';
        open.dataset.code = item.code;
        const cover = paintCover(el('span', 'daino-dare__thumb'), cardView(item.level).cover);
        const text = el('span', 'daino-dare__item-text');
        text.append(el('strong', null, view.title), el('span', null, view.line));
        const place = px(view.place, 'daino-dare__place');
        if (view.first) place.dataset.first = 'true';
        open.append(cover, text, place);
        if (myChallenges.isNew(item.code)) open.appendChild(tag('Nuevo', 'me'));
        open.addEventListener('click', () => onOpen(item.code));
        li.appendChild(open);
        return li;
    }
}

/**
 * La pantalla de un reto.
 *
 * @param {HTMLElement} main
 * @param {{ code: string, data?: import('./challengeModel.js').Challenge | null }} what
 *        `data`: si ya se tiene (recién creado, o al volver de jugarlo), se pinta al momento.
 * @param {{ onBack: () => void, onLevels: () => void, onTitle: (title: string) => void }} on
 * @returns {() => void}  Deja de pintar.
 */
export function mountChallenge(main, { code, data = null }, { onBack, onLevels, onTitle }) {
    let alive = true;
    /** @type {import('./challengeModel.js').Challenge | null} */
    let challenge = data;
    /** A quién se ha elegido a mano. */
    let picked = null;
    let painted = '';
    let timer = 0;

    if (challenge === null) main.replaceChildren(el('p', 'daino-dare__status', 'Abriendo el reto…'));
    else paint({ focus: true });
    void load();
    const onSeen = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onSeen);
    window.addEventListener('online', onSeen);
    return () => {
        alive = false;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onSeen);
        window.removeEventListener('online', onSeen);
    };

    async function load() {
        clearTimeout(timer);
        await whenIdentityKnown();
        const res = await myChallenges.open(code);
        if (!alive) return;
        if (res.ok) {
            const first = challenge === null;
            challenge = res.data;
            onTitle(challenge.level.title);
            paint({ focus: first });
        } else if (res.gone) {
            challenge = null;
            main.replaceChildren(stateBox({ title: 'Este reto ya no está', text: res.message, action: 'Ver los niveles', onAction: onLevels }));
            return;
        } else if (challenge === null) {
            main.replaceChildren(stateBox({ title: 'Sin conexión', text: res.message, action: 'Reintentar', onAction: () => { void load(); } }));
            return;
        }
        timer = setTimeout(() => { if (document.visibilityState === 'visible') void load(); }, REFRESH_MS);
    }

    function paint({ focus = false } = {}) {
        // Sin nada nuevo no se toca: se perdería el foco cada veinte segundos.
        const now = JSON.stringify([challenge, picked, isAuthenticated()]);
        if (now === painted) return;
        painted = now;
        const had = document.activeElement instanceof HTMLElement && main.contains(document.activeElement) ? document.activeElement.dataset.id : undefined;

        const view = challengeView(challenge);
        const { level, entries } = challenge;
        const card = cardView(level);
        const rival = entries.find((e) => e.id === picked) ?? pickRival(challenge);
        if (view.playable) requestPrefetch(level);

        const root = el('section', 'daino-detail daino-dare');
        const back = button('Retos', 'daino-btn daino-btn--ghost daino-btn--sm daino-detail__back', { before: '←' });
        back.addEventListener('click', onBack);

        const info = el('div', 'daino-detail__info');
        info.append(headingEl(view.heading), el('p', 'daino-detail__title', level.title));
        const facts = el('div', 'daino-dare__facts');
        facts.append(difficulty(card.difficulty), el('span', null, card.meta));
        info.append(facts, el('p', 'daino-dare__line', view.line));

        const status = el('p', 'daino-detail__status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        const actions = el('div', 'daino-detail__actions');
        if (view.playable) {
            info.appendChild(rivalBox(rival));
            const play = button(view.play, 'daino-btn daino-btn--primary daino-btn--lg daino-detail__play', { before: '▶' });
            play.dataset.id = 'play';
            play.addEventListener('click', () => requestCatalogPlay(level, { challenge: { data: challenge, rivalId: picked } }));
            const practice = button('Practicar');
            practice.dataset.id = 'practice';
            practice.addEventListener('click', () => requestCatalogPlay(level, { practice: true, challenge: { data: challenge, rivalId: picked } }));
            const send = button(sendLabel());
            send.dataset.id = 'send';
            send.addEventListener('click', async () => {
                const failed = await sendChallenge({ code, title: level.title, text: shareText(challenge) });
                if (failed !== null) status.textContent = failed;
            });
            actions.append(play, send, practice);
        } else {
            const open = button('Ver los niveles', 'daino-btn daino-btn--primary');
            open.dataset.id = 'play';
            open.addEventListener('click', onLevels);
            actions.appendChild(open);
        }
        info.append(actions, status);
        if (view.playable) info.append(...whoNote(view, status));

        const hero = el('div', 'daino-detail__hero');
        hero.append(paintCover(el('div', 'daino-detail__cover daino-cut'), card.cover), info);

        const board = el('section', 'daino-dare__board');
        const title = pixelText('Quién lo ha jugado', { tag: 'h4' });
        board.appendChild(title);
        if (view.playable && entries.length > 1) board.appendChild(el('p', 'daino-ranking__rule', 'Toca a alguien para correr contra su carrera.'));
        const list = el('ol', 'daino-ranking__list');
        entries.forEach((entry, i) => list.appendChild(entryRow(rowView(entry, i + 1), view.playable && entry.id === rival?.id, view.playable)));
        board.append(list, foot(view, status));

        root.append(back, hero, board);
        const scroll = main.scrollTop;
        main.replaceChildren(root);
        main.scrollTop = focus ? 0 : scroll;
        const target = had !== undefined ? root.querySelector(`[data-id="${CSS.escape(had)}"]`) : focus ? root.querySelector('[data-id="play"]') : null;
        if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    }

    /** Contra quién se va a correr, con su Dino. */
    function rivalBox(rival) {
        const row = rowView(rival, 0);
        const box = el('div', 'daino-dare__rival');
        const text = el('div');
        text.append(px('Corres contra', 'daino-dare__label'), el('strong', null, row.mine ? 'Tu mejor carrera' : row.name), el('span', null, `${row.points} puntos · ${row.detail}`));
        box.append(runningDinoEl({ skin: rival.skin, outfit: rival.outfit }), text);
        return box;
    }

    function entryRow(row, chosen, playable) {
        const li = el('li', row.mine ? 'daino-ranking__row is-me' : 'daino-ranking__row');
        li.dataset.rank = String(row.rank);
        const face = el('span', 'daino-ranking__face daino-dare__face');
        face.appendChild(spriteEl(row.fell ? 'dinoDead' : 'dinoRunA', { skin: row.skin, outfit: row.outfit }));
        const who = el('span', 'daino-ranking__who');
        who.appendChild(el('span', 'daino-ranking__username', row.name));
        if (row.me) who.appendChild(tag('Tú', 'me'));
        if (row.host) who.appendChild(tag('Reta', 'host'));
        li.append(px(String(row.rank), 'daino-ranking__rank'), face, who, px(row.points, 'daino-ranking__points'), el('span', 'daino-ranking__detail', row.detail));
        if (playable) {
            // La fila entera se pulsa; lo que se lee es a quién y para qué.
            const pick = document.createElement('button');
            pick.type = 'button';
            pick.className = 'daino-dare__pick';
            pick.dataset.interactive = 'true';
            pick.dataset.id = `row${row.id}`;
            pick.setAttribute('aria-pressed', String(chosen));
            pick.setAttribute('aria-label', `Correr contra ${row.mine ? 'tu mejor carrera' : row.name}`);
            pick.addEventListener('click', () => {
                picked = row.id;
                paint();
            });
            li.appendChild(pick);
            if (chosen) li.dataset.rival = 'true';
        }
        return li;
    }

    /** Con qué nombre sale quien mira, y cómo ponerse el suyo. */
    function whoNote(view, status) {
        if (isAuthenticated()) {
            if (!view.nameless) return [];
            const name = button('Poner mi nombre', 'daino-btn daino-btn--sm');
            name.dataset.id = 'claim';
            name.addEventListener('click', async () => {
                name.disabled = true;
                const res = await myChallenges.claim(code);
                if (!alive) return;
                if (res.ok) {
                    challenge = res.data;
                    paint();
                } else {
                    name.disabled = false;
                    status.textContent = res.message;
                }
            });
            const row = el('p', 'daino-dare__who', 'Jugaste este reto sin tu cuenta. ');
            row.appendChild(name);
            return [row];
        }
        const note = el('p', 'daino-dare__who');
        note.append(view.hosting ? 'Tus amigos te ven como «Un amigo». ' : 'Se juega sin cuenta: saldrás como «Invitado». ', ...signInNote(' para salir con tu nombre.'));
        return [note];
    }

    function foot(view, status) {
        const box = el('div', 'daino-dare__foot');
        if (view.expires) box.appendChild(el('p', null, view.expires));
        if (!view.joined) return box;
        const note = el('p', 'daino-manage__note');
        const leave = confirmButton({
            label: view.hosting ? 'Cerrar el reto' : 'Salir del reto',
            confirm: view.hosting ? 'Sí, cerrarlo' : 'Sí, salir',
            className: 'daino-btn daino-btn--danger daino-btn--sm',
            onArm: () => { note.textContent = view.hosting ? 'Desaparece para todos, con sus carreras, y el enlace deja de valer.' : 'Se borra tu carrera de este reto.'; },
            onDisarm: () => { note.textContent = ''; },
            onConfirm: async () => {
                leave.disabled = true;
                setLabel(leave, 'Un momento…');
                const res = await myChallenges.leave(code);
                if (!alive) return;
                if (res.ok || res.gone) {
                    showToast(view.hosting ? 'Reto cerrado.' : 'Has salido del reto.', 'info');
                    onBack();
                } else {
                    leave.disabled = false;
                    setLabel(leave, view.hosting ? 'Cerrar el reto' : 'Salir del reto');
                    status.textContent = res.message;
                }
            },
        });
        leave.dataset.id = 'leave';
        box.append(leave, note);
        return box;
    }
}
