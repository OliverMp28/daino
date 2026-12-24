// El mapa de la Prehistoria (T12.5, doc 13): el valle de Daino. Qué hay, a qué
// distancia y a qué paso cruza la pantalla; y lo que pasa allí esa noche.
//
// LA HISTORIA. Aquí empezó todo: es la noche que cayó la Gran Roca. La canción la vuelve
// a contar con la hora del cielo, sin una palabra:
//
//   de día         los cuellilargos comen a la orilla y el volcán humea;
//   al atardecer   una luz crece en el cielo y todos levantan la cabeza;
//   el clímax      la Roca cae detrás de los montes, el volcán estalla y todo el mundo
//                  echa a correr en la misma dirección que Daino;
//   al alba        ha corrido la noche entera. Al otro lado lo están esperando.
//
// Puro y sin Pixi: las capas (Valley.js, Dinosaurs.js, Rock.js), la portada y el guardián
// leen lo mismo.

import { trackAt } from '../../scenes/stories/index.js';
import { DINOSAUR_INKS, DINOSAUR_POSES, dinosaurRows } from './dinosaurArt.js';
import { earthBank, islet } from './earthArt.js';
import { lane, pieceBook } from './landKit.js';
import { VALLEY_INKS, canopy, grassShore, lilies, volcanoRange } from './valleyArt.js';
import { VALLEY_LIGHT, dinosaurColors } from './valleyLight.js';

const LANES = Object.freeze({
    // Los montes no corren con el mundo: el volcán tiene que estar en su sitio cuando
    // estalla, en todos los intentos.
    range: lane({ lift: 116, haze: 0.28, period: 1600, pin: { piece: 'range', at: 0.64, perHour: -9 }, mist: { amount: 0.7, reach: 80 }, items: [['range', 0]] }),
    jungle: lane({ lift: 110, parallax: 0.02, haze: 0.3, period: 1280, mist: { amount: 0.4, reach: 44 }, items: [['canopy', 0]] }),
    shore: lane({ lift: 112, parallax: 0.03, haze: 0.24, period: 1200, items: [['shore', 0]] }),
    lagoon: lane({
        lift: 80, parallax: 0.06, haze: 0.14, period: 4500, mist: { amount: 0.16, reach: 60 }, reflect: true,
        items: [['padsA', 120], ['isletTall', 620], ['padsB', 980], ['isletLow', 1360], ['padsA', 1720], ['isletPair', 2180], ['padsB', 2620], ['isletTall', 3060], ['padsA', 3420], ['isletLow', 3960]],
    }),
    bank: lane({
        lift: 32, parallax: 0.115, haze: 0, period: 6300, reflect: true,
        items: [['cliff', 60], ['padsA', 800], ['ferns', 1240], ['padsB', 1760], ['grove', 2200], ['padsA', 2860], ['nest', 3300], ['padsB', 3900], ['cape', 4300], ['padsA', 4980], ['ferns', 5440]],
    }),
});

