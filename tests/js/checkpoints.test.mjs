// Modo práctica (T11.1): dónde están los puntos de control, que lo que se juega
// desde cada uno es justo, y que la partida empieza a mitad de canción sin arrastrar
// lo que pasó antes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { CHECKPOINT_RULES, chartFrom, checkpointsOf, lastCheckpoint } from '../../resources/js/game/systems/checkpoints.js';
import { createModeTimeline } from '../../resources/js/game/systems/modeTimeline.js';
import { MOVEMENT_MODES } from '../../resources/js/game/systems/modes/index.js';
import { validateChart } from '../../resources/js/game/systems/playability.js';
import { createSongDirector } from '../../resources/js/game/systems/songDirector.js';
import { createSpeedCues } from '../../resources/js/game/systems/speedCues.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';
import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { DIFFICULTY_PROFILES } from '../../resources/js/game/levels/difficulty.js';

const BAKED = new URL('../../database/seeds/official/baked/', import.meta.url);
const OFFICIALS = readdirSync(BAKED)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ slug: f.replace('.json', ''), chart: normalizeChart(JSON.parse(readFileSync(new URL(f, BAKED), 'utf8')).chart).chart }));

/** Lo que la partida juega de verdad desde un punto: sin los modos ni las notas de antes, y ya en el que rige. */
function playedFrom(chart, c) {
    const local = chartFrom(chart, c);
    const mode = createModeTimeline(chart.events).modeAt(c.t);
    const events = local.events.filter((e) => (e.type !== 'mode' && e.type !== 'hold') || e.t > c.t);
    return { ...local, events: mode === 'run' ? events : [{ t: c.t, type: 'mode', mode }, ...events] };
}

test('todo oficial tiene puntos de control, y al caer se pierde poco', () => {
    for (const { slug, chart } of OFFICIALS) {
        const points = checkpointsOf(chart);
        assert.ok(points.length >= 2, `${slug}: ${points.length} puntos`);
        const timeline = createModeTimeline(chart.events);
        for (let i = 1; i < points.length; i++) {
            const inMode = timeline.segments.some((s) => MOVEMENT_MODES[s.mode].steady !== true && s.t0 <= points[i - 1].at + 1e-6 && s.t1 >= points[i].at - 1e-6);
            const gap = points[i].at - points[i - 1].at;
            assert.ok(gap > 1, `${slug}: dos puntos pegados en ${points[i].at}`);
            // Dentro de la antigravedad y del vuelo no hay puntos: dura lo que dura el modo. En el mamut, sí.
            if (!inMode) assert.ok(gap <= CHECKPOINT_RULES.everyS + 2 * CHECKPOINT_RULES.minGapS, `${slug}: ${gap.toFixed(1)} s sin punto en ${points[i].at.toFixed(1)}`);
        }
    }
});

test('se empieza corriendo o montado, con un compás limpio antes de la primera acción', () => {
    for (const { slug, chart } of OFFICIALS) {
        const timeline = createModeTimeline(chart.events);
        for (const c of checkpointsOf(chart)) {
            // En un duelo de ecos (T16) solo donde el gigante empieza a tocar: sin su llamada no hay qué devolver.
            const calls = chart.events.some((e) => e.call === c.at);
            assert.ok(MOVEMENT_MODES[timeline.modeAt(c.t)].steady === true || calls, `${slug}: ${c.t} dentro de ${timeline.modeAt(c.t)}`);
            assert.ok(c.t >= 0 && c.t <= c.at);
            const first = playedFrom(chart, c).events.filter((e) => e.type === 'obstacle' || e.type === 'hold').map((e) => e.t).sort((a, b) => a - b)[0];
            assert.ok(first - c.t >= 1, `${slug}: solo ${(first - c.t).toFixed(2)} s hasta la primera acción desde ${c.t.toFixed(1)}`);
        }
    }
});

test('lo que se juega desde cada punto es justo, con la tolerancia de su dificultad', () => {
    for (const { slug, chart } of OFFICIALS) {
        const toleranceS = DIFFICULTY_PROFILES[chart.difficulty.level].toleranceS;
        for (const c of checkpointsOf(chart)) {
            const r = validateChart(playedFrom(chart, c), { toleranceS });
            assert.ok(r.ok, `${slug}: desde ${c.t.toFixed(1)} choca en ${r.t} (${r.pattern})`);
        }
    }
});

test('del punto en adelante el nivel es el mismo, y dura lo mismo', () => {
    for (const { slug, chart } of OFFICIALS) {
        for (const c of checkpointsOf(chart)) {
            const local = chartFrom(chart, c);
            assert.equal(playEndSec(local, 500), playEndSec(chart, 500), slug);
            const later = (ch) => ch.events.filter((e) => e.type === 'obstacle' && e.t >= c.from + 1);
            assert.deepEqual(later(local), later(chart), `${slug} desde ${c.t}`);
        }
    }
});

test('un orbe sin su salto se quita con el obstáculo que lo hace necesario', () => {
    const events = [
        { t: 9.9, type: 'obstacle', kind: 'CACTUS_SMALL' },
        { t: 10.2, type: 'obstacle', kind: 'CACTUS_ROW_88' },
        { t: 10.2, type: 'obstacle', kind: 'RING_JUMP' },
        { t: 11.5, type: 'obstacle', kind: 'CACTUS_SMALL' },
    ];
    const local = chartFrom({ events }, { at: 10, t: 8, from: 10 });
    assert.deepEqual(local.events.map((e) => e.t), [11.5]);
});

test('el último punto al que se llegó; antes del primero, ninguno', () => {
    const { chart } = OFFICIALS.find((o) => o.slug === 'time');
    const points = checkpointsOf(chart);
    assert.equal(lastCheckpoint(chart, points[0].at - 0.01), null);
    assert.deepEqual(lastCheckpoint(chart, points[0].at), points[0]);
    assert.deepEqual(lastCheckpoint(chart, points[2].at + 1), points[2]);
    assert.deepEqual(lastCheckpoint(chart, 1e6), points[points.length - 1]);
});

test('empezar a mitad no dispara de golpe los momentos ni los acelerones de antes', () => {
    const { chart } = OFFICIALS.find((o) => o.slug === 'whats-up-danger');
    const at = 100;
    const director = createSongDirector(chart);
    director.seek(at);
    assert.equal(director.update(at + 0.01, 0.016).length, 0);
    const played = createSongDirector(chart);
    for (let t = 0; t <= at; t += 1 / 60) played.update(t, 1 / 60);
    assert.equal(director.level, played.level);
    assert.equal(director.climax, played.climax);
    assert.ok(Math.abs(director.intensity - played.intensity) < 0.1, `${director.intensity} frente a ${played.intensity}`);
    assert.ok(Math.abs(director.hue - played.hue) < 0.05);

    const cues = createSpeedCues(chart);
    assert.ok(cues.ups.some((u) => u.t < at), 'el nivel acelera antes de ese punto');
    cues.seek(at);
    assert.equal(cues.update(at + 0.01).length, 0);
    const rest = [];
    for (let t = at; t <= 220; t += 0.1) rest.push(...cues.update(t));
    assert.deepEqual(rest.map((u) => u.t), cues.ups.filter((u) => u.t > at).map((u) => u.t));
});
