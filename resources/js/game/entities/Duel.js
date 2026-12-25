// El duelo de ecos (T16): el gigante, sus puños, las rocas que lanza, el aro donde se le
// devuelven y los rugidos del Dino. Solo lo que se ve: las reglas son del modo (systems/modes/echo.js) y dónde va cada cosa, de
// systems/duelPath.js.
//
// Coste: una textura con todos los dibujos (cambiar de uno a otro no rehace la lista de
// dibujo) y una veintena de sprites, apagados con `alpha`. Solo existe en los niveles que
// tienen un duelo.

import { Container, Sprite } from 'pixi.js';
import { ON_BEAT, PIXEL_SCALE } from '../config.js';
import { artSheet } from '../assets/pixelart.js';
import { DINO_CENTER_X } from '../systems/geometry.js';
import { DUEL, RING_X, fistAt, fistLift, giantAt, shardAt, turnAt } from '../systems/duelPath.js';
import { CRACKS, duelDrawings } from './duelArt.js';

/** Rocas a la vez, como mucho: las de una respuesta y las de la llamada siguiente. */
const POOL = 24;

/** Una devuelta: lo que tarda en volver a casa y lo alto que pasa. */
const HOME = Object.freeze({ lengthS: 0.3, archPx: 60 });

/** El rugido: cuánto dura, de dónde a dónde va, y cuántos caben. */
const ROAR = Object.freeze({ lengthS: 0.2, fromPx: 40, toPx: 220, frames: 4, max: 4 });

/** La parte de sus rocas que hay que devolverle para que cante. Solo practicando sin choques se escapa alguna. */
const SING_SHARE = 0.75;

/** Cuánto lo echa atrás cada roca que le vuelve. */
const RECOIL_PX = 26;

/** El aro: cuánto se ve mientras toca el gigante, y el salto que da con cada una devuelta. */
const RING = Object.freeze({ waitAlpha: 0.4, popS: 0.22, popScale: 0.55 });
const GOLD = 0xffd24a;
/** El de las rocas rojas: el rosa de su luz. */
const TIGHT = 0xff7d96;

/** La tecla de la ronda de ensayo: sobre el Dino, y lo que está hundida en cada golpe. */
const KEY = Object.freeze({ cellPx: 3, abovePx: 150, downS: 0.11 });

/** Con cuánto se encarga el sonido de un golpe suyo: más que el retraso de unos auriculares inalámbricos. */
const CALL_AHEAD_S = 0.35;

/** El obstáculo de una roca para el spawner: existe, se choca con él y no se ve (la pinta el duelo). */
export class UnseenObstacle extends Container {
    activate() {}
    deactivate() {}
    placeAt() {}
    animate() {}
}

/**
 * @param {object} cfg
 * @param {import('../systems/duelPath.js').Duel[]} cfg.duels
 * @param {number} cfg.difficulty  1-5: cuánto vuelan las rocas.
 * @param {boolean} [cfg.reducedMotion]
 * @param {boolean} [cfg.touch]    Pantalla táctil: se toca, no se pulsa una tecla.
 * @param {{ call: (hit: object) => void, blow: (x: number, y: number) => void, land: (x: number) => void, slip: (hit: object) => void, home: (x: number, y: number, healed: number) => void, sing: (duel: object, x: number, y: number) => void }} cfg.on
 *        Lo que pasa y lo cuenta la partida: que viene un golpe de la llamada (con tiempo de
 *        encargar su sonido), que ha dado, que ha caído del cielo, que una de ensayo se ha escapado, que una ha vuelto a él y que canta.
 */
