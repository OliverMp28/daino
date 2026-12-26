// El principio de Daino, en la interfaz (T15.5): qué se pulsa, dónde se omite y qué se
// apunta para que salga una sola vez. Lo que pasa en el mundo, en game/Opening.js.
//
// Se carga bajo demanda, con la escena ya en marcha y el menú sin enseñar.

import { createOpening } from '../game/Opening.js';
import { getAudioEngine, unlockAudio } from '../game/audio/sharedEngine.js';
import { Input } from '../game/systems/input.js';
import { button, keycap } from './kit.js';
import { markOpeningSeen } from './settings.js';

/**
 * @param {object} o
 * @param {object} o.engine
 * @param {{ skin: string, outfit: string | null }} o.look
 * @param {() => void} o.onBloom  El color ha vuelto: es el momento de sacar el rótulo y el menú.
 * @param {AbortSignal} [o.stop]  Se va a otra cosa (soltar una canción): se acaba ya.
 * @returns {Promise<{ whole: boolean }>}  Cuando se acaba. `whole`: jugado entero, sin omitirlo.
 */
export function playOpening({ engine, look, onBloom, stop }) {
    const root = document.createElement('div');
    root.className = 'daino-opening';

    // La tecla, encima del Dino: aparece cuando hace falta y no antes.
    const touch = matchMedia('(pointer: coarse)').matches;
    const hint = document.createElement('div');
    hint.className = 'daino-opening__hint';
    hint.dataset.shown = 'false';
    hint.setAttribute('role', 'status');
    hint.setAttribute('aria-label', touch ? 'Toca la pantalla para saltar' : 'Pulsa Espacio para saltar');
    hint.appendChild(keycap(touch ? 'Toca' : 'Espacio'));

    // "Omitir" y no "Saltar": aquí saltar es otra cosa.
    const skip = button('Omitir', 'daino-btn daino-btn--sm daino-opening__skip');
    root.append(hint, skip);
    document.body.appendChild(root);

    return new Promise((resolve) => {
        let whole = true;
        // Omitir es también un gesto: el audio queda listo para lo que venga.
        const onSkip = () => {
            unlockAudio();
            whole = whole && root.dataset.done === 'true';
            opening.skip();
        };
        const opening = createOpening({
            engine,
            audio: getAudioEngine(),
            look,
            onHint: ({ shown, x, y }) => {
                if (shown) {
                    hint.style.left = `${Math.round(x)}px`;
                    hint.style.top = `${Math.round(y)}px`;
                }
                hint.dataset.shown = String(shown);
            },
            onBloom: () => {
                root.dataset.done = 'true';
                onBloom();
            },
            onEnd: () => {
                Input.off('pause', onSkip);
                root.remove();
                markOpeningSeen();
                resolve({ whole });
            },
        });
        Input.on('pause', onSkip);
        skip.addEventListener('click', onSkip);
        const onStop = () => {
            whole = false;
            opening.skip();
        };
        stop?.addEventListener('abort', onStop, { once: true });
        if (stop?.aborted) onStop();
    });
}
