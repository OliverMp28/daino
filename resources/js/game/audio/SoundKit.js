// Los sonidos del juego (T15.2, doc 14). Hechos con osciladores y ruido, sin un solo
// archivo: no pesan y no se descargan.
//
// REGLAS
//   - Con la canción sonando no suena ni una nota que no sea suya, ni nada que se repita en
//     cada salto (T22.1): lo que contesta a quien juega bien es la propia canción
//     (audio/songAnswer.js). De aquí salen solo golpes sin altura, y donde se ve uno: un muro
//     que revienta, una piedra contra el suelo, un choque. Las notas son del principio, que
//     es mudo, y de después de chocar, con la canción ya callada (fallTune.js): si vuelve a
//     sonar una, se cortan (`quiet`).
//   - Entra DESPUÉS del analizador del espectro (audio/output.js): los efectos
//     siguen bailando con la canción y no con los saltos.
//   - Con la canción callada, más bajo (`loudness`): lo que en un estribillo acompaña, en
//     una estrofa a voz sola taparía.
//   - A tiempo. Lo que se sabe cuándo va a sonar se encarga antes, con su instante (`at`, en
//     el reloj del contexto): cae con la canción tenga el retraso que tenga la salida.
//   - Lo que sale de una pulsación no se puede encargar antes: con mucho retraso (auriculares
//     Bluetooth) no suena, porque llegaría tarde y haría sentir que se juega mal.
//
// Un sonido nuevo es una entrada de `VOICES`. `render` (scripts/render-sfx.mjs) los toca en
// un OfflineAudioContext: así se miden sin altavoces.

/** Retraso de salida (s) a partir del cual se calla lo que sale de una pulsación. */
export const RHYTHM_MAX_LATENCY_S = 0.09;

/** Lo que baja un sonido de ritmo con la canción en silencio; con ella a tope, nada. */
const QUIET = 0.42;

/** Volumen de lo rítmico para lo que suena la canción ahora (`AudioEngine.getRMS`, [0,1]). */
export const loudness = (rms) => QUIET + (1 - QUIET) * Math.min(1, rms / 0.6);

/** Sonidos a la vez, como mucho: un tramo de mamut da varios por segundo. */
const MAX_LIVE = 14;

let noiseCache = null;
/** Un segundo de ruido blanco, el mismo siempre: con semilla, para que se pueda medir. */
function noiseBuffer(ctx) {
    if (noiseCache !== null && noiseCache.sampleRate === ctx.sampleRate) return noiseCache;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let s = 0x2f6e2b1;
    for (let i = 0; i < data.length; i++) {
        s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0;
        data[i] = ((s >>> 0) / 0xffffffff) * 2 - 1;
    }
    noiseCache = buffer;
    return buffer;
}

/** Envolvente: de 0 a `peak` en `attack` y hasta el silencio en `decay`. */
function envelope(param, at, peak, attack, decay) {
    param.setValueAtTime(0.0001, at);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    param.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}

/** Un tono: `to` lo desliza hasta otra frecuencia. */
function tone(k, at, { freq, to = freq, type = 'triangle', peak, attack = 0.004, decay, detune = 0 }) {
    const osc = k.ctx.createOscillator();
    const gain = k.ctx.createGain();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq, at);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
    envelope(gain.gain, at, peak * k.gain, attack, decay);
    osc.connect(gain).connect(k.out);
    k.live(osc, at, attack + decay);
}

/** Un soplo de ruido por un filtro que se desliza. */
function puff(k, at, { from, to = from, q = 1, type = 'bandpass', peak, attack = 0.005, decay }) {
    const src = k.ctx.createBufferSource();
    const filter = k.ctx.createBiquadFilter();
    const gain = k.ctx.createGain();
    src.buffer = noiseBuffer(k.ctx);
    // Cada uno empieza en otro sitio del ruido: dos iguales seguidos suenan a máquina.
    const offset = (k.count * 0.137) % 0.6;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
    envelope(gain.gain, at, peak * k.gain, attack, decay);
    src.connect(filter).connect(gain).connect(k.out);
    k.live(src, at, attack + decay, offset);
}

