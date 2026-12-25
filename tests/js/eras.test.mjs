// Las eras (T12, doc 13): el viaje agrupado en el catálogo, los paisajes y lo que pasa en
// ellos por la hora del cielo. Las historias por momentos, en wanderers.test.mjs.
//
// Se comprueba lo que se rompería sin avisar: una escena sin era deja su nivel fuera
// del catálogo, un rótulo con un carácter sin dibujar sale en blanco, y una pista mal
// puesta teletransporta a la cría o la deja fuera de la pantalla justo cuando llama.

import test from 'node:test';
import assert from 'node:assert/strict';

import { ERAS, JOURNEY_LINE, eraOf } from '../../resources/js/game/scenes/eras.js';
import { SCENES } from '../../resources/js/game/scenes/registry.js';
import { SKY_HOURS, SKY_RULES } from '../../resources/js/game/scenes/skyClock.js';
import { createSkyState, skyStateAt } from '../../resources/js/game/scenes/skyModel.js';
import { catalogSections } from '../../resources/js/ui/catalogModel.js';
import { supportsText } from '../../resources/js/ui/pixel/font.js';
import { ICE_HERD, ICE_LAND } from '../../resources/js/game/entities/scenery/glacierPlan.js';
import { ERUPTION, IMPACT, ROCK, VALLEY_CAST, VALLEY_LAND } from '../../resources/js/game/entities/scenery/valleyPlan.js';
import { COAST_SEA_LIFE, FLEET_CAST, ONE_DAY_SEA_LIFE, PIRATE_LAND } from '../../resources/js/game/entities/scenery/piratePlan.js';
import { FIREWORKS } from '../../resources/js/game/entities/scenery/cityHours.js';
import { BALLOON_CAST, CITY_CAST, CITY_LAND } from '../../resources/js/game/entities/scenery/cityPlan.js';
import { facingOf } from '../../resources/js/game/entities/scenery/facing.js';
import { TITAN_CAST } from '../../resources/js/game/entities/scenery/titanPlan.js';
import { LAND_CELL, withReflection } from '../../resources/js/game/entities/scenery/landKit.js';
import { WORLD_VIEW } from '../../resources/js/game/config.js';

const scenes = Object.values(SCENES);
/** Los paisajes de época y quienes andan por ellos. */
const LANDS = [ICE_LAND, VALLEY_LAND, PIRATE_LAND, CITY_LAND];
const CASTS = [ICE_HERD, VALLEY_CAST, FLEET_CAST, COAST_SEA_LIFE, ONE_DAY_SEA_LIFE, CITY_CAST, BALLOON_CAST, TITAN_CAST];

test('toda escena tiene una era del viaje, y toda era tiene escena', () => {
    for (const s of scenes) assert.ok(eraOf(s), `${s.id}: era "${s.era}" desconocida`);
    for (const e of ERAS) assert.ok(scenes.some((s) => s.era === e.id), `${e.id}: sin escenas`);
    assert.equal(new Set(ERAS.map((e) => e.id)).size, ERAS.length);
});

test('el nombre de cada era se puede escribir con la letra de celdas', () => {
    for (const label of [...ERAS.map((e) => e.label), 'De los jugadores']) assert.ok(supportsText(label), label);
});

test('el catálogo: oficiales en el orden del viaje y, al final, los de los jugadores', () => {
    const level = (id, scene, official = true) => ({ id, scene, is_official: official });
    const items = [level(1, 'city'), level(9, 'snow', false), level(2, 'snow'), level(3, 'coast'), level(4, 'snow'), level(5, 'mountains')];
    const { intro, sections } = catalogSections(items, (l) => l.id === 4);
    assert.equal(intro, JOURNEY_LINE);
    assert.deepEqual(sections.map((s) => [s.id, s.done, s.items.map((l) => l.id)]), [
        ['ice', 1, [2, 4]], ['pirate', 0, [3]], ['city', 0, [1]], ['prehistory', 0, [5]], ['players', null, [9]],
    ]);
    // Ningún nivel se pierde por el camino.
    assert.equal(sections.reduce((n, s) => n + s.items.length, 0), items.length);
});

test('el catálogo sin oficiales no cuenta un viaje que no está', () => {
    const { intro, sections } = catalogSections([{ id: 1, scene: null, is_official: false }], () => false);
    assert.equal(intro, null);
    assert.deepEqual(sections.map((s) => s.id), ['players']);
    assert.deepEqual(catalogSections([], () => false), { intro: null, sections: [] });
});

