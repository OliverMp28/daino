// La Ciudad y la Tormenta en la portada de un nivel (T12.3): el museo con su esqueleto,
// el letrero del dinosaurio, el globo, los fuegos y el que duerme (coverLand.js).

import { CITY_LIGHT, cityFolkColors } from '../../game/entities/scenery/cityLight.js';
import { FIREWORKS } from '../../game/entities/scenery/cityHours.js';
import { hash } from '../../game/entities/scenery/artKit.js';
import { titanColors } from '../../game/entities/scenery/titanLight.js';
import { trackAt } from '../../game/scenes/stories/index.js';
import { landCover, stampOn } from './coverLand.js';

const PERIOD = 126;

const MUSEUM = [
    '............SSSSSSS............',
    '..........SSKKKKKKKSS..........',
    '.........SKKKKKKKKKKKS.........',
    '........SKKKKKKKKKKKKKS........',
    'SSSSSSSSKKKKKKKKKKKKKKKSSSSSSSS',
    'zzzzzzzSKKKKKKKKKKKKKKKSzzzzzzz',
    '.sssssRSKKKKKKKKKKKKKKKSRsssss.',
    '.sGsGsRSKKKKKKKKKKKKKKKSRsGsGS.',
    '.sGsGsRSKKKKKKKKKKKKKKKSRsGsGS.',
    '.sGsGsrSKKKKKKKKKKKKKKKSrsGsGS.',
    '.sGsGssSKKKKKKKKKKKKKKKSssGsGS.',
    '.ssssssSgggggggggggggggSsssssS.',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
];
const BONES = ['.......ooo', '.......oo.', 'o.....oo..', '.oo.ooo...', '...oooo...', '....oo....', '...o..o...', '...oo.oo..'];
const NEON = ['.......CCCC', '.......C.CC', '.......CCCC', 'C.....CC...', 'CC...CCCC..', 'CCCCCCC.C..', '.CCCCCC....', '..CCCC.....', '...C.C.....', '...C.CC....'];
const HOUSE = ['bbbbbbbbbbbbbbb', 'bGKbGGbKGbGGbKb', 'bbbbbbbbbbbbbbb', 'bKGbGKbGGbKGbGb', 'bbbbbbbbbbbbbbb', 'RSRSRSRSbbbbbbb', 'GGGGGGGGbbgggbb', 'GGGGGGGGbbgggbb'];
const TREE = ['..PPP..', '.PPPPP.', 'PPPPPPP', '.PPPPP.', '...b...', '...b...', '...b...'];
/** Un vagón, de abajo arriba. */
const TRAIN_CAR = ['TTTTTTTTTTTTTT', 'RRRRRRRRRRRRRR', 'TGGTGGTGGTGGTT', '.TTTTTTTTTTTT.'];
/** El globo: uno como Daino, hinchado, con su bufanda y sus cuerdas. */
const BALLOON = ['......LLLLLL..', '.....LHHHHHHL.', '.....LHHEHHHHL', '.....LHHHHHHHL', '.LL..LHHHHLLL.', 'LHHL.RRRRRL...', 'LHHHLHHHHHL...', 'LHHHHHHHHHHL..', '.LHHHHHHHHHL..', '.LhHHHHHHHL...', '..LhhhhhhhL...', '..LhhLLhhL....', '...LL..LL.....', '...e....e.....', '..e......e....', '..e......e....', '.e........e...'];

const INKS = { S: 'stone', s: 'wall', z: 'wall', R: 'cloth', r: 'cloth', G: 'glow', g: 'glow', K: 'dark', b: 'brick', P: 'leaf', C: 'sign', N: 'neon', M: 'steel' };

const avenue = landCover({
    period: PERIOD,
    light: CITY_LIGHT,
    inks: INKS,
    lanes: {
        rail: { haze: 0.18, base: 0, shift: 0, paint: paintRail },
        avenue: { haze: 0, base: 0, shift: 1.7, paint: paintAvenue },
    },
});

function paintRail(dot) {
    for (let x = 0; x < PERIOD; x++) {
        dot(x, 15, 'M');
        if (x % 14 < 1) for (let u = 0; u < 15; u++) dot(x, u, 'M');
    }
}

function paintAvenue(dot) {
    stampOn(dot, MUSEUM, 40, 0);
    stampOn(dot, TREE, 74, 0);
    stampOn(dot, TREE, 32, 0);
    stampOn(dot, HOUSE, 86, 0);
    for (let x = 88; x < 99; x++) dot(x, 8, 'M');
    stampOn(dot, NEON, 88, 9);
}

