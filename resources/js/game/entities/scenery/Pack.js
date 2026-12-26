// Capa `pack` del escenario (T21.5): quienes corren al lado de Daino por su mismo suelo, a su
// mismo tamaño, y el fuego al que llegan. Dónde está cada uno, en packPlan.js; cuándo pasa cada
// cosa lo dice game/Finale.js, que habla con ella por `pack`.
//
// Va por delante del suelo y detrás de todo lo que se juega.
//
// Coste: un sprite por cabeza con sus posturas en una sola textura, y unas pocas chispas. Hasta
// que hacen falta no se pinta nada.

import { Container, Sprite } from 'pixi.js';
import { PIXEL_SCALE } from '../../config.js';
import { KIN, KIN_LIGHT, kinRows, outlinedRows } from '../../assets/kin.js';
import { dressedRows } from '../../assets/outfits.js';
import { OUTLINE_INK } from '../../assets/palette.js';
import { artSheet, outlinedTexture, packTextures } from '../../assets/pixelart.js';
import { SPRITES } from '../../assets/sprites.js';
import { stoneRows } from '../../assets/stone.js';
import { rgbToNumber } from '../../scenes/color.js';
import { FIRE_FRAMES } from './hearthArt.js';
import { FLICKER_S, GLOW, HALO, HOLD, LIGHTS, NIGHT_TINT } from './Kin.js';
import { PACK, campAt, createPackWalk } from './packPlan.js';

const POSES = Object.freeze({ a: 'dinoRunA', b: 'dinoRunB', air: 'dinoJump', sit: 'dinoSit', sing: 'dinoRoarA' });
const HALF_W = 13 * PIXEL_SCALE;
/** Los de atrás, más apagados: se ve a quién hay que ver. */
const ROW_TINT = Object.freeze([[1, 1, 1], [0.84, 0.88, 0.96], [0.66, 0.72, 0.86]]);
/** Lo que brilla la luz de cada uno: de noche, de día, y al cantar. */
const SHINE = Object.freeze({ night: 0.4, day: 0.16, sing: 0.42, size: 0.8 });
/** Las celdas del fuego son más grandes: se tiene que ver desde lejos. */
const FIRE = Object.freeze({ cell: 7, frameS: 0.13, day: 0.42, night: 0.62, cold: ['..%..%..', '.&%%%%&.', 'uuuuuuuu'] });
/** Su resplandor, punteado como el del volcán: con pocas celdas grandes se veía una caja. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const FIRE_HALO = Object.freeze(Array.from({ length: 81 }, (_, y) => Array.from({ length: 81 }, (__, x) => {
    const v = Math.max(0, 1 - Math.hypot(x - 40, y - 40) / 40.5) ** 1.4 * 3 + (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 - 0.5;
    return v < 0.5 ? '.' : v < 1.5 ? 'q' : v < 2.5 ? 'o' : 'O';
}).join('')));
const EMBERS = Object.freeze({ count: 14, everyS: 0.16, lifeS: 1.7, rise: 150, drift: 26 });

const sheets = new Map();
/** Las posturas de un Dino con su color y su ropa, de carne y de piedra, en una textura. */
function lookSheet({ skin, outfit }) {
    const key = `${skin}/${outfit ?? ''}`;
    if (!sheets.has(key)) {
        const drawn = Object.entries(POSES).flatMap(([k, pose]) => {
            const rows = dressedRows(pose, SPRITES[pose], outfit);
            return [
                [k, outlinedTexture(`${pose}/${outfit ?? ''}`, rows, OUTLINE_INK, skin)],
                [`${k}Stone`, outlinedTexture(`stone:${pose}/${outfit ?? ''}`, stoneRows(rows), OUTLINE_INK)],
            ];
        });
        sheets.set(key, packTextures(Object.fromEntries(drawn)));
    }
    return sheets.get(key);
}
const kinSheet = (who) => artSheet(`scene:pack:${who}`, {
    ...Object.fromEntries(Object.entries(POSES).flatMap(([k, pose]) => {
        const rows = kinRows(who, pose);
        return [[k, outlinedRows(rows)], [`${k}Stone`, outlinedRows(stoneRows(rows))]];
    })),
    light0: outlinedRows(LIGHTS[KIN[who].light][0]), light1: outlinedRows(LIGHTS[KIN[who].light][1]), halo: HALO,
});

