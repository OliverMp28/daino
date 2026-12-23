// Vestuario de los Mares piratas (T12.4, doc 13): los mismos obstáculos de siempre,
// hechos de lo que hay en un puerto.
//
//   saguaro      → dos barriles apilados         hilera → la carga entera
//   cactus ancho → un cofre abierto, lleno       medusa → una jaula colgada de un cabo
//   pterodáctilo → un loro, con el rosa del peligro
//
// Se carga bajo demanda con la escena. Datos puros, sin Pixi.

import { GATE } from '../../config.js';
import { hangerOf, sheet, wardrobe } from './kit.js';

/** Un barril de pie (12×12), con sus aros; `mark`, lo que lleva pintado delante. */
function barrel(s, y0, mark = null) {
    const half = [5, 5.6, 6, 6, 6, 6, 6, 6, 6, 6, 5.6, 5];
    half.forEach((r, k) => {
        for (let x = 0; x < 12; x++) {
            const dx = x - 5.5;
            if (Math.abs(dx) > r) continue;
            const hoop = k === 2 || k === 9;
            const edge = k === 0 || k === 11;
            const stave = x === 3 || x === 6 || x === 9;
            s.put(x, y0 + k, hoop ? (dx > 1 ? '=' : dx > -3 ? 'u' : '&') : edge ? '%' : stave ? '&' : dx > 1.4 ? '#' : dx > -3 ? '%' : '&');
        }
    });
    mark?.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') s.put(3 + i, y0 + 4 + j, c); }));
}

/** Un barril tumbado, visto por la tapa (12×12). */
function lid(s, y0) {
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
        const d = Math.hypot(x - 5.5, y - 5.5);
        if (d > 6.35) continue;
        const board = y === 3 || y === 6 || y === 9;
        s.put(x, y0 + y, d > 5.1 ? (x + (11 - y) > 11 ? '=' : 'u') : board ? '&' : x > 5 ? '#' : '%');
    }
    s.put(8, y0 + 7, '&');
    s.put(9, y0 + 7, '&');
}

const SKULL = ['.SSSS.', 'SKSKSS', 'SSSSSS', '.SKKS.'];
const stack = (() => {
    const s = sheet(12, 24);
    barrel(s, 0);
    barrel(s, 12, SKULL);
    return s.rows();
})();
/** Su pareja en una hilera: el de abajo está tumbado. */
const stackLow = (() => {
    const s = sheet(12, 24);
    barrel(s, 0, SKULL);
    lid(s, 12);
    return s.rows();
})();

/** El cofre (25×17): la tapa abierta, el oro que rebosa y sus herrajes. */
const chest = (() => {
    const [w, h] = [25, 17];
    const s = sheet(w, h);
    // La tapa, hacia atrás.
    for (let y = 0; y < 7; y++) for (let x = 1; x < w - 1; x++) {
        if (y === 0 && (x < 3 || x > w - 4)) continue;
        const iron = x < 3 || x > w - 4 || x === 12 || y === 0;
        s.put(x, y, iron ? (x > 12 ? '=' : 'u') : y < 5 ? '&' : '%');
    }
    // El montón: monedas, una copa y un collar de perlas.
    for (let x = 1; x < w - 1; x++) {
        const top = 3 + Math.round(2.4 * Math.abs((x - 12) / 12) ** 1.4 * 1.4);
        for (let y = top; y < 9; y++) s.put(x, y, (x * 5 + y * 3) % 7 === 0 ? 'Q' : (x * 3 + y * 5) % 4 === 0 ? '+' : '$');
    }
    for (const [x, y, c] of [[6, 4, 'P'], [7, 4, 'P'], [6, 5, 'p'], [18, 4, 'C'], [19, 4, 'C'], [18, 5, 'c'], [10, 2, '$'], [11, 2, '$'], [12, 2, '$'], [13, 2, 'Q'], [14, 2, '+'], [21, 7, 'S'], [22, 8, 'S'], [22, 9, 'S']]) s.put(x, y, c);
    // El cuerpo, de tablas con cantoneras.
    for (let y = 8; y < h; y++) for (let x = 0; x < w; x++) {
        if (y === 8 && x > 1 && x < w - 2 && (x * 3) % 5 < 2) continue;
        const iron = x < 2 || x > w - 3 || y === h - 1 || x === 6 || x === 18;
        s.put(x, y, iron ? (x > 12 ? '=' : 'u') : y === 12 ? '&' : x > 12 ? '#' : '%');
    }
    for (let y = 9; y < 14; y++) for (let x = 10; x < 15; x++) s.put(x, y, x === 14 || y === 9 ? '$' : '+');
    s.put(12, 11, 'K');
    s.put(12, 12, 'K');
    return s.rows();
})();

