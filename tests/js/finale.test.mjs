// El final de La primera canción (T21.5, doc 14): quién sale de cada muro, quién corre al lado
// de Daino y dónde se para, cuánto se frena el mundo y lo que se dice según quién juegue.
//
// Como las demás historias, se mira entera y sin navegador: nadie aparece de la nada, nadie se
// inventa y nada estorba a quien aún está jugando.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { DINO_SIZE, OBSTACLE_KIND } from '../../resources/js/game/config.js';
import { PALETTE } from '../../resources/js/game/assets/palette.js';
import { SPRITES } from '../../resources/js/game/assets/sprites.js';
import { stoneRows } from '../../resources/js/game/assets/stone.js';
import { rimRows, backlitRows } from '../../resources/js/game/assets/rim.js';
import { CROWD, createCrowdWalk } from '../../resources/js/game/entities/scenery/crowdPlan.js';
import { PACK, campAt, createPackWalk } from '../../resources/js/game/entities/scenery/packPlan.js';
import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { SCENES, sceneCycle } from '../../resources/js/game/scenes/registry.js';
import { riftSong } from '../../resources/js/game/scenes/rifts.js';
import { planSky } from '../../resources/js/game/scenes/skyClock.js';
import { levelEndSec } from '../../resources/js/game/scenes/stories/index.js';
import { CODA, FINALE, exitX, paceAt, planFrees } from '../../resources/js/game/systems/finalePlan.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';

const read = (slug) => JSON.parse(readFileSync(new URL(`../../database/seeds/official/baked/${slug}.json`, import.meta.url)));
const baked = read('first-song');
const chart = normalizeChart(baked.chart).chart;
const SCENE = SCENES['first-song'];
const DEF = SCENE.story.finale;
const D = levelEndSec(chart, baked.audio.durationSec, SCENE);
const sky = planSky(riftSong(chart, D), sceneCycle(SCENE));
const at = Object.fromEntries(sky.story.moments.map((m) => [m.id, m.t]));
const walls = chart.events.filter((e) => e.type === 'obstacle' && OBSTACLE_KIND[e.kind].smash !== undefined).map((e) => e.t);
const bar = (n) => at.call + n * DEF.barS;
const frees = planFrees(walls, { climaxT: at.call, sunriseT: at.sunrise, frees: DEF.frees, barS: DEF.barS });
const TIMES = { dawnT: at.dawn, slowsT: bar(DEF.slowsFrom), restT: at.rest };
const FOUR = DEF.frees.map((f) => f.who);

test('el nivel acaba cuando la canción se apaga, no con el último muro; los demás, como siempre', () => {
    assert.ok(D > at.rest + 3 && D < baked.audio.durationSec, `${D}`);
    assert.ok(D > playEndSec(chart, baked.audio.durationSec) + 15);
    for (const slug of ['running-with-the-wolves', 'one-day', 'time']) {
        const b = read(slug);
        const c = normalizeChart(b.chart).chart;
        assert.equal(levelEndSec(c, b.audio.durationSec, SCENES[slug === 'one-day' ? 'one-day' : 'valley']), playEndSec(c, b.audio.durationSec), slug);
    }
});

test('desde el alba no hay nada que esquivar: es para mirar', () => {
    const late = chart.events.filter((e) => e.type === 'obstacle' && e.t > at.dawn - 0.2);
    assert.deepEqual(late, []);
    assert.equal(chart.events.filter((e) => e.type === 'mode' && e.t > at.dawn).every((e) => e.mode === 'run'), true);
});

test('de cada muro sale quien toca: los cuatro antes de que salga el sol, y luego uno por muro', () => {
    assert.deepEqual(frees.filter((f) => f.who !== null).map((f) => f.who), FOUR);
    for (const { t, who } of frees) {
        assert.ok(walls.includes(t), `${who}: ${t} no es un muro`);
        if (who === null) assert.ok(t > at.sunrise - 0.06);
        else assert.ok(t >= at.call - 0.1 && t < at.sunrise, `${who} a los ${t}`);
    }
    assert.equal(new Set(frees.map((f) => f.t)).size, frees.length, 'dos del mismo muro');
    // Entre uno y otro da tiempo a verlo caer y a que le llegue su luz.
    const four = frees.filter((f) => f.who !== null);
    for (let i = 1; i < 4; i++) assert.ok(four[i].t - four[i - 1].t > PACK.throwS, `${four[i].who}`);
    assert.ok(frees.length - 4 >= 3, 'y alguno de los suyos');
    // Sin muros donde se esperaba, salen igual.
    assert.deepEqual(planFrees([], { climaxT: 10, sunriseT: 20, frees: DEF.frees, barS: 2 }).map((f) => f.t), DEF.frees.map((f) => 10 + f.bar * 2));
});

