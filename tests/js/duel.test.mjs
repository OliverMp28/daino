// El duelo de ecos (T16): un gigante toca un ritmo de la canción y hay que devolvérselo.
//
// Se protege:
//   - Las reglas: cualquier botón ruge; el rugido es un instante; devolver no cansa y rugir
//     al aire sí; ni mantener ni aporrear sirven; en la llamada se puede ensayar.
//   - Que sea justo a cualquier velocidad: las rocas van por tiempo, así que el margen es
//     el mismo a 350 que a 1000 px/s. Las duras castigan igual pronto que tarde; las demás
//     perdonan algo más a quien se adelanta.
//   - Cada pulsación es para la roca que viene, nunca para una que ya pasó.
//   - El ritmo es de la canción: cada respuesta cae en un golpe que se oye y repite, en el
//     mismo sitio de su frase, lo que tocó el gigante. Donde la canción no repite ritmo, no
//     hay duelo.
//   - Lo que se ve no miente: una roca arde justo mientras un rugido la devuelve, llega
//     cuando dice el simulador, y a quién le toca se sabe siempre.
//   - Una partida a cualquier ritmo de fotogramas da lo mismo que el simulador, y en práctica
//     se empieza donde empieza una llamada.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ECHO_MODE, MAX_PHYSICS_CATCHUP_S, OBSTACLE_KIND, PHYSICS_STEP_S } from '../../resources/js/game/config.js';
import { actionLeadS, applyInput, bodyFigure, bodyHitbox, bodyState, enterMode, integrateBody, strikeObstacle } from '../../resources/js/game/systems/physics.js';
import { MOVEMENT_MODES, modeOfAction, soleAction } from '../../resources/js/game/systems/modes/index.js';
import { simulateRun, timingMarginsS, toSimModes, toSimObstacles, validateChart, validatePlayability } from '../../resources/js/game/systems/playability.js';
import { virtualPlayerScript } from '../../resources/js/game/systems/virtualPlayer.js';
import { createFixedStepper } from '../../resources/js/game/systems/fixedStep.js';
import { createSpawner } from '../../resources/js/game/systems/spawner.js';
import { createModeTimeline } from '../../resources/js/game/systems/modeTimeline.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';
import { chartFrom, checkpointsOf } from '../../resources/js/game/systems/checkpoints.js';
import { createTimingLog } from '../../resources/js/game/systems/timingLog.js';
import { DUEL, RING_X, duelsOf, fistLift, giantAt, giantX, shardAt, turnAt } from '../../resources/js/game/systems/duelPath.js';
import { DINO_CENTER_X } from '../../resources/js/game/systems/geometry.js';
import { buildChart } from '../../resources/js/game/levels/charter.js';
import { buildMusicModel } from '../../resources/js/game/levels/musicModel.js';
import { MODE_CASTING, MODE_RULES, minGapBetween } from '../../resources/js/game/levels/modePlan.js';
import { DIFFICULTY_PROFILES } from '../../resources/js/game/levels/difficulty.js';
import { CHART_FORMAT_VERSION, normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { CRACKS, duelDrawings } from '../../resources/js/game/entities/duelArt.js';
import { PALETTE } from '../../resources/js/game/assets/palette.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GROUND = 1000;
const DUELLING = [{ t: 2, mode: 'echo' }];
const SPEEDS = [350, 500, 700, 1000];
const SHARDS = ['SHARD', ...ECHO_MODE.hardMs.map((ms) => `SHARD_HARD_${ms}`)];
const shards = (times, kind = 'SHARD') => toSimObstacles(times.map((t) => ({ t, type: 'obstacle', kind })));
const isShard = (e) => e.type === 'obstacle' && OBSTACLE_KIND[e.kind].mode === 'echo';
const song = async (slug) => JSON.parse(await readFile(path.join(ROOT, `database/seeds/official/baked/${slug}.json`), 'utf8'));
const chartOf = async (slug, difficulty) => {
    const { analysis, audio } = await song(slug);
    return { analysis, ...buildChart(analysis, { sha256: audio.sha256, difficulty }) };
};
const duelsIn = (chart) => duelsOf(chart, createModeTimeline(chart.events).segmentsOf('echo'));

function step(body, seconds) {
    for (let k = Math.round(seconds / PHYSICS_STEP_S); k > 0; k--) integrateBody(body, PHYSICS_STEP_S, GROUND);
}
function duellist() {
    const body = bodyState(GROUND);
    enterMode(body, 'echo');
    step(body, 0.6);
    return body;
}
/** Una roca a `leftS` de llegar. */
const strike = (body, leftS, kind = 'SHARD', speed = 700) => {
    const def = OBSTACLE_KIND[kind];
    return strikeObstacle(body, def, DINO_CENTER_X + ECHO_MODE.frontPx + leftS * speed - def.smash.faceX, speed);
};

test('cualquier botón ruge, un instante; al aire cansa y devolver no; lo pulsado cansado sale al descansar', () => {
    for (const input of ['jump', 'duckStart']) assert.equal(applyInput(duellist(), input), 'roar');
    assert.equal(applyInput(duellist(), 'jumpEnd'), null, 'soltar no hace nada');

    const body = duellist();
    applyInput(body, 'jump');
    assert.equal(strike(body, 0.1), 'smash');
    assert.equal(strike(body, 0.12), null, 'un rugido, una roca');
    assert.equal(body.restT, 0);
    step(body, ECHO_MODE.doubleTapS + 0.01);
    assert.equal(applyInput(body, 'jump'), 'roar', 'en el acto se puede volver a rugir');

    step(body, 0.03);
    assert.ok(body.restT > 0.3, 'al aire, cansa');
    assert.equal(strike(body, 0.05), null, 'mantener no la alarga');
    assert.equal(applyInput(body, 'jump'), null, 'cansado no ruge');
    step(body, ECHO_MODE.restS - 0.12);
    applyInput(body, 'jump');
    let roars = 0;
    for (let k = 0; k < 30; k++) { integrateBody(body, PHYSICS_STEP_S, GROUND); if (body.chargeT > 0) roars++; }
    assert.equal(roars, 1, 'lo pulsado poco antes de descansar no se pierde');

    // Aporrear: al tercer rugido al aire, ronco; cada roca devuelta quita uno.
    const hasty = duellist();
    const miss = () => { applyInput(hasty, 'jump'); step(hasty, 0.03); const tired = hasty.restT; step(hasty, 1); return tired; };
    assert.deepEqual([miss(), miss(), miss(), miss()].map((s) => s > ECHO_MODE.restS), [false, false, true, true]);
    applyInput(hasty, 'jump');
    strike(hasty, 0.1);
    step(hasty, 0.2);
    applyInput(hasty, 'jump');
    strike(hasty, 0.1);
    step(hasty, 0.2);
    assert.ok(miss() <= ECHO_MODE.restS, 'y quien vuelve a acertar, como nuevo');
});

test('se entra venga de donde venga y se sale a pie; el panel sabe si fue por adelantarse', () => {
    for (const y of [GROUND - 84, GROUND - 300]) {
        const body = bodyState(GROUND);
        body.y = y;
        body.gravityDir = -1;
        enterMode(body, 'echo');
        step(body, 0.6);
        assert.deepEqual([body.y, body.grounded, body.gravityDir], [GROUND - 84, true, 1]);
    }
    const { tooSoon } = MOVEMENT_MODES.echo;
    const body = duellist();
    assert.equal(tooSoon(body), false, 'sin pulsar nada no es adelantarse');
    applyInput(body, 'jump');
    step(body, 0.1);
    assert.equal(tooSoon(body), true, 'cansado');
    step(body, ECHO_MODE.restS);
    assert.equal(tooSoon(body), true, 'acaba de rugir al aire');
    step(body, 0.5);
    assert.equal(tooSoon(body), false);
    applyInput(body, 'jump');
    strike(body, 0.1);
    step(body, 0.2);
    assert.equal(tooSoon(body), false, 'lo último que hizo fue devolver');
});

test('el margen es el mismo a cualquier velocidad, y en las duras por los dos lados; la fórmula dice lo que mide el simulador', () => {
    for (const kind of SHARDS) {
        const seen = new Set();
        for (const v of SPEEDS) {
            const level = shards([5], kind);
            const ok = (off) => simulateRun(level, v, { modes: DUELLING, pressOffset: () => off }).ok;
            assert.ok(ok(0), `${kind} a ${v}`);
            let [early, late] = [0, 0];
            while (early < 0.6 && ok(-early - 0.002)) early += 0.002;
            while (late < 0.6 && ok(late + 0.002)) late += 0.002;
            const formula = timingMarginsS(kind, v);
            for (const [side, real] of [['early', early], ['late', late]]) {
                const diff = real - formula[side];
                assert.ok(diff >= -0.004 && diff <= 0.02, `${kind} a ${v} (${side}): fórmula ${(formula[side] * 1000).toFixed(0)}, simulador ${(real * 1000).toFixed(0)} ms`);
            }
            const more = kind === 'SHARD' ? ECHO_MODE.earlyS - ECHO_MODE.leadS : 0;
            assert.ok(Math.abs(early - late - more) <= 0.02, `${kind} a ${v}: ${early.toFixed(3)} / ${late.toFixed(3)}`);
            seen.add(`${formula.early} ${formula.late}`);
        }
        assert.equal(seen.size, 1, `${kind}: el mismo margen a todas`);
    }
    // No pulsar es chocar, y nadie pasa por encima.
    for (const v of SPEEDS) assert.equal(simulateRun(shards([2.3]), v, { modes: DUELLING, pressOffset: () => 1000 }).ok, false);
});

test('fallar una no hace fallar las siguientes: lo que ya pasó no se queda con ninguna pulsación', () => {
    // Con el spawner de verdad, en el orden de la partida, y sin que un choque la acabe (la
    // ronda de ensayo y «Sin choques»). También los muros del mamut.
    const still = () => ({ activate() {}, deactivate() {}, placeAt() {}, animate() {} });
    const layer = { addChild() {}, removeChild() {} };
    const times = [3, 3.57, 4.14, 4.71];
    for (const [mode, kind] of [['echo', 'SHARD_SOFT'], ['echo', 'SHARD'], ['echo', 'SHARD_HARD_85'], ['charge', 'WALL'], ['charge', 'WALL_HARD_80']]) {
        for (const speedPxS of [420, 700, 1000]) {
            const spawner = createSpawner({ events: times.map((t) => ({ t, type: 'obstacle', kind })), speedPxS, layer, createObstacle: still });
            const body = bodyState(GROUND);
            enterMode(body, mode);
            const broken = [];
            const presses = times.slice(1);
            for (let k = 0; k * PHYSICS_STEP_S < 6; k++) {
                const t = k * PHYSICS_STEP_S;
                if (presses[0] <= t) { applyInput(body, 'jump'); presses.shift(); }
                integrateBody(body, PHYSICS_STEP_S, GROUND);
                const hit = spawner.strikeAt(body, t);
                if (hit !== null) broken.push(hit.t);
                spawner.tick(t, PHYSICS_STEP_S, { width: 1280, groundY: GROUND });
            }
            assert.deepEqual(broken, times.slice(1), `${kind} a ${speedPxS}`);
        }
    }
});

test('de una pulsación que no va a servir no se dice «Perfecto», y de una que sirve nunca se dice «Cansado»', () => {
    // Una pulsación de más, a cada distancia, y otra en el golpe: lo que se diga de la segunda
    // tiene que ser lo que pasa con su roca o su muro.
    const layer = { addChild() {}, removeChild() {} };
    const createObstacle = () => ({ activate() {}, deactivate() {}, placeAt() {}, animate() {} });
    const HIT = 600;
    for (const [mode, kind] of [['echo', 'SHARD'], ['echo', 'SHARD_HARD_85'], ['charge', 'WALL'], ['charge', 'WALL_HARD_80']]) {
        const def = OBSTACLE_KIND[kind];
        const lead = MOVEMENT_MODES[mode].leadS(def);
        const said = { true: 0, false: 0 };
        let wrong = 0;
        for (let before = 13; before < 110; before++) {
            const spawner = createSpawner({ events: [{ t: HIT * PHYSICS_STEP_S, type: 'obstacle', kind }], speedPxS: 700, layer, createObstacle });
            const body = bodyState(GROUND);
            enterMode(body, mode);
            let tired = null;
            let broken = false;
            for (let k = 0; k <= HIT + 40; k++) {
                if (k === HIT && !broken) tired = MOVEMENT_MODES[mode].spent(body, def, lead, 700);
                if (k === HIT || k === HIT - before) applyInput(body, 'jump');
                integrateBody(body, PHYSICS_STEP_S, GROUND);
                spawner.tick(k * PHYSICS_STEP_S, PHYSICS_STEP_S, { width: 1280, groundY: GROUND });
                if (spawner.strikeAt(body, k * PHYSICS_STEP_S) !== null) broken = true;
            }
            if (tired === null) continue;
            said[tired]++;
            if (tired === broken) wrong++;
        }
        assert.ok(said.true > 5 && said.false > 5, `${kind}: ${JSON.stringify(said)}`);
        // En el filo (cuando deja de valer y cuando ya ha descansado) lo decide un paso de física.
        assert.ok(wrong <= 3, `${kind}: ${wrong} veces dice lo contrario de lo que pasa`);
    }
});

test('dónde hay duelo: en las canciones que repiten su ritmo; ni en las de cuerdas ni en Relajado ni en Fácil, y nunca en el clímax', async () => {
    // El tercero de los oficiales (T16.9): su riff se repite clavado y ahí ningún otro modo encaja.
    const wolves = await chartOf('running-with-the-wolves', 3);
    assert.deepEqual(wolves.report.modes.map((m) => m.mode), ['echo', 'charge', 'fly'], 'y no le quita el sitio a los demás momentos');
    assert.ok(validateChart(wolves.chart, { toleranceS: DIFFICULTY_PROFILES[3].toleranceS }).ok);
    for (const slug of ['mi-fiesta', 'whats-up-danger']) {
        for (const d of [3, 4, 5]) {
            const { chart, report } = await chartOf(slug, d);
            const label = `${slug} d${d}`;
            const span = report.modes.find((m) => m.mode === 'echo');
            assert.ok(span !== undefined, label);
            assert.ok(span.t1 <= report.climax.t0 || span.t0 >= report.climax.t1, `${label}: fuera del clímax`);
            assert.ok(validateChart(chart, { toleranceS: DIFFICULTY_PROFILES[d].toleranceS }).ok, label);
            assert.deepEqual(normalizeChart(chart).warnings, [], label);
        }
        for (const d of [1, 2]) assert.equal((await chartOf(slug, d)).chart.events.some(isShard), false, `${slug} d${d}`);
    }
    for (const slug of ['one-day', 'time', 'hope']) {
        for (const d of [2, 5]) assert.equal((await chartOf(slug, d)).chart.events.some(isShard), false, `${slug} d${d}`);
    }
});

test('T23: a un duelo no se le encadena nada: el mamut espera a que el gigante se haya ido', () => {
    const at = (mode, climax = false) => ({ mode, climax });
    assert.equal(minGapBetween(at('fly'), at('charge', true)), 0, 'del túnel al lomo, sin respirar');
    assert.equal(minGapBetween(at('fly'), at('charge')), MODE_RULES.minGapS);
    assert.equal(minGapBetween(at('echo'), at('charge', true)), MODE_RULES.minGapEchoS);
    assert.equal(minGapBetween(at('charge'), at('echo')), MODE_RULES.minGapEchoS);
});

test('el ritmo es de la canción: se responde en un golpe que se oye, en el sitio de la frase donde lo tocó el gigante', async () => {
    for (const [slug, d] of [['mi-fiesta', 3], ['mi-fiesta', 5], ['running-with-the-wolves', 3], ['whats-up-danger', 4], ['whats-up-danger', 5]]) {
        const { analysis, chart, report } = await chartOf(slug, d);
        const label = `${slug} d${d}`;
        const model = buildMusicModel(analysis);
        const rule = DIFFICULTY_PROFILES[d].echo;
        const [duel] = duelsIn(chart);
        const phrases = report.duels[0].rounds.map((r) => r.answerT - r.callT);
        assert.equal(duel.rounds.length, phrases.length, `${label}: las rondas se leen del chart como las hizo el charter`);
        assert.ok(duel.rounds.length >= 3, `${label}: ${duel.rounds.length} rondas`);

        let sounding = 0;
        for (const h of duel.hits) {
            assert.ok(Math.abs(h.t - h.call - phrases[h.round]) < 0.06, `${label}: ${h.t} está en otro sitio de su frase`);
            assert.ok(Math.abs(model.beats.reduce((a, b) => (Math.abs(b - h.t) < Math.abs(a - h.t) ? b : a)) - h.t) <= model.beatPeriodS / 2 + 0.01);
            const heard = analysis.onsets.some(([t]) => Math.abs(t - h.t) < 0.07);
            if (heard) sounding++;
        }
        assert.ok(sounding / duel.hits.length >= 0.9, `${label}: ${sounding} de ${duel.hits.length} respuestas sobre un golpe`);

        duel.rounds.forEach((r, k) => {
            const own = duel.hits.filter((h) => h.round === k);
            assert.ok(own.length >= 2 && own.length <= rule.maxHits, `${label}: ronda ${k} de ${own.length}`);
            for (let i = 1; i < own.length; i++) assert.ok(own[i].t - own[i - 1].t >= rule.minGapS - 0.02, `${label}: ${own[i].t} pegada`);
            assert.ok(r.askT < own[0].t, `${label}: la llamada acaba antes de la primera respuesta`);
            if (k > 0) {
                assert.ok(r.callT >= duel.rounds[k - 1].endT - 0.12, `${label}: no llama mientras le contestan`);
                const shape = (list) => list.map((h) => Math.round((h.call - list[0].call) / model.beatPeriodS * 4)).join(' ');
                assert.notEqual(shape(own), shape(duel.hits.filter((h) => h.round === k - 1)), `${label}: la ronda ${k} pregunta lo mismo`);
            }
        });
        // La primera enseña: en el pulso.
        for (const h of duel.hits.filter((x) => x.round === 0)) assert.ok(model.beats.some((b) => Math.abs(b - h.t) < 0.01), `${label}: ${h.t} fuera del pulso`);
        const hard = duel.hits.filter((h) => h.hard).length;
        assert.ok(hard <= Math.ceil(rule.hardShare * duel.hits.length), `${label}: ${hard} duras`);
        // Sin sorpresas: ni la de ensayo ni la primera que cuenta llevan una dura; la última, sí.
        assert.ok(duel.hits.every((h) => !h.hard || h.round >= MODE_CASTING.echo.plainRounds), `${label}: una dura demasiado pronto`);
        if (rule.hardShare > 0) assert.ok(hard > 0 && duel.hits.some((h) => h.hard && h.round >= duel.rounds.length - 2), `${label}: va a más`);
        // En Normal, ninguna: quien ha aprendido con las azules pulsa al verla llegar, y con una
        // roja eso es perder siempre en el mismo sitio (playtest, T16.10).
        assert.equal(hard > 0, d >= 4, `${label}: ${hard} duras`);
    }
    // Más dificultad, más golpes y menos rato para mirar.
    const count = async (d) => (await chartOf('whats-up-danger', d)).chart.events.filter(isShard).length;
    assert.ok(await count(5) > await count(3));
    for (let d = 2; d <= 5; d++) assert.ok(DUEL.flightS[d] < DUEL.flightS[d - 1]);
});

test('ni regalado ni injusto: lo pasa quien lleva el ritmo, a quien pulsa a ojo le cuesta, y aporrear no sirve', async () => {
    let seed = 7;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    for (const [slug, d, least] of [['mi-fiesta', 4, 0.85], ['whats-up-danger', 5, 0.8], ['running-with-the-wolves', 3, 0.9]]) {
        const { chart } = await chartOf(slug, d);
        const speed = speedProfileOf(chart);
        const modes = toSimModes(chart.events);
        const level = toSimObstacles(chart.events.filter(isShard));
        const t0 = modes.find((m) => m.mode === 'echo').t;
        const rate = (errorS, runs = 80, biasS = 0) => {
            let ok = 0;
            for (let r = 0; r < runs; r++) {
                const off = level.map(() => biasS + errorS * gauss());
                if (simulateRun(level, speed, { modes, pressOffset: (i) => off[i] }).ok) ok++;
            }
            return ok / runs;
        };
        const good = rate(0.03);
        assert.ok(good >= least, `${slug} d${d}: con ±30 ms lo pasa el ${Math.round(100 * good)} %`);
        // Con ±45 ms se nota: en el playtest, con las duras repartidas al azar, era "muy fácil". En
        // Normal, que no las tiene, se nota a quien pulsa a ojo.
        const [least2, most, errorS] = d === 3 ? [0.4, 0.94, 0.075] : [0.35, 0.94, 0.045];
        const loose = rate(errorS);
        assert.ok(loose > least2 && loose < most, `${slug} d${d}: con ±${errorS * 1000} ms lo pasa el ${Math.round(100 * loose)} %`);
        if (d === 3) {
            // Quien va siempre algo pronto, porque pulsa al ver la roca entrar, también lo pasa.
            const eager = rate(0.03, 80, -0.09);
            assert.ok(eager > 0.9, `${slug}: adelantándose 90 ms lo pasa el ${Math.round(100 * eager)} %`);
        }
        for (const every of [0.1, 0.13, 0.2, 0.3, 0.42]) {
            for (let k = 0; k < 4; k++) {
                const taps = [];
                for (let t = t0 + 0.05 + (every * k) / 4; t < level.at(-1).t + 1; t += every) taps.push({ t, cross: t, kind: 'M', tap: true, def: { action: 'echo', w: -100, h: -100, altitude: 0 } });
                const all = [...level, ...taps].sort((a, b) => a.t - b.t);
                assert.equal(simulateRun(all, speed, { modes, pressOffset: (i) => (all[i].tap ? 0 : 1000) }).ok, false, `${slug}: una cada ${every} s`);
            }
        }
    }
    // Ensayar durante la llamada no cuesta nada: se descansa de sobra antes de la primera.
    const { chart } = await chartOf('mi-fiesta', 4);
    const [duel] = duelsIn(chart);
    for (const h of duel.hits) if (h.nth === 0) assert.ok(h.t - duel.rounds[h.round].askT > ECHO_MODE.hoarseS, `ronda ${h.round}`);
});

test('lo que se ve no miente: una roca arde justo mientras un rugido la devuelve, y llega cuando choca', () => {
    const view = { width: 1280, groundY: 620 };
    for (const kind of SHARDS) {
        const def = OBSTACLE_KIND[kind];
        const chart = { events: [{ t: 2, type: 'mode', mode: 'echo' }, { t: 5, type: 'obstacle', kind, call: 3 }] };
        const [duel] = duelsOf(chart, [{ t0: 2, t1: 9 }]);
        const [hit] = duel.hits;
        assert.ok(Math.abs(hit.arriveT - (5 + actionLeadS(def))) < 1e-9);
        const out = { x: 0, y: 0, heat: 0, coming: false };
        for (let before = 0.02; before < 0.6; before += 0.02) {
            const at = hit.arriveT - before;
            const works = simulateRun(shards([5], kind), 700, { modes: DUELLING, pressOffset: () => at - 5 }).ok;
            shardAt(hit, at, view, 0.7, { x: 900, y: 500 }, out);
            if (Math.abs(at - hit.opensT) > 2 * PHYSICS_STEP_S) assert.equal(out.heat >= 1, works, `${kind}, ${before.toFixed(2)} s antes`);
        }
        shardAt(hit, hit.arriveT, view, 0.7, { x: 900, y: 500 }, out);
        assert.ok(Math.abs(out.x - DINO_CENTER_X - ECHO_MODE.frontPx) < 40, 'está en su morro');
        assert.equal(shardAt(hit, hit.arriveT + 0.01, view, 0.7, { x: 0, y: 0 }, out), null);
        assert.equal(shardAt(hit, hit.call - 0.01, view, 0.7, { x: 0, y: 0 }, out), null, 'antes del golpe no hay roca');
        // A quien no va a descansar a tiempo no se le enciende.
        shardAt(hit, hit.arriveT - 0.05, view, 0.7, { x: 0, y: 0 }, out, { restT: 0.3 });
        assert.equal(out.heat, 0);
    }
});

test('el ritmo se ve escrito en el aire, el puño baja en cada golpe y siempre se sabe a quién le toca', async () => {
    const { chart } = await song('whats-up-danger');
    const [duel] = duelsIn(chart);
    for (const width of [560, 1280, 2275]) {
        const view = { width, groundY: 620 };
        const out = { x: 0, y: 0, heat: 0, coming: false };
        for (const r of duel.rounds) {
            const own = duel.hits.filter((h) => h.call >= r.callT && h.call <= r.askT);
            const xs = own.map((h) => shardAt(h, h.call + DUEL.tossS + 0.01, view, 0.1, { x: 0, y: 0 }, out).x);
            for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1], `${width}: de izquierda a derecha`);
            assert.ok(xs[0] > DINO_CENTER_X + 120, `${width}: ninguna cuelga encima del Dino`);
        }
        assert.ok(giantX(width) <= width - 100 && giantX(width) <= DUEL.maxX);
    }
    duel.hits.forEach((h, i) => assert.equal(fistLift(duel, i % 2, h.call), -1, `golpe de ${h.call}`));
    for (const r of duel.rounds) {
        assert.equal(turnAt(duel, r.callT), 'call');
        assert.equal(turnAt(duel, r.askT + 0.2), 'answer');
        assert.equal(turnAt(duel, r.endT - 0.01), 'answer');
    }
    assert.equal(turnAt(duel, duel.t0 - 0.1), null);
    assert.equal(turnAt(duel, duel.t1), null);

    const view = { width: 1280, groundY: 620 };
    assert.equal(giantAt(duel, duel.t0 - DUEL.fallS - 0.01, view), null);
    assert.equal(giantAt(duel, duel.t0 - 0.05, view).act, 'fall');
    // Canta en el primer tiempo tras el portal, y se va.
    assert.ok(chart.music.beats.includes(duel.singT) && duel.singT > duel.t1 && duel.singT < duel.t1 + 1);
    assert.equal(giantAt(duel, duel.singT + 0.1, view).act, 'sing');
    assert.ok(giantAt(duel, duel.singT + DUEL.singS + DUEL.leaveS - 0.01, view).y < -60, 'se va por arriba');
    assert.equal(giantAt(duel, duel.singT + DUEL.singS + DUEL.leaveS, view), null);
    // Con movimiento reducido ni cae ni se mece.
    const still = [duel.t0 - 0.2, duel.t0 + 0.1, duel.t0 + 5].map((t) => giantAt(duel, t, view, true).y);
    assert.equal(new Set(still).size, 1);
});

