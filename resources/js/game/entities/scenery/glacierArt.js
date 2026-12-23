// El paisaje de la Era glacial (T12.2, doc 13): picos, acantilados de hielo con sus
// pinos y su cueva, el arco, los icebergs y lo que hay dentro de alguno.
//
// Pixel art a media celda hecho con código, como la isla de One Day, y determinista:
// el mismo dibujo siempre. Cada carácter es una TINTA (material + tono) que la hora
// tiñe (glacierLight.js). Aquí solo se dibujan las piezas; dónde va cada una, a qué
// distancia y a qué paso cruza la pantalla lo dice glacierPlan.js.
//
// La luz viene de la derecha (del mar, donde está el sol): lo que mira a la derecha
// va claro y lo de la izquierda, en sombra. Puro y sin Pixi: la capa (Glacier.js) lo
// pinta y el guardián de legibilidad (scenes/backdrops.js) lo mide.

import { SPRITES } from '../../assets/sprites.js';
import { hash, hash2, noise2, sheet, sm, smooth } from './artKit.js';
import { piece, stamp } from './landKit.js';

/**
 * Tintas del dibujo: carácter → [material, tono]. Los tonos son los grises con que
 * se pinta el sprite del material (O entero, o medio, q oscuro: assets/palette.js).
 */
export const GLACIER_INKS = Object.freeze({
    S: ['snow', 'O'],
    s: ['snowShade', 'O'], z: ['snowShade', 'o'],
    I: ['ice', 'O'], i: ['iceMid', 'O'], j: ['iceDeep', 'O'], d: ['iceDeep', 'o'], D: ['iceDeep', 'q'],
    R: ['rock', 'O'], r: ['rock', 'o'], x: ['rock', 'q'],
    P: ['pine', 'O'], p: ['pine', 'o'], n: ['pine', 'q'],
    T: ['wood', 'O'], t: ['wood', 'o'],
    H: ['ghost', 'O'],
});

/** Por material, qué carácter del dibujo va con qué tono (para pintar su sprite). */
export const GLACIER_MATERIAL_MAPS = Object.freeze(Object.entries(GLACIER_INKS).reduce((out, [ch, [material, tone]]) => {
    (out[material] ?? (out[material] = {}))[ch] = tone;
    return out;
}, {}));

/**
 * Un pino nevado: pisos de ramas que se ensanchan hacia abajo, cada uno con su
 * nieve encima y su sombra debajo.
 *
 * @param {number} h     Alto en píxeles del arte.
 * @param {number} seed
 * @returns {ReadonlyArray<string>}
 */
export function pineRows(h, seed) {
    const trunk = Math.max(3, Math.round(h * 0.13));
    const crown = h - trunk;
    const half = Math.max(5, Math.round(h * 0.3));
    const w = half * 2 + 1;
    const s = sheet(w, h);
    const cx = half;
    for (let u = 0; u < trunk + 2; u++) {
        s.put(cx - 1, u, 't').put(cx, u, 'T').put(cx + 1, u, h > 34 ? 'T' : '.');
    }
    const tiers = Math.max(3, Math.round(h / 11));
    // De abajo arriba: el piso de encima tapa el centro nevado del de debajo.
    for (let k = tiers - 1; k >= 0; k--) {
        const y0 = Math.round((crown * k) / tiers * 0.94);
        const y1 = Math.min(crown, Math.round((crown * (k + 1)) / tiers + crown * 0.07));
        const outer = half * (0.3 + 0.7 * ((k + 1) / tiers));
        const inner = k === 0 ? 0 : outer * 0.24;
        for (let dx = -Math.ceil(outer); dx <= Math.ceil(outer); dx++) {
            const reach = Math.abs(dx) / outer;
            // La rama baja hacia la punta y su borde está roto.
            const top = y0 + Math.max(0, (Math.abs(dx) - inner) / Math.max(1, outer - inner)) * (y1 - y0) * 0.8;
            const bottom = y1 - (1 - reach) * 1.2 + (hash(dx + k * 31, seed) - 0.5) * 2.4;
            if (reach > 1 || bottom < top) continue;
            const snow = 1.4 + 2.4 * hash(Math.floor((dx + 40) / 3) + k * 17, seed + 1) + (h > 40 ? 1 : 0);
            for (let y = Math.floor(top); y <= Math.round(bottom); y++) {
                const depth = y - top;
                const lit = dx + (hash2(dx, y, seed + 2) - 0.5) * 3 > -outer * 0.15;
                let ink;
                if (depth < snow) ink = lit ? 'S' : 's';
                else if (y >= Math.round(bottom) - 1) ink = 'n';
                else ink = lit ? 'P' : 'p';
                s.put(cx + dx, h - 1 - y, ink);
            }
        }
    }
    return s.rows();
}

