// Plan de modos — qué momentos de la canción cambian las reglas del cuerpo, y con qué modo (Ola 6).
//
// Un modo de movimiento no es un obstáculo más: es un MOMENTO del nivel, y se
// decide con la canción antes de colocar ninguna acción, como las marchas.
//
// Ola 6a los ponía donde volvía el estribillo, hasta tres veces. Jugado, se sentía
// repetitivo. Desde la Ola 6b el plan es un REPARTO:
//
//   1. Cada tramo tiene un carácter (songCharacter.js): cuánto contrasta con el
//      resto de la canción, cuánto sube o se vacía al llegar, y si suena pasivo,
//      épico, sostenido o a golpes.
//   2. Cada modo declara con qué carácter encaja (MODE_CASTING): la antigravedad,
//      que se juega a golpes, con los tramos rítmicos y épicos; el vuelo, que se
//      juega manteniendo, con los pasajes sostenidos y pasivos. Los dos piden
//      contraste: un modo aparece donde la canción hace algo distinto (o llega
//      de golpe: una llegada que revienta es de antigravedad, una que se vacía,
//      de vuelo).
//   3. Solo entran los encajes claros (`minScore`, `minContrast`). Una canción
//      que suena igual de principio a fin puede no tener ningún momento: cada
//      canción es un mundo, y así cada nivel se siente distinto.
//   4. Cada modo, como mucho UNA vez por nivel: es un evento, no una rutina. La
//      dificultad decide cuántos momentos caben según la duración (`moments`) y
//      qué modos existen (Fácil solo antigravedad, Normal+ también vuelo; en
//      Difícil y Extremo el clímax puede ser uno). La embestida (T13) la tienen
//      todas, Relajado incluido, y siempre puede ser el clímax: es la única que no
//      pide aprender otra física, solo tocar el ritmo.
//   5. Entre todas las combinaciones posibles se elige la de mejor encaje total.
//
// Cuánto dura (tras el playtest de la 6b): lo que dura su pasaje. Un modo entra
// donde la canción cambia y SALE donde vuelve a cambiar: es siempre un tramo del
// arco entero, y las fronteras de los tramos son cambios de la música
// (songChanges.js). Antes el momento se cortaba en frases de 4 compases desde su
// inicio hasta 24 s, y se jugó así: el vuelo de Dawn of Faith acababa a las 1:42
// y la antigravedad de Time a las 1:30 con la canción sonando igual ("termina,
// pero no suena distinto"). Un pasaje de más de 40 s (lo que dura como mucho un
// clímax) no es un momento: es media canción.
//
// Un modo con `finale` puede además quedarse con el tramo con el que TERMINA la
// canción (sin portal de salida: `open`): en una canción de 40 s el clímax es el final,
// y acabar a lomos del mamut es un final. Los demás necesitan volver al suelo.
//
// Un modo con `chains` puede entrar en el clímax directamente desde otro, por el mismo
// portal y sin volver a correr: se cae del túnel, o del techo, al lomo del mamut. Es la
// forma más corriente de una canción (el puente y, sin respirar, el último estribillo):
// con el hueco de siempre entre dos momentos, el uno le quitaba el sitio al otro.
//
// Cómo se entra y se sale: por un portal en la anacrusa del primer compás (el
// mismo instante que un acelerón, `pickupTime`), nunca encima de una acción. Antes
// del portal la última acción deja pasar su obstáculo; después el Dino tiene
// tiempo de asentarse (`settleS` de cada modo), y como cada modo aparece una sola
// vez, sus primeras acciones siempre esperan y van espaciadas: se estrena.
//
// Función pura: mismo arco + misma dificultad ⇒ mismo plan.

import { MOVEMENT_MODES } from '../systems/modes/index.js';
import { OBSTACLE_KIND } from '../config.js';
import { actionLeadS } from '../systems/physics.js';
import { pickupTime } from './speedPlan.js';
import { describeSegments } from './songCharacter.js';
import { echoFit } from './echoCharter.js';

/**
 * Reglas del plan de modos. Cambiar cualquiera altera los charts: sube
 * `CHARTER_VERSION` en chartFormat.js al hacerlo.
 */
