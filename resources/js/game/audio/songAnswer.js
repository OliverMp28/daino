// La canción contesta a quien la toca bien (T22.1, doc 14).
//
// Hasta el T22 cada golpe a ritmo sonaba con una nota sintetizada, afinada con la canción.
// Afinada o no, era otra melodía encima de la suya, y estorbaba. Aquí no se añade nada que
// no sea suyo:
//   - EL BRILLO. En el acto, sus agudos se abren unas décimas.
//   - EL ECO. Con racha, ese mismo golpe, recortado de la canción, vuelve medio pulso
//     después; con más racha, más veces. Vuelve solo su chasquido (los agudos): la voz y las
//     notas se quedan en su sitio, o sería otra melodía encima otra vez.
//
// Por qué el eco y no reforzar el golpe: entre que suena y se oye pasa el retraso de salida
// (40 ms con altavoces, 200 con auriculares inalámbricos), así que cuando se pulsa el golpe
// ya salió. Medio pulso después sí se llega siempre, y cae en su sitio al milisegundo.
//
// Entra después del analizador (los efectos bailan solo con la canción) y antes del volumen
// de la música: sube y baja con ella.

export const ANSWER_RULES = Object.freeze({
    /** El eco cae medio pulso después, o uno entero si medio es menos que esto. */
    minDelayS: 0.24,
    /** Cuánto dura el recorte: lo que un golpe, y nunca más de esta parte del hueco. */
    sliceS: 0.17,
    sliceShare: 0.6,
    /** Un golpe empieza un poco antes de su instante. */
    leadS: 0.006,
    /** Cuánto vuelve cada repetición, por nivel de racha (0…4). */
    repeats: Object.freeze([
        Object.freeze([]),
        Object.freeze([0.5]),
        Object.freeze([0.6, 0.25]),
        Object.freeze([0.7, 0.35]),
        Object.freeze([0.8, 0.45, 0.22]),
    ]),
    /** Al abrirse entera: el nivel superado, o el gigante que recupera su canción. */
    openRepeats: Object.freeze([0.75, 0.5, 0.32, 0.18]),
    /** Del eco solo se oye de aquí arriba, y cada vuelta llega más apagada. */
    lowHz: 1400,
    highHz: Object.freeze([9000, 6500, 4800, 3600]),
    /** El brillo: decibelios por encima de `shelfHz`, por nivel de racha, y lo que dura. */
    shelfHz: 2600,
    liftDb: Object.freeze([3, 3.5, 4, 4.5, 5]),
    liftS: 0.26,
    openDb: 6,
    openS: 1.6,
});

/** Cuándo vuelve el eco de un golpe: medio pulso, o el pulso entero en una canción muy rápida. */
export function echoDelay(beatS, rules = ANSWER_RULES) {
    return beatS / 2 >= rules.minDelayS ? beatS / 2 : beatS;
}

/**
 * Los recortes que suenan tras un golpe en `t`, si ahora la salida va por `nowT`. Lo que ya
 * no llega a tiempo no suena tarde: no suena.
 *
 * @param {{ t: number, beatS: number, repeats: readonly number[], nowT: number }} p  Instantes de canción.
 * @returns {Array<{ at: number, peak: number, highHz: number }>}
 */
export function planEcho({ t, beatS, repeats, nowT }, rules = ANSWER_RULES) {
    const delay = echoDelay(beatS, rules);
    return repeats
        .map((peak, i) => ({ at: t + delay * (i + 1), peak, highHz: rules.highHz[Math.min(i, rules.highHz.length - 1)] }))
        .filter((r) => r.at - rules.leadS > nowT);
}

/**
 * @param {BaseAudioContext} ctx
 * @returns {{ input: AudioNode, output: AudioNode, bus: GainNode, hit: Function, open: Function, stop: () => void }}
 *          La canción pasa de `input` a `output`. `bus`: por donde salen los ecos.
 */
export function createSongAnswer(ctx, rules = ANSWER_RULES) {
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = rules.shelfHz;
    shelf.gain.value = 0;
    const bus = ctx.createGain();
    /** @type {Set<AudioBufferSourceNode>} */
    const live = new Set();

    const lift = (db, lengthS) => {
        const now = ctx.currentTime;
        const from = shelf.gain.value;
        shelf.gain.cancelScheduledValues(now);
        shelf.gain.setValueAtTime(from, now);
        shelf.gain.linearRampToValueAtTime(Math.max(from, db), now + 0.012);
        shelf.gain.linearRampToValueAtTime(0, now + lengthS);
    };

    const echo = (buffer, startedAt, { t, beatS, repeats, gain }) => {
        const lengthS = Math.min(rules.sliceS, echoDelay(beatS, rules) * rules.sliceShare);
        const fromS = Math.max(0, t - rules.leadS);
        for (const r of planEcho({ t, beatS, repeats, nowT: ctx.currentTime - startedAt }, rules)) {
            const src = ctx.createBufferSource();
            const low = ctx.createBiquadFilter();
            const high = ctx.createBiquadFilter();
            const env = ctx.createGain();
            src.buffer = buffer;
            low.type = 'highpass';
            low.frequency.value = rules.lowHz;
            high.type = 'lowpass';
            high.frequency.value = r.highHz;
            const at = startedAt + r.at - rules.leadS;
            env.gain.setValueAtTime(0, at);
            env.gain.linearRampToValueAtTime(r.peak * gain, at + 0.004);
            env.gain.setValueAtTime(r.peak * gain, at + lengthS * 0.45);
            env.gain.linearRampToValueAtTime(0, at + lengthS);
            src.connect(low).connect(high).connect(env).connect(bus);
            live.add(src);
            src.onended = () => {
                live.delete(src);
                src.disconnect();
            };
            src.start(at, fromS, lengthS + 0.01);
        }
    };

    return {
        input: shelf,
        output: shelf,
        bus,
        /**
         * Un golpe a ritmo.
         * @param {AudioBuffer} buffer  La canción.
         * @param {number} startedAt    Cuándo empezó, en el reloj del contexto.
         * @param {{ t: number, beatS: number, level?: number, gain?: number }} o  `gain`: el volumen de los sonidos del juego.
         */
        hit(buffer, startedAt, { t, beatS, level = 0, gain = 1 }) {
            const k = Math.min(level, rules.repeats.length - 1);
            lift(rules.liftDb[k] * gain, rules.liftS);
            echo(buffer, startedAt, { t, beatS, repeats: rules.repeats[k], gain });
        },
        /** La canción se abre entera. */
        open(buffer, startedAt, { t, beatS, gain = 1 }) {
            lift(rules.openDb * gain, rules.openS);
            echo(buffer, startedAt, { t, beatS, repeats: rules.openRepeats, gain });
        },
        /** Nada de una partida suena en la siguiente. */
        stop() {
            for (const src of live) {
                try { src.stop(); } catch { /* aún no había empezado, o ya acabó */ }
            }
            live.clear();
            shelf.gain.cancelScheduledValues(ctx.currentTime);
            shelf.gain.setValueAtTime(0, ctx.currentTime);
        },
    };
}
