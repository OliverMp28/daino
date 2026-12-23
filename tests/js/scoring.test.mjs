// Puntos (T09): qué vale una partida, y que el navegador y el servidor digan lo mismo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { ON_BEAT } from '../../resources/js/game/config.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';
import {
    SCORE_RULES, SCORE_VERSION, createScore, maxPoints, precisionPoints, scoreTargets,
} from '../../resources/js/game/systems/scoring.js';

const BAKED = new URL('../../database/seeds/official/baked/', import.meta.url);
const CHARTS = readdirSync(BAKED).filter((f) => f.endsWith('.json'))
    .map((f) => ({ slug: f.replace('.json', ''), chart: JSON.parse(readFileSync(new URL(f, BAKED), 'utf8')).chart }));

/** Tres saltos y un agacharse, ya superados 0,3 s después de su golpe. */
const TARGETS = [
    { t: 1, action: 'jump', doneAt: 1.3 }, { t: 2, action: 'jump', doneAt: 2.3 },
    { t: 3, action: 'duck', doneAt: 3.3 }, { t: 4, action: 'jump', doneAt: 4.3 },
];

test('la precisión: clavado vale el doble que en el borde de la ventana, y fuera no suma', () => {
    assert.equal(precisionPoints(0), SCORE_RULES.precision);
    assert.equal(precisionPoints(ON_BEAT.windowS), SCORE_RULES.precisionMin);
    assert.equal(precisionPoints(-ON_BEAT.windowS), SCORE_RULES.precisionMin, 'pronto y tarde valen igual');
    assert.equal(precisionPoints(ON_BEAT.windowS + 0.001), 0);
    for (let ms = 1; ms <= ON_BEAT.windowS * 1000; ms++) {
        assert.ok(precisionPoints(ms / 1000) <= precisionPoints((ms - 1) / 1000), `a ${ms} ms no vale más que antes`);
    }
});

test('una partida perfecta es el máximo; superar sin precisión, la mitad', () => {
    const perfect = createScore(TARGETS);
    for (const t of TARGETS) assert.equal(perfect.press(t.action === 'duck' ? 'duckStart' : 'jump', t.t), true);
    perfect.finish();
    assert.equal(perfect.points, maxPoints(TARGETS.length));
    assert.deepEqual([perfect.cleared, perfect.onBeat], [4, 4]);

    const loose = createScore(TARGETS);
    loose.finish();
    assert.equal(loose.points, TARGETS.length * SCORE_RULES.action);
    assert.equal(loose.onBeat, 0);
});

test('la precisión se cobra al superar: pulsar bien y chocar no suma', () => {
    const s = createScore(TARGETS);
    s.press('jump', 1);
    assert.equal(s.points, 0, 'aún no ha pasado');
    s.advance(1.29);
    assert.equal(s.points, 0);
    s.advance(1.3);
    assert.equal(s.points, SCORE_RULES.action + SCORE_RULES.precision);
    s.press('jump', 2);   // choca con el segundo: la partida acaba aquí
    assert.equal(s.points, SCORE_RULES.action + SCORE_RULES.precision);
});

test('dos que caen en el mismo sitio no sacan lo mismo: manda cómo se jugó', () => {
    const play = (offsetS) => {
        const s = createScore(TARGETS);
        s.press('jump', 1 + offsetS);
        s.press('jump', 2 + offsetS);
        s.advance(2.5);
        return s.points;
    };
    assert.ok(play(0.005) > play(0.05) + 20, `${play(0.005)} frente a ${play(0.05)}`);
});

test('aporrear no suma: cada golpe se cobra una vez y con su botón', () => {
    const s = createScore(TARGETS);
    for (let t = 0.9; t < 4.5; t += 0.02) s.press('jump', t);
    s.finish();
    assert.ok(s.onBeat <= 3, 'el de agacharse no lo da un salto');
    assert.ok(s.points < maxPoints(TARGETS.length));

    const wrong = createScore(TARGETS);
    assert.equal(wrong.press('duckStart', 1), false);
    assert.equal(wrong.press('jump', 3), false);
    // En antigravedad y en vuelo cualquier botón hace lo mismo.
    const flip = createScore([{ t: 1, action: 'flip', doneAt: 1.3 }, { t: 2, action: 'hold', doneAt: 2.6 }]);
    assert.equal(flip.press('duckStart', 1), true);
    assert.equal(flip.press('jump', 2), true);
});

test('los oficiales: una acción por instante, en orden, y superada después de su golpe', () => {
    for (const { slug, chart } of CHARTS) {
        const targets = scoreTargets(chart, speedProfileOf(chart));
        const instants = new Set(chart.events.filter((e) => e.type === 'obstacle' || e.type === 'hold').map((e) => e.t));
        // El servidor cuenta instantes (Scoring::maxPoints): si no coincide, rechazaría marcas buenas.
        assert.equal(targets.length, instants.size, slug);
        for (let i = 0; i < targets.length; i++) {
            assert.ok(targets[i].doneAt > targets[i].t, `${slug}: ${targets[i].t}`);
            if (i > 0) assert.ok(targets[i].t > targets[i - 1].t, `${slug}: en orden`);
        }
        const s = createScore(targets);
        for (const t of targets) s.press(t.action === 'duck' ? 'duckStart' : 'jump', t.t);
        s.finish();
        assert.equal(s.points, maxPoints(instants.size), `${slug}: clavándolo todo se llega justo al máximo`);
    }
});

test('el servidor cuenta con las mismas reglas', () => {
    const php = readFileSync(new URL('../../app/Services/Scoring.php', import.meta.url), 'utf8');
    const constant = (name) => Number(php.match(new RegExp(`const ${name} = (\\d+);`))?.[1]);
    assert.equal(constant('VERSION'), SCORE_VERSION);
    assert.equal(constant('MAX_PER_ACTION'), maxPoints(1));
});
