// pixelart.js — arte del juego como código. Cada sprite es una rejilla de
// strings donde cada carácter mapea a un color de PALETTE ('.' = transparente);
// los dibujos viven en sprites.js (datos puros) y aquí se rasterizan.
// Un rasterizador los convierte en canvas 1px-por-celda y de ahí a Texture de
// Pixi con scaleMode 'nearest' — el escalado x4 lo hace la GPU y queda crujiente.
//
// Por qué así y no PNGs:
//   - Cero assets binarios en el repo; los sprites se revisan en diff como texto.
//   - Iterables con HMR: tocas una fila, guardas, y el sprite cambia en caliente.
//   - La paleta vive en UN sitio y está sincronizada con los tokens de main.css
//     y las constantes del shader (COLOR_BEAT/COLOR_HIGH).
//
// El ADN visual viene del legacy (../daino-legacy/img/): dino corredor con
// ciclo de 2 poses, cactus saguaro, suelo-tira con motas, nubes. Redibujado
// aquí en paleta "retro-pixel neón" para brillar sobre el shader oscuro
// (decisión del rediseño visual, Jul 2026). NO se copian los PNGs del legacy.

import { Rectangle, Texture } from 'pixi.js';
import { PIXEL_SCALE } from '../config.js';
import { dressedRows } from './outfits.js';
import { PALETTE } from './palette.js';
import { SPRITES } from './sprites.js';

/**
 * Factor de escala de celda → unidades de mundo. 4 ⇒ un dino de 21 celdas = 84.
 * Vive en config.js (lo necesita la vista del mundo, que se prueba sin Pixi);
 * se reexporta aquí para los consumidores de siempre.
 */
export { PIXEL_SCALE };

// --------------------------- Paleta global ---------------------------
// Vive en assets/palette.js (sin Pixi): la usan también las pruebas de
// legibilidad del escenario (scenes/readability.js).

// --------------------------- Skins (palette-swap) ---------------------------
// Un skin NO cambia la silueta: solo remapea caracteres de la paleta al
// rasterizar. Añadir un skin nuevo = una entrada aquí. El selector del modal
// «Tu Dino» los lista automáticamente; `daino:skin` en localStorage persiste
// la elección (ui/settings.js). La ropa va aparte (assets/outfits.js): sus colores no
// son de los que remapea un skin.
export const DINO_SKINS = Object.freeze({
    classic: { label: 'Clásico', overrides: null },
    beat: { label: 'Rosa Beat', overrides: { W: '#ffc9d6', w: '#e8879f', C: '#ffe08a' } },
    gold: { label: 'Dorado', overrides: { W: '#ffe2a8', w: '#d9a75f', C: '#7fe6ff' } },
});

/** Skin id saneado: cualquier valor desconocido cae a 'classic'. */
export function normalizeSkinId(id) {
    return Object.prototype.hasOwnProperty.call(DINO_SKINS, id) ? id : 'classic';
}

// --------------------------- Rasterizador ---------------------------

/** @type {Map<string, Texture>} Cache por `${sprite}@${variante}`. */
const cache = new Map();

/**
 * Rasteriza una def de sprite a canvas 1px-por-celda. Las filas se normalizan
 * al ancho máximo (pad con transparente) — así un pixel de más o de menos al
 * editar el arte a mano no rompe el render, solo se nota y se corrige.
 *
 * @param {string[]} rows
 * @param {Record<string,string> | null} overrides  Remapeo char→color del skin.
 */
function rasterize(rows, overrides) {
    const h = rows.length;
    const w = Math.max(...rows.map((r) => r.length));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(w, h);
    writeRows(image, rows, 0, 0, 0, 0, w, h, overrides);
    ctx.putImageData(image, 0, 0);
    return canvas;
}

/** '#rrggbb' → [r, g, b], una vez por color. */
const RGB = new Map();
function rgbOf(hex) {
    let c = RGB.get(hex);
    if (c === undefined) {
        c = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
        RGB.set(hex, c);
    }
    return c;
}

/**
 * Escribe un trozo (sx, sy, w, h) de un dibujo en (dx, dy) de una imagen. Píxel a píxel:
 * con `fillRect` por celda, un animal grande con todas sus posturas tardaba segundos.
 */
function writeRows(image, rows, sx, sy, dx, dy, w, h, overrides) {
    const { data, width } = image;
    for (let y = 0; y < h; y++) {
        const row = rows[sy + y];
        let i = ((dy + y) * width + dx) * 4;
        for (let x = 0; x < w; x++, i += 4) {
            const ch = row[sx + x];
            if (ch === undefined || ch === '.' || ch === ' ') continue;
            const color = (overrides && overrides[ch]) || PALETTE[ch];
            if (!color) continue; // carácter desconocido = transparente
            const c = rgbOf(color);
            data[i] = c[0];
            data[i + 1] = c[1];
            data[i + 2] = c[2];
            data[i + 3] = 255;
        }
    }
}

