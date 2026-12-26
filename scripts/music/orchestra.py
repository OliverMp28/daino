"""Los instrumentos (T21): orquesta grabada, y las voces hechas con código.

Las grabaciones son de dos bibliotecas de dominio público (CC0), VSCO 2 Community Edition y
VCSL, de Versilian Studios. No van en el repositorio: `samples.py` las baja a
`storage/music-samples/`. Aquí se afinan, se igualan de volumen y se convierten en notas.

Todo es determinista: la misma partitura da el mismo sonido, muestra a muestra.
"""

import json
import os
import re
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

SR = 44100
SAMPLES = Path(os.environ.get('DAINO_SAMPLES', Path(__file__).resolve().parents[2] / 'storage' / 'music-samples'))

PITCH = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NAME = re.compile(r'(?:^|_)([A-G])(s?)(\d)(?=_|\.)')
LAYER = re.compile(r'_vl?(\d)(?=_|\.)')

hz = lambda midi: 440.0 * 2 ** ((np.asarray(midi, dtype=float) - 69) / 12)


def midi_of(name):
    """'C5' -> 72, 'Eb4' -> 63, 'F#3' -> 54."""
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', name)
    return PITCH[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) + 1)


# --------------------------- Grabaciones ---------------------------

def _f0(x, lo=30.0, hi=2400.0):
    """La altura de un trozo, por autocorrelación normalizada. None: no está claro."""
    x = x - x.mean()
    n = len(x)
    spec = np.abs(np.fft.rfft(x, 2 * n)) ** 2
    ac = np.fft.irfft(spec)[:n]
    energy = np.cumsum(x[::-1] ** 2)[::-1]
    head = np.cumsum(x ** 2)
    lags = np.arange(n)
    norm = head[n - 1 - lags] + energy
    nsdf = 2 * ac / np.maximum(norm, 1e-12)
    a, b = int(SR / hi), min(n - 2, int(SR / lo))
    seg = nsdf[a:b]
    if len(seg) < 3:
        return None
    peaks, _ = signal.find_peaks(seg)
    if len(peaks) == 0:
        return None
    best = seg[peaks].max()
    if best < 0.5:
        return None
    k = peaks[seg[peaks] >= 0.9 * best][0] + a
    y0, y1, y2 = nsdf[k - 1:k + 2]
    shift = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 + 1e-12)
    return SR / (k + shift)


class Sample:
    """Una grabación preparada: sin el silencio de delante y a la misma sonoridad que todas."""

    __slots__ = ('data', 'scale', 'midi', 'layer', 'onset', 'named', 'file')

    def __init__(self, meta, data):
        self.data = data
        for key in ('scale', 'midi', 'layer', 'onset', 'named', 'file'):
            setattr(self, key, meta[key])

    def read(self, n=None):
        return self.data[:n].astype(np.float32) * self.scale