export const MODE_RULES = Object.freeze({
    /** Un momento (un tramo entero) dura entre esto y esto (segundos); el máximo, el de un clímax (songArc.js). */
    minS: 10,
    maxS: 40,
    /** Ningún modo antes de este segundo ni de esta fracción de la canción. */
    minStartS: 24,
    minStartFraction: 0.2,
    /**
     * Segundos corriendo como mínimo entre dos momentos (menos los que se encadenan). 10 y no 12: en Dawn of
     * Faith, entre el vuelo del break y la antigravedad del clímax suena la
     * vuelta del bajo (11.1 s), un tramo entero corriendo.
     */
    minGapS: 10,
    /** …y si uno de los dos es un duelo: mientras llama el gigante ya se descansa. */
    minGapEchoS: 8.5,
    /**
     * Lo que suma un modo raro (`MODE_CASTING.rare`) donde le va que ni pintado y ningún
     * otro tiene un momento: hay pocas canciones que den para él, y los demás tienen dónde
     * salir en casi todas.
     */
    rareBonus: 0.4,
    /** Encaje mínimo de un modo con un tramo… */
    minScore: 0.5,
    /**
     * …y cuánto tiene que ser un momento para ese modo (`MODE_CASTING.event`):
     * sin algo distinto que jugar, no hay momento. El clímax ya es un momento
     * único de la canción y pide menos (medido en los oficiales: con 0.28 para
     * todos, un estribillo que vuelve se llevaba el modo antes que el puente de
     * la misma canción).
     */
    minContrast: 0.4,
    climaxMinContrast: 0.28,
    /**
     * Al repartir, el clímax (donde la dificultad lo permite) cuenta este encaje
     * de más: es el momento más intenso de la canción. Sin esto, en Dawn of
     * Faith la antigravedad se iba al tramo de después del clímax por 0.006 de
     * encaje, con una entrada que apenas cambia el sonido. Un modo puede traer el
     * suyo (`MODE_CASTING.climaxBonus`).
     */
    climaxBonus: 0.1,
    /**
     * Y un reparto que estrena un modo en la primera mitad de la canción, este de
     * más (una vez, no por cada momento). T11.2: quien prueba el juego se va sin haber
     * visto ninguno. Es un desempate entre tramos que encajan casi igual, no un motivo
     * para irse a uno peor: con 0.2, el vuelo de What's Up Danger dejaba la calma de
     * 2:12 (0.62), donde el playtest de la 6b lo puso, por el tramo de 1:31 (0.52).
     */
    earlyBonus: 0.06,
    /** Golpes o pulsos jugables mínimos en el tramo (en el pulso, con la música sonando). */
    minPlayableSlots: 8,
    /**
     * Antes de un portal, la última acción del modo que termina deja al menos su
     * adelanto más esto: su obstáculo ya ha pasado cuando cambian las reglas.
     * Medido: bastan 0.20-0.29 s en total (tests/js/modes.test.mjs).
     */
    exitClearS: 0.25,
    /** Estreno de un modo: su primera acción, tantos beats tras el portal… */
    introBeats: 2,
    /** …y sus primeras acciones, en el pulso y separadas al menos esto. */
    introActions: 2,
    introGapS: 1.1,
});