/**
 * @param {{ id: string, params: { who: ReadonlyArray<string> } }} def  Los cuatro, en su orden.
 * @param {{ width: number, height: number, groundY: number, still?: boolean }} view
 */
export function createPackLayer(def, view) {
    const { who } = def.params;
    const container = new Container({ label: def.id });
    const rows = Array.from({ length: PACK.rows }, () => container.addChildAt(new Container(), 0));
    const camp = new Container();
    container.addChildAt(camp, PACK.rows - 1);
    const make = (parent, tex, ay = 1, scale = PIXEL_SCALE) => {
        const s = new Sprite(tex);
        s.anchor.set(0.5, ay);
        s.scale.set(scale);
        s.alpha = 0;
        parent.addChild(s);
        return s;
    };
    const walk = createPackWalk({ who, halfW: HALF_W });

    // El fuego.
    const fireArt = artSheet('scene:pack:fire', { halo: FIRE_HALO, cold: outlinedRows(FIRE.cold), ember: ['$$', '$$'], ...Object.fromEntries(FIRE_FRAMES.map((f, i) => [`fire${i}`, outlinedRows(f)])) });
    const fireGlow = make(camp, fireArt.halo, 0.5);
    fireGlow.tint = GLOW;
    fireGlow.blendMode = 'add';
    const embers = Array.from({ length: EMBERS.count }, () => ({ s: make(camp, fireArt.ember, 0.5, 3), t: Infinity, x: 0 }));
    const fire = make(camp, fireArt.cold, 1, FIRE.cell);
    let burning = 0;
    let lit = false;
    let nextEmber = 0;
    let emberT = 0;

    const nodeOf = (r, art) => {
        const row = rows[r.row];
        const halo = r.kind === 'friend' ? make(row, art.halo, 0.5) : null;
        if (halo !== null) {
            halo.tint = GLOW;
            halo.blendMode = 'add';
        }
        return { r, art, halo, body: make(row, art.a), light: r.kind === 'friend' ? make(row, art.light0) : null, flash: 0 };
    };
    const friends = walk.friends.map((r) => nodeOf(r, kinSheet(r.who)));
    let mine = [];
    let seated = [];
    let W = view.width;
    let groundY = view.groundY;
    let clock = 0;
    let night = 0;
    /** Todos de gris y el fuego apagado: así se para el mundo con movimiento reducido. */
    let ashen = false;
    let tints = [0xffffff, 0xffffff, 0xffffff];

    const all = () => [...friends, ...mine, ...seated];
    const poseOf = (r) => (r.state === 'thrown' || r.hop > 8 ? 'air' : r.sings ? 'sing' : r.sat ? 'sit' : r.moving ? (r.stride < 1 ? 'a' : 'b') : 'a');

    function hide(node) {
        if (node.body.alpha === 0) return;
        node.body.alpha = 0;
        if (node.halo !== null) node.halo.alpha = node.light.alpha = 0;
    }

    function draw(dt) {
        for (const node of all()) {
            const { r, art, body, halo, light } = node;
            if (r.state === 'gone' || r.x < -120 || r.x > W + 120) {
                hide(node);
                continue;
            }
            const tex = art[`${poseOf(r)}${r.warm && !ashen ? '' : 'Stone'}`];
            if (body.texture !== tex) body.texture = tex;
            const up = r.y + r.hop + (r.state === 'thrown' ? 0 : PACK.rowUp[r.row]);
            const spun = r.spin !== 0;
            body.anchor.set(0.5, spun ? 0.5 : 1);
            body.rotation = spun && !view.still ? r.spin : 0;
            body.scale.x = PIXEL_SCALE * r.face;
            const x = Math.round(r.x);
            const y = Math.round(groundY - up) + (r.kind === 'friend' ? PIXEL_SCALE : 0);
            body.position.set(x, spun ? y - 42 : y);
            // Por el aire se le tiene que ver: el gris, a plena luz.
            body.tint = r.state === 'thrown' ? 0xffffff : tints[r.row];
            body.alpha = 1;
            if (halo === null) continue;
            const on = r.warm && !spun && !ashen ? 1 : 0;
            node.flash = view.still ? 0 : Math.max(0, node.flash - dt / 0.5);
            light.alpha = on;
            halo.alpha = on * (SHINE.day + (SHINE.night - SHINE.day) * night + SHINE.sing * node.flash);
            if (on === 0) continue;
            light.texture = art[Math.floor(clock / FLICKER_S + r.i) % 2 === 0 || view.still ? 'light0' : 'light1'];
            const low = poseOf(r) === 'sit' ? 3 : 0;
            light.position.set(x + r.face * HOLD.x * PIXEL_SCALE, y - PIXEL_SCALE - (HOLD.up - low) * PIXEL_SCALE);
            halo.position.set(light.x, light.y - 5 * PIXEL_SCALE);
            halo.scale.set(PIXEL_SCALE * (SHINE.size + 0.5 * node.flash));
        }
        drawFire(dt);
    }

    function drawFire(dt) {
        const { left } = walk;
        const x = left === null ? Infinity : campAt(W) + left;
        if (x > W + 160) {
            if (fire.alpha !== 0) for (const s of camp.children) s.alpha = 0;
            return;
        }
        const goal = lit && !ashen ? 1 : 0;
        burning = view.still ? goal : burning + (goal - burning) * Math.min(1, dt * 5);
        fire.alpha = 1;
        const tex = fireArt[burning < 0.12 ? 'cold' : `fire${view.still ? 0 : Math.floor(clock / FIRE.frameS) % FIRE_FRAMES.length}`];
        if (fire.texture !== tex) fire.texture = tex;
        fire.scale.set(FIRE.cell, FIRE.cell * (burning < 0.12 ? 1 : 0.5 + 0.5 * burning));
        fire.position.set(Math.round(x), groundY + FIRE.cell);
        const breath = view.still ? 0 : 0.06 * Math.sin(clock * 5.3) + 0.04 * Math.sin(clock * 11.7);
        fireGlow.alpha = burning * (FIRE.day + (FIRE.night - FIRE.day) * night) * (1 + breath * 2);
        fireGlow.scale.set(PIXEL_SCALE * (1 + breath));
        fireGlow.position.set(fire.x, groundY - 5 * FIRE.cell);
        emberT += dt;
        if (burning > 0.5 && !view.still && emberT > EMBERS.everyS) {
            emberT = 0;
            nextEmber = (nextEmber + 1) % embers.length;
            embers[nextEmber].t = 0;
            embers[nextEmber].x = ((nextEmber * 5) % 9 - 4) * 5;
        }
        for (const e of embers) {
            e.t += dt;
            const k = e.t / EMBERS.lifeS;
            e.s.alpha = k < 1 ? 1 - k * k : 0;
            if (k < 1) e.s.position.set(Math.round(fire.x + e.x + EMBERS.drift * Math.sin(k * 5 + e.x)), Math.round(groundY - 6 * FIRE.cell - EMBERS.rise * k));
        }
    }

    const seat = (list, looks) => {
        for (const n of list) n.body.destroy();
        return (r) => r.map((m, i) => {
            const node = nodeOf(m, lookSheet(looks[i % looks.length]));
            node.body.tint = tints[m.row];
            return node;
        });
    };

    const pack = {
        /** Otro intento: aquí aún no ha pasado nada. */
        reset() {
            walk.reset();
            lit = false;
            burning = 0;
            for (const n of friends) n.flash = 0;
            draw(0);
        },
        /** Cuántos salen además de los cuatro, y cómo son. @param {number} count @param {Array<{ skin: string, outfit: string | null }>} looks */
        setMine(count, looks) {
            walk.setMine(count);
            mine = seat(mine, looks)(walk.mine);
        },
        /** Uno más. @param {string | null} who  Uno de los cuatro; null, el siguiente. */
        free: (who, from) => walk.free(who, from),
        settle: (o) => walk.settle(W, o),
        warm: (r) => walk.warm(r),
        arrange() {
            walk.arrange(W);
            draw(0);
        },
        /** Con el mundo detenido, solo se mueven ellos. */
        tick(dt) {
            walk.advance(dt, { W, flow: 0 });
            draw(0);
        },
        /** Dónde está el pecho de uno de los cuatro, para que su luz lo encuentre. */
        chestOf(name) {
            const { r } = friends.find((n) => n.r.who === name);
            return { x: r.x, y: groundY - r.y - r.hop - 46, r };
        },
        wide: () => walk.wide(),
        nears: (distance) => walk.nears(distance),
        rest: () => walk.rest(),
        rise: () => walk.rise(),
        cheer: (x, hops) => walk.cheer(x, hops),
        /** Canta uno de los cuatro: boca abierta, un brinco y su luz. @param {boolean} on */
        sing(name, on) {
            const node = friends.find((n) => n.r.who === name);
            node.r.sings = on;
            if (on) walk.hopOne(node.r, 1);
        },
        /** Todos a la vez. */
        singAll(on) {
            for (const n of all()) n.r.sings = on;
        },
        /** La cabeza de cada uno, los cuatro primero y cada uno con su color. @param {{ x: number, y: number }} first */
        heads(first) {
            const seen = all().filter(({ r }) => r.state !== 'gone' && r.x > -20 && r.x < W + 20);
            return [first, ...seen.map(({ r }) => ({ x: r.x + r.face * 20, y: groundY - PACK.rowUp[r.row] - 78, ...(r.kind === 'friend' ? { tint: KIN_LIGHT[r.who] } : {}) }))];
        },
        flash(name) {
            for (const n of friends) if (name === undefined || n.r.who === name) n.flash = 1;
        },
        light(on) {
            lit = on;
        },
        /** Dónde arde, en unidades de mundo. */
        fireSpot: () => ({ x: campAt(W), y: groundY - 4 * FIRE.cell }),
        get seated() { return walk.seated.length; },
        get mine() { return walk.mine.length; },
        get place() { return walk.place; },
    };

    return {
        container,
        pack,
        tick(dt, speed) {
            clock += dt;
            walk.advance(dt, { W, flow: speed });
            draw(dt);
        },
        resize(width, height, ground) {
            W = width;
            groundY = ground;
            draw(0);
        },
        /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
        light(state) {
            night = state.night;
            tints = ROW_TINT.map((row) => rgbToNumber(NIGHT_TINT.map((c, i) => row[i] * (1 + (c - 1) * night))));
            for (const { body, r } of all()) body.tint = tints[r.row];
        },
        /** Quienes habían llegado antes que tú: ya están sentados al fuego. @param {Array<{ skin: string, outfit: string | null }>} list */
        setArrivals(list) {
            walk.setSeated(list.length);
            seated = seat(seated, list.length > 0 ? list : [{ skin: 'classic', outfit: null }])(walk.seated);
        },
        prewarm: () => [...camp.children, ...all().flatMap((n) => [n.body, n.halo, n.light].filter(Boolean))],
        setAshen(on) {
            ashen = on;
            draw(0);
        },
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}
