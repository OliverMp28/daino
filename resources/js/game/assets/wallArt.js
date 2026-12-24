// Los muros de la embestida (T13): lo que rompe el mamut, dibujado con reglas.
//
// Un muro es casi un rectángulo macizo (`WALL`, config.js): choca por su cara, de arriba
// abajo, así que su dibujo la llena. Aquí están los de siempre, de piedra, y lo común a
// todos: el sitio que ocupan en su caja y las grietas de los duros. Cada era pone los
// suyos en su vestuario (wardrobes/), con el material que hay allí. Puro y sin Pixi.

import { CHARGE_MODE, PIXEL_SCALE, WALL } from '../config.js';

const W = WALL.thickCells;
/** Celdas vacías a la izquierda: la caja es simétrica alrededor de su centro (config.js, `walls`). */
const PAD = '.'.repeat((2 * CHARGE_MODE.frontPx) / PIXEL_SCALE + W);

/** Ruido fijo de una celda, en [0, 1). */
const noise = (x, y, k = 0) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
};

/** Una hoja del tamaño de un muro. */
export function wallSheet(h) {
    const g = Array.from({ length: h }, () => new Array(W).fill('.'));
    return {
        w: W, h,
        put(x, y, c) {
            if (x >= 0 && y >= 0 && x < W && y < h) g[y][x] = c;
        },
        get: (x, y) => g[y]?.[x] ?? '.',
        fill(ink) {
            for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) g[y][x] = ink(x, y);
        },
        stamp(rows, x0, y0) {
            rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') this.put(x0 + i, y0 + j, c); }));
        },
        rows: () => g.map((r) => r.join('')),
    };
}

/**
 * Peñascos encajados: cada uno con su cara a la luz (arriba y a la derecha) y la grieta
 * que lo separa del siguiente. `tones`, de claro a oscuro.
 */
export function rockWall(h, tones = '567:') {
    const s = wallSheet(h);
    const seeds = [];
    const rowH = 9;
    for (let r = 0; r * rowH < h + rowH; r++) {
        for (let c = -1; c < 3; c++) seeds.push([c * 10 + (r % 2 ? 8 : 3) + 3 * noise(c, r, 1), r * rowH + 3 + 4 * noise(c, r, 2)]);
    }
    s.fill((x, y) => {
        let [a, b, at] = [Infinity, Infinity, null];
        for (const p of seeds) {
            const d = Math.hypot(x - p[0], (y - p[1]) * 1.15);
            if (d < a) [a, b, at] = [d, a, p];
            else if (d < b) b = d;
        }
        if (b - a < 1.1) return tones[3];
        const light = (x - at[0]) * 0.09 - (y - at[1]) * 0.17 + (noise(x >> 1, y >> 1, 5) - 0.5) * 0.25;
        return light > 0.42 ? tones[0] : light < -0.45 ? tones[2] : tones[1];
    });
    // El borde de arriba, desigual; el canto de la sombra, a la izquierda.
    for (let x = 0; x < W; x++) if (noise(x >> 2, 0, 9) < 0.45 || x === 0 || x === W - 1) s.put(x, 0, '.');
    for (let y = 1; y < h; y++) if (s.get(0, y) === tones[0]) s.put(0, y, tones[1]);
    return s;
}

/**
 * Las grietas de un muro duro cuentan CUÁNDO cede (entities/Obstacle.js `approach`):
 * apagadas al asomar, se encienden de abajo arriba según llega y arden en blanco
 * mientras una embestida lo rompería. La cara es rosa desde el principio: se ve venir.
 *   core/edge  El centro y el borde de cada grieta.
 *   face       Las tres columnas de la cara que hay que romper.
 */
const CRACKS = Object.freeze({
    dull: Object.freeze({ core: '~', edge: '~', face: 'pP^' }),
    lit: Object.freeze({ core: '^', edge: 'P', face: 'P^H' }),
    hot: Object.freeze({ core: 'Q', edge: 'l', face: 'lQQ' }),
});

/**
 * Un muro duro: del mismo material, más oscuro (lo pone quien lo dibuja), con la cara
 * rosa del peligro y tres grietas que salen de ella y se abren.
 */
export function crackedWall(rows, { core, edge, face } = CRACKS.dull) {
    const g = rows.map((r) => [...r]);
    const h = g.length;
    const put = (x, y, c) => { if (g[y]?.[x] !== undefined && g[y][x] !== '.') g[y][x] = c; };
    /** Un rayo hacia la derecha: tramos rectos que cambian de rumbo, brillante por dentro. */
    const bolt = (x0, y0, len, slope, k) => {
        let y = y0;
        for (let i = 0; i < len; i++) {
            const x = x0 + i;
            const jag = i % 4 === 3 ? (noise(i, k, 3) > 0.5 ? 2 : -2) : 0;
            const next = Math.round(y + slope + jag);
            for (let v = Math.min(y, next); v <= Math.max(y, next); v++) {
                put(x, v, core);
                put(x, v + 1, edge);
            }
            y = next;
        }
        return y;
    };
    [[0.2, 14, 0.5], [0.52, 16, -0.3], [0.8, 12, -0.6]].forEach(([v, len, slope], k) => {
        const y = Math.round(h * v);
        bolt(3, y, len, slope, k + 1);
        bolt(8, Math.round(y + slope * 5), 6, -slope * 2.4, k + 5);
    });
    for (let y = 1; y < h; y++) {
        [...face].forEach((c, x) => put(x, y, c));
        put(3, y, noise(0, y >> 1, 7) > 0.5 ? edge : g[y][3]);
    }
    return g.map((r) => r.join(''));
}

/** El dibujo, en el sitio que ocupa en la caja del obstáculo. */
const placed = (rows) => Object.freeze(rows.map((r) => PAD + r));

/**
 * Los dibujos de un material, perezosos (los pide quien los enseña).
 * @param {(h: number, hard: boolean) => ReadonlyArray<string>} make  El muro de `h` celdas
 *        de alto; `hard`, en su versión oscura.
 * @returns {Record<'wallLow' | 'wall' | 'wallTall' | 'wallHard' | 'wallHardLit' | 'wallHardHot', () => ReadonlyArray<string>>}
 */
export const wallSprites = (make) => ({
    wallLow: () => placed(make(WALL.heights.low, false)),
    wall: () => placed(make(WALL.heights.mid, false)),
    wallTall: () => placed(make(WALL.heights.tall, false)),
    wallHard: () => placed(crackedWall(make(WALL.heights.tall, true))),
    wallHardLit: () => placed(crackedWall(make(WALL.heights.tall, true), CRACKS.lit)),
    wallHardHot: () => placed(crackedWall(make(WALL.heights.tall, true), CRACKS.hot)),
});
