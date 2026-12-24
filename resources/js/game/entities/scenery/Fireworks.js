// Capa `fireworks` del escenario (T12.3): los fuegos sobre la Ciudad al caer la noche, que
// en su canción es el clímax.
//
// Cada cohete sube y se abre EN EL GOLPE siguiente a tener uno libre; sin música que
// marque el paso, cada poco. Solo son chispas que caen: el cielo no destella. Cuántos y
// cuándo, `FIREWORKS` en cityHours.js. Con reduced motion se ven abiertos, quietos.

import { Container, Particle, ParticleContainer, Rectangle, Sprite } from 'pixi.js';
import { artTexture } from '../../assets/pixelart.js';
import { storyHour, trackAt } from '../../scenes/stories/index.js';
import { FIREWORKS } from './cityHours.js';
import { glowRows } from './fireArt.js';
import { LAND_CELL } from './landKit.js';
import { hash01 } from './ridgeShape.js';

/**
 *   bursts, sparks   Cuántos a la vez y sus chispas; `trail`, los puntos de la estela de cada una.
 *   riseS, lifeS     Lo que sube el cohete y lo que tardan en apagarse las chispas.
 *   speed, gravity   Con qué fuerza se abre y cómo cae, en unidades de mundo.
 *   band             A qué altura se abre, sobre el suelo.
 *   gapS             Lo menos que hay entre dos, con los fuegos a tope y al acabar.
 *   lateS            Sin un golpe en este tiempo, sale igualmente.
 *   glow             La luz que deja alrededor al abrirse, y lo que dura: solo junto a él, no aclara el cielo.
 */
const SHOW = Object.freeze({ bursts: 5, sparks: 46, trail: 5, trailS: 0.034, riseS: 0.5, lifeS: 1.9, speed: 265, gravity: 58, drag: 1.9, band: [330, 505], gapS: [0.42, 1.3], lateS: 0.9, beat: 0.7, glow: { alpha: 0.34, fadeS: 0.9 } });
const COLORS = Object.freeze([[0xff7ab8, 0xffd0e4], [0x6fe4ff, 0xd8f8ff], [0xffd166, 0xfff2c4], [0xb58cff, 0xe6d8ff], [0x7dffcf, 0xdcfff2]]);

/**
 * @param {{ id: string }} def
 * @param {{ width: number, height: number, groundY: number, still?: boolean }} view
 */
