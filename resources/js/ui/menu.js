// Modo "no jugando" — menú principal.
//
// Doc 06 §4.1, modificado por el doc 10 (Ola 2):
//   - JUGAR abre el catálogo de niveles. Un jugador nuevo entra, elige un
//     nivel oficial y juega sin tocar ningún archivo.
//   - SUBIR MI CANCIÓN es una acción propia, separada visualmente del bloque
//     de juego y con su propia explicación: nadie pulsa JUGAR y se encuentra un
//     selector de archivos por sorpresa.
//   - NIVELES desaparece como botón: era la misma lista que ahora abre JUGAR.
//
// Esquina sup-der: chip de identidad (auth.js → #auth-anchor), no se toca aquí.
//
// API:
//   - mount({ root, onPlay, onUpload, onDino, onRanking, onProfile, onSettings, onMusic })
//     Monta el menú en `root` y registra los callbacks. Idempotente.
//   - setVisible(boolean)  Muestra/oculta con CSS, sin recrear el DOM.
//   - setMusic(boolean)    Enciende o apaga el botón de la música (ui/menuMusic.js).
//   - dispose()            Quita el menú + listeners.

import { openRankingModal, openProfileModal, openSettingsModal } from './modals.js';
import { openCatalog, openUploadSong } from './catalog.js';
import { openDinoModal } from './dinoPanel.js';
import { prefetchLevels } from '../api/levelsCache.js';
import { pixelText, setPixelText } from './pixel/text.js';

let rootEl = null;
let callbacks = {};
let musicBtn = null;

export function mount(opts = {}) {
    if (rootEl !== null) return rootEl;
    const root = opts.root ?? document.getElementById('menu-root');
    if (root === null) {
        throw new Error('menu.mount: necesita root o #menu-root en DOM');
    }
    callbacks = {
        onPlay: opts.onPlay ?? (() => openCatalog()),
        onUpload: opts.onUpload ?? openUploadSong,
        onDino: opts.onDino ?? openDinoModal,
        onRanking: opts.onRanking ?? openRankingModal,
        onProfile: opts.onProfile ?? openProfileModal,
        onSettings: opts.onSettings ?? (() => openSettingsModal()),
        onMusic: opts.onMusic ?? (() => {}),
    };

    // Precalentar la pestaña que abre JUGAR (defecto D9): mientras el jugador
    // mira el menú la petición ya está en vuelo, así que el catálogo pinta al
    // instante. Especulativo y silencioso: si falla, la apertura reintenta.
    prefetchLevels('public');

    rootEl = document.createElement('div');
    rootEl.className = 'daino-menu';
    rootEl.dataset.visible = 'true';

    const main = document.createElement('main');
    main.className = 'daino-menu__main';

    // El rótulo y el lema, en la letra del juego y con sombra dura: se leen sobre
    // el cielo de cualquier hora.
    main.appendChild(pixelText('DAINO', { tag: 'h1', className: 'daino-menu__title', shadow: 'half' }));
    main.appendChild(pixelText('Cada nivel es una canción', { tag: 'p', className: 'daino-menu__subtitle', shadow: true }));

    const nav = document.createElement('nav');
    nav.className = 'daino-menu__actions';
    nav.setAttribute('aria-label', 'Acciones principales');

    nav.appendChild(actionButton({ label: 'JUGAR', key: 'play', className: 'daino-btn--primary daino-menu__action--primary' }));

    // Bloque aparte: música propia. Botón con explicación de una línea para
    // que se entienda qué hace ANTES de pulsarlo.
    const upload = actionButton({ label: 'SUBIR MI CANCIÓN', key: 'upload', className: 'daino-menu__action--upload' });
    const uploadHint = document.createElement('span');
    uploadHint.className = 'daino-menu__action-hint';
    uploadHint.textContent = 'Juega un nivel creado con tu MP3';
    upload.appendChild(uploadHint);
    nav.appendChild(upload);

    const secondary = document.createElement('div');
    secondary.className = 'daino-menu__secondary';
    for (const action of [
        { label: 'TU DINO', key: 'dino' },
        { label: 'RANKING', key: 'ranking' },
        { label: 'PERFIL', key: 'profile' },
        { label: 'AJUSTES', key: 'settings' },
    ]) {
        secondary.appendChild(actionButton(action));
    }
    nav.appendChild(secondary);

    main.appendChild(nav);
    rootEl.append(main, musicButton());
    root.appendChild(rootEl);

    return rootEl;
}