/**
 * Los sonidos. `k`: dónde suenan; `at`: cuándo, en el reloj del contexto; `o`: lo suyo.
 * Los picos están medidos contra las canciones oficiales (scripts/render-sfx.mjs).
 */
const VOICES = {
    /** Saltar en el principio, donde aún no hay música: aire que sube. */
    jump: (k, at) => puff(k, at, { from: 700, to: 2100, q: 1.4, peak: 0.62, decay: 0.1 }),

    /** Un muro del mamut: un golpe sordo y lo que salta. */
    smash: (k, at) => {
        tone(k, at, { freq: 150, to: 52, type: 'sine', peak: 0.2, attack: 0.002, decay: 0.13 });
        puff(k, at, { from: 3400, to: 500, q: 0.7, type: 'lowpass', peak: 0.24, attack: 0.001, decay: 0.13 });
    },

    /** El gigante golpea (T16): piedra contra el suelo, en un golpe de la canción. */
    blow: (k, at) => {
        tone(k, at, { freq: 128, to: 44, type: 'sine', peak: 0.42, attack: 0.002, decay: 0.2 });
        puff(k, at, { from: 1900, to: 260, q: 0.7, type: 'lowpass', peak: 0.4, attack: 0.001, decay: 0.12 });
    },

    /** Cae del cielo. */
    land: (k, at) => {
        tone(k, at, { freq: 96, to: 28, type: 'sine', peak: 0.55, attack: 0.002, decay: 0.5 });
        puff(k, at, { from: 1400, to: 110, q: 0.6, type: 'lowpass', peak: 0.34, attack: 0.001, decay: 0.38 });
    },

    /** Un fósil: dos destellos muy arriba, sin nota. */
    fossil: (k, at) => {
        puff(k, at, { from: 5200, q: 7, peak: 0.5, attack: 0.002, decay: 0.09 });
        puff(k, at + 0.07, { from: 7600, q: 7, peak: 0.6, attack: 0.002, decay: 0.26 });
    },

    /** Cruzar un portal: el aire se abre. */
    gate: (k, at) => puff(k, at, { from: 260, to: 3400, q: 1.1, peak: 0.7, attack: 0.12, decay: 0.34 }),

    /** Chocar: el golpe. Lo que le pasa a la canción lo hace AudioEngine.choke. */
    crash: (k, at) => {
        tone(k, at, { freq: 190, to: 34, type: 'sine', peak: 0.5, attack: 0.002, decay: 0.34 });
        puff(k, at, { from: 4200, to: 160, q: 0.6, type: 'lowpass', peak: 0.3, attack: 0.001, decay: 0.24 });
    },

    /**
     * La llamada: una nota larga y redonda, como un cuerno lejos. `far` la aleja (más
     * oscura y más baja).
     */
    call: (k, at, { freq, far = 0, holdS = 0.5 }) => {
        const peak = 0.2 * (1 - 0.55 * far);
        tone(k, at, { freq, type: 'triangle', peak, attack: 0.03, decay: holdS });
        tone(k, at, { freq, type: 'triangle', peak: peak * 0.5, attack: 0.05, decay: holdS * 1.2, detune: 7 });
        if (far < 0.5) tone(k, at, { freq: freq * 2, type: 'sine', peak: peak * 0.3, attack: 0.02, decay: holdS * 0.6 });
        // El eco que vuelve de las montañas.
        for (const [delay, k2] of [[0.23, 0.3], [0.46, 0.13]]) tone(k, at + delay, { freq, type: 'sine', peak: peak * k2, attack: 0.03, decay: holdS * 0.8 });
    },

    /**
     * Después de chocar, con la canción ya callada: alguien silba una nota, de lejos.
     * `rest`: donde acaba una frase, la tónica debajo, muy suave.
     */
    fall: (k, at, { freq, rest = null, delayS = 0 }) => {
        const from = at + delayS;
        const tail = k.tail(from + 2.6);
        tone(tail, from, { freq, type: 'sine', peak: 0.18, attack: 0.04, decay: 1.05 });
        tone(tail, from, { freq: freq * 2, type: 'sine', peak: 0.02, attack: 0.06, decay: 0.5 });
        puff(tail, from, { from: freq, q: 14, peak: 0.085, attack: 0.03, decay: 0.3 });
        for (const [delay, k2] of [[0.31, 0.26], [0.62, 0.1]]) tone(tail, from + delay, { freq, type: 'sine', peak: 0.18 * k2, attack: 0.06, decay: 0.8 });
        if (rest === null) return;
        for (const [ratio, peak] of [[1, 0.1], [1.5, 0.055]]) tone(tail, from + 0.04, { freq: rest * ratio, type: 'triangle', peak, attack: 0.12, decay: 1.7 });
    },

    /** El color vuelve al mundo: un acorde que se abre de golpe. */
    bloom: (k, at, { notes = [] }) => {
        puff(k, at, { from: 300, to: 7000, q: 0.5, peak: 0.24, attack: 0.05, decay: 0.9 });
        tone(k, at, { freq: 58, to: 40, type: 'sine', peak: 0.42, attack: 0.004, decay: 0.7 });
        notes.forEach((freq, i) => {
            tone(k, at + i * 0.018, { freq, type: 'triangle', peak: 0.13, attack: 0.012, decay: 1.9 });
            tone(k, at + i * 0.018, { freq, type: 'sawtooth', peak: 0.022, attack: 0.02, decay: 1.1, detune: i % 2 ? 6 : -6 });
        });
    },
};

