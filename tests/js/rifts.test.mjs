// Las grietas (T17, doc 14): en un gran cambio de la canción se pasa a otra era y se vuelve.
//
// Lo que se vigila es que caigan con la música, que no corten lo que se está contando en cada
// era, que se vean (nunca detrás de un pasillo) y que el nivel empiece y acabe en casa. Y se
// mira en las canciones de verdad, en todas las escenas, y en muchas inventadas: las de los
// jugadores no las ve nadie antes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { eraOf } from '../../resources/js/game/scenes/eras.js';
import { SCENES, sceneCycle } from '../../resources/js/game/scenes/registry.js';
import { RIFT_RULES, planRifts, riftAt, riftScenesOf, riftSong } from '../../resources/js/game/scenes/rifts.js';
import { COVERED_BY, planSky } from '../../resources/js/game/scenes/skyClock.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';
import { createSpawner } from '../../resources/js/game/systems/spawner.js';

const OFFICIALS = { 'sugar-red': 'city', 'last-christmas': 'snow', hope: 'coast', 'running-with-the-wolves': 'valley', time: 'snow', 'mi-fiesta': 'city', 'dawn-of-faith': 'storm', 'whats-up-danger': 'city', 'one-day': 'one-day' };
const bakedOf = (song) => JSON.parse(readFileSync(new URL(`../../database/seeds/official/baked/${song}.json`, import.meta.url)));
const RIFTED = Object.values(SCENES).filter((s) => s.rift !== undefined);
const R = RIFT_RULES;

const songs = Object.keys(OFFICIALS).map((name) => {
    const { chart, audio: { durationSec } } = bakedOf(name);
    return { name, chart, durationSec, song: riftSong(chart, playEndSec(chart, durationSec)) };
});

/** Una canción inventada: secciones, cambios y modos al azar, siempre la misma para cada número. */
function inventSong(seed) {
    let s = seed * 7919 + 13;
    const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
    const beatPeriodS = 0.33 + rnd() * 0.5;
    const durationSec = 35 + rnd() * 260;
    const downbeats = [];
    for (let t = rnd(); t < durationSec; t += beatPeriodS * 4) downbeats.push(t);
    const at = (t) => downbeats.reduce((b, d) => (Math.abs(d - t) < Math.abs(b - t) ? d : b), 0);
    const sections = [{ t: 0, level: 1, role: 'intro' }];
    const fx = [];
    const modes = [];
    for (let t = 6 + rnd() * 16; t < durationSec - 2; t += 5 + rnd() * 24) {
        const start = at(t);
        if (start <= sections.at(-1).t) continue;
        sections.push({ t: start, level: Math.floor(rnd() * 4), role: rnd() < 0.4 ? 'chorus' : 'verse' });
        if (rnd() < 0.3) fx.push({ t: start, fx: 'drop' });
        if (rnd() < 0.3) fx.push({ t: start, fx: 'lift' });
        if (rnd() < 0.3) fx.push({ t: start - 1 - rnd() * 8, until: start, fx: 'build' });
        if (rnd() < 0.25) modes.push({ t: start, mode: ['flip', 'fly', 'echo', 'charge'][Math.floor(rnd() * 4)] }, { t: start + 6 + rnd() * 8, mode: 'run' });
    }
    modes.sort((a, b) => a.t - b.t);
    return { sections, fx, modes, downbeats, beatPeriodS, durationSec };
}

