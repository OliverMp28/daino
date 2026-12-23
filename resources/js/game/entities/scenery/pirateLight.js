// La luz de los Mares piratas (T12.4): de qué color es cada material a cada hora.
//
// De día, arena clara, piedra malva y palmeras sobre un mar turquesa; al atardecer, todo rosa y oro; de
// noche, la luna en la arena y las antorchas. Cómo se mezclan las horas y la distancia,
// en landLight.js. Puro y sin Pixi.

import { hexToRgb } from '../../scenes/color.js';
import { EARTH_MIXES, airColor, createLandLight } from './landLight.js';

const PIRATE_MATERIALS = Object.freeze(['leaf', 'leafShade', 'grass', 'grassShade', 'earth', 'earthShade', 'trunk', 'rock', 'rockShade', 'shell', 'wood', 'cloth', 'gold', 'dark']);

/** Pleno día. */
const DAY = { elev: 30, leaf: '#4fae52', leafShade: '#23704c', grass: '#8ac84e', grassShade: '#4f9244', earth: '#b4a2a8', earthShade: '#7e7088', trunk: '#a87848', rock: '#a09aa8', rockShade: '#6c6884', shell: '#ffe6b4', wood: '#9c663e', cloth: '#e6dcc8', gold: '#ffcc3c', dark: '#1c1830' };
/** Última tarde. */
const LATE = { elev: 16, leaf: '#5eac4c', leafShade: '#286a48', grass: '#9cc44c', grassShade: '#5c8c40', earth: '#bea4a4', earthShade: '#847088', trunk: '#b07844', rock: '#aa9a9e', rockShade: '#706480', shell: '#ffe2a8', wood: '#a4683c', cloth: '#eedcbc', gold: '#ffc83a', dark: '#1e172e' };
/** Hora dorada. */
const GOLDEN = { elev: 9, leaf: '#749c48', leafShade: '#2f5e48', grass: '#b6ac4c', grassShade: '#6c7a40', earth: '#c6989a', earthShade: '#80607c', trunk: '#b46c42', rock: '#b08c92', rockShade: '#6c5478', shell: '#ffcfb0', wood: '#a86038', cloth: '#f4cca0', gold: '#ffc038', dark: '#201430' };
/** El sol en el mar. */
const SUNSET = { elev: 3.5, leaf: '#54704a', leafShade: '#24444a', grass: '#94844e', grassShade: '#4c5a44', earth: '#a27088', earthShade: '#5c3f68', trunk: '#905444', rock: '#8a6482', rockShade: '#4c3864', shell: '#f8a8a4', wood: '#804640', cloth: '#e09c98', gold: '#ffa840', dark: '#1a1030' };
/** Hora azul. */
const BLUE = { elev: -4, leaf: '#2c4c4a', leafShade: '#16303e', grass: '#46584a', grassShade: '#263c3e', earth: '#544268', earthShade: '#30254a', trunk: '#4c3044', rock: '#463a62', rockShade: '#281f46', shell: '#a07a94', wood: '#45283c', cloth: '#806484', gold: '#d08848', dark: '#100c24' };
/** Noche de luna. */
const NIGHT = { elev: -18, leaf: '#1c4048', leafShade: '#0c222e', grass: '#2c5650', grassShade: '#152f36', earth: '#3a4062', earthShade: '#1e2342', trunk: '#352c42', rock: '#343c60', rockShade: '#1b2040', shell: '#8a94bc', wood: '#2e2538', cloth: '#6a74a0', gold: '#a88c58', dark: '#080a1a' };
/** Primera luz. */
const FIRST_LIGHT = { elev: -10, leaf: '#204a54', leafShade: '#10283a', grass: '#315e58', grassShade: '#18363e', earth: '#444c72', earthShade: '#262c50', trunk: '#3e344c', rock: '#3e4870', rockShade: '#21284c', shell: '#98a0c8', wood: '#362c44', cloth: '#7680aa', gold: '#b09460', dark: '#0a0d20' };
/** Alba rosa. */
const PINK = { elev: -1.5, leaf: '#447458', leafShade: '#1f464c', grass: '#7c8e5a', grassShade: '#3e624a', earth: '#927a98', earthShade: '#544a74', trunk: '#805a56', rock: '#806c92', rockShade: '#4a4270', shell: '#ffc4b0', wood: '#704844', cloth: '#dcb0b4', gold: '#f0b458', dark: '#141230' };
/** Sale el sol. */
const SUNRISE = { elev: 4, leaf: '#549c54', leafShade: '#266050', grass: '#98b254', grassShade: '#507e48', earth: '#b094a4', earthShade: '#6e5e80', trunk: '#a06e4c', rock: '#9c8ca6', rockShade: '#605880', shell: '#ffdcb0', wood: '#8e5c40', cloth: '#ecccb8', gold: '#ffc44c', dark: '#1a1630' };
/** Primera mañana. */
const MORNING = { ...DAY, elev: 14, leaf: '#56ae52', grass: '#94c850', earth: '#baa6a8', trunk: '#ac7a4a', shell: '#ffe8bc', cloth: '#ece0c8' };

