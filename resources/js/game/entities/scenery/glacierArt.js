// El paisaje de la Era glacial (T12.2; dibujo rehecho en el T12.7, doc 13): montañas,
// costas de hielo con su nieve, sus pinos y su cueva, el arco, los icebergs y lo que hay
// dentro de alguno.
//
// Pixel art a media celda hecho con código, como la isla de One Day, y determinista:
// el mismo dibujo siempre. Cada carácter es una TINTA (material + tono) que la hora
// tiñe (glacierLight.js). Aquí solo se dibujan las piezas; dónde va cada una, a qué
// distancia y a qué paso cruza la pantalla lo dice glacierPlan.js.
//
// CÓMO SE DIBUJA LA NIEVE: gruesa y redonda, un campo que se ve un poco desde arriba, con
// el labio colgando en lóbulos y la sombra en ese labio. El hielo y la roca, en pocas
// caras grandes. Lo que afea este arte es el detalle suelto: nada va píxel a píxel al azar.
//
// La luz viene de la derecha (del mar, donde está el sol): lo que mira a la derecha
// va claro y lo de la izquierda, en sombra. Puro y sin Pixi: la capa (Glacier.js) lo
// pinta y el guardián de legibilidad (scenes/backdrops.js) lo mide.

import { SPRITES } from '../../assets/sprites.js';
import { hash, lobes, noise2, sheet, smooth, tooth } from './artKit.js';
import { piece, stamp } from './landKit.js';

/**
 * Tintas del dibujo: carácter → [material, tono]. Los tonos son los grises con que
 * se pinta el sprite del material (O entero, o medio, q oscuro: assets/palette.js).
 */
export const GLACIER_INKS = Object.freeze({
    S: ['snow', 'O'], m: ['snowMid', 'O'], s: ['snowShade', 'O'], z: ['snowDeep', 'O'],
    L: ['iceLight', 'O'], I: ['ice', 'O'], i: ['iceMid', 'O'], j: ['iceDeep', 'O'], d: ['iceDeep', 'o'], D: ['iceDeep', 'q'],
    Q: ['stone', 'O'], R: ['rock', 'O'], r: ['rockMid', 'O'], x: ['rock', 'o'],
    P: ['pine', 'O'], p: ['pine', 'o'], n: ['pine', 'q'],
    T: ['wood', 'O'], t: ['wood', 'o'],
    H: ['ghost', 'O'],
});

/** Las tintas del hielo, de clara a oscura. */
const ICE = 'LIijd';

// ---------- Nieve ----------

/** Carámbanos: anchos arriba, afilados, con el lado de la luz claro. `edge(x)`: de qué fila cuelgan. */
function icicles(s, x0, x1, edge, seed, long) {
    let x = x0 + Math.floor(hash(0, seed) * 6);
    for (let i = 1; x <= x1; i++) {
        const w = 2 + Math.floor(hash(i, seed) * 3.4);
        const len = Math.round(long * (0.22 + 0.78 * hash(i, seed + 1) ** 1.8));
        const from = Math.min(edge(x), edge(x + w - 1));
        for (let k = -1; k < len; k++) {
            const width = Math.max(1, Math.round(w * (1 - (k + 1) / (len + 1)) ** 0.8));
            const left = x + ((w - width) >> 1);
            for (let c = 0; c < width; c++) {
                const up = from - k;
                if (up > 0) s.put(left + c, up, k > len - 3 || c === width - 1 ? 'S' : c === 0 && width > 2 ? 'I' : 'L');
            }
        }
        // En grupos: unos cuantos juntos y un claro.
        x += w + (hash(i, seed + 2) < 0.55 ? 1 : 5 + Math.floor(hash(i, seed + 3) * 14));
    }
}

/**
 * La tinta de la nieve según lo cerca que esté del labio (`v`, filas por encima de él) y
 * del lomo (`crest`, filas por debajo). `shade`: 0, a plena luz; 1, la de cerca, que coge
 * la luz solo en el lomo y en las ondas (por delante salta Daino, que es blanco); 2, en
 * sombra (por delante pasan los obstáculos, que son de hielo claro).
 */