def _prepare(path, longest):
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    x = x[:, :2]
    if sr != SR:
        g = np.gcd(sr, SR)
        x = signal.resample_poly(x, SR // g, sr // g, axis=0).astype(np.float32)
    env = _envelope(x)
    first = int(np.argmax(env > env.max() * 0.02))
    x = x[max(0, first - int(0.004 * SR)):][:int(longest * SR)]
    # Todas a la misma sonoridad: el volumen lo pone la partitura.
    x = x * (0.1 / max(_envelope(x, 0.25).max(), 1e-6))
    if path.parent.name in NAILS:
        # Una lengüeta que se pulsa con la uña: se redondea el chasquido y queda la nota.
        x = np.tanh(x / 0.24) * 0.24
    head = _envelope(x, 0.02)
    onset = int(np.argmax(head > 0.45 * head[:int(0.6 * SR)].max()))
    m = NAME.search(path.name)
    layer = LAYER.search(path.name)
    named = None if m is None else PITCH[m[1]] + (1 if m[2] else 0) + 12 * (int(m[3]) + 1)
    f = None if named is None else _f0(x[int(0.25 * SR):int(0.6 * SR)].mean(axis=1).astype(float))
    peak = float(np.abs(x).max()) or 1.0
    meta = {
        'file': path.name, 'named': named, 'layer': 1 if layer is None else int(layer[1]), 'onset': onset,
        'heard': None if f is None else float(69 + 12 * np.log2(f / 440)), 'scale': peak / 32767, 'frames': len(x),
    }
    return meta, np.round(x / peak * 32767).astype(np.int16)


def _tune(metas):
    """La altura de verdad de cada grabación: la nota del nombre, corregida con lo que suena."""
    pitched = [m for m in metas if m['named'] is not None]
    shifts = [12 * round((m['heard'] - m['named']) / 12) for m in pitched if m['heard'] is not None]
    # La octava, la que diga la mayoría: cada biblioteca numera a su manera.
    octave = int(np.median(shifts)) if shifts else 0
    for m in metas:
        m['midi'] = None if m['named'] is None else float(m['named'] + octave)
        if m['midi'] is not None and m['heard'] is not None:
            off = (m['heard'] - m['midi'] + 6) % 12 - 6
            if abs(off) < 0.7:
                m['midi'] += off


def _envelope(x, window=0.01):
    k = max(1, int(window * SR))
    p = signal.oaconvolve((x ** 2).mean(axis=1), np.ones(k) / k, mode='same')
    return np.sqrt(np.maximum(p, 0))


NAILS = {'kalimba'}
WEAK = {'Mbira6_Normal_MainSpirit_B4_k15_vl3_rr2.wav', 'Mbira6_Normal_MainSpirit_Ds4_k13_vl3_rr2.wav'}  # Casi todo golpe y apenas nota.
RINGING = {'piano', 'harp', 'gong', 'cym', 'bells', 'glass', 'glock'}


@lru_cache(maxsize=None)
def bank(name):
    """Todas las notas grabadas de un instrumento, preparadas una vez y guardadas."""
    ready = SAMPLES / '.ready'
    index, sound = ready / f'{name}.json', ready / f'{name}.npy'
    if not index.exists():
        files = [p for p in sorted((SAMPLES / name).glob('*.wav')) if p.name not in WEAK]
        if not files:
            raise FileNotFoundError(f'Faltan las grabaciones de {name}: python scripts/music/samples.py')
        ready.mkdir(exist_ok=True)
        made = [_prepare(p, 14 if name in RINGING else 9) for p in files]
        metas = [m for m, _ in made]
        _tune(metas)
        np.save(sound, np.concatenate([x for _, x in made]))
        index.write_text(json.dumps(metas), encoding='utf-8')
    metas = json.loads(index.read_text(encoding='utf-8'))
    data = np.load(sound, mmap_mode='r')
    out, at = [], 0
    for m in metas:
        out.append(Sample(m, data[at:at + m['frames']]))
        at += m['frames']
    return out


def _stretch(x, ratio):
    """Lee a otra velocidad (cúbica): `ratio` > 1 sube la altura."""
    n = int((len(x) - 4) / ratio)
    pos = np.arange(n) * ratio + 1
    i = pos.astype(np.int32)
    t = (pos - i).astype(np.float32)
    out = np.empty((n, 2), dtype=np.float32)
    for k in range(2):
        y = np.ascontiguousarray(x[:, k])
        a, b, c, d = y.take(i - 1), y.take(i), y.take(i + 1), y.take(i + 2)
        out[:, k] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
    return out


def _pick(name, midi, vel, seed):
    all_ = [s for s in bank(name) if s.midi is not None]
    layers = sorted({s.layer for s in all_})
    want = layers[min(len(layers) - 1, int(vel * len(layers)))]
    pool = [s for s in all_ if s.layer == want]
    near = min(abs(s.midi - midi) for s in pool)
    # Con otra intensidad más cerca en altura, esa: estirar mucho se nota más.
    if near > 4:
        pool = all_
        near = min(abs(s.midi - midi) for s in pool)
    same = [s for s in pool if abs(s.midi - midi) < near + 0.5]
    return same[seed % len(same)]


def _pitched(name, midi, vel, seed, seconds):
    # Lo corto se repite mucho (un dibujo de semicorcheas): con dos tomas por nota basta.
    if seconds < 6:
        return _again(name, round(midi, 2), round(vel, 1), seed % 2, np.ceil(seconds * 4) / 4)
    return _repitch(name, midi, vel, seed, seconds)


def _repitch(name, midi, vel, seed, seconds):
    s = _pick(name, midi, vel, seed)
    ratio = 2 ** ((midi - s.midi) / 12)
    return _stretch(s.read(int((seconds + 0.2) * SR * ratio) + 8), ratio), int(s.onset / ratio)


_again = lru_cache(maxsize=600)(_repitch)


def held(name, midi, dur, vel, *, seed=0, legato=False, release=0.22, attack=0.0):
    """Una nota sostenida. `legato`: se entra ya sonando. Devuelve (sonido, adelanto en muestras)."""
    x, onset = _pitched(name, midi, vel, seed, dur + release + 0.6)
    # Lo que tarda en hablar una cuerda no puede retrasar la nota: se entra más adentro.
    skip = min(int(0.09 * SR), onset) if legato else 0
    skip = max(skip, onset - int(0.12 * SR))
    x = x[skip:]
    onset -= skip
    n = int((dur + release) * SR) + onset
    if len(x) < n:
        x = _loop(x, n)
    x = x[:n].copy()
    fade = int(release * SR)
    x[-fade:] *= (np.cos(np.linspace(0, np.pi, fade)) * 0.5 + 0.5)[:, None].astype(np.float32)
    rise = int(max(attack, 0.05 if legato else 0.03 if skip else 0.003) * SR)
    x[:rise] *= (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, rise)))[:, None].astype(np.float32)
    return x * _gain(vel), min(onset, int(0.12 * SR))


