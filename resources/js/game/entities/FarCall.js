// Las cuatro luces de la llamada (T18, doc 14). Cuándo y si se le contesta lo dice
// systems/farCall.js; aquí salen de quien llama, se quedan en el cielo y se llenan.
//
//   llega       cada una sube desde quien llama a su sitio, en su golpe: grave, abajo; aguda, arriba;
//   espera      con las cuatro puestas quedan huecas, y laten;
//   contestada  se llena de oro con cada golpe tuyo, y se vacían si se te va uno;
//   se va       contestada entera, vuelan hasta el Dino; si no, se apagan donde están.
//
// Por encima de la franja donde se juega y detrás de todo lo que se juega. Unos pocos
// sprites de una misma hoja, y nada que pintar el resto de la canción.

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../assets/pixelart.js';
import { CALL } from '../audio/motif.js';
import { DINO_SIZE, PIXEL_SCALE } from '../config.js';

const ART = Object.freeze({
    /** Llena, hueca y el punto que las une. */
    full: Object.freeze(['..KKK..', '.KWWWK.', 'KWWWWWK', 'KWWWWWK', 'KWWWWWK', '.KWWWK.', '..KKK..']),
    ring: Object.freeze(['..KKK..', '.KWWWK.', 'KWKKKWK', 'KWK.KWK', 'KWKKKWK', '.KWWWK.', '..KKK..']),
    dot: Object.freeze(['KKK', 'KWK', 'KKK']),
    glow: Object.freeze(['....WWWWW....', '..WWWWWWWWW..', '.WWWWWWWWWWW.', '.WWWWWWWWWWW.', 'WWWWWWWWWWWWW', 'WWWWWWWWWWWWW', 'WWWWWWWWWWWWW', 'WWWWWWWWWWWWW', 'WWWWWWWWWWWWW', '.WWWWWWWWWWW.', '.WWWWWWWWWWW.', '..WWWWWWWWW..', '....WWWWW....']),
});
const PALE = 0xe9f1ff;
const GOLD = 0xffd24a;
/** Dónde se quedan: en fracción del ancho y del alto de la vista, y unidades por semitono. */
const SKY = Object.freeze({ x: 0.45, gap: 0.085, y: 0.5, step: 7 });
/** Puntos entre una luz y la siguiente. */
const LINKS = 3;
const FLY_S = 0.4;
const POP_S = 0.22;
const HOME = Object.freeze({ lengthS: 0.62, lateS: 0.07 });
const FADE_S = 0.7;

const LOW = Math.min(...CALL);
const ease = (k) => 1 - (1 - k) ** 3;