/**
 * Con qué carácter encaja cada modo (songCharacter.js). Añadir un modo = una
 * entrada aquí además de la de systems/modes/.
 *
 *   event(c)      Cuánto es un momento el tramo PARA ESTE MODO [0,1]: cuánto se
 *                 aparta de lo típico de la canción, o cuánto cambia al llegar
 *                 si llega hacia el carácter del modo. Tras el playtest de la 6b:
 *                 el final de What's Up Danger entra con un golpe que es lo más
 *                 intenso del tema pero suena como sus estrofas fuertes
 *                 (contraste con lo típico 0.30), y el modo se lo llevaba un
 *                 tramo menor. Una llegada que revienta hacia lo más intenso es
 *                 un momento de antigravedad; una que se vacía hacia la calma,
 *                 de vuelo. Una estrofa normal tras un estribillo también baja,
 *                 pero a lo típico: no es un momento (de ahí epic y passive).
 *   affinity(c)   Encaje [0,1] con un tramo de carácter `c`.
 *   minDensity    Densidad de golpes mínima respecto a la típica (un modo que se
 *                 juega a golpes no cabe en un pasaje casi sin golpes).
 *   finale        ¿Puede terminar con la canción? (Ver arriba.)
 *   chains        ¿Puede entrar en el clímax desde otro modo, sin correr en medio?
 *   climaxBonus   El suyo en vez de `MODE_RULES.climaxBonus`.
 *   offbeatFrom   Un contratiempo con un golpe de al menos esto se juega aunque no sea una
 *                 síncopa (si la dificultad ya tiene contratiempos).
 *   plainDebut    Sus primeras acciones (`introActions`) no llevan acento.
 *   plainRounds   …ni las de sus primeras rondas, si se juega por rondas.
 *   riff          Mide `c.riff` en el tramo: cuánto se repite su ritmo de una frase a otra.
 *   rare(c)       ¿Es de los pocos sitios donde este modo encaja del todo? (`rareBonus`)
 *   maxS          Lo más que dura, si es menos que `MODE_RULES.maxS`.
 *   ownCharter    Sus acciones las pone su propio charter: el de correr no entra en el tramo.
 *   moreApm       Acciones por minuto de más que corriendo: sin saltos de por medio, los
 *                 golpes que al correr hay que callar se tocan. Suma, y no multiplica: a
 *                 las dificultades bajas es a las que más golpes les callaba el salto.
 */
export const MODE_CASTING = Object.freeze({
    flip: Object.freeze({
        event: (c) => Math.max(c.contrast, c.rises ? c.arrival * c.epic : 0),
        affinity: (c) => 0.45 * MODE_CASTING.flip.event(c) + 0.3 * c.rhythmic + 0.25 * c.epic,
        minDensity: 0.35,
    }),
    fly: Object.freeze({
        event: (c) => Math.max(c.contrast, c.rises ? 0 : c.arrival * c.passive),
        affinity: (c) => 0.45 * MODE_CASTING.fly.event(c) + 0.4 * c.sustain + 0.15 * Math.max(c.passive, 0.6 * c.epic),
        minDensity: 0,
    }),
    // El mamut pide lo que se golpea, y grande: el ritmo manda sobre el contraste. Un
    // tramo épico y a golpes ya es su momento aunque la canción venga sonando fuerte.
    charge: Object.freeze({
        event: (c) => Math.max(c.contrast, c.rises ? c.arrival * c.epic : 0, c.epic * c.rhythmic),
        affinity: (c) => 0.3 * MODE_CASTING.charge.event(c) + 0.45 * c.rhythmic + 0.25 * c.epic,
        minDensity: 0.35,
        finale: true,
        chains: true,
        // Todas las dificultades lo tienen y todas pueden darle el clímax: si otro modo
        // encaja casi igual, el clímax es para el otro (en Dawn of Faith, la antigravedad
        // donde se jugó en la 6b). Que no todas las canciones acaben en mamut.
        climaxBonus: 0.05,
        moreApm: 40,
        offbeatFrom: 0.4,
        plainDebut: true,
    }),
    // El duelo pide una conversación: un ritmo que la canción toca y vuelve a tocar igual.
    // No pide contraste ni fuerza, así que da un momento a las estrofas con groove, donde
    // los otros modos no tenían nada que hacer. Nunca es el clímax: la mitad es escuchar.
    echo: Object.freeze({
        event: (c) => (c.riff ?? 0) * c.rhythmic,
        affinity: (c) => 0.4 * (c.riff ?? 0) + 0.2 * c.rhythmic + 0.12 * (1 - c.epic),
        minDensity: 0.35,
        // Todas las parejas de frases repiten el ritmo, y es un ritmo de verdad.
        rare: (c) => c.riff >= 0.95 && c.rhythmic >= 0.8,
        riff: true,
        maxS: 30,
        ownCharter: true,
        plainDebut: true,
        plainRounds: 2,
    }),
});

