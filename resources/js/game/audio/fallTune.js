// La nota de cada choque (T21.3, doc 14): cuando la canción se apaga, una sola nota. La
// siguiente vez, la siguiente.
//
// Para que no suene rara, va en la tonalidad de la canción que se acaba de callar, en el
// punto en que se calló: la misma melodía, empiece donde empiece.
//
// Puro: sin Web Audio.

import { createSongTone, midiToHz } from './tone.js';

/** Do5: la tónica cuando no se sabe en qué tono estaba la canción. */
const HOME = 72;

/**
 * Desde que la partida se da por acabada hasta la nota (s). A la canción ya solo le queda un
 * rumor grave (menos de 250 Hz, a la cuarta parte: AudioEngine, CHOKE); esperar a que se calle
 * del todo la dejaba sin oír a quien reintenta enseguida, que es casi siempre.
 */
export const FALL_DELAY_S = 0.2;

/**
 * El tema, frase a frase, en semitonos sobre la tónica. Donde hay dos, el segundo es el de una
 * canción en menor. La última frase es igual en las dos.
 */
const PHRASES = [
    [-5, 0, 2, 7, 5, 2, 0, 2],
    [0, 5, 7, 12, [11, 10], 7, 5, 7],
    [12, [11, 10], 7, [9, 8], 7, [4, 3], 5, [4, 3], 2, 0, 2],
    [-5, 0, 2, 7, 5, 4, 2, 0],
];

/** @type {ReadonlyArray<{ steps: number | number[], ends: boolean }>} */
const TUNE = Object.freeze(PHRASES.flatMap((phrase) => phrase.map((steps, i) => Object.freeze({ steps, ends: i === phrase.length - 1 }))));

export const FALL_NOTES = TUNE.length;

/**
 * @param {number} count  Cuántas han sonado ya. Al acabar la melodía, vuelve a empezar.
 * @param {object | null | undefined} [tone]  La tonalidad de la canción (`level.tone`).
 * @param {number} [t]  Dónde se ha chocado (s de canción).
 * @returns {{ freq: number, rest: number | null }}  `rest`: donde acaba una frase, la tónica que la posa.
 */
export function fallNote(count, tone = null, t = 0) {
    // Aunque no sea segura: la tonalidad más probable acierta más que una cualquiera.
    const key = createSongTone(tone ? { ...tone, confidence: undefined } : null)?.keyAt(t) ?? { midi: HOME, minor: false, tuning: 1 };
    const { steps, ends } = TUNE[count % TUNE.length];
    const step = Array.isArray(steps) ? steps[key.minor ? 1 : 0] : steps;
    // La melodía sube una octava sobre la tónica: con la tónica alta, se baja entera.
    const root = key.midi > HOME + 3 ? key.midi - 12 : key.midi;
    const hz = (midi) => midiToHz(midi) * key.tuning;
    return { freq: hz(root + step), rest: ends ? hz(root - 12) : null };
}
