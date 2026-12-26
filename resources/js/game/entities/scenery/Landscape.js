// La capa de un PAISAJE de época (T12): pinta un plano (los picos, la orilla, la costa
// de cerca…). La escena pone uno por plano, de lejos a cerca.
//
// Qué piezas lleva, a qué paso corre y de qué color es a cada hora lo dice el paisaje
// (landKit.js: ICE_LAND, VALLEY_LAND…), y se pinta por paleta (paletteArt.js): una pasada
// por pieza. Cada pieza que toca el agua lleva su reflejo debajo.
//
// AÑADIDOS (`fixtures`): lo que en una pieza está vivo —la lumbre de una cueva, la lava
// de un volcán— va encima de ella y la sigue. Cada uno es una función que, dada la pieza,
// devuelve { node, dx, dy, light(state), tick(dt, still), setFx?(fx) }.
//
// Efecto 'ridgePulse' (T03.2): en vez del filo de las crestas late un material (`pulse`).

import { Container } from 'pixi.js';
import { seaColorAt } from '../../scenes/skyModel.js';
import { storyHour } from '../../scenes/stories/index.js';
import { createCameo } from './cameo.js';
import { createClearing } from './clearing.js';
import { INK_TONES, LAND_CELL, REFLECT_INKS, withReflection } from './landKit.js';
import { landMist } from './landLight.js';
import { createPalettePainter, paletteAtlas } from './paletteArt.js';
import { breather } from './prepare.js';

/** El material que late con la música: cuánto lo encienden los graves y el pulso. */
const PULSE = Object.freeze({ bass: 0.3, pulse: 0.34 });
/** Parte de la pantalla que tiene que haber cruzado una pieza para no tapar ya la historia. */
const CLEAR_OF = 0.75;
/** Hora en la que un plano con `pin` está en su sitio. */
const PIN_HOUR = 18;

/**
 * El creador de capas de un paisaje (la entrada de `LAZY_LAYER_TYPES`).
 *
 * @param {import('./landKit.js').Land} land
 * @param {Record<string, { id: string, create: (piece: object) => object }>} [fixtures]
 *   Por nombre de pieza: el añadido y el elemento del panel dev que lo apaga (`id`).
 */
