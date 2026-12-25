// Cómo se ofrece "iniciar sesión" dentro de una frase de la interfaz.
//
// En una pestaña propia es un enlace a /auth/login (el flujo OAuth con Vout).
// Dentro del portal de Vout no hay enlace: la sesión la lleva el portal, y su
// página de login no se puede abrir dentro del iframe del juego. Ahí solo se
// dice de dónde viene la sesión.

// Quien se va a iniciar sesión vuelve a donde estaba (T20): Vout devuelve siempre al menú, y
// quien abrió el enlace de un amigo se quedaría sin su reto.

import { isBridgeEmbedded } from '../iframe/bridge.js';
import { el } from './kit.js';
import { parsePath } from './routeModel.js';

const FROM_KEY = 'daino:sign_in_from';
/** Pasado este rato, quien vuelve ya viene a otra cosa. */
const FROM_MAX_MS = 20 * 60_000;

function rememberPlace() {
    try {
        sessionStorage.setItem(FROM_KEY, JSON.stringify({ path: window.location.pathname, at: Date.now() }));
    } catch { /* sin sitio donde guardarlo: se vuelve al menú */ }
}

/**
 * Desde dónde se fue a iniciar sesión, una sola vez.
 * @returns {import('./routeModel.js').Route | null}
 */
export function routeBeforeSignIn() {
    try {
        const from = JSON.parse(sessionStorage.getItem(FROM_KEY) ?? 'null');
        sessionStorage.removeItem(FROM_KEY);
        if (typeof from?.path !== 'string' || !(Date.now() - from.at < FROM_MAX_MS)) return null;
        const route = parsePath(from.path);
        return route?.name === 'menu' ? null : route;
    } catch {
        return null;
    }
}

/**
 * "Inicia sesión" seguido de `tail` (p. ej. " para que tus partidas cuenten.").
 * Lo que devuelve se pasa tal cual a `replaceChildren` / `append`.
 *
 * @param {string} tail
 * @param {() => void} [onLeave]  Justo antes de irse.
 * @returns {Array<Node | string>}
 */
export function signInNote(tail, onLeave = () => {}) {
    // El botón "Entrar" lo pone el portal encima del juego (VOUT_GUEST).
    if (isBridgeEmbedded()) return [`Entra con tu cuenta de Vout${tail}`];
    const link = el('a', 'daino-link', 'Inicia sesión');
    link.href = '/auth/login';
    link.dataset.interactive = 'true';
    link.addEventListener('click', () => {
        rememberPlace();
        onLeave();
    });
    return [link, tail];
}