export function createFireworksLayer(def, view) {
    const container = new Container({ label: def.id });
    let W = view.width;
    let H = view.height;
    let groundY = view.groundY;
    const box = new ParticleContainer({
        boundsArea: new Rectangle(0, 0, W, H),
        dynamicProperties: { position: true, scale: false, rotation: false, color: true },
    });
    container.addChild(box);
    container.renderable = false;
    const tex = artTexture('scene:ember', ['O']);
    const halo = artTexture('scene:fireGlow', glowRows(56));
    const shows = Array.from({ length: SHOW.bursts }, () => {
        const light = new Sprite(halo);
        light.anchor.set(0.5);
        light.scale.set(LAND_CELL);
        light.alpha = 0;
        light.blendMode = 'add';
        container.addChildAt(light, 0);
        return {
            t: Infinity, x: 0, up: 0, light,
            sparks: Array.from({ length: SHOW.sparks }, () => ({
                vx: 0, vy: 0,
                // La chispa y su estela: la cabeza, el doble de gorda.
                dots: Array.from({ length: SHOW.trail }, (_, j) => {
                    const size = LAND_CELL * (j < 2 ? 2 : 1);
                    const p = new Particle({ texture: tex, x: 0, y: 0, scaleX: size, scaleY: size, alpha: 0 });
                    box.addParticle(p);
                    return p;
                }),
            })),
        };
    });
    const dark = (b) => { for (const s of b.sparks) for (const p of s.dots) p.alpha = 0; b.light.alpha = 0; };
    let amount = 0;
    let wait = 0;
    let since = 0;
    let seq = 0;
    let beat = 0;
    let seen = true;

    function launch(b) {
        const k = seq++;
        b.t = 0;
        b.x = W * (0.12 + 0.8 * hash01(k, 91));
        b.up = SHOW.band[0] + (SHOW.band[1] - SHOW.band[0]) * hash01(k, 92);
        const [tint, bright] = COLORS[k % COLORS.length];
        const force = SHOW.speed * (0.75 + 0.45 * hash01(k, 93));
        b.light.tint = tint;
        b.light.position.set(Math.round(b.x), Math.round(groundY - b.up));
        b.sparks.forEach((s, i) => {
            const a = ((i + hash01(k * 37 + i, 94) * 0.7) / SHOW.sparks) * Math.PI * 2;
            // Dos coronas, la de dentro más clara.
            const v = force * (i % 3 === 0 ? 0.55 : 0.92 + 0.12 * hash01(k * 37 + i, 95));
            s.vx = Math.cos(a) * v;
            s.vy = Math.sin(a) * v;
            s.dots.forEach((p, j) => { p.tint = i % 3 === 0 ? bright : tint; });
        });
    }

    function draw(b) {
        const y0 = groundY - b.up;
        const t = b.t - SHOW.riseS;
        if (t < 0) {
            // El cohete: unas pocas chispas en fila, que suben frenando.
            const k = b.t / SHOW.riseS;
            const rise = (1 - (1 - k) ** 2) * (b.up - 90);
            b.sparks.forEach((s, i) => s.dots.forEach((p, j) => {
                p.alpha = j === 0 && i < 6 ? (0.9 - i * 0.15) * (1 - k * 0.4) : 0;
                p.x = Math.round(b.x);
                p.y = groundY - 90 - rise + i * 7;
            }));
            return;
        }
        const k = Math.min(1, t / SHOW.lifeS);
        // Frenan con el aire y caen.
        for (let j = 0; j < SHOW.trail; j++) {
            const tj = Math.max(0, t - j * SHOW.trailS * (1 + t));
            const reach = (1 - Math.exp(-SHOW.drag * tj)) / SHOW.drag;
            b.sparks.forEach((s, i) => {
                const p = s.dots[j];
                p.x = Math.round((b.x + s.vx * reach) / LAND_CELL) * LAND_CELL;
                p.y = Math.round((y0 + s.vy * reach + SHOW.gravity * tj * tj * 0.5) / LAND_CELL) * LAND_CELL;
                // Al final parpadean una a una, como las de verdad.
                const twinkle = k > 0.5 && hash01(i + Math.floor(t * 12) * 7, 96) < 0.4 ? 0.3 : 1;
                p.alpha = (1 - k ** 1.8) * (1 - j * 0.17) * twinkle;
            });
        }
        b.light.alpha = SHOW.glow.alpha * Math.max(0, 1 - t / SHOW.glow.fadeS) ** 1.5;
    }

    return {
        container,
        tick(dt) {
            if (amount <= 0 && shows.every((b) => b.t === Infinity)) {
                if (container.renderable) container.renderable = false;
                return;
            }
            container.renderable = seen;
            if (view.still === true) return;
            wait -= dt;
            since += dt;
            if (amount > 0 && wait <= 0 && (beat > SHOW.beat || since > SHOW.lateS)) {
                const free = shows.find((b) => b.t === Infinity);
                if (free) {
                    launch(free);
                    since = 0;
                    wait = SHOW.gapS[1] + (SHOW.gapS[0] - SHOW.gapS[1]) * amount;
                }
            }
            for (const b of shows) {
                if (b.t === Infinity) continue;
                b.t += dt;
                draw(b);
                if (b.t > SHOW.riseS + SHOW.lifeS) {
                    dark(b);
                    b.t = Infinity;
                }
            }
            box.update();
        },
        resize(width, height, ground) {
            W = width;
            H = height;
            groundY = ground;
            box.boundsArea = new Rectangle(0, 0, W, H);
        },
        /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
        light(state) {
            amount = trackAt(FIREWORKS, storyHour(state.hour));
            if (view.still !== true) return;
            shows.slice(0, 3).forEach((b, i) => {
                if (b.t === Infinity) launch(b);
                b.t = SHOW.riseS + 0.5 + i * 0.12;
                draw(b);
                if (amount <= 0) dark(b);
            });
            box.update();
        },
        /** Uno más para quien va clavando la canción (T15.3), también antes de los fuegos. */
        answer() {
            const free = view.still === true ? undefined : shows.find((b) => b.t === Infinity);
            if (free) launch(free);
        },
        setFx(fx) {
            beat = fx.signals.playing ? fx.signals.beat.world : 0;
        },
        setVisible(id, on) {
            if (id === def.id) seen = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}
