// Reloj del cielo (T01, doc 11 §2.1): qué hora del día es en cada instante
// de la canción. EL CIELO CUENTA LA CANCIÓN.
//
// En una canción típica el día cubre la intro, las estrofas y los estribillos;
// el atardecer cae en la sección que prepara el final (la calma antes de la
// noche); la noche de neón es el clímax, y el amanecer, la resolución. Así que el
// plan se ancla a la estructura que el charter ya escribe en el chart (eventos
// `section` con `level` y `climax`), igual que speedCues.js deriva las marchas de
// `world.speedChanges`: sin campos nuevos en el chart, sin tocar el charter.
//
// TODO NIVEL CUENTA EL CICLO ENTERO MIENTRAS SE JUEGA: empieza de día y acaba
// amaneciendo, dure lo que dure (playtest de dic 2026). Antes las canciones cortas se
// quedaban en el atardecer y el cielo corría hasta el alba con el nivel ya superado:
// parecía un fallo, y lo que pasa de noche (el barco fantasma de los Mares piratas) solo
// se veía entonces. Al ganar, el cielo ya no corre: se va parando.
//
// La hora es continua (5:00 del día siguiente = 29) y lineal a trozos entre
// anclas: nunca retrocede. Puro y sin Pixi.

import { phaseOfHour } from './skyModel.js';
import { placeStory, songOutline } from './stories/index.js';

/**
 * Horas del viaje. Las del ocaso y el alba se miden con la cordillera delante:
 * el sol asoma sobre las crestas hasta ~18:25 y a las 18:50 ya se ha hundido.
 */
export const SKY_HOURS = Object.freeze({
    /** Nunca se empieza antes: un día largo empieza temprano, pero no de mañana. */
    dayStartMin: 13,
    /** Empieza la tarde dorada: arranca el atardecer. */
    golden: 17.25,
    /** El sol ya se ha hundido tras las montañas. */
    sunDown: 18.85,
    /** Noche cerrada: estrellas fuera. Cae con el drop del clímax. */
    nightfall: 19.5,
    /** Primera luz (5:00 del día siguiente). */
    firstLight: 29,
    /** El sol asoma sobre las crestas (6:36): así acaba todo nivel. */
    sunrise: 30.6,
});

/**
 * Reglas del reparto. Tabla congelada: se retoca con HMR tras un playtest.
 *
 *   longS                     Desde esta duración un nivel es largo: su atardecer no
 *   minDayS / minDayFraction  empieza antes de 1:00 ni del 35 % (petición del user:
 *                             nada "dentro del minuto 1"). En uno más corto manda que
 *                             quepa el ciclo: desde `shortDayFraction`.
 *   eveningTargetS            Lo que dura el atardecer ideal (hora dorada, ocaso y
 *   eveningTargetFraction     hora azul), con ese tope en los cortos: empieza en el
 *                             límite de sección más cercano a `noche − eso`.
 *   eveningMinS / …Fraction   Un atardecer más corto se vería a trompicones.
 *   noClimaxFraction          Sin clímax, la noche cae cerca de esta parte del nivel.
 *   nightRateMax              Horas de cielo por segundo, como mucho, de la noche al
 *                             alba: la noche cae en el clímax si desde ahí se llega al
 *                             amanecer sin pasar de esto; si no, en el límite de sección
 *                             anterior más cercano.
 *   nightMaxFraction          …y en un clip muy corto, la noche y el alba no ocupan más
 *                             que esta parte.
 *   dawnMinS / dawnMaxS       El amanecer ocupa la última sección si deja 8-26 s…
 *   dawnFraction, dawnFallbackS   …si no, esta parte del nivel (nunca más de 20 s).
 *   dayNominalS               Un día de 120 s va de las 14:30 a la tarde dorada: el sol
 *                             baja siempre al mismo ritmo, y un nivel con un día más
 *                             corto empieza más tarde…
 *   dayMinHours               …pero siempre de día claro.
 *   settle*                   Tras superar el nivel el cielo sigue AL PASO QUE LLEVABA
 *                             y se para en estos segundos, o antes si ya ha avanzado
 *                             `settleHours` (en una historia, los que necesite para
 *                             llegar a su hora, con tope).
 */
export const SKY_RULES = Object.freeze({
    longS: 110,
    minDayS: 60,
    minDayFraction: 0.35,
    shortDayFraction: 0.14,
    eveningTargetS: 36,
    eveningTargetFraction: 0.26,
    eveningMinS: 20,
    eveningMinFraction: 0.16,
    noClimaxFraction: 0.6,
    nightRateMax: 0.65,
    nightMaxFraction: 0.55,
    dawnMinS: 8,
    dawnMaxS: 26,
    dawnFraction: 0.13,
    dawnFallbackS: 20,
    dayNominalS: 120,
    dayMinHours: 1.7,
    settleS: 7,
    settleHours: 0.6,
    settleMaxS: 40,
});

