// La escena de la portada: un plano de cine de lo que se ve al jugar.
//
// Los dibujos son los del juego, celda a celda (sprites.js, sin suavizar), y el paisaje
// el de la Cordillera al atardecer: su cielo (skyModel.js), su sol con rendijas, sus
// crestas con el filo encendido y las barras de la música detrás. Lo que se añade es
// fotografía, no dibujo: la cámara cerca y baja, luz por píxel sobre los bloques, filo a
// contraluz, rayos que el paisaje corta, resplandor, primer término desenfocado y viñeta.
//
// Todo se calcula en un búfer de color en coma flotante a tamaño final; al final se
// cuantiza con un grano leve (sin él, los degradados oscuros hacen bandas).

import { PALETTE } from '../../resources/js/game/assets/palette.js';
import { SPRITES } from '../../resources/js/game/assets/sprites.js';
import { hexToRgb } from '../../resources/js/game/scenes/color.js';
import { SCENES } from '../../resources/js/game/scenes/registry.js';
import { createSkyState, skyColorAt, skyStateAt } from '../../resources/js/game/scenes/skyModel.js';
import { FONT, glyphOf, normalizeText } from '../../resources/js/ui/pixel/font.js';

export const COVER = Object.freeze({ width: 1920, height: 1080 });
const { width: W, height: H } = COVER;

/** Donde acaba el paisaje y empieza el suelo. */
const GROUND = 862;
const SUN = Object.freeze({ x: 1290, y: 600, r: 290 });
/** Píxeles por celda de lo que se juega: la cámara, cerca. */
const CELL = 12;
/** Hora del cielo: la del menú del juego, con el sol asomando. */
const HOUR = 18.25;

const hex = (h) => hexToRgb(h);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smooth = (a, b, v) => {
    const t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
};

function ramp(stops, t) {
    if (t <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
        if (t <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    }
    return stops.at(-1)[1];
}

/** [0,1) estable por (x, y, semilla). */
function hash(x, y, seed = 0) {
    let h = (Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed + 1, 1274126177)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0;
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// --------------------------- Búferes ---------------------------

/** Color de la escena y, aparte, cuánta luz del sol llega sin que nada la tape. */
function createFrame() {
    return { rgb: new Float32Array(W * H * 3), sun: new Float32Array(W * H), front: new Float32Array(W * H) };
}

function put(f, x, y, c, a = 1) {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const i = (y * W + x) * 3;
    f.rgb[i] += (c[0] - f.rgb[i]) * a;
    f.rgb[i + 1] += (c[1] - f.rgb[i + 1]) * a;
    f.rgb[i + 2] += (c[2] - f.rgb[i + 2]) * a;
}

function add(f, x, y, c, a) {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const i = (y * W + x) * 3;
    f.rgb[i] += c[0] * a;
    f.rgb[i + 1] += c[1] * a;
    f.rgb[i + 2] += c[2] * a;
}

/** Algo opaco delante del sol: corta sus rayos. */
function block(f, x, y, a = 1) {
    if (x >= 0 && y >= 0 && x < W && y < H) f.sun[y * W + x] *= 1 - a;
}

/** Algo que está delante del aire encendido: los rayos casi no lo velan. */
function inFront(f, x, y) {
    if (x >= 0 && y >= 0 && x < W && y < H) f.front[y * W + x] = 1;
}

/** Desenfoque (tres pasadas de caja ≈ gaussiana) de un canal o de tres. */
function blur(src, w, h, channels, radius) {
    let a = src;
    const r = Math.max(1, Math.round(radius / 1.8));
    for (let pass = 0; pass < 3; pass++) {
        const b = new Float32Array(a.length);
        for (let y = 0; y < h; y++) {
            for (let k = 0; k < channels; k++) {
                let sum = 0;
                const at = (x) => a[(y * w + Math.min(w - 1, Math.max(0, x))) * channels + k];
                for (let x = -r; x <= r; x++) sum += at(x);
                for (let x = 0; x < w; x++) {
                    b[(y * w + x) * channels + k] = sum / (2 * r + 1);
                    sum += at(x + r + 1) - at(x - r);
                }
            }
        }
        const c = new Float32Array(a.length);
        for (let x = 0; x < w; x++) {
            for (let k = 0; k < channels; k++) {
                let sum = 0;
                const at = (y) => b[(Math.min(h - 1, Math.max(0, y)) * w + x) * channels + k];
                for (let y = -r; y <= r; y++) sum += at(y);
                for (let y = 0; y < h; y++) {
                    c[(y * w + x) * channels + k] = sum / (2 * r + 1);
                    sum += at(y + r + 1) - at(y - r);
                }
            }
        }
        a = c;
    }
    return a;
}

/** Reduce a 1/n promediando. */
function shrink(src, channels, n) {
    const w = Math.floor(W / n);
    const h = Math.floor(H / n);
    const out = new Float32Array(w * h * channels);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            for (let k = 0; k < channels; k++) {
                let sum = 0;
                for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) sum += src[((y * n + dy) * W + x * n + dx) * channels + k];
                out[(y * w + x) * channels + k] = sum / (n * n);
            }
        }
    }
    return { data: out, w, h, n };
}

