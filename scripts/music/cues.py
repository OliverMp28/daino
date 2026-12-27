"""Las piezas cortas (T21), hechas con el mismo tema: ganar, las cuatro voces, la respuesta y la despedida."""

import orchestra as o
from band import (Piece, basses, bells, cellos, cellos_s, chip, choir, crash, drum, glock, horns, kalimba, neon, ocarina, organ, pad,
                  pulse, roll, steps, sub, swell, tubas, trombones, trumpets, violas, violins, violins_s)
from first_song import OPEN_PAD, SPIN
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


# ----- La respuesta: tres notas las pone quien juega; la cuarta, todos, y la canción echa a andar. -----

ROOTS = ['C3+C3+G3+C3', 'Ab2+Ab2+Eb3+Ab2', 'Bb2+Bb2+F3+Bb2', 'G2+G2+D3+G2']


def answer(s):
    k = s.tracks
    s.ride((1, 1), (1.9, -3), (2, -2.5), (4, -0.5), (5.9, 2), (6, 2.5), (7, 0))
    # Una sola nota, en todas las octavas, y su quinta debajo: ni alegre ni triste.
    k['violins'].play(violins, 'G4+G5:4', 1, 0.86, players=3, spread=0.2, hold=1.02, release=0.6)
    k['violas'].play(violas, 'G3+G4:4', 1, 0.8, hold=1.02, release=0.6)
    k['cellos'].play(cellos, 'G2+G3:4', 1, 0.95, players=2, spread=0.1, hold=1.02, release=0.6)
    k['horns'].play(horns, 'G3+G4:4', 1, 0.98, players=5, spread=0.35, release=0.6)
    k['trombones'].play(trombones, 'C3+G3:3.5', 1, 0.95, players=3, spread=0.2, release=0.7)
    k['tubas'].play(tubas, 'C2:4', 1, 0.95, release=0.7)
    k['basses'].play(basses, 'C2:4', 1, 0.95, players=2, release=0.6)
    k['organ'].play(organ, 'C2+G2+C3+G3:4', 1, 0.75, release=0.8)
    k['dino'].play(chip, 'G5:3', 1, 0.5, loose=0, soft=0.6, release=0.8)
    k['sub'].play(sub, 'C2:3', 1, 0.95, drop=12, loose=0)
    for name, pat, v, tune in (('bd', 'hit_ff', 1.0, -4), ('giant', 'hit_ff_1', 1.0, -5)):
        k['giant'].put(o.hit(name, pat, v, tune=tune), s.at(1), 1.3)
    k['metal'].put(o.hit('gong', 'fff', 0.7, tune=-4), s.at(1), 1.3)
    drum(s, 36, 1, 0, 1.0)

    # Debajo, algo se pone en marcha.
    pulse(s, 'short-low', cellos_s, ROOTS[:1], 1, 0.2, 0.55)
    steps(s, 'taiko', 'giant_st', 'hit_(mp|mf)_', '.... .... 5.45 6.67', 1, 0.45, 0.7, tune=-2)
    pulse(s, 'short-low', cellos_s, ROOTS, 2, 0.6, 0.92)
    pulse(s, 'neon-bass', neon, ['C2+C3', 'Ab1+Ab2', 'Bb1+Bb2', 'G1+G2'], 2, 0.5, 0.75, gate=0.55, attack=0.004, release=0.05, bright=0.6)
    pulse(s, 'short-high', violins_s, ['Bb4+G4+Eb4+G4', 'C5+G4+Eb4+G4'], 4, 0.4, 0.8, each=0.25, shape='9 5 6 5')
    # Al galope.
    steps(s, 'taiko', 'tenor', '_(mf|f|ff)_', '9.67 8.67 9.67 8.67', 2, 0.5, 0.95, bars=4)
    steps(s, 'giant', 'giant', 'hit_(f|ff)_', '9... .... 8... ..7.', 2, 0.75, 1.0, bars=4, tune=-3)
    steps(s, 'snare', 'snare', '_sn_Main_vl[123]', '5555 6666 7777 8899', 5, 0.5, 0.95)
    roll(s, 43, 5, 0, 4, 0.3, 0.95)
    # La primera frase del tema, abajo y al unísono.
    k['horns'].play(horns, ASK, 2, 0.86, 0.98, up=-12, players=5, spread=0.4, swell=0.08)
    k['trombones'].play(trombones, ASK, 2, 0.7, 0.95, up=-12, players=3, spread=0.3, swell=0.08)
    k['cellos'].play(cellos, ASK, 2, 0.85, 0.98, up=-12, players=2, spread=0.1, hold=1.02, swell=0.08)
    k['violins'].play(violins, 'F5:1.5 D5:.5 C5:2 | D5:4', 4, 0.7, 0.95, players=3, spread=0.2, hold=1.02)
    k['violas'].play(violas, 'G3+C4+Eb4:4 | G3+C4:4 | F3+Bb3+D4:4 | G3+Bb3+D4:4', 2, 0.45, 0.75, swell=0.1)
    k['basses'].play(basses, 'C2:4 | Ab1:4 | Bb1:4 | G1:4', 2, 0.8, 0.95, players=2, spread=0.1)
    k['tubas'].play(tubas, 'C2:4 | Ab1:4 | Bb1:4 | G1:4', 2, 0.6, 0.9, hold=0.97)

    # Ya han pasado. Queda el suelo, y a quien le toque.
    k['giant'].put(o.hit('bd', 'hit_ff', 1.0, tune=-4), s.at(6), 1.3)
    k['metal'].put(o.hit('gong', 'fff', 0.4, tune=-5), s.at(6), 1.0)
    drum(s, 36, 6, 0, 0.9)
    k['sub'].play(sub, 'C2:3', 6, 0.8, drop=9, loose=0)
    for name, voice, line, v in (('horns', horns, 'G3+G4:1.5', 0.9), ('trombones', trombones, 'C3+G3:1.5', 0.85), ('violins', violins, 'G4+G5:1.5', 0.8)):
        k[name].play(voice, line, 6, v, players=3, spread=0.3, release=1.1)
    k['basses'].play(basses, 'C2:22', 6, 0.5, release=2.0)
    k['cellos'].play(cellos, 'G2:22', 6, 0.42, release=2.0)


