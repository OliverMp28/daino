// De qué color son las barras del espectro en una escena de época (T12.7).
//
// Donde nadie lo dice, las barras llevan los colores de los efectos de la canción, del
// añil al magenta (fx/tones.js). En la ciudad ese neón es suyo; detrás del hielo o de la
// selva era una mancha morada que no venía a cuento. En una época la escena manda: las
// barras son la LUZ DE ESE SITIO, y cambian con la hora como todo lo demás:
//
//   ice      de día, columnas de escarcha, algo más claras que el cielo; al atardecer, la
//            nieve que arde; de noche, una aurora: verde, cian y violeta;
//   valley   de día, el aire claro sobre los montes; al atardecer, los últimos rayos, del melocotón
//            de los graves al violeta de los agudos; de noche, brasas.
//
// Cabe porque en estas escenas lo que se juega va perfilado (assets/look.js). El guardián
// mide estos mismos colores (scenes/backdrops.js). `low`, los graves; `high`, los agudos.
// Puro y sin Pixi.

import { createLandLight } from './landLight.js';

const materials = Object.freeze(['low', 'mid', 'high']);
const keys = (rows) => rows.map(([elev, low, mid, high]) => ({ elev, low, mid, high }));

export const BAR_TONES = Object.freeze({
    ice: createLandLight({
        materials,
        evening: keys([
            [-18, '#2fae8e', '#3a9ccc', '#6a6ed8'], [-4, '#3a86a8', '#5a78bc', '#7a64b8'], [3.5, '#dc7a8e', '#b46ca6', '#8864b4'],
            [9, '#eea490', '#c08cb2', '#8c8aca'], [16, '#84a6e2', '#82b2ec', '#98c4f2'], [30, '#5a9ee6', '#70b2ee', '#8ecaf5'],
        ]),
        dawn: keys([
            [-18, '#2fae8e', '#3a9ccc', '#6a6ed8'], [-10, '#3aa79c', '#4a94cc', '#7078d0'], [-1.5, '#dc8ca6', '#a684c0', '#7a86cc'],
            [4, '#ecaea6', '#b0a0ce', '#88aade'], [14, '#7aa6e4', '#7eb4ee', '#94c8f4'], [30, '#5a9ee6', '#70b2ee', '#8ecaf5'],
        ]),
    }),
    valley: createLandLight({
        materials,
        evening: keys([
            [-18, '#a8482e', '#8a3450', '#543684'], [-4, '#cc6a38', '#a84458', '#683c84'], [3.5, '#e8936a', '#cc7078', '#9c5890'],
            [9, '#eda37c', '#d08688', '#a270a2'], [16, '#d4ac90', '#b6a0b0', '#8a9ed2'], [30, '#5c9ae0', '#6cb0e4', '#88c6e8'],
        ]),
        dawn: keys([
            [-18, '#a8482e', '#8a3450', '#543684'], [-10, '#b25c40', '#8c4866', '#564a94'], [-1.5, '#eca874', '#cc8488', '#8674b0'],
            [4, '#ecb88c', '#ca9ea4', '#8c9ccc'], [14, '#80a8de', '#7eb4e6', '#94c8ea'], [30, '#5c9ae0', '#6cb0e4', '#88c6e8'],
        ]),
    }),
});
