// Las historias del fondo (T12.9, doc 13): la cría que se pierde en el hielo y la noche que
// cayó la Gran Roca, recorridas con canciones de verdad.
//
// Viene de un playtest: los mamuts "salían correteando", volvían corriendo, y unos
// dinosaurios pequeños aparecían dando saltos con el nivel ya superado. El sitio de cada uno
// salía de la hora del cielo, que en una canción de noche corta va cinco veces más deprisa.
// Aquí se comprueba lo que se ve, con cualquier canción: que nadie va más deprisa que su
// paso, que nadie aparece de la nada, y que cada historia se cuenta entera y en orden.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { WORLD_VIEW } from '../../resources/js/game/config.js';
import { createCameo } from '../../resources/js/game/entities/scenery/cameo.js';
import { createClearing } from '../../resources/js/game/entities/scenery/clearing.js';
import { HEARTH, ICE_HERD, ICE_LAND } from '../../resources/js/game/entities/scenery/glacierPlan.js';
import { LAND_CELL } from '../../resources/js/game/entities/scenery/landKit.js';
import { SETTLED_S, createBeats, cue } from '../../resources/js/game/entities/scenery/storyBeats.js';
import { createTroupe } from '../../resources/js/game/entities/scenery/troupe.js';
import { IMPACT, VALLEY_CAST } from '../../resources/js/game/entities/scenery/valleyPlan.js';
import { VOICE, VOICE_ROWS, voiceArc } from '../../resources/js/game/entities/scenery/voice.js';
import { createWalker, walk } from '../../resources/js/game/entities/scenery/walker.js';
import { SCENES } from '../../resources/js/game/scenes/registry.js';
import { SKY_CYCLES, planSky } from '../../resources/js/game/scenes/skyClock.js';
import { sunElevation } from '../../resources/js/game/scenes/skyModel.js';
import { storyHour } from '../../resources/js/game/scenes/stories/index.js';

const DT = 1 / 30;
const WIDTHS = [WORLD_VIEW.minWidth, WORLD_VIEW.maxWidth];

/** Una canción: un oficial por su nombre, o un nivel cualquiera de `n` segundos. */
function songOf(song) {
    if (typeof song === 'number') return { sections: [], fx: [], durationSec: song };
    const { chart } = JSON.parse(readFileSync(new URL(`../../database/seeds/official/baked/${song}.json`, import.meta.url)));
    return {
        sections: chart.events.filter((e) => e.type === 'section'),
        fx: chart.events.filter((e) => e.type === 'fx'),
        modes: chart.events.filter((e) => e.type === 'mode'),
        durationSec: Math.max(...chart.events.map((e) => e.until ?? e.t)) + 1.5,
    };
}
const ICE = { cast: ICE_HERD, cycle: SKY_CYCLES.journey, songs: ['time', 'last-christmas', 60, 150, 260] };
const VALLEY = { cast: VALLEY_CAST, cycle: SKY_CYCLES.rockfall, songs: ['running-with-the-wolves', 'sugar-red', 60, 150, 260] };

/**
 * Recorre una canción entera y un rato del panel de resultados, y va llamando a `see` con cada
 * fotograma: `{ t, over, beat, s, people }`.
 */
function play({ cast, cycle }, song, W, see) {
    const input = songOf(song);
    const D = input.durationSec;
    const plan = planSky(input, cycle);
    const end = plan.epilogue(plan.hourAt(D));
    const troupe = createTroupe(cast, (who) => cast.rows(who, cast.poses[who][0])[0].length * LAND_CELL);
    let now = 0;
    const until = (hour) => plan.secondsUntil(hour, now);
    for (let t = 0; t < D + 20; t += DT) {
        now = t;
        const k = Math.min(1, (t - D) / (end.durationS || 1));
        const hour = t < D ? plan.hourAt(t) : end.from + (end.to - end.from) * k * (2 - k);
        const world = t < D ? 460 + 380 * (t / D) : 60;
        const before = troupe.people.map((p) => ({ x: p.x, hidden: p.hidden }));
        troupe.advance(storyHour(hour), DT, { W, ground: world * cast.parallax, until: t < D ? until : null });
        see({ t, over: t >= D, beat: troupe.stage.beat, s: troupe.stage.s, people: troupe.people, before, W });
    }
}
const each = (story, see) => { for (const song of story.songs) for (const W of WIDTHS) play(story, song, W, (f) => see(f, `${song}, ${W} de ancho, ${f.t.toFixed(1)} s`)); };
const named = (people, ...roles) => roles.map((r) => people.find((p) => (p.actor.role ?? p.actor.who) === r));