test('la primera ronda es de ensayo: no pulsar no mata; en la segunda, sí', async () => {
    for (const [slug, d] of [['mi-fiesta', 4], ['whats-up-danger', 5]]) {
        const { chart } = await chartOf(slug, d);
        const [duel] = duelsIn(chart);
        for (const h of duel.hits) {
            assert.equal(h.soft, h.round === 0, `${slug} ${h.t}`);
            if (h.round === 1) assert.equal(h.hard, false, `${slug} ${h.t}: la primera que mata no lleva duras`);
        }
        assert.ok(duel.hits.some((h) => h.hard), `${slug}: más adelante, sí`);
        duel.rounds.forEach((r, i) => assert.equal(r.taps.length > 0, i === 0));
        const speed = speedProfileOf(chart);
        const modes = toSimModes(chart.events);
        const level = toSimObstacles(chart.events.filter(isShard));
        const quiet = simulateRun(level, speed, { modes, pressOffset: () => 1000 });
        assert.equal(quiet.ok, false);
        assert.equal(quiet.t, duel.hits.find((h) => !h.soft).t, 'cae en la primera de verdad');
    }
});

test('el aro no miente: en su golpe, cada roca está justo en su centro, y entra derecha', async () => {
    for (const slug of ['mi-fiesta', 'whats-up-danger']) {
        const { chart } = await song(slug);
        const [duel] = duelsIn(chart);
        const out = { x: 0, y: 0, heat: 0, coming: false };
        for (const width of [560, 1033, 2275]) {
            const view = { width, groundY: 620 };
            for (const d of [2, 3, 4, 5]) {
                for (const h of duel.hits) {
                    const at = (t) => ({ ...shardAt(h, t, view, DUEL.flightS[d], { x: 900, y: 400 }, out) });
                    const there = at(h.t);
                    assert.ok(Math.abs(there.x - RING_X) < 1 && Math.abs(there.y - (620 - DUEL.mouthPx)) < 1, `${slug} ${h.t} a ${width}`);
                    const before = at(h.t - 0.04);
                    assert.ok(before.x > RING_X && Math.abs(before.y - there.y) < 12, 'viene de la derecha, ya a su altura');
                }
            }
        }
    }
});

