// Las luces del suelo (T22.2, doc 14): losas encendidas en el piso, una por golpe
// (systems/beatMarks.js). En el suelo y no encima: lo que está de pie se salta, y esto se
// pisa.
//
// Una losa mide lo que dura la ventana del golpe a la velocidad de ese momento: mientras el
// Dino la pisa, pulsar vale; en la flecha, es perfecto.
//
// Al acertar se encienden del todo; la que se pasa sin acertar se apaga.

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../assets/pixelart.js';
import { ON_BEAT, PIXEL_SCALE } from '../config.js';
import { SLAB_CELLS, slabCells } from '../systems/beatMarks.js';
import { DINO_CENTER_X, ceilingYOf } from '../systems/geometry.js';

/** Las que caben a la vez en la pantalla más ancha, en el nivel más denso. */
const POOL = 28;
const OFF_TINT = 0x56608f;
/** Cuánto se ve la que está lejos, y desde cuándo (s) se enciende al acercarse. */
const FAR_ALPHA = 0.85;
const NEAR_S = 0.7;
/** El salto que da la losa acertada. */
const POP_S = 0.16;

/** La flecha, calada en la losa. */
const ARROW = Object.freeze(['..#..', '.###.', '##.##']);
const H = (ARROW.length + 2) * PIXEL_SCALE;
const HALF_W = (SLAB_CELLS.max * PIXEL_SCALE) / 2;

/** Una losa, en blanco (el color lo pone el tinte). */
function slabRows(cells, down) {
    const side = '.'.repeat((cells - 2 - ARROW[0].length) / 2);
    const arrow = down ? [...ARROW].reverse() : ARROW;
    const edge = `.${'K'.repeat(cells - 2)}.`;
    return [edge, ...arrow.map((r) => `K${(side + r + side).replaceAll('.', 'W').replaceAll('#', 'K')}K`), edge];
}

const slabs = () => {
    const out = {};
    for (let n = SLAB_CELLS.min; n <= SLAB_CELLS.max; n += 2) for (const down of [false, true]) out[`${n}${down}`] = slabRows(n, down);
    return out;
};

/**
 * @param {object} cfg
 * @param {import('../systems/beatMarks.js').BeatMark[]} cfg.marks
 * @param {{ distanceAt: (t: number) => number, speedAt: (t: number) => number }} cfg.speed
 */
export function createBeatMarks({ marks, speed }) {
    const container = new Container({ label: 'beat-marks' });
    const art = artSheet('beat:marks', slabs());
    const slab = marks.map((m) => art[`${slabCells(speed.speedAt(m.t))}${m.down}`]);
    const pool = Array.from({ length: POOL }, () => {
        const s = new Sprite(slab[0] ?? art[`${SLAB_CELLS.min}false`]);
        s.anchor.set(0.5);
        s.scale.set(PIXEL_SCALE);
        s.alpha = 0;
        container.addChild(s);
        return s;
    });
    const at = marks.map((m) => speed.distanceAt(m.t));
    /** Las acertadas: cuándo y de qué color. */
    const lit = new Map();
    let first = 0;

    return {
        container,
        /** Se pulsó en el golpe de `t`. */
        hit(t, now, color) {
            const i = marks.findIndex((m) => Math.abs(m.t - t) < 1e-6);
            if (i >= 0) lit.set(i, { now, color });
        },
        /**
         * @param {number} t  Instante de canción.
         * @param {{ width: number, groundY: number }} view
         */
        tick(t, { width, groundY }) {
            const here = speed.distanceAt(t);
            while (first < marks.length && DINO_CENTER_X + at[first] - here < -HALF_W) first++;
            let used = 0;
            for (let i = first; i < marks.length && used < POOL; i++) {
                const x = DINO_CENTER_X + at[i] - here;
                if (x > width + HALF_W) break;
                const m = marks[i];
                const s = pool[used++];
                const on = lit.get(i);
                s.texture = slab[i];
                s.position.set(x, m.ceiling ? ceilingYOf(groundY) - H / 2 : groundY + H / 2);
                const pop = on === undefined ? 0 : Math.max(0, 1 - (t - on.now) / POP_S);
                s.scale.set(PIXEL_SCALE * (1 + 0.2 * pop), PIXEL_SCALE * (1 + 0.6 * pop));
                if (on !== undefined) {
                    s.tint = on.color;
                    s.alpha = 1;
                } else if (t > m.t + ON_BEAT.windowS) {
                    s.tint = OFF_TINT;
                    s.alpha = 0.6;
                } else {
                    s.tint = ON_BEAT.color;
                    s.alpha = FAR_ALPHA + (1 - FAR_ALPHA) * Math.min(1, Math.max(0, 1 - (m.t - t) / NEAR_S));
                }
            }
            for (let k = used; k < POOL; k++) pool[k].alpha = 0;
        },
        dispose() {
            container.parent?.removeChild(container);
            container.destroy({ children: true });
        },
    };
}
