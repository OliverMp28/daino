// Modo EMBESTIDA — montado en un mamut, cada pulsación rompe un muro (T13).
//
// Los otros modos cambian cómo se ESQUIVA; este cambia el verbo. No hay que pasar por
// encima ni por el otro lado: se va de frente. Y por eso puede hacer lo que un salto no
// puede (la física del salto manda 0.36 s entre pulsar y pasar, y 0.7 s entre dos
// saltos): el muro revienta en el mismo golpe y los golpes seguidos caben. Es el
// tramo en el que se toca la canción tal cual.
//
// Reglas:
//   - Cualquier pulsación (saltar o agacharse) embiste. La embestida dura `activeS` y
//     rompe lo que encuentre; soltar no hace nada.
//   - Romper no cansa: en el acto se puede embestir otra vez. Una embestida en falso
//     sí (`recoverS`): ni mantener ni aporrear sirve.
//   - Lo que se pulsa con otra embestida en marcha se guarda (jump buffer); lo que se
//     pulsa cansado, hasta que descansa: una pulsación de más no condena el resto.
//   - Un muro duro solo cede a una embestida recién lanzada (`smash.freshS`).
//   - Llegar a la frente del mamut con el muro entero es chocar.
//
// El chart dice `charge`, no "mamut": qué lleva al Dino es cosa del dibujo
// (entities/Mount.js), como lo que rompe (assets/wardrobes/).

import { CHARGE_MODE, DINO_SIZE, GRAVITY, JUMP_BUFFER_S, MODE_COLORS, PHYSICS_STEP_S, WALL } from '../../config.js';
import { DINO_CENTER_X, FIGURE } from '../geometry.js';
import { BODY_EVENT } from './body.js';

/** Lo que sube de más el brinco con el que el Dino se monta. */
const HOP_PX = 24;

/** Ancho del plano con el que choca la frente del mamut. */
const FRONT_W = 10;

