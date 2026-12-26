// El ASPECTO de lo que se juega en una escena (T12, doc 13): con qué dibujo y con qué
// contorno salen el Dino y los obstáculos.
//
// Una escena puede declarar un `wardrobe` (scenes/registry.js): los obstáculos de
// siempre hechos de lo que hay en esa época. Es SOLO DIBUJO: el kind, la rejilla y la
// caja de colisión son los mismos, y los niveles no se enteran.
//
// Con vestuario, todo lo que se juega va PERFILADO (un contorno oscuro de una celda).
// Sin él, el fondo de la franja jugable tiene que ser oscuro para que el Dino blanco y
// el ptero rosa se lean, y no caben ni nieve ni un día claro; con él, la silueta la
// pone el contorno (scenes/readability.js mide las dos cosas). El contorno se pinta por
// fuera del dibujo: no mueve nada de sitio ni entra en ninguna caja.
//
// Los vestuarios se cargan bajo demanda, con su escena (engine.loadScene). Uno nuevo es
// un módulo en wardrobes/ y una entrada en `WARDROBES`.

import { OBSTACLE_KIND } from '../config.js';
import { dressedRows } from './outfits.js';
import { OUTLINE_INK } from './palette.js';
import { getTexture, outlinedTexture } from './pixelart.js';
import { SPRITES } from './sprites.js';

const WARDROBES = Object.freeze({
    city: () => import('./wardrobes/city.js').then((m) => m.CITY_WARDROBE),
    ice: () => import('./wardrobes/ice.js').then((m) => m.ICE_WARDROBE),
    pirate: () => import('./wardrobes/pirate.js').then((m) => m.PIRATE_WARDROBE),
    prehistory: () => import('./wardrobes/prehistory.js').then((m) => m.PREHISTORY_WARDROBE),
});

/** Lo que es luz no lleva contorno: llamas, chispas y portales. */
const UNLINED = /^(jetFlame|dot$|portal|chevron|ceiling)/;

/**
 * @typedef {object} Look
 * @property {(name: string, skinId?: string, outfitId?: string | null) => import('pixi.js').Texture} texture
 * @property {() => import('pixi.js').Texture | null} hanger   De qué cuelga lo que flota en los pasos.
 * @property {(kind: string) => object | undefined} hint       Cómo se explica ese obstáculo aquí.
 */

/** @type {Look} El de siempre: los dibujos del juego, sin contorno. */
export const BASE_LOOK = Object.freeze({
    texture: getTexture,
    hanger: () => null,
    hint: (kind) => OBSTACLE_KIND[kind].hint,
});

/** @returns {Look} */
function dress(wardrobe) {
    return Object.freeze({
        texture(name, skinId, outfitId = null) {
            if (UNLINED.test(name)) return getTexture(name, skinId);
            const own = wardrobe.sprites[name];
            // La ropa del Dino, dentro de su mismo contorno.
            if (outfitId) return outlinedTexture(`${name}/${outfitId}`, dressedRows(name, SPRITES[name], outfitId), OUTLINE_INK, skinId);
            return outlinedTexture(own ? `${wardrobe.id}:${name}` : name, own ?? SPRITES[name], OUTLINE_INK, skinId);
        },
        hanger: () => (wardrobe.hanger ? outlinedTexture(`${wardrobe.id}:hanger`, wardrobe.hanger, OUTLINE_INK) : null),
        hint(kind) {
            const base = OBSTACLE_KIND[kind].hint;
            const own = base && wardrobe.hints?.[base.id ?? kind];
            return own ? { ...base, ...own } : base;
        },
    });
}

/** Aspectos ya cargados, por el id de su vestuario. */
const ready = new Map();

/** ¿Está listo el vestuario de esta escena? (Sin vestuario, siempre.) */
export function lookReady(scene) {
    return scene.wardrobe === undefined || ready.has(scene.wardrobe);
}

/** Descarga el vestuario de una escena. Rechaza si no existe o no llega. */
export async function loadLook(scene) {
    const id = scene.wardrobe;
    if (id === undefined || ready.has(id)) return;
    const load = WARDROBES[id];
    if (load === undefined) throw new Error(`aspecto: vestuario desconocido "${id}" (escena "${scene.id}")`);
    const art = await load();
    // Se puede haber pedido dos veces a la vez: vale el primero.
    if (!ready.has(id)) ready.set(id, dress(art));
}

/** El aspecto de una escena (el de siempre si no tiene vestuario o no se ha cargado). */
export function lookOf(scene) {
    return ready.get(scene.wardrobe) ?? BASE_LOOK;
}
