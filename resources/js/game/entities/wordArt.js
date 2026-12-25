// Palabras dentro del mundo (T22, doc 14): la letra de la interfaz (ui/pixel/font.js) como
// rejilla de celdas, para pintarla con lo demás del juego en una sola textura.
//
// En blanco y con su contorno: el color lo pone el tinte de quien la use.

import { FONT, glyphOf, normalizeText } from '../../ui/pixel/font.js';

/** Un espacio, o un carácter que no está dibujado. */
const BLANK = Object.freeze({ w: FONT.space, y0: 0, rows: [] });

/** Las celdas de una palabra (`W` encendida, `.` nada), sin contorno. */
function letters(word) {
    const glyphs = [...normalizeText(word)].map((ch) => glyphOf(ch) ?? BLANK);
    const w = glyphs.reduce((n, g) => n + g.w + FONT.gap, -FONT.gap);
    // Una tilde sube por encima de la mayúscula y una coma baja de la línea: solo entonces, más filas.
    const top = Math.min(0, ...glyphs.map((g) => g.y0));
    const bottom = Math.max(FONT.capHeight, ...glyphs.map((g) => g.y0 + g.rows.length));
    const cells = Array.from({ length: bottom - top }, () => new Array(w).fill('.'));
    let x = 0;
    for (const g of glyphs) {
        g.rows.forEach((row, r) => [...row].forEach((c, i) => { if (c === '#') cells[g.y0 - top + r][x + i] = 'W'; }));
        x += g.w + FONT.gap;
    }
    return cells;
}

/** Una palabra con su contorno. */
export function wordRows(word) {
    const cells = letters(word);
    const at = (x, y) => cells[y]?.[x] === 'W';
    return Array.from({ length: cells.length + 2 }, (_, r) => Array.from({ length: cells[0].length + 2 }, (__, c) => {
        const [x, y] = [c - 1, r - 1];
        if (at(x, y)) return 'W';
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy)) return 'K';
        return '.';
    }).join(''));
}

/** Una tecla con su palabra, suelta o pulsada (hundida lo que mide su canto). */
export function capRows(word, down = false) {
    const DEPTH = 3;
    const cells = letters(word);
    const w = cells[0].length + 8;
    const face = [
        `.${'W'.repeat(w)}.`,
        ...[null, null, ...cells, null, null].map((row) => `W${'K'.repeat(4)}${(row ?? new Array(w - 8).fill('.')).join('').replaceAll('.', 'K')}${'K'.repeat(4)}W`),
        `.${'W'.repeat(w)}.`,
    ];
    const air = '.'.repeat(w + 2);
    const side = `.${'w'.repeat(w)}.`;
    return down ? [...new Array(DEPTH).fill(air), ...face] : [...face, ...new Array(DEPTH).fill(side)];
}
