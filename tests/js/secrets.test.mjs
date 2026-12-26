// Lo que se descubre jugando (T18, doc 14): la llamada de lejos, lo que se encuentra, lo que
// las partidas dejan en el paisaje, el menú que sabe qué hora es y la canción que no suena.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { CALL } from '../../resources/js/game/audio/motif.js';
import { SILENT_SONG, createSilentRun, isSilent } from '../../resources/js/game/audio/silence.js';
import { ALL_KIN_LINE, KIN, kinRows, outlinedRows } from '../../resources/js/game/assets/kin.js';
import { PALETTE } from '../../resources/js/game/assets/palette.js';
import { OUTFITS } from '../../resources/js/game/assets/outfits.js';
import { mountRows } from '../../resources/js/game/entities/mountArt.js';
import { FALLEN_AT, fallenAt, fallenRows, insideOf, setFallen } from '../../resources/js/game/entities/scenery/fallen.js';
import { ICE_HERD, ICE_LAND } from '../../resources/js/game/entities/scenery/glacierPlan.js';
import { mammothRows } from '../../resources/js/game/entities/scenery/mammothArt.js';
import { KIN_MOVE, createKinWalk } from '../../resources/js/game/entities/scenery/kinPlan.js';
import { FIND_IDS, TOGETHER_FIND, callFind } from '../../resources/js/game/finds.js';
import { ERAS, eraOf } from '../../resources/js/game/scenes/eras.js';
import { SCENES, sceneCycle } from '../../resources/js/game/scenes/registry.js';
import { planRifts, riftSong } from '../../resources/js/game/scenes/rifts.js';
import { planSky } from '../../resources/js/game/scenes/skyClock.js';
import { CALL_RULES, createFarCall, planCalls } from '../../resources/js/game/systems/farCall.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';
import { scoreTargets } from '../../resources/js/game/systems/scoring.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';
import { createLocalFalls } from '../../resources/js/storage/localFalls.js';
import { createLocalFinds } from '../../resources/js/storage/localFinds.js';
import { MENU_LIFE, longAway, menuSkyAt, moonPhase, restAt } from '../../resources/js/ui/menuLife.js';

const R = CALL_RULES;
const W = 1100;

function levelOf(slug, sceneId) {
    const { chart, audio } = JSON.parse(readFileSync(new URL(`../../database/seeds/official/baked/${slug}.json`, import.meta.url)));
    const song = { ...riftSong(chart, playEndSec(chart, audio.durationSec)), beats: chart.music.beats };
    const scene = SCENES[sceneId];
    const sky = planSky(song, sceneCycle(scene));
    const rifts = planRifts(song, scene, sky);
    const targets = scoreTargets(chart, speedProfileOf(chart)).map((t) => t.t);
    return { song, scene, sky, rifts, targets, calls: planCalls(song, scene, { sky, rifts, targets }) };
}
/** Los que se publican, en su escena. */
const PUBLISHED = { time: 'snow', hope: 'coast', 'sugar-red': 'city', 'running-with-the-wolves': 'valley', 'dawn-of-faith': 'storm', 'whats-up-danger': 'city' };

test('en las cuatro eras hay un nivel publicado en el que alguien llama', () => {
    const heard = new Set(Object.entries(PUBLISHED).filter(([slug, id]) => levelOf(slug, id).calls.length > 0).map(([, id]) => eraOf(SCENES[id]).id));
    assert.deepEqual([...heard].sort(), ERAS.map((e) => e.id).sort());
    // La Cordillera y One Day, no: una es la imagen del juego y la otra, una historia cerrada.
    assert.equal(SCENES.mountains.call, undefined);
    assert.deepEqual(levelOf('one-day', 'one-day').calls, []);
});

test('una llamada va con los golpes, corriendo, lejos de una grieta, y deja con qué contestar', () => {
    for (const [slug, id] of Object.entries(PUBLISHED)) {
        const { song, scene, sky, rifts, targets, calls } = levelOf(slug, id);
        assert.ok(calls.length <= R.max, slug);
        const modeAt = (t) => song.modes.filter((m) => m.t <= t).at(-1)?.mode ?? 'run';
        let last = -Infinity;
        for (const { notes, untilT } of calls) {
            const at = `${slug} ${notes[0].toFixed(1)}`;
            assert.equal(notes.length, R.notes, at);
            assert.ok(notes.every((t) => song.beats.includes(t)), `${at}: una luz fuera del pulso`);
            assert.ok(notes.every((t, i) => i === 0 || t - notes[i - 1] >= R.minStepS - 0.05), `${at}: demasiado seguidas para verlas`);
            assert.ok(notes.every((t) => modeAt(t) === 'run'), at);
            assert.ok(rifts.every((r) => notes[0] > r.closeT || untilT < r.openT), `${at}: se cruza con una grieta`);
            for (const t of [notes[0], notes.at(-1)]) assert.ok(scene.call.some(([a, b]) => sky.hourAt(t) >= a && sky.hourAt(t) <= b), `${at}: no hay quien llame`);
            const next = targets.filter((t) => t > notes.at(-1) && t <= untilT);
            assert.ok(next.length > R.notes, `${at}: solo ${next.length} golpes para contestar`);
            assert.ok(next[0] - notes.at(-1) <= R.soonS, at);
            assert.ok(notes[0] - last >= R.betweenS, at);
            last = notes[0];
        }
    }
    // Una canción sin nada analizado no la tiene, y no se rompe nada.
    assert.deepEqual(planCalls({ durationSec: 90 }, SCENES.city, { sky: { hourAt: () => 15 }, targets: [] }), []);
});

