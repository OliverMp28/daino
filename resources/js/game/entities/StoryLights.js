// Las luces que Daino lleva detrás en La primera canción (T21.4): una por cada quien al que ha
// encontrado, con la forma de quien se la dio y de su color. Van donde mira quien juega, en
// fila, por donde él acaba de pasar: saltan lo que él ha saltado y se agachan donde se agachó.
// No se tocan ni tocan nada. Al final cada una vuelve con su dueño (`give`).
//
// Detrás de lo que se juega y siempre por detrás del Dino: por delante solo hay obstáculos.

import { Container, Sprite } from 'pixi.js';
import { KIN, KIN_LIGHT, kinRows } from '../assets/kin.js';
import { artSheet } from '../assets/pixelart.js';
import { DINO_SIZE, PIXEL_SCALE } from '../config.js';

/** Un cuerpo hecho de luz: entero de un color, con el borde más tenue y los ojos abiertos. */
function glowing(rows) {
    const at = (y, x) => (rows[y]?.[x] ?? '.') !== '.';
    return rows.map((r, y) => [...r].map((c, x) => {
        if (c === '.') return '.';
        if (c === 'K') return 'q';
        return at(y - 1, x) && at(y + 1, x) && at(y, x - 1) && at(y, x + 1) ? 'W' : 'O';
    }).join(''));
}
const POSES = Object.freeze({ a: 'dinoRunA', b: 'dinoRunB', air: 'dinoJump', duckA: 'dinoDuckA', duckB: 'dinoDuckB' });
const GLOW = Object.freeze(Array.from({ length: 17 }, (_, y) => Array.from({ length: 17 }, (__, x) => {
    const d = Math.hypot(x - 8, y - 8) / 8.5;
    return d < 0.4 ? 'O' : d < 0.7 ? 'o' : d < 1 ? 'q' : '.';
}).join('')));
/** Más pequeñas que él: la primera, a cuánto de su espalda, y cada una de la anterior. */
const TRAIL = Object.freeze({ scale: 2.5, first: 0, gap: 27, bob: 1.6 });
/** Lo que tarda en llegar a su sitio, en apagarse al chocar y en volver con su dueño. */
const S = Object.freeze({ join: 0.7, out: 0.45, give: 0.5, stride: 0.1 });
const MEMORY = 96;
/** Del suelo a su pecho. */
const CHEST = 10 * TRAIL.scale;

