// Repite la carrera de otra persona (T20): su cinta (tape.js) sobre el mismo nivel, con la
// misma física que se jugó.
//
// Va por su reloj: `advance(t)` la lleva hasta el instante de canción `t`, que puede ir por
// detrás del de quien juega (el fantasma se dibuja un poco atrás: entities/Ghost.js). No
// choca nunca por su cuenta: cae donde cayó, en su último paso. Si en ese navegador la
// física diera una milésima distinta, se vería un salto raro, no otro final.
//
// Puro: sin Pixi. El cuerpo se lo dan: uno sin dibujo en los tests, un Dino en la partida.

import { PHYSICS_STEP_S } from '../config.js';
import { createRunStep } from './runStep.js';
import { createSpawner } from './spawner.js';
import { SCORE_RULES } from './scoring.js';

/** Cada cuántos pasos se mira qué obstáculos quedan cerca, y hasta dónde: más de un segundo por delante. */
const LOOK_EVERY = 30;
const LOOK_WIDTH = 1700;

const NO_LAYER = Object.freeze({ addChild() {}, removeChild() {} });
const UNSEEN = Object.freeze({ activate() {}, deactivate() {}, placeAt() {}, animate() {} });

/**
 * @param {object} cfg
 * @param {{ events: object[] }} cfg.chart
 * @param {import('./speedProfile.js').SpeedProfile} cfg.speed
 * @param {Array<{ t: number, mode: string }>} cfg.changes  Los portales del nivel.
 * @param {import('./tape.js').Tape} cfg.tape
 * @param {object} cfg.body
 * @param {{ gesture?: (name: string) => void, land?: () => void }} [cfg.on]
 */
export function createGhostRun({ chart, speed, changes, tape, body, on = {} }) {
    const world = createSpawner({ events: chart.events, speed, layer: NO_LAYER, createObstacle: () => ({ ...UNSEEN }) });
    const { events, steps } = tape;
    let cursor = 0;
    let step = 0;
    /** Instante del siguiente paso. */
    let nextT = timeOf(0, NaN);

    /** El instante de un paso: el anterior más uno, salvo donde el reloj saltó. */
    function timeOf(index, prev) {
        if (index === 0) return tape.t0;
        for (let i = cursor; i < events.length && events[i].step <= index; i++) {
            if (events[i].step === index && events[i].jumpTo !== undefined) return events[i].jumpTo;
        }
        return prev + PHYSICS_STEP_S;
    }

    const run = createRunStep({
        body,
        world,
        changes,
        on,
        drain(_t, press) {
            for (; cursor < events.length && events[cursor].step <= step; cursor++) {
                if (events[cursor].input !== undefined) press(events[cursor].input);
            }
        },
    });

    return {
        /**
         * La lleva hasta `t`.
         * @returns {boolean} true si con esto ha llegado a su final.
         */
        advance(t, groundY) {
            // El mismo margen que el reloj de la física (fixedStep.js).
            while (step < steps && nextT <= t + 1e-9) {
                if (step % LOOK_EVERY === 0) world.tick(nextT, 0, { width: LOOK_WIDTH, groundY });
                run.step(nextT, groundY);
                step++;
                nextT = timeOf(step, nextT);
                if (step === steps) return true;
            }
            return false;
        },

        /** Ya ha llegado al final del nivel: sigue corriendo, sin pulsar nada. */
        coast(t, groundY) {
            for (; nextT <= t + 1e-9; nextT += PHYSICS_STEP_S) run.step(nextT, groundY);
        },

        /** ¿Ha llegado a su final? */
        get done() {
            return step >= steps;
        },

        get step() {
            return step;
        },

        dispose() {
            world.dispose();
        },
    };
}

/** El instante de canción en el que acaba una cinta. */
export function tapeEndS(tape) {
    let t = tape.t0;
    let from = 0;
    for (const e of tape.events) {
        if (e.jumpTo === undefined) continue;
        t = e.jumpTo;
        from = e.step;
    }
    return t + (tape.steps - 1 - from) * PHYSICS_STEP_S;
}

/**
 * Los puntos que llevaba esa carrera en cada instante: cada acción se cobra cuando ya ha
 * pasado (scoring.js). Se le pregunta en orden, como avanza la canción.
 *
 * @param {import('./scoring.js').ScoreTarget[]} targets
 * @param {Uint8Array} ledger
 */
export function createGhostScore(targets, ledger) {
    const fits = targets.length === ledger.length;
    let cursor = 0;
    let points = 0;
    return {
        /** false: el nivel no es el mismo; no hay cuenta que enseñar. */
        fits,
        at(t) {
            while (fits && cursor < targets.length && targets[cursor].doneAt <= t) {
                const paid = ledger[cursor++];
                if (paid > 0) points += SCORE_RULES.action + paid - 1;
            }
            return points;
        },
    };
}