/** Lee un búfer reducido en coordenadas de la imagen entera (bilineal). */
function sample(small, channels, x, y, k) {
    const fx = Math.min(small.w - 1.001, Math.max(0, (x + 0.5) / small.n - 0.5));
    const fy = Math.min(small.h - 1.001, Math.max(0, (y + 0.5) / small.n - 0.5));
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
    const [tx, ty] = [fx - x0, fy - y0];
    const at = (xx, yy) => small.data[(yy * small.w + xx) * channels + k];
    return lerp(lerp(at(x0, y0), at(x0 + 1, y0), tx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty);
}

// --------------------------- El fondo ---------------------------

function paintSky(f) {
    const state = skyStateAt(HOUR, SCENES.mountains, createSkyState());
    const row = [0, 0, 0];
    for (let y = 0; y < GROUND + 4; y++) {
        skyColorAt(state, clamp01(y / GROUND), row);
        for (let x = 0; x < W; x++) {
            const dx = x - SUN.x;
            const dy = y - SUN.y;
            const d = Math.hypot(dx, dy);
            // El resplandor: ancho y bajo (magenta) y, cerca, caliente.
            const wide = Math.exp(-((dx / 900) ** 2 + (dy / 430) ** 2));
            const near = Math.exp(-((d / 470) ** 2));
            const c = [
                row[0] * 0.74 + wide * 0.17 + near * 0.3,
                row[1] * 0.82 + wide * 0.055 + near * 0.135,
                row[2] * 0.9 * (1 - wide * 0.34),
            ];
            put(f, x, y, c);
        }
    }
    for (let i = 0; i < 120; i++) {
        const x = Math.floor(hash(i, 1, 3) * W);
        const y = Math.floor(hash(i, 2, 3) ** 1.5 * 520);
        const fade = (1 - y / 560) * clamp01(Math.hypot(x - SUN.x, y - SUN.y) / 620 - 0.35);
        const a = (0.25 + 0.75 * hash(i, 3, 3)) * fade;
        const s = hash(i, 4, 3) > 0.8 ? 6 : 4;
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) add(f, x + dx, y + dy, [0.8, 0.84, 1], a);
    }
}

function paintSun(f) {
    const face = [[0, hex('#ffcb74')], [0.28, hex('#ffa146')], [0.55, hex('#f26a32')], [0.8, hex('#cf3c34')], [1, hex('#8a2140')]];
    for (let y = SUN.y - SUN.r - 2; y < GROUND; y++) {
        for (let x = SUN.x - SUN.r - 2; x < SUN.x + SUN.r + 2; x++) {
            const edge = SUN.r - Math.hypot(x + 0.5 - SUN.x, y + 0.5 - SUN.y);
            if (edge < -1.5) continue;
            const t = (y - (SUN.y - SUN.r)) / (2 * SUN.r);
            // Las rendijas del sol del juego: finas a media altura, más anchas abajo.
            let a = clamp01(edge / 3 + 0.5);
            if (t > 0.5) {
                const step = 30;
                const into = (y - SUN.y) % step;
                const gap = 3 + ((t - 0.5) / 0.5) * 10;
                if (into < gap) a *= 0.12;
            }
            put(f, x, y, ramp(face, t), a);
            const i = y * W + x;
            if (x >= 0 && x < W) f.sun[i] = Math.max(f.sun[i], a);
        }
    }
}

