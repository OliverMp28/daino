// Los sonidos del juego, medidos y grabados sin altavoces (T15.2, doc 14).
//
//   node scripts/render-sfx.mjs                          mide cada sonido contra las canciones
//   node scripts/render-sfx.mjs --out <carpeta>          y deja grabado un trozo de cada canción,
//                                                        con los sonidos y sin ellos
//   node scripts/render-sfx.mjs --songs hope,time        solo esas canciones oficiales
//
// Por qué: que algo «suene bien» no lo dice una prueba, pero sí que no sature, que quede
// por debajo de la canción y que la nota sea de su escala. Se tocan los MISMOS módulos que
// en el juego, en un OfflineAudioContext de Chrome, con el nivel entero clavado (el caso
// en que más suena todo).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openBrowser } from './lib/browser.mjs';
import { normalizeChart } from '../resources/js/game/levels/chartFormat.js';
import { scoreTargets } from '../resources/js/game/systems/scoring.js';
import { speedProfileOf } from '../resources/js/game/systems/speedProfile.js';
import { createStreak } from '../resources/js/game/systems/streak.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1]; };
const out = arg('out');
if (out) mkdirSync(out, { recursive: true });
const slugs = (arg('songs') ?? 'hope,time,whats-up-danger').split(',');
/** Cuánto se graba, desde un poco antes del clímax: donde la canción suena más y más se pulsa. */
const CLIP_S = 24;

