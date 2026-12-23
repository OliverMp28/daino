// Los dinosaurios de la Prehistoria (T12.5, doc 13): los cuellilargos y su cría, los
// tricornios, los que vuelan y, al alba, los que son como Daino. Siempre de fondo.
//
// Dibujados con formas (beastKit.js), mirando a la derecha, como el Dino. Puro y sin Pixi.

import { SPRITES } from '../../assets/sprites.js';
import { hash2 } from './artKit.js';
import { beastSheet } from './beastKit.js';

/** Tintas: F f k, la piel (a la luz, media y en sombra); W, cuernos; K, los que son como Daino. */
export const DINOSAUR_INKS = Object.freeze({
    F: ['lit', 'O'], f: ['hide', 'O'], k: ['hide', 'o'], E: ['hide', 'q'],
    W: ['horn', 'O'],
    K: ['kin', 'O'], j: ['kin', 'o'], e: ['kin', 'q'],
});

const WALK = ['walk0', 'walk1', 'walk2', 'walk3'];

/** Las posturas de cada uno. `graze`, comiendo; `look`, mirando atrás, a lo alto; `jump`, un salto. */
export const DINOSAUR_POSES = Object.freeze({
    giant: Object.freeze([...WALK, 'stand', 'graze', 'look']),
    young: Object.freeze([...WALK, 'stand', 'graze', 'look']),
    horned: Object.freeze([...WALK, 'stand']),
    flyer: Object.freeze(WALK),
    kin: Object.freeze([...WALK, 'stand', 'jump']),
});

const LONG_NECKS = Object.freeze({
    giant: Object.freeze({
        w: 86, h: 60,
        body: [[29, 22, 13, 10], [39, 23.5, 16, 10.5], [50, 24, 9.5, 9.5]],
        legs: { near: [22, 46], far: [29, 51], w: 6.4, h: 18, swing: 3.2 },
        tail: [[22, 24], [13, 20], [6, 14], [1, 13]], tailW: [9, 1.5],
        neck: {
            stand: [[53, 27], [60, 34], [63, 43], [65, 51], [69, 55]],
            graze: [[53, 26], [62, 28], [70, 22], [76, 13], [78, 8]],
            look: [[53, 27], [59, 35], [61, 44], [59, 52], [56, 55]],
        },
        neckW: [9, 4.6],
        head: { stand: [73.5, 55, 5, 2.9], graze: [80, 5.6, 4.6, 2.9], look: [52, 56, 5, 2.9] },
    }),
    young: Object.freeze({
        w: 44, h: 31,
        body: [[14, 10.8, 6.6, 5.2], [19.5, 11.6, 8.4, 5.6], [25, 12, 5, 5]],
        legs: { near: [11, 22.5], far: [14.5, 25], w: 3.4, h: 8.6, swing: 1.7 },
        tail: [[11, 12], [6.5, 10], [3, 7.2], [0.8, 7]], tailW: [4.8, 1.2],
        neck: {
            stand: [[26.5, 13.5], [30, 17.5], [31.5, 22], [32.6, 26], [34.5, 28]],
            graze: [[26.5, 13], [31, 14], [35, 11], [38, 7], [39, 5]],
            look: [[26.5, 13.5], [29.6, 18], [30.4, 22.6], [29.4, 26.6], [28, 28]],
        },
        neckW: [4.8, 2.8],
        head: { stand: [36.8, 28, 3, 1.9], graze: [40, 3.6, 2.8, 1.9], look: [25.8, 28.4, 3, 1.9] },
    }),
});

/** La piel: el lomo claro, la panza en sombra y alguna mancha. */
const hide = (x, u, dx, du) => {
    const k = du * 0.95 + dx * 0.2 + (hash2(x >> 1, u >> 1, 17) - 0.5) * 0.4;
    return k > 0.42 ? 'F' : k < -0.45 ? 'k' : 'f';
};
const limb = (c, u, w) => (u < 1 ? 'k' : c > w - 2 ? 'F' : 'f');

function longNeck(who, pose) {
    const M = LONG_NECKS[who];
    const { s, ellipse, leg, stroke } = beastSheet(M.w, M.h, pose);
    const held = M.neck[pose] ? pose : 'stand';
    leg(M.legs.far[0], 1, M.legs, 'k');
    leg(M.legs.far[1], 3, M.legs, 'k');
    const round = (a, _along, b) => (b > 0.18 ? 'F' : b < -0.2 ? 'k' : 'f');
    stroke(M.tail, ...M.tailW, round);
    for (const e of M.body) ellipse(e, hide);
    leg(M.legs.near[0], 0, M.legs, limb);
    leg(M.legs.near[1], 2, M.legs, limb);
    const toRight = held !== 'look';
    stroke(M.neck[held], ...M.neckW, (a, along, b) => ((toRight ? a : -a) * 0.7 + b * 0.7 > 0.16 ? 'F' : a + b < -0.3 ? 'k' : 'f'));
    const head = M.head[held];
    ellipse(head, (x, u, dx, du) => (du > 0.2 ? 'F' : 'f'));
    s.put(Math.round(head[0] + (toRight ? -0.5 : 0.5)), Math.round(head[1] + 0.8), 'E');
    return s.rows();
}

