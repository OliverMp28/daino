// La historia de la Tormenta (T12.3, doc 13): una de las montañas no es una montaña.
//
//   por la tarde   un monte más, con sus pinos, detrás de la cordillera;
//   al anochecer   de debajo asoma una cabeza y se abre un ojo;
//   el clímax      con la tormenta se levanta. Lo que tronaba eran sus pasos: anda toda
//                  la noche en la misma dirección que Daino, y una vez baja la cabeza
//                  para mirarlo;
//   al alba        se echa, y vuelve a ser un monte.
//
// Puro y sin Pixi: la capa (Titan.js), la portada y el guardián leen lo mismo.

import { trackAt } from '../../scenes/stories/index.js';
import { LAND_CELL } from './landKit.js';
import { TITAN_INKS, TITAN_LEGS, TITAN_POSES, titanRows } from './titanArt.js';
import { titanColors } from './titanLight.js';

/** Echado, sus patas quedan bajo tierra y la cordillera le tapa el borde de la concha. */
const DOWN = -TITAN_LEGS * LAND_CELL + 18;
const UP = Object.freeze([[19.4, DOWN], [20.1, 16], [28.5, 16], [29.4, DOWN]]);
const X = Object.freeze([[13, 0.44], [19.5, 0.4], [23, 0.46], [28.5, 0.52], [36, 0.52]]);

export const TITAN_CAST = Object.freeze({
    id: 'titan',
    footing: null,
    lift: 16,
    sink: 0,
    inks: TITAN_INKS,
    rows: titanRows,
    poses: TITAN_POSES,
    stepS: Object.freeze({ titan: 0.62 }),
    colors: titanColors,
    caller: Object.freeze({ who: Object.freeze(['titan']), pose: 'look', mouth: Object.freeze({ titan: Object.freeze([92, 62]) }) }),
    body: 'lit',
    reach: 252,
    actors: Object.freeze([Object.freeze({
        who: 'titan', phase: 0,
        at(hour, W, out) {
            out.x = trackAt(X, hour) * W;
            out.up = trackAt(UP, hour);
            out.pose = hour < 18.7 || hour > 29.5 ? 'sleep'
                : hour < 19.5 || hour > 29 ? 'peek'
                    : hour < 20.1 || hour > 28.5 ? 'stand'
                        : hour > 23.2 && hour < 24.4 ? 'look' : 'walk';
        },
    })]),
});
