// Vestuario de la Era glacial (T12.2, doc 13): los mismos obstáculos de siempre,
// hechos de lo que hay allí. Solo cambia el dibujo: mismo kind, misma rejilla y la
// misma caja de colisión (tests/js/hitboxes.test.mjs los mide igual que a los otros).
//
//   saguaro    → agujas de hielo          hilera → las mismas, pegadas
//   cactus ancho → bloque de hielo         medusa → bloque colgado de una cadena
//   muro       → hielo del glaciar, con lo que se quedó dentro
//   pterodáctilo → búho nival, con el rosa del peligro: lo rosa en el aire se
//                  esquiva agachándose, en todas las épocas.
//
// Los cristales de la antigravedad, los orbes y los portales no cambian: son del
// modo, no del sitio. El mamut no está aquí a propósito: es siempre amigo.
//
// Se carga bajo demanda con la escena (engine.loadScene). Datos puros, sin Pixi.

import { GATE } from '../../config.js';
import { wallSheet } from '../wallArt.js';
import { hangerOf, sheet, stampOn, wardrobe } from './kit.js';

// Agujas de hielo: la alta en medio y una inclinada a cada lado, separadas por su cara
// en sombra, sobre un montón de nieve (12×24, como el saguaro). La luz viene de la
// derecha. Las de los lados llegan casi arriba y al borde: lo que choca es lo que se ve.
const spire = Object.freeze([
    '......X.....',
    '.....IX.....',
    '.....IXX....',
    'X...yIXX....',
    'IX..yIXX...X',
    'IX..yIIXX.IX',
    'iIX.yIIXX.IX',
    'iIX.yiIXX.IX',
    'yIIXyiIXXyIX',
    '.iIXyiIIXyIX',
    '.iIXyiIIXyIX',
    '.yIXyiIIXyI.',
    '..iIyiIIXXI.',
    '..iIyiiIXXI.',
    '..iIyiiIIXI.',
    '..yIyiiIIXi.',
    '..yiyiiIIXi.',
    '...iyyiIIXi.',
    '...iyyiIIIi.',
    '..SiyyiiIIS.',
    '.SSSiyiiISSS',
    '.SXSSyiSSSS.',
    'SSSSSSSSSXSS',
    'iSSiSSSSSiSi',
]);
/** La misma con la inclinación cambiada: una hilera no parece un sello repetido. */
const spireLow = Object.freeze([
    '....X.......',
    '....IX......',
    '...yIX....X.',
    '...yIXX..yIX',
    '...yIXX..yIX',
    'X..yIIX..yIX',
    'IX.yIIXX.iIX',
    'IX.yiIXX.iIX',
    'iIXyiIXXyiI.',
    'iIXyiIIXyiI.',
    'yIIyiIIXyiI.',
    '.iIyiIIXXiI.',
    '.iIyiiIXXI..',
    '.yIyiiIIXI..',
    '.yiyiiIIXI..',
    '..iyyiIIXi..',
    '..iyyiIIXi..',
    '..yyyiIIIi..',
    '...yyiiIIi..',
    '.SSyyiiIISS.',
    'SSSSyiiISSS.',
    '.SSSSiSSSXS.',
    'SSXSSSSSSSSS',
    'iSiSSSSSSSii',
]);

/** La nieve que rebosa por encima de un bloque, en lóbulos: hasta qué fila baja en cada columna. */
function snowCap(s, drops) {
    const last = drops.length - 1;
    drops.forEach((d, x) => {
        const side = Math.min(x, last - x);
        // Los cantos de arriba, redondos; el borde que cuelga, en sombra.
        for (let y = side === 0 ? 2 : side === 1 ? 1 : 0; y <= d; y++) s.put(x, y, y === d ? 'w' : 'S');
    });
}

