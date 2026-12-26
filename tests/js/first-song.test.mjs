// El último nivel (T21.4, doc 14): su historia colocada en su canción, por dónde pasa, quién
// llama y quién corre, y lo que se dice al llegar.
//
// Se mira con la canción entera, fotograma a fotograma y sin navegador: lo que tiene que
// cumplirse es que nadie aparezca de la nada, que se vea a quien hay que ver y que el juego
// siga siendo justo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { KIN } from '../../resources/js/game/assets/kin.js';
import { CREW, CREW_MOVE, arrivalSpots, createCrewWalk } from '../../resources/js/game/entities/scenery/crewPlan.js';
import { VALLEY_LAND } from '../../resources/js/game/entities/scenery/valleyPlan.js';
import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { SCENES, SELECTABLE_SCENES, sceneCycle } from '../../resources/js/game/scenes/registry.js';
import { planRifts, riftAt, riftScenesOf, riftSong } from '../../resources/js/game/scenes/rifts.js';
import { planSky } from '../../resources/js/game/scenes/skyClock.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';
import { STORY_CALL, createStoryCalls, planStoryCalls } from '../../resources/js/game/systems/storyCalls.js';
import { COVER, renderCover } from '../../resources/js/ui/pixel/cover.js';
import { RUN_ACTION, endingText, runPanelView } from '../../resources/js/ui/runPanelModel.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../database/seeds/official/${p}`, import.meta.url)));
const baked = read('baked/first-song.json');
const chart = normalizeChart(baked.chart).chart;
const D = playEndSec(chart, baked.audio.durationSec);
const SCENE = SCENES['first-song'];
const song = riftSong(chart, D);
const sky = planSky(song, sceneCycle(SCENE));
const at = Object.fromEntries(sky.story.moments.map((m) => [m.id, m.t]));
const rifts = planRifts(song, SCENE, sky);
const W = 747;
/** A la velocidad del mundo de una dificultad normal, lo que se va la orilla bajo sus pies. */
const FLOW = 480 * 0.03;

/** La canción entera a 60 fotogramas; `see` mira cada uno. */
function watch({ guests = 0, W: width = W, trips = rifts, see = () => {} } = {}) {
    const walk = createCrewWalk({ beats: SCENE.story.moments.map(({ id, hour }) => ({ id, hour: sky.story.moments.find((m) => m.id === id).hour ?? hour })), halfW: 32 });
    walk.setGuests(guests);
    const calls = createStoryCalls(planStoryCalls(sky.story.callers, chart.music.beats, chart.music.beatPeriodS));
    for (let i = 0; i / 60 < D; i++) {
        const t = i / 60;
        const { away } = riftAt(trips, t);
        // Fuera de casa, quien corre allí no se mueve: no se le ve.
        if (!away) walk.advance(sky.hourAt(t), 1 / 60, { W: width, flow: FLOW });
        calls.advance(t, (act, who) => {
            if (away) return;
            if (act === 'enters') walk.call(who, width);
            if (act === 'answered') walk.answered();
        });
        see(t, walk, away);
    }
    return walk;
}

test('el último nivel: cada momento cae en su sitio de la canción', () => {
    const near = (id, t) => assert.ok(Math.abs(at[id] - t) < 0.06, `${id}: ${at[id]}`);
    near('shadow', 36.22);
    near('fell', 43.83);
    near('root', 104.77);
    near('call', 158.1);
    near('sunrise', 158.1 + 6 * 1.905);
    let prev = -Infinity;
    for (let t = 0; t <= D; t += 0.05) {
        const h = sky.hourAt(t);
        assert.ok(h >= prev - 1e-9, `el cielo retrocede en ${t}`);
        prev = h;
    }
    // El golpe se puede mirar.
    const acts = chart.events.filter((e) => e.type === 'obstacle').map((e) => e.t);
    assert.equal(acts.filter((t) => t > at.fell - 0.9 && t < at.fell + 1.6).length, 0);
});