test('la partida, a cualquier ritmo de fotogramas, es la del simulador', async () => {
    const { chart } = await song('mi-fiesta');
    const speed = speedProfileOf(chart);
    const [seg] = createModeTimeline(chart.events).segmentsOf('echo');
    const events = chart.events.filter(isShard);
    const run = (frameMs, late = 0) => {
        const spawner = createSpawner({ events, speed, layer: { addChild() {}, removeChild() {} }, createObstacle: () => ({ activate() {}, deactivate() {}, placeAt() {}, animate() {} }) });
        const script = virtualPlayerScript(toSimObstacles(events), speed, () => late);
        const body = bodyState(GROUND);
        const stepper = createFixedStepper({ stepS: PHYSICS_STEP_S, maxCatchUpS: MAX_PHYSICS_CATCHUP_S });
        stepper.reset(seg.t0 - 1);
        const box = { x: 0, y: 0, w: 0, h: 0 };
        let next = 0;
        let returned = 0;
        let died = false;
        for (let t = seg.t0 - 1, f = 0; t < seg.t1 && !died;) {
            t += frameMs(f++) / 1000;
            stepper.advance(t, (st) => {
                if (st >= seg.t0) enterMode(body, 'echo');
                while (next < script.length && script[next].at <= st) applyInput(body, script[next++].input);
                integrateBody(body, PHYSICS_STEP_S, GROUND);
                if (spawner.strikeAt(body, st) !== null) returned++;
                died = spawner.collisionAt(bodyHitbox(body, box), st, GROUND, bodyFigure(body)) !== null;
                return died;
            });
            spawner.tick(t, frameMs(f) / 1000, { width: 1920, groundY: GROUND });
        }
        return { died, returned };
    };
    for (const frame of [() => 1000 / 144, () => 1000 / 60, () => 1000 / 30, () => 1000, (i) => (i % 5 === 2 ? 250 : 16)]) {
        assert.deepEqual(run(frame), { died: false, returned: events.length });
    }
    assert.equal(run(() => 16, 0.2).died, true, 'tarde es tarde');
});