/** Las nubes del juego, estiradas como allí, con el vientre encendido. */
function paintClouds(f) {
    const shapes = [['cloud', 'cloudRimBottom'], ['cloudB', 'cloudBRimBottom']];
    for (const [kind, x0, y0, sx, sy, alpha] of [
        [1, 1120, 108, 12, 8, 1], [0, 1600, 196, 11, 8, 1], [0, 905, 236, 8, 6, 0.9], [0, 190, 388, 9, 6, 0.8], [1, 1700, 60, 9, 6, 0.9],
    ]) {
        const body = SPRITES[shapes[kind][0]];
        const rim = SPRITES[shapes[kind][1]];
        body.forEach((r, cy) => [...r].forEach((ch, cx) => {
            if (ch === '.') return;
            for (let py = 0; py < sy; py++) {
                for (let px = 0; px < sx; px++) {
                    const x = x0 + cx * sx + px;
                    const y = y0 + cy * sy + py;
                    const heat = Math.exp(-((Math.hypot(x - SUN.x, (y - SUN.y) * 0.9) / 620) ** 2));
                    const lit = rim[cy]?.[cx] && rim[cy][cx] !== '.';
                    const c = lit ? mix(hex('#6d3a5e'), hex('#ffa257'), 0.2 + heat * 0.8) : mix(hex('#1d1440'), hex('#4c2048'), heat * 0.8 + (cy / body.length) * 0.2);
                    put(f, x, y, c, alpha);
                }
            }
        }));
    }
}

const BAR = Object.freeze({ width: 34, step: 52 });

/** Las barras de la música, detrás de las crestas: las del juego, más altas. */
function paintBars(f) {
    for (let i = 0; i * BAR.step < W; i++) {
        const u = i / (W / BAR.step);
        const song = 0.32 + 0.68 * Math.abs(Math.sin(u * 9.4 + 0.7)) * (0.4 + 0.6 * hash(i, 0, 41));
        // Donde está el sol y donde salta el Dino, ninguna: no les quitan el sitio.
        const mid = i * BAR.step + 17;
        if (mid > 560 && mid < 1790) continue;
        const h = 170 + 230 * song * (mid < 960 ? 1 : 1.25);
        const x0 = i * BAR.step + 8;
        const color = mix(hex('#5a1f9e'), hex('#2a2bd0'), clamp01(u * 1.2 - 0.1));
        for (let y = Math.round(GROUND - h); y < GROUND; y++) {
            const t = (y - (GROUND - h)) / h;
            // Escalones de luz, como allí: la punta brilla y hacia abajo se apaga.
            const tier = Math.floor((y - (GROUND - h)) / 26);
            const a = tier === 0 ? 0.95 : clamp01(0.66 - tier * 0.07) + 0.06;
            const c = tier === 0 ? mix(color, [0.6, 0.56, 1], 0.42) : color;
            for (let x = x0; x < x0 + BAR.width; x++) {
                put(f, x, y, c, a * (1 - t * 0.35));
                block(f, x, y, 0.5);
            }
        }
    }
}

/** Una cresta: polígono con su filo encendido hacia el sol. */
function paintRidge(f, { points, top, bottom, rim, rimWidth, haze }) {
    for (let x = 0; x < W; x++) {
        let k = 0;
        while (k < points.length - 2 && points[k + 1][0] < x) k++;
        const [x0, y0] = points[k];
        const [x1, y1] = points[k + 1];
        const yTop = lerp(y0, y1, (x - x0) / (x1 - x0));
        const slope = (y1 - y0) / (x1 - x0);
        const thick = rimWidth * Math.hypot(1, slope);
        const heat = Math.exp(-(((x - SUN.x) / 560) ** 2));
        // La ladera que mira al sol recibe más filo.
        const facing = clamp01(0.55 + (SUN.x > x ? slope : -slope) * -0.6);
        for (let y = Math.floor(yTop); y < GROUND + 2; y++) {
            const cover = clamp01(y + 1 - yTop);
            let c = mix(top, bottom, clamp01((y - yTop) / 230));
            c = mix(c, hex('#8f3a4c'), haze * heat * clamp01((y - 640) / 220));
            if (y - yTop < thick) c = mix(c, rim, (0.3 + 0.7 * heat) * (0.45 + 0.55 * facing));
            put(f, x, y, c, cover);
            block(f, x, y, cover);
        }
    }
}

function paintRidges(f) {
    paintRidge(f, {
        points: [[-40, 700], [150, 596], [330, 690], [470, 640], [660, 742], [820, 690], [960, 762], [1120, 790], [1290, 772], [1430, 796], [1560, 716], [1700, 628], [1800, 676], [1960, 590]],
        top: hex('#33184f'), bottom: hex('#1f1140'), rim: hex('#ff9350'), rimWidth: 4.5, haze: 0.5,
    });
    paintRidge(f, {
        points: [[-40, 790], [90, 742], [260, 806], [420, 776], [600, 832], [760, 800], [930, 838], [1110, 824], [1290, 846], [1460, 826], [1620, 788], [1760, 806], [1960, 730]],
        top: hex('#1a0d30'), bottom: hex('#0d0820'), rim: hex('#d85f3e'), rimWidth: 3.5, haze: 0.28,
    });
}