/** @type {import('./index.js').MovementMode} */
export const CHARGE_MODE_DEF = Object.freeze({
    id: 'charge',
    steady: true,
    label: 'Embestida',
    color: MODE_COLORS.charge,
    hint: Object.freeze({ keys: 'Pulsa Espacio en cada golpe: el mamut rompe los muros', touch: 'Toca en cada golpe: el mamut rompe los muros' }),
    actions: Object.freeze(['charge']),
    /** Tras el portal, lo que tarda en estar montado. */
    settleS: 0.45,
    frontPx: CHARGE_MODE.frontPx,

    enter(body) {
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
        body.mountT = 0;
        body.pressT = Infinity;
        body.chargeT = -1;
        body.restT = 0;
    },

    integrate(body, dt, groundY) {
        const saddleY = groundY - DINO_SIZE.h - CHARGE_MODE.saddlePx;
        let events = BODY_EVENT.NONE;
        if (body.grounded) {
            body.y = saddleY;
        } else {
            // El brinco que lo sube al lomo, desde donde esté; si viene de más alto, cae.
            if (body.mountT === 0) {
                const rise = body.y - saddleY + HOP_PX;
                body.vy = rise > 0 ? -Math.sqrt(2 * GRAVITY * rise) : 0;
            }
            body.vy += GRAVITY * dt;
            body.y += body.vy * dt;
            if (body.vy >= 0 && body.y >= saddleY) {
                body.y = saddleY;
                body.vy = 0;
                body.grounded = true;
                events |= BODY_EVENT.LANDED;
            }
        }
        body.mountT += dt;

        body.pressT += dt;
        // Lo guardado caduca, salvo que esté esperando a descansar.
        if (body.jumpBufferT > 0 && body.restT <= 0) body.jumpBufferT = Math.max(0, body.jumpBufferT - dt);
        if (body.chargeT >= 0) {
            body.chargeT += dt;
            if (body.chargeT > CHARGE_MODE.activeS) {
                body.chargeT = -1;
                body.restT = CHARGE_MODE.recoverS;
            }
        } else if (body.restT > 0) {
            body.restT = Math.max(0, body.restT - dt);
            if (body.restT === 0) again(body);
        }
        return events;
    },

    input(body, input) {
        if (input !== 'jump' && input !== 'duckStart') return null;
        if (body.dead || body.pressT < CHARGE_MODE.doubleTapS) return null;
        body.pressT = 0;
        if (body.chargeT < 0 && body.restT <= 0) {
            body.chargeT = 0;
            return 'charge';
        }
        body.jumpBufferT = JUMP_BUFFER_S;
        return null;
    },

    /**
     * Un muro a `gapPx` de la frente: ¿cede? Romperlo termina la embestida sin cansar.
     * @returns {'smash' | null}
     */
    strike(body, def, gapPx) {
        if (def.smash === undefined || body.dead || body.chargeT < 0) return null;
        if (body.chargeT > def.smash.freshS || gapPx > def.smash.reachPx) return null;
        body.chargeT = -1;
        body.restT = 0;
        again(body);
        return 'smash';
    },

    /** Lo que se ve apagarse en un muro duro (`smashReadiness`), para cualquiera. */
    spent(body, def, toCrossS, speedPxS) {
        return (body.chargeT >= 0 || body.restT > 0) && smashReadiness(def, toCrossS, speedPxS, body) === 0;
    },

    /** La frente del mamut: un plano de arriba abajo. Nada pasa por encima ni por debajo. */
    hitbox(body, out) {
        out.x = DINO_CENTER_X + CHARGE_MODE.frontPx - FRONT_W;
        out.y = body.y - 400;
        out.w = FRONT_W;
        out.h = 1000;
        return out;
    },

    figure() {
        return FIGURE.BOX;
    },

    leadS(def) {
        return def.actionLeadS ?? CHARGE_MODE.leadS;
    },

    /**
     * Márgenes de un muro aislado, sin simular. Tarde: hasta que la cara llega a la
     * frente. Pronto: lo que la embestida sigue valiendo cuando la cara entra en los
     * colmillos (a más velocidad, algo menos).
     */
    marginsS(def, speedPxS) {
        if (def.smash === undefined || !(speedPxS > 0)) return null;
        const lead = this.leadS(def);
        return {
            early: Math.max(0, Math.min(def.smash.freshS, CHARGE_MODE.activeS) - lead + def.smash.reachPx / speedPxS - PHYSICS_STEP_S),
            late: lead,
        };
    },
});

/**
 * Cuánto le falta a un muro para ceder: 0 lejos, sube a 1 en los últimos `WALL.warnS`
 * segundos y se queda en 1 mientras una embestida lanzada AHORA lo rompería. Es la misma
 * cuenta que hace `strike`: lo que se enseña es lo que pasa. Por eso, si quien va montado
 * ya ha fallado y no llega a tiempo de embestir otra vez, vuelve a 0: el muro se apaga en
 * el momento del error, y nadie se estrella contra uno que ardía.
 *
 * @param {{ smash: { freshS: number, reachPx: number } }} def
 * @param {number} toCrossS   Segundos hasta que su cara llegue a la frente del mamut.
 * @param {number} speedPxS
 * @param {{ chargeT: number, restT: number } | null} [rider]  Quien embiste, si este muro es el siguiente.
 */
export function smashReadiness(def, toCrossS, speedPxS, rider = null) {
    const reachS = def.smash.reachPx / speedPxS;
    const opensS = def.smash.freshS + reachS;
    if (rider !== null) {
        const charging = rider.chargeT >= 0;
        if (charging && rider.chargeT + Math.max(0, toCrossS - reachS) <= def.smash.freshS) return 1;
        const waitS = charging ? CHARGE_MODE.activeS - rider.chargeT + CHARGE_MODE.recoverS : rider.restT;
        if (toCrossS < waitS) return 0;
    }
    return toCrossS <= opensS ? 1 : Math.max(0, 1 - (toCrossS - opensS) / WALL.warnS);
}

/** Sale la embestida guardada, si la hay. */
function again(body) {
    if (body.jumpBufferT <= 0) return;
    body.jumpBufferT = 0;
    body.chargeT = 0;
}
