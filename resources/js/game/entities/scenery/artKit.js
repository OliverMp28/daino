// Herramientas para dibujar pixel art con código (T02.6; compartidas desde el T12):
// azar repetible, ruido suave y una hoja de dibujo en filas de caracteres. Las usan
// la isla de One Day (storyIsland.js) y los paisajes de las épocas (glacierArt.js).
//
// Deterministas: el mismo dibujo siempre. Puro y sin Pixi.

export const hash = (i, s) => {
    let x = (Math.imul(i | 0, 374761393) + Math.imul(s | 0, 668265263)) | 0;
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
};
export const hash2 = (x, y, s) => hash(Math.imul(x | 0, 7919) + Math.imul(y | 0, 104729), s);
export const smooth = (i, s, step) => {
    const a = Math.floor(i / step);
    const t = i / step - a;
    const u = t * t * (3 - 2 * t);
    return hash(a, s) * (1 - u) + hash(a + 1, s) * u;
};
/** Ruido de valor en dos dimensiones, [0,1): manchas de hierba, sombras de la roca. */
export const noise2 = (x, y, s, stepX, stepY = stepX) => {
    const xi = Math.floor(x / stepX);
    const yi = Math.floor(y / stepY);
    const tx = x / stepX - xi;
    const ty = y / stepY - yi;
    const u = tx * tx * (3 - 2 * tx);
    const v = ty * ty * (3 - 2 * ty);
    return (hash2(xi, yi, s) * (1 - u) + hash2(xi + 1, yi, s) * u) * (1 - v) + (hash2(xi, yi + 1, s) * (1 - u) + hash2(xi + 1, yi + 1, s) * u) * v;
};
export const sm = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

/** Onda en dientes de sierra, [0,1]: 0 en la junta y 1 en la punta. */
export const tooth = (x, step) => 1 - Math.abs((((x % step) + step) % step) / step * 2 - 1);

/**
 * El borde de algo mullido que rebosa y cuelga (nieve, césped): lóbulos redondos de ancho y
 * caída desiguales.
 *
 * @param {number} width
 * @param {number} seed
 * @param {number} deep  Lo que más cae.
 * @returns {Uint8Array} cuánto baja en cada columna
 */
export function lobes(width, seed, deep) {
    const out = new Uint8Array(width);
    let x = -Math.floor(hash(0, seed) * 6);
    for (let i = 1; x < width; i++) {
        const w = 7 + Math.floor(hash(i, seed) * 13);
        const d = 1.5 + deep * hash(i, seed + 1);
        for (let k = 0; k < w; k++) {
            if (x + k < 0 || x + k >= width) continue;
            const t = (k + 0.5) / w;
            out[x + k] = Math.round(d * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)));
        }
        x += w;
    }
    return out;
}

/** Hoja de dibujo: `up` cuenta filas desde la de abajo (la que apoya en el suelo). */
export function sheet(w, h) {
    const g = Array.from({ length: h }, () => new Array(w).fill('.'));
    const api = {
        w, h,
        put(x, up, c) {
            const y = h - 1 - up;
            if (x >= 0 && x < w && y >= 0 && y < h) g[y][x] = c;
            return api;
        },
        get(x, up) {
            const y = h - 1 - up;
            return x >= 0 && x < w && y >= 0 && y < h ? g[y][x] : '.';
        },
        box(x0, up0, x1, up1, c) {
            for (let u = up0; u <= up1; u++) for (let x = x0; x <= x1; x++) api.put(x, u, c);
            return api;
        },
        rows() {
            return Object.freeze(g.map((r) => r.join('')));
        },
    };
    return api;
}