/**
 * Pared de hielo: facetas verticales de ancho desigual, cada una con su tono, su
 * arista clara a la derecha y vetas; más oscura cuanto más abajo.
 *
 * @param {number} x
 * @param {number} up      Filas sobre el agua.
 * @param {number} rise    Alto de la pared en esa columna.
 * @param {ReadonlyArray<{ x0: number, x1: number, tone: number }>} facets
 */
function iceInk(x, up, rise, facets, seed) {
    const f = facets.find((c) => x >= c.x0 && x <= c.x1) ?? facets[facets.length - 1];
    // La arista no baja recta: se quiebra cada pocas filas.
    const bend = Math.round((noise2(f.x0, up, seed + 3, 1, 9) - 0.5) * 3);
    const at = (x - f.x0 + bend) / Math.max(1, f.x1 - f.x0);
    let tone = f.tone + (at > 0.8 ? 1 : at < 0.14 ? -1 : 0);
    // Alguna veta en diagonal, por dentro del hielo.
    if (noise2(x + up * 0.7, up, seed + 4, 11, 4) > 0.84) tone += 1;
    if (up < rise * 0.25) tone -= 1;
    return tone >= 3 ? 'I' : tone === 2 ? 'i' : tone === 1 ? 'j' : 'd';
}

function facetsOf(width, seed) {
    const out = [];
    let x = 0;
    for (let i = 0; x < width; i++) {
        const w = 8 + Math.floor(hash(i, seed) * 16);
        out.push({ x0: x, x1: Math.min(width - 1, x + w - 1), tone: 1 + Math.floor(hash(i, seed + 1) * 2.4) });
        x += w;
    }
    return out;
}

/** Carámbanos colgando de una fila de alturas: `edge(x)` = desde qué fila cuelgan. */
function icicles(s, x0, x1, edge, seed, long) {
    let x = x0 + Math.floor(hash(0, seed) * 4);
    for (let i = 1; x <= x1; i++) {
        const w = 2 + Math.floor(hash(i, seed) * 3);
        const len = Math.round(long * (0.25 + 0.75 * hash(i, seed + 1) ** 1.6));
        for (let k = 0; k < len; k++) {
            const width = Math.max(1, Math.round(w * (1 - k / len)));
            const left = x + Math.floor((w - width) / 2);
            for (let c = 0; c < width; c++) {
                const up = edge(left + c) - k;
                if (up > 0) s.put(left + c, up, k > len - 3 ? 'S' : c === width - 1 ? 'S' : 'I');
            }
        }
        x += w + 1 + Math.floor(hash(i, seed + 2) * 5);
    }
}

/**
 * Un tramo de costa helada: escalones de hielo con la nieve encima, carámbanos en
 * el borde y una repisa de hielo a ras del agua.
 *
 * @param {object} def
 * @param {number} def.width
 * @param {ReadonlyArray<readonly [number, number]>} def.steps  [hasta qué columna, alto]: de izquierda a derecha.
 * @param {number} def.seed
 * @param {ReadonlyArray<readonly [number, number]>} [def.pines]  [columna, alto].
 * @param {{ x: number, w: number, h: number }} [def.cave]  Boca de la cueva, sobre el agua.
 * @param {number} [def.icicle]   Largo máximo de los carámbanos.
 * @param {number} [def.shadeBelow]  Un escalón más bajo que esto tiene la nieve en sombra: ahí
 *   delante pasan los obstáculos, que aquí son de hielo claro.
 * @returns {{ rows: ReadonlyArray<string>, width: number, height: number, top: ReadonlyArray<number>, cave: object | null }}
 */
