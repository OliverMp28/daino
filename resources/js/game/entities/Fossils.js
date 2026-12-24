// Los fósiles de un nivel, tal como se ven (T14.1). Dónde están y qué los coge lo dice
// systems/fossils.js; aquí se mecen en su sitio, saltan al cogerlos y se rompen con su
// muro si no se dio en el golpe. El que ya se tenía de otra partida sale apagado.
//
// Coste: seis sprites que se enseñan y se esconden con `alpha` (no rehacen la lista de
// dibujo), y sin nada que pintar fuera de los segundos en que están en pantalla.

import { Container, Sprite } from 'pixi.js';
import { DINO_X, DINO_SIZE, PIXEL_SCALE } from '../config.js';
import { getTexture } from '../assets/pixelart.js';
import { touchesFossil } from '../systems/fossils.js';

const DINO_CENTER = DINO_X + DINO_SIZE.w / 2;
/** Cuánto se mece uno en el aire (unidades de mundo) y cada cuánto (s). */
const BOB = Object.freeze({ px: 5, periodS: 1.4 });
/** Al cogerlo: sube, crece y se va. Al romperse: cae con los trozos de su muro. */
const TAKEN = Object.freeze({ s: 0.45, upPx: 70, grow: 0.7 });
const LOST = Object.freeze({ s: 0.6, gravity: 1700, upPxS: 260 });
/** Opacidad del que ya se tenía. */
const HAD_ALPHA = 0.38;
/** El hueco del muro en el que está metido. */
const NICHE_ALPHA = 0.7;

/**
 * @param {object} cfg
 * @param {import('../systems/fossils.js').Fossil[]} cfg.fossils
 * @param {number} cfg.had    Máscara de los que ya se tenían.
 * @param {{ distanceAt: (t: number) => number }} cfg.speed
 * @param {Container} cfg.layer  La capa del juego: se ponen delante de los obstáculos.
 * @param {boolean} [cfg.reducedMotion]
 */
export function createFossils({ fossils, had, speed, layer, reducedMotion = false }) {
    const items = fossils.map((f) => {
        const node = new Container({ label: `fossil${f.id}` });
        const niche = f.how === 'wall' ? new Sprite(getTexture('fossilNiche')) : null;
        const sprite = new Sprite(getTexture(`fossil${f.id}`));
        for (const s of niche ? [niche, sprite] : [sprite]) {
            s.anchor.set(0.5);
            s.scale.set(PIXEL_SCALE);
            node.addChild(s);
        }
        if (niche) niche.alpha = NICHE_ALPHA;
        node.alpha = 0;
        layer.addChild(node);
        return { f, node, niche, sprite, crossD: speed.distanceAt(f.cross), owned: (had & (1 << f.id)) !== 0, state: 'there', t: 0, shown: false };
    });

    const xOf = (item, nowD) => DINO_CENTER + item.crossD - nowD + item.f.dx;

    return {
        /** Para pintarlos una vez antes de empezar (systems/prewarm.js). */
        nodes: items.map((i) => i.node),

        /**
         * El que toca la caja del Dino en `songTime`, ya cogido, o null.
         * @returns {{ id: number, x: number, y: number, owned: boolean } | null}
         */
        touch(box, songTime, groundY) {
            for (const item of items) {
                if (item.f.how !== 'high' || item.state !== 'there' || Math.abs(item.f.cross - songTime) > 1) continue;
                const x = xOf(item, speed.distanceAt(songTime));
                if (touchesFossil(box, item.f, x, groundY)) return take(item, x, groundY);
            }
            return null;
        },

        /**
         * Se ha roto el muro del golpe `t`. Si tenía uno dentro, sale entero (`clean`) o
         * se hace trizas.
         * @returns {{ id: number, x: number, y: number, owned: boolean } | null}  Solo si sale entero.
         */
        smash(t, songTime, groundY, clean) {
            const item = items.find((i) => i.f.how === 'wall' && i.state === 'there' && Math.abs(i.f.t - t) < 1e-6);
            if (item === undefined) return null;
            if (item.niche) item.niche.alpha = 0;
            if (clean) return take(item, xOf(item, speed.distanceAt(songTime)), groundY);
            item.state = 'lost';
            item.t = 0;
            return null;
        },

        tick(songTime, dt, { width, groundY }) {
            const nowD = speed.distanceAt(songTime);
            for (const item of items) {
                const { f, node, sprite } = item;
                const x = xOf(item, nowD);
                const base = item.owned ? HAD_ALPHA : 1;
                let y = groundY - f.up;
                let alpha = 0;
                if (item.state === 'there') {
                    const inView = x > -80 && x < width + 80;
                    if (inView && !item.shown) {
                        // Delante de lo que haya entrado ya: su muro se crea al asomar.
                        item.shown = true;
                        layer.addChild(node);
                    }
                    if (inView) alpha = base;
                    if (f.how === 'high' && !reducedMotion) y += BOB.px * Math.sin((songTime * 2 * Math.PI) / BOB.periodS);
                } else {
                    const cfg = item.state === 'taken' ? TAKEN : LOST;
                    item.t += dt;
                    const k = Math.min(1, item.t / cfg.s);
                    alpha = base * (1 - k ** 2);
                    if (item.state === 'taken') {
                        // Se queda donde se cogió y sube, en vez de irse con el mundo.
                        node.x = item.x;
                        node.y = item.y - TAKEN.upPx * (1 - (1 - k) ** 2);
                        sprite.scale.set(PIXEL_SCALE * (1 + (reducedMotion ? 0 : TAKEN.grow * k)));
                        node.alpha = alpha;
                        continue;
                    }
                    y += -LOST.upPxS * item.t + (LOST.gravity * item.t ** 2) / 2;
                    sprite.rotation = (Math.PI / 2) * Math.floor(item.t / 0.09);
                }
                node.alpha = alpha;
                node.position.set(x, y);
            }
        },

        dispose() {
            for (const { node } of items) {
                if (node.parent) node.parent.removeChild(node);
                node.destroy({ children: true });
            }
            items.length = 0;
        },
    };

    function take(item, x, groundY) {
        item.state = 'taken';
        item.t = 0;
        item.x = x;
        item.y = groundY - item.f.up;
        return { id: item.f.id, x: item.x, y: item.y, owned: item.owned };
    }
}
