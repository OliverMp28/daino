// Tierra y plantas en pixel art (T12.5): palmeras, helechos y bancos de tierra con su
// hierba, sus estratos y sus piedras. Los usan los paisajes cálidos: la Prehistoria
// (valleyArt.js) y los Mares piratas (pirateArt.js), cada uno con sus colores.
//
// Dibujado a media celda con código, y determinista. La luz viene de la derecha. Puro y
// sin Pixi.

import { hash, hash2, lobes, noise2, sheet, sm, smooth } from './artKit.js';
import { piece, stamp } from './landKit.js';

/** Las tintas de la tierra y las plantas: carácter → [material, tono]. Los medios tonos, en landLight.js (`EARTH_MIXES`). */
export const EARTH_INKS = Object.freeze({
    L: ['leafLight', 'O'], P: ['leaf', 'O'], p: ['leafShade', 'O'], n: ['leafShade', 'o'],
    l: ['grassLight', 'O'], G: ['grass', 'O'], g: ['grassShade', 'O'], h: ['grassShade', 'o'],
    E: ['earth', 'O'], M: ['earthMid', 'O'], e: ['earthShade', 'O'], y: ['earthShade', 'o'],
    T: ['trunk', 'O'], t: ['trunk', 'o'], u: ['trunk', 'q'],
    R: ['rock', 'O'], r: ['rockShade', 'O'], x: ['rockShade', 'o'],
    S: ['shell', 'O'], s: ['shell', 'o'],
});

// ---------- Plantas ----------

/**
 * Una hoja de palmera o de helecho: un nervio que sube y cae (una curva de Bézier), ancha,
 * con el borde de abajo en muescas. Clara en el lomo y oscura en el borde: así una hoja se
 * separa de la que tiene detrás.
 *
 * @param {ReturnType<typeof sheet>} s
 * @param {number} cx  Cogollo.
 * @param {number} cu
 * @param {number} dx  Hasta dónde llega la punta.
 * @param {number} du
 * @param {number} lift   Cuánto se arquea.
 * @param {number} long   Ancho de la hoja en su parte más ancha.
 * @param {number} seed
 */
function frond(s, cx, cu, dx, du, lift, long, seed) {
    const steps = Math.ceil((Math.abs(dx) + Math.abs(du) + lift) * 1.8);
    const kx = dx * 0.42;
    const ku = Math.max(du, 0) + lift;
    const side = Math.sign(dx) || 1;
    const notch = Math.max(3, Math.round(long * 0.5));
    const from = Math.floor(hash(1, seed) * notch);
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = cx + 2 * t * (1 - t) * kx + t * t * dx;
        const u = cu + 2 * t * (1 - t) * ku + t * t * du;
        const wide = long * Math.sin(Math.min(1, 0.14 + t * 0.92) * Math.PI) ** 0.6;
        const cut = ((Math.round(Math.abs(x - cx) + Math.abs(u - cu) * 0.5) + from) % notch) / notch;
        const len = Math.max(1, wide * (1 - 0.44 * cut));
        for (let k = 0; k <= len; k++) {
            const q = k / len;
            const ink = k > len - 1.3 && len > 2.6 ? 'n' : q > 0.46 ? 'p' : len > 4.5 && k < 1.6 && (side > 0 || t < 0.45) ? 'L' : 'P';
            s.put(Math.round(x + side * k * 0.42), Math.round(u - k), ink);
        }
    }
}

/**
 * Una mata: un bulto de hojas hecho de bultos más pequeños, cada uno con su lomo claro.
 *
 * @param {number} cx
 * @param {number} cu  Su centro.
 * @param {number} r
 */
export function bush(s, cx, cu, r, seed) {
    const blob = (x0, u0, rad, turn, ink) => {
        for (let u = Math.floor(u0 - rad); u <= u0 + rad; u++) for (let x = Math.floor(x0 - rad); x <= x0 + rad; x++) {
            const dx = (x - x0) / rad;
            const du = (u - u0) / rad;
            if (Math.hypot(dx, du) > 0.92 + 0.14 * Math.sin(Math.atan2(du, dx) * 5 + turn)) continue;
            s.put(x, u, ink(dx, du));
        }
    };
    blob(cx, cu - r * 0.15, r * 0.86, 0, () => 'n');
    const n = 7 + Math.round(r * 0.45);
    const parts = Array.from({ length: n }, (_, k) => {
        const a = (k / (n - 1)) * 2 - 1;
        return { x: cx + a * r * 0.86, u: cu + (hash(k, seed) - 0.42) * r * 1.1 * (1 - 0.6 * a * a), rad: Math.max(2, r * (0.3 + 0.16 * hash(k, seed + 1))) };
    }).sort((a, b) => b.u - a.u);
    parts.forEach((p, k) => blob(p.x, p.u, p.rad, k * 1.7, (dx, du) => {
        const v = du * 0.85 + dx * 0.4;
        return v > 0.66 ? 'L' : v > 0.12 ? 'P' : v > -0.5 ? 'p' : 'n';
    }));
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
    const long = R * 0.34;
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
    for (const [dx, du, lift] of [[-1, -0.24, 0.44], [1, -0.28, 0.44], [-0.62, -0.78, 0.34], [0.64, -0.76, 0.34], [-0.84, 0.1, 0.4], [0.88, 0.06, 0.4], [0.34, 0.4, 0.2]]) frond(s, cx, cu, dx * R, du * R, lift * R, long, seed + 9 + Math.round(dx * 50));
    // El cogollo y los cocos.
    for (const [dx, du] of [[-2, -2], [2, -3], [0, -4]]) s.put(cx + dx, cu + du, 't').put(cx + dx + 1, cu + du, 'T').put(cx + dx, cu + du - 1, 'u').put(cx + dx + 1, cu + du - 1, 't');
    return { rows: s.rows(), foot };
}