export function iceCliff(def) {
    const { width, steps, seed } = def;
    const pines = def.pines ?? [];
    const long = def.icicle ?? 14;
    const shadeBelow = def.shadeBelow ?? 0;
    const top = [];
    for (let x = 0; x < width; x++) {
        let h = steps[steps.length - 1][1];
        for (let i = 0; i < steps.length; i++) {
            if (x > steps[i][0]) continue;
            h = steps[i][1];
            // El paso de un escalón a otro, en unas columnas y no a plomo.
            const prev = i > 0 ? steps[i - 1] : null;
            if (prev && x - prev[0] < 5) h = prev[1] + (h - prev[1]) * sm(0, 5, x - prev[0]);
            break;
        }
        // Los extremos caen al agua: la costa no está cortada con un cuchillo.
        const end = Math.min(x, width - 1 - x);
        const fall = 1 - 0.55 * (1 - sm(0, 7, end + hash(x, seed + 9) * 2));
        top.push(Math.max(3, Math.round(h * fall + (smooth(x, seed, 13) - 0.5) * 4)));
    }
    const tallest = Math.max(...top, ...pines.map(([x, h]) => top[Math.min(width - 1, x)] + h - 2)) + 3;
    const s = sheet(width, tallest);
    const facets = facetsOf(width, seed + 20);
    const cap = (x) => 4 + Math.round(4 * smooth(x, seed + 5, 9)) + (hash(x, seed + 6) < 0.2 ? 1 : 0);

    for (let x = 0; x < width; x++) {
        const c = Math.min(top[x] - 1, cap(x));
        for (let u = 0; u < top[x]; u++) {
            const depth = top[x] - 1 - u;
            let ink;
            if (depth < c && top[x] < shadeBelow) ink = depth < 1 ? 's' : 'z';
            else if (depth < c) ink = depth >= c - 2 || (depth > 1 && noise2(x, u, seed + 7, 8, 3) < 0.36) ? 's' : 'S';
            else ink = iceInk(x, u, top[x], facets, seed + 21);
            s.put(x, u, ink);
        }
    }
    // Bajo cada escalón, su sombra: el de arriba está más atrás.
    for (let x = 1; x < width; x++) {
        const drop = top[x - 1] - top[x];
        if (Math.abs(drop) < 5) continue;
        const [lo, dir] = drop > 0 ? [x - 1, -1] : [x, 1];
        const to = Math.min(top[x - 1], top[x]);
        for (let k = 0; k < 3; k++) {
            for (let u = to; u < to + Math.abs(drop) - cap(lo); u++) {
                const X = lo + dir * k;
                if ('Iij'.includes(s.get(X, u))) s.put(X, u, dir < 0 ? 'i' : 'd');
            }
        }
    }

    let cave = null;
    if (def.cave) {
        const { x: cx, w: cw, h: ch } = def.cave;
        const rim = 4;
        for (let u = 0; u < ch + rim; u++) {
            for (let x = cx - rim; x < cx + cw + rim; x++) {
                const dx = (x - (cx + cw / 2 - 0.5)) / (cw / 2);
                const dy = u / ch;
                const inside = Math.abs(dx) ** 2.4 + dy ** 2.4;
                const ox = (x - (cx + cw / 2 - 0.5)) / (cw / 2 + rim);
                const oy = u / (ch + rim);
                if (inside < 1) {
                    // Dentro, la oscuridad se cierra hacia el fondo.
                    s.put(x, u, inside > 0.62 ? 'd' : 'D');
                } else if (Math.abs(ox) ** 2.4 + oy ** 2.4 < 1) {
                    // La boca, de piedras: dovelas con su junta.
                    const angle = Math.atan2(dy, dx);
                    const stone = Math.floor((angle / Math.PI) * 9);
                    const joint = Math.abs((angle / Math.PI) * 9 - Math.round((angle / Math.PI) * 9)) < 0.1;
                    s.put(x, u, joint ? 'x' : (stone + (u >> 2)) % 3 === 0 ? 'r' : 'R');
                }
            }
        }
        cave = Object.freeze({ x: cx, w: cw, h: ch });
    }

    const under = (x) => top[Math.max(0, Math.min(width - 1, x))] - cap(Math.max(0, Math.min(width - 1, x)));
    icicles(s, 2, width - 4, under, seed + 30, long);

    // La repisa de hielo a ras del agua y su línea de espuma.
    for (let x = 0; x < width; x++) {
        const shelf = 2 + Math.round(3 * smooth(x, seed + 11, 10));
        if (cave && x >= cave.x && x < cave.x + cave.w) continue;
        for (let u = 0; u < shelf; u++) s.put(x, u, u === shelf - 1 ? 'S' : u === 0 ? 'j' : 'I');
    }

    for (const [x, h] of pines) {
        const rows = pineRows(h, seed + x);
        const w = rows[0].length;
        stamp(s, rows, x - (w >> 1), top[Math.min(width - 1, Math.max(0, x))] - 2);
    }
    return piece(s, { top: Object.freeze(top), cave });
}