function horned(pose) {
    const { s, ellipse, leg, stroke } = beastSheet(58, 34, pose);
    const L = { w: 5.4, h: 10.5, swing: 2.6 };
    leg(14, 1, L, 'k');
    leg(33, 3, L, 'k');
    stroke([[7, 18], [3, 14], [0.8, 9]], 5.4, 1.2, (a, _l, b) => (b > 0.1 ? 'F' : 'f'));
    for (const e of [[14, 16, 9.5, 9], [23, 17.5, 14.5, 10], [31, 16.5, 8, 8.5]]) ellipse(e, hide);
    leg(9, 0, L, limb);
    leg(28.5, 2, L, limb);
    // El cuerno de detrás, la gola, la cabeza, el pico y los cuernos de delante.
    stroke([[41, 20], [45, 25], [47.5, 30]], 1.9, 0.9, 'W');
    ellipse([37, 21, 5.6, 9.6], (x, u, dx, du) => (dx * dx + du * du > 0.66 ? 'F' : dx < 0 ? 'k' : 'f'));
    ellipse([44, 15.5, 8, 6], hide);
    ellipse([51, 12.4, 4, 3.4], (x, u, dx, du) => (du > 0.2 ? 'F' : 'f'));
    s.put(54, 10, 'k').put(55, 10, 'k').put(54, 9, 'k');
    stroke([[43.5, 20], [48.5, 24], [53, 29.5]], 2.3, 0.9, 'W');
    stroke([[50, 15.4], [52, 19]], 1.9, 0.9, 'W');
    s.put(45, 17, 'E').put(46, 17, 'E');
    return s.rows();
}

/** El que vuela: el cuerpo y dos alas que suben y bajan. */
function flyer(pose) {
    const { s, ellipse, stroke } = beastSheet(40, 26, pose);
    const beat = [1, 0.3, -0.85, 0.15][Number(pose.slice(4))];
    const cu = 12 - beat;
    const wing = (tipX, tipU, ink) => {
        const tri = [[13, cu - 0.5], [25, cu + 1], [tipX, tipU]];
        const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        for (let u = 0; u < 26; u++) for (let x = 0; x < 40; x++) {
            const p = [x, u];
            const d = [area(tri[0], tri[1], p), area(tri[1], tri[2], p), area(tri[2], tri[0], p)];
            if (d.every((v) => v >= -1.5) || d.every((v) => v <= 1.5)) s.put(x, u, ink);
        }
    };
    wing(15, cu + beat * 11 + 1, 'k');
    stroke([[8, cu - 0.6], [15, cu], [27, cu + 1]], 2, 3.4, 'f');
    ellipse([29.5, cu + 2, 2.8, 2], 'f');
    stroke([[31, cu + 2], [38.5, cu + 0.8]], 1.8, 0.8, 'f');
    stroke([[28.5, cu + 3], [22.5, cu + 6]], 1.6, 0.8, 'f');
    wing(3, cu + beat * 12 + 0.6, 'f');
    return s.rows();
}

/** Uno como Daino, visto de lejos (a media celda es la mitad de alto). Mira a la IZQUIERDA: viene a su encuentro. */
const KIN_POSES = Object.freeze({ walk0: 'dinoRunA', walk1: 'dinoRunB', walk2: 'dinoRunA', walk3: 'dinoRunB', stand: 'dinoRunA', jump: 'dinoJump' });
const KIN_INK = Object.freeze({ W: 'K', w: 'j', C: 'j', K: 'e' });
function kin(pose) {
    return SPRITES[KIN_POSES[pose]].map((r) => [...r].reverse().map((c) => KIN_INK[c] ?? '.').join(''));
}

/**
 * @param {keyof typeof DINOSAUR_POSES} who
 * @param {string} pose
 * @returns {ReadonlyArray<string>}
 */
export function dinosaurRows(who, pose) {
    if (who === 'horned') return horned(pose);
    if (who === 'flyer') return flyer(pose);
    if (who === 'kin') return kin(pose);
    return longNeck(who, pose);
}