export function createFarCallView({ still = false } = {}) {
    const container = new Container({ label: 'far-call' });
    const art = artSheet('far-call', ART);
    const make = (name, scale = PIXEL_SCALE) => {
        const s = new Sprite(art[name]);
        s.anchor.set(0.5);
        s.scale.set(scale);
        s.alpha = 0;
        container.addChild(s);
        return s;
    };
    const links = CALL.slice(1).map(() => Array.from({ length: LINKS }, () => make('dot')));
    const lights = CALL.map(() => {
        const glow = make('glow');
        glow.blendMode = 'add';
        return { glow, light: make('full'), x: 0, y: 0, fromX: 0, fromY: 0, bornT: 0, popT: -1, gold: false };
    });
    /** De dónde salen, y en qué están. */
    const from = { x: 0, y: 0 };
    let state = 'gone';
    let t = 0;
    let shown = 0;
    let gold = 0;
    /** Dónde estaba el Dino al contestarla entera. */
    const to = { x: 0, y: 0 };

    const spotX = (i, W) => W * (SKY.x + SKY.gap * i);
    const spotY = (i, H, groundY) => groundY - H * SKY.y - (CALL[i] - LOW) * SKY.step;
    const hide = () => {
        for (const { glow, light } of lights) glow.alpha = light.alpha = 0;
        for (const s of links.flat()) s.alpha = 0;
        state = 'gone';
        shown = gold = 0;
    };

    return {
        container,
        /** Empieza una llamada. @param {{ x: number, y: number } | null} spot  Quien llama, si se le ve. */
        begin(spot, { width, height, groundY }) {
            hide();
            state = 'here';
            t = 0;
            from.x = spot?.x ?? width * 0.6;
            from.y = spot?.y ?? groundY - height * 0.2;
        },
        /** Se enciende la siguiente. @param {{ x: number, y: number } | null} [spot]  Dónde está ahora quien llama. */
        note(spot = null) {
            if (state !== 'here' || shown >= lights.length) return;
            const l = lights[shown++];
            l.fromX = spot?.x ?? from.x;
            l.fromY = spot?.y ?? from.y;
            l.bornT = t;
            l.popT = t + (still ? 0 : FLY_S);
            l.gold = false;
        },
        /** Las que llevas contestadas. */
        answered(n) {
            if (state !== 'here' || n === gold) return;
            lights.forEach((l, i) => {
                if (i < n && !l.gold) l.popT = t;
                l.gold = i < n;
            });
            gold = n;
        },
        /** Contestada entera: se van con él. */
        take(dino) {
            if (state !== 'here') return;
            state = 'home';
            t = 0;
            to.x = dino.x + DINO_SIZE.w / 2;
            to.y = dino.y + DINO_SIZE.h * 0.4;
        },
        /** Nadie ha contestado. */
        fade() {
            if (state !== 'here') return;
            state = 'fading';
            t = 0;
        },
        get active() { return state !== 'gone'; },

        /** @param {number} dt @param {{ width: number, height: number, groundY: number, phase: number }} view  `phase`: por dónde va el pulso. */
        tick(dt, { width, height, groundY, phase }) {
            if (state === 'gone') return;
            t += dt;
            if ((state === 'fading' && t > FADE_S) || (state === 'home' && t > HOME.lengthS + HOME.lateS * lights.length)) {
                hide();
                return;
            }
            const beat = still ? 0 : (1 - phase) ** 2;
            const waiting = shown === lights.length;
            const gone = state === 'fading' ? t / FADE_S : 0;
            lights.forEach((l, i) => {
                if (i >= shown) return;
                const sx = spotX(i, width);
                const sy = spotY(i, height, groundY);
                const flown = still ? 1 : Math.min(1, (state === 'here' ? t - l.bornT : FLY_S) / FLY_S);
                l.x = l.fromX + (sx - l.fromX) * ease(flown);
                l.y = l.fromY + (sy - l.fromY) * ease(flown);
                let alpha = 1 - gone;
                let size = 1;
                if (state === 'home') {
                    const k = Math.min(1, Math.max(0, (t - i * HOME.lateS) / HOME.lengthS));
                    if (!still) {
                        l.x += (to.x - l.x) * k ** 2;
                        l.y += (to.y - l.y) * k ** 2;
                    }
                    size = 1 - 0.5 * k;
                    alpha = k < 1 ? 1 : 0;
                }
                const pop = state === 'here' && t >= l.popT ? Math.max(0, 1 - (t - l.popT) / POP_S) : 0;
                const full = l.gold || !waiting || t < l.popT + POP_S;
                const tex = art[full ? 'full' : 'ring'];
                if (l.light.texture !== tex) l.light.texture = tex;
                l.light.tint = l.glow.tint = l.gold ? GOLD : PALE;
                l.light.position.set(Math.round(l.x), Math.round(l.y + 10 * gone));
                l.light.scale.set(PIXEL_SCALE * size * (1 + 0.45 * pop));
                l.light.alpha = alpha;
                l.glow.position.copyFrom(l.light.position);
                l.glow.scale.set(PIXEL_SCALE * size * (1 + 0.5 * pop));
                l.glow.alpha = alpha * (l.gold ? 0.2 : 0.07 + 0.1 * beat) + 0.24 * pop * alpha;
            });
            links.forEach((dots, i) => {
                const on = state === 'here' && i + 1 < shown && t >= lights[i + 1].popT ? 1 : state === 'fading' ? 1 - gone : 0;
                const [a, b] = [lights[i], lights[i + 1]];
                dots.forEach((s, k) => {
                    const f = (k + 1) / (LINKS + 1);
                    s.position.set(Math.round(a.x + (b.x - a.x) * f), Math.round(a.y + (b.y - a.y) * f + 10 * gone));
                    s.tint = a.gold && b.gold ? GOLD : PALE;
                    s.alpha = 0.75 * on;
                });
            });
        },
        dispose() {
            container.removeFromParent();
            container.destroy({ children: true });
        },
    };
}