/**
 * Ciclos: cómo corre el cielo en una escena. `journey` es el viaje de la tarde
 * al amanecer anclado a la canción; `fixed` deja el cielo quieto a una hora. Añadir un
 * ciclo es una entrada aquí y su planificador en `planSky`. (La ciudad tuvo el suyo, una
 * noche entera: jugado, era Blade Runner y no una ciudad. T12.8.)
 *
 * Una historia de autor (T02.6) trae su propio ciclo: `{ kind: 'story', story }`
 * (registry.sceneCycle), con las horas de sus momentos (stories/).
 */
export const SKY_CYCLES = Object.freeze({
    journey: Object.freeze({ kind: 'journey', rules: SKY_RULES, hours: SKY_HOURS }),
    /**
     * La noche que cayó la Gran Roca (T12.5): el mismo viaje, pero la noche cae con el
     * clímax aunque quede poca canción. La Roca cae con ella, y correr esos segundos
     * hasta el alba es de lo que va el nivel. (Su luna y sus estrellas casi no se mueven:
     * registry.js.)
     *
     * CAE CUANDO SE LA PUEDE MIRAR (`openView`, T12.10): si el clímax pilla al Dino dentro
     * de un túnel, cae en el cambio de la canción más cercano con la vista libre. Y su
     * alba es corta: después de eso no vuelve a hacer un buen día.
     */
    rockfall: Object.freeze({
        kind: 'journey',
        rules: Object.freeze({
            ...SKY_RULES, nightRateMax: 0.92, dawnMinS: 6, dawnMaxS: 14, dawnFraction: 0.06, dawnFallbackS: 11,
            openView: Object.freeze({ beforeS: 6, afterS: 4.5 }),
        }),
        hours: SKY_HOURS,
    }),
});

/**
 * Los modos que tapan el cielo: un pasillo con techo o un gigante delante. En los demás se
 * ve entero; corriendo, además, hay ojos para mirarlo.
 */
export const COVERED_BY = Object.freeze(['flip', 'fly', 'echo']);

/**
 * El momento más cercano a `target` en el que se puede mirar el cielo: con la vista libre
 * desde `beforeS` antes hasta `afterS` después y, si puede ser, corriendo hasta entonces.
 *
 * @param {readonly [number, number]} window  Entre qué instantes puede caer.
 * @param {ReadonlyArray<number>} moments  Los cambios de la canción que hay entre ellos.
 * @param {ReadonlyArray<{ t: number, mode: string }>} modes
 * @returns {number | null}
 */
