// Vestuario de la Era glacial (T12.2, doc 13): los mismos obstáculos de siempre,
// hechos de lo que hay allí. Solo cambia el dibujo: mismo kind, misma rejilla y la
// misma caja de colisión (tests/js/hitboxes.test.mjs los mide igual que a los otros).
//
//   saguaro    → agujas de hielo          hilera → las mismas, pegadas
//   cactus ancho → bloque de hielo         medusa → bloque colgado de una cadena
//   pterodáctilo → búho nival, con el rosa del peligro: lo rosa en el aire se
//                  esquiva agachándose, en todas las épocas.
//
// Los cristales de la antigravedad, los orbes y los portales no cambian: son del
// modo, no del sitio. El mamut no está aquí a propósito: es siempre amigo.
//
// Se carga bajo demanda con la escena (engine.loadScene). Datos puros, sin Pixi.

import { GATE } from '../../config.js';
import { hangerOf, sheet, wardrobe } from './kit.js';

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

/** El bloque de hielo con su nieve encima (25×17, como el cactus ancho). */
const block = (() => {
    const w = 25;
    const h = 17;
    const s = sheet(w, h);
    for (let y = 0; y < h; y++) {
        for (let x = 1; x < w - 1; x++) {
            if (y === 0 && (x < 3 || x > w - 4)) continue;
            const snow = y < 3 || (y < 5 && [3, 4, 9, 10, 11, 17, 18, 22].includes(x)) || (y === 5 && [4, 10, 18].includes(x));
            let c = 'I';
            if (snow) c = y === 0 || x > 3 ? 'S' : 'X';
            else if (x === 1 || y === h - 1) c = 'y';
            else if (x === 2 || y === h - 2) c = 'i';
            else if (x >= w - 3) c = 'X';
            // Dos reflejos en diagonal.
            else if (x + y === 25 || x + y === 26 || x + y === 30) c = 'X';
            s.put(x, y, c);
        }
    }
    // Un pez que no llegó al otro lado.
    ['..yyy..y', '.yXyyyyy', '..yyy..y'].forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') s.put(6 + i, 8 + j, c); }));
    return s.rows();
})();

/**
 * El bloque que cuelga (14×34, como la medusa): nieve, hielo y cuatro carámbanos. En
 * el segundo fotograma, el brillo ha corrido.
 */
function hangingBlock(phase) {
    const f = GATE.floater;
    const s = sheet(f.wCells, f.hCells);
    const body = 18;
    for (let y = 0; y < body; y++) {
        for (let x = 0; x < f.wCells; x++) {
            if ((y === 0 && (x < 2 || x > 11)) || (y === body - 1 && (x === 0 || x === 13))) continue;
            const snow = y < 4 || (y < 6 && [2, 3, 7, 11].includes(x)) || (y === 6 && [3, 11].includes(x));
            let c = 'I';
            if (snow) c = x < 2 ? 'X' : 'S';
            else if (x === 0) c = 'y';
            else if (x === 1 || y === body - 1) c = 'i';
            else if (x === 13) c = 'X';
            else if (x + y === 17 + phase * 3 || x + y === 18 + phase * 3 || x + y === 22 + phase * 3) c = 'X';
            s.put(x, y, c);
        }
    }
    [[0, 3, 16], [4, 6, 14], [7, 9, 16], [10, 13, 15]].forEach(([x0, x1, len]) => {
        for (let k = 0; k < len; k++) {
            const w = Math.max(1, Math.round((x1 - x0 + 1) * (1 - (k / len) * 0.86)));
            const left = x0 + Math.round((x1 - x0 + 1 - w) / 2);
            for (let i = 0; i < w; i++) s.put(left + i, body + k, k >= len - 2 ? 'S' : i === w - 1 ? 'X' : i === 0 && w > 2 ? 'i' : 'I');
        }
    });
    return s.rows();
}

/** La cadena de la que cuelga: eslabones de frente y de canto. */
const CHAIN_LINK = ['.BBB.', 'B...B', 'B...u', 'B...u', '.Buu.', '..B..', '..B..', '..u..'];

// El búho mira a la izquierda, como el ptero (24×14, dos fotogramas de aleteo): cara
// blanca, ojos de oro y el plumaje del rosa del peligro.
const owlUp = [
    '...........PPPPP........',
    '..........PPpPPPPP......',
    '...WWWW..PPPpPPPPPPP....',
    '..WWWWWWPPPPPpPPPPPPP...',
    '.WWFFWWWPPPPPpPPPPPPP...',
    '.WWFKWWWWPPPPPppPPPPP...',
    'KKWWWWWWPPPPPPPPppPPPPP.',
    '.KWWWWWPPHPPHPPPPPPPPPPP',
    '.WWWWWWPPPHPPHPPPPPPPP..',
    '..wWWWPPPPPPPPPPPPPP....',
    '...wwPPPPPPPPPPPPP......',
    '......pPPPPPPpp.........',
    '........FF.FF...........',
    '........................',
];
const owlDown = [
    '........................',
    '........................',
    '...WWWW.................',
    '..WWWWWWPPPPPP..........',
    '.WWFFWWWPPPPPPPPPP......',
    '.WWFKWWWWPPPPPPPPPPPP...',
    'KKWWWWWWPPPPPPPPPPPPPPP.',
    '.KWWWWWPPHPPPPPPPPPPPPPP',
    '.WWWWWWPPPpppppppPPPPP..',
    '..wWWWPPPpPPPPPPPpPP....',
    '...wwPPPpPPPPPPPPPp.....',
    '......PPpPPPPPPPPPp.....',
    '.........pPPPPPPPp......',
    '...........ppPPp........',
];

const HANG = 'No saltes bajo el bloque que cuelga: salta en el hueco';

export const ICE_WARDROBE = wardrobe({
    id: 'ice',
    standing: [spire, spireLow],
    wide: block,
    floater: [hangingBlock(0), hangingBlock(1)],
    sprites: { pteroA: owlUp, pteroB: owlDown },
    hanger: hangerOf(CHAIN_LINK),
    bodies: { cactusSmall: 'I', cactusWide: 'I', cactusRow: 'I', gate: 'I', pteroA: 'P' },
    hints: {
        gate: Object.freeze({ label: 'Bloque colgante', keys: HANG, touch: HANG, color: 0xa4e8ff }),
        PTERO: Object.freeze({ label: 'Búho nival', keys: 'Pulsa ↓ para pasar por debajo', touch: 'Toca la mitad derecha para agacharte', color: 0xff5d7e }),
    },
});
