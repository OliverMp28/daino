// El paisaje de los Mares piratas (T12.4, doc 13): la peña de la calavera, el barco
// encallado, el fuerte, el embarcadero y los bancos de arena con su cofre.
//
// Pixel art a media celda hecho con código y determinista. Cada carácter es una TINTA
// (material + tono) que la hora tiñe (pirateLight.js). Las palmeras y la tierra son de
// earthArt.js. Dónde va cada pieza, en piratePlan.js.
//
// La luz viene de la derecha. Puro y sin Pixi.

import { hash, hash2, noise2, sheet, smooth } from './artKit.js';
import { EARTH_INKS, earthBank, fern, palm } from './earthArt.js';
import { piece, stamp } from './landKit.js';

/** Tintas del dibujo: las de la tierra y las plantas, madera, lona, oro y lo oscuro. */
export const PIRATE_INKS = Object.freeze({
    ...EARTH_INKS,
    W: ['wood', 'O'], w: ['wood', 'o'], q: ['wood', 'q'],
    C: ['cloth', 'O'], c: ['cloth', 'o'],
    Y: ['gold', 'O'],
    K: ['dark', 'O'], k: ['dark', 'o'],
});

const inEllipse = (x, u, cx, cu, rx, ru) => ((x - cx) / rx) ** 2 + ((u - cu) / ru) ** 2;

/**
 * La peña de la calavera: un cabo de roca que el mar ha tallado. Dos cuencas, la nariz y
 * una boca con dientes por la que entra el agua.
 *
 * @returns  La pieza, con `holes`: por dónde sale la luz de dentro, `[x, up, rx, ru]`.
 */
export function skullRock(seed) {
    const [w, h] = [206, 112];
    const s = sheet(w, h);
    const cx = 100;
    const H = 88;
    const top = [];
    for (let x = 0; x < w; x++) {
        const t = (x - cx) / 62;
        const cranium = Math.abs(t) < 1 ? H * (1 - Math.abs(t) ** 2.7) ** 0.5 : 0;
        // Los hombros de roca a los lados, más bajos.
        const side = Math.min(1, Math.min(x, w - 1 - x) / 12);
        const shoulder = (17 + 15 * smooth(x, seed + 2, 19)) * side ** 0.6;
        top.push(Math.round(Math.max(cranium, shoulder) + (smooth(x, seed, 7) - 0.5) * 5));
        for (let u = 0; u < top[x]; u++) {
            const round = Math.abs(t) < 1 ? t * 0.95 : (x - (x < cx ? 20 : w - 24)) / 40;
            const lit = round + (u / H - 0.5) * 0.45 + (noise2(x + u * 0.4, u, seed + 3, 9, 7) - 0.5) * 0.95;
            const crack = noise2(x, u * 0.45, seed + 4, 3, 13) > 0.87;
            // Bajo los pómulos la peña se hunde: la mandíbula queda estrecha.
            const jaw = Math.abs(t) < 1 && u < 36 && Math.abs(x - cx) > 39 + (u / 36) ** 1.6 * 20;
            s.put(x, u, crack || jaw ? 'x' : lit > 0.3 ? 'R' : lit > -0.42 ? 'r' : 'x');
        }
    }
    // La frente sobresale: una ceja clara sobre las cuencas.
    const eyes = [[cx - 24, 47, 14, 11.5], [cx + 23, 48, 13.5, 12]];
    for (const [ex, eu, rx, ru] of eyes) {
        for (let u = eu - 16; u <= eu + 18; u++) for (let x = ex - 20; x <= ex + 20; x++) {
            const wob = 1 + (noise2(x, u, seed + 6, 5, 5) - 0.5) * 0.2;
            const d = inEllipse(x, u - (x - ex) * (ex < cx ? 0.12 : -0.12), ex, eu, rx, ru);
            if (d < wob * 0.62) s.put(x, u, 'K');
            else if (d < wob) s.put(x, u, u > eu ? 'K' : 'k');
            else if (d < wob + 0.42) s.put(x, u, u > eu + 3 ? 'R' : 'x');
        }
    }
    // La nariz.
    for (let u = 25; u < 37; u++) {
        const half = (37 - u) * 0.52;
        for (let x = Math.round(cx - half); x <= cx + half; x++) if (!(Math.abs(x - cx) < 1 && u < 31)) s.put(x, u, 'K');
    }
    // La boca: un arco, con los dientes de arriba.
    for (let x = cx - 31; x <= cx + 31; x++) {
        const t = (x - cx) / 31;
        const arch = Math.round(17 * (1 - t * t) ** 0.5);
        for (let u = 0; u < arch; u++) s.put(x, u, u > arch - 3 ? 'k' : 'K');
        const tooth = ((x - cx + 35) % 9);
        const len = 5 + Math.round(4 * hash(Math.floor((x - cx + 35) / 9), seed + 8));
        if (tooth > 0) for (let u = arch - len; u < arch; u++) if (u > 1) s.put(x, u, tooth > 5 ? 'S' : tooth === 1 ? 's' : 'S');
    }
    // Hierba en la coronilla, con sus flecos, y piedras a la orilla.
    for (let x = cx - 40; x <= cx + 42; x++) {
        const cap = 3 + Math.round(4 * smooth(x, seed + 9, 6));
        for (let k = 0; k < cap; k++) s.put(x, top[x] - 1 - k, k < 2 ? 'G' : hash2(x, k, seed) < 0.5 ? 'g' : 'G');
        if (hash(x, seed + 10) < 0.3) for (let k = cap; k < cap + 4 * hash(x, seed + 11); k++) s.put(x, top[x] - 1 - k, 'h');
    }
    const crown = palm({ h: 20, lean: 6, seed: seed + 20, reach: 19 });
    stamp(s, fern(9, seed + 21), cx - 34, top[cx - 24] - 3);
    const out = sheet(w, h + 14);
    stamp(out, s.rows(), 0, 0);
    stamp(out, crown.rows, cx + 12 - crown.foot, top[cx + 12] - 2);
    return piece(out, { holes: Object.freeze([...eyes.map((e) => Object.freeze(e)), Object.freeze([cx, 5, 26, 12])]) });
}