/** El bloque de hielo, con la nieve encima y al pie, y un pez que no llegó al otro lado (25×17, como el cactus ancho). */
const block = (() => {
    const [w, h] = [25, 17];
    const s = sheet(w, h);
    for (let y = 1; y < h; y++) {
        for (let x = 1; x < w - 1; x++) {
            // Dos reflejos en diagonal, y la cara de la luz a la derecha.
            const shine = x > 4 && x < w - 3 && y < h - 3 && [26, 27, 30].includes(x + y);
            s.put(x, y, x < 3 ? 'y' : x < 5 || y > h - 4 ? 'i' : x > w - 4 || shine ? 'X' : 'I');
        }
    }
    stampOn(s, ['...yyyy...y', '.yyyyyyy.yy', 'yXKyyyyyyy.', '.yyyyyyy.yy', '...yyyy...y'], 6, 8);
    snowCap(s, [2, 4, 5, 5, 4, 3, 3, 4, 6, 6, 5, 3, 2, 3, 4, 4, 3, 2, 3, 5, 5, 4, 3, 4, 2]);
    [3, 3, 2, 2, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3].forEach((d, x) => {
        for (let k = 0; k < d; k++) s.put(x, h - 1 - k, k === 0 ? 'w' : 'S');
    });
    return s.rows();
})();

/** Un carámbano que se afila hacia abajo: la sombra a la izquierda y la luz a la derecha. */
function icicle(s, x0, w, y0, len) {
    for (let k = 0; k < len; k++) {
        const width = Math.max(1, Math.round(w * (1 - 0.86 * (k / len) ** 1.3)));
        const left = x0 + ((w - width) >> 1);
        for (let i = 0; i < width; i++) s.put(left + i, y0 + k, k >= len - 2 ? 'S' : i === width - 1 ? 'X' : i === 0 ? 'i' : 'I');
    }
}

/**
 * El bloque que cuelga (14×34, como la medusa): la nieve en lóbulos, el hielo con sus
 * reflejos y los carámbanos. En el segundo fotograma, el brillo ha corrido.
 */
function hangingBlock(phase) {
    const f = GATE.floater;
    const s = sheet(f.wCells, f.hCells);
    const body = 19;
    for (let y = 2; y < body; y++) {
        for (let x = 0; x < f.wCells; x++) {
            if (y === body - 1 && (x === 0 || x === 13)) continue;
            const inside = x > 1 && x < 13 && y < body - 2;
            const shine = inside && [17, 18, 21].includes(x + y - phase * 3);
            const corner = inside && x < 5 && y > 11 && y - x < 13;
            s.put(x, y, x === 0 ? 'y' : x === 13 || shine ? 'X' : x === 1 || y >= body - 2 || corner ? 'i' : 'I');
        }
    }
    const drops = [4, 6, 7, 6, 4, 4, 5, 7, 8, 7, 5, 4, 5, 4];
    snowCap(s, drops);
    // Justo debajo de la nieve, su sombra.
    drops.forEach((d, x) => { if (x > 0 && x < 13) s.put(x, d + 1, 'i'); });
    icicle(s, 0, 4, body - 1, 15);
    icicle(s, 5, 4, body, 15);
    icicle(s, 10, 4, body - 1, 15);
    return s.rows();
}

/** La cadena de la que cuelga: eslabones de frente y de canto. */
const CHAIN_LINK = ['.BBB.', 'B...B', 'B...u', 'B...u', '.Buu.', '..B..', '..B..', '..u..'];

