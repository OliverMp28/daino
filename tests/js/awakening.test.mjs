// El despertar (T15, doc 14): la racha, la nota afinada con la canción, los sonidos a su
// tiempo y el principio del juego.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { STREAK_RULES, createStreak, streakLevels } from '../../resources/js/game/systems/streak.js';
import { TONE_MIN_CONFIDENCE, createSongTone, parseKey } from '../../resources/js/game/audio/tone.js';
import { CALL, answerChord, callNote } from '../../resources/js/game/audio/motif.js';
import { RHYTHM_MAX_LATENCY_S, SOUND_NAMES, createSoundKit, loudness } from '../../resources/js/game/audio/SoundKit.js';
import { HEADROOM, bend } from '../../resources/js/game/audio/output.js';
import { ANSWER_RULES, createSongAnswer, echoDelay, planEcho } from '../../resources/js/game/audio/songAnswer.js';
import { createScore } from '../../resources/js/game/systems/scoring.js';
import { RENDER_PROFILES } from '../../resources/js/game/RenderProfile.js';
import { JOURNEY_LINE } from '../../resources/js/game/scenes/eras.js';

// --------------------------- La racha ---------------------------

test('racha: sube por niveles y avisa justo al subir', () => {
    const s = createStreak(400);
    const ups = [];
    for (let i = 1; i <= 30; i++) if (s.hit().up) ups.push(i);
    assert.deepEqual(ups, [...STREAK_RULES.levels]);
    assert.equal(s.level, 4);
    assert.equal(s.best, 30);
});

test('racha: un fallo baja un nivel, no la borra entera', () => {
    const s = createStreak(400);
    for (let i = 0; i < 20; i++) s.hit();
    assert.equal(s.level, 3);
    assert.equal(s.miss(), true);
    assert.equal(s.level, 2, 'se sigue desde el nivel anterior');
    assert.equal(s.count, STREAK_RULES.levels[1]);
    s.miss();
    s.miss();
    assert.equal(s.count, 0);
    assert.equal(s.miss(), false, 'sin racha no hay nada que perder');
    assert.equal(s.best, 20);
});

test('racha: en un nivel corto también se llega arriba', () => {
    for (const actions of [12, 21, 37, 64, 70, 200]) {
        const levels = streakLevels(actions);
        for (let i = 1; i < levels.length; i++) assert.ok(levels[i] > levels[i - 1], `${actions}: ${levels}`);
        assert.ok(levels[0] >= 2, `${actions}: a la primera no es una racha`);
        assert.ok(levels.at(-1) <= Math.max(5, Math.ceil(actions * STREAK_RULES.maxShare)), `${actions}: ${levels}`);
    }
});

test('racha: el fondo contesta desde el tercer nivel, uno de cada cuatro golpes', () => {
    const s = createStreak(400);
    const answers = [];
    for (let i = 1; i <= 32; i++) if (s.hit().answer) answers.push(i);
    assert.deepEqual(answers, [16, 20, 24, 28, 32]);
});

test('puntos: superar sin clavar se cuenta aparte, y se sabe qué golpe se clavó', () => {
    const targets = [1, 2, 3].map((t) => ({ t, action: 'jump', doneAt: t + 0.5 }));
    const score = createScore(targets);
    assert.equal(score.press('jump', 1.02), true);
    assert.equal(score.hitT, 1, 'el instante del golpe, no el de la pulsación');
    assert.equal(score.advance(1.6), 0);
    assert.equal(score.advance(3.6), 2, 'dos superadas sin clavar');
});

// --------------------------- La nota ---------------------------

const midi = (hz) => 69 + 12 * Math.log2(hz / 440);

test('tono: toda nota que se le pida es de la escala de la canción', () => {
    const dir = new URL('../../database/seeds/official/baked/', import.meta.url);
    for (const file of readdirSync(dir)) {
        const { analysis } = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
        const t = analysis.tonal;
        const tone = createSongTone({ key: t.key, from: analysis.sections[0].key, confidence: t.keyConfidence, cents: t.tuningCents, mods: t.modulations });
        assert.ok(tone, `${file}: sin tono`);
        const spans = [[t.modulations.length ? analysis.sections[0].key : t.key, 0], ...t.modulations.map((m) => [m.key, m.t])];
        for (const [key, from] of spans) {
            const { root, scale } = parseKey(key);
            for (let step5 = 0; step5 <= 8; step5++) {
                const pitch = midi(tone.noteAt(from + 0.01, step5)) - t.tuningCents / 100;
                const step = ((Math.round(pitch) - root) % 12 + 12) % 12;
                assert.ok(scale.includes(step), `${file} (${key}): ${pitch}`);
                assert.ok(Math.abs(pitch - Math.round(pitch)) < 1e-6);
                assert.ok(pitch > 60 && pitch < 98, `${file}: ${pitch} se sale de su zona`);
            }
        }
    }
});

