// La Era glacial en la portada de un nivel (T12.2): los picos, la manada, el arco y la
// costa con sus pinos, en las celdas grandes de una postal (coverLand.js).

import { hash } from '../../game/entities/scenery/artKit.js';
import { GLACIER_LIGHT, herdColors } from '../../game/entities/scenery/glacierLight.js';
import { landCover, stampOn } from './coverLand.js';

const PERIOD = 116;

const PINE = ['...S...', '..SPS..', '..PPP..', '.SPPPS.', '..PPP..', 'SPPPPPS', '.PPPPP.', 'SPPPPPS', '...T...'];
const MAMMOTH = ['....ff..', '.ffffff.', 'ffffffff', 'fffffftf', 'ff.ff..t', 'ff.ff...'];
const CALF = ['...ff', 'fffff', 'f.f.f'];

const INKS = { S: 'snow', s: 'snowShade', I: 'ice', i: 'iceMid', j: 'iceDeep', P: 'pine', T: 'wood', R: 'rock' };

const LANES = {
    peaks: { haze: 0.5, base: 22, shift: 0.5, paint: paintPeaks },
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

function paintPeaks(dot) {
    const peaks = [[10, 9], [27, 14], [44, 8], [62, 12], [80, 16], [101, 10]];
    for (const [cx, h] of [...peaks].sort((a, b) => b[1] - a[1])) {
        for (let dx = -h; dx <= h; dx++) {
            const top = Math.round(h - Math.abs(dx) * 1.05);
            for (let u = 0; u < top; u++) {
                const snow = u > h * 0.5 + (hash(cx + dx, 3) - 0.5) * 3;
                dot((cx + dx + PERIOD) % PERIOD, u, snow ? (dx > 0 ? 'S' : 's') : 'R');
            }
        }
    }
}

function paintShelf(dot) {
    for (let x = 0; x < PERIOD; x++) dot(x, 0, 'S');
}

const facet = (x, seed) => 'Iijij'[Math.floor(hash(x >> 1, seed) * 5)];

/** El arco, con su hueco, y un iceberg. */
function paintArch(dot) {
    const [x0, w, h] = [62, 30, 17];
    for (let i = 0; i < w; i++) {
        const t = (i - w / 2) / (w / 2);
        const top = Math.round(Math.min(h * (1 - 0.3 * t * t), 4 + Math.min(i + 1, w - i) * 5));
        for (let u = 0; u < top; u++) {
            if (((i - w * 0.54) / (w * 0.28)) ** 2 + (u / (h * 0.66)) ** 2 < 1) continue;
            dot(x0 + i, u, u === top - 1 ? 'S' : facet(i, 7));
        }
    }
    for (let i = 0; i < 14; i++) {
        const top = Math.min(5 - Math.round(i * 0.2), i + 1, 14 - i + 1);
        for (let u = 0; u < top; u++) dot(100 + i, u, u === top - 1 ? 'S' : facet(i, 9));
    }
}

/** El acantilado con sus pinos y la cueva. */
function paintCoast(dot) {
    const x0 = 8;
    for (let i = 0; i < 38; i++) {
        const top = i < 17 ? 11 : i < 35 ? 16 : 5;
        for (let u = 0; u < top; u++) {
            const cave = Math.abs(i - 26) < 4 - (u > 5 ? 1 : 0) - (u > 6 ? 2 : 0) && u < 8;
            const drip = u >= top - 3 && hash(i, 13) < 0.4;
            dot(x0 + i, u, cave ? 'j' : u === top - 1 ? 'S' : u === top - 2 ? (hash(i, 12) < 0.6 ? 'S' : 's') : drip ? 'S' : facet(i, 11));
        }
    }
    for (const [px, up] of [[1, 11], [8, 11], [18, 16]]) {
        stampOn(dot, PINE, x0 + px, up);
    }
}
