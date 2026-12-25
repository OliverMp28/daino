// Modo DUELO DE ECOS — un gigante toca un ritmo de la canción y hay que devolvérselo (T16).
//
// Los otros modos se juegan mirando lo que viene. Este se juega ESCUCHANDO: en un compás el
// gigante golpea y cada golpe deja una roca en el aire; en el siguiente las rocas
// salen hacia el Dino en ese mismo ritmo, y cada pulsación, en su golpe, es un rugido que
// la devuelve. Qué ritmo es, lo decide la canción (levels/echoCharter.js).
//
// Reglas:
//   - Cualquier pulsación (saltar o agacharse) ruge. El rugido es un instante: devuelve la
//     roca que esté a su alcance (`smash.windowS`) o no devuelve nada.
//   - Rugir al aire cansa (`restS`); devolver, no. En el compás de llamada no viene
//     ninguna: ahí se puede ensayar.
//   - Quien ruge al aire una y otra vez se queda ronco (`hoarseAt`, `hoarseS`): ni mantener ni
//     aporrear sirve. Cada roca devuelta quita uno de esos fallos.
//   - Lo que se pulsa cansado sale en cuanto descansa, si no ha pasado mucho (jump buffer).
//   - Una roca que llega al Dino es chocar (menos las de la primera ronda, que son de
//     ensayo: `harmless`).
//   - Cuándo, se ve: cada roca está en el centro del aro justo en su golpe (duelPath.js).
//
// La roca va por TIEMPO y no por el suelo (`timed` en su kind): tarda lo mismo a
// cualquier velocidad del mundo, y su margen también. Quien la dibuja, entities/Duel.js.

import { DINO_SIZE, ECHO_MODE, GRAVITY, JUMP_BUFFER_S, MODE_COLORS, PHYSICS_STEP_S } from '../../config.js';
import { DINO_CENTER_X, FIGURE } from '../geometry.js';
import { BODY_EVENT, dismount } from './body.js';

/** `chargeT` de quien acaba de rugir al aire (−1: descansado, o lo último que hizo fue devolver). */
const MISSED = -2;

/** Un rugido al aire hace menos de esto explica que la roca no se devolviera. */
const TOO_SOON_S = 0.6;

/** Ancho del plano con el que choca: de arriba abajo, delante del morro. */
const FRONT_W = 10;

/** @type {import('./index.js').MovementMode} */
export const ECHO_MODE_DEF = Object.freeze({
    id: 'echo',
    label: 'Duelo de ecos',
    color: MODE_COLORS.echo,
    hint: Object.freeze({
        keys: 'No las esquives: pulsa Espacio cuando cada roca entre en el aro y se la devuelves',
        touch: 'No las esquives: toca cuando cada roca entre en el aro y se la devuelves',
        early: 'Demasiado pronto: rugir al aire cansa. Pulsa cuando la roca entre en el aro.',
    }),
    actions: Object.freeze(['echo']),
    /** Tras el portal solo hay que caer al suelo: el primer compás es suyo. */
    settleS: 0.3,
    frontPx: ECHO_MODE.frontPx,

    enter(body) {
        dismount(body);
        body.flyHeld = 0;
        body.gravityDir = 1;
        body.ducking = false;
        body.duckHeld = false;
        body.duckT = 0;
        body.jumpKey = false;
        body.jumpHeld = false;
        body.jumpT = -1;
        body.fastFall = false;
        body.jumpBufferT = 0;
        body.coyoteT = 0;
        body.grounded = false;
        body.missed = 0;
    },

    integrate(body, dt, groundY) {
        const floor = groundY - DINO_SIZE.h;
        let events = BODY_EVENT.NONE;
        if (!body.grounded) {
            body.vy += GRAVITY * dt;
            body.y += body.vy * dt;
        }
        if (body.grounded || body.y >= floor) {
            if (!body.grounded) events |= BODY_EVENT.LANDED;
            body.y = floor;
            body.vy = 0;
            body.grounded = true;
        }
        body.pressT += dt;
        if (body.chargeT > 0) {
            // El rugido del paso anterior no devolvió nada (`strike` lo habría apagado).
            body.chargeT = MISSED;
            body.missed = Math.min(ECHO_MODE.hoarseAt, body.missed + 1);
            body.restT = body.missed < ECHO_MODE.hoarseAt ? ECHO_MODE.restS : ECHO_MODE.hoarseS;
        } else if (body.chargeT === 0) {
            body.chargeT = dt;
        } else if (body.restT > 0) {
            body.restT = Math.max(0, body.restT - dt);
            if (body.restT === 0 && body.jumpBufferT > 0) {
                body.jumpBufferT = 0;
                body.chargeT = dt;
                events |= BODY_EVENT.BUFFERED;
            }
        }
        if (body.jumpBufferT > 0) body.jumpBufferT = Math.max(0, body.jumpBufferT - dt);
        return events;
    },

    input(body, input) {
        if (input !== 'jump' && input !== 'duckStart') return null;
        if (body.dead || body.pressT < ECHO_MODE.doubleTapS) return null;
        body.pressT = 0;
        if (body.restT > 0) {
            body.jumpBufferT = JUMP_BUFFER_S;
            return null;
        }
        body.chargeT = 0;
        return 'roar';
    },

    /** Descansa más tarde de lo que se guarda una pulsación, o con la roca ya encima. */
    spent(body, def, toCrossS) {
        return body.restT > JUMP_BUFFER_S || (body.restT > 0 && body.restT >= toCrossS);
    },

    /** ¿Ha chocado por rugir antes de tiempo? Lo cuenta el panel. */
    tooSoon(body) {
        return body.restT > 0 || (body.chargeT === MISSED && body.pressT < TOO_SOON_S);
    },

    /**
     * Una roca a `gapPx` del Dino, con el mundo a `speedPxS`: ¿la devuelve el rugido?
     * @returns {'smash' | null}
     */
    strike(body, def, gapPx, speedPxS) {
        if (def.smash?.windowS === undefined || body.dead || body.chargeT < 0) return null;
        if (gapPx > def.smash.windowS * speedPxS) return null;
        body.chargeT = -1;
        body.restT = 0;
        body.missed = Math.max(0, body.missed - 1);
        return 'smash';
    },

    hitbox(body, out) {
        out.x = DINO_CENTER_X + ECHO_MODE.frontPx - FRONT_W;
        out.y = body.y - 400;
        out.w = FRONT_W;
        out.h = 1000;
        return out;
    },

    figure() {
        return FIGURE.BOX;
    },

    leadS(def) {
        return def.actionLeadS ?? ECHO_MODE.leadS;
    },

    /** Los márgenes de una roca no dependen de la velocidad: pronto, su ventana; tarde, hasta que llega. */
    marginsS(def) {
        if (def.smash?.windowS === undefined) return null;
        const lead = this.leadS(def);
        return { early: Math.max(0, def.smash.windowS - lead - PHYSICS_STEP_S), late: lead - PHYSICS_STEP_S };
    },
});
