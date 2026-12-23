// La Era glacial en la portada de un nivel (T12.2): los picos, la manada, el arco y la
// costa con sus pinos, en las celdas grandes de una postal (coverLand.js).

import { hash } from '../../game/entities/scenery/artKit.js';
import { GLACIER_LIGHT, herdColors } from '../../game/entities/scenery/glacierLight.js';
import { landCover, stampOn } from './coverLand.js';

const PERIOD = 116;

const PINE = ['...S...', '..SSS..', '..PpP..', '.SSSSS.', '.PPpPP.', 'SSSSSSS', 'PpPPPpP', '...T...', '...T...'];
const PINE_BIG = ['....S....', '...SSS...', '...PpP...', '..SSSSS..', '..PPpPP..', '.SSSSSSS.', '.PpPPPpP.', 'SSSSSSSSS', 'PPpPPPpPP', '....T....', '....T....', '....T....'];
const MAMMOTH = ['....ff..', '.ffffff.', 'ffffffff', 'fffffftf', 'ff.ff..t', 'ff.ff...'];
const CALF = ['...ff', 'fffff', 'f.f.f'];

const INKS = { S: 'snow', m: 'snowMid', s: 'snowShade', L: 'iceLight', I: 'ice', i: 'iceMid', j: 'iceDeep', P: 'pine', p: 'iceDeep', T: 'wood', R: 'rock', r: 'rockMid' };

const LANES = {
    peaks: { haze: 0.34, base: 22, shift: 0.5, paint: paintPeaks },
    shelf: { haze: 0.36, base: 21, shift: 0.7, paint: paintShelf },
    sea: { haze: 0.16, base: 15, shift: 1.2, paint: paintArch },
    coast: { haze: 0, base: 5, shift: 1.7, paint: paintCoast },
};

export const paintGlacierCover = landCover({ period: PERIOD, light: GLACIER_LIGHT, inks: INKS, lanes: LANES });

/** La manada, en la orilla: tres y la cría. */
export function paintHerdCover(ctx, layer, put) {
    const { fur, tusk } = herdColors(ctx.state);
    const base = ctx.groundRow - 21;
    const x0 = ctx.viewX + 52;
    const stamp = (rows, x) => rows.forEach((r, j) => [...r].forEach((c, i) => {
        if (c !== '.') put(ctx, x + i, base - rows.length + j, c === 't' ? tusk : fur);
    }));
    stamp(MAMMOTH, x0);
    stamp(MAMMOTH, x0 + 17);
    stamp(CALF, x0 + 11);
}

/** Conos anchos, con la nieve bajando en lenguas. */
function paintPeaks(dot) {
    const peaks = [[10, 9], [27, 16], [44, 8], [62, 12], [82, 18], [103, 10]];
    for (const [cx, h] of [...peaks].sort((a, b) => b[1] - a[1])) {
        const half = Math.round(h * 1.45);
        for (let dx = -half; dx <= half; dx++) {
            const top = Math.round(h * (1 - Math.abs(dx) / half) ** 1.15);
            for (let u = 0; u < top; u++) {
                const ray = Math.round((dx / (h - u + 2)) * 5);
                const snow = u > h * (0.72 - 0.45 * hash(ray + 40, cx));
                dot((cx + dx + PERIOD) % PERIOD, u, snow ? (dx > 0 ? 'S' : 'm') : dx > 0 ? 'R' : 'r');
            }
        }
    }
}

function paintShelf(dot) {
    for (let x = 0; x < PERIOD; x++) dot(x, 0, 'S');
}

/** Pocas caras y anchas, como en el paisaje. */
const facet = (x, seed) => 'IiIji'[Math.floor(hash(Math.floor((x + (seed % 3)) / 4), seed) * 5)];
/** La nieve de encima: `depth`, celdas bajo el lomo; `cap`, hasta dónde llega. */
const snowAt = (depth, cap) => (depth >= cap ? null : depth === cap - 1 ? 's' : depth === 0 ? 'S' : 'm');

/** El arco, con su hueco, y un iceberg. */
function paintArch(dot) {
    const [x0, w, h] = [60, 34, 21];
    for (let i = 0; i < w; i++) {
        const t = (i - w / 2) / (w / 2);
        const top = Math.round(Math.min(h * (1 - 0.28 * t * t), 4 + Math.min(i + 1, w - i) * 5));
        for (let u = 0; u < top; u++) {
            const hole = ((i - w * 0.53) / (w * 0.27)) ** 2 + (u / (h * 0.64)) ** 2;
            if (hole < 1) continue;
            const cap = snowAt(top - 1 - u, Math.min(3 + Math.round(hash(i >> 1, 5)), Math.round(top * 0.3)));
            dot(x0 + i, u, cap ?? (hole < 1.3 ? (i < w * 0.53 ? 'L' : 'j') : facet(i, 7)));
        }
    }
    for (let i = 0; i < 15; i++) {
        const top = Math.min(6 - Math.round(i * 0.22), i * 2 + 1, (15 - i) * 2);
        for (let u = 0; u < top; u++) dot(100 + i, u, u === top - 1 && i > 0 && i < 14 ? 'S' : facet(i, 9));
    }
}

/** El abrigo: el prado de nieve con sus pinos, la meseta de la cueva y los carámbanos. */
function paintCoast(dot) {
    const x0 = 6;
    for (let i = 0; i < 42; i++) {
        const top = i < 20 ? 13 : i < 38 ? 17 : 6;
        const cap = 4 + Math.round(1.6 * hash(i >> 1, 13));
        for (let u = 0; u < top - (i === 0 || i === 37 || i === 41 ? 1 : 0); u++) {
            const cave = Math.abs(i - 29) < 4 - (u > 5 ? 1 : 0) - (u > 6 ? 2 : 0) && u < 8;
            const rim = !cave && Math.abs(i - 29) < 5 - (u > 6 ? 1 : 0) - (u > 7 ? 2 : 0) && u < 9;
            const wall = i < 20 || (i > 20 && i < 38) ? (hash((i >> 2) + (u >> 2) * 9, 11) < 0.5 ? 'R' : 'r') : facet(i, 11);
            dot(x0 + i, u, cave ? 'j' : rim ? 's' : snowAt(top - 1 - u, cap) ?? wall);
        }
    }
    for (const [rows, px, up] of [[PINE_BIG, 1, 12], [PINE, 11, 12], [PINE, 21, 16]]) stampOn(dot, rows, x0 + px, up);
}
