// Tierra y plantas en pixel art (T12.5): palmeras, helechos y bancos de tierra con su
// hierba, sus estratos y sus piedras. Los usan los paisajes cálidos: la Prehistoria
// (valleyArt.js) y los Mares piratas (pirateArt.js), cada uno con sus colores.
//
// Dibujado a media celda con código, y determinista. La luz viene de la derecha. Puro y
// sin Pixi.

import { hash, hash2, noise2, sheet, sm, smooth } from './artKit.js';
import { piece, stamp } from './landKit.js';

/** Las tintas de la tierra y las plantas: carácter → [material, tono]. */
export const EARTH_INKS = Object.freeze({
    P: ['leaf', 'O'], p: ['leafShade', 'O'], n: ['leafShade', 'o'],
    G: ['grass', 'O'], g: ['grassShade', 'O'], h: ['grassShade', 'o'],
    E: ['earth', 'O'], e: ['earthShade', 'O'], y: ['earthShade', 'o'],
    T: ['trunk', 'O'], t: ['trunk', 'o'], u: ['trunk', 'q'],
    R: ['rock', 'O'], r: ['rockShade', 'O'], x: ['rockShade', 'o'],
    S: ['shell', 'O'], s: ['shell', 'o'],
});

// ---------- Plantas ----------

/**
 * Una hoja de palmera o de helecho: un nervio que sube y cae (una curva de Bézier) con
 * sus foliolos colgando, claros arriba y en sombra debajo.
 *
 * @param {ReturnType<typeof sheet>} s
 * @param {number} cx  Cogollo.
 * @param {number} cu
 * @param {number} dx  Hasta dónde llega la punta.
 * @param {number} du
 * @param {number} lift   Cuánto se arquea.
 * @param {number} long   Largo del foliolo más largo.
 * @param {number} seed
 */
function frond(s, cx, cu, dx, du, lift, long, seed) {
    const steps = Math.ceil((Math.abs(dx) + Math.abs(du) + lift) * 1.8);
    const kx = dx * 0.42;
    const ku = Math.max(du, 0) + lift;
    const side = Math.sign(dx) || 1;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = cx + 2 * t * (1 - t) * kx + t * t * dx;
        const u = cu + 2 * t * (1 - t) * ku + t * t * du;
        // Ancha a media hoja y en punta al final; el borde de abajo, en dientes.
        const wide = long * Math.sin(Math.min(1, 0.16 + t * 0.92) * Math.PI) ** 0.62;
        const col = Math.round(x);
        const tooth = [1, 0.86, 0.6][((col % 3) + 3) % 3];
        const len = Math.max(1, wide * tooth * (0.9 + 0.2 * hash(col, seed)));
        for (let k = 0; k <= len; k++) {
            const X = Math.round(x + side * k * 0.3);
            const edge = k > len - 1.4 && len > 3;
            s.put(X, Math.round(u - k), k < Math.max(1.6, len * 0.42) ? 'P' : edge ? 'n' : 'p');
        }
        // El lomo, un poco por encima del nervio.
        if (t > 0.06 && t < 0.86) s.put(col, Math.round(u + 1), 'P');
    }
}

/**
 * Una palmera grande, de tronco grueso con anillos y copa ancha.
 *
 * @param {{ h: number, lean: number, seed: number, reach?: number }} def
 *   `h`: alto del tronco; `lean`: cuánto se inclina arriba; `reach`: largo de las hojas.
 * @returns {{ rows: ReadonlyArray<string>, foot: number }}  `foot`: columna del pie.
 */
