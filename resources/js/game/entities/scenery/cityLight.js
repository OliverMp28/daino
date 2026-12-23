// La luz de la Ciudad (T12.3; con día desde el T12.8): de qué color es cada material a
// cada hora.
//
// De día, fachadas crema y ladrillo al sol; al atardecer se doran; de noche mandan las
// ventanas, cálidas, sobre un azul de verano: una ciudad en la que apetece estar, no una
// de neón y lluvia. Cómo se mezclan las horas y la distancia, en landLight.js. Puro y sin
// Pixi.

import { createLandLight } from './landLight.js';

const CITY_MATERIALS = Object.freeze(['wall', 'brick', 'stone', 'steel', 'leaf', 'glow', 'neon', 'sign', 'cloth', 'dark']);

/** Pleno día: `glow` es el cielo en los cristales. */
const DAY = { elev: 30, wall: '#d2c2a6', brick: '#c97e60', stone: '#e6dcc6', steel: '#8592b0', leaf: '#5cab4a', glow: '#b4dcf2', neon: '#e2745c', sign: '#4fb0b4', cloth: '#d9524a', dark: '#323a58' };
const LATE = { elev: 16, wall: '#dcc09a', brick: '#cc7a58', stone: '#f0dcba', steel: '#848cac', leaf: '#66aa46', glow: '#cfe0e6', neon: '#e8765a', sign: '#55b0b0', cloth: '#d95048', dark: '#30365a' };
const GOLDEN = { elev: 8, wall: '#cda184', brick: '#b96a4e', stone: '#ecc49a', steel: '#74759a', leaf: '#6c9844', glow: '#ffdb9c', neon: '#ee7a58', sign: '#5cb0ac', cloth: '#cf4c46', dark: '#2a2a4c' };
/** El sol acaba de ponerse. */
const DUSK = { elev: -1.5, wall: '#7c6480', brick: '#8a4e50', stone: '#a88a90', steel: '#4c4d76', leaf: '#43664c', glow: '#ffd084', neon: '#ff8260', sign: '#6ccac4', cloth: '#a63e48', dark: '#1b1c3a' };
const BLUE = { elev: -9, wall: '#4e5078', brick: '#684454', stone: '#787a98', steel: '#363e64', leaf: '#2c5046', glow: '#ffce7a', neon: '#ff8058', sign: '#60c2c0', cloth: '#86384c', dark: '#111630' };
/** Noche cerrada. */
const NIGHT = { elev: -30, wall: '#3e446c', brick: '#583c4a', stone: '#646a8e', steel: '#2c3456', leaf: '#23473f', glow: '#ffca70', neon: '#ff7a50', sign: '#54b8b8', cloth: '#723044', dark: '#0c1126' };
const FIRST_LIGHT = { elev: -9, wall: '#50547c', brick: '#684858', stone: '#7e80a0', steel: '#3a4268', leaf: '#2e5248', glow: '#fccc80', neon: '#f87c5a', sign: '#62bcbc', cloth: '#84384c', dark: '#131832' };
const PINK = { elev: -1.5, wall: '#a48a98', brick: '#a4665e', stone: '#ccaaa2', steel: '#5e648a', leaf: '#4c7a5a', glow: '#f2c698', neon: '#e0745e', sign: '#64aeb2', cloth: '#b84a4e', dark: '#20264a' };
const SUNRISE = { elev: 5, wall: '#ceb4a2', brick: '#bd765e', stone: '#ead0b6', steel: '#7680a2', leaf: '#5c9850', glow: '#d2d4d8', neon: '#dc745e', sign: '#58acb0', cloth: '#cc4e4a', dark: '#2a3154' };

export const CITY_LIGHT = createLandLight({
    materials: CITY_MATERIALS,
    evening: [NIGHT, BLUE, DUSK, GOLDEN, LATE, DAY],
    dawn: [NIGHT, FIRST_LIGHT, PINK, SUNRISE, DAY],
});

const tmp = CITY_LIGHT.create();
const folk = Object.fromEntries(['bone', 'train', 'pane', 'belly', 'skin', 'skinShade', 'skinDeep', 'scarf', 'line'].map((m) => [m, [0, 0, 0]]));
const mix = (a, b, k, out) => {
    for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k;
    return out;
};
const BONE = [0.94, 0.95, 0.88];
const WHITE = [1, 1, 1];
/** La tela del globo. */
const SKIN = [0.36, 0.76, 0.5];
const BELLY = [0.72, 0.9, 0.56];

/** El esqueleto, el tren y el globo, a una hora. */
export function cityFolkColors(state) {
    CITY_LIGHT.colors(state, 0.06, tmp);
    // El hueso guarda su blanco de noche: es a quien hay que ver.
    mix(tmp.stone, BONE, 0.88, folk.bone);
    mix(tmp.stone, tmp.steel, 0.35, folk.train);
    mix(tmp.glow, tmp.glow, 0, folk.pane);
    // La tela del globo a la luz de la hora: de noche le llega la de la calle.
    mix(tmp.stone, WHITE, 0.3, folk.line);
    for (let i = 0; i < 3; i++) {
        folk.skin[i] = SKIN[i] * folk.line[i];
        folk.belly[i] = BELLY[i] * folk.line[i];
    }
    mix(folk.skin, tmp.dark, 0.24, folk.skinShade);
    mix(folk.skin, tmp.dark, 0.44, folk.skinDeep);
    mix(tmp.cloth, tmp.cloth, 0, folk.scarf);
    mix(tmp.dark, tmp.steel, 0.12, folk.line);
    return folk;
}
