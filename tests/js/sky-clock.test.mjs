// Reloj del cielo (T01, doc 11 §2.1): el cielo cuenta la canción. Sin Pixi ni
// DOM: mismo chart, mismas horas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { COVERED_BY, SKY_CYCLES, SKY_HOURS, SKY_RULES, planSky } from '../../resources/js/game/scenes/skyClock.js';
import { MOVEMENT_MODES } from '../../resources/js/game/systems/modes/index.js';
import { playEndSec } from '../../resources/js/game/systems/runEnd.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BAKED = path.join(ROOT, 'database/seeds/official/baked');

/** La estructura de un oficial, hasta donde se juega (como la partida). */
function official(slug) {
    const j = JSON.parse(readFileSync(path.join(BAKED, `${slug}.json`), 'utf8'));
    const durationSec = playEndSec(j.chart, j.audio.durationSec);
    const of = (type) => j.chart.events.filter((e) => e.type === type && e.t < durationSec);
    return { sections: of('section'), fx: of('fx'), modes: of('mode'), durationSec };
}

/** Lo más deprisa que corre el cielo, en horas por segundo. */
function topRate(plan, from = 0) {
    let max = 0;
    for (let t = from; t < plan.durationSec - 0.25; t += 0.25) max = Math.max(max, (plan.hourAt(t + 0.25) - plan.hourAt(t)) / 0.25);
    return max;
}

const near = (actual, expected, tol = 0.05) => assert.ok(
    actual !== null && Math.abs(actual - expected) <= tol,
    `esperaba ${expected} ± ${tol}, salió ${actual}`,
);

test('todo nivel cuenta el ciclo entero mientras se juega: de día claro al sol asomando', () => {
    // Playtest (dic 2026): en las canciones cortas el nivel acababa en el atardecer y el
    // cielo corría hasta el alba con el nivel ya superado.
    for (const file of readdirSync(BAKED).filter((f) => f.endsWith('.json'))) {
        const slug = file.replace('.json', '');
        for (const cycle of [SKY_CYCLES.journey, SKY_CYCLES.rockfall]) {
            const plan = planSky(official(slug), cycle);
            near(plan.hourAt(plan.durationSec), SKY_HOURS.sunrise, 1e-9);
            assert.ok(plan.events.nightfall !== null && plan.events.dawnStart > plan.events.nightfall, slug);
            assert.equal(plan.phaseAt(1), 'day', slug);
            assert.ok(topRate(plan) <= (cycle.rules.nightRateMax > 0.7 ? 0.93 : 0.81), `${slug}: ${topRate(plan).toFixed(2)} h/s`);
        }
    }
});

test('los oficiales largos: atardecer pasado el minuto 1, noche en el drop del clímax', () => {
    // [slug, atardecer, noche (= inicio del clímax)]
    for (const [slug, evening, night] of [['whats-up-danger', 119.27, 157.171], ['dawn-of-faith', 88.832, 120.689], ['mi-fiesta', 114.987, 156.436], ['time', 75.189, 105.664]]) {
        const plan = planSky(official(slug));
        near(plan.events.eveningStart, evening);
        near(plan.events.nightfall, night);
        assert.ok(plan.events.eveningStart >= 60, slug);
    }
});

test('HOPE: la noche cae con su clímax, y lo que pasa de noche se ve jugando', () => {
    const plan = planSky(official('hope'));
    near(plan.events.nightfall, 26.7, 0.1);
    near(plan.events.dawnStart, 62.7, 0.1);
    assert.ok(plan.timeAtHour(20.25) < 32, 'el errante ya ha salido del agua');
});

