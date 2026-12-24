// Guardián de legibilidad del escenario (T01, doc 11 §2.3).
//
// El cielo cambia con la hora, pero lo que se juega no puede perderse delante
// de él. Para cada altura donde puede haber juego, compara el color de lo que
// está ahí (el Dino, cada obstáculo del registro, los portales) con lo que
// tiene detrás a esa altura: el cielo y, más abajo, las montañas.
//
// Umbrales (contraste WCAG de luminancia):
//   dino      4.5:1  el jugador se lee siempre sin esfuerzo;
//   cactus    3:1    WCAG 1.4.11 (gráficos que hay que percibir);
//   colored   2.5:1  rosa, violeta, naranja y los portales. Calibrado con una
//                    maqueta de tres cielos de día con los sprites reales: con 3:1
//                    el cielo de la franja jugable tendría que ser más oscuro que
//                    el azul puro (#0000ff tiene luminancia 0.072) y el día se lee
//                    como tarde avanzada; con 2.5:1 el ptero rosa sobre azul real
//                    se lee sin problema por la diferencia de tono.
// No se miden el disco y el halo del sol ni la luna: son locales y un obstáculo
// los cruza en décimas.
//
// CON VESTUARIO (T12, assets/look.js) lo que se juega va PERFILADO: un contorno casi
// negro de una celda. La silueta la da el contorno contra el dibujo (≥ 4.5:1 siempre, y
// eso se mide), así que el fondo puede ser claro: nieve, hielo, un día celeste. Lo que
// queda por vigilar es que detrás no haya una MANCHA del mismo color que lo que se juega
// (backdrops.js mide manchas de un cuarto del Dino, no detalles). Se mide en distancia de
// color (OKLab) y no en luminancia: un cristal violeta delante del hielo azul mide 1:1 y
// se ve a la primera. Calibrado con capturas de la Era glacial a todas las horas, con lo
// más parecido delante de lo más parecido: el Dino blanco sobre la nieve al sol queda a
// 0.105 y el bloque de hielo que cuelga, a 0.057; los dos se leen sin buscarlos.
//
// Las alturas y los colores salen del registro de obstáculos (config.js) y de la
// paleta del pixel art (assets/palette.js): un obstáculo nuevo entra solo en la
// prueba, y si su sprite no tiene color asignado aquí, la prueba lo dice.
//
// Lo que hay detrás lo declara cada tipo de capa (backdrops.js, T02.2): montañas,
// mar, islas, el faro… Y el cielo empieza en el horizonte de la escena
// (`horizonRise`), no siempre en el suelo.

import { OUTLINE_INK, PALETTE } from '../assets/palette.js';
import { CITY_WARDROBE } from '../assets/wardrobes/city.js';
import { ICE_WARDROBE } from '../assets/wardrobes/ice.js';
import { PIRATE_WARDROBE } from '../assets/wardrobes/pirate.js';
import { PREHISTORY_WARDROBE } from '../assets/wardrobes/prehistory.js';
import { CORRIDOR_HEIGHT_PX, GROUND_OFFSET_PX, MODE_COLORS, OBSTACLE_KIND, WORLD_VIEW } from '../config.js';
import { sceneBackdrops } from './backdrops.js';
import { contrastRatio, hexToRgb, rgbToOklab } from './color.js';
import { skyColorAt } from './skyModel.js';

export const READABILITY_RULES = Object.freeze({
    dino: 4.5,
    cactus: 3,
    colored: 2.5,
    /** Techo de la cabeza del Dino: doble salto medido ≤ 280 de pies + 84 de cuerpo. */
    dinoTopPx: 364,
    /** Cada cuántas unidades de altura se muestrea. */
    stepPx: 8,
});

/** Con el juego perfilado (escenas con vestuario). */
export const OUTLINED_RULES = Object.freeze({
    /** El dibujo contra su contorno: la silueta. */
    edge: 4.5,
    /** Distancia de color a la mancha de detrás: el jugador, y todo lo demás. */
    dinoGap: 0.1,
    gap: 0.05,
});