test('el mundo va frenando hasta pararse, sin tirones y sin volver a acelerar', () => {
    let prev = 1;
    for (let t = at.dawn - 1; t <= at.rest + 1; t += 1 / 60) {
        const { k } = paceAt(t, TIMES);
        assert.ok(k <= prev + 1e-9 && prev - k < 0.02, `${t}: de ${prev} a ${k}`);
        prev = k;
    }
    assert.equal(prev, 0);
    // Lo que se dice que falta es lo que se recorre: el fuego no resbala al llegar.
    const dt = 1 / 240;
    let left = 0;
    for (let t = at.rest; t > TIMES.slowsT + 0.01; t -= dt) left += paceAt(t, TIMES).k * dt;
    const { leftS } = paceAt(TIMES.slowsT + 0.01, TIMES);
    assert.ok(Math.abs(left - leftS) < 0.01, `${left} y ${leftS}`);
});

/** Todo el tramo a 60 fotogramas por segundo, como lo lleva Finale.js; `see` mira cada uno. */
function watch({ mine = 0, seated = 0, W = 1102, see = () => {} } = {}) {
    const walk = createPackWalk({ who: FOUR, halfW: 39 });
    walk.setMine(mine);
    walk.setSeated(seated);
    const speed = speedProfileOf(chart);
    const pending = [...frees];
    let wide = false;
    let rested = false;
    for (let t = at.call - 1; t < D; t += 1 / 60) {
        while (pending[0]?.t <= t) {
            const r = walk.free(pending.shift().who, { x: 330, up: 60 });
            if (r !== null) walk.warm(r);
        }
        if (!wide && t >= at.dawn + FINALE.wideS) walk.wide(wide = true);
        const { k, leftS } = paceAt(t, TIMES);
        if (leftS !== null) walk.nears(leftS * speed.speedAt(t));
        if (!rested && t >= at.rest) walk.rest(rested = true);
        walk.advance(1 / 60, { W, flow: speed.speedAt(t) * k });
        see(t, walk);
    }
    return walk;
}

test('quienes corren a su lado: salen de un muro o entran por la izquierda, y nadie estorba al que juega', () => {
    for (const W of [827, 1102, 1470]) {
        const last = new Map();
        watch({ mine: 60, seated: 9, W, see: (t, walk) => {
            for (const r of [...walk.friends, ...walk.mine]) {
                const was = last.get(r);
                if (r.state !== 'gone' && was !== undefined) {
                    if (was.state === 'gone') assert.ok(r.state === 'thrown' || r.x < 0, `${r.kind} ${r.i} aparece en ${r.x.toFixed(0)}`);
                    else assert.ok(Math.abs(r.x - was.x) < 12, `${r.kind} ${r.i} salta de ${was.x.toFixed(0)} a ${r.x.toFixed(0)}`);
                }
                // Mientras hay muros, quien no va por el aire va por detrás del Dino.
                if (t < at.dawn && r.state === 'along') assert.ok(r.x < 120 + DINO_SIZE.w / 2, `${r.kind} ${r.i} delante, a los ${t.toFixed(1)}`);
                last.set(r, { state: r.state, x: r.x });
            }
        } });
    }
});

test('al parar, cada uno en su sitio alrededor del fuego y todos sentados', () => {
    for (const W of [827, 1102, 1470]) {
        const walk = watch({ mine: 60, seated: 40, W });
        assert.equal(walk.mine.length, PACK.mine);
        assert.equal(walk.seated.length, PACK.seated);
        const fire = campAt(W);
        walk.friends.forEach((r, i) => {
            assert.ok(r.state === 'along' && r.sat, r.who);
            assert.ok(Math.abs(r.x - (fire + PACK.near[i])) < 6, `${r.who} en ${r.x}`);
            assert.ok(r.face === (r.x < fire ? 1 : -1), `${r.who} mira al fuego`);
        });
        // El fuego se ve, y el Dino también.
        for (const r of [...walk.mine, ...walk.seated]) assert.ok(Math.abs(r.x - fire) > 60, `${r.kind} ${r.i} encima del fuego`);
        for (const r of walk.mine) assert.ok(r.x < PACK.dino[0] + 4 || r.x > PACK.dino[1] - 4, `${r.i} encima del Dino: ${r.x}`);
        assert.ok(walk.mine.filter((r) => r.sat).length >= PACK.mine - 1);
        assert.ok(walk.seated.every((r) => r.x < W - 10), 'quienes estaban, a la vista');
    }
});