export function createDuel({ duels, difficulty, reducedMotion = false, touch = false, on }) {
    const back = new Container({ label: 'duel-giant' });
    const front = new Container({ label: 'duel-shards' });
    const sheet = artSheet('duel', duelDrawings());
    const sprite = (name, parent, ax = 0.5) => {
        const s = new Sprite(sheet[name]);
        s.anchor.set(ax, 0.5);
        s.scale.set(PIXEL_SCALE);
        s.alpha = 0;
        parent.addChild(s);
        return s;
    };
    // El puño de más allá, detrás de la cabeza; el de este lado, delante.
    const fists = [];
    fists[1] = sprite('fist', back);
    const head = sprite('head0', back);
    const eyes = sprite('eyes', back);
    fists[0] = sprite('fist', back);
    const ring = sprite('ring', front);
    const pop = sprite('ring', front);
    const cap = sprite(touch ? 'touch' : 'key', front);
    cap.scale.set(KEY.cellPx);
    const shards = Array.from({ length: POOL }, () => sprite('shard', front));
    const waves = Array.from({ length: ROAR.max }, () => ({ s: sprite('wave0', front, 0), t: Infinity }));

    const flightS = DUEL.flightS[difficulty] ?? DUEL.flightS[3];
    /** Las devueltas: cuándo y desde dónde. */
    const returned = new Map();
    const called = new Set();
    const announced = new Set();
    const landed = new Set();
    const sung = new Set();
    /** Las de ensayo que se escaparon: no cuentan para curarlo. */
    const slipped = duels.map(() => new Set());
    /** Cuántas han llegado ya a casa, por duelo. */
    const arrived = duels.map(() => 0);
    let popT = Infinity;
    let recoil = 0;
    let glare = 0;
    let nextWave = 0;
    const spot = { x: 0, y: 0, heat: 0, coming: false };
    const hands = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
    const hide = () => {
        for (const s of [head, eyes, ring, pop, cap, ...fists, ...shards]) s.alpha = 0;
    };
    const healedOf = (k) => Math.floor((CRACKS * arrived[k]) / Math.max(1, duels[k].hits.length - slipped[k].size) + 1e-6);

    return {
        back,
        front,

        /** El Dino ruge: la onda sale siempre, devuelva algo o no. */
        roar() {
            const w = waves[nextWave];
            nextWave = (nextWave + 1) % ROAR.max;
            w.t = 0;
        },

        /** Un rugido ha alcanzado la roca del golpe `t`. */
        giveBack(t, songTime) {
            for (const duel of duels) {
                const hit = duel.hits.find((h) => Math.abs(h.t - t) < 1e-3);
                if (hit === undefined) continue;
                returned.set(hit, { t: songTime, from: null, done: false });
                popT = 0;
            }
        },

        /**
         * @param {number} t       Instante de canción.
         * @param {number} dt
         * @param {{ width: number, groundY: number, rider: { restT: number } | null }} view
         */
        tick(t, dt, view) {
            for (const w of waves) {
                if (w.t === Infinity) continue;
                w.t += dt;
                const k = w.t / ROAR.lengthS;
                if (k >= 1) {
                    w.t = Infinity;
                    w.s.alpha = 0;
                    continue;
                }
                w.s.texture = sheet[`wave${Math.min(ROAR.frames - 1, Math.floor(k * ROAR.frames))}`];
                w.s.position.set(DINO_CENTER_X + ROAR.fromPx + (ROAR.toPx - ROAR.fromPx) * k, view.groundY - DUEL.mouthPx - 4);
                w.s.alpha = 1 - k * k;
            }

            const k = duels.findIndex((d) => t >= d.t0 - DUEL.fallS && t < d.singT + DUEL.singS + DUEL.leaveS);
            if (k < 0) {
                hide();
                return;
            }
            const duel = duels[k];
            const giant = giantAt(duel, t, view, reducedMotion);
            if (giant === null) {
                hide();
                return;
            }
            if (t >= duel.t0 && !landed.has(duel)) {
                landed.add(duel);
                if (t < duel.t0 + 0.5) on.land(giant.x);
            }
            recoil += (0 - recoil) * (1 - Math.exp(-12 * dt));
            giant.x += reducedMotion ? 0 : recoil;

            const over = giant.act === 'sing' || giant.act === 'leave';
            const enough = arrived[k] >= SING_SHARE * Math.max(1, duels[k].hits.length - slipped[k].size);
            const healed = over && enough ? CRACKS : healedOf(k);
            if (giant.act === 'sing' && !sung.has(duel)) {
                sung.add(duel);
                if (healed >= CRACKS) on.sing(duel, giant.x - 40, giant.y + 60);
            }
            // Si se le han escapado muchas (solo «Sin choques» llega así), se va sin cantar.
            head.texture = sheet[over && healed >= CRACKS ? 'sing' : `head${healed}`];
            head.position.set(giant.x, giant.y);
            head.alpha = 1;
            // Con los ojos encendidos toca él; apagados, escucha.
            const his = giant.act === 'fall' || (giant.act === 'stand' && turnAt(duel, t) === 'call');
            glare += ((his ? 1 : 0) - glare) * (1 - Math.exp(-18 * dt));
            eyes.position.copyFrom(head.position);
            eyes.alpha = glare < 0.02 ? 0 : glare;
            for (const f of [0, 1]) {
                fistAt(f, giant.act === 'stand' ? fistLift(duel, f, t) : giant.act === 'fall' ? 0.6 : 0.25, giant, view.groundY, hands[f]);
                fists[f].position.set(hands[f].x, hands[f].y);
                fists[f].texture = sheet[healed >= CRACKS ? 'fistGold' : 'fist'];
                fists[f].alpha = 1;
            }

            // Las rocas: cada golpe tiene su sprite, por turnos.
            let ready = false;
            for (const s of shards) s.alpha = 0;
            for (let i = 0; i < duel.hits.length; i++) {
                const hit = duel.hits[i];
                if (t < hit.call - CALL_AHEAD_S) break;
                if (!called.has(hit)) {
                    called.add(hit);
                    if (t < hit.call) on.call(hit);
                }
                if (t < hit.call) continue;
                if (!announced.has(hit)) {
                    announced.add(hit);
                    if (t < hit.call + 0.2) on.blow(hands[i % 2].x, view.groundY);
                }
                const s = shards[i % POOL];
                const name = hit.hard ? 'hard' : 'shard';
                const home = returned.get(hit);
                if (home !== undefined) {
                    if (home.from === null) {
                        // Desde donde estaba al rugir.
                        shardAt(hit, Math.min(home.t, hit.arriveT), view, flightS, hands[i % 2], spot, null);
                        home.from = { x: spot.x, y: spot.y };
                    }
                    const u = (t - home.t) / HOME.lengthS;
                    if (u >= 1) {
                        if (!home.done) {
                            home.done = true;
                            arrived[k]++;
                            recoil = RECOIL_PX;
                            on.home(giant.x - 70, giant.y + 20, healedOf(k));
                        }
                        continue;
                    }
                    s.texture = sheet[`${name}Gold`];
                    s.position.set(home.from.x + (giant.x - 70 - home.from.x) * u, home.from.y + (giant.y + 20 - home.from.y) * u - HOME.archPx * Math.sin(Math.PI * u));
                    s.scale.set(-PIXEL_SCALE, PIXEL_SCALE);
                    s.alpha = 1;
                    continue;
                }
                if (hit.soft && t > hit.arriveT && !slipped[k].has(hit)) {
                    slipped[k].add(hit);
                    if (t < hit.arriveT + 0.3) on.slip(hit);
                }
                if (shardAt(hit, t, view, flightS, hands[i % 2], spot, view.rider) === null) continue;
                if (spot.heat >= 1) ready = true;
                s.texture = sheet[spot.heat >= 1 ? `${name}Hot` : name];
                // Colgada, tiembla con el aire; al ir a arder, crece un punto.
                const sway = reducedMotion || spot.coming ? 0 : 3 * Math.sin(t * 5 + i * 1.7);
                s.position.set(spot.x, spot.y + sway);
                s.scale.set(PIXEL_SCALE * (1 + 0.12 * spot.heat));
                s.alpha = 1;
            }

            // El aro, donde está cada una en su golpe: apagado mientras toca él.
            const y = view.groundY - DUEL.mouthPx;
            const last = duel.rounds.at(-1);
            const turn = turnAt(duel, t);
            const seen = last === undefined || t < duel.t0 || t > last.endT ? 0 : turn === 'answer' ? 1 : RING.waitAlpha;
            ring.alpha += (seen - ring.alpha) * (1 - Math.exp(-14 * dt));
            if (ring.alpha < 0.02) ring.alpha = 0;
            ring.position.set(RING_X, y);
            // Del tamaño de lo que perdona la que viene.
            const tight = duel.hits.find((h) => t <= h.arriveT && !returned.has(h))?.hard === true;
            ring.texture = sheet[tight ? 'ringTight' : 'ring'];
            ring.tint = ready ? 0xffffff : tight ? TIGHT : ON_BEAT.color;
            popT += dt;
            const burst = popT / RING.popS;
            pop.position.set(RING_X, y);
            pop.tint = GOLD;
            pop.alpha = burst >= 1 ? 0 : 1 - burst;
            pop.scale.set(PIXEL_SCALE * (1 + (reducedMotion ? 0 : RING.popScale * Math.min(1, burst))));

            // En la ronda de ensayo, con qué se devuelven: una tecla que se hunde en cada golpe.
            const taps = turn === 'answer' ? duel.rounds.find((r) => t <= r.endT).taps : [];
            cap.alpha = taps.length > 0 ? 1 : 0;
            if (taps.length > 0) {
                const down = taps.some((at) => t >= at - 0.02 && t < at + KEY.downS);
                cap.texture = sheet[`${touch ? 'touch' : 'key'}${down ? 'Down' : ''}`];
                cap.position.set(DINO_CENTER_X + 6, view.groundY - KEY.abovePx);
            }
        },

        dispose() {
            for (const c of [back, front]) {
                if (c.parent) c.parent.removeChild(c);
                c.destroy({ children: true });
            }
        },
    };
}
