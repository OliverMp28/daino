// El paisaje de la Prehistoria (T12.5, doc 13): el volcán y sus montes, la selva del
// fondo, la orilla por la que andan los dinosaurios y los nenúfares. Los bancos de tierra,
// las palmeras y los helechos son de earthArt.js.
//
// Pixel art a media celda hecho con código y determinista, como el de la Era glacial.
// Cada carácter es una TINTA (material + tono) que la hora tiñe (valleyLight.js). Dónde
// va cada pieza y a qué paso cruza la pantalla, en valleyPlan.js.
//
// La luz viene de la derecha. Puro y sin Pixi.

import { hash, hash2, noise2, sheet, smooth } from './artKit.js';
import { EARTH_INKS, palm } from './earthArt.js';
import { piece, stamp } from './landKit.js';

/** Tintas del dibujo: las de la tierra y las plantas, y la lava. */
export const VALLEY_INKS = Object.freeze({
    ...EARTH_INKS,
    V: ['lava', 'O'], v: ['lava', 'o'],
});

/** Nenúfares a ras del agua, alguno con flor. */
export function lilies(width, seed) {
    const s = sheet(width, 8);
    for (let x = 0, i = 0; x < width - 10; i++) {
        const w = Math.min(width - x, 11 + Math.floor(hash(i, seed) * 12));
        for (let k = 0; k < w; k++) {
            const edge = k < 2 || k > w - 3;
            // La muesca de la hoja.
            if (k === Math.round(w * 0.62)) { s.put(x + k, 0, 'n'); continue; }
            if (!edge) s.put(x + k, 2, k > w * 0.45 ? 'P' : 'p');
            s.put(x + k, 1, edge ? 'n' : k > w * 0.3 ? 'P' : 'p');
            if (!edge) s.put(x + k, 0, 'n');
        }
        if (hash(i, seed + 2) < 0.45) {
            const c = x + Math.round(w * 0.32);
            stamp(s, ['..S..', 'sSSS.', 'SSSSs', '.sSs.'], c - 2, 2);
        }
        x += w + 4 + Math.floor(hash(i, seed + 1) * 16);
    }
    return piece(s);
}

// ---------- El fondo ----------

/** La copa de la selva, larga y periódica: bultos de hojas y palmeras que asoman. */
export function canopy(width, seed) {
    const palms = [];
    for (let k = 0; k * 62 < width - 40; k++) palms.push({ x: 26 + k * 62 + Math.floor(hash(k, seed + 40) * 26), h: 26 + Math.floor(hash(k, seed + 41) * 20), lean: Math.round((hash(k, seed + 42) - 0.5) * 12), reach: 13 + Math.floor(hash(k, seed + 43) * 5) });
    const s = sheet(width, 74);
    const P = Math.PI * 2;
    const top = [];
    for (let x = 0; x < width; x++) {
        const a = (x / width) * P;
        const base = 17 + 4.5 * Math.sin(a * 3 + 1) + 3 * Math.sin(a * 7 + 2.2);
        top.push(Math.round(base));
    }
    for (const p of palms) {
        const art = palm({ ...p, seed: seed + p.x });
        stamp(s, art.rows, p.x - art.foot, 6);
    }
    // Lóbulos de hojas, de atrás adelante: cada uno con su lomo claro.
    for (let row = 2; row >= 0; row--) {
        for (let k = 0; k * 13 < width; k++) {
            const cx = k * 13 + hash(k, seed + row * 5) * 9;
            const r = 7 + hash(k, seed + row * 5 + 1) * 5;
            const cu = top[Math.min(width - 1, Math.round(cx))] - 7 - (2 - row) * 5 + hash(k, seed + row * 5 + 2) * 4;
            for (let x = Math.floor(cx - r); x <= cx + r; x++) {
                const X = ((x % width) + width) % width;
                for (let u = Math.max(0, Math.floor(cu - r)); u <= cu + r * 0.8; u++) {
                    const dx = (x - cx) / r;
                    const du = (u - cu) / (r * 0.8);
                    if (dx * dx + du * du > 1 + (hash2(x, u, seed + 9) - 0.5) * 0.35) continue;
                    const lit = dx * 0.5 + du * 0.85 + (hash2(x, u, seed + 8) - 0.5) * 0.5;
                    s.put(X, u, lit > 0.45 ? 'P' : lit < -0.25 ? 'n' : 'p');
                }
            }
        }
    }
    for (let x = 0; x < width; x++) for (let u = 0; u < 8; u++) if (s.get(x, u) === '.') s.put(x, u, 'n');
    return piece(s, { top: Object.freeze(top) });
}