function actionButton({ label, key, className }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className ? `daino-btn daino-menu__action ${className}` : 'daino-btn daino-menu__action';
    btn.dataset.interactive = 'true';
    btn.dataset.action = key;
    // El cursor de la lista (▶), a la izquierda de la acción señalada.
    const cursor = pixelText('▶', { className: 'daino-menu__cursor' });
    cursor.setAttribute('aria-hidden', 'true');
    cursor.querySelector('.px__sr')?.remove();
    btn.append(cursor, pixelText(label, { className: 'daino-menu__action-label' }));
    btn.addEventListener('click', () => handleAction(key));
    return btn;
}

/** La música del menú: se pone y se quita aquí, y se ve de un vistazo si está puesta. */
function musicButton() {
    musicBtn = document.createElement('button');
    musicBtn.type = 'button';
    musicBtn.className = 'daino-btn daino-btn--sm daino-menu__music';
    musicBtn.dataset.interactive = 'true';
    const note = pixelText('♪', { className: 'daino-menu__music-note' });
    note.setAttribute('aria-hidden', 'true');
    note.querySelector('.px__sr')?.remove();
    musicBtn.append(note, pixelText('MÚSICA: NO', { className: 'daino-menu__music-label' }));
    musicBtn.addEventListener('click', () => callbacks.onMusic());
    setMusic(false);
    return musicBtn;
}

/** @param {boolean} on */
export function setMusic(on) {
    if (musicBtn === null) return;
    musicBtn.dataset.on = String(on);
    setPixelText(musicBtn.querySelector('.daino-menu__music-label'), on ? 'MÚSICA: SÍ' : 'MÚSICA: NO');
    musicBtn.title = on ? 'Quitar la música del menú' : 'Poner la música del menú: suena bajito y a ratos';
}

function handleAction(key) {
    switch (key) {
        case 'play':     callbacks.onPlay(); return;
        case 'upload':   callbacks.onUpload(); return;
        case 'dino':     callbacks.onDino(); return;
        case 'ranking':  callbacks.onRanking(); return;
        case 'profile':  callbacks.onProfile(); return;
        case 'settings': callbacks.onSettings(); return;
    }
}

/**
 * Muestra/oculta el menú. NO desmonta — vuelve rápido.
 *
 * Oculto es INERTE, no solo transparente: sin esto sus botones seguían
 * recibiendo clics y toques durante la partida (opacidad 0, pero en su sitio),
 * y pulsar cerca del centro abría "Subir mi canción" en pleno juego. `inert`
 * lo saca también del foco de teclado y de los lectores de pantalla.
 */
export function setVisible(visible) {
    if (rootEl === null) return;
    rootEl.dataset.visible = visible ? 'true' : 'false';
    rootEl.inert = !visible;
}

/** La primera vez que se ve (tras el principio del juego, T15.5): el rótulo cae y lo demás va entrando. */
export function playEntrance() {
    if (rootEl === null) return;
    rootEl.dataset.entrance = 'true';
    window.setTimeout(() => { if (rootEl !== null) delete rootEl.dataset.entrance; }, 2200);
}

export function isMounted() {
    return rootEl !== null;
}

export function dispose() {
    if (rootEl === null) return;
    rootEl.remove();
    rootEl = null;
    musicBtn = null;
    callbacks = {};
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => dispose());
}
