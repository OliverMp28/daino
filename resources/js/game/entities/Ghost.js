// El fantasma de un reto (T20): el Dino de otra persona repitiendo su carrera.
//
// Va un cuerpo por detrás de quien juega, y no encima: donde está mirando solo hay un Dino, el
// suyo. Como el mundo tarda en llegar hasta ahí, va con ese retraso, y así salta cada
// obstáculo donde tiene que saltarlo. Ese retraso es también lo que lo hace limpio: nunca
// enseña antes de tiempo cuándo hay que pulsar.
//
// Donde cayó, cae: se queda en el suelo y el mundo se lo lleva. No choca, no se choca con él y
// no toca nada de lo que se juega.
//
// Coste: un Dino más, con todas sus posturas en una textura (cambiar de postura no rehace la
// lista de dibujo) y la física de un cuerpo.

import { Container, Sprite } from 'pixi.js';
import { DINO_SIZE } from '../config.js';
import { artTexture, packTextures } from '../assets/pixelart.js';
import { createGhostRun, createGhostScore } from '../systems/ghostRun.js';
import { supportsText } from '../../ui/pixel/font.js';
import { Dino } from './Dino.js';
import { wordRows } from './wordArt.js';

export const GHOST = Object.freeze({
    /** Cuánto va por detrás (unidades de mundo): un cuerpo justo. */
    gapPx: 80,
    alpha: 0.6,
    /** Un poco de noche encima: dos Dinos blancos no se confunden. */
    tint: 0xa9b8f5,
    /** Lo que queda de la estela de quien juega (T15.3) mientras el rival corre dentro de ella. */
    wakeAlpha: 0.4,
    /** Su nombre: al salir, lo que se tarda en leerlo; y al caer, hasta que se va. */
    nameS: 4,
    nameFadeS: 0.5,
    /** A lomos del mamut (T13) caben los dos si se arrima. */
    seatPx: 28,
    seatS: 0.25,
});

/** Lo que se ve de su nombre: más largo taparía al Dino de delante. */
const NAME_MAX = 12;
const NAME_CELL = 2;
const NAME_GAP_PX = 34;

/** Las posturas de un Dino, y lo que lleva a la espalda al volar. */
const POSES = Object.freeze([
    'dinoRunA', 'dinoRunB', 'dinoJump', 'dinoDuckA', 'dinoDuckB', 'dinoRoarA', 'dinoRoarB',
    'dinoDead', 'dinoJumpDead', 'dinoDuckDead', 'jetpack', 'jetFlameIdle', 'jetFlameA', 'jetFlameB',
]);

/** Las hojas hechas, por aspecto de la era. */
const sheets = new WeakMap();

/** El mismo aspecto, con todas las posturas de ese Dino en una sola textura. */
function packedLook(look, skinId, outfitId) {
    let mine = sheets.get(look);
    if (mine === undefined) sheets.set(look, mine = new Map());
    const key = `${skinId}/${outfitId ?? ''}`;
    if (!mine.has(key)) mine.set(key, packTextures(Object.fromEntries(POSES.map((name) => [name, look.texture(name, skinId, outfitId)]))));
    const sheet = mine.get(key);
    return { ...look, texture: (name) => sheet[name] };
}

/**
 * @typedef {Object} Rival
 * @property {string} name
 * @property {string} skin
 * @property {string | null} outfit
 * @property {boolean} won        Superó el nivel: no cae.
 * @property {string} fellText    Lo que se dice al llegar más lejos que él.
 * @property {import('../systems/tape.js').Tape} tape
 */

/**
 * @param {object} cfg
 * @param {Rival} cfg.rival
 * @param {{ events: object[] }} cfg.chart
 * @param {import('../systems/speedProfile.js').SpeedProfile} cfg.speed
 * @param {Array<{ t: number, mode: string }>} cfg.changes
 * @param {import('../systems/scoring.js').ScoreTarget[]} cfg.targets
 * @param {import('../assets/look.js').Look} cfg.look
 * @param {number} cfg.groundY
 * @param {boolean} [cfg.reducedMotion]
 * @param {(x: number, y: number) => void} [cfg.onFall]  Ha caído, y dónde.
 */