// El búho mira a la izquierda, como el ptero (24×14, tres fotogramas de aleteo): cara
// blanca, ojos de oro y el plumaje del rosa del peligro.
const owlUp = Object.freeze([
    '.............PP..PP.....',
    '...........PP^PPP^PP.P..',
    '.........PP^PPp^PPp^PP..',
    '..WWWWWW.P^PPpPPPpPPp...',
    '.WWWWWWWWPPPpPPPpPPp....',
    'WWFFWWFFWWPPPPpPPPp.....',
    'WWFKWWFKWWPPPPPPPp......',
    'WWWWffWWWWPPPPPPPPPPP...',
    '.wWWWfWWWwP^PP^PPPPPPPPP',
    '..wwWWWwwP^PP^PPPPPPWPWP',
    '....wwwP^PP^PPPPPpp.W.W.',
    '......wwPP^PPPPpp.......',
    '.......FF.FF............',
    '........................',
]);
const owlMid = Object.freeze([
    '........................',
    '........................',
    '........................',
    '..WWWWWW................',
    '.WWWWWWWW....PPPP..PP...',
    'WWFFWWFFWW.PP^PP^PPP^PP.',
    'WWFKWWFKWWP^PPPpPPPpPPp.',
    'WWWWffWWWWPPPPpPPPpppp..',
    '.wWWWfWWWwPPPPPPPPPPPPPP',
    '..wwWWWwwP^PP^PPPPPPWPWP',
    '....wwwP^PP^PPPPPpp.W.W.',
    '......wwPP^PPPPpp.......',
    '.......FF.FF............',
    '........................',
]);
const owlDown = Object.freeze([
    '........................',
    '........................',
    '........................',
    '..WWWWWW................',
    '.WWWWWWWW...............',
    'WWFFWWFFWW..PPPPP.......',
    'WWFKWWFKWWPPPPPPPPPP....',
    'WWWWffWWWWPP^PPPPPPPPPP.',
    '.wWWWfWWWwP^PP^PPPPPPPPP',
    '..wwWWWwwPPpPP^PPpPPWPWP',
    '....wwwP^PPpPPP^PPpPW.W.',
    '......wwPPPPpPPPPPpP....',
    '.......FF.PPPpPPpPP.....',
    '............PP.PP.......',
]);

/**
 * El hielo del glaciar que rompe el mamut: macizo, con sus vetas, la nieve encima y algo
 * que se quedó dentro hace mucho (un pez; en los más altos, también una concha).
 */
function glacierWall(h, hard) {
    const s = wallSheet(h);
    // El duro es hielo viejo: azul hondo.
    const [deep, shade, body, light] = hard ? 'yyyi' : 'yiIX';
    s.fill((x, y) => {
        const shine = x > 3 && x < 15 && [3, 4, 8].includes((x + y) % 23);
        if (x === 0) return deep;
        if (x < 3 || y > h - 5) return shade;
        return x > 15 || shine ? light : body;
    });
    // Las capas en que se fue formando.
    for (let y0 = 13; y0 < h - 6; y0 += 12) for (let x = 1; x < 16; x++) s.put(x, y0 + [0, 0, 1, 1, 1, 0, 0, -1, -1, 0, 0, 1, 1, 0, 0, 0][x], 'i');
    if (!hard) {
        const FISH = ['...yyyy...y', '.yyyyyyy.yy', 'yXKyyyyyyy.', '.yyyyyyy.yy', '...yyyy...y'];
        const SHELL = ['..yyyy..', '.yyiiyy.', 'yyiyyiyy', 'yiyyiyiy', 'yiyiyyiy', 'yyiiiiyy', '.yyyyyy.', '..yy....'];
        s.stamp(FISH, 4, h - 13);
        if (h > 40) s.stamp(SHELL, 5, 17);
    }
    snowCap(s, [3, 4, 5, 5, 4, 3, 3, 4, 6, 6, 5, 4, 3, 4, 5, 4, 3, 2]);
    [3, 2, 2, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 2, 2, 3, 3].forEach((d, x) => {
        for (let k = 0; k < d; k++) s.put(x, h - 1 - k, k === 0 ? 'w' : 'S');
    });
    return s.rows();
}

const HANG = 'No saltes bajo el bloque que cuelga: salta en el hueco';

export const ICE_WARDROBE = wardrobe({
    id: 'ice',
    standing: [spire, spireLow],
    wide: block,
    floater: [hangingBlock(0), hangingBlock(1)],
    wall: glacierWall,
    sprites: { pteroA: owlUp, pteroM: owlMid, pteroB: owlDown },
    hanger: hangerOf(CHAIN_LINK),
    bodies: { cactusSmall: 'I', cactusWide: 'I', cactusRow: 'I', gate: 'I', pteroA: 'P', wall: 'I', wallLow: 'I', wallTall: 'I' },
    hints: {
        gate: Object.freeze({ label: 'Bloque colgante', keys: HANG, touch: HANG, color: 0x8eecfb }),
        PTERO: Object.freeze({ label: 'Búho nival', keys: 'Pulsa ↓ para pasar por debajo', touch: 'Toca la mitad derecha para agacharte', color: 0xff5d7e }),
    },
});