/** Lo que va con el ritmo: sigue el volumen de la canción. */
const RHYTHMIC = new Set(['smash', 'blow']);
/** De ello, lo que sale de una pulsación: con retraso de salida, se calla. */
const PRESSED = new Set(['smash']);

export const SOUND_NAMES = Object.freeze(Object.keys(VOICES));

/**
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} out
 * @param {{ maxLive?: number }} [opts]  Sin tope para medir: en un contexto sin tiempo real nada acaba hasta el final.
 */
export function createSoundKit(ctx, out, { maxLive = MAX_LIVE } = {}) {
    let live = 0;
    /** Lo que se corta si vuelve a sonar una canción. */
    let tails = [];
    const k = {
        ctx,
        out,
        count: 0,
        gain: 1,
        /** Arranca una fuente y la suelta al acabar. */
        live(src, at, lengthS, offset) {
            live++;
            src.onended = () => {
                live--;
                src.disconnect();
            };
            if (offset === undefined) src.start(at);
            else src.start(at, offset);
            src.stop(at + lengthS + 0.03);
        },
        /** Dónde suena lo que no puede quedarse encima de una canción; acaba en `endS`. */
        tail(endS) {
            const gain = ctx.createGain();
            gain.connect(out);
            tails = tails.filter((t) => t.endS > ctx.currentTime);
            tails.push({ gain, endS });
            return { ...k, out: gain };
        },
    };

    return {
        /**
         * @param {keyof typeof VOICES} name
         * @param {{ at?: number, latencyS?: number, rms?: number, [k: string]: unknown }} [o]  `at`: instante del
         *        contexto (ya, si ha pasado o no se dice). `latencyS`: retraso de salida. `rms`: lo que suena la canción.
         */
        play(name, o = {}) {
            const voice = VOICES[name];
            if (voice === undefined) throw new Error(`SoundKit: no hay un sonido "${name}"`);
            if (live > maxLive && RHYTHMIC.has(name)) return;
            if (PRESSED.has(name) && (o.latencyS ?? 0) > RHYTHM_MAX_LATENCY_S) return;
            k.count++;
            k.gain = RHYTHMIC.has(name) ? loudness(o.rms ?? 1) : 1;
            voice(k, Math.max(ctx.currentTime, o.at ?? 0), o);
        },
        /** Empieza una canción: lo que quedara sonando (o por sonar) de después de la anterior se apaga. */
        quiet() {
            for (const { gain } of tails) {
                gain.gain.setValueAtTime(1, ctx.currentTime);
                gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.05);
            }
            tails = [];
        },
    };
}
