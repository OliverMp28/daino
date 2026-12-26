// Las grietas (T17, doc 14): en un gran cambio de la canción el cielo se rasga y Daino
// sigue corriendo en otra era; cuando ese tramo acaba, vuelve a la suya.
//
// Aquí se decide CUÁNDO, para cualquier canción, con lo que ya trae su chart. Solo es
// dibujo: ni los obstáculos, ni su ritmo, ni los puntos saben nada.
//
//   - Donde la canción cambia de verdad: un drop, un acelerón, un estribillo que sube.
//   - Siempre al mismo sitio en toda la canción (`rift.to` de la escena).
//   - Nunca mientras en su era se está contando algo (`rift.quiet`): la cría que se
//     pierde, la Roca que cae o el barco fantasma se ven enteros.
//   - Nunca dentro de un pasillo o de un duelo, que tapan el cielo: no se vería.
//   - Se abre y se cierra con la música, y el nivel se acaba en casa.
//
// Una historia de autor puede decir las suyas (`visits`, stories/firstSong.js), y pasar de una
// era a la siguiente sin volver a casa.
//
// Puro.

import { levelEndSec } from './stories/index.js';
import { sceneCycle } from './registry.js';
import { COVERED_BY, planSky } from './skyClock.js';

export const RIFT_RULES = Object.freeze({
    /** Cuántas como mucho, y qué parte del nivel se pasa fuera. */
    max: 3,
    maxShare: 0.3,
    /** Lo que dura una visita: menos no da tiempo a mirar, más ya no es una visita. */
    minS: 6,
    maxS: 20,
    targetS: 15,
    /** Lo que se pasa en casa: antes de la primera, entre una y otra, y al final (parte del nivel, entre límites). */
    firstS: 14,
    betweenS: 16,
    endFraction: 0.09,
    endS: Object.freeze([3.2, 10]),
    /** Vista libre alrededor de cuándo se abre y de cuándo se cierra. */
    openClearS: Object.freeze([2.4, 1.5]),
    closeClearS: 1,
    /** La raja asoma antes: con la subida de la canción si la hay, o unos golpes. */
    crackBeats: 8,
    crackS: Object.freeze([2, 6]),
    /** Lo que pesa cada señal de que la canción cambia, y desde cuánto es un gran cambio. */
    weight: Object.freeze({ drop: 3, lift: 2, chorus: 1, level: 1 }),
    least: 1,
    /** Un estribillo sin nada más tiene que sonar de verdad. */
    chorusLevel: 2,
});

/**
 * @typedef {object} Rift
 * @property {number} crackT  Cuándo asoma la raja.
 * @property {number} openT   Cuándo se abre: se pasa a la otra era.
 * @property {number} closeT  Cuándo se vuelve, o se pasa a la siguiente.
 * @property {string} to      A qué escena.
 * @property {number} hour    A qué hora se la ve.
 */

/**
 * @param {{ sections?: Array<{ t: number, level?: number, role?: string }>, fx?: Array<{ t: number, fx: string, until?: number }>, modes?: Array<{ t: number, mode: string }>, downbeats?: ReadonlyArray<number>, beatPeriodS?: number, durationSec: number }} song
 * @param {{ rift?: { to: string, hour: number, quiet: ReadonlyArray<readonly [number, number]> } }} scene
 * @param {{ hourAt: (t: number) => number, story?: { visits?: ReadonlyArray<object> } | null }} sky  El plan del cielo de la escena (skyClock.js).
 * @returns {ReadonlyArray<Rift>}  En orden. `clear`: se va a ver a alguien, y nada puede taparlo al llegar.
 */
