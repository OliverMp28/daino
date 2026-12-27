"""La banda (T21): quién toca, dónde se sienta y los dibujos que se repiten en varias piezas."""

from dataclasses import dataclass, field

import orchestra as o
from mixer import Song, made, plucked, sustained

violins, violas, cellos, basses = (sustained(n) for n in ('violin', 'viola', 'cello', 'bass'))
solo_violin, tremolo = sustained('svln'), sustained('violin_tr')
horns, trombones, tubas, trumpets = (sustained(n) for n in ('horn', 'tbn', 'tuba', 'trumpet'))
flute, ocarina = sustained('flute'), sustained('ocarina')
violins_s, violas_s, cellos_s = (plucked(n, release=0.12) for n in ('violin_sp', 'viola_sp', 'cello_sp'))
# Lo que se pulsa se apaga pronto: si no, cada acorde suena encima del anterior.
harp, kalimba, glock = (plucked(n, release=r) for n, r in (('harp', 1.6), ('kalimba', 1.3), ('glock', 1.2)))
marimba, bells = plucked('marimba'), plucked('bells')
piano = plucked('piano', release=0.9)
chip, neon, choir, sub, organ = made(o.dino), made(o.neon), made(o.choir), made(o.sub), made(o.organ)


@dataclass
class Piece:
    """Una pieza. `takes`: lo que se graba de una vez, (primer compás, último, quién lo escribe, cuánto cuesta).

    Las tomas se suman: la mezcla es lineal, así que grabarlas por separado da lo mismo.
    """

    bpm: float
    bars: int
    takes: list
    parts: list = field(default_factory=list)
    tail: float = 6.0
    drive: float = 4.5
    loop: bool = False
    skip: float = 0  # Pulsos que se quitan del principio.

    def build(self, take):
        first, last, write, _ = self.takes[take]
        s = Song(self.bpm, self.bars, tail=self.tail, seed=take + 1, first=first, last=None if last is None else last + 2)
        desk(s)
        write(s)
        return s


def desk(s):
    """Cada instrumento en su sitio, como se sienta una orquesta."""
    t = s.track
    # La melodía y las voces propias del juego.
    t('dino', level=1.2, hall=-15, room=-14, echo=-21, melody=True)
    t('arcade', level=2, pan=0.12, hall=-14, low=300)
    t('neon', level=6.5, pan=0.1, hall=-13, echo=-16, low=140)
    t('neon-arp', level=3, pan=-0.2, hall=-16, echo=-14, low=300)
    t('neon-bass', level=5, hall=None, high=1400)
    # Cuerdas.
    t('violins', level=2, pan=-0.4, hall=-8, low=180)
    t('violins2', level=-1, pan=-0.15, hall=-8, low=180)
    t('violas', level=0, pan=0.18, hall=-9, low=120)
    t('cellos', level=1, pan=0.26, hall=-10, low=60)
    t('basses', level=1, pan=0.12, hall=-14, high=2500)
    t('short-high', level=-3, pan=-0.3, hall=-11, low=200)
    t('short-low', level=-2.5, pan=0.25, hall=-13, low=80)
    t('solo', level=-1, pan=-0.2, hall=-3, low=250)
    t('tremolo', level=-3, pan=-0.2, hall=-7, low=200)
    # Viento.
    t('horns', level=1, pan=-0.25, hall=-7, low=90)
    t('trombones', level=0, pan=0.35, hall=-9, low=50)
    t('tubas', level=-1, pan=0.3, hall=-12, high=1800)
    t('trumpets', level=-2, pan=0.15, hall=-8, low=180)
    t('flute', level=-3, pan=-0.12, hall=-7, low=300)
    t('ocarina', level=-1, pan=0.22, hall=-7, low=300)
    # Lo que se pulsa.
    t('kalimba', level=0, pan=-0.14, hall=-12, room=-12, low=150)
    t('marimba', level=-3, pan=0.3, hall=-13, room=-12, low=100)
    t('harp', level=-2, pan=-0.28, hall=-10, low=60)
    t('glock', level=-7, pan=0.4, hall=-9, low=500)
    t('bells', level=-4, pan=0.3, hall=-6, low=150)
    t('piano', level=1, pan=-0.05, hall=-9, room=-14, width=0.8)
    # Coro y grave.
    t('choir', level=0, hall=-5, low=140)
    t('sub', level=-1, hall=None, high=160)
    t('organ', level=-3, hall=-6, low=30)
    # Percusión.
    t('giant', level=0, hall=-11, room=-12, low=30)
    t('taiko', level=-2, hall=-10, room=-10, low=45)
    t('snare', level=0, pan=0.1, hall=-10, room=-10, low=140)
    t('hand', level=1, pan=0.12, hall=-14, room=-10, low=60)
    t('timpani', level=-3, pan=0.2, hall=-9, low=40)
    t('metal', level=-5, pan=-0.1, hall=-10, low=250)
    t('ticks', level=3, pan=0.15, hall=None, room=-16)
    t('air', level=-6, hall=-9)


