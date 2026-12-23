// Los colores del que duerme en la Tormenta (T12.3), por la hora. Puro y sin Pixi.

import { airColor } from './landLight.js';

const colors = { lit: [0, 0, 0], hide: [0, 0, 0], shade: [0, 0, 0], eye: [0, 0, 0], water: [0, 0, 0] };
const mix = (a, b, k, out) => {
    for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k;
    return out;
};
const EYE = [1, 0.78, 0.3];
/** De noche lo dibuja la luna: es cuando hay que verlo. */
const MOONLIT = [0.36, 0.42, 0.68];
const DARK = [0.02, 0.02, 0.09];

/** Del color de las montañas lejanas, con algo más de aire: está detrás. */
export function titanColors(state) {
    const air = airColor(state);
    mix(state.mountains.far, air, 0.3, colors.hide);
    mix(colors.hide, MOONLIT, 0.3 * state.night, colors.hide);
    mix(colors.hide, state.mountains.rim, 0.24, colors.lit);
    mix(colors.hide, DARK, 0.24 + 0.2 * state.night, colors.shade);
    mix(colors.hide, state.arc.rainColor, 0.45, colors.water);
    mix(EYE, air, 0.06, colors.eye);
    return colors;
}