/** Un helecho: hojas en abanico desde el suelo. `size`: su alto. */
export function fern(size, seed) {
    const w = Math.round(size * 2.8);
    const s = sheet(w, size + 3);
    const cx = w >> 1;
    const n = size > 14 ? 8 : 6;
    // De fuera adentro: las del centro, delante.
    const order = Array.from({ length: n }, (_, k) => k).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
    for (const k of order) {
        const a = (k / (n - 1)) * 2 - 1;
        const dx = a * size * (1.1 + 0.2 * hash(k, seed));
        const du = size * (0.72 - 0.66 * Math.abs(a));
        frond(s, cx, 0, dx || 1, du, size * 0.4, size * 0.3, seed + k * 7);
    }
    return s.rows();
}

// ---------- Tierra ----------

/** La pared: bancos de tierra de alto desigual, partidos en losas, con musgo y alguna piedra. */
function strata(seed) {
    const layers = [];
    for (let u = -4, k = 0; u < 140; k++) {
        const h = 5 + Math.floor(hash(k, seed) * 5);
        for (let i = 0; i < h; i++) layers.push([k, i, h]);
        u += h;
    }
    return (x, u) => {
        const wave = Math.round((smooth(x, seed + 1, 46) - 0.5) * 5);
        const [k, i, h] = layers[Math.max(0, u + 4 + wave)];
        const w = 15 + Math.floor(hash(k, seed + 2) * 22);
        const at = x + k * 29 + Math.round((hash(k, seed + 3) - 0.5) * 30) + 400;
        const slab = Math.floor(at / w);
        const in0 = at % w;
        const tone = hash2(slab, k, seed + 4);
        // Musgo que ha agarrado en las juntas.
        const moss = noise2(x, u, seed + 5, 13, 5);
        if (moss > 0.87) return i === h - 1 || moss > 0.94 ? 'G' : 'g';
        if (i === 0) return hash(at >> 3, seed + k) < 0.55 ? 'e' : 'y';
        if (in0 === 0 && i < h - 1) return 'e';
        const base = tone > 0.66 ? 'E' : tone > 0.3 ? 'M' : 'e';
        // El canto de arriba de cada losa coge la luz.
        if (i === h - 1 && in0 > 2) return base === 'E' ? 'E' : base === 'M' ? 'E' : 'M';
        return i === 1 && in0 < w * 0.6 ? (base === 'E' ? 'M' : 'e') : base;
    };
}

/** El césped que rebosa: claro en el lomo y oscuro en el borde que cuelga. `v`: filas sobre ese borde. */
function turfInk(x, u, v, depth, seed) {
    if (v < 1) return 'h';
    if (v < 2.5) return 'g';
    if (depth < 1) return 'l';
    const patch = noise2(x, u, seed, 11, 3);
    return patch < 0.36 ? 'g' : patch > 0.76 ? 'l' : 'G';
}

/**
 * Un banco de tierra: escalones con el césped que rebosa, la pared en losas, matas,
 * palmeras y piedras a la orilla del agua.
 *
 * @param {object} def
 * @param {number} def.width
 * @param {ReadonlyArray<readonly [number, number]>} def.steps  [hasta qué columna, alto].
 * @param {number} def.seed
 * @param {ReadonlyArray<object>} [def.palms]   `{ x, h, lean, reach }` por el pie.
 * @param {ReadonlyArray<readonly [number, number]>} [def.ferns]  [columna, alto].
 * @param {ReadonlyArray<readonly [number, number]>} [def.bushes]  [columna, radio]: detrás de todo lo demás.
 * @param {number} [def.nest]   Columna del centro de un nido.
 */
