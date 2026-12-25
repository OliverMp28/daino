// Un paso de la partida (T20): lo que le pasa al cuerpo del Dino en 1/120 s, en su orden.
//
// El portal que toque, las pulsaciones fechadas hasta aquí, la integración con las reglas
// del modo, la postura, el aterrizaje, el activador que se atraviesa y lo que se rompe.
// Los choques no: los mira quien llama, porque no todos hacen lo mismo con ellos (la
// partida termina, practicando se cuentan, y el fantasma de otra persona no choca).
//
// Lo usan la partida (GameSession), el fantasma que repite la carrera de alguien
// (ghostRun.js) y sus tests: no hay otra copia del orden que se pueda desincronizar. El
// simulador del charter (playability.simulateRun) lleva la suya, sin objetos por medio,
// porque juega cada nivel miles de veces; un paso nuevo va en los dos.
//
// Lo que se ve y se oye de cada cosa se recibe en `on`: aquí no se dibuja nada.

import { PHYSICS_STEP_S } from '../config.js';
import { BODY_EVENT, applyInput, applyTrigger, bodyHitbox, enterMode, integrateBody, settlePosture } from './physics.js';
import { movementMode } from './modes/index.js';

/** El gesto de una pulsación guardada que sale sola, según el modo; en los demás, un salto. */
const BUFFERED_GESTURE = Object.freeze({ flip: 'flip', echo: 'roar' });

/**
 * @param {object} cfg
 * @param {object} cfg.body      El cuerpo (`modes/body.js`): el Dino o uno sin dibujo.
 * @param {{ collisionAt: Function, triggerAt: Function, markTriggerUsed: Function, strikeAt: Function }} cfg.world
 *        Los obstáculos del nivel (spawner.js).
 * @param {Array<{ t: number, mode: string }>} cfg.changes  Los portales, en orden.
 * @param {number} [cfg.from]    Cuántos portales se dan ya por cruzados.
 * @param {(t: number, apply: (action: string) => void) => void} cfg.drain  Las pulsaciones hasta `t`.
 * @param {{ mode?: (change: object) => void, gesture?: (name: string) => void, land?: () => void }} [cfg.on]
 */
export function createRunStep({ body, world, changes, from = 0, drain, on = {} }) {
    /** La caja del cuerpo tras el último paso. */
    const box = { x: 0, y: 0, w: 0, h: 0 };
    let next = from;
    let now = 0;
    let ground = 0;
    const wouldHit = (probe, figure) => world.collisionAt(probe, now, ground, figure) !== null;
    const press = (action) => {
        const gesture = applyInput(body, action);
        if (gesture !== null) on.gesture?.(gesture);
    };

    return {
        box,

        /**
         * @param {number} t        Instante de canción de este paso.
         * @param {number} groundY
         * @returns {{ kind: string, def: object, x: number, t: number } | null}  Lo que ha roto o devuelto.
         */
        step(t, groundY) {
            while (next < changes.length && changes[next].t <= t) {
                const change = changes[next++];
                enterMode(body, change.mode);
                on.mode?.(change);
            }
            drain(t, press);
            const events = integrateBody(body, PHYSICS_STEP_S, groundY);
            // Postura: quien soltó ↓ se levanta cuando cabe, no debajo de un ptero.
            now = t;
            ground = groundY;
            settlePosture(body, wouldHit);
            if (events & BODY_EVENT.LANDED) on.land?.();
            // La pulsación guardada ya la ha ejecutado la física: aquí solo se cuenta.
            if (events & BODY_EVENT.BUFFERED) on.gesture?.(BUFFERED_GESTURE[body.mode] ?? 'jump');

            bodyHitbox(body, box);
            // Activador atravesado (anillo): la física decide si hay pulsación que aplicar.
            const trigger = world.triggerAt(box, t, groundY);
            if (trigger !== null) {
                const gesture = applyTrigger(body, trigger.def);
                if (gesture !== null) {
                    world.markTriggerUsed(trigger);
                    bodyHitbox(body, box);
                    on.gesture?.(gesture);
                }
            }
            // Un muro o una roca: roto en este paso, ya no se choca.
            return movementMode(body.mode).strike === undefined ? null : world.strikeAt(body, t);
        },
    };
}