test('nadie va más deprisa que su paso, ni aparece o desaparece a la vista', () => {
    for (const story of [ICE, VALLEY]) {
        each(story, ({ people, before, W }, where) => people.forEach((p, i) => {
            if (before[i].x === null || (p.hidden && before[i].hidden)) return;
            const strides = Object.values(story.cast.strides[p.actor.who]);
            const speed = (p.x - before[i].x) / DT;
            // Solo se le puede cambiar de sitio si no se le veía antes ni se le ve después.
            const top = Math.max(...strides.map((s) => (speed > 0 ? s.ahead : s.back)));
            const onScreen = (x) => x > -p.w && x < W;
            if (!onScreen(before[i].x) && !onScreen(p.x)) return;
            assert.ok(Math.abs(speed) < top + 1 || (before[i].hidden && p.sight < 0.05), `${where}: ${p.actor.who} va a ${speed.toFixed(0)}`);
        }));
    }
});

test('las patas van con el suelo: nadie patina ni anda de espaldas', () => {
    for (const story of [ICE, VALLEY]) {
        const last = new Map();
        play(story, story.songs[0], 1280, ({ t, over, people }) => people.forEach((p, i) => {
            const ground = (over ? 60 : 460 + 380 * (t / songLength(story.songs[0]))) * story.cast.parallax;
            const x = last.get(i);
            last.set(i, p.x);
            if (x === undefined || p.hidden || p.up !== null || Math.abs(p.x - x) > 20) return;
            const step = (p.x - x) / DT + ground;
            if (p.moving && Math.abs(step) > 12) assert.equal(p.face, Math.sign(step), `${p.actor.who} a los ${t.toFixed(1)} s`);
        }));
    }
});
const lengths = new Map();
function songLength(song) {
    if (!lengths.has(song)) lengths.set(song, songOf(song).durationSec);
    return lengths.get(song);
}

test('todas las posturas que se piden están dibujadas', () => {
    for (const story of [ICE, VALLEY]) {
        const { cast } = story;
        play(story, story.songs[0], 1280, ({ people }) => {
            for (const p of people) {
                const own = cast.poses[p.actor.who];
                assert.ok(own.includes(p.pose) || (p.pose in cast.strides[p.actor.who] && own.includes('walk0')), `${p.actor.who}: "${p.pose}"`);
            }
        });
        for (const [who, at] of Object.entries(cast.voice)) if (who !== 'tone') assert.ok(who in cast.poses && at.length === 2);
    }
});

test('la cría que se pierde: juntos, se cae, se van, sola, la oye, vuelven y siguen juntos', () => {
    each(ICE, ({ beat, s, people, W }, where) => {
        const [mother, lead, calf] = named(people, 'mother', 'lead', 'calf');
        // A la cría se la ve siempre, de principio a fin.
        assert.ok(calf.x > 0 && calf.x < W - calf.w, `${where}: la cría está en ${calf.x.toFixed(0)}`);
        if (beat === 'together') assert.ok(mother.x - calf.x < 200 && lead.x > mother.x && mother.x > calf.x, `${where}: de día va la última, con ellos`);
        if (beat === 'stumble' && s > 0.2 && s < 3) assert.equal(calf.pose, 'down', where);
        if (beat === 'alone' && s > 2) assert.ok(people.every((p) => p === calf || p.hidden), `${where}: sola`);
        if (beat === 'heard') assert.ok(mother.hidden && mother.x > calf.x + 150, `${where}: la voz viene de la niebla`);
        if (beat === 'reunion' && s > 3) assert.ok(mother.x - calf.x < 80 && mother.pose === 'hug' && mother.face === -1 && calf.pose === 'stand', `${where}: se tocan`);
        if (beat === 'onward' && s > 14) assert.ok(calf.x > mother.x + 60 && calf.x < lead.x - 100 && people.every((p) => !p.hidden), `${where}: ahora va en medio`);
    });
});