/**
 * @typedef {Object} ModeSpan
 * @property {string} mode
 * @property {number} bar0     Primer compás del modo.
 * @property {number} bar1     Primer compás de vuelta a correr.
 * @property {number} tIn      Portal de entrada (anacrusa de bar0).
 * @property {number} tOut     Portal de salida (anacrusa de bar1).
 * @property {number} at       Primer tiempo de bar0.
 * @property {boolean} open    Termina con la canción: sin portal de salida.
 * @property {boolean} first   Primera vez que aparece este modo en la canción (siempre, desde la Ola 6b).
 * @property {number} score    Encaje del modo con el tramo.
 * @property {number} segment  Tramo del arco.
 * @property {import('./songCharacter.js').SegmentCharacter} character
 * @property {number} [margin] Holgura del túnel (vuelo); la pone el charter.
 */

/**
 * Cuántos momentos caben en una canción de `durationSec` con una dificultad.
 * @param {{ moments?: number[] }} profile  `moments[k]` = duración mínima para k+1 momentos.
 */
export function momentBudget(profile, durationSec) {
    const thresholds = profile.moments ?? [];
    let n = 0;
    for (const minS of thresholds) if (durationSec >= minS) n++;
    return n;
}

/**
 * @param {object} p
 * @param {ReturnType<import('./songArc.js').buildSongArc>} p.arc
 * @param {ReturnType<import('./musicModel.js').buildMusicModel>} p.model
 * @param {{ modes?: Record<string, { climax: boolean }>, moments?: number[] }} p.profile
 * @param {number} p.tMax  Última acción posible del nivel.
 * @returns {ModeSpan[]}  En orden temporal.
 */
export function planModes({ arc, model, profile, tMax, only = null }) {
    const R = MODE_RULES;
    const budget = momentBudget(profile, model.durationSec);
    const allowed = Object.entries(profile.modes ?? {}).filter(([id]) => MOVEMENT_MODES[id] !== undefined && MODE_CASTING[id] !== undefined && (only === null || only.includes(id)));
    if (budget <= 0 || allowed.length === 0 || arc.segments.length === 0 || model.bars.length === 0) return [];

    const characters = describeSegments(model, arc);
    const from = Math.max(R.minStartS, model.durationSec * R.minStartFraction);
    // Un tramo empieza donde la canción cambia, salvo cuando songArc.js recorta
    // un clímax largo por una frase en la que no cambia nada. Un modo entra en un
    // cambio, y sale en un cambio o en el borde del clímax, donde el nivel
    // también cambia (la velocidad sube o se suelta).
    const changesAt = (bar) => arc.changes?.at(bar) != null;

    const candidates = [];
    /** ¿Es un tramo en el que los demás modos no tienen nada que hacer? */
    const free = (modeId, c) => allowed.every(([id]) => id === modeId || MODE_CASTING[id].event(c) < R.minContrast || MODE_CASTING[id].affinity(c) < R.minScore);
    const listens = allowed.some(([id]) => MODE_CASTING[id].riff === true);
    for (const seg of arc.segments) {
        const c = listens ? { ...characters[seg.index], riff: round3(echoFit(model, seg).fit) } : characters[seg.index];
        if (seg.index === 0 || seg.level < 1 || seg.t0 < from - 1e-6) continue;
        const next = arc.segments[seg.index + 1];
        if (!changesAt(seg.bar0) || (next !== undefined && !changesAt(next.bar0) && !seg.climax && !next.climax)) continue;
        const span = spanOf(model, seg, tMax);
        if (span === null || playableSlots(model, span) < R.minPlayableSlots) continue;
        for (const [modeId, rule] of allowed) {
            const cast = MODE_CASTING[modeId];
            if (span.open && cast.finale !== true) continue;
            if (cast.maxS !== undefined && seg.t1 - seg.t0 > cast.maxS) continue;
            if (seg.climax && !rule.climax) continue;
            if (cast.event(c) < (seg.climax ? R.climaxMinContrast : R.minContrast)) continue;
            if (c.density < cast.minDensity) continue;
            const score = round3(cast.affinity(c));
            if (score < R.minScore) continue;
            const weight = score + (seg.climax ? (cast.climaxBonus ?? R.climaxBonus) : 0) + (cast.rare?.(c) === true && free(modeId, c) ? R.rareBonus : 0);
            candidates.push({ mode: modeId, segment: seg.index, climax: seg.climax === true, character: c, score, weight, ...span });
        }
    }

    const best = bestCombination(candidates, budget, model.durationSec / 2);
    const bars = model.bars;
    return best
        .sort((a, b) => a.bar0 - b.bar0)
        .map((c) => ({
            mode: c.mode,
            bar0: c.bar0,
            bar1: c.bar1,
            tIn: round3(c.tIn),
            tOut: round3(c.tOut),
            open: c.open,
            at: round3(bars[c.bar0].t0),
            first: true,
            score: c.score,
            segment: c.segment,
            character: c.character,
        }));
}