function snowInk(x, u, v, lip, seed, shade = 0, crest = 9) {
    let k = v < 1 + lip * 0.2 ? 2 : v < 2.5 + lip * 0.6 ? 1 : 0;
    // Ondas largas del viento, tumbadas.
    const wave = noise2(x, u, seed, 30, 3.2);
    if (k === 0 && wave > 0.68) k = 1;
    if (shade === 2) return k > 0 ? 'z' : 's';
    if (shade === 1) return k > 1 ? 'z' : k === 1 ? 's' : crest < 2 || (wave < 0.2 && crest > 5 && crest < 12) ? 'S' : 'm';
    return 'Sms'[k];
}

// ---------- Paredes ----------

/**
 * Hielo cortado: pocas caras verticales, anchas y algo inclinadas, cada una de un tono
 * liso con su arista clara. Devuelve la tinta en (x, u).
 */
function iceWall(width, height, seed, lean = 0.16) {
    const faces = [];
    let x = -Math.ceil(height * Math.abs(lean));
    for (let i = 0, last = -1; x < width + height * Math.abs(lean); i++) {
        const w = 6 + Math.floor(hash(i, seed) * 16);
        let tone = [1, 2, 1, 2, 3, 2][Math.floor(hash(i, seed + 1) * 6)];
        if (tone === last) tone = tone === 1 ? 2 : 1;
        // Lo más claro, solo en caras estrechas: delante pasan los obstáculos, que son de hielo claro.
        if (w < 9) tone = 0;
        last = tone;
        faces.push({ x0: x, w, tone, cut: height * (0.25 + 0.6 * hash(i, seed + 2)), lean: lean * (0.5 + hash(i, seed + 3)) });
        x += w;
    }
    return (px, u, tone0 = 0) => {
        let f = faces[0];
        let at = 0;
        for (const c of faces) {
            const d = px - (c.x0 + (height - u) * c.lean);
            if (d < 0) break;
            f = c;
            at = d;
        }
        let k = f.tone + tone0;
        // Cada cara se parte una vez, en bisel: abajo va un tono más honda.
        if (u < f.cut - at * 0.9) k += 1;
        if (at < 1) k -= 1;
        return ICE[Math.max(0, Math.min(3, k))];
    };
}

/** Roca helada: bloques grandes encajados, con la cara de arriba a la derecha clara. */
function rockWall(seed) {
    const cw = 26;
    const ch = 30;
    return (x, u, tone0 = 0) => {
        const gx = Math.floor(x / cw);
        const gy = Math.floor(u / ch);
        let best = 1e9;
        let second = 1e9;
        let cell = 0;
        let ox = 0;
        let oy = 0;
        for (let j = gy - 1; j <= gy + 1; j++) {
            for (let i = gx - 1; i <= gx + 1; i++) {
                const id = i * 131 + j * 977;
                const px = (i + 0.15 + 0.7 * hash(id, seed)) * cw;
                const py = (j + 0.15 + 0.7 * hash(id, seed + 1)) * ch;
                const d = Math.abs(x - px) * 1.15 + Math.abs(u - py) * 0.8;
                if (d < best) {
                    second = best;
                    best = d;
                    cell = id;
                    ox = x - px;
                    oy = u - py;
                } else if (d < second) second = d;
            }
        }
        let k = 1 + Math.floor(hash(cell, seed + 2) * 1.7) + tone0;
        // Cada bloque: el canto de arriba, claro; el de abajo a la izquierda, en sombra.
        const slope = ox * 0.55 + oy * 0.6;
        if (slope > 6 && second - best < 9) k -= 1;
        else if (slope < -5 && second - best < 5) k += 1;
        return 'QRrx'[Math.max(0, Math.min(3, k))];
    };
}

// ---------- Pinos ----------

/**
 * Un pino cargado de nieve: faldas de ramas que caen hacia las puntas, con la nieve en
 * la mitad de arriba de cada una y los dientes verdes asomando por debajo.
 *
 * @param {number} h     Alto en píxeles del arte.
 * @param {number} seed
 * @returns {ReadonlyArray<string>}
 */
