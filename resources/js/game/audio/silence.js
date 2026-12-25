// Una canción en silencio (T18): reconocerla, y lo que pasa al correrla. Puro.
//
// Sus voces son las del principio (game/Opening.js) y solo suenan aquí: con una canción que
// suene, la partida no pone ni una nota.

import { answerChord, callNote } from './motif.js';

export const SILENT_SONG = Object.freeze({
    /** Por debajo de esto no se oye nada. */
    peak: 0.002,
    /** Una muestra de cada tantas: para saber si hay algo, sobra. */
    every: 37,
    /** Hasta dónde llega el color de cada nota, en anchos de pantalla, y lo que dura. */
    reach: Object.freeze([0.16, 0.22, 0.28, 0.4]),
    pulseS: 1.5,
    /** Lo que tarda en contestar quien contesta. */
    farS: 1,
});

/**
 * Lee a trozos y no con `getChannelData`, que deja la canción entera en la cuenta de memoria
 * de JavaScript (30 MB más mientras dura la partida). Una que suena se sabe en el primero.
 *
 * @param {{ numberOfChannels: number, length: number, copyFromChannel: (to: Float32Array, c: number, from: number) => void }} buffer
 */
export function isSilent(buffer, S = SILENT_SONG) {
    const some = new Float32Array(Math.min(4096, buffer.length));
    for (let c = 0; c < buffer.numberOfChannels; c++) {
        for (let from = 0; from < buffer.length; from += some.length) {
            buffer.copyFromChannel(some, c, from);
            for (let i = 0; i < some.length; i += S.every) if (Math.abs(some[i]) > S.peak) return false;
        }
    }
    return true;
}

/**
 * No hay nada que esquivar: cada salto pone una nota y un poco de color, y con la llamada
 * entera alguien contesta de lejos.
 *
 * @param {{ sound: (name: string, opts: object) => void, pulse: (reach: number, lengthS: number) => void }} world
 */
export function createSilentRun({ sound, pulse }, S = SILENT_SONG) {
    let jumps = 0;
    let farIn = Infinity;
    return {
        jump() {
            const k = jumps++ % S.reach.length;
            sound('call', { freq: callNote(k), holdS: 0.55 });
            pulse(S.reach[k], S.pulseS);
            if (k === S.reach.length - 1) farIn = S.farS;
        },
        tick(dt) {
            farIn -= dt;
            if (farIn > 0) return;
            farIn = Infinity;
            sound('call', { freq: callNote(S.reach.length - 1), far: 0.8, holdS: 0.9 });
        },
        end: () => sound('bloom', { notes: answerChord() }),
    };
}
