// Quienes cruzan la Ciudad (T12.3): el esqueleto del museo, el tren del viaducto y el
// dirigible que anuncia nada. Puro y sin Pixi.

import { sheet } from './artKit.js';
import { beastSheet } from './beastKit.js';

export const CITY_FOLK_INKS = Object.freeze({
    S: ['bone', 'O'], s: ['bone', 'o'], k: ['bone', 'q'],
    T: ['train', 'O'], t: ['train', 'o'], d: ['train', 'q'],
    G: ['pane', 'O'], g: ['pane', 'o'],
    H: ['hull', 'O'], h: ['hull', 'o'], j: ['hull', 'q'],
    A: ['ad', 'O'], a: ['ad', 'q'],
});

export const CITY_FOLK_POSES = Object.freeze({
    bones: Object.freeze(['walk0', 'walk1', 'walk2', 'walk3', 'stand', 'roar']),
    train: Object.freeze(['stand']),
    blimp: Object.freeze(['show0', 'show1', 'show2']),
});

/** Una pata en cada momento de la zancada: rodilla, tobillo y punta, desde la cadera. */
const STRIDE = Object.freeze([
    [[6, -5], [2.5, -12], [8, -15]],
    [[4, -7], [1, -14], [6.5, -18]],
    [[0.5, -8], [-4.5, -13], [-1, -18]],
    [[1.5, -6], [-5.5, -8], [-7.5, -12]],
]);
const STILL = [[4, -7], [0.5, -14], [6, -18]];

/** El esqueleto: como Daino, en los huesos. Mira a la derecha. */
export function bonesRows(pose) {
    const { s, step, ellipse, stroke } = beastSheet(48, 44, pose);
    const roar = pose === 'roar';
    const bob = step === 0 || step === 3 ? 1 : 0;
    const hip = [18, 20 + bob];
    const joint = (a, along) => ((along * 9) % 1 < 0.72 ? 'S' : 's');
    const leg = (g, dx, ink) => {
        const pts = [hip, ...g.map(([x, u]) => [hip[0] + dx + x, Math.max(1, hip[1] + u)])];
        for (let i = 0; i < 3; i++) stroke([pts[i], pts[i + 1]], i === 0 ? 2.6 : 1.9, i === 0 ? 1.8 : 1.4, ink);
        for (const [x, u] of pts.slice(1, 3)) ellipse([x, u, 1.5, 1.4], ink);
    };
    leg(step < 0 ? STILL : STRIDE[(step + 2) % 4], step < 0 ? -4 : 0, 's');
    // La cola, el lomo y el cuello, vértebra a vértebra.
    stroke([[hip[0], hip[1] + 1], [11, hip[1] + 1.5], [5, hip[1] - 1], [1, hip[1] - 1 + (step > 0 ? step % 2 : 0)]], 3, 1.3, joint);
    const neck = roar ? [31, 33] : [32, 31];
    stroke([[hip[0], hip[1] + 1], [23, hip[1] + 4], [28, 28 + bob], [neck[0], neck[1] + bob]], 3.2, 2.6, joint);
    for (let i = 0; i < 5; i++) {
        const x = 20.5 + i * 2.1;
        const u = hip[1] + 2 + i * 1.3;
        stroke([[x, u], [x + 2.4, u - 4.5], [x + 1.2, u - 8 + i * 0.5]], 1.2, 1, 's');
    }
    ellipse([hip[0] - 0.5, hip[1], 3.4, 2.6], (x, u, dx, du) => (dx * dx + du * du < 0.2 ? 'k' : 'S'));
    stroke([[28, 25 + bob], [31.5, 22 + bob], [33.5, 23.5 + bob]], 1.5, 1.1, 'S');
    leg(step < 0 ? STILL : STRIDE[step], 0, 'S');
    // La calavera.
    const [hx, hu] = roar ? [36, 38] : [38, 36 + bob];
    ellipse([hx - 1.5, hu + 0.6, 5.2, 4], 'S');
    s.box(hx, hu - 2, hx + 7, hu + 2, 'S');
    s.put(hx + 7, hu + 2, '.').put(hx + 6, hu + 1, 'k').put(hx + 7, hu - 2, 's');
    for (const [dx, du] of [[-2, 1], [-1, 1], [-2, 2], [-1, 2], [0, 1]]) s.put(hx + dx, hu + du, 'k');
    for (let i = 1; i < 7; i += 2) s.put(hx + i, hu - 3, 'S');
    const drop = roar ? 7 : 5;
    stroke([[hx - 3, hu - 3], [hx + 1, hu - drop], [hx + 6, hu - drop + (roar ? 1 : 0.5)]], 1.8, 1.3, 's');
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
            s.put(x0 + i, u, u > h - 3 ? 'T' : u === 7 || u === 6 ? 'G' : u < 4 ? 'd' : i > car - 4 ? 'T' : 't');
        }
        for (let k = 0; k < 6; k++) for (let u = 9; u < 17; u++) for (let i = 0; i < 9; i++) s.put(x0 + 9 + k * 13 + i, u, (k === 2 || k === 4) && i > 3 && i < 6 && u < 14 ? 'd' : u > 13 ? 'G' : 'g');
        for (const w of [12, 20, car - 22, car - 14]) s.box(x0 + w, 0, x0 + w + 3, 2, 'd');
    }
    return s.rows();
}

const ADS = Object.freeze([
    ['.AA...AA.', 'AAAA.AAAA', 'AAAAAAAAA', 'AAAAAAAAA', '.AAAAAAA.', '..AAAAA..', '...AAA...', '....A....'],
    ['....AAAAA', '....AAAAA', '....A...A', '....A...A', '....A...A', '.AAAA.AAA', 'AAAAAAAAA', '.AAA..AA.'],
    ['.....AAAA', '.....A.AA', '.....AAAA', 'A....AAA.', 'AA.AAAA..', 'AAAAAAA..', '..AAAA...', '..A..A...'],
]);

/** El dirigible, con su pantalla: un corazón, una nota y alguien conocido. */
function blimp(pose) {
    const [w, h] = [112, 46];
    const s = sheet(w, h);
    const [cx, cu] = [56, 28];
    for (let u = 0; u < h; u++) for (let x = 0; x < w; x++) {
        const d = ((x - cx) / 50) ** 2 + ((u - cu) / 16) ** 2;
        if (d < 1) s.put(x, u, u > cu + 6 - (x - cx) * 0.03 ? 'H' : u < cu - 8 ? 'j' : 'h');
    }
    for (let u = 16; u < 42; u++) for (let x = 0; x < 14; x++) if (x > Math.abs(u - 29) * 0.4 + 1) s.put(x, u, u > 29 ? 'H' : 'j');
    s.box(44, 6, 70, 11, 'h').box(46, 8, 68, 9, 'j');
    s.box(38, 19, 76, 36, 'j').box(39, 20, 75, 35, 'a');
    const art = ADS[Number(pose.slice(4))];
    art.forEach((row, y) => [...row].forEach((c, i) => { if (c === 'A') s.box(48 + i * 2, 34 - y * 2, 49 + i * 2, 35 - y * 2, 'A'); }));
    return s.rows();
}

export function cityFolkRows(who, pose) {
    return who === 'bones' ? bonesRows(pose) : who === 'train' ? train() : blimp(pose);
}