export function pineRows(h, seed) {
    const trunk = Math.max(3, Math.round(h * 0.17));
    const crown = h - trunk;
    const half = Math.max(6, Math.round(h * 0.33));
    const w = half * 2 + 3;
    const s = sheet(w, h);
    const cx = half + 1;
    const thick = h > 60 ? 3 : h > 34 ? 2 : 1;
    for (let u = 0; u < trunk + crown * 0.25; u++) {
        for (let k = -thick; k <= thick - (h > 34 ? 0 : 1); k++) s.put(cx + k, u, k > 0 ? 'T' : 't');
    }
    const tiers = Math.max(3, Math.round(h / 14));
    const rise = crown / (tiers + 0.35);
    for (let k = tiers - 1; k >= 0; k--) {
        const y0 = k * rise * (1 - 0.04 * k);
        const tall = rise * (k === 0 ? 1.35 : 1.62);
        const outer = Math.max(3, half * (0.2 + 0.8 * ((k + 1) / tiers) ** 0.92));
        const step = Math.max(4, Math.round(outer / 2.6));
        for (let dx = -Math.ceil(outer); dx <= Math.ceil(outer); dx++) {
            const a = Math.min(1, Math.abs(dx) / outer);
            const tip = tooth(dx + k * 3 + Math.floor(hash(k, seed) * step), step);
            const top = y0 + tall * 0.8 * a ** 1.12;
            const bottom = y0 + tall * (0.86 + 0.1 * a) + (tip - 0.5) * Math.min(4, rise * 0.34) * (1 - a * 0.5);
            const snowTo = top + (bottom - top) * (0.52 + 0.1 * a) + (tooth(dx + k * 5 + 2, step + 1) - 0.5) * 2.4;
            const dark = dx < -outer * 0.24;
            for (let y = Math.floor(top); y <= Math.max(Math.floor(top), Math.round(bottom)); y++) {
                let ink;
                if (y < snowTo) ink = y > snowTo - 1.5 ? 's' : dark ? 'm' : 'S';
                else if (y >= bottom - 1.2) ink = 'n';
                else ink = dark || y > bottom - 3 ? 'p' : 'P';
                s.put(cx + dx, h - 1 - y, ink);
            }
        }
    }
    return s.rows();
}

/** Una mata que asoma entre la nieve. */
function tuft(s, x, up, seed) {
    for (let k = -3; k <= 3; k++) {
        const len = 5 - Math.abs(k) + Math.round(hash(k + 9, seed) * 2);
        for (let u = 0; u < len; u++) s.put(x + k * 2 + Math.round((k * u) / 5), up + u, u > len - 2 ? 'S' : k % 2 ? 'p' : 'P');
    }
}

// ---------- Costa ----------

/**
 * Un tramo de costa helada: repisas de atrás adelante, cada una con su pared, su campo de
 * nieve y sus carámbanos.
 *
 * @param {object} def
 * @param {number} def.width
 * @param {number} def.seed
 * @param {ReadonlyArray<{ x0: number, x1: number, up: number, field?: number, wall?: 'ice' | 'rock',
 *   long?: number, shade?: 0 | 1 | 2, pines?: ReadonlyArray<readonly [number, number, number?]>,
 *   tufts?: ReadonlyArray<number>, cave?: { x: number, w: number, h: number, up: number } }>} def.shelves
 *   `up`: el labio de la nieve, sobre el agua. `field`: cuánta nieve se ve detrás de él.
 *   `long`: carámbano más largo. `cave`: su boca, con el suelo a `up`. `pines`: [columna, alto, cuánto se mete en la nieve].
 *   `shade`: con cuánta luz va su nieve (`snowInk`).
 * @returns {{ rows: ReadonlyArray<string>, width: number, height: number, cave: object | null }}
 */
