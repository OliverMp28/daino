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
import { GLACIER_INKS, floes, frozenRunner, iceArch, iceCliff, iceShelf, iceberg, peakRange, ribcage } from './glacierArt.js';
import { GLACIER_LIGHT, herdColors } from './glacierLight.js';
import { lane, pieceBook } from './landKit.js';
import { MAMMOTH_INKS, MAMMOTH_POSES, mammothRows } from './mammothArt.js';

/** Los planos (landKit.js explica cada campo). */
const GLACIER_LANES = Object.freeze({
    peaks: lane({ lift: 118, parallax: 0.016, haze: 0.55, period: 1680, mist: { amount: 0.75, reach: 90 }, items: [['peaks', 0]] }),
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
    peaks: () => peakRange({ width: 840, seed: 5, peaks: [[60, 58, 0.95], [172, 82, 1.0], [246, 46, 0.8], [330, 70, 0.9], [420, 52, 0.85], [512, 92, 1.05], [600, 54, 0.8], [690, 74, 0.95], [780, 48, 0.8]] }),
    shelf: () => iceShelf(600, 3),
    // El abrigo: tres pinos, el acantilado y una cueva con lumbre.
    haven: () => iceCliff({ width: 262, seed: 7, steps: [[104, 42], [222, 68], [261, 18]], pines: [[20, 44], [48, 62], [77, 38], [128, 24]], cave: { x: 136, w: 44, h: 36 }, shadeBelow: 32 }),
    // Un bosque sobre un banco de hielo bajo.
    forest: () => iceCliff({ width: 220, seed: 31, steps: [[58, 34], [150, 46], [219, 33]], pines: [[18, 34], [40, 52], [66, 42], [92, 64], [120, 48], [146, 36], [176, 28]], icicle: 10 }),
    // Un cabo pelado.
    point: () => iceCliff({ width: 150, seed: 53, steps: [[36, 33], [104, 62], [149, 36]], pines: [[24, 30], [128, 40]] }),
    // Un banco bajo con los huesos de algo enorme.
    bones: () => withStamp(iceCliff({ width: 130, seed: 77, steps: [[129, 20]], pines: [[108, 28]], icicle: 7 }), ribcage(), 34, 17),
    arch: () => iceArch({ width: 150, height: 104, seed: 3 }),
    bergWide: () => iceberg({ width: 84, height: 34, tilt: 0.45, seed: 12 }),
    bergTall: () => iceberg({ width: 58, height: 52, tilt: -0.35, seed: 18 }),
    bergSmall: () => iceberg({ width: 38, height: 13, tilt: -0.3, seed: 15 }),
    // Alguien como Daino, que dejó de correr.
    frozen: () => iceberg({ width: 98, height: 60, tilt: 0.18, seed: 21, frozen: frozenRunner() }),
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
    reflection: Object.freeze({ inks: 'SsI', light: Object.freeze(['ice', 0.42]), dark: Object.freeze(['iceDeep', 0.5]) }),
    /** Lo que late con la música (efecto 'ridgePulse'), en vez del filo de las crestas. */
    pulse: 'snow',
    /** Para el guardián: cuánto pesa cada material al buscar la mancha más clara, y el tono de fondo. */
    bright: Object.freeze({ snow: 1, snowShade: 0.5, ice: 0.42, iceMid: 0.2, rock: 0.2, iceDeep: 0.08, wood: 0.08, pine: 0.08, ghost: 0.05 }),
    deep: 'iceDeep',
});

/**
 * La historia del hielo, para CUALQUIER canción: depende de la hora del cielo, y esa
 * la pone la estructura de la canción (skyClock.js). Sin una palabra:
 *
 *   de día         la manada cruza el horizonte, en la dirección de Daino;
 *   al atardecer   arrecia la nevada y la cría se va quedando atrás;
 *   de noche       la manada ha seguido; la cría anda sola bajo la luna y llama;
 *   al alba        la manada ha vuelto a por ella, y siguen juntos.
 *
 * Pistas `[hora, valor]` en horas continuas (las 5:00 son 29). `x`, en fracción del
 * ancho de la vista; `call` ≥ 0.5, con la trompa en alto; `stop` ≥ 0.5, parada.
 */
const HERD_TRACKS = Object.freeze({
    herdX: Object.freeze([[12.5, 0.5], [17.3, 0.6], [18.6, 0.74], [19.8, 1.02], [20.4, 1.25], [27.2, 1.25], [28.6, 0.96], [29.4, 0.84], [31, 0.8], [33, 0.86]]),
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