/** @param {{ still?: boolean }} [o] */
export function createStoryLights({ still = false } = {}) {
    const container = new Container({ label: 'story-lights' });
    /** @type {Array<object>} */
    const lights = [];
    const pool = new Map(Object.keys(KIN).map((who) => {
        const art = artSheet(`story-lights:${who}`, { glow: GLOW, ...Object.fromEntries(Object.entries(POSES).map(([k, pose]) => [k, glowing(kinRows(who, pose))])) });
        const glow = new Sprite(art.glow);
        const body = new Sprite(art.a);
        glow.anchor.set(0.5);
        body.anchor.set(0.5, 1);
        glow.blendMode = 'add';
        body.scale.set(TRAIL.scale);
        glow.tint = body.tint = KIN_LIGHT[who];
        for (const s of [glow, body]) {
            s.alpha = 0;
            container.addChild(s);
        }
        return [who, { who, art, glow, body, t: 0, fromX: 0, fromY: 0, slot: 0, home: null, homeT: 0, done: null }];
    }));
    /** Por dónde iba el Dino: instante, altura y cómo (0 por el aire, 1 corriendo, 2 agachado). */
    const past = new Float32Array(MEMORY * 3);
    let head = 0;
    let clock = 0;
    /** Lo que queda de luz tras un choque. */
    let life = 1;

    /** Cómo iba hace `lag` segundos: el índice de ese recuerdo. */
    function ago(lag) {
        for (let i = 1; i <= MEMORY; i++) {
            const at = ((head - i + MEMORY) % MEMORY) * 3;
            if (past[at] <= clock - lag) return at;
        }
        return ((head - 1 + MEMORY) % MEMORY) * 3;
    }

    return {
        container,
        get count() { return lights.length; },
        /** Una más. @param {string} who  @param {{ x: number, y: number } | null} from  De dónde sale; null, ya la llevaba. */
        gain(who, from) {
            const l = pool.get(who);
            if (l === undefined || lights.includes(l)) return;
            l.t = from === null || still ? S.join : 0;
            l.fromX = from?.x ?? 0;
            l.fromY = from?.y ?? 0;
            l.slot = lights.length;
            lights.push(l);
        },
        /**
         * Vuelve con su dueño.
         * @param {string} who  @param {() => { x: number, y: number }} home  Dónde está ahora.
         * @param {() => void} done  Ha llegado.
         */
        give(who, home, done) {
            const l = lights.find((x) => x.who === who && x.home === null);
            if (l === undefined) {
                done();
                return;
            }
            Object.assign(l, { home, homeT: 0, done, fromX: l.body.x, fromY: l.body.y });
        },
        /** @param {number} dt @param {{ x: number, y: number, ducking?: boolean, grounded?: boolean }} dino @param {{ phase: number, speed?: number, dead?: boolean }} o */
        tick(dt, dino, { phase, speed = 600, dead = false }) {
            clock += dt;
            past[head * 3] = clock;
            past[head * 3 + 1] = dino.y;
            past[head * 3 + 2] = !dino.grounded ? 0 : dino.ducking ? 2 : 1;
            head = (head + 1) % MEMORY;
            if (dead) life = Math.max(0, life - dt / S.out);
            const beat = still ? 0 : (1 - phase) ** 2;
            for (let i = lights.length - 1; i >= 0; i--) {
                const l = lights[i];
                l.t += dt;
                const back = DINO_SIZE.w * 0.5 + TRAIL.first + 20 + l.slot * TRAIL.gap;
                // Pasan por donde él pasó, cuando el suelo ha traído hasta ellas ese sitio.
                const at = ago(still ? 0 : back / Math.max(200, speed));
                const how = past[at + 2];
                const air = how === 0;
                let x = dino.x + DINO_SIZE.w * 0.5 - back;
                let y = past[at + 1] + DINO_SIZE.h - (still || air ? 0 : TRAIL.bob * Math.abs(Math.sin(clock * 14 + l.slot)));
                let size = 1;
                const k = Math.min(1, l.t / S.join);
                if (l.home !== null) {
                    l.homeT += dt;
                    const u = still ? 1 : Math.min(1, l.homeT / S.give);
                    const to = l.home();
                    const e = u * u * (3 - 2 * u);
                    x = l.fromX + (to.x - l.fromX) * e;
                    y = l.fromY + (to.y + CHEST - l.fromY) * e - Math.sin(u * Math.PI) * 60;
                    size = 1 - 0.55 * u;
                    if (u >= 1) {
                        l.body.alpha = l.glow.alpha = 0;
                        lights.splice(i, 1);
                        l.home = null;
                        l.done?.();
                        continue;
                    }
                } else if (k < 1) {
                    const e = 1 - (1 - k) ** 3;
                    x = l.fromX + (x - l.fromX) * e;
                    y = l.fromY + (y - l.fromY) * e;
                    size = 0.3 + 0.7 * e;
                }
                const step = Math.floor(clock / S.stride + l.slot * 0.5) % 2 === 0;
                const tex = l.art[l.home !== null || k < 1 || air ? 'air' : how === 2 ? (step ? 'duckA' : 'duckB') : step ? 'a' : 'b'];
                if (l.body.texture !== tex) l.body.texture = tex;
                l.body.scale.set(TRAIL.scale * size);
                l.body.position.set(Math.round(x), Math.round(y));
                l.glow.position.set(l.body.x, l.body.y - CHEST * size);
                l.glow.scale.set(PIXEL_SCALE * size * (1 + 0.15 * beat));
                l.body.alpha = life * 0.92;
                l.glow.alpha = life * (0.3 + 0.22 * beat);
            }
        },
        dispose() {
            container.removeFromParent();
            container.destroy({ children: true });
        },
    };
}