/**
 * Un iceberg: una losa inclinada con la nieve encima, aristas y una cara en sombra.
 *
 * @param {{ width: number, height: number, tilt: number, seed: number, frozen?: ReadonlyArray<string> }} def
 *   `tilt`: cuánto baja su lomo hacia la derecha (negativo, hacia la izquierda), en
 *   fracción del alto. `frozen`: la silueta que lleva dentro.
 */
export function iceberg(def) {
    const { width, height, tilt, seed } = def;
    const s = sheet(width, height + 1);
    const facets = facetsOf(width, seed + 20);
    const lean = Math.round(height * 0.28);
    for (let x = 0; x < width; x++) {
        const t = x / (width - 1);
        const back = height * (1 - Math.max(0, tilt) * t + Math.min(0, tilt) * (1 - t)) + (smooth(x, seed, 9) - 0.5) * 3;
        // Los lados, en pendiente: el izquierdo más tendido.
        const side = Math.min((x + 1) / Math.max(1, lean * 1.3), (width - x) / Math.max(1, lean * 0.7), 1);
        const top = Math.max(1, Math.round(back * Math.min(1, side)));
        const cap = Math.max(1, Math.round((height > 14 ? 3 : 2) + 2 * smooth(x, seed + 5, 6)));
        for (let u = 0; u < top; u++) {
            const depth = top - 1 - u;
            let ink = iceInk(x, u, top, facets, seed + 21);
            if (depth < cap) ink = depth === cap - 1 && cap > 1 ? 's' : 'S';
            if (u === 0) ink = 'j';
            s.put(x, u, ink);
        }
    }
    if (def.frozen) {
        // Lo que se quedó dentro: el hielo se aclara alrededor y se ve la silueta, con
        // un par de vetas por delante.
        const rows = def.frozen;
        const x0 = Math.round((width - rows[0].length) / 2);
        const cx = width / 2;
        const cy = rows.length / 2 + 2;
        for (let u = 1; u < height; u++) {
            for (let x = 0; x < width; x++) {
                const r = ((x - cx) / (rows[0].length * 0.72)) ** 2 + ((u - cy) / (rows.length * 0.66)) ** 2 + (noise2(x, u, seed + 40, 6, 6) - 0.5) * 0.25;
                if (r < 1 && 'Iijd'.includes(s.get(x, u))) s.put(x, u, r < 0.72 ? 'I' : 'i');
            }
        }
        for (let y = 0; y < rows.length; y++) {
            for (let x = 0; x < rows[y].length; x++) {
                const up = rows.length - y + 2;
                const X = x0 + x;
                if (rows[y][x] === '.' || !'Iijd'.includes(s.get(X, up))) continue;
                if (Math.abs(((X + up) % 37) - 18) < 1 && up > 14) continue;
                s.put(X, up, 'H');
            }
        }
    }
    return piece(s);
}

