// La llamada de cada era, en «Tu Dino» (T18): cuatro huecos, en el orden del viaje. En los
// que ya se ha contestado se ven sus cuatro luces, y se pueden oír: aquí no hay canción
// sonando. Los demás dicen dónde buscar y nada más.

import { CALL, callNote } from '../game/audio/motif.js';
import { getAudioEngine, unlockAudio } from '../game/audio/sharedEngine.js';
import { callFind } from '../game/finds.js';
import { ERAS } from '../game/scenes/eras.js';
import { button, el, pxWords } from './kit.js';
import { artImage, paintArt } from './pixel/sprite.js';
import { pixelText } from './pixel/text.js';

/** Do: la misma llamada, en la octava de quien la hace. */
const ROOT = Object.freeze({ ice: 72, pirate: 60, city: 84, prehistory: 72 });
/** De una nota a otra, y de una era a la siguiente (s). Un hueco dura lo mismo que una llamada: es un silencio. */
const NOTE_S = 0.32;
const PHRASE_S = 1.75;

/** Las cuatro luces de una llamada, cada una a la altura de su nota. */
function lightsRows(found) {
    const [W, w] = found ? ['$', '+'] : ['s', 's'];
    const light = [`.${W}${W}.`, `${W}${W}${W}${w}`, `${W}${W}${w}${w}`, `.${w}${w}.`];
    const top = Math.max(...CALL);
    const ys = CALL.map((c) => Math.round((top - c) * 0.6));
    const rows = Array.from({ length: Math.max(...ys) + light.length }, () => Array(CALL.length * 5 - 1).fill('.'));
    ys.forEach((y, i) => light.forEach((row, dy) => [...row].forEach((ch, dx) => { if (ch !== '.') rows[y + dy][i * 5 + dx] = ch; })));
    return rows.map((r) => r.join(''));
}

/** El dibujo de una llamada, contestada o por contestar. */
export function callLightsEl(found, className) {
    const node = el('span', className);
    node.setAttribute('aria-hidden', 'true');
    return paintArt(node, artImage(`call:${found}`, lightsRows(found)));
}

export function callsHint(got) {
    if (got === 0) return 'En cada era hay alguien que llama con cuatro luces. ¿Le contestas?';
    if (got < ERAS.length) return `Cuatro golpes seguidos a ritmo, y te oyen. ${ERAS.length - got === 1 ? 'Queda una era.' : `Quedan ${ERAS.length - got} eras.`}`;
    return 'Es la misma llamada en todas partes. Alguien tuvo que ser el primero.';
}

/**
 * @param {{ has: (id: string) => boolean }} finds
 * @returns {{ node: HTMLElement, refresh: () => void, stop: () => void }}
 */
export function createCallStrip(finds) {
    const node = el('section', 'daino-field daino-calls');
    /** Lo que falta por sonar. */
    let timers = [];
    let slots = [];

    function stop() {
        for (const id of timers) clearTimeout(id);
        timers = [];
        for (const s of slots) s.classList.remove('is-sounding');
    }

    function play(found) {
        stop();
        unlockAudio();
        const audio = getAudioEngine();
        const later = (s, fn) => timers.push(setTimeout(fn, s * 1000));
        ERAS.forEach((era, i) => {
            later(i * PHRASE_S, () => slots.forEach((s, k) => s.classList.toggle('is-sounding', k === i)));
            if (!found[i]) return;
            CALL.forEach((_, k) => later(i * PHRASE_S + k * NOTE_S + 0.06, () => audio.sound('call', { freq: callNote(k, ROOT[era.id]), far: 0.2, holdS: k === CALL.length - 1 ? 0.8 : 0.5 })));
        });
        later(ERAS.length * PHRASE_S, stop);
    }

    function refresh() {
        stop();
        const found = ERAS.map((e) => finds.has(callFind(e.id)));
        const got = found.filter(Boolean).length;
        const row = el('div', 'daino-calls__row');
        row.setAttribute('role', 'img');
        row.setAttribute('aria-label', `Llamadas contestadas: ${got} de ${ERAS.length}`);
        slots = ERAS.map((era, i) => {
            const slot = el('div', 'daino-calls__slot');
            slot.dataset.found = String(found[i]);
            slot.append(callLightsEl(found[i], 'daino-calls__lights'), pxWords(era.label, 'daino-calls__era'));
            row.appendChild(slot);
            return slot;
        });
        const head = el('div', 'daino-calls__head');
        head.appendChild(pixelText('La llamada', { className: 'daino-field__label' }));
        if (got > 0) {
            const listen = button('Escuchar', 'daino-btn daino-btn--sm');
            listen.addEventListener('click', () => play(found));
            head.appendChild(listen);
        }
        node.replaceChildren(head, row, el('p', 'daino-field__hint', callsHint(got)));
    }

    refresh();
    return { node, refresh, stop };
}