/** La avenida, con el esqueleto en su vitrina. */
export function paintCityCover(ctx, layer, put) {
    avenue(ctx, layer, put);
    if (layer.params.lane !== 'avenue') return;
    const off = Math.round(ctx.pan * 1.7) % PERIOD;
    const { bone } = cityFolkColors(ctx.state);
    for (let x = ctx.viewX - PERIOD - off; x < ctx.cols; x += PERIOD) stampOn((dx, up) => put(ctx, x + dx, ctx.groundRow - 1 - up, bone), BONES, 51, 2);
}

/** Dos vagones por el viaducto. */
export function paintTrainCover(ctx, layer, put) {
    const c = cityFolkColors(ctx.state);
    const inks = { T: c.train, R: c.scarf, G: c.pane };
    const x0 = ctx.viewX + 8 + ((ctx.pan * 5) % 31);
    for (const off of [0, 15]) stampOn((dx, up) => put(ctx, dx, ctx.groundRow - 1 - up, inks[TRAIN_CAR[up - 16][dx - x0 - off]]), [...TRAIN_CAR].reverse(), x0 + off, 16);
}

export function paintBalloonCover(ctx, layer, put) {
    const c = cityFolkColors(ctx.state);
    const inks = { H: c.skin, h: c.skinShade, R: c.scarf, E: c.line, L: c.line, e: c.line };
    const x0 = ctx.viewX + 56 + (ctx.pan % 19);
    BALLOON.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch !== '.') put(ctx, x0 + x, ctx.groundRow - 47 + y, inks[ch], ch === 'e' ? 0.6 : 1);
    }));
}

/** Los fuegos, abiertos. */
export function paintFireworksCover(ctx, layer, put) {
    const k = trackAt(FIREWORKS, ctx.state.hour);
    if (k < 0.2) return;
    for (const [cx, cy, r, c, seed] of [[52, 18, 10, [1, 0.48, 0.72], 1], [92, 13, 8, [0.45, 0.9, 1], 2], [72, 27, 6, [1, 0.82, 0.4], 3]]) {
        for (let i = 0; i < 18; i++) {
            const a = ((i + hash(i, seed) * 0.5) / 18) * Math.PI * 2;
            for (const [f, alpha] of [[1, 1], [0.8, 0.6], [0.5, 0.35]]) put(ctx, ctx.viewX + cx + Math.round(Math.cos(a) * r * f), cy + Math.round(Math.sin(a) * r * f), c, alpha * k);
        }
    }
}

/** El que duerme: un monte con pinos… que de noche anda. */
export function paintTitanCover(ctx, layer, put) {
    const c = titanColors(ctx.state);
    const up = ctx.state.hour > 19.4 && ctx.state.hour < 28.8;
    const x0 = ctx.viewX + 34;
    const base = ctx.groundRow - (up ? 12 : 4);
    for (let i = -26; i <= 26; i++) {
        const h = Math.round(19 * (1 - Math.abs(i / 26) ** 2.3) ** 0.62 + 4 * Math.max(0, 1 - Math.abs(i + 8) / 7) + hash(i >> 1, 8) * 1.5);
        for (let k = 0; k < h; k++) put(ctx, x0 + 26 + i, base - k, k === h - 1 && i > -8 ? c.lit : i + (h - k) * 0.3 > 8 ? c.lit : hash((i >> 2) + k * 3, 9) < 0.22 ? c.shade : c.hide);
        if (i % 5 === 0 && Math.abs(i) < 24) for (let k = 0; k < 3; k++) put(ctx, x0 + 26 + i, base - h - k, c.shade);
    }
    // Antes de levantarse, solo un ojo entre los montes.
    if (!up && ctx.state.hour > 18.7 && ctx.state.hour < 19.5) for (const dx of [0, 1]) put(ctx, x0 + 57 + dx, base - 9, c.eye);
    if (!up) return;
    for (const x of [8, 13, 38, 43]) for (let i = 0; i < 6; i++) for (let k = 0; k < 13; k++) put(ctx, x0 + x + i - 1, base + 1 + k, i > 3 ? c.lit : c.hide);
    for (let y = -3; y <= 3; y++) for (let x = 0; x < 13; x++) if (((x - 6) / 6.5) ** 2 + (y / 3.4) ** 2 <= 1) put(ctx, x0 + 50 + x, base - 11 + y + (x < 3 ? 2 : 0), y < -1 ? c.lit : c.hide);
    put(ctx, x0 + 58, base - 12, c.eye);
    put(ctx, x0 + 59, base - 12, c.eye);
}
