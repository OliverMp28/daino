// Vestuario de la Prehistoria (T12.5, doc 13): los mismos obstáculos de siempre, hechos
// de lo que hay en el valle.
//
//   saguaro      → un huevo que se abre, con su cría asomada    hilera → la nidada entera
//   cactus ancho → un peñasco con musgo                         medusa → un panal colgado de una liana
//   mochila      → dos troncos huecos atados con lianas
//
// El pterodáctilo no cambia: está en su casa. Se carga bajo demanda con la escena. Datos
// puros, sin Pixi.

import { GATE } from '../../config.js';
import { rockWall } from '../wallArt.js';
import { hangerOf, sheet, stampOn, wardrobe } from './kit.js';

// La cría mira hacia Daino (12×24, como el saguaro). Llena su caja: lo que choca es lo
// que se ve.
const hatchling = Object.freeze([
    '..999999t...',
    '.99999999t..',
    '999W99999tt.',
    '999K999999t.',
    '99999999999t',
    '9999999T99t.',
    'TTTTTTTT99t.',
    '.kkkTTT999tt',
    '.TTTTT9999t.',
    '..TTTT99999t',
    '9..TTT9999t.',
    '99TTTT9999tt',
    'S9TTTTT999.S',
    'SS8TTTT99S8S',
    'SSSS8TT9SSSS',
    'SSSSSSSSSSSS',
    'SSS8SSSSSS8S',
    'SSSSSSS8SSS8',
    'SSSSSSSSSSS8',
    '8SS8SSSS8SS8',
    '.8SSSSSSSS8.',
    '.88SSSSSS88.',
    '1.888SS888.1',
    '212888888212',
]);
/** Su hermana, que aún lleva la cáscara de sombrero: una nidada no es un sello repetido. */
const hatchlingHat = Object.freeze([
    '...SSSS8....',
    '..SSS8SSS8..',
    '.SSSSSSSS88.',
    'S8S9SS9S8S8.',
    '999W99999tt.',
    '999K999999t.',
    '99999999999t',
    'TTTTTTTT99t.',
    '.TTTTTT999t.',
    '..TTTT9999tt',
    '..TTTT99999t',
    '9.TTTT9999t.',
    'S99TTTT999.S',
    'SS8TTTT99S8S',
    'SSSS8TT9SSSS',
    'SS8SSSSSSSSS',
    'SSSSSS8SSSS8',
    'SSSSSSSSS8S8',
    'S8SSSSSSSSS8',
    '8SSSS8SSSS88',
    '.8SSSSSSSS8.',
    '.88SSSS8S88.',
    '1.888SS888.1',
    '212888888212',
]);

/** El peñasco: tres piedras apoyadas unas en otras, con musgo encima y hierba al pie (25×17). */
const boulder = (() => {
    const [w, h] = [25, 17];
    const s = sheet(w, h);
    // [centro, medio ancho, fila de arriba, por dónde cae su arista]
    for (const [cx, r, top, lean] of [[18.4, 6.6, 2, 0.18], [5.8, 6.6, 4, 0.03], [12, 9, 0, 0.18]]) {
        for (let y = top; y < h; y++) {
            const v = (y - top) / (h - top);
            const half = r * Math.min(1, 0.5 + 1.5 * v ** 0.8);
            for (let x = 0; x < w; x++) {
                const dx = (x - cx) / half;
                if (Math.abs(dx) > 1) continue;
                // Tres caras limpias: la de arriba, la que da a la luz y la que no.
                const face = v < 0.24 - 0.12 * dx ? 0 : dx > lean + 0.3 * v ? (v > 0.62 ? 1.4 : 0.7) : dx > -0.5 + 0.2 * v ? 1.3 : 2.2;
                const tone = dx < -0.93 ? 3 : Math.min(3, Math.round(face + (v > 0.86 ? 0.7 : 0)));
                s.put(x, y, '567:'[tone]);
            }
        }
    }
    for (const [x, y] of [[10, 5], [10, 6], [11, 7], [11, 8], [12, 9], [11, 10], [10, 11], [13, 9], [14, 10], [20, 9], [20, 10], [19, 11], [4, 10], [5, 11], [5, 12]]) s.put(x, y, ':');
    stampOn(s, ['..121...', '.12212..', '2.2..2..'], 9, 0);
    stampOn(s, ['.12.', '2122'], 18, 2);
    stampOn(s, ['121', '2.2'], 4, 4);
    [2, 3, 1, 2, 1, 0, 1, 1, 0, 0, 1, 2, 1, 0, 0, 1, 1, 0, 1, 2, 1, 1, 3, 2, 3].forEach((n, x) => {
        for (let k = 0; k < n; k++) s.put(x, h - 1 - k, k === n - 1 ? '1' : '2');
    });
    return s.rows();
})();