test('tono: sin tonalidad fiable no hay altura (mejor eso que desafinar)', () => {
    assert.equal(createSongTone(null), null);
    assert.equal(createSongTone({ key: 'H mayor' }), null);
    assert.equal(createSongTone({ key: 'C major', confidence: TONE_MIN_CONFIDENCE - 0.01 }), null);
    assert.ok(createSongTone({ key: 'C major', confidence: 0.8, mods: null }));
});

test('tono: antes de modular rige la tonalidad del principio', () => {
    const tone = createSongTone({ key: 'F major', from: 'C major', confidence: 0.8, cents: 0, mods: [{ t: 28, key: 'F major' }] });
    assert.equal(Math.round(midi(tone.noteAt(5, 0))) % 12, 0);
    assert.equal(Math.round(midi(tone.noteAt(30, 0))) % 12, 5);
});

test('la llamada: cuatro notas, y su respuesta suena dentro del mismo acorde', () => {
    assert.equal(CALL.length, 4);
    const notes = CALL.map((_, i) => Math.round(midi(callNote(i))));
    assert.ok(notes.every((n, i) => i === 0 || n > notes[i - 1]), 'siempre sube');
    const chord = new Set(answerChord().map((hz) => Math.round(midi(hz)) % 12));
    assert.ok(chord.has(notes[0] % 12) && chord.has(notes[1] % 12) && chord.has(notes[3] % 12));
});

// --------------------------- Los sonidos ---------------------------

