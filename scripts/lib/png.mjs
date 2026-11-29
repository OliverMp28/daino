// PNG e ICO sin dependencias, para el arte que se genera (scripts/brand-art.mjs).
//
// El pixel art ampliado repite filas enteras: con el filtro "Up" una fila repetida son
// ceros, y un 1920×1080 de bloques pesa lo que su dibujo, no lo que sus píxeles.

import { deflateSync } from 'node:zlib';

const CRC = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});

function crc32(buf) {
    let c = 0xffffffff;
    for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array | Uint8ClampedArray} rgba
 * @returns {Buffer}  Sin canal alfa si todo es opaco.
 */
export function encodePng(width, height, rgba) {
    let opaque = true;
    for (let i = 3; i < rgba.length && opaque; i += 4) opaque = rgba[i] === 255;
    const bpp = opaque ? 3 : 4;
    const stride = width * bpp;
    const raw = Buffer.alloc((stride + 1) * height);
    let previous = Buffer.alloc(stride);
    for (let y = 0; y < height; y++) {
        const line = Buffer.alloc(stride);
        for (let x = 0; x < width; x++) {
            for (let k = 0; k < bpp; k++) line[x * bpp + k] = rgba[(y * width + x) * 4 + k];
        }
        const at = y * (stride + 1);
        raw[at] = 2;
        for (let i = 0; i < stride; i++) raw[at + 1 + i] = (line[i] - previous[i]) & 0xff;
        previous = line;
    }
    const head = Buffer.alloc(13);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    head[8] = 8;
    head[9] = opaque ? 2 : 6;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', head),
        chunk('IDAT', deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

/**
 * Amplía por bloques enteros.
 *
 * @param {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} img
 * @param {number} scale
 */
export function upscale(img, scale) {
    const width = img.width * scale;
    const height = img.height * scale;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const from = (Math.floor(y / scale) * img.width + Math.floor(x / scale)) * 4;
            const to = (y * width + x) * 4;
            for (let k = 0; k < 4; k++) data[to + k] = img.data[from + k];
        }
    }
    return { width, height, data };
}

/**
 * Un .ico con varias medidas, cada una como PNG.
 *
 * @param {Array<{ size: number, png: Buffer }>} images
 */
export function encodeIco(images) {
    const head = Buffer.alloc(6 + images.length * 16);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(images.length, 4);
    let offset = head.length;
    images.forEach(({ size, png }, i) => {
        const at = 6 + i * 16;
        head[at] = size >= 256 ? 0 : size;
        head[at + 1] = size >= 256 ? 0 : size;
        head.writeUInt16LE(1, at + 4);
        head.writeUInt16LE(32, at + 6);
        head.writeUInt32LE(png.length, at + 8);
        head.writeUInt32LE(offset, at + 12);
        offset += png.length;
    });
    return Buffer.concat([head, ...images.map((i) => i.png)]);
}
