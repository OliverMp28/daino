// Capa `kin` del escenario (T18.7): quien llama a Daino en cada era. El resto de la canción
// no hay nadie. Cómo es, en assets/kin.js; qué hace, en kinPlan.js; cuándo le toca, lo dice la
// partida (systems/farCall.js).
//
// Lleva una luz: es por donde se le reconoce de lejos, y de ella salen las cuatro.

import { Container, Sprite } from 'pixi.js';
import { KIN, kinRows, outlinedRows } from '../../assets/kin.js';
import { artSheet } from '../../assets/pixelart.js';
import { stoneRows } from '../../assets/stone.js';
import { rgbToNumber } from '../../scenes/color.js';
import { createKinWalk } from './kinPlan.js';
import { LAND_CELL } from './landKit.js';

export const POSES = Object.freeze({ a: 'dinoRunA', b: 'dinoRunB', stand: 'dinoRoarA', air: 'dinoJump' });

/** La luz de cada uno, en dos dibujos que se alternan; su pie va donde la sujeta. */
export const LIGHTS = Object.freeze({
    torch: [['..r..', '..rR.', '.rRr.', '.RFR.', 'rRFRr', '.rFr.', '..%..', '..%..', '..%..'], ['.r...', '.Rr..', '.rRr.', '.RFR.', 'rRFRr', '.rFr.', '..%..', '..%..', '..%..']],
    lantern: [['..$..', '.$$$.', '$FQF$', '$FQF$', '$FFF$', '.$$$.'], ['..$..', '.$$$.', '$FFF$', '$FQF$', '$FQF$', '.$$$.']],
    sparkler: [['Q..F..Q', '..F.F..', '.F.Q.F.', 'F.QQQ.F', '.F.Q.F.', '..F.F..', 'F..B..F', '...B...'], ['...Q...', '.F...F.', '..FQF..', 'Q.QQQ.Q', '..FQF..', '.F...F.', '...B...', '...B...']],
    ember: [['..r..', '.rRr.', 'rRFRr', 'rFQFr', '.rRr.'], ['.....', '.rRr.', 'rRQRr', 'rRFRr', '.rrr.']],
});
/** La barca: Marea va de pie dentro. */
const BOAT = Object.freeze([
    '%..............................%%',
    '#%............................%#%',
    '##############################%%.',
    '%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%..',
    '.&%%%%%%%%%%%%%%%%%%%%%%%%%%%&...',
    '..&&&&&&&&&&&&&&&&&&&&&&&&&&.....',
]);
export const HALO = Object.freeze(Array.from({ length: 25 }, (_, y) => Array.from({ length: 25 }, (__, x) => {
    const d = Math.hypot(x - 12, y - 12) / 12.5;
    return d < 0.42 ? 'O' : d < 0.72 ? 'o' : d < 1 ? 'q' : '.';
}).join('')));

/** Dónde lleva la luz: desde el centro y desde los pies, en celdas. */
export const HOLD = Object.freeze({ x: 11, up: 9, boatX: 17, boatUp: 3 });
export const FLICKER_S = 0.14;
/** Lo que se hunde la barca en el agua, lo que se mece y a qué ritmo. */
const BOB = Object.freeze({ up: 3, hz: 0.45 });
export const GLOW = 0xffc46a;
/** Lo que brilla: de día, lo que gana de noche y el fogonazo al oír a Daino. */
const SHINE = Object.freeze({ day: 0.3, night: 0.2, flare: 0.5, flareS: 0.7 });
/** Las chispas que va dejando al correr con él: cuántas, lo que viven y de dónde caen. */
const SPARKS = Object.freeze({ count: 9, everyS: 0.09, lifeS: 0.8, fall: 26 });
/** Lo que tarda en apagarse quien se queda (T21.5). */
export const COLD_S = 1.1;
/** De noche le da su propia luz: se oscurece menos que el paisaje. */
export const NIGHT_TINT = Object.freeze([0.74, 0.76, 0.92]);

/**
 * @param {{ id: string, params: { who: string, footing?: string, over?: string, lift?: number, parallax: number } }} def
 *   `footing`: la capa por la que anda (`over`: y otra de delante, si en ese sitio es más alta);
 *   sin ella, a `lift` unidades (el agua).
 * @param {{ width: number, height: number, groundY: number, still?: boolean, find: (id: string) => { heightAt?: (x: number) => number } | null }} view
 */
