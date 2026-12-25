// Enterarse de que ha pasado algo en un reto (T20): alguien te ha pasado, o ha jugado el tuyo.
//
// No hay avisos fuera del juego: se mira al llegar al menú, al volver a la pestaña y al
// recuperar la conexión (que es también cuando se manda lo que se quedó sin mandar). Se dice
// una vez por visita, y la pestaña «Retos» lleva la cuenta hasta que se miran.

import { init as whenIdentityKnown } from '../api/client.js';
import { myChallenges } from './myChallenges.js';

/** Al volver a la pestaña, no más a menudo que esto. */
const AGAIN_MS = 60_000;

/**
 * @param {{ inMenu: () => boolean, say: (text: string) => void }} cfg
 * @returns {{ look: () => void, dispose: () => void }}
 */
export function watchChallenges({ inMenu, say }) {
    let lastAt = -Infinity;
    let said = null;
    let alive = true;

    async function look() {
        lastAt = performance.now();
        await whenIdentityKnown();
        const text = await myChallenges.news();
        if (!alive || text === null || text === said || !inMenu()) return;
        said = text;
        say(text);
    }

    const onVisible = () => {
        if (document.visibilityState === 'visible' && inMenu() && performance.now() - lastAt > AGAIN_MS) void look();
    };
    // Con otra persona, los retos son otros.
    const onAgain = () => { void look(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onAgain);
    window.addEventListener('daino:auth:login', onAgain);
    window.addEventListener('daino:auth:logout', onAgain);

    return {
        look: () => { if (performance.now() - lastAt > AGAIN_MS) void look(); },
        dispose() {
            alive = false;
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('online', onAgain);
            window.removeEventListener('daino:auth:login', onAgain);
            window.removeEventListener('daino:auth:logout', onAgain);
        },
    };
}