export function iceCoast({ width, seed, shelves }) {
    const height = Math.max(...shelves.flatMap((c) => [c.up + (c.field ?? 12) + 4, ...(c.pines ?? []).map(([, h, back = 0]) => c.up + h + back)])) + 2;
    const s = sheet(width, height);
    let cave = null;
    shelves.forEach((c, n) => {
        const own = seed + n * 101;
        const field = c.field ?? 12;
        const w = c.x1 - c.x0 + 1;
        const drop = lobes(w, own, 4 + field * 0.22);
        const wall = c.wall === 'rock' ? rockWall(own + 7) : iceWall(w, c.up, own + 7);
        const low = new Array(w);
        for (let k = 0; k < w; k++) {
            const x = c.x0 + k;
            const edge = Math.min(k, w - 1 - k);
            // Los cantos, redondos: la nieve se acaba en curva y la pared se mete un poco.
            const round = Math.sqrt(1 - (1 - Math.min(1, (edge + 1) / (field * 1.1 + 5))) ** 2);
            const lip = c.up + (smooth(x, own + 1, 27) - 0.5) * 4 - (1 - round) * 5;
            const back = lip + 3 + (field - 3) * round + (smooth(x, own + 2, 34) - 0.5) * field * 0.32;
            const from = Math.max(1, Math.round(lip - drop[k]));
            low[k] = from;
            const inset = edge < 3 ? 3 - edge : 0;
            for (let u = 0; u < from; u++) {
                if (inset > 0 && u > inset && u < from - 3) continue;
                const shade = from - u < 4 + drop[k] * 0.3 || u < 2 ? 1 : 0;
                s.put(x, u, wall(k, u, shade));
            }
            for (let u = from; u <= Math.round(back); u++) s.put(x, u, snowInk(x, u, u - from, drop[k], own + 3, c.shade ?? 1, Math.round(back) - u));
        }
        if (c.cave) cave = carveCave(s, c.cave, own);
        icicles(s, c.x0 + 3, c.x1 - 6, (x) => low[Math.max(0, Math.min(w - 1, x - c.x0))], own + 30, c.long ?? 16);
        // Los pinos de atrás, primero.
        for (const [x, h, sink = 2] of [...(c.pines ?? [])].sort((a, b) => b[2] - a[2])) {
            const rows = pineRows(h, own + x);
            const up = c.up + sink;
            stamp(s, rows, x - (rows[0].length >> 1), up);
            // La nieve se amontona al pie, y a su izquierda cae la sombra.
            for (let k = -7; k <= 7; k++) s.put(x + k, up, k < -1 ? 's' : 'S').put(x + k, up - 1, k < 0 ? 's' : 'S');
            if (h > 40) tuft(s, x + 12, up - 1, own + x);
        }
        for (const x of c.tufts ?? []) tuft(s, x, c.up + 3, own + x);
    });
    foam(s, width, seed);
    return piece(s, { cave });
}

/** La línea del agua: espuma clara, a trozos, y el hielo mojado encima. */
function foam(s, width, seed) {
    for (let x = 0; x < width; x++) {
        if (s.get(x, 2) === '.' && s.get(x - 3, 2) === '.' && s.get(x + 3, 2) === '.') continue;
        const h = 1 + Math.round(1.6 * smooth(x, seed + 11, 8));
        for (let u = 0; u < h; u++) s.put(x, u, u === h - 1 ? 'S' : 'L');
    }
}

/** La boca de una cueva: un arco de piedras grandes, lo oscuro dentro y nieve amontonada a los lados. */
function carveCave(s, { x: cx, w: cw, h: ch, up = 0 }, seed) {
    const rim = 8;
    const mid = cx + cw / 2 - 0.5;
    for (let u = 0; u < ch + rim; u++) {
        for (let x = cx - rim; x < cx + cw + rim; x++) {
            const dx = (x - mid) / (cw / 2);
            const dy = u / ch;
            const inside = Math.abs(dx) ** 2.5 + dy ** 2.5;
            const ox = (x - mid) / (cw / 2 + rim);
            const oy = u / (ch + rim);
            const outside = Math.abs(ox) ** 2.5 + oy ** 2.5;
            if (inside < 1) {
                // Dentro, la oscuridad se cierra hacia el fondo; el canto izquierdo coge luz.
                s.put(x, up + u, inside > 0.8 && dx < 0 ? 'j' : inside > 0.58 ? 'd' : 'D');
            } else if (outside < 1) {
                const turn = (Math.atan2(dy, dx) / Math.PI) * 9;
                const joint = Math.abs(turn - Math.round(turn)) < 0.075;
                const tone = hash(Math.floor(turn), seed + 61);
                s.put(x, up + u, joint || inside < 1.12 ? 'x' : outside > 0.84 ? 'Q' : tone < 0.4 ? 'r' : 'R');
            }
        }
    }
    for (let k = -rim - 6; k <= cw + rim + 6; k++) {
        const side = Math.min(Math.abs(k), Math.abs(k - cw));
        const h = Math.round(6 - side * 0.55 + smooth(k + 40, seed + 9, 5) * 2);
        for (let u = 0; u < h; u++) s.put(cx + k, up + u, u >= h - 2 ? 'S' : 'm');
    }
    return Object.freeze({ x: cx, w: cw, h: ch, up });
}