test('la Roca cae cuando se la puede mirar: ni dentro de un pasillo ni en mitad de un duelo', () => {
    // Playtest (T12.10): caía con el Dino en el propulsor, y se la veía cuando ya había estallado.
    const { beforeS, afterS } = SKY_CYCLES.rockfall.rules.openView;
    for (const file of readdirSync(BAKED).filter((f) => f.endsWith('.json'))) {
        const input = official(file.replace('.json', ''));
        const plan = planSky(input, SKY_CYCLES.rockfall);
        const at = plan.events.nightfall;
        const modeAt = (t) => input.modes.filter((m) => m.t <= t).at(-1)?.mode ?? 'run';
        for (let t = at - beforeS + 0.01; t < at + afterS - 0.01; t += 0.1) assert.ok(!COVERED_BY.includes(modeAt(t)), `${file}: cae a los ${at.toFixed(1)} y a los ${t.toFixed(1)} hay ${modeAt(t)}`);
        assert.ok(plan.events.dawnStart - at > 8, `${file}: la noche se ve`);
    }
    // Todo modo con techo la tapa: uno nuevo tiene que estar en la lista.
    for (const [id, mode] of Object.entries(MOVEMENT_MODES)) {
        if (mode.corridor) assert.ok(COVERED_BY.includes(id), id);
    }
    for (const id of COVERED_BY) assert.ok(MOVEMENT_MODES[id], id);
    // Sin un cambio de la canción a cielo abierto, justo antes de entrar en el túnel.
    const boxed = planSky({ sections: [{ t: 0 }, { t: 100, climax: true }, { t: 130 }], modes: [{ t: 100, mode: 'fly' }, { t: 130, mode: 'run' }], durationSec: 160 }, SKY_CYCLES.rockfall);
    near(boxed.events.nightfall, 100 - afterS, 1e-9);
});

test('cuánto falta para una hora: en segundos, negativo si ya pasó y sin fin si no va a llegar', () => {
    const plan = planSky(official('time'));
    near(plan.secondsUntil(SKY_HOURS.nightfall, 100), plan.events.nightfall - 100, 1e-9);
    assert.ok(plan.secondsUntil(SKY_HOURS.nightfall, 120) < 0);
    assert.equal(plan.secondsUntil(8, 0), -Infinity);
    assert.equal(plan.secondsUntil(40, 0), Infinity);
});

test('Running With the Wolves: la Roca cae en la calma de antes del propulsor, y su clímax se corre aún de noche', () => {
    const input = official('running-with-the-wolves');
    const plan = planSky(input, SKY_CYCLES.rockfall);
    near(plan.events.nightfall, 129.1, 0.1);
    const climax = input.sections.find((s) => s.climax).t;
    assert.ok(plan.events.dawnStart > climax + 3 && input.durationSec - plan.events.dawnStart > 6);
    // En otra escena la noche no corre tanto: cae en el drop anterior.
    near(planSky(input).events.nightfall, 134.9, 0.1);
});

test('el sol baja siempre al mismo ritmo: un día más corto empieza más tarde', () => {
    const wud = planSky(official('whats-up-danger'));
    const time = planSky(official('time'));
    assert.ok(Math.abs(wud.anchors[0].hour - 14.5) < 0.05, `What's Up Danger empieza a las ${wud.anchors[0].hour}`);
    assert.ok(time.anchors[0].hour > wud.anchors[0].hour, 'Time tiene menos día: empieza más tarde');
    for (const plan of [wud, time]) {
        const rate = (SKY_HOURS.golden - plan.anchors[0].hour) / plan.events.eveningStart;
        near(rate, (SKY_HOURS.golden - 14.5) / SKY_RULES.dayNominalS, 1e-9);
    }
});

/** Estructura sintética de canción: secciones cada 8-30 s, clímax en la segunda mitad (o ninguno). */
function syntheticSong(seed) {
    let s = seed >>> 0 || 1;
    const rnd = () => {
        s ^= s << 13; s >>>= 0;
        s ^= s >> 17;
        s ^= s << 5; s >>>= 0;
        return s / 4294967296;
    };
    const durationSec = 20 + rnd() * 380;
    const sections = [];
    for (let t = 0; t < durationSec; t += 8 + rnd() * 22) sections.push({ t, level: Math.floor(rnd() * 5), climax: false });
    if (rnd() < 0.85 && sections.length > 1) {
        const i = Math.floor(sections.length / 2 + rnd() * (sections.length / 2));
        if (sections[i]) sections[i].climax = true;
    }
    return { sections, durationSec };
}

