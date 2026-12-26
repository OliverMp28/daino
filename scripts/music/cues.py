"""Las piezas cortas (T21), hechas con el mismo tema: ganar y las cuatro voces."""

from band import (Piece, basses, bells, cellos, chip, choir, crash, drum, glock, horns, kalimba, neon, ocarina, pad,
                  steps, sub, swell, trumpets, violas, violins)
from first_song import OPEN_PAD, SPIN
from theme import ASK, CRY, HOME, REPLY


# ----- Ganar: la llamada tres veces, cada una un escalón más arriba, hasta casa. -----

def win(s):
    k = s.tracks
    rise = 'Eb4:.5 Ab4:.5 Bb4:.5 Eb5:.5 F4:.5 Bb4:.5 C5:.5 F5:.5 | G4:.5 C5:.5 D5:.5 G5:3.5'
    k['dino'].play(chip, rise, 1, 0.72, loose=0, soft=0.2, hold=0.92, release=0.4)
    k['trumpets'].play(trumpets, rise, 1, 0.72, players=2)
    k['horns'].play(horns, rise, 1, 0.8, up=-12, players=3)
    k['glock'].play(glock, rise, 1, 0.6, up=12)
    k['violins'].play(violins, 'C6:2 D6:2 | E6:5', 1, 0.8, players=2, release=0.9)
    pad(s, 'Ab3+C4+Eb4:2 Bb3+D4+F4:2 | G3+C4+E4:5', 1, 0.7, release=0.9)
    pad(s, 'Ab4+C5+Eb5:2 Bb4+D5+F5:2 | G4+C5+E5:5', 1, 0.5, tracks=('choir',), attack=0.08, release=0.9)
    k['basses'].play(basses, 'Ab1:2 Bb1:2 | C2:5', 1, 0.8, release=0.8)
    k['sub'].play(sub, 'Ab1:1.8 Bb1:1.8 -:.4 | C2:3', 1, 0.6, loose=0)
    steps(s, 'giant', 'giant', 'hit_ff_', '9... ..8. 9... 8.8. | 9'.replace('|', ''), 1, 0.85, tune=-3)
    for beat, note, v in ((0, 44, 0.7), (2, 46, 0.75), (4, 48, 0.95)):
        drum(s, note, 1, beat, v)
    swell(s, 2, size='1.5s', vel=0.55)
    crash(s, 2, vel=0.8)
    k['bells'].play(bells, 'C4+G3:4', 2, 0.7)


# ----- Las cuatro voces: cada una su frase, y encajan todas con todas. -----

def ember(s):
    k = s.tracks
    s.ride((1, 6))
    k['cellos'].play(cellos, ASK, 1, 0.74, up=-12, players=2, spread=0.1, hold=1.03, swell=0.15)
    k['violas'].play(violas, 'G3:4 | G3:4 | F3:4 | G3:4', 1, 0.3, swell=0.2)
    k['basses'].play(basses, 'G1:4 | Ab1:4 | Bb1:4 | C2:4', 1, 0.44, swell=0.2, release=0.4)
    steps(s, 'hand', 'frame', 'HDrumL_Hit_v2', '8... ..5. 6... ..3.', 1, 0.55, bars=4, tune=-3)


def tide(s):
    k = s.tracks
    s.ride((1, 6))
    k['horns'].play(horns, REPLY['minor'], 1, 0.7, up=-12, players=3, spread=0.2, hold=1.02, swell=0.15)
    k['bells'].play(bells, 'G3:4 | -:4 | F3:4 | -:4', 1, 0.45)
    k['choir'].play(choir, 'Eb4+G4:4 | Eb4+G4:4 | D4+F4:4 | Eb4+G4:4', 1, 0.34, vowel='u')


def spark(s):
    k = s.tracks
    s.ride((1, 9))
    k['neon'].play(neon, CRY['minor'], 1, 0.66, hold=0.96, attack=0.015)
    k['glock'].play(glock, CRY['minor'], 1, 0.45, up=12)
    arp = ('G4 Bb4 Eb5 G5', 'G4 C5 Eb5 G5', 'F4 Bb4 D5 F5', 'G4 C5 Eb5 G5')
    for i, chord in enumerate(arp):
        a, b, c, d = chord.split()
        k['neon-arp'].play(neon, ' '.join(f'{n}:.25' for n in (a, c, b, d, c, a, d, b) * 2), 1 + i, 0.42, hold=0.6, attack=0.003, release=0.08, loose=0)


def root(s):
    k = s.tracks
    s.ride((1, 9.5))
    k['ocarina'].play(ocarina, HOME['minor'], 1, 0.66, hold=0.98, swell=0.12)
    for b in range(1, 5):
        k['kalimba'].play(kalimba, SPIN, b, 0.42, loose=0.005)
    pad(s, OPEN_PAD, 1, 0.2)


PIECES = {
    'win': Piece(bpm=126, bars=3, takes=[(1, None, win, 1)], tail=2.5, drive=3),
    **{f'voice-{n}': Piece(bpm=126, bars=4, takes=[(1, None, write, 1)], tail=2.5, drive=0)
       for n, write in (('ember', ember), ('tide', tide), ('spark', spark), ('root', root))},
}