function viewAt(target, [soonest, latest], moments, modes, { beforeS, afterS }) {
    const changes = [{ t: 0, mode: 'run' }, ...[...modes].sort((a, b) => a.t - b.t)];
    const free = (from, to, ok) => changes.every((c, i) => (changes[i + 1]?.t ?? Infinity) <= from || c.t >= to || ok(c.mode));
    const open = (mode) => !COVERED_BY.includes(mode);
    // Si ningún cambio de la canción cae a cielo abierto, justo al salir de un túnel o antes de entrar.
    const edges = changes.flatMap((c) => [c.t + beforeS, c.t - afterS]).filter((t) => t >= soonest && t <= latest);
    const seen = (list) => list.filter((t) => free(t - beforeS, t + afterS, open));
    return nearest(seen(moments).filter((t) => free(t - beforeS, t, (mode) => mode === 'run')), target) ?? nearest(seen(moments), target) ?? nearest(seen(edges), target);
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** El valor de `list` más cercano a `target` (el más tardío si empatan), o null. */
function nearest(list, target) {
    let best = null;
    for (const v of list) {
        if (best === null || Math.abs(v - target) <= Math.abs(best - target)) best = v;
    }
    return best;
}

/**
 * Plan del cielo de un nivel.
 *
 * @param {{ sections?: Array<{ t: number, level?: number, climax?: boolean }>, fx?: Array<{ t: number, fx: string }>, modes?: Array<{ t: number, mode: string }>, durationSec: number }} input
 *   Los eventos `section`, `fx` y `mode` del chart (las historias leen también los drops).
 * @param {{ kind: 'journey', rules: typeof SKY_RULES, hours: typeof SKY_HOURS } | { kind: 'fixed', hour: number } | { kind: 'story', story: object }} [cycle]
 */
export function planSky({ sections = [], fx = [], modes = [], durationSec }, cycle = SKY_CYCLES.journey) {
    const D = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 1;
    if (cycle.kind === 'fixed') {
        return buildPlan(D, [{ t: 0, hour: cycle.hour }, { t: D, hour: cycle.hour }], {}, null);
    }
    if (cycle.kind === 'story') return planStory(D, { sections, fx, durationSec: D }, cycle.story);
    const R = cycle.rules;
    const H = cycle.hours;
    const secs = sections
        .filter((s) => s && Number.isFinite(s.t) && s.t >= 0 && s.t < D)
        .sort((a, b) => a.t - b.t);
    const bounds = secs.map((s) => s.t).filter((t) => t > 0.5 && t < D - 0.5);
    const ci = secs.findIndex((s) => s.climax === true);
    const climax = ci >= 0 ? { start: secs[ci].t, end: ci + 1 < secs.length ? secs[ci + 1].t : D } : null;
    const long = D >= R.longS;

    // ---------- La noche: con el clímax, si desde ahí se llega al alba ----------
    const eveningFrom = long ? Math.max(R.minDayS, R.minDayFraction * D) : R.shortDayFraction * D;
    const eveningMin = long ? R.eveningMinS : Math.min(R.eveningMinS, Math.max(5, R.eveningMinFraction * D));
    const lastS = Math.min((H.sunrise - H.nightfall) / R.nightRateMax, R.nightMaxFraction * D);
    const drop = climax?.start ?? R.noClimaxFraction * D;
    const [soonest, latest] = [eveningFrom + eveningMin, D - lastS];
    const moments = [...bounds, ...fx.map((f) => f.t), drop].filter((t) => t >= soonest && t <= latest);
    const nightfall = (R.openView && viewAt(drop, [soonest, latest], moments, modes, R.openView)) ?? placeAt(drop, soonest, latest, bounds);

    // ---------- El atardecer que la prepara ----------
    const eveningTo = nightfall - eveningMin;
    const target = nightfall - Math.min(R.eveningTargetS, R.eveningTargetFraction * D);
    const eveningStart = nearest(bounds.filter((b) => b >= eveningFrom && b <= eveningTo), target) ?? clamp(target, eveningFrom, eveningTo);
    const dayHours = Math.max(eveningStart * (H.golden - 14.5) / R.dayNominalS, R.dayMinHours);

    const dawnStart = placeDawn(D, bounds, { t: nightfall, hour: H.nightfall }, climax, R.nightRateMax, R, H);
    return buildPlan(D, [
        { t: 0, hour: Math.max(H.dayStartMin, H.golden - dayHours) },
        { t: eveningStart, hour: H.golden },
        { t: nightfall, hour: H.nightfall },
        { t: dawnStart, hour: H.firstLight },
        { t: D, hour: H.sunrise },
    ], { eveningStart, nightfall, dawnStart }, { R, H });
}

/**
 * Coloca un momento: en su sitio si cabe entre `from` y `to`; si no, en el límite de
 * sección más cercano de los que caben (cae con la música), o en el borde.
 */
function placeAt(target, from, to, bounds) {
    if (target >= from && target <= to) return target;
    return nearest(bounds.filter((b) => b >= from && b <= to), target) ?? clamp(target, from, Math.max(from, to));
}

/**
 * Cuándo empieza a clarear: en la última sección si es un buen amanecer (y no corta el
 * clímax), o en la última parte del nivel; nunca tan pronto que la noche tenga que correr
 * más de `rate` horas por segundo (o lo que haga falta para que quepa).
 *
 * @param {number} D
 * @param {number[]} bounds
 * @param {{ t: number, hour: number }} deep   Lo más hondo de la noche: desde ahí se va al alba.
 * @param {{ start: number, end: number } | null} climax
 */
function placeDawn(D, bounds, deep, climax, rate, R, H) {
    const pace = Math.max(rate, (H.sunrise - deep.hour) / (D - deep.t));
    const earliest = deep.t + (H.firstLight - deep.hour) / pace;
    const after = climax !== null && climax.end < D ? Math.max(earliest, climax.end) : earliest;
    const candidates = bounds.filter((b) => b >= after && b !== climax?.start && D - b >= R.dawnMinS && D - b <= R.dawnMaxS);
    if (candidates.length > 0) return candidates[candidates.length - 1];
    return Math.max(earliest, D - Math.min(R.dawnFallbackS, R.dawnFraction * D));
}

/**
 * El cielo de una historia de autor (T02.6): de momento en momento de su relato,
 * a las horas que ella dice, con la cámara lenta de sus `holds`. Tras superar el
 * nivel, el cielo sigue despacio hasta su `epilogueHour`.
 *
 * @param {number} D
 * @param {{ sections: Array<object>, fx: Array<object>, durationSec: number }} input
 * @param {ReturnType<typeof import('./stories/index.js').bindStory>} story
 */
function planStory(D, input, story) {
    const placed = placeStory(story, songOutline(input));
    const at = (id) => placed.moments.find((m) => m.id === id)?.t ?? null;
    return buildPlan(
        D,
        placed.anchors,
        { eveningStart: at('touch'), nightfall: at('farewell'), dawnStart: at('dawn') },
        null,
        { story: { id: story.id, moments: placed.moments, captions: placed.captions, holds: placed.holds, callers: placed.callers, visits: placed.visits }, epilogueTo: story.epilogueHour },
    );
}

/**
 * @param {number} D
 * @param {Array<{ t: number, hour: number }>} anchors
 * @param {{ eveningStart?: number, nightfall?: number, dawnStart?: number | null }} marks
 * @param {{ R: typeof SKY_RULES, H: typeof SKY_HOURS } | null} journey
 * @param {{ story?: object, epilogueTo?: number }} [extra]  Historias (T02.6): su
 *   relato colocado en la canción y la hora a la que llega el epílogo.
 */
function buildPlan(D, anchors, marks, journey, extra = {}) {
    const pts = Object.freeze(anchors.map((a) => Object.freeze({ t: a.t, hour: a.hour })));

    function hourAt(t) {
        if (!(t > pts[0].t)) return pts[0].hour;
        for (let i = 1; i < pts.length; i++) {
            const b = pts[i];
            if (t <= b.t) {
                const a = pts[i - 1];
                return b.t > a.t ? a.hour + (b.hour - a.hour) * (t - a.t) / (b.t - a.t) : b.hour;
            }
        }
        return pts[pts.length - 1].hour;
    }

    /** Primer instante en que el cielo llega a `hour`, o null si no llega. */
    function timeAtHour(hour) {
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1];
            const b = pts[i];
            if (hour >= a.hour && hour <= b.hour && b.hour > a.hour) return a.t + (b.t - a.t) * (hour - a.hour) / (b.hour - a.hour);
        }
        return null;
    }

    /** Segundos que faltan en `t` para que sean las `hour`: negativo si ya pasó, infinito si no va a llegar. */
    function secondsUntil(hour, t) {
        if (hour <= pts[0].hour) return -Infinity;
        return (timeAtHour(hour) ?? Infinity) - t;
    }

    const events = Object.freeze({
        eveningStart: marks.eveningStart ?? null,
        sunDown: journey ? timeAtHour(journey.H.sunDown) : null,
        nightfall: marks.nightfall ?? null,
        dawnStart: marks.dawnStart ?? null,
        sunrise: journey && marks.dawnStart != null ? D : null,
    });

    return Object.freeze({
        durationSec: D,
        anchors: pts,
        events,
        /** La historia de autor colocada en la canción (momentos y rótulos), o null. */
        story: extra.story ?? null,
        hourAt,
        timeAtHour,
        secondsUntil,
        /** Fase del cielo (clave de SKY_PHASES) en el instante `t`. */
        phaseAt: (t) => phaseOfHour(hourAt(t)),
        /**
         * Tras superar el nivel: el cielo sigue AL PASO QUE LLEVABA y se va parando.
         * Nunca corre (visto bajo el panel de resultados, un fondo que se acelera parece
         * un fallo). Una historia de autor sigue hasta su última hora.
         *
         * @param {number} hour  Hora con la que acabó la partida.
         * @param {number} [t]   Y su instante de canción (al salir ganando desde la pausa).
         * @returns {{ from: number, to: number, durationS: number }}  Con `k·(2 − k)` arranca a ese paso y llega parado.
         */
        epilogue(hour, t = D) {
            const R = SKY_RULES;
            const back = Math.max(0, Math.min(t, D) - 1.5);
            const rate = (hourAt(back + 1.5) - hourAt(back)) / 1.5;
            if (!(rate > 0)) return { from: hour, to: hour, durationS: 0 };
            const left = (extra.epilogueTo ?? -Infinity) - hour;
            const durationS = left > 0 ? Math.min(R.settleMaxS, (2 * left) / rate) : Math.min(R.settleS, (2 * R.settleHours) / rate);
            return { from: hour, to: hour + (rate * durationS) / 2, durationS };
        },
    });
}
