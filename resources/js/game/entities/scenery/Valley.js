// Capa `valley` del escenario (T12.5): un plano de la Prehistoria (Landscape.js con
// VALLEY_LAND). El volcán humea de día, se enciende al atardecer y estalla cuando cae la
// Gran Roca: resplandor, fuente de lava y humo ('volcanoFire'). La lava late con los
// graves. Se carga bajo demanda con la escena.

import { Container, Sprite } from 'pixi.js';
import { artTexture } from '../../assets/pixelart.js';
import { rgbToNumber } from '../../scenes/color.js';
import { trackAt } from '../../scenes/stories/index.js';
import { glowRows, puffRows } from './fireArt.js';
import { LAND_CELL } from './landKit.js';
import { landscapeLayer } from './Landscape.js';
import { airColor } from './landLight.js';
import { hash01 } from './ridgeShape.js';
import { createBeats } from './storyBeats.js';
import { ERUPTION, FALL_BEATS, IMPACT, VALLEY_LAND } from './valleyPlan.js';

const C = LAND_CELL;

/**
 *   smoke     Bocanadas: cuántas, segundos entre una y otra (en calma y estallando), lo
 *             que vive, a qué velocidad sube y cuánto se la lleva el viento.
 *   fountain  Gotas de lava: cuántas, por segundo con el volcán a tope, y su salto.
 *   glow      El resplandor de la boca: su fuerza en calma y estallando.
 *   waiting   Cuánto arde como mucho entre el golpe de la Roca y su onda, y las gotas con
 *             las que revienta al llegarle.
 */
const FIRE = Object.freeze({
    smoke: Object.freeze({ count: 13, everyS: [1.5, 0.52], lifeS: 6.4, rise: 24, wind: 17, alpha: 0.82 }),
    fountain: Object.freeze({ count: 30, perS: 24, from: 0.45, up: [62, 128], side: 34, gravity: 118, lifeS: 1.9 }),
    glow: Object.freeze({ calm: 0.1, full: 0.72, bass: 0.35 }),
    waiting: Object.freeze({ heat: 0.34, burst: 16 }),
});
/** El color de una gota de lava según se enfría. */
const DROP = Object.freeze([0xfff0a8, 0xffb648, 0xff7a2c, 0xc23a24]);

