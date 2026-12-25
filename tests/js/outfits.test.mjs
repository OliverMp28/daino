// La ropa del Dino (T14.2) y las lecciones del panel: qué lleva puesto, cuándo, y que
// ponérsela no mueve al Dino de su sitio.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DINO_SIZE, DUCK_SIZE, OBSTACLE_KIND, PIXEL_SCALE } from '../../resources/js/game/config.js';
import { NO_OUTFIT, OUTFITS, dressedRows, nextOutfit, outfitUnlocked, outfitsWon, resolveOutfit, seasonalOutfit } from '../../resources/js/game/assets/outfits.js';
import { PALETTE } from '../../resources/js/game/assets/palette.js';
import { SPRITES } from '../../resources/js/game/assets/sprites.js';
import { FOSSILS_PER_LEVEL } from '../../resources/js/game/systems/fossils.js';
import { runPanelView } from '../../resources/js/ui/runPanelModel.js';

const POSES = Object.keys(SPRITES).filter((n) => n.startsWith('dino'));
const RESTING = ['dinoSit', 'dinoDuckSleep'];
const day = (m, d) => new Date(2026, m - 1, d, 12);

test('en Navidad el Dino se pone solo el gorro, y en Reyes la corona; el resto del año, nada', () => {
    const on = (m, d) => resolveOutfit(null, { date: day(m, d), fossils: 0 });
    assert.deepEqual([on(11, 30), on(12, 1), on(12, 24), on(1, 1), on(1, 4)], [null, 'santa', 'santa', 'santa', 'santa']);
    assert.deepEqual([on(1, 5), on(1, 6), on(1, 7), on(7, 15)], ['kings', 'kings', null, null]);
    assert.equal(seasonalOutfit(day(12, 31)), 'santa');
});

test('lo que elige quien juega manda sobre la temporada, si es suyo', () => {
    const date = day(12, 24);
    assert.equal(resolveOutfit(NO_OUTFIT, { date, fossils: 0 }), null, 'quitárselo es quitárselo');
    assert.equal(resolveOutfit('scarf', { date, fossils: 3 }), 'scarf');
    assert.equal(resolveOutfit('scarf', { date, fossils: 2 }), null, 'una prenda de otra persona no se lleva');
    assert.equal(resolveOutfit('no-existe', { date, fossils: 99 }), null);
    assert.equal(resolveOutfit('santa', { date: day(7, 1), fossils: 0 }), 'santa', 'la de Navidad es de todos, también en julio');
});

test('la ropa se consigue con fósiles, y la primera, con los de un solo nivel', () => {
    const needs = Object.values(OUTFITS).filter((o) => o.needs !== undefined).map((o) => o.needs).sort((a, b) => a - b);
    assert.equal(needs[0], FOSSILS_PER_LEVEL);
    // Con los nueve oficiales hay de sobra: no hace falta tenerlos todos.
    assert.ok(needs.at(-1) <= 9 * FOSSILS_PER_LEVEL * 0.8, `la última pide ${needs.at(-1)}`);
    for (const [id, o] of Object.entries(OUTFITS)) assert.ok((o.needs === undefined) !== (o.season === undefined), `${id}: o de temporada o con fósiles`);
    assert.deepEqual(outfitsWon(2, 3), ['scarf']);
    assert.deepEqual(outfitsWon(3, 4), []);
    assert.equal(outfitUnlocked('toString', 99), false);
    assert.deepEqual(nextOutfit(2), { id: 'scarf', missing: 1 });
    assert.deepEqual(nextOutfit(3), { id: 'cap', missing: 5 });
    assert.equal(nextOutfit(99), null);
});

test('vestido, los pies siguen en su sitio y debajo está el mismo Dino', () => {
    for (const id of Object.keys(OUTFITS)) {
        for (const name of POSES) {
            const bare = SPRITES[name];
            const rows = dressedRows(name, bare, id);
            const side = (rows[0].length - bare[0].length) / 2;
            const top = rows.length - bare.length;
            assert.ok(Number.isInteger(side) && side >= 0 && top >= 0, `${id} ${name}: crece desigual`);
            assert.ok(rows.every((r) => r.length === rows[0].length), `${id} ${name}: filas desiguales`);
            assert.ok([...new Set(rows.join(''))].every((c) => c === '.' || PALETTE[c]), `${id} ${name}: un color que no existe`);
            // Ni las patas ni la cola se tapan: la mitad de abajo es la de siempre.
            // (Sentado o echado, el cuello le queda una celda por debajo de la mitad.)
            for (let y = Math.ceil(bare.length / 2) + (RESTING.includes(name) ? 1 : 0); y < bare.length; y++) {
                assert.equal(rows[top + y].slice(side, side + bare[0].length), bare[y].padEnd(bare[0].length, '.'), `${id} ${name}: fila ${y}`);
            }
        }
        assert.equal(dressedRows('pteroA', SPRITES.pteroA, id), SPRITES.pteroA, 'solo se viste el Dino');
    }
    assert.equal(dressedRows('dinoRunA', SPRITES.dinoRunA, null), SPRITES.dinoRunA);
});

test('agachado, ninguna prenda llega al ptero que le pasa por encima', () => {
    const air = (OBSTACLE_KIND.PTERO.altitude - DUCK_SIZE.h) / PIXEL_SCALE;
    for (const [id, o] of Object.entries(OUTFITS)) assert.ok(-o.duck.y <= air, `${id}: sube ${-o.duck.y} celdas y hay ${air}`);
    assert.equal(SPRITES.dinoDuckA.length * PIXEL_SCALE, DUCK_SIZE.h);
    assert.equal(SPRITES.dinoRunA.length * PIXEL_SCALE, DINO_SIZE.h);
});

test('ninguna prenda usa los colores del peligro ni los que cambia el color del Dino', () => {
    for (const [id, o] of Object.entries(OUTFITS)) {
        const ink = [o.stand, o.duck].flatMap((g) => [...g.a, ...(g.b ?? [])]).join('');
        assert.ok(!/[Pp^~ZzWwC]/.test(ink), id);
    }
});

test('el panel enseña los fósiles, la ropa ganada y por qué se chocó', () => {
    const run = { mode: 'results', kind: 'collision', percentage: 40, points: 900, reachedSec: 20, durationSec: 50, attempt: 1, title: 'X' };
    const lesson = { label: 'Muro duro', text: 'Espera…' };
    const full = runPanelView({ ...run, fossils: { had: 1, found: 2 }, reward: { id: 'scarf', label: 'Bufanda' }, lesson });
    assert.deepEqual(full.stats.find((s) => s.label === 'Fósiles').fossils, { had: 1, found: 2 });
    assert.deepEqual([full.reward.id, full.lesson], ['scarf', lesson]);
    const plain = runPanelView(run);
    assert.deepEqual([plain.reward, plain.lesson, plain.stats.some((s) => s.label === 'Fósiles')], [null, null, false]);
    assert.equal(runPanelView({ ...run, kind: 'win', percentage: 100, lesson }).lesson, null, 'al superarlo no se explica ningún choque');
    assert.equal(runPanelView({ ...run, mode: 'pause', fossils: { had: 1, found: 0 }, lesson }).lesson, null);
});