/** La orilla por la que andan: una franja de hierba baja, periódica. */
export function grassShore(width, seed) {
    const s = sheet(width, 12);
    const top = [];
    for (let x = 0; x < width; x++) {
        const a = (x / width) * Math.PI * 2;
        const h = Math.round(7 + 1.5 * Math.sin(a * 2 + seed) + 1.1 * Math.sin(a * 5 + 1));
        top.push(h);
        for (let u = 0; u < h; u++) {
            const depth = h - 1 - u;
            s.put(x, u, depth < 2 ? (hash(x >> 1, seed) < 0.3 ? 'g' : 'G') : depth < 4 ? 'g' : u === 0 ? 'y' : hash2(x >> 2, u, seed) < 0.5 ? 'h' : 'e');
        }
        if (hash(x, seed + 3) < 0.22) s.put(x, h, 'G');
    }
    return piece(s, { top: Object.freeze(top) });
}

/**
 * Los montes del fondo con el volcán: laderas suaves con sus barrancos y, en el cono, la
 * lava que baja del cráter.
 *
 * @param {{ width: number, seed: number, hills: ReadonlyArray<readonly [number, number, number]>, volcano: { x: number, h: number, half: number, mouth: number } }} def
 *   Cada monte: [columna, alto, medio ancho]. `half`: medio ancho del cono; `mouth`: el del cráter.
 * @returns  La pieza, con `focus` (la columna del cráter) y `crater` { x, up, w }.
 */
export function volcanoRange({ width, seed, hills, volcano }) {
    const V = volcano;
    const s = sheet(width, V.h + 4);
    const top = new Array(width).fill(3);
    const wrap = (x, cx) => {
        let dx = x - cx;
        if (dx > width / 2) dx -= width;
        if (dx < -width / 2) dx += width;
        return dx;
    };
    const slopeInk = (dx, u, h, cx) => {
        const ridge = (noise2(u, 0, seed + cx, 8, 1) - 0.5) * 14 * (1 - u / h) + (h - u) * 0.1;
        const lit = dx > ridge;
        // Los barrancos bajan abriéndose desde la cumbre.
        const fan = dx / (1.2 + (h - u) * 0.055);
        const gully = noise2(fan + 400, u * 0.18, seed + cx + 5, 2.4, 6) > 0.6;
        return lit ? (gully ? 'r' : 'R') : gully ? 'x' : 'r';
    };
    for (const [cx, h, half] of [...hills].sort((a, b) => b[1] - a[1])) {
        for (let x = 0; x < width; x++) {
            const dx = wrap(x, cx);
            const k = Math.abs(dx) / half;
            if (k >= 1) continue;
            const t = Math.round(h * (1 - k) ** 1.15 + (smooth(dx + 900, seed + cx, 8) - 0.5) * 5 * Math.min(1, Math.abs(dx) / 8));
            top[x] = Math.max(top[x], t);
            for (let u = 0; u < t; u++) s.put(x, u, slopeInk(dx, u, h, cx));
        }
    }
    // El cono: laderas que se empinan hacia arriba, y la boca mellada.
    for (let x = 0; x < width; x++) {
        const dx = wrap(x, V.x);
        const k = Math.max(0, (Math.abs(dx) - V.mouth) / (V.half - V.mouth));
        if (k >= 1) continue;
        const inside = Math.abs(dx) <= V.mouth;
        const rough = (smooth(dx + 900, seed + 70, 6) - 0.5) * 4;
        const t = Math.round(inside ? V.h - 3 + Math.abs(dx) / V.mouth * 3 + rough * 0.5 : V.h * (1 - k) ** 1.75 + rough * Math.min(1, k * 6));
        top[x] = Math.max(top[x], t);
        for (let u = 0; u < t; u++) s.put(x, u, slopeInk(dx, u, V.h, V.x));
    }
    // La lava: del borde, por los barrancos, cada vez más fina.
    const streams = [[-0.7, 0.66, -1], [-0.1, 0.9, -0.35], [0.45, 0.72, 0.5], [0.8, 0.5, 1.1]];
    streams.forEach(([from, reach, drift], i) => {
        let x = V.x + from * V.mouth;
        const len = V.h * reach;
        for (let d = 0; d < len; d++) {
            const u = V.h - 1 - d;
            const w = Math.max(1, 3.4 * (1 - d / len));
            x += drift * (0.35 + 0.5 * (d / len)) + (hash(d >> 2, seed + 80 + i) - 0.5) * 1.1;
            for (let k = 0; k < w; k++) {
                const X = Math.round(x + k - w / 2);
                if (s.get(X, u) !== '.') s.put(X, u, d / len > 0.72 || (k === 0 && w > 2) ? 'v' : 'V');
            }
        }
    });
    for (let dx = -V.mouth; dx <= V.mouth; dx++) {
        const u = top[((V.x + dx) % width + width) % width] - 1;
        s.put(V.x + dx, u, Math.abs(dx) > V.mouth - 2 ? 'v' : 'V');
        if (Math.abs(dx) < V.mouth - 2) s.put(V.x + dx, u - 1, 'V');
    }
    return piece(s, { top: Object.freeze(top), focus: V.x, crater: Object.freeze({ x: V.x, up: V.h - 3, w: V.mouth * 2 }) });
}
