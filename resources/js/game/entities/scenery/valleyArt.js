// El paisaje de la Prehistoria (T12.5, doc 13): el volcán y sus montes, la selva del
// fondo, la orilla por la que andan los dinosaurios y los nenúfares. Los bancos de tierra,
// las palmeras y los helechos son de earthArt.js.
//
// Pixel art a media celda hecho con código y determinista, como el de la Era glacial.
// Cada carácter es una TINTA (material + tono) que la hora tiñe (valleyLight.js). Dónde
// va cada pieza y a qué paso cruza la pantalla, en valleyPlan.js.
//
// La luz viene de la derecha. Puro y sin Pixi.

import { hash, lobes, noise2, sheet, smooth } from './artKit.js';
import { EARTH_INKS, bush, palm } from './earthArt.js';
import { piece, stamp } from './landKit.js';

/** Tintas del dibujo: las de la tierra y las plantas, la lava y las nubes bajas (C, su panza, que es por donde les da el sol). */
export const VALLEY_INKS = Object.freeze({
    ...EARTH_INKS,
    V: ['lava', 'O'], v: ['lava', 'o'],
    Q: ['rockLight', 'O'],
    C: ['cloud', 'O'], c: ['cloudShade', 'O'],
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

/** La copa de la selva, larga y periódica: matas grandes en dos filas y palmeras que asoman. */
export function canopy(width, seed) {
    const s = sheet(width, 78);
    const top = [];
    for (let x = 0; x < width; x++) {
        const a = (x / width) * Math.PI * 2;
        top.push(Math.round(17 + 5 * Math.sin(a * 3 + 1) + 3 * Math.sin(a * 7 + 2.2)));
    }
    const at = (x) => top[((Math.round(x) % width) + width) % width];
    /** Lo que se sale por un lado sigue por el otro. */
    const wrapped = (x, r, draw) => {
        draw(x);
        if (x - r < 0) draw(x + width);
        if (x + r > width) draw(x - width);
    };
    // De dos en dos o sueltas, y no en fila: la selva no está plantada.
    for (let k = 0, x = 24; x < width - 24; k++) {
        const art = palm({ h: 24 + Math.floor(hash(k, seed + 41) * 24), lean: Math.round((hash(k, seed + 42) - 0.5) * 14), reach: 13 + Math.floor(hash(k, seed + 43) * 7), seed: seed + k * 7 });
        stamp(s, art.rows, x - art.foot, 5);
        x += hash(k, seed + 44) < 0.4 ? 26 : 58 + Math.floor(hash(k, seed + 45) * 52);
    }
    for (const [gap, r0, dr, low] of [[23, 10, 6, 3], [17, 7, 4, 10]]) {
        for (let k = 0; k * gap < width; k++) {
            const x = Math.round(k * gap + hash(k, seed + r0) * gap * 0.6);
            const r = r0 + hash(k, seed + r0 + 1) * dr;
            wrapped(x, r, (X) => bush(s, X, Math.max(2, at(x) - low), r, seed + r0 * 100 + k));
        }
    }
    for (let x = 0; x < width; x++) for (let u = 0; u < 6; u++) if (s.get(x, u) === '.' || u < 2) s.put(x, u, 'n');
    return piece(s, { top: Object.freeze(top) });
}

/** La orilla por la que andan: una franja de hierba baja, periódica. */
export function grassShore(width, seed) {
    const s = sheet(width, 13);
    const top = [];
    const drop = lobes(width, seed + 4, 2.4);
    for (let x = 0; x < width; x++) {
        const a = (x / width) * Math.PI * 2;
        const h = Math.round(7 + 1.5 * Math.sin(a * 2 + seed) + 1.1 * Math.sin(a * 5 + 1));
        top.push(h);
        const from = 3 - drop[x];
        for (let u = 0; u < h; u++) s.put(x, u, u < from ? 'e' : u === from ? 'h' : u === h - 1 ? 'l' : u < from + 2 || noise2(x, u, seed, 14, 3) < 0.4 ? 'g' : 'G');
        if (hash(x, seed + 3) < 0.2) s.put(x, h, 'G');
    }
    return piece(s, { top: Object.freeze(top) });
}

/**
 * Los montes del fondo con el volcán: conos suaves, la lava que baja del cráter y, detrás,
 * nubes bajas a las que el sol da desde abajo.
 *
 * @param {{ width: number, seed: number, hills: ReadonlyArray<readonly [number, number, number]>, volcano: { x: number, h: number, half: number, mouth: number }, clouds: ReadonlyArray<readonly [number, number, number]> }} def
 *   Cada monte: [columna, alto, medio ancho]. `half`: medio ancho del cono; `mouth`: el del cráter.
 *   Cada nube: [columna de su centro, alto, medio ancho].
 * @returns  La pieza, con `focus` (la columna del cráter) y `crater` { x, up, w }.
 */
export function volcanoRange({ width, seed, hills, volcano, clouds }) {
    const V = volcano;
    const s = sheet(width, Math.max(V.h, ...clouds.map(([, u]) => u + 12)) + 4);
    const top = new Array(width).fill(3);
    const wrap = (x, cx) => {
        let dx = x - cx;
        if (dx > width / 2) dx -= width;
        if (dx < -width / 2) dx += width;
        return dx;
    };
    clouds.forEach(([cx, cu, half], n) => {
        for (let x = 0; x < width; x++) {
            const dx = wrap(x, cx) / half;
            if (Math.abs(dx) >= 1) continue;
            // Planas por abajo y a bultos por arriba.
            const up = Math.round((1 - dx * dx) ** 0.8 * (3 + 7 * smooth(x, seed + n, 9)));
            for (let u = 0; u < Math.max(1, up); u++) s.put(x, cu + u, u === 0 || u < up * 0.34 ? 'C' : 'c');
        }
    });
    /** Todo baja en abanico desde la cumbre: `ray` es de qué lado y con qué ángulo. */
    const slopeInk = (dx, u, h, cx) => {
        const ray = dx / (h - u + 6);
        const lit = ray > (smooth(u + 300, seed + cx, 11) - 0.5) * 0.6 + 0.05;
        const fold = hash(Math.round(ray * 6), seed + cx + 5) > 0.62;
        if (lit) return ray > 1.15 && fold ? 'Q' : fold ? 'r' : 'R';
        return fold ? 'x' : 'r';
    };
    for (const [cx, h, half] of [...hills].sort((a, b) => b[1] - a[1])) {
        for (let x = 0; x < width; x++) {
            const dx = wrap(x, cx);
            const k = Math.abs(dx) / half;
            if (k >= 1) continue;
            const t = Math.round(h * (1 - k) ** 1.2 + (smooth(dx + 900, seed + cx, 9) - 0.5) * 4 * Math.min(1, k * 5) * (1 - k));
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
        const rough = (smooth(dx + 900, seed + 70, 8) - 0.5) * 3;
        const t = Math.round(inside ? V.h - 3 + Math.abs(dx) / V.mouth * 3 + rough * 0.4 : V.h * (1 - k) ** 1.6 + rough * Math.min(1, k * 6));
        top[x] = Math.max(top[x], t);
        for (let u = 0; u < t; u++) s.put(x, u, slopeInk(dx, u, V.h, V.x));
    }
    // La lava: del borde, en abanico por las laderas; unas llegan lejos y otras se enfrían antes.
    const streams = [[-0.95, 0.4, -1.25, 2], [-0.6, 0.68, -0.72, 3.2], [-0.2, 0.42, -0.3, 2], [0.15, 0.86, 0.06, 3.6], [0.5, 0.36, 0.42, 2], [0.75, 0.62, 0.78, 3], [1, 0.34, 1.3, 2]];
    streams.forEach(([from, reach, drift, w0], i) => {
        const len = V.h * reach;
        for (let d = 0; d < len; d++) {
            const u = V.h - 1 - d;
            const w = Math.max(1, w0 * (1 - d / len));
            const x = V.x + from * V.mouth + drift * d * (0.42 + 0.3 * (d / len)) + (smooth(d, seed + 80 + i, 7) - 0.5) * 5 * Math.min(1, d / 8);
            for (let k = 0; k < w; k++) {
                const X = Math.round(x + k - w / 2);
                if (s.get(X, u) !== '.') s.put(X, u, d / len > 0.7 || (k === 0 && w > 2) ? 'v' : 'V');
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