# ----- Dibujos que se repiten -----

def steps(s, track, name, pictures, pattern, bar, vel=0.6, to=None, bars=1, tune=0.0, dur=None):
    """Percusión por semicorcheas: '1' a '9' es la fuerza, '.' es silencio."""
    grid = pattern.replace(' ', '')
    total = len(grid) * bars
    tr = s.tracks[track]
    for i in range(total):
        c = grid[i % len(grid)]
        if c == '.':
            continue
        force = (vel + ((to if to is not None else vel) - vel) * i / total) * int(c) / 9
        tr.count += 1
        when = s.at(bar, i * 0.25) + s.rng.normal(0, 0.003)
        tr.put(o.hit(name, pictures, min(1, force), seed=tr.count, tune=tune + s.rng.normal(0, 0.12), dur=dur), when)


def drum(s, midi, bar, beat, vel):
    tr = s.tracks['timpani']
    tr.count += 1
    tr.put(o.timpani(midi, vel, seed=tr.count), s.at(bar, beat))


def roll(s, midi, bar, beat, beats, vel, to):
    n = int(beats * 6)
    for i in range(n):
        drum(s, midi, bar, beat + i * beats / n, (vel + (to - vel) * i / n) * (1 if i % 2 else 0.9))


def swell(s, bar, beat=0.0, size='2s', vel=0.6):
    """Un plato que crece y acaba justo en ese punto."""
    seconds = float(size[:-1])
    s.tracks['metal'].put(o.hit('cym', f'cresc_{size}', vel), s.at(bar, beat) - seconds)
    s.tracks['metal'].count += 1


def crash(s, bar, beat=0.0, vel=0.7, kind='f1'):
    s.tracks['metal'].put(o.hit('cym', f'hit_{kind}', vel), s.at(bar, beat))
    s.tracks['metal'].count += 1


def ticks(s, pattern, bar, vel=0.5, to=None, bars=1):
    grid = pattern.replace(' ', '')
    total = len(grid) * bars
    tr = s.tracks['ticks']
    for i in range(total):
        c = grid[i % len(grid)]
        if c != '.':
            tr.count += 1
            v = (vel + ((to if to is not None else vel) - vel) * i / total) * int(c) / 9
            tr.put(o.tick(0.16 if c == '9' else 0.07, v, seed=tr.count), s.at(bar, i * 0.25))


def pad(s, chords, bar, vel, to=None, tracks=('violas',), swell=0.25, **options):
    """Acordes sostenidos: 'G3+C4+E4:4 | …'."""
    voices = {'violas': violas, 'violins2': violins, 'cellos': cellos, 'violins': violins,
              'choir': choir, 'horns': horns, 'trombones': trombones}
    options.setdefault('release', 0.35)
    for name in tracks:
        s.tracks[name].play(voices[name], chords, bar, vel, to, swell=swell, **options)