test('en práctica se empieza donde empieza una llamada, con su ronda entera por delante', async () => {
    for (const slug of ['mi-fiesta', 'whats-up-danger']) {
        const { chart } = await song(slug);
        const [duel] = duelsIn(chart);
        const inside = checkpointsOf(chart).filter((c) => c.at > duel.t0 + 1 && c.at < duel.t1 - 1);
        assert.ok(inside.length >= 2, `${slug}: ${inside.length}`);
        for (const c of inside) {
            const round = duel.rounds.findIndex((r) => Math.abs(r.callT - c.at) < 1e-6);
            assert.ok(round > 0, `${slug}: ${c.at} no es el principio de una llamada`);
            assert.ok(c.t < c.at && c.t >= duel.t0, 'se oye el pulso antes');
            const rest = chartFrom(chart, c).events.filter(isShard);
            assert.equal(rest[0].t, duel.hits.find((h) => h.round === round).t, `${slug}: la primera de su ronda`);
        }
        // Y desde ahí se puede ganar lo que queda.
        const from = chartFrom(chart, inside[0]).events.filter(isShard);
        assert.ok(validatePlayability(toSimObstacles(from), speedProfileOf(chart), { modes: toSimModes(chart.events), toleranceS: 0.03 }).ok);
    }
});

