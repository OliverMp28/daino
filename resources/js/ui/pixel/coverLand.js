// Un PAISAJE de época en la portada de un nivel (T12): lo común a todos.
//
// La portada no reduce el arte del juego (que solo se descarga al jugar allí): a este
// tamaño saldría una mancha. Es el mismo sitio, dibujado para verse pequeño, con los
// mismos colores de la hora y las alturas de su plano. Cada época dice qué deja a la
// vista cada plano (coverGlacier.js, coverValley.js…).

/**
 * @param {object} def
 * @param {number} def.period  Cada cuántas celdas se repite el paisaje (una tarjeta enseña unas 90).
 * @param {{ create: () => object, colors: (state: object, haze: number, out: object) => Record<string, number[]> }} def.light
 * @param {Record<string, string>} def.inks  carácter → material.
 * @param {Record<string, { haze: number, base: number, shift: number, paint: (dot: (x: number, up: number, ink: string) => void) => void }>} def.lanes
 *   `base`: filas de su línea de apoyo sobre el suelo; `shift`: cuánto se corre entre niveles;
 *   `paint`: lo dibuja llamando a `dot` (x dentro del periodo, filas sobre su línea, tinta).
 */
export function landCover({ period, light, inks, lanes }) {
    /**
     * @param {import('./cover.js').CoverCtx} ctx
     * @param {{ params: { lane: string } }} layer
     * @param {(ctx: object, x: number, y: number, rgb: ArrayLike<number>, a?: number) => void} put
     */
    return (ctx, layer, put) => {
        const lane = lanes[layer.params.lane];
        if (lane === undefined) return;
        const colors = light.colors(ctx.state, lane.haze, light.create());
        const base = ctx.groundRow - lane.base;
        const off = Math.round(ctx.pan * lane.shift) % period;
        for (let x = ctx.viewX - period - off; x < ctx.cols; x += period) {
            lane.paint((dx, up, ink) => put(ctx, x + dx, base - 1 - up, colors[inks[ink]]));
        }
    };
}

/** Pinta unas filas con su esquina de abajo a la izquierda en (x, up). */
export function stampOn(dot, rows, x, up) {
    rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') dot(x + i, up + rows.length - 1 - j, c); }));
}
