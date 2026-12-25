// El menú sabe qué hora es, cuánto hace que no vienes y si hay alguien al otro lado (T18).
//
//   de noche         el cielo del menú es de noche, con la luna como está hoy de verdad;
//   sin tocar nada   el Dino se cansa de correr y se sienta; de madrugada, se duerme;
//   sin internet     el mundo se queda en gris, como al principio, hasta que vuelve;
//   muchos días sin  jugar: el gris ha avanzado, y se va en cuanto tocas algo.
//
// Nada de esto quita nada: se puede hacer todo lo del menú igual.

import { DINO_CENTER_X } from '../game/systems/geometry.js';
import { DINO_SIZE } from '../game/config.js';

export const MENU_LIFE = Object.freeze({
    /** De noche, en horas del reloj de quien juega. */
    night: Object.freeze([22, 6]),
    /** La hora del cielo: de noche cerrada, con la luna ya a la derecha del título. */
    nightHour: 27.9,
    /** De madrugada tiene sueño. */
    late: Object.freeze([0, 6]),
    restAfterS: 20,
    /** Desde cuántos días sin jugar, y cuándo se va el gris aunque no se toque nada. */
    awayDays: 12,
    awayS: 9,
});

const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const LUNATION_DAYS = 29.530588853;

/** La luna de una fecha, de 0 (nueva) a 1 (nueva otra vez); 0,5, llena. */
export function moonPhase(date) {
    const days = (date.getTime() - NEW_MOON_MS) / 86400000;
    return (((days / LUNATION_DAYS) % 1) + 1) % 1;
}

const within = (h, [from, to]) => (from < to ? h >= from && h < to : h >= from || h < to);
const clockOf = (date) => date.getHours() + date.getMinutes() / 60;

/** El cielo del menú a esa hora: `hour` null, el de siempre. */
export function menuSkyAt(date) {
    return { hour: within(clockOf(date), MENU_LIFE.night) ? MENU_LIFE.nightHour : null, moon: moonPhase(date) };
}

/** Cómo descansa el Dino a esa hora. @returns {'sit' | 'sleep'} */
export const restAt = (date) => (within(clockOf(date), MENU_LIFE.late) ? 'sleep' : 'sit');

/** ¿Tanto tiempo sin venir? `last`: cuándo se jugó por última vez (ms), o null. */
export const longAway = (last, now) => Number.isFinite(last) && last > 0 && now - last >= MENU_LIFE.awayDays * 86400000;

const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];

/**
 * @param {object} o
 * @param {object} o.engine
 * @param {() => boolean} o.inMenu
 * @param {(text: string) => void} o.say     Un aviso breve.
 * @param {number | null} o.lastPlayed       Cuándo se jugó por última vez (ms).
 */
export function createMenuLife({ engine, inMenu, say, lastPlayed }) {
    let restTimer = 0;
    let awayTimer = 0;
    let resting = false;
    /** Por qué está el mundo en gris: 'offline', 'away' o null. */
    let grey = null;

    const dinoAt = () => [DINO_CENTER_X, (engine.getView?.()?.groundY ?? 0) - DINO_SIZE.h * 0.5];

    function mute(why) {
        if (grey !== null || !inMenu() || engine.muteWorld?.() !== true) return false;
        grey = why;
        return true;
    }
    function colour(why) {
        if (grey !== why) return;
        grey = null;
        clearTimeout(awayTimer);
        if (inMenu()) engine.openWorld?.(...dinoAt(), { delayS: 0, lengthS: 1.1, all: true });
    }

    function wake() {
        clearTimeout(restTimer);
        if (resting) {
            resting = false;
            engine.restDino?.(null);
        }
        if (!inMenu()) return;
        restTimer = setTimeout(() => {
            if (!inMenu() || document.querySelector('dialog[open]') !== null) return;
            resting = true;
            engine.restDino?.(restAt(new Date()));
        }, MENU_LIFE.restAfterS * 1000);
    }
    const onActivity = (ev) => {
        if (ev.type !== 'pointermove') colour('away');
        wake();
    };
    const onOffline = () => { if (mute('offline')) say('Sin internet. El desierto ha vuelto.'); };
    const onOnline = () => colour('offline');

    for (const type of ACTIVITY) window.addEventListener(type, onActivity, { passive: true });
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    return {
        /** Se ha llegado al menú (o se está en él al abrir el juego: `first`). `sky`: con el cielo de esta hora. */
        enter({ first = false, sky = true } = {}) {
            if (sky) engine.setMenuSky?.(menuSkyAt(new Date()));
            wake();
            // Un gris que se quedó a medias al irse a jugar.
            if (sky && !first && navigator.onLine !== false) engine.clearVeil?.();
            if (navigator.onLine === false) onOffline();
            else if (first && longAway(lastPlayed, Date.now()) && mute('away')) {
                say('Cuánto tiempo. El gris había avanzado.');
                awayTimer = setTimeout(() => colour('away'), MENU_LIFE.awayS * 1000);
            }
        },
        /** Se deja el menú: quien viene se encarga del color. */
        leave() {
            clearTimeout(restTimer);
            clearTimeout(awayTimer);
            grey = null;
            if (resting) {
                resting = false;
                engine.restDino?.(null);
            }
        },
        dispose() {
            this.leave();
            for (const type of ACTIVITY) window.removeEventListener(type, onActivity);
            window.removeEventListener('offline', onOffline);
            window.removeEventListener('online', onOnline);
        },
    };
}
