// Quienes hay en la Ciudad (T12.3): el esqueleto del museo y el tren del viaducto. Puro y
// sin Pixi.

import { sheet } from './artKit.js';
import { beastSheet } from './beastKit.js';

export const CITY_FOLK_INKS = Object.freeze({
    S: ['bone', 'O'], s: ['bone', 'o'], k: ['bone', 'q'],
    T: ['train', 'O'], t: ['train', 'o'], d: ['train', 'q'],
    G: ['pane', 'O'], g: ['pane', 'o'],
    R: ['scarf', 'O'], r: ['scarf', 'o'],
});

export const CITY_FOLK_POSES = Object.freeze({
    train: Object.freeze(['stand']),
});

/** Una pata, desde la cadera: rodilla, tobillo y punta. */
const LEG = Object.freeze([[4, -7], [0.5, -14], [6, -18]]);

/** El esqueleto: como Daino, en los huesos. Mira a la derecha. */
export function bonesRows() {
    const { s, ellipse, stroke } = beastSheet(48, 44, 'stand');
    const hip = [18, 20];
    const joint = (a, along) => ((along * 9) % 1 < 0.72 ? 'S' : 's');
    const leg = (dx, ink) => {
        const pts = [hip, ...LEG.map(([x, u]) => [hip[0] + dx + x, hip[1] + u])];
        for (let i = 0; i < 3; i++) stroke([pts[i], pts[i + 1]], i === 0 ? 2.6 : 1.9, i === 0 ? 1.8 : 1.4, ink);
        for (const [x, u] of pts.slice(1, 3)) ellipse([x, u, 1.5, 1.4], ink);
    };
    leg(-4, 's');
    // La cola, el lomo y el cuello, vértebra a vértebra.
    stroke([[hip[0], hip[1] + 1], [11, hip[1] + 1.5], [5, hip[1] - 1], [1, hip[1] - 1]], 3, 1.3, joint);
    stroke([[hip[0], hip[1] + 1], [23, hip[1] + 4], [28, 28], [32, 31]], 3.2, 2.6, joint);
    for (let i = 0; i < 5; i++) {
        const x = 20.5 + i * 2.1;
        const u = hip[1] + 2 + i * 1.3;
        stroke([[x, u], [x + 2.4, u - 4.5], [x + 1.2, u - 8 + i * 0.5]], 1.2, 1, 's');
    }
    ellipse([hip[0] - 0.5, hip[1], 3.4, 2.6], (x, u, dx, du) => (dx * dx + du * du < 0.2 ? 'k' : 'S'));
    stroke([[28, 25], [31.5, 22], [33.5, 23.5]], 1.5, 1.1, 'S');
    leg(0, 'S');
    // La calavera.
    const [hx, hu] = [38, 36];
    ellipse([hx - 1.5, hu + 0.6, 5.2, 4], 'S');
    s.box(hx, hu - 2, hx + 7, hu + 2, 'S');
    s.put(hx + 7, hu + 2, '.').put(hx + 6, hu + 1, 'k').put(hx + 7, hu - 2, 's');
    for (const [dx, du] of [[-2, 1], [-1, 1], [-2, 2], [-1, 2], [0, 1]]) s.put(hx + dx, hu + du, 'k');
    for (let i = 1; i < 7; i += 2) s.put(hx + i, hu - 3, 'S');
    stroke([[hx - 3, hu - 3], [hx + 1, hu - 5], [hx + 6, hu - 4.5]], 1.8, 1.3, 's');
    return s.rows();
}

/** Tres vagones con sus ventanillas encendidas. */
function train() {
    const [car, n, h] = [92, 3, 21];
    const s = sheet(car * n, h);
    for (let c = 0; c < n; c++) {
        const x0 = c * car;
        for (let u = 2; u < h; u++) for (let i = 1; i < car - 1; i++) {
            const nose = (c === 0 && i < 7 && u > 6 + i * 1.8) || (c === n - 1 && i > car - 8 && u > 6 + (car - 1 - i) * 1.8);
            if (nose || (u === h - 1 && (i < 3 || i > car - 4))) continue;
            // El cuerpo claro, con su franja roja bajo las ventanillas.
            s.put(x0 + i, u, u === 7 || u === 6 ? 'R' : u === 5 ? 'r' : u < 4 ? 'd' : u > h - 3 || i > car - 4 ? 'T' : 't');
        }
        for (let k = 0; k < 6; k++) for (let u = 9; u < 17; u++) for (let i = 0; i < 9; i++) s.put(x0 + 9 + k * 13 + i, u, (k === 2 || k === 4) && i > 3 && i < 6 && u < 14 ? 'd' : u > 13 ? 'G' : 'g');
        for (const w of [12, 20, car - 22, car - 14]) s.box(x0 + w, 0, x0 + w + 3, 2, 'd');
    }
    return s.rows();
}

export const cityFolkRows = () => train();
