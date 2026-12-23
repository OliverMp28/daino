// La luz de la Prehistoria (T12.5): de qué color es cada material a cada hora.
//
// De día la selva es verde y la tierra, rojiza; al atardecer todo se va al oro y al
// violeta; de noche manda la lava. Cómo se mezclan las horas y la distancia, en
// landLight.js. Puro y sin Pixi.

import { hexToRgb } from '../../scenes/color.js';
import { airColor, createLandLight } from './landLight.js';

const VALLEY_MATERIALS = Object.freeze(['leaf', 'leafShade', 'grass', 'grassShade', 'earth', 'earthShade', 'trunk', 'rock', 'rockShade', 'lava', 'shell']);

/** Pleno día. */
const DAY = { elev: 30, leaf: '#58a84e', leafShade: '#2c6e4c', grass: '#7fbd4c', grassShade: '#4a8c42', earth: '#a87350', earthShade: '#7c5040', trunk: '#a9774a', rock: '#7d84b0', rockShade: '#575c92', lava: '#c2603c', shell: '#fdeed0' };
/** Última tarde: el verde se dora. */
const LATE = { elev: 16, leaf: '#66a648', leafShade: '#32694a', grass: '#93b84a', grassShade: '#56863e', earth: '#b0744a', earthShade: '#7e4e40', trunk: '#b07848', rock: '#8a80aa', rockShade: '#5c548a', lava: '#dd6a38', shell: '#ffeccc' };
/** Hora dorada. */
const GOLDEN = { elev: 9, leaf: '#7c9c46', leafShade: '#38604a', grass: '#b0aa4c', grassShade: '#667a40', earth: '#b46c48', earthShade: '#7a4642', trunk: '#b47044', rock: '#8e6e98', rockShade: '#574478', lava: '#ff7c34', shell: '#ffdfb4' };
/** El sol en el horizonte. */
const SUNSET = { elev: 3.5, leaf: '#5f7c48', leafShade: '#2c4a48', grass: '#9a8a4c', grassShade: '#50603e', earth: '#9a5646', earthShade: '#603644', trunk: '#9a5a44', rock: '#704a7e', rockShade: '#422c60', lava: '#ff8436', shell: '#ffc8a0' };
/** Hora azul. */
const BLUE = { elev: -4, leaf: '#335248', leafShade: '#1c3242', grass: '#4c5c48', grassShade: '#2a403c', earth: '#553444', earthShade: '#37223a', trunk: '#573744', rock: '#3c2c5a', rockShade: '#241b44', lava: '#ff8a34', shell: '#b898a8' };
/** Noche: la luna en las hojas y la lava encendida. */
const NIGHT = { elev: -18, leaf: '#24504c', leafShade: '#10262f', grass: '#31604c', grassShade: '#183832', earth: '#3c2c40', earthShade: '#22192c', trunk: '#43303e', rock: '#2b2548', rockShade: '#17142e', lava: '#ff8a30', shell: '#8e90b4' };
/** Primera luz. */
const FIRST_LIGHT = { elev: -10, leaf: '#24505a', leafShade: '#122c3c', grass: '#346256', grassShade: '#1a3a40', earth: '#433450', earthShade: '#271f3a', trunk: '#4a384a', rock: '#352f5c', rockShade: '#1e1b3e', lava: '#f07a34', shell: '#98a0c4' };
/** Alba rosa. */
const PINK = { elev: -1.5, leaf: '#4a7a60', leafShade: '#23484e', grass: '#7a9258', grassShade: '#3e6448', earth: '#8a5a5c', earthShade: '#553a4e', trunk: '#8c6054', rock: '#6a5684', rockShade: '#423864', lava: '#e06c3c', shell: '#ffd0c0' };
/** Sale el sol. */
const SUNRISE = { elev: 4, leaf: '#5c9858', leafShade: '#2c6052', grass: '#94ae54', grassShade: '#4f7c46', earth: '#a66c50', earthShade: '#704a48', trunk: '#a87050', rock: '#8678a4', rockShade: '#565084', lava: '#cc6440', shell: '#ffe4c8' };
/** Primera mañana. */
const MORNING = { elev: 14, leaf: '#60aa52', leafShade: '#2e6c4e', grass: '#8abc50', grassShade: '#4e8c44', earth: '#ac7450', earthShade: '#7c5042', trunk: '#ac784c', rock: '#8086b0', rockShade: '#585c90', lava: '#c2603c', shell: '#fff0d6' };

export const VALLEY_LIGHT = createLandLight({
    materials: VALLEY_MATERIALS,
    evening: [NIGHT, BLUE, SUNSET, GOLDEN, LATE, DAY],
    dawn: [NIGHT, FIRST_LIGHT, PINK, SUNRISE, MORNING, DAY],
});

/** Los dinosaurios del fondo: siluetas con aire delante; el lomo coge algo de luz. */
const HIDE = Object.freeze({ haze: 0.14, day: hexToRgb('#474a78'), low: hexToRgb('#36264c'), night: hexToRgb('#11142c'), lit: 0.3 });
/** Los que son como Daino son blancos como él, con la luz que haya. */
const KIN_WHITE = Object.freeze([0.96, 0.97, 1]);
const tmp = VALLEY_LIGHT.create();
const out = { hide: [0, 0, 0], lit: [0, 0, 0], horn: [0, 0, 0], kin: [0, 0, 0] };

/** Colores de la piel, los cuernos y los que son como Daino, a una hora. */
export function dinosaurColors(state) {
    VALLEY_LIGHT.colors(state, HIDE.haze, tmp);
    const day = Math.max(0, Math.min(1, (state.elev - 2) / 12));
    const dark = Math.max(0, Math.min(1, (-2 - state.elev) / 8));
    const air = airColor(state);
    const light = Math.max(...tmp.shell);
    for (let c = 0; c < 3; c++) {
        const low = HIDE.low[c] + (HIDE.night[c] - HIDE.low[c]) * dark;
        const v = low + (HIDE.day[c] - low) * day;
        out.hide[c] = v + (air[c] - v) * HIDE.haze;
        out.lit[c] = out.hide[c] + (tmp.rock[c] - out.hide[c]) * HIDE.lit * 1.6;
        out.horn[c] = out.hide[c] + (tmp.shell[c] - out.hide[c]) * 0.7;
        out.kin[c] = out.hide[c] + (KIN_WHITE[c] * light - out.hide[c]) * 0.9;
    }
    return out;
}