test('nunca se inventa a nadie: sin caídas no hay más que cuatro, y sin nadie antes el fuego está solo', () => {
    const walk = watch({ mine: 0, seated: 0 });
    assert.equal(walk.mine.length, 0);
    assert.equal(walk.seated.length, 0);
    assert.equal(watch({ mine: 3 }).mine.length, 3);
    // Con poca gente, nadie se queda en las filas del fondo.
    assert.ok(watch({ mine: 3, seated: 2 }).mine.every((r) => r.row === 1));
});

test('practicando desde la mitad y con movimiento reducido, quien ya había salido está', () => {
    const walk = createPackWalk({ who: FOUR, halfW: 39 });
    walk.setMine(5);
    walk.settle(1102, { who: FOUR.slice(0, 2), count: 3 });
    assert.deepEqual(walk.friends.map((r) => r.state), ['along', 'along', 'gone', 'gone']);
    assert.equal(walk.mine.filter((r) => r.state === 'along' && r.warm).length, 3);
    assert.equal(walk.free(FOUR[0], { x: 0, up: 0 }), null, 'no sale dos veces');
    walk.wide();
    walk.nears(0);
    walk.rest();
    walk.arrange(1102);
    assert.ok([...walk.friends, ...walk.mine].every((r) => r.state === 'along' && r.sat && !r.moving));
    // Otro intento empieza de cero.
    walk.reset();
    assert.ok([...walk.friends, ...walk.mine].every((r) => r.state === 'gone' && !r.warm));
});

test('lo que se dice al final depende de quién juega, y nunca dos cosas a la vez', () => {
    const cast = { fallen: 'unfallen', once: 'fallen', unfallen: 'fallen', arrived: 'first', first: 'arrived' };
    const { captions } = sky.story;
    for (const c of captions) if (c.only !== undefined) assert.ok(c.only in cast, c.only);
    for (const who of [['fallen', 'arrived'], ['fallen', 'first'], ['once', 'first'], ['unfallen', 'arrived'], ['unfallen', 'first']]) {
        const seen = captions.filter((c) => c.only === undefined || who.includes(c.only));
        for (let i = 1; i < seen.length; i++) assert.ok(seen[i].t >= seen[i - 1].t + seen[i - 1].holdS, `«${seen[i - 1].text}» y «${seen[i].text}»`);
        assert.ok(seen.at(-1).t + seen.at(-1).holdS <= D + 0.01, who.join());
        assert.ok(seen.some((c) => c.t > at.dawn && c.t < at.rest) && seen.some((c) => c.t >= at.rest));
    }
});

test('la coda: tres notas de quien juega, y si no pulsa nadie sigue sola', () => {
    assert.equal(CODA.pulse.length, 3);
    for (let i = 1; i < 3; i++) assert.ok(CODA.pulse[i] > CODA.pulse[i - 1], 'cada nota llega más lejos');
    assert.ok(CODA.waitS >= CODA.greyS, 'no se pide nada hasta que todo está quieto');
    // Sin pulsar nada llega sola al final; pulsando, en menos de medio minuto.
    const song = CODA.aloneS + CODA.endS;
    assert.ok(CODA.waitS + CODA.idleS + 2 * CODA.everyS + CODA.answerS + CODA.turnS + song < 42);
    assert.ok(CODA.waitS + 3 + CODA.answerS + 1.5 + song < 30);
});

test('se van todos: por la derecha, nadie se esfuma, y los cuatro los últimos', () => {
    for (const W of [827, 1102, 1470]) {
        const walk = watch({ mine: 60, seated: 40, W });
        const everyone = [...walk.friends, ...walk.mine, ...walk.seated];
        const from = new Map(everyone.map((r) => [r, r.x]));
        const gone = new Map();
        walk.leave();
        for (let s = 0; s < CODA.aloneS - CODA.leaveS; s += 1 / 60) {
            walk.advance(1 / 60, { W, flow: 0 });
            for (const r of everyone) {
                if (r.state === 'gone') {
                    if (!gone.has(r)) gone.set(r, s);
                    continue;
                }
                assert.ok(r.x >= from.get(r) - 1e-9 && r.x - from.get(r) < 12, `${r.kind} ${r.i}: de ${from.get(r)} a ${r.x}`);
                from.set(r, r.x);
            }
        }
        assert.ok(walk.gone, 'cuando le toca a él no queda nadie');
        for (const r of everyone) assert.ok(from.get(r) > W, `${r.kind} ${r.i} se esfuma en ${from.get(r).toFixed(0)}`);
        const last = Math.max(...everyone.filter((r) => r.kind !== 'friend').map((r) => gone.get(r)));
        for (const f of walk.friends) assert.ok(gone.get(f) > last, `${f.who} se va antes que los demás`);
        // Otro intento empieza con quienes ya estaban junto al fuego.
        walk.reset();
        assert.ok(walk.seated.every((r) => r.state === 'sits' && r.sat));
    }
});

