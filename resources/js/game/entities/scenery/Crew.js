// Capa `crew` del escenario (T21.4): quienes corren con Daino en La primera canción. Dónde está
// cada uno y qué hace, en crewPlan.js; cómo son los cuatro, en assets/kin.js. A los invitados, con
// su color y su ropa, los dice `setArrivals`.
//
// Coste: un sprite por cabeza, cada uno con sus posturas en una sola textura (cambiar de
// postura no rehace la lista de dibujo), y la luz de los cuatro.

import { Container, Sprite } from 'pixi.js';
import { KIN, kinRows, outlinedRows } from '../../assets/kin.js';
import { dressedRows } from '../../assets/outfits.js';
import { OUTLINE_INK } from '../../assets/palette.js';
import { artSheet, outlinedTexture, packTextures } from '../../assets/pixelart.js';
import { SPRITES } from '../../assets/sprites.js';
import { rgbToNumber } from '../../scenes/color.js';
import { createCrewWalk } from './crewPlan.js';
import { FLICKER_S, GLOW, HALO, HOLD, LIGHTS, NIGHT_TINT, POSES } from './Kin.js';
import { LAND_CELL } from './landKit.js';

const snap = (v) => Math.round(v / LAND_CELL) * LAND_CELL;
/** Los de más atrás, un poco más arriba. */
const BACK_ROW_PX = 8;
/** Lo que brilla su luz: de noche, y de día. */
const SHINE = Object.freeze({ night: 0.46, day: 0.14, size: 1.15 });

const guestSheets = new Map();
/** Las posturas de un Dino con su color y su ropa, en una textura. */
function guestArt({ skin, outfit }) {
    const key = `${skin}/${outfit ?? ''}`;
    if (!guestSheets.has(key)) {
        guestSheets.set(key, packTextures(Object.fromEntries(Object.entries(POSES).map(([k, pose]) =>
            [k, outlinedTexture(`${pose}/${outfit ?? ''}`, dressedRows(pose, SPRITES[pose], outfit), OUTLINE_INK, skin)]))));
    }
    return guestSheets.get(key);
}

/**
 * @param {{ id: string, params: { footing: string, parallax: number, beats: Array<{ id: string, hour: number }> } }} def
 * @param {{ width: number, height: number, groundY: number, still?: boolean, find: (id: string) => { heightAt?: (x: number) => number } | null }} view
 */
