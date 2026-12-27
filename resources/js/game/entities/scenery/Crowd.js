// Capa `crowd` del escenario (T21.6): quienes corren por la otra orilla en el último tramo de La
// primera canción, a contraluz y con su polvo. Dónde está cada uno, en crowdPlan.js; cuándo pasa
// cada cosa lo dice game/Finale.js, que habla con ella por `crowd`.
//
// Coste: un sprite por cabeza, dos posturas en una textura por prenda, y unas motas de polvo.
// Hasta que hacen falta no se pinta nada.

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../../assets/pixelart.js';
import { CROWD, createCrowdWalk } from './crowdPlan.js';
import { LAND_CELL } from './landKit.js';
import { farSheet } from './packArt.js';

const HALF_W = 11 * LAND_CELL;
const snap = (v) => Math.round(v / LAND_CELL) * LAND_CELL;
const DUST = Object.freeze({ count: 34, everyS: 0.028, lifeS: 1.1, rise: 26, tint: 0xf2bc90, alpha: 0.5 });
/** Una nube de polvo, punteada hacia el borde. */
const PUFF = Object.freeze(Array.from({ length: 11 }, (_, y) => Array.from({ length: 17 }, (__, x) => {
    const d = Math.hypot((x - 8) / 8.6, (y - 5) / 5.6);
    return d < 0.62 || (d < 1 && (x + y) % 2 === 0) ? 'W' : '.';
}).join('')));

/**
 * @param {{ id: string, params: { footing: string } }} def
 * @param {{ width: number, height: number, groundY: number, still?: boolean, find: (id: string) => { heightAt?: (x: number) => number } | null }} view
 */
export function createCrowdLayer(def, view) {
    const container = new Container({ label: def.id });
    const rows = Array.from({ length: CROWD.rows }, () => container.addChildAt(new Container(), 0));
    const dust = container.addChild(new Container());
    const walk = createCrowdWalk({ halfW: HALF_W });
    const { puff } = artSheet('scene:crowd:dust', { puff: PUFF });
    const puffs = Array.from({ length: DUST.count }, () => {
        const s = new Sprite(puff);
        s.anchor.set(0.5);
        s.tint = DUST.tint;
        s.alpha = 0;
        dust.addChild(s);
        return { s, t: Infinity, x: 0, y: 0 };
    });
    let nodes = [];
    let W = view.width;
    let groundY = view.groundY;
    let clock = 0;
    let dustT = 0;
    let next = 0;

    const floorAt = (x) => view.find(def.params.footing)?.heightAt?.(x) ?? 0;

    function draw(dt) {
        for (const { r, a, b, body } of nodes) {
            if (r.state === 'gone' || r.x < -HALF_W * 2 || r.x > W + HALF_W * 2) {
                if (body.alpha !== 0) body.alpha = 0;
                continue;
            }
            const tex = r.moving && r.stride >= 1 ? b : a;
            if (body.texture !== tex) body.texture = tex;
            body.alpha = 1;
            body.position.set(snap(r.x), snap(groundY - floorAt(r.x) - CROWD.rowUp[r.row]) + LAND_CELL);
        }
        drawDust(dt);
    }

    function drawDust(dt) {
        dustT += dt;
        const { rush } = walk;
        if (rush > 0 && dustT > DUST.everyS / rush) {
            dustT = 0;
            const running = nodes.filter(({ r }) => r.state === 'leaves' && r.v > 120 && r.x > 0 && r.x < W);
            if (running.length > 0) {
                const { r } = running[(next * 7) % running.length];
                Object.assign(puffs[next], { t: 0, x: r.x - 14, y: groundY - floorAt(r.x) - CROWD.rowUp[r.row] - 2 });
                next = (next + 1) % puffs.length;
            }
        }
        for (const p of puffs) {
            if (p.t === Infinity) continue;
            p.t += dt;
            const k = p.t / DUST.lifeS;
            if (k >= 1) {
                p.t = Infinity;
                p.s.alpha = 0;
                continue;
            }
            p.s.alpha = DUST.alpha * (1 - k) ** 1.5;
            p.s.scale.set(LAND_CELL * (0.7 + 1.5 * k));
            p.s.position.set(snap(p.x), snap(p.y - DUST.rise * k));
        }
    }

    const crowd = {
        /** Cuántos son, y qué llevan puesto. @param {number} count @param {ReadonlyArray<string | null>} outfits */
        setCount(count, outfits) {
            for (const n of nodes) n.body.destroy();
            walk.setCount(count);
            const arts = outfits.map(farSheet);
            nodes = walk.crowd.map((r) => {
                const art = arts[(r.i * 7) % arts.length];
                const [a, b] = [art[`a${r.row}`], art[`b${r.row}`]];
                const body = new Sprite(a);
                body.anchor.set(0.5, 1);
                body.scale.set(LAND_CELL);
                body.alpha = 0;
                rows[r.row].addChild(body);
                return { r, a, b, body };
            });
        },
        /** Otro intento: aquí aún no ha pasado nada. */
        reset() {
            walk.reset();
            for (const row of rows) row.alpha = 1;
            draw(0);
        },
        enter() {
            if (view.still) {
                walk.arrange(W);
                draw(0);
            } else walk.enter();
        },
        leave: () => walk.leave(),
        /** Con movimiento reducido, se van donde están. @param {number} k  Lo que se les ve todavía. */
        fade(k) {
            for (const row of rows) row.alpha = k;
        },
        get gone() { return walk.gone; },
    };

    return {
        container,
        crowd,
        /** @param {number} dt @param {number} speed */
        tick(dt, speed) {
            clock += dt;
            walk.advance(dt, { W, flow: speed });
            draw(dt);
        },
        /** Cuánto tiembla el fondo al pasar ellos (Scenery.js). */
        quake() {
            const { rush } = walk;
            return rush === 0 ? 0 : Math.round((CROWD.quake * rush * Math.abs(Math.sin(clock * 21))) / LAND_CELL) * LAND_CELL;
        },
        resize(width, height, ground) {
            W = width;
            groundY = ground;
            draw(0);
        },
        light() {},
        prewarm: () => [...nodes.map((n) => n.body), ...puffs.map((p) => p.s)],
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}