export function createGhost({ rival, chart, speed, changes, targets, look, groundY, reducedMotion = false, onFall = () => {} }) {
    const container = new Container({ label: 'ghost' });
    const dino = new Dino({ skinId: rival.skin, outfitId: rival.outfit, reducedMotion, look: packedLook(look, rival.skin, rival.outfit) });
    dino.y = groundY - DINO_SIZE.h;
    dino.alpha = GHOST.alpha;
    dino.tint = GHOST.tint;
    container.addChild(dino);
    const run = createGhostRun({
        chart, speed, changes, tape: rival.tape, body: dino,
        on: { gesture: (name) => dino.onGesture(name), land: () => dino.onLand() },
    });
    const score = createGhostScore(targets, rival.tape.ledger);

    const word = rival.name.length > NAME_MAX ? `${rival.name.slice(0, NAME_MAX - 1)}.` : rival.name;
    const name = supportsText(word) ? new Sprite(artTexture(`ghost:${word}`, wordRows(word))) : null;
    if (name !== null) {
        name.anchor.set(0.5, 1);
        name.scale.set(NAME_CELL);
        container.addChild(name);
    }

    let ground = groundY;
    let age = 0;
    /** Lo recorrido por el mundo cuando cayó (null: sigue en pie). */
    let fellAt = null;
    /** Lo que se ha arrimado para caber en el mamut (0-1). */
    let seated = 0;
    /** Con quien lo lleva (T13), solo el dibujo. */
    const still = { x: 0, y: 0 };

    /** El instante en el que el mundo estaba `gapPx` más atrás. */
    function lagged(t) {
        const want = speed.distanceAt(t) - GHOST.gapPx;
        let at = t - GHOST.gapPx / speed.speedAt(t);
        for (let i = 0; i < 2; i++) at += (want - speed.distanceAt(at)) / speed.speedAt(at);
        return at;
    }

    return {
        container,
        /** false: no se sabe cuántos puntos llevaba. */
        scored: score.fits,

        /** Los puntos que llevaba en este instante de la canción. */
        pointsAt: (t) => score.at(t),

        /**
         * @param {number} songTime
         * @param {number} dt
         * @param {{ groundY: number, speed: number, sway?: { x: number, y: number } | null }} o
         *        `sway`: lo que mueve el mamut a quien lleva.
         */
        tick(songTime, dt, { groundY: g, speed: v, sway = null }) {
            if (g !== ground) dino.y += g - ground;
            ground = g;
            age += dt;
            const at = lagged(songTime);
            if (fellAt === null && run.advance(at, g) && !rival.won) {
                fellAt = speed.distanceAt(at);
                dino.setDead();
                dino.ride(still);
                onFall(dino.x + DINO_SIZE.w / 2 + container.x, dino.y + DINO_SIZE.h / 2);
            }
            // Superado, sigue corriendo a su lado hasta el final.
            if (rival.won && run.done) run.coast(at, g);
            const behind = GHOST.gapPx + (fellAt === null ? 0 : speed.distanceAt(at) - fellAt);
            const riding = fellAt === null && dino.mode === 'charge' && sway !== null;
            if (fellAt === null) seated = Math.max(0, Math.min(1, seated + (riding ? dt : -dt) / GHOST.seatS));
            container.x = seated * GHOST.seatPx - behind;
            // Lejos ya no se ve: que no cueste.
            container.renderable = behind < dino.x + DINO_SIZE.w * 2;
            if (!container.renderable) return;
            dino.tickVisual(dt, v);
            if (fellAt === null) dino.ride(riding ? sway : still);
            if (name !== null) {
                name.position.set(dino.x + DINO_SIZE.w / 2, dino.y - NAME_GAP_PX);
                name.alpha = fellAt !== null ? 1 : Math.max(0, Math.min(1, (GHOST.nameS - age) / GHOST.nameFadeS));
            }
        },

        /** La partida ha terminado y la escena sigue viva bajo el panel. */
        idle(dt, v) {
            if (fellAt === null) dino.tickVisual(dt, v);
        },

        dispose() {
            run.dispose();
            container.parent?.removeChild(container);
            container.destroy({ children: true });
        },
    };
}
