// El principio de Daino (T15.5, doc 14): un desierto gris y mudo, un dinosaurio que corre
// solo y tres cactus. Cada salto suena, y donde suena hay color.
//
// Aquí vive lo que pasa en el mundo; los rótulos y cuándo sale, en ui/opening.js. No es
// una partida (GameSession): no hay canción, ni reloj de audio, ni chart, ni se puede
// perder. Usa el mismo Dino, los mismos cactus y la misma física de salto.
//
// NO SE PUEDE FALLAR. El mundo se para delante del cactus hasta que se pulsa, y un salto
// dado ajusta el paso del mundo para que el cactus cruce por debajo en lo más alto: quien
// no ha jugado nunca acierta a la primera, y las tres notas salen seguidas.
//
// Se carga bajo demanda: solo lo ve quien llega por primera vez, o quien lo pide.

import { DINO_CENTER_X } from './systems/geometry.js';
import { BODY_EVENT, integrateBody } from './systems/physics.js';
import { DINO_SIZE, DT_CAP_S, OBSTACLE_KIND, PHYSICS_STEP_S, SCENERY } from './config.js';
import { Dino } from './entities/Dino.js';
import { Obstacle } from './entities/Obstacle.js';
import { Input } from './systems/input.js';
import { answerChord, callNote } from './audio/motif.js';

const KIND = 'CACTUS_SMALL';

export const OPENING = Object.freeze({
    /** Paso del mundo, y a qué distancia del Dino (de centro a centro) empieza a frenar y se para. */
    speed: 330,
    slowAt: 190,
    stopAt: 98,
    /** Un salto a menos de esto del cactus es para él; antes, es un salto y ya. */
    reach: 340,
    /** Lo que tarda el salto en llegar arriba: ahí tiene que cruzar el cactus. */
    apexS: 0.36,
    minCross: 340,
    /** Dónde nace el primero (pasado el borde) y lo que hay de uno a otro. */
    firstGap: 330,
    gap: 640,
    /** Hasta dónde llega el color de cada nota, en anchos de pantalla. */
    pulse: Object.freeze([0.16, 0.24, 0.34]),
    pulseS: 1.5,
    /** Tras el último salto: cuándo contesta la cuarta nota y cuándo estalla el color. */
    answerS: 1.05,
    bloomS: 2.25,
    /** De ahí al menú. */
    endS: 0.75,
});

/**
 * @param {object} o
 * @param {object} o.engine
 * @param {import('./audio/AudioEngine.js').AudioEngine} o.audio
 * @param {{ skin: string, outfit: string | null }} o.look
 * @param {(hint: { shown: boolean, x: number, y: number }) => void} o.onHint   Cuándo enseñar qué se pulsa, y dónde (px de pantalla).
 * @param {() => void} o.onBloom  El color acaba de estallar.
 * @param {() => void} o.onEnd
 */