/**
 * Lo que se corre, como poco, entre dos momentos. Con un duelo por medio no se encadena nada
 * (T23): el gigante se despide cantando, y el mamut llegaba con él aún en pantalla.
 *
 * @param {{ mode: string }} first
 * @param {{ mode: string, climax: boolean }} second
 */
export function minGapBetween(first, second) {
    if (first.mode === 'echo' || second.mode === 'echo') return MODE_RULES.minGapEchoS;
    return second.climax && MODE_CASTING[second.mode].chains === true ? 0 : MODE_RULES.minGapS;
}

/**
 * La combinación de mejor encaje total (el del clímax, con `climaxBonus`; si alguno
 * empieza antes de `halfS`, con `earlyBonus`): como
 * mucho `budget` momentos, cada modo una vez y separados `minGapS` (salvo `chains`). Pocos
 * candidatos (≤ 2 por tramo): basta con probar las combinaciones. A igual
 * encaje, la que empieza antes.
 */
function bestCombination(candidates, budget, halfS) {
    const R = MODE_RULES;
    let best = [];
    let bestScore = 0;
    const clash = (a, b) => {
        if (a.mode === b.mode) return true;
        const [first, second] = a.tIn <= b.tIn ? [a, b] : [b, a];
        return second.tIn < first.tOut + minGapBetween(first, second) - 1e-6;
    };
    const visit = (start, chosen, sum) => {
        const total = sum + (chosen.some((c) => c.tIn < halfS) ? R.earlyBonus : 0);
        if (total > bestScore + 1e-9 || (Math.abs(total - bestScore) < 1e-9 && chosen.length > 0 && earlier(chosen, best))) {
            best = chosen.slice();
            bestScore = total;
        }
        if (chosen.length >= budget) return;
        for (let i = start; i < candidates.length; i++) {
            const c = candidates[i];
            if (chosen.some((o) => clash(o, c))) continue;
            chosen.push(c);
            visit(i + 1, chosen, sum + c.weight);
            chosen.pop();
        }
    };
    visit(0, [], 0);
    return best;
}

function earlier(a, b) {
    const ta = Math.min(...a.map((c) => c.tIn));
    const tb = b.length > 0 ? Math.min(...b.map((c) => c.tIn)) : Infinity;
    return ta < tb;
}

/**
 * El momento es el tramo entero: entra con él (un cambio de la canción) y sale
 * con él (el siguiente), por portales en sus anacrusas. Un tramo de menos de
 * `minS` o de más de `maxS`, o que termina después de la última acción del nivel, no
 * es un momento. El que termina con la canción lo es solo para un modo con `finale`.
 */
function spanOf(model, seg, tMax) {
    const R = MODE_RULES;
    const bars = model.bars;
    const open = seg.bar1 >= bars.length;
    const dur = (open ? model.durationSec : bars[seg.bar1].t0) - bars[seg.bar0].t0;
    if (dur < R.minS - 1e-6 || dur > R.maxS + 1e-6) return null;
    const tOut = open ? model.durationSec : pickupTime(model, seg.bar1);
    if (!open && tOut > tMax) return null;
    return { bar0: seg.bar0, bar1: seg.bar1, tIn: pickupTime(model, seg.bar0), tOut, open };
}

