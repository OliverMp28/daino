// La ropa del Dino (T14.2): prendas que se dibujan ENCIMA de sus posturas.
//
// Una prenda es una entrada de `OUTFITS` y nada más: su dibujo de pie y agachado, dónde
// va (en celdas de la rejilla de esa postura) y cómo se consigue. Se lleva una cada vez.
// Solo es dibujo: ni la caja de colisión, ni los puntos, ni el nivel se enteran.
//
// Se consiguen encontrando fósiles (`needs`, systems/fossils.js). Las de temporada
// (`season`) son de todos: en sus fechas el Dino se la pone solo, y quien no la quiera
// se la quita. Nada se paga y nada da ventaja.
//
// El dibujo vestido sale de sumar los dos (`dressedRows`): una sola imagen, con el mismo
// ancla (los pies, en el centro), así que quien la pinta no tiene que saber nada.
//
// Agachado se pasa por debajo de un ptero con dos celdas y media de aire: ninguna prenda
// sube más de dos por encima de la cabeza en esa postura (tests/js/outfits.test.mjs).
//
// Puro y sin Pixi: lo usan la partida (pixelart.js) y la interfaz (ui/pixel/sprite.js).

/**
 * @typedef {Object} Garment
 * @property {number} x  Celda de su esquina izquierda en la rejilla de la postura.
 * @property {number} y  Celda de arriba (negativa: por encima del dibujo).
 * @property {ReadonlyArray<string>} a
 * @property {ReadonlyArray<string>} [b]  En la otra zancada (lo que cuelga se mueve).
 *
 * @typedef {Object} Outfit
 * @property {string} label
 * @property {number} [needs]   Fósiles que hay que haber encontrado.
 * @property {{ from: [number, number], to: [number, number] }} [season]  [mes, día], los dos incluidos.
 * @property {Garment} stand
 * @property {Garment} duck
 */

/** @type {Readonly<Record<string, Readonly<Outfit>>>} */
export const OUTFITS = Object.freeze({
    santa: {
        label: 'Gorro de Navidad',
        season: { from: [12, 1], to: [1, 4] },
        stand: {
            x: 6, y: -6,
            a: [
                '......xxxx.....',
                '....xxxxxxx....',
                '..;xxxxxxxxx...',
                '.;;.;xxxxxxxx..',
                'SS..;xxxxxxxx..',
                'SN..SSSSSSSSSS.',
                '....SNSNSNSNSN.',
            ],
            b: [
                '......xxxx.....',
                '.SS;xxxxxxx....',
                '.SN;;xxxxxxx...',
                '....;xxxxxxxx..',
                '....;xxxxxxxx..',
                '....SSSSSSSSSS.',
                '....SNSNSNSNSN.',
            ],
        },
        duck: {
            x: 13, y: -2,
            a: [
                '....;xxxxxx..',
                'SS;;xxxxxxxx.',
                'SN..SNSNSNSNS',
            ],
        },
    },
    kings: {
        label: 'Corona de Reyes',
        season: { from: [1, 5], to: [1, 6] },
        stand: {
            x: 11, y: -4,
            a: [
                '$...$...$',
                '$$.$$$.$$',
                '$$$$$$$$$',
                '$0$$*$$0$',
                '+++++++++',
            ],
        },
        duck: {
            x: 18, y: -2,
            a: [
                '$..$..$',
                '$$$$$$$',
                '+0+*+0+',
            ],
        },
    },
    scarf: {
        label: 'Bufanda',
        needs: 3,
        stand: {
            x: 3, y: 4,
            a: [
                '.............',
                '.......xxxxxx',
                '.xxxxxxxxxxx;',
                'xxx;;;xxxxxx;',
                'x;.....;;xx..',
                '........x;...',
            ],
            b: [
                'xx...........',
                'xxxx...xxxxxx',
                '.;;xxxxxxxxx;',
                '....;;xxxxxx;',
                '.......;;xx..',
                '........x;...',
            ],
        },
        duck: {
            x: 7, y: 0,
            a: [
                '.........xx',
                'xxx..xxxxxx',
                '.;xxxxxxxx;',
                '...;;..;xx;',
                '........;x.',
            ],
            b: [
                'xx.......xx',
                '.xxx.xxxxxx',
                '..;xxxxxxx;',
                '...;;..;xx;',
                '........;x.',
            ],
        },
    },
    cap: {
        label: 'Gorra',
        needs: 8,
        stand: {
            x: 10, y: -3,
            a: [
                '...*****.....',
                '..*******....',
                '.****S****...',
                '.@@@@@@@@@***',
            ],
        },
        duck: {
            x: 17, y: -2,
            a: [
                '..*****....',
                '.***S***...',
                '.@@@@@@@@**',
            ],
        },
    },
    explorer: {
        label: 'Sombrero de explorador',
        needs: 14,
        stand: {
            x: 8, y: -5,
            a: [
                '.....AAAAA.....',
                '....AAAAAAA....',
                '....A8AAA8A....',
                '....%%%%%%%....',
                '.AAAAAAAAAAAAA.',
                '888888888888888',
            ],
        },
        duck: {
            x: 15, y: -2,
            a: [
                '...AAAAAAA...',
                '...%%%%%%%...',
                '8AAAAAAAAAAA8',
            ],
        },
    },
    pirate: {
        label: 'Sombrero pirata',
        needs: 20,
        stand: {
            x: 8, y: -5,
            a: [
                '......xxx......',
                '....xxxxxxx....',
                '$.xxxxSSSxxxx.$',
                '$xxxxxS;Sxxxxx$',
                '$;xxxxxSxxxxx;$',
                '.$$$$$$$$$$$$$.',
            ],
        },
        duck: {
            x: 15, y: -2,
            a: [
                '$..xxSSSxx..$',
                '$xxxxS;Sxxxx$',
                '.$$$$$$$$$$$.',
            ],
        },
    },
});

