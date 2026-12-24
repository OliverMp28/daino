// Fósiles (T14.1): tres por nivel, en sitios de los que se sale vivo, que un toque normal
// no coge y el salto mantenido sí; y a quién se le guardan.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { DINO_X, DINO_SIZE, OBSTACLE_KIND, PHYSICS_STEP_S } from '../../resources/js/game/config.js';
import { ALL_FOSSILS, FOSSILS_PER_LEVEL, FOSSIL_RULES, fossilCount, fossilsOf, touchesFossil } from '../../resources/js/game/systems/fossils.js';
import { applyInput, bodyHitbox, bodyState, integrateBody } from '../../resources/js/game/systems/physics.js';
import { createModeTimeline } from '../../resources/js/game/systems/modeTimeline.js';
import { createScore, scoreTargets } from '../../resources/js/game/systems/scoring.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';
import { simulateRun, toSimHolds, toSimModes, toSimObstacles, toSimTriggers } from '../../resources/js/game/systems/playability.js';
import { createFlightCourse } from '../../resources/js/game/systems/flightCourse.js';
import { speedProfileOf } from '../../resources/js/game/systems/speedProfile.js';
import { normalizeChart } from '../../resources/js/game/levels/chartFormat.js';
import { FOSSIL_NAMES, FOSSIL_SPRITES, GLINT_STEPS, shineDrawings } from '../../resources/js/game/assets/fossilArt.js';
import { createLocalFossils } from '../../resources/js/storage/localFossils.js';

const BAKED = new URL('../../database/seeds/official/baked/', import.meta.url);
const OFFICIALS = readdirSync(BAKED).filter((f) => f.endsWith('.json')).map((f) => {
    const chart = normalizeChart(JSON.parse(readFileSync(new URL(f, BAKED), 'utf8')).chart).chart;
    const lengthS = playEndSec(chart, Infinity);
    return { slug: f.replace('.json', ''), chart, lengthS, fossils: fossilsOf(chart, lengthS) };
});

const GROUND = 1000;
const CENTER = DINO_X + DINO_SIZE.w / 2;

/** ¿Coge el fósil quien pulsa `offsetS` tarde y mantiene `holdS`? */
function grabs(fossil, speed, offsetS, holdS) {
    const body = bodyState(GROUND);
    body.y = GROUND - DINO_SIZE.h;
    body.grounded = true;
    const box = { x: 0, y: 0, w: 0, h: 0 };
    const at = fossil.t + offsetS;
    let pressed = false;
    let released = false;
    for (let t = at - 0.05; t < at + 1.2; t += PHYSICS_STEP_S) {
        if (!pressed && t >= at) pressed = applyInput(body, 'jump') !== null;
        if (!released && t >= at + holdS) {
            released = true;
            applyInput(body, 'jumpEnd');
        }
        integrateBody(body, PHYSICS_STEP_S, GROUND);
        const x = CENTER + speed.distanceAt(fossil.cross) - speed.distanceAt(t) + fossil.dx;
        if (touchesFossil(bodyHitbox(body, box), fossil, x, GROUND)) return true;
    }
    return false;
}

test('todo oficial tiene los tres: uno pronto, separados y el último hacia el final', () => {
    for (const { slug, lengthS, fossils } of OFFICIALS) {
        assert.deepEqual(fossils.map((f) => f.id), [0, 1, 2], slug);
        assert.ok(fossils[0].t >= FOSSIL_RULES.firstS && fossils[0].t <= lengthS * 0.35, `${slug}: el primero en ${fossils[0].t.toFixed(1)} de ${lengthS.toFixed(0)}`);
        assert.ok(fossils[2].t >= lengthS * 0.65, `${slug}: el último en ${fossils[2].t.toFixed(1)}`);
        for (let i = 1; i < 3; i++) assert.ok(fossils[i].t - fossils[i - 1].t >= FOSSIL_RULES.minGapS, `${slug}: dos juntos`);
    }
});

test('con mamut, uno va dentro de un muro normal (ni duro ni de los primeros); sin él, ninguno', () => {
    for (const { slug, chart, fossils } of OFFICIALS) {
        const ride = createModeTimeline(chart.events).segmentsOf('charge')[0];
        const inWall = fossils.filter((f) => f.how === 'wall');
        assert.equal(inWall.length, ride ? 1 : 0, slug);
        if (!ride) continue;
        const walls = chart.events.filter((e) => e.type === 'obstacle' && e.t >= ride.t0 && e.t < ride.t1);
        const i = walls.findIndex((e) => e.t === inWall[0].t);
        assert.ok(i >= FOSSIL_RULES.plainWalls, `${slug}: en el muro ${i}`);
        assert.notEqual(OBSTACLE_KIND[walls[i].kind].precision, true, `${slug}: en un muro duro`);
    }
});

test('los altos: un toque no los coge, mantener sí, y no hay que clavar la pulsación', () => {
    for (const { slug, chart, fossils } of OFFICIALS) {
        const speed = speedProfileOf(chart);
        for (const f of fossils.filter((x) => x.how === 'high')) {
            const name = `${slug} ${f.id}`;
            for (const off of [-0.08, -0.04, 0, 0.04, 0.08]) {
                assert.equal(grabs(f, speed, off, 0.08), false, `${name}: un toque a ${off} lo coge`);
                assert.equal(grabs(f, speed, off, 0.4), true, `${name}: manteniendo a ${off} no llega`);
            }
        }
    }
});