test('chart: la llamada viaja con su roca desde el formato 7, y una imposible no pasa', async () => {
    assert.ok(CHART_FORMAT_VERSION >= 7);
    const { chart } = await song('mi-fiesta');
    const own = normalizeChart(chart).chart.events.filter(isShard);
    assert.ok(own.length > 10 && own.every((e) => e.call < e.t));
    const [first] = chart.events.filter(isShard);
    for (const call of [first.t, first.t + 1, -1, 'x', NaN]) {
        const { chart: clean, warnings } = normalizeChart({ ...chart, events: chart.events.map((e) => (e === first ? { ...e, call } : e)) });
        assert.equal(clean.events.find((e) => e.t === first.t && isShard(e)).call, undefined, `call ${call}`);
        assert.ok(warnings.some((w) => /llamada/.test(w)), `call ${call}: avisa`);
    }
    // Sin llamada se juega igual: la roca aparece con tiempo de verla.
    const [duel] = duelsOf({ events: [{ t: 5, type: 'obstacle', kind: 'SHARD' }] }, [{ t0: 2, t1: 9 }]);
    assert.equal(duel.hits[0].call, 5 - DUEL.uncalledS);
});

test('registro y precisión: el duelo es un modo de una sola acción, y rugir a tiempo cuenta como pulsar a tiempo', () => {
    assert.equal(modeOfAction('echo'), 'echo');
    assert.equal(soleAction('echo'), 'echo');
    const log = createTimingLog(Array.from({ length: 10 }, (_, i) => ({ t: i, action: 'echo' })));
    for (let i = 0; i < 10; i++) log.record(i + 0.02);
    assert.deepEqual(log.summary(), { presses: 10, biasMs: 20, sigmaMs: 0 });
});

