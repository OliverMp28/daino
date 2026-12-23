// Las eras (T12, doc 13): el viaje agrupado en el catálogo, el vestuario de cada
// escena y la historia del hielo, contada por la hora del cielo.
//
// Se comprueba lo que se rompería sin avisar: una escena sin era deja su nivel fuera
// del catálogo, un rótulo con un carácter sin dibujar sale en blanco, y una pista mal
// puesta teletransporta a la cría o la deja fuera de la pantalla justo cuando llama.

import test from 'node:test';
import assert from 'node:assert/strict';

import { ERAS, JOURNEY_LINE, eraOf } from '../../resources/js/game/scenes/eras.js';
import { SCENES } from '../../resources/js/game/scenes/registry.js';
import { SKY_HOURS } from '../../resources/js/game/scenes/skyClock.js';
import { catalogSections } from '../../resources/js/ui/catalogModel.js';
import { supportsText } from '../../resources/js/ui/pixel/font.js';
import { ICE_HERD, ICE_LAND } from '../../resources/js/game/entities/scenery/glacierPlan.js';
import { ERUPTION, ROCK, VALLEY_CAST, VALLEY_LAND } from '../../resources/js/game/entities/scenery/valleyPlan.js';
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
    const W = WORLD_VIEW.maxWidth;
    for (const cast of CASTS) {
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

test('la historia del hielo se entiende: juntos, separados, sola, y juntos otra vez', () => {
    for (const W of [WORLD_VIEW.minWidth, WORLD_VIEW.maxWidth]) {
        const at = (h) => { const [, , lead, calf] = castAt(ICE_HERD, h, W); return { lead, calf, last: castAt(ICE_HERD, h, W)[0] }; };
        const day = at(14);
        assert.ok(Math.abs(day.lead.x - day.calf.x) < 80, 'de día va con ellos');
        const dusk = at(19.6);
        assert.ok(dusk.lead.x - dusk.calf.x > 250, 'al atardecer se queda atrás');
        for (let h = 21; h <= 27; h += 0.25) {
            const { last, calf } = at(h);
            assert.ok(last.x > W - 60, `a las ${h} aún se ve la manada (última en ${Math.round(last.x)} de ${W})`);
            assert.ok(calf.x > 0 && calf.x < W - 80, `a las ${h} la cría no se ve`);
        }
        const dawn = at(30.4);
        assert.ok(Math.abs(dawn.lead.x - dawn.calf.x) < 80, 'al alba vuelve con ellos');
    }
});

test('la cría llama cuando está sola, y le contestan cuando la ven', () => {
    let calls = 0;
    let answers = 0;
    for (let h = 12; h <= 31; h += 0.02) {
        const [, , lead, calf] = castAt(ICE_HERD, h, WORLD_VIEW.maxWidth);
        if (calf.pose === 'call') { calls++; assert.ok(lead.x - calf.x > 200, `a las ${h.toFixed(2)} llama estando con ellos`); }
        if (lead.pose === 'call') { answers++; assert.ok(lead.x < WORLD_VIEW.maxWidth, 'contesta fuera de la pantalla'); }
    }
    assert.ok(calls > 0 && answers > 0);
});

test('la noche que cayó la Roca: comen, miran al cielo, corren, y al alba lo esperan', () => {
    const who = (h, W, name) => castAt(VALLEY_CAST, h, W).filter((_, i) => VALLEY_CAST.actors[i].who === name);
    for (const W of [WORLD_VIEW.minWidth, WORLD_VIEW.maxWidth]) {
        const seen = (a) => a.x > -a.w * 0.5 && a.x < W - a.w * 0.5;
        assert.ok(who(16, W, 'giant').every((a) => seen(a) && ['stand', 'graze'].includes(a.pose)), 'por la tarde comen a la vista');
        assert.ok(who(19.2, W, 'giant').every((a) => a.pose === 'look'), 'cuando la Roca se acerca, la miran');
        assert.ok(who(19.7, W, 'giant').every((a) => a.pose === 'run'), 'cuando cae, corren');
        // En lo hondo de la noche no quedan los que comían, pero no corre solo.
        assert.ok(who(23, W, 'giant').every((a) => !seen(a)), 'ya se han ido');
        assert.ok(who(23, W, 'horned').some(seen), 'alguien corre con él');
        // Los suyos no se ven hasta el alba, y uno salta de alegría.
        assert.ok(who(28, W, 'kin').every((a) => a.x >= W), 'los suyos no se ven antes del alba');
        assert.ok(who(30.4, W, 'kin').every(seen), 'al alba están ahí');
        let jumps = 0;
        for (let h = 30; h < 31; h += 0.01) if (who(h, W, 'kin').some((a) => a.pose === 'jump')) jumps++;
        assert.ok(jumps > 10, 'y uno salta');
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
    assert.ok(at(ERUPTION, 20) > 0.9 && at(ERUPTION, 14) < 0.12 && at(ERUPTION, 30.6) < 0.1);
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
    // La manada, al alba, vuelve a por la cría: entra por la derecha, así que da la vuelta. A
    // 0.8 horas por segundo, que es como corre el cielo de noche.
    let turned = 0;
    let facing = 1;
    for (let h = 27.1; h < 28.4; h += 0.8 / 60) {
        const x = (hour) => castAt(ICE_HERD, hour, WORLD_VIEW.maxWidth)[2].x;
        facing = facingOf(facing, (x(h + 0.8 / 60) - x(h)) * 60);
        if (facing === -1) turned++;
    }
    assert.ok(turned > 60, 'la manada vuelve de cara');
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
