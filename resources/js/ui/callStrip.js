// Los que llaman, en «Tu Dino» (T18): cuatro huecos, en el orden del viaje. A quien ya se le ha
// contestado se le ve, con su nombre y lo que se sabe de él, y se le puede oír: aquí no hay
// canción sonando. Cada uno tiene su frase, y juntas encajan (kinVoices.js). De los demás solo se ve la silueta, y en qué era buscarlos.

import { ALL_KIN_LINE, KIN, kinRows } from '../game/assets/kin.js';
import { CALL, callNote } from '../game/audio/motif.js';
import { getAudioEngine, loadMusic, unlockAudio } from '../game/audio/sharedEngine.js';
import { callFind } from '../game/finds.js';
import { ERAS } from '../game/scenes/eras.js';
import { createKinVoices } from './kinVoices.js';
import { goToSecret } from './secret.js';
import { button, el, pxWords, setLabel } from './kit.js';
import { artImage, paintArt } from './pixel/sprite.js';
import { pixelText } from './pixel/text.js';

/** Sin red no hay frases: suena la llamada sola. Do, en la octava de quien la hace. */
const ROOT = Object.freeze({ ice: 72, pirate: 60, city: 84, prehistory: 72 });
/** De una nota a otra, y de una era a la siguiente (s). Un hueco dura lo mismo que una llamada: es un silencio. */
const NOTE_S = 0.32;
const PHRASE_S = 1.75;

/** Uno de los cuatro: como es, o solo su silueta si aún no se le ha encontrado. */
export function kinEl(id, found, className) {
    const node = el('span', className);
    node.setAttribute('aria-hidden', 'true');
    const rows = kinRows(id, 'dinoRunA');
    return paintArt(node, artImage(`kin:${id}:${found}`, found ? rows : rows.map((r) => r.replace(/[^.]/g, 's'))));
}

/** Sus cuatro luces, cada una a la altura de su nota: doradas si ya se le ha contestado. */
export function callLightsEl(found, className) {
    const node = el('span', className);
    node.setAttribute('aria-hidden', 'true');
    const [W, w] = found ? ['$', '+'] : ['s', 's'];
    const light = [`.${W}${W}.`, `${W}${W}${W}${w}`, `${W}${W}${w}${w}`, `.${w}${w}.`];
    const top = Math.max(...CALL);
    const ys = CALL.map((c) => Math.round((top - c) * 0.6));
    const rows = Array.from({ length: Math.max(...ys) + light.length }, () => Array(CALL.length * 5 - 1).fill('.'));
    ys.forEach((y, i) => light.forEach((row, dy) => [...row].forEach((ch, dx) => { if (ch !== '.') rows[y + dy][i * 5 + dx] = ch; })));
    return paintArt(node, artImage(`call:${found}`, rows.map((r) => r.join(''))));
}

/** Lo que se lee debajo mientras no se pregunta por nadie. @param {number} got  Cuántos van. */
export function callsHint(got) {
    if (got === 0) return 'En cada era hay alguien que llama con cuatro luces. Contéstale con cuatro golpes seguidos a ritmo.';
    if (got < ERAS.length) return `${ERAS.length - got === 1 ? 'Queda una era' : `Quedan ${ERAS.length - got} eras`} con alguien que llama. Toca a quien ya has encontrado para saber más.`;
    return ALL_KIN_LINE;
}

/**
 * @param {{ has: (id: string) => boolean }} finds
 * @returns {{ node: HTMLElement, refresh: () => void, stop: () => void }}
 */