const module = (file) => readFileSync(path.join(ROOT, 'resources/js/game/audio', file), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
const kit = ['output.js', 'SoundKit.js', 'tone.js'].map(module).join('\n');

function songOf(slug) {
    const baked = JSON.parse(readFileSync(path.join(ROOT, `database/seeds/official/baked/${slug}.json`), 'utf8'));
    const { chart } = normalizeChart(baked.chart);
    const t = baked.analysis.tonal;
    const targets = scoreTargets(chart, speedProfileOf(chart));
    const streak = createStreak(targets.length);
    const hits = targets.map((x) => ({ t: x.t, action: x.action, ...streak.hit() }));
    const climax = chart.events.find((e) => e.type === 'section' && e.climax)?.t ?? 30;
    return {
        slug,
        audio: readFileSync(path.join(ROOT, 'storage/official', baked.file)).toString('base64'),
        from: Math.max(0, climax - 8),
        hits,
        tone: { key: t.key, from: baked.analysis.sections[0].key, confidence: t.keyConfidence, cents: t.tuningCents, mods: t.modulations },
    };
}

/** En la página: toca, mide y, si se pide, devuelve los WAV. */
async function render(kitSource, song, clipS, wantWav) {
    const lib = new Function(`${kitSource}; return { createOutput, createSoundKit, createSongTone, streakStep, SOUND_NAMES };`)();
    const RATE = 44100;
    const db = (x) => 20 * Math.log10(Math.max(1e-9, x));
    /** Nivel (dB) y pico de un trozo, en la banda donde más se oye: 300 Hz-5 kHz. */
    async function measure(buffer, a, b) {
        const ctx = new OfflineAudioContext(1, Math.ceil((b - a) * RATE), RATE);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 300 });
        const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 5000 });
        src.connect(hp).connect(lp).connect(ctx.destination);
        src.start(0, a, b - a);
        const d = (await ctx.startRendering()).getChannelData(0);
        let s = 0;
        for (const v of d) s += v * v;
        return db(Math.sqrt(s / d.length));
    }
    const peakOf = (buffer) => { let p = 0; for (let c = 0; c < buffer.numberOfChannels; c++) for (const v of buffer.getChannelData(c)) p = Math.max(p, Math.abs(v)); return p; };

    if (song === null) {
        const rows = [];
        for (const name of lib.SOUND_NAMES) {
            const ctx = new OfflineAudioContext(1, RATE * 3, RATE);
            lib.createSoundKit(ctx, ctx.destination).play(name, { at: 0, freq: 659, notes: [523, 659, 784], level: 4 });
            const b = await ctx.startRendering();
            const d = b.getChannelData(0);
            let last = 0;
            for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 0.003) last = i;
            rows.push({ name, peak: peakOf(b), lengthS: last / RATE, level: await measure(b, 0, 0.15) });
        }
        return { rows };
    }

    const bytes = Uint8Array.from(atob(song.audio), (c) => c.charCodeAt(0));
    const music = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(bytes.buffer);
    const tone = lib.createSongTone(song.tone);
    const inClip = song.hits.filter((h) => h.t >= song.from && h.t < song.from + clipS);
    async function mix({ songOn, soundsOn }) {
        const ctx = new OfflineAudioContext(2, RATE * clipS, RATE);
        const out = lib.createOutput(ctx);
        if (songOn) {
            const src = ctx.createBufferSource();
            src.buffer = music;
            src.connect(out.song);
            src.start(0, song.from, clipS);
        }
        if (soundsOn) {
            const kit = lib.createSoundKit(ctx, out.sfx, { maxLive: Infinity });
            const wave = music.getChannelData(0);
            for (const h of inClip) {
                const at = h.t - song.from;
                // Lo mismo que lee el juego: el último trozo de onda (AudioEngine.getRMS).
                let s = 0;
                for (let i = 0; i < 2048; i++) s += wave[Math.max(0, Math.floor(h.t * RATE) - i)] ** 2;
                const rms = Math.min(1, Math.sqrt(s / 2048) * 2.4);
                kit.play(h.action === 'charge' ? 'smash' : h.action === 'duck' ? 'duck' : 'jump', { at, rms });
                kit.play('beat', { at, rms, freq: tone?.noteAt(h.t, lib.streakStep(h.count, h.level)) ?? null, level: h.level });
                if (h.up && tone) kit.play('rise', { at, notes: [3, 5, 7].map((s) => tone.noteAt(h.t, s)) });
            }
        }
        return ctx.startRendering();
    }
    const [plain, sounds, both] = [await mix({ songOn: true, soundsOn: false }), await mix({ songOn: false, soundsOn: true }), await mix({ songOn: true, soundsOn: true })];
    const gaps = [];
    for (const h of inClip) {
        const a = h.t - song.from;
        if (a + 0.2 < clipS) gaps.push(await measure(sounds, a, a + 0.2) - await measure(plain, a, a + 0.2));
    }
    gaps.sort((a, b) => a - b);
    const wav = (buffer) => {
        const n = buffer.length;
        const view = new DataView(new ArrayBuffer(44 + n * 4));
        const text = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
        text(0, 'RIFF'); view.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, RATE, true); view.setUint32(28, RATE * 4, true);
        view.setUint16(32, 4, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, n * 4, true);
        const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
        for (let i = 0; i < n; i++) {
            view.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true);
            view.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true);
        }
        const bytes = new Uint8Array(view.buffer);
        let s = '';
        for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
        return btoa(s);
    };
    return {
        hits: inClip.length, toned: tone !== null, songPeak: peakOf(plain), bothPeak: peakOf(both),
        low: gaps[0], mid: gaps[Math.floor(gaps.length / 2)], high: gaps.at(-1),
        wavs: wantWav ? { sin: wav(plain), con: wav(both) } : null,
    };
}

const browser = await openBrowser({ port: 9361 });
try {
    const { rows } = await browser.run(render, kit, null, CLIP_S, false);
    console.log('sonido      pico   dura    nivel');
    for (const r of rows) console.log(`${r.name.padEnd(10)}  ${r.peak.toFixed(2)}  ${r.lengthS.toFixed(2)} s  ${r.level.toFixed(1)} dB`);
    console.log('\nLos golpes contra la canción, en su clímax (dB por debajo de ella: peor, mediana y mejor)');
    for (const slug of slugs) {
        const r = await browser.run(render, kit, songOf(slug), CLIP_S, out !== null);
        console.log(`${slug.padEnd(24)} ${String(r.hits).padStart(3)} golpes  ${r.low.toFixed(1)} · ${r.mid.toFixed(1)} · ${r.high.toFixed(1)}   pico ${r.songPeak.toFixed(2)} → ${r.bothPeak.toFixed(2)}${r.toned ? '' : '   (sin tono)'}`);
        if (r.wavs) for (const [name, data] of Object.entries(r.wavs)) writeFileSync(path.join(out, `${slug}-${name}-sonidos.wav`), Buffer.from(data, 'base64'));
    }
} finally {
    await browser.close();
}