test('cada momento de la cría da tiempo a verlo, y ella llama sola; le contestan antes de verlos', () => {
    for (const song of ICE.songs) {
        const lasted = {};
        const calls = { calf: 0, mother: 0, early: 0 };
        play(ICE, song, 1280, ({ beat, people }) => {
            lasted[beat] = (lasted[beat] ?? 0) + DT;
            const [mother, calf] = named(people, 'mother', 'calf');
            if (calf.pose === 'call') calls[beat === 'together' ? 'early' : 'calf'] += DT;
            if (mother.voiceT < VOICE.lengthS && mother.hidden) calls.mother += DT;
        });
        assert.deepEqual(Object.keys(lasted), ['together', 'stumble', 'parting', 'alone', 'heard', 'return', 'reunion', 'onward'], String(song));
        for (const [id, s] of Object.entries(lasted)) assert.ok(s > 2.4, `${song}: "${id}" dura ${s.toFixed(1)} s`);
        assert.ok(lasted.stumble + lasted.parting + lasted.alone > 12, `${song}: se tiene que notar que se ha perdido`);
        assert.ok(calls.calf > 3 && calls.mother > 1 && calls.early === 0, JSON.stringify(calls));
    }
});

test('la noche que cayó la Roca: la miran, huyen al llegar la onda y no vuelven corriendo', () => {
    each(VALLEY, ({ beat, s, people, over }, where) => {
        const giants = people.filter((p) => ['giant', 'young'].includes(p.actor.who));
        const horned = people.filter((p) => p.actor.who === 'horned');
        if (beat === 'fell' && s > 0.1 && s < IMPACT.reachS) assert.ok(giants.every((p) => p.pose === 'look' || p.pose === 'walk'), `${where}: aún la miran`);
        if (beat === 'fell' && s > 2 && s < 4) assert.ok(giants.every((p) => p.pose === 'run' && p.face === 1), `${where}: huyen`);
        // Y los grandes no vuelven: con el nivel superado, ni uno (los que aún salían, salen).
        if (beat === 'dawn' && s > 9) assert.ok(people.every((p) => p.actor.who === 'kin' || p.hidden), `${where}: ha vuelto ${people.find((p) => p.actor.who !== 'kin' && !p.hidden)?.actor.who}`);
        // Con el nivel superado ya no corre nadie.
        if (over && s > 9) for (const p of [...giants, ...horned]) assert.ok(p.hidden || !['run', 'trot'].includes(p.pose), `${where}: ${p.actor.who} corre`);
    });
});

test('los suyos llegan antes de que acabe la canción, andando, y dan un solo brinco', () => {
    for (const song of VALLEY.songs) for (const W of WIDTHS) {
        let seenAt = null;
        let endAt = null;
        const hops = [0, 0, 0];
        const up = [false, false, false];
        let called = false;
        play(VALLEY, song, W, ({ t, over, beat, people }) => {
            const kin = people.filter((p) => p.actor.who === 'kin');
            if (beat !== 'dawn') assert.ok(kin.every((p) => p.hidden), 'no se ven antes del alba');
            if (seenAt === null && kin.every((p) => p.x < W - p.w)) seenAt = t;
            if (over && endAt === null) endAt = t;
            kin.forEach((p, i) => {
                assert.notEqual(p.pose, 'run');
                if (p.hop > 1 && !up[i]) hops[i]++;
                up[i] = p.hop > 1;
                called ||= p.voiceT < VOICE.lengthS;
            });
        });
        assert.ok(seenAt !== null && endAt - seenAt > 2, `${song}, ${W}: se les ve ${(endAt - seenAt).toFixed(1)} s antes del final`);
        assert.deepEqual(hops, [1, 1, 1], `${song}: brincos`);
        assert.ok(called, 'uno lo llama');
    }
});

