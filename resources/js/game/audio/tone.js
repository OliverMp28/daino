// La tonalidad de una canción, para que lo que suena al jugar no desafine con ella
// (T15.2, doc 14).
//
// Un golpe clavado suena, y suena DENTRO de la canción: con una nota de su escala
// pentatónica. Por qué la pentatónica y no el acorde de cada momento:
//   - ninguna de sus cinco notas choca con los acordes habituales de la tonalidad;
//   - una tonalidad y su relativa (el error más corriente al detectarla: Do mayor por
//     La menor) comparten las cinco notas, así que equivocarse ahí no se oye;
//   - una tonalidad ocupa unas letras; la lista de acordes de una canción, kilobytes.
//
// Sale del análisis del servidor (`tonal`: tonalidad, afinación y modulaciones), que la
// base de datos resume en `levels.tone`. Una canción sin ese análisis no tiene tono: su
// golpe suena sin altura, como una caja china, y tampoco desafina.
//
// Puro: sin Web Audio.

/** Do4 en MIDI. Las notas empiezan una octava por encima: brillan sin tapar una voz. */
const BASE_MIDI = 72;

/** Por debajo de esta confianza en la tonalidad, mejor sin altura que desafinando. */
export const TONE_MIN_CONFIDENCE = 0.45;

const PITCH = Object.freeze({ C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 });

/** Semitonos sobre la tónica de cada pentatónica. */
const SCALE = Object.freeze({ major: Object.freeze([0, 2, 4, 7, 9]), minor: Object.freeze([0, 3, 5, 7, 10]) });

/** 'D minor' → `{ root: 2, scale: [...] }`, o null si no se entiende. */
export function parseKey(key) {
    if (typeof key !== 'string') return null;
    const [note, mode] = key.split(' ');
    if (!Object.hasOwn(PITCH, note) || !Object.hasOwn(SCALE, mode)) return null;
    return { root: PITCH[note], scale: SCALE[mode] };
}

export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * @typedef {Object} SongTone
 * @property {(t: number, step: number) => number} noteAt  Frecuencia del escalón `step` de la
 *   escala que rige en `t`. El escalón puede ser negativo o pasar de una octava.
 */

/**
 * @param {{ key?: string, from?: string, confidence?: number, cents?: number, mods?: Array<{ t: number, key: string }> } | null | undefined} tone
 *        Lo que da el servidor (`level.tone`). `key` es la que más dura; `from`, la del
 *        principio, que solo es otra si la canción modula.
 * @returns {SongTone | null}  null: sin tonalidad fiable.
 */
export function createSongTone(tone) {
    const home = parseKey(tone?.key);
    if (home === null || (Number.isFinite(tone.confidence) && tone.confidence < TONE_MIN_CONFIDENCE)) return null;
    const tuning = Number.isFinite(tone.cents) ? 2 ** (tone.cents / 1200) : 1;
    const mods = Array.isArray(tone.mods) ? tone.mods : [];
    const spans = [{ t: -Infinity, key: mods.length > 0 ? parseKey(tone.from) ?? home : home }];
    for (const m of mods) {
        const key = parseKey(m?.key);
        if (key !== null && Number.isFinite(m.t)) spans.push({ t: m.t, key });
    }
    spans.sort((a, b) => a.t - b.t);

    return {
        noteAt(t, step) {
            let { key } = spans[0];
            for (const s of spans) if (s.t <= t) key = s.key;
            const n = key.scale.length;
            const octave = Math.floor(step / n);
            // La tónica, en la octava que la deje más cerca de Do5: todas las canciones
            // suenan en la misma zona, estén en la tonalidad que estén.
            const root = BASE_MIDI + (key.root > 6 ? key.root - 12 : key.root);
            return midiToHz(root + 12 * octave + key.scale[step - octave * n]) * tuning;
        },
    };
}

/**
 * Qué escalón de la escala toca el golpe número `n` de una racha: sube, llega arriba y
 * vuelve, como quien improvisa. Nunca dos iguales seguidos, y acaba en la tónica cada ocho.
 */
const MELODY = Object.freeze([0, 2, 1, 3, 2, 4, 3, 5]);
export function streakStep(n, level) {
    const i = Math.max(0, n - 1);
    return MELODY[i % MELODY.length] + Math.min(level, 3);
}

/** Qué escalón toca cada golpe de un duelo de ecos (T16): una melodía por frase, y cada ronda más arriba. */
export const duelStep = ({ nth, round }) => streakStep(nth + 1, Math.min(3, round));