/** Todo lo que tiene que cumplir cualquier plan. */
function check(rifts, song, scene, who) {
    const D = song.durationSec;
    const sky = planSky(song, sceneCycle(scene));
    const quiet = (t) => scene.rift.quiet.some(([a, b]) => sky.hourAt(t) >= a - 1e-9 && sky.hourAt(t) <= b + 1e-9);
    const modeAt = (t) => song.modes.filter((m) => m.t <= t).at(-1)?.mode ?? 'run';
    assert.ok(rifts.length <= R.max, `${who}: ${rifts.length} grietas`);
    assert.ok(rifts.reduce((n, r) => n + r.closeT - r.openT, 0) <= R.maxShare * D + 1e-9, `${who}: demasiado tiempo fuera`);
    let back = -Infinity;
    for (const r of rifts) {
        const at = `${who} ${r.openT.toFixed(1)}-${r.closeT.toFixed(1)}`;
        const lasts = r.closeT - r.openT;
        assert.ok(lasts >= R.minS - 1e-9 && lasts <= R.maxS + 1e-9, `${at}: dura ${lasts}`);
        assert.ok(r.openT >= R.firstS && r.openT - back >= R.betweenS - 1e-9, `${at}: demasiado seguida`);
        assert.ok(r.closeT <= D - R.endS[0] + 1e-9, `${at}: no se vuelve a tiempo de acabar en casa`);
        assert.ok(r.openT - r.crackT >= R.crackS[0] - 1e-9 && r.openT - r.crackT <= R.crackS[1] + 1e-9 && r.crackT > back, `${at}: la raja`);
        // Con la música: se abre donde cambia y se cierra en otro cambio o en un compás.
        assert.ok(song.sections.some((s) => s.t === r.openT), `${at}: se abre a mitad de nada`);
        assert.ok(song.sections.some((s) => s.t === r.closeT) || song.downbeats.includes(r.closeT), `${at}: se cierra a mitad de nada`);
        // Lo que se cuenta en su era se ve entero: se está fuera solo a horas en que no pasa nada.
        for (let t = r.openT; t <= r.closeT; t += 0.25) {
            assert.ok(quiet(t), `${at}: a las ${sky.hourAt(t).toFixed(2)} aquí está pasando algo`);
            assert.ok(!COVERED_BY.includes(modeAt(t)), `${at}: en ${modeAt(t)} no se ve`);
        }
        for (let t = r.openT - R.openClearS[0] + 0.01; t < r.openT; t += 0.25) assert.ok(!COVERED_BY.includes(modeAt(t)), `${at}: se abre recién salido de un pasillo`);
        back = r.closeT;
    }
}

test('las canciones de verdad, en cualquier escena: las grietas caen con la música y no cortan ninguna historia', () => {
    for (const scene of RIFTED) {
        for (const { name, song } of songs) {
            const rifts = planRifts(song, scene, planSky(song, sceneCycle(scene)));
            check(rifts, song, scene, `${name} en ${scene.id}`);
            assert.deepEqual(planRifts(song, scene, planSky(song, sceneCycle(scene))), rifts, 'siempre las mismas');
        }
    }
});

test('una canción cualquiera de un jugador también, y a muchas les toca alguna', () => {
    let some = 0;
    let all = 0;
    for (let seed = 1; seed <= 160; seed++) {
        const song = inventSong(seed);
        for (const scene of RIFTED) {
            const rifts = planRifts(song, scene, planSky(song, sceneCycle(scene)));
            check(rifts, song, scene, `inventada ${seed} en ${scene.id}`);
            all += 1;
            if (rifts.length > 0) some += 1;
        }
    }
    assert.ok(some / all > 0.3, `solo ${some} de ${all}`);
    // Sin cambios, sin duración o sin nada analizado, no hay grietas ni se rompe nada.
    for (const bare of [{ durationSec: 90 }, { durationSec: 0 }, { sections: [{ t: 0 }, { t: 30 }], durationSec: 90 }]) {
        assert.deepEqual(planRifts(bare, SCENES.city, planSky({ ...bare, durationSec: bare.durationSec || 1 })), []);
    }
});

test('los niveles oficiales: dónde se rasga el cielo', () => {
    const plan = {};
    for (const { name, song } of songs) {
        const scene = SCENES[OFFICIALS[name]];
        plan[name] = planRifts(song, scene, planSky(song, sceneCycle(scene))).map((r) => [Math.round(r.openT), Math.round(r.closeT)]);
    }
    assert.deepEqual(plan, {
        'sugar-red': [[30, 36]],
        'last-christmas': [],
        hope: [[27, 36]],
        'running-with-the-wolves': [[59, 68], [100, 108]],
        time: [],
        'mi-fiesta': [[115, 133]],
        'dawn-of-faith': [[45, 56]],
        'whats-up-danger': [[41, 51], [102, 119]],
        'one-day': [],
    });
});