test('por la otra orilla corren los que no caben a su lado: ni uno de más, y entran y salen por los bordes', () => {
    for (const [n, W] of [[1, 1102], [40, 827], [131, 1102], [600, 1470]]) {
        const walk = createCrowdWalk({ halfW: 22 });
        walk.setCount(n);
        assert.equal(walk.crowd.length, Math.min(n, CROWD.shown));
        assert.ok(walk.gone);
        walk.enter();
        const was = new Map();
        const seen = new Set();
        let passed = 0;
        const run = (seconds, flow) => {
            for (let s = 0; s < seconds; s += 1 / 60) {
                walk.advance(1 / 60, { W, flow });
                for (const r of walk.crowd) {
                    const x = was.get(r);
                    if (r.state !== 'gone' && r.x > -22) {
                        if (x === undefined || x > r.x + 200) {
                            passed++;
                            assert.ok(r.x < 24, `aparece en ${r.x.toFixed(0)}`);
                        } else assert.ok(Math.abs(r.x - x) < 12, `salta de ${x.toFixed(0)} a ${r.x.toFixed(0)}`);
                        seen.add(r);
                        was.set(r, r.x);
                    }
                }
            }
        };
        run(at.rest - at.dawn - FINALE.wideS, 480);
        assert.equal(seen.size, walk.crowd.length);
        run(1.5, 0);
        assert.ok(walk.crowd.every((r) => r.state === 'along' && !r.moving), 'con el mundo parado, parados');
        assert.equal(walk.rush, 0);
        walk.leave();
        run(CODA.aloneS - CODA.farS, 0);
        assert.ok(walk.gone, `${n} en ${W}: queda alguien`);
        assert.ok(passed <= n, `pasan ${passed} de ${n}`);
        assert.equal(walk.rush, 0, 'y el suelo se queda quieto');
    }
    const none = createCrowdWalk({ halfW: 22 });
    none.setCount(0);
    none.enter();
    none.leave();
    none.advance(1, { W: 1102, flow: 0 });
    assert.ok(none.gone && none.rush === 0);
});

test('el último en irse cruza la pantalla sin saltos, y ya no está cuando se corta la música', () => {
    for (const to of [869, 1144, 1512]) {
        let x = exitX(0, { from: 120, to });
        assert.equal(x, 120);
        for (let s = 1 / 60; s <= CODA.goneS; s += 1 / 60) {
            const next = exitX(s, { from: 120, to });
            assert.ok(next >= x && next - x < 12, `${x} a ${next}`);
            x = next;
        }
        assert.ok(Math.abs(exitX(CODA.goneS, { from: 120, to }) - to) < 1e-6);
    }
    assert.ok(CODA.endS > CODA.goneS + 4, 'y queda un rato el fuego solo');
});

test('a contraluz se ve la silueta entera, y la luz le da por un lado', () => {
    const rows = SPRITES.dinoRunA;
    for (const side of [1, -1]) {
        const rim = rimRows(rows, side);
        const far = backlitRows(rows, '3', side);
        let lit = 0;
        rows.forEach((row, y) => [...row].forEach((c, x) => {
            assert.equal(far[y][x] === '.', c === '.', 'la misma silueta');
            if (rim[y][x] === '.') return;
            lit++;
            assert.notEqual(c, '.');
            if (rim[y][x] === 'l') assert.equal(row[x + side] ?? '.', '.', 'donde nada le tapa la luz');
        }));
        assert.ok(lit > 20);
    }
});

test('en piedra, cualquiera conserva su silueta y pierde el color', () => {
    const rows = stoneRows(SPRITES.dinoRunA);
    const inks = new Set();
    SPRITES.dinoRunA.forEach((row, y) => [...row].forEach((c, x) => {
        assert.equal(rows[y][x] === '.', c === '.');
        if (c !== '.') inks.add(rows[y][x]);
    }));
    assert.ok(inks.size >= 2, 'se le ve la cara');
    for (const ink of inks) {
        const n = Number.parseInt(PALETTE[ink].slice(1), 16);
        const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
        assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 70, `${PALETTE[ink]} no es un gris`);
    }
});
