// El mapa de la Era glacial (T12.2, doc 13): qué hay, a qué distancia y a qué paso
// cruza la pantalla. Las piezas las dibuja glacierArt.js y su luz, glacierLight.js.
//
// PLANOS, de lejos a cerca: los picos, la orilla helada por la que anda la manada
// (los dos apoyados en el horizonte), el mar con sus icebergs y, delante, la costa.
// Cada plano corre a su paso: el Dino recorre un sitio, no pasa delante de un
// decorado quieto. Un plano se repite cada `period` unidades, y los periodos no
// encajan entre sí: la misma combinación no vuelve en toda la canción.
//
// Puro y sin Pixi: la capa, la portada de los niveles y el guardián leen lo mismo.

import { trackAt } from '../../scenes/stories/index.js';
import { GLACIER_INKS, floes, frozenRunner, iceArch, iceCoast, iceShelf, iceberg, peakRange, ribcage } from './glacierArt.js';
import { GLACIER_LIGHT, herdColors } from './glacierLight.js';
import { lane, pieceBook } from './landKit.js';
import { MAMMOTH_INKS, MAMMOTH_POSES, mammothRows } from './mammothArt.js';

/** Los planos (landKit.js explica cada campo). */
const GLACIER_LANES = Object.freeze({
    peaks: lane({ lift: 118, parallax: 0.016, haze: 0.34, period: 1680, mist: { amount: 0.7, reach: 80 }, items: [['peaks', 0]] }),
    shelf: lane({ lift: 112, parallax: 0.03, haze: 0.36, period: 1200, mist: { amount: 0, reach: 1 }, items: [['shelf', 0]] }),
    sea: lane({
        lift: 82, parallax: 0.06, haze: 0.18, period: 4300, mist: { amount: 0.2, reach: 60 }, reflect: true,
        items: [['floesA', 150], ['bergWide', 560], ['arch', 860], ['bergSmall', 1290], ['floesB', 1500], ['bergTall', 1800], ['bergSmall', 2030], ['frozen', 2350], ['floesA', 2660], ['arch', 3000], ['bones', 3460], ['bergWide', 3900]],
    }),
    coast: lane({
        lift: 34, parallax: 0.115, haze: 0, period: 6100, mist: { amount: 0, reach: 1 }, reflect: true,
        items: [['haven', 190], ['floesB', 1080], ['bergSmall', 1500], ['point', 1950], ['floesA', 2560], ['forest', 3100], ['bergWide', 3900], ['floesB', 4300], ['bergSmall', 4800], ['floesA', 5300]],
    }),
});

const glacierPiece = pieceBook('glaciar', {
    peaks: () => peakRange({ width: 840, seed: 5, peaks: [[74, 62, 1.7], [196, 96, 1.75], [306, 52, 1.6], [414, 80, 1.8], [520, 48, 1.6], [628, 108, 1.7], [742, 66, 1.8], [806, 44, 1.5]] }),
    shelf: () => iceShelf(600, 3),
    // El abrigo: tres pinos en la nieve, la meseta con su cueva (y su lumbre) y, delante, una repisa de hielo.
    haven: () => iceCoast({
        width: 334, seed: 7, shelves: [
            { x0: 132, x1: 292, up: 66, field: 15, wall: 'rock', long: 22, tufts: [156, 268], cave: { x: 184, w: 48, h: 36, up: 14 } },
            { x0: 0, x1: 168, up: 44, field: 27, wall: 'rock', long: 26, pines: [[38, 92, 10], [84, 64, 19], [126, 42, 13]], tufts: [62] },
            { x0: 150, x1: 333, up: 14, field: 13, long: 11, shade: 2 },
        ],
    }),
    // Un bosque sobre un banco de hielo.
    forest: () => iceCoast({
        width: 270, seed: 31, shelves: [
            { x0: 34, x1: 232, up: 50, field: 24, wall: 'rock', long: 20, pines: [[62, 58, 19], [92, 88, 12], [130, 62, 18], [160, 78, 9], [198, 48, 16]] },
            { x0: 0, x1: 96, up: 34, field: 17, long: 14, pines: [[24, 46, 9], [66, 34, 6]] },
            { x0: 184, x1: 269, up: 32, field: 15, long: 14, pines: [[236, 40, 7]] },
        ],
    }),
    // Un cabo alto con un pino solo.
    point: () => iceCoast({
        width: 180, seed: 53, shelves: [
            { x0: 44, x1: 142, up: 64, field: 16, wall: 'rock', long: 26, pines: [[104, 56, 8]] },
            { x0: 0, x1: 84, up: 35, field: 15, long: 16, tufts: [30] },
            { x0: 112, x1: 179, up: 33, field: 14, long: 14, pines: [[152, 38, 6]] },
        ],
    }),
    // Un banco bajo con los huesos de algo enorme.
    bones: () => withStamp(iceCoast({ width: 150, seed: 77, shelves: [{ x0: 0, x1: 149, up: 16, field: 13, long: 9, pines: [[126, 34, 7]] }] }), ribcage(), 38, 21),
    arch: () => iceArch({ width: 176, height: 128, seed: 3 }),
    bergWide: () => iceberg({ width: 92, height: 36, tilt: 0.42, seed: 12 }),
    bergTall: () => iceberg({ width: 62, height: 56, tilt: -0.35, seed: 18 }),
    bergSmall: () => iceberg({ width: 40, height: 14, tilt: -0.3, seed: 15 }),
    // Alguien como Daino, que dejó de correr.
    frozen: () => iceberg({ width: 104, height: 62, tilt: 0.18, seed: 21, frozen: frozenRunner() }),
    floesA: () => floes(150, 4),
    floesB: () => floes(110, 9),
});

