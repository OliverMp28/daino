// Los fósiles (T14.1): lo que quedó de los que estuvieron aquí antes que Daino.
//
// Tres por nivel y siempre los mismos tres, para que se vea de un vistazo cuál falta: una
// concha, una huella y un trilobites. Son de piedra clara con el relieve en marrón, con
// el canto de oro y su propio contorno: se leen sobre cualquier cielo y dentro de un muro,
// y ni el peligro (rosa) ni el orbe (naranja) ni ningún obstáculo tienen ese color.
// Ninguno es un huevo: los huevos de la Prehistoria se saltan.
//
// Son lo único del juego que se coge, y tiene que entenderse sin leerlo: brillan como una
// moneda (`shineDrawings`), y nada de lo que mata brilla así.

const shell = [
    '....|||||.....',
    '..||AAAAA||...',
    '.|AAA8888AA|..',
    '.|A88%%%%8A8|.',
    '|AA8%AAA8%8A|.',
    '|A8%AA%%A%8A8|',
    '|A8%A%A%A%8A8|',
    '|A8%A8%%A%8A8|',
    '|AA8%8AA%88A8|',
    '.|A88%%%88A88|',
    '.|8AA8888AA8%|',
    '..||8AAAA88%%|',
    '....||||||||||',
];

const footprint = [
    '...||||||||...',
    '.||AAAAAAAA||.',
    '|AA8AA%%AA8AA|',
    '|A%%8A%%A8%%A|',
    '|A%%%A%%A%%%8|',
    '|AA%%8%%8%%A8|',
    '|AAA%%%%%%AA8|',
    '|AAAA%%%%AAA8|',
    '|AAAA%%%%AAA8|',
    '|AAAA8%%8AA88|',
    '|8AAAA%%AAA8%|',
    '.||88888888||.',
    '...||||||||...',
];

const trilobite = [
    '....||||||....',
    '..||AAAAAA||..',
    '.|AAA8AA8AAA|.',
    '|AA%%8AA8%%AA|',
    '|A8%%8AA8%%8A|',
    '|A8888AA8888A|',
    '|%%%%%8A%%%%%|',
    '.|AAA8AA8AAA|.',
    '.|%%%%8A%%%%|.',
    '..|AA8AA8AA|..',
    '..|%%%8A%%%|..',
    '...|A8AA8A|...',
    '....|8888|....',
    '.....||||.....',
];

/** El hueco oscuro del muro en el que está metido uno: sin él, se confunde con la piedra. */
const niche = [
    '......||||||||......',
    '....||||||||||||....',
    '..||||||||||||||||..',
    '.||||||||||||||||||.',
    '.||||||||||||||||||.',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '||||||||||||||||||||',
    '.||||||||||||||||||.',
    '.||||||||||||||||||.',
    '..||||||||||||||||..',
    '....||||||||||||....',
    '......||||||||......',
];

const cellAt = (rows, x, y) => rows[y]?.[x] ?? '.';
const mapCells = (rows, fn) => rows.map((row, y) => [...row].map((c, x) => fn(c, x, y)).join(''));

/** El canto, de oro (más claro por donde le da la luz), y el contorno por fuera. */
function medal(rows) {
    const empty = '.'.repeat(rows[0].length + 2);
    const padded = [empty, ...rows.map((row) => `.${row}.`), empty];
    const middle = (empty.length + padded.length) / 2;
    const gilded = mapCells(padded, (c, x, y) => (c !== '|' ? c : x + y < middle ? 'l' : '$'));
    return mapCells(gilded, (c, x, y) => (c === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => cellAt(gilded, x + dx, y + dy) !== '.') ? '|' : c));
}

export const FOSSIL_SPRITES = Object.freeze({
    fossil0: medal(shell), fossil1: medal(footprint), fossil2: medal(trilobite), fossilNiche: niche,
});

/** Pasos del reflejo que lo cruza de esquina a esquina. */
export const GLINT_STEPS = 8;
/** Lado del dibujo de los rayos y de los halos, en celdas (impar: tiene centro). */
const SHINE_CELLS = 33;

/** El dibujo con el reflejo en el paso `step`: una banda clara y otra fina detrás. */
function glinted(rows, step) {
    // De donde empieza el dibujo a donde acaba: las esquinas están vacías.
    const from = 4 + Math.round(((rows.length + rows[0].length - 11) * step) / (GLINT_STEPS - 1));
    return mapCells(rows, (c, x, y) => {
        const d = x + y - from;
        return c !== '.' && c !== '|' && ((d >= 0 && d < 3) || d === 4) ? 'S' : c;
    });
}

/** Ocho rayos sueltos alrededor: los rectos y los oblicuos, cada pareja con su largo. */
function rays([r0, r1], [d0, d1]) {
    const m = (SHINE_CELLS - 1) / 2;
    return mapCells(Array(SHINE_CELLS).fill('.'.repeat(SHINE_CELLS)), (c, x, y) => {
        const [dx, dy] = [Math.abs(x - m), Math.abs(y - m)];
        const far = Math.max(dx, dy);
        const straight = Math.min(dx, dy) === 0 && far >= r0 && far <= r1;
        const oblique = dx === dy && far >= d0 && far <= d1;
        if (!straight && !oblique) return c;
        return far === (straight ? r1 : d1) ? '$' : 'S';
    });
}

function disc(radius) {
    const m = (SHINE_CELLS - 1) / 2;
    return mapCells(Array(SHINE_CELLS).fill('.'.repeat(SHINE_CELLS)), (c, x, y) => ((x - m) ** 2 + (y - m) ** 2 <= radius * (radius + 0.6) ? '$' : c));
}

/**
 * Todo lo que brilla, para UNA hoja (pixelart.js `artSheet`): los tres con su reflejo paso a
 * paso (`fossil0:3`), los rayos en sus dos posturas y los dos halos.
 * @returns {Record<string, string[]>}
 */
export function shineDrawings() {
    const out = { rays0: rays([12, 15], [9, 9]), rays1: rays([12, 13], [9, 11]), halo0: disc(10), halo1: disc(13) };
    for (const name of ['fossil0', 'fossil1', 'fossil2']) {
        out[name] = FOSSIL_SPRITES[name];
        for (let step = 0; step < GLINT_STEPS; step++) out[`${name}:${step}`] = glinted(FOSSIL_SPRITES[name], step);
    }
    return out;
}

/** Cómo se llama cada uno, por su número en el nivel. */
export const FOSSIL_NAMES = Object.freeze(['Concha', 'Huella', 'Trilobites']);
