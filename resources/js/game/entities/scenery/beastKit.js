// Animales de pixel art dibujados con formas (T12): elipses para el cuerpo, curvas con
// grosor para trompas, cuellos y colas, y patas que andan en un ciclo de cuatro. Así el
// paso, las posturas y las crías salen del mismo sitio. Lo usan los mamuts
// (mammothArt.js) y los dinosaurios (dinosaurArt.js). Puro y sin Pixi.

import { sheet } from './artKit.js';

/** Puntos de una curva que pasa cerca de los que se dan (Catmull-Rom). */
export function curve(points, steps) {
    const out = [];
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(0, i - 1)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(points.length - 1, i + 2)];
        for (let k = 0; k < steps; k++) {
            const t = k / steps;
            out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)));
        }
    }
    out.push(points[points.length - 1]);
    return out;
}

/**
 * La hoja de un animal en una postura (`walk0`-`walk3` anda; cualquier otra, quieto).
 *
 * Una tinta puede ser un carácter o una función que lo decide según dónde cae.
 *
 * @param {number} w
 * @param {number} h
 * @param {string} pose
 */
export function beastSheet(w, h, pose) {
    const s = sheet(w, h);
    const step = pose.startsWith('walk') ? Number(pose.slice(4)) : -1;
    return {
        s,
        step,
        /** Una elipse `[cx, cu, rx, ry]`; la tinta recibe (x, u, dx, du), con dx y du en [-1, 1]. */
        ellipse([cx, cu, rx, ry], ink) {
            for (let u = Math.floor(cu - ry); u <= Math.ceil(cu + ry); u++) {
                for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
                    const dx = (x - cx) / rx;
                    const du = (u - cu) / ry;
                    if (dx * dx + du * du <= 1) s.put(x, u, typeof ink === 'function' ? ink(x, u, dx, du) : ink);
                }
            }
        },
        /** Una pata desde el suelo: `L` = { w, h, swing }; `phase`, su turno en el paso. La tinta recibe (columna, u, ancho). */
        leg(x0, phase, L, ink) {
            // Un ciclo de cuatro: adelante, apoyada, atrás, en el aire.
            const swing = step < 0 ? 0 : [1, 0, -1, 0][(step + phase) % 4] * L.swing;
            const lift = step >= 0 && (step + phase) % 4 === 3 ? 1 : 0;
            for (let u = lift; u < L.h; u++) {
                const t = 1 - u / L.h;
                const x = x0 + swing * t * t;
                const width = L.w + (u - lift < 2 ? 0.8 : 0);
                for (let c = 0; c < width; c++) s.put(Math.round(x + c), u, typeof ink === 'function' ? ink(c, u, width) : ink);
            }
        },
        /** Una curva con grosor, de `w0` a `w1`. La tinta recibe (a lo ancho en [-0.5, 0.5], a lo largo en [0, 1], a lo alto). */
        stroke(points, w0, w1, ink) {
            const pts = curve(points, 14);
            pts.forEach(([x, u], i) => {
                const width = w0 + (w1 - w0) * (i / (pts.length - 1));
                for (let a = -width / 2; a <= width / 2; a += 0.5) for (let b = -width / 2; b <= width / 2; b += 0.5) {
                    if (a * a + b * b <= (width / 2) ** 2) s.put(Math.round(x + a), Math.round(u + b), typeof ink === 'function' ? ink(a / width, i / pts.length, b / width) : ink);
                }
            });
        },
    };
}
