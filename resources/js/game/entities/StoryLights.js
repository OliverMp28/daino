// Las luces que Daino lleva detrás en La primera canción (T21.4): una por cada quien al que ha
// encontrado. Van donde mira quien juega, siguen sus saltos con un poco de retraso y no se
// tocan ni tocan nada. Al final, `rise`.
//
// Detrás de lo que se juega y siempre por detrás del Dino: por delante solo hay obstáculos.

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../assets/pixelart.js';
import { CALL } from '../audio/motif.js';
import { DINO_SIZE, PIXEL_SCALE } from '../config.js';

const ART = Object.freeze({
    core: Object.freeze(['.WWW.', 'WWWWW', 'WWWWW', 'WWWWW', '.WWW.']),
    // Pequeño, para que cada luz se vea de su color y no se junten las cuatro en una mancha blanca.
    glow: Object.freeze(Array.from({ length: 13 }, (_, y) => Array.from({ length: 13 }, (__, x) => {
        const d = Math.hypot(x - 6, y - 6) / 6.5;
        return d < 0.4 ? 'O' : d < 0.7 ? 'o' : d < 1 ? 'q' : '.';
    }).join(''))),
});
/** La luz de cada uno, del color de quien la llevaba. */
const TINTS = Object.freeze({ ice: 0xffc86a, pirate: 0x86e4ff, city: 0xe4ccff, prehistory: 0xa6ffbe });
/** Lo que va detrás la primera, y cada una de la anterior; lo que tarda en seguirle (s), y lo que sube por semitono. */
const TRAIL = Object.freeze({ first: 8, gap: 25, lagS: 0.075, step: 1.7, bob: 3 });
const LOW = Math.min(...CALL);
/** Lo que tarda en llegar a su sitio, en apagarse al chocar y en subir al sol. */
const S = Object.freeze({ join: 0.7, out: 0.45, rise: 1.9, riseLate: 0.18 });
const MEMORY = 64;
const CORE_SCALE = 2.5;

/** @param {{ still?: boolean, sunAt: () => { x: number, y: number } }} o  `sunAt`: adónde suben, en unidades de mundo. */
export function createStoryLights({ still = false, sunAt }) {
    const container = new Container({ label: 'story-lights' });
    const art = artSheet('story-lights', ART);
    /** @type {Array<{ glow: Sprite, core: Sprite, t: number, fromX: number, fromY: number }>} */
    const lights = [];
    const pool = CALL.map(() => {
        const glow = new Sprite(art.glow);
        const core = new Sprite(art.core);
        for (const s of [glow, core]) {
            s.anchor.set(0.5);
            s.alpha = 0;
            container.addChild(s);
        }
        glow.blendMode = 'add';
        glow.scale.set(PIXEL_SCALE);
        core.scale.set(CORE_SCALE);
        return { glow, core, t: 0, fromX: 0, fromY: 0 };
    });
    /** Por dónde iba el Dino: instante y altura. */
    const past = new Float32Array(MEMORY * 2);
    let head = 0;
    let clock = 0;
    /** Segundos desde que suben (null: siguen con él), y lo que queda de luz tras un choque. */
    let risen = null;
    let life = 1;

    /** Su altura hace `lag` segundos. */
    function yAgo(lag) {
        for (let i = 1; i <= MEMORY; i++) {
            const at = ((head - i + MEMORY) % MEMORY) * 2;
            if (past[at] <= clock - lag) return past[at + 1];
        }
        return past[((head - 1 + MEMORY) % MEMORY) * 2 + 1];
    }

    return {
        container,
        get count() { return lights.length; },
        /** Una más. @param {string} who  @param {{ x: number, y: number } | null} from  De dónde sale; null, ya la llevaba. */
        gain(who, from) {
            const l = pool[lights.length];
            if (l === undefined) return;
            l.t = from === null || still ? S.join : 0;
            l.fromX = from?.x ?? 0;
            l.fromY = from?.y ?? 0;
            l.glow.tint = TINTS[who];
            l.core.tint = TINTS[who];
            lights.push(l);
        },
        /** Suben. */
        rise() {
            if (risen === null) risen = 0;
        },
        /** @param {number} dt @param {{ x: number, y: number }} dino @param {{ phase: number, dead?: boolean }} o */
        tick(dt, dino, { phase, dead = false }) {
            clock += dt;
            past[head * 2] = clock;
            past[head * 2 + 1] = dino.y;
            head = (head + 1) % MEMORY;
            if (dead) life = Math.max(0, life - dt / S.out);
            if (risen !== null) risen += dt;
            const beat = still ? 0 : (1 - phase) ** 2;
            lights.forEach((l, i) => {
                l.t += dt;
                const lag = still ? 0 : (i + 1) * TRAIL.lagS;
                let x = dino.x + DINO_SIZE.w * 0.1 - TRAIL.first - i * TRAIL.gap;
                let y = yAgo(lag) + DINO_SIZE.h * 0.62 - (CALL[i] - LOW) * TRAIL.step + (still ? 0 : TRAIL.bob * Math.sin(clock * 3.1 + i * 1.3));
                const k = Math.min(1, l.t / S.join);
                if (k < 1) {
                    const e = 1 - (1 - k) ** 3;
                    x = l.fromX + (x - l.fromX) * e;
                    y = l.fromY + (y - l.fromY) * e;
                }
                let size = 1;
                let alpha = life;
                if (risen !== null) {
                    const u = Math.max(0, Math.min(1, (risen - i * S.riseLate) / S.rise));
                    const sun = sunAt();
                    const e = u * u * (3 - 2 * u);
                    x += (sun.x - x) * e;
                    y += (sun.y - y) * e - Math.sin(u * Math.PI) * 90;
                    size = 1 + 0.8 * u;
                    alpha *= u < 0.8 ? 1 : (1 - u) / 0.2;
                }
                l.core.position.set(Math.round(x), Math.round(y));
                l.glow.position.copyFrom(l.core.position);
                l.glow.scale.set(PIXEL_SCALE * size * (0.9 + 0.2 * beat));
                l.core.alpha = alpha;
                l.glow.alpha = alpha * (0.42 + 0.3 * beat);
            });
        },
        dispose() {
            container.removeFromParent();
            container.destroy({ children: true });
        },
    };
}
