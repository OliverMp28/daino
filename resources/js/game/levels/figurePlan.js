// Plan de figuras — cuándo se estrena cada cosa y cuánto puede repetirse una (T11.2, doc 13).
//
// El tipo de cada acción lo decide el SONIDO (patterns.js): el golpe oscuro se
// salta, el brillante se pasa por debajo. Con eso solo, dos cosas salían mal:
//
//   - Una canción sin percusión no tiene golpes que decidan. One Day (un piano)
//     tiene menos de 8 golpes con cuerpo en todo el tema, así que ninguno era
//     "brillante": 71 saltos seguidos y ni un ptero, aunque Relajado los admite.
//   - Las mecánicas se desbloquean con el arco, y el arco de una canción que
//     tarda en crecer también las retrasa: en Time, 52 saltos iguales hasta el
//     segundo 73; en Dawn of Faith, la primera novedad en el 44.
//
// "Un cactus y un pájaro nomás" (playtest, dic 2026). Quien prueba el juego decide
// en un minuto si sigue. Este módulo añade dos reglas, las mismas para cualquier
// canción, y donde el sonido ya reparte no toca nada:
//
//   1. ESTRENOS (`debutTimes`). Cada dificultad dice qué figuras tienen que haberse
//      visto en el primer minuto (`variety.debuts`). Se reparten por él y cada una
//      llega con un cambio de la canción (un tramo nuevo o, si no lo hay, una
//      frase). Un estreno solo adelanta: lo que ya llegaba antes, llega cuando
//      llegaba.
//   2. RELEVO (`applyRelief`). Una racha de saltos iguales más larga que
//      `variety.maxRun` se corta con otra figura donde mejor encaja: en la
//      "respuesta" de la frase (el tiempo 3 del segundo o del cuarto compás) para
//      agacharse, en el 1 para el cactus ancho. Lo que se repite en la música se
//      releva en el mismo sitio.
//
// El relevo cambia QUÉ se hace en un golpe, nunca cuándo: ni añade ni quita
// acciones, así que no sube la densidad. Y no exige más: agacharse perdona más
// que saltar, y el cactus ancho solo entra donde deja margen de sobra (`comfort`).
//
// Función pura. Cambiar cualquier regla altera los charts: sube CHARTER_VERSION.

import { OBSTACLE_KIND } from '../config.js';
import { actionLeadS } from '../systems/physics.js';
import { timingMarginsS } from '../systems/playability.js';
import { brightness, pairGap } from './patterns.js';

export const FIGURE_RULES = Object.freeze({
    /** Los estrenos caben en el primer minuto, o en esta parte de una canción más corta. */
    windowS: 60,
    windowFraction: 0.8,
    /** El primero, no antes de esto (el tutorial son tres saltos), y separados al menos `apartS`. */
    firstS: 8,
    apartS: 8,
    /** Una frase: 4 compases, o 2 si 4 duran más de esto. */
    longPhraseS: 10,
    /** Margen para que el sonido estrene la figura por su cuenta antes de ponerla. */
    debutSlackS: 6,
    /** El cactus ancho releva solo donde deja, por los dos lados, N veces la tolerancia. */
    comfort: 1.4,
});

/** El obstáculo que releva a un salto con otro salto: lo marca el registro (`relief: true`). */
const RELIEF_KIND = Object.keys(OBSTACLE_KIND).find((k) => OBSTACLE_KIND[k].relief === true) ?? null;

// --------------------------- Estrenos ---------------------------

/**
 * Segundo desde el que existe cada figura de `profile.variety.debuts`.
 *
 * @param {object} p
 * @param {ReturnType<import('./songArc.js').buildSongArc>} p.arc
 * @param {ReturnType<import('./musicModel.js').buildMusicModel>} p.model
 * @param {{ variety?: { debuts: string[] } }} p.profile
 * @param {Record<string, number>} [p.unlockTimes]  Desbloqueo por el arco: si es antes, manda.
 * @returns {Record<string, number>}
 */
export function debutTimes({ arc, model, profile, unlockTimes = {} }) {
    const R = FIGURE_RULES;
    const debuts = profile.variety?.debuts ?? [];
    const window = Math.min(R.windowS, model.durationSec * R.windowFraction);
    const out = {};
    let from = R.firstS;
    debuts.forEach((figure, k) => {
        const to = Math.max(from, (window * (k + 1)) / (debuts.length + 1));
        out[figure] = Math.min(unlockTimes[figure] ?? Infinity, anchorIn(arc, model, from, to));
        from = Math.max(from, out[figure] + R.apartS);
    });
    return out;
}