export function planRifts({ sections = [], fx = [], modes = [], downbeats = [], beatPeriodS = 0.5, durationSec: D }, scene, sky, R = RIFT_RULES) {
    const crackS = Math.max(R.crackS[0], Math.min(R.crackS[1], R.crackBeats * beatPeriodS));
    const told = sky.story?.visits ?? [];
    // De una a otra no hay raja que valga: ya se está fuera.
    if (told.length > 0) return Object.freeze(told.map((v, i) => Object.freeze({ ...v, clear: true, crackT: told[i - 1]?.closeT === v.openT ? v.openT : v.openT - crackS })));
    const { rift } = scene;
    if (rift === undefined || !(D > 0)) return Object.freeze([]);
    const last = D - Math.max(R.endS[0], Math.min(R.endS[1], R.endFraction * D));
    /** En cuál de los ratos tranquilos de su era cae `t`; −1, en ninguno. */
    const quietAt = (t) => {
        const h = sky.hourAt(t);
        return rift.quiet.findIndex(([a, b]) => h >= a && h <= b);
    };
    const changes = [{ t: 0, mode: 'run' }, ...modes];
    /** Los tramos que tapan el cielo. */
    const covered = changes.map((c, i) => ({ from: c.t, to: changes[i + 1]?.t ?? Infinity, mode: c.mode })).filter((c) => COVERED_BY.includes(c.mode));
    const clear = (from, to) => covered.every((c) => c.to <= from || c.from >= to);

    /** Hasta cuándo: el cambio siguiente de la canción o, si queda lejos, un compás que redondee. */
    function closingOf(openT) {
        const end = covered.reduce((m, c) => (c.from > openT ? Math.min(m, c.from - R.closeClearS) : m), Math.min(last, openT + R.maxS));
        const calm = quietAt(openT);
        // En el mismo rato: con uno a cada lado de una historia, se la estaría perdiendo.
        const fits = (t) => t >= openT + R.minS && t <= end && calm >= 0 && quietAt(t) === calm;
        const next = sections.map((s) => s.t).filter((t) => t > openT + 0.5);
        if (next.length > 0 && fits(next[0])) return next[0];
        // De cuatro en cuatro compases desde que se abrió: así respira la música.
        const bars = downbeats.filter((t) => t > openT - 0.1);
        const whole = bars.filter((t, i) => i % 4 === 0 && fits(t));
        const list = whole.length > 0 ? whole : bars.filter(fits);
        return list.reduce((best, t) => (best === null || Math.abs(t - openT - R.targetS) < Math.abs(best - openT - R.targetS) ? t : best), null);
    }

    const near = (t, id) => fx.some((f) => f.fx === id && Math.abs(f.t - t) < 0.3);
    const candidates = [];
    sections.forEach((s, i) => {
        if (i === 0 || s.t < R.firstS) return;
        const rise = Math.max(0, (s.level ?? 0) - (sections[i - 1].level ?? 0));
        const chorus = s.role === 'chorus' && (s.level ?? 0) >= R.chorusLevel;
        const change = (near(s.t, 'drop') ? R.weight.drop : 0) + (near(s.t, 'lift') ? R.weight.lift : 0) + (chorus ? R.weight.chorus : 0);
        const score = change === 0 ? 0 : change + rise * R.weight.level;
        if (score < R.least || !clear(s.t - R.openClearS[0], s.t + R.openClearS[1])) return;
        const closeT = closingOf(s.t);
        if (closeT === null) return;
        const build = fx.find((f) => f.fx === 'build' && f.until !== undefined && Math.abs(f.until - s.t) < 0.3);
        const lead = Math.max(R.crackS[0], Math.min(R.crackS[1], build ? s.t - build.t : crackS));
        candidates.push({ score, rift: Object.freeze({ crackT: s.t - lead, openT: s.t, closeT, to: rift.to, hour: rift.hour }) });
    });

    // Las más fuertes primero; a igualdad, la que antes llega.
    const picked = [];
    let away = 0;
    for (const { rift: r } of candidates.sort((a, b) => b.score - a.score || a.rift.openT - b.rift.openT)) {
        const lasts = r.closeT - r.openT;
        if (picked.length >= R.max || away + lasts > R.maxShare * D) continue;
        if (picked.some((p) => r.openT < p.closeT + R.betweenS && r.closeT + R.betweenS > p.openT)) continue;
        picked.push(r);
        away += lasts;
    }
    return Object.freeze(picked.sort((a, b) => a.openT - b.openT));
}

/** Lo que pide la canción de un chart, para `planRifts`. */
export function riftSong(chart, durationSec) {
    const of = (type) => chart.events.filter((e) => e.type === type && e.t < durationSec);
    return { sections: of('section'), fx: of('fx'), modes: of('mode'), downbeats: chart.music.downbeats ?? [], beatPeriodS: chart.music.beatPeriodS || 0.5, durationSec };
}

/** Las escenas que hay que tener cargadas para jugar un chart en `scene`, además de la suya. @returns {string[]} */
export function riftScenesOf(chart, durationSec, scene) {
    if (scene.rift === undefined && !(scene.story?.visits.length > 0)) return [];
    const song = riftSong(chart, levelEndSec(chart, durationSec, scene));
    return [...new Set(planRifts(song, scene, planSky(song, sceneCycle(scene))).map((r) => r.to))];
}

/** Dónde se está en `t`: en casa, con la raja asomando (`k`, 0..1) o fuera. */
export function riftAt(rifts, t) {
    for (const r of rifts) {
        if (t < r.crackT) break;
        if (t < r.openT) return { rift: r, away: false, k: (t - r.crackT) / (r.openT - r.crackT) };
        if (t < r.closeT) return { rift: r, away: true, k: 1 };
    }
    return HOME;
}
const HOME = Object.freeze({ rift: null, away: false, k: 0 });
