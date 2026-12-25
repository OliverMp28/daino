// Las piezas comunes de un PAISAJE de época (T12, doc 13): planos a distintas
// distancias, piezas que se dibujan una vez y su reflejo en el agua.
//
// Un paisaje («land») es un objeto de datos: qué piezas tiene y a qué paso cruzan la
// pantalla (`lanes`), con qué tintas se dibujan (`inks`) y de qué color es cada material
// a cada hora (`light`, landLight.js). La capa que lo pinta (Landscape.js), la portada y
// el guardián de legibilidad (scenes/backdrops.js) leen lo mismo, así que una época
// nueva es un módulo de dibujo, uno de luz y su mapa:
//
//   Era glacial   glacierArt.js · glacierLight.js · glacierPlan.js   (ICE_LAND)
//   Mares piratas pirateArt.js  · pirateLight.js  · piratePlan.js    (PIRATE_LAND)
//   Ciudad        cityArt.js    · cityLight.js    · cityPlan.js      (CITY_LAND)
//   Prehistoria   valleyArt.js  · valleyLight.js  · valleyPlan.js    (VALLEY_LAND)
//
// Puro y sin Pixi.

import { STORY_CELL } from './storyArt.js';
import { hash } from './artKit.js';

/** Unidades de mundo por píxel del arte: media celda, como la isla de One Day. */
export const LAND_CELL = STORY_CELL;

/** Los tonos con que se escribe el arte: el material entero, medio y oscuro. */
export const INK_TONES = Object.freeze({ O: 1, o: 0.65, q: 0.36 });

/**
 * @typedef {object} Lane  Un plano del paisaje.
 * @property {number} lift       Línea de apoyo sobre el suelo, en unidades de mundo (el horizonte, 120).
 * @property {number} parallax   Fracción de la velocidad del mundo a la que corre.
 * @property {{ at: number, piece: string, perHour: number }} [pin]
 *   En vez de correr con el mundo, el plano se coloca por la HORA: el punto señalado de
 *   `piece` (su `focus`) cae en la fracción `at` del ancho de la vista a las 18:00 y se
 *   mueve `perHour` unidades cada hora. Para lo que tiene que estar en su sitio en todos
 *   los intentos (un volcán).
 * @property {number} haze       Cuánto aire hay delante (landLight.js).
 * @property {number} period     Cada cuánto se repite, en unidades de mundo.
 * @property {{ amount: number, reach: number }} mist  Bruma pegada a su línea de apoyo: cuánta y hasta qué altura.
 * @property {{ above: number, hours: ReadonlyArray<readonly [number, number]> }} [yields]
 *   Cede el paso a la historia que se cuenta detrás (clearing.js): a esas horas no saca piezas
 *   que lleguen más arriba de `above`, en unidades sobre el suelo.
 * @property {{ piece: string, by: number, clearOf: (W: number) => number }} [cameo]
 *   En un plano que cede el paso: esa pieza sale una vez a tiempo de haber pasado cuando sean las
 *   `by` (cameo.js).
 * @property {boolean} [reflect] Sus piezas están en el agua: llevan reflejo.
 * @property {ReadonlyArray<readonly [string, number]>} items  [pieza, x de su borde izquierdo].
 */

/** @returns {Lane} */
export function lane(def) {
    return Object.freeze({ parallax: 0, haze: 0, mist: Object.freeze({ amount: 0, reach: 1 }), ...def, items: Object.freeze(def.items.map((i) => Object.freeze(i))) });
}

/**
 * Las piezas de un paisaje por su nombre: cada una se dibuja la primera vez que se pide.
 *
 * @param {string} label
 * @param {Record<string, () => { rows: ReadonlyArray<string>, width: number, height: number }>} makers
 */
export function pieceBook(label, makers) {
    const cache = new Map();
    return (name) => {
        let p = cache.get(name);
        if (p === undefined) {
            const make = makers[name];
            if (make === undefined) throw new Error(`${label}: pieza desconocida "${name}"`);
            p = make();
            cache.set(name, p);
        }
        return p;
    };
}

/** Una pieza terminada (`up` cuenta desde su última fila, la que apoya). */
export const piece = (s, extra = {}) => Object.freeze({ rows: s.rows(), width: s.w, height: s.h, ...extra });

/** Estampa unas filas en una hoja, con su esquina de abajo a la izquierda en (x0, up0). */
export function stamp(s, rows, x0, up0) {
    for (let y = 0; y < rows.length; y++) {
        const up = up0 + rows.length - 1 - y;
        for (let x = 0; x < rows[y].length; x++) if (rows[y][x] !== '.') s.put(x0 + x, up, rows[y][x]);
    }
}

/** Filas de reflejo bajo una pieza que está en el agua. */
const REFLECT_ROWS = 14;
/** Las dos tintas del reflejo, detrás de las del arte: lo claro y lo demás. */
export const REFLECT_INKS = Object.freeze({ 1: 'light', 2: 'dark' });

/**
 * Una pieza con su reflejo: rayas sueltas, más rotas cuanto más lejos de su pie.
 *
 * @param {{ rows: ReadonlyArray<string> }} p
 * @param {string} light  Las tintas que se reflejan claras.
 * @returns {{ rows: ReadonlyArray<string>, base: number }}
 */
export function withReflection(p, light) {
    const H = p.rows.length;
    const out = [...p.rows];
    const n = Math.min(REFLECT_ROWS, Math.max(3, Math.round(H * 0.4)));
    for (let r = 0; r < n; r++) {
        const from = p.rows[H - 1 - Math.min(H - 1, 1 + Math.round(r * (H / n) * 0.7))];
        let row = '';
        for (let x = 0; x < from.length; x++) {
            const ch = from[x];
            const gone = hash(x >> 2, r * 7 + 3) < 0.18 + (r / n) * 0.62;
            row += ch === '.' || gone ? '.' : light.includes(ch) ? '1' : '2';
        }
        out.push(row);
    }
    return { rows: out, base: n };
}