/** Los vestuarios que declaran las escenas (aquí se miden todos; el juego los carga aparte). */
export const WARDROBES = Object.freeze({ city: CITY_WARDROBE, ice: ICE_WARDROBE, pirate: PIRATE_WARDROBE, prehistory: PREHISTORY_WARDROBE });

/** Carácter de la paleta que domina cada sprite de obstáculo (su cuerpo). */
export const SPRITE_BODY = Object.freeze({
    cactusSmall: 'G',
    cactusWide: 'G',
    pteroA: 'P',
    crystal: 'V',
    crystalSharp: 'P',
    orbA: 'r',
    // Los muros de la embestida (T13); los duros, por el rosa de su cara.
    wall: '6',
    wallLow: '6',
    wallTall: '6',
    wallHard: 'P',
});

/**
 * Carácter del cuerpo de un sprite (las hileras de cactus son cactus), con el dibujo
 * de un vestuario si lo cambia (`bodies`: por el nombre o por la familia, sin su número).
 */
export function spriteBody(sprite, wardrobe = null) {
    const own = wardrobe?.bodies[sprite] ?? wardrobe?.bodies[sprite.replace(/\d+[AB]?$/, '')];
    if (own !== undefined) return own;
    if (sprite.startsWith('cactusRow')) return 'G';
    // El paso de medusa: su cactus ya lo mide el saguaro; aquí cuenta la medusa.
    if (sprite.startsWith('gate')) return 'Z';
    if (sprite.startsWith('pinch')) return 'P';
    return SPRITE_BODY[sprite] ?? null;
}

/**
 * Lo que se juega: color, umbral y franja de alturas sobre el suelo (unidades
 * de mundo). Sale del registro de obstáculos.
 *
 * @param {object | null} [wardrobe]  El vestuario de la escena, si lo tiene.
 * @returns {Array<{ id: string, color: number[], min: number, from: number, to: number }>}
 */