/** Bruma a ras de suelo, encendida por el sol. */
function paintHaze(f) {
    for (let y = 640; y < GROUND; y++) {
        for (let x = 0; x < W; x++) {
            const a = smooth(640, GROUND, y) * Math.exp(-(((x - SUN.x) / 620) ** 2)) * 0.3;
            add(f, x, y, [0.85, 0.34, 0.2], a * 0.5);
        }
    }
}

// --------------------------- El suelo ---------------------------

function paintGround(f, playedX) {
    for (let y = GROUND; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const d = y - GROUND;
            const heat = Math.exp(-(((x - SUN.x) / 460) ** 2));
            let c = mix(hex('#14122c'), hex('#05050d'), clamp01(d / 200));
            if (d < 9) {
                c = mix(hex('#7d82e8'), hex('#ffb27a'), heat * 0.8);
                c = c.map((v) => v * (0.62 + heat * 0.55));
            } else if (d < 13) c = mix(hex('#2d2c5e'), hex('#7a3a4c'), heat * 0.7);
            else {
                const cx = Math.floor(x / CELL);
                const cy = Math.floor((d - 13) / CELL);
                if (hash(cx, cy, 77) < 0.03) c = mix(c, hex(PALETTE.s), 0.55);
            }
            put(f, x, y, c);
            block(f, x, y);
        }
    }
    // Las piezas sueltas de la línea del suelo.
    for (let i = 0; i < 22; i++) {
        const x0 = Math.floor(hash(i, 9, 21) * W / CELL) * CELL;
        const heat = Math.exp(-(((x0 - SUN.x) / 460) ** 2));
        const c = mix(hex('#7d82e8'), hex('#ffb27a'), heat * 0.8).map((v) => v * (0.6 + heat * 0.5));
        for (let y = GROUND - 7; y < GROUND; y++) for (let x = x0; x < x0 + CELL * 2; x++) put(f, x, y, c);
    }
    // La canción, bajo el suelo: su forma de onda, encendida hasta donde se ha corrido.
    const mid = GROUND + 112;
    for (let x = 30; x < W - 20; x += 15) {
        const u = x / W;
        const env = 0.2 + 0.8 * Math.abs(Math.sin(u * 8.6 + 0.4)) * (0.45 + 0.55 * Math.sin(u * 31) ** 2);
        const h = Math.max(4, Math.round((62 * env * (0.4 + 0.6 * hash(x, 0, 19))) / 4) * 4);
        const lit = x < playedX;
        const c = lit ? ramp([[0, hex('#2a66c8')], [0.45, hex('#58c8f0')], [0.85, hex('#8fe9ff')], [1, hex('#ffffff')]], x / playedX) : hex('#23264a');
        for (let dy = -h; dy <= h; dy++) {
            const a = (lit ? 0.95 : 0.8) * (dy > 0 ? 0.42 : 1);
            for (let dx = 0; dx < 7; dx++) put(f, x + dx, mid + dy, c, a);
        }
    }
    for (let y = GROUND + 26; y < H - 24; y++) for (let dx = 0; dx < 3; dx++) put(f, playedX + dx, y, [1, 0.97, 0.9], 0.9);
}

// --------------------------- Lo que se juega ---------------------------

/**
 * Pinta un dibujo del juego en bloques, iluminado por píxel: una luz principal (el sol,
 * cálida), el cielo (fría, desde arriba) y el filo del contraluz.
 *
 * @param {object} look
 *        `key`: dirección hacia el sol. `rim`, `ambient`, `fill`, `keyAmt`: cuánto de cada luz.
 *        `emit`: fracción de su color que brilla por sí misma, por carácter.
 */
