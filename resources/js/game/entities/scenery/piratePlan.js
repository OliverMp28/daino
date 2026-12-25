// El mapa de los Mares piratas (T12.4, doc 13): qué hay en la costa, a qué distancia y a
// qué paso cruza la pantalla; y lo que pasa allí con la canción.
//
// LA HISTORIA. Barcos que se van con el sol y un faro encendido por si vuelven:
//
//   de día         una ballena respira junto a los bancos de arena y un galeón leva anclas;
//   al atardecer   las orcas saltan y el galeón se va, hasta hundirse en el sol;
//   el clímax      del agua sale otro barco, que no debería estar ahí: el errante, con las
//                  velas hechas jirones y un farol en cada tronera. Navega con Daino toda
//                  la noche, y la ballena salta bajo la luna;
//   al alba        el errante vuelve al fondo. El galeón regresa.
//
// Puro y sin Pixi: las capas (Cove.js, SeaFolk.js), la portada y el guardián leen lo mismo.

import { FAR_CALL } from './voice.js';
import { trackAt } from '../../scenes/stories/index.js';
import { earthBank } from './earthArt.js';
import { lane, pieceBook } from './landKit.js';
import { PIRATE_INKS, dock, fort, sandbar, skullRock, wreck } from './pirateArt.js';
import { PIRATE_LIGHT, fleetColors, seaLifeColors } from './pirateLight.js';
import { BREACH, FLEET_INKS, FLEET_POSES, SEA_LIFE_INKS, SEA_LIFE_POSES, fleetRows, seaLifeRows } from './seaLifeArt.js';

const LANES = Object.freeze({
    reef: lane({
        lift: 82, parallax: 0.055, haze: 0.14, period: 5000, mist: { amount: 0.12, reach: 50 }, reflect: true,
        items: [['barTwins', 60], ['wreck', 700], ['barLow', 1260], ['barTall', 1640], ['barChest', 2180], ['barLow', 2560], ['wreck', 3000], ['barTwins', 3560], ['barLow', 4140], ['barTall', 4460]],
    }),
    cove: lane({
        lift: 32, parallax: 0.115, haze: 0, period: 7200, reflect: true,
        items: [['skull', 50], ['barLow', 760], ['dock', 1240], ['cliff', 1880], ['barChest', 2640], ['fort', 3260], ['barLow', 4060], ['dock', 4600], ['barTwins', 5260], ['cape', 5860], ['barChest', 6560]],
    }),
});

const piece = pieceBook('cala', {
    skull: () => skullRock(5),
    wreck: () => wreck(3),
    fort: () => fort(9),
    dock: () => dock(4),
    cliff: () => earthBank({ width: 244, seed: 17, steps: [[82, 40], [176, 56], [243, 22]], palms: [{ x: 50, h: 58, lean: 8, reach: 38 }, { x: 146, h: 40, lean: -6, reach: 30 }, { x: 214, h: 34, lean: 6, reach: 25 }], ferns: [[18, 13], [92, 14], [186, 12]] }),
    cape: () => earthBank({ width: 196, seed: 37, steps: [[60, 26], [140, 46], [195, 24]], palms: [{ x: 34, h: 44, lean: -6, reach: 30 }, { x: 112, h: 56, lean: 7, reach: 36 }], ferns: [[66, 14], [158, 13]] }),
    barLow: () => sandbar({ width: 92, height: 6, seed: 8, ferns: [[34, 8], [56, 10]] }),
    barTall: () => sandbar({ width: 96, height: 9, seed: 21, palms: [{ x: 44, h: 42, lean: 7, reach: 29 }], ferns: [[66, 9]] }),
    barTwins: () => sandbar({ width: 124, height: 10, seed: 4, palms: [{ x: 44, h: 40, lean: 8, reach: 28 }, { x: 72, h: 28, lean: -5, reach: 22 }], ferns: [[94, 9]] }),
    barChest: () => sandbar({ width: 104, height: 9, seed: 13, palms: [{ x: 30, h: 34, lean: -6, reach: 26 }], chest: 66 }),
});