test('por dónde pasa: tres eras seguidas, cada una con quien llama en ella, y casa', () => {
    assert.deepEqual(rifts.map((r) => r.to), ['snow', 'coast', 'city']);
    for (let i = 1; i < rifts.length; i++) assert.equal(rifts[i].openT, rifts[i - 1].closeT, 'de una a otra, sin volver');
    assert.deepEqual(riftScenesOf(chart, D, SCENE), ['snow', 'coast', 'city']);
    for (const { t, who } of sky.story.callers) {
        const { rift, away } = riftAt(rifts, t + 0.5);
        const scene = away ? SCENES[rift.to] : SCENE;
        const there = scene.layers.some((l) => (l.type === 'kin' && l.params.who === who) || (l.type === 'crew' && CREW.includes(who)));
        assert.ok(there, `${who} no está en ${scene.id}`);
    }
    // Vuelve antes de que acabe, y con sitio.
    assert.equal(riftAt(rifts, D - 1).away, false);
});

test('cada llamada, con los golpes de la canción, y contestada antes de irse de allí', () => {
    const plan = planStoryCalls(sky.story.callers, chart.music.beats, chart.music.beatPeriodS);
    assert.deepEqual(plan.map((c) => c.who), CREW);
    plan.forEach((c, i) => {
        assert.ok(c.notes[0] >= c.t + STORY_CALL.enterS, 'le da tiempo a entrar');
        for (const n of c.notes) assert.ok(chart.music.beats.includes(n), 'cada luz, en un golpe');
        assert.ok(c.answerT > c.notes[3] && c.answerT + 0.8 < (plan[i + 1]?.t ?? Infinity), 'la luz llega a tiempo');
    });
    const seen = [];
    const calls = createStoryCalls(plan);
    for (let t = 0; t < D; t += 1 / 60) calls.advance(t, (act, who) => seen.push(`${act}:${who}`));
    assert.equal(seen.length, 4 * 6, 'cada cosa una vez');
    // Practicando desde la mitad, los de antes ya están con él y no vuelven a llamar.
    const late = createStoryCalls(plan, plan[2].t - 0.5);
    assert.deepEqual(late.met, ['ice', 'pirate']);
    const after = new Set();
    for (let t = 0; t < D; t += 1 / 60) late.advance(t, (act, who) => after.add(who));
    assert.deepEqual([...after], ['city', 'prehistory']);
    // Una canción sin golpes apuntados también tiene sus cuatro luces.
    assert.equal(new Set(planStoryCalls([{ t: 5, who: 'ice' }], [])[0].notes).size, 4);
});

test('quienes corren: nadie aparece de la nada, se van con el golpe y vuelven los cuatro', () => {
    for (const width of [640, W, 980]) {
        const last = new Map();
        let wasAway = false;
        watch({ guests: 9, W: width, see: (t, walk, away) => {
            if (away) { wasAway = true; return; }
            for (const r of [...walk.crew, ...walk.guests]) {
                const shown = r.state !== 'gone' && r.x > -20 && r.x < width + 20;
                const before = last.get(r.who);
                // Al volver a casa se los encuentra ya en su sitio: detrás de la raja no se veía.
                if (shown && before !== undefined && !wasAway) {
                    assert.ok(before.shown ? Math.abs(r.x - before.x) < 8 : r.x < 24 || r.x > width - 24, `${r.who} aparece en ${r.x.toFixed(0)} a los ${t.toFixed(2)}`);
                }
                if (!shown && before?.shown && !wasAway) assert.ok(before.x < 0 || before.x > width, `${r.who} se esfuma a los ${t.toFixed(2)}`);
                last.set(r.who, { shown, x: r.x });
            }
            wasAway = false;
            if (t > 3 && t < at.fell) assert.ok(walk.crew.every((r) => r.state === 'along'), 'de día corren los cinco');
            if (t > at.alone && t < at.ember) assert.ok(walk.crew.every((r) => r.state === 'gone'), 'a solas');
            if (t > at.all) assert.ok(walk.crew.every((r) => r.state === 'along' && r.lit && r.x > 0 && r.x < width), `los cuatro, a los ${t.toFixed(1)}`);
        } });
    }
});

