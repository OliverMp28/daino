// El último tramo de La primera canción (T21.5, doc 14): lo que hace falta para contarlo y no
// tiene ningún otro nivel. Lo pide la historia (`finale`, scenes/stories/firstSong.js); lo pone
// en marcha la partida (GameSession), que le dice por dónde va la canción y qué se rompe.
//
//   el clímax   de algunos muros sale alguien, y en cuanto cae corre detrás de Daino;
//   el alba     no hay nada que esquivar: por fin se les ve a todos, y el mundo va frenando;
//   se para     donde hay un fuego. Es la única vez que Daino deja de correr;
//   la coda     se acaba la canción. No es otra pantalla ni un vídeo: se sigue jugando, con la
//               única tecla de siempre, y no se puede fallar;
//   se van      todos, por la derecha. El último, Daino, cuando lo diga quien juega (T21.6).
//
// Quién corre y dónde, en entities/scenery/packPlan.js y crowdPlan.js. Se carga bajo demanda, con
// su nivel.

import { DINO_SIZE, OBSTACLE_KIND, PHYSICS_STEP_S } from './config.js';
import { answerChord, callNote } from './audio/motif.js';
import { rimOf, shaded } from './entities/scenery/packArt.js';
import { PACK } from './entities/scenery/packPlan.js';
import { rgbToNumber } from './scenes/color.js';
import { BACKLIGHT, CODA, FINALE, exitX, paceAt, planFrees } from './systems/finalePlan.js';
import { BODY_EVENT, integrateBody } from './systems/physics.js';
import { keycap } from '../ui/kit.js';

const GOLD = 0xffd24a;
const DUST = 0xd9a488;

/**
 * @param {object} o
 * @param {object} o.engine  @param {import('./audio/AudioEngine.js').AudioEngine} o.audio  @param {object} o.hud
 * @param {import('./entities/Dino.js').Dino} o.dino
 * @param {object | null} o.lights  Las luces que lleva detrás (entities/StoryLights.js).
 * @param {object} o.callView       Las cuatro del cielo (entities/FarCall.js).
 * @param {{ burst: Function }} o.bursts
 * @param {{ moments: Array<{ id: string, t: number }> }} o.story  La historia, ya colocada en su canción.
 * @param {object} o.def            Su `finale`.
 * @param {object} o.chart
 * @param {{ count: number, looks: Array<{ skin: string, outfit: string | null }> }} o.mine
 * @param {AudioBuffer | null} o.music   Lo que suena al contestar todos; null, no ha llegado.
 * @param {AudioBuffer | null} o.farewell  Y al irse él.
 * @param {boolean} o.still         Movimiento reducido.
 * @param {number} o.startAt
 * @param {{ from: number, to: number }} o.day  La hora a la que se acaba la canción, y la que llega después.
 * @returns {object | null}         null si el escenario no lo tiene.
 */