/** Placas sueltas a ras del agua. */
export function floes(width, seed) {
    const s = sheet(width, 3);
    let x = 0;
    for (let i = 0; x < width; i++) {
        const w = 5 + Math.floor(hash(i, seed) * 14);
        for (let k = 0; k < w && x + k < width; k++) {
            const edge = k === 0 || k === w - 1;
            if (!edge) s.put(x + k, 1, 'S');
            s.put(x + k, 0, edge ? 'j' : 'I');
        }
        x += w + 4 + Math.floor(hash(i, seed + 1) * 16);
    }
    return piece(s);
}

/**
 * El arco de hielo: un puente grueso que el mar ha ido comiendo por dentro. Por su
 * hueco se ven los picos.
 */
export function iceArch({ width, height, seed }) {
    const s = sheet(width, height + 2);
    const facets = facetsOf(width, seed + 20);
    const cx = width * 0.54;
    const rx = width * 0.27;
    const ry = height * 0.66;
    for (let x = 0; x < width; x++) {
        const t = (x - width / 2) / (width / 2);
        const back = height * (1 - 0.32 * Math.abs(t + 0.12) ** 2.1) + (smooth(x, seed, 11) - 0.5) * 7;
        const edge = Math.min(x + 1, (width - x) * 1.25);
        const top = Math.round(Math.min(back, 7 + edge * 5.2 + hash(x >> 1, seed + 1) * 4));
        const cap = 4 + Math.round(4 * smooth(x, seed + 5, 8));
        for (let u = 0; u < top; u++) {
            const wob = 1 + (noise2(x, u, seed + 2, 6, 6) - 0.5) * 0.14;
            const hole = ((x - cx) / rx) ** 2 + (u / ry) ** 2;
            if (hole < wob) continue;
            const depth = top - 1 - u;
            let ink = iceInk(x, u, top, facets, seed + 21);
            // El borde de dentro del hueco: claro a la izquierda (mira a la luz), en sombra a la derecha.
            if (hole < wob + 0.2) ink = x < cx ? (hole < wob + 0.09 ? 'I' : 'i') : (hole < wob + 0.1 ? 'D' : 'd');
            if (depth < cap) ink = depth >= cap - 2 ? 's' : 'S';
            s.put(x, u, ink);
        }
    }
    // Carámbanos en la clave del arco.
    icicles(s, Math.round(cx - rx * 0.75), Math.round(cx + rx * 0.75), (x) => {
        let u = Math.round(ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2)));
        while (u < height && s.get(x, u) === '.') u++;
        return u - 1;
    }, seed + 30, 13);
    // Bloques al pie.
    for (const [x0, w, h, k] of [[0, 26, 15, 1], [Math.round(width * 0.2), 20, 10, 2], [width - 26, 26, 13, 3]]) {
        const b = iceberg({ width: w, height: h, tilt: k % 2 ? 0.4 : -0.3, seed: seed + 50 + k });
        stamp(s, b.rows, x0, 0);
    }
    return piece(s);
}

/**
 * Los picos del fondo: una cordillera que se repite, con la nieve hasta media ladera
 * y una cara a la sombra.
 *
 * @param {{ width: number, seed: number, peaks: ReadonlyArray<readonly [number, number, number]> }} def
 *   Cada pico: [columna, alto, pendiente].
 * @returns {{ rows: ReadonlyArray<string>, width: number, height: number, top: ReadonlyArray<number> }}
 */
