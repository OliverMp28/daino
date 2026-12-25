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

/** Las de la historia del hielo: la grande acaricia a la cría con la trompa; la cría se cae, y anda cabizbaja. */
export const HERD_POSES = Object.freeze({
    adult: Object.freeze([...MAMMOTH_POSES, 'hug']),
    calf: Object.freeze([...MAMMOTH_POSES, 'sad0', 'sad1', 'sad2', 'sad3', 'down']),
});

/**
 * Los de quien lleva al Dino (T13), solo el adulto: al galope, embistiendo (la cabeza
 * baja y los colmillos por delante) y despidiéndose (al paso, con la trompa en alto).
 */
export const MOUNT_POSES = Object.freeze(['run', 'ram', 'bye'].flatMap((p) => [0, 1, 2, 3].map((k) => `${p}${k}`)));

/** Su lunar, en el anca (la manta le tapa el lomo). */
const MOUNT_SPOT = Object.freeze([7, 20, 2]);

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
        /** Con la cabeza baja y la trompa por delante, hasta la cara de la cría. */
        hug: Object.freeze({
            head: [[29.6, 18.4, 6.3, 7], [28.8, 24.4, 4.2, 3.3]],
            ear: [25.6, 18, 2.3, 3.5],
            eye: [32.6, 19],
            trunk: { down: [[34, 17], [38, 15.4], [41, 12.4], [44, 12.6]], w0: 4.6, w1: 2 },
            tusk: [[33.2, 12.6], [36.4, 8.4], [40, 8], [42.6, 11]],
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
        /** Un lunar claro en el anca: [cx, alto], y su radio. */
        spot: Object.freeze([5, 13, 1.3]),
        /** Cabizbaja: la cabeza por debajo del lomo y la trompa arrastrando. */
        sad: Object.freeze({
            head: [[17.8, 9.6, 4.6, 4.7], [17.2, 13.4, 2.9, 2.2]],
            ear: [15.2, 8.8, 1.6, 2.8],
            eye: [20, 9.4],
            trunk: { down: [[21, 8], [22.8, 5], [23, 2.4], [24.6, 1.2]], w0: 3, w1: 1.5 },
        }),
        /** En el suelo: las patas dobladas y la cabeza en la nieve. */
        down: Object.freeze({
            body: [[9.5, 5.6, 7.8, 5], [12, 6.4, 5.2, 4.6], [4, 5.2, 3.2, 4.2]],
            head: [[18, 6, 4.6, 4.7], [17.4, 9.8, 2.9, 2.2]],
            ear: [15.4, 5.6, 1.7, 2.7],
            eye: [20.4, 5.8],
            trunk: { down: [[21, 4.4], [23, 2], [25, 1], [26, 1.4]], w0: 2.8, w1: 1.5 },
            legs: { near: [4.4, 14], far: [7.4, 16], w: 4, h: 2.4, swing: 0 },
            tail: [[1.4, 7], [0.6, 4.6], [0.8, 2.4]],
            spot: Object.freeze([5, 7, 1.3]),
            skirt: 0.4,
        }),
    }),
});

/**
 * @param {'adult' | 'calf'} who
 * @param {typeof MAMMOTH_POSES[number] | typeof MOUNT_POSES[number] | string} pose  O una de `HERD_POSES`.
 * @returns {ReadonlyArray<string>}
 */
export function mammothRows(who, pose) {
    const act = pose.replace(/\d$/, '');
    const M = { ...SHAPES[who], ...SHAPES[who][act] };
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
    // En rombo, como una estrella pequeña.
    const spot = MOUNT_POSES.includes(pose) ? MOUNT_SPOT : M.spot;
    if (spot) for (let x = -3; x <= 3; x++) for (let u = -3; u <= 3; u++) if (Math.abs(x) + Math.abs(u) <= spot[2]) s.put(spot[0] + x, spot[1] + u, 'W');
    for (const e of M.head) ellipse(e, fur);
    ellipse(M.ear, (x, u, dx) => (dx < -0.2 ? 'k' : 'f'));
    const T = M.trunk;
    stroke(act === 'call' || act === 'bye' ? T.up : T.down, T.w0, T.w1, (a) => (a > 0.12 ? 'F' : 'f'));
    if (M.tusk) stroke(M.tusk, M.tuskW + 0.6, M.tuskW - 0.5, 'W');
    s.put(Math.round(M.eye[0]), Math.round(M.eye[1]), 'E');
    return s.rows();
}