/**
 * Devuelve la Texture de un sprite por nombre, rasterizando y cacheando la
 * primera vez. scaleMode 'nearest' — el x4 en pantalla lo hace el sprite via
 * scale, y la GPU no interpola (pixel art crujiente).
 *
 * @param {keyof typeof SPRITES} name
 * @param {string} [skinId]  Variante de paleta (solo aplica a sprites del dino;
 *                           en el resto es inocuo porque no usan chars W/w/C
 *                           con overrides). Default 'classic' = paleta base.
 * @param {string | null} [outfitId]  La prenda que lleva puesta el Dino (assets/outfits.js).
 * @returns {Texture}
 */
export function getTexture(name, skinId = 'classic', outfitId = null) {
    const skin = DINO_SKINS[normalizeSkinId(skinId)];
    const variant = skin.overrides ? normalizeSkinId(skinId) : 'classic';
    const key = `${name}@${variant}${outfitId ? `/${outfitId}` : ''}`;

    let tex = cache.get(key);
    if (tex) return tex;

    const def = SPRITES[name];
    if (!def) throw new Error(`pixelart: sprite desconocido "${name}"`);

    tex = Texture.from(rasterize(dressedRows(name, def, outfitId), skin.overrides));
    tex.source.scaleMode = 'nearest';
    cache.set(key, tex);
    return tex;
}

/**
 * Textura de un arte que no vive en este archivo (T02): las capas de las escenas
 * nuevas se cargan bajo demanda y traen su propio arte, que no tiene por qué ir
 * en el bundle principal. Misma paleta, mismo rasterizado y misma caché, por
 * clave: la segunda llamada con la misma clave devuelve la misma textura.
 *
 * @param {string} key   Única entre todo el arte (p. ej. 'scene:lighthouse').
 * @param {string[]} rows
 * @returns {Texture}
 */
export function artTexture(key, rows) {
    const cacheKey = `${key}@art`;
    let tex = cache.get(cacheKey);
    if (tex) return tex;
    tex = Texture.from(rasterize(rows, null));
    tex.source.scaleMode = 'nearest';
    cache.set(cacheKey, tex);
    return tex;
}

/** Ancho de una hoja de `artSheet`, en píxeles del arte. */
const SHEET_WIDTH = 1024;
const sheets = new Map();

/**
 * Muchos dibujos en UNA textura (T12): las posturas de quien anda por un paisaje.
 *
 * Cambiar un sprite a otra textura obliga a Pixi a rehacer la lista de dibujo de la
 * escena; a otro trozo de la misma, no. Cada dibujo se guarda recortado a lo que pinta
 * (`trim`): quien lo coloca lo ve con su tamaño entero, y el aire no cuesta.
 *
 * @param {string} key  Única entre todo el arte.
 * @param {Record<string, ReadonlyArray<string>>} drawings
 * @returns {Record<string, Texture>}
 */
export function artSheet(key, drawings) {
    let out = sheets.get(key);
    if (out) return out;
    // En estantes, de alto a bajo.
    const boxes = Object.entries(drawings).map(([name, rows]) => ({ name, rows, box: inkBox(rows) })).sort((a, b) => b.box.height - a.box.height);
    let [x, y, shelf] = [0, 0, 0];
    for (const b of boxes) {
        if (x + b.box.width > SHEET_WIDTH) {
            x = 0;
            y += shelf + 1;
            shelf = 0;
        }
        b.at = [x, y];
        x += b.box.width + 1;
        shelf = Math.max(shelf, b.box.height);
    }
    const canvas = document.createElement('canvas');
    canvas.width = SHEET_WIDTH;
    canvas.height = y + shelf;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(canvas.width, canvas.height);
    for (const { rows, box, at } of boxes) writeRows(image, rows, box.x, box.y, at[0], at[1], box.width, box.height, null);
    ctx.putImageData(image, 0, 0);
    const { source } = Texture.from(canvas);
    source.scaleMode = 'nearest';
    out = Object.fromEntries(boxes.map(({ name, rows, box, at }) => [name, new Texture({
        source,
        frame: new Rectangle(at[0], at[1], box.width, box.height),
        orig: new Rectangle(0, 0, rows[0].length, rows.length),
        trim: box,
    })]));
    sheets.set(key, out);
    return out;
}

/**
 * Unas texturas ya hechas, juntas en UNA (T20), por lo mismo que `artSheet`: quien las lleva
 * cambia de una a otra sin que Pixi rehaga nada. Se ven igual, con su sitio y su contorno.
 *
 * @param {Record<string, Texture>} textures  De `getTexture` u `outlinedTexture`.
 * @returns {Record<string, Texture>}
 */