const piece = pieceBook('valle', {
    range: () => volcanoRange({ width: 800, seed: 5, hills: [[52, 42, 110], [168, 62, 120], [266, 36, 84], [508, 40, 92], [606, 58, 116], [716, 36, 90]], volcano: { x: 380, h: 104, half: 150, mouth: 12 }, clouds: [[96, 96, 40], [226, 80, 34], [300, 116, 26], [486, 84, 38], [566, 104, 24], [668, 88, 44], [762, 114, 28]] }),
    canopy: () => canopy(640, 3),
    shore: () => grassShore(600, 3),
    // El acantilado de las palmeras grandes.
    cliff: () => earthBank({ width: 252, seed: 7, steps: [[74, 42], [196, 58], [251, 19]], palms: [{ x: 42, h: 66, lean: 8, reach: 42 }, { x: 96, h: 38, lean: -5, reach: 30 }], ferns: [[16, 18], [72, 15], [132, 16], [216, 14]], bushes: [[8, 13], [64, 15], [118, 14], [150, 17], [184, 12], [206, 9]] }),
    grove: () => earthBank({ width: 214, seed: 31, steps: [[60, 26], [150, 38], [213, 24]], palms: [{ x: 30, h: 48, lean: -6, reach: 32 }, { x: 88, h: 70, lean: 7, reach: 42 }, { x: 156, h: 44, lean: 5, reach: 30 }], ferns: [[56, 16], [120, 17], [188, 14]], bushes: [[12, 11], [52, 13], [70, 16], [108, 12], [138, 15], [172, 11]] }),
    // Los huevos que alguien dejó.
    nest: () => earthBank({ width: 176, seed: 53, steps: [[48, 22], [130, 34], [175, 18]], palms: [{ x: 26, h: 40, lean: 6, reach: 28 }], ferns: [[52, 14], [146, 16]], bushes: [[12, 10], [44, 12], [66, 9], [136, 13], [160, 10]], nest: 96 }),
    cape: () => earthBank({ width: 190, seed: 77, steps: [[50, 30], [120, 54], [189, 30]], palms: [{ x: 132, h: 52, lean: -8, reach: 34 }], ferns: [[24, 16], [76, 15], [170, 14]], bushes: [[14, 11], [58, 13], [84, 16], [116, 12], [162, 10]] }),
    ferns: () => earthBank({ width: 130, seed: 91, steps: [[129, 16]], palms: [{ x: 96, h: 32, lean: 4, reach: 24 }], ferns: [[20, 17], [46, 21], [72, 16], [116, 13]], bushes: [[12, 9], [34, 12], [60, 14], [84, 10], [110, 11]] }),
    isletTall: () => islet({ width: 82, height: 12, seed: 4, palms: [{ x: 38, h: 38, lean: 6, reach: 27 }], ferns: [[62, 11], [16, 10]], bushes: [[24, 8], [54, 9]] }),
    isletPair: () => islet({ width: 100, height: 12, seed: 14, palms: [{ x: 32, h: 34, lean: -5, reach: 24 }, { x: 64, h: 27, lean: 5, reach: 21 }], ferns: [[84, 10]], bushes: [[16, 7], [48, 9], [76, 8]] }),
    isletLow: () => islet({ width: 60, height: 8, seed: 24, ferns: [[36, 13]], bushes: [[14, 7], [28, 9], [46, 8]] }),
    padsA: () => lilies(150, 4),
    padsB: () => lilies(110, 9),
});

/** @type {import('./landKit.js').Land} */
export const VALLEY_LAND = Object.freeze({
    id: 'valley',
    lanes: LANES,
    piece,
    inks: VALLEY_INKS,
    light: VALLEY_LIGHT,
    reflection: Object.freeze({ inks: 'LPlGEMTSR', light: Object.freeze(['leaf', 0.3]), dark: Object.freeze(['leafShade', 0.5]) }),
    /** Lo que late con la música es la lava. */
    pulse: 'lava',
    bright: Object.freeze({ cloud: 1, cloudShade: 0.7, shell: 1, grassLight: 0.7, leafLight: 0.6, earthMid: 0.3, rockLight: 0.5, grass: 0.62, earth: 0.4, leaf: 0.5, rock: 0.4, trunk: 0.38, grassShade: 0.3, lava: 0.3, earthShade: 0.2, rockShade: 0.2, leafShade: 0.16 }),
    deep: 'leafShade',
});

/** Cuánto arde el volcán, por la hora: humea de día y estalla cuando cae la Roca. */
export const ERUPTION = Object.freeze([[12, 0.05], [17.25, 0.1], [18.85, 0.28], [19.52, 0.34], [19.75, 1], [26, 0.75], [28.5, 0.35], [30.6, 0.08]]);

/**
 * La Gran Roca. `path`: por dónde cae, en fracción del ancho y del alto del cielo (1, el
 * horizonte); `along`: por dónde va a cada hora; `size`: su radio, en píxeles del arte.
 * `glow`: el resplandor que queda donde cayó. Un solo destello, que se apaga despacio.
 */
export const ROCK = Object.freeze({
    path: Object.freeze({ from: Object.freeze([0.62, 0.13]), to: Object.freeze([0.15, 1.06]), sag: 0.16 }),
    along: Object.freeze([[14.6, 0], [17.25, 0.14], [18.85, 0.4], [19.25, 0.58], [19.5, 1]]),
    size: Object.freeze([[14.6, 1.4], [17.25, 2.4], [18.85, 5], [19.5, 10]]),
    glow: Object.freeze([[19.46, 0], [19.56, 1], [19.95, 0.62], [21.5, 0.36], [27, 0.2], [29, 0]]),
});

// ---------- Quién anda por la orilla ----------

