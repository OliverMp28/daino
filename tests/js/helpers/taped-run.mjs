// Juega un nivel como lo hace la partida y lo graba (T20): pulsaciones fechadas, física a
// paso fijo, pantalla de cualquier alto, tirones y pausas.

import { createFixedStepper } from '../../../resources/js/game/systems/fixedStep.js';
import { createInputTimeline } from '../../../resources/js/game/systems/inputTimeline.js';
import { createSpawner } from '../../../resources/js/game/systems/spawner.js';
import { createRunStep } from '../../../resources/js/game/systems/runStep.js';
import { createTapeRecorder } from '../../../resources/js/game/systems/tape.js';
import { bodyFigure, bodyState } from '../../../resources/js/game/systems/physics.js';
import { MAX_PHYSICS_CATCHUP_S, PHYSICS_STEP_S } from '../../../resources/js/game/config.js';
import { speedProfileOf } from '../../../resources/js/game/systems/speedProfile.js';
import { modeChanges } from '../../../resources/js/game/systems/modeTimeline.js';
import { toSimHolds, toSimObstacles } from '../../../resources/js/game/systems/playability.js';
import { virtualPlayerScript } from '../../../resources/js/game/systems/virtualPlayer.js';
import { createFlightCourse } from '../../../resources/js/game/systems/flightCourse.js';
import { createScore, scoreTargets, triggerTimes } from '../../../resources/js/game/systems/scoring.js';

/** Números al azar que siempre son los mismos. */
export function seeded(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Lo que pulsa alguien: quien juega bien, con `errorS` de error, a toques o manteniendo, y
 * `extra` pulsaciones de más por segundo donde no toca.
 */
export function humanScript(chart, { errorS = 0, tapS = null, extra = 0, seed = 1, gestures = false } = {}) {
    const rnd = seeded(seed);
    const speed = speedProfileOf(chart);
    const holds = toSimHolds(chart.events);
    const course = createFlightCourse(chart.events);
    const script = virtualPlayerScript(toSimObstacles(chart.events), speed, () => (rnd() - 0.5) * 2 * errorS, holds, { course: course.empty ? null : course, tapS });
    const end = chart.audio.durationSec;
    for (let i = 0; i < extra * end; i++) {
        const at = rnd() * end;
        const kind = rnd() < 0.6 ? 'jump' : 'duckStart';
        script.push({ at, input: kind }, { at: at + 0.03 + rnd() * 0.4, input: kind === 'jump' ? 'jumpEnd' : 'duckEnd' });
    }
    if (gestures) for (const s of script) if (s.input === 'jump' && rnd() < 0.5) s.input = 'jumpGesture';
    return script.sort((a, b) => a.at - b.at);
}

/**
 * @param {object} chart
 * @param {Array<{ at: number, input: string }>} script
 * @param {{ frameMs?: (i: number) => number, groundY?: (t: number) => number, pauses?: number[], startT?: number, mortal?: boolean }} [opts]
 *        `mortal: false`: los choques no la acaban (para recorrer el nivel entero).
 * @returns {{ tape: object, trace: Array<object>, hitT: number | null, points: number }}
 */
export function playTaped(chart, script, { frameMs = () => 16, groundY = () => 700, pauses = [], startT = 0.013, mortal = true } = {}) {
    const speed = speedProfileOf(chart);
    const course = createFlightCourse(chart.events);
    const world = createSpawner({
        events: chart.events, speed, layer: { addChild() {}, removeChild() {} },
        createObstacle: () => ({ activate() {}, deactivate() {}, placeAt() {}, animate() {} }),
    });
    const targets = scoreTargets(chart, speed);
    const scoring = createScore(targets, { triggers: triggerTimes(chart) });
    let ground = groundY(startT);
    const body = bodyState(ground);
    const recorder = createTapeRecorder();
    const inputs = createInputTimeline();
    const run = createRunStep({
        body, world, changes: modeChanges(chart.events),
        drain: (t, press) => inputs.drainUntil(t, (a) => { recorder.input(a); press(a); }),
    });
    const stepper = createFixedStepper({ stepS: PHYSICS_STEP_S, maxCatchUpS: MAX_PHYSICS_CATCHUP_S });
    const trace = [];
    let hitT = null;
    let songT = startT;
    let next = 0;
    let pause = 0;
    stepper.advance(songT, () => {});
    for (let i = 0; songT < chart.audio.durationSec && hitT === null; i++) {
        songT += frameMs(i) / 1000;
        const g = groundY(songT);
        body.y += g - ground;
        ground = g;
        if (pause < pauses.length && pauses[pause] <= songT) {
            pause++;
            inputs.push('release', songT);
        }
        for (; next < script.length && script[next].at <= songT; next++) {
            const { input } = script[next];
            const at = Math.max(script[next].at, stepper.time ?? -Infinity);
            inputs.push(input, at);
            if (input === 'jump' || input === 'jumpGesture') scoring.press('jump', at);
            else if (input === 'duckStart') scoring.press('duckStart', at);
        }
        stepper.advance(songT, (t) => {
            recorder.step(t);
            const struck = run.step(t, ground);
            if (struck !== null) scoring.done(struck.t);
            trace.push(snapshot(body, ground, t));
            const hit = world.collisionAt(run.box, t, ground, bodyFigure(body)) !== null
                || (!course.empty && course.collisionAt(run.box, t, ground, speed.speedAt(t)));
            if (hit && mortal) hitT = t;
            return hit && mortal;
        });
        world.tick(songT, frameMs(i) / 1000, { width: 1100, groundY: ground });
        if (hitT === null) scoring.advance(songT);
    }
    if (hitT === null) scoring.finish();
    return { tape: recorder.finish(scoring.ledger()), trace, hitT, points: scoring.points, targets };
}

/** Lo que importa de un cuerpo en un paso, sin depender del alto de la pantalla. */
export function snapshot(body, ground, t) {
    return {
        t, y: body.y - ground, vy: body.vy, mode: body.mode, grounded: body.grounded, ducking: body.ducking,
        gravityDir: body.gravityDir, flyHeld: body.flyHeld, chargeT: body.chargeT, restT: body.restT, missed: body.missed,
    };
}