/** Donde la canción da pie a algo nuevo en [from, to]: su cambio más fuerte o, si no hay, la última frase. */
function anchorIn(arc, model, from, to) {
    const inside = (t) => t >= from - 1e-6 && t <= to + 1e-6;
    let best = null;
    for (const seg of arc.segments) {
        if (seg.index === 0 || !inside(seg.t0)) continue;
        const strength = arc.changes?.at(seg.bar0)?.strength ?? 0;
        if (best === null || strength > best.strength) best = { t: seg.t0, strength };
    }
    if (best !== null) return best.t;
    let phrase = null;
    let next = null;
    for (const bar of model.bars) {
        if (inside(bar.t0) && arc.bars[bar.index].inSegment % phraseBars(bar) === 0) phrase = bar.t0;
        if (next === null && bar.t0 >= from) next = bar.t0;
    }
    return phrase ?? next ?? from;
}

function phraseBars(bar) {
    return 4 * (bar.t1 - bar.t0) > FIGURE_RULES.longPhraseS ? 2 : 4;
}

// --------------------------- Relevo ---------------------------

/**
 * Con qué se releva un salto. Añadir una = una entrada aquí y su nombre en
 * `variety.debuts` de las dificultades que la usen (difficulty.js). Los estrenos que
 * no están aquí (los acentos y los pasos de medusa) los coloca accents.js.
 *
 *   used(a)       ¿es ya esta figura?
 *   fits(i, …)    ¿cabe en el sitio del salto `i`?
 *   apply(a)      lo cambia.
 *   score(a, …)   cuánto encaja en ese golpe.
 */
const RELIEF = Object.freeze({
    duck: Object.freeze({
        used: (a) => a.type === 'duck',
        fits(actions, i, ctx) {
            const { speed, profile, readerOk, unlocked } = ctx;
            const a = actions[i];
            // El drop se salta siempre: es el golpe que se espera desde la subida.
            if (a.forced || !readerOk(a.t, 'duck')) return false;
            const gap = (x, y, from, to) => pairGap(from, to, speed.speedAt(y.t), profile, unlocked('combo', y.t));
            const prev = actions[i - 1];
            const next = actions[i + 1];
            return (prev === undefined || a.t - prev.t >= gap(prev, a, prev.type, 'duck') - 1e-9)
                && (next === undefined || next.t - a.t >= gap(a, next, 'duck', next.type) - 1e-9);
        },
        apply(a) {
            a.type = 'duck';
        },
        score: (a, inPhrase) => (a.slot.metric >= 1 ? -0.6 : 0.2 * a.slot.metric)
            + 0.3 * Math.max(-1, Math.min(1, brightness(a.slot)))
            + (inPhrase % 2 === 1 ? 0.2 : 0) + (inPhrase === 3 ? 0.15 : 0),
    }),
    wide: Object.freeze({
        used: (a) => a.reliefKind !== undefined,
        fits(actions, i, { speed, profile }) {
            if (RELIEF_KIND === null) return false;
            const a = actions[i];
            const m = timingMarginsS(RELIEF_KIND, speed.speedAt(a.t + actionLeadS(OBSTACLE_KIND[RELIEF_KIND])));
            return Math.min(m.early, m.late) >= FIGURE_RULES.comfort * profile.toleranceS;
        },
        apply(a) {
            a.reliefKind = RELIEF_KIND;
        },
        score: (a, inPhrase) => (a.slot.metric >= 1 ? 0.4 : 0) + (inPhrase === 0 ? 0.2 : 0) + 0.2 * a.slot.strength,
    }),
});

