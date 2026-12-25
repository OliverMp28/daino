// Quienes andan por el fondo de una época (T12): la manada de la Era glacial, los
// dinosaurios de la Prehistoria. Cuentan una historia sin una palabra.
//
// Dónde está cada uno y qué hace lo dice su reparto (`cast`), de una de dos maneras:
//
//   por la HORA del cielo (`at`), que pone la estructura de la canción (skyClock.js): lo que
//   flota o pasa de largo (un barco, un globo, el que duerme en la Tormenta);
//
//   por MOMENTOS (`beats` y `act`, T12.9): cada uno empieza a su hora, pero quien pisa el
//   suelo va a su paso y en segundos de verdad (troupe.js, walker.js). Con la hora sola, una
//   noche corta los hacía cruzar la pantalla corriendo.
//
// Son siluetas con aire de por medio. Van detrás de la costa: aparecen y desaparecen.

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../../assets/pixelart.js';
import { rgbToNumber } from '../../scenes/color.js';
import { storyHour } from '../../scenes/stories/index.js';
import { LAND_CELL } from './landKit.js';
import { breather } from './prepare.js';
import { facingOf } from './facing.js';
import { GREET, createTroupe } from './troupe.js';
import { FAR_CALL, VOICE, VOICE_ROWS, voiceArc } from './voice.js';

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
 *   `hop`, cuánto se levanta de donde pisa. En un reparto con momentos, `act` (troupe.js).
 * @property {ReadonlyArray<import('./storyBeats.js').Beat>} [beats]  Los momentos de su historia.
 * @property {Record<string, Record<string, import('./walker.js').Stride>>} [strides]  Las maneras
 *   de andar de cada uno, por postura.
 * @property {number} [slack]     Cuánto se deja llevar por el mundo quien está parado, en
 *   fracción del ancho, antes de volver andando a su sitio.
 * @property {number} [parallax]  A qué paso se va el suelo que pisan (el del plano que los lleva).
 * @property {{ tone: string } & Record<string, readonly [number, number]>} [voice]  Quién llama
 *   (voice.js): de dónde le sale, en celdas desde su centro y desde sus pies, y de qué color.
 * @property {{ who: ReadonlyArray<string>, pose?: string, mouth: Record<string, readonly [number, number]> }} [caller]
 *   Quién hace aquí la llamada de lejos (T18), por orden; con qué postura, y de dónde le sale
 *   (como `voice`). Quien solo aparece para llamar lo lee en el último argumento de `at`.
 */