export function packTextures(textures) {
    const boxes = Object.entries(textures).map(([name, tex]) => ({ name, tex, w: tex.frame.width, h: tex.frame.height }));
    const canvas = document.createElement('canvas');
    canvas.width = boxes.reduce((n, b) => n + b.w + 1, 0);
    canvas.height = Math.max(...boxes.map((b) => b.h));
    const ctx = canvas.getContext('2d');
    let x = 0;
    for (const b of boxes) {
        ctx.drawImage(b.tex.source.resource, b.tex.frame.x, b.tex.frame.y, b.w, b.h, x, 0, b.w, b.h);
        b.x = x;
        x += b.w + 1;
    }
    const { source } = Texture.from(canvas);
    source.scaleMode = 'nearest';
    return Object.fromEntries(boxes.map((b) => [b.name, new Texture({
        source,
        frame: new Rectangle(b.x, 0, b.w, b.h),
        orig: b.tex.orig.clone(),
        trim: b.tex.trim?.clone(),
    })]));
}

/** El rectángulo que pinta un dibujo (una celda vacía si no pinta nada). */
function inkBox(rows) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            if (row[x] === '.') continue;
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
        }
    });
    return x1 < 0 ? new Rectangle(0, 0, 1, 1) : new Rectangle(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

/**
 * El mismo dibujo con un contorno de una celda por fuera (T12, assets/look.js). La
 * textura se presenta con el tamaño del dibujo SIN contorno (`trim` negativo): quien
 * la coloca, la ancla o la gira no nota la diferencia.
 *
 * @param {string} key
 * @param {ReadonlyArray<string>} rows
 * @param {string} ink      Color del contorno.
 * @param {string} [skinId]
 * @returns {Texture}
 */
export function outlinedTexture(key, rows, ink, skinId = 'classic') {
    const skin = DINO_SKINS[normalizeSkinId(skinId)];
    const variant = skin.overrides ? normalizeSkinId(skinId) : 'classic';
    const cacheKey = `${key}@${variant}+${ink}`;
    let tex = cache.get(cacheKey);
    if (tex) return tex;

    const art = rasterize(rows, skin.overrides);
    const canvas = document.createElement('canvas');
    canvas.width = art.width + 2;
    canvas.height = art.height + 2;
    const ctx = canvas.getContext('2d');
    // El dibujo desplazado a los cuatro lados y teñido entero: la mancha del contorno.
    for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) ctx.drawImage(art, dx, dy);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(art, 1, 1);

    const source = Texture.from(canvas).source;
    source.scaleMode = 'nearest';
    tex = new Texture({
        source,
        frame: new Rectangle(0, 0, canvas.width, canvas.height),
        orig: new Rectangle(0, 0, art.width, art.height),
        trim: new Rectangle(-1, -1, canvas.width, canvas.height),
    });
    cache.set(cacheKey, tex);
    return tex;
}

/** Trozos ya cortados, por textura. */
const pieces = new WeakMap();

/**
 * Un rectángulo de un dibujo cortado en trozos (los de un muro que se rompe, T13): cada
 * uno es un recorte de la misma textura, así que ni ocupan ni cuesta enseñarlos.
 *
 * @param {Texture} texture  De `getTexture` u `outlinedTexture`.
 * @param {{ x: number, y: number, w: number, h: number }} area  En celdas del dibujo.
 * @param {number} wCells
 * @param {number} hCells
 * @returns {Array<{ texture: Texture, x: number, y: number, w: number, h: number }>}  Su sitio, en celdas.
 */
export function texturePieces(texture, area, wCells, hCells) {
    let out = pieces.get(texture);
    if (out) return out;
    out = [];
    // Un dibujo con contorno empieza una celda más adentro en su textura.
    const [ox, oy] = [texture.frame.x - (texture.trim?.x ?? 0), texture.frame.y - (texture.trim?.y ?? 0)];
    for (let y = area.y; y < area.y + area.h; y += hCells) {
        for (let x = area.x; x < area.x + area.w; x += wCells) {
            const w = Math.min(wCells, area.x + area.w - x);
            const h = Math.min(hCells, area.y + area.h - y);
            out.push({ texture: new Texture({ source: texture.source, frame: new Rectangle(ox + x, oy + y, w, h) }), x, y, w, h });
        }
    }
    pieces.set(texture, out);
    return out;
}

/** Tamaño en px de pantalla de un sprite (celdas × PIXEL_SCALE). */
export function spriteSize(name) {
    const def = SPRITES[name];
    if (!def) throw new Error(`pixelart: sprite desconocido "${name}"`);
    const w = Math.max(...def.map((r) => r.length));
    return { w: w * PIXEL_SCALE, h: def.length * PIXEL_SCALE };
}