test('donde el equipo no llega no se viaja, y cada quien viene a casa a su hora', () => {
    const plan = planStoryCalls(sky.story.callers, chart.music.beats, chart.music.beatPeriodS);
    const last = new Map();
    watch({ trips: [], see: (t, walk, away) => {
        assert.equal(away, false);
        for (const r of walk.crew) {
            const shown = r.state !== 'gone' && r.x > -20 && r.x < W + 20;
            const before = last.get(r.who);
            if (shown && before !== undefined) assert.ok(before.shown ? Math.abs(r.x - before.x) < 8 : r.x < 24 || r.x > W - 24, `${r.who} aparece en ${r.x.toFixed(0)} a los ${t.toFixed(2)}`);
            last.set(r.who, { shown, x: r.x });
        }
        // Cuando enciende sus luces ya se le ve, y después no se va.
        plan.forEach((c, i) => {
            if (t > c.notes[0] && t < D) assert.ok(last.get(CREW[i]).shown, `${c.who} no está a los ${t.toFixed(1)}`);
        });
    } });
});

test('quienes llegan al alba: tantos como haya habido, y si no ha habido nadie, nadie', () => {
    const alone = watch({ guests: 0 });
    assert.equal(alone.guests.length, 0);
    const crowd = watch({ guests: 40, see: (t, walk) => { if (t < at.dawn) assert.ok(walk.guests.every((r) => r.state === 'gone'), 'antes del alba no hay nadie'); } });
    assert.equal(crowd.guests.length, CREW_MOVE.arrivals, 'los que caben');
    for (const r of crowd.guests) assert.ok(r.state === 'along' && r.x > 0 && r.x < W, `${r.who} se queda por el camino: ${r.state}`);
    // Repartidos: ninguno encima de otro ni de los cuatro.
    const spots = arrivalSpots(CREW_MOVE.arrivals);
    const [a, b] = [CREW_MOVE.spots[0], CREW_MOVE.spots.at(-1)];
    for (const s of spots) assert.ok(s >= CREW_MOVE.from - 1e-9 && s <= CREW_MOVE.to + 1e-9 && (s < a || s > b), `${s}`);
    for (let i = 0; i < spots.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(spots[i] - spots[j]) > 0.02, `${i} y ${j} en el mismo sitio`);
});

test('practicando desde la mitad de un momento, quien ya estaba está', () => {
    const start = (t, met) => {
        const walk = createCrewWalk({ beats: SCENE.story.moments.map(({ id }) => ({ id, hour: sky.story.moments.find((m) => m.id === id).hour })), halfW: 32 });
        walk.setMet(met);
        walk.advance(sky.hourAt(t), 1 / 60, { W, flow: FLOW });
        return walk.crew.filter((r) => r.state === 'along').map((r) => r.who);
    };
    assert.deepEqual(start(at.root + 8, CREW), CREW);
    assert.deepEqual(start(at.root, CREW.slice(0, 3)), CREW.slice(0, 3), 'quien aún tiene que llegar, no');
});

test('con movimiento reducido cada uno está donde toca, quieto', () => {
    const walk = createCrewWalk({ beats: SCENE.story.moments.map(({ id }) => ({ id, hour: sky.story.moments.find((m) => m.id === id).hour })), halfW: 32 });
    walk.advance(sky.hourAt(at.alone + 3), 0, { W, flow: 0, still: true });
    assert.ok(walk.crew.every((r) => r.state === 'gone'));
    walk.advance(sky.hourAt(at.tide + 2), 0, { W, flow: 0, still: true });
    assert.deepEqual(walk.crew.map((r) => r.state), ['along', 'along', 'gone', 'gone'], 'a quien llama se le ve');
    walk.advance(sky.hourAt(at.all + 3), 0, { W, flow: 0, still: true });
    assert.ok(walk.crew.every((r) => r.state === 'along' && r.lit));
});

