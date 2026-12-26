// Lo último que se ve de La primera canción (T21.5): cada quien suelta su luz, suben todas y
// juntas dibujan una figura en el cielo, unida con trazos como las constelaciones de un mapa.
// Son siempre las mismas; si hay menos gente que puntos, alguien suelta más de una.
//
// Detrás de lo que se juega. Unos pocos sprites de una misma hoja y un trazo.

import { Container, Graphics, Sprite } from 'pixi.js';
import { artSheet } from '../assets/pixelart.js';

const ART = Object.freeze({
    core: Object.freeze(['..W..', '.WWW.', 'WWWWW', '.WWW.', '..W..']),
    glow: Object.freeze(Array.from({ length: 15 }, (_, y) => Array.from({ length: 15 }, (__, x) => {
        const d = Math.hypot(x - 7, y - 7) / 7.5;
        return d < 0.3 ? 'O' : d < 0.55 ? 'o' : d < 0.8 || (d < 1.02 && (x + y) % 2 === 0) ? 'q' : '.';
    }).join(''))),
});
/** El contorno, vértice a vértice y en celdas del Dino corriendo (assets/sprites.js), y el ojo. */
const OUTLINE = Object.freeze([
    [11, 0], [20, 0], [20, 4.5], [15, 5], [15.5, 7.5], [18, 9.5], [15.8, 11], [14, 16.5], [13.4, 19], [15.5, 20.6],
    [12.4, 20.4], [12.2, 17.2], [9.8, 17], [8.4, 19], [7.6, 16.6], [4.6, 14], [2, 11.4], [1, 8.4], [4, 9], [6.6, 10.4], [9.4, 8.4], [10.8, 5.2],
]);
const EYE = Object.freeze([14, 2.4]);
const SIZE = Object.freeze({ w: 21, h: 21 });
const GOLD = 0xffd87a;
const WHITE = 0xfff6dc;

export const FIGURE_LIGHTS = Object.freeze({
    /** De una luz a la siguiente, como mucho (celdas). */
    gap: 3,
    /** Unidades por celda de la figura, y dónde queda (fracción de la vista): en el cielo despejado, sobre el sol. */
    cell: 11,
    x: 0.84,
    top: 0.07,
    flyS: 1.9,
    lateS: 1.25,
    popS: 0.3,
    lift: 30,
    /** Los trazos salen cuando casi todas han llegado. */
    lineFromS: 2.3,
    lineS: 1.4,
    lineAlpha: 0.62,
    /** Lo que se aclara el cielo por dentro: es lo que hace que se lea de un vistazo. */
    fill: 0.2,
});

/** Los puntos de la figura, en orden y desde su centro (celdas). El último es el ojo: no va unido a nada. */
export function figurePoints(gap = FIGURE_LIGHTS.gap) {
    const out = OUTLINE.flatMap(([x0, y0], i) => {
        const [x1, y1] = OUTLINE[(i + 1) % OUTLINE.length];
        const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / gap));
        return Array.from({ length: n }, (_, k) => [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    });
    return [...out, EYE].map(([x, y]) => ({ x: x - SIZE.w / 2, y: y - SIZE.h / 2 }));
}

export function createConstellation({ still = false } = {}) {
    const F = FIGURE_LIGHTS;
    const container = new Container({ label: 'constellation' });
    const art = artSheet('constellation', ART);
    const points = figurePoints();
    const lines = new Graphics();
    points.slice(0, -1).forEach((p, i) => (i === 0 ? lines.moveTo(p.x * F.cell, p.y * F.cell) : lines.lineTo(p.x * F.cell, p.y * F.cell)));
    lines.closePath().fill({ color: WHITE, alpha: F.fill }).stroke({ width: 3, color: WHITE, join: 'miter' });
    lines.alpha = 0;
    container.addChild(lines);
    const lights = points.map((p, i) => {
        const [glow, core] = ['glow', 'core'].map((k) => {
            const s = new Sprite(art[k]);
            s.anchor.set(0.5);
            s.alpha = 0;
            container.addChild(s);
            return s;
        });
        glow.blendMode = 'add';
        // En desorden, para que la figura se adivine tarde.
        return { p, glow, core, late: ((i * 0.6180339887) % 1) * F.lateS, fromX: 0, fromY: 0 };
    });
    let t = null;

    return {
        container,
        /** @param {Array<{ x: number, y: number, tint?: number }>} from  De dónde sale cada luz. */
        start(from) {
            t = still ? 99 : 0;
            // Cada quien, a un sitio lejos del que tiene al lado.
            const step = from.length % 5 === 0 ? 3 : 5;
            lights.forEach((l, i) => {
                const n = (i * step) % from.length;
                const s = from[n];
                l.fromX = s.x;
                l.fromY = s.y;
                l.glow.tint = l.core.tint = s.tint ?? (n === 0 ? WHITE : GOLD);
            });
        },
        /** @param {number} dt @param {{ width: number, height: number }} view */
        tick(dt, { width, height }) {
            if (t === null) return;
            t += dt;
            const cx = Math.round(Math.min(width * F.x, width - (SIZE.w / 2) * F.cell - 20));
            const cy = Math.round(height * F.top + (SIZE.h / 2) * F.cell);
            lines.position.set(cx, cy);
            lines.alpha = F.lineAlpha * Math.max(0, Math.min(1, (t - F.lineFromS) / F.lineS));
            lights.forEach((l, i) => {
                const k = Math.max(0, Math.min(1, (t - l.late) / F.flyS));
                const e = 1 - (1 - k) ** 3;
                const sway = (1 - k) * 16 * Math.sin(t * 3 + i);
                l.core.position.set(
                    Math.round(l.fromX + (cx + l.p.x * F.cell - l.fromX) * e + sway),
                    Math.round(l.fromY + (cy + l.p.y * F.cell - l.fromY) * e - Math.sin(k * Math.PI) * F.lift),
                );
                l.glow.position.copyFrom(l.core.position);
                const pop = k >= 1 ? Math.max(0, 1 - (t - l.late - F.flyS) / F.popS) : 0;
                const shimmer = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.9);
                const shown = Math.max(0, Math.min(1, (t - l.late) * 6));
                l.core.scale.set(2 + 1.4 * pop);
                l.glow.scale.set(2 + 1.6 * pop);
                l.core.alpha = shown;
                l.glow.alpha = shown * (0.22 + 0.3 * shimmer + 0.4 * pop);
            });
        },
        dispose() {
            container.removeFromParent();
            container.destroy({ children: true, context: true });
        },
    };
}
