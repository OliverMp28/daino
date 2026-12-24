// Quienes andan por el fondo de una época (T12): la manada de la Era glacial, los
// dinosaurios de la Prehistoria. Cuentan una historia sin una palabra.
//
// Dónde está cada uno y qué hace lo dice su reparto (`cast`) por la HORA del cielo, que
// pone la estructura de la canción (skyClock.js): cualquier canción cuenta la misma
// historia a su ritmo, y al mover la hora en el panel dev se ve cualquier instante.
//
// Son siluetas con aire de por medio. Van detrás de la costa: aparecen y desaparecen.

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../../assets/pixelart.js';
import { rgbToNumber } from '../../scenes/color.js';
import { storyHour } from '../../scenes/stories/index.js';
import { LAND_CELL } from './landKit.js';
import { breather } from './prepare.js';
import { facingOf } from './facing.js';

/**
 * @typedef {object} Cast
 * @property {string} id
 * @property {string | null} footing   La capa por la que andan (su `heightAt`), si pisan.
 * @property {number} lift      Altura a la que andan si esa capa no está.
 * @property {number} sink      Filas del arte que los pies se hunden.
 * @property {Record<string, readonly [string, string]>} inks  carácter → [parte, tono].
 * @property {(who: string, pose: string) => ReadonlyArray<string>} rows
 * @property {Record<string, number>} stepS     Segundos por fotograma del paso, de cada uno.
 * @property {Record<string, number>} [cycles]  Posturas que también son una animación: cuántos
 *   fotogramas tienen (se dibujan como `postura0`, `postura1`…).
 * @property {Record<string, ReadonlyArray<string>>} poses  Las posturas de cada uno.
 * @property {(state: object) => Record<string, number[]>} colors   Color de cada parte a la hora.
 * @property {Record<string, 1 | -1>} [faces]  Hacia dónde mira el dibujo de cada uno: 1, a la
 *   derecha (lo normal); -1, a la izquierda.
 * @property {Record<string, { pose?: string, hop?: number }>} [greet]  Cómo contesta cada uno a la
 *   racha de quien juega (T15.3): una postura quieta o un brinco. Quien no está, no contesta.
 * @property {ReadonlyArray<{ who: string, phase: number, at: (hour: number, W: number, out: { x: number, pose: string, up: number | null, hop: number }, t?: number, since?: number, nth?: number) => void }>} actors
 *   De atrás adelante. `at` pone dónde está (su borde izquierdo, en unidades) y su postura
 *   (`t`, los segundos que lleva la escena: para lo que va a su paso y no al del cielo, un tren;
 *   `since` y `nth`, los que hace de la última respuesta y cuál fue, para quien solo sale entonces):
 *   'walk' anda por sus cuatro fotogramas y 'run', igual, el doble de deprisa; cualquier
 *   otra es una postura quieta. `up`, su altura sobre el suelo si no pisa (los que vuelan);
 *   `hop`, cuánto se levanta de donde pisa.
 */

/** Lo que dura una respuesta, y lo que tarda en contestar el último (cada uno a su fase). */
const GREET = Object.freeze({ lengthS: 0.9, lateS: 0.35, hopS: 0.42 });

