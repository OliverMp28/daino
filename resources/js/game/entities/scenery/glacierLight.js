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
const DAY = { elev: 30, snow: '#d4e8fb', snowShade: '#86aadf', ice: '#55a9dc', iceMid: '#2f7dbd', iceDeep: '#1c5190', rock: '#566a98', pine: '#1c5663', wood: '#5c4038', ghost: '#143c78' };
/** Última tarde: la nieve se entibia. */
const LATE = { elev: 16, snow: '#f2e4e2', snowShade: '#8f9fd6', ice: '#5c9fd3', iceMid: '#3672b4', iceDeep: '#234a88', rock: '#58649a', pine: '#205063', wood: '#5e403c', ghost: '#17386f' };
/** Hora dorada. */
const GOLDEN = { elev: 9, snow: '#ffd2a8', snowShade: '#9a86c0', ice: '#7f8cc4', iceMid: '#4f62a4', iceDeep: '#2f3f7c', rock: '#5d5586', pine: '#2b4560', wood: '#5a3a3c', ghost: '#233066' };
/** El sol en el horizonte: la nieve arde y la sombra es violeta. */
const SUNSET = { elev: 3.5, snow: '#ff9f94', snowShade: '#7c5a9c', ice: '#6a5aa0', iceMid: '#463f84', iceDeep: '#2c2a62', rock: '#4a3a68', pine: '#24284a', wood: '#40263c', ghost: '#1f1f50' };
/** Hora azul. */
const BLUE = { elev: -4, snow: '#7a6aa8', snowShade: '#443f78', ice: '#3b4484', iceMid: '#292f66', iceDeep: '#1b1f4a', rock: '#2c2a50', pine: '#171c3a', wood: '#241a30', ghost: '#12153a' };
/** Noche: la nieve guarda la luz de la luna. */
const NIGHT = { elev: -18, snow: '#839fd6', snowShade: '#3c548a', ice: '#33589a', iceMid: '#1f3a72', iceDeep: '#101f45', rock: '#1c2748', pine: '#0e1c34', wood: '#171a30', ghost: '#0a1632' };
/** Primera luz. */
const FIRST_LIGHT = { elev: -10, snow: '#7a96ca', snowShade: '#3a5490', ice: '#2f5c98', iceMid: '#214378', iceDeep: '#152b57', rock: '#24325a', pine: '#12263f', wood: '#1d2138', ghost: '#0e1f42' };
/** Alba rosa. */
const PINK = { elev: -1.5, snow: '#f0a8bc', snowShade: '#6c64a8', ice: '#5a74b4', iceMid: '#3a5294', iceDeep: '#24366e', rock: '#454a7e', pine: '#1e3354', wood: '#3c2e46', ghost: '#182a5a' };
/** Sale el sol. */
const SUNRISE = { elev: 4, snow: '#ffd0b8', snowShade: '#8a86c8', ice: '#6a9ad0', iceMid: '#4272b2', iceDeep: '#28488a', rock: '#5a6096', pine: '#244c66', wood: '#573e48', ghost: '#1b386e' };
/** Primera mañana. */
const MORNING = { elev: 14, snow: '#f6ecec', snowShade: '#8ea4da', ice: '#5ca4d8', iceMid: '#3478b8', iceDeep: '#204e8c', rock: '#586898', pine: '#1e5264', wood: '#5c403e', ghost: '#163a72' };

export const GLACIER_LIGHT = createLandLight({
    materials: GLACIER_MATERIALS,
    evening: [NIGHT, BLUE, SUNSET, GOLDEN, LATE, DAY],
    dawn: [NIGHT, FIRST_LIGHT, PINK, SUNRISE, MORNING, DAY],
});

/** La manada: silueta violeta; el lomo coge algo de la luz de la nieve (`lit`). */
const HERD_LIGHT = Object.freeze({ haze: 0.12, day: hexToRgb('#3f3580'), low: hexToRgb('#261c4c'), night: hexToRgb('#0e1734'), lit: 0.24, tusk: 0.8 });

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
        herdOut.lit[c] = herdOut.fur[c] + (colors.snow[c] - herdOut.fur[c]) * H.lit;
        herdOut.tusk[c] = herdOut.fur[c] + (colors.snow[c] - herdOut.fur[c]) * H.tusk;
    }
    return herdOut;
}