/** Una pieza con otra encima (`up`: filas sobre el agua). */
function withStamp(base, rows, x0, up0) {
    const height = Math.max(base.height, up0 + rows.length);
    const g = Array.from({ length: height }, (_, y) => (y < height - base.height ? new Array(base.width).fill('.') : [...base.rows[y - (height - base.height)]]));
    rows.forEach((r, j) => [...r].forEach((c, i) => {
        if (c !== '.' && x0 + i < base.width) g[height - up0 - rows.length + j][x0 + i] = c;
    }));
    return Object.freeze({ ...base, height, rows: Object.freeze(g.map((r) => r.join(''))) });
}

/** @type {import('./landKit.js').Land} */
export const ICE_LAND = Object.freeze({
    id: 'glacier',
    lanes: GLACIER_LANES,
    piece: glacierPiece,
    inks: GLACIER_INKS,
    light: GLACIER_LIGHT,
    /** El reflejo en el agua: qué tintas son claras, y cuánto llevan de qué material. */
    reflection: Object.freeze({ inks: 'SmsLIQ', light: Object.freeze(['ice', 0.42]), dark: Object.freeze(['iceDeep', 0.5]) }),
    /** Lo que late con la música (efecto 'ridgePulse'), en vez del filo de las crestas. */
    pulse: 'snow',
    /** Para el guardián: cuánto pesa cada material al buscar la mancha más clara, y el tono de fondo. */
    bright: Object.freeze({ snow: 1, snowMid: 0.72, iceLight: 0.7, snowShade: 0.5, snowDeep: 0.35, ice: 0.5, stone: 0.42, iceMid: 0.3, rock: 0.22, rockMid: 0.18, iceDeep: 0.08, wood: 0.08, pine: 0.08, ghost: 0.05 }),
    deep: 'iceDeep',
});

/**
 * La historia del hielo, para CUALQUIER canción: depende de la hora del cielo, y esa
 * la pone la estructura de la canción (skyClock.js). Sin una palabra:
 *
 *   de día         la manada cruza el horizonte, en la dirección de Daino;
 *   al atardecer   arrecia la nevada y la cría se va quedando atrás;
 *   de noche       la manada ha seguido; la cría anda sola bajo la luna y llama;
 *   al alba        la manada da la vuelta a por ella, y siguen juntos.
 *
 * Pistas `[hora, valor]` en horas continuas (las 5:00 son 29). `x`, en fracción del
 * ancho de la vista; `call` ≥ 0.5, con la trompa en alto; `stop` ≥ 0.5, parada.
 */
