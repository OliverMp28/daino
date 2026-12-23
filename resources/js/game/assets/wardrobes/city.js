// Vestuario de la Ciudad (T12.3, doc 13): los mismos obstáculos de siempre, hechos de lo
// que hay en una acera.
//
//   saguaro      → una máquina de refrescos       hilera → con recreativas al lado
//   cactus ancho → un contenedor, y su gato       medusa → un semáforo colgado de su cable
//   pterodáctilo → un dron, con el rosa del peligro
//
// Se carga bajo demanda con la escena. Datos puros, sin Pixi.

import { GATE } from '../../config.js';
import { wallSheet } from '../wallArt.js';
import { hangerOf, sheet, stampOn, wardrobe } from './kit.js';

/** La máquina de refrescos (12×24): el rótulo, la vitrina con las latas y la trampilla. */
const vending = (() => {
    const s = sheet(12, 24);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 12; x++) {
        if (y === 0 && (x === 0 || x === 11)) continue;
        s.put(x, y, y > 21 ? 'k' : x < 1 ? 't' : x > 10 ? 'T' : '9');
    }
    for (let x = 1; x < 11; x++) for (let y = 1; y < 4; y++) s.put(x, y, 'l');
    stampOn(s, ['.tt.tt.t', 't..t..t.', '.tt.tt.t'], 2, 1);
    for (let y = 5; y < 17; y++) for (let x = 1; x < 8; x++) s.put(x, y, x === 1 || x === 7 || y === 5 || y === 16 ? 'u' : 'k');
    const cans = ['C', '$', '1', 'V', 'S', 'C', '$', '1', 'V'];
    [6, 10, 13].forEach((y0, r) => [2, 4, 6].forEach((x, c) => { const k = cans[(r * 3 + c * 2) % 9]; s.put(x, y0, k); s.put(x, y0 + 1, k); }));
    for (let x = 2; x < 7; x++) for (const y of [8, 12, 15]) s.put(x, y, 'u');
    stampOn(s, ['SS', '..', 'CC', 'CC', '..', '$$', '..', 'uu', 'uu'], 9, 6);
    for (let x = 2; x < 8; x++) for (let y = 18; y < 21; y++) s.put(x, y, y === 18 ? '=' : 'K');
    return s.rows();
})();

/** La recreativa (12×24): alguien ha dejado una partida a medias. */
const arcade = (() => {
    const s = sheet(12, 24);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 12; x++) s.put(x, y, y > 21 ? 'k' : x < 2 ? '@' : x > 10 ? 'C' : '*');
    for (let y = 1; y < 4; y++) for (let x = 1; x < 11; x++) s.put(x, y, y === 2 && x % 3 !== 0 ? '+' : '$');
    for (let y = 5; y < 13; y++) for (let x = 2; x < 10; x++) s.put(x, y, 'K');
    stampOn(s, ['....SS', '....SS', 'S..SS.', 'SSSSS.', '.SSS..', '.S.S..'], 2, 6);
    for (let x = 2; x < 10; x++) s.put(x, 12, '1');
    s.put(9, 11, '1');
    s.put(9, 10, '1');
    for (let y = 14; y < 17; y++) for (let x = 0; x < 12; x++) s.put(x, y, y === 14 ? '=' : 'm');
    stampOn(s, ['0.....', 'u.$.C.'], 3, 14);
    for (let y = 18; y < 21; y++) for (let x = 4; x < 8; x++) s.put(x, y, x === 6 && y === 19 ? '$' : '@');
    return s.rows();
})();

/** El contenedor (25×17): la tapa abierta, las bolsas y el gato que manda en la calle. */
const dumpster = (() => {
    const [w, h] = [25, 17];
    const s = sheet(w, h);
    for (let y = 0; y < 7; y++) for (let x = 0; x < w; x++) if (!(y === 0 && (x < 1 || x > w - 2))) s.put(x, y, y === 0 ? '*' : '@');
    // Las bolsas.
    for (const [cx, r] of [[4, 4], [10, 5]]) for (let y = 7 - r; y < 8; y++) for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        const d = ((x - cx) / r) ** 2 + ((y - 7) / r) ** 2;
        if (d <= 1) s.put(x, y, (x - cx) * 0.7 - (y - 7) * 0.2 > r * 0.45 ? 'M' : 'm');
    }
    s.put(4, 2, 'u');
    s.put(10, 1, 'u');
    // El gato, sentado en el borde.
    stampOn(s, ['9....9.', '99..99.', '999999.', '9$99$9.', '999S99.', '.99999.', '9999999', '9t9t999'], 15, 0);
    stampOn(s, ['9.', '99', '.9', '99'], 22, 4);
    for (let y = 7; y < h - 1; y++) for (let x = 0; x < w; x++) s.put(x, y, y === 7 ? 'C' : x % 6 === 0 ? '@' : x > 18 && x % 6 !== 5 ? '*' : '*');
    for (let x = 0; x < w; x++) s.put(x, h - 1, (x > 1 && x < 6) || (x > 18 && x < 23) ? 'K' : '@');
    stampOn(s, ['...$$$', '...$.$', '...$.$', '.$$$$$', '.$$.$.'], 8, 9);
    return s.rows();
})();

