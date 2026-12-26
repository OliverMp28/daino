"""Las piezas cortas (T21), hechas con el mismo tema: ganar, las cuatro voces y la respuesta."""

import orchestra as o
from band import (Piece, basses, bells, cellos, chip, choir, crash, drum, flute, glock, harp, horns, kalimba, neon, ocarina, pad,
                  roll, steps, sub, swell, tubas, trombones, trumpets, violas, violins)
from first_song import OPEN_PAD, SPIN, WALK
from theme import ASK, CALL, CRY, HOME, REPLY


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


# ----- La respuesta: tres notas las pone quien juega, y la cuarta, todos. -----

def answer(s):
    k = s.tracks
    # La cuarta nota, de golpe y para quedarse.
    top = 'G5:4'
    k['choir'].play(choir, 'C4+G4+C5+E5+G5:4', 1, 0.78, vowel='a', attack=0.03, release=0.7)
    k['violins'].play(violins, top, 1, 0.9, players=3, spread=0.2, hold=1.02)
    k['violins2'].play(violins, 'E5:4', 1, 0.78, players=2, spread=0.2, hold=1.02)
    k['horns'].play(horns, 'G4:4', 1, 0.92, players=4, spread=0.3)
    k['trumpets'].play(trumpets, 'C5+G5:3.5', 1, 0.62, players=2, spread=0.2, release=0.6)
    k['trombones'].play(trombones, 'C3+G3:3.5', 1, 0.72, players=2, release=0.6)
    k['tubas'].play(tubas, 'C2:4', 1, 0.7, release=0.5)
    k['dino'].play(chip, 'G5:4', 1, 0.62, loose=0, soft=0.5)
    k['ocarina'].play(ocarina, 'G5:4', 1, 0.5, hold=1.0)
    k['harp'].play(harp, 'C3:.125 G3:.125 C4:.125 E4:.125 G4:.125 C5:.125 E5:.125 G5:.125 C6:3', 1, 0.6, loose=0.006)
    k['bells'].play(bells, 'C4+G3:4', 1, 0.8)
    k['sub'].play(sub, 'C2:3', 1, 0.8, drop=9, loose=0)
    k['giant'].put(o.hit('bd', 'hit_ff', 0.95, tune=-3), s.at(1), 1.2)
    k['metal'].put(o.hit('gong', 'fff', 0.5, tune=-2), s.at(1), 1.0)
    crash(s, 1, vel=0.8)
    drum(s, 48, 1, 0, 1.0)
    roll(s, 48, 1, 2, 2, 0.3, 0.75)

    # La llamada entera, a la vez y de uno en uno: cada quien entra un tiempo más tarde.
    k['violins'].play(violins, CALL, 2, 0.94, players=3, spread=0.2, hold=1.02, swell=0.1)
    k['violins2'].play(violins, CALL, 2, 0.8, up=12, players=2, spread=0.2, hold=1.02, swell=0.1)
    k['horns'].play(horns, CALL, 2, 0.95, players=5, spread=0.35, swell=0.1)
    k['choir'].play(choir, CALL, 2, 0.6, vowel='a', attack=0.1, release=0.4)
    k['flute'].play(flute, CALL, 2, 0.6, up=12, hold=1.0)
    k['dino'].play(chip, CALL, 2, 0.56, loose=0, soft=0.4, hold=0.97)
    k['cellos'].play(cellos, '-:1 G3:1 C4:1 D4:1 | G4:4', 2, 0.72, players=2, hold=1.02, release=0.5)
    k['neon'].play(neon, '-:2 G4:1 C5:1 | D5:1 G5:3', 2, 0.5, hold=0.97, attack=0.02)
    k['ocarina'].play(ocarina, '-:3 G4:1 | C5:1 D5:1 G5:2', 2, 0.5, hold=0.98)
    pad(s, 'A3+C4+F4:2 G3+C4+D4+F4:2', 2, 0.66)
    pad(s, 'F4+A4+C5:2 G4+C5+D5:2', 2, 0.4, tracks=('choir',), attack=0.15, release=0.4)
    k['trombones'].play(trombones, 'F2+C3:2 G2+D3:2', 2, 0.66, players=2)
    k['basses'].play(basses, 'C2:4 | F1:2 G1:2 | C2:2 G1:2 | C2:8', 1, 0.74, swell=0.15, release=0.8)
    k['harp'].play(harp, 'F3:.5 A3:.5 C4:.5 F4:.5 G3:.5 C4:.5 D4:.5 G4:.5 | C4:.5 E4:.5 G4:.5 C5:.5 G3:.5 C4:.5 D4:.5 B4:.5', 2, 0.46, loose=0.01)
    k['bells'].play(bells, 'F3:2 G3:2 | C4:2 G3:2', 2, 0.55)
    drum(s, 41, 2, 0, 0.75)
    drum(s, 43, 2, 2, 0.8)
    swell(s, 3, size='1.5s', vel=0.45)

    # Las tres últimas del tema, y casa.
    down = 'E5:2 D5:2 | C5:7'
    k['violins'].play(violins, down, 3, 0.84, 0.6, players=2, hold=1.02, release=1.2)
    k['horns'].play(horns, down, 3, 0.7, 0.5, up=-12, players=3, release=1.2)
    k['dino'].play(chip, down, 3, 0.54, 0.46, loose=0, soft=0.7, release=1.0)
    k['flute'].play(flute, down, 3, 0.4, up=12, release=1.0)
    pad(s, 'G3+C4+E4:2 G3+C4+D4:1 G3+B3+D4:1 | G3+C4+E4:7', 3, 0.56, 0.4, release=1.4)
    pad(s, 'G4+C5+E5:2 G4+C5+D5:1 G4+B4+D5:1 | G4+C5+E5:7', 3, 0.42, 0.28, tracks=('choir',), attack=0.2, release=1.8, vowel='o')
    drum(s, 48, 3, 0, 0.7)
    drum(s, 48, 4, 0, 0.6)
    crash(s, 3, vel=0.4)
    for b in (4, 5):
        k['kalimba'].play(kalimba, WALK, b, 0.4 - 0.08 * (b - 4), loose=0.006)
    k['glock'].play(glock, 'G5:1 C6:1 D6:1 G6:4', 4, 0.44)
    k['harp'].play(harp, 'C2+C3:.25 G3:.25 C4:.25 E4:.25 G4:.25 D5:.25 G5:.25 C6:5', 4, 0.42, loose=0.01)


PIECES = {
    'answer': Piece(bpm=88, bars=5, takes=[(1, None, answer, 1)], tail=3.5, drive=3.5),
    'win': Piece(bpm=126, bars=3, takes=[(1, None, win, 1)], tail=2.5, drive=3),
    **{f'voice-{n}': Piece(bpm=126, bars=4, takes=[(1, None, write, 1)], tail=2.5, drive=0)
       for n, write in (('ember', ember), ('tide', tide), ('spark', spark), ('root', root))},
}