// ---------- En el mar ----------

/** Altura de una silueta de tramos rectos `[[t, alto]…]` en t. */
function polyline(points, t) {
    for (let i = 1; i < points.length; i++) {
        const [a, ha] = points[i - 1];
        const [b, hb] = points[i];
        if (t <= b) return ha + (hb - ha) * ((t - a) / Math.max(1e-6, b - a));
    }
    return points[points.length - 1][1];
}

/**
 * Un iceberg: una losa inclinada de cortes limpios, con su nieve encima.
 *
 * @param {{ width: number, height: number, tilt: number, seed: number, frozen?: ReadonlyArray<string> }} def
 *   `tilt`: cuánto baja su lomo hacia la derecha (negativo, hacia la izquierda), en
 *   fracción del alto. `frozen`: la silueta que lleva dentro.
 */
export function iceberg(def) {
    const { width, height, tilt, seed } = def;
    const s = sheet(width, height + 2);
    const drop = Math.abs(tilt);
    const j = (k) => (hash(k, seed + 40) - 0.5) * 0.08;
    const shape = [[0, 0.1], [0.05, 0.34 + j(1)], [0.15 + j(2), 0.93], [0.24 + j(3), 1], [0.55 + j(4), 1 - drop * 0.42 + j(5)], [0.9, 1 - drop], [0.96, 0.4 * (1 - drop)], [1, 0.08]]
        .map(([t, h]) => (tilt < 0 ? [1 - t, h] : [t, h])).sort((a, b) => a[0] - b[0]);
    const wall = iceWall(width, height, seed + 21, tilt < 0 ? -0.3 : 0.3);
    for (let x = 0; x < width; x++) {
        const top = Math.max(1, Math.round(height * polyline(shape, x / (width - 1))));
        // La nieve sigue el lomo y se come los cantos; más gruesa hacia el lado bajo.
        const steep = Math.abs(height * (polyline(shape, Math.min(1, (x + 1) / (width - 1))) - polyline(shape, Math.max(0, (x - 1) / (width - 1))))) > 2.6;
        const cap = steep ? 0 : Math.min(top - 1, Math.max(1, Math.round(height * (0.1 + 0.05 * smooth(x, seed + 5, 9)) + 1.4)));
        for (let u = 0; u < top; u++) {
            const depth = top - 1 - u;
            s.put(x, u, depth < cap ? (depth >= cap - 1 && cap > 2 ? 's' : depth >= cap * 0.55 ? 'm' : 'S') : wall(x, u, depth < cap + 2 ? 1 : 0));
        }
    }
    if (def.frozen) freeze(s, def.frozen, width, height, seed);
    foam(s, width, seed);
    return piece(s);
}

/** Lo que se quedó dentro: el hielo se aclara alrededor y se ve la silueta. */
function freeze(s, rows, width, height, seed) {
    const x0 = Math.round((width - rows[0].length) / 2);
    const cx = width / 2;
    const cy = rows.length / 2 + 2;
    for (let u = 1; u < height; u++) {
        for (let x = 0; x < width; x++) {
            const r = ((x - cx) / (rows[0].length * 0.72)) ** 2 + ((u - cy) / (rows.length * 0.66)) ** 2 + (noise2(x, u, seed + 40, 9, 9) - 0.5) * 0.18;
            if (r < 1 && ICE.includes(s.get(x, u))) s.put(x, u, r < 0.7 ? 'L' : 'I');
        }
    }
    for (let y = 0; y < rows.length; y++) {
        for (let x = 0; x < rows[y].length; x++) {
            const up = rows.length - y + 2;
            const X = x0 + x;
            if (rows[y][x] === '.' || !ICE.includes(s.get(X, up))) continue;
            s.put(X, up, 'H');
        }
    }
}