test('paisajes: cada plano cabe en su periodo, sus piezas no se pisan y solo usan sus tintas', () => {
    for (const land of LANDS) {
        for (const [id, lane] of Object.entries(land.lanes)) {
            let end = -Infinity;
            for (const [name, x] of lane.items) {
                const p = land.piece(name);
                assert.equal(new Set(p.rows.map((r) => r.length)).size, 1, `${name}: filas de distinto ancho`);
                for (const ch of new Set(p.rows.join(''))) assert.ok(ch === '.' || ch in land.inks, `${land.id}/${name}: tinta "${ch}"`);
                assert.ok(x >= end, `${land.id}/${id}: "${name}" empieza en ${x}, dentro de la anterior (${end})`);
                end = x + p.width * LAND_CELL;
            }
            assert.ok(end <= lane.period + lane.items[0][1], `${land.id}/${id}: se pisa con su propia vuelta (${end} de ${lane.period})`);
        }
        for (const [, [material]] of Object.entries(land.inks)) assert.ok(land.light.materials.includes(material) && material in land.bright, `${land.id}: material "${material}"`);
        for (const m of [land.pulse, land.deep, land.reflection.light[0], land.reflection.dark[0]]) assert.ok(land.light.materials.includes(m), `${land.id}: "${m}"`);
    }
});

test('paisajes: el reflejo no cambia el ancho y va por debajo de la pieza', () => {
    for (const land of LANDS) {
        for (const lane of Object.values(land.lanes).filter((l) => l.reflect)) {
            for (const [name] of lane.items) {
                const p = land.piece(name);
                const { rows, base } = withReflection(p, land.reflection.inks);
                assert.equal(rows.length, p.height + base);
                for (const r of rows) assert.equal(r.length, p.width, name);
                assert.match(rows.slice(-base).join(''), /^[.12]+$/);
            }
        }
    }
});

test('quienes andan por el fondo: cada uno del mismo tamaño en todas sus posturas y con sus tintas', () => {
    for (const cast of CASTS) {
        for (const { who } of cast.actors) {
            const sizes = new Set();
            for (const pose of cast.poses[who]) {
                const rows = cast.rows(who, pose);
                sizes.add(`${rows[0].length}x${rows.length}`);
                for (const ch of new Set(rows.join(''))) assert.ok(ch === '.' || ch in cast.inks, `${who}/${pose}: tinta "${ch}"`);
            }
            assert.equal(sizes.size, 1, `${who}: ${[...sizes].join(', ')}`);
        }
    }
});

// ------------------------- Las historias del fondo -------------------------

/** Dónde están y qué hacen todos a una hora: { x, pose, w } por orden del reparto. */
function castAt(cast, hour, W) {
    return cast.actors.map((a) => {
        const out = { x: 0, pose: 'stand', up: null, hop: 0 };
        a.at(hour, W, out);
        return { ...out, w: cast.rows(a.who, cast.poses[a.who][0])[0].length * LAND_CELL };
    });
}

test('nadie da un salto de sitio donde se le ve, y todas las posturas existen', () => {
    // En unidades por hora de cielo, sin depender de la canción: la noche más corta corre a
    // unas 0,6 h por segundo.
    // (Los repartos con momentos, en wanderers.test.mjs: con canciones y en segundos.)
    const W = WORLD_VIEW.maxWidth;
    for (const cast of CASTS.filter((c) => c.beats === undefined)) {
        let prev = castAt(cast, 12, W);
        for (let h = 12.05; h <= 31; h += 0.05) {
            const now = castAt(cast, h, W);
            now.forEach((a, i) => {
                const { who } = cast.actors[i];
                const frames = cast.cycles?.[a.pose];
                assert.ok(['walk', 'run'].includes(a.pose) || (frames ? Array.from({ length: frames }, (_, k) => `${a.pose}${k}`) : [a.pose]).every((p) => cast.poses[who].includes(p)), `${who}: postura "${a.pose}"`);
                const seen = (b) => b.x > -b.w && b.x < W && b.pose !== 'gone';
                if (seen(a) && seen(prev[i])) assert.ok(Math.abs(a.x - prev[i].x) / 0.05 < (cast.rush ?? 1700), `${cast.id}/${who} ${i} salta a las ${h.toFixed(2)}`);
            });
            prev = now;
        }
    }
});

test('la Gran Roca cae con la noche cerrada: crece, no retrocede y destella una sola vez', () => {
    const at = (curve, h) => { let v = curve[0][1]; for (let i = 1; i < curve.length; i++) { const [[a, x], [b, y]] = [curve[i - 1], curve[i]]; if (h >= a) v = h >= b ? y : x + ((y - x) * (h - a)) / (b - a); } return v; };
    let rises = 0;
    let rising = false;
    for (let h = 13; h < 30.6; h += 0.01) {
        assert.ok(at(ROCK.along, h + 0.01) >= at(ROCK.along, h) && at(ROCK.size, h + 0.01) >= at(ROCK.size, h));
        const up = at(ROCK.glow, h + 0.01) > at(ROCK.glow, h) + 1e-9;
        if (up && !rising) rises++;
        rising = up;
    }
    assert.equal(rises, 1, 'un solo destello');
    assert.equal(at(ROCK.along, SKY_HOURS.nightfall), 1, 'cae justo cuando cae la noche: con el clímax');
    assert.ok(at(ERUPTION, 20) > 0.9 && at(ERUPTION, 14) < 0.12);
});

