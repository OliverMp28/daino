// Los mamuts de la Era glacial (T12.2, doc 13): la manada que cruza el fondo y la
// cría que se queda atrás; y el que lleva al Dino en la embestida (T13,
// entities/Mount.js), al mismo tamaño. Siempre amigos, nunca obstáculo.
//
// Dibujados con formas (elipses, una trompa y unos colmillos que siguen una curva)
// para que el paso, la trompa en alto y la cría salgan del mismo sitio. Miran a la
// DERECHA, como el Dino: van en su misma dirección. Puro y sin Pixi.

import { hash, hash2 } from './artKit.js';
import { beastSheet } from './beastKit.js';

/** Tintas: F, el pelo que da a la luz; f k, el resto (medio y sombra); W w, los colmillos; E, el ojo. */
export const MAMMOTH_INKS = Object.freeze({
    F: ['lit', 'O'], f: ['fur', 'O'], k: ['fur', 'o'],
    W: ['tusk', 'O'], w: ['tusk', 'o'],
    E: ['fur', 'q'],
});

/** Fotogramas del paso, y la trompa en alto para llamar. */
export const MAMMOTH_POSES = Object.freeze(['walk0', 'walk1', 'walk2', 'walk3', 'stand', 'call']);

/**
 * Los de quien lleva al Dino (T13), solo el adulto: al galope, embistiendo (la cabeza
 * baja y los colmillos por delante) y despidiéndose (al paso, con la trompa en alto).
 */
export const MOUNT_POSES = Object.freeze(['run', 'ram', 'bye'].flatMap((p) => [0, 1, 2, 3].map((k) => `${p}${k}`)));

/** Turno de cada pata: al paso, cada una por su lado; al galope, las de atrás y luego las de delante. */
const GAIT = Object.freeze({
    walk: Object.freeze({ far: [1, 3], near: [0, 2], swing: 1 }),
    run: Object.freeze({ far: [1, 3], near: [0, 2], swing: 2.1 }),
});

const SHAPES = Object.freeze({
    adult: Object.freeze({
        w: 45, h: 33,
        // [cx, arriba, rx, ry]
        body: [[15.5, 15.5, 13, 8.5], [20.5, 19, 8, 7.5], [6, 14.5, 5, 7.5]],
        head: [[29, 20, 6.2, 7], [28.3, 26, 4, 3.2]],
        ear: [25.4, 19, 2.2, 3.6],
        eye: [32, 21],
        trunk: { down: [[33.5, 19], [36.4, 12.5], [36, 6.5], [38.6, 4.2], [40.2, 6]], up: [[33.5, 19], [38.5, 19.5], [40.2, 24.5], [38.8, 29.5], [40.8, 31]], w0: 4.6, w1: 1.9 },
        tusk: [[33, 14.6], [36.6, 10.2], [41, 10.6], [43.2, 15.8]], tuskW: 1.7,
        legs: { near: [7, 22.5], far: [11.5, 26], w: 5, h: 11, swing: 2.4 },
        tail: [[2, 18], [0.8, 14], [0.8, 9]],
        skirt: 6.5,
        /** Embistiendo: la cabeza abajo y adelante, la trompa recogida y los colmillos por delante. */
        ram: Object.freeze({
            head: [[30, 17, 6.4, 7], [29, 23, 4.4, 3.4]],
            ear: [25.6, 18, 2.4, 3.4],
            eye: [33.4, 18],
            trunk: { down: [[34.5, 15], [36.6, 10], [34.6, 6.6], [32.4, 7.6]], w0: 4.6, w1: 2 },
            tusk: [[33.6, 11.6], [37.6, 8.4], [41.4, 9.4], [43.6, 12.6]],
        }),
    }),
    calf: Object.freeze({
        w: 27, h: 21,
        body: [[9.5, 10, 7.6, 5.4], [12, 11.4, 5, 5], [4, 9.5, 3.2, 4.6]],
        head: [[17.4, 13, 4.6, 5], [17, 17.2, 2.9, 2.3]],
        ear: [14.9, 12.4, 1.7, 2.6],
        eye: [19.6, 13.6],
        trunk: { down: [[20.6, 12], [22.6, 8], [22.4, 4.6], [24, 3.2], [25, 4.6]], up: [[20.6, 12], [23.6, 12.6], [24.6, 15.6], [23.8, 18.4], [25, 19.6]], w0: 3, w1: 1.5 },
        tusk: null, tuskW: 0,
        legs: { near: [5, 13.5], far: [8, 15.8], w: 3.4, h: 7, swing: 1.5 },
        tail: [[1.4, 11.5], [0.6, 9], [0.8, 6.4]],
        skirt: 4.2,
    }),
});

/**
 * @param {'adult' | 'calf'} who
 * @param {typeof MAMMOTH_POSES[number] | typeof MOUNT_POSES[number]} pose
 * @returns {ReadonlyArray<string>}
 */
export function mammothRows(who, pose) {
    const act = pose.replace(/\d$/, '');
    const M = act === 'ram' ? { ...SHAPES[who], ...SHAPES[who].ram } : SHAPES[who];
    const gait = act === 'run' || act === 'ram' ? GAIT.run : GAIT.walk;
    const { s, ellipse, leg: limb, stroke } = beastSheet(M.w, M.h, act === pose ? pose : `walk${pose.slice(-1)}`);
    const legs = { ...M.legs, swing: M.legs.swing * gait.swing };
    const leg = (x0, phase, ink) => limb(x0, phase, legs, ink);
    const strand = (x, u) => hash2(x, Math.floor((u + hash(x, 7) * 5) / 4), 11);
    // La luz cae de arriba: el lomo claro y la panza en sombra, a mechones.
    const fur = (x, u, dx, du) => {
        const k = du * 0.9 + dx * 0.25 + (strand(x, u) - 0.5) * 0.7;
        return k > 0.32 ? 'F' : k < -0.5 ? 'k' : 'f';
    };
    // De atrás adelante: las patas del otro lado, la cola, el cuerpo, las patas de
    // este, el faldón de pelo, la cabeza, la trompa y los colmillos.
    leg(M.legs.far[0], gait.far[0], 'k');
    leg(M.legs.far[1], gait.far[1], 'k');
    stroke(M.tail, 1.2, 1.2, 'k');
    for (const e of M.body) ellipse(e, fur);
    const near = (c, u, w) => (u < 1 ? 'k' : c > w - 2 ? 'F' : 'f');
    leg(M.legs.near[0], gait.near[0], near);
    leg(M.legs.near[1], gait.near[1], near);
    for (let x = 3; x < M.head[0][0] - 1; x++) {
        // El faldón cuelga desigual, a mechones.
        const u0 = Math.round(M.skirt + 2.6 * hash(x >> 1, 21));
        for (let u = u0; u < M.skirt + 5; u++) if (s.get(x, u) !== '.' || u > M.skirt + 1) s.put(x, u, hash(x, 23) < 0.4 ? 'k' : 'f');
    }
    for (const e of M.head) ellipse(e, fur);
    ellipse(M.ear, (x, u, dx) => (dx < -0.2 ? 'k' : 'f'));
    const T = M.trunk;
    stroke(act === 'call' || act === 'bye' ? T.up : T.down, T.w0, T.w1, (a) => (a > 0.12 ? 'F' : 'f'));
    if (M.tusk) stroke(M.tusk, M.tuskW + 0.6, M.tuskW - 0.5, 'W');
    s.put(Math.round(M.eye[0]), Math.round(M.eye[1]), 'E');
    return s.rows();
}
