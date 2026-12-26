"""La mesa de mezclas (T21): pistas, salas y máster.

Una pista es un instrumento en un sitio. Se escribe por compases y pulsos; la mezcla suma
las pistas, les pone sala y deja la pieza a la sonoridad que se pida.
"""

import re

import numpy as np
from scipy import signal

import orchestra as o

SR = o.SR
db = lambda v: 10 ** (v / 20)


class Song:
    """Una pieza, o un trozo: `first` y `last` dicen qué compases se graban en este pase."""

    def __init__(self, bpm, bars, tail=6.0, seed=1, first=1, last=None):
        self.bpm = bpm
        self.beat = 60 / bpm
        self.bars = bars
        self.total = int((bars * 4 * self.beat + tail) * SR)
        # Un compás de margen por delante: hay sonidos que empiezan antes de su sitio.
        self.start = max(0, int((first - 3) * 4 * self.beat * SR))
        end = self.total if last is None else min(self.total, int((last * 4 * self.beat + tail) * SR))
        self.length = end - self.start
        self.tracks = {}
        self.rng = np.random.default_rng(seed)
        self.moves = []
        self.levels = {}  # Sonoridad de cada pista, cada cuatro compases: la mezcla, en números.
        self.score = []  # (pista, midi, segundo, duración, fuerza): para mirarla y comprobarla

    def at(self, bar, beat=0.0):
        """Segundo en que cae un pulso (desde 0) de un compás (desde 1)."""
        return ((bar - 1) * 4 + beat) * self.beat

    def ride(self, *points):
        """El volumen de todo a la vez: (compás, dB)."""
        self.moves += points

    def track(self, name, **options):
        self.tracks[name] = Track(self, name, **options)
        return self.tracks[name]


class Track:
    def __init__(self, song, name, level=0.0, pan=0.0, hall=-14.0, room=None, low=None, high=None,
                 shelf=None, width=1.0, echo=None, melody=False):
        self.song, self.name = song, name
        self.level, self.pan, self.hall, self.room = level, pan, hall, room
        self.low, self.high, self.shelf, self.width, self.echo = low, high, shelf, width, echo
        self.melody = melody
        self.x = None
        self.moves = []
        self.count = 0

    # ----- Escribir -----

    def put(self, sound, seconds, gain=1.0, pan=0.0):
        x, lead = sound
        if self.x is None:
            self.x = np.zeros((self.song.length, 2), dtype=np.float32)
        a = int(seconds * SR) - lead - self.song.start
        if a < 0:
            x, a = x[-a:], 0
        b = min(len(self.x), a + len(x))
        if b <= a:
            return
        if pan:
            x = x[:b - a] * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], dtype=np.float32) * 1.414
        self.x[a:b] += x[:b - a] * np.float32(gain)

    def ride(self, *points):
        """El volumen a lo largo de la pieza: (compás, dB), en línea recta entre puntos."""
        self.moves += points
        return self

    def play(self, voice, text, bar, vel=0.6, to=None, beat=0.0, up=0, players=1, spread=0.25,
             loose=0.006, swell=0.0, hold=1.0, contour=0.05, **options):
        """Toca una línea: 'G4:2 C5:1 -:1 | D4+F4:4'. `to`: fuerza al final de la línea.

        `contour`: una melodía aprieta al subir y cede al bajar, como quien canta.
        """
        notes = parse(text)
        total = sum(d for _, d, _ in notes) or 1
        tops = [max(p) for p, _, _ in notes if p]
        middle = sum(tops) / len(tops) if tops else 0
        t = 0.0
        song = self.song
        for i, (pitches, dur, accent) in enumerate(notes):
            v = vel + ((to if to is not None else vel) - vel) * t / total
            v *= 1 + (contour * (max(pitches) - middle) / 5 if pitches else 0)
            v = min(1.0, v * (1.18 if accent else 1.0))
            for midi in pitches:
                start = song.at(bar, beat + t)
                seconds = dur * song.beat * hold
                song.score.append((self.name, midi + up, start, dur * song.beat, v))
                for p in range(players):
                    self.count += 1
                    cents = 0 if players == 1 else (p - (players - 1) / 2) * 0.09 + song.rng.normal(0, 0.02)
                    late = song.rng.normal(0, loose) + (abs(song.rng.normal(0, 0.012)) if p else 0)
                    x, lead = voice(midi + up + cents, seconds, v, seed=self.count, first=(i == 0), **options)
                    if swell and dur * song.beat > 0.7:
                        x = x * _bloom(len(x), swell)
                    side = 0 if players == 1 else spread * (2 * p / (players - 1) - 1)
                    self.put((x, lead), start + late, 1 / np.sqrt(players), side)
            t += dur
        return self

    # ----- Mezclar -----

    def render(self):
        x = self.x
        if self.moves:
            x = x * _automation(self.song, self.moves)
        if self.low:
            x = signal.sosfilt(signal.butter(2, self.low, 'high', fs=SR, output='sos'), x, axis=0)
        if self.high:
            x = signal.sosfilt(signal.butter(2, self.high, 'low', fs=SR, output='sos'), x, axis=0)
        if self.shelf:
            x = _shelf(x, *self.shelf)
        if self.width != 1:
            mid, side = x.mean(axis=1), (x[:, 0] - x[:, 1]) / 2 * self.width
            x = np.stack([mid + side, mid - side], axis=1)
        if self.pan:
            x = x * np.array([np.cos((self.pan + 1) * np.pi / 4), np.sin((self.pan + 1) * np.pi / 4)]) * 1.2
        return (x * db(self.level)).astype(np.float32)