export function palm({ h, lean, seed, reach = 27 }) {
    const w = reach * 2 + Math.abs(lean) + 14;
    const H = h + Math.round(reach * 0.62) + 4;
    const s = sheet(w, H);
    const foot = Math.round(w / 2 - lean / 2);
    const trunkX = (up) => foot + lean * (up / h) ** 1.6;
    // Las hojas de detrás, antes que el tronco.
    const cx = Math.round(trunkX(h));
    const cu = h;
    const R = reach;
    const long = R * 0.3;
    for (const [dx, du, lift] of [[-0.94, -0.62, 0.24], [0.96, -0.66, 0.24], [-0.36, 0.34, 0.14], [0.4, 0.32, 0.14]]) frond(s, cx, cu, dx * R, du * R, lift * R, long * 0.8, seed + Math.round(dx * 50));
    const base = Math.max(2.4, h * 0.058);
    for (let up = 0; up <= h; up++) {
        const half = base * (1 - 0.42 * (up / h)) + (up < 4 ? (4 - up) * 0.5 : 0);
        const x = trunkX(up);
        const ring = up % 4 === 3;
        for (let k = Math.round(-half); k <= Math.round(half); k++) {
            const at = k / half;
            s.put(Math.round(x + k), up, ring ? (at > 0.2 ? 't' : 'u') : at > 0.25 ? 'T' : at > -0.5 ? 't' : 'u');
        }
    }
    // De los lados al centro: las de delante tapan a las de detrás.
    for (const [dx, du, lift] of [[-1, -0.24, 0.44], [1, -0.28, 0.44], [-0.62, -0.78, 0.34], [0.64, -0.76, 0.34], [-0.84, 0.1, 0.4], [0.88, 0.06, 0.4], [0.14, 0.42, 0.14]]) frond(s, cx, cu, dx * R, du * R, lift * R, long, seed + 9 + Math.round(dx * 50));
    // El cogollo y los cocos.
    for (const [dx, du] of [[-2, -2], [2, -3], [0, -4]]) s.put(cx + dx, cu + du, 't').put(cx + dx + 1, cu + du, 'T').put(cx + dx, cu + du - 1, 'u').put(cx + dx + 1, cu + du - 1, 't');
    return { rows: s.rows(), foot };
}

/** Un helecho: hojas en abanico desde el suelo. `size`: su alto. */
export function fern(size, seed) {
    const w = Math.round(size * 2.8);
    const s = sheet(w, size + 3);
    const cx = w >> 1;
    const n = size > 14 ? 9 : 7;
    // De fuera adentro: las del centro, delante.
    const order = Array.from({ length: n }, (_, k) => k).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
    for (const k of order) {
        const a = (k / (n - 1)) * 2 - 1;
        const dx = a * size * (1.1 + 0.2 * hash(k, seed));
        const du = size * (0.72 - 0.66 * Math.abs(a));
        frond(s, cx, 0, dx || 1, du, size * 0.4, size * 0.24, seed + k * 7);
    }
    return s.rows();
}

// ---------- Tierra ----------

/**
 * Un banco de tierra: escalones con hierba que rebosa, estratos, raíces y piedras a la
 * orilla del agua.
 *
 * @param {object} def
 * @param {number} def.width
 * @param {ReadonlyArray<readonly [number, number]>} def.steps  [hasta qué columna, alto].
 * @param {number} def.seed
 * @param {ReadonlyArray<object>} [def.palms]   `{ x, h, lean, reach }` por el pie.
 * @param {ReadonlyArray<readonly [number, number]>} [def.ferns]  [columna, alto].
 * @param {number} [def.nest]   Columna del centro de un nido.
 */