export function playSubjects(wardrobe = null) {
    const R = READABILITY_RULES;
    const out = [{ id: 'Dino', color: hexToRgb(PALETTE.W), min: R.dino, from: 0, to: R.dinoTopPx }];
    const seen = new Set();
    for (const [kind, def] of Object.entries(OBSTACLE_KIND)) {
        // Lo que pinta otro (las astillas de un duelo) dice su color en el registro (`body`).
        const sprite = def.sprites[0];
        const ch = def.body ?? spriteBody(sprite, wardrobe);
        if (ch === null) throw new Error(`readability: el sprite "${sprite}" (${kind}) no tiene color en SPRITE_BODY`);
        // Un kind que no llena su caja dice a qué alturas dibuja ese color (`drawn`).
        for (const [low, high] of def.drawn ?? [[def.altitude, def.altitude + def.h]]) {
            const from = def.surface === 'ceiling' ? CORRIDOR_HEIGHT_PX - high : low;
            const to = def.surface === 'ceiling' ? CORRIDOR_HEIGHT_PX - low : high;
            const key = `${ch}:${from}:${to}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ id: kind, color: hexToRgb(PALETTE[ch]), min: ch === 'G' ? R.cactus : R.colored, from, to });
        }
    }
    // Los portales de modo, del suelo a lo alto del pasillo.
    for (const [mode, color] of Object.entries(MODE_COLORS)) {
        const hex = `#${color.toString(16).padStart(6, '0')}`;
        out.push({ id: `portal:${mode}`, color: hexToRgb(hex), min: R.colored, from: 0, to: CORRIDOR_HEIGHT_PX });
    }
    return out;
}

/**
 * Fracción del cielo (0 arriba, 1 el horizonte) de una altura sobre el suelo.
 * `horizonRise`: el horizonte de la escena sobre el suelo (0 en la Cordillera).
 */
export function heightToSkyFrac(heightPx, viewHeight = WORLD_VIEW.targetHeight, horizonRise = 0) {
    return 1 - (heightPx - horizonRise) / (viewHeight - GROUND_OFFSET_PX - horizonRise);
}

/**
 * Fallos de legibilidad de un estado del cielo. Vacío = todo se lee. `ratio` es el
 * contraste o, con el juego perfilado, la distancia de color.
 *
 * `opts.sky` (T03.1): el cielo CON efectos. Recibe el color del cielo a una altura
 * y devuelve el que queda con ellos; el guardián mide ese (tests/js/fx-guard.test.mjs
 * lo usa con el limitador de la franja jugable y con la calma del break). Las
 * capas del escenario van delante del shader: los efectos del cielo no las tocan.
 *
 * @param {ReturnType<import('./skyModel.js').createSkyState>} state
 * @param {import('./registry.js').SceneDef} scene
 * @param {{ sky?: (rgb: number[], heightPx: number) => number[] }} [opts]
 * @returns {Array<{ subject: string, heightPx: number, backdrop: string, ratio: number, min: number }>}
 */
export function checkReadability(state, scene, opts = {}) {
    const R = READABILITY_RULES;
    const rise = scene.horizonRise ?? 0;
    const { spans, subjects, outlined } = sceneCheck(scene);
    // Por debajo del horizonte, o de lo que alguna capa tapa siempre, no asoma el cielo.
    const skyFrom = Math.max(rise, ...spans.map((b) => b.solid));
    const failures = [];
    const tmp = [0, 0, 0];
    // Lo que hay detrás a cada altura se calcula una vez, no una por obstáculo.
    const behind = new Map();
    const backdropsAt = (h) => {
        let list = behind.get(h);
        if (list !== undefined) return list;
        list = [];
        if (h >= skyFrom) {
            const sky = skyColorAt(state, heightToSkyFrac(h, undefined, rise), tmp).slice();
            list.push(['cielo', opts.sky ? opts.sky(sky, h) : sky]);
        }
        for (const b of spans) {
            if (h >= b.from && h <= b.to) list.push([b.id, Array.from(b.colorAt(state, h, tmp))]);
        }
        behind.set(h, list);
        return list;
    };
    for (const s of subjects) {
        for (let h = s.from; h <= s.to; h += R.stepPx) {
            for (const [name, color] of backdropsAt(h)) {
                const ratio = outlined ? colorGap(s.color, color) : contrastRatio(s.color, color);
                const min = !outlined ? s.min : s.id === 'Dino' ? OUTLINED_RULES.dinoGap : OUTLINED_RULES.gap;
                if (ratio < min) failures.push({ subject: s.id, heightPx: h, backdrop: name, ratio, min });
            }
        }
    }
    return failures;
}

const checks = new WeakMap();

/** Lo que no cambia con la hora: los fondos de la escena y lo que se juega delante. */
function sceneCheck(scene) {
    let c = checks.get(scene);
    if (c !== undefined) return c;
    const wardrobe = scene.wardrobe === undefined ? null : WARDROBES[scene.wardrobe];
    if (wardrobe === undefined) throw new Error(`readability: el vestuario "${scene.wardrobe}" (escena "${scene.id}") no está en WARDROBES`);
    c = { spans: sceneBackdrops(scene), subjects: playSubjects(wardrobe), outlined: wardrobe !== null };
    checks.set(scene, c);
    return c;
}

const labA = [0, 0, 0];
const labB = [0, 0, 0];

/** Distancia de color (OKLab; 0.02 ya se nota). */
function colorGap(a, b) {
    const x = rgbToOklab(a, labA);
    const y = rgbToOklab(b, labB);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** La silueta de lo que se juega con un vestuario: cada dibujo contra su contorno. */
export function outlineContrasts(wardrobe) {
    const ink = hexToRgb(OUTLINE_INK);
    return playSubjects(wardrobe).map((s) => ({ subject: s.id, ratio: contrastRatio(s.color, ink) }));
}