export const PIRATE_LIGHT = createLandLight({
    materials: PIRATE_MATERIALS,
    mixes: EARTH_MIXES,
    evening: [NIGHT, BLUE, SUNSET, GOLDEN, LATE, DAY],
    dawn: [NIGHT, FIRST_LIGHT, PINK, SUNRISE, MORNING, DAY],
});

const tmp = PIRATE_LIGHT.create();
const mix = (a, b, k, out) => {
    for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k;
    return out;
};
const ramp = (v, from, to) => Math.max(0, Math.min(1, (v - from) / (to - from)));

/** El errante: la misma luz verde toda la noche, venga de donde venga. */
const GHOST = Object.freeze({ sail: hexToRgb('#6fe6bf'), hull: hexToRgb('#28686c'), light: hexToRgb('#d4ffc4') });
const fleet = { sail: [0, 0, 0], hull: [0, 0, 0], window: [0, 0, 0], ghostSail: [0, 0, 0], ghostHull: [0, 0, 0], ghostLight: [0, 0, 0], gull: [0, 0, 0] };

/** Los barcos del horizonte y las gaviotas, a una hora. */
export function fleetColors(state) {
    PIRATE_LIGHT.colors(state, 0.1, tmp);
    const air = airColor(state);
    mix(tmp.cloth, air, 0.06, fleet.sail);
    mix(tmp.wood, tmp.dark, 0.45, fleet.hull);
    // Las ventanas de popa se encienden con la noche.
    mix(fleet.hull, tmp.gold, 1 - ramp(state.elev, -3, 4), fleet.window);
    mix(tmp.cloth, [1, 1, 1], 0.4 * ramp(state.elev, -6, 10), fleet.gull);
    mix(GHOST.sail, air, 0.1, fleet.ghostSail);
    mix(GHOST.hull, air, 0.14, fleet.ghostHull);
    mix(GHOST.light, air, 0.04, fleet.ghostLight);
    return fleet;
}

const HIDE = Object.freeze({ day: hexToRgb('#27466e'), low: hexToRgb('#33245a'), night: hexToRgb('#13203e') });
const life = { back: [0, 0, 0], belly: [0, 0, 0], foam: [0, 0, 0], gull: [0, 0, 0] };

/** La ballena y las orcas: el lomo oscuro, la panza a la luz y la espuma del color de las crestas. */
export function seaLifeColors(state) {
    PIRATE_LIGHT.colors(state, 0.1, tmp);
    mix(HIDE.night, HIDE.low, ramp(state.elev, -10, 0), life.back);
    mix(life.back, HIDE.day, ramp(state.elev, 2, 14), life.back);
    mix(life.back, tmp.cloth, 0.8, life.belly);
    mix(tmp.cloth, [1, 1, 1], 0.5 * ramp(state.elev, -12, 10), life.foam);
    return life;
}
