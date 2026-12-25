// Las frases del duelo de ecos (T16): qué ritmo toca el gigante y cuándo hay que devolvérselo.
//
// Un tramo de duelo son RONDAS de dos frases iguales de largas: en la primera golpea el
// gigante (la llamada) y en la segunda llegan sus rocas (la respuesta). Lo que se pulsa
// es siempre la respuesta, y cada golpe de la respuesta tiene el suyo en la llamada, en el
// mismo sitio de la frase.
//
// EL RITMO ES DE LA CANCIÓN. No se inventa: de los golpes que suenan en las dos frases se
// escogen los más fuertes, así que lo que se oye en la llamada vuelve a oírse en la
// respuesta. Medido en once canciones (dic 2026): en los tramos con ritmo casi todas las
// parejas de compases comparten tres golpes o más; en los de cuerdas y pianos (One Day,
// Time, HOPE), ninguna. Por eso `echoFit` decide dónde puede haber duelo, y en esas no lo hay.
//
// EL LARGO DE LA FRASE sale del tempo: medio compás, uno o dos, lo que quede más cerca de
// algo que se oye de una vez y se recuerda (`idealS`).
//
// LA SUBIDA. La primera ronda va en el pulso, con pocos golpes y es de ensayo: lo que se
// escapa no mata (`rehearsal`, SHARD_SOFT). Enseña a jugar. La segunda ya mata, pero sin
// rocas duras (`MODE_CASTING.echo.plainRounds`). Las demás
// llevan cada vez más, hasta lo que pide la dificultad, y ninguna repite la anterior si la
// canción da para otra cosa: hay que escuchar cada vez.
//
// Puro: sin azar, mismo análisis ⇒ mismas frases.

export const ECHO_RULES = Object.freeze({
    /** Largo de una frase (segundos): el mínimo, el máximo y el que se busca. */
    minS: 1.35,
    maxS: 3.2,
    idealS: 2.2,
    /** Rondas mínimas de un duelo: con menos no da tiempo a entenderlo. */
    minRounds: 3,
    /** Fuerza de un golpe para tocarlo en la respuesta… */
    hit: 0.3,
    /** …y para que se diga que en la llamada también suena. */
    heard: 0.2,
    /** Golpes compartidos por las dos frases para que una pareja cuente como «se oye». */
    sharedHits: 3,
    /** Lo que pesa, al escoger, que el golpe suene también en la llamada. */
    callWeight: 0.7,
    /** Lo que suma uno fuera del pulso, si la dificultad lo toca: es lo que da gracia a un ritmo. */
    offbeatBonus: 0.18,
    /** Lo que pierde un golpe por estar en la frase anterior. */
    repeatPenalty: 0.12,
    /**
     * Lo que pasa al menos entre el último golpe del gigante y la primera respuesta: el
     * turno se tiene que notar, y quien ensaya la llamada pulsando ha de poder descansar.
     */
    turnS: 0.52,
    /** Golpes mínimos de una respuesta. */
    minHits: 2,
});

/**
 * Los golpes de una frase, por su sitio (en beats desde que empieza).
 * @returns {Map<number, import('./musicModel.js').GridSlot>}
 */
function slotsOf(model, bars, fromBeat, beats) {
    const out = new Map();
    let at = 0;
    for (const bar of bars) {
        for (const slot of [...bar.slots, ...bar.sixteenths]) {
            const pos = at + slot.pos - fromBeat;
            if (pos >= -1e-6 && pos < beats - 1e-6) out.set(Math.round(pos * 4) / 4, slot);
        }
        at += bar.beats;
    }
    return out;
}

/** Las frases posibles (en beats) de una canción, con lo que duran. */
function unitsOf(model) {
    const units = [model.meter, model.meter * 2];
    if (model.meter % 2 === 0) units.push(model.meter / 2);
    return units
        .map((beats) => ({ beats, durS: beats * model.beatPeriodS }))
        .filter((u) => u.durS >= ECHO_RULES.minS && u.durS <= ECHO_RULES.maxS);
}

/**
 * ¿Se oye un duelo en este tramo? La mejor manera de partirlo en frases y qué parte de sus
 * parejas comparten un ritmo.
 *
 * @param {ReturnType<import('./musicModel.js').buildMusicModel>} model
 * @param {{ bar0: number, bar1: number }} seg
 * @returns {{ fit: number, beats: number, rounds: number }}  `fit` [0,1]; 0 si no cabe.
 */
export function echoFit(model, seg) {
    const R = ECHO_RULES;
    const bars = model.bars.slice(seg.bar0, seg.bar1);
    // Con un compás cojo dentro (el pulso se pierde o cambia), las frases no casarían.
    if (bars.length === 0 || bars.some((b) => b.beats !== model.meter)) return { fit: 0, beats: 0, rounds: 0 };
    const total = bars.length * model.meter;
    let best = { fit: 0, beats: 0, rounds: 0 };
    let bestScore = 0;
    for (const u of unitsOf(model)) {
        const rounds = Math.floor(total / (2 * u.beats));
        if (rounds < R.minRounds) continue;
        let shared = 0;
        for (let r = 0; r < rounds; r++) {
            const call = slotsOf(model, bars, 2 * r * u.beats, u.beats);
            const answer = slotsOf(model, bars, (2 * r + 1) * u.beats, u.beats);
            let n = 0;
            for (const [pos, slot] of answer) if (slot.strength >= R.hit && (call.get(pos)?.strength ?? 0) >= R.heard) n++;
            if (n >= R.sharedHits) shared++;
        }
        const fit = shared / rounds;
        const score = fit - 0.12 * Math.abs(u.durS - R.idealS);
        if (fit > 0 && score > bestScore) {
            bestScore = score;
            best = { fit, beats: u.beats, rounds };
        }
    }
    return best;
}