export function peakRange({ width, seed, peaks }) {
    const height = Math.max(...peaks.map((p) => p[1])) + 3;
    const s = sheet(width, height);
    const top = new Array(width).fill(2);
    // Los altos, detrás; cada uno entero, para que el de delante tape al de atrás con
    // su ladera y no con un corte vertical.
    for (const [cx, h, slope] of [...peaks].sort((a, b) => b[1] - a[1])) {
        for (let x = 0; x < width; x++) {
            // Periódico: el pico del borde sigue por el otro lado.
            let dx = x - cx;
            if (dx > width / 2) dx -= width;
            if (dx < -width / 2) dx += width;
            const rough = (smooth(dx + 900, seed + cx, 7) - 0.5) * 6 * Math.min(1, Math.abs(dx) / 8);
            const t = Math.round(h - Math.abs(dx) * slope * (1 - 0.2 * Math.min(1, Math.abs(dx) / 60)) + rough);
            if (t <= 0) continue;
            top[x] = Math.max(top[x], t);
            const line = h * 0.44 + (smooth(dx + 900, seed + 60, 4) - 0.5) * 15 + (smooth(dx + 900, seed + 61, 11) - 0.5) * 14;
            for (let u = 0; u < t; u++) {
                // La arista que baja de la cumbre, en zigzag: a su derecha, la luz.
                const ridge = (noise2(u, 0, seed + cx, 6, 1) - 0.5) * 12 * (1 - u / h) + (h - u) * 0.12;
                const lit = dx > ridge;
                const gully = noise2(dx + (lit ? -1 : 1) * u * 0.6 + 900, u, seed + 62, 6, 8) > 0.7;
                let ink;
                if (u > line || t - 1 - u < 2) ink = lit ? (gully ? 's' : 'S') : (gully ? 'z' : 's');
                else ink = lit ? (gully ? 'r' : 'R') : (gully ? 'x' : 'r');
                s.put(x, u, ink);
            }
        }
    }
    return piece(s, { top: Object.freeze(top) });
}

/** La orilla helada donde anda la manada: una llanura de nieve, larga y baja, que se repite. */
export function iceShelf(width, seed) {
    const s = sheet(width, 12);
    const top = [];
    for (let x = 0; x < width; x++) {
        // Periódica: las ondas caben enteras en el ancho.
        const a = (x / width) * Math.PI * 2;
        const h = Math.round(7 + 1.6 * Math.sin(a * 2 + seed) + 1.1 * Math.sin(a * 5 + 1));
        top.push(h);
        for (let u = 0; u < h; u++) {
            const depth = h - 1 - u;
            s.put(x, u, depth < 2 ? 'S' : depth < 4 ? 's' : hash2(x >> 2, u, seed) < 0.4 ? 'i' : 'j');
        }
    }
    return piece(s, { top: Object.freeze(top) });
}

/** Costillas de algo muy grande que asoman de la nieve. */
export function ribcage() {
    const s = sheet(46, 24);
    for (let k = 0; k < 7; k++) {
        const x0 = 4 + k * 6;
        const h = [11, 17, 21, 22, 19, 14, 9][k];
        for (let u = 0; u < h; u++) {
            const t = u / h;
            const x = Math.round(x0 + 6 * t * t);
            s.put(x, u, 'S').put(x - 1, u, t < 0.75 ? 's' : '.');
        }
        s.put(Math.round(x0 + 7), h, 's');
    }
    for (let x = 0; x < 46; x++) if (hash(x, 5) < 0.8) s.put(x, 0, 'S');
    return s.rows();
}

/**
 * Alisa un dibujo al doble de tamaño (Scale2x): el Dino visto de cerca, con el
 * mismo perfil y el doble de detalle en los bordes.
 *
 * @param {ReadonlyArray<string>} rows
 */
export function scale2x(rows) {
    const on = (y, x) => (rows[y]?.[x] ?? '.') !== '.' ;
    const out = [];
    for (let y = 0; y < rows.length; y++) {
        let a = '';
        let b = '';
        for (let x = 0; x < rows[y].length; x++) {
            const p = on(y, x);
            const up = on(y - 1, x);
            const dn = on(y + 1, x);
            const lf = on(y, x - 1);
            const rt = on(y, x + 1);
            const pick = (c, d, e, f) => ((c === d && c !== e && d !== f) ? c : p);
            a += pick(lf, up, dn, rt) ? 'H' : '.';
            a += pick(up, rt, lf, dn) ? 'H' : '.';
            b += pick(dn, lf, rt, up) ? 'H' : '.';
            b += pick(rt, dn, up, lf) ? 'H' : '.';
        }
        out.push(a, b);
    }
    return Object.freeze(out);
}

/** El que dejó de correr: alguien como Daino, dentro del hielo. */
export function frozenRunner() {
    return scale2x(SPRITES.dinoRunA);
}
