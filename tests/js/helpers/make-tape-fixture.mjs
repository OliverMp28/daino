// Vuelve a hacer tests/fixtures/run-tapes.json (T20): dos niveles congelados, lo que se
// pulsa en ellos y la cinta que sale. Solo al subir TAPE_VERSION:
//
//     node tests/js/helpers/make-tape-fixture.mjs
//
// Con ella se sabe si un cambio en la física deja sin valor las cintas guardadas, y que el
// juego y el servidor (RunTape.php) leen lo mismo.

import { readFileSync, writeFileSync } from 'node:fs';

import { buildChart } from '../../../resources/js/game/levels/charter.js';
import { compactChart, normalizeChart } from '../../../resources/js/game/levels/chartFormat.js';
import { encodeTape } from '../../../resources/js/game/systems/tape.js';
import { CONTRAST_SONG_SECTIONS, makeSyntheticSong } from './synthetic-audio.mjs';
import { humanScript, playTaped } from './taped-run.mjs';

/** Lo que un nivel necesita para jugarse, sin lo que solo se ve. */
function frozen(raw, untilS) {
    const { chart } = normalizeChart(compactChart(raw));
    const events = chart.events.filter((e) => ['obstacle', 'hold', 'mode'].includes(e.type) && e.t < untilS && (e.until ?? 0) < untilS);
    return {
        formatVersion: chart.formatVersion, charter: chart.charter, seed: chart.seed,
        audio: { ...chart.audio, durationSec: Math.min(untilS, chart.audio.durationSec) },
        music: { bpm: chart.music.bpm, bpmConfidence: 1, beatPeriodS: chart.music.beatPeriodS },
        world: { ...chart.world, speedChanges: chart.world.speedChanges.filter((c) => c.t < untilS) },
        events,
    };
}

const wolves = JSON.parse(readFileSync(new URL('../../../database/seeds/official/baked/running-with-the-wolves.json', import.meta.url), 'utf8')).chart;
const { chart: synthetic } = buildChart(makeSyntheticSong({ bpm: 124, sections: CONTRAST_SONG_SECTIONS }), { seed: 8, difficulty: 5 });

const cases = [
    { chart: frozen(synthetic, 400), player: { errorS: 0.02, seed: 4 }, mortal: false },
    { chart: frozen(wolves, 100), player: { errorS: 0.04, extra: 0.4, seed: 7, gestures: true }, mortal: false },
    { chart: frozen(wolves, 100), player: { errorS: 0.12, extra: 1.5, seed: 3 }, mortal: true },
].map(({ chart, player, mortal }) => {
    const level = normalizeChart(chart).chart;
    const script = humanScript(level, player).map(({ at, input }) => ({ at: Math.round(at * 1e4) / 1e4, input }));
    const run = playTaped(level, script, { mortal });
    const last = run.trace.at(-1);
    return { chart, script, mortal, tape: encodeTape(run.tape), points: run.points, endS: last.t, actions: run.targets.length, modes: [...new Set(run.trace.map((s) => s.mode))] };
});
writeFileSync(new URL('../../fixtures/run-tapes.json', import.meta.url), `${JSON.stringify({ cases })}\n`);
console.log(cases.map((c) => `${c.tape.length} caracteres, ${c.points} puntos, ${c.endS.toFixed(2)} s, ${c.modes.join(' ')}`).join('\n'));