test('invariantes en 500 estructuras: hora monótona y continua, el ciclo entero y sin prisas', () => {
    for (let seed = 1; seed <= 500; seed++) {
        const input = syntheticSong(seed * 7919);
        const D = input.durationSec;
        for (const cycle of [SKY_CYCLES.journey, SKY_CYCLES.rockfall]) {
            const plan = planSky(input, cycle);
            let prev = -Infinity;
            for (let t = -1; t <= D + 1; t += 0.25) {
                const h = plan.hourAt(t);
                assert.ok(Number.isFinite(h), `seed ${seed}: hora no finita en ${t}`);
                assert.ok(h >= prev - 1e-9, `seed ${seed}: la hora retrocede en ${t}`);
                prev = h;
            }
            near(plan.hourAt(D), SKY_HOURS.sunrise, 1e-9);
            for (let i = 1; i < plan.anchors.length; i++) assert.ok(plan.anchors[i].t > plan.anchors[i - 1].t, `seed ${seed}: anclas juntas`);
            // Solo un clip de menos de medio minuto corre más de la cuenta.
            if (D > 35) assert.ok(topRate(plan) <= 1, `seed ${seed} (${D.toFixed(0)} s): ${topRate(plan).toFixed(2)} h/s`);
        }
        const plan = planSky(input);
        const ev = plan.events;
        const h0 = plan.anchors[0].hour;
        assert.ok(h0 >= SKY_HOURS.dayStartMin && h0 <= SKY_HOURS.golden - SKY_RULES.dayMinHours + 1e-9, `seed ${seed}: empieza a las ${h0}`);
        if (D >= SKY_RULES.longS) {
            // Nivel largo: atardecer nunca antes de 1:00 ni del 35 %.
            assert.ok(ev.eveningStart >= Math.max(SKY_RULES.minDayS, SKY_RULES.minDayFraction * D) - 1e-9, `seed ${seed}`);
            assert.ok(ev.nightfall - ev.eveningStart >= SKY_RULES.eveningMinS - 1e-9, `seed ${seed}: atardecer corto`);
        }
    }
});

test('la noche cae en el drop del clímax cuando cabe el viaje', () => {
    const sections = [
        { t: 0, level: 1 }, { t: 30, level: 2 }, { t: 70, level: 2 }, { t: 100, level: 1 },
        { t: 130, level: 4, climax: true }, { t: 160, level: 3 }, { t: 185, level: 0 },
    ];
    const plan = planSky({ sections, durationSec: 200 });
    assert.equal(plan.events.nightfall, 130);
    // El límite más cercano a 130 − 36 = 94 entre 70 y 110: el de 100.
    assert.equal(plan.events.eveningStart, 100);
    // El amanecer: el último límite tras el clímax que deja 8-26 s → 185 (15 s).
    assert.equal(plan.events.dawnStart, 185);
    assert.equal(plan.phaseAt(10), 'day');
    assert.equal(plan.phaseAt(150), 'night');
    assert.equal(plan.phaseAt(199), 'sunrise');
});

test('sin estructura: la noche hacia el 60 %, con su atardecer de 36 s delante', () => {
    const plan = planSky({ sections: [], durationSec: 240 });
    near(plan.events.nightfall, 0.6 * 240, 1e-9);
    near(plan.events.eveningStart, 0.6 * 240 - SKY_RULES.eveningTargetS, 1e-9);
    near(plan.events.dawnStart, 240 - SKY_RULES.dawnFallbackS, 1e-9);
});

test('al superar el nivel el cielo no corre: sigue al paso que llevaba y se para', () => {
    for (const file of readdirSync(BAKED).filter((f) => f.endsWith('.json'))) {
        for (const cycle of [SKY_CYCLES.journey, SKY_CYCLES.rockfall]) {
            const plan = planSky(official(file.replace('.json', '')), cycle);
            const D = plan.durationSec;
            const end = plan.hourAt(D);
            const ep = plan.epilogue(end);
            const pace = plan.hourAt(D) - plan.hourAt(D - 1);
            // `k·(2 − k)` arranca a 2·(avance) / duración: el paso que llevaba, ni más ni menos.
            near((2 * (ep.to - ep.from)) / ep.durationS, pace, 1e-6);
            assert.ok(ep.to - ep.from <= SKY_RULES.settleHours + 1e-9, `${file}: avanza ${ep.to - ep.from} h`);
        }
    }
});

test('ciclo fijo: el cielo no se mueve', () => {
    const plan = planSky({ sections: [], durationSec: 120 }, { kind: 'fixed', hour: 23 });
    assert.equal(plan.hourAt(0), 23);
    assert.equal(plan.hourAt(90), 23);
    assert.equal(plan.epilogue(23).durationS, 0);
});
