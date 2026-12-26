// La nota de cada choque y las frases de los que llaman (T21.3).

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { FALL_DELAY_S, FALL_NOTES, fallNote } from '../../resources/js/game/audio/fallTune.js';
import { CALL } from '../../resources/js/game/audio/motif.js';
import { createSoundKit } from '../../resources/js/game/audio/SoundKit.js';
import { ERAS } from '../../resources/js/game/scenes/eras.js';
import { createLocalFalls } from '../../resources/js/storage/localFalls.js';
import { KIN_VOICES, createKinVoices, kinLevel } from '../../resources/js/ui/kinVoices.js';

const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);
const steps = (tone, t) => Array.from({ length: FALL_NOTES }, (_, i) => midiOf(fallNote(i, tone, t).freq));

test('choque a choque sale la melodía entera, y luego vuelve a empezar', () => {
    const home = steps(null);
    assert.deepEqual(home.slice(0, 4).map((m) => Math.round(m - 72)), [...CALL], 'empieza por la llamada');
    assert.equal(Math.round(home.at(-1)), 72, 'y acaba en casa');
    assert.equal(fallNote(FALL_NOTES).freq, fallNote(0).freq);
    // Cada final de frase se posa; nada más.
    assert.equal(Array.from({ length: FALL_NOTES }, (_, i) => fallNote(i).rest).filter((r) => r !== null).length, 4);
});

test('va en la tonalidad de la canción que se calla, siempre en la misma zona', () => {
    for (const root of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
        for (const mode of ['major', 'minor']) {
            const scale = mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
            const notes = steps({ key: `${root} ${mode}`, confidence: 0.3, cents: 0 });
            const tonic = Math.round(notes.at(-1));
            assert.equal(((tonic - { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 }[root]) % 12 + 12) % 12, 0);
            // La última frase es la misma en las dos: ahí, en menor, llega la nota que faltaba.
            for (const n of notes.slice(0, -8)) assert.ok(scale.includes(((Math.round(n) - tonic) % 12 + 12) % 12), `${root} ${mode}`);
            assert.ok(Math.min(...notes) >= 57 && Math.max(...notes) <= 88, `${root} ${mode}: ni grave ni chillona`);
        }
    }
});

test('si la canción cambia de tono o está desafinada, la nota también', () => {
    const tone = { key: 'F major', from: 'C major', confidence: 0.8, cents: 30, mods: [{ t: 28, key: 'F major' }] };
    const before = midiOf(fallNote(1, tone, 10).freq);
    const after = midiOf(fallNote(1, tone, 40).freq);
    assert.ok(Math.abs(before - 72.3) < 1e-6);
    assert.ok(Math.abs(((after - before) % 12 + 12) % 12 - 5) < 1e-6);
});

test('por qué nota va es de cada persona, y contar un choque no la pierde', () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const falls = createLocalFalls({ storage });
    assert.equal(falls.notes(), 0);
    falls.heard();
    falls.add('cap');
    falls.heard();
    assert.equal(createLocalFalls({ storage }).notes(), 2);
    assert.deepEqual(falls.get(), { count: 1, outfits: ['cap'] });
    assert.equal(createLocalFalls({ storage, who: () => 'otra' }).notes(), 0);
});

/** Un contexto de audio que apunta lo que se le pide. */
function fakeContext() {
    const gains = [];
    const starts = [];
    const param = () => ({ value: 0, ramps: [], setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime(v, t) { this.ramps.push([v, t]); } });
    const node = (extra = {}) => ({ connect: (to) => to, disconnect() {}, ...extra });
    const source = () => node({ detune: param(), frequency: param(), start: (at) => starts.push(at), stop() {} });
    return {
        currentTime: 5, sampleRate: 100, gains, starts,
        createBuffer: () => ({ sampleRate: 100, getChannelData: () => new Float32Array(100) }),
        createGain: () => { const g = node({ gain: param() }); gains.push(g); return g; },
        createOscillator: source,
        createBufferSource: source,
        createBiquadFilter: () => node({ Q: param(), frequency: param() }),
    };
}

test('la nota espera a que la canción se calle, y otra canción la corta', () => {
    const ctx = fakeContext();
    const kit = createSoundKit(ctx, {});
    kit.play('fall', { ...fallNote(0), delayS: FALL_DELAY_S });
    assert.ok(ctx.starts.length >= 3);
    assert.ok(ctx.starts.every((at) => at >= 5 + FALL_DELAY_S - 1e-9));
    const cut = () => ctx.gains.filter((g) => g.gain.ramps.some(([v]) => v === 0)).length;
    assert.equal(cut(), 0);
    kit.quiet();
    assert.equal(cut(), 1);
    kit.quiet();
    assert.equal(cut(), 1, 'una sola vez');
    // Lo demás del juego no pasa por ahí: un golpe no se corta.
    kit.play('blow', {});
    kit.quiet();
    assert.equal(cut(), 1);
});

test('cada era tiene la frase de quien llama, y ninguna pesa', () => {
    assert.deepEqual(Object.keys(KIN_VOICES), ERAS.map((e) => e.id));
    for (const url of Object.values(KIN_VOICES)) {
        assert.ok(existsSync(fileURLToPath(url)), url);
        assert.ok(readFileSync(fileURLToPath(url)).length < 220_000, url);
    }
});

function room({ fail = false } = {}) {
    const s = { live: [], loads: 0, fail };
    s.voices = createKinVoices({
        audio: {
            ready: async () => {},
            playBed: (_b, o) => { const v = { ...o, stopped: false, stop: () => { v.stopped = true; } }; s.live.push(v); return v; },
        },
        load: async () => { s.loads++; if (s.fail) throw new Error('sin red'); return {}; },
    });
    s.on = () => s.live.filter((v) => !v.stopped).length;
    return s;
}

test('uno, o todos a la vez sin sonar más fuerte; y avisa cuando acaban', async () => {
    const r = room();
    let ended = 0;
    assert.equal(await r.voices.play(['ice', 'city'], () => { ended++; }), true);
    assert.equal(r.on(), 2);
    assert.ok(Math.abs(r.live[0].level ** 2 * 2 - kinLevel(1) ** 2) < 1e-9);
    r.live[0].onEnd();
    assert.equal(ended, 0);
    r.live[1].onEnd();
    assert.equal(ended, 1);
    await r.voices.play(['ice'], () => {});
    assert.equal(r.loads, 2, 'lo descargado no se vuelve a pedir');
});

test('pedir otra o callarlas mientras se descarga: solo suena lo último', async () => {
    const r = room();
    const first = r.voices.play(['ice'], () => {});
    const second = r.voices.play(['city'], () => {});
    assert.deepEqual([await first, await second], [true, true]);
    assert.equal(r.on(), 1);
    const third = r.voices.play(['pirate'], () => {});
    r.voices.stop();
    await third;
    assert.equal(r.on(), 0);
});

test('sin red lo dice, y la próxima vez lo intenta otra vez', async () => {
    const r = room({ fail: true });
    assert.equal(await r.voices.play(['ice'], () => {}), false);
    r.fail = false;
    assert.equal(await r.voices.play(['ice'], () => {}), true);
});