/** @param {Cast} cast */
export function wanderersLayer(cast) {
    const parts = [...new Set(Object.values(cast.inks).map(([part]) => part))];
    const maps = parts.map((part) => Object.fromEntries(Object.entries(cast.inks).filter(([, [p]]) => p === part).map(([ch, [, tone]]) => [ch, tone])));
    const who = [...new Set(cast.actors.map((a) => a.who))];
    /** Los dibujos de cada postura, partidos por color. */
    const drawings = {};
    function draw(name, pose) {
        if (drawings[`${name}:${pose}:${parts[0]}`] !== undefined) return;
        const rows = cast.rows(name, pose);
        parts.forEach((part, i) => { drawings[`${name}:${pose}:${part}`] = rows.map((r) => [...r].map((c) => maps[i][c] ?? '.').join('')); });
    }
    let poses = null;
    /** Las texturas de alguien en una postura, una por parte. Todas van en la misma hoja, que se prepara al montar la capa. */
    const texturesOf = (name, pose) => {
        if (poses === null) {
            for (const w of who) for (const p of cast.poses[w]) draw(w, p);
            const sheet = artSheet(`scene:${cast.id}:${who.join('+')}`, drawings);
            poses = new Map(who.flatMap((w) => cast.poses[w].map((p) => [`${w}:${p}`, parts.map((part) => sheet[`${w}:${p}:${part}`])])));
        }
        return poses.get(`${name}:${pose}`);
    };

    /**
     * @param {{ id: string }} def
     * @param {{ width: number, height: number, groundY: number, still?: boolean, find: (id: string) => { heightAt?: (x: number) => number } | null }} view
     */
    function createWanderersLayer(def, view) {
        const container = new Container({ label: def.id });
        const people = cast.actors.map((actor) => {
            const pose = cast.poses[actor.who][0];
            const sprites = texturesOf(actor.who, pose).map((t) => {
                const s = new Sprite(t);
                s.anchor.set(0.5, 1);
                s.scale.set(LAND_CELL);
                container.addChild(s);
                return s;
            });
            return { actor, sprites, pose, w: texturesOf(actor.who, pose)[0].orig.width * LAND_CELL, t: actor.phase * cast.stepS[actor.who] * 4, x: null, speed: 0, facing: cast.faces?.[actor.who] ?? 1 };
        });
        const spot = { x: 0, pose: 'stand', up: null, hop: 0 };
        let W = view.width;
        let groundY = view.groundY;
        let hour = null;
        /** Segundos que lleva la escena. */
        let clock = 0;
        /** Cuándo se pidió la última respuesta, y cuántas van. */
        let askedAt = -Infinity;
        let asked = 0;

        /** Contesta: su postura o su brinco, si toca y está a la vista. */
        function greetBack(p) {
            const g = cast.greet?.[p.actor.who];
            const t = clock - askedAt - p.actor.phase * GREET.lateS;
            if (g === undefined || t < 0 || t > GREET.lengthS) return;
            if (g.pose !== undefined && cast.poses[p.actor.who].includes(g.pose)) spot.pose = g.pose;
            if (g.hop !== undefined && t < GREET.hopS) spot.hop += g.hop * Math.sin((t / GREET.hopS) * Math.PI);
        }

        function update(dt) {
            if (hour === null) return;
            if (view.still !== true) clock += dt;
            for (const p of people) {
                spot.up = null;
                spot.hop = 0;
                p.actor.at(hour, W, spot, clock, clock - askedAt, asked);
                greetBack(p);
                let pose = spot.pose;
                const walks = pose === 'walk' || pose === 'run';
                const frames = walks ? 4 : cast.cycles?.[pose] ?? 0;
                if (frames > 0) {
                    const stepS = cast.stepS[p.actor.who] * (pose === 'run' ? 0.5 : 1);
                    if (view.still !== true) p.t = (p.t + dt) % (stepS * 12);
                    pose = `${walks ? 'walk' : pose}${Math.floor(p.t / stepS) % frames}`;
                }
                if (pose !== p.pose) {
                    p.pose = pose;
                    const tex = texturesOf(p.actor.who, pose);
                    p.sprites.forEach((s, i) => { s.texture = tex[i]; });
                }
                if (dt > 0) {
                    // De un sitio a otro sin pasar por en medio no es andar.
                    const moved = p.x === null || Math.abs(spot.x - p.x) > W * 0.2 ? 0 : (spot.x - p.x) / dt;
                    p.speed += (moved - p.speed) * Math.min(1, dt * 6);
                    p.x = spot.x;
                    const facing = walks ? facingOf(p.facing, p.speed) : p.facing;
                    if (facing !== p.facing) {
                        p.facing = facing;
                        for (const s of p.sprites) s.scale.x = LAND_CELL * facing * (cast.faces?.[p.actor.who] ?? 1);
                    }
                }
                const { w } = p;
                const seen = spot.x > -w && spot.x < W;
                for (const s of p.sprites) if (s.visible !== seen) s.visible = seen;
                if (!seen) continue;
                const up = spot.up ?? ((cast.footing && view.find(cast.footing)?.heightAt?.(spot.x + w / 2)) ?? cast.lift + 14) - cast.sink * LAND_CELL + spot.hop;
                const x = Math.round(spot.x / LAND_CELL) * LAND_CELL;
                const y = groundY - Math.round(up / LAND_CELL) * LAND_CELL;
                for (const s of p.sprites) s.position.set(x + w / 2, y);
            }
        }

        return {
            container,
            tick(dt) {
                update(dt);
            },
            resize(width, height, ground) {
                W = width;
                groundY = ground;
                update(0);
            },
            /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
            light(state) {
                hour = storyHour(state.hour);
                const colors = cast.colors(state);
                const tints = parts.map((part) => rgbToNumber(colors[part]));
                for (const p of people) p.sprites.forEach((s, i) => { s.tint = tints[i]; });
                update(0);
            },
            answer() {
                askedAt = clock;
                asked++;
            },
            setVisible(id, on) {
                if (id === def.id) container.renderable = on;
            },
            dispose() {
                container.destroy({ children: true });
            },
        };
    }

    /** Dibuja todas las posturas a ratos, antes de montar la capa (prepare.js). */
    createWanderersLayer.prepare = async () => {
        const breathe = breather();
        for (const w of who) for (const p of cast.poses[w]) {
            draw(w, p);
            await breathe();
        }
        texturesOf(who[0], cast.poses[who[0]][0]);
        await breathe();
    };
    return createWanderersLayer;
}
