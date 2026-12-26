// La Prehistoria en la portada de un nivel (T12.5): el volcán, la selva, los dinosaurios,
// las palmeras de la ribera y, al atardecer, la Gran Roca acercándose (coverLand.js).

import { KIN } from '../../game/assets/kin.js';
import { PALETTE } from '../../game/assets/palette.js';
import { hash } from '../../game/entities/scenery/artKit.js';
import { hexToRgb } from '../../game/scenes/color.js';
import { VALLEY_LIGHT, dinosaurColors } from '../../game/entities/scenery/valleyLight.js';
import { landCover, stampOn } from './coverLand.js';

const PERIOD = 120;

const LONG_NECK = ['...........ff.', '..........fff.', '..........ff..', '..........f...', '....ffff.ff...', '..ffffffff....', '.fffffffff....', 'ff.fffffff....', 'f..ff...ff....', '...ff...ff....'];
const YOUNG = ['.....ff', '.....f.', '..fff..', '.ffff..', 'f.f.f..'];
const HORNED = ['......f.t.', '..ffffft..', '.fffffffff', 'fffffffff.', '.ff..ff...'];
const PALM_BIG = ['....PP..PP.....', '..PPPPPPPPPP...', '.PPppPPPppPPP..', 'PPp.pPPPPp.pPP.', 'Pp..pPTTPp..pP.', 'p..p.pTT.p...p.', '......TT.......', '......tT.......', '.....tT........', '.....tT........', '.....tT........', '....tTT........'];
const PALM = ['...PPPPP...', '.PPPPPPPPP.', 'PPp.PTPp.PP', 'Pp...T...pP', 'p....T....p', '....tT.....', '....tT.....', '....tT.....'];

const INKS = { P: 'leaf', L: 'leafLight', p: 'leafShade', G: 'grass', g: 'grassShade', E: 'earth', M: 'earthMid', C: 'cloud', e: 'earthShade', T: 'trunk', t: 'earthShade', R: 'rock', r: 'rockShade', V: 'lava', S: 'shell' };

export const paintValleyCover = landCover({
    period: PERIOD,
    light: VALLEY_LIGHT,
    inks: INKS,
    lanes: {
        range: { haze: 0.28, base: 22, shift: 0, paint: paintRange },
        jungle: { haze: 0.34, base: 21, shift: 0.6, paint: paintJungle },
        lagoon: { haze: 0.12, base: 14, shift: 1.2, paint: paintIslet },
        bank: { haze: 0, base: 4, shift: 1.7, paint: paintBank },
    },
});

/** Los que comen a la orilla. En La primera canción, la orilla es de otros. */
export function paintDinosaurCover(ctx, layer, put) {
    if (layer.params?.cast === 'firstSong') return;
    const { hide, horn } = dinosaurColors(ctx.state);
    const base = ctx.groundRow - 21;
    const dot = (x, up, c) => put(ctx, ctx.viewX + x, base - 1 - up, c === 't' ? horn : hide);
    stampOn(dot, LONG_NECK, 46, 0);
    stampOn(dot, YOUNG, 39, 0);
    stampOn(dot, HORNED, 82, 0);
}

const RUNNER = ['....fff', '....fff', 'f..fff.', 'fffff..', '.ffff..', '..f.f..'];

/** Cuatro que corren, cada uno con su luz. */
export function paintCrewCover(ctx, layer, put) {
    const base = ctx.groundRow - 21;
    const light = [1, 0.77, 0.42];
    Object.values(KIN).forEach(({ inks }, i) => {
        const x0 = ctx.viewX + 53 + i * 12;
        const body = hexToRgb(PALETTE[inks.W]).map((v) => v * (1 - 0.18 * ctx.state.night));
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
            const d = Math.hypot(x, y);
            if (d < 3.4) put(ctx, x0 + 8 + x, base - 4 + y, light, d < 1.5 ? 0.5 : 0.22);
        }
        stampOn((x, up) => put(ctx, x, base - 1 - up, body), RUNNER, x0, 0);
        put(ctx, x0 + 8, base - 4, [1, 0.93, 0.72]);
    });
}

