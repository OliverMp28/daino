// Los fósiles de un nivel, tal como se ven (T14.1). Dónde están y qué los coge lo dice
// systems/fossils.js; aquí se mecen en su sitio, saltan al cogerlos y se rompen con su
// muro si no se dio en el golpe.
//
// Brillan como una moneda, con la canción: en cada pulso cambian los rayos y se enciende
// el halo, y uno de cada dos los cruza un reflejo. Es lo que dice que se cogen y no se
// esquivan. El que ya se tenía de otra partida sale apagado y sin brillo.
//
// Coste: un puñado de sprites pequeños que se enseñan y se esconden con `alpha` (no rehacen
// la lista de dibujo) y cambian a otro trozo de la misma hoja, y sin nada que pintar
// fuera de los segundos en que están en pantalla.

import { Container, Sprite } from 'pixi.js';
import { DINO_X, DINO_SIZE, PIXEL_SCALE } from '../config.js';
import { GLINT_STEPS, shineDrawings } from '../assets/fossilArt.js';
import { artSheet, getTexture } from '../assets/pixelart.js';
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
/** El brillo. Los halos (dentro, fuera) suman luz: `rest` entre golpes y `beat` de más en él. */
const SHINE = Object.freeze({ rest: Object.freeze([0.26, 0.08]), beat: Object.freeze([0.2, 0.22]), glintS: 0.42 });

/**
 * @param {object} cfg
 * @param {import('../systems/fossils.js').Fossil[]} cfg.fossils
 * @param {number} cfg.had    Máscara de los que ya se tenían.
 * @param {{ distanceAt: (t: number) => number }} cfg.speed
 * @param {Container} cfg.layer  La capa del juego: se ponen delante de los obstáculos.
 * @param {boolean} [cfg.reducedMotion]
 */
export function createFossils({ fossils, had, speed, layer, reducedMotion = false }) {
    const art = artSheet('fossils', shineDrawings());
    const items = fossils.map((f) => {
        const node = new Container({ label: `fossil${f.id}` });
        const part = (texture) => {
            const s = new Sprite(texture);
            s.anchor.set(0.5);
            s.scale.set(PIXEL_SCALE);
            node.addChild(s);
            return s;
        };
        const owned = (had & (1 << f.id)) !== 0;
        const niche = f.how === 'wall' ? part(getTexture('fossilNiche')) : null;
        if (niche) niche.alpha = NICHE_ALPHA;
        const halos = owned ? [] : [part(art.halo1), part(art.halo0)];
        for (const halo of halos) halo.blendMode = 'add';
        const rays = owned ? null : part(art.rays0);
        const sprite = part(art[`fossil${f.id}`]);
        node.alpha = 0;
        layer.addChild(node);
        return { f, node, niche, halos, rays, sprite, crossD: speed.distanceAt(f.cross), owned, state: 'there', t: 0, shown: false };
    });
    /** Pulsos que han pasado: los rayos cambian en cada uno y el reflejo va en los pares. */
    let beats = 0;
    let lastPhase = 0;

    const xOf = (item, nowD) => DINO_CENTER + item.crossD - nowD + item.f.dx;

    /** El brillo de uno en este instante. */
    function shine({ f, halos, rays, sprite }, phase, periodS) {
        const beat = reducedMotion ? 0 : (1 - phase) ** 2;
        halos[0].alpha = SHINE.rest[1] + SHINE.beat[1] * beat;
        halos[1].alpha = SHINE.rest[0] + SHINE.beat[0] * beat;
        const glintT = reducedMotion || beats % 2 === 1 ? 1 : (phase * periodS) / SHINE.glintS;
        rays.texture = art[reducedMotion || beats % 2 === 0 ? 'rays0' : 'rays1'];
        sprite.texture = art[glintT < 1 ? `fossil${f.id}:${Math.floor(glintT * GLINT_STEPS)}` : `fossil${f.id}`];
    }

    /** Sin brillo: se ha roto con su muro. */
    function dull({ f, halos, rays, sprite }) {
        for (const halo of halos) halo.alpha = 0;
        if (rays) rays.alpha = 0;
        sprite.texture = art[`fossil${f.id}`];
    }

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
            dull(item);
            return null;
        },

        /** @param {{ phase: number, periodS: number }} [view.beat]  El pulso de la canción (systems/beatClock.js). */
        tick(songTime, dt, { width, groundY, beat = null }) {
            const nowD = speed.distanceAt(songTime);
            if (beat !== null) {
                if (beat.phase < lastPhase) beats += 1;
                lastPhase = beat.phase;
            }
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
                    if (inView) {
                        alpha = base;
                        if (!item.owned && beat !== null) shine(item, beat.phase, beat.periodS);
                    }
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