function paintSprite(f, rows, x0, y0, cell, look) {
    const h = rows.length;
    const w = Math.max(...rows.map((r) => r.length));
    const solidCell = (cx, cy) => cy >= 0 && cy < h && cx >= 0 && cx < w && (rows[cy][cx] ?? '.') !== '.';
    const solid = (px, py) => solidCell(Math.floor(px / cell), Math.floor(py / cell));
    // Volumen: la silueta muy desenfocada da una normal suave sobre los bloques.
    const pad = cell * 4;
    const mw = w * cell + pad * 2;
    const mh = h * cell + pad * 2;
    const mask = new Float32Array(mw * mh);
    for (let y = 0; y < h * cell; y++) for (let x = 0; x < w * cell; x++) if (solid(x, y)) mask[(y + pad) * mw + x + pad] = 1;
    const soft = blur(mask, mw, mh, 1, cell * 1.9);
    const { key, keyAmt = 1, fill = 0.55, ambient = 0.5, rim = 1, rimPx = cell * 0.35, warm = hex('#ffb27c'), cool = hex('#8f98ff'), shade = hex('#3a3470'), rimColor = [1, 0.66, 0.34], steps = 5, emit = {} } = look;
    // Un color por bloque, como en el juego: la luz se decide en su centro, en pasos.
    const step = (v) => Math.round(v * steps) / steps;
    for (let cy = 0; cy < h; cy++) {
        for (let cx = 0; cx < w; cx++) {
            if (!solidCell(cx, cy)) continue;
            const ch = rows[cy][cx];
            const base = hex(look.colors?.[ch] ?? PALETTE[ch] ?? '#ffffff');
            const at = (dx, dy) => soft[((cy + 0.5) * cell + pad + dy | 0) * mw + ((cx + 0.5) * cell + pad + dx | 0)];
            const r = Math.round(cell * 0.8);
            const nx = (at(-r, 0) - at(r, 0)) * 1.5;
            const ny = (at(0, -r) - at(0, r)) * 1.5;
            const toKey = step(clamp01(0.1 + (nx * key[0] + ny * key[1]) * 0.95));
            const toSky = step(clamp01(0.5 - ny * 0.6));
            const light = [0, 1, 2].map((k) => ambient * shade[k] * 1.7 + fill * cool[k] * toSky * 0.62 + keyAmt * warm[k] * toKey);
            let c = base.map((v, k) => v * light[k]);
            const e = emit[ch] ?? 0;
            if (e > 0) c = c.map((v, k) => v + base[k] * e);
            for (let py = 0; py < cell; py++) {
                for (let px = 0; px < cell; px++) {
                    const x = cx * cell + px;
                    const y = cy * cell + py;
                    // El filo: dentro del dibujo, a poca distancia del borde que da al sol.
                    let edge = 0;
                    if (ch !== 'K') {
                        for (let d = 1; d <= rimPx; d++) {
                            if (!solid(x + key[0] * d, y + key[1] * d)) {
                                edge = 1 - ((d - 1) / rimPx) * 0.55;
                                break;
                            }
                        }
                    }
                    const out = edge > 0 ? c.map((v, k) => v + (rimColor[k] * 1.0 - v * 0.35) * edge * rim) : c;
                    put(f, x0 + x, y0 + y, out);
                    block(f, x0 + x, y0 + y);
                    inFront(f, x0 + x, y0 + y);
                }
            }
        }
    }
}

/** Dirección del sol vista desde un punto. */
function towardSun(x, y) {
    const d = Math.hypot(SUN.x - x, SUN.y - y) || 1;
    return [(SUN.x - x) / d, (SUN.y - y) / d];
}

const standing = (rows, x, cell = CELL) => [x, GROUND - rows.length * cell + 2];

/** El Dino: blanco, con la sombra fría del cielo y el filo del sol por delante. */
const HERO_LOOK = Object.freeze({
    ambient: 0.74, fill: 0.86, keyAmt: 0.98, rim: 1, rimPx: 5, rimColor: [1, 0.62, 0.26], steps: 5,
    warm: hex('#ffe0c0'), cool: hex('#c2cbf6'), shade: hex('#565a92'),
    emit: { C: 0.6 }, colors: { K: '#07060f', w: '#98a2d4' },
});

/** El rastro de un salto rápido: la silueta, dos instantes antes. */
function ghosts(f, rows, x0, y0, cell) {
    for (const [dx, dy, a] of [[-150, 96, 0.06], [-76, 40, 0.12]]) {
        rows.forEach((row, cy) => [...row].forEach((ch, cx) => {
            if (ch === '.') return;
            for (let y = 0; y < cell; y++) {
                // Barrido: se deshace en rayas hacia atrás.
                if ((cy * cell + y) % 8 > 4) continue;
                for (let x = 0; x < cell; x++) put(f, x0 + dx + cx * cell + x, y0 + dy + cy * cell + y, hex('#8f9ae8'), a);
            }
        }));
    }
}