test('cuatro golpes seguidos la contestan; uno perdido vacía las luces, y se puede volver a intentar', () => {
    const calls = [{ notes: [10, 10.5, 11, 11.5], untilT: 20 }, { notes: [40, 40.5, 41, 41.5], untilT: 50 }];
    const call = createFarCall(calls);
    assert.equal(call.tick(8), null);
    assert.equal(call.tick(10 - R.aheadS + 0.01), 'stirs', 'quien llama se prepara antes de la primera');
    assert.equal(call.now, null);
    assert.deepEqual([call.tick(10), call.tick(10.2), call.tick(10.5), call.tick(11)], ['starts', null, 'note', 'note']);
    assert.equal(call.hit(11.2), false, 'mientras llama no se contesta');
    assert.equal(call.now.answered, 0);
    assert.equal(call.tick(11.5), 'note');
    for (const t of [12, 13, 14]) assert.equal(call.hit(t), false);
    assert.equal(call.now.answered, 3);
    call.miss();
    assert.equal(call.now.answered, 0);
    assert.deepEqual([15, 16, 17, 18].map((t) => call.hit(t)), [false, false, false, true]);
    call.miss();
    assert.equal(call.now.answered, 4, 'lo contestado, contestado está');
    assert.equal(call.hit(19), false, 'una sola vez');
    assert.equal(call.tick(20.1), null, 'contestada, ya se ha ido con el Dino');
    // La siguiente, de cero, y esta se apaga sola.
    assert.equal(call.tick(39), 'stirs');
    for (const t of [40, 40.5, 41, 41.5]) call.tick(t);
    assert.equal(call.now.answered, 0);
    assert.equal(call.tick(50.1), 'fades');
    assert.equal(call.tick(90), null);
});

/** Quien llama, durante `seconds`. @returns lo que ha pasado en cada paso. */
function follow(walk, seconds, view = { W, flow: 14 }) {
    const seen = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
        const { state, x, v, face, moving } = walk.advance(1 / 60, view);
        seen.push({ t, state, x, v, face, moving });
    }
    return seen;
}

test('en cada era que llama hay alguien, y cada uno es distinto', () => {
    assert.deepEqual(Object.keys(KIN).sort(), ERAS.map((e) => e.id).sort());
    for (const scene of Object.values(SCENES)) {
        const layers = scene.layers.filter((l) => l.type === 'kin');
        assert.equal(layers.length, scene.call === undefined ? 0 : 1, scene.id);
        if (layers.length === 0) continue;
        const { who, footing } = layers[0].params;
        assert.equal(who, eraOf(scene).id, scene.id);
        assert.ok(footing === undefined || scene.layers.some((l) => l.id === footing), `${scene.id}: no hay por dónde andar`);
    }
    const all = Object.values(KIN);
    for (const field of ['name', 'line', 'light']) assert.equal(new Set(all.map((k) => k[field])).size, all.length, field);
    assert.ok(all.every((k) => k.line.length <= 80) && ALL_KIN_LINE.length <= 110, 'en el panel de un móvil no cabe más');
    for (const id of Object.keys(KIN)) for (const pose of ['dinoRunA', 'dinoRunB', 'dinoRoarA', 'dinoJump']) {
        const rows = outlinedRows(kinRows(id, pose));
        assert.ok(rows.every((r) => r.length === rows[0].length), `${id} ${pose}`);
        const inks = new Set(rows.join(''));
        for (const c of inks) assert.ok(c === '.' || c in PALETTE, `${id}: el color ${c}`);
        // Ni blanco como Daino, ni del rosa de lo que mata.
        for (const c of ['W', 'P', 'p', 'Z']) assert.ok(!inks.has(c), `${id} ${pose}: ${c}`);
    }
});

