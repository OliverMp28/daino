// Variedad en el primer minuto (T11.2, charter 16): lo que se VE de un nivel.
//
// Playtest de dic 2026: "un cactus y un pájaro nomás". Medido con el charter 15: One
// Day eran 71 saltos seguidos; Time, 52 hasta el segundo 73; Dawn of Faith no enseñaba
// nada nuevo hasta el 44. Estos tests miden lo mismo en todos los oficiales y en todas
// las dificultades que su canción admite.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { buildChart } from '../../resources/js/game/levels/charter.js';
import { normalizeChart, seedFromSha256 } from '../../resources/js/game/levels/chartFormat.js';
import { DIFFICULTY_PROFILES, difficultyOptions } from '../../resources/js/game/levels/difficulty.js';
import { FIGURE_RULES, debutTimes } from '../../resources/js/game/levels/figurePlan.js';
import { FIRST_MINUTE_S, chartFigures, chartVariety, figureOf } from '../../resources/js/game/levels/variety.js';
import { buildMusicModel } from '../../resources/js/game/levels/musicModel.js';
import { buildSongArc } from '../../resources/js/game/levels/songArc.js';
import { referencePassRate } from '../../resources/js/game/levels/challenge.js';
import { OBSTACLE_KIND } from '../../resources/js/game/config.js';
import { actionLeadS } from '../../resources/js/game/systems/physics.js';
import { timingMarginsS, validateChart } from '../../resources/js/game/systems/playability.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';

const BAKED = new URL('../../database/seeds/official/baked/', import.meta.url);
const SONGS = readdirSync(BAKED).filter((f) => f.endsWith('.json')).map((f) => {
    const baked = JSON.parse(readFileSync(new URL(f, BAKED), 'utf8'));
    return { slug: f.replace('.json', ''), sha256: baked.audio.sha256, analysis: baked.analysis, baked: normalizeChart(baked.chart).chart };
});

/** Todos los charts, una vez: los usan varios tests. */
const CHARTS = SONGS.flatMap(({ slug, sha256, analysis }) => difficultyOptions(analysis).options.map((difficulty) => {
    const { chart, report } = buildChart(analysis, { sha256, seed: seedFromSha256(sha256), difficulty });
    return { slug, difficulty, analysis, report, chart: normalizeChart(chart).chart, profile: DIFFICULTY_PROFILES[difficulty] };
}));

test('figura: lo que se ve y se hace distinto, no cada kind; una mecánica nueva cuenta sola', () => {
    assert.equal(figureOf('CACTUS_SMALL'), 'run:jump');
    assert.equal(figureOf('CACTUS_ROW_88'), figureOf('CACTUS_ROW_408'), 'una hilera es una figura, mida lo que mida');
    assert.notEqual(figureOf('GATE_72'), figureOf('CACTUS_ROW_88'), 'la medusa se juega de otra manera');
    assert.equal(figureOf('NO_EXISTE'), null);
    for (const kind of Object.keys(OBSTACLE_KIND)) assert.match(figureOf(kind), /^(run|flip|charge|echo):/);
    // Tres tamaños de muro son la misma jugada; uno duro, otra.
    assert.equal(figureOf('WALL_LOW'), figureOf('WALL_TALL'));
    assert.notEqual(figureOf('WALL'), figureOf('WALL_HARD_80'));
    // Un anillo y el obstáculo que salta son una acción.
    const chart = { events: [{ t: 1, type: 'obstacle', kind: 'CACTUS_SMALL' }, { t: 2, type: 'obstacle', kind: 'CACTUS_ROW_88' }, { t: 2, type: 'obstacle', kind: 'RING_JUMP' }] };
    assert.deepEqual(chartFigures(chart).map((f) => f.figure), ['run:jump', 'run:ring']);
});

test('racha y novedad: se cuentan sobre las acciones seguidas', () => {
    const seq = ['CACTUS_SMALL', 'CACTUS_SMALL', 'PTERO', 'CACTUS_SMALL', 'CACTUS_SMALL', 'CACTUS_SMALL'];
    const v = chartVariety({ events: seq.map((kind, i) => ({ t: i + 1, type: 'obstacle', kind })) });
    assert.equal(v.noveltyS, 3);
    assert.deepEqual(v.longestRun, { figure: 'run:jump', count: 3, t0: 4, t1: 6 });
    assert.equal(chartVariety({ events: [] }).longestRun, null);
});

test('primer minuto: 3 figuras en Relajado y Fácil, 4 en el resto, en todos los oficiales', () => {
    for (const { slug, difficulty, chart, profile } of CHARTS) {
        const v = chartVariety(chart);
        const wanted = 1 + profile.variety.debuts.length;
        assert.equal(wanted, difficulty <= 2 ? 3 : 4);
        assert.ok(v.firstMinute >= wanted, `${slug} (${difficulty}): ${v.firstMinute} figuras en ${FIRST_MINUTE_S} s (${JSON.stringify(v.debuts)})`);
        assert.ok(v.noveltyS <= 25, `${slug} (${difficulty}): la primera novedad, en el ${v.noveltyS}`);
    }
});