test('la vista, libre: en las eras por las que pasa, al llegar; y en la orilla, cuando corren', () => {
    assert.ok(rifts.every((r) => r.clear === true));
    // Una grieta de siempre no despeja nada: en el hielo se ve la cueva con su lumbre.
    const valley = SCENES.valley;
    const wolves = riftSong(normalizeChart(read('baked/running-with-the-wolves.json').chart).chart, 160);
    const usual = planRifts(wolves, valley, planSky(wolves, sceneCycle(valley)));
    assert.ok(usual.length > 0 && usual.every((r) => r.clear !== true));
    for (const l of SCENE.layers.filter((x) => x.type === 'valley' && VALLEY_LAND.lanes[x.params.lane].yields)) {
        const open = (h) => l.params.open.some(([a, b]) => h >= a && h <= b);
        for (const id of ['shadow', 'fell', 'ember', 'tide', 'spark', 'root', 'all', 'call', 'sunrise', 'dawn', 'end']) assert.ok(open(sky.story.moments.find((m) => m.id === id).hour), `${l.id} tapa ${id}`);
    }
    // El valle de siempre no cambia.
    for (const l of SCENES.valley.layers.filter((x) => x.type === 'valley')) assert.equal(l.params.open, undefined);
});

test('el mamut es el clímax y no hay otro modo: una historia puede pedir los suyos', () => {
    const modes = chart.events.filter((e) => e.type === 'portal' || e.type === 'mode').map((e) => e.mode ?? e.to);
    assert.deepEqual(modes.filter((m) => m !== 'run'), ['charge']);
    const start = chart.events.find((e) => (e.mode ?? e.to) === 'charge').t;
    assert.ok(Math.abs(start - at.call) < 1.5, `${start}`);
});

test('no se elige para un nivel, ni está en ninguna lista de escenarios', () => {
    assert.ok(!SELECTABLE_SCENES.some((s) => s.id === 'first-song'));
    const entry = read('manifest.json').levels.find((l) => l.slug === 'first-song');
    assert.equal(entry.secret, true);
    assert.equal(entry.bundled, true);
    assert.ok(readFileSync(new URL('../../database/seeds/official/audio/first-song.mp3', import.meta.url)).length < 10 * 1024 * 1024);
});

test('su portada enseña a los cuatro, cada uno de su color', () => {
    const cover = renderCover({ scene: SCENE, hour: SCENE.menuHour });
    const plain = renderCover({ scene: { ...SCENE, layers: SCENE.layers.filter((l) => l.type !== 'crew') }, hour: SCENE.menuHour });
    let changed = 0;
    for (let i = 0; i < cover.data.length; i += 4) if (cover.data[i] !== plain.data[i] || cover.data[i + 1] !== plain.data[i + 1]) changed++;
    assert.ok(changed > 100 && changed < COVER.cols * COVER.rows * 0.06, `${changed}`);
    assert.equal(new Set(Object.values(KIN).map((k) => k.inks.W)).size, 4);
});

test('el panel del final dice la verdad: cuántos han llegado, y si el tuyo va a salir', () => {
    assert.match(endingText({ total: 0, signedIn: true }), /^Nadie más ha llegado aún/);
    assert.match(endingText({ total: 1, signedIn: true }), /otra persona/);
    assert.match(endingText({ total: 27, signedIn: true }), /otras 27 personas/);
    // Sin conexión no se sabe, y no se dice.
    assert.doesNotMatch(endingText({ total: null, signedIn: true }), /Nadie|personas/);
    assert.match(endingText({ total: 3, signedIn: false }), /Juégalo con tu cuenta/);
    const run = { mode: 'results', percentage: 100, points: 100, reachedSec: 199, durationSec: 199, attempt: 1, previousBest: null, title: 'x', sections: [], ending: { total: 2, signedIn: true } };
    const win = runPanelView({ ...run, kind: 'win' });
    assert.equal(win.heading, 'Otra vez cinco');
    assert.match(win.note, /otras 2 personas/);
    assert.ok(!win.secondary.some((b) => b.action === RUN_ACTION.DARE));
    // Quien se cae a mitad no se entera de cómo acaba.
    const fell = runPanelView({ ...run, kind: 'collision', percentage: 40 });
    assert.doesNotMatch(`${fell.heading} ${fell.note ?? ''}`, /cinco|personas/);
});