test('quien llama entra por el borde, espera donde se le ve y no se va por sorpresa', () => {
    for (const flow of [8, 14, 40, 60]) {
        const walk = createKinWalk(24);
        assert.equal(walk.advance(1, { W, flow }).state, 'gone');
        walk.call();
        const came = follow(walk, R.aheadS + 0.05, { W, flow });
        assert.ok(came[0].x < 0, 'no aparece de la nada');
        assert.ok(came.at(-1).x > W * 0.12, `con la primera luz ya se le ve (${came.at(-1).x})`);
        const waited = follow(walk, R.waitS, { W, flow });
        assert.ok(waited.slice(120).every((p) => p.x > W * 0.25 && p.x < W * 0.45), `suelo a ${flow}: se lo lleva el mundo`);
        // Le contestan: corre con Daino un buen rato, a su paso y mirando hacia donde va.
        walk.answer(true);
        const ran = follow(walk, 20, { W, flow });
        const along = ran.filter((p) => p.state === 'along');
        assert.ok(along.length / 60 > 5 && along.length / 60 < 12, `${along.length / 60} s`);
        assert.ok(along.slice(30).every((p) => p.face === 1 && p.moving));
        assert.ok(along.at(-1).x > W, 'se pierde por la derecha');
        assert.equal(ran.at(-1).state, 'gone');
        for (const list of [came, waited, ran]) for (let i = 1; i < list.length; i++) if (list[i].state !== 'gone') assert.ok(Math.abs(list[i].x - list[i - 1].x) <= KIN_MOVE.comes / 60 + 0.01, 'da un salto');
    }
});

test('si nadie le contesta se da la vuelta; y otro intento empieza sin él', () => {
    const walk = createKinWalk(24);
    walk.call();
    follow(walk, 8);
    walk.cheer();
    assert.equal(walk.me.hop, 0, 'solo brinca quien va con Daino');
    walk.answer(false);
    const left = follow(walk, 12);
    assert.ok(left.slice(40, 120).every((p) => p.face === -1 && p.v < 0));
    assert.equal(left.at(-1).state, 'gone');
    walk.answer(true);
    assert.equal(walk.me.state, 'gone', 'a quien ya se ha ido no se le contesta');
    walk.call();
    follow(walk, 2);
    walk.clear();
    assert.equal(walk.advance(1 / 60, { W, flow: 14 }).state, 'gone');
});

test('lo encontrado es de quien lo encontró, no se pierde y lo del servidor se suma', () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    let me = null;
    let changes = 0;
    const finds = createLocalFinds({ storage, who: () => me, onChange: () => { changes++; } });
    assert.equal(finds.add(callFind('ice')), true);
    assert.equal(finds.add(callFind('ice')), false);
    me = 'otra';
    assert.deepEqual(finds.all(), []);
    finds.merge(['call-city', 7, null]);
    assert.deepEqual(finds.all(), ['call-city']);
    finds.merge(undefined);
    me = null;
    assert.deepEqual(createLocalFinds({ storage, who: () => me }).all(), ['call-ice'], 'sigue ahí al volver');
    assert.equal(changes, 2);
    // Sin almacenamiento, o roto, al menos dura la visita.
    const broken = createLocalFinds({ storage: { getItem: () => '[1', setItem: () => { throw new Error('cuota'); } } });
    broken.add('call-ice');
    assert.equal(broken.has('call-ice'), true);
    // El servidor conoce los mismos.
    const php = readFileSync(new URL('../../app/Models/Find.php', import.meta.url), 'utf8');
    for (const id of FIND_IDS) assert.ok(php.includes(`'${id}'`), id);
    assert.deepEqual(FIND_IDS, [...ERAS.map((e) => callFind(e.id)), TOGETHER_FIND]);
});

test('las partidas se cuentan por persona, con sus tres últimas ropas', () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const falls = createLocalFalls({ storage });
    for (const o of ['scarf', null, 'cap', 'scarf', 'santa', 'kings']) falls.add(o);
    assert.deepEqual(falls.get(), { count: 6, outfits: ['kings', 'santa', 'scarf'] });
    assert.deepEqual(createLocalFalls({ storage, who: () => 'otra' }).get(), { count: 0, outfits: [] });
});

