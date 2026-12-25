// Lo que vive en el mar de los piratas (T12.3, doc 13): una ballena, orcas y gaviotas; y
// los barcos que se ven lejos, uno de verdad y otro que no debería estar ahí.
//
// Las ballenas y las orcas se dibujan de la línea del agua hacia arriba: lo que está
// debajo no se ve. Miran a la derecha, como el Dino. Puro y sin Pixi.

import { hash, hash2, sheet } from './artKit.js';
import { beastSheet } from './beastKit.js';
import { SHIP_ROWS, SHIP_WATERLINE } from './storyArt.js';

/** Tintas: B b, el lomo; A, la panza; Q, espuma y agua que salta; G, gaviota. */
export const SEA_LIFE_INKS = Object.freeze({
    B: ['back', 'O'], b: ['back', 'o'], A: ['belly', 'O'], a: ['belly', 'o'],
    Q: ['foam', 'O'], G: ['gull', 'O'], g: ['gull', 'o'],
});

const WALK = ['walk0', 'walk1', 'walk2', 'walk3'];
/** El salto de la ballena: sale, se enseña entera y vuelve a caer. */
export const BREACH = Object.freeze(['breach0', 'breach1', 'breach2', 'breach3', 'breach4', 'breach5']);
const BREACH_DEPTH = Object.freeze([-36, -20, -5, 0, -9, -25]);
export const SEA_LIFE_POSES = Object.freeze({
    whale: Object.freeze([...WALK, 'blow0', 'blow1', 'tail', ...BREACH, 'gone']),
    orca: Object.freeze([...WALK, 'leap', 'under']),
    gull: Object.freeze(WALK),
});

/** Espuma a ras del agua, entre dos columnas. */
function foam(s, x0, x1, seed, high = 1) {
    for (let x = x0; x <= x1; x++) {
        if (hash(x, seed) < 0.7) s.put(x, 0, 'Q');
        for (let u = 1; u < high; u++) if (hash2(x, u, seed + 1) < 0.5 - u * 0.11) s.put(x, u, 'Q');
    }
}

function whale(pose) {
    const { s, ellipse, stroke } = beastSheet(82, 58, 'stand');
    if (pose === 'tail') {
        // La cola en alto: se va hacia abajo.
        stroke([[36, -4], [35, 6], [33, 15], [32, 20]], 9, 4, (a) => (a > 0.1 ? 'B' : 'b'));
        stroke([[32, 20], [25, 25], [16, 25.5], [9, 21]], 5.5, 1.4, 'b');
        stroke([[32, 20], [39, 25.5], [47, 26.5], [55, 23]], 5.5, 1.4, 'B');
        foam(s, 24, 48, 3, 3);
        return s.rows();
    }
    if (pose === 'gone') return s.rows();
    if (pose.startsWith('breach')) {
        const low = BREACH_DEPTH[Number(pose.slice(6))];
        // Medio cuerpo fuera, con la panza a la luz y la aleta abierta.
        const spine = [[24, -8], [30, 8], [39, 24], [50, 38], [58, 46]].map(([x, u]) => [x, u + low]);
        stroke(spine, 22, 11, (a, along, b) => (a * 0.8 - b * 0.6 > 0.2 ? ((Math.round(along * 60) % 3 === 0) ? 'a' : 'A') : a * 0.8 - b * 0.6 < -0.24 ? 'b' : 'B'));
        ellipse([60, 47.5 + low, 6.6, 5.4], (x, u, dx, du) => (dx * 0.6 - du > 0.35 ? 'A' : 'B'));
        stroke([[41, 22 + low], [51, 19 + low], [59, 12 + low]], 6, 2.4, 'b');
        s.put(56, 49 + low, 'b').put(57, 49 + low, 'b');
        foam(s, 8 - low / 3, 48 + low / 4, 5 - low, low < -30 ? 10 : 7);
        return s.rows();
    }
    const n = Number(pose.slice(-1));
    const rise = pose.startsWith('blow') ? 1 : [0, 0.6, 1, 0.5][n];
    ellipse([40, -9 + rise, 33, 18], (x, u, dx, du) => (du > 0.78 || (dx > 0.45 && du > 0.55) ? 'B' : 'b'));
    // La aletita del lomo y el bulto de la cabeza.
    stroke([[19, 4 + rise], [15, 8 + rise], [11, 8.5 + rise]], 4, 1.4, 'b');
    foam(s, 5, 76, 11 + n, 2);
    if (pose.startsWith('blow')) {
        const tall = n === 0 ? 25 : 32;
        for (let u = 0; u < tall; u++) {
            const spread = 1 + (u / tall) ** 2 * 8;
            for (const side of [-1, 1]) {
                const x = Math.round(62 + side * spread * (0.5 + 0.6 * hash(u, 7 + n + side)));
                s.put(x, 9 + u, 'Q');
                if (u < tall * 0.6 || hash(u, 9 + n) < 0.5) s.put(x + side, 9 + u, 'Q');
            }
        }
    }
    return s.rows();
}

