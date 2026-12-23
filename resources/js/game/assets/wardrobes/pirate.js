// Vestuario de los Mares piratas (T12.4, doc 13): los mismos obstáculos de siempre,
// hechos de lo que hay en un puerto.
//
//   saguaro      → dos barriles apilados            hilera → la carga entera
//   cactus ancho → un cañón con la mecha encendida  medusa → una jaula colgada de un cabo
//   pterodáctilo → un loro, con el rosa del peligro
//
// Se carga bajo demanda con la escena. Datos puros, sin Pixi.

import { GATE } from '../../config.js';
import { wallSheet } from '../wallArt.js';
import { hangerOf, sheet, stampOn, wardrobe } from './kit.js';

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

/**
 * El cañón (25×17), apuntando a Daino con la mecha encendida: el tubo de hierro con sus
 * aros, la boca al rojo, la cureña y las ruedas. (Antes era un cofre lleno de oro: parecía
 * un premio y la gente iba a por él. Lo que mata no puede parecer un regalo.)
 */
const cannon = (() => {
    const s = sheet(25, 17);
    // La cureña, de tablones.
    for (let y = 9; y < 15; y++) {
        for (let x = 4; x < (y > 11 ? 23 : 21); x++) s.put(x, y, y === 9 ? '#' : y === 14 || x % 7 === 0 ? '&' : x > 13 ? '#' : '%');
    }
    // El tubo: se ensancha en la boca y en la culata, y la luz le da por arriba.
    const half = (x) => (x < 3 ? 4.4 : x < 5 ? 3.6 : x < 18 ? 3.4 + (x - 5) * 0.09 : x < 20 ? 4.6 : 3.4);
    for (let x = 0; x < 22; x++) {
        const ring = x < 3 || x === 9 || x === 10 || x === 18 || x === 19;
        for (let y = 0; y < 12; y++) {
            const d = (y - 5.4 - x * 0.1) / half(x);
            if (Math.abs(d) > 1) continue;
            s.put(x, y, d < -0.62 ? (ring ? 'S' : 'B') : d < 0.1 ? (ring ? 'B' : '=') : d < 0.62 ? (ring ? '=' : 'u') : 'm');
        }
    }
    for (let y = 3; y < 9; y++) for (let x = 0; x < 2; x++) s.put(x, y, x === 0 && y > 3 && y < 7 ? 'r' : 'K');
    stampOn(s, ['.=u', 'uum', '.mm'], 22, 6);
    stampOn(s, ['...Q', '..lR', '.R$r', '..h.', '.h..', '.h..'], 20, 0);
    for (const cx of [5.5, 16.5]) {
        const [cy, r] = [13, 3.5];
        for (let y = 10; y < 17; y++) {
            for (let x = Math.floor(cx - r); x <= cx + r; x++) {
                const d = Math.hypot(x - cx, y - cy);
                if (d > r) continue;
                const spoke = Math.abs(x - cx) < 0.6 || y === cy;
                s.put(x, y, d < 0.9 ? '=' : d > r - 1.1 ? (x > cx ? 'u' : 'm') : spoke ? '#' : '&');
            }
        }
    }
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

// El loro mira a la izquierda, como el ptero (24×14, tres fotogramas de aleteo).
const parrotUp = Object.freeze([
    '.............PP.CC......',
    '...........PPPP$CCi.....',
    '..........PP^PP$CCCi....',
    '...PPPP...PP^PP$$CCi....',
    '..P^PPPP.PP^PPP$$CCi....',
    '.PWWWPPPPP^PPPP$$Ci.....',
    '$$WKWPPPPPPPPPP$pp......',
    'l$$WWPPPPPPPPPPPPPp.....',
    '$+hPPPPPPPPPPPPPPPPPPCC.',
    '.+.^^PPPPPPPPPPPpPPPPPCi',
    '....^^^PPPPPPPpp..ppPPCi',
    '.......^PPPPpp......ppi.',
    '.........uu.uu..........',
    '........................',
]);
const parrotMid = Object.freeze([
    '........................',
    '........................',
    '........................',
    '...PPPP.................',
    '..P^PPPP.......PPP$CCC..',
    '.PWWWPPPP..PPPPPP$$CCCi.',
    '$$WKWPPPPP^PPPPP$$CCii..',
    'l$$WWPPPP^PPPPPP$$pp....',
    '$+hPPPPPPPPPPPPPPPPPPCC.',
    '.+.^^PPPPPPPPPPPpPPPPPCi',
    '....^^^PPPPPPPpp..ppPPCi',
    '.......^PPPPpp......ppi.',
    '.........uu.uu..........',
    '........................',
]);
const parrotDown = Object.freeze([
    '........................',
    '........................',
    '........................',
    '...PPPP.................',
    '..P^PPPP................',
    '.PWWWPPPP...............',
    '$$WKWPPPPPPPPPPPP.......',
    'l$$WWPPPPPP^PPPPPPp.....',
    '$+hPPPPPPPP^PPPPPPPPPCC.',
    '.+.^^PPPPPPP^PPPPpPPPPCi',
    '....^^^PPPPP$$PPPp.pPPCi',
    '.......^PPPPp$$CPp..ppi.',
    '.........uu.pC$CCi......',
    '..............CCi.......',
]);

/** Las cajas de la bodega, apiladas: tablas, marco, un aspa y la calavera de su dueño en una. Las duras, de madera negra. */
function crateWall(h, hard) {
    const s = wallSheet(h);
    const [light, plank, seam, dark, brace] = hard ? '%&&K%' : '##%&l';
    const n = Math.round(h / 10);
    for (let k = 0; k < n; k++) {
        const y0 = Math.round((h * k) / n);
        const y1 = Math.round((h * (k + 1)) / n) - 1;
        const side = k % 2 === 0 ? 0 : 1;
        for (let y = y0; y <= y1; y++) for (let x = 0; x < s.w; x++) {
            // Una caja sí y otra no, un dedo más adentro: apiladas a mano.
            if ((side === 1 && x === 0) || (side === 0 && x === s.w - 1 && k > 0)) continue;
            const frame = x < 2 + side || x > s.w - 3 || y === y0 || y === y1;
            const v = (y - y0) / Math.max(1, y1 - y0);
            const across = Math.abs((k % 2 === 0 ? x : s.w - 1 - x) / (s.w - 1) - v) < 0.09;
            s.put(x, y, y === y1 ? dark : frame ? (x < 2 + side ? seam : light) : across ? brace : (y - y0) % 3 === 0 ? seam : plank);
        }
        for (const x of [1 + side, s.w - 2]) for (const y of [y0 + 1, y1 - 1]) s.put(x, y, 'u');
    }
    const y0 = Math.round((h * (n - 2)) / n) + 2;
    if (!hard) s.stamp(['.SSSSS.', 'SSSSSSS', 'SKKSKKS', 'SSSSSSS', '.SKSKS.'], 6, y0);
    return s.rows();
}

const HANG = 'No saltes bajo la jaula: salta en el hueco';

export const PIRATE_WARDROBE = wardrobe({
    id: 'pirate',
    standing: [stack, stackLow],
    wide: cannon,
    floater: [cage(0), cage(1)],
    wall: crateWall,
    sprites: { pteroA: parrotUp, pteroM: parrotMid, pteroB: parrotDown },
    hanger: hangerOf(ROPE),
    bodies: { cactusSmall: '#', cactusWide: '=', cactusRow: '#', gate: '=', pteroA: 'P', wall: '#', wallLow: '#', wallTall: '#' },
    hints: {
        gate: Object.freeze({ label: 'Jaula colgante', keys: HANG, touch: HANG, color: 0x9aa6c4 }),
        PTERO: Object.freeze({ label: 'Loro', keys: 'Pulsa ↓ para pasar por debajo', touch: 'Toca la mitad derecha para agacharte', color: 0xff5d7e }),
    },
});
