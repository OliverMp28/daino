// Retar a un amigo (T20): la cinta de una partida, el fantasma que la repite y lo que dice
// la interfaz de un reto.

import { wordRows } from '../../resources/js/game/entities/wordArt.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { buildChart } from '../../resources/js/game/levels/charter.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';
import { modeChanges } from '../../resources/js/game/systems/modeTimeline.js';
import { bodyState } from '../../resources/js/game/systems/physics.js';
import { TAPE_LIMITS, TAPE_VERSION, decodeTape, encodeTape } from '../../resources/js/game/systems/tape.js';
import { createGhostRun, createGhostScore, tapeEndS } from '../../resources/js/game/systems/ghostRun.js';
import { humanScript, playTaped, seeded, snapshot } from './helpers/taped-run.mjs';
import { CONTRAST_SONG_SECTIONS, makeSyntheticSong } from './helpers/synthetic-audio.mjs';

const BAKED = new URL('../../database/seeds/official/baked/', import.meta.url);
const official = (slug) => {
    const raw = JSON.parse(readFileSync(new URL(`${slug}.json`, BAKED), 'utf8'));
    return normalizeChart(raw.chart).chart;
};
const SLUGS = readdirSync(BAKED).map((f) => f.replace('.json', ''));

/** El fantasma de una cinta, en una pantalla de otro alto y a otros fotogramas, comparado paso a paso. */
function assertRepeats(chart, run, { groundY = 598, frameMs = () => 9 } = {}, what = '') {
    const tape = decodeTape(encodeTape(run.tape));
    assert.ok(tape !== null, `${what}: la cinta se lee`);
    const body = bodyState(groundY);
    const ghost = createGhostRun({ chart, speed: speedProfileOf(chart), changes: modeChanges(chart.events), tape, body });
    let worst = 0;
    let i = 0;
    for (let t = tape.t0; !ghost.done; t += frameMs(i) / 1000) {
        const before = ghost.step;
        ghost.advance(t, groundY);
        i++;
        if (ghost.step === before) continue;
        const real = run.trace[ghost.step - 1];
        const mine = snapshot(body, groundY, real.t);
        worst = Math.max(worst, Math.abs(mine.y - real.y));
        for (const key of ['mode', 'grounded', 'ducking', 'gravityDir', 'flyHeld', 'missed']) {
            if (mine[key] !== real[key]) assert.fail(`${what}: ${key} es ${mine[key]} y era ${real[key]} en ${real.t.toFixed(3)} s`);
        }
    }
    assert.equal(ghost.step, run.trace.length, `${what}: los mismos pasos`);
    assert.ok(worst < 1e-6, `${what}: se separa ${worst} unidades`);
    assert.ok(Math.abs(tapeEndS(tape) - run.trace.at(-1).t) < 1e-9, `${what}: acaba donde acabó`);
}

test('una carrera se repite exacta, paso a paso, en todos los oficiales: jugando bien, mal, a toques, aporreando y con gestos', () => {
    const players = [
        { errorS: 0 }, { errorS: 0.05, tapS: 0.06, seed: 2 }, { errorS: 0.12, extra: 1.5, seed: 3 }, { errorS: 0.08, extra: 0.6, gestures: true, seed: 4 },
    ];
    for (const [i, slug] of SLUGS.entries()) {
        const chart = official(slug);
        for (const [k, p] of players.entries()) {
            // Cada nivel, con la mitad: entre todos, cada quien juega cuatro o cinco.
            if ((i + k) % 2 === 1) continue;
            const run = playTaped(chart, humanScript(chart, p), { mortal: false });
            assertRepeats(chart, run, {}, `${slug}, jugador ${k}`);
        }
    }
});

test('se repite igual aunque se jugase con tirones, girando la pantalla, con pausas o tras una congelación larga', () => {
    const chart = official('running-with-the-wolves');
    const rnd = seeded(9);
    const cases = {
        'tirones': { frameMs: (i) => (i % 9 === 4 ? 180 : 14.7) },
        'a 144 Hz': { frameMs: () => 1000 / 144 },
        'fotogramas al azar': { frameMs: () => 4 + rnd() * 40 },
        'cambia el alto de la pantalla': { groundY: (t) => (t < 30 ? 598 : t < 61 ? 1022.4 : 377.7) },
        'pausas': { pauses: [12.3, 40.04, 71, 99.9, 120] },
        'ocho segundos congelada': { frameMs: (i) => (i === 900 ? 8000 : 16) },
    };
    for (const [what, opts] of Object.entries(cases)) {
        const run = playTaped(chart, humanScript(chart, { errorS: 0.06, extra: 0.5, seed: 11 }), { ...opts, mortal: false });
        assertRepeats(chart, run, { groundY: 731.3, frameMs: (i) => (i % 7 === 3 ? 120 : 16) }, what);
    }
});