export function createCrewLayer(def, view) {
    const { footing, parallax, beats } = def.params;
    const container = new Container({ label: def.id });
    const back = new Container();
    container.addChild(back);
    const make = (parent, tex, ay = 1) => {
        const s = new Sprite(tex);
        s.anchor.set(0.5, ay);
        s.scale.set(LAND_CELL);
        s.alpha = 0;
        parent.addChild(s);
        return s;
    };
    const halfW = 16 * LAND_CELL;
    const walk = createCrewWalk({ beats, halfW });
    const crew = walk.crew.map((r) => {
        const kin = KIN[r.who];
        // Dos juegos de posturas: sin lo que llevan puesto (0) y con ello (1, desde que tienen luz).
        const art = artSheet(`scene:crew:${r.who}`, {
            ...Object.fromEntries(Object.entries(POSES).map(([k, pose]) => [`${k}0`, outlinedRows(kinRows(r.who, pose, true))])),
            ...Object.fromEntries(Object.entries(POSES).map(([k, pose]) => [`${k}1`, outlinedRows(kinRows(r.who, pose))])),
            light0: outlinedRows(LIGHTS[kin.light][0]), light1: outlinedRows(LIGHTS[kin.light][1]), halo: HALO,
        });
        const halo = make(container, art.halo, 0.5);
        halo.tint = GLOW;
        halo.blendMode = 'add';
        return { r, art, halo, body: make(container, art.a0), light: make(container, art.light0), floor: null };
    });
    /** @type {Array<{ skin: string, outfit: string | null }>} */
    let looks = [];
    let guests = [];
    let W = view.width;
    let groundY = view.groundY;
    let hour = beats[0].hour;
    let clock = 0;
    let night = 0;
    let tint = 0xffffff;
    const spot = { x: 0, y: 0 };

    const poseOf = (r) => (r.hop > 6 ? 'air' : r.moving ? (r.stride < 1 ? 'a' : 'b') : 'stand');

    function place(node, r, texture, dt, up) {
        const ground = view.find(footing)?.heightAt?.(r.x) ?? 0;
        node.floor = node.floor === null ? ground : node.floor + (ground - node.floor) * Math.min(1, dt * 9);
        if (node.body.texture !== texture) node.body.texture = texture;
        node.body.alpha = 1;
        node.body.scale.x = LAND_CELL * r.face;
        node.body.position.set(snap(r.x), snap(groundY - node.floor - up - r.hop) + LAND_CELL);
    }

    function draw(dt) {
        for (const node of crew) {
            const { r, art, halo, light } = node;
            if (r.state === 'gone') {
                if (node.body.alpha !== 0) node.body.alpha = halo.alpha = light.alpha = 0;
                node.floor = null;
                continue;
            }
            place(node, r, art[`${poseOf(r)}${r.lit ? 1 : 0}`], dt, 0);
            light.alpha = r.lit ? 1 : 0;
            halo.alpha = r.lit ? SHINE.day + (SHINE.night - SHINE.day) * night : 0;
            if (!r.lit) continue;
            light.texture = art[Math.floor(clock / FLICKER_S + r.i) % 2 === 0 || view.still ? 'light0' : 'light1'];
            light.position.set(node.body.x + r.face * HOLD.x * LAND_CELL, node.body.y - LAND_CELL - HOLD.up * LAND_CELL);
            halo.position.set(light.x, light.y - 5 * LAND_CELL);
            halo.scale.set(LAND_CELL * SHINE.size);
        }
        for (const node of guests) {
            if (node.r.state === 'gone') {
                if (node.body.alpha !== 0) node.body.alpha = 0;
                node.floor = null;
                continue;
            }
            place(node, node.r, node.art[poseOf(node.r)], dt, node.up);
        }
    }

    function seat() {
        for (const g of guests) g.body.destroy();
        walk.setGuests(looks.length);
        guests = walk.guests.map((r, i) => {
            const far = i % 2 === 1;
            const art = guestArt(looks[i]);
            const body = make(far ? back : container, art.a);
            body.tint = tint;
            return { r, art, body, floor: null, up: far ? BACK_ROW_PX : 0 };
        });
    }

    return {
        container,
        tick(dt, speed) {
            clock += dt;
            walk.advance(hour, dt, { W, flow: speed * parallax, still: view.still === true });
            draw(dt);
        },
        resize(width, height, ground) {
            W = width;
            groundY = ground;
            draw(0);
        },
        /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
        light(state) {
            hour = state.hour;
            night = state.night;
            tint = rgbToNumber(NIGHT_TINT.map((c) => 1 + (c - 1) * night));
            for (const { body } of [...crew, ...guests]) body.tint = tint;
            if (view.still) {
                walk.advance(hour, 0, { W, flow: 0, still: true });
                draw(0);
            }
        },
        /** Quienes han llegado antes que tú hasta aquí. @param {Array<{ skin: string, outfit: string | null }>} list */
        setArrivals(list) {
            looks = list;
            seat();
        },
        setMet: (who) => walk.setMet(who),
        call(who) {
            if (who !== undefined) walk.call(who, W);
        },
        callSpot() {
            const node = crew.find((c) => c.r === walk.caller);
            if (node === undefined || node.light.x < 0 || node.light.x > W || node.light.alpha === 0) return null;
            spot.x = node.light.x;
            spot.y = node.light.y - 5 * LAND_CELL;
            return spot;
        },
        endCall: () => walk.answered(),
        clearCall: () => walk.clear(),
        answer: () => walk.cheer(),
        prewarm: () => [...back.children, ...container.children.filter((c) => c !== back)],
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}
