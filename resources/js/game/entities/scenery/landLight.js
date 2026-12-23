// La luz de un PAISAJE de época (T12): de qué color es cada material a cada hora.
//
// La isla de One Day saca sus colores del cielo con una mezcla por material; en un
// paisaje entero cada hora dice algo distinto (la nieve arde al atardecer, la selva se
// apaga antes que el cielo). Por eso son fotogramas clave por ELEVACIÓN DEL SOL, como
// las paletas del cielo (scenes/palettes.js), con su tarde y su alba.
//
// La distancia se pinta con aire: cada plano se mezcla con el color del horizonte.
// Puro y sin Pixi: lo usan la capa, la portada y el guardián de legibilidad.

import { hexToRgb, oklabToRgb, rgbToOklab } from '../../scenes/color.js';

/** Los medios tonos de la tierra y las plantas (earthArt.js), para `mixes`. */
export const EARTH_MIXES = Object.freeze({ leafLight: ['leaf', 'shell', 0.26], grassLight: ['grass', 'shell', 0.24], earthMid: ['earth', 'earthShade', 0.5] });

const lab = [0, 0, 0];
const airLab = [0, 0, 0];
const air = [0, 0, 0];

/** El aire: el cielo a ras del horizonte, con su neblina. */
export function airColor(state) {
    const k = Math.min(1, state.sky.haze[3] * 1.2);
    for (let c = 0; c < 3; c++) air[c] = state.sky.horizon[c] + (state.sky.haze[c] - state.sky.horizon[c]) * k;
    return air;
}

/**
 * @param {object} def
 * @param {ReadonlyArray<string>} def.materials
 * @param {ReadonlyArray<object>} def.evening  Fotogramas `{ elev, [material]: '#rrggbb' }` con el sol bajando.
 * @param {ReadonlyArray<object>} def.dawn     Y subiendo.
 * @param {Record<string, readonly [string, string, number]>} [def.mixes]
 *   Medios tonos: [material, material, cuánto del segundo]. No se escriben hora a hora.
 */
export function createLandLight({ materials: written, evening, dawn, mixes = {} }) {
    const materials = Object.freeze([...written, ...Object.keys(mixes)]);
    const labOf = (k, m) => {
        if (mixes[m] !== undefined) {
            const [a, b, t] = mixes[m];
            const from = labOf(k, a);
            return labOf(k, b).map((v, c) => from[c] + (v - from[c]) * t);
        }
        if (typeof k[m] !== 'string') throw new Error(`paisaje: falta el color de "${m}" a ${k.elev}°`);
        return [...rgbToOklab(hexToRgb(k[m]))];
    };
    const compile = (keys) => keys.map((k) => ({
        elev: k.elev,
        lab: materials.map((m) => labOf(k, m)),
    })).sort((a, b) => a.elev - b.elev);
    const EVENING = compile(evening);
    const DAWN = compile(dawn);
    return Object.freeze({
        materials,
        /** Contenedor reutilizable de los colores del paisaje. */
        create: () => Object.fromEntries(materials.map((m) => [m, [0, 0, 0]])),
        /**
         * Colores de los materiales con el cielo de una hora, a una distancia.
         *
         * @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state
         * @param {number} haze   Cuánto aire hay delante, [0,1].
         * @param {Record<string, number[]>} out
         */
        colors(state, haze, out) {
            const keys = state.rising ? DAWN : EVENING;
            let i = 0;
            while (i < keys.length - 2 && state.elev > keys[i + 1].elev) i++;
            const a = keys[i];
            const b = keys[i + 1];
            const t = Math.max(0, Math.min(1, (state.elev - a.elev) / (b.elev - a.elev)));
            const cloudy = state.arc.overcast;
            rgbToOklab(airColor(state), airLab);
            // Con el cielo cerrado la distancia se nota antes, también en lo cercano.
            const k = Math.min(0.92, haze + (0.06 + haze * 0.35) * cloudy);
            for (let m = 0; m < materials.length; m++) {
                for (let c = 0; c < 3; c++) {
                    const v = a.lab[m][c] + (b.lab[m][c] - a.lab[m][c]) * t;
                    lab[c] = v + (airLab[c] - v) * k;
                }
                lab[0] *= 1 - 0.12 * cloudy;
                oklabToRgb(lab, out[materials[m]]);
            }
            return out;
        },
    });
}

const mist = { color: [0, 0, 0], amount: 0 };

/**
 * La bruma pegada a la línea de apoyo de un plano (más con el cielo cerrado).
 * @param {{ amount: number }} cfg
 */
export function landMist(state, cfg) {
    airColor(state);
    for (let c = 0; c < 3; c++) mist.color[c] = air[c];
    mist.amount = Math.min(0.9, cfg.amount * (1 + 0.6 * state.arc.overcast));
    return mist;
}
