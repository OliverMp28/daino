// El mapa de la Ciudad (T12.3, doc 13): qué hay en la avenida, a qué distancia, y lo que
// pasa allí con la canción.
//
// LA HISTORIA. Aquí los suyos son huesos en un museo:
//
//   al anochecer   la ciudad se enciende. En la vitrina del museo, el esqueleto de uno como
//                  Daino; en un tejado, otro de neón corre sin moverse del sitio;
//   a medianoche   (el clímax) fuegos artificiales, y la vitrina está vacía: el esqueleto
//                  ha bajado y corre por el viaducto a su lado, hasta el alba;
//   al alba        se para, se despide y vuelve a su sitio antes de que abran.
//
// Puro y sin Pixi: las capas (City.js, CityFolk.js, Fireworks.js), la portada y el
// guardián leen lo mismo.

import { trackAt } from '../../scenes/stories/index.js';
import { CITY_INKS, billboard, cinema, flats, museum, park, signHouse, viaduct } from './cityArt.js';
import { CITY_FOLK_INKS, CITY_FOLK_POSES, cityFolkRows } from './cityFolkArt.js';
import { NIGHT_OUT } from './cityHours.js';
import { CITY_LIGHT, cityFolkColors } from './cityLight.js';
import { lane, pieceBook } from './landKit.js';

const LANES = Object.freeze({
    rail: lane({ lift: 0, parallax: 0.075, haze: 0.18, period: 1200, mist: Object.freeze({ amount: 0.3, reach: 80 }), items: [['viaduct', 0]] }),
    avenue: lane({
        lift: 2, parallax: 0.135, haze: 0, period: 6200,
        items: [['museum', 520], ['park', 1000], ['signHouse', 1440], ['flats', 1720], ['billboard', 2160], ['park', 2460], ['cinema', 2920], ['flats', 3180], ['park', 3540], ['museum', 4000], ['signHouse', 4460], ['park', 4760], ['billboard', 5200], ['cinema', 5480], ['flats', 5760]],
    }),
});

const piece = pieceBook('ciudad', {
    viaduct: () => viaduct(600),
    museum: () => museum(3),
    signHouse: () => signHouse(11),
    billboard: () => billboard(23),
    cinema: () => cinema(31),
    flats: () => flats(47),
    park: () => park(5),
});

/** @type {import('./landKit.js').Land} */
export const CITY_LAND = Object.freeze({
    id: 'city',
    lanes: LANES,
    piece,
    inks: CITY_INKS,
    light: CITY_LIGHT,
    reflection: Object.freeze({ inks: 'G', light: Object.freeze(['glow', 0.3]), dark: Object.freeze(['dark', 0.4]) }),
    /** Lo que late con la música son los neones. */
    pulse: 'neon',
    bright: Object.freeze({ stone: 1, glow: 0.95, sign: 0.8, wall: 0.6, brick: 0.55, neon: 0.55, cloth: 0.4, leaf: 0.4, steel: 0.3, dark: 0.02 }),
    deep: 'dark',
});

// ---------- Quién cruza ----------

/** A qué horas pasa el tren y lo que tarda en cruzar. */
const TRAINS = Object.freeze({ at: Object.freeze([19.5, 21.4, 23.1, 26.4, 28.6]), lasts: 0.5 });
/** Dónde va el tren a esa hora (su borde izquierdo), o null si no pasa ninguno. */
function trainAt(hour, W) {
    const k = TRAINS.at.map((h) => (hour - h) / TRAINS.lasts).find((v) => v >= 0 && v < 1);
    return k === undefined ? null : W - (W + 560) * k;
}
/** Lo largo y lo alto del tren, y con cuánta distancia salta el esqueleto a su techo. */
const TRAIN_BODY = Object.freeze({ length: 552, height: 42, leap: 120 });

const RUN = Object.freeze([[24.02, -0.12], [24.5, 0.3], [26, 0.42], [27.6, 0.34], [29.3, 0.46], [36, 0.46]]);

export const CITY_CAST = Object.freeze({
    id: 'cityFolk',
    footing: 'cityRail',
    lift: 126,
    sink: 0,
    inks: CITY_FOLK_INKS,
    rows: cityFolkRows,
    poses: CITY_FOLK_POSES,
    cycles: Object.freeze({ show: 3 }),
    stepS: Object.freeze({ bones: 0.09, train: 1, blimp: 1.1 }),
    colors: cityFolkColors,
    body: 'train',
    reach: 90,
    /** Lo más deprisa que cruza alguien, en unidades por hora: el tren. */
    rush: 6000,
    actors: Object.freeze([
        Object.freeze({
            who: 'train', phase: 0,
            at(hour, W, out) {
                out.x = trainAt(hour, W) ?? -9999;
                out.pose = 'stand';
            },
        }),
        Object.freeze({
            who: 'bones', phase: 0,
            at(hour, W, out) {
                const gone = hour < NIGHT_OUT.from || hour > NIGHT_OUT.to + 0.4;
                out.x = gone ? -9999 : hour > NIGHT_OUT.to ? W * (0.46 - (hour - NIGHT_OUT.to) * 1.6) : trackAt(RUN, hour) * W;
                out.pose = hour < 29.3 || hour > NIGHT_OUT.to ? 'walk' : hour < 29.6 ? 'stand' : 'roar';
                // Si le viene un tren de frente, sigue por el techo.
                const train = gone ? null : trainAt(hour, W);
                if (train === null) return;
                const { length, height, leap } = TRAIN_BODY;
                const inside = Math.min(out.x + 84 - (train - leap), train + length + leap - out.x) / leap;
                const k = Math.max(0, Math.min(1, inside));
                out.hop = height * k + 26 * Math.sin(k * Math.PI);
            },
        }),
    ]),
});

/** El dirigible, por encima de los tejados. */
export const AIRSHIP_CAST = Object.freeze({
    ...CITY_CAST,
    id: 'airship',
    footing: null,
    lift: 424,
    body: 'hull',
    actors: Object.freeze([Object.freeze({
        who: 'blimp', phase: 0,
        at(hour, W, out) {
            const x = trackAt([[18.6, 1.02], [24, -0.24], [24.01, 1.04], [30.6, 0.02], [36, 0.02]], hour);
            out.x = x * W;
            out.up = 424 + 8 * Math.sin(hour * 4);
            out.pose = 'show';
        },
    })]),
});