/**
 * La jaula (14×34, como la medusa): barrotes, dos zunchos, pinchos y quien se quedó
 * dentro, que en el segundo fotograma vuelve la cabeza.
 */
function cage(phase) {
    const f = GATE.floater;
    const s = sheet(f.wCells, f.hCells);
    const dome = [2, 4, 5.4, 6.4, 7];
    for (let y = 0; y < f.hCells - 3; y++) for (let x = 0; x < f.wCells; x++) {
        const dx = Math.abs(x - 6.5);
        const r = dome[y] ?? 7;
        if (dx > r) continue;
        const ring = y === 4 || y === 5 || y === 17 || y === 29 || y === 30;
        const bar = x === 0 || x === 3 || x === 6 || x === 7 || x === 10 || x === 13;
        const shell = y < 4 && dx > r - 1.4;
        if (ring || shell || (y < 4 && y > 0 && bar)) s.put(x, y, x > 7 || y === 4 ? '=' : 'u');
        else if (y > 5 && bar) s.put(x, y, x > 6 ? '=' : 'u');
        else if (y > 5) s.put(x, y, y > 24 ? '&' : 'k');
        else if (y === 0) s.put(x, y, '=');
    }
    // Quien no salió: la calavera, las costillas y un brazo por fuera.
    const face = phase === 0 ? ['.SSSS.', 'SSSSSS', 'SKSKSS', 'SSSSSS', '.SKKS.', '..SS..'] : ['.SSSS.', 'SSSSSS', 'SSKSKS', 'SSSSSS', '.SKKS.', '..SS..'];
    [...face, 'SSSSSS', '..SS..', '.SSSS.', '..SS..', '.SSSS.', '..SS..'].forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') s.put(4 + i, 9 + j + (j > 5 ? 0 : 0), c); }));
    // Los pinchos de abajo.
    for (const x0 of [0, 4, 9, 12]) for (let k = 0; k < 3; k++) for (let i = k > 1 ? 1 : 0; i < (k > 1 ? 1 : 2); i++) s.put(x0 + i, f.hCells - 3 + k, '=');
    for (const x of [1, 5, 10, 13]) s.put(x, f.hCells - 1, 'B');
    return s.rows();
}

/** Un cabo trenzado. */
const ROPE = ['.##..', '.%#..', '..##.', '..%#.', '..##.', '.#%..', '.##..', '.#%..'];

// El loro mira a la izquierda, como el ptero (24×14, dos fotogramas de aleteo).
const parrotUp = Object.freeze([
    '...........PPPPPP.......',
    '..........PPPpPPPPP.....',
    '...PPPP..PPPPpPPPCCP....',
    '..PPPPPPPPPPPpPPPCCCC...',
    '.PPWWPPPPPPPPpPPPPCCCC..',
    '$$PWKPPPPPPPPPppPPPPPP..',
    '$+$PPPPPPPPPPPPPppPPPPP.',
    '.++PPPPPPPPPPPPPPPPPPPPP',
    '..PPPPPPPPPPPPPPPppPCCCC',
    '...PPPPPPPPPPPPPPpp.CCC.',
    '....pppPPPPPPPPpp.......',
    '......ppppPPppp.........',
    '........++.++...........',
    '........................',
]);
const parrotDown = Object.freeze([
    '........................',
    '........................',
    '...PPPP.................',
    '..PPPPPPPPPPP...........',
    '.PPWWPPPPPPPPPPPP.......',
    '$$PWKPPPPPPPPPPPPPPP....',
    '$+$PPPPPPPPPPPPPPPPPPPP.',
    '.++PPPPPppppPPPPPPPPPPPP',
    '..PPPPPPPPPPppPPPPPPCCCC',
    '...PPPPPPPPPPPpPPPp.CCC.',
    '....pppPPPPPPPPpPP......',
    '......pPPPPPCCPpP.......',
    '.........PPPCCCC........',
    '...........PPCC.........',
]);

const HANG = 'No saltes bajo la jaula: salta en el hueco';

export const PIRATE_WARDROBE = wardrobe({
    id: 'pirate',
    standing: [stack, stackLow],
    wide: chest,
    floater: [cage(0), cage(1)],
    sprites: { pteroA: parrotUp, pteroB: parrotDown },
    hanger: hangerOf(ROPE),
    bodies: { cactusSmall: '#', cactusWide: '$', cactusRow: '#', gate: '=', pteroA: 'P' },
    hints: {
        gate: Object.freeze({ label: 'Jaula colgante', keys: HANG, touch: HANG, color: 0x9aa6c4 }),
        PTERO: Object.freeze({ label: 'Loro', keys: 'Pulsa ↓ para pasar por debajo', touch: 'Toca la mitad derecha para agacharte', color: 0xff5d7e }),
    },
});
