// La lumbre de la cueva (T12.2): la hoguera, su luz en las paredes y quienes se
// calientan. De día la cueva está vacía; al caer la tarde hay alguien.
//
// La luz va en tramas de celdas (tres tonos y sus medios tonos tramados), recortada a
// la boca de la cueva: una luz suave de verdad desentonaría al lado del pixel art.
// Datos puros, sin Pixi.

/** Trama de 2×2 para los medios tonos. */
const DITHER = [[0.125, 0.625], [0.875, 0.375]];
const LEVELS = ['.', 'q', 'o', 'O'];

/** El tono de una intensidad [0,1], tramado entre los dos más cercanos. */
function tone(v, x, y) {
    const f = Math.max(0, Math.min(1, v)) * (LEVELS.length - 1);
    const i = Math.floor(f);
    return LEVELS[Math.min(LEVELS.length - 1, i + (f - i > DITHER[y & 1][x & 1] ? 1 : 0))];
}

/** La boca de la cueva. */
const inCave = (x, up, w, h) => Math.abs((x - (w / 2 - 0.5)) / (w / 2)) ** 2.4 + (up / h) ** 2.4 < 1;

/** Lo oscuro que está ahí dentro: sin esto, con sol, la lumbre no se veía. */
export function caveDarkRows({ w, h }) {
    return Object.freeze(Array.from({ length: h }, (_, y) => Array.from({ length: w }, (__, x) => (inCave(x, h - 1 - y, w, h) ? 'O' : '.')).join('')));
}

/** La luz dentro de la cueva: fuerte junto al fuego, muere hacia el techo. */
export function caveLightRows({ w, h }) {
    const rows = [];
    for (let y = 0; y < h; y++) {
        const up = h - 1 - y;
        let row = '';
        for (let x = 0; x < w; x++) {
            const d = Math.hypot((x - w * 0.5) / (w * 0.62), up / (h * 0.95));
            row += inCave(x, up, w, h) ? tone(1.02 - d, x, y) : '.';
        }
        rows.push(row);
    }
    return Object.freeze(rows);
}

/** Lo que se escapa de la boca: un halo ancho y muy tenue, por encima del agua. */
export function haloRows({ w, h }) {
    const W = Math.round(w * 2);
    const H = Math.round(h * 1.6);
    const rows = [];
    for (let y = 0; y < H; y++) {
        const up = H - 1 - y;
        let row = '';
        for (let x = 0; x < W; x++) row += tone((1 - Math.hypot((x - W / 2 + 0.5) / (W / 2), up / H)) * 0.8, x, y);
        rows.push(row);
    }
    return Object.freeze(rows);
}

/** La hoguera: tres fotogramas (los colores del fuego son los del orbe, assets/palette.js). */
export const FIRE_FRAMES = Object.freeze([
    ['...r....', '..rR....', '..rRr.r.', '.rRFRrr.', '.rRFFRr.', 'rRFQFRRr', 'uuuuuuuu'],
    ['....r...', '....Rr..', '.r.rRr..', '.rrRFRr.', '.rRFFRr.', 'rRRFQFRr', 'uuuuuuuu'],
    ['........', '...rr...', '..rRRr..', '..rRFRr.', '.rRFFRr.', 'rRFQQFRr', 'uuuuuuuu'],
].map((f) => Object.freeze(f)));

/** Quienes se calientan: dos siluetas sentadas, una más pequeña. Con los pies en la última fila. */
export const SITTERS = Object.freeze({
    left: Object.freeze(['..KK...', '.KKKK..', '.KKKK..', '..KK...', '.KKKKK.', 'KKKKKKK', 'KKKK.KK', 'KKKKKKK', 'KKKKKKK']),
    right: Object.freeze(['..KK.', '.KKKK', '..KK.', '.KKKK', 'KKKKK', 'KKKKK']),
});
