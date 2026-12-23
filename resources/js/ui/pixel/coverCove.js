// Los Mares piratas en la portada de un nivel (T12.4): la peña de la calavera, la costa
// con palmeras, un banco de arena con su cofre y el barco de la hora, el galeón o el
// errante (coverLand.js).

import { hash } from '../../game/entities/scenery/artKit.js';
import { PIRATE_LIGHT, fleetColors, seaLifeColors } from '../../game/entities/scenery/pirateLight.js';
import { landCover, stampOn } from './coverLand.js';

const PERIOD = 124;

const SKULL = [
    '.......GGGGGG.......',
    '....GGGRRRRRRGG.....',
    '...GRRRRRRRRRRrG....',
    '..RRRRRRRRRRRRRrr...',
    '..RRRRRRRRRRRRRrr...',
    '.RRKKKRRRKKKRRRRrr..',
    '.RKKKKKRKKKKKRRRrr..',
    '.RKKKKKRKKKKKRRRrrr.',
    '.RRKKKRRRKKKRRRRrrr.',
    '..RRRRRKRRRRRRRrrrr.',
    '..RRRRKKKRRRRRrrrrr.',
    '...RRRRRRRRRRrrrrrr.',
    '...KRKRKRKRKRrrrrrrr',
    '...KKKKKKKKKKrrrrrrr',
];
const PALM_BIG = ['....PP..PP.....', '..PPPPPPPPPP...', '.PPppPPPppPPP..', 'PPp.pPPPPp.pPP.', 'Pp..pPTTPp..pP.', 'p..p.pTT.p...p.', '......TT.......', '......tT.......', '.....tT........', '.....tT........', '.....tT........', '....tTT........'];
const PALM = ['...PPPPP...', '.PPPPPPPPP.', 'PPp.PTPp.PP', 'Pp...T...pP', 'p....T....p', '....tT.....', '....tT.....', '....tT.....'];
const CHEST = ['.WYW.', 'WWYWW', 'KKYKK', 'WWWWW'];

const SHIP = ['....h..h....', '..sshssh.s..', '.ssshssshss.', '.ssshssshss.', '..sshssshs..', '....h..h.h..', 'hhhhhhhhhhhw', '.hhhhhhhhhh.', '..hhhhhhhh..'];
const WHALE = ['....f.f....', '.....f.....', '.....f.....', '..bbbbbb...', '.bbbbbbbbb.', 'bbbbbbbbbbb'];

const INKS = { P: 'leaf', p: 'leafShade', G: 'grass', g: 'grassShade', E: 'earth', e: 'earthShade', T: 'trunk', t: 'earthShade', R: 'rock', r: 'rockShade', S: 'shell', W: 'wood', Y: 'gold', K: 'dark' };

export const paintCoveCover = landCover({
    period: PERIOD,
    light: PIRATE_LIGHT,
    inks: INKS,
    lanes: {
        reef: { haze: 0.14, base: 14, shift: 1.2, paint: paintReef },
        cove: { haze: 0, base: 4, shift: 1.7, paint: paintShore },
    },
});

/** El barco de la hora, en el horizonte: de noche, el errante y sus velas verdes. */
export function paintFleetCover(ctx, layer, put) {
    const c = fleetColors(ctx.state);
    const { hour } = ctx.state;
    const ghost = hour > 19.4 && hour < 28.8;
    const [sail, hull, lamp] = ghost ? [c.ghostSail, c.ghostHull, c.ghostLight] : [c.sail, c.hull, c.window];
    const x0 = ctx.viewX + (ghost ? 46 : 62);
    const y0 = ctx.horizonRow - SHIP.length + 1;
    SHIP.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch !== '.') put(ctx, x0 + x, y0 + y, ch === 's' ? sail : ch === 'w' ? lamp : hull);
    }));
    if (ghost) for (let k = 2; k < 10; k += 2) put(ctx, x0 + k, y0 + 7, lamp);
}

/** De día, la ballena que respira. */
export function paintSeaLifeCover(ctx, layer, put) {
    if (ctx.state.elev < 10) return;
    const c = seaLifeColors(ctx.state);
    const [x0, y0] = [ctx.viewX + 44, ctx.horizonRow + 1];
    WHALE.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') put(ctx, x0 + x, y0 + y, ch === 'f' ? c.foam : c.back); }));
}

function paintReef(dot) {
    for (const [x0, w] of [[12, 26], [78, 20]]) {
        for (let i = 0; i < w; i++) {
            const top = Math.min(2, i + 1, w - i);
            for (let u = 0; u < top; u++) dot(x0 + i, u, u === top - 1 ? 'S' : 'E');
        }
        stampOn(dot, PALM, x0 + 4, 1);
    }
    stampOn(dot, CHEST, 29, 2);
}

/** La orilla: la peña de la calavera y un cabo con palmeras. */
function paintShore(dot) {
    stampOn(dot, SKULL, 2, 0);
    for (let i = 0; i < 40; i++) {
        const top = i < 14 ? 6 : i < 32 ? 9 : 4;
        for (let u = 0; u < top; u++) {
            const ink = u === top - 1 ? 'G' : u === top - 2 ? (hash(i, 12) < 0.6 ? 'G' : 'g') : (u + (i >> 3)) % 3 === 0 ? 'e' : hash((i >> 2) + u * 7, 14) < 0.55 ? 'E' : 'e';
            dot(58 + i, u, ink);
        }
    }
    stampOn(dot, PALM_BIG, 58, 6);
    stampOn(dot, PALM, 76, 9);
}