const T = Object.freeze({
    giants: Object.freeze([[12.5, 0.32], [15.2, 0.4], [17.4, 0.45], [19.52, 0.46], [21.8, 1.3], [27, 1.3], [27.01, -0.25], [28.4, -0.25], [30.2, 0.36], [36, 0.36]]),
    horned: Object.freeze([[12.5, 0.8], [19.55, 0.78], [20.3, 1.12], [20.9, 1.12], [20.91, -0.2], [25, 1.12], [36, 1.12]]),
    flyerA: Object.freeze([[12.8, -0.06], [17.6, 1.08], [19.5, 1.08], [19.51, -0.08], [20.8, 1.1], [36, 1.1]]),
    flyerB: Object.freeze([[14.8, -0.06], [19.2, 1.08], [19.6, 1.08], [19.61, -0.1], [21, 1.1], [36, 1.1]]),
    // A la derecha: una canción sin alba propia la ve tras superar el nivel, junto al panel.
    kin: Object.freeze([[28.8, 1.08], [29.9, 0.74], [36, 0.74]]),
});

/** Los cuellilargos: comen, miran al cielo cuando la Roca se acerca y echan a correr. */
const giant = (who, dx, phase, restless) => Object.freeze({
    who, phase,
    at(hour, W, out) {
        out.x = trackAt(T.giants, hour) * W + dx;
        if (hour < 15.2) out.pose = 'walk';
        else if (hour < 18.35 + restless) out.pose = Math.floor(hour * 2.2 + phase * 5) % 3 === 0 ? 'stand' : 'graze';
        else if (hour < 19.52) out.pose = 'look';
        else if (hour < 21.8) out.pose = 'run';
        else if (hour < 30.2) out.pose = 'walk';
        else out.pose = phase > 0.3 ? 'graze' : 'stand';
    },
});
const horned = (dx, phase) => Object.freeze({
    who: 'horned', phase,
    at(hour, W, out) {
        out.x = trackAt(T.horned, hour) * W + dx;
        out.pose = hour < 19.55 ? 'stand' : 'run';
    },
});
const flyer = (track, dx, up, phase) => Object.freeze({
    who: 'flyer', phase,
    at(hour, W, out) {
        out.x = trackAt(track, hour) * W + dx;
        out.up = up + 14 * Math.sin(hour * 5 + phase * 6);
        out.pose = 'walk';
    },
});
/** Los suyos: llegan corriendo a su encuentro, y uno no puede esperar quieto. */
const kin = (dx, phase, glad) => Object.freeze({
    who: 'kin', phase,
    at(hour, W, out) {
        out.x = trackAt(T.kin, hour - Math.max(0, dx) * 0.0012) * W + dx;
        const here = hour >= 29.95 + Math.max(0, dx) * 0.0012;
        const beat = (hour * (glad ? 15 : 9) + phase) % 1;
        const high = here && hour < 34 ? Math.max(0, Math.sin(Math.min(1, beat / 0.55) * Math.PI)) * (glad ? 26 : 9) : 0;
        out.hop = high;
        out.pose = !here ? 'walk' : high > 2 ? 'jump' : 'stand';
    },
});

/** Las siluetas del valle (Wanderers.js), de atrás adelante. */
export const VALLEY_CAST = Object.freeze({
    id: 'dinosaur',
    footing: 'valleyShore',
    lift: LANES.shore.lift,
    sink: 2,
    inks: DINOSAUR_INKS,
    rows: dinosaurRows,
    poses: DINOSAUR_POSES,
    stepS: Object.freeze({ giant: 0.34, young: 0.24, horned: 0.24, flyer: 0.16, kin: 0.1 }),
    greet: Object.freeze({
        giant: Object.freeze({ pose: 'look' }), young: Object.freeze({ pose: 'look', hop: 7 }), horned: Object.freeze({ hop: 8 }),
        flyer: Object.freeze({ hop: 26 }), kin: Object.freeze({ hop: 16 }),
    }),
    /** Los suyos vienen a su encuentro: están dibujados mirando a la izquierda. */
    faces: Object.freeze({ kin: -1 }),
    colors: dinosaurColors,
    body: 'lit',
    reach: 130,
    actors: Object.freeze([
        flyer(T.flyerA, 0, 486, 0), flyer(T.flyerB, -70, 452, 0.4), flyer(T.flyerB, -150, 500, 0.7),
        giant('giant', -196, 0.4, 0.12), giant('giant', 0, 0, 0),
        giant('young', -84, 0.6, 0.2),
        horned(0, 0), horned(-128, 0.5),
        kin(104, 0.3, false), kin(48, 0.62, false), kin(0, 0, true),
    ]),
});
