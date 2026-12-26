// La música de los que llaman (T21.3, doc 14): cada uno tiene su frase, y las cuatro encajan.
// Se oyen en «Tu Dino», donde no hay canción sonando y solo cuando se pide.
//
// Se descargan al pedirlas. Sin red, `play` lo dice y quien llama enseña lo de siempre.

/** @type {Readonly<Record<string, string>>} */
export const KIN_VOICES = Object.freeze({
    ice: new URL('../../audio/kin-ice.mp3', import.meta.url).href,
    pirate: new URL('../../audio/kin-pirate.mp3', import.meta.url).href,
    city: new URL('../../audio/kin-city.mp3', import.meta.url).href,
    prehistory: new URL('../../audio/kin-prehistory.mp3', import.meta.url).href,
});

/** Una sola, y lo que baja cada una cuando suenan varias. */
const LEVEL = 0.36;
export const kinLevel = (n) => LEVEL / Math.max(1, n) ** 0.5;
const FADE_OUT_S = 0.25;

/**
 * @param {object} o
 * @param {{ playBed: Function, ready: () => Promise<void> }} o.audio
 * @param {(url: string) => Promise<AudioBuffer>} o.load
 */
export function createKinVoices({ audio, load }) {
    /** @type {Map<string, Promise<AudioBuffer>>} */
    const loaded = new Map();
    /** Lo que suena ahora. */
    let voices = [];
    /** Cada petición, la suya: lo que se estuviera descargando para otra ya no suena. */
    let turn = 0;

    function get(id) {
        if (!loaded.has(id)) {
            const asked = load(KIN_VOICES[id]);
            loaded.set(id, asked);
            // Lo que ha fallado se vuelve a pedir la próxima vez.
            asked.catch(() => loaded.delete(id));
        }
        return loaded.get(id);
    }

    function stop() {
        turn++;
        for (const v of voices) v.stop(FADE_OUT_S);
        voices = [];
    }

    return {
        stop,
        /**
         * Suenan a la vez las de `ids`.
         * @param {string[]} ids
         * @param {() => void} onEnd  Han acabado solas.
         * @returns {Promise<boolean>}  false: no se ha podido. Si mientras tanto se pidió otra cosa, true.
         */
        async play(ids, onEnd) {
            stop();
            const mine = turn;
            let buffers;
            try {
                buffers = await Promise.all(ids.map(get));
                await audio.ready();
            } catch {
                return turn !== mine;
            }
            if (turn !== mine) return true;
            let left = ids.length;
            const ended = () => {
                if (turn !== mine || --left > 0) return;
                voices = [];
                onEnd();
            };
            voices = buffers.map((b) => audio.playBed(b, { level: kinLevel(ids.length), onEnd: ended })).filter((v) => v !== null);
            return voices.length > 0;
        },
    };
}
