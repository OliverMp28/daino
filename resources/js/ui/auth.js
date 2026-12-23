// Chip de identidad arriba-derecha. Refleja sesión Vout.
//
// Doc 06 §4.1: "Esquina superior derecha: avatar + username (clic →
// perfil/logout)". §7: "El HUD de usuario (avatar/username) se oculta en
// iframe — Vout ya muestra ese dato en su propio chrome".
//
// API:
//   - mount(container)  Crea el chip dentro de `container` (típicamente el
//                       header del menú o un anchor en HUD). Idempotente.
//   - dispose()         Quita el chip + listeners.
//
// La página ya trae del servidor si hay sesión y de quién (T10, `expectedUser`): la
// ficha sale al montar y el token llega después. Si no lo sabe, no se dice nada:
// enseñar "Iniciar sesión" y cambiarlo por tu ficha parecía que te había echado.
//
// El render reacciona a eventos `daino:auth:login` / `daino:auth:logout` /
// `daino:auth:ready` (dispatcheados por client.js). No suscribe a onAuthChange porque queremos
// que cualquier punto del UI pueda escuchar el mismo canal.

import { expectedUser, getUser, init as whenIdentityKnown, isIdentityKnown, takeSessionLost } from '../api/client.js';
import { isBridgeEmbedded } from '../iframe/bridge.js';
import { openProfileModal } from './modals.js';
import { renderAvatar } from './avatar.js';
import { linkButton } from './kit.js';
import { showToast } from './toast.js';

/** Si el servidor no contesta en esto, se ofrece entrar: la zona no se queda vacía. */
const UNKNOWN_MAX_MS = 5000;

let chipEl = null;
let unknownTimer = 0;
let onReady = null;
let onLogin = null;
let onLogout = null;
let onExpired = null;

export function mount(container) {
    if (chipEl !== null) return chipEl;

    // La sesión puede acabarse sin que nadie la cierre (30 días sin entrar, o
    // acceso retirado desde Vout). Se dice, también dentro del portal: quedarse
    // sin sesión sin más parece un fallo. Puede haber ocurrido al arrancar,
    // antes de montar esto.
    if (onExpired === null) {
        onExpired = () => announceSessionLost();
        window.addEventListener('daino:auth:expired', onExpired);
        announceSessionLost();
    }

    if (isBridgeEmbedded()) {
        // Modo iframe: NO renderizamos chip. Vout ya lo muestra.
        return null;
    }

    chipEl = document.createElement('div');
    chipEl.className = 'daino-auth-chip';
    container.appendChild(chipEl);
    render();
    if (!isIdentityKnown() && getUser() === null) {
        onReady = () => {
            window.clearTimeout(unknownTimer);
            // Con sesión ya la pintó `daino:auth:login`.
            if (getUser() === null) render(true);
        };
        window.addEventListener('daino:auth:ready', onReady, { once: true });
        unknownTimer = window.setTimeout(onReady, UNKNOWN_MAX_MS);
    }

    onLogin = () => render();
    onLogout = () => render();
    window.addEventListener('daino:auth:login', onLogin);
    window.addEventListener('daino:auth:logout', onLogout);

    return chipEl;
}

function announceSessionLost() {
    if (!takeSessionLost()) return;
    // Dentro del portal no hay "Iniciar sesión" que ofrecer: la sesión es la de Vout.
    showToast(isBridgeEmbedded()
        ? 'Tu sesión de Vout ha terminado. Tus marcas ya no se guardan.'
        : 'Tu sesión ha caducado. Inicia sesión otra vez para guardar tus marcas.', 'info', 6000);
}

export function dispose() {
    window.clearTimeout(unknownTimer);
    if (onReady) window.removeEventListener('daino:auth:ready', onReady);
    onReady = null;
    if (onLogin) window.removeEventListener('daino:auth:login', onLogin);
    if (onLogout) window.removeEventListener('daino:auth:logout', onLogout);
    if (onExpired) window.removeEventListener('daino:auth:expired', onExpired);
    onLogin = null;
    onLogout = null;
    onExpired = null;
    if (chipEl !== null) {
        chipEl.remove();
        chipEl = null;
    }
}

/** @param {boolean} [offer]  Ofrecer entrar aunque aún no haya respuesta (se ha esperado bastante). */
function render(offer = false) {
    if (chipEl === null) return;
    const user = getUser() ?? expectedUser();
    chipEl.innerHTML = '';

    if (user === null) {
        if (!isIdentityKnown() && offer !== true) return;
        // Anónimo — botón LOGIN. Es navegación a /auth/login, así que <a>.
        // Discreto: el único bloque rosa del menú es JUGAR.
        chipEl.appendChild(linkButton('Iniciar sesión', '/auth/login', 'daino-btn daino-btn--sm'));
        return;
    }

    // Logueado — avatar + username, click abre PERFIL.
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'daino-btn daino-btn--sm daino-auth-chip__button';
    button.dataset.interactive = 'true';
    button.setAttribute('aria-label', `Perfil de ${user.username}`);

    const avatar = renderAvatar(user.avatar_url, user.username, 24);
    const username = document.createElement('span');
    username.className = 'daino-auth-chip__name';
    username.textContent = user.username;

    button.appendChild(avatar);
    button.appendChild(username);
    // Con el token de camino, el perfil espera a saber quién es de verdad.
    button.addEventListener('click', () => { void whenIdentityKnown().then(() => openProfileModal()); });

    chipEl.appendChild(button);
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        dispose();
    });
}