/** Huecos del pulso con la música sonando (donde puede ir una acción de cualquier modo). */
function playableSlots(model, span) {
    let n = 0;
    for (let b = span.bar0; b < span.bar1; b++) {
        for (const slot of model.bars[b].slots) {
            if (slot.onBeat && (slot.strength >= 0.2 || model.energyMean(slot.t - 0.3, slot.t + 0.3) >= 0.06)) n++;
        }
    }
    return n;
}

/** ¿Entra otro modo por el mismo portal por el que sale este? */
const chained = (plan, span) => plan.some((s) => s !== span && Math.abs(s.tIn - span.tOut) < 1e-6);

/** Eventos `mode` del chart para un plan: entrada (con la holgura del túnel si la hay) y, si ni termina con la canción ni se encadena, vuelta a correr. */
export function modeEvents(plan) {
    const out = [];
    for (const span of plan) {
        const enter = { t: span.tIn, type: 'mode', mode: span.mode };
        if (Number.isFinite(span.margin)) enter.margin = span.margin;
        out.push(enter);
        if (!span.open && !chained(plan, span)) out.push({ t: span.tOut, type: 'mode', mode: 'run' });
    }
    return out;
}

/**
 * Lo que el charter pregunta al colocar cada acción: en qué modo cae y si el
 * instante respeta los portales.
 *
 * @param {ModeSpan[]} plan
 * @param {number} beatPeriodS
 */
export function createModeGuide(plan, beatPeriodS) {
    const R = MODE_RULES;
    const beat = beatPeriodS > 0 ? beatPeriodS : 0.5;

    // Adelanto máximo de los obstáculos de cada modo: lo que su última acción
    // necesita antes de que cambien las reglas.
    const maxLead = {};
    for (const def of Object.values(OBSTACLE_KIND)) {
        const mode = def.mode ?? 'run';
        maxLead[mode] = Math.max(maxLead[mode] ?? 0, actionLeadS(def));
    }
    const portals = [];
    for (const span of plan) {
        const before = plan.find((s) => s !== span && Math.abs(s.tOut - span.tIn) < 1e-6);
        portals.push({ t: span.tIn, from: before?.mode ?? 'run', to: span.mode, span, entering: true });
        if (!span.open && !chained(plan, span)) portals.push({ t: span.tOut, from: span.mode, to: 'run', span, entering: false });
    }

    const spanAt = (t) => plan.find((s) => t >= s.tIn && t < s.tOut) ?? null;
    // Un modo sin obstáculos en el registro (el vuelo: sus muros son el túnel) no
    // recibe acciones del charter de correr; lo juega su propio charter.
    // El del duelo sí los tiene, y también los pone el suyo (echoCharter.js).
    const freeSpans = plan.filter((s) => maxLead[s.mode] === undefined || MODE_CASTING[s.mode]?.ownCharter === true);

    return {
        plan,
        constant: plan.length === 0,
        freeSpans,

        /** Modo que rige en `t`. */
        modeAt(t) {
            return spanAt(t)?.mode ?? 'run';
        },

        /** Tramo de modo que contiene `t`, o null si se corre. */
        spanAt,

        /**
         * ¿Puede ir una acción en `t`? Lejos de los portales siempre. Cerca: la del
         * modo que termina deja pasar su obstáculo, la del que empieza espera a
         * que el Dino se asiente (y, en el estreno del modo, un par de beats más).
         */
        allows(t) {
            for (const s of freeSpans) if (t >= s.tIn && t < s.tOut) return false;
            for (const p of portals) {
                if (t < p.t) {
                    if (p.t - t < (maxLead[p.from] ?? 0) + R.exitClearS - 1e-9) return false;
                } else {
                    let settle = MOVEMENT_MODES[p.to].settleS;
                    if (p.entering && p.span.first) settle = Math.max(settle, R.introBeats * beat - 0.02);
                    if (t - p.t < settle - 1e-9) return false;
                }
            }
            return true;
        },
    };
}

function round3(v) {
    return Math.round(v * 1000) / 1000;
}