/**
 * Estrena las figuras que el sonido no haya traído y corta las rachas de saltos.
 * Modifica las acciones en su sitio (`type`, o `reliefKind` para el cactus ancho).
 *
 * @param {import('./patterns.js').ChartAction[]} actions  Todas las del chart, en orden.
 * @param {object} ctx
 * @param {{ variety?: { maxRun: number, debuts: string[] } }} ctx.profile
 * @param {Record<string, number>} ctx.debuts  De `debutTimes`.
 * @param {{ bars: Array<{ inSegment: number }> }} ctx.arc
 * @param {{ speedAt: (t: number) => number }} ctx.speed
 * @param {(t: number, type: string) => boolean} ctx.readerOk
 * @param {(mechanic: string, t: number) => boolean} ctx.unlocked
 * @param {ReturnType<import('./modePlan.js').createModeGuide>} ctx.modes
 * @param {number} ctx.introActions
 * @returns {number}  Saltos relevados.
 */
export function applyRelief(actions, ctx) {
    const variety = ctx.profile.variety;
    if (variety === undefined || variety === null) return 0;
    const tools = variety.debuts.filter((id) => RELIEF[id] !== undefined);
    if (tools.length === 0) return 0;

    /** Dónde relevó cada figura por última vez: el riff que vuelve se releva en el mismo sitio. */
    const last = new Map();
    let lastTool = null;
    let relieved = 0;

    // Un salto que se puede cambiar: suelto, pasado el tutorial y sin un anillo detrás (lo necesita).
    const plain = (i) => actions[i].type === 'jump' && actions[i].reliefKind === undefined;
    const swappable = (i) => plain(i) && i >= ctx.introActions && actions[i + 1]?.type !== 'ring';
    const allowed = (id, i) => swappable(i) && actions[i].t >= ctx.debuts[id] - 1e-6 && RELIEF[id].fits(actions, i, ctx);

    const fit = (id, i) => {
        const a = actions[i];
        const inPhrase = ctx.arc.bars[a.bar].inSegment % 4;
        const before = last.get(id);
        const samePlace = before !== undefined && before.segment === a.segment && before.pos === a.slot.pos && before.inPhrase % 2 === inPhrase % 2;
        const echoed = a.echo !== null && a.echo !== undefined && RELIEF[id].used(a.echo);
        return RELIEF[id].score(a, inPhrase) + (samePlace ? 0.25 : 0) + (echoed ? 0.5 : 0) - (id === lastTool ? 0.6 : 0);
    };
    const relieve = (id, i) => {
        const a = actions[i];
        RELIEF[id].apply(a);
        last.set(id, { segment: a.segment, pos: a.slot.pos, inPhrase: ctx.arc.bars[a.bar].inSegment % 4 });
        lastTool = id;
        relieved++;
    };

    // 1. Estrenos: cerca del cambio de la canción que los trae.
    for (const id of tools) {
        const from = ctx.debuts[id];
        const to = from + FIGURE_RULES.debutSlackS;
        if (actions.some((a) => RELIEF[id].used(a) && a.t <= to)) continue;
        let best = -1;
        let bestScore = -Infinity;
        for (let i = 0; i < actions.length; i++) {
            if (!allowed(id, i)) continue;
            // El primer sitio donde quepa vale siempre, aunque quede después de `to`.
            if (actions[i].t > to && best >= 0) break;
            const score = fit(id, i) - 0.05 * (actions[i].t - from);
            if (score > bestScore) {
                bestScore = score;
                best = i;
            }
        }
        if (best >= 0) relieve(id, best);
    }

    // 2. Rachas. Una racha acaba en otra figura o con un modo de por medio (un vuelo no
    // deja acciones aquí). El respiro de una historia no la corta: se sigue saltando igual.
    const sameStretch = (i) => i > 0 && !ctx.modes.plan.some((s) => s.tIn > actions[i - 1].t && s.tIn < actions[i].t);
    const { maxRun } = variety;
    let start = 0;
    for (let i = 0; i < actions.length; i++) {
        if (!plain(i)) {
            start = i + 1;
            continue;
        }
        if (!sameStretch(i)) start = i;
        if (i - start + 1 <= maxRun) continue;
        // `i` es el que se pasa: relevar en la segunda mitad de la racha, él incluido.
        let best = null;
        for (let k = start + Math.ceil(maxRun / 2); k <= i; k++) {
            for (const id of tools) {
                if (!allowed(id, k)) continue;
                const score = fit(id, k);
                if (best === null || score > best.score) best = { id, k, score };
            }
        }
        // Si no cabe ninguna, se sigue mirando con la siguiente acción de la racha.
        if (best === null) continue;
        relieve(best.id, best.k);
        i = best.k;
        start = i + 1;
    }
    return relieved;
}