def pulse(s, track, voice, roots, bar, vel, to=None, shape='9 5 6 5 8 5 6 5', each=0.5, gate=0.7, octaves=None, **options):
    """Corcheas (o semicorcheas) sobre una lista de alturas por compás, con sus acentos."""
    accents = [int(c) / 9 for c in shape.replace(' ', '')]
    per_bar = int(4 / each)
    n = len(roots) * per_bar
    k = 0
    for b, notes in enumerate(roots):
        notes = notes.split('+')
        for i in range(per_bar):
            v = (vel + ((to if to is not None else vel) - vel) * k / n) * accents[i % len(accents)]
            s.tracks[track].play(voice, f'{notes[i % len(notes)]}:{each}', bar + b, v, beat=i * each, hold=gate,
                                 loose=0.004, **options)
            k += 1


def heart(s, bar, bars, vel, to=None):
    """Un corazón: lo único que lleva el pulso cuando no queda nadie."""
    for b in range(bars):
        v = vel + ((to if to is not None else vel) - vel) * b / bars
        for beat, force in ((0, 1.0), (0.5, 0.62)):
            s.tracks['sub'].play(sub, 'C2:.35', bar + b, v * force, beat=beat, drop=7, loose=0)
            s.tracks['hand'].put(o.hit('frame', 'HDrumL_HitMuted_v2', v * force * 0.8, seed=b, tune=-5), s.at(bar + b, beat))
            s.tracks['hand'].count += 1


def halved(chords):
    """'A | B' son dos blancas; 'A', una redonda."""
    halves = [c.strip() for c in chords.split('|')]
    return ' '.join(f'{c}:{4 / len(halves)}' for c in halves)


def fifth(note):
    """La quinta del bajo; con si en el bajo, sol, que es su acorde."""
    root, octave = note[:-1], int(note[-1])
    up = {'C': 'G', 'Ab': 'Eb', 'Bb': 'F', 'G': 'D', 'F': 'C', 'Eb': 'Bb', 'B': 'G', 'A': 'F'}[root]
    return f"{up}{octave + (root not in ('C', 'Eb'))}"


def groove(s, bar, bars, vel, busy=False):
    steps(s, 'giant', 'giant', 'hit_ff_', '9... ..8. ..7. ....', bar, vel, bars=bars, tune=-3)
    steps(s, 'giant', 'bd', 'hit_(f|ff)', '8... ..6. ..6. ....', bar, vel * 0.8, bars=bars, tune=-1)
    steps(s, 'taiko', 'tenor', '_(f|ff)_', '7.55 6.75 6.75 6.66' if busy else '7.5. 6.6. 6.6. 6.55', bar, vel * 0.72, bars=bars)
    steps(s, 'taiko', 'giant_st', 'hit_(mf|f)_', '.... 9... .... 9...', bar, vel * 0.9, bars=bars, tune=2)
    steps(s, 'snare', 'snare', '_sn_Main_vl[23]', '.... 9..3 ..3. 9.33', bar, vel * 0.85, bars=bars)
    ticks(s, '6474 6475 6474 6479' if busy else '5.7. 5.7. 5.7. 5.79', bar, 0.62, bars=bars)


def fill(s, bar):
    steps(s, 'giant', 'giant', 'hit_ff_', '9... ..8. 9.8. 9.99', bar, 0.95, tune=-3)
    steps(s, 'taiko', 'tenor', '_(ff|fff)_', '7.55 6.75 8877 8899', bar, 0.7, 0.95)
    steps(s, 'snare', 'snare', '_sn_Main_vl[23]', '.... 9..3 6666 7899', bar, 0.7, 0.95)
    ticks(s, '5.7. 5.7. 5.7. 5.79', bar, 0.62)


def accents(s, crashes, swells):
    for b, v in crashes:
        crash(s, b, vel=v, kind='fff1' if v > 0.9 else 'f1')
    for b in swells:
        swell(s, b, size='1.5s', vel=0.6)
