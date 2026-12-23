// Las piezas de la Ciudad (T12.3, doc 13): la avenida por la que corre Daino. El museo
// con su vitrina, el letrero del dinosaurio, la valla que baila con la música, el cine,
// el parque y el viaducto del tren.
//
// La luz viene de arriba a la derecha, como en los demás paisajes. Puro y sin Pixi.

import { hash, hash2, sheet, smooth } from './artKit.js';
import { piece } from './landKit.js';

/** carácter → [material, tono] (cityLight.js). */
export const CITY_INKS = Object.freeze({
    W: ['wall', 'O'], w: ['wall', 'o'], q: ['wall', 'q'],
    B: ['brick', 'O'], b: ['brick', 'o'], d: ['brick', 'q'],
    S: ['stone', 'O'], s: ['stone', 'o'], z: ['stone', 'q'],
    M: ['steel', 'O'], m: ['steel', 'o'],
    P: ['leaf', 'O'], p: ['leaf', 'o'],
    G: ['glow', 'O'], g: ['glow', 'o'],
    N: ['neon', 'O'], n: ['neon', 'o'],
    C: ['sign', 'O'], c: ['sign', 'o'],
    R: ['cloth', 'O'], r: ['cloth', 'o'],
    K: ['dark', 'O'],
});

const WALLS = Object.freeze({ wall: ['W', 'w', 'q'], brick: ['B', 'b', 'd'], stone: ['S', 's', 'z'] });

/**
 * Una fachada con sus ventanas: la cara a la luz a la derecha, cornisa y zócalo.
 *
 * @param {ReturnType<typeof sheet>} s
 * @param {{ x: number, w: number, h: number, of?: keyof typeof WALLS, seed: number, lit?: number, from?: number }} f
 *   `lit`: parte de las ventanas encendidas; `from`: a qué altura empieza la primera fila.
 */
function facade(s, { x, w, h, of = 'wall', seed, lit = 0.45, from = 18 }) {
    const [O, o, q] = WALLS[of];
    for (let u = 0; u < h; u++) {
        for (let i = 0; i < w; i++) {
            const seam = of === 'brick' && u % 4 === 0 && hash2(i >> 2, u, seed) < 0.4;
            s.put(x + i, u, seam ? q : i > w - 5 ? O : i < 3 ? q : o);
        }
    }
    for (let i = -1; i <= w; i++) s.put(x + i, h - 1, O).put(x + i, h - 2, O).put(x + i, h - 3, q);
    const cols = Math.floor((w - 6) / 9);
    const pad = Math.round((w - cols * 9 + 4) / 2);
    for (let u = from; u + 7 < h - 4; u += 11) {
        for (let c = 0; c < cols; c++) {
            const on = hash2(c, u, seed + 1) < lit;
            const x0 = x + pad + c * 9;
            for (let k = 0; k < 7; k++) for (let i = 0; i < 5; i++) s.put(x0 + i, u + k, i === 2 || k === 3 ? q : on ? (k > 3 ? 'G' : 'g') : 'K');
            for (let i = -1; i < 6; i++) s.put(x0 + i, u - 1, O);
        }
    }
}

/** Un escaparate con su toldo a rayas y la luz de dentro. */
function shop(s, x, w, seed) {
    for (let u = 0; u < 11; u++) for (let i = 0; i < w; i++) {
        const frame = i === 0 || i === w - 1 || u === 0 || i === Math.floor(w * 0.68);
        s.put(x + i, u, frame ? 'm' : u < 3 ? 'M' : hash2(i >> 1, u >> 1, seed) < 0.2 ? 'g' : 'G');
    }
    for (let i = -2; i < w + 2; i++) for (let k = 0; k < 4; k++) {
        if ((i === -2 || i === w + 1) && k > 1) continue;
        s.put(x + i, 11 + k, ((i + 2) >> 2) % 2 === 0 ? (k === 0 ? 'r' : 'R') : k === 0 ? 's' : 'S');
    }
}

