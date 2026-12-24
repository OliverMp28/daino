// El duelo de ecos (T16): el gigante, sus puños, las astillas y los rugidos del Dino. Solo
// lo que se ve: las reglas son del modo (systems/modes/echo.js) y dónde va cada cosa, de
// systems/duelPath.js.
//
// Coste: una textura con todos los dibujos (cambiar de uno a otro no rehace la lista de
// dibujo) y una veintena de sprites, apagados con `alpha`. Solo existe en los niveles que
// tienen un duelo.

import { Container, Sprite } from 'pixi.js';
import { PIXEL_SCALE } from '../config.js';
import { artSheet } from '../assets/pixelart.js';
import { DINO_CENTER_X } from '../systems/geometry.js';
import { DUEL, fistAt, fistLift, giantAt, shardAt, turnAt } from '../systems/duelPath.js';
import { CRACKS, duelDrawings } from './duelArt.js';

/** Astillas a la vez, como mucho: las de una respuesta y las de la llamada siguiente. */
const POOL = 24;

/** Una devuelta: lo que tarda en volver a casa y lo alto que pasa. */
const HOME = Object.freeze({ lengthS: 0.3, archPx: 60 });

/** El rugido: cuánto dura, de dónde a dónde va, y cuántos caben. */
const ROAR = Object.freeze({ lengthS: 0.2, fromPx: 40, toPx: 220, frames: 4, max: 4 });

/** Cuánto lo echa atrás cada astilla que le vuelve. */
const RECOIL_PX = 16;

/** El obstáculo de una astilla para el spawner: existe, se choca con él y no se ve (la pinta el duelo). */
export class UnseenObstacle extends Container {
    activate() {}
    deactivate() {}
    placeAt() {}
    animate() {}
}

/**
 * @param {object} cfg
 * @param {import('../systems/duelPath.js').Duel[]} cfg.duels
 * @param {number} cfg.difficulty  1-5: cuánto vuelan las astillas.
 * @param {boolean} [cfg.reducedMotion]
 * @param {{ blow: (hit: object, x: number, y: number) => void, land: (x: number) => void, home: (x: number, y: number, healed: number) => void, sing: (duel: object, x: number, y: number) => void }} cfg.on
 *        Lo que pasa y lo cuenta la partida: un golpe de la llamada (un poco antes, para que
 *        suene a tiempo), que ha caído del cielo, que una astilla ha vuelto a él y que canta.
 */
export function createDuel({ duels, difficulty, reducedMotion = false, on }) {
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
    const shards = Array.from({ length: POOL }, () => sprite('shard', front));
    const waves = Array.from({ length: ROAR.max }, () => ({ s: sprite('wave0', front, 0), t: Infinity }));

    const flightS = DUEL.flightS[difficulty] ?? DUEL.flightS[3];
    /** Las devueltas: cuándo y desde dónde. */
    const returned = new Map();
    const announced = new Set();
    const landed = new Set();
    const sung = new Set();
    /** Cuántas han llegado ya a casa, por duelo. */
    const arrived = duels.map(() => 0);
    let recoil = 0;
    let glare = 0;
    let nextWave = 0;
    const spot = { x: 0, y: 0, heat: 0, coming: false };
    const hands = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
    const hide = () => {
        for (const s of [head, eyes, ...fists, ...shards]) s.alpha = 0;
    };
    const healedOf = (k) => Math.floor((CRACKS * arrived[k]) / Math.max(1, duels[k].hits.length) + 1e-6);

    return {
        back,
        front,

        /** El Dino ruge: la onda sale siempre, devuelva algo o no. */
        roar() {
            const w = waves[nextWave];
            nextWave = (nextWave + 1) % ROAR.max;
            w.t = 0;
        },

        /** Un rugido ha alcanzado la astilla del golpe `t`. */
        giveBack(t, songTime) {
            for (const duel of duels) {
                const hit = duel.hits.find((h) => Math.abs(h.t - t) < 1e-3);
                if (hit !== undefined) returned.set(hit, { t: songTime, from: null, done: false });
            }
        },

        /** Qué golpe de su frase es el de `t`: con él se afina la respuesta igual que la llamada. */
        hitAt(t) {
            for (const duel of duels) {
                const hit = duel.hits.find((h) => Math.abs(h.t - t) < 1e-3);
                if (hit !== undefined) return hit;
            }
            return null;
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

            const healed = healedOf(k);
            if (giant.act === 'sing' && !sung.has(duel)) {
                sung.add(duel);
                if (healed >= CRACKS) on.sing(duel, giant.x - 40, giant.y + 60);
            }
            // Con alguna grieta por cerrar (solo «Sin colisiones» llega así) se va sin cantar.
            head.texture = sheet[(giant.act === 'sing' || giant.act === 'leave') && healed >= CRACKS ? 'sing' : `head${healed}`];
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

            // Las astillas: cada golpe tiene su sprite, por turnos.
            for (const s of shards) s.alpha = 0;
            for (let i = 0; i < duel.hits.length; i++) {
                const hit = duel.hits[i];
                if (t < hit.call - 0.08) break;
                if (!announced.has(hit)) {
                    announced.add(hit);
                    if (t < hit.call + 0.2) on.blow(hit, hands[i % 2].x, view.groundY);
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
                if (shardAt(hit, t, view, flightS, hands[i % 2], spot, view.rider) === null) continue;
                s.texture = sheet[spot.heat >= 1 ? `${name}Hot` : name];
                // Colgada, tiembla con el aire; al ir a arder, crece un punto.
                const sway = reducedMotion || spot.coming ? 0 : 3 * Math.sin(t * 5 + i * 1.7);
                s.position.set(spot.x, spot.y + sway);
                s.scale.set(PIXEL_SCALE * (1 + 0.12 * spot.heat));
                s.alpha = 1;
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
