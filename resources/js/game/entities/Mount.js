// El mamut que lleva al Dino (T13). Solo lo que se ve: las reglas de la embestida son
// del modo (systems/modes/charge.js) y el camino, de systems/mountPath.js.
//
// Va detrás del Dino y delante del portal. Al embestir se adelanta con la cabeza baja
// (y el Dino con él); si embiste al aire, recula un momento: se ve que está cansado y
// que hay que esperar.
//
// Coste: un sprite con sus doce posturas en una textura (cambiar de postura no rehace la
// lista de dibujo). Solo existe en los niveles que lo tienen.

import { Container, Sprite } from 'pixi.js';
import { MOUNT, PIXEL_SCALE } from '../config.js';
import { artSheet } from '../assets/pixelart.js';
import { mountAt } from '../systems/mountPath.js';
import { mountDrawings } from './mountArt.js';

/** Rapidez (1/s) con la que se lanza, y con la que vuelve a su sitio. */
const LUNGE_RATE = Object.freeze({ out: 60, back: 11 });

/** Tras romper un muro, lo que sigue con la cabeza baja (segundos). */
const RAM_HOLD_S = 0.16;

const POSE_OF = Object.freeze({ arrive: 'run', ride: 'run', leave: 'bye' });

/**
 * @param {object} cfg
 * @param {Array<{ t0: number, t1: number }>} cfg.rides  Tramos montados del chart.
 * @param {boolean} [cfg.reducedMotion]  Sin botes ni tirones.
 */
export function createMount({ rides, reducedMotion = false }) {
    const container = new Container({ label: 'mount' });
    const sheet = artSheet('mount', mountDrawings());
    const sprite = new Sprite(sheet.run0);
    // El dibujo trae una celda de aire por cada lado, la de su contorno.
    sprite.anchor.set(0, 1);
    sprite.scale.set(PIXEL_SCALE);
    sprite.alpha = 0;
    container.addChild(sprite);

    let stride = 0;
    let lunge = 0;
    let ramT = Infinity;
    /** Lo que el Dino se mueve con él. */
    const sway = { x: 0, y: 0 };

    return {
        container,

        /** Ha roto un muro: la estocada entera, aunque la embestida ya haya terminado. */
        onSmash() {
            ramT = 0;
            if (!reducedMotion) lunge = MOUNT.lungePx;
        },

        /**
         * @param {number} songTime
         * @param {number} dt
         * @param {{ groundY: number, speed: number, body: { chargeT: number, restT: number } }} state
         * @returns {{ x: number, y: number }}  Lo que se mueve quien va montado.
         */
        tick(songTime, dt, { groundY, speed, body }) {
            const place = mountAt(rides, songTime);
            sway.x = 0;
            sway.y = 0;
            if (place === null) {
                sprite.alpha = 0;
                return sway;
            }
            const riding = place.act === 'ride';
            stride = (stride + (speed * dt) / MOUNT.stridePx) % 4;
            ramT += dt;
            const charging = riding && body.chargeT >= 0;
            const target = !riding || reducedMotion ? 0 : charging ? MOUNT.lungePx : body.restT > 0 ? -MOUNT.recoilPx : 0;
            lunge += (target - lunge) * (1 - Math.exp(-(target > lunge ? LUNGE_RATE.out : LUNGE_RATE.back) * dt));
            const bob = reducedMotion ? 0 : -MOUNT.bobPx * Math.abs(Math.sin((stride * Math.PI) / 2));

            const act = riding && (charging || ramT < RAM_HOLD_S) ? 'ram' : POSE_OF[place.act];
            sprite.texture = sheet[`${act}${Math.floor(stride)}`];
            sprite.alpha = 1;
            sprite.position.set(place.x + lunge - PIXEL_SCALE, groundY + bob + PIXEL_SCALE);
            if (riding) {
                sway.x = lunge;
                sway.y = bob;
            }
            return sway;
        },

        dispose() {
            if (container.parent) container.parent.removeChild(container);
            container.destroy({ children: true });
        },
    };
}