def _loop(x, n):
    """Alarga una nota cruzando su parte estable consigo misma."""
    a, b = int(len(x) * 0.35), int(len(x) * 0.8)
    cross = min(int(0.35 * SR), (b - a) // 2)
    out = x[:b].copy()
    ramp = np.sqrt(np.linspace(0, 1, cross))[:, None].astype(np.float32)
    while len(out) < n:
        more = x[a:b].copy()
        out[-cross:] = out[-cross:] * ramp[::-1] + more[:cross] * ramp
        out = np.concatenate([out, more[cross:]])
    return out


def struck(name, midi, dur, vel, *, seed=0, release=None):
    """Una nota que se golpea o se pulsa y se deja sonar. `release`: se apaga al soltarla."""
    x, onset = _pitched(name, midi, vel, seed, min(12, dur + 4) if release is None else dur + release + 0.2)
    if release is not None:
        n = min(len(x), int((dur + release) * SR) + onset)
        x = x[:n].copy()
        fade = min(n, int(release * SR))
        x[-fade:] *= (np.linspace(1, 0, fade) ** 1.6)[:, None].astype(np.float32)
    return _soft_edge(x) * _gain(vel), min(onset, int(0.06 * SR))


def hit(name, pattern, vel, *, seed=0, tune=0.0, dur=None):
    """Un golpe de percusión: el archivo cuyo nombre contiene `pattern`."""
    pool = [s for s in bank(name) if re.search(pattern, s.file)]
    if not pool:
        raise KeyError(f'{name}: nada con {pattern}')
    s = pool[seed % len(pool)]
    x = _struck_skin(s, round(tune * 4) / 4, 7 if name in RINGING or name in ('giant', 'bd') and vel > 0.9 else 2.6)
    if dur is not None and len(x) > dur * SR:
        x = x[:int(dur * SR)].copy()
        fade = min(len(x), int(0.25 * SR))
        x[-fade:] *= (np.linspace(1, 0, fade) ** 2)[:, None].astype(np.float32)
    return _soft_edge(x) * _gain(vel), 0


def _soft_edge(x, seconds=0.0015):
    """Hay grabaciones cortadas a ras del golpe: sin esta rampa, chascan."""
    n = min(len(x), int(seconds * SR))
    x = x.copy()
    x[:n] *= np.linspace(0, 1, n)[:, None].astype(np.float32)
    return x


@lru_cache(maxsize=300)
def _struck_skin(sample, tune, longest):
    ratio = 2 ** (tune / 12)
    x = sample.read(int(longest * SR * ratio))
    x = _stretch(x, ratio) if tune else x
    fade = min(len(x), SR)
    x[-fade:] *= np.linspace(1, 0, fade)[:, None].astype(np.float32)
    return x


def _gain(vel):
    return float(vel) ** 1.5


# --------------------------- Voces hechas con código ---------------------------

def _adsr(n, a, d, s, r):
    """Envolvente de `n` muestras más la caída `r`."""
    a, d, r = (max(1, int(v * SR)) for v in (a, d, r))
    env = np.full(n + r, s, dtype=np.float64)
    up = min(a, n)
    env[:up] = np.linspace(0, 1, a)[:up]
    if n > a:
        m = min(d, n - a)
        env[a:a + m] = 1 + (s - 1) * (1 - np.exp(-4 * np.linspace(0, 1, d)[:m])) / (1 - np.exp(-4))
    env[n:] = env[n - 1] * np.exp(-5 * np.linspace(0, 1, r))
    env[-64:] *= np.linspace(1, 0, 64)
    return env


def _pulse(phase, width, dt):
    """Onda de pulso sin dientes de sierra digitales (polyBLEP). `phase` en vueltas."""
    p = phase % 1.0
    y = np.where(p < width, 1.0, -1.0) - (2 * width - 1)
    return y + _blep(p, dt) - _blep((p + 1 - width) % 1.0, dt)


def _saw(phase, dt):
    p = phase % 1.0
    return 2 * p - 1 - _blep(p, dt)


def _blep(p, dt):
    y = np.zeros_like(p)
    a = p < dt
    t = p[a] / dt[a]
    y[a] = 2 * t - t * t - 1
    b = p > 1 - dt
    t = (p[b] - 1) / dt[b]
    y[b] = t * t + 2 * t + 1
    return y


def chip(midi, dur, vel, *, width=0.25, slide=None, vibrato=1.0, soft=0.5, release=0.12):
    """Una onda de pulso, la de las consolas de 8 bits. `slide`: desde qué nota llega."""
    n = int(dur * SR)
    r = release
    env = _adsr(n, 0.004 + 0.02 * soft, 0.18, 0.62, r)
    t = np.arange(len(env)) / SR
    f = np.full(len(env), float(midi))
    if slide is not None:
        f += (slide - midi) * np.exp(-t / 0.018)
    # El vibrato llega tarde, como en una voz.
    f += vibrato * 0.16 * np.clip((t - 0.28) / 0.35, 0, 1) * np.sin(2 * np.pi * 5.4 * t)
    freq = hz(f)
    phase = np.cumsum(freq) / SR
    dt = freq / SR
    y = 0.8 * _pulse(phase, width, dt) + 0.2 * _pulse(phase * 0.5, 0.5, dt * 0.5) * (1 - soft)
    cut = min(0.45 * SR, float(hz(midi)) * (4.5 + 9 * vel * (1 - 0.6 * soft)))
    y = signal.sosfilt(signal.butter(2, cut, fs=SR, output='sos'), y)
    y = y * env * 0.15 * _gain(vel)
    return np.stack([y, y], axis=1).astype(np.float32), 0


# La voz del Dino: cuánto suena cada armónico, cuánto dura el brillo del principio y cuánto aire lleva.
# La onda de pulso pelada (`chip`) tiene todos los armónicos arriba y chirría; estas los apagan pronto.
VOICES = {
    'round': dict(partials=(1, .34, .27, .13, .11, .06, .05), bright=.88, spark=.10, air=.05, vibrato=1.0, scoop=.22),
    'whistle': dict(partials=(1, .05, .02), bright=.5, spark=.2, air=.30, vibrato=1.5, scoop=.45),
    'box': dict(partials=(1, .12, .22, .08, .10), bright=.6, spark=.06, air=0, vibrato=.3, scoop=0, ring=.45),
}


def dino(midi, dur, vel, *, soft=0.5, width=0.25, vibrato=1.0, release=0.12, slide=None, style='round', seed=0):
    """La voz del Dino: de consola, pero redonda. `soft`: de 0 (delante de la orquesta) a 1 (a solas)."""
    if style == 'pulse':
        return chip(midi, dur, vel, width=width, vibrato=vibrato, soft=soft, release=release)
    v = VOICES[style]
    n = int(dur * SR)
    env = _adsr(n, 0.008 + 0.022 * soft, 0.22, 0.74, max(release, 0.1))
    t = np.arange(len(env)) / SR
    if 'ring' in v:
        env = env * (v['ring'] + (1 - v['ring']) * np.exp(-t / 0.28)) * 1.25
    wave = v['vibrato'] * vibrato * 0.13 * np.clip((t - 0.26) / 0.4, 0, 1) * np.sin(2 * np.pi * 5.1 * t)
    line = midi + wave - v['scoop'] * np.exp(-t / 0.03)
    if slide is not None:
        line = line + (slide - midi) * np.exp(-t / 0.02)
    # El brillo entra con la nota y se va: es lo que hace que hable en vez de pitar.
    glow = v['bright'] * (1.12 - 0.42 * soft) + (0.55 * (1 - 0.6 * soft)) * np.exp(-t / v['spark'])
    out = np.zeros((len(env), 2))
    for detune, left in ((-0.035, 0.62), (0.035, 0.38)):
        phase = 2 * np.pi * np.cumsum(hz(line + detune)) / SR + (0.4 if detune > 0 else 0)
        y = np.zeros(len(env))
        for k, a in enumerate(v['partials'], 1):
            if hz(midi) * k < 0.42 * SR:
                y += a * np.sin(k * phase) * np.minimum(1.25, glow) ** (k - 1)
        out[:, 0] += y * left
        out[:, 1] += y * (1 - left)
    if v['air']:
        f = float(hz(midi)) * 2
        rng = np.random.default_rng(300 + seed)
        band = signal.butter(1, [f * 0.8, min(0.45 * SR, f * 1.7)], 'band', fs=SR, output='sos')
        breath = signal.sosfilt(band, rng.standard_normal((len(env), 2)), axis=0)
        out += v['air'] * breath * (0.35 + 1.6 * np.exp(-t / 0.05))[:, None]
    return (out * env[:, None] * 0.2 * _gain(vel)).astype(np.float32), 0


def organ(midi, dur, vel, *, release=0.5, seed=0):
    """Un órgano de tubos: varios registros a la vez, cada tubo con su afinación."""
    n = int(dur * SR)
    env = _adsr(n, 0.07, 0.1, 1.0, release)
    t = np.arange(len(env)) / SR
    rng = np.random.default_rng(700 + int(midi))
    out = np.zeros((len(env), 2))
    for ratio, level in ((0.5, .7), (1, 1.0), (2, .62), (3, .28), (4, .34), (6, .12), (8, .12)):
        if hz(midi) * ratio * 3 > 0.42 * SR:
            continue
        f = float(hz(midi + rng.normal(0, 0.025))) * ratio
        phase = 2 * np.pi * f * t + rng.random() * 6.28
        y = level * (np.sin(phase) + 0.22 * np.sin(2 * phase) + 0.10 * np.sin(3 * phase))
        pan = 0.25 + 0.5 * rng.random()
        out[:, 0] += y * np.cos(pan * np.pi / 2)
        out[:, 1] += y * np.sin(pan * np.pi / 2)
    out *= (1 + 0.035 * np.sin(2 * np.pi * 5.6 * t))[:, None]
    return (out * env[:, None] * 0.075 * _gain(vel)).astype(np.float32), 0


def neon(midi, dur, vel, *, seed=0, bright=1.0, attack=0.02, release=0.35):
    """Sintetizador analógico: tres sierras apenas desafinadas y un filtro que se abre."""
    n = int(dur * SR)
    env = _adsr(n, attack, 0.5, 0.7, release)
    t = np.arange(len(env)) / SR
    rng = np.random.default_rng(1000 + seed * 7 + int(midi))
    out = np.zeros((len(env), 2))
    for detune, pan in ((-0.07, 0.25), (0.0, 0.5), (0.075, 0.75)):
        f = hz(midi + detune + 0.08 * np.clip((t - 0.35) / 0.4, 0, 1) * np.sin(2 * np.pi * 4.8 * t))
        ph = np.cumsum(f) / SR + rng.random()
        y = _saw(ph, f / SR)
        out[:, 0] += y * np.cos(pan * np.pi / 2)
        out[:, 1] += y * np.sin(pan * np.pi / 2)
    open_ = float(hz(midi)) * (2.2 + 6 * vel * bright)
    out = _sweep(out, np.minimum(0.4 * SR, open_ * (0.45 + 0.75 * np.minimum(1, env) ** 1.5)))
    return (out * env[:, None] * 0.075 * _gain(vel)).astype(np.float32), 0


def _sweep(x, cutoff, block=256):
    """Filtro paso bajo que se mueve: por trozos, sin perder su estado."""
    y = np.empty_like(x)
    zi = np.zeros((1, 2, x.shape[1]))
    for a in range(0, len(x), block):
        sos = signal.butter(2, float(np.clip(cutoff[min(a, len(cutoff) - 1)], 60, 0.45 * SR)), fs=SR, output='sos')
        y[a:a + block], zi = signal.sosfilt(sos, x[a:a + block], axis=0, zi=zi)
    return y


VOWELS = {  # Formantes: frecuencia, ancho, peso.
    'a': ((730, 90, 1.0), (1150, 110, 0.6), (2600, 160, 0.25), (3400, 220, 0.12)),
    'o': ((430, 70, 1.0), (820, 90, 0.45), (2500, 160, 0.12), (3300, 220, 0.06)),
    'u': ((320, 60, 1.0), (760, 90, 0.25), (2300, 160, 0.05), (3200, 220, 0.03)),
}


def choir(midi, dur, vel, *, vowel='a', seed=0, attack=0.35, release=0.7, singers=7):
    """Un coro: varias voces, cada una con su afinación y su temblor, por la forma de una vocal."""
    n = int(dur * SR)
    env = _adsr(n, attack, 0.4, 0.92, release)
    t = np.arange(len(env)) / SR
    rng = np.random.default_rng(5000 + seed * 13 + int(midi))
    out = np.zeros((len(env), 2))
    for i in range(singers):
        wob = 0.10 * np.sin(2 * np.pi * (4.6 + rng.random() * 1.2) * t + rng.random() * 6.28) * np.clip(t / 0.8, 0, 1)
        drift = 0.05 * np.sin(2 * np.pi * (0.3 + rng.random() * 0.5) * t + rng.random() * 6.28)
        f = hz(midi + (rng.random() - 0.5) * 0.18 + wob + drift)
        y = _saw(np.cumsum(f) / SR + rng.random(), f / SR)
        late = int(rng.random() * 0.03 * SR)
        y = np.concatenate([np.zeros(late), y])[:len(env)]
        pan = 0.1 + 0.8 * i / max(1, singers - 1)
        out[:, 0] += y * np.cos(pan * np.pi / 2)
        out[:, 1] += y * np.sin(pan * np.pi / 2)
    breath = rng.standard_normal((len(env), 2)) * 0.35
    src = out + breath
    y = np.zeros_like(src)
    for f, bw, w in VOWELS[vowel]:
        b, a = signal.iirpeak(f, f / bw, fs=SR)
        y += w * signal.lfilter(b, a, src, axis=0)
    y += 0.03 * signal.sosfilt(signal.butter(1, 900, fs=SR, output='sos'), src, axis=0)
    return (y * env[:, None] * 0.16 * _gain(vel)).astype(np.float32), int(0.06 * SR)


def sub(midi, dur, vel, *, release=0.12, drop=0.0):
    """El grave que se nota en el pecho. `drop`: semitonos que cae."""
    n = int(dur * SR)
    env = _adsr(n, 0.012, 0.3, 0.8, release)
    t = np.arange(len(env)) / SR
    f = hz(midi - drop * (1 - np.exp(-t / max(0.05, dur * 0.35))))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR)
    y = np.tanh(1.6 * y) * env * 0.2 * _gain(vel)
    return np.stack([y, y], axis=1).astype(np.float32), 0


