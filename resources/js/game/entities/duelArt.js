// El gigante del duelo de ecos (T16) y lo que vuela entre él y el Dino. Como el mamut, es el
// mismo en todas las eras, no cambia con la hora y va siempre perfilado.
//
// Es un trozo de roca con cara y dos puños, sin cuerpo: flota. No tiene boca, y por eso
// habla a golpes. Lo recorren grietas del rosa del peligro que se van volviendo de oro con
// cada golpe que se le devuelve: `head0` … `head6`, y `sing`, cuando ya no queda ninguna.
//
// Lo que lanza son rocas que se devuelven en un aro, y en la ronda de ensayo una tecla dice
// con qué.
//
// Puro y sin Pixi: rejillas de tintas de la paleta, una sola textura (artSheet).

import { capRows } from './wordArt.js';

/** Cuántas grietas tiene, contando la última (donde iría la boca). */
export const CRACKS = 6;

/** Se piensa en una rejilla de 48 × 46 y se dibuja a este tamaño: casi el triple de alto que el Dino. */
const SIZE = 1.28;
const HEAD = Object.freeze({ w: Math.round(48 * SIZE), h: Math.round(46 * SIZE) });
const sized = (points) => points.map(([x, y, ...rest]) => [x * SIZE, y * SIZE, ...rest]);
/** Su silueta, a golpes de cincel. */
const OUTLINE = Object.freeze(sized([[9, 6], [17, 1], [30, 0], [39, 6], [46, 13], [47, 31], [42, 40], [30, 45], [13, 45], [5, 39], [0, 27], [3, 15]]));
/** Las caras de la roca: su centro y cuánta luz le da (de −1 a 1; la luz viene de arriba a la izquierda). */
const FACETS = Object.freeze(sized([
    [10, 9, 0.7], [23, 6, 0.9], [36, 9, 0.35], [44, 19, -0.25], [45, 32, -0.7], [36, 40, -0.8], [22, 42, -0.6], [8, 37, -0.25],
    [4, 25, 0.35], [6, 16, 0.6], [17, 16, 0.55], [31, 17, 0.2], [38, 27, -0.35], [27, 32, -0.2], [14, 31, 0.1], [21, 25, 0.3],
]));
/** Cada grieta, como una línea quebrada. La última es la boca que no tiene. */
const CRACK_PATHS = Object.freeze([
    [[27, 0], [23, 5], [26, 9], [24, 13]],
    [[46, 17], [41, 18], [39, 22], [35, 23], [36, 27]],
    [[2, 30], [6, 29], [8, 33], [12, 34]],
    [[38, 41], [36, 37], [32, 36], [31, 33]],
    [[12, 4], [14, 8], [12, 11], [14, 14]],
    [[9, 35], [14, 37], [18, 35], [23, 38], [28, 36], [33, 38]],
].map((path) => sized(path).map(([x, y]) => [Math.round(x), Math.round(y)])));

const hash = (x, y) => {
    const v = Math.imul((x * 374761393 + y * 668265263) ^ 0x5bd1e995, 1274126177);
    return ((v ^ (v >>> 15)) >>> 0) / 0xffffffff;
};

/** ¿Está el centro de la celda dentro del polígono? */
function inside(poly, x, y) {
    let is = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [[xi, yi], [xj, yj]] = [poly[i], poly[j]];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) is = !is;
    }
    return is;
}

/** Las tintas de la piedra, de la luz a la sombra. */
const stone = (light) => (light > 0.62 ? '5' : light > 0.12 ? '6' : light > -0.45 ? '7' : ':');

/** Una roca a facetas en una rejilla. */
function rock(w, h, poly, facets) {
    return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (__, x) => {
        if (!inside(poly, x + 0.5, y + 0.5)) return '.';
        // La cara a la que pertenece y la de al lado.
        const near = [{ d: Infinity, light: 0 }, { d: Infinity, light: 0 }];
        for (const [fx, fy, light] of facets) {
            const d = (fx - x) ** 2 + (fy - y) ** 2;
            if (d < near[0].d) near.unshift({ d, light });
            else if (d < near[1].d) near[1] = { d, light };
        }
        // La arista entre dos caras: un punto más de luz arriba, de sombra abajo.
        const edge = Math.sqrt(near[1].d) - Math.sqrt(near[0].d) < 0.7;
        const grain = hash(x >> 1, y >> 1) > 0.86 ? -0.4 : 0;
        return stone(near[0].light + (edge ? (near[0].light > near[1].light ? 0.35 : -0.3) : 0) + grain);
    }));
}