/** El semáforo (14×34, como la medusa): en rojo; el ámbar parpadea. */
function trafficLight(phase) {
    const f = GATE.floater;
    const s = sheet(f.wCells, f.hCells);
    for (let y = 0; y < f.hCells; y++) for (let x = 0; x < f.wCells; x++) {
        const cut = (y === 0 || y === f.hCells - 1) && (x < 2 || x > 11);
        if (!cut) s.put(x, y, x < 2 ? '+' : x > 11 ? 'l' : y < 2 || y > f.hCells - 3 ? '+' : '$');
    }
    const lights = [['0', 'T', true], ['r', 'R', phase === 1], ['*', 'C', false]];
    lights.forEach(([on, shine, lit], i) => {
        const cy = 7 + i * 10;
        for (let y = cy - 5; y <= cy + 4; y++) for (let x = 2; x < 12; x++) {
            const d = Math.hypot(x - 6.5, y - cy + 0.5);
            // La visera, y la lente.
            if (d < 5 && y < cy - 2) s.put(x, y, 'h');
            if (d < 4.4) s.put(x, y, !lit ? (d > 3.4 ? 'u' : 'k') : d < 1.8 && x > 6 ? shine : on);
        }
    });
    return s.rows();
}

const CABLE = ['.uu=.', '.uu=.', '.uu=.', '.uu=.', '.uu=.', '.uu=.', '.uu=.', '.kkk.'];

// El dron mira a la izquierda, como el ptero (24×14, tres fotogramas de las hélices).
const droneA = Object.freeze([
    'SSSSSSSSSS.....SSSSSSSSS',
    '....===...........===...',
    '....uuu...........uuu...',
    '....^PPPPPPPPPPPPPPPP...',
    '..^^^PPPPPPPPPPPPPPPPPP.',
    '.PPkkkPPPP^^^^^PPPPPP0Pp',
    'PPkCCCkPPPPPPPPPPpPPP0Pp',
    'PPkCSCkPPPPPPPPPPpPPPPPp',
    '.PkCCCkPP~P~P~PPPpPPPPp.',
    '..PkkkPPPPPPPPPPPpppPp..',
    '...pppppppkkkkkppppp....',
    '...uu....kkCCkk...uu....',
    '...uu....kCSCkk...uu....',
    '..uuuu....kkkk...uuuu...',
]);
const droneM = Object.freeze([
    '..SSSSSS.........SSSSS..',
    '....===...........===...',
    '....uuu...........uuu...',
    '....^PPPPPPPPPPPPPPPP...',
    '..^^^PPPPPPPPPPPPPPPPPP.',
    '.PPkkkPPPP^^^^^PPPPPPPPp',
    'PPkCCCkPPPPPPPPPPpPPPPPp',
    'PPkCSCkPPPPPPPPPPpPPPPPp',
    '.PkCCCkPP~P~P~PPPpPPPPp.',
    '..PkkkPPPPPPPPPPPpppPp..',
    '...pppppppkkkkkppppp....',
    '...uu....kkCCkk...uu....',
    '...uu....kCSCkk...uu....',
    '..uuuu....kkkk...uuuu...',
]);
const droneB = Object.freeze([
    '....SS.............SS...',
    '....===...........===...',
    '....uuu...........uuu...',
    '....^PPPPPPPPPPPPPPPP...',
    '..^^^PPPPPPPPPPPPPPPPPP.',
    '.PPkkkPPPP^^^^^PPPPPPPPp',
    'PPkCCCkPPPPPPPPPPpPPPPPp',
    'PPkCSCkPPPPPPPPPPpPPPPPp',
    '.PkCCCkPP~P~P~PPPpPPPPp.',
    '..PkkkPPPPPPPPPPPpppPp..',
    '...pppppppkkkkkppppp....',
    '...uu....kkCCkk...uu....',
    '...uu....kSCCkk...uu....',
    '..uuuu....kkkk...uuuu...',
]);

/** Una obra cortada: ladrillo, la franja de aviso arriba y lo que alguien pintó. El duro, de hormigón oscuro. */
function siteWall(h, hard) {
    const [light, body, shade, joint] = hard ? '7::K' : 'T9th';
    const s = wallSheet(h);
    const band = 6;
    s.fill((x, y) => {
        if (y < band) return y === 0 ? '=' : y === band - 1 ? 'u' : (x + y) % 8 < 4 ? '$' : 'K';
        const r = Math.floor((y - band) / 5);
        const v = (y - band) % 5;
        const u = (x + (r % 2) * 4) % 8;
        if (v === 4 || u === 7) return joint;
        return x === 0 || (v === 3 && u < 6) ? shade : v === 0 && u > 2 ? light : body;
    });
    // El dibujo de la pared: alguien que corre, a brocha.
    const DOODLE = ['......SSS', '......SKS', '......SSS', 'S....SS..', 'SS..SSSS.', '.SSSSSS..', '..SSSS...', '..S..S...', '..S..SS..'];
    if (!hard) s.stamp(DOODLE, 5, h - 14);
    return s.rows();
}

const HANG = 'No saltes bajo el semáforo: salta en el hueco';

export const CITY_WARDROBE = wardrobe({
    id: 'city',
    standing: [vending, arcade],
    wide: dumpster,
    floater: [trafficLight(0), trafficLight(1)],
    wall: siteWall,
    sprites: { pteroA: droneA, pteroM: droneM, pteroB: droneB },
    hanger: hangerOf(CABLE),
    bodies: { cactusSmall: '9', cactusWide: '*', cactusRow: '9', gate: '$', pteroA: 'P', wall: '9', wallLow: '9', wallTall: '9' },
    hints: {
        gate: Object.freeze({ label: 'Semáforo', keys: HANG, touch: HANG, color: 0xffd24a }),
        PTERO: Object.freeze({ label: 'Dron', keys: 'Pulsa ↓ para pasar por debajo', touch: 'Toca la mitad derecha para agacharte', color: 0xff5d7e }),
    },
});