export function landscapeLayer(land, fixtures = {}) {
    const inks = Object.entries(land.inks);
    const numbers = new Map([...Object.keys(land.inks), ...Object.keys(REFLECT_INKS)].map((ch, i) => [ch, i + 1]));
    const inkOf = (ch) => numbers.get(ch) ?? 0;
    /** Las piezas de un plano en su textura (paletteArt.js la guarda: se hace una vez). */
    const atlasOf = (laneId) => {
        const lane = land.lanes[laneId];
        const names = [...new Set(lane.items.map(([name]) => name))];
        return paletteAtlas(`${land.id}:${laneId}`, () => Object.fromEntries(names.map((name) => [
            name, lane.reflect ? withReflection(land.piece(name), land.reflection.inks) : { rows: land.piece(name).rows },
        ])), inkOf, LAND_CELL);
    };

    /**
     * @param {{ id: string, params: { lane: string } }} def
     * @param {{ width: number, height: number, groundY: number, horizonRise?: number, still?: boolean }} view
     */
    function createLandscapeLayer(def, view) {
        const laneId = def.params.lane;
        const lane = land.lanes[laneId];
        // Una historia puede pedir la vista libre a otras horas (`open`).
        const yields = lane.yields === undefined || def.params.open === undefined ? lane.yields : { ...lane.yields, hours: def.params.open };
        const container = new Container({ label: def.id });
        const atlas = atlasOf(laneId);
        const painter = createPalettePainter(atlas, LAND_CELL);

        /** @type {Array<{ name: string, node: import('pixi.js').Mesh, x: number, w: number, copies: number, extra: object | null, tall: boolean, away: boolean, cameo: boolean }>} */
        let placed = [];
        /** Cuándo ceder el paso a lo que se cuenta detrás. `away`: esta vuelta, esa pieza no sale. */
        const clearing = yields === undefined ? null : createClearing(yields.hours);
        /** Una pieza con cita: pasa antes de que empiece otra cosa (cameo.js). */
        const cameo = lane.cameo === undefined ? null : createCameo(lane.cameo, land.piece(lane.cameo.piece).width * LAND_CELL);
        let until = null;
        let speed = 0;
        const extras = new Container({ label: `${def.id}:fixtures` });
        const off = new Set();
        let W = view.width;
        let groundY = view.groundY;
        let scroll = 0;
        let last = null;

        /** Una malla por pieza y por cada repetición que puede verse a la vez. */
        function build() {
            for (const p of placed) p.node.destroy();
            for (const s of extras.removeChildren()) s.destroy({ children: true });
            placed = [];
            const items = lane.items.map(([name, x]) => ({ name, x, once: false }));
            if (cameo !== null) items.push({ name: cameo.piece, x: 0, once: true });
            for (const { name, x, once } of items) {
                const piece = land.piece(name);
                const w = piece.width * LAND_CELL;
                const copies = once ? 1 : Math.max(1, Math.ceil((W + w) / lane.period));
                for (let k = 0; k < copies; k++) {
                    const node = painter.mesh(name);
                    container.addChild(node);
                    let extra = null;
                    if (fixtures[name]) {
                        extra = { id: fixtures[name].id, ...fixtures[name].create(piece) };
                        extras.addChild(extra.node);
                        if (last !== null) extra.light(last);
                    }
                    const tall = yields !== undefined && lane.lift + piece.height * LAND_CELL > yields.above;
                    // Con el mundo quieto (movimiento reducido) lo de delante no se va nunca: donde se cuenta algo, no está.
                    const away = tall && view.still === true && def.params.open !== undefined;
                    placed.push({ name, node, x: x + k * lane.period, w, copies, extra, tall, away, cameo: once });
                }
            }
            container.addChild(extras);
        }

        /** Cuánto se ha corrido el plano: con el mundo, o el sitio que le toca a esta hora. */
        function offset() {
            const pin = lane.pin;
            if (pin === undefined) return scroll;
            const [, x0] = lane.items.find(([name]) => name === pin.piece);
            const hour = last?.hour ?? PIN_HOUR;
            return x0 + land.piece(pin.piece).focus * LAND_CELL - pin.at * W - pin.perHour * (hour - PIN_HOUR);
        }

        /** El borde izquierdo de una pieza, dando la vuelta cuando sale entera por la izquierda. */
        function leftOf(p, run) {
            if (p.cameo) return cameo.x ?? W;
            const span = p.copies * lane.period;
            return ((((p.x - run + p.w) % span) + span) % span) - p.w;
        }

        function place() {
            const y = groundY - lane.lift;
            const run = offset();
            for (const p of placed) {
                const x = leftOf(p, run);
                // Lo que está por asomar es lo que se puede quedar fuera: a la vista no se quita nada.
                if (x >= W && !p.cameo) {
                    p.away = (p.tall && clearing.blocks(speed > 0 ? (W * CLEAR_OF + p.w) / speed : 0))
                        || (cameo !== null && cameo.keepsOut(p.name, p.w, speed));
                }
                const seen = x < W && !p.away;
                if (seen !== p.node.visible) p.node.visible = seen;
                const px = Math.round(x);
                if (seen) p.node.position.set(px, y);
                if (p.extra === null) continue;
                const on = seen && !off.has(p.extra.id);
                if (on !== p.extra.node.visible) p.extra.node.visible = on;
                if (on) p.extra.node.position.set(px + p.extra.dx, y + p.extra.dy);
            }
        }

        // ---------- Color ----------
        const colors = land.light.create();
        const sea = [0, 0, 0];
        /** El material que late, a esta hora, y hacia dónde se enciende. */
        const calm = [0, 0, 0];
        const lit = [1, 1, 1];
        let pulse = 0;
        let pulseApplied = 0;

        function paintPulse() {
            for (const [ch, [material, tone]] of inks) {
                if (material !== land.pulse) continue;
                const t = INK_TONES[tone];
                painter.setInk(inkOf(ch), ...calm.map((v, i) => (v + (lit[i] - v) * pulse) * t));
            }
            pulseApplied = pulse;
        }

        build();
        place();

        return {
            container,
            tick(dt, worldSpeed) {
                speed = worldSpeed * lane.parallax;
                scroll += speed * dt;
                const fresh = clearing !== null && last !== null && clearing.advance(storyHour(last.hour), dt);
                cameo?.advance({ left: until === null ? null : until(lane.cameo.by), speed, width: W, run: scroll, fresh });
                if (fresh) {
                    for (const p of placed) p.away = !p.cameo && ((p.tall && clearing.blocks(0)) || (cameo !== null && cameo.meets(p.name, leftOf(p, scroll), p.w)));
                }
                place();
                for (const p of placed) if (p.extra?.node.visible) p.extra.tick(dt, view.still === true);
            },
            resize(width, height, ground) {
                const wider = width !== W;
                W = width;
                groundY = ground;
                if (wider) build();
                place();
            },
            /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
            light(state) {
                last = state;
                land.light.colors(state, lane.haze, colors);
                for (const [ch, [material, tone]] of inks) {
                    const c = colors[material];
                    const t = INK_TONES[tone];
                    painter.setInk(inkOf(ch), c[0] * t, c[1] * t, c[2] * t);
                }
                for (let i = 0; i < 3; i++) {
                    calm[i] = colors[land.pulse][i];
                    lit[i] = Math.min(1, calm[i] * 1.12 + state.mountains.rim[i] * 0.3);
                }
                paintPulse();
                if (lane.reflect) {
                    seaColorAt(state, 1 - lane.lift / (view.horizonRise || lane.lift), sea);
                    for (const [ch, key] of Object.entries(REFLECT_INKS)) {
                        const [material, k] = land.reflection[key];
                        painter.setInk(inkOf(ch), ...sea.map((v, i) => v + (colors[material][i] - v) * k));
                    }
                }
                const mist = landMist(state, lane.mist);
                painter.setMist(mist.color, mist.amount, lane.mist.reach);
                for (const p of placed) p.extra?.light(state);
            },
            setForecast(fn) {
                until = fn;
                clearing?.setForecast(fn);
            },
            /** Fuera lo que taparía la vista, también lo que ya está en ella: se va a llegar de golpe a mirar a alguien. */
            clearView() {
                for (const p of placed) p.away ||= p.tall;
                place();
            },
            /** La silueta de un plano de una sola pieza corrida: para las barras del espectro y quien anda por ella. */
            heightAt(x) {
                const [name, x0] = lane.items[0];
                const { top } = land.piece(name);
                const n = top.length;
                const i = Math.floor((x + offset() - x0) / LAND_CELL);
                return lane.lift + top[((i % n) + n) % n] * LAND_CELL;
            },
            heightRange() {
                const { top } = land.piece(lane.items[0][0]);
                return { min: lane.lift + Math.min(...top) * LAND_CELL, max: lane.lift + Math.max(...top) * LAND_CELL };
            },
            /** @param {{ levels: Record<string, number>, signals: import('../../fx/signals.js').FxSignals }} fx */
            setFx(fx) {
                const s = fx.signals;
                const level = fx.levels.ridgePulse;
                pulse = Math.round(Math.min(0.6, level * (PULSE.bass * s.live.bass + PULSE.pulse * s.beat.world) * (0.5 + 0.5 * s.song.intensity)) * 50) / 50;
                if (pulse !== pulseApplied) paintPulse();
                for (const p of placed) p.extra?.setFx?.(fx);
            },
            setVisible(id, on) {
                if (id === def.id) container.renderable = on;
                else if (on) off.delete(id);
                else off.add(id);
            },
            dispose() {
                container.destroy({ children: true });
                painter.dispose();
            },
        };
    }

    /** Dibuja sus piezas a ratos, antes de montar la capa (prepare.js). */
    createLandscapeLayer.prepare = async (def) => {
        const breathe = breather();
        for (const [name] of land.lanes[def.params.lane].items) {
            land.piece(name);
            await breathe();
        }
        atlasOf(def.params.lane);
        await breathe();
    };
    return createLandscapeLayer;
}