/** Una farola, y el charco de luz que deja. */
function lamp(s, x, h) {
    for (let u = 0; u < h; u++) s.put(x, u, u < 3 ? 'M' : 'm');
    s.put(x - 1, 0, 'M').put(x + 1, 0, 'M').put(x + 1, h, 'm').put(x + 2, h, 'm').put(x + 3, h, 'm');
    for (let i = 2; i < 6; i++) s.put(x + i, h - 1, 'M').put(x + i, h - 2, 'G');
}

/**
 * El museo. Su vitrina guarda el esqueleto de un dinosaurio como Daino… hasta
 * medianoche.
 *
 * @returns  La pieza, con `hall`: el suelo de la vitrina `[x, up]`, en medio.
 */
export function museum(seed) {
    const [w, h] = [186, 92];
    const s = sheet(w, h);
    // La escalinata.
    for (let k = 0; k < 4; k++) for (let x = 5 + k * 3; x < w - 5 - k * 3; x++) s.put(x, k, k % 2 === 0 ? 's' : 'S');
    for (let u = 4; u < 60; u++) for (let x = 12; x < w - 12; x++) s.put(x, u, x > w - 20 ? 'S' : 's');
    // Alas: ventanas altas entre pilastras.
    for (const x0 of [18, 34, w - 48, w - 32]) {
        for (let u = 14; u < 46; u++) for (let i = 0; i < 9; i++) {
            const arch = u > 40 && Math.abs(i - 4) > 46 - u;
            if (!arch) s.put(x0 + i, u, i === 4 || u === 28 ? 'z' : u > 28 ? 'G' : 'g');
        }
        for (let u = 6; u < 52; u++) s.put(x0 - 3, u, 'S').put(x0 - 2, u, 'S').put(x0 - 1, u, 'z');
    }
    // La vitrina: un arco de cristal de dos plantas, a oscuras por arriba.
    const [cx, rx, floor, top] = [93, 33, 8, 74];
    for (let u = 4; u < top + 6; u++) for (let x = cx - rx - 5; x <= cx + rx + 5; x++) {
        const spring = top - rx;
        const r = u <= spring ? Math.abs(x - cx) : Math.hypot(x - cx, (u - spring) * 1.02);
        if (r > rx + 5) continue;
        if (r > rx) {
            // El arco de piedra: su cara de arriba y de la derecha, a la luz.
            const lit = (x - cx) * 0.8 + Math.max(0, u - spring);
            s.put(x, u, r > rx + 4 ? 'z' : lit > 18 ? 'S' : lit > -8 ? 's' : 'z');
            continue;
        }
        if (u < floor) { s.put(x, u, u === floor - 1 ? 'S' : 'z'); continue; }
        const rib = Math.abs(x - cx) % 22 === 0 && u > floor + 48;
        s.put(x, u, rib ? 'm' : u < floor + 3 ? 'g' : 'K');
    }
    // El tejado y dos estandartes con la silueta de quien duerme dentro.
    for (const [a, b] of [[10, cx - rx - 4], [cx + rx + 5, w - 10]]) for (let x = a; x < b; x++) s.put(x, 60, 'S').put(x, 61, 'S').put(x, 62, 'z').put(x, 63, (x >> 1) % 4 === 0 ? 'S' : 's');
    for (const x0 of [48, w - 60]) banner(s, x0, 22);
    return piece(s, { hall: [cx, floor] });
}

const TINY_DINO = ['....SSS', '....SSS', 'S...SS.', 'SS.SSS.', '.SSSSS.', '..SSS..', '..S.S..'];
function banner(s, x0, u0) {
    for (let u = 0; u < 30; u++) for (let i = 0; i < 11; i++) {
        if (u < 3 && Math.abs(i - 5) < 3 - u) continue;
        s.put(x0 + i, u0 + u, i < 2 ? 'r' : 'R');
    }
    TINY_DINO.forEach((row, y) => [...row].forEach((c, i) => { if (c !== '.') s.put(x0 + 2 + i, u0 + 20 - y, c); }));
}

/**
 * La casa del letrero: ladrillo, un bar abierto y, en el tejado, el andamio donde corre
 * el dinosaurio de neón.
 *
 * @returns  La pieza, con `sign`: el pie del letrero `[x, up]`, su esquina izquierda.
 */