test('desde el primer estreno, ninguna racha de saltos iguales pasa del tope de su dificultad', () => {
    // Los horneados también: el respiro de la historia de One Day no reinicia la cuenta.
    const baked = SONGS.map(({ slug, baked: chart }) => ({ slug, chart, difficulty: `horneado ${chart.difficulty.level}`, profile: DIFFICULTY_PROFILES[chart.difficulty.level] }));
    for (const { slug, difficulty, chart, profile } of [...CHARTS, ...baked]) {
        const { noveltyS } = chartVariety(chart);
        let run = 0;
        for (const a of chartFigures(chart)) {
            // Antes del primer estreno no hay con qué relevar: es el arranque del nivel.
            if (a.t < noveltyS) continue;
            run = a.figure === 'run:jump' ? run + 1 : 0;
            assert.ok(run <= profile.variety.maxRun, `${slug} (${difficulty}): ${run} saltos seguidos en el ${a.t.toFixed(1)}`);
        }
    }
});

test('cada estreno llega con la canción: un tramo nuevo o el principio de una frase', () => {
    for (const { slug, analysis } of SONGS) {
        const model = buildMusicModel(analysis);
        const arc = buildSongArc(model);
        for (const profile of Object.values(DIFFICULTY_PROFILES)) {
            const debuts = debutTimes({ arc, model, profile });
            const times = Object.values(debuts);
            assert.equal(times.length, profile.variety.debuts.length);
            times.forEach((t, k) => {
                assert.ok(t >= FIGURE_RULES.firstS - 1e-6 && t <= FIRST_MINUTE_S, `${slug}: estreno en ${t}`);
                if (k > 0) assert.ok(t - times[k - 1] >= FIGURE_RULES.apartS - 1e-6, `${slug}: dos estrenos pegados`);
                assert.ok(model.bars.some((b) => Math.abs(b.t0 - t) < 1e-6), `${slug}: ${t} no es un primer tiempo`);
            });
            // El arco manda si llega antes: un estreno nunca retrasa nada.
            const early = debutTimes({ arc, model, profile, unlockTimes: { duck: 0 } });
            assert.equal(early.duck, 0);
        }
    }
});

test('el relevo no exige más: ni una acción de más, y el cactus ancho deja margen de sobra', () => {
    for (const { slug, difficulty, chart, profile } of CHARTS) {
        assert.ok(validateChart(chart).ok, `${slug} (${difficulty}) se puede superar`);
        if (!profile.variety.debuts.includes('wide')) continue;
        const speed = speedProfileOf(chart);
        for (const e of chart.events.filter((x) => x.kind === 'CACTUS_WIDE')) {
            const m = timingMarginsS(e.kind, speed.speedAt(e.t + actionLeadS(OBSTACLE_KIND[e.kind])));
            assert.ok(Math.min(m.early, m.late) >= Math.min(FIGURE_RULES.comfort * profile.toleranceS, profile.accent.marginS) - 1e-6,
                `${slug} (${difficulty}): cactus ancho a ${e.t.toFixed(1)} con ${(1000 * Math.min(m.early, m.late)).toFixed(0)} ms`);
        }
    }
    // Quien tiene práctica sigue pasando siempre los fáciles: a toques y manteniendo.
    for (const slug of ['one-day', 'last-christmas']) {
        const { chart } = CHARTS.find((c) => c.slug === slug && c.difficulty === 1);
        for (const hold of [true, false]) assert.ok(referencePassRate(chart, { runs: 40, hold }).passRate >= 0.97, slug);
    }
});

test('modos: el primero se estrena en la primera mitad si ahí encaja tan bien como después', () => {
    const by = (slug, difficulty) => CHARTS.find((c) => c.slug === slug && c.difficulty === difficulty).report.modes;
    for (const [slug, difficulty] of [['time', 2], ['whats-up-danger', 2], ['running-with-the-wolves', 3], ['dawn-of-faith', 4]]) {
        const { durationSec } = SONGS.find((s) => s.slug === slug).analysis;
        const modes = by(slug, difficulty);
        assert.ok(modes.length > 0 && modes[0].t0 < durationSec / 2, `${slug} (${difficulty}): primer modo en ${modes[0]?.t0}`);
    }
    // Y no se adelanta a un tramo peor: el vuelo de What's Up Danger, en la calma de 2:12.
    const wud = by('whats-up-danger', 5);
    assert.deepEqual(wud.map((m) => m.mode), ['echo', 'charge', 'fly', 'flip']);
    assert.ok(Math.abs(wud[2].at - 131.9) < 0.6, `vuelo a los ${wud[2].at}`);
});