test('los momentos: a su hora, pero nunca antes de que se haya visto el anterior', () => {
    const beats = createBeats([{ id: 'a', hour: 0 }, { id: 'b', hour: 18, minS: 3 }, { id: 'c', hour: 18.2 }]);
    assert.equal(beats.advance(17.9, 0.1), true, 'la primera vez se coloca');
    assert.deepEqual([beats.id, beats.s], ['a', SETTLED_S]);
    let t = 0;
    let hour = 17.9;
    const seen = {};
    while (t < 6) {
        t += 0.1;
        hour += 0.05;
        assert.equal(beats.advance(hour, 0.1), false);
        seen[beats.id] ??= t;
    }
    assert.ok(seen.c - seen.b >= 3 - 1e-6, 'el cielo corre, pero la caída se ve entera');
    // Otro intento: el cielo vuelve atrás.
    assert.equal(beats.advance(14, 0.1), true);
    assert.equal(beats.id, 'a');
    assert.equal(beats.advance(18.1, 0.1), true, 'y la práctica empieza a mitad');
    assert.deepEqual([beats.id, beats.s], ['b', SETTLED_S]);
    beats.settle(20);
    assert.equal(beats.id, 'c');
    assert.equal(cue([[0, 'x'], [2, 'y']], 1.9), 'x');
    assert.equal(cue([[0, 'x'], [2, 'y']], 2), 'y');
});

test('andar: quien se para se lo lleva el mundo, y vuelve a su sitio a su paso', () => {
    const strides = { walk: { ahead: 30, back: 40, cruise: 30 } };
    const p = createWalker();
    const want = { x: 500, pose: 'stand', gait: 'walk', face: 0, firm: false, place: false, sight: 1, air: false };
    walk(p, want, { dt: 0, ground: 20, strides, slack: 60 });
    assert.equal(p.x, 500);
    let far = 0;
    let walked = 0;
    for (let i = 0; i < 60 * 30; i++) {
        walk(p, want, { dt: 1 / 60, ground: 20, strides, slack: 60 });
        far = Math.max(far, 500 - p.x);
        if (p.pose === 'walk') walked++;
    }
    assert.ok(far > 55 && far < 75, `se queda atrás ${far.toFixed(0)}`);
    assert.ok(walked > 200, 'y vuelve andando');
    // En el sitio solo se le pone si no se le ve.
    walk(p, { ...want, x: 900, place: true }, { dt: 1 / 60, ground: 20, strides, slack: 60 });
    assert.ok(p.x < 520);
    walk(p, { ...want, x: 900, place: true }, { dt: 1 / 60, ground: 20, strides, slack: 60, hidden: true });
    assert.equal(Math.round(p.x), 900);
});

test('la voz se ve: tres arcos que crecen, se alejan y se apagan', () => {
    const out = { size: 0, dx: 0, alpha: 0 };
    assert.equal(voiceArc(Infinity, 0, out).alpha, 0);
    assert.equal(voiceArc(0.1, 1, out).alpha, 0, 'el segundo aún no ha salido');
    const near = { ...voiceArc(0.15, 0, out) };
    const far = { ...voiceArc(0.7, 0, out) };
    assert.ok(far.dx > near.dx && far.size > near.size && near.alpha > 0.8);
    assert.ok(voiceArc(VOICE.lengthS, VOICE.arcs - 1, out).alpha === 0, 'la llamada entera cabe en lo que dura');
    for (const rows of VOICE_ROWS) assert.equal(new Set(rows.map((r) => r.length)).size, 1);
});

test('lo de delante cede el paso a la historia, y solo entonces', () => {
    const c = createClearing([[18, 20]]);
    c.advance(16, 0.1);
    for (let h = 16; h < 17; h += 0.01) c.advance(h, 0.1);
    // A 0.1 horas por segundo faltan 10 s para las 18:00.
    assert.equal(c.blocks(5), false, 'una pieza que cruza en 5 s cabe');
    assert.equal(c.blocks(15), true, 'una que tarda 15 la taparía');
    assert.equal(c.advance(19, 0.1), true, 'de golpe a mitad: se decide de nuevo');
    assert.equal(c.blocks(0), true);
    c.advance(20.1, 0.1);
    assert.equal(c.blocks(0), false);
    // En los dos paisajes con historia, las piezas del horizonte no ceden: son por donde se anda.
    // Con el plan de la canción no hay que estimar a qué paso va la hora, que cambia de golpe al atardecer.
    let left = 40;
    c.setForecast((hour) => left + (hour - 18) * 3);
    assert.equal(c.blocks(39), false);
    assert.equal(c.blocks(41), true);
    left = -3;
    assert.equal(c.blocks(0), true, 'mientras se cuenta');
    left = -7;
    assert.equal(c.blocks(60), false, 'y ya se ha contado');
});