/** Pinta una línea quebrada celda a celda. */
function stroke(grid, path, ink) {
    for (let k = 1; k < path.length; k++) {
        const [[x0, y0], [x1, y1]] = [path[k - 1], path[k]];
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let i = 0; i <= n; i++) {
            const [x, y] = [Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)];
            if ((grid[y]?.[x] ?? '.') !== '.') ink(x, y);
        }
    }
}

function paint(grid, x, y, rows) {
    rows.forEach((row, j) => [...row].forEach((c, i) => {
        if (c !== ' ' && grid[y + j]?.[x + i] !== undefined) grid[y + j][x + i] = c;
    }));
}

/** Las filas, con una celda de aire por cada lado y el contorno en ella. */
function outlined(grid) {
    const [w, h] = [grid[0].length, grid.length];
    const on = (x, y) => (grid[y]?.[x] ?? '.') !== '.';
    return Array.from({ length: h + 2 }, (_, j) => Array.from({ length: w + 2 }, (__, i) => {
        const [x, y] = [i - 1, j - 1];
        if (on(x, y)) return grid[y][x];
        return on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) ? '|' : '.';
    }).join(''));
}

/** La cabeza sin grietas ni cara. */
let stoneHead = null;

/**
 * La cabeza con `healed` grietas ya de oro. Mira a la izquierda, al Dino.
 * @param {number} healed   0 … CRACKS
 * @param {{ sings?: boolean }} [o]  Con la boca abierta.
 */
export function headRows(healed, { sings = false } = {}) {
    // La piedra es la misma en todas: se talla una vez.
    stoneHead ??= rock(HEAD.w, HEAD.h, OUTLINE, FACETS);
    const g = stoneHead.map((row) => [...row]);
    CRACK_PATHS.forEach((path, k) => {
        const gold = k < healed;
        // Un hilo de sombra debajo: la grieta tiene fondo.
        stroke(g, path.map(([x, y]) => [x, y + 1]), (x, y) => { g[y][x] = gold ? '+' : '~'; });
        stroke(g, path, (x, y) => { g[y][x] = gold ? '$' : 'P'; });
    });
    // Las cejas, dos lajas inclinadas, y las cuencas debajo.
    const [lit, mid] = healed >= CRACKS ? ['Q', '$'] : ['^', 'P'];
    const eye = ['kkkkkkkkkkk', 'kkkkkkkkkkk', 'kkkkkkkkkkk', `k${lit}${mid.repeat(3)}kkkkkk`, `k${mid.repeat(4)}kkkkkk`, ' kkkkkkkkk '];
    paint(g, 7, 26, eye);
    paint(g, 29, 26, eye);
    paint(g, 4, 21, ['5555           ', '566666666      ', '7666666666666  ', ' :777777777777:', '  :::::::::::: ', '     :::::::   ']);
    paint(g, 27, 21, ['          5666 ', '     666666777 ', '  66666667777: ', ' 677777777:::: ', ' ::::::::::::  ', '   :::::::     ']);
    if (sings) paint(g, 13, 41, ['    kkkkkkkkkkkkkkkk    ', '  kkkk$$$$$$$$$$$kkkkk  ', ' kkk$$$QQQQQQQ$$$$$kkkk ', ' kk$$QQQQQQQQQQQ$$$$kkk ', ' kkk$$$QQQQQQQ$$$$$kkk  ', '  kkkk$$$$$$$$$$kkkk    ', '    kkkkkkkkkkkkkk      ']);
    return outlined(g);
}

/**
 * Sus ojos cuando toca él: encendidos, encima de los de la cabeza (que es como los tiene
 * cuando escucha). A quién le toca se ve en su cara, sin leer nada.
 */
function eyesRows() {
    const g = Array.from({ length: HEAD.h }, () => Array.from({ length: HEAD.w }, () => '.'));
    const eye = ['kPPPPkkkkkk', 'PHHHHPkkkkk', 'PHQQQHPkkkk', 'PHQQQHPkkkk', 'kPHHHPkkkkk', ' kPPPkkkkk '];
    paint(g, 7, 26, eye);
    paint(g, 29, 26, eye);
    const air = '.'.repeat(HEAD.w + 2);
    return [air, ...g.map((r) => `.${r.join('')}.`), air];
}