/**
 * Las acciones de un tramo de duelo.
 *
 * @param {object} p
 * @param {import('./modePlan.js').ModeSpan} p.span
 * @param {ReturnType<import('./musicModel.js').buildMusicModel>} p.model
 * @param {import('./difficulty.js').DifficultyProfile} p.profile  `profile.echo`: cuántos golpes y qué juntos.
 * @param {(mechanic: string, t: number) => boolean} p.unlocked
 * @param {number} p.lastT  El último instante en que se puede pulsar: la roca pasa antes del portal.
 * @returns {{ actions: Array<object>, rounds: Array<{ callT: number, answerT: number, endT: number, hits: number }> }}
 *          Cada acción lleva `call`: el instante en que el gigante la tocó.
 */
export function chartEchoes({ span, model, profile, unlocked, lastT }) {
    const R = ECHO_RULES;
    const rule = profile.echo;
    const { beats, rounds } = echoFit(model, span);
    const out = { actions: [], rounds: [] };
    if (rule === undefined || rounds === 0) return out;
    const bars = model.bars.slice(span.bar0, span.bar1);
    const durS = beats * model.beatPeriodS;
    const beatTime = (at) => {
        const b0 = bars[0].b0;
        const whole = Math.min(model.beats.length - 1, b0 + Math.floor(at + 1e-6));
        const next = model.beats[whole + 1] ?? model.beats[whole] + model.beatPeriodS;
        return model.beats[whole] + (at - Math.floor(at + 1e-6)) * (next - model.beats[whole]);
    };

    let previous = [];
    for (let r = 0; r < rounds; r++) {
        const callBeat = 2 * r * beats;
        const answerBeat = callBeat + beats;
        const call = slotsOf(model, bars, callBeat, beats);
        const answer = slotsOf(model, bars, answerBeat, beats);
        const t0 = beatTime(answerBeat);
        const debut = r === 0;

        const playable = [...answer].filter(([, slot]) => {
            if (slot.t > lastT) return false;
            if (slot.onBeat) return true;
            if (debut) return false;
            return slot.sub === 2 ? unlocked('offbeat', slot.t) : unlocked('sixteenth', slot.t);
        });
        const loud = playable.filter(([, slot]) => slot.strength >= R.hit);
        // Donde la canción apenas golpea, el pulso (sonando) siempre cae bien.
        const pool = loud.length >= R.minHits ? loud : playable.filter(([, slot]) => slot.onBeat && model.energyMean(slot.t - 0.3, slot.t + 0.3) >= 0.06);
        if (pool.length < R.minHits) continue;

        const k = rounds > 1 ? r / (rounds - 1) : 1;
        const rate = rule.rate[0] + (rule.rate[1] - rule.rate[0]) * k;
        const target = Math.max(R.minHits, Math.min(rule.maxHits, Math.round(rate * durS)));
        const score = ([pos, slot]) => slot.strength
            + R.callWeight * Math.min(slot.strength, call.get(pos)?.strength ?? 0)
            + (slot.onBeat ? 0.1 * slot.metric : R.offbeatBonus)
            - (previous.includes(pos) ? R.repeatPenalty : 0);
        const minGap = debut ? Math.max(rule.minGapS, 0.9 * model.beatPeriodS) : rule.minGapS;
        const maxSpan = durS - R.turnS;
        let chosen = pick(pool, score, target, minGap, maxSpan);
        if (chosen.length >= R.minHits && same(chosen, previous)) {
            // La misma pregunta otra vez: sin su golpe más flojo, a ver qué otra cabe.
            const weakest = [...chosen].sort((a, b) => score(a) - score(b))[0];
            const other = pick(pool.filter((c) => c !== weakest), score, target, minGap, maxSpan);
            if (other.length >= R.minHits) chosen = other;
        }
        if (chosen.length < R.minHits) continue;
        previous = chosen.map(([pos]) => pos);

        for (const [pos, slot] of chosen) {
            const heard = call.get(pos);
            out.actions.push({
                t: slot.t,
                type: 'echo',
                slot,
                score: slot.strength,
                forced: false,
                bar: slot.bar,
                segment: span.segment,
                echo: null,
                round: out.rounds.length,
                rehearsal: out.rounds.length === 0,
                call: heard !== undefined && heard.strength >= R.heard ? heard.t : beatTime(callBeat + pos),
            });
        }
        out.rounds.push({ callT: beatTime(callBeat), answerT: t0, endT: t0 + durS, hits: chosen.length });
    }
    return out;
}

/** Los mejores golpes sin que dos queden a menos de `minGap` ni a más de `maxSpan`, en orden. */
function pick(pool, score, target, minGap, maxSpan) {
    const out = [];
    for (const c of [...pool].sort((a, b) => score(b) - score(a) || a[0] - b[0])) {
        if (out.length >= target) break;
        const fits = out.every((o) => {
            const gap = Math.abs(o[1].t - c[1].t);
            return gap >= minGap - 1e-6 && gap <= maxSpan + 1e-6;
        });
        if (fits) out.push(c);
    }
    return out.sort((a, b) => a[0] - b[0]);
}

const same = (chosen, positions) => chosen.length === positions.length && chosen.every(([pos], i) => pos === positions[i]);
