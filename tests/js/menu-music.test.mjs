// La música del menú (T21.3): cuándo suena, cuándo se calla y quién manda.

import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

import { MENU_MUSIC, MENU_PIECES, createMenuMusic } from '../../resources/js/ui/menuMusic.js';

const PIECE_S = 60;
let w;

/** Un menú con su botón, un altavoz que apunta lo que suena y un reloj que se mueve a mano. */
function world(over = {}) {
    const s = { inMenu: true, panel: false, online: true, night: false, choice: null, allowed: true, loads: [], voices: [], on: false, clock: 0, failLoad: false, ...over };
    s.music = createMenuMusic({
        audio: {
            playBed: (_b, o) => {
                const voice = { ...o, startedAt: s.clock, stopped: false };
                voice.at = () => o.fromS + (s.clock - voice.startedAt) / 1000;
                voice.stop = () => { voice.stopped = true; };
                s.voices.push(voice);
                return voice;
            },
            unlock: () => { s.allowed = true; },
            running: () => s.allowed,
        },
        load: async (url) => {
            s.loads.push(url);
            if (s.failLoad) throw new Error('sin red');
            return {};
        },
        canSound: () => s.inMenu && !s.panel && s.online,
        isNight: () => s.night,
        getChoice: () => s.choice,
        setChoice: (on) => { s.choice = on; },
        onChange: (on) => { s.on = on; },
        now: () => s.clock,
    });
    /** Pasa el tiempo; lo que llega a su final, avisa. */
    s.wait = async (seconds) => {
        for (let i = 0; i < seconds * 10; i++) {
            s.clock += 100;
            mock.timers.tick(100);
            await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
            for (const v of s.voices) if (!v.stopped && v.at() >= PIECE_S) { v.stopped = true; v.onEnd(); }
        }
    };
    s.playing = () => s.voices.filter((v) => !v.stopped).length;
    return s;
}

beforeEach(() => {
    mock.timers.reset();
    mock.timers.enable({ apis: ['setTimeout'] });
});

test('sin pedirla no suena nunca, se haga lo que se haga', async () => {
    w = world();
    w.music.refresh();
    w.music.gesture();
    await w.wait(400);
    w.panel = true; w.music.refresh();
    w.panel = false; w.music.refresh();
    w.music.leave(); w.music.refresh();
    await w.wait(400);
    assert.equal(w.voices.length, 0);
    assert.equal(w.loads.length, 0, 'ni se descarga');
    assert.equal(w.on, false);
});

test('el botón la pone al momento, y la quita', async () => {
    w = world({ allowed: false });
    w.music.toggle();
    assert.equal(w.choice, true);
    assert.equal(w.on, true);
    await w.wait(0.5);
    assert.equal(w.playing(), 1);
    assert.equal(w.voices[0].level, MENU_MUSIC.volume);
    assert.ok(w.voices[0].fadeInS > 1, 'entra poco a poco');
    w.music.toggle();
    assert.equal(w.playing(), 0);
    assert.equal(w.choice, false);
    assert.equal(w.on, false);
    await w.wait(600);
    assert.equal(w.voices.length, 1, 'quitada, no vuelve');
});

test('suena a ratos: acaba, deja silencio y vuelve', async () => {
    w = world();
    w.music.toggle();
    await w.wait(PIECE_S + 1);
    assert.equal(w.playing(), 0);
    assert.equal(w.on, true, 'el botón sigue puesto');
    await w.wait(MENU_MUSIC.restS - 5);
    assert.equal(w.voices.length, 1, 'todavía en silencio');
    await w.wait(8);
    assert.equal(w.playing(), 1);
});

test('un panel la calla, y al cerrarlo sigue por donde iba', async () => {
    w = world();
    w.music.toggle();
    await w.wait(20);
    w.panel = true; w.music.refresh();
    assert.equal(w.playing(), 0);
    await w.wait(30);
    assert.equal(w.voices.length, 1);
    w.panel = false; w.music.refresh();
    await w.wait(1);
    assert.equal(w.playing(), 1);
    assert.ok(Math.abs(w.voices[1].fromS - 20) < 0.6, `sigue en ${w.voices[1].fromS}`);
    assert.equal(w.loads.length, 1, 'sin volver a descargarla');
});