/** Un puño de piedra, con sus cuatro nudillos y una grieta en el dorso. */
const FIST = Object.freeze([
    '......555555P5566......',
    '....555566666PP66677...',
    '..55556666666~P66667777',
    '.5555666666666PP6667777',
    '.556666666666~~66677777',
    '5555:55566:55666:666777',
    '5566:55666:56666:666677',
    '5666:56666:66667:667777',
    '5666:66667:66667:667777',
    '6667:66667:66677:677777',
    '6667:66677:66777:77777:',
    '6677:66777:67777:7777::',
    '6777:67777:77777:777:::',
    '7777:7777::7777::77::..',
    '.77:.:777:.:77:..::....',
    '..:...:::...::.........',
]);
export const fistRows = (healed = false) => outlined((healed ? recolor(FIST, { P: '$', '~': '+' }) : FIST).map((r) => [...r]));

/**
 * Una roca de las que lanza (T16.7): un canto redondo con una luz dentro. Redonda, para que
 * se vea que se devuelve y no que se esquiva: las rocas que eran antes parecían pinchos.
 * La luz es del color de «pulsa a ritmo»; en las que piden más precisión, rosa.
 *
 * @param {number} r         Radio, en celdas.
 * @param {string} core      Tinta de la luz.
 */
function boulder(r, core) {
    const n = 2 * r + 1;
    return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (__, x) => {
        const [dx, dy] = [x - r, y - r];
        const d = Math.hypot(dx, dy);
        if (d > r + 0.3) return '.';
        const glow = Math.abs(dx) + Math.abs(dy);
        if (glow <= 1) return 'Q';
        // La luz ocupa casi media roca: es lo que se lee a cualquier hora (`body` en su kind).
        if (d < r * 0.68) return core;
        return stone(-(0.55 * dx + 0.85 * dy) / r + (hash(x >> 1, y >> 1) > 0.8 ? -0.35 : 0.05));
    }).join(''));
}
const SHARD = boulder(5, 'C');
const HARD_SHARD = boulder(6, 'P');
const recolor = (rows, map) => rows.map((r) => [...r].map((c) => map[c] ?? c).join(''));
/** Cuando el rugido ya la alcanza, arde en blanco; devuelta, es de oro. */
const HOT = Object.freeze({ 5: 'Q', 6: 'Q', 7: '5', ':': '6', C: 'Q', P: '^' });
const GOLD = Object.freeze({ 5: 'Q', 6: '$', 7: '$', ':': '+', C: 'Q', P: 'Q' });

/**
 * El aro donde se devuelven, en blanco: el color lo pone el tinte. El de las rojas es del
 * tamaño de la roca (T16.10): se ve que esa hay que clavarla, sin fiarlo solo al color.
 */
const RING_R = Object.freeze({ ring: 9, ringTight: 7 });
const ring = (r) => Array.from({ length: 2 * r + 1 }, (_, y) => Array.from({ length: 2 * r + 1 }, (__, x) => (
    Math.abs(Math.hypot(x - r, y - r) - (r - 0.8)) < 0.95 ? 'W' : '.'
)));

/** El rugido: un arco que se abre. */
function waveRows(r) {
    const h = 2 * r + 1;
    const w = Math.ceil(r * 0.62) + 2;
    return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (__, x) => {
        const d = Math.hypot((x - 0) / 0.62, y - r);
        return Math.abs(d - r) < 0.75 && Math.abs(y - r) < r * 0.9 ? 'Q' : Math.abs(d - r + 1.5) < 0.75 && Math.abs(y - r) < r * 0.7 ? 'C' : '.';
    }).join(''));
}

/** Todos los dibujos, por su nombre. */
export function duelDrawings() {
    const out = { sing: headRows(CRACKS, { sings: true }), eyes: eyesRows(), fist: fistRows(), fistGold: fistRows(true) };
    for (let n = 0; n <= CRACKS; n++) out[`head${n}`] = headRows(n);
    for (const [name, rows] of [['shard', SHARD], ['hard', HARD_SHARD]]) {
        const cells = (map) => outlined((map === null ? rows : recolor(rows, map)).map((r) => [...r]));
        out[name] = cells(null);
        out[`${name}Hot`] = cells(HOT);
        out[`${name}Gold`] = cells(GOLD);
    }
    for (const [name, r] of Object.entries(RING_R)) out[name] = outlined(ring(r));
    for (const [name, word] of [['key', 'Espacio'], ['touch', 'Toca']]) {
        out[name] = capRows(word);
        out[`${name}Down`] = capRows(word, true);
    }
    [6, 10, 14, 18].forEach((r, i) => { out[`wave${i}`] = waveRows(r); });
    return out;
}