test('después de la Roca el mundo no vuelve a ser el de antes', () => {
    // Playtest (T12.10): al superar el nivel salía un día azul, con el volcán en calma y los
    // dinosaurios otra vez comiendo. "Es como si el meteorito nunca hubiera caído."
    const last = (curve) => curve.at(-1)[1];
    assert.ok(last(ERUPTION) > 0.6, 'el volcán sigue ardiendo');
    assert.ok(last(IMPACT.column.thin) > 0.7 && last(ROCK.glow) > 0.2, 'y se ve dónde cayó');
    const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const day = skyStateAt(15, SCENES.valley, createSkyState());
    for (const hour of [SKY_HOURS.sunrise, SKY_HOURS.sunrise + SKY_RULES.settleHours]) {
        const s = skyStateAt(hour, SCENES.valley, createSkyState());
        for (const part of ['top', 'mid', 'horizon']) {
            assert.ok(luma(s.sky[part]) < luma(day.sky[part]) * 0.75, `${part} a las ${hour}: no se hace de día`);
            assert.ok(s.sky[part][0] > s.sky[part][2] * (part === 'top' ? 0.8 : 1.15), `${part} a las ${hour}: granate, no azul`);
        }
        assert.ok(s.arc.ash > 0.9 && s.arc.embers > 0.3, 'cae ceniza');
    }
    // Las demás escenas siguen amaneciendo de verdad.
    const city = skyStateAt(SKY_HOURS.sunrise, SCENES.city, createSkyState());
    assert.ok(city.sky.top[2] > city.sky.top[0]);
});

test('la Ciudad: el tren pasa a su hora, el globo se va con el viento y los fuegos son con la noche', () => {
    const at = (cast, t, W) => { const o = { x: 0, pose: 'stand', up: null, hop: 0 }; cast.actors[0].at(20, W, o, t); return o; };
    for (const W of [WORLD_VIEW.minWidth, WORLD_VIEW.maxWidth]) {
        // El tren: se le ve en los primeros segundos, no siempre, y va deprisa pero no a tirones.
        const seen = Array.from({ length: 600 }, (_, i) => at(CITY_CAST, i * 0.1, W).x > -560);
        assert.ok(seen.slice(0, 80).some(Boolean), 'no pasa en los ocho primeros segundos');
        const share = seen.filter(Boolean).length / seen.length;
        assert.ok(share > 0.15 && share < 0.35, `el tren está el ${Math.round(share * 100)} % del tiempo`);
        // El globo: a la vista al empezar, siempre a la izquierda y despacio.
        assert.ok(at(BALLOON_CAST, 0, W).x > W * 0.4 && at(BALLOON_CAST, 0, W).x < W * 0.7);
        const step = at(BALLOON_CAST, 11, W).x - at(BALLOON_CAST, 10, W).x;
        assert.ok(step < 0 && step > -20, `el globo se mueve ${step} u por segundo`);
    }
    assert.ok(FIREWORKS[0][0] <= SKY_HOURS.nightfall && FIREWORKS[0][0] > SKY_HOURS.nightfall - 0.1, 'los fuegos, con la noche: con el clímax');
    assert.ok(FIREWORKS.at(-1)[1] === 0 && FIREWORKS.at(-1)[0] < 27);
});

test('nadie anda de espaldas: quien va hacia la izquierda mira a la izquierda', () => {
    assert.equal(facingOf(1, -120), -1, 'se vuelve');
    assert.equal(facingOf(-1, -40), -1, 'y sigue vuelto mientras frena');
    assert.equal(facingOf(-1, 0), 1, 'parado, mira hacia donde se corre');
    // El paisaje se va hacia la izquierda: quien anda a la derecha despacio retrocede un poco en la pantalla.
    assert.equal(facingOf(1, -40), 1);
});

test('el que duerme: un monte de día, se levanta con la tormenta y al alba vuelve a ser un monte', () => {
    const at = (h) => castAt(TITAN_CAST, h, WORLD_VIEW.maxWidth)[0];
    for (const h of [14, 17, 18.5, 30.5]) assert.equal(at(h).pose, 'sleep', `a las ${h}`);
    assert.equal(at(19.2).pose, 'peek', 'primero abre un ojo');
    assert.equal(at(22).pose, 'walk');
    assert.equal(at(24).pose, 'look', 'y una vez mira a Daino');
    assert.ok(at(21).up - at(18).up > 60, 'se levanta de verdad');
    // Sube y baja sin saltos.
    for (let h = 13; h < 31; h += 0.02) assert.ok(Math.abs(at(h + 0.02).up - at(h).up) < 6, `a las ${h.toFixed(2)}`);
});
