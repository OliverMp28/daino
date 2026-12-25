// La luz de la Prehistoria (T12.5): de qué color es cada material a cada hora.
//
// De día la selva es verde y la tierra, rojiza; al atardecer todo se va al oro y al
// violeta; de noche manda la lava. Cómo se mezclan las horas y la distancia, en
// landLight.js. Puro y sin Pixi.

import { hexToRgb } from '../../scenes/color.js';
import { EARTH_MIXES, airColor, createLandLight } from './landLight.js';

const VALLEY_MATERIALS = Object.freeze(['leaf', 'leafShade', 'grass', 'grassShade', 'earth', 'earthShade', 'trunk', 'rock', 'rockShade', 'lava', 'shell', 'cloud']);

/** Pleno día. */
const DAY = { elev: 30, leaf: '#4ea243', leafShade: '#216650', grass: '#7cbc44', grassShade: '#42883c', earth: '#a27654', earthShade: '#6c4a3e', trunk: '#a0704a', rock: '#7c86b8', rockShade: '#56609a', lava: '#d2623a', shell: '#fdeed0', cloud: '#f2f3f4' };
/** Última tarde: el verde se dora. */
const LATE = { elev: 16, leaf: '#58a23c', leafShade: '#24644c', grass: '#90ba40', grassShade: '#4a8438', earth: '#ac7650', earthShade: '#70483e', trunk: '#aa7046', rock: '#8282b0', rockShade: '#5a5a92', lava: '#e66c36', shell: '#ffeccc', cloud: '#ffe6c6' };
/** Hora dorada. */
const GOLDEN = { elev: 9, leaf: '#5f9a3a', leafShade: '#235c4a', grass: '#a4b040', grassShade: '#4f7c38', earth: '#aa6a4a', earthShade: '#6a4040', trunk: '#aa6842', rock: '#80709e', rockShade: '#544880', lava: '#ff7c34', shell: '#ffdfb4', cloud: '#ffbc7e' };
/** El sol en el horizonte. */
const SUNSET = { elev: 3.5, leaf: '#4c803e', leafShade: '#1c4a48', grass: '#848e42', grassShade: '#3c623c', earth: '#8c5444', earthShade: '#52323c', trunk: '#8c5240', rock: '#66508a', rockShade: '#40346c', lava: '#ff8436', shell: '#ffc8a0', cloud: '#ff9456' };
/** Hora azul. */
const BLUE = { elev: -4, leaf: '#2c5644', leafShade: '#163442', grass: '#465e46', grassShade: '#224238', earth: '#4e3242', earthShade: '#322038', trunk: '#503342', rock: '#3a305e', rockShade: '#241e48', lava: '#ff8a34', shell: '#b898a8', cloud: '#a4506a' };
/** Noche: la luna en las hojas y la lava encendida. */
const NIGHT = { elev: -18, leaf: '#245848', leafShade: '#0f2832', grass: '#33684c', grassShade: '#173c32', earth: '#3c2e42', earthShade: '#221b2e', trunk: '#43323e', rock: '#2d2a52', rockShade: '#191834', lava: '#ff8a30', shell: '#8e90b4', cloud: '#2e2a50' };
// EL ALBA DE CENIZA (T12.10). Aquí solo amanece después de que caiga la Roca, así que el día no
// vuelve: el verde se apaga, la piedra se tuesta y lo que más brilla es la lava.
/** Primera luz. */
const FIRST_LIGHT = { elev: -10, leaf: '#2c4440', leafShade: '#142630', grass: '#3c5244', grassShade: '#1c3230', earth: '#402e3a', earthShade: '#251c2a', trunk: '#46343c', rock: '#372c44', rockShade: '#201a30', lava: '#ff8a32', shell: '#a48e98', cloud: '#4c323c' };
/** El sol asoma tras el humo. */
const PINK = { elev: -1.5, leaf: '#465444', leafShade: '#202e34', grass: '#5e6448', grassShade: '#303e38', earth: '#5e4448', earthShade: '#3a2a34', trunk: '#64484a', rock: '#554254', rockShade: '#362b40', lava: '#ff8836', shell: '#d6b0a2', cloud: '#85504a' };
/** Un sol rojo que no calienta. */
const SUNRISE = { elev: 4, leaf: '#565e48', leafShade: '#2a3638', grass: '#747052', grassShade: '#3e4640', earth: '#72524c', earthShade: '#48343a', trunk: '#76564c', rock: '#685060', rockShade: '#443448', lava: '#ff8a38', shell: '#e2bca6', cloud: '#9c6054' };
/** Y así se queda. */
const MORNING = { elev: 18, leaf: '#5e654c', leafShade: '#303a3a', grass: '#7e7858', grassShade: '#464c44', earth: '#7c5a50', earthShade: '#503a3e', trunk: '#805e52', rock: '#725868', rockShade: '#4c3a4e', lava: '#fb8638', shell: '#e8c6b0', cloud: '#a86a5c' };

export const VALLEY_LIGHT = createLandLight({
    materials: VALLEY_MATERIALS,
    mixes: { ...EARTH_MIXES, rockLight: ['rock', 'shell', 0.3], cloudShade: ['cloud', 'rock', 0.5] },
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
        // Con la luz del sitio encima: con el alba roja, un blanco frío parecía gris.
        out.kin[c] = out.hide[c] + (KIN_WHITE[c] * (0.35 + 0.65 * tmp.shell[c] / light) * Math.min(1, light * 1.12) - out.hide[c]) * 0.92;
    }
    return out;
}
