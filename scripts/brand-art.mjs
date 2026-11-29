// La portada y el icono de Daino, como código.
//
//   node scripts/brand-art.mjs            escribe en public/
//   node scripts/brand-art.mjs --out=DIR  escribe en otro sitio (para mirarlos)
//
//   portada.jpg          1920×1080, con el título: la del catálogo de Vout y la que
//                        enseña un enlace compartido (og:image).
//   portada-limpia.jpg   la misma escena sin título (portfolio, fondos).
//   logo.png             512×512, la cabeza del Dino, sin fondo.
//   favicon.svg / .ico, icono-180.png   el icono de la pestaña y el de la pantalla de
//                        inicio de un móvil (este último con fondo: iOS lo pinta negro).
//
// Nada es una captura: todo se compone con los dibujos, la paleta y la letra del juego.
// La escena de la portada está en lib/keyArt.mjs. Necesita `ffmpeg` para el JPEG (o la
// variable FFMPEG con su ruta): es una foto con grano, y en PNG pesaría diez veces más.

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PALETTE } from '../resources/js/game/assets/palette.js';
import { hexToRgb } from '../resources/js/game/scenes/color.js';
import { renderKeyArt } from './lib/keyArt.mjs';
import { encodeIco, encodePng, upscale } from './lib/png.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// --------------------------- El icono ---------------------------

// La cabeza del Dino: la del juego, con el cuello recortado en diagonal. Con contorno de
// tinta para que se vea igual en una pestaña clara y en una oscura.
const HEAD = [
    '................',
    '.....WWWWWWWWW..',
    '....WWWWWWWWWWW.',
    '...CWWKQWWWWWWW.',
    '..CCWWKKWWWWWWW.',
    '...CWWWWWWWWWWW.',
    '..CCWWWWWWWWWWW.',
    '...CWWWWwwwwwww.',
    '..CCWWWW........',
    '...CWWWWWWWWW...',
    '..CCWWWWwwwww...',
    '...CWWWw........',
    '..CCWWWw........',
    '.CCWWWWWw.......',
    '.CwWWWWWWw......',
    '................',
];

/** Las celdas del icono: `{ x, y, color }`. */
function iconCells() {
    const n = HEAD.length;
    const at = (x, y) => HEAD[y]?.[x] ?? '.';
    const cells = [];
    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            const ch = at(x, y);
            if (ch !== '.') cells.push({ x, y, color: ch === 'K' ? '#0b0c1a' : PALETTE[ch] });
            else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) !== '.')) cells.push({ x, y, color: '#0b0c1a' });
        }
    }
    return { n, cells };
}

function iconImage({ scale, background = null, pad = 0 }) {
    const { n, cells } = iconCells();
    const size = n + pad * 2;
    const data = new Uint8ClampedArray(size * size * 4);
    const put = (x, y, color) => data.set([...hexToRgb(color).map((v) => Math.round(v * 255)), 255], (y * size + x) * 4);
    if (background) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) put(x, y, background);
    for (const c of cells) put(c.x + pad, c.y + pad, c.color);
    return upscale({ width: size, height: size, data }, scale);
}

function iconSvg() {
    const { n, cells } = iconCells();
    const byColor = new Map();
    for (const c of cells) byColor.set(c.color, [...(byColor.get(c.color) ?? []), c]);
    const paths = [...byColor].map(([color, list]) => {
        const has = new Set(list.map((c) => `${c.x},${c.y}`));
        let d = '';
        for (const { x, y } of list) {
            if (has.has(`${x - 1},${y}`)) continue;
            let w = 1;
            while (has.has(`${x + w},${y}`)) w++;
            d += `M${x} ${y}h${w}v1h-${w}z`;
        }
        return `<path fill="${color}" d="${d}"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">${paths.join('')}</svg>\n`;
}

// --------------------------- Escribir ---------------------------

const outArg = process.argv.find((a) => a.startsWith('--out='));
const out = outArg ? resolve(outArg.slice('--out='.length)) : join(ROOT, 'public');
mkdirSync(out, { recursive: true });
const png = (img) => encodePng(img.width, img.height, img.data);

/** Calidad alta y color sin submuestrear: los bordes de los bloques quedan limpios. */
function jpeg(img) {
    const run = spawnSync(process.env.FFMPEG ?? 'ffmpeg', [
        '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${img.width}x${img.height}`, '-i', 'pipe:0',
        '-frames:v', '1', '-q:v', '2', '-pix_fmt', 'yuvj444p', '-f', 'mjpeg', 'pipe:1',
    ], { input: Buffer.from(img.data.buffer), maxBuffer: 1 << 26 });
    if (run.status !== 0) throw new Error(`ffmpeg: ${run.error?.message ?? run.stderr}`);
    return run.stdout;
}

const files = {
    'portada.jpg': jpeg(renderKeyArt({ title: true })),
    'portada-limpia.jpg': jpeg(renderKeyArt({ title: false })),
    'logo.png': png(iconImage({ scale: 32 })),
    'icono-180.png': png(iconImage({ scale: 9, background: '#12152e', pad: 2 })),
    'favicon.svg': Buffer.from(iconSvg()),
    'favicon.ico': encodeIco([1, 2, 3].map((scale) => ({ size: 16 * scale, png: png(iconImage({ scale })) }))),
};
for (const [name, data] of Object.entries(files)) {
    writeFileSync(join(out, name), data);
    console.log(`${name}  ${(data.length / 1024).toFixed(1)} KB`);
}
