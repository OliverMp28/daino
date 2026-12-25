// El mapa de la Ciudad (T12.3; de día y sin esqueletos sueltos desde el T12.8, doc 13): qué
// hay en la avenida, a qué distancia, y lo que pasa allí con la canción.
//
// LA HISTORIA. En la ciudad ya no queda ninguno, pero nadie los ha olvidado:
//
//   de día         el sol en las fachadas, el tren por su viaducto, el esqueleto en la
//                  vitrina del museo y, entre los tejados, un globo enorme que se le parece;
//   al atardecer   la ciudad enciende sus ventanas y, en un tejado, un letrero que corre;
//   con el clímax  cae la noche y hay fuegos artificiales;
//   al alba        se apagan las luces, y la ciudad vuelve a empezar.
//
// (Antes era una noche entera y el esqueleto bajaba de su vitrina a correr: el user no lo
// entendió, y la ciudad le recordaba a Blade Runner. Lo que se cuenta aquí se reconoce solo.)
//
// Puro y sin Pixi: las capas (City.js, CityFolk.js, Fireworks.js), la portada y el
// guardián leen lo mismo.

import { CITY_INKS, billboard, cinema, flats, museum, park, signHouse, viaduct } from './cityArt.js';
import { CITY_FOLK_INKS, CITY_FOLK_POSES, cityFolkRows } from './cityFolkArt.js';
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
    /** Lo que late con la música son los rótulos. */
    pulse: 'neon',
    bright: Object.freeze({ stone: 1, glow: 0.95, sign: 0.8, wall: 0.6, brick: 0.55, neon: 0.55, cloth: 0.4, leaf: 0.4, steel: 0.3, dark: 0.02 }),
    deep: 'dark',
});

// ---------- Quién cruza ----------

/** El tren va a su hora, no a la del cielo: cada cuántos segundos pasa, lo que tarda y cuándo sale el primero. */
const TRAIN = Object.freeze({ everyS: 27, crossS: 6.5, firstS: 5, length: 552 });
/** El globo, llevado por el viento: unidades por segundo, dónde empieza y lo que se mece. */
const DRIFT = Object.freeze({ speed: 9, from: 0.56, length: 236, sway: 7, swayHz: 0.09 });

export const CITY_CAST = Object.freeze({
    id: 'cityFolk',
    footing: 'cityRail',
    lift: 126,
    sink: 0,
    inks: CITY_FOLK_INKS,
    rows: cityFolkRows,
    poses: CITY_FOLK_POSES,
    stepS: Object.freeze({ train: 1, balloon: 1 }),
    caller: Object.freeze({ who: Object.freeze(['train']), mouth: Object.freeze({ train: Object.freeze([-132, 20]) }) }),
    colors: cityFolkColors,
    body: 'train',
    reach: 90,
    actors: Object.freeze([Object.freeze({
        who: 'train', phase: 0,
        at(hour, W, out, t = 0, since = Infinity, nth = 0, called = Infinity) {
            const due = (at) => ((at + TRAIN.everyS - TRAIN.firstS) % TRAIN.everyS) / TRAIN.crossS;
            // Si lo llaman, viene uno: salvo que ya estuviera pasando.
            const k = called < TRAIN.crossS && due(t - called) >= 1 ? called / TRAIN.crossS : due(t);
            out.x = k < 1 ? W - (W + TRAIN.length) * k : -9999;
            out.pose = 'stand';
        },
    })]),
});

/** El globo, por encima de los tejados: sus cuerdas bajan hasta la calle de detrás. */
export const BALLOON_CAST = Object.freeze({
    ...CITY_CAST,
    caller: undefined,
    id: 'balloon',
    footing: null,
    lift: 80,
    greet: Object.freeze({ balloon: Object.freeze({ hop: 26 }) }),
    body: 'belly',
    reach: 398,
    actors: Object.freeze([Object.freeze({
        who: 'balloon', phase: 0,
        at(hour, W, out, t = 0) {
            const span = W + DRIFT.length + 160;
            out.x = ((((W * DRIFT.from + DRIFT.length - t * DRIFT.speed) % span) + span) % span) - DRIFT.length;
            out.up = 80 + DRIFT.sway * Math.sin(t * DRIFT.swayHz * Math.PI * 2);
            out.pose = 'stand';
        },
    })]),
});