/** Placas sueltas a ras del agua: unas anchas, con su canto, y otras que apenas asoman. */
export function floes(width, seed) {
    const s = sheet(width, 6);
    let x = 0;
    for (let i = 0; x < width; i++) {
        const w = 6 + Math.floor(hash(i, seed) ** 2 * 34);
        const h = w > 18 ? 3 + Math.floor(hash(i, seed + 3) * 2) : 2;
        for (let k = 0; k < w && x + k < width; k++) {
            const t = (k + 0.5) / w;
            const up = Math.max(1, Math.round(h * Math.min(1, Math.min(t * 5, (1 - t) * 3.4) + 0.2)));
            for (let u = 0; u < up; u++) s.put(x + k, u, u === up - 1 ? 'S' : u === up - 2 ? 'm' : 'I');
            if (up > 1) s.put(x + k, 0, k % 11 < 7 ? 'I' : 'i');
        }
        x += w + 4 + Math.floor(hash(i, seed + 1) * 18);
    }
    return piece(s);
}

/**
 * El arco de hielo: un puente grueso que el mar ha ido comiendo por dentro, con la nieve
 * encima. Por su hueco se ven los picos.
 */
export function iceArch({ width, height, seed }) {
    const s = sheet(width, height + 6);
    const cx = width * 0.53;
    const rx = width * 0.255;
    const ry = height * 0.64;
    const wall = iceWall(width, height, seed + 21, 0.05);
    const drop = lobes(width, seed + 3, 9);
    const low = new Array(width).fill(0);
    for (let x = 0; x < width; x++) {
        const t = (x - width / 2) / (width / 2);
        const back = height * (1 - 0.3 * Math.abs(t + 0.1) ** 2.3) + (smooth(x, seed, 19) - 0.5) * 6;
        const edge = Math.min(x + 1, (width - x) * 1.2);
        const top = Math.round(Math.min(back, 10 + edge * 5.6));
        const cap = Math.round(Math.min(7 + drop[x], Math.max(0, edge - 3) * 1.6));
        low[x] = top - cap;
        for (let u = 0; u < top; u++) {
            const wob = 1 + (smooth(Math.round(Math.atan2(u / ry, (x - cx) / rx) * 14) + 60, seed + 2, 5) - 0.5) * 0.16;
            const hole = ((x - cx) / rx) ** 2 + (u / ry) ** 2;
            if (hole < wob) continue;
            const v = u - (top - cap);
            let ink = wall(x, u, v > -4 && v < 0 ? 1 : 0);
            // El grueso del arco, por dentro: a la izquierda le da la luz; a la derecha, sombra.
            if (hole < wob + 0.34) ink = x < cx ? (hole < wob + 0.07 ? 'S' : hole < wob + 0.2 ? 'L' : 'I') : (hole < wob + 0.16 ? 'd' : 'j');
            if (v >= 0) ink = snowInk(x, u, v, drop[x], seed + 6);
            s.put(x, u, ink);
        }
    }
    icicles(s, 8, width - 12, (x) => low[Math.max(0, Math.min(width - 1, x))], seed + 31, 24);
    // Y en la clave, por dentro.
    icicles(s, Math.round(cx - rx * 0.6), Math.round(cx + rx * 0.6), (x) => {
        let u = Math.round(ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2)));
        while (u < height && s.get(x, u) === '.') u++;
        return u;
    }, seed + 33, 13);
    // Bloques al pie.
    for (const [x0, w, h, k] of [[0, 34, 21, 1], [Math.round(width * 0.17), 26, 13, 2], [width - 32, 32, 18, 3]]) {
        stamp(s, iceberg({ width: w, height: h, tilt: k % 2 ? 0.4 : -0.3, seed: seed + 50 + k }).rows, x0, 0);
    }
    return piece(s);
}