function paintActors(f) {
    const at = (rows, x, y, cell, look) => paintSprite(f, rows, x, y, cell, {
        key: towardSun(x + rows[0].length * cell / 2, y + rows.length * cell / 2), ...look,
    });

    // Pteros lejanos: siluetas contra el cielo, en formación.
    const far = { ambient: 0.16, fill: 0.08, keyAmt: 0.1, rim: 0.5, rimPx: 2 };
    at(SPRITES.pteroA, 1180, 218, 3, far);
    at(SPRITES.pteroB, 1262, 180, 3, far);
    at(SPRITES.pteroA, 1352, 226, 3, far);

    // Los cactus: a contraluz, oscuros con el filo encendido.
    const back = { ambient: 0.75, fill: 0.2, keyAmt: 0.42, rim: 0.85, rimPx: 4 };
    for (const [name, x] of [['cactusSmall', 1050], ['cactusSmall', 1200], ['cactusSmall', 1452]]) {
        const rows = SPRITES[name];
        const [px, py] = standing(rows, x);
        at(rows, px, py, CELL, back);
    }

    // La medusa: flota con luz propia.
    const jx = 1638;
    const jy = 356;
    for (let y = -170; y < 420; y++) {
        for (let x = -220; x < 380; x++) {
            const a = Math.exp(-(((x - 84) / 140) ** 2) - (((y - 70) / 140) ** 2));
            add(f, jx + x, jy + y, [1, 0.26, 0.2], a * 0.1);
        }
    }
    at(SPRITES.jellyA, jx, jy, 11, {
        ambient: 0.5, fill: 0.16, keyAmt: 0.7, rim: 0.6, rimPx: 3, emit: { Z: 0.42, z: 0.22, H: 0.45 }, colors: { Z: '#e0485c', z: '#8e2440', H: '#ff9c8c' },
    });

    // El ptero que viene: recortado contra el sol.
    at(SPRITES.pteroA, 1166, 388, 10, { ambient: 0.42, fill: 0.1, keyAmt: 0.22, rim: 0.8, rimPx: 4, colors: { W: '#c9a9b4' } });

    // El Dino, en pleno salto. Blanco, como en el juego: lo enciende el sol por delante y
    // el lomo se queda en la sombra fría, con las púas brillando.
    const hero = SPRITES.dinoJump;
    const cell = 16;
    const [hx, hy] = [636, 372];
    ghosts(f, hero, hx, hy, cell);
    at(hero, hx, hy, cell, {
        ...HERO_LOOK,
    });
    // El halo de las púas.
    hero.forEach((row, cy) => [...row].forEach((ch, cx) => {
        if (ch !== 'C') return;
        const [gx, gy] = [hx + (cx + 0.5) * cell, hy + (cy + 0.5) * cell];
        for (let y = -46; y <= 46; y++) for (let x = -46; x <= 46; x++) add(f, Math.round(gx + x), Math.round(gy + y), [0.25, 0.75, 1], 0.035 * Math.exp(-((x * x + y * y) / 420)));
    }));
}

/** Polvo, chispas y velocidad: lo que se mueve. */
function paintMotion(f) {
    // Rachas de velocidad detrás del Dino.
    for (let i = 0; i < 34; i++) {
        const y = Math.round(370 + hash(i, 1, 51) * 400);
        const x1 = Math.round(120 + hash(i, 2, 51) * 520);
        const len = Math.round(90 + hash(i, 3, 51) * 260);
        const a = 0.03 + 0.08 * hash(i, 4, 51);
        for (let x = 0; x < len; x++) {
            const t = x / len;
            for (let k = 0; k < (hash(i, 5, 51) > 0.7 ? 3 : 2); k++) add(f, x1 + x - len / 2 | 0, y + k, [0.62, 0.72, 1], a * t * t * (1 - smooth(0.9, 1, t)));
        }
    }
    // Polvo del despegue, en bloques.
    for (let i = 0; i < 150; i++) {
        const u = hash(i, 1, 63);
        const x = 470 + u * 330 + (hash(i, 2, 63) - 0.5) * 120;
        const y = GROUND - 6 - hash(i, 3, 63) ** 2.2 * (40 + 190 * u);
        const s = 3 + Math.floor(hash(i, 4, 63) * 9);
        const a = (0.12 + 0.4 * hash(i, 5, 63)) * (1 - (GROUND - y) / 300);
        const heat = clamp01((x - 450) / 600);
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) add(f, x + dx | 0, y + dy | 0, mix([0.5, 0.52, 0.95], [1, 0.62, 0.42], heat), a * 0.5);
    }
    // Brasas a contraluz.
    for (let i = 0; i < 130; i++) {
        const ang = hash(i, 1, 81) * Math.PI * 2;
        const r = 140 + hash(i, 2, 81) ** 0.7 * 900;
        const x = Math.round(SUN.x + Math.cos(ang) * r * 1.1);
        const y = Math.round(SUN.y + Math.sin(ang) * r * 0.62);
        if (y > GROUND - 10 || y < 40) continue;
        const s = 2 + Math.floor(hash(i, 3, 81) ** 2 * 5);
        const a = 0.2 + 0.6 * hash(i, 4, 81);
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) add(f, x + dx, y + dy, [1, 0.6, 0.36], a * 0.55);
    }
}

