// La llamada (T18, doc 14): alguien del fondo llama con cuatro luces, una por golpe, y se
// quedan un rato en el cielo. Si lo siguiente que haces son cuatro golpes seguidos a ritmo,
// le has contestado.
//
// No se explica en ningún sitio mientras se juega, no hace falta para nada y no cuesta nada
// dejarla pasar. Se VE y no se oye: con la canción sonando no suena ni una nota que no sea
// suya (T22).
//
// Aquí se decide cuándo, con lo que ya trae el chart: en una frase tranquila, corriendo, con
// quien llama a la vista (`call` de la escena) y con golpes que dar justo después.
//
// Puro: lo pinta entities/FarCall.js.

export const CALL_RULES = Object.freeze({
    notes: 4,
    /** Un golpe por luz; en una canción muy rápida, uno de cada dos: se tienen que ver llegar. */
    minStepS: 0.42,
    /** Cuánto antes de la primera se prepara quien llama: el tren entra, la trompa se levanta. */
    aheadS: 1.6,
    /** Antes se está aprendiendo a jugar; al final se está ganando. */
    firstS: 8,
    lastS: 9,
    /** Cuántas por nivel, y lo que hay entre una y otra. */
    max: 3,
    betweenS: 24,
    /** Lo que se deja libre alrededor de una grieta o de un cambio de modo. */
    clearS: 2.2,
    /** Después: cuántas acciones se tienen para acertar cuatro seguidas, y hasta cuándo. */
    chances: 9,
    waitS: 14,
    /** La primera tiene que llegar pronto: con las luces aún recién puestas. */
    soonS: 3,
});

/**
 * @typedef {object} FarCall
 * @property {ReadonlyArray<number>} notes  Cuándo se enciende cada luz.
 * @property {number} untilT                Hasta cuándo se la puede contestar.
 */

/**
 * @param {{ sections?: Array<{ t: number, level?: number }>, modes?: Array<{ t: number, mode: string }>, beats?: ReadonlyArray<number>, downbeats?: ReadonlyArray<number>, durationSec: number }} song
 * @param {{ call?: ReadonlyArray<readonly [number, number]> }} scene
 * @param {{ sky: { hourAt: (t: number) => number }, rifts?: ReadonlyArray<{ crackT: number, closeT: number }>, targets: ReadonlyArray<number> }} world
 *   `targets`: los instantes de lo que hay que hacer (scoring.js).
 * @returns {ReadonlyArray<FarCall>}  En orden.
 */
export function planCalls({ sections = [], modes = [], beats = [], downbeats = [], durationSec: D }, scene, { sky, rifts = [], targets }, R = CALL_RULES) {
    if (scene.call === undefined || beats.length < R.notes * 2) return Object.freeze([]);
    const changes = [{ t: -Infinity, mode: 'run' }, ...modes];
    const modeAt = (t) => changes.findLast((c) => c.t <= t).mode;
    const levelAt = (t) => sections.findLast((s) => s.t <= t + 0.05)?.level ?? 0;
    const there = (t) => {
        const h = sky.hourAt(t);
        return scene.call.some(([a, b]) => h >= a && h <= b);
    };

    const found = [];
    for (const bar of downbeats) {
        const i = beats.findIndex((b) => b > bar - 0.06);
        if (i < 0 || bar < R.firstS) continue;
        const step = beats[i + 1] - beats[i] < R.minStepS ? 2 : 1;
        const notes = Array.from({ length: R.notes }, (_, k) => beats[i + k * step]);
        const end = notes.at(-1);
        if (end === undefined || end > D - R.lastS) continue;
        if (modeAt(bar) !== 'run' || changes.some((c) => c.t > bar - R.clearS && c.t < end + R.clearS)) continue;
        if (rifts.some((r) => bar < r.closeT + R.clearS && end > r.crackT - R.clearS)) continue;
        if (!there(bar) || !there(end)) continue;
        // Lo que hay para contestar, corriendo o como sea, sin grietas por en medio.
        const next = targets.filter((t) => t > end + 0.1 && t < end + R.waitS).slice(0, R.chances);
        const cut = rifts.find((r) => r.crackT > end)?.crackT ?? Infinity;
        const usable = next.filter((t) => t < cut);
        if (usable.length < R.notes + 1 || usable[0] > end + R.soonS) continue;
        // Mejor en lo tranquilo y al empezar una frase.
        const fresh = sections.some((s) => Math.abs(s.t - bar) < 0.3) ? 0.6 : 0;
        found.push({ score: fresh - levelAt(bar), call: Object.freeze({ notes: Object.freeze(notes), untilT: usable.at(-1) + 0.2 }) });
    }

    const picked = [];
    for (const { call } of found.sort((a, b) => b.score - a.score || a.call.notes[0] - b.call.notes[0])) {
        if (picked.length >= R.max) break;
        if (picked.every((p) => Math.abs(p.notes[0] - call.notes[0]) >= R.betweenS)) picked.push(call);
    }
    return Object.freeze(picked.sort((a, b) => a.notes[0] - b.notes[0]));
}

/**
 * Quién llama y si se le contesta, golpe a golpe.
 *
 * @param {ReadonlyArray<FarCall>} calls
 */
export function createFarCall(calls, R = CALL_RULES) {
    let i = 0;
    /** Luces encendidas de la que está en el cielo, y las que ya has contestado. */
    let lit = 0;
    let answered = 0;
    let done = false;
    let stirred = false;

    return {
        /** @returns {{ call: FarCall, lit: number, answered: number, done: boolean } | null} */
        get now() {
            const call = calls[i];
            return call !== undefined && lit > 0 ? { call, lit, answered, done } : null;
        },
        /**
         * @param {number} t
         * @returns {'stirs' | 'starts' | 'note' | 'fades' | null}  Lo que acaba de pasar. 'stirs':
         *   alguien se prepara para llamar.
         */
        tick(t) {
            const call = calls[i];
            if (call === undefined) return null;
            if (!stirred && t >= call.notes[0] - R.aheadS) {
                stirred = true;
                return 'stirs';
            }
            if (lit < R.notes && t >= call.notes[lit]) {
                lit++;
                return lit === 1 ? 'starts' : 'note';
            }
            if (lit > 0 && t > call.untilT) {
                const had = done;
                i++;
                lit = answered = 0;
                done = stirred = false;
                return had ? null : 'fades';
            }
            return null;
        },
        /** Un golpe a ritmo, dado en `t`. @returns {boolean} true si con él queda contestada. */
        hit(t) {
            const call = calls[i];
            if (call === undefined || done || lit < R.notes || t <= call.notes.at(-1) + 0.05) return false;
            answered++;
            done = answered === R.notes;
            return done;
        },
        /** Un golpe que se ha ido: hay que volver a empezar a contestar. */
        miss() {
            if (!done) answered = 0;
        },
    };
}