// ---------- Lejos ----------

/**
 * Las montañas del fondo: cordillera que se repite. Conos suaves, con la nieve bajando en
 * lenguas desde la cumbre, y un bosque en la bruma a sus pies.
 *
 * @param {{ width: number, seed: number, peaks: ReadonlyArray<readonly [number, number, number]> }} def
 *   Cada pico: [columna, alto, cuánto se extiende su falda, en altos].
 * @returns {{ rows: ReadonlyArray<string>, width: number, height: number, top: ReadonlyArray<number> }}
 */
export function peakRange({ width, seed, peaks }) {
    const height = Math.max(...peaks.map((p) => p[1])) + 3;
    const s = sheet(width, height);
    const top = new Array(width).fill(2);
    // Los altos, detrás; cada uno entero, para que el de delante tape al de atrás con
    // su ladera y no con un corte vertical.
    for (const [cx, h, spread] of [...peaks].sort((a, b) => b[1] - a[1])) {
        for (let x = 0; x < width; x++) {
            // Periódico: el pico del borde sigue por el otro lado.
            let dx = x - cx;
            if (dx > width / 2) dx -= width;
            if (dx < -width / 2) dx += width;
            const a = Math.abs(dx) / (h * spread * (dx < 0 ? 1.1 : 0.95));
            if (a >= 1) continue;
            const t = Math.round(h * (1 - a) ** 1.22 + (smooth(dx + 900, seed + cx, 9) - 0.5) * 5 * Math.min(1, a * 5) * (1 - a));
            if (t <= 0) continue;
            top[x] = Math.max(top[x], t);
            for (let u = 0; u < t; u++) {
                // Todo baja en abanico desde la cumbre: `ray` es de qué lado y con qué ángulo.
                const ray = dx / (h - u + 5);
                const lit = ray > (smooth(u + 300, seed + cx, 10) - 0.5) * 0.7 + 0.04;
                const tongue = 0.62 * hash(Math.round(ray * 9 + (u % 3) * 0.12), seed + cx + 3) + 0.38 * smooth(Math.round(ray * 15) + 200, seed + cx + 4, 4);
                const line = h * (0.78 - 0.52 * tongue);
                const fold = smooth(Math.round(ray * 7) + 200, seed + cx + 5, 2) > 0.64;
                let ink;
                if (u > line || t - 1 - u < 2) ink = lit ? (fold ? 'm' : 'S') : (fold ? 's' : 'm');
                else ink = lit ? (fold ? 'r' : 'R') : 'r';
                s.put(x, u, ink);
            }
        }
    }
    // El bosque de la otra orilla.
    for (let x = 0; x < width; x++) {
        const step = 5;
        const k = Math.floor(x / step);
        const tall = 6 + 5 * smooth(k, seed + 90, 4) * (1 + Math.sin((x / width) * Math.PI * 6)) * 0.5 + 3 * hash(k, seed + 91);
        const h = Math.round(tall - 3 + 4 * tooth(x, step));
        for (let u = 0; u < h; u++) s.put(x, u, u >= h - 1 ? 's' : u > h - 4 ? 'P' : 'p');
    }
    return piece(s, { top: Object.freeze(top) });
}

/** La orilla helada donde anda la manada: una llanura de nieve, larga y baja, que se repite. */
export function iceShelf(width, seed) {
    const s = sheet(width, 13);
    const top = [];
    const drop = lobes(width, seed + 4, 2.5);
    for (let x = 0; x < width; x++) {
        // Periódica: las ondas caben enteras en el ancho.
        const a = (x / width) * Math.PI * 2;
        const h = Math.round(8 + 1.6 * Math.sin(a * 2 + seed) + 1.1 * Math.sin(a * 5 + 1));
        top.push(h);
        const from = Math.max(1, 3 - drop[x]);
        for (let u = 0; u < h; u++) s.put(x, u, u < from ? 'i' : u === from ? 's' : u < from + 2 ? 'm' : 'S');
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
