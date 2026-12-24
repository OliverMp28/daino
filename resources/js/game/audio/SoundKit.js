// Los sonidos del juego (T15.2, doc 14). Hechos con osciladores y ruido, sin un solo
// archivo: no pesan, no se descargan y se afinan con la canción que suena.
//
// REGLAS
//   - La canción manda. Todo va por debajo de ella y dura décimas; lo que se repite en
//     cada salto es aire (ruido filtrado), que no tiene altura y no puede desafinar. Solo
//     tiene altura lo que se sabe en qué tono va (audio/tone.js).
//   - Entra DESPUÉS del analizador del espectro (audio/output.js): los efectos
//     siguen bailando con la canción y no con los saltos.
//   - Con la canción callada, más bajo (`loudness`): lo que en un estribillo acompaña, en
//     una estrofa a voz sola taparía.
//   - A tiempo. Lo que va en un golpe se da en el instante de ese golpe (`at`, en el reloj
//     del contexto), no en el de la pulsación: quien pulsa 30 ms antes oye la nota en su sitio.
//   - Con mucho retraso de salida (auriculares Bluetooth) lo rítmico no suena: llegaría
//     tarde y haría sentir que se juega mal (`rhythm`).
//
// Un sonido nuevo es una entrada de `VOICES`. `render` (scripts/render-sfx.mjs) los toca en
// un OfflineAudioContext: así se miden sin altavoces.