/** Lo que se guarda cuando alguien elige ir sin nada (no elegir es otra cosa: la temporada). */
export const NO_OUTFIT = 'none';

/**
 * La prenda que toca por la fecha, o null. Una temporada puede cruzar el fin de año.
 * @param {Date} date
 */
export function seasonalOutfit(date) {
    const today = (date.getMonth() + 1) * 100 + date.getDate();
    for (const [id, { season }] of Object.entries(OUTFITS)) {
        if (season === undefined) continue;
        const [from, to] = [season.from, season.to].map(([m, d]) => m * 100 + d);
        if (from <= to ? today >= from && today <= to : today >= from || today <= to) return id;
    }
    return null;
}

/** ¿Se puede poner con `fossils` encontrados? */
export function outfitUnlocked(id, fossils) {
    return Object.hasOwn(OUTFITS, id) && (OUTFITS[id].needs ?? 0) <= fossils;
}

/**
 * Lo que lleva puesto: lo elegido, si es suyo; sin elegir nada, lo de la temporada.
 *
 * @param {string | null} choice  Lo guardado: un id, `NO_OUTFIT` o null (nunca ha elegido).
 * @param {{ date: Date, fossils: number }} now
 * @returns {string | null}
 */
export function resolveOutfit(choice, { date, fossils }) {
    if (choice === null) return seasonalOutfit(date);
    return outfitUnlocked(choice, fossils) ? choice : null;
}

/** Las prendas que se ganan al pasar de `before` a `after` fósiles. */
export function outfitsWon(before, after) {
    return Object.keys(OUTFITS).filter((id) => !outfitUnlocked(id, before) && outfitUnlocked(id, after));
}

/**
 * Lo que lleva más cerca de la siguiente prenda, o null si ya las tiene todas.
 * @returns {{ id: string, missing: number } | null}
 */
export function nextOutfit(fossils) {
    const left = Object.entries(OUTFITS).filter(([id]) => !outfitUnlocked(id, fossils)).sort((a, b) => a[1].needs - b[1].needs);
    return left.length === 0 ? null : { id: left[0][0], missing: left[0][1].needs - fossils };
}

/**
 * Una postura del Dino con la prenda puesta: el mismo dibujo, con las filas y las
 * columnas que hagan falta de más. Crece lo mismo por los dos lados y solo hacia
 * arriba: los pies siguen en el centro de la última fila, que es donde se ancla.
 *
 * @param {string} name                    Nombre del sprite (assets/sprites.js).
 * @param {ReadonlyArray<string>} rows
 * @param {string | null | undefined} id   La prenda.
 * @returns {ReadonlyArray<string>}  Las mismas filas si no hay nada que ponerle.
 */
export function dressedRows(name, rows, id) {
    if (!id || !Object.hasOwn(OUTFITS, id) || !name.startsWith('dino')) return rows;
    const g = OUTFITS[id][name.startsWith('dinoDuck') ? 'duck' : 'stand'];
    const art = (name.endsWith('B') && g.b) || g.a;
    const cols = rows[0].length;
    const side = Math.max(0, -g.x, g.x + art[0].length - cols);
    const top = Math.max(0, -g.y);
    const out = [
        ...Array.from({ length: top }, () => new Array(cols + 2 * side).fill('.')),
        ...rows.map((r) => [...'.'.repeat(side), ...r.padEnd(cols, '.'), ...'.'.repeat(side)]),
    ];
    art.forEach((row, j) => [...row].forEach((c, i) => {
        if (c !== '.') out[top + g.y + j][side + g.x + i] = c;
    }));
    return out.map((r) => r.join(''));
}