/** Un contexto de audio que solo apunta qué fuentes arrancan y cuándo. */
function fakeContext() {
    const started = [];
    const param = () => ({ value: 0, setValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
    const node = (extra = {}) => ({ connect: (to) => to, disconnect() {}, ...extra });
    return {
        started,
        currentTime: 10,
        sampleRate: 44100,
        createBuffer: () => ({ sampleRate: 44100, getChannelData: () => new Float32Array(8) }),
        createGain: () => node({ gain: param() }),
        createBiquadFilter: () => node({ frequency: param(), Q: param(), gain: param() }),
        createOscillator: () => node({ frequency: param(), detune: param(), start: (at) => started.push(at), stop() {} }),
        createBufferSource: () => node({ start: (at) => started.push(at), stop() {} }),
    };
}

test('sonidos: el del golpe se da en el golpe, y nunca en el pasado', () => {
    const ctx = fakeContext();
    const kit = createSoundKit(ctx, {});
    kit.play('blow', { at: 10.3 });
    assert.ok(ctx.started.length > 0 && ctx.started.every((t) => t === 10.3), 'lo encargado antes espera a su golpe');
    ctx.started.length = 0;
    kit.play('smash', { at: 9.9 });
    assert.ok(ctx.started.every((t) => t === 10), 'pulsar tarde suena ya');
});

test('sonidos: con auriculares de mucho retraso se calla lo que sale de una pulsación, y lo demás no', () => {
    const ctx = fakeContext();
    const kit = createSoundKit(ctx, {});
    kit.play('smash', { latencyS: RHYTHM_MAX_LATENCY_S + 0.05 });
    assert.equal(ctx.started.length, 0);
    for (const name of ['crash', 'blow']) {
        ctx.started.length = 0;
        kit.play(name, { latencyS: 0.3 });
        assert.ok(ctx.started.length > 0, name);
    }
});

test('sonidos: todos suenan, y uno que no existe es un error', () => {
    for (const name of SOUND_NAMES) {
        const ctx = fakeContext();
        createSoundKit(ctx, {}).play(name, { freq: 500, notes: [500, 600] });
        assert.ok(ctx.started.length > 0, name);
    }
    assert.throws(() => createSoundKit(fakeContext(), {}).play('trompeta'));
});

test('sonidos: con la canción callada bajan, sin desaparecer', () => {
    assert.ok(loudness(0) > 0.3 && loudness(0) < 0.6);
    assert.equal(loudness(1), 1);
    assert.ok(loudness(0.3) > loudness(0.1));
});

test('con la canción sonando no hay ni una nota que no sea suya, ni un sonido por salto', () => {
    // Las únicas voces con notas son las del principio, que es mudo: ninguna partida las toca.
    const session = readFileSync(new URL('../../resources/js/game/GameSession.js', import.meta.url), 'utf8');
    const played = [...session.matchAll(/this\._sound\('(\w+)'(.*)\)/g)];
    assert.ok(played.length > 4);
    for (const [, name, rest] of played) {
        assert.ok(!['jump', 'call', 'bloom'].includes(name), name);
        assert.doesNotMatch(rest, /freq|notes/, name);
    }
});

test('el eco: es la canción, cae en su medio pulso y lo que ya no llega no suena', () => {
    for (const bpm of [70, 95, 120, 150, 190]) {
        const beatS = 60 / bpm;
        const delay = echoDelay(beatS);
        assert.ok(delay >= ANSWER_RULES.minDelayS && (delay === beatS / 2 || delay === beatS), `${bpm}`);
        // Pulsado en el límite de lo clavado y con unos auriculares lentos, aún llega.
        const plan = planEcho({ t: 20, beatS, repeats: [0.5, 0.2], nowT: 20 + 0.06 + 0.15 });
        assert.deepEqual(plan.map((r) => r.at), [20 + delay, 20 + 2 * delay]);
        assert.ok(plan[1].peak < plan[0].peak && plan[1].highHz < plan[0].highHz);
    }
    assert.equal(planEcho({ t: 20, beatS: 0.5, repeats: [0.5], nowT: 20.25 }).length, 0);

    const ctx = fakeContext();
    const answer = createSongAnswer(ctx);
    answer.hit({}, 0, { t: 9.98, beatS: 0.6, level: 0 });
    assert.equal(ctx.started.length, 0, 'sin racha, solo el brillo');
    let before = 0;
    for (let level = 1; level <= 4; level++) {
        ctx.started.length = 0;
        answer.hit({}, 0, { t: 9.98, beatS: 0.6, level });
        assert.ok(ctx.started.length >= Math.max(1, before) && ctx.started.every((at) => at > 10.2));
        before = ctx.started.length;
    }
});

test('la salida: la canción sola no cambia; lo que se pasa se dobla y no chasquea', () => {
    for (const x of [-HEADROOM, -0.5, 0, 0.3, HEADROOM]) assert.equal(bend(x), x);
    let prev = 0;
    for (let x = 0; x <= 2; x += 0.01) {
        const y = bend(x);
        assert.ok(y < 1 && y >= prev, `${x} → ${y}`);
        assert.equal(bend(-x), -y);
        prev = y;
    }
});

// --------------------------- El principio ---------------------------

test('el principio tiene su presupuesto de render y la frase del viaje habla del silencio', () => {
    assert.ok(RENDER_PROFILES.OPENING.sceneryAnimated);
    assert.match(JOURNEY_LINE, /silencio/);
    assert.ok(JOURNEY_LINE.length < 140, 'una frase, no un prólogo');
});

test('el choque: solo lo que mata conserva el color', async () => {
    const src = readFileSync(new URL('../../resources/js/game/entities/WorldVeil.js', import.meta.url), 'utf8');
    // El rosa que mata conserva el color; la tela roja del gorro, no (es lo que enseña qué es peligro).
    const danger = (hex) => {
        const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
        const s = (a, z, x) => { const t = Math.max(0, Math.min(1, (x - a) / (z - a))); return t * t * (3 - 2 * t); };
        const [, a1, a2, b1, b2, c1, c2] = /smoothstep\(([\d.]+), ([\d.]+), c\.r - c\.b\) \* smoothstep\(([\d.]+), ([\d.]+), c\.b - c\.g\) \* smoothstep\(([\d.]+), ([\d.]+), c\.r\)/.exec(src).map(Number);
        return s(a1, a2, r - b) * s(b1, b2, b - g) * s(c1, c2, r);
    };
    const { PALETTE } = await import('../../resources/js/game/assets/palette.js');
    for (const ink of ['P', 'p', 'Z', 'z']) assert.ok(danger(PALETTE[ink]) > 0.95, `${ink}: el peligro se queda en color`);
    for (const ink of ['^', 'x', ';', 'W', 'G', '<', '>', '9', 't', '%', 'r', 'C', '1']) assert.ok(danger(PALETTE[ink]) < 0.05, `${ink}: esto no mata, se va en gris`);
});