/** El barco encallado: media proa fuera del agua, las cuadernas al aire y un mástil torcido con su bandera. */
export function wreck(seed) {
    const [w, h] = [150, 104];
    const s = sheet(w, h);
    const a = 0.3;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    /** La tinta del casco en sus propias coordenadas (a lo largo y hacia arriba), o null. */
    const hull = (l, v) => {
        const sheer = 25 + 9 * Math.max(0, (l - 40) / 60) ** 2;
        const keel = l > 66 ? 26 * ((l - 66) / 34) ** 2 : 0;
        if (l < 4 || l > 100 || v > sheer + 4 || v < keel) return null;
        const torn = 22 + 9 * hash(Math.floor(v / 5), seed) + 5 * hash(Math.floor(v / 5) + 40, seed);
        if (v > sheer) return l > torn && (Math.floor(l) % 8 < 2 || v > sheer + 2.6) ? 'W' : null;
        if (l < torn) {
            // Las tablas se fueron: quedan las cuadernas y la oscuridad de dentro.
            const rib = Math.floor(l) % 8;
            if (rib < 2) return rib === 0 ? 'w' : 'W';
            return v < sheer * 0.62 && l > 9 ? 'K' : null;
        }
        if (v > sheer - 3) return 'W';
        const plank = Math.floor(v) % 6;
        if (v > 13 && v < 19 && Math.floor(l) % 17 > 11 && l < 84) return Math.floor(l) % 17 === 12 ? 'q' : 'K';
        if (plank === 0) return 'q';
        const board = hash2(Math.floor((l + Math.floor(v / 6) * 13) / 19), Math.floor(v / 6), seed + 1);
        return board < 0.07 ? 'K' : board > 0.6 ? 'W' : 'w';
    };
    for (let u = 0; u < h; u++) for (let x = 0; x < w; x++) {
        const [px, pu] = [x - 14, u + 13];
        const ink = hull(px * cos + pu * sin, -px * sin + pu * cos);
        if (ink) s.put(x, u, ink);
    }
    const at = (l, v) => [14 + l * cos - v * sin, -13 + l * sin + v * cos];
    const line = ([x0, u0], [x1, u1], width, ink) => {
        const n = Math.ceil(Math.hypot(x1 - x0, u1 - u0));
        for (let i = 0; i <= n; i++) for (let k = 0; k < width; k++) s.put(Math.round(x0 + ((x1 - x0) * i) / n + k), Math.round(u0 + ((u1 - u0) * i) / n), typeof ink === 'string' ? ink : ink(k));
    };
    // El mástil, con su verga y media vela hecha jirones; y el bauprés.
    const mast = (k) => (k === 0 ? 'q' : k === 1 ? 'w' : 'W');
    line(at(52, 24), at(50, 88), 3, mast);
    line(at(30, 66), at(74, 68), 2, mast);
    line(at(96, 32), at(122, 44), 2, mast);
    for (let l = 32; l < 72; l++) {
        const drop = 26 * (0.45 + 0.55 * smooth(l, seed + 3, 6)) * (l > 58 ? 0.55 : 1);
        for (let v = 0; v < drop; v++) {
            if (noise2(l, v, seed + 4, 5, 6) > 0.74) continue;
            const [x, u] = at(l + Math.sin(v * 0.2) * 1.4, 65 - v);
            s.put(Math.round(x), Math.round(u), l < 40 || v > drop - 3 ? 'c' : 'C').put(Math.round(x) + 1, Math.round(u), 'C');
        }
    }
    // La bandera, negra, con su calavera.
    const flag = at(50, 88);
    for (let x = 0; x < 19; x++) for (let v = 0; v < 12; v++) {
        const wave = Math.round(Math.sin(x * 0.45) * 1.4);
        if (x > 15 && (v + x) % 4 < 2) continue;
        s.put(Math.round(flag[0]) - x, Math.round(flag[1]) - v + wave, 'K');
    }
    stamp(s, ['.SSS.', 'S.S.S', 'SSSSS', '.S.S.'], Math.round(flag[0]) - 12, Math.round(flag[1]) - 8);
    line([Math.round(at(50, 74)[0]) + 2, Math.round(at(50, 74)[1])], at(98, 34), 1, 'q');
    return piece(s);
}