const HERD_TRACKS = Object.freeze({
    herdX: Object.freeze([[12.5, 0.5], [17.3, 0.6], [18.6, 0.74], [19.8, 1.02], [20.4, 1.25], [27.1, 1.25], [28.5, 0.85], [30.2, 0.84], [33, 0.9]]),
    herdStop: Object.freeze([[12, 0], [28.5, 0], [28.51, 1], [30.2, 1], [30.21, 0], [36, 0]]),
    /** Cuánto va la cría con la manada (1, pegada a la primera) o por su cuenta (0, en `calfX`). */
    calfWith: Object.freeze([[12, 1], [17.3, 1], [18.8, 0], [29.2, 0], [30.2, 1], [36, 1]]),
    calfX: Object.freeze([[17.3, 0.53], [19.8, 0.56], [24, 0.6], [28.6, 0.64], [29.4, 0.7]]),
    calfStop: Object.freeze([[12, 0], [20.6, 0], [20.61, 1], [21.4, 1], [21.41, 0], [24, 0], [24.01, 1], [25.2, 1], [25.21, 0], [28, 0], [28.01, 1], [28.7, 1], [28.71, 0], [36, 0]]),
    calfCall: Object.freeze([[12, 0], [20.7, 0], [20.71, 1], [21.2, 1], [21.21, 0], [24.1, 0], [24.11, 1], [24.9, 1], [24.91, 0], [28.1, 0], [28.11, 1], [28.6, 1], [28.61, 0], [36, 0]]),
    /** La que manda contesta: cuando la cría la ve al alba. */
    herdCall: Object.freeze([[12, 0], [28.65, 0], [28.66, 1], [29.4, 1], [29.41, 0], [36, 0]]),
});

/** A cuánta distancia de la primera va cada una y, entre la primera y la segunda, la cría. */
const HERD_DX = Object.freeze([0, -152, -262]);
const CALF_DX = -58;

const T = HERD_TRACKS;
const adult = (k, phase) => Object.freeze({
    who: 'adult', phase,
    at(hour, W, out) {
        out.x = trackAt(T.herdX, hour) * W + HERD_DX[k];
        out.pose = k === 0 && trackAt(T.herdCall, hour) >= 0.5 ? 'call' : trackAt(T.herdStop, hour) >= 0.5 ? 'stand' : 'walk';
    },
});

/** Quién anda por la orilla (Wanderers.js), de atrás adelante: la primera, delante de las que la siguen. */
export const ICE_HERD = Object.freeze({
    id: 'mammoth',
    footing: 'iceShelf',
    lift: GLACIER_LANES.shelf.lift,
    /** Los pies, en la nieve de la orilla. */
    sink: 2,
    inks: MAMMOTH_INKS,
    rows: mammothRows,
    poses: Object.freeze({ adult: MAMMOTH_POSES, calf: MAMMOTH_POSES }),
    /** Segundos por fotograma del paso: los grandes andan despacio; la cría, a pasitos. */
    stepS: Object.freeze({ adult: 0.3, calf: 0.2 }),
    /** Con la trompa en alto, uno detrás de otro; la cría, además, brinca. */
    greet: Object.freeze({ adult: Object.freeze({ pose: 'call' }), calf: Object.freeze({ pose: 'call', hop: 9 }) }),
    colors: (state) => herdColors(state),
    /** Para el guardián: su parte más clara que es masa y hasta dónde llegan. */
    body: 'lit',
    reach: 80,
    actors: Object.freeze([
        adult(2, 0.61), adult(1, 0.33), adult(0, 0),
        Object.freeze({
            who: 'calf', phase: 0.4,
            at(hour, W, out) {
                const own = trackAt(T.calfX, hour) * W;
                out.x = own + (trackAt(T.herdX, hour) * W + CALF_DX - own) * trackAt(T.calfWith, hour);
                out.pose = trackAt(T.calfCall, hour) >= 0.5 ? 'call' : trackAt(T.calfStop, hour) >= 0.5 ? 'stand' : 'walk';
            },
        }),
    ]),
});

/** Lumbre de la cueva: se enciende al anochecer (elevación del sol, en grados) y tiembla. */
export const HEARTH = Object.freeze({ onAtElev: 3, fullAtElev: -4, color: 0xff8a3c, wall: 0.8, halo: 0.2, frameS: 0.13 });
