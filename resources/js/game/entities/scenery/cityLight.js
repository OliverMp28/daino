// La luz de la Ciudad (T12.3): de qué color es cada material a cada hora.
//
// Su canción es una noche entera (ciclo `nocturne`): fachadas violeta con la hora azul,
// casi negras a medianoche —lo que manda son las ventanas y los neones— y rosadas al
// alba, cuando las luces se apagan. Cómo se mezclan las horas y la distancia, en
// landLight.js. Puro y sin Pixi.

import { createLandLight } from './landLight.js';

const CITY_MATERIALS = Object.freeze(['wall', 'brick', 'stone', 'steel', 'leaf', 'glow', 'neon', 'sign', 'cloth', 'dark']);

/** Pleno día (solo en el panel dev: su canción empieza al anochecer). */
const DAY = { elev: 30, wall: '#9c98c8', brick: '#c07c70', stone: '#d8d0dc', steel: '#6c70a0', leaf: '#4f9a60', glow: '#94b8dc', neon: '#c8688c', sign: '#6cb4c8', cloth: '#d85c80', dark: '#262044' };
const GOLDEN = { elev: 8, wall: '#a486b0', brick: '#b86c68', stone: '#dcb8b8', steel: '#645c90', leaf: '#5c8c58', glow: '#e8c08c', neon: '#dc6890', sign: '#74b8c4', cloth: '#d85c78', dark: '#241c40' };
/** El sol acaba de ponerse: así empieza. */
const DUSK = { elev: -1.5, wall: '#765a98', brick: '#94506e', stone: '#a88cb4', steel: '#4c4680', leaf: '#3e6a60', glow: '#ffcc7c', neon: '#ff5c9c', sign: '#74e4f4', cloth: '#b8446c', dark: '#18123a' };
const BLUE = { elev: -9, wall: '#544888', brick: '#743e66', stone: '#8078ac', steel: '#383868', leaf: '#2c5458', glow: '#ffcc74', neon: '#ff549c', sign: '#66e4fc', cloth: '#983860', dark: '#110d2e' };
/** Medianoche. */
const NIGHT = { elev: -30, wall: '#423c74', brick: '#5e345a', stone: '#6a6898', steel: '#2e3058', leaf: '#22464e', glow: '#ffc868', neon: '#ff4c98', sign: '#58e0ff', cloth: '#7e3054', dark: '#0c0a24' };
const FIRST_LIGHT = { elev: -9, wall: '#544c84', brick: '#6e4068', stone: '#807ca8', steel: '#3a3c68', leaf: '#2c5458', glow: '#fcc878', neon: '#f8549a', sign: '#66d8f4', cloth: '#8c3c60', dark: '#121030' };
const PINK = { elev: -1.5, wall: '#8a70a0', brick: '#985c74', stone: '#b89cb8', steel: '#5a5484', leaf: '#4a7466', glow: '#ecbc98', neon: '#d8608c', sign: '#80bccc', cloth: '#b45070', dark: '#1e183c' };
const SUNRISE = { elev: 5, wall: '#b094b4', brick: '#b87470', stone: '#e0c0bc', steel: '#6e6694', leaf: '#5c9264', glow: '#c4b4cc', neon: '#bc7090', sign: '#84a8c0', cloth: '#cc6078', dark: '#262040' };

export const CITY_LIGHT = createLandLight({
    materials: CITY_MATERIALS,
    evening: [NIGHT, BLUE, DUSK, GOLDEN, DAY],
    dawn: [NIGHT, FIRST_LIGHT, PINK, SUNRISE, DAY],
});

const tmp = CITY_LIGHT.create();
const folk = { bone: [0, 0, 0], train: [0, 0, 0], pane: [0, 0, 0], hull: [0, 0, 0], ad: [0, 0, 0] };
const mix = (a, b, k, out) => {
    for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k;
    return out;
};
const BONE = [0.94, 0.95, 0.88];

/** El esqueleto, el tren y el dirigible, a una hora. */
export function cityFolkColors(state) {
    CITY_LIGHT.colors(state, 0.06, tmp);
    // El hueso guarda su blanco de noche: es a quien hay que ver.
    mix(tmp.stone, BONE, 0.88, folk.bone);
    mix(tmp.steel, tmp.wall, 0.55, folk.train);
    mix(tmp.glow, tmp.glow, 0, folk.pane);
    mix(tmp.steel, tmp.wall, 0.8, folk.hull);
    mix(tmp.sign, tmp.sign, 0, folk.ad);
    return folk;
}