/** Una caja (10×9). Nada de barriles aquí: eso es lo que se salta. */
const CRATE = Object.freeze(['wWWWWWWWWW', 'wqqqqqqqqW', 'wWWwwwwqWW', 'wWWWwwqwWW', 'wWWWWqwwWW', 'wWWWqwwwWW', 'wWWqwwwwWW', 'wqqqqqqqqW', 'wwwwwwwwww']);
/** Un cofre abierto, lleno. */
const CHEST = Object.freeze(['..wWWWWWWWw..', '.wWqWWWWWqWw.', '.wwwwwwwwwww.', '...YYSYYYYY..', '.YYYYYYSYYYY.', 'wWWWWWWWWWWWw', 'wqWWWYYWWWWqw', 'wqWWWYYWWWWqw', 'wWWWWWWWWWWWw', 'qwwwwwwwwwwwq']);

/** El embarcadero: tablas sobre pilotes, con su carga y un farol. `lamp`: dónde está la luz. */
export function dock(seed) {
    const [w, h] = [164, 58];
    const s = sheet(w, h);
    for (let x = 6; x < w - 6; x += 19) {
        const tall = x > 40 && x % 2 === 0 ? 24 : 19;
        s.box(x, 0, x + 3, tall, 'w').box(x + 3, 0, x + 3, tall, 'W').box(x, 0, x, tall, 'q');
        s.box(x, 6, x + 3, 6, 'q');
    }
    for (let x = 0; x < w; x++) {
        const joint = x % 11 === 0;
        s.put(x, 18, joint ? 'q' : 'W').put(x, 17, joint ? 'q' : hash(x >> 2, seed) < 0.4 ? 'w' : 'W').put(x, 16, 'w').put(x, 15, 'q');
    }
    // Una cuerda en guirnalda por debajo.
    for (let x = 8; x < w - 12; x++) s.put(x, 13 - Math.round(4 * Math.sin((((x - 6) % 19) / 19) * Math.PI)), 'c');
    stamp(s, CRATE, 24, 19);
    stamp(s, ['..cCCc..', '.cCccCc.', 'cCccccCc', 'cCccccCc', '.cCCCCc.'], 38, 19);
    stamp(s, CRATE, 58, 19);
    stamp(s, CRATE, 69, 19);
    stamp(s, CRATE, 63, 28);
    stamp(s, CRATE, 116, 19);
    s.box(138, 19, 139, 46, 'w').box(139, 19, 139, 46, 'W').box(132, 46, 139, 46, 'W').box(133, 44, 133, 45, 'q');
    stamp(s, ['.qqq.', 'qYYYq', 'qYYYq', 'qYYYq', '.qqq.'], 131, 39);
    return piece(s, { lamp: Object.freeze([133.5, 41.5]) });
}