test('su dibujo: colores de la paleta, una cara por grieta curada del mismo tamaño, y la última sin una pizca de rosa', () => {
    const art = duelDrawings();
    for (const [name, rows] of Object.entries(art)) {
        assert.ok(rows.every((r) => r.length === rows[0].length), name);
        assert.deepEqual([...new Set(rows.join(''))].filter((c) => c !== '.' && PALETTE[c] === undefined), [], name);
    }
    const faces = ['sing', 'eyes', ...Array.from({ length: CRACKS + 1 }, (_, n) => `head${n}`)];
    assert.equal(new Set(faces.map((n) => `${art[n][0].length}×${art[n].length}`)).size, 1, 'todas del mismo tamaño');
    const pink = (rows) => [...rows.join('')].filter((c) => c === 'P').length;
    for (let n = 1; n <= CRACKS; n++) assert.ok(pink(art[`head${n}`]) < pink(art[`head${n - 1}`]), `head${n}: menos rosa`);
    assert.equal(pink(art[`head${CRACKS}`]) + pink(art.sing), 0);
    // Una roca normal no lleva rosa (se devuelve, no se esquiva); la que pide precisión, sí; devueltas, de oro.
    assert.equal(pink(art.shard), 0);
    assert.ok(pink(art.hard) > 0);
    for (const n of ['shard', 'hard']) assert.equal(pink(art[`${n}Gold`]), 0);
});
