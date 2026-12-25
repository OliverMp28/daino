// Quienes cuentan una historia del fondo (T12.9): su reparto, sus momentos y dónde está cada
// uno ahora. Puro y sin Pixi: la capa (Wanderers.js) lo dibuja y los tests lo recorren con
// canciones de verdad.
//
// Un reparto con historia lleva `beats` (storyBeats.js) y `strides` (walker.js), y cada
// personaje, `act(stage, want, self)`: qué quiere hacer en este momento. Puede mirar a los
// demás (`stage.people`): la madre va adonde está la cría, no a un punto escrito.

import { createBeats } from './storyBeats.js';
import { createWalker, walk } from './walker.js';
import { FAR_CALL, VOICE } from './voice.js';

/** Lo que dura una respuesta a la racha, lo que tarda el último en contestar (cada uno a su fase) y su brinco. */
export const GREET = Object.freeze({ lengthS: 0.9, lateS: 0.35, hopS: 0.42 });

/**
 * @param {import('./Wanderers.js').Cast} cast
 * @param {(who: string) => number} widthOf  El ancho de cada uno, en unidades.
 */
export function createTroupe(cast, widthOf) {
    const beats = createBeats(cast.beats);
    const people = cast.actors.map((actor) => ({
        actor,
        w: widthOf(actor.who),
        ...createWalker(),
        /** Cuánto se levanta de donde pisa, y su altura si vuela. */
        hop: 0,
        up: null,
        /** Segundos desde que empezó su última llamada. */
        voiceT: Infinity,
        /** Que ahora mismo no se le ve: fuera de la pantalla, o detrás de la nevada. */
        hidden: true,
        /** Lo que tiene a medias ('' si nada) y desde cuándo: lo apunta su `act`, y al colocarlo de golpe se olvida. */
        task: '',
        since: 0,
        /** Si está en mitad de su historia. */
        busy: false,
    }));
    const stage = { beat: beats.id, s: 0, W: 0, ground: 0, clock: 0, people, until: null };
    const want = { x: 0, pose: 'stand', gait: 'walk', face: 0, firm: false, place: false, sight: 1, air: false, up: null, hop: 0, voice: false, busy: false };
    let askedAt = -Infinity;
    /** Quien hace la llamada de lejos, y desde cuándo. */
    let caller = null;
    let calledAt = -Infinity;

    /** Levanta la cabeza y llama, si no está en mitad de algo. */
    function callFar(p) {
        const t = stage.clock - calledAt;
        if (p !== caller || want.busy || t < FAR_CALL.aheadS - FAR_CALL.poseS || t > FAR_CALL.aheadS + FAR_CALL.holdS) return;
        want.pose = cast.caller.pose;
        want.firm = true;
        want.voice = t >= FAR_CALL.aheadS && cast.voice?.[p.actor.who] !== undefined;
    }

    /** Contesta a la racha: su postura o su brinco, si no está en mitad de algo. */
    function greetBack(p) {
        const g = cast.greet?.[p.actor.who];
        const t = stage.clock - askedAt - p.actor.phase * GREET.lateS;
        if (g === undefined || want.busy || p.hidden || t < 0 || t > GREET.lengthS) return;
        if (g.pose !== undefined) {
            want.pose = g.pose;
            want.firm = true;
        }
        // La voz, solo la del primero: con una racha larga serían arcos por todas partes.
        if (g.voice === true && p.actor.phase === 0) want.voice = true;
        if (g.hop !== undefined && t < GREET.hopS) want.hop += g.hop * Math.sin((t / GREET.hopS) * Math.PI);
    }

    function pass(dt, settle) {
        for (const p of people) {
            if (settle) p.task = '';
            want.x = p.x ?? 0;
            want.pose = 'stand';
            want.gait = 'walk';
            want.face = 0;
            want.firm = want.place = want.air = want.voice = want.busy = false;
            want.sight = 1;
            want.up = null;
            want.hop = 0;
            p.actor.act(stage, want, p);
            greetBack(p);
            callFar(p);
            p.busy = want.busy;
            walk(p, want, { dt, ground: stage.ground, strides: cast.strides[p.actor.who], slack: cast.slack * stage.W, settle, hidden: p.hidden });
            p.hop = want.hop;
            p.up = want.up;
            p.hidden = p.sight < 0.02 || p.x <= -p.w || p.x >= stage.W;
            p.voiceT = settle ? Infinity : want.voice && p.voiceT >= VOICE.lengthS ? 0 : p.voiceT + dt;
        }
    }

    return {
        people,
        stage,
        /**
         * @param {number} hour
         * @param {number} dt
         * @param {{ W: number, ground: number, still?: boolean, until?: ((hour: number) => number) | null }} view
         *   `ground`: a qué velocidad se va el suelo; `still`: movimiento reducido, estampas quietas;
         *   `until`: cuántos segundos faltan para una hora, si se sabe.
         */
        advance(hour, dt, { W, ground, still = false, until = null }) {
            let settle = W !== stage.W;
            if (still) {
                beats.settle(hour);
                settle = true;
            } else if (beats.advance(hour, dt, until)) settle = true;
            stage.beat = beats.id;
            stage.s = beats.s;
            stage.W = W;
            stage.ground = ground;
            stage.until = until;
            stage.clock += dt;
            // De golpe, dos vueltas: el sitio de uno puede salir del de otro que va detrás en la lista.
            if (settle) pass(0, true);
            pass(settle ? 0 : dt, settle);
        },
        answer() {
            askedAt = stage.clock;
        },
        /**
         * Va a haber una llamada: la hace el primero del reparto que esté a la vista y libre.
         * @returns {object | null}  Quién, o null si no hay nadie.
         */
        call() {
            const free = (p) => !p.hidden && !p.busy && p.x + p.w / 2 > stage.W * 0.08 && p.x + p.w / 2 < stage.W * 0.94;
            caller = null;
            for (const who of cast.caller?.who ?? []) caller ??= people.find((p) => p.actor.who === who && free(p)) ?? null;
            calledAt = stage.clock;
            return caller;
        },
    };
}