test('un nivel con los cinco modos y anillos se repite, también cuando se cae', () => {
    const { chart } = buildChart(makeSyntheticSong({ bpm: 124, sections: CONTRAST_SONG_SECTIONS }), { seed: 8, difficulty: 5 });
    let fell = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const run = playTaped(chart, humanScript(chart, { errorS: 0.03 * (seed % 5), extra: seed % 3, seed }));
        if (run.hitT !== null) fell++;
        assertRepeats(chart, run, {}, `partida ${seed}`);
    }
    assert.ok(fell >= 6, `${fell} de 12 se cayeron`);
});

test('los puntos de la cinta son los de la partida, y se sabe cuántos llevaba en cada instante', () => {
    const chart = official('sugar-red');
    for (const [errorS, mortal] of [[0, true], [0.07, false], [0.1, true]]) {
        const run = playTaped(chart, humanScript(chart, { errorS, seed: 5 }), { mortal });
        const score = createGhostScore(run.targets, run.tape.ledger);
        assert.ok(score.fits);
        let last = 0;
        for (let t = 0; t < chart.audio.durationSec; t += 0.5) {
            const now = score.at(t);
            assert.ok(now >= last);
            last = now;
        }
        assert.equal(score.at(Infinity), run.points);
    }
    // Con las acciones de otro nivel no se inventa una cuenta.
    const other = createGhostScore(new Array(3).fill({ t: 1, doneAt: 1 }), new Uint8Array(5));
    assert.equal(other.fits, false);
    assert.equal(other.at(Infinity), 0);
});

test('una partida de tres minutos ocupa un par de KB', () => {
    const chart = official('whats-up-danger');
    const run = playTaped(chart, humanScript(chart, { errorS: 0.02 }), { mortal: false });
    const text = encodeTape(run.tape);
    assert.ok(text.length < 4500, `${text.length} caracteres`);
    // Aporreando sin parar también cabe; lo que no cabe, no se guarda.
    const mash = playTaped(chart, humanScript(chart, { extra: 8 }), { mortal: false });
    assert.ok(encodeTape(mash.tape).length < TAPE_LIMITS.bytes * 1.4);
    assert.equal(encodeTape({ ...run.tape, ledger: new Uint8Array(TAPE_LIMITS.bytes) }), null);
});

test('las cintas guardadas siguen valiendo: si esto falla, la física ha cambiado y hay que subir TAPE_VERSION (también en RunTape.php) y rehacer el fixture', () => {
    const { cases } = JSON.parse(readFileSync(new URL('../fixtures/run-tapes.json', import.meta.url), 'utf8'));
    assert.deepEqual([...new Set(cases.flatMap((c) => c.modes))].sort(), ['charge', 'echo', 'flip', 'fly', 'run'], 'están los cinco modos');
    for (const c of cases) {
        const { chart } = normalizeChart(c.chart);
        const run = playTaped(chart, c.script, { mortal: c.mortal });
        assert.equal(encodeTape(run.tape), c.tape);
        assert.equal(run.points, c.points);
        assertRepeats(chart, run);
    }
    const php = readFileSync(new URL('../../app/Services/RunTape.php', import.meta.url), 'utf8');
    assert.equal(Number(/VERSION = (\d+)/.exec(php)[1]), TAPE_VERSION);
    assert.equal(Number(/MAX_BYTES = ([\d_]+)/.exec(php)[1].replace('_', '')), TAPE_LIMITS.bytes);
    assert.match(php, /MAX_STEPS = 120 \* 60 \* 15;/);
    assert.equal(TAPE_LIMITS.steps, 120 * 60 * 15);
});

test('una cinta rota o hecha a mano no se lee, y nunca revienta', () => {
    const chart = official('sugar-red');
    const good = encodeTape(playTaped(chart, humanScript(chart, { errorS: 0.04 })).tape);
    assert.ok(decodeTape(good) !== null);
    for (const bad of [null, undefined, 7, {}, '', '====', 'a', '<script>', good.slice(0, -3), `${good}AAAA`, good.slice(8), 'A'.repeat(TAPE_LIMITS.bytes * 2)]) {
        assert.equal(decodeTape(bad), null);
    }
    const rnd = seeded(3);
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    for (let i = 0; i < 3000; i++) {
        const chars = [...good];
        for (let k = 0; k < 1 + i % 6; k++) chars[Math.floor(rnd() * chars.length)] = letters[Math.floor(rnd() * 64)];
        const tape = decodeTape(chars.join(''));
        // Si se deja leer, se deja repetir: acaba, y sin salirse de lo que admite.
        if (tape === null || i % 60 !== 0) continue;
        const ghost = createGhostRun({ chart, speed: speedProfileOf(chart), changes: modeChanges(chart.events), tape, body: bodyState(600) });
        ghost.advance(tapeEndS(tape), 600);
        ghost.dispose();
    }
});

test('el nombre del rival se dibuja también con espacios y con letras que no están', () => {
    for (const word of ['Un amigo', 'Invitado 12', 'ñandú_99', 'x', ' ', '夜']) {
        const rows = wordRows(word);
        assert.ok(rows.length > 0 && rows.every((r) => r.length === rows[0].length), word);
    }
    assert.ok(wordRows('Un amigo')[0].length > wordRows('Unamigo')[0].length, 'el espacio ocupa');
});