export function earthBank(def) {
    const { width, steps, seed } = def;
    const palms = (def.palms ?? []).map((p, i) => ({ ...p, art: palm({ h: p.h, lean: p.lean, reach: p.reach, seed: seed + i * 13 }) }));
    const ferns = (def.ferns ?? []).map(([x, size], i) => ({ x, art: fern(size, seed + 60 + i) }));
    const top = [];
    for (let x = 0; x < width; x++) {
        let h = steps[steps.length - 1][1];
        for (let i = 0; i < steps.length; i++) {
            if (x > steps[i][0]) continue;
            h = steps[i][1];
            const prev = i > 0 ? steps[i - 1] : null;
            if (prev && x - prev[0] < 14) h = prev[1] + (h - prev[1]) * sm(0, 14, x - prev[0]);
            break;
        }
        const end = Math.min(x, width - 1 - x);
        const fall = 1 - 0.6 * (1 - sm(0, 6, end + hash(x, seed + 9) * 2));
        top.push(Math.max(3, Math.round(h * fall + (smooth(x, seed, 17) - 0.5) * 5)));
    }
    const at = (x) => top[Math.max(0, Math.min(width - 1, Math.round(x)))];
    const tallest = Math.max(...top, ...palms.map((p) => at(p.x) + p.art.rows.length), ...ferns.map((f) => at(f.x) + f.art.length), def.nest ? at(def.nest) + 12 : 0) + 2;
    const s = sheet(width, tallest);
    for (let x = 0; x < width; x++) {
        const cap = 5 + Math.round(3 * smooth(x, seed + 5, 11));
        // Los flecos de hierba que cuelgan del borde.
        const hang = cap + Math.round(5 * hash(x >> 1, seed + 6) ** 2.2);
        for (let u = 0; u < top[x]; u++) {
            const depth = top[x] - 1 - u;
            let ink;
            if (depth < cap) ink = depth < 2 ? 'G' : noise2(x, u, seed + 7, 7, 3) < 0.46 ? 'g' : 'G';
            else if (depth < hang) ink = depth === hang - 1 ? 'h' : 'g';
            else {
                // Estratos: bancos de tierra de alto desigual, con su junta oscura.
                const wave = Math.round((smooth(x, seed + 11, 40) - 0.5) * 6);
                const layer = Math.floor((u + wave) / 7);
                const joint = (u + wave) % 7 === 0;
                const brick = Math.floor((x + layer * 23) / (12 + Math.floor(hash(layer, seed + 12) * 14)));
                const tone = hash2(brick, layer, seed + 13);
                ink = joint ? 'y' : tone > 0.62 ? 'E' : 'e';
                if (!joint && (u + wave) % 7 === 6 && tone > 0.3) ink = 'E';
                if (depth < hang + 3) ink = 'y';
                // Musgo y piedras embutidas.
                if (noise2(x, u, seed + 14, 9, 4) > 0.83) ink = depth % 2 ? 'g' : 'h';
                else if (noise2(x, u, seed + 15, 5, 4) > 0.87) ink = 'r';
            }
            s.put(x, u, ink);
        }
    }
    // Alguna raíz que baja por la pared.
    for (let k = 0; k < width / 46; k++) {
        let x = 10 + Math.floor(hash(k, seed + 20) * (width - 20));
        const from = at(x) - 9;
        for (let u = from; u > from - 10 - hash(k, seed + 21) * 14 && u > 4; u--) {
            if (hash(u + k * 31, seed + 22) < 0.3) x += hash(u, seed + 23) < 0.5 ? -1 : 1;
            s.put(x, u, 'u').put(x + 1, u, 't');
        }
    }
    // Piedras redondas a la orilla y su línea de agua.
    for (let x = 0, k = 0; x < width; k++) {
        const w = 6 + Math.floor(hash(k, seed + 30) * 9);
        if (hash(k, seed + 31) < 0.62) {
            const h = Math.round(w * 0.55);
            for (let i = 0; i < w; i++) {
                const rise = Math.round(h * Math.sqrt(Math.max(0, 1 - ((i - w / 2 + 0.5) / (w / 2)) ** 2)));
                for (let u = 0; u < rise; u++) s.put(x + i, u, u >= rise - 1 && i > w * 0.3 ? 'R' : i > w * 0.62 || u > h * 0.6 ? 'r' : 'x');
            }
        }
        x += w + Math.floor(hash(k, seed + 32) * 7);
    }
    for (const { x, art } of ferns) stamp(s, art, x - (art[0].length >> 1), at(x) - 3);
    if (def.nest) stampNest(s, def.nest, at(def.nest) - 2);
    for (const p of palms) stamp(s, p.art.rows, p.x - p.art.foot, at(p.x) - 3);
    return piece(s, { top: Object.freeze(top), nest: def.nest ? Object.freeze({ x: def.nest, up: at(def.nest) }) : null });
}

/** Un nido de ramas con tres huevos moteados. */
const NEST = Object.freeze([
    '............ssSSS...................',
    '...........ssSSSSS.....sSS..........',
    '.....sSSS..sSSsSSS...ssSSSS.........',
    '....sSSSSSssSSSSSSS..sSSsSSS........',
    '...ssSSsSSSsSSSSsSS.ssSSSSSS........',
    '...sSSSSSSSssSsSSSS.sSsSSSSS.T......',
    '.T.ssSsSSSSssSSSSSSSssSSSsSSTt......',
    'tTtTssSSSStTsSSSSSTtsSSSSSTTtTuT....',
    '.utTTTtsTTtTtTTsStTTtTtTTtTtTTu.....',
    '..uutTtTuTtTtTuTtTTtTuTtTTtTtuu.....',
    '....uutTtTuTtTtTtTuTtTtTtTuuu.......',
    '......uuuuuuuuuuuuuuuuuuuu..........',
]);
function stampNest(s, x, up) {
    stamp(s, NEST, x - 16, up);
}

/** Un islote: una loma de hierba con una palmera. */
export function islet({ width, height, seed, palms, ferns }) {
    return earthBank({ width, seed, steps: [[width - 1, height]], palms, ferns });
}