function orca(pose) {
    const { s, ellipse, stroke } = beastSheet(46, 30, 'stand');
    if (pose === 'under') {
        foam(s, 12, 30, 4);
        return s.rows();
    }
    if (pose === 'leap') {
        stroke([[4, 7], [12, 15], [22, 18.5], [32, 15], [40, 7]], 5, 9, (a, along, b) => (b < -0.12 && along > 0.3 ? 'A' : b > 0.2 ? 'B' : 'b'));
        ellipse([40, 7.5, 4.6, 4], (x, u, dx, du) => (du < -0.2 ? 'A' : 'B'));
        stroke([[21, 21], [18.5, 26], [15.5, 29]], 5, 1.2, 'b');
        stroke([[4, 7], [0.5, 9]], 3, 1, 'b');
        stroke([[4, 7], [2, 2.5]], 3, 1, 'b');
        s.box(35, 11, 37, 12, 'A');
        return s.rows();
    }
    const n = Number(pose.slice(4));
    const rise = [0, 1, 1.6, 0.8][n];
    ellipse([22, -7 + rise, 17, 11], (x, u, dx, du) => (du > 0.75 ? 'B' : 'b'));
    stroke([[19, 2 + rise], [16.5, 9 + rise], [13, 14 + rise]], 6.4, 1.2, 'b');
    foam(s, 5, 39, 21 + n, 2);
    return s.rows();
}

const GULLS = Object.freeze([
    ['GG.........GG', '.GGg.....gGG.', '...GG...GG...', '....GGGGG....', '......g......'],
    ['.............', 'GGg.......gGG', '..GGGg.gGGG..', '....GGGGG....', '......g......'],
    ['.............', '.............', '....GGGGG....', '..GGGg.gGGG..', 'GGg...g...gGG'],
    ['.............', 'GGg.......gGG', '..GGGg.gGGG..', '....GGGGG....', '......g......'],
]);

export function seaLifeRows(who, pose) {
    if (who === 'whale') return whale(pose);
    if (who === 'orca') return orca(pose);
    return GULLS[Number(pose.slice(4))];
}

// ---------- Los barcos ----------

/** Tintas de los barcos: las velas, el casco y lo que se enciende; `ghost…`, las del errante. */
export const FLEET_INKS = Object.freeze({
    O: ['sail', 'O'], o: ['sail', 'o'], q: ['hull', 'O'], k: ['hull', 'q'], w: ['window', 'O'],
    M: ['ghostSail', 'O'], m: ['ghostSail', 'o'], N: ['ghostHull', 'O'], n: ['ghostHull', 'o'], L: ['ghostLight', 'O'],
    G: ['gull', 'O'], g: ['gull', 'o'],
});
export const FLEET_POSES = Object.freeze({ galleon: Object.freeze(['stand']), homeward: Object.freeze(['stand']), ghost: Object.freeze(['haunt0', 'haunt1']), gull: SEA_LIFE_POSES.gull });

/** Un dibujo al doble de tamaño con los bordes alisados (Scale2x), con todas sus tintas. */
function scale2x(rows) {
    const at = (y, x) => rows[y]?.[x] ?? '.';
    const out = [];
    for (let y = 0; y < rows.length; y++) {
        let a = '';
        let b = '';
        for (let x = 0; x < rows[y].length; x++) {
            const [p, up, dn, lf, rt] = [at(y, x), at(y - 1, x), at(y + 1, x), at(y, x - 1), at(y, x + 1)];
            a += lf === up && lf !== dn && up !== rt ? up : p;
            a += up === rt && up !== lf && rt !== dn ? rt : p;
            b += dn === lf && dn !== rt && lf !== up ? lf : p;
            b += rt === dn && rt !== up && dn !== lf ? dn : p;
        }
        out.push(a, b);
    }
    return out;
}

const afloat = SHIP_ROWS.slice(0, SHIP_WATERLINE);

/**
 * El errante: el doble de grande, con las velas hechas jirones, el casco comido y un farol
 * en cada tronera. Tan alto como los barcos de verdad que ya no existen.
 */
function ghostShip(flicker) {
    const big = scale2x(afloat);
    const rows = big.map((row, y) => [...row].map((c, x) => {
        if (c === '.') return '.';
        if (c === 'O' || c === 'o') {
            const hole = hash2(x >> 2, y >> 2, 41) + hash2(x >> 1, y >> 1, 42) * 0.5;
            const hem = 'Oo'.includes(big[y + 6]?.[x] ?? '.') ? 0 : 0.42;
            return hole + hem > 1.16 ? '.' : c === 'O' ? 'M' : 'm';
        }
        if (c === 'k' || c === 'w') return hash2(x >> 1, y >> 1, flicker ? 44 : 43) < 0.9 ? 'L' : 'n';
        if (y > big.length - 22 && hash2(x >> 2, y >> 1, 45) < 0.09) return '.';
        return hash2(x >> 1, y >> 1, 46) < 0.24 ? 'n' : 'N';
    }));
    // La tripulación, en cubierta: [columna, alto de los pies]. No se están quietos.
    CREW.forEach(([x0, up], i) => CREW_ROWS.forEach((r, y) => [...r].forEach((c, x) => {
        const row = rows[rows.length - up - CREW_ROWS.length + y - ((i % 2 === 1) === flicker ? 1 : 0)];
        if (c !== '.' && row?.[x0 + x] !== undefined) row[x0 + x] = 'L';
    })));
    return rows.map((r) => r.join(''));
}
const CREW = Object.freeze([[11, 24], [30, 18], [85, 20]]);
const CREW_ROWS = Object.freeze(['....LLL', '....LLL', 'L...LL.', 'LL.LLL.', '.LLLLL.', '..LLL..', '..L.L..']);

export function fleetRows(who, pose) {
    if (who === 'gull') return seaLifeRows(who, pose);
    if (who === 'ghost') return ghostShip(pose === 'haunt1');
    if (who === 'homeward') return afloat.map((r) => [...r].reverse().join(''));
    return afloat;
}