export function createOpening({ engine, audio, look, onHint, onBloom, onEnd }) {
    const layers = engine.getLayers();
    const ticker = engine.getTicker();
    const def = OBSTACLE_KIND[KIND];
    const total = OPENING.pulse.length;

    const dino = new Dino({ skinId: look.skin, outfitId: look.outfit });
    let groundY = engine.getView().groundY;
    dino.y = groundY - DINO_SIZE.h;
    layers.gameLayer.addChild(dino);
    /** El centro de cada cactus, medido desde el del Dino. */
    const cacti = Array.from({ length: total }, (_, i) => {
        const o = new Obstacle(KIND);
        o.activate(false);
        layers.gameLayer.addChild(o);
        return { o, d: engine.getView().width + OPENING.firstGap - DINO_CENTER_X + i * OPENING.gap };
    });

    let notes = 0;
    let speed = OPENING.speed;
    let crossing = 0;
    let stepT = 0;
    let hinted = false;
    /** Segundos desde el último salto (−1: aún no). */
    let after = -1;
    let answered = false;
    let bloomed = false;
    let ended = false;

    const next = () => cacti[notes] ?? null;
    const dinoAt = () => [dino.x + DINO_SIZE.w / 2, dino.y + DINO_SIZE.h / 2];

    /** Suena cuando el navegador deja: la primera pulsación es la que enciende el audio. */
    function sound(name, opts) {
        const play = () => { if (!ended) audio.sound(name, opts); };
        const { ctx } = audio;
        if (ctx !== null && ctx.state === 'running') play();
        else void Promise.resolve(audio.start()).then(() => audio.ctx.resume()).then(play).catch(() => {});
    }

    function press() {
        if (ended || bloomed || !dino.grounded) return;
        dino.input('jump');
        const c = next();
        if (c === null || c.d > OPENING.reach) {
            sound('jump');
            return;
        }
        crossing = Math.max(OPENING.minCross, c.d / OPENING.apexS);
        sound('call', { freq: callNote(notes), holdS: 0.55 });
        engine.pulseWorld(...dinoAt(), OPENING.pulse[notes], OPENING.pulseS);
        notes++;
        if (notes === total) after = 0;
    }

    const release = () => { dino.input('jumpEnd'); };

    function setHint(shown) {
        if (shown === hinted) return;
        hinted = shown;
        const v = engine.getView();
        onHint({ shown, x: (dino.x + DINO_SIZE.w / 2) * v.scale, y: (groundY - DINO_SIZE.h) * v.scale });
    }

    function tick({ deltaMS }) {
        const dt = Math.min(DT_CAP_S, deltaMS / 1000);
        const view = engine.getView();
        if (view.groundY !== groundY) {
            dino.y += view.groundY - groundY;
            groundY = view.groundY;
        }

        // El paso del mundo: se para delante de un cactus sin saltar.
        const c = next();
        let want = OPENING.speed;
        if (bloomed) want = SCENERY.menuSpeed;
        else if (!dino.grounded && crossing > 0) want = crossing;
        else if (c !== null) want = OPENING.speed * Math.max(0, Math.min(1, (c.d - OPENING.stopAt) / (OPENING.slowAt - OPENING.stopAt)));
        speed = !dino.grounded && crossing > 0 ? want : speed + (want - speed) * (1 - Math.exp(-dt * (want < speed ? 16 : 7)));
        if (c !== null && c.d - speed * dt < OPENING.stopAt) speed = Math.max(0, (c.d - OPENING.stopAt) / dt);
        engine.setWorldSpeed(speed);

        stepT += dt;
        while (stepT >= PHYSICS_STEP_S) {
            stepT -= PHYSICS_STEP_S;
            if (integrateBody(dino, PHYSICS_STEP_S, groundY) & BODY_EVENT.LANDED) {
                dino.onLand();
                crossing = 0;
            }
        }
        // Parado, no trota: el mundo entero espera.
        dino.tickVisual(dt, Math.max(speed, 1));
        for (const k of cacti) {
            k.d -= speed * dt;
            const x = DINO_CENTER_X + k.d - def.w / 2;
            k.o.placeAt(x, groundY);
            k.o.visible = x < view.width && x > -def.w;
            k.o.animate(dt);
        }
        setHint(c !== null && !bloomed && dino.grounded && c.d < OPENING.reach);

        if (after < 0) return;
        after += dt;
        if (!answered && after >= OPENING.answerS) {
            answered = true;
            sound('call', { freq: callNote(total), far: 0.8, holdS: 0.9 });
        }
        if (!bloomed && after >= OPENING.bloomS) {
            bloomed = true;
            sound('bloom', { notes: answerChord() });
            engine.openWorld(...dinoAt(), { delayS: 0, lengthS: 0.7, all: true });
            onBloom();
        }
        if (after >= OPENING.bloomS + OPENING.endS && dino.grounded) end();
    }

    function end() {
        if (ended) return;
        ended = true;
        ticker.remove(tick);
        Input.off('jump', press);
        Input.off('duckStart', press);
        Input.off('jumpEnd', release);
        Input.off('duckEnd', release);
        onHint({ shown: false, x: 0, y: 0 });
        layers.gameLayer.removeChild(dino, ...cacti.map((k) => k.o));
        dino.destroy({ children: true });
        for (const k of cacti) k.o.destroy({ children: true });
        engine.setWorldSpeed(SCENERY.menuSpeed);
        // Saltado a medias: el color, de golpe.
        if (!bloomed) engine.clearVeil();
        onEnd();
    }

    engine.muteWorld();
    Input.setup();
    // En una pantalla táctil vale tocar en cualquier lado.
    Input.on('jump', press);
    Input.on('duckStart', press);
    Input.on('jumpEnd', release);
    Input.on('duckEnd', release);
    ticker.add(tick);

    return { skip: end };
}