export function signHouse(seed) {
    const [w, h] = [98, 100];
    const s = sheet(w, h);
    facade(s, { x: 4, w: 88, h: 50, of: 'brick', seed, lit: 0.5 });
    shop(s, 12, 40, seed);
    for (let u = 0; u < 13; u++) for (let i = 0; i < 9; i++) s.put(66 + i, u, i === 0 || i === 8 || u === 12 ? 'M' : u > 7 && i > 1 && i < 7 ? 'g' : 'm');
    // El andamio.
    for (const x of [18, 40, 62, 80]) for (let u = 50; u < 98; u++) s.put(x, u, u % 6 < 1 ? 'M' : 'm');
    for (const u of [54, 97]) for (let x = 15; x < 84; x++) s.put(x, u, 'M');
    for (let x = 18; x < 80; x++) s.put(x, 54 + ((x - 18) % 22 < 11 ? (x - 18) % 11 : 11 - ((x - 18) % 11)), 'm');
    return piece(s, { sign: [28, 55] });
}

/** La valla del ecualizador, sobre un edificio bajo. `screen`: su esquina `[x, up, w, h]`. */
export function billboard(seed) {
    const [w, h] = [104, 84];
    const s = sheet(w, h);
    facade(s, { x: 6, w: 86, h: 38, seed, lit: 0.4 });
    shop(s, 16, 30, seed + 4);
    shop(s, 54, 30, seed + 5);
    for (const x of [22, 50, 78]) for (let u = 38; u < 46; u++) s.put(x, u, 'M').put(x + 1, u, 'm');
    for (let u = 45; u < 80; u++) for (let x = 10; x < 92; x++) {
        const edge = x < 12 || x > 89 || u < 47 || u > 77;
        s.put(x, u, edge ? (x > 89 || u > 77 ? 'M' : 'm') : 'K');
    }
    for (let x = 16; x < 90; x += 16) for (let u = 80; u < 83; u++) s.put(x, u, 'm').put(x + 1, u, u === 82 ? 'G' : 'm');
    return piece(s, { screen: [15, 49, 72, 26] });
}

/** El cine: marquesina con bombillas y un rótulo vertical de neón. */
export function cinema(seed) {
    const [w, h] = [96, 78];
    const s = sheet(w, h);
    facade(s, { x: 6, w: 82, h: 56, of: 'stone', seed, lit: 0.3, from: 32 });
    for (let u = 0; u < 15; u++) for (let x = 18; x < 74; x++) s.put(x, u, (x - 18) % 14 < 2 ? 'M' : u < 2 ? 'g' : 'G');
    for (let u = 15; u < 27; u++) for (let x = 10; x < 82; x++) {
        const edge = u === 15 || u === 26 || x < 12 || x > 79;
        s.put(x, u, edge ? ((x + u) % 3 === 0 ? 'G' : 'n') : 'S');
    }
    // La cartelera: renglones que no se leen desde aquí.
    for (const [u, runs] of [[22, [[16, 30], [33, 44], [48, 66]]], [21, [[16, 30], [33, 44], [48, 66]]], [18, [[22, 36], [40, 58], [62, 74]]]]) for (const [a, b] of runs) for (let x = a; x < b; x++) if (x % 5 !== 4) s.put(x, u, 'K');
    // El rótulo.
    for (let u = 30; u < 76; u++) for (let i = 0; i < 12; i++) s.put(72 + i, u, i === 0 || i === 11 || u === 30 || u === 75 ? 'N' : 'q');
    for (const u of [36, 46, 56, 66]) for (let k = 0; k < 6; k++) for (let i = 3; i < 9; i++) if (k === 0 || k === 5 || i === 3 || i === 8) s.put(72 + i, u + k, k % 5 === 0 ? 'C' : 'c');
    return piece(s);
}