export function createKinLayer(def, view) {
    const { who, footing = null, over = null, lift = 0, parallax } = def.params;
    const kin = KIN[who];
    const container = new Container({ label: def.id });
    const art = artSheet(`scene:kin:${who}`, {
        ...Object.fromEntries(Object.entries(POSES).map(([k, pose]) => [k, outlinedRows(kinRows(who, pose))])),
        light0: outlinedRows(LIGHTS[kin.light][0]), light1: outlinedRows(LIGHTS[kin.light][1]),
        boat: outlinedRows(BOAT), halo: HALO, spark: ['$Q', '$$'],
        cold: outlinedRows(stoneRows(kinRows(who, POSES.stand))),
    });
    const make = (tex, ay = 1) => {
        const s = new Sprite(tex);
        s.anchor.set(0.5, ay);
        s.scale.set(LAND_CELL);
        s.alpha = 0;
        container.addChild(s);
        return s;
    };
    const halo = make(art.halo, 0.5);
    halo.scale.set(LAND_CELL * 1.6);
    halo.tint = GLOW;
    halo.blendMode = 'add';
    const body = make(art.a);
    const boat = kin.boat ? make(art.boat) : null;
    /** Él mismo, en gris, por encima: solo si se queda sin luz. */
    const cold = make(art.cold);
    const light = make(art.light0);
    const sparks = Array.from({ length: SPARKS.count }, () => ({ s: make(art.spark, 0.5), t: Infinity, x: 0, y: 0 }));
    let nextSpark = 0;
    let sparkT = 0;
    /** Desde que ha oído a Daino. */
    let heardT = Infinity;
    /** Desde que ha dado su luz; null, la tiene. */
    let coldT = null;

    const halfW = ((kin.boat ? BOAT[0].length : art.a.orig.width) / 2 + 2) * LAND_CELL;
    const walk = createKinWalk(halfW);
    let W = view.width;
    let groundY = view.groundY;
    let night = 0;
    let clock = 0;
    /** La altura del suelo que pisa, sin los escalones del dibujo. */
    let floor = null;
    const at = { x: 0, y: 0 };

    const heightOf = (id, x) => view.find(id)?.heightAt?.(x) ?? lift;
    const snap = (v) => Math.round(v / LAND_CELL) * LAND_CELL;
    function hide() {
        for (const s of container.children) s.alpha = 0;
        for (const p of sparks) p.t = Infinity;
        heardT = Infinity;
        coldT = null;
        floor = null;
    }

    function draw(dt) {
        const { me } = walk;
        if (me.state === 'gone') {
            if (body.alpha !== 0) hide();
            return;
        }
        const ground = footing === null ? lift : Math.max(heightOf(footing, me.x), over === null ? lift : heightOf(over, me.x));
        floor = floor === null ? ground : floor + (ground - floor) * Math.min(1, dt * 9);
        const bob = boat === null || view.still ? 0 : BOB.up * Math.sin(clock * BOB.hz * Math.PI * 2);
        const x = snap(me.x);
        const y = snap(groundY - floor - bob);
        // En la barca no corre: rema el mar. Solo brinca.
        const air = me.hop > 6;
        const pose = air ? 'air' : boat === null && me.moving ? (me.stride < 1 ? 'a' : 'b') : 'stand';
        if (body.texture !== art[pose]) body.texture = art[pose];
        body.scale.x = LAND_CELL * me.face;
        body.position.set(x, snap(y - (boat === null ? 0 : 5 * LAND_CELL) - me.hop) + LAND_CELL);
        if (boat !== null) {
            boat.scale.x = LAND_CELL * me.face;
            boat.position.set(x, y + 2 * LAND_CELL);
        }
        const [dx, up] = boat === null ? [HOLD.x, HOLD.up] : [HOLD.boatX, HOLD.boatUp];
        light.texture = art[Math.floor(clock / FLICKER_S) % 2 === 0 || view.still ? 'light0' : 'light1'];
        light.position.set(x + me.face * dx * LAND_CELL, y - up * LAND_CELL - (boat === null ? snap(me.hop) : 0));
        at.x = light.x;
        at.y = light.y - 5 * LAND_CELL;
        halo.position.set(at.x, at.y);
        body.alpha = light.alpha = 1;
        if (boat !== null) boat.alpha = 1;
        cold.scale.x = body.scale.x;
        cold.position.copyFrom(body.position);
        cold.alpha = coldT === null ? 0 : Math.min(1, coldT / COLD_S);
        if (coldT !== null) {
            light.alpha = 0;
            halo.alpha = Math.max(0, 0.5 * (1 - coldT / 0.4));
            return;
        }
        const flare = Math.max(0, 1 - heardT / SHINE.flareS);
        halo.alpha = SHINE.day + SHINE.night * night + SHINE.flare * flare;
        halo.scale.set(LAND_CELL * (1.6 + 1.2 * flare));
        if (me.state === 'along' && !view.still) shed(dt);
        for (const p of sparks) {
            p.t += dt;
            const k = p.t / SPARKS.lifeS;
            p.s.alpha = k < 1 ? 1 - k * k : 0;
            if (k < 1) p.s.position.set(snap(p.x), snap(p.y + SPARKS.fall * k * k));
        }
    }

    /** Una chispa más, de su luz. */
    function shed(dt) {
        sparkT += dt;
        if (sparkT < SPARKS.everyS) return;
        sparkT = 0;
        const p = sparks[nextSpark];
        nextSpark = (nextSpark + 1) % sparks.length;
        p.t = 0;
        p.x = at.x + (nextSpark % 3 - 1) * 5;
        p.y = at.y + (nextSpark % 2) * 6;
    }

    return {
        container,
        tick(dt, speed) {
            clock += dt;
            heardT += dt;
            if (coldT !== null) coldT += dt;
            if (walk.me.state === 'gone') return;
            walk.advance(dt, { W, flow: speed * parallax });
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
            const tint = rgbToNumber(NIGHT_TINT.map((c) => 1 + (c - 1) * night));
            body.tint = cold.tint = tint;
            if (boat !== null) boat.tint = tint;
        },
        /** Le toca llamar. */
        call() {
            floor = null;
            walk.call();
        },
        /** De dónde salen las luces ahora mismo; null si aún no se le ve. */
        callSpot: () => (walk.me.state === 'gone' || at.x < 0 ? null : at),
        /** @param {boolean} heard  Se le ha contestado, o ya no va a pasar. @param {boolean} [stays]  Da su luz y se queda. */
        endCall(heard, stays = false) {
            walk.answer(heard, stays);
            if (heard) heardT = 0;
            if (heard && stays) coldT = 0;
        },
        /** Otro intento, u otra era: aquí no ha llamado nadie. */
        clearCall() {
            walk.clear();
            hide();
        },
        answer: () => walk.cheer(),
        prewarm: () => [...container.children],
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}
