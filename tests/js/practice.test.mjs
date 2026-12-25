// Practicar (T22.4, doc 14): qué trozos se ofrecen y con qué nombre.
//   node --test tests/js/

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { practiceSpots } from '../../resources/js/ui/practiceModel.js';
import { START_POINT, chartFrom, checkpointsOf } from '../../resources/js/game/systems/checkpoints.js';
import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';

const DIR = new URL('../../database/seeds/official/baked/', import.meta.url);
const CHARTS = readdirSync(DIR).map((file) => ({
    slug: file.replace('.json', ''),
    chart: normalizeChart(JSON.parse(readFileSync(new URL(file, DIR), 'utf8')).chart).chart,
}));

test('siempre se puede desde el principio, y desde cada punto de control, en orden', () => {
    for (const { slug, chart } of CHARTS) {
        const spots = practiceSpots(chart);
        assert.equal(spots[0].checkpoint, START_POINT, slug);
        assert.equal(spots.length, checkpointsOf(chart).length + 1, slug);
        for (let i = 1; i < spots.length; i++) assert.ok(spots[i].checkpoint.at > spots[i - 1].checkpoint.at, slug);
        // Desde el principio es el nivel entero, tal cual.
        assert.deepEqual(chartFrom(chart, START_POINT).events, chart.events, slug);
    }
});

test('se ofrece primero donde ibas; sin haber jugado, el principio', () => {
    const { chart } = CHARTS.find((c) => c.slug === 'mi-fiesta');
    const here = (reachedS) => practiceSpots(chart, { reachedS }).filter((s) => s.here);
    assert.equal(here(0).length, 1);
    assert.equal(here(0)[0].checkpoint, START_POINT);
    for (const reachedS of [9, 40, 80, 1e4]) {
        const [spot, ...more] = here(reachedS);
        assert.equal(more.length, 0);
        const last = checkpointsOf(chart).filter((c) => c.at <= reachedS).at(-1);
        assert.deepEqual(spot.checkpoint, last ?? START_POINT, `${reachedS}`);
    }
});

test('lo especial se reconoce por su nombre: cada modo del nivel y el clímax', () => {
    for (const { slug, chart } of CHARTS) {
        const labels = practiceSpots(chart).map((s) => s.label);
        const modes = chart.events.filter((e) => e.type === 'mode' && e.mode !== 'run');
        for (const s of practiceSpots(chart)) if (s.label && s.label !== 'Principio') assert.ok(Number.isInteger(s.color), `${slug}: ${s.label}`);
        const named = new Set(labels.filter((l) => l && l !== 'Principio' && l !== 'Clímax').map((l) => l.replace(/ \d+$/, '')));
        assert.ok(named.size <= modes.length && (modes.length === 0 || named.size > 0), `${slug}: ${labels}`);
    }
    const duel = practiceSpots(CHARTS.find((c) => c.slug === 'mi-fiesta').chart).filter((s) => s.label.startsWith('Duelo'));
    assert.ok(duel.length >= 2 && duel[0].time === '0:50');
});
