// Las luces del suelo (T22.2, doc 14): dicen dónde pulsar, y no pueden mentir.
//   node --test tests/js/

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { OBSTACLE_KIND, ON_BEAT, PIXEL_SCALE } from '../../resources/js/game/config.js';
import { SLAB_CELLS, VERDICTS, beatMarksOf, markToExplain, slabCells } from '../../resources/js/game/systems/beatMarks.js';
import { createScore, scoreTargets, triggerTimes } from '../../resources/js/game/systems/scoring.js';
import { COACH, createCoach } from '../../resources/js/game/systems/coach.js';
import { createTimingLog } from '../../resources/js/game/systems/timingLog.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';
import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { supportsText } from '../../resources/js/ui/pixel/font.js';

const DIR = new URL('../../database/seeds/official/baked/', import.meta.url);
const CHARTS = readdirSync(DIR).map((file) => ({
    slug: file.replace('.json', ''),
    chart: normalizeChart(JSON.parse(readFileSync(new URL(file, DIR), 'utf8')).chart).chart,
}));

test('una luz por cada salto, agachada o inversión, en el instante que da los puntos', () => {
    for (const { slug, chart } of CHARTS) {
        const marks = beatMarksOf(chart);
        const targets = scoreTargets(chart, speedProfileOf(chart)).filter((x) => ['jump', 'duck', 'flip'].includes(x.action));
        assert.deepEqual(marks.map((m) => m.t), targets.map((x) => x.t), slug);
        // Pulsar sobre cada luz es siempre perfecto.
        const s = createScore(scoreTargets(chart, speedProfileOf(chart)), { triggers: triggerTimes(chart) });
        marks.forEach((m, i) => assert.equal(s.judge(targets[i].action === 'duck' ? 'duckStart' : 'jump', m.t), 'perfect', `${slug} ${m.t}`));
    }
});

test('van por donde pisa el Dino, y la flecha dice hacia dónde', () => {
    const { chart } = CHARTS.find((c) => c.slug === 'whats-up-danger');
    const marks = beatMarksOf(chart);
    assert.ok(marks.some((m) => m.ceiling) && marks.some((m) => m.down && !m.ceiling) && marks.some((m) => !m.down));
    for (const m of marks) {
        const e = chart.events.find((x) => x.type === 'obstacle' && x.t === m.t && OBSTACLE_KIND[x.kind].trigger === undefined);
        const def = OBSTACLE_KIND[e.kind];
        assert.equal(m.ceiling, def.surface === 'ceiling');
        assert.equal(m.down, def.action === 'duck' || m.ceiling);
    }
});

test('una losa mide lo que dura la ventana del golpe', () => {
    for (let v = 440; v <= 1000; v += 7) {
        const cells = slabCells(v);
        assert.ok(cells % 2 === 1 && cells >= SLAB_CELLS.min && cells <= SLAB_CELLS.max);
        const halfS = (cells * PIXEL_SCALE) / 2 / v;
        assert.ok(Math.abs(halfS - ON_BEAT.windowS) < 0.01, `${v}: ${halfS}`);
    }
});

test('las palabras son para aprender: se callan solas, y cada modo se aprende por su cuenta', () => {
    const learned = { run: COACH.learnHits, echo: 0 };
    const coach = createCoach({ learned: (mode) => learned[mode] ?? 0 });
    // A saltar ya sabe: ni una palabra por acertar.
    for (let t = 0; t < 20; t++) assert.equal(coach.speaks('perfect', 'run', t), false);
    // Su primer duelo sí se explica, hasta que le coge el truco.
    let said = 0;
    for (let i = 0; i < 40; i++) if (coach.speaks(i % 3 === 0 ? 'good' : 'perfect', 'echo', 30 + i)) said++;
    assert.equal(said, COACH.learnHits);
    assert.deepEqual(coach.gained(), [{ mode: 'run', hits: 20 }, { mode: 'echo', hits: 40 }]);

    // En práctica, todas.
    const practice = createCoach({ practice: true, learned: () => 999 });
    for (const v of ['perfect', 'good', 'early', 'late', 'spent', 'bump']) assert.equal(practice.speaks(v, 'run', 1), true, v);
});

test('sabiendo ya, pronto y tarde solo si se repite; y lo que parecería un fallo del juego, siempre', () => {
    const coach = createCoach({ learned: () => 999 });
    assert.equal(coach.speaks('late', 'run', 10), false, 'una suelta no dice nada');
    assert.equal(coach.speaks('early', 'run', 11), false, 'ni una a cada lado');
    assert.equal(coach.speaks('early', 'run', 12), true, 'dos seguidas igual: es una costumbre');
    assert.equal(coach.speaks('early', 'run', 13), false, 'dicho está');
    assert.equal(coach.speaks('early', 'run', 12 + COACH.quietS), true);
    coach.speaks('perfect', 'run', 40);
    assert.equal(coach.speaks('early', 'run', 41), false, 'acertar corta la cuenta');
    assert.equal(coach.speaks('spent', 'echo', 41), true);
    assert.equal(coach.speaks('bump', 'run', 41), true);
});

test('pulsar cansado ni suma ni se felicita, y solo se dice si había algo que devolver', () => {
    const s = createScore([{ t: 5, action: 'echo', doneAt: 5.2 }]);
    assert.equal(s.judge('jump', 3, () => true), null);
    assert.equal(s.judge('jump', 5, () => true), 'spent');
    s.advance(6);
    assert.deepEqual([s.points, s.onBeat], [100, 0]);
});

test('una roca devuelta antes de tiempo no se vuelve a cobrar pulsando otra vez en su golpe', () => {
    const s = createScore([{ t: 5, action: 'echo', doneAt: 5.2 }, { t: 5.8, action: 'echo', doneAt: 6 }]);
    assert.equal(s.judge('jump', 4.9), 'early');
    s.done(5);
    assert.equal(s.judge('jump', 5), null);
    // Clavada y devuelta: lo suyo no cambia.
    assert.equal(s.judge('jump', 5.8), 'perfect');
    s.done(5.8);
    s.advance(7);
    assert.deepEqual([s.points, s.onBeat], [300, 1]);
});

test('hacia dónde se va quien juega: solo si se nota', () => {
    const targets = Array.from({ length: 30 }, (_, i) => ({ t: i, action: 'jump' }));
    const habit = (off, n = 30) => {
        const log = createTimingLog(targets);
        for (let i = 0; i < n; i++) log.record(i + off + (i % 2 === 0 ? 0.03 : -0.03));
        return log.habit();
    };
    assert.deepEqual([habit(0), habit(0.01), habit(0.04), habit(-0.04), habit(0.04, 6)], [null, null, 'late', 'early', null]);
});

test('se explica en marcha y lejos de otro aviso; lo que se dice cabe en la letra del juego', () => {
    for (const { slug, chart } of CHARTS) {
        const marks = beatMarksOf(chart);
        const busy = [marks[1].t];
        const m = markToExplain(marks, { fromS: 7, busy });
        assert.ok(m !== null && m.t >= 7 && !m.ceiling && Math.abs(m.t - busy[0]) > 5, slug);
    }
    assert.equal(markToExplain([], { fromS: 0, busy: [] }), null);
    for (const [id, { word, color }] of Object.entries(VERDICTS)) {
        assert.ok(supportsText(word), word);
        assert.equal(color === 0xff5d7e, id === 'bump', 'el rosa es lo que mata');
    }
});