test('ir a por ellos no mata: el nivel se supera manteniendo el salto en cada uno', () => {
    for (const { slug, chart, fossils } of OFFICIALS) {
        const obstacles = toSimObstacles(chart.events);
        const course = createFlightCourse(chart.events);
        const high = new Set(fossils.filter((f) => f.how === 'high').map((f) => f.t));
        const run = simulateRun(obstacles, speedProfileOf(chart), {
            modes: toSimModes(chart.events), holds: toSimHolds(chart.events), triggers: toSimTriggers(chart.events), course: course.empty ? null : course,
            tapS: (i) => (high.has(obstacles[i]?.t) ? 0.45 : null),
        });
        assert.equal(run.ok, true, `${slug}: ${JSON.stringify(run)}`);
    }
});

test('el de un muro sale si se rompe en el golpe, y no si se rompe por los pelos', () => {
    const { chart, fossils } = OFFICIALS.find((o) => o.slug === 'hope');
    const f = fossils.find((x) => x.how === 'wall');
    for (const [off, clean] of [[0, true], [0.05, true], [-0.05, true], [-0.12, false], [0.1, false]]) {
        const score = createScore(scoreTargets(chart, speedProfileOf(chart)));
        score.press('jump', f.t + off);
        assert.equal(score.onBeatAt(f.t), clean, `a ${off}`);
    }
});

test('el mismo chart da los mismos; sin sitios, ninguno', () => {
    const { chart, lengthS, fossils } = OFFICIALS[0];
    assert.deepEqual(fossilsOf(chart, lengthS), fossils);
    assert.deepEqual(fossilsOf({ events: [] }, 60), []);
    assert.equal(fossilCount(ALL_FOSSILS), FOSSILS_PER_LEVEL);
    assert.equal(fossilCount(0b101), 2);
});

test('hay un dibujo y un nombre para cada uno, con el tamaño que se toca', () => {
    assert.equal(FOSSIL_NAMES.length, FOSSILS_PER_LEVEL);
    for (let id = 0; id < FOSSILS_PER_LEVEL; id++) {
        const rows = FOSSIL_SPRITES[`fossil${id}`];
        assert.ok(Math.abs(rows.length - FOSSIL_SPRITES.fossil0.length) <= 1);
        assert.ok(rows.every((r) => r.length === FOSSIL_SPRITES.fossil0[0].length), `fossil${id}: filas desiguales`);
        assert.ok(!rows.join('').match(/[Pp^~ZzRr]/), 'ni el rosa del peligro ni el naranja del orbe');
    }
});

test('brillan como una moneda: canto de oro, y un reflejo que los cruza sin cambiarles la forma', () => {
    const art = shineDrawings();
    const shape = (rows) => rows.map((r) => r.replace(/[^.]/g, '#')).join('\n');
    for (let id = 0; id < FOSSILS_PER_LEVEL; id++) {
        const still = art[`fossil${id}`];
        assert.equal(still, FOSSIL_SPRITES[`fossil${id}`], 'en el juego, el mismo dibujo que en el HUD');
        assert.ok(still.join('').includes('$') && still.join('').includes('l'), `fossil${id}: sin canto de oro`);
        const steps = Array.from({ length: GLINT_STEPS }, (_, k) => art[`fossil${id}:${k}`]);
        for (const rows of steps) assert.equal(shape(rows), shape(still), `fossil${id}: el reflejo le cambia la forma`);
        assert.equal(new Set(steps.map((rows) => rows.join())).size, GLINT_STEPS, `fossil${id}: hay pasos iguales`);
    }
    // Rayos y halos: cuadrados, con centro, y sin tocar al fósil.
    for (const name of ['rays0', 'rays1', 'halo0', 'halo1']) assert.ok(art[name].length % 2 === 1 && art[name].every((r) => r.length === art[name].length), name);
    assert.ok(!Object.values(art).flat().join('').match(/[Pp^~ZzRr9]/), 'ni el rosa del peligro ni el naranja del orbe');
});

test('cada uno cuenta una vez, es de quien lo encontró y el servidor suma, no quita', () => {
    const data = new Map();
    const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
    let who = null;
    let changes = 0;
    const mine = createLocalFossils({ storage, who: () => who, onChange: () => { changes++; } });
    assert.equal(mine.add(7, 0), true);
    assert.equal(mine.add(7, 0), false, 'el mismo no cuenta dos veces');
    assert.equal(mine.add(7, 2), true);
    assert.equal(mine.add(9, 1), true);
    assert.deepEqual([mine.get(7), mine.get(9), mine.total(), changes], [0b101, 0b010, 3, 3]);

    who = 'ana';
    assert.deepEqual([mine.get(7), mine.total()], [0, 0], 'los de quien jugaba sin sesión no son suyos');
    mine.add(7, 1);
    mine.merge({ 7: 0b100, 12: 0b111 });
    assert.deepEqual([mine.get(7), mine.get(12), mine.total()], [0b110, 0b111, 5]);
    mine.merge({ 7: 0b010 });
    assert.equal(mine.get(7), 0b110);

    who = null;
    assert.equal(mine.total(), 3);
    assert.equal(createLocalFossils({ storage }).total(), 3, 'sigue ahí al recargar');
    assert.equal(createLocalFossils({ storage: { getItem: () => '{mal', setItem() {} } }).total(), 0);
    const blocked = createLocalFossils({ storage: { getItem: () => null, setItem() { throw new Error('cuota'); } } });
    assert.equal(blocked.add(3, 0), true);
    assert.equal(blocked.total(), 1, 'sin almacenamiento, al menos dura la visita');
});