test('en el paisaje: con la ropa puesta, sin salirse de su sitio, y más cuanto más', () => {
    setFallen({ count: 0, outfits: [] });
    assert.deepEqual(FALLEN_AT.map((_, i) => fallenAt(i).here), [true, false, false]);
    setFallen({ count: FALLEN_AT[2], outfits: ['scarf'] });
    assert.deepEqual(FALLEN_AT.map((_, i) => fallenAt(i)), [{ here: true, outfit: 'scarf' }, { here: true, outfit: null }, { here: true, outfit: null }]);
    setFallen({ count: 0, outfits: [] });
    assert.equal(fallenRows(null).clothes, null);
    for (const outfit of Object.keys(OUTFITS)) {
        const { shadow, clothes } = fallenRows(outfit);
        assert.deepEqual([clothes.length, clothes[0].length], [shadow.length, shadow[0].length], 'los dos con el mismo ancla');
        assert.ok(clothes.join('').replaceAll('.', '').length > 20, `${outfit} no se ve`);
        // Dentro del hielo casi todo, y fuera nada.
        const piece = ICE_LAND.piece('frozen');
        const inside = insideOf(piece, 'LIijdH', shadow, Math.round(piece.width / 2), 3);
        const cells = (rows) => rows.join('').replaceAll('.', '').length;
        assert.ok(cells(inside) > cells(shadow) * 0.8, outfit);
    }
});

test('la cría y el que te lleva tienen el mismo lunar, y los demás mamuts no', () => {
    const spots = (rows) => rows.join('').replace(/[^W]/g, '').length;
    for (const pose of ICE_HERD.poses.calf) assert.ok(spots(mammothRows('calf', pose)) >= 3, `cría: ${pose}`);
    // En el anca (la mitad de atrás) del que se monta; los adultos solo tienen claros los colmillos.
    const rump = (rows) => rows.map((r) => r.slice(0, 11)).join('');
    assert.ok((rump(mountRows('run0')).match(/S/g) ?? []).length >= 8);
    assert.equal(rump(mammothRows('adult', 'walk0')).includes('W'), false);
});

test('el menú sabe qué hora es y qué luna hay', () => {
    const phaseOn = (iso) => moonPhase(new Date(iso));
    // Lunas de verdad: llena el 24 de diciembre de 2026, nueva el 9; y las de un eclipse (12 de agosto de 2026, nueva).
    assert.ok(Math.abs(phaseOn('2026-12-24T01:28:00Z') - 0.5) < 0.03, String(phaseOn('2026-12-24T01:28:00Z')));
    for (const iso of ['2026-12-09T00:52:00Z', '2026-08-12T17:37:00Z']) {
        const p = phaseOn(iso);
        assert.ok(Math.min(p, 1 - p) < 0.03, `${iso}: ${p}`);
    }
    const at = (h, m = 0) => new Date(2026, 11, 25, h, m);
    assert.equal(menuSkyAt(at(17)).hour, null);
    assert.equal(menuSkyAt(at(21, 59)).hour, null);
    for (const h of [22, 23, 0, 5]) assert.equal(menuSkyAt(at(h)).hour, MENU_LIFE.nightHour);
    assert.equal(menuSkyAt(at(6)).hour, null);
    assert.deepEqual([restAt(at(23)), restAt(at(3)), restAt(at(15))], ['sit', 'sleep', 'sit']);
    const now = at(12).getTime();
    assert.equal(longAway(null, now), false, 'quien no ha jugado nunca no se ha ido');
    assert.equal(longAway(now - 5 * 86400000, now), false);
    assert.equal(longAway(now - 13 * 86400000, now), true);
});

test('una canción en silencio se reconoce, y una que suena, al momento', () => {
    const song = (fill) => ({ numberOfChannels: 2, length: fill.length, copyFromChannel: (to, _, from) => to.set(fill.subarray(from, from + to.length)) });
    assert.equal(isSilent(song(new Float32Array(44100))), true);
    assert.equal(isSilent(song(new Float32Array(44100).fill(SILENT_SONG.peak / 2))), true, 'el ruido de un MP3 vacío no es música');
    const quiet = Float32Array.from({ length: 44100 }, (_, i) => (i > 30000 ? 0.05 * Math.sin(i / 20) : 0));
    assert.equal(isSilent(song(quiet)), false);
    assert.equal(SILENT_SONG.reach.length, CALL.length);
});

test('en una canción en silencio cada salto pone una nota y la llamada entera tiene respuesta', () => {
    const heard = [];
    const reach = [];
    const run = createSilentRun({ sound: (name, o) => heard.push([name, Math.round(o.freq ?? 0), o.far ?? 0]), pulse: (r) => reach.push(r) });
    for (let i = 0; i < 3; i++) run.jump();
    run.tick(5);
    assert.equal(heard.length, 3, 'a medias no contesta nadie');
    run.jump();
    for (let i = 0; i < 200; i++) run.tick(1 / 60);
    assert.equal(heard.length, 5, 'contesta una vez');
    assert.ok(heard[4][2] > 0 && heard[4][1] === heard[3][1], 'de lejos, y con la última nota');
    assert.equal(new Set(heard.slice(0, 4).map((h) => h[1])).size, new Set(CALL).size);
    assert.ok(reach.every((r, i) => i === 0 || r > reach[i - 1]), 'cada nota abre un poco más');
    run.end();
    assert.equal(heard.at(-1)[0], 'bloom');
});
