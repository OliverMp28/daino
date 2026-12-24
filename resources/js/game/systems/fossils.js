// Los fósiles de un nivel (T14.1): tres, y dónde está cada uno.
//
// Salen del chart, como los puntos de control: ningún nivel los lleva escritos, así que
// los tienen también los que publicaron los jugadores, y ni el charter ni el servidor
// saben colocarlos. El mismo chart da siempre los mismos sitios.
//
// Coger uno pide jugar MEJOR algo que ya se hace, nunca otra cosa ni otro botón:
//   - 'high'  Encima de un obstáculo que se salta, donde un toque no llega y el salto
//             MANTENIDO sí (JUMP_HOLD). El salto largo ya es justo en todo nivel ("una
//             pulsación, un gesto"): lo que se arriesga es llegar más tarde a lo siguiente.
//   - 'wall'  Dentro de un muro de los que rompe el mamut: sale entero si se rompe en el
//             golpe (ON_BEAT) y se hace trizas si no.
// Dejarlo pasar no cuesta nada: no son puntos ni marca.
//
// Uno por tercio del nivel: el primero se ve pronto, y el último hay que llegar a él. Uno
// cogido es de quien lo cogió aunque choque después, y cuenta una sola vez: el nivel lo
// sigue enseñando, apagado. En práctica no hay.
//
// Puro: sin Pixi ni audio. Lo que se ve, en entities/Fossils.js.

import { DINO_HITBOX_PADDING, DINO_SIZE, GRAVITY, JUMP_HOLD, JUMP_VELOCITY, OBSTACLE_KIND, PIXEL_SCALE } from '../config.js';
import { FOSSIL_SPRITES } from '../assets/fossilArt.js';
import { createModeTimeline } from './modeTimeline.js';
import { actionLeadS, aabbHit } from './physics.js';

export const FOSSILS_PER_LEVEL = 3;
/** Los tres, como máscara de bits (así se guardan, y así los guarda el servidor). */
export const ALL_FOSSILS = (1 << FOSSILS_PER_LEVEL) - 1;

export const FOSSIL_RULES = Object.freeze({
    /** Dónde se busca sitio para cada uno, en fracción de lo que dura el nivel. */
    at: Object.freeze([0.2, 0.52, 0.84]),
    /** Antes de esto se está aprendiendo a jugar. */
    firstS: 6,
    /** Separación entre dos, si hay de dónde elegir. */
    minGapS: 6,
    /** Aire entre lo más alto de un salto de un toque y el fósil. */
    clearPx: 8,
    /** Un salto largo no se pide con un orbe o un portal encima: en este tiempo. */
    quietS: 1,
    /** Los primeros muros de un tramo son para aprender a romperlos. */
    plainWalls: 2,
});

/** El salto mantenido hasta arriba: cuándo llega y cuánto sube (modes/run.js). */
const HOLD_APEX = (() => {
    const v = JUMP_VELOCITY - GRAVITY * JUMP_HOLD.afterS;
    const g = GRAVITY * JUMP_HOLD.liftGravity;
    return Object.freeze({ s: JUMP_HOLD.afterS + v / g, px: (JUMP_VELOCITY + v) / 2 * JUMP_HOLD.afterS + v ** 2 / (2 * g) });
})();
const TAP_APEX_PX = JUMP_VELOCITY ** 2 / (2 * GRAVITY);

/** Su tamaño, en unidades de mundo (el del dibujo: lo que se toca es lo que se ve). */
const SIZE = Object.freeze({
    w: FOSSIL_SPRITES.fossil0[0].length * PIXEL_SCALE,
    h: FOSSIL_SPRITES.fossil0.length * PIXEL_SCALE,
});

/** Altura del centro de uno alto: su borde de abajo, justo donde un toque ya no llega. */
const HIGH_PX = TAP_APEX_PX + DINO_SIZE.h - DINO_HITBOX_PADDING.top + FOSSIL_RULES.clearPx + SIZE.h / 2;

/**
 * @typedef {Object} Fossil
 * @property {number} id       0, 1 o 2: su bit en la máscara, y su dibujo.
 * @property {'high' | 'wall'} how
 * @property {number} t        Instante de la acción con la que se coge.
 * @property {number} cross    Instante en que su sitio cruza al Dino.
 * @property {number} dx       Lo que su centro va por delante de ese sitio.
 * @property {number} up       Altura de su centro sobre el suelo.
 */