/** La Gran Roca: desde media tarde, más grande cuanto más cerca de la noche. */
export function paintRockCover(ctx, layer, put) {
    const k = (ctx.state.hour - 15) / 4.5;
    if (!(k > 0 && k < 1)) return;
    const [x0, y0] = [ctx.viewX + 74 - Math.round(34 * k), 8 + Math.round(16 * k)];
    const colors = [[1, 0.96, 0.8], [1, 0.8, 0.42], [1, 0.58, 0.22], [0.9, 0.36, 0.2]];
    const length = 5 + Math.round(12 * k);
    for (let i = length; i >= 0; i--) {
        const c = colors[Math.min(3, Math.floor((i / length) * 4))];
        put(ctx, x0 + Math.round(i * 1.25), y0 - Math.round(i * 0.62), c, 1 - (i / length) * 0.7);
        if (k > 0.4 && i < length * 0.6) put(ctx, x0 + Math.round(i * 1.25), y0 - Math.round(i * 0.62) + 1, c, 0.8 - (i / length) * 0.7);
    }
}

function paintRange(dot) {
    // Las nubes bajas, a las que el sol da desde abajo.
    for (const [x, u, w] of [[8, 20, 13], [30, 25, 9], [98, 22, 14]]) for (let i = 0; i < w; i++) {
        dot((x + i) % PERIOD, u, 'C');
        if (i > 2 && i < w - 3) dot((x + i) % PERIOD, u + 1, 'C');
    }
    for (const [cx, h, half] of [[14, 10, 22], [112, 9, 22], [44, 7, 16]]) {
        for (let dx = -half; dx <= half; dx++) {
            const top = Math.round(h * (1 - Math.abs(dx) / half) ** 1.1);
            for (let u = 0; u < top; u++) dot((cx + dx + PERIOD) % PERIOD, u, dx > (h - u) * 0.2 ? 'R' : 'r');
        }
    }
    const [cx, h, half] = [74, 21, 27];
    for (let dx = -half; dx <= half; dx++) {
        const k = Math.max(0, (Math.abs(dx) - 3) / (half - 3));
        const top = Math.abs(dx) <= 3 ? h - (dx === 0 ? 1 : 0) : Math.round(h * (1 - k) ** 1.6);
        for (let u = 0; u < top; u++) dot(cx + dx, u, dx > (h - u) * 0.14 ? 'R' : 'r');
    }
    // La lava, por tres barrancos.
    for (const [from, drift, len] of [[-3, -0.55, 11], [0, 0.05, 14], [3, 0.6, 9]]) {
        for (let d = 0; d < len; d++) dot(cx + from + Math.round(drift * d + (hash(d, from + 9) - 0.5)), h - 2 - d, 'V');
    }
}

function paintJungle(dot) {
    for (let x = 0; x < PERIOD; x++) {
        const top = 3 + Math.round(1.6 * Math.sin(x * 0.42) + 1.2 * Math.sin(x * 0.19 + 1));
        for (let u = 0; u < top; u++) dot(x, u, u === top - 1 ? (hash(x, 4) < 0.35 ? 'L' : 'P') : u === top - 2 && hash(x, 5) < 0.6 ? 'P' : 'p');
    }
    for (const x of [6, 36, 60, 94]) stampOn(dot, ['.PPPP.', 'PPTTPP', 'P.TT.P', '..TT..'], x, 2);
}

function paintIslet(dot) {
    for (let i = 0; i < 22; i++) {
        const top = Math.min(2, i + 1, 22 - i);
        for (let u = 0; u < top; u++) dot(62 + i, u, u === top - 1 ? 'G' : 'e');
    }
    stampOn(dot, PALM, 66, 1);
}

/** La ribera: el acantilado de las palmeras. */
function paintBank(dot) {
    const x0 = 2;
    for (let i = 0; i < 44; i++) {
        const top = i < 16 ? 10 : i < 36 ? 13 : 5;
        for (let u = 0; u < top; u++) {
            const row = Math.floor(u / 2);
            const ink = u >= top - 2 ? 'G' : u === top - 3 || (u === top - 4 && hash(i >> 1, 13) < 0.5) ? 'g' : u % 2 === 0 && hash(i >> 1, row) < 0.5 ? 'e' : 'EMeM'[Math.floor(hash((i + row * 5) >> 3, row + 14) * 4)];
            dot(x0 + i, u, ink);
        }
    }
    stampOn(dot, PALM_BIG, x0 + 1, 10);
    stampOn(dot, PALM, x0 + 20, 13);
}