def _automation(song, moves):
    points = sorted(moves)
    grid = np.arange(0, song.length, 256)
    curve = np.interp((grid + song.start) / SR, [song.at(b) for b, _ in points], [g for _, g in points])
    return np.interp(np.arange(song.length), grid, db(curve))[:, None].astype(np.float32)


def _bloom(n, amount):
    """Una nota larga respira: crece y cede."""
    t = np.linspace(0, 1, n)
    return (1 - amount * (1 - np.sin(np.pi * np.clip(t * 0.9 + 0.08, 0, 1)) ** 0.7))[:, None].astype(np.float32)


TOKEN = re.compile(r'([^:]+):([\d.]+)(\^?)')


def parse(text):
    out = []
    for token in text.replace('|', ' ').split():
        m = TOKEN.fullmatch(token)
        if m is None:
            raise ValueError(f'No se entiende «{token}»')
        pitches = [] if m[1] == '-' else [o.midi_of(p) for p in m[1].split('+')]
        out.append((pitches, float(m[2]), m[3] == '^'))
    return out


def beats(text):
    return sum(d for _, d, _ in parse(text))


# ----- Las voces, con la misma forma: voz(altura, segundos, fuerza, seed, first, …) -----

def sustained(name, **fixed):
    def voice(midi, dur, vel, seed=0, first=True, **options):
        return o.held(name, midi, dur, vel, seed=seed, legato=not first, **{**fixed, **options})
    return voice


def plucked(name, **fixed):
    def voice(midi, dur, vel, seed=0, first=True, **options):
        return o.struck(name, midi, dur, vel, seed=seed, **{**fixed, **options})
    return voice


def made(fn, **fixed):
    def voice(midi, dur, vel, seed=0, first=True, **options):
        extra = {**fixed, **options}
        if 'seed' in fn.__kwdefaults__:
            extra['seed'] = seed
        return fn(midi, dur, vel, **extra)
    return voice


# ----- Salas -----