/** Un banco de arena, con sus palmeras y, a veces, un cofre medio enterrado. */
export function sandbar({ width, height, seed, palms = [], chest = null, ferns = [] }) {
    const arts = palms.map((p, i) => ({ ...p, art: palm({ h: p.h, lean: p.lean, reach: p.reach, seed: seed + i * 13 }) }));
    const top = Array.from({ length: width }, (_, x) => Math.max(1, Math.round(height * Math.sin(((x + 0.5) / width) * Math.PI) ** 0.62 + (smooth(x, seed, 11) - 0.5) * 2)));
    const s = sheet(width, Math.max(height, ...arts.map((p) => top[p.x] + p.art.rows.length), chest === null ? 0 : top[chest] + 12) + 3);
    for (let x = 0; x < width; x++) for (let u = 0; u < top[x]; u++) {
        const depth = top[x] - 1 - u;
        s.put(x, u, depth < 2 ? 'S' : u === 0 ? 'y' : noise2(x, u, seed + 2, 9, 2) > 0.6 ? 's' : depth < 4 ? 'S' : 's');
    }
    ferns.forEach(([x, size], i) => { const f = fern(size, seed + 60 + i); stamp(s, f, x - (f[0].length >> 1), top[x] - 2); });
    if (chest !== null) stamp(s, CHEST, chest - 6, top[chest] - 3);
    for (const p of arts) stamp(s, p.art.rows, p.x - p.art.foot, top[p.x] - 2);
    return piece(s);
}

/** El fuerte: murallas con almenas sobre un cabo, tres cañones y una bandera negra. */
export function fort(seed) {
    const base = earthBank({ width: 214, seed, steps: [[36, 28], [176, 40], [213, 22]], palms: [{ x: 20, h: 34, lean: -5, reach: 26 }, { x: 194, h: 30, lean: 6, reach: 24 }], ferns: [[46, 12], [178, 13]] });
    const s = sheet(base.width, base.height + 26);
    stamp(s, base.rows, 0, 0);
    const stone = (x, u, lit) => {
        const row = Math.floor(u / 5);
        const joint = u % 5 === 0 || (x + row * 5) % 11 === 0;
        return joint ? 'x' : lit || hash2(Math.floor((x + row * 5) / 11), row, seed + 1) > 0.62 ? 'R' : 'r';
    };
    const wall = (x0, x1, u0, u1, merlon) => {
        for (let x = x0; x <= x1; x++) {
            const tooth = (x - x0) % (merlon * 2) < merlon ? 4 : 0;
            for (let u = u0; u < u1 + tooth; u++) s.put(x, u, u >= u1 + tooth - 1 ? 'R' : stone(x, u, x > x1 - 3));
        }
    };
    wall(58, 160, 36, 58, 5);
    // La torre, en el lado del mar.
    wall(132, 164, 36, 74, 5);
    for (const x of [70, 88, 106]) {
        s.box(x, 46, x + 5, 50, 'K');
        // El cañón asoma.
        s.box(x + 3, 47, x + 8, 48, 'k');
    }
    s.box(145, 60, 149, 67, 'K').box(146, 68, 148, 68, 'K');
    s.box(148, 76, 148, 98, 'W').box(147, 76, 147, 98, 'w');
    for (let x = 0; x < 20; x++) for (let v = 0; v < 11; v++) if (!(x > 16 && (v + x) % 4 < 2)) s.put(146 - x, 97 - v + Math.round(Math.sin(x * 0.4) * 1.3), 'K');
    stamp(s, ['.SSS.', 'S.S.S', 'SSSSS', '.S.S.'], 134, 90);
    return piece(s, { window: Object.freeze([147, 63.5]) });
}