/** @type {import('./landKit.js').Land} */
export const PIRATE_LAND = Object.freeze({
    id: 'cove',
    lanes: LANES,
    piece,
    inks: PIRATE_INKS,
    light: PIRATE_LIGHT,
    reflection: Object.freeze({ inks: 'LPlGEMTSRWC', light: Object.freeze(['earth', 0.28]), dark: Object.freeze(['rockShade', 0.42]) }),
    /** Lo que late con la música es el oro. */
    pulse: 'gold',
    bright: Object.freeze({ shell: 1, grassLight: 0.7, leafLight: 0.56, earthMid: 0.4, cloth: 0.86, gold: 0.8, grass: 0.62, earth: 0.52, rock: 0.5, leaf: 0.46, trunk: 0.38, wood: 0.3, grassShade: 0.3, earthShade: 0.3, rockShade: 0.2, leafShade: 0.16, dark: 0.02 }),
    deep: 'leafShade',
});

// ---------- Los barcos, en el horizonte ----------

/** La línea de flotación de los barcos: justo tras la línea del mar, que los tapa al hundirse. */
const AFLOAT = 118;

const SHIPS = Object.freeze({
    galleon: Object.freeze({ x: Object.freeze([[12.5, 0.55], [16.6, 0.575], [18.5, 0.77], [19, 0.79]]), sink: Object.freeze([[18.45, 0], [18.95, 84]]) }),
    ghost: Object.freeze({ x: Object.freeze([[19.5, 0.2], [28.8, 0.72]]), sink: Object.freeze([[19.5, 160], [20.25, 0], [27.8, 0], [28.8, 160]]) }),
    homeward: Object.freeze({ x: Object.freeze([[29.2, 0.9], [31.4, 0.66]]), sink: Object.freeze([[29.2, 84], [29.75, 0]]) }),
});
const ship = (who, from, to, pose) => Object.freeze({
    who, phase: 0,
    at(hour, W, out) {
        const { x, sink } = SHIPS[who];
        out.x = hour >= from && hour <= to ? trackAt(x, hour) * W : -9999;
        out.up = AFLOAT - trackAt(sink, hour);
        out.pose = pose;
    },
});
const gull = (phase, up) => Object.freeze({
    who: 'gull', phase,
    at(hour, W, out) {
        // De día y desde el alba; de noche duermen.
        const out0 = (hour > 12 && hour < 18.6) || hour > 29.4;
        out.x = out0 ? (((hour * 0.42 + phase) % 1.24) - 0.12) * W : -9999;
        out.up = up + 12 * Math.sin(hour * 9 + phase * 7);
        out.pose = 'walk';
    },
});

export const FLEET_CAST = Object.freeze({
    id: 'fleet',
    footing: null,
    lift: AFLOAT,
    sink: 0,
    inks: FLEET_INKS,
    rows: fleetRows,
    poses: FLEET_POSES,
    /** Posturas que son una animación: cuántos fotogramas tienen. */
    cycles: Object.freeze({ haunt: 2 }),
    stepS: Object.freeze({ galleon: 1, homeward: 1, ghost: 0.55, gull: 0.18 }),
    greet: Object.freeze({ galleon: Object.freeze({ hop: 6 }), homeward: Object.freeze({ hop: 6 }), ghost: Object.freeze({ hop: 6 }), gull: Object.freeze({ hop: 24 }) }),
    colors: fleetColors,
    body: (state) => (state.elev < -6 ? 'ghostSail' : 'sail'),
    reach: 150,
    actors: Object.freeze([gull(0, 470), gull(0.46, 440), gull(0.53, 456), gull(0.9, 486), ship('galleon', 0, 19, 'stand'), ship('ghost', 19.5, 28.8, 'haunt'), ship('homeward', 29.2, 40, 'stand')]),
});

// ---------- Lo que vive en el agua ----------

/** Un salto de la ballena: entre dos horas, sus fotogramas en orden. */
function breach(hour, from, lasts, out) {
    const k = (hour - from) / lasts;
    if (!(k >= 0 && k < 1)) return false;
    out.pose = BREACH[Math.floor(k * BREACH.length)];
    return true;
}