test('avisos repetidos no la doblan', async () => {
    w = world();
    w.music.toggle();
    for (let i = 0; i < 20; i++) { w.music.refresh(); await w.wait(0.3); }
    assert.equal(w.voices.length, 1);
});

test('irse a jugar la acaba, y al volver el menú está un rato en silencio', async () => {
    w = world();
    w.music.toggle();
    await w.wait(10);
    w.inMenu = false; w.music.leave();
    assert.equal(w.playing(), 0);
    await w.wait(60);
    w.inMenu = true; w.music.refresh();
    await w.wait(MENU_MUSIC.restS - 70);
    assert.equal(w.voices.length, 1);
    await w.wait(20);
    assert.equal(w.playing(), 1);
    assert.equal(w.voices[1].fromS, 0, 'desde el principio');
});

test('puesta de otro día, espera al primer gesto', async () => {
    w = world({ choice: true, allowed: false });
    w.music.refresh();
    await w.wait(30);
    assert.equal(w.voices.length, 0);
    w.music.gesture();
    await w.wait(1);
    assert.equal(w.playing(), 1);
});

test('si ese primer gesto abre un panel o empieza a jugar, no suena encima', async () => {
    w = world({ choice: true, allowed: false });
    w.music.gesture();
    w.panel = true; w.music.refresh();
    await w.wait(5);
    assert.equal(w.voices.length, 0);
});

test('tras el principio del juego suena una vez, sin darla por elegida', async () => {
    w = world();
    w.music.refresh();
    w.music.afterOpening();
    await w.wait(MENU_MUSIC.afterOpeningS - 0.5);
    assert.equal(w.voices.length, 0, 'antes acaba el acorde');
    await w.wait(1);
    assert.equal(w.playing(), 1);
    assert.equal(w.on, true, 'el botón dice que suena');
    assert.equal(w.choice, null);
    await w.wait(PIECE_S + MENU_MUSIC.restS * 2);
    assert.equal(w.voices.length, 1);
    assert.equal(w.on, false);
});

test('tras el principio, quien la quitó antes no la oye; y se puede quitar mientras suena', async () => {
    w = world({ choice: false });
    w.music.afterOpening();
    await w.wait(10);
    assert.equal(w.voices.length, 0);
    w = world();
    w.music.afterOpening();
    await w.wait(6);
    w.music.toggle();
    assert.equal(w.playing(), 0);
    assert.equal(w.choice, false);
});

test('sin internet se calla: el mundo se ha quedado mudo', async () => {
    w = world();
    w.music.toggle();
    await w.wait(5);
    w.online = false; w.music.refresh();
    assert.equal(w.playing(), 0);
});

test('si no se puede descargar, silencio y sin romper nada', async () => {
    w = world({ failLoad: true });
    w.music.toggle();
    await w.wait(5);
    assert.equal(w.voices.length, 0);
    w.failLoad = false;
    w.music.toggle();
    w.music.toggle();
    await w.wait(1);
    assert.equal(w.playing(), 1);
});

test('abrir un panel mientras se descarga: no suena detrás', async () => {
    w = world();
    let done;
    const music = createMenuMusic({
        audio: { playBed: () => { throw new Error('ha sonado'); }, unlock: () => {}, running: () => true },
        load: () => new Promise((r) => { done = r; }), canSound: () => !w.panel, isNight: () => false,
        getChoice: () => true, setChoice: () => {}, onChange: () => {}, now: () => 0,
    });
    music.refresh();
    mock.timers.tick(1000);
    w.panel = true;
    done({});
    await Promise.resolve(); await Promise.resolve();
    music.dispose();
});

test('de noche, la de noche', async () => {
    w = world({ night: true });
    w.music.toggle();
    await w.wait(1);
    assert.deepEqual(w.loads, [MENU_PIECES.night]);
    assert.notEqual(MENU_PIECES.day, MENU_PIECES.night);
});
