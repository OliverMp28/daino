// La embestida (T13): un mamut lleva al Dino y cada pulsación rompe un muro.
//
// Se protege:
//   - Las reglas: cualquier botón embiste; dura un instante; romper no cansa y fallar sí;
//     ni mantener ni aporrear sirven; llegar a un muro entero es chocar, se esté donde se esté.
//   - La sincronía: el muro revienta en el golpe (al correr, el obstáculo pasa un tercio de
//     segundo después), con margen para cualquier dificultad y a cualquier velocidad, y dos
//     golpes seguidos caben mucho más juntos que dos saltos.
//   - Los muros duros: castigan lo mismo pulsar pronto que tarde.
//   - Los márgenes de la fórmula, que usa el charter, contra el simulador.
//   - El charter: tamaños por la fuerza del golpe, acentos con tope, el galope (y su vuelta),
//     el final montado, y One Day a pie.
//   - El spawner rompe lo mismo que el simulador; un muro roto no se choca y su sitio
//     sigue vivo mientras vuelan sus trozos.
//   - El camino del mamut: llega con el portal y se queda atrás al salir.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CHARGE_MODE, MOUNT, OBSTACLE_KIND, PHYSICS_STEP_S, WALL } from '../../resources/js/game/config.js';
import { actionLeadS, applyInput, bodyState, enterMode, integrateBody, strikeObstacle } from '../../resources/js/game/systems/physics.js';
import { smashReadiness } from '../../resources/js/game/systems/modes/charge.js';
import { modeOfAction, soleAction } from '../../resources/js/game/systems/modes/index.js';
import { simulateRun, timingMarginsS, toSimObstacles, validateChart, validatePlayability } from '../../resources/js/game/systems/playability.js';
import { DINO_CENTER_X } from '../../resources/js/game/systems/geometry.js';
import { createSpawner } from '../../resources/js/game/systems/spawner.js';
import { createSpeedProfile, speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';
import { mountAt } from '../../resources/js/game/systems/mountPath.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';
import { buildChart } from '../../resources/js/game/levels/charter.js';
import { DIFFICULTY_PROFILES } from '../../resources/js/game/levels/difficulty.js';
import { PAIR_GAP } from '../../resources/js/game/levels/patterns.js';
import { ACCENT_RULES } from '../../resources/js/game/levels/accents.js';
import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { SCENES } from '../../resources/js/game/scenes/registry.js';
import { mountRows } from '../../resources/js/game/entities/mountArt.js';
import { MOUNT_POSES } from '../../resources/js/game/entities/scenery/mammothArt.js';
import { PALETTE } from '../../resources/js/game/assets/palette.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GROUND = 1000;
const RIDE = [{ t: 2, mode: 'charge' }];
const SPEEDS = [350, 500, 700, 1000];
const walls = (times, kind = 'WALL') => toSimObstacles(times.map((t) => ({ t, type: 'obstacle', kind })));
const isWall = (e) => e.type === 'obstacle' && OBSTACLE_KIND[e.kind].mode === 'charge';
const baked = async (slug) => JSON.parse(await readFile(path.join(ROOT, `database/seeds/official/baked/${slug}.json`), 'utf8'));

function step(body, seconds) {
    for (let k = Math.round(seconds / PHYSICS_STEP_S); k > 0; k--) integrateBody(body, PHYSICS_STEP_S, GROUND);
}
function mounted() {
    const body = bodyState(GROUND);
    enterMode(body, 'charge');
    step(body, 0.6);
    return body;
}

test('se monta de un brinco, venga del suelo o de lo alto, y al salir vuelve a pie', () => {
    const saddle = GROUND - 84 - CHARGE_MODE.saddlePx;
    for (const y of [GROUND - 84, GROUND - 260, GROUND - 340]) {
        const body = bodyState(GROUND);
        body.y = y;
        body.grounded = y === GROUND - 84;
        body.gravityDir = y === GROUND - 340 ? -1 : 1;
        enterMode(body, 'charge');
        step(body, 0.45);
        assert.equal(body.y, saddle, `desde ${y}: en el lomo cuando toca la primera acción`);
        assert.equal(body.grounded, true);
        assert.equal(body.gravityDir, 1);
    }
    const body = mounted();
    applyInput(body, 'jump');
    enterMode(body, 'run');
    assert.deepEqual([body.mountT, body.chargeT, body.restT], [-1, -1, 0]);
    step(body, 0.5);
    assert.equal(body.y, GROUND - 84, 'en el suelo');
});

test('cualquier botón embiste; dura un instante; en falso hay que descansar; soltar no hace nada', () => {
    for (const input of ['jump', 'duckStart']) {
        const body = mounted();
        assert.equal(applyInput(body, input), 'charge');
        assert.equal(body.chargeT, 0);
    }
    const body = mounted();
    applyInput(body, 'jump');
    applyInput(body, 'jumpEnd');
    assert.equal(body.chargeT, 0, 'soltar no la corta');
    step(body, CHARGE_MODE.activeS + 0.02);
    assert.equal(body.chargeT, -1, 'mantener no la alarga');
    assert.ok(body.restT > 0.2, 'en falso, cansa');
    assert.equal(applyInput(body, 'jump'), null, 'cansado no embiste');
    // …pero lo pulsado no se pierde: sale al descansar.
    step(body, CHARGE_MODE.recoverS);
    assert.ok(body.chargeT >= 0);
});

test('romper no cansa: en el acto se puede embestir otra vez', () => {
    const body = mounted();
    applyInput(body, 'jump');
    const def = OBSTACLE_KIND.WALL;
    const xAt = (gap) => DINO_CENTER_X + CHARGE_MODE.frontPx + gap - def.smash.faceX;
    assert.equal(strikeObstacle(body, def, xAt(CHARGE_MODE.reachPx + 5)), null, 'aún no llega');
    assert.equal(strikeObstacle(body, def, xAt(CHARGE_MODE.reachPx - 5)), 'smash');
    assert.equal(strikeObstacle(body, def, xAt(10)), null, 'una embestida, un muro');
    assert.equal(body.restT, 0);
    step(body, CHARGE_MODE.doubleTapS + 0.01);
    assert.equal(applyInput(body, 'jump'), 'charge');
});

test('pulsar en el golpe lo rompe a cualquier velocidad, con margen para la dificultad más amable; no pulsar es chocar', () => {
    for (const v of SPEEDS) {
        const level = walls([5, 6, 7, 8]);
        assert.ok(validatePlayability(level, v, { modes: RIDE, toleranceS: DIFFICULTY_PROFILES[1].toleranceS }).ok, `${v} px/s`);
        assert.equal(simulateRun(level, v, { modes: RIDE, pressOffset: () => 1000 }).ok, false, `${v}: sin pulsar`);
        // Montado, por encima no pasa nadie: ni en el brinco con el que se sube.
        assert.equal(simulateRun(walls([2.2]), v, { modes: RIDE, pressOffset: () => 1000 }).ok, false);
    }
});

test('el muro revienta en el golpe: antes de una décima y media después de pulsar', () => {
    for (const v of SPEEDS) {
        const speed = createSpeedProfile(v);
        const events = [{ t: 5, type: 'obstacle', kind: 'WALL' }];
        const spawner = createSpawner({ events, speed, layer: { addChild() {}, removeChild() {} }, createObstacle: () => ({ activate() {}, deactivate() {}, placeAt() {}, animate() {} }) });
        const body = mounted();
        let brokenAt = null;
        for (let t = 4.5; t < 6 && brokenAt === null; t += PHYSICS_STEP_S) {
            spawner.tick(t, PHYSICS_STEP_S, { width: 1600, groundY: GROUND });
            if (t >= 5 && body.chargeT < 0) applyInput(body, 'jump');
            integrateBody(body, PHYSICS_STEP_S, GROUND);
            if (spawner.strikeAt(body, t) !== null) brokenAt = t;
        }
        assert.ok(brokenAt !== null && brokenAt - 5 < 0.15, `${v} px/s: a ${((brokenAt - 5) * 1000).toFixed(0)} ms`);
        assert.ok(actionLeadS(OBSTACLE_KIND.CACTUS_SMALL) > 0.3, 'al correr, el obstáculo pasa bastante después');
    }
});

test('dos golpes caben mucho más juntos que dos saltos, y el hueco que usa el charter se deja jugar', () => {
    for (const d of [1, 2, 3, 4, 5]) {
        const tol = DIFFICULTY_PROFILES[d].toleranceS;
        for (const v of SPEEDS) {
            const gap = PAIR_GAP.chargeCharge(v, tol);
            assert.ok(gap < PAIR_GAP.jumpJump(v, tol) / 2, `d${d} a ${v}`);
            const level = walls(Array.from({ length: 12 }, (_, i) => 5 + i * gap));
            assert.ok(validatePlayability(level, v, { modes: RIDE, toleranceS: tol }).ok, `d${d} a ${v} px/s: ${gap.toFixed(2)} s`);
        }
    }
});

test('un muro duro castiga lo mismo pulsar pronto que tarde, y la fórmula dice lo que mide el simulador', () => {
    const measured = (kind, v) => {
        const level = walls([5], kind);
        const ok = (off) => simulateRun(level, v, { modes: RIDE, pressOffset: () => off }).ok;
        assert.ok(ok(0), `${kind} a ${v}`);
        let [early, late] = [0, 0];
        while (early < 0.6 && ok(-early - 0.002)) early += 0.002;
        while (late < 0.6 && ok(late + 0.002)) late += 0.002;
        return { early, late };
    };
    for (const v of SPEEDS) {
        for (const kind of ['WALL', ...WALL.hardMs.map((ms) => `WALL_HARD_${ms}`)]) {
            const real = measured(kind, v);
            const formula = timingMarginsS(kind, v);
            for (const side of ['early', 'late']) {
                const diff = real[side] - formula[side];
                assert.ok(diff >= -0.012 && diff <= 0.02, `${kind} a ${v} (${side}): fórmula ${(formula[side] * 1000).toFixed(0)}, simulador ${(real[side] * 1000).toFixed(0)} ms`);
            }
            if (kind !== 'WALL') assert.ok(Math.abs(real.early - real.late) <= 0.045, `${kind} a ${v}: ${JSON.stringify(real)}`);
        }
    }
});

test('aporrear no vale: en los oficiales, a ningún ritmo se llega ni a la mitad del tramo', async () => {
    for (const slug of ['last-christmas', 'running-with-the-wolves', 'mi-fiesta', 'whats-up-danger']) {
        const { chart } = await baked(slug);
        const speed = speedProfileOf(chart);
        const t0 = chart.events.find((e) => e.type === 'mode' && e.mode === 'charge').t;
        const level = toSimObstacles(chart.events.filter(isWall));
        for (const every of [0.12, 0.16, 0.2, 0.25, 0.3, 0.4]) {
            let reached = 0;
            for (let k = 0; k < 6; k++) {
                const taps = [];
                for (let t = t0 + 0.05 + (every * k) / 6; t < level.at(-1).t + 1; t += every) taps.push({ t, cross: t, kind: 'M', tap: true, def: { action: 'charge', w: -100, h: -100, altitude: 0 } });
                const all = [...level, ...taps].sort((a, b) => a.t - b.t);
                const run = simulateRun(all, speed, { modes: [{ t: t0, mode: 'charge' }], pressOffset: (i) => (all[i].tap ? 0 : 1000) });
                reached += run.ok ? 1 : level.filter((w) => w.t < run.t).length / level.length;
            }
            assert.ok(reached / 6 < 0.5, `${slug}, una pulsación cada ${every} s: ${((100 * reached) / 6).toFixed(0)} %`);
        }
    }
});

test('charter: el muro es tan alto como fuerte suena su golpe; los duros, con tope; todo se deja jugar', async () => {
    for (const [slug, difficulty] of [['mi-fiesta', 4], ['running-with-the-wolves', 3], ['last-christmas', 1], ['last-christmas', 5]]) {
        const { analysis, audio } = await baked(slug);
        const { chart, report } = buildChart(analysis, { sha256: audio.sha256, difficulty });
        const label = `${slug} d${difficulty}`;
        const own = chart.events.filter(isWall);
        assert.ok(own.length >= 7, `${label}: ${own.length} muros`);
        const hard = own.filter((e) => OBSTACLE_KIND[e.kind].accentOf !== undefined).length;
        assert.ok(hard <= Math.ceil(ACCENT_RULES.maxShare.charge * own.length), `${label}: ${hard} duros de ${own.length}`);
        if (difficulty === 1) assert.equal(hard, 0, 'en Relajado, ninguno');
        assert.ok(new Set(own.map((e) => e.kind)).size >= 3, `${label}: de varios tamaños`);
        assert.ok(validateChart(chart, { toleranceS: DIFFICULTY_PROFILES[report.difficulty].toleranceS }).ok, label);
        assert.deepEqual(normalizeChart(chart).warnings, [], label);
    }
});

test('charter: el mundo galopa mientras va montado y luego vuelve a lo que tocaba', async () => {
    const { analysis, audio } = await baked('running-with-the-wolves');
    const { chart, report } = buildChart(analysis, { sha256: audio.sha256, difficulty: 3 });
    const speed = speedProfileOf(chart);
    const ride = report.modes.find((m) => m.mode === 'charge');
    const before = speed.speedAt(ride.t0 - 0.5);
    assert.ok(speed.speedAt(ride.t0 + 1) >= before * 1.15, 'se nota');
    assert.equal(speed.speedAt(ride.t1 + 1.5), before);
    assert.ok(speed.speedAt(ride.t0 + 1) <= speed.speedAt(report.climax.t0 + 1), 'antes del clímax no lo adelanta');
    // Y por dificultad: nunca más que corriendo en la siguiente.
    for (const d of [1, 2, 3, 4]) assert.ok(DIFFICULTY_PROFILES[d].ridePxS <= Math.max(DIFFICULTY_PROFILES[d + 1].maxSpeedPxS, 1000));
});

test('una canción corta acaba a lomos del mamut: sin portal de salida, y el nivel termina con él', async () => {
    for (const slug of ['last-christmas', 'sugar-red']) {
        const { chart } = await baked(slug);
        assert.deepEqual(chart.events.filter((e) => e.type === 'mode').map((e) => e.mode), ['charge'], slug);
        const last = chart.events.filter(isWall).at(-1);
        assert.ok(playEndSec(chart, chart.audio.durationSec) >= last.t + 1, slug);
    }
});

test('One Day se cuenta andando: su historia no admite que nadie se suba a nada', async () => {
    const { chart, analysis, audio } = await baked('one-day');
    assert.equal(chart.events.some((e) => e.type === 'mode'), false);
    assert.equal(SCENES['one-day'].story.modes, false);
    assert.ok(buildChart(analysis, { sha256: audio.sha256, difficulty: 1 }).report.modes.length > 0, 'la misma canción sin su historia, sí');
});

test('spawner: un muro roto no se choca, avisa a su dibujo y no se recicla hasta que caen sus trozos', () => {
    const log = [];
    const spawner = createSpawner({
        events: [{ t: 5, type: 'obstacle', kind: 'WALL' }],
        speed: createSpeedProfile(700),
        layer: { addChild() {}, removeChild() {} },
        createObstacle: () => ({ activate() {}, deactivate() { log.push('fuera'); }, placeAt() {}, animate() {}, onSmashed(v) { log.push(`roto a ${v}`); } }),
    });
    const cross = 5 + actionLeadS(OBSTACLE_KIND.WALL);
    const plane = { x: DINO_CENTER_X + CHARGE_MODE.frontPx - 10, y: 0, w: 10, h: 1000 };
    spawner.tick(cross, 0.016, { width: 1600, groundY: GROUND });
    assert.equal(spawner.collisionAt(plane, cross + 0.01, GROUND), 'WALL', 'entero, se choca');
    const body = mounted();
    applyInput(body, 'jump');
    const hit = spawner.strikeAt(body, cross - 0.02);
    assert.equal(hit.kind, 'WALL');
    assert.equal(spawner.strikeAt(body, cross - 0.01), null, 'solo una vez');
    assert.equal(spawner.collisionAt(plane, cross + 0.01, GROUND), null, 'roto, no');
    spawner.tick(cross + 0.7, 0.016, { width: 1600, groundY: GROUND });
    assert.deepEqual(log, ['roto a 700'], 'sigue vivo: sus trozos vuelan');
    spawner.tick(cross + 2.5, 0.016, { width: 1600, groundY: GROUND });
    assert.deepEqual(log, ['roto a 700', 'fuera']);
});

test('el mamut llega con el portal, no se mueve mientras lo lleva y se queda atrás; con la canción, no se va', () => {
    const rides = [{ t0: 30, t1: 45 }];
    assert.equal(mountAt(rides, 30 - MOUNT.arriveS - 0.01), null);
    let prev = -Infinity;
    for (let t = 30 - MOUNT.arriveS; t < 30; t += 0.05) {
        const p = mountAt(rides, t);
        assert.ok(p.act === 'arrive' && p.x >= prev, 'siempre hacia el Dino');
        prev = p.x;
    }
    assert.ok(Math.abs(prev - MOUNT.xPx) < 2, 'llega a tiempo');
    for (const t of [30, 37, 44.99]) assert.deepEqual(mountAt(rides, t), { x: MOUNT.xPx, act: 'ride' });
    assert.equal(mountAt(rides, 45.5).act, 'leave');
    assert.ok(mountAt(rides, 45 + MOUNT.leaveS - 0.01).x < -180, 'fuera de la vista');
    assert.equal(mountAt(rides, 45 + MOUNT.leaveS), null);
    assert.equal(mountAt([{ t0: 30, t1: Infinity }], 1000).act, 'ride');
});

test('su dibujo: todas las posturas del mismo tamaño, con colores de la paleta, la frente donde choca y la manta debajo del Dino', () => {
    const sizes = new Set();
    for (const pose of MOUNT_POSES) {
        const rows = mountRows(pose);
        sizes.add(`${rows[0].length}×${rows.length}`);
        assert.ok(rows.every((r) => r.length === rows[0].length), pose);
        assert.deepEqual([...new Set(rows.join(''))].filter((c) => c !== '.' && PALETTE[c] === undefined), [], pose);
        // La celda del plano de choque cae dentro de su cabeza (el contorno ocupa una celda).
        const col = (DINO_CENTER_X + CHARGE_MODE.frontPx - MOUNT.xPx) / 4;
        assert.ok(rows.some((r) => '<>!'.includes(r[col - 1])), `${pose}: hay cabeza en la columna ${col}`);
        assert.ok(rows.some((r) => r.slice(14, 22).includes('(')), `${pose}: la manta`);
    }
    assert.equal(sizes.size, 1, [...sizes].join(' '));
});

test('registro: cada acción tiene un modo, y los modos de una sola acción lo dicen', () => {
    assert.deepEqual(['jump', 'duck', 'ring', 'flip', 'charge'].map(modeOfAction), ['run', 'run', 'run', 'flip', 'charge']);
    assert.deepEqual(['run', 'flip', 'fly', 'charge'].map(soleAction), [null, 'flip', null, 'charge']);
});

test('las grietas de un muro duro dicen la verdad: arden justo mientras embestir lo rompe (T14)', () => {
    for (const [kind, def] of Object.entries(OBSTACLE_KIND).filter(([, d]) => d.hotSprite !== undefined)) {
        for (const speed of [450, 700, 1000]) {
            const cross = 3;
            for (let before = 0.02; before < 0.9; before += 0.02) {
                const press = cross - before;
                const obstacle = { t: cross - def.actionLeadS, kind, def, cross };
                const ok = simulateRun([obstacle], speed, { modes: [{ t: 0.5, mode: 'charge' }], pressOffset: () => press - obstacle.t }).ok;
                const ready = smashReadiness(def, before, speed);
                // Un paso de física de margen en el borde: ahí puede salir de las dos maneras.
                const edge = Math.abs(before - (def.smash.freshS + def.smash.reachPx / speed)) < 2 * PHYSICS_STEP_S;
                if (!edge) assert.equal(ok, ready === 1, `${kind} a ${speed}: pulsando ${before.toFixed(2)} s antes`);
            }
        }
        assert.equal(smashReadiness(def, 5, 700), 0, 'de lejos, apagadas');
    }
});

test('un muro duro se apaga al fallar: nadie se estrella contra uno que arde (T14)', () => {
    const [, def] = Object.entries(OBSTACLE_KIND).find(([, d]) => d.hotSprite !== undefined);
    for (const [, hard] of Object.entries(OBSTACLE_KIND).filter(([, d]) => d.hotSprite !== undefined)) {
        const speed = 760;
        const [cross, at] = [3, 3 - hard.smash.freshS - hard.smash.reachPx / speed - 0.12];
        const body = bodyState(1000);
        enterMode(body, 'charge');
        let seen = 0;
        for (let t = 1; t < cross; t += PHYSICS_STEP_S) {
            if (Math.abs(t - at) < PHYSICS_STEP_S / 2) applyInput(body, 'jump');
            integrateBody(body, PHYSICS_STEP_S, 1000);
            const ready = smashReadiness(hard, cross - t, speed, body);
            if (t > at + PHYSICS_STEP_S) assert.equal(ready, 0, `a ${(cross - t).toFixed(2)} s`);
            else seen = Math.max(seen, ready);
        }
        assert.ok(seen > 0.5, 'antes de fallar se estaba encendiendo');
    }
    // Una embestida a tiempo lo mantiene ardiendo hasta que revienta, y una que ya ha roto otro no lo apaga.
    assert.equal(smashReadiness(def, 0.05, 760, { chargeT: 0.02, restT: 0 }), 1);
    assert.equal(smashReadiness(def, 0.1, 760, { chargeT: -1, restT: 0 }), 1);
    assert.equal(smashReadiness(def, 2, 760, { chargeT: 0.3, restT: 0 }), 0);
    assert.ok(smashReadiness(def, 0.5, 760, { chargeT: -1, restT: 0.2 }) > 0, 'descansará antes de que llegue');
});