const whale = (x, up, days, jumps) => Object.freeze({
    who: 'whale', phase: 0,
    at(hour, W, out) {
        out.x = trackAt(x, hour) * W;
        out.up = up;
        out.pose = 'gone';
        for (const [from, lasts] of jumps) if (breach(hour, from, lasts, out)) return;
        if (!days.some(([a, b]) => hour >= a && hour < b)) return;
        // Respira, asoma el lomo y se sumerge con la cola en alto.
        const k = (hour * 1.9) % 1;
        out.pose = k < 0.34 ? 'walk' : k < 0.5 ? 'blow' : k < 0.72 ? 'walk' : k < 0.84 ? 'tail' : 'gone';
    },
});
const orca = (dx, phase, up) => Object.freeze({
    who: 'orca', phase,
    at(hour, W, out) {
        const here = hour > 17.3 && hour < 19.3;
        out.x = here ? trackAt([[17.3, 0.18], [19.3, 0.7]], hour) * W + dx : -9999;
        const k = (hour * 7 + phase) % 1;
        const air = k < 0.34 ? Math.sin((k / 0.34) * Math.PI) : 0;
        out.pose = k < 0.34 ? 'leap' : k < 0.42 || k > 0.92 ? 'under' : 'walk';
        out.up = up + 26 * air;
    },
});

/** La que salta cuando se la despierta (T15.3): cada vez, en otro sitio del mar. */
const ANSWER = Object.freeze({ lastsS: 2.1, at: Object.freeze([0.42, 0.66, 0.3, 0.56]), callAt: 0.36 });
const answeringWhale = Object.freeze({
    who: 'whale', phase: 0,
    at(hour, W, out, t = 0, since = Infinity, nth = 0, called = Infinity) {
        out.x = -9999;
        out.up = 90;
        out.pose = 'gone';
        // Para la llamada (T18) sale despacio, y con la primera luz está en lo más alto.
        if (breach(called, FAR_CALL.aheadS - 1.1, ANSWER.lastsS * 1.5, out)) out.x = W * ANSWER.callAt;
        else if (breach(since, 0, ANSWER.lastsS, out)) out.x = W * ANSWER.at[nth % ANSWER.at.length];
    },
});

const SEA_LIFE = Object.freeze({
    footing: null,
    lift: 60,
    sink: 0,
    inks: SEA_LIFE_INKS,
    rows: seaLifeRows,
    poses: SEA_LIFE_POSES,
    cycles: Object.freeze({ blow: 2 }),
    stepS: Object.freeze({ whale: 0.5, orca: 0.34, gull: 0.18 }),
    caller: Object.freeze({ who: Object.freeze(['whale']), mouth: Object.freeze({ whale: Object.freeze([6, 34]) }) }),
    colors: seaLifeColors,
    body: 'back',
    reach: 110,
});

/** En la Costa: la ballena de la tarde, las orcas del ocaso y los saltos bajo la luna. */
export const COAST_SEA_LIFE = Object.freeze({
    ...SEA_LIFE,
    id: 'seaLife',
    actors: Object.freeze([
        whale(Object.freeze([[12.5, 0.34], [17.2, 0.5], [20, 0.5], [20.01, 0.4], [28, 0.56], [36, 0.62]]), 92, [[12.5, 17.2], [29.6, 40]], [[21.4, 0.42], [24.2, 0.42], [26.6, 0.42]]),
        orca(0, 0, 88), orca(-104, 0.36, 94), orca(-176, 0.7, 84),
        answeringWhale,
    ]),
});

/** En One Day, casi nada: es una despedida. Un soplo por la tarde y un salto en mitad de los diez años. */
export const ONE_DAY_SEA_LIFE = Object.freeze({
    ...SEA_LIFE,
    id: 'seaLife',
    actors: Object.freeze([
        whale(Object.freeze([[12.5, 0.66], [17.6, 0.7], [20, 0.7], [20.01, 0.62], [36, 0.68]]), 72, [[16.9, 17.6], [31.1, 40]], [[22.6, 0.6], [25.8, 0.6]]),
    ]),
});