/** Primer término: lo que pasa pegado a la cámara, negro y desenfocado. */
function paintForeground(f) {
    const layer = new Float32Array(W * H);
    const draw = (rows, x0, y0, cell) => rows.forEach((row, cy) => [...row].forEach((ch, cx) => {
        if (ch === '.') return;
        for (let y = 0; y < cell; y++) {
            for (let x = 0; x < cell; x++) {
                const px = x0 + cx * cell + x;
                const py = y0 + cy * cell + y;
                if (px >= 0 && py >= 0 && px < W && py < H) layer[py * W + px] = 1;
            }
        }
    }));
    draw(SPRITES.cactusSmall, -250, 520, 32);
    draw(SPRITES.cactusSmall, 1772, 520, 32);
    const soft = blur(layer, W, H, 1, 14);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const a = soft[y * W + x];
            if (a < 0.004) continue;
            put(f, x, y, hex('#07050f'), a * 0.97);
            block(f, x, y, a);
        }
    }
}

// --------------------------- La cámara ---------------------------

/** Rayos: la luz del sol que nada tapa, arrastrada desde él. */
function addRays(f) {
    const small = shrink(f.sun, 1, 4);
    const out = new Float32Array(small.data.length);
    const [cx, cy] = [SUN.x / 4, SUN.y / 4];
    const steps = 70;
    for (let y = 0; y < small.h; y++) {
        for (let x = 0; x < small.w; x++) {
            let sum = 0;
            let weight = 1;
            for (let s = 0; s < steps; s++) {
                const t = s / steps;
                const px = Math.round(x + (cx - x) * t * 0.96);
                const py = Math.round(y + (cy - y) * t * 0.96);
                if (px >= 0 && py >= 0 && px < small.w && py < small.h) sum += small.data[py * small.w + px] * weight;
                weight *= 0.985;
            }
            out[y * small.w + x] = sum / steps;
        }
    }
    const rays = { ...small, data: blur(out, small.w, small.h, 1, 2) };
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const v = sample(rays, 1, x, y, 0);
            const fall = Math.exp(-(Math.hypot(x - SUN.x, y - SUN.y) / 820));
            const veil = f.front[y * W + x] ? 0.3 : 1;
            add(f, x, y, [1, 0.46, 0.22], v * fall * 0.4 * veil * (y > GROUND ? 0.2 : 1));
        }
    }
}

/** Resplandor de lo que brilla: uno corto y uno ancho. */
function addBloom(f) {
    const bright = new Float32Array(W * H * 3);
    for (let i = 0; i < W * H; i++) {
        const m = Math.max(f.rgb[i * 3], f.rgb[i * 3 + 1], f.rgb[i * 3 + 2]);
        // Lo que se juega brilla menos que el sol: se recorta, no se funde.
        const k = smooth(0.72, 1.2, m) * (f.front[i] ? 0.35 : 1);
        for (let c = 0; c < 3; c++) bright[i * 3 + c] = f.rgb[i * 3 + c] * k;
    }
    const small = shrink(bright, 3, 4);
    const tight = { ...small, data: blur(small.data, small.w, small.h, 3, 5) };
    const wide = { ...small, data: blur(small.data, small.w, small.h, 3, 26) };
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 3;
            for (let c = 0; c < 3; c++) f.rgb[i + c] += sample(tight, 3, x, y, c) * 0.16 + sample(wide, 3, x, y, c) * 0.2;
        }
    }
}

