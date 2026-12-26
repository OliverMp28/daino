// La música del menú (T21.3, doc 14): el tema de Daino, bajito y a ratos.
//
// Quien juega manda, y nunca le pilla por sorpresa:
//   - no suena hasta que se pide con su botón, que está siempre en el menú y se recuerda.
//     Una sola excepción: al acabar entero el principio del juego, que es cuando el mundo
//     recupera el sonido y quien juega acaba de sonar con él. Suena esa vez, y no se apunta
//     como elegido;
//   - suena en el menú y solo en el menú: al abrir un panel se calla, y al cerrarlo sigue por
//     donde iba. Al irse a jugar, se acaba;
//   - no da la vuelta: dura un minuto, y después el menú se queda en silencio un buen rato. Lo
//     que se oye sin parar cansa, por bonito que sea;
//   - de noche es otra pieza, como el cielo del menú (ui/menuLife.js).
//
// Va por el volumen de la música y no por el analizador: el cielo solo baila con canciones.

export const MENU_MUSIC = Object.freeze({
    /** Unos dieciocho decibelios por debajo de una canción. */
    volume: 0.36,
    fadeInS: 2.4,
    fadeOutS: 0.5,
    /** El silencio entre una vez y la siguiente, y al volver de jugar. */
    restS: 170,
    /** Tras el estallido del principio: que se oiga entero su último acorde. */
    afterOpeningS: 3.2,
    /** Al llegar al menú o cerrar un panel, un respiro antes de sonar. */
    settleS: 0.5,
});

/** @type {Readonly<Record<'day' | 'night', string>>} */
export const MENU_PIECES = Object.freeze({
    day: new URL('../../audio/menu-day.mp3', import.meta.url).href,
    night: new URL('../../audio/menu-night.mp3', import.meta.url).href,
});

/**
 * @param {object} o
 * @param {{ playBed: (buffer: AudioBuffer, o: object) => { stop: (s: number) => void, at: () => number } | null, unlock: () => void, running: () => boolean }} o.audio
 * @param {(url: string) => Promise<AudioBuffer>} o.load
 * @param {() => boolean} o.canSound   ¿Se está en el menú, sin nada abierto y con el mundo despierto?
 * @param {() => boolean} o.isNight
 * @param {() => boolean | null} o.getChoice  Lo elegido con el botón; null: nunca se ha tocado.
 * @param {(on: boolean) => void} o.setChoice
 * @param {(on: boolean) => void} o.onChange  Para el botón: encendido si está puesta, o si suena.
 * @param {() => number} [o.now]  En ms.
 */
export function createMenuMusic({ audio, load, canSound, isNight, getChoice, setChoice, onChange, now = Date.now }) {
    /**
     * Una vez, de principio a fin: se puede callar y seguir (paneles) hasta que acaba.
     * @type {{ buffer: AudioBuffer | null, offsetS: number, voice: { stop: Function, at: Function } | null } | null}
     */
    let pass = null;
    /** Desde cuándo puede volver a sonar sola (ms). */
    let restUntil = 0;
    /** Lo que está a punto de empezar (0: nada). */
    let timer = 0;

    const report = () => onChange(getChoice() === true || pass !== null);
    const cancel = () => {
        clearTimeout(timer);
        timer = 0;
    };
    const later = (s, fn) => {
        cancel();
        timer = setTimeout(() => { timer = 0; fn(); }, s * 1000);
    };

    /** Que suene, por donde iba o desde el principio. */
    async function sound() {
        cancel();
        if (pass === null) {
            pass = { buffer: null, offsetS: 0, voice: null };
            report();
        }
        const me = pass;
        if (me.buffer === null) {
            try {
                me.buffer = await load(MENU_PIECES[isNight() ? 'night' : 'day']);
            } catch {
                // Sin red no hay música, y no pasa nada más.
                if (pass === me) finish();
                return;
            }
        }
        // Mientras se descargaba se ha podido abrir un panel, empezar a jugar o apagarla.
        if (pass !== me || me.voice !== null || !canSound() || !audio.running()) return;
        me.voice = audio.playBed(me.buffer, {
            fromS: me.offsetS, level: MENU_MUSIC.volume, fadeInS: MENU_MUSIC.fadeInS,
            onEnd: () => { if (pass === me) finish(); },
        });
    }

    /** Que se calle sin acabarse. */
    function hush() {
        cancel();
        if (pass === null || pass.voice === null) return;
        pass.offsetS = pass.voice.at();
        pass.voice.stop(MENU_MUSIC.fadeOutS);
        pass.voice = null;
    }

    /** Se acabó esta vez: el menú vuelve al silencio. */
    function finish() {
        if (pass === null) return;
        hush();
        pass = null;
        restUntil = now() + MENU_MUSIC.restS * 1000;
        report();
        plan();
    }

    /** Lo que toca ahora, según dónde se esté y lo que se haya elegido. */
    function plan() {
        if (!canSound()) { hush(); return; }
        // Ya hay algo a punto: un aviso más no lo retrasa.
        if (timer !== 0 || pass?.voice || (pass === null && getChoice() !== true)) return;
        const waitS = pass === null ? Math.max(0, restUntil - now()) / 1000 : 0;
        // Si el navegador aún no deja sonar, se espera al primer gesto (`gesture`).
        later(waitS + MENU_MUSIC.settleS, () => { if (canSound() && audio.running()) void sound(); });
    }

    /** Se acaba, y no vuelve sola hasta que alguien lo diga. */
    function stop() {
        finish();
        cancel();
    }

    return {
        /** Ha cambiado algo: se llega al menú, se abre o se cierra un panel, se va internet. */
        refresh: plan,
        /** Se deja el menú para jugar. */
        leave: stop,
        /** Un gesto en la página: si estaba puesta de otro día, ya puede sonar. */
        gesture() {
            if (getChoice() !== true || audio.running()) return;
            audio.unlock();
            plan();
        },
        /** El principio del juego se ha jugado entero: la música lo sigue. */
        afterOpening() {
            if (getChoice() === false) return;
            later(MENU_MUSIC.afterOpeningS, () => { if (canSound() && audio.running()) void sound(); });
        },
        /** El botón. Encenderla es oírla ya, sin esperar a que le toque. */
        toggle() {
            const on = !(getChoice() === true || pass !== null);
            setChoice(on);
            if (on) {
                audio.unlock();
                // Recién creado, el sonido tarda un instante en estar en marcha.
                later(audio.running() ? 0 : 0.15, () => { if (canSound()) void sound(); });
            } else stop();
            report();
        },
        get sounding() { return pass !== null && pass.voice !== null; },
        dispose: stop,
    };
}
