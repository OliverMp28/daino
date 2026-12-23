// Pixel art por paleta (T12.2): un dibujo grande con muchos materiales que la hora
// tiñe, en UNA pasada de la gráfica.
//
// La isla de One Day pinta un sprite por material, uno encima de otro: con nueve
// materiales, cada píxel de roca se mezcla nueve veces. En un paisaje entero eso no
// cabe en una gráfica modesta. Aquí la textura no guarda colores sino NÚMEROS de tinta
// (un byte por píxel) y el shader mira su color en una paleta de uniforms: cambiar la
// hora es cambiar la paleta, y cada píxel se pinta una vez.
//
// Las piezas de un plano van juntas en una textura, partidas en tiras recortadas a lo
// que pintan (el aire de encima de un acantilado no cuesta nada). Sin dependencias del
// paisaje: vale para el de cualquier época.

import { BufferImageSource, GlProgram, Mesh, MeshGeometry, Shader } from 'pixi.js';

/** Tintas que caben en la paleta (sin contar la transparente, el 0). */
export const PALETTE_SIZE = 32;
/** Ancho de cada tira, en píxeles del arte. */
const STRIP = 32;
const ATLAS_WIDTH = 1024;

const VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
out float vUp;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
    mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
    gl_Position = vec4((m * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
    vUV = aUV;
    vUp = -aPosition.y;
}`;

const FRAGMENT = `#version 300 es
in vec2 vUV;
in float vUp;
out vec4 finalColor;
uniform sampler2D uArt;
uniform vec3 uPalette[${PALETTE_SIZE}];
uniform vec4 uMist;
uniform vec2 uMistSpan;
void main() {
    int ink = int(texture(uArt, vUV).r * 255.0 + 0.5);
    if (ink == 0) discard;
    vec3 c = uPalette[ink - 1];
    float up = floor(vUp / uMistSpan.y) * uMistSpan.y;
    float mist = uMist.a * clamp(1.0 - up / uMistSpan.x, 0.0, 1.0);
    finalColor = vec4(mix(c, uMist.rgb, mist), 1.0);
}`;

let program = null;
const glProgram = () => (program ??= GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'palette-art', preferredFragmentPrecision: 'highp' }));

/** @type {Map<string, { source: BufferImageSource, geometries: Map<string, MeshGeometry> }>} */
const atlases = new Map();

/**
 * Junta los dibujos en una textura de números de tinta y arma la geometría de cada
 * uno, con el origen en su esquina de ABAJO a la izquierda (su línea de apoyo). Se hace
 * una vez por clave en toda la sesión.
 *
 * @param {string} key
 * @param {() => Record<string, { rows: ReadonlyArray<string>, base?: number }>} draw
 *   Los dibujos (solo se piden la primera vez). `base`: filas del dibujo que van por debajo de la línea de apoyo (el reflejo).
 * @param {(ch: string) => number} inkOf   Número de tinta de un carácter (1…), 0 = transparente.
 * @param {number} cell                    Unidades de mundo por píxel del arte.
 */
export function paletteAtlas(key, draw, inkOf, cell) {
    const known = atlases.get(key);
    if (known !== undefined) return known;

    const pieces = draw();
    const strips = [];
    for (const [name, { rows }] of Object.entries(pieces)) {
        const width = rows[0].length;
        const at = (x, y) => (x >= 0 && x < width ? inkOf(rows[y][x]) : 0);
        for (let x0 = 0; x0 < width; x0 += STRIP) {
            const x1 = Math.min(width, x0 + STRIP);
            let top = -1;
            let bottom = -1;
            for (let y = 0; y < rows.length; y++) {
                for (let x = x0; x < x1; x++) {
                    if (at(x, y) === 0) continue;
                    if (top < 0) top = y;
                    bottom = y;
                    break;
                }
            }
            if (top >= 0) strips.push({ name, at, x0, w: x1 - x0, y0: top, h: bottom - top + 1, ax: 0, ay: 0 });
        }
    }
    // Estanterías, de la tira más alta a la más baja. Cada tira lleva a los lados una
    // columna de su vecina: en el borde exacto entre dos no asoma una raya.
    strips.sort((a, b) => b.h - a.h);
    let x = 0;
    let y = 0;
    let shelf = 0;
    for (const s of strips) {
        if (x + s.w + 2 > ATLAS_WIDTH) {
            x = 0;
            y += shelf;
            shelf = 0;
        }
        s.ax = x + 1;
        s.ay = y;
        shelf = Math.max(shelf, s.h + 1);
        x += s.w + 2;
    }
    const height = y + shelf;
    const data = new Uint8Array(ATLAS_WIDTH * height);
    for (const s of strips) {
        for (let j = 0; j < s.h; j++) {
            for (let i = -1; i <= s.w; i++) data[(s.ay + j) * ATLAS_WIDTH + s.ax + i] = s.at(s.x0 + i, s.y0 + j);
        }
    }
    const source = new BufferImageSource({ resource: data, width: ATLAS_WIDTH, height, format: 'r8unorm', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });

    const geometries = new Map();
    for (const [name, { rows, base = 0 }] of Object.entries(pieces)) {
        const own = strips.filter((s) => s.name === name);
        const positions = new Float32Array(own.length * 8);
        const uvs = new Float32Array(own.length * 8);
        const indices = new Uint32Array(own.length * 6);
        const floor = rows.length - base;
        own.forEach((s, i) => {
            const l = s.x0 * cell;
            const r = (s.x0 + s.w) * cell;
            const t = (s.y0 - floor) * cell;
            const b = (s.y0 + s.h - floor) * cell;
            positions.set([l, t, r, t, r, b, l, b], i * 8);
            const u0 = s.ax / ATLAS_WIDTH;
            const u1 = (s.ax + s.w) / ATLAS_WIDTH;
            const v0 = s.ay / height;
            const v1 = (s.ay + s.h) / height;
            uvs.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8);
            indices.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
        });
        geometries.set(name, new MeshGeometry({ positions, uvs, indices }));
    }
    const atlas = { source, geometries };
    atlases.set(key, atlas);
    return atlas;
}

/**
 * Lo que comparten las mallas de un plano: su textura y su paleta de la hora.
 *
 * @param {ReturnType<typeof paletteAtlas>} atlas
 * @param {number} cell
 */
export function createPalettePainter(atlas, cell) {
    const shader = new Shader({
        glProgram: glProgram(),
        resources: {
            uArt: atlas.source,
            paletteUniforms: {
                uPalette: { value: new Float32Array(PALETTE_SIZE * 3), type: 'vec3<f32>', size: PALETTE_SIZE },
                uMist: { value: new Float32Array(4), type: 'vec4<f32>' },
                uMistSpan: { value: new Float32Array([1, cell * 2]), type: 'vec2<f32>' },
            },
        },
    });
    const u = shader.resources.paletteUniforms.uniforms;
    return {
        /** Una malla con el dibujo `name`: su posición es la de su esquina de abajo a la izquierda. */
        mesh: (name) => new Mesh({ geometry: atlas.geometries.get(name), shader }),
        /** El color de una tinta (1…). */
        setInk(ink, r, g, b) {
            const i = (ink - 1) * 3;
            u.uPalette[i] = r;
            u.uPalette[i + 1] = g;
            u.uPalette[i + 2] = b;
        },
        /** Bruma pegada a la línea de apoyo: color, fuerza y hasta qué altura llega. */
        setMist(rgb, amount, reach) {
            u.uMist[0] = rgb[0];
            u.uMist[1] = rgb[1];
            u.uMist[2] = rgb[2];
            u.uMist[3] = amount;
            u.uMistSpan[0] = Math.max(1, reach);
        },
        dispose() {
            // La textura y la geometría se quedan: volver a esta escena no las rehace.
            shader.destroy();
        },
    };
}
