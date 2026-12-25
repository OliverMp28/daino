// Capa `flock` del escenario (T15.3): la bandada que levanta el vuelo cuando quien juega
// lleva una buena racha. La Cordillera no tiene a nadie que conteste; esto es lo que vive
// en ella, y solo se ve si se la despierta.
//
// Cada respuesta echa a volar un grupo desde detrás de las crestas, en la dirección del
// Dino. Van por encima de lo que se juega y en el color de las montañas cercanas: siluetas.
// Con `everyS` cruzan además por su cuenta (la Ciudad), y entonces entran por la izquierda.

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../../assets/pixelart.js';
import { rgbToNumber } from '../../scenes/color.js';
import { LAND_CELL } from './landKit.js';
import { hash01 } from './ridgeShape.js';

/** Un pájaro lejano: alas arriba, planas y abajo. */
const WINGS = Object.freeze({
    up: ['O.....O', '.O...O.', '..OOO..', '...O...'],
    flat: ['.......', 'OO...OO', '..OOO..', '...O...'],
    down: ['.......', '..OOO..', '.OOOOO.', 'O.....O'],
});
const BEAT = Object.freeze(['up', 'flat', 'down', 'flat']);
/** Grupos a la vez y pájaros de cada uno; de dónde salen y cómo suben (unidades de mundo). */
const FLOCK = Object.freeze({ groups: 3, birds: 7, from: 118, climb: 62, speed: [120, 165], flapS: 0.11, lifeS: 9, fadeS: 0.5 });

/** Las que cruzan por su cuenta: a qué altura entran, y cuándo pasa la primera bandada (s). */
const CROSSING = Object.freeze({ up: 300, climb: 12, firstS: 3 });

/**
 * @param {{ id: string, params?: { everyS?: number } }} def
 * @param {{ width: number, height: number, groundY: number, still?: boolean }} view
 */
export function createFlockLayer(def, view) {
    const container = new Container({ label: def.id });
    const sheet = artSheet('scene:flock', { up: WINGS.up, flat: WINGS.flat, down: WINGS.down });
    let W = view.width;
    let groundY = view.groundY;
    let seq = 0;
    const everyS = def.params?.everyS ?? null;
    let nextS = CROSSING.firstS;
    const groups = Array.from({ length: FLOCK.groups }, () => ({
        t: Infinity,
        birds: Array.from({ length: FLOCK.birds }, () => {
            const s = new Sprite(sheet.flat);
            s.anchor.set(0.5);
            s.scale.set(LAND_CELL);
            s.alpha = 0;
            container.addChild(s);
            return { s, x0: 0, up: 0, vx: 0, climb: 0, phase: 0, lateS: 0 };
        }),
    }));

    function launch(g, crossing = false) {
        const k = seq++;
        g.t = 0;
        const x0 = crossing ? -20 : W * (0.2 + 0.5 * hash01(k, 61));
        const vx = FLOCK.speed[0] + (FLOCK.speed[1] - FLOCK.speed[0]) * hash01(k, 62);
        g.birds.forEach((b, i) => {
            const r = (n) => hash01(k * 31 + i, n);
            // En cuña: el primero, delante; los demás, detrás a un lado y a otro.
            const row = Math.ceil(i / 2);
            b.x0 = x0 - row * 26 + r(63) * 10;
            b.up = (crossing ? CROSSING.up : FLOCK.from) + (i % 2 ? 1 : -1) * row * 13 + r(64) * 8;
            b.vx = vx * (0.96 + 0.08 * r(65));
            b.climb = (crossing ? CROSSING.climb : FLOCK.climb) * (0.85 + 0.3 * r(66));
            b.phase = r(67) * 4;
            b.lateS = row * 0.09;
        });
    }

    return {
        container,
        tick(dt) {
            if (everyS !== null && view.still !== true && (nextS -= dt) <= 0) {
                nextS = everyS;
                const idle = groups.find((g) => g.t === Infinity);
                if (idle) launch(idle, true);
            }
            for (const g of groups) {
                if (g.t === Infinity) continue;
                g.t += dt;
                let alive = false;
                for (const b of g.birds) {
                    const t = g.t - b.lateS;
                    if (t <= 0) continue;
                    const x = b.x0 + b.vx * t;
                    const left = FLOCK.lifeS - g.t;
                    if (x > W + 40 || left <= 0) {
                        b.s.alpha = 0;
                        continue;
                    }
                    alive = true;
                    // Suben deprisa al salir y luego planean.
                    const up = b.up + b.climb * (1 - Math.exp(-t * 0.9)) * 3.2;
                    b.s.texture = sheet[BEAT[Math.floor((t / FLOCK.flapS) * (t < 1.6 ? 1 : 0.6) + b.phase) % BEAT.length]];
                    b.s.position.set(Math.round(x / LAND_CELL) * LAND_CELL, Math.round((groundY - up) / LAND_CELL) * LAND_CELL);
                    b.s.alpha = Math.min(1, t / 0.25, left / FLOCK.fadeS);
                }
                if (!alive && g.t > 1) g.t = Infinity;
            }
        },
        resize(width, height, ground) {
            W = width;
            groundY = ground;
        },
        /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
        light(state) {
            const c = rgbToNumber(state.mountains.near);
            for (const g of groups) for (const b of g.birds) b.s.tint = c;
        },
        answer() {
            if (view.still === true) return;
            const free = groups.find((g) => g.t === Infinity);
            if (free) launch(free);
        },
        setVisible(id, on) {
            if (id === def.id) container.visible = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}
