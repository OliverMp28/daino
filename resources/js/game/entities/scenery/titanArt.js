// El que duerme en la Tormenta (T12.3, doc 13): tan viejo que sobre su concha crecieron
// peñas y pinos. Echado parece una montaña más.
//
// Dibujado con formas (beastKit.js), mirando a la derecha. Todas sus posturas comparten
// hoja y la concha está siempre en el mismo sitio de ella: al levantarse sube entero
// (`up`, titanPlan.js). Puro y sin Pixi.

import { hash, noise2, smooth } from './artKit.js';
import { beastSheet } from './beastKit.js';

/** R r x, la concha y la piel (a la luz, media y en sombra); X, las grietas; P p, los pinos; Y, el ojo; w, el agua que le cae. */
export const TITAN_INKS = Object.freeze({
    R: ['lit', 'O'], r: ['hide', 'O'], x: ['shade', 'O'], X: ['shade', 'o'],
    P: ['shade', 'o'], p: ['shade', 'O'],
    Y: ['eye', 'O'], w: ['water', 'O'],
});
export const TITAN_POSES = Object.freeze({ titan: Object.freeze(['sleep', 'peek', 'stand', 'walk0', 'walk1', 'walk2', 'walk3', 'look']) });

const [W, H] = [236, 134];
/** Filas de las patas: lo que la concha está por encima del suelo cuando anda. */
export const TITAN_LEGS = 34;
const SHELL = Object.freeze({ cx: 108, rx: 88, h: 66 });

/** La cresta de la concha: una sierra con dos picos, por encima de su curva. */
const crest = (() => {
    const out = [];
    for (let x = 0; x < W; x++) {
        const t = (x - SHELL.cx) / SHELL.rx;
        if (Math.abs(t) >= 1) { out.push(-1); continue; }
        const dome = SHELL.h * (1 - Math.abs(t) ** 2.3) ** 0.62;
        const peak = 16 * Math.max(0, 1 - Math.abs(x - 82) / 26) + 11 * Math.max(0, 1 - Math.abs(x - 138) / 20);
        const rough = ((smooth(x, 5, 9) - 0.5) * 10 + (smooth(x, 6, 3) - 0.5) * 4) * (1 - Math.abs(t) ** 3);
        out.push(Math.max(2, Math.round(dome * 0.86 + peak + rough)));
    }
    return out;
})();

const skin = (x, u, dx, du) => (du * 0.9 + dx * 0.35 + (noise2(x, u, 9, 5, 4) - 0.5) * 0.9 > 0.42 ? 'R' : du < -0.5 ? 'x' : 'r');

const HEADS = Object.freeze({
    peek: { neck: [[186, 40], [200, 40], [208, 41]], at: [214, 42] },
    stand: { neck: [[182, 46], [198, 56], [208, 66]], at: [215, 70] },
    look: { neck: [[182, 46], [200, 50], [209, 46]], at: [215, 41] },
});

function pine(s, x, u0, h) {
    for (let k = 0; k < h; k++) {
        const half = Math.max(0, Math.round(((h - k) / h) * 3.4 - (k % 3 === 2 ? 1 : 0)));
        for (let i = -half; i <= half; i++) s.put(x + i, u0 + k, i > 0 ? 'p' : 'P');
    }
}

/** @param {string} pose */
export function titanRows(_who, pose) {
    const { s, step, ellipse, leg, stroke } = beastSheet(W, H, pose);
    const asleep = pose === 'sleep' || pose === 'peek';
    const L = { w: 25, h: TITAN_LEGS + 14, swing: 9 };
    if (!asleep) {
        leg(48, 1, L, 'x');
        leg(142, 3, L, 'x');
        stroke([[28, 44], [14, 34], [5, 22]], 13, 3, (a, _l, b) => (b > 0.1 ? 'r' : 'x'));
        ellipse([SHELL.cx, TITAN_LEGS + 8, 80, 13], (x, u, dx, du) => (du > 0 ? 'r' : 'x'));
        const pillar = (c, u, w) => (u < 4 && c % 7 > 4 ? 'R' : c > w - 7 ? 'R' : c < 5 ? 'x' : 'r');
        leg(30, 0, L, pillar);
        leg(158, 2, L, pillar);
    }
    // La cabeza: el pico, una cresta de cuernos rotos y una barba de musgo.
    if (pose !== 'sleep') {
        const head = HEADS[pose] ?? HEADS.stand;
        const [hx, hu] = [head.at[0], head.at[1] + (step === 1 || step === 2 ? -1 : 0)];
        stroke([...head.neck, [hx - 6, hu - 1]], 24, 17, (a, _l, b) => (b > 0.2 ? 'R' : b < -0.22 ? 'x' : 'r'));
        ellipse([hx, hu, 14, 10.5], skin);
        ellipse([hx + 9, hu - 3, 9, 7], skin);
        stroke([[hx + 14, hu - 1], [hx + 19, hu - 7]], 5, 2, 'r');
        stroke([[hx - 4, hu - 7], [hx + 8, hu - 10], [hx + 16, hu - 9]], 3, 2, 'x');
        for (const [dx, len] of [[-9, 11], [-2, 15], [5, 9]]) stroke([[hx + dx, hu + 7], [hx + dx - 5, hu + 7 + len]], 5, 1.4, 'r');
        for (const [dx, len] of [[-8, 9], [-3, 13], [2, 8], [6, 11]]) for (let k = 0; k < len; k++) s.put(Math.round(hx + dx - k * 0.12), hu - 9 - k, k % 3 === 2 ? 'p' : 'P');
        for (const [dx, du] of [[3, 2], [4, 2], [5, 2], [4, 3], [5, 3], [6, 3], [5, 1]]) s.put(hx + dx, hu + du, 'Y');
        for (let k = 0; k < 7; k++) s.put(hx + 2 + k, hu + 5 - (k > 4 ? 1 : 0), 'x');
    }
    // La concha: laderas de roca con sus placas.
    for (let x = 0; x < W; x++) {
        for (let k = -7; k < crest[x]; k++) {
            const t = (x - SHELL.cx) / SHELL.rx;
            if (k < 0 && Math.abs(t) > 0.97 + k * 0.01) continue;
            const slope = (crest[Math.min(W - 1, x + 3)] - crest[Math.max(0, x - 3)]) / 6;
            const lit = -slope * 0.7 + (noise2(x + k * 0.5, k, 21, 13, 10) - 0.5) * 1.1 + t * 0.5 + (crest[x] - k < 3 ? 0.4 : 0);
            const plate = k < 0 ? (x >> 3) % 2 === 0 : noise2(x, k * 0.6, 22, 4, 15) > 0.88;
            s.put(x, TITAN_LEGS + k, plate ? (asleep ? 'x' : 'X') : lit > 0.62 ? 'R' : lit > -0.35 ? 'r' : 'x');
        }
    }
    for (let i = 0; i < 17; i++) {
        const x = Math.round(28 + i * 9.8 + hash(i, 31) * 5);
        if (Math.abs(x - 82) < 9 || crest[x] < 12) continue;
        pine(s, x, TITAN_LEGS + crest[x] - 3, 8 + Math.floor(hash(i, 32) * 6));
    }
    // Al andar, la lluvia de años se le cae por los costados.
    if (!asleep) for (const [x, len] of [[24, 30], [66, 22], [122, 26], [176, 32]]) for (let k = 0; k < len; k++) if (hash(x + k * 3, 40 + step) < 0.62) s.put(x + (k % 5 === 0 ? 1 : 0), TITAN_LEGS - 4 - k + 6, 'w');
    return s.rows();
}