# ----- La despedida: las cuatro notas, las mismas; debajo sube el suelo. Y la que faltaba. -----

def leave(s):
    k = s.tracks
    s.ride((1, 0), (2, 2), (3, 3), (3.6, 2.5), (4, 1))
    k['dino'].play(chip, 'G4:.5 C5:.5 D5:.5 G5:.5', 1, 0.74, beat=2, loose=0, soft=0.4)
    roll(s, 48, 1, 2, 2, 0.3, 0.9)
    pulse(s, 'short-low', cellos_s, ['C3+C3+G3+C3'], 1, 0.5, 0.8)
    # Un compás para cruzar.
    line = ' '.join(f'{n}:.5' for n in ('Ab2', 'Ab2', 'Eb3', 'Ab2', 'Bb2', 'Bb2', 'F3', 'Bb2'))
    k['short-low'].play(cellos_s, line, 2, 0.9, 1.0, hold=0.7, loose=0.004)
    k['neon-bass'].play(neon, 'Ab1:.5 Ab2:.5 Ab1:.5 Ab2:.5 Bb1:.5 Bb2:.5 Bb1:.5 Bb2:.5', 2, 0.7, hold=0.55, attack=0.004, release=0.05, bright=0.6, loose=0)
    high = ' '.join(f'{n}:.25' for n in ('C5', 'G4', 'Eb4', 'G4') * 2 + ('D5', 'Bb4', 'F4', 'Bb4') * 2)
    k['short-high'].play(violins_s, high, 2, 0.6, 0.85, up=12, hold=0.7, loose=0.004)
    steps(s, 'taiko', 'tenor', '_(f|ff)_', '9.67 8.67 9.67 8899', 2, 0.85, 1.0, tune=0)
    steps(s, 'giant', 'giant', 'hit_ff_', '9... .... 9... ..8.', 2, 0.95, 1.0, tune=-3)
    k['horns'].play(horns, CALL, 2, 0.95, 1.0, up=-12, players=5, spread=0.4, swell=0.06)
    k['cellos'].play(cellos, CALL, 2, 0.9, 1.0, up=-12, players=2, spread=0.1, hold=1.02)
    k['trombones'].play(trombones, 'Ab2+Eb3:2 Bb2+F3:2', 2, 0.85, 0.98, players=2, spread=0.2)
    k['violins'].play(violins, CALL, 2, 0.9, 0.98, players=3, spread=0.2, hold=1.02)
    k['trumpets'].play(trumpets, CALL, 2, 0.75, 0.95, players=2, spread=0.2)
    k['basses'].play(basses, 'Ab1:2 Bb1:2', 2, 0.95, players=2, spread=0.1)
    k['tubas'].play(tubas, 'Ab1:2 Bb1:2', 2, 0.9)
    # Llega, y se corta.
    for name, voice, line, v in (('horns', horns, 'G3+G4:1.5', 1.0), ('trombones', trombones, 'C3+G3:1.5', 0.95), ('violins', violins, 'G4+G5:1.5', 0.95),
                                 ('trumpets', trumpets, 'G4+G5:1.2', 0.85), ('tubas', tubas, 'C2:1.5', 0.95), ('organ', organ, 'C2+G2+C3+G3:1.5', 0.8)):
        k[name].play(voice, line, 3, v, players=3 if name in ('horns', 'violins') else 1, spread=0.3, release=1.2)
    k['giant'].put(o.hit('bd', 'hit_ff', 1.0, tune=-4), s.at(3), 1.3)
    k['metal'].put(o.hit('gong', 'fff', 0.6, tune=-4), s.at(3), 1.2)
    drum(s, 36, 3, 0, 1.0)
    k['sub'].play(sub, 'C2:3', 3, 0.9, drop=12, loose=0)

    # Las tres últimas notas del tema, una sola voz y sin adornos. Ahora sí, las tres.
    k['basses'].play(basses, 'C2:18', 3, 0.42, 0.3, release=2.4)
    k['violas'].play(violas, '-:4 | C3+G3:14', 3, 0.2, 0.16, swell=0.15, release=2.4)
    k['cellos'].play(cellos, 'E4:2 D4:2 | C4:8', 4, 0.62, 0.5, hold=1.02, swell=0.12, release=2.6)
    k['dino'].play(chip, 'E4:2 D4:2 | C4:5', 4, 0.2, 0.14, loose=0, soft=1.0, release=1.8)


PIECES = {
    'answer': Piece(bpm=126, bars=11, takes=[(1, None, answer, 2)], tail=2.5, drive=5),
    # Empieza a mitad de compás: suena en cuanto se pulsa.
    'leave': Piece(bpm=126, bars=7, takes=[(1, None, leave, 1)], tail=2.5, drive=5, skip=2),
    'win': Piece(bpm=126, bars=3, takes=[(1, None, win, 1)], tail=2.5, drive=3),
    **{f'voice-{n}': Piece(bpm=126, bars=4, takes=[(1, None, write, 1)], tail=2.5, drive=0)
       for n, write in (('ember', ember), ('tide', tide), ('spark', spark), ('root', root))},
}
