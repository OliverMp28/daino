// Cómo ha caído la última pulsación (T22.2, doc 14), escrito sobre el Dino con la letra del
// juego: PERFECTO, BIEN, PRONTO o TARDE. Una palabra a la vez: la nueva quita la anterior.
//
// Es lo que convierte «a veces suma más» en algo que se puede corregir. No sale siempre: a
// quien ya sabe se le calla (systems/coach.js).

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../assets/pixelart.js';
import { CORRIDOR_HEIGHT_PX, DINO_SIZE } from '../config.js';
import { VERDICTS } from '../systems/beatMarks.js';
import { DUEL, RING_X } from '../systems/duelPath.js';
import { wordRows } from './wordArt.js';

/** Píxeles de mundo por celda de la letra. */
const CELL = 3;
const LIFE_S = 0.5;
/** Desde cuándo se va, y cuánto sube al irse. */
const FADE_FROM_S = 0.3;
const RISE_PX = 10;
/** Sobre la cabeza, con sitio para un gorro. */
const GAP_PX = 40;
/** Al agacharse, por encima de lo que le pasa por encima. */
const OVER_PTERO_PX = 146;
/** En un duelo, sobre el aro: encima del Dino va la tecla. */
const OVER_RING_PX = 66;

export function createVerdict() {
    const container = new Container({ label: 'verdict' });
    const art = artSheet('beat:verdicts', Object.fromEntries(Object.entries(VERDICTS).map(([id, v]) => [id, wordRows(v.word)])));
    const sprite = new Sprite(art.good);
    sprite.anchor.set(0.5);
    sprite.scale.set(CELL);
    sprite.alpha = 0;
    container.addChild(sprite);
    let age = Infinity;
    let above = false;

    return {
        container,
        /**
         * @param {keyof typeof VERDICTS} id
         * @param {{ ducking?: boolean }} [o]
         */
        say(id, { ducking = false } = {}) {
            sprite.texture = art[id];
            sprite.tint = VERDICTS[id].color;
            above = ducking;
            age = 0;
        },
        /**
         * @param {number} dt
         * @param {{ x: number, y: number, mode: string }} dino  Va con él: es donde se está mirando.
         *        Entre suelo y techo, a media altura: él va de uno a otro. En un duelo, en el aro.
         * @param {{ groundY: number, still?: boolean }} o  `still`: con movimiento reducido no sube.
         */
        tick(dt, dino, { groundY, still = false }) {
            if (age >= LIFE_S) {
                sprite.alpha = 0;
                return;
            }
            const gone = Math.max(0, (age - FADE_FROM_S) / (LIFE_S - FADE_FROM_S));
            const duel = dino.mode === 'echo';
            const y = above ? groundY - OVER_PTERO_PX
                : duel ? groundY - DUEL.mouthPx - OVER_RING_PX
                    : dino.mode === 'flip' ? groundY - CORRIDOR_HEIGHT_PX / 2 : dino.y - GAP_PX;
            sprite.position.set(duel ? RING_X : dino.x + DINO_SIZE.w / 2, y - (still ? 0 : RISE_PX * gone));
            sprite.scale.set(CELL * (still || age > 0.07 ? 1 : 1.25));
            sprite.alpha = 1 - gone;
            age += dt;
        },
        dispose() {
            container.parent?.removeChild(container);
            container.destroy({ children: true });
        },
    };
}