/** Pisos: dos cuerpos con su depósito de agua. */
export function flats(seed) {
    const [w, h] = [112, 92];
    const s = sheet(w, h);
    facade(s, { x: 4, w: 50, h: 66, seed, lit: 0.42 });
    facade(s, { x: 54, w: 52, h: 46, of: 'brick', seed: seed + 2, lit: 0.5 });
    shop(s, 62, 34, seed);
    // El depósito.
    for (const x of [14, 30]) for (let u = 66; u < 74; u++) s.put(x, u, 'm');
    for (let u = 74; u < 88; u++) for (let x = 11; x < 34; x++) s.put(x, u, u % 6 === 2 ? 'd' : x > 28 ? 'B' : 'b');
    for (let k = 0; k < 5; k++) for (let x = 11 + k * 2; x < 34 - k * 2; x++) s.put(x, 88 + k, 'd');
    lamp(s, 58, 26);
    return piece(s);
}

/** El parque: árboles con guirnaldas, un banco y una farola. */
export function park(seed) {
    const [w, h] = [170, 58];
    const s = sheet(w, h);
    for (let x = 0; x < w; x++) {
        const top = 2 + Math.round(3 * smooth(x, seed, 13) * Math.min(1, x / 10, (w - 1 - x) / 10));
        for (let u = 0; u < top; u++) s.put(x, u, u === top - 1 ? 'P' : 'p');
    }
    const crowns = [[30, 38, 17], [78, 33, 14], [136, 40, 18]];
    for (const [cx, cu, r] of crowns) {
        for (let u = 0; u < cu; u++) for (let i = -1; i <= 1; i++) s.put(cx + i, u, i === 1 ? 'b' : 'd');
        for (let u = cu - r; u < cu + r; u++) for (let x = cx - r; x <= cx + r; x++) {
            const d = Math.hypot((x - cx) / r, (u - cu) / (r * 0.86)) + (hash2(x >> 1, u >> 1, seed) - 0.5) * 0.34;
            if (d < 1) s.put(x, u, (x - cx) * 0.6 + (u - cu) * 0.8 + (hash2(x >> 1, u >> 1, seed + 2) - 0.5) * 9 > 3 ? 'P' : 'p');
        }
    }
    // Las bombillas, de copa en copa.
    for (const [a, b] of [[crowns[0], crowns[1]], [crowns[1], crowns[2]]]) {
        const [x0, x1] = [a[0] + a[2] - 4, b[0] - b[2] + 4];
        for (let x = x0; x <= x1; x++) {
            const t = (x - x0) / (x1 - x0);
            const u = Math.round(a[1] + (b[1] - a[1]) * t - 9 * 4 * t * (1 - t));
            s.put(x, u, 'm');
            if ((x - x0) % 5 === 2) s.put(x, u - 1, 'G').put(x, u - 2, hash(x, seed) < 0.4 ? 'C' : 'G');
        }
    }
    for (let x = 100; x < 116; x++) s.put(x, 7, 'B').put(x, 10, 'b').put(x, 12, 'B');
    for (const x of [102, 113]) for (let u = 3; u < 13; u++) s.put(x, u, 'm');
    lamp(s, 58, 30);
    return piece(s);
}

/** Un tramo del viaducto: se repite sin costura. `top`: el tablero, recto. */
export function viaduct(width) {
    const h = 64;
    const s = sheet(width, h);
    const bay = 50;
    for (let x = 0; x < width; x++) {
        const i = x % bay;
        for (let u = 0; u < h; u++) {
            const deck = u >= h - 8;
            const pier = i < 7;
            const brace = u > h - 22 && Math.abs(i - 3) - 3 < (u - (h - 22)) * 0.9 && Math.abs(i - 3) - 3 > (u - (h - 22)) * 0.9 - 3;
            const wrap = u > h - 22 && bay - Math.abs(i - 3) - 3 < (u - (h - 22)) * 0.9 && bay - Math.abs(i - 3) - 3 > (u - (h - 22)) * 0.9 - 3;
            if (deck) s.put(x, u, u === h - 1 ? 'M' : u === h - 2 ? 'm' : u === h - 8 ? 'M' : (x + u) % 10 < 2 || (x - u + 400) % 10 < 2 ? 'M' : 'm');
            else if (pier) s.put(x, u, i > 4 ? 'M' : u % 9 === 0 ? 'M' : 'm');
            else if (brace || wrap) s.put(x, u, 'm');
        }
    }
    return piece(s, { top: new Array(width).fill(h - 1) });
}