export function createFinale({ engine, audio, hud, dino, lights, callView, bursts, story, def, chart, mine, music, farewell, still, startAt, day }) {
    const pack = engine.getPack?.() ?? null;
    if (pack === null) return null;
    const crowd = engine.getCrowd?.() ?? null;
    const at = Object.fromEntries(story.moments.map((m) => [m.id, m.t]));
    const bar = (n) => at.call + n * def.barS;
    const beatS = def.barS / 4;
    const times = { dawnT: at.dawn, slowsT: bar(def.slowsFrom), restT: at.rest };
    const walls = chart.events.filter((e) => e.type === 'obstacle' && OBSTACLE_KIND[e.kind].smash !== undefined).map((e) => e.t);
    const plan = planFrees(walls, { climaxT: at.call, sunriseT: at.sunrise, frees: def.frees, barS: def.barS });
    const gone = plan.filter((p) => p.t < startAt);
    const pending = plan.filter((p) => p.t >= startAt);
    /** Lo que pasa a su hora: en orden de canción, cada cosa una vez. */
    const script = [];
    const when = (t, fn) => { if (t >= startAt) script.push({ t, fn }); };
    const center = () => [dino.x + DINO_SIZE.w / 2, dino.y + DINO_SIZE.h / 2];
    const spark = (x, y, count, color = GOLD) => {
        if (!still) bursts.burst({ x, y, count, color, speedMin: 80, speedMax: 300, gravity: 260, lifeS: 0.6, upBias: 0.4 });
    };

    const smooth = (k) => { const u = Math.max(0, Math.min(1, k)); return u * u * (3 - 2 * u); };
    /** Cuánto sol tienen detrás, él y los demás. */
    let shade = -1;
    function backlight(k) {
        // A escalones: cambiar el color de todos en cada fotograma no se nota y cuesta.
        const step = Math.round(k * 24) / 24;
        if (step === shade) return;
        shade = step;
        pack.backlight(step);
        dino.backlight(step, rgbToNumber(shaded([1, 1, 1], step)), rimOf(dino.outfitId));
    }
    backlight(0);
    pack.reset();
    // Los que no caben a su lado van por la otra orilla.
    const near = Math.min(mine.count, PACK.mine);
    pack.setMine(near, mine.looks);
    crowd?.setCount(mine.count - near, mine.looks.map((l) => l.outfit));
    crowd?.reset();
    pack.settle({ who: gone.filter((p) => p.who !== null).map((p) => p.who), count: gone.filter((p) => p.who === null).length });
    // Si alguien llegó antes, el fuego ya arde cuando se ve.
    pack.light(pack.seated > 0);

    function release({ who }, from) {
        const r = pack.free(who, from);
        if (r === null) return;
        const { t: now } = clock;
        if (who === null) {
            when(now + FINALE.wakeS, () => {
                pack.warm(r);
                spark(r.x, clock.groundY - r.y - 40, 5);
            });
            return;
        }
        when(now + FINALE.lightS, () => {
            const done = () => {
                pack.warm(r);
                pack.flash(who);
                const c = pack.chestOf(who);
                spark(c.x, c.y, 16);
            };
            if (lights === null) done();
            else lights.give(who, () => pack.chestOf(who), done);
        });
    }

    // ---------- El guion ----------
    when(at.sunrise, () => {
        const [x, y] = center();
        engine.openWorld?.(x, y, { delayS: 0, lengthS: 0.9 });
        for (const [count, color] of [[18, GOLD], [12, 0xffffff]]) spark(x, y, count, color);
        pack.flash();
    });
    for (const step of [1, 2, 3]) when(at.dawn + (step - 1) * 0.16, () => hud.setQuiet?.(step));
    when(at.dawn + FINALE.wideS, () => {
        pack.wide();
        crowd?.enter();
    });
    // Esta vez llama él: cuatro luces vacías en el cielo, y cada quien llena la suya.
    for (let i = 0; i < 4; i++) {
        when(bar(def.calls) + i * beatS, () => {
            const [x, y] = center();
            const spot = { x, y: y - 40 };
            if (i === 0) callView.begin(spot, engine.getView());
            callView.note(spot);
        });
    }
    def.answers.forEach(({ who, bar: n }, i) => {
        when(bar(n), () => {
            pack.sing(who, true);
            pack.flash(who);
        });
        when(bar(n) + 2 * beatS, () => {
            pack.flash(who);
            callView.answered(i + 1);
        });
        when(bar(n) + 3.4 * beatS, () => pack.sing(who, false));
    });
    when(at.rest, () => pack.rest());
    when(at.rest + 0.3, () => {
        const f = pack.fireSpot();
        callView.take({ x: f.x - DINO_SIZE.w / 2, y: f.y - DINO_SIZE.h * 0.4 });
    });
    when(at.rest + 1.05, () => {
        const f = pack.fireSpot();
        pack.light(true);
        spark(f.x, f.y, 22);
    });
    when(at.rest + FINALE.sitS, () => dino.rest(true));

    const clock = { t: startAt, groundY: 0 };

    // ---------- La coda ----------
    /** @type {null | { s: number, stage: 'grey' | 'waits' | 'sings' | 'alone' | 'leaves', notes: number, lastS: number, sungS: number, goS: number, step: number, dustT: number, fromX: number, grey: boolean, idle: boolean }} */
    let coda = null;
    let bed = null;
    let hint = null;

    function showHint(on) {
        if (hint === null) {
            if (!on) return;
            const touch = matchMedia('(pointer: coarse)').matches;
            const root = document.createElement('div');
            root.className = 'daino-opening';
            hint = document.createElement('div');
            hint.className = 'daino-opening__hint';
            hint.setAttribute('role', 'status');
            hint.setAttribute('aria-label', touch ? 'Toca la pantalla' : 'Pulsa Espacio');
            hint.appendChild(keycap(touch ? 'Toca' : 'Espacio'));
            root.appendChild(hint);
            document.body.appendChild(root);
        }
        const v = engine.getView();
        hint.style.left = `${Math.round((dino.x + DINO_SIZE.w / 2) * v.scale)}px`;
        hint.style.top = `${Math.round((clock.groundY - DINO_SIZE.h) * v.scale)}px`;
        hint.dataset.shown = String(on);
    }

    function answer() {
        coda.stage = 'sings';
        coda.sungS = 0;
        showHint(false);
        bed = music === null ? null : audio.playBed(music);
        if (bed === null) {
            audio.sound('call', { freq: callNote(3), holdS: 0.9 });
            audio.sound('bloom', { notes: answerChord() });
        }
        engine.holdWorld?.(false);
        const [x, y] = center();
        engine.openWorld?.(x, y, { delayS: 0, lengthS: CODA.bloomS, all: true });
        engine.answerWorld?.(4);
        pack.singAll(true);
        pack.flash();
        dino.input('jump');
    }

    /** Y el último. */
    function go() {
        coda.stage = 'leaves';
        coda.goS = 0;
        coda.fromX = dino.x;
        showHint(false);
        bed?.stop(0.5);
        bed = farewell === null ? null : audio.playBed(farewell);
        if (bed === null) audio.sound('bloom', { notes: answerChord() });
        dino.input('jump');
    }

    /** Es la única vez que cruza la pantalla. */
    function runsOff(dt) {
        const { width } = engine.getView();
        if (dino.x > width + DINO_SIZE.w) return;
        dino.x = exitX(coda.goS, { from: coda.fromX, to: width + DINO_SIZE.w * 0.5 });
        coda.dustT += dt;
        if (coda.dustT < 0.06 || !dino.grounded) return;
        coda.dustT = 0;
        bursts.burst({ x: dino.x + 16, y: clock.groundY - 2, count: 2, color: DUST, speedMin: 20, speedMax: 90, gravity: 200, lifeS: 0.4, upBias: 0.4 });
    }

    return {
        /** La hora del cielo mientras dura la coda; null, la de la canción. */
        get hour() {
            if (coda === null || coda.sungS === 0) return null;
            return day.from + (day.to - day.from) * smooth(coda.sungS / CODA.dayS);
        },
        /** Lo de la historia que depende de quién juega. */
        says: (only) => ({ fallen: mine.count > 1, once: mine.count === 1, unfallen: mine.count === 0, arrived: pack.seated > 0, first: pack.seated === 0 })[only] === true,
        tells: (text) => text.replace('{n}', mine.count.toLocaleString('es-ES')),
        /** ¿Ya ha recogido uno de los cuatro su luz? */
        hasFreed: (who) => gone.some((p) => p.who === who),
        pace: (t) => paceAt(t, times).k,
        /** ¿Está a punto de salir alguien de un muro, o va por el aire? */
        frees: (t) => plan.some((p) => t > p.t - 0.3 && t < p.t + PACK.throwS),

        /** Un muro roto en su golpe `t`: de ahí sale quien toque. */
        onSmash(t, from) {
            const i = pending.findIndex((p) => p.t === t);
            if (i >= 0) release(pending.splice(i, 1)[0], from);
        },
        /** Cuando ya corren todos juntos, si salta él saltan todos. */
        onJump() {
            if (pack.place === 'behind') return;
            pack.cheer(dino.x + DINO_SIZE.w / 2);
            if (dino.resting) {
                dino.rest(false);
                when(clock.t + FINALE.sitS, () => dino.rest(true));
            }
        },
        /** @param {number} t @param {{ groundY: number, speed: number }} o  `speed`: la del nivel, sin frenar. */
        tick(t, { groundY, speed }) {
            clock.t = t;
            clock.groundY = groundY;
            while (pending.length > 0 && t > pending[0].t + FINALE.missedS) release(pending.shift(), { x: 330, up: 60 });
            for (let i = 0; i < script.length; i++) {
                if (script[i].t > t) continue;
                const [{ fn }] = script.splice(i--, 1);
                fn();
            }
            const { leftS } = paceAt(t, times);
            if (leftS !== null) pack.nears(leftS * speed);
            backlight(BACKLIGHT.rest * smooth((t - at.dawn) / BACKLIGHT.inS));
            if (still) pack.arrange();
        },

        // ---------- Se acaba la canción ----------
        get inCoda() { return coda !== null; },
        startCoda() {
            coda = { s: 0, stage: 'grey', notes: 0, lastS: 0, sungS: 0, goS: 0, step: 0, dustT: 0, fromX: 0, grey: false, idle: false };
            engine.holdWorld?.(true);
            coda.grey = engine.silenceWorld?.(-30, clock.groundY - DINO_SIZE.h / 2, { lengthS: CODA.greyS }) === true;
        },
        /** Da igual qué se pulse: aquí solo hay una cosa que hacer. */
        press() {
            if (coda === null || !dino.grounded) return;
            if (coda.stage === 'alone') {
                go();
                return;
            }
            if (coda.stage === 'sings' || coda.stage === 'leaves') {
                dino.input('jump');
                return;
            }
            if (coda.stage !== 'waits' || coda.notes >= CODA.pulse.length) return;
            dino.input('jump');
            audio.sound('call', { freq: callNote(coda.notes), holdS: 0.55 });
            engine.pulseWorld?.(...center(), CODA.pulse[coda.notes], CODA.pulseS);
            coda.notes++;
            coda.lastS = coda.s;
            // Con cada nota, alguien más levanta la cabeza.
            pack.rise();
        },
        /** @param {number} dt  @returns {boolean}  Ha terminado. */
        tickCoda(dt, { groundY }) {
            clock.groundY = groundY;
            coda.s += dt;
            coda.step += dt;
            while (coda.step >= PHYSICS_STEP_S) {
                coda.step -= PHYSICS_STEP_S;
                if (integrateBody(dino, PHYSICS_STEP_S, groundY) & BODY_EVENT.LANDED) dino.onLand();
            }
            // De pie y quieto, o a la carrera.
            dino.tickVisual(dt, coda.stage === 'leaves' ? 560 : 1);
            const frozen = coda.stage === 'grey' || coda.stage === 'waits';
            if (still) pack.arrange();
            else if (frozen) pack.tick(dt);
            if (coda.stage === 'grey' && coda.s >= CODA.waitS) {
                coda.stage = 'waits';
                coda.lastS = coda.s;
                if (coda.grey) engine.muteWorld?.();
                dino.rest(false);
            }
            if (coda.stage === 'waits') {
                const all = coda.notes >= CODA.pulse.length;
                showHint(!all && dino.grounded);
                if (all && coda.s - coda.lastS >= CODA.answerS) answer();
                else if (!all && coda.s - coda.lastS > (coda.idle ? CODA.everyS : CODA.idleS)) {
                    coda.idle = true;
                    this.press();
                }
                return false;
            }
            if (frozen) return false;
            const was = coda.sungS;
            coda.sungS += dt;
            engine.setSkyHour?.(this.hour);
            backlight(BACKLIGHT.rest + (BACKLIGHT.coda - BACKLIGHT.rest) * smooth(coda.sungS / BACKLIGHT.codaS));
            const reached = (s) => was < s && coda.sungS >= s;
            if (reached(CODA.singS)) pack.singAll(false);
            if (still) {
                const k = 1 - smooth((coda.sungS - CODA.leaveS) / CODA.fadeS);
                pack.fade(k);
                crowd?.fade(k);
            } else {
                if (reached(CODA.leaveS)) pack.leave();
                if (reached(CODA.farS)) crowd?.leave();
            }
            if (coda.stage === 'sings' && coda.sungS >= CODA.aloneS) coda.stage = 'alone';
            if (coda.stage === 'alone') {
                const waited = coda.sungS - CODA.aloneS;
                showHint(waited > 0.5 && dino.grounded);
                if (waited > CODA.turnS && dino.grounded) go();
                return false;
            }
            if (coda.stage !== 'leaves') return false;
            coda.goS += dt;
            if (hint !== null && coda.goS > 0.6) {
                hint.parentElement.remove();
                hint = null;
            }
            if (still) dino.alpha = Math.max(0, 1 - coda.goS / CODA.runUpS);
            else runsOff(dt);
            return coda.goS >= CODA.endS;
        },

        dispose() {
            hint?.parentElement?.remove();
            hint = null;
            bed?.stop(0.4);
            bed = null;
            hud.setQuiet?.(0);
            engine.holdWorld?.(false);
            pack.reset();
            crowd?.reset();
        },
    };
}