/**
 * El panal (14×34, como la medusa): anillos de cera que se cierran por abajo y la miel
 * que gotea. En el segundo fotograma, las gotas han bajado y las abejas están en otro
 * sitio.
 */
function hive(phase) {
    const f = GATE.floater;
    const s = sheet(f.wCells, f.hCells);
    const half = [3.6, 5.2, 6.2, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6.6, 6.6, 6, 6, 5, 4];
    half.forEach((r, y) => {
        for (let x = 0; x < f.wCells; x++) {
            const dx = x - 6.5;
            if (Math.abs(dx) > r - 0.4) continue;
            const ring = y % 4 === 3;
            s.put(x, y, ring ? 'h' : dx > r * 0.3 && dx < r * 0.72 ? 'l' : dx < -r * 0.6 ? 'h' : 'f');
        }
    });
    // La entrada, con su reborde.
    for (const [x0, x1, y] of [[4, 8, 10], [3, 9, 11], [3, 9, 12], [3, 9, 13], [4, 8, 14]]) for (let x = x0; x <= x1; x++) s.put(x, y, x === x0 || x === x1 || y === 10 || y === 14 ? 'l' : 'k');
    // La miel: tres chorros gordos que acaban en gota.
    [[0, 3, 18, 15], [5, 4, 20, 12], [11, 3, 18, 15]].forEach(([x0, w, y0, len], i) => {
        const n = len + ((phase + i) % 2);
        for (let k = 0; k < n && y0 + k < f.hCells; k++) {
            const tip = k === n - 1;
            for (let c = tip ? 1 : 0; c < w - (tip ? 1 : 0); c++) s.put(x0 + c, y0 + k, c === 0 ? 'h' : c === w - 1 && !tip ? 'l' : 'f');
        }
    });
    for (const [x, y] of phase === 0 ? [[2, 21], [11, 26]] : [[3, 25], [10, 22]]) {
        s.put(x, y, 'F');
        s.put(x + 1, y, 'K');
    }
    return s.rows();
}

const VINE = ['.22..', '..2..', '..21.', '..2..', '.122.', '..2..', '..22.', '1.2..', '.12..', '..2..'];

/** Dos troncos huecos atados a la espalda (sobre la rejilla del Dino, como la mochila). */
const logPack = Object.freeze(Array.from({ length: 21 }, (_, y) => ({
    3: '.....ff.ff...........',
    4: '....fkhfkh...........',
    5: '....fhhfhh...........',
    6: '....22222222.........',
    7: '....fhhfhh..2........',
    8: '....fhhfhh...2222....',
    9: '....22222222.........',
    10: '....fhhfhh...........',
    11: '.....kk.kk...........',
}[y] ?? '.....................')));

/** Un desprendimiento viejo: arenisca con musgo encima, lianas y hierba al pie. */
function mossyWall(h, hard) {
    const s = rockWall(h, hard ? 'h&&3' : 'ST8h');
    [3, 4, 5, 4, 3, 3, 5, 6, 4, 3, 2, 3, 4, 6, 5, 3, 3, 2].forEach((d, x) => {
        for (let y = 0; y < d; y++) s.put(x, y, y > d - 2 ? '2' : y === 0 && x % 3 === 1 ? '.' : '1');
    });
    for (const [x0, len] of [[4, 0.45], [13, 0.62]]) for (let y = 4; y < h * len; y++) {
        const x = x0 + [0, 0, 1, 1, 0, -1, -1, 0][y % 8];
        s.put(x, y, '2');
        if (y % 5 === 2) s.put(x + 1, y, '1');
    }
    [2, 3, 1, 2, 1, 0, 1, 1, 0, 1, 2, 1, 0, 1, 1, 2, 3, 2].forEach((n, x) => {
        for (let k = 0; k < n; k++) s.put(x, h - 1 - k, k === n - 1 ? '1' : '2');
    });
    return s.rows();
}

const HANG = 'No saltes bajo el panal: salta en el hueco';

export const PREHISTORY_WARDROBE = wardrobe({
    id: 'prehistory',
    standing: [hatchling, hatchlingHat],
    wide: boulder,
    floater: [hive(0), hive(1)],
    wall: mossyWall,
    sprites: { jetpack: logPack },
    hanger: hangerOf(VINE),
    bodies: { cactusSmall: '9', cactusWide: '6', cactusRow: '9', gate: 'f', pteroA: 'P', wall: 'T', wallLow: 'T', wallTall: 'T' },
    hints: {
        gate: Object.freeze({ label: 'Panal colgante', keys: HANG, touch: HANG, color: 0xffb648 }),
    },
});