test('adónde llevan: a la Prehistoria desde cualquier era, y desde ella al hielo; la Cordillera y One Day se quedan como están', () => {
    for (const scene of RIFTED) {
        const { to, hour } = scene.rift;
        const there = SCENES[to];
        assert.ok(there !== undefined && there.kind === 'ambient' && to !== scene.id, scene.id);
        // De una época a otra de verdad, y lo que se juega va perfilado en las dos.
        assert.notEqual(eraOf(there).id, eraOf(scene).id, scene.id);
        assert.ok(scene.wardrobe !== undefined && there.wardrobe !== undefined, scene.id);
        assert.equal(eraOf(there).id, eraOf(scene).id === eraOf(SCENES.valley).id ? eraOf(SCENES.snow).id : eraOf(SCENES.valley).id);
        assert.ok(hour >= 13 && hour <= 30.6);
        assert.ok(there.sea !== undefined && there.cycle !== undefined || there.horizonRise > 0);
        // La hora de la visita es de un rato en que allí tampoco se interrumpe nada a medias.
        if (to === 'valley') assert.ok(hour < 18.3, 'todavía no ha caído la Roca');
    }
    assert.equal(SCENES.mountains.rift, undefined);
    assert.equal(SCENES['one-day'].rift, undefined);
    assert.deepEqual(planRifts(songs[0].song, SCENES.mountains, planSky(songs[0].song)), []);
});

test('la escena de más que hay que cargar: solo si esta canción tiene grietas', () => {
    const across = Object.fromEntries(songs.map(({ name, chart, durationSec }) => [name, riftScenesOf(chart, durationSec, SCENES[OFFICIALS[name]])]));
    assert.deepEqual(across, { 'sugar-red': ['valley'], 'last-christmas': [], hope: ['valley'], 'running-with-the-wolves': ['snow'], time: [], 'mi-fiesta': ['valley'], 'dawn-of-faith': ['snow'], 'whats-up-danger': ['valley'], 'one-day': [] });
    assert.deepEqual(riftScenesOf(songs[0].chart, songs[0].durationSec, SCENES.mountains), []);
});

test('dónde se está en cada momento: en casa, con la raja creciendo, fuera, y en casa otra vez', () => {
    const rifts = [{ crackT: 26, openT: 30, closeT: 40 }, { crackT: 57, openT: 60, closeT: 70 }];
    assert.deepEqual(riftAt(rifts, 10), { rift: null, away: false, k: 0 });
    assert.deepEqual(riftAt(rifts, 28), { rift: rifts[0], away: false, k: 0.5 });
    assert.equal(riftAt(rifts, 30).away, true);
    assert.equal(riftAt(rifts, 39.99).away, true);
    assert.deepEqual(riftAt(rifts, 40), { rift: null, away: false, k: 0 });
    assert.equal(riftAt(rifts, 65).rift, rifts[1]);
    assert.equal(riftAt([], 65).away, false);
});

test('cada obstáculo sale vestido de la era en que se le va a encontrar, y se reutiliza con su ropa', () => {
    const made = [];
    const createObstacle = (kind, wear) => {
        const o = { kind, wear, on: 0, activate() { this.on += 1; }, deactivate() {}, placeAt(x) { this.x = x; }, animate() {} };
        made.push(o);
        return o;
    };
    const times = [2, 4, 6, 8, 10, 12, 14, 16];
    const away = (t) => t >= 5 && t < 11;
    const spawner = createSpawner({
        events: times.map((t) => ({ t, type: 'obstacle', kind: 'CACTUS_SMALL' })),
        speedPxS: 400,
        layer: { addChild() {}, removeChild() {} },
        createObstacle,
        wearOf: (t) => (away(t) ? 'far' : ''),
    });
    spawner.prewarm();
    assert.deepEqual([...new Set(made.map((o) => o.wear))].sort(), ['', 'far'], 'los dos dibujos se preparan antes de empezar');
    for (let t = 0; t < 18; t += 1 / 60) {
        spawner.tick(t, 1 / 60, { width: 1100, groundY: 500 });
    }
    assert.ok(made.filter((o) => o.wear === '').length >= 1 && made.filter((o) => o.wear === 'far').length >= 1);
    assert.ok(made.length < times.length, `se reutilizan: ${made.length} para ${times.length}`);
    assert.equal(made.reduce((n, o) => n + (o.wear === 'far' ? o.on : 0), 0), times.filter(away).length, 'los de la visita, y solo ellos, van con la otra ropa');
});