def hall_ir(seconds=2.6, dark=0.45, predelay=0.024, seed=3):
    """Una sala: ruido que se apaga, antes los agudos que los graves, y unas primeras paredes."""
    n = int(seconds * 1.25 * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    out = np.zeros((n, 2))
    edges = [90, 250, 700, 2000, 5000, 11000]
    decay = [1.05, 1.1, 1.0, 0.82, 0.55, 0.32]
    for i, f in enumerate(edges):
        band = rng.standard_normal((n, 2))
        hi = min(edges[i + 1] if i + 1 < len(edges) else 16000, 0.45 * SR)
        band = signal.sosfilt(signal.butter(1, [f, hi], 'band', fs=SR, output='sos'), band, axis=0)
        rt = seconds * decay[i] * (1 - dark * 0.35 * i / len(edges))
        out += band * (10 ** (-3 * t / rt))[:, None] * (1 - dark * 0.12 * i)
    out *= np.minimum(1, t / 0.035)[:, None] ** 0.7
    pre = int(predelay * SR)
    ir = np.concatenate([np.zeros((pre, 2)), out])
    for k in range(9):
        at = int((0.011 + 0.075 * rng.random()) * SR)
        ir[at, k % 2] += rng.choice([-1, 1]) * 5 * (1 - at / SR / 0.1)
    return (ir / np.sqrt((ir ** 2).sum(axis=0))).astype(np.float32)


def _shelf(x, freq, gain):
    """Estantería: sube o baja todo lo que hay por encima de `freq` (dB)."""
    a = 10 ** (gain / 40)
    w = 2 * np.pi * freq / SR
    c, s = np.cos(w), np.sin(w) / np.sqrt(2)
    r = 2 * np.sqrt(a) * s
    b = [a * ((a + 1) + (a - 1) * c + r), -2 * a * ((a - 1) + (a + 1) * c), a * ((a + 1) + (a - 1) * c - r)]
    d = [(a + 1) - (a - 1) * c + r, 2 * ((a - 1) - (a + 1) * c), (a + 1) - (a - 1) * c - r]
    return signal.lfilter(np.array(b) / d[0], np.array(d) / d[0], x, axis=0)


def _bell(x, freq, gain, q=1.0):
    a = 10 ** (gain / 40)
    w = 2 * np.pi * freq / SR
    al = np.sin(w) / (2 * q)
    b = [1 + al * a, -2 * np.cos(w), 1 - al * a]
    d = [1 + al / a, -2 * np.cos(w), 1 - al / a]
    return signal.lfilter(np.array(b) / d[0], np.array(d) / d[0], x, axis=0)


# ----- Máster -----

def mix(song, *, mute=(), only=None):
    """Suma las pistas con sus salas. Devuelve la mezcla sin masterizar."""
    n = song.length
    dry, hall, room, echo = (np.zeros((n, 2), dtype=np.float32) for _ in range(4))
    for name, track in song.tracks.items():
        if name in mute or (only and name not in only) or track.x is None:
            continue
        x = track.render()
        song.levels[name] = [round(v, 1) for v in loudness_by_bar(song, x)]
        dry += x
        if track.hall is not None:
            hall += x * db(track.hall)
        if track.room is not None:
            room += x * db(track.room)
        if track.echo is not None:
            echo += x * db(track.echo)
    if np.any(echo):
        # Un eco de corchea con puntillo, a un lado y a otro.
        step = int(0.75 * song.beat * SR)
        for k in range(1, 5):
            y = np.zeros_like(echo)
            y[step * k:] = echo[:-step * k] * 0.5 ** (k - 1)
            y[:, k % 2] *= 0.35
            dry += y
            hall += y * 0.3
    hall = signal.sosfilt(signal.butter(1, 160, 'high', fs=SR, output='sos'), hall, axis=0)
    wet = _convolve(hall, hall_ir())
    near = _convolve(room, hall_ir(0.7, 0.3, 0.006, 8)) if np.any(room) else 0
    out = dry + wet + near
    return out * _automation(song, song.moves) if song.moves else out


def weigh(x):
    """El filtro con el que se mide la sonoridad (ITU-R BS.1770, aproximado)."""
    x = _shelf(x, 1500, 4.0)
    return signal.sosfilt(signal.butter(2, 38, 'high', fs=SR, output='sos'), x, axis=0)


def loudness_by_bar(song, x, bars=4):
    step = int(bars * 4 * song.beat * SR)
    first = int(np.ceil(song.start / step)) * step - song.start
    p = (weigh(x) ** 2).sum(axis=1)
    return [float(-0.7 + 10 * np.log10(p[a:a + step].mean() + 1e-12)) for a in range(first, len(x) - step // 2, step)]


def _convolve(x, ir):
    y = signal.oaconvolve(x, ir, axes=0)[:len(x)]
    cross = signal.oaconvolve(x[:, ::-1], ir[::-1][::-1, ::-1], axes=0)[:len(x)]
    return 0.8 * y + 0.35 * cross


def master(x, ceiling=-1.0, drive=0.0, glue=2.0, threshold=-16.0):
    """Limpia el subgrave, junta la mezcla y la lleva al techo sin que se note."""
    x = signal.sosfilt(signal.butter(2, 28, 'high', fs=SR, output='sos'), x, axis=0)
    # Menos bulto en los medios, más pecho y más aire.
    x = _bell(x, 480, -2.4, 0.7)
    x = _bell(x, 62, 2.5, 0.8)
    x = _shelf(x, 6500, 4.0)
    x = x * db(drive)
    # Compresor suave de mezcla.
    level = _follow((x ** 2).mean(axis=1), 0.03, 0.25)
    over = np.maximum(0, 10 * np.log10(level + 1e-12) - threshold)
    x = x * db(-over * (1 - 1 / glue))[:, None]
    return limiter(x, ceiling)


def _follow(p, attack, release, hop=64):
    k = len(p) // hop
    q = p[:k * hop].reshape(k, hop).mean(axis=1)
    a, r = np.exp(-hop / SR / attack), np.exp(-hop / SR / release)
    out = np.empty(k)
    y = 0.0
    for i, v in enumerate(q):
        c = a if v > y else r
        y = c * y + (1 - c) * v
        out[i] = y
    return np.interp(np.arange(len(p)), np.arange(k) * hop + hop / 2, out)


def limiter(x, ceiling=-1.0, look=0.004, release=0.12):
    """Limitador con vistazo adelante, sobre el pico real (a cuatro veces la frecuencia)."""
    top = db(ceiling)
    peak = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(axis=1)
    peak = peak[:len(x) * 4].reshape(-1, 4).max(axis=1)
    need = np.minimum(1, top / np.maximum(peak, 1e-9))
    w = int(look * SR)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    low = minimum_filter1d(need, 2 * w + 1)
    hop = 32
    k = len(low) // hop + 1
    small = np.array([low[i * hop:(i + 1) * hop].min() if i * hop < len(low) else 1 for i in range(k)])
    c = np.exp(-hop / SR / release)
    y = 1.0
    for i, v in enumerate(small):
        y = v if v < y else c * y + (1 - c) * v
        small[i] = y
    gain = np.minimum(np.interp(np.arange(len(x)), np.arange(k) * hop, small), low)
    return np.clip(x * uniform_filter1d(gain, w)[:, None], -top, top)