/** Revelado: contraste de película, sombras hacia el azul, viñeta y grano. */
function develop(f) {
    const data = new Uint8ClampedArray(W * H * 4);
    const film = (v) => {
        // Hombro suave arriba (nada se quema a blanco plano) y pie un poco hundido.
        const x = Math.max(0, v) * 1.04;
        const s = x < 0.7 ? x : 0.7 + 0.3 * (1 - Math.exp(-(x - 0.7) / 0.34));
        return clamp01(s + (s - 0.5) * 0.09 * (1 - Math.abs(s - 0.5)));
    };
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 3;
            const dx = (x - W * 0.54) / (W * 0.62);
            const dy = (y - H * 0.5) / (H * 0.66);
            const v = 1 - smooth(0.45, 1.5, dx * dx + dy * dy) * 0.62;
            const lum = f.rgb[i] * 0.3 + f.rgb[i + 1] * 0.59 + f.rgb[i + 2] * 0.11;
            const grain = (hash(x, y, 7) + hash(x, y, 8) - 1) * 0.016 * (1 - clamp01(lum) * 0.6);
            const shadow = 1 - smooth(0, 0.35, lum);
            const out = [
                film(f.rgb[i] * v) - shadow * 0.006,
                film(f.rgb[i + 1] * v) + shadow * 0.002,
                film(f.rgb[i + 2] * v) + shadow * 0.008,
            ];
            for (let c = 0; c < 3; c++) data[(y * W + x) * 4 + c] = (clamp01(out[c] + grain)) * 255 + 0.5;
            data[(y * W + x) * 4 + 3] = 255;
        }
    }
    return { width: W, height: H, data };
}

// --------------------------- El título ---------------------------

function eachTextCell(text, spacing, fn) {
    let x = 0;
    let first = true;
    for (const ch of normalizeText(text)) {
        if (!first) x += FONT.gap + spacing;
        first = false;
        if (ch === ' ') {
            x += FONT.space;
            continue;
        }
        const g = glyphOf(ch);
        g.rows.forEach((row, r) => {
            for (let c = 0; c < row.length; c++) if (row[c] === '#') fn(x + c, g.y0 + r);
        });
        x += g.w;
    }
    return x;
}

/** El nombre, en la letra del juego, con las rendijas del sol en su mitad de abajo. */
function paintTitle(f) {
    const cell = 21;
    const [x0, y0] = [104, 112];
    const face = [[0, hex('#fff4e0')], [0.4, hex('#ffdba4')], [0.68, hex('#ff9c55')], [1, hex('#ef5440')]];
    const height = 7 * cell;
    const cut = (y) => {
        const t = y / height;
        if (t < 0.5) return false;
        const into = (y - height * 0.5) % 18;
        return into < 2 + ((t - 0.5) / 0.5) * 4.5;
    };
    const cells = [];
    eachTextCell('DAINO', 0.6, (cx, cy) => cells.push([Math.round(cx * cell), cy * cell]));
    const fill = (dx, dy, fn) => {
        for (const [cx, cy] of cells) {
            for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) fn(x0 + cx + x + dx, y0 + cy + y + dy, cy + y);
        }
    };
    // Una sombra dura y corta, y el resplandor del atardecer detrás.
    for (let d = 7; d >= 1; d--) fill(d, d, (x, y) => put(f, x, y, hex('#0a0618'), 0.5));
    fill(0, 0, (x, y, row) => { if (!cut(row)) put(f, x, y, ramp(face, row / height)); else put(f, x, y, hex('#1a0d33'), 0.82); });

    const tag = 'Cada nivel es una canción';
    const s = 4;
    eachTextCell(tag, 0.5, (cx, cy) => {
        for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
                const px = Math.round(x0 + 2 + cx * s) + x;
                const py = y0 + height + 34 + cy * s + y;
                put(f, px + 2, py + 2, hex('#0a0618'), 0.6);
            }
        }
    });
    eachTextCell(tag, 0.5, (cx, cy) => {
        for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) put(f, Math.round(x0 + 2 + cx * s) + x, y0 + height + 34 + cy * s + y, hex('#ffd9ae'), 0.95);
    });
}

/**
 * @param {{ title: boolean }} opts
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export function renderKeyArt({ title }) {
    const f = createFrame();
    paintSky(f);
    paintSun(f);
    paintClouds(f);
    paintBars(f);
    paintRidges(f);
    paintHaze(f);
    paintGround(f, 804);
    paintActors(f);
    paintMotion(f);
    addRays(f);
    paintForeground(f);
    if (title) paintTitle(f);
    addBloom(f);
    return develop(f);
}