/** @param {{ crater: { x: number, up: number, w: number } }} piece */
function createVolcanoFire({ crater }) {
    const node = new Container({ label: 'volcanoFire' });
    const smokeBox = new Container();
    const glow = new Sprite(artTexture('scene:volcanoGlow', glowRows(46)));
    glow.anchor.set(0.5);
    glow.scale.set(C);
    glow.y = -4;
    glow.tint = 0xff6a2c;
    glow.blendMode = 'add';
    const dropBox = new Container();
    node.addChild(smokeBox, glow, dropBox);

    const puffTex = [5, 8, 11, 14].map((r, i) => artTexture(`scene:puff:${r}`, puffRows(r, 31 + i)));
    const puffs = Array.from({ length: FIRE.smoke.count }, () => {
        const s = new Sprite(puffTex[0]);
        s.anchor.set(0.5);
        s.scale.set(C);
        s.alpha = 0;
        smokeBox.addChild(s);
        return { s, t: Infinity, seed: 0 };
    });
    const dropTex = artTexture('scene:ember', ['O']);
    const drops = Array.from({ length: FIRE.fountain.count }, () => {
        const s = new Sprite(dropTex);
        s.scale.set(C * 2);
        s.alpha = 0;
        dropBox.addChild(s);
        return { s, t: Infinity, vx: 0, vy: 0 };
    });

    const beats = createBeats(FALL_BEATS);
    let hour = null;
    /** Cuánto arde: lo de su hora, pero revienta cuando le llega la onda del golpe. */
    let heat = 0;
    let waiting = false;
    let bass = 0;
    let nextPuff = 0;
    let debt = 0;
    let seq = 0;
    let flicker = 0;
    let still = false;

    const lerp = ([a, b], k) => a + (b - a) * k;

    function puff(p) {
        p.t = 0;
        p.seed = seq++;
    }

    function drawPuff(p) {
        const S = FIRE.smoke;
        const k = p.t / S.lifeS;
        if (k >= 1) {
            if (p.s.alpha !== 0) p.s.alpha = 0;
            return;
        }
        const wobble = (hash01(p.seed, 61) - 0.5) * 16;
        p.s.texture = puffTex[Math.min(3, Math.floor(k * 3.2 + hash01(p.seed, 62) * 0.9 * (0.5 + heat)))];
        p.s.position.set(
            Math.round((wobble * k + S.wind * p.t * (0.5 + k)) / C) * C,
            Math.round((-6 - S.rise * p.t * (1 - 0.35 * k) * (0.85 + 0.35 * heat)) / C) * C,
        );
        p.s.alpha = S.alpha * Math.min(1, k * 9) * Math.min(1, (1 - k) * 1.7) * (0.55 + 0.45 * heat);
    }

    function erupt(d) {
        const F = FIRE.fountain;
        const k = seq++;
        d.t = 0;
        d.vx = (hash01(k, 63) - 0.45) * 2 * F.side;
        d.vy = -lerp(F.up, hash01(k, 64)) * (0.7 + 0.3 * heat);
        d.s.position.set((hash01(k, 65) - 0.5) * crater.w * C * 0.7, -2);
    }

    return {
        node,
        dx: crater.x * C,
        dy: -crater.up * C,
        light(state) {
            hour = state.hour;
            heat = Math.min(trackAt(ERUPTION, hour), waiting ? FIRE.waiting.heat : 1);
            const air = airColor(state);
            // El humo es del color del aire, más oscuro, y se calienta con el volcán.
            const warm = heat * Math.max(0, Math.min(1, (6 - state.elev) / 12));
            const base = 0.62 + 0.2 * Math.max(0, Math.min(1, state.elev / 20));
            const tint = rgbToNumber([air[0] * base + warm * 0.3, air[1] * base + warm * 0.1, air[2] * base + warm * 0.05].map((v) => Math.min(1, v)));
            for (const p of puffs) p.s.tint = tint;
        },
        setFx(fx) {
            bass = fx.levels.ridgePulse * fx.signals.live.bass;
        },
        tick(dt, reduced) {
            if (reduced) {
                // Movimiento reducido: el penacho quieto, sin lava saltando.
                if (!still) puffs.slice(0, 6).forEach((p, i) => { puff(p); p.t = (i + 0.6) * 0.95; drawPuff(p); });
                still = true;
                glow.alpha = lerp([FIRE.glow.calm, FIRE.glow.full], heat);
                return;
            }
            if (hour !== null) {
                beats.advance(hour, dt);
                const before = beats.id === 'fell' && beats.s < IMPACT.reachS;
                if (waiting && !before) {
                    heat = 1;
                    debt = FIRE.waiting.burst;
                }
                waiting = before;
            }
            nextPuff -= dt;
            if (nextPuff <= 0) {
                nextPuff = lerp(FIRE.smoke.everyS, heat) * (0.8 + 0.4 * hash01(seq, 66));
                const free = puffs.find((p) => p.t >= FIRE.smoke.lifeS);
                if (free) puff(free);
            }
            for (const p of puffs) {
                if (p.t >= FIRE.smoke.lifeS) continue;
                p.t += dt;
                drawPuff(p);
            }
            const F = FIRE.fountain;
            const force = Math.max(0, (heat - F.from) / (1 - F.from));
            debt = Math.min(Math.max(4, debt), debt + F.perS * force * (0.7 + 0.6 * bass) * dt);
            for (const d of drops) {
                if (d.t >= F.lifeS) {
                    if (debt < 1) continue;
                    debt--;
                    erupt(d);
                }
                d.t += dt;
                if (d.t >= F.lifeS) {
                    d.s.alpha = 0;
                    continue;
                }
                d.vy += F.gravity * dt;
                d.s.x += d.vx * dt;
                d.s.y += d.vy * dt;
                d.s.tint = DROP[Math.min(3, Math.floor((d.t / F.lifeS) * 4))];
                d.s.alpha = 1;
            }
            flicker += dt * 9;
            const shake = 0.94 + 0.06 * Math.sin(flicker) * Math.sin(flicker * 0.37);
            glow.alpha = lerp([FIRE.glow.calm, FIRE.glow.full], heat) * shake * (1 + FIRE.glow.bass * bass * heat);
        },
    };
}

export const createValleyLayer = landscapeLayer(VALLEY_LAND, { range: { id: 'volcanoFire', create: createVolcanoFire } });