export function createCallStrip(finds) {
    const node = el('section', 'daino-field daino-calls');
    const voices = createKinVoices({ audio: getAudioEngine(), load: loadMusic });
    /** Lo que falta por sonar, sin red. */
    let timers = [];
    let slots = [];
    /** El botón de oírlos a todos, que también los calla. */
    let listen = null;
    /** Quién suena: 'all', el lugar de uno, o null. */
    let sounding = null;
    const hint = el('p', 'daino-field__hint');

    function stop() {
        voices.stop();
        for (const id of timers) clearTimeout(id);
        timers = [];
        sounding = null;
        for (const s of slots) s.classList.remove('is-sounding');
        if (listen !== null) setLabel(listen, 'Escuchar');
    }

    /** Suenan todos los encontrados a la vez, o solo uno. Pedir lo que ya suena lo calla. */
    async function play(found, who) {
        const again = sounding === who;
        stop();
        if (again) return;
        unlockAudio();
        sounding = who;
        if (who === 'all') setLabel(listen, 'Parar');
        slots.forEach((s, i) => s.classList.toggle('is-sounding', found[i]));
        const ok = await voices.play(ERAS.filter((_, i) => found[i]).map((e) => e.id), stop);
        if (!ok && sounding === who) playCalls(found);
    }

    /** Sin red: la llamada de cada uno, una detrás de otra. */
    function playCalls(found) {
        const audio = getAudioEngine();
        const only = found.filter(Boolean).length === 1 ? found.indexOf(true) : -1;
        const later = (s, fn) => timers.push(setTimeout(fn, s * 1000));
        ERAS.forEach((era, i) => {
            const at = only >= 0 ? 0 : i * PHRASE_S;
            if (only >= 0 && i !== only) return;
            later(at, () => slots.forEach((s, k) => s.classList.toggle('is-sounding', k === i)));
            if (!found[i]) return;
            CALL.forEach((_, k) => later(at + k * NOTE_S + 0.06, () => audio.sound('call', { freq: callNote(k, ROOT[era.id]), far: 0.2, holdS: k === CALL.length - 1 ? 0.8 : 0.5 })));
        });
        later((only >= 0 ? 1 : ERAS.length) * PHRASE_S, stop);
    }

    /** Uno solo, con lo que se sabe de él. */
    function meet(i, found) {
        void play(found.map((_, k) => k === i), i);
        slots.forEach((s, k) => s.setAttribute('aria-pressed', String(k === i)));
        hint.textContent = KIN[ERAS[i].id].line;
    }

    function refresh() {
        stop();
        listen = null;
        const found = ERAS.map((e) => finds.has(callFind(e.id)));
        const got = found.filter(Boolean).length;
        const row = el('div', 'daino-calls__row');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', `Encontrados: ${got} de ${ERAS.length}`);
        slots = ERAS.map((era, i) => {
            const { name } = KIN[era.id];
            const slot = el(found[i] ? 'button' : 'div', 'daino-calls__slot');
            slot.dataset.found = String(found[i]);
            if (found[i]) {
                slot.type = 'button';
                slot.setAttribute('aria-label', `${name}, ${era.label}`);
                slot.addEventListener('click', () => meet(i, found));
            }
            slot.append(callLightsEl(found[i], 'daino-calls__lights'), kinEl(era.id, found[i], 'daino-calls__kin'), pxWords(found[i] ? name : era.label, 'daino-calls__era'));
            row.appendChild(slot);
            return slot;
        });
        const head = el('div', 'daino-calls__head');
        head.appendChild(pixelText('Quién llama', { className: 'daino-field__label' }));
        if (got > 0) {
            listen = button('Escuchar', 'daino-btn daino-btn--sm');
            listen.addEventListener('click', () => {
                for (const s of slots) s.removeAttribute('aria-pressed');
                hint.textContent = callsHint(got);
                void play(found, 'all');
            });
            head.appendChild(listen);
        }
        hint.textContent = callsHint(got);
        node.replaceChildren(head, row, hint);
        if (got === ERAS.length) {
            const go = button('Ir con ellos', 'daino-btn daino-btn--primary');
            go.addEventListener('click', goToSecret);
            node.appendChild(go);
        }
    }

    refresh();
    return { node, refresh, stop };
}