/** Retraso de salida (s) a partir del cual lo rítmico se calla. */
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
    /** Saltar: aire que sube. */
    jump: (k, at) => puff(k, at, { from: 700, to: 2100, q: 1.4, peak: 0.62, decay: 0.1 }),
    /** Agacharse: aire que baja. */
    duck: (k, at) => puff(k, at, { from: 1300, to: 420, q: 1.4, peak: 0.62, decay: 0.11 }),
    /** El segundo impulso en el aire. */
    ring: (k, at) => puff(k, at, { from: 900, to: 4200, q: 2, peak: 0.8, decay: 0.18 }),

    /**
     * El golpe clavado: una nota de la canción, punteada. Con más racha, más cuerpo: la
     * octava desde el segundo nivel y la quinta con el mundo despierto. Sin tonalidad, un
     * toque de madera.
     */
    beat: (k, at, { freq = null, level = 0 }) => {
        if (freq === null) {
            tone(k, at, { freq: 1180, to: 820, type: 'sine', peak: 0.13, attack: 0.002, decay: 0.05 });
            puff(k, at, { from: 3200, q: 3, peak: 0.07, attack: 0.001, decay: 0.025 });
            return;
        }
        tone(k, at, { freq, type: 'triangle', peak: 0.15, attack: 0.003, decay: 0.34 });
        tone(k, at, { freq: freq * 2, type: 'sine', peak: 0.045, attack: 0.002, decay: 0.16 });
        if (level >= 2) tone(k, at, { freq: freq / 2, type: 'triangle', peak: 0.08, attack: 0.004, decay: 0.3 });
        if (level >= 4) tone(k, at, { freq: freq * 1.4983, type: 'sine', peak: 0.055, attack: 0.004, decay: 0.42 });
    },

    /** La racha sube de nivel: tres notas hacia arriba. */
    rise: (k, at, { notes = [] }) => {
        notes.forEach((freq, i) => {
            tone(k, at + i * 0.055, { freq, type: 'square', peak: 0.032, attack: 0.003, decay: 0.16 });
            tone(k, at + i * 0.055, { freq, type: 'triangle', peak: 0.075, attack: 0.003, decay: 0.26 });
        });
    },

    /** Un muro del mamut: un golpe sordo y lo que salta. */
    smash: (k, at) => {
        tone(k, at, { freq: 150, to: 52, type: 'sine', peak: 0.2, attack: 0.002, decay: 0.13 });
        puff(k, at, { from: 3400, to: 500, q: 0.7, type: 'lowpass', peak: 0.24, attack: 0.001, decay: 0.13 });
    },

    /** El gigante golpea (T16): piedra contra el suelo, con la nota que habrá que devolverle, una octava por debajo. */
    blow: (k, at, { freq = null }) => {
        tone(k, at, { freq: 128, to: 44, type: 'sine', peak: 0.3, attack: 0.002, decay: 0.2 });
        puff(k, at, { from: 1500, to: 240, q: 0.7, type: 'lowpass', peak: 0.24, attack: 0.001, decay: 0.12 });
        if (freq === null) return;
        tone(k, at, { freq: freq / 2, type: 'triangle', peak: 0.25, attack: 0.004, decay: 0.42 });
        tone(k, at, { freq, type: 'square', peak: 0.036, attack: 0.004, decay: 0.2 });
    },

    /** El Dino ruge: corto y ronco. La nota la pone el golpe clavado. */
    roar: (k, at) => {
        tone(k, at, { freq: 230, to: 128, type: 'sawtooth', peak: 0.07, attack: 0.008, decay: 0.13 });
        puff(k, at, { from: 1700, to: 620, q: 1.8, peak: 0.42, attack: 0.006, decay: 0.12 });
    },

    /** Cae del cielo. */
    land: (k, at) => {
        tone(k, at, { freq: 96, to: 28, type: 'sine', peak: 0.55, attack: 0.002, decay: 0.5 });
        puff(k, at, { from: 1400, to: 110, q: 0.6, type: 'lowpass', peak: 0.34, attack: 0.001, decay: 0.38 });
    },

    /** Una grieta se cierra. */
    mend: (k, at, { freq = null }) => {
        tone(k, at, { freq: freq ?? 1320, type: 'sine', peak: 0.06, attack: 0.003, decay: 0.32 });
        tone(k, at, { freq: (freq ?? 1320) * 2, type: 'sine', peak: 0.022, attack: 0.003, decay: 0.22 });
    },

    /** El gigante canta: la misma piedra, ya sin golpear. Una nota cada `gapS`, y la última se queda. */
    sing: (k, at, { notes = [], gapS = 0.28 }) => {
        notes.forEach((freq, i) => {
            const decay = i === notes.length - 1 ? 1.2 : gapS * 1.3;
            tone(k, at + i * gapS, { freq, type: 'triangle', peak: 0.2, attack: 0.02, decay });
            tone(k, at + i * gapS, { freq: freq / 2, type: 'triangle', peak: 0.13, attack: 0.03, decay });
            tone(k, at + i * gapS, { freq, type: 'sawtooth', peak: 0.022, attack: 0.04, decay: decay * 0.8, detune: 5 });
        });
    },

    /** Un fósil: dos notas altas, como una moneda. */
    fossil: (k, at, { notes = [988, 1319] }) => {
        notes.forEach((freq, i) => {
            tone(k, at + i * 0.075, { freq, type: 'square', peak: 0.035, attack: 0.002, decay: i === 0 ? 0.09 : 0.4 });
            tone(k, at + i * 0.075, { freq, type: 'triangle', peak: 0.09, attack: 0.002, decay: i === 0 ? 0.1 : 0.5 });
        });
    },

    /** Cruzar un portal: el aire se abre. */
    gate: (k, at) => puff(k, at, { from: 260, to: 3400, q: 1.1, peak: 0.7, attack: 0.12, decay: 0.34 }),

    /** Chocar: el golpe. Lo que le pasa a la canción lo hace AudioEngine.choke. */
    crash: (k, at) => {
        tone(k, at, { freq: 190, to: 34, type: 'sine', peak: 0.5, attack: 0.002, decay: 0.34 });
        puff(k, at, { from: 4200, to: 160, q: 0.6, type: 'lowpass', peak: 0.3, attack: 0.001, decay: 0.24 });
    },

    /** Superar el nivel: la escala entera, abierta. */
    clear: (k, at, { notes = [] }) => {
        notes.forEach((freq, i) => tone(k, at + i * 0.07, { freq, type: 'triangle', peak: 0.1, attack: 0.004, decay: 0.7 }));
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

/** Lo que va con el ritmo: con retraso de salida, se calla. */
const RHYTHMIC = new Set(['jump', 'duck', 'ring', 'beat', 'smash', 'blow', 'roar', 'mend', 'sing']);

export const SOUND_NAMES = Object.freeze(Object.keys(VOICES));

/**
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} out
 * @param {{ maxLive?: number }} [opts]  Sin tope para medir: en un contexto sin tiempo real nada acaba hasta el final.
 */
export function createSoundKit(ctx, out, { maxLive = MAX_LIVE } = {}) {
    let live = 0;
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
            if (RHYTHMIC.has(name) && (o.latencyS ?? 0) > RHYTHM_MAX_LATENCY_S) return;
            k.count++;
            k.gain = RHYTHMIC.has(name) ? loudness(o.rms ?? 1) : 1;
            voice(k, Math.max(ctx.currentTime, o.at ?? 0), o);
        },
    };
}
