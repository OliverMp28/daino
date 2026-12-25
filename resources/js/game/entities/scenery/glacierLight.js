// La luz de la Era glacial (T12.2): de qué color es cada material a cada hora.
//
// La nieve y el hielo son casi todo lo que se ve, y a cada hora dicen algo distinto: de
// día azules, al atardecer la nieve arde en rosa y el hielo se vuelve violeta, de noche
// la luna. Cómo se mezclan las horas y la distancia, en landLight.js. Puro y sin Pixi.

import { hexToRgb } from '../../scenes/color.js';
import { airColor, createLandLight } from './landLight.js';

/** Materiales del paisaje helado. */
const GLACIER_MATERIALS = Object.freeze(['snow', 'snowShade', 'ice', 'iceMid', 'iceDeep', 'rock', 'pine', 'wood', 'ghost']);

/** Pleno día: hielo azul y nieve con la sombra del cielo. */
const DAY = { elev: 30, snow: '#e4f2ff', snowShade: '#8fbcec', ice: '#7cc8f0', iceMid: '#4ea2dc', iceDeep: '#2f74ba', rock: '#5b84c4', pine: '#23646e', wood: '#6a4a42', ghost: '#1c4a88' };
/** Última tarde: la nieve se entibia. */
const LATE = { elev: 16, snow: '#f8ebe8', snowShade: '#98aae0', ice: '#82bce6', iceMid: '#5590cc', iceDeep: '#3765aa', rock: '#6680bc', pine: '#265c6c', wood: '#6a4840', ghost: '#1f4480' };
/** Hora dorada. */
const GOLDEN = { elev: 9, snow: '#ffdcb8', snowShade: '#ab94cc', ice: '#9c9ed4', iceMid: '#6c78ba', iceDeep: '#465494', rock: '#75699e', pine: '#2f4c66', wood: '#643f3e', ghost: '#2a3a76' };
/** El sol en el horizonte: la nieve arde y la sombra es violeta. */
const SUNSET = { elev: 3.5, snow: '#ffab9c', snowShade: '#8a62a4', ice: '#8068ac', iceMid: '#584c94', iceDeep: '#393270', rock: '#5a4478', pine: '#282c50', wood: '#442a3e', ghost: '#242456' };
/** Hora azul. */
const BLUE = { elev: -4, snow: '#8676b4', snowShade: '#4a4684', ice: '#454f94', iceMid: '#313876', iceDeep: '#202558', rock: '#343260', pine: '#1a2042', wood: '#281e34', ghost: '#151943' };
/** Noche: la nieve guarda la luz de la luna. */
const NIGHT = { elev: -18, snow: '#8eabe0', snowShade: '#41609c', ice: '#3b68ae', iceMid: '#264884', iceDeep: '#152a58', rock: '#24345e', pine: '#10223e', wood: '#1b1e36', ghost: '#0c1a3a' };
/** Primera luz. */
const FIRST_LIGHT = { elev: -10, snow: '#86a4d6', snowShade: '#4060a0', ice: '#3a6cac', iceMid: '#2a528a', iceDeep: '#1b3668', rock: '#2c3e6c', pine: '#152c48', wood: '#21253e', ghost: '#11254c' };
/** Alba rosa. */
const PINK = { elev: -1.5, snow: '#f8b6c6', snowShade: '#7a72b6', ice: '#7088c6', iceMid: '#4a66a8', iceDeep: '#2f4680', rock: '#535c94', pine: '#233c5e', wood: '#44344c', ghost: '#1e3266' };
/** Sale el sol. */
const SUNRISE = { elev: 4, snow: '#fdd6c0', snowShade: '#9a98d4', ice: '#86b2e2', iceMid: '#588cc8', iceDeep: '#385ea2', rock: '#6a78b0', pine: '#2a5870', wood: '#61474e', ghost: '#22427a' };
/** Primera mañana. */
const MORNING = { elev: 14, snow: '#eff0f8', snowShade: '#93ade2', ice: '#80c2ec', iceMid: '#5298d4', iceDeep: '#346cb0', rock: '#6484c0', pine: '#255e6e', wood: '#694a42', ghost: '#1e4684' };

export const GLACIER_LIGHT = createLandLight({
    materials: GLACIER_MATERIALS,
    mixes: { snowDeep: ['snowShade', 'iceMid', 0.6], snowMid: ['snow', 'snowShade', 0.54], iceLight: ['ice', 'snow', 0.5], stone: ['rock', 'snow', 0.36], rockMid: ['rock', 'iceDeep', 0.45] },
    evening: [NIGHT, BLUE, SUNSET, GOLDEN, LATE, DAY],
    dawn: [NIGHT, FIRST_LIGHT, PINK, SUNRISE, MORNING, DAY],
});

/** La manada: silueta violeta; el lomo coge algo de la luz de la nieve (`lit`), y más de noche (`moon`): la cría sola se tiene que ver. */
const HERD_LIGHT = Object.freeze({ haze: 0.12, day: hexToRgb('#3f3580'), low: hexToRgb('#261c4c'), night: hexToRgb('#0e1734'), lit: 0.24, moon: 0.36, tusk: 0.8 });

const tmp = GLACIER_LIGHT.create();
const herdOut = { fur: [0, 0, 0], lit: [0, 0, 0], tusk: [0, 0, 0] };

/** El pelo (y el que da a la luz) y los colmillos de la manada a una hora. */
export function herdColors(state, colors = tmp) {
    const H = HERD_LIGHT;
    GLACIER_LIGHT.colors(state, H.haze, colors);
    const day = Math.max(0, Math.min(1, (state.elev - 2) / 12));
    const dark = Math.max(0, Math.min(1, (-2 - state.elev) / 8));
    const air = airColor(state);
    for (let c = 0; c < 3; c++) {
        const low = H.low[c] + (H.night[c] - H.low[c]) * dark;
        const v = low + (H.day[c] - low) * day;
        herdOut.fur[c] = v + (air[c] - v) * H.haze;
        herdOut.lit[c] = herdOut.fur[c] + (colors.snow[c] - herdOut.fur[c]) * (H.lit + H.moon * dark);
        herdOut.tusk[c] = herdOut.fur[c] + (colors.snow[c] - herdOut.fur[c]) * H.tusk;
    }
    return herdOut;
}