/** Cuánto se aclara la voz sobre el color de donde sale: es una luz fina y se tiene que ver de noche. */
const VOICE_LIGHT = 0.45;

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
    if (cast.voice !== undefined) VOICE_ROWS.forEach((rows, i) => { drawings[`voice:${i}`] = rows; });
    let voices = null;
    let poses = null;
    /** Las texturas de alguien en una postura, una por parte. Todas van en la misma hoja, que se prepara al montar la capa. */
    const texturesOf = (name, pose) => {
        if (poses === null) {
            for (const w of who) for (const p of cast.poses[w]) draw(w, p);
            const sheet = artSheet(`scene:${cast.id}:${who.join('+')}`, drawings);
            voices = VOICE_ROWS.map((_, i) => sheet[`voice:${i}`]);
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
        const troupe = cast.beats === undefined ? null : createTroupe(cast, (name) => people.find((p) => p.actor.who === name).w);
        /** Los arcos de la voz de cada uno, delante de todos. */
        const arcs = people.map((p) => (cast.voice?.[p.actor.who] === undefined ? [] : Array.from({ length: VOICE.arcs }, () => {
            const s = new Sprite(voices[0]);
            s.anchor.set(0.5);
            s.alpha = 0;
            container.addChild(s);
            return s;
        })));
        const spot = { x: 0, pose: 'stand', up: null, hop: 0 };
        let W = view.width;
        let groundY = view.groundY;
        let hour = null;
        let worldSpeed = 0;
        let until = null;
        /** Segundos que lleva la escena. */
        let clock = 0;
        /** Cuándo se pidió la última respuesta, y cuántas van. */
        let askedAt = -Infinity;
        let asked = 0;
        /** Quien hace la llamada de lejos, y desde cuándo. */
        let caller = null;
        let calledAt = -Infinity;

        /** Contesta: su postura o su brinco, si toca y está a la vista. */
        function greetBack(p) {
            const g = cast.greet?.[p.actor.who];
            const t = clock - askedAt - p.actor.phase * GREET.lateS;
            if (g === undefined || t < 0 || t > GREET.lengthS) return;
            if (g.pose !== undefined && cast.poses[p.actor.who].includes(g.pose)) spot.pose = g.pose;
            if (g.hop !== undefined && t < GREET.hopS) spot.hop += g.hop * Math.sin((t / GREET.hopS) * Math.PI);
        }

        /** Una postura distinta: sus trozos de la hoja. */
        function show(p, pose) {
            if (pose === p.pose) return;
            p.pose = pose;
            const tex = texturesOf(p.actor.who, pose);
            p.sprites.forEach((s, i) => { s.texture = tex[i]; });
        }

        /** En su sitio de la pantalla, sobre lo que pisa. @returns {number | null}  Sus pies, o null si no se le ve. */
        function put(p, left, lift, hop) {
            const { w } = p;
            const seen = left > -w && left < W;
            for (const s of p.sprites) if (s.visible !== seen) s.visible = seen;
            p.at = seen ? left : null;
            if (!seen) return null;
            const up = lift ?? ((cast.footing && view.find(cast.footing)?.heightAt?.(left + w / 2)) ?? cast.lift + 14) - cast.sink * LAND_CELL + hop;
            const x = Math.round(left / LAND_CELL) * LAND_CELL;
            const y = groundY - Math.round(up / LAND_CELL) * LAND_CELL;
            for (const s of p.sprites) s.position.set(x + w / 2, y);
            p.feet = y;
            return y;
        }

        const arc = { size: 0, dx: 0, alpha: 0 };
        /** Lo que hace cada uno en su historia (troupe.js). */
        function follow(dt) {
            troupe.advance(hour, dt, { W, ground: worldSpeed * cast.parallax, still: view.still === true, until });
            people.forEach((p, k) => {
                const now = troupe.people[k];
                const { who: name } = p.actor;
                const own = cast.poses[name];
                let { pose } = now;
                if (now.moving && pose in cast.strides[name]) {
                    p.t = (p.t + dt * now.cadence) % (cast.stepS[name] * 4);
                    pose = `${own.includes(`${pose}0`) ? pose : 'walk'}${Math.floor(p.t / cast.stepS[name]) % 4}`;
                }
                show(p, own.includes(pose) ? pose : own[0]);
                const flip = now.face * (cast.faces?.[name] ?? 1);
                const alpha = now.sight > 0.98 ? 1 : now.sight;
                for (const s of p.sprites) {
                    if (s.scale.x !== LAND_CELL * flip) s.scale.x = LAND_CELL * flip;
                    if (s.alpha !== alpha) s.alpha = alpha;
                }
                const y = put(p, now.x, now.up === null ? null : now.up + now.hop, now.hop);
                arcs[k].forEach((s, i) => {
                    voiceArc(now.voiceT, i, arc);
                    if (y === null) arc.alpha = 0;
                    if (s.alpha !== arc.alpha) s.alpha = arc.alpha;
                    if (arc.alpha === 0) return;
                    const [dx, up] = cast.voice[name];
                    s.texture = voices[arc.size];
                    s.scale.set(LAND_CELL * now.face, LAND_CELL);
                    s.position.set(Math.round((now.x + p.w / 2 + now.face * (dx * LAND_CELL + arc.dx)) / LAND_CELL) * LAND_CELL, y - up * LAND_CELL);
                });
            });
        }

        function update(dt) {
            if (hour === null) return;
            if (view.still !== true) clock += dt;
            if (troupe !== null) {
                follow(dt);
                return;
            }
            for (const p of people) {
                spot.up = null;
                spot.hop = 0;
                p.actor.at(hour, W, spot, clock, clock - askedAt, asked, clock - calledAt);
                greetBack(p);
                if (p === caller && cast.caller.pose !== undefined && clock - calledAt > FAR_CALL.aheadS - FAR_CALL.poseS && clock - calledAt < FAR_CALL.aheadS + FAR_CALL.holdS) spot.pose = cast.caller.pose;
                let pose = spot.pose;
                const walks = pose === 'walk' || pose === 'run';
                const frames = walks ? 4 : cast.cycles?.[pose] ?? 0;
                if (frames > 0) {
                    const stepS = cast.stepS[p.actor.who] * (pose === 'run' ? 0.5 : 1);
                    if (view.still !== true) p.t = (p.t + dt) % (stepS * 12);
                    pose = `${walks ? 'walk' : pose}${Math.floor(p.t / stepS) % frames}`;
                }
                show(p, pose);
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
                put(p, spot.x, spot.up, spot.hop);
            }
        }

        return {
            container,
            tick(dt, speed) {
                worldSpeed = speed;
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
                if (cast.voice !== undefined) for (const s of arcs.flat()) s.tint = rgbToNumber(Array.from(colors[cast.voice.tone], (v) => v + (1 - v) * VOICE_LIGHT));
                update(0);
            },
            setForecast(fn) {
                until = fn;
            },
            answer() {
                askedAt = clock;
                asked++;
                troupe?.answer();
            },
            /** Va a haber una llamada de lejos (T18). @returns {boolean}  Si aquí hay quien la haga. */
            call() {
                if (cast.caller === undefined) return false;
                calledAt = clock;
                if (troupe !== null) {
                    const k = troupe.people.indexOf(troupe.call());
                    caller = people[k] ?? null;
                } else {
                    // El último del reparto que sea quien llama: el que sale solo para eso.
                    caller = people.findLast((p) => cast.caller.who.includes(p.actor.who)) ?? null;
                }
                return caller !== null;
            },
            /** De dónde sale ahora mismo esa llamada, en unidades de mundo; null si no se le ve. */
            callSpot() {
                if (caller === null || caller.at === null || caller.at === undefined) return null;
                const [dx, up] = cast.caller.mouth[caller.actor.who];
                return { x: caller.at + caller.w / 2 + Math.sign(caller.sprites[0].scale.x) * (cast.faces?.[caller.actor.who] ?? 1) * dx * LAND_CELL, y: caller.feet - up * LAND_CELL };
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