def air(dur, vel, *, start=300.0, end=300.0, q=0.7, seed=0, attack=0.4, release=0.4, curve=1.0):
    """Viento, o una subida: ruido por una banda que se mueve."""
    n = int(dur * SR)
    env = _adsr(n, attack, 0.1, 1.0, release)
    rng = np.random.default_rng(9000 + seed)
    x = rng.standard_normal((len(env), 2))
    pos = np.clip(np.arange(len(env)) / max(1, n), 0, 1) ** curve
    fc = start * (end / start) ** pos
    y = np.empty_like(x)
    zi = np.zeros((1, 2, 2))
    for a in range(0, len(x), 256):
        f = float(np.clip(fc[a], 40, 0.42 * SR))
        lo, hi = f / 2 ** (0.5 / q), min(0.45 * SR, f * 2 ** (0.5 / q))
        sos = signal.butter(1, [lo, hi], 'band', fs=SR, output='sos')
        y[a:a + 256], zi = signal.sosfilt(sos, x[a:a + 256], axis=0, zi=zi)
    return (y * env[:, None] * 0.12 * _gain(vel)).astype(np.float32), 0


# La nota de cada timbal grabado (los tres primeros parciales van en 1 : 1,5 : 2).
TIMPANI = {1: 41.5, 2: 46.8, 3: 49.5, 4: 52.0, 5: 54.6}


def timpani(midi, vel, *, seed=0, dur=None):
    drum = min(TIMPANI, key=lambda k: abs(TIMPANI[k] - midi))
    layer = 1 if vel < 0.45 else 3 if vel < 0.8 or drum == 1 else 4
    return hit('timp', f'Timpani{drum}_Hit_v{layer}', vel, seed=seed, tune=midi - TIMPANI[drum], dur=dur)


def tick(dur, vel, *, seed=0, bright=1.0):
    """Un charles de consola de 8 bits: ruido a escalones, muy corto."""
    n = int(dur * SR)
    rng = np.random.default_rng(seed % 7)
    step = 3 if bright >= 1 else 6
    x = np.repeat(rng.choice([-1.0, 1.0], n // step + 1), step)[:n]
    x = signal.sosfilt(signal.butter(2, 5200 * bright, 'high', fs=SR, output='sos'), x)
    x = x * np.exp(-np.arange(n) / SR / (dur * 0.28)) * 0.09 * _gain(vel)
    return np.stack([x, x], axis=1).astype(np.float32), 0