export function earthBank(def) {
    const { width, steps, seed } = def;
    const palms = (def.palms ?? []).map((p, i) => ({ ...p, art: palm({ h: p.h, lean: p.lean, reach: p.reach, seed: seed + i * 13 }) }));
    const ferns = (def.ferns ?? []).map(([x, size], i) => ({ x, art: fern(size, seed + 60 + i) }));
    const bushes = (def.bushes ?? []).map(([x, r]) => [Math.max(r + 1, Math.min(def.width - r - 2, x)), r]);
    const top = [];
    for (let x = 0; x < width; x++) {
        let h = steps[steps.length - 1][1];
        for (let i = 0; i < steps.length; i++) {
            if (x > steps[i][0]) continue;
            h = steps[i][1];
            const prev = i > 0 ? steps[i - 1] : null;
            if (prev && x - prev[0] < 20) h = prev[1] + (h - prev[1]) * sm(0, 20, x - prev[0]);
            break;
        }
        // Los cantos, redondos: el césped se acaba en curva.
        const end = Math.min(x, width - 1 - x);
        const round = Math.sqrt(1 - (1 - Math.min(1, (end + 1) / 9)) ** 2);
        top.push(Math.max(3, Math.round(h - (1 - round) * Math.min(12, h * 0.5) + (smooth(x, seed, 23) - 0.5) * 4)));
    }
    const at = (x) => top[Math.max(0, Math.min(width - 1, Math.round(x)))];
    const tallest = Math.max(...top, ...palms.map((p) => at(p.x) + p.art.rows.length), ...ferns.map((f) => at(f.x) + f.art.length), ...bushes.map(([x, r]) => at(x) + r * 2), def.nest ? at(def.nest) + 12 : 0) + 2;
    const s = sheet(width, tallest);
    for (const [x, r] of bushes) bush(s, x, at(x) + r * 0.55, r, seed + 90 + x);
    const wall = strata(seed + 11);
    const drop = lobes(width, seed + 6, 7);
    for (let x = 0; x < width; x++) {
        const turf = Math.min(top[x] - 1, 6 + Math.round(3 * smooth(x, seed + 5, 15)) + drop[x] + (hash(x, seed + 8) < 0.3 ? 1 : 0));
        const inset = Math.max(0, 2 - Math.min(x, width - 1 - x));
        for (let u = 0; u < top[x]; u++) {
            const depth = top[x] - 1 - u;
            const v = turf - 1 - depth;
            if (v >= 0) s.put(x, u, turfInk(x, u, v, depth, seed + 7));
            else if (inset === 0 || u < 2) s.put(x, u, v > -3 ? 'y' : wall(x, u));
        }
        if (hash(x, seed + 9) < 0.34) s.put(x, top[x], 'G');
    }
    // Alguna raíz que baja por la pared.
    for (let k = 0; k < width / 60; k++) {
        let x = 10 + Math.floor(hash(k, seed + 20) * (width - 20));
        const from = at(x) - 12;
        for (let u = from; u > from - 8 - hash(k, seed + 21) * 12 && u > 4; u--) {
            if (hash(u + k * 31, seed + 22) < 0.3) x += hash(u, seed + 23) < 0.5 ? -1 : 1;
            s.put(x, u, 'u').put(x + 1, u, 't');
        }
    }
    shoreStones(s, width, seed + 30);
    for (const { x, art } of ferns) stamp(s, art, x - (art[0].length >> 1), at(x) - 4);
    if (def.nest) stampNest(s, def.nest, at(def.nest) - 2);
    for (const p of palms) {
        stamp(s, p.art.rows, p.x - p.art.foot, at(p.x) - 5);
        // La hierba le tapa el pie.
        for (let k = -5; k <= 5; k++) for (let u = 0; u < 2 + Math.round(3 * hash(k + 9, seed + p.x)); u++) s.put(p.x + k, at(p.x) - 6 + u, u > 1 ? 'G' : 'g');
    }
    return piece(s, { top: Object.freeze(top), nest: def.nest ? Object.freeze({ x: def.nest, up: at(def.nest) }) : null });
}

/** Piedras redondas a la orilla, en grupos. */
function shoreStones(s, width, seed) {
    for (let x = 0, k = 0; x < width - 6; k++) {
        const w = 6 + Math.floor(hash(k, seed) * 10);
        if (hash(k, seed + 1) < 0.5) {
            const h = Math.round(w * 0.6);
            for (let i = 0; i < w; i++) {
                const rise = Math.round(h * Math.sqrt(Math.max(0, 1 - ((i - w / 2 + 0.5) / (w / 2)) ** 2)));
                for (let u = 0; u < rise; u++) {
                    const v = (i / w - 0.5) * 0.9 + (u / h - 0.5);
                    s.put(x + i, u, v > 0.34 ? 'R' : v > -0.3 ? 'r' : 'x');
                }
            }
        }
        x += w + Math.floor(hash(k, seed + 2) ** 2 * 22);
    }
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
export function islet({ width, height, seed, palms, ferns, bushes }) {
    return earthBank({ width, seed, steps: [[width - 1, height]], palms, ferns, bushes });
}
