// La cinta de una partida (T20): lo que hay que guardar para repetirla exacta.
//
// No es un vídeo ni una lista de posiciones: son las pulsaciones y en qué paso de la física
// entró cada una. Con el mismo nivel, la física a paso fijo hace lo mismo otra vez, así que
// una partida de tres minutos ocupa un par de KB. Va también lo que se cobró en cada acción
// (scoring.js, `ledger`): con eso se sabe cuántos puntos llevaba en cada instante.
//
// En qué se guarda (base64url de estos bytes; el servidor lo lee igual en
// app/Services/RunTape.php):
//
//   u8      versión (TAPE_VERSION)
//   f64     instante de canción del primer paso
//   varint  cuántos pasos duró
//   varint  cuántas pulsaciones, y cada una: varint de (pasos desde la anterior × 8 + código)
//           [un salto del reloj (JUMP_CODE) lleva detrás un f64: el instante de ese paso]
//   varint  cuántas acciones tiene el nivel, y un byte por cada una: 0 sin cobrar,
//           1 + sus puntos de precisión si se cobró
//
// Cambiar la física, las entradas o el orden de `runStep.js` hace que una cinta vieja ya no
// repita lo que pasó: sube TAPE_VERSION (tests/js/friend-challenge.test.mjs avisa).
//
// Puro: sin Pixi, sin DOM.

import { PHYSICS_STEP_S } from '../config.js';
import { SCORE_RULES } from './scoring.js';

export const TAPE_VERSION = 1;

/** Las entradas de `physics.applyInput`, por su código. No se reordenan: están en cintas guardadas. */
const INPUTS = Object.freeze(['jump', 'jumpEnd', 'duckStart', 'duckEnd', 'jumpGesture', 'release']);
/** El reloj ha dado un salto (la página estuvo congelada más de lo que la física recupera). */
const JUMP_CODE = 7;

/** Lo que se admite al leer una: por encima no es una partida, es un archivo roto. */
export const TAPE_LIMITS = Object.freeze({ bytes: 24_000, steps: 120 * 60 * 15 });

/**
 * @typedef {Object} Tape
 * @property {number} t0      Instante de canción del primer paso.
 * @property {number} steps   Pasos hasta que acabó.
 * @property {Array<{ step: number, input: string } | { step: number, jumpTo: number }>} events
 * @property {Uint8Array} ledger  Lo cobrado en cada acción (scoring.js).
 */

/** Los puntos de una carrera entera: superar cada acción, y su precisión. */
export function tapePoints({ ledger }) {
    let points = 0;
    for (const v of ledger) if (v > 0) points += SCORE_RULES.action + v - 1;
    return points;
}

/** Graba una partida mientras se juega. */
export function createTapeRecorder() {
    /** @type {Tape['events']} */
    const events = [];
    let t0 = 0;
    let step = -1;
    let last = NaN;

    return {
        /** Empieza el paso del instante `t`. */
        step(t) {
            step++;
            if (step === 0) t0 = t;
            // La misma suma que hace el reloj de la física: si no da lo mismo, ha saltado.
            else if (t !== last + PHYSICS_STEP_S) events.push({ step, jumpTo: t });
            last = t;
        },

        /** Una entrada aplicada en el paso en curso. */
        input(input) {
            events.push({ step, input });
        },

        /**
         * @param {Uint8Array} ledger
         * @returns {Tape | null}  null si no hay nada que repetir, o es demasiado larga para guardarla.
         */
        finish(ledger) {
            if (step < 0 || step >= TAPE_LIMITS.steps) return null;
            return { t0, steps: step + 1, events, ledger };
        },
    };
}

/**
 * @param {Tape} tape
 * @returns {string | null}  null si no cabe (alguien aporreando toda la canción).
 */
export function encodeTape({ t0, steps, events, ledger }) {
    const out = [];
    const f64 = (v) => {
        const view = new DataView(new ArrayBuffer(8));
        view.setFloat64(0, v);
        for (let i = 0; i < 8; i++) out.push(view.getUint8(i));
    };
    const varint = (v) => {
        while (v > 127) {
            out.push((v & 127) | 128);
            v = Math.floor(v / 128);
        }
        out.push(v);
    };
    out.push(TAPE_VERSION);
    f64(t0);
    varint(steps);
    varint(events.length);
    let at = 0;
    for (const e of events) {
        const code = e.jumpTo !== undefined ? JUMP_CODE : INPUTS.indexOf(e.input);
        if (code < 0) return null;
        varint((e.step - at) * 8 + code);
        if (e.jumpTo !== undefined) f64(e.jumpTo);
        at = e.step;
    }
    varint(ledger.length);
    for (const v of ledger) out.push(v);
    if (out.length > TAPE_LIMITS.bytes) return null;
    let text = '';
    for (const b of out) text += String.fromCharCode(b);
    return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Lee una cinta. Puede venir de cualquiera: lo que no cuadra, null.
 *
 * @param {unknown} text
 * @returns {Tape | null}
 */
export function decodeTape(text) {
    if (typeof text !== 'string' || text === '' || text.length > TAPE_LIMITS.bytes * 1.4 || !/^[\w-]+$/.test(text)) return null;
    let raw;
    try {
        raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    } catch {
        return null;
    }
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    let at = 0;
    const varint = () => {
        let v = 0;
        for (let scale = 1; scale <= 2 ** 28; scale *= 128) {
            const b = view.getUint8(at++);
            v += (b & 127) * scale;
            if (b < 128) return v;
        }
        throw new RangeError('varint');
    };
    const f64 = () => {
        const v = view.getFloat64(at);
        at += 8;
        if (!Number.isFinite(v)) throw new RangeError('f64');
        return v;
    };
    try {
        if (view.getUint8(at++) !== TAPE_VERSION) return null;
        const t0 = f64();
        const steps = varint();
        const count = varint();
        if (steps < 1 || steps > TAPE_LIMITS.steps || count > bytes.length) return null;
        const events = [];
        let step = 0;
        let time = t0;
        for (let i = 0; i < count; i++) {
            const v = varint();
            const code = v % 8;
            step += Math.floor(v / 8);
            if (step >= steps) return null;
            if (code === JUMP_CODE) {
                const jumpTo = f64();
                // El reloj nunca vuelve atrás.
                if (jumpTo <= time) return null;
                time = jumpTo;
                events.push({ step, jumpTo });
            } else if (INPUTS[code] !== undefined) {
                events.push({ step, input: INPUTS[code] });
            } else {
                return null;
            }
        }
        const actions = varint();
        if (at + actions !== bytes.length) return null;
        const ledger = bytes.slice(at);
        return ledger.every((v) => v <= 101) ? { t0, steps, events, ledger } : null;
    } catch {
        // Se acaba antes de lo que dice.
        return null;
    }
}