test('lo que tiene que pasar antes del final no espera a su hora', () => {
    const make = () => createBeats([{ id: 'a', hour: 0 }, { id: 'b', hour: 20, before: { hour: 22, leadS: 8 } }]);
    const early = make();
    early.advance(17, 0.1, () => 9);
    early.advance(17, 0.1, () => 8.1);
    assert.equal(early.id, 'a');
    early.advance(17, 0.1, () => 7.9);
    assert.deepEqual([early.id, early.s], ['b', 0]);
    const alone = make();
    alone.advance(19, 0.1);
    alone.advance(19.1, 0.1);
    assert.equal(alone.id, 'a', 'sin plan, a su hora');
});

test('antes de que la cría se caiga se pasa por delante de la cueva con la lumbre encendida, en cualquier canción', () => {
    // Playtest (T12.10): la cueva y su gente dejaron de salir cuando la costa empezó a ceder el paso.
    const lane = ICE_LAND.lanes.coast;
    const w = ICE_LAND.piece(lane.cameo.piece).width * LAND_CELL;
    const mouth = ICE_LAND.piece(lane.cameo.piece).cave;
    for (const song of [...ICE.songs, 'whats-up-danger', 'sugar-red']) for (const W of WIDTHS) {
        const plan = planSky(songOf(song), ICE.cycle);
        const fallS = plan.timeAtHour(lane.cameo.by);
        const cameo = createCameo(lane.cameo, w);
        let run = 5000;
        let litS = 0;
        let last = null;
        for (let t = 0; t < fallS + 6; t += DT) {
            const speed = (480 + 200 * (t / plan.durationSec)) * lane.parallax;
            run += speed * DT;
            cameo.advance({ left: plan.secondsUntil(lane.cameo.by, t), speed, width: W, run, fresh: t === 0 });
            if (cameo.x === null) continue;
            if (last !== null) assert.ok(cameo.x < last && last - cameo.x < speed * DT + 1e-6, 'va con el paisaje, sin saltos');
            last = cameo.x;
            const cave = cameo.x + (mouth.x + mouth.w / 2) * LAND_CELL;
            if (t < fallS && cave > 0 && cave < W && sunElevation(plan.hourAt(t), SCENES.snow.sun) < HEARTH.fullAtElev) litS += DT;
            // Cuando empieza lo otro, ya no lo tapa.
            if (t >= fallS) assert.ok(cameo.x + w < lane.cameo.clearOf(W) + 40, `${song}, ${W}: la tapa`);
        }
        const least = song === 'sugar-red' || song === 'last-christmas' ? 2 : 5;
        assert.ok(litS > least, `${song}, ${W}: la lumbre se ve ${litS.toFixed(1)} s`);
    }
});

test('una pieza con cita: sola, una vez por intento, y en el menú no', () => {
    const plan = { piece: 'cueva', by: 18, clearOf: () => 300 };
    const c = createCameo(plan, 200);
    const step = (left, run, fresh = false) => c.advance({ left, speed: 50, width: 1000, run, fresh });
    step(null, 0);
    assert.equal(c.x, null);
    assert.equal(c.keepsOut('cueva', 200, 50), false, 'en el menú, el paisaje de siempre');
    // Faltan 40 s: sale cuando falten 18 (900 unidades a 50).
    step(40, 0, true);
    assert.equal(c.x, null);
    assert.ok(c.keepsOut('cueva', 200, 50), 'no se repite');
    assert.equal(c.keepsOut('pino', 200, 50), false, 'lo que cabe antes, sale');
    step(20, 1000);
    assert.ok(c.keepsOut('pino', 200, 50), 'lo que se le echaría encima, no');
    step(18, 1100);
    assert.equal(c.x, 1000, 'por el borde');
    step(8, 1600);
    assert.equal(c.x, 500);
    assert.ok(c.meets('pino', 650, 100) && !c.meets('pino', 800, 100));
    assert.equal(c.keepsOut('pino', 200, 50), false);
    step(-10, 2500);
    assert.equal(c.x, null, 'se ha ido');
    // En la práctica, a mitad de camino; pasada la hora, no sale.
    step(6, 0, true);
    assert.equal(c.x, 400);
    step(-1, 0, true);
    assert.equal(c.x, null);
});