/**
 * @param {{ events: Array<{ t: number, type: string, kind?: string, mode?: string }> }} chart
 * @param {number} lengthS  Lo que dura el nivel (systems/runEnd.js).
 * @returns {Fossil[]}  En orden. Menos de tres solo si no hay tres sitios.
 */
export function fossilsOf(chart, lengthS) {
    const R = FOSSIL_RULES;
    const spots = spotsOf(chart);
    if (spots.length === 0) return [];
    const targets = R.at.map((k) => k * lengthS);

    // Si hay mamut, uno va en un muro: el que busca sitio más cerca de donde se monta.
    const walls = spots.filter((s) => s.how === 'wall');
    const away = (t) => Math.min(...walls.map((w) => Math.abs(w.t - t)));
    const inWall = walls.length === 0 ? -1 : targets.reduce((best, t, i) => (away(t) < away(targets[best]) ? i : best), 0);

    /** @type {Array<Fossil>} */
    const out = [];
    // El del muro elige primero: tiene menos sitios.
    const order = [0, 1, 2].sort((a, b) => Number(b === inWall) - Number(a === inWall) || a - b);
    for (const id of order) {
        const free = spots.filter((s) => (s.how === 'wall') === (id === inWall) && out.every((f) => (f.id < id ? f.t < s.t : f.t > s.t)));
        const roomy = free.filter((s) => out.every((f) => Math.abs(f.t - s.t) >= R.minGapS));
        const from = roomy.length > 0 ? roomy : free;
        if (from.length === 0) continue;
        const spot = from.reduce((a, b) => (Math.abs(b.t - targets[id]) < Math.abs(a.t - targets[id]) ? b : a));
        out.push({ id, ...spot });
    }
    return out.sort((a, b) => a.id - b.id);
}

/** Los sitios del nivel donde cabe uno. */
function spotsOf(chart) {
    const R = FOSSIL_RULES;
    const timeline = createModeTimeline(chart.events);
    const busy = [
        ...timeline.changes.map((c) => c.t),
        ...chart.events.filter((e) => e.type === 'obstacle' && OBSTACLE_KIND[e.kind]?.trigger !== undefined).map((e) => e.t),
    ];
    const ridden = new Map();
    const out = [];
    for (const e of chart.events) {
        const def = e.type === 'obstacle' ? OBSTACLE_KIND[e.kind] : undefined;
        // (Lo de un duelo vuela: ahí no se esconde nada.)
        if (def === undefined || def.timed === true || e.t < R.firstS) continue;
        if (def.smash !== undefined) {
            const ride = timeline.segments.findIndex((s) => e.t >= s.t0 && e.t < s.t1);
            const nth = (ridden.get(ride) ?? 0) + 1;
            ridden.set(ride, nth);
            // En los duros no: ya piden bastante.
            if (def.precision === true || nth <= R.plainWalls) continue;
            const [x, , w] = def.hitParts[0];
            out.push({ how: 'wall', t: e.t, cross: e.t + actionLeadS(def), dx: x + w / 2 - def.w / 2, up: def.h * 0.52 });
            continue;
        }
        if (def.action !== 'jump' || def.mode !== 'run' || def.altitude !== 0 || def.gate === true || def.trigger !== undefined) continue;
        if (busy.some((t) => t > e.t - 1e-6 && t < e.t + R.quietS)) continue;
        out.push({ how: 'high', t: e.t, cross: e.t + HOLD_APEX.s, dx: 0, up: HIGH_PX });
    }
    return out;
}

/**
 * ¿Toca la caja del Dino un fósil alto cuyo centro está en `x`?
 *
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {Fossil} fossil
 * @param {number} x
 * @param {number} groundY
 */
export function touchesFossil(box, fossil, x, groundY) {
    scratch.x = x - SIZE.w / 2;
    scratch.y = groundY - fossil.up - SIZE.h / 2;
    scratch.w = SIZE.w;
    scratch.h = SIZE.h;
    return aabbHit(box, scratch);
}
const scratch = { x: 0, y: 0, w: 0, h: 0 };

/** Cuántos hay en una máscara. */
export function fossilCount(mask) {
    let n = 0;
    for (let m = mask & ALL_FOSSILS; m !== 0; m &= m - 1) n++;
    return n;
}
