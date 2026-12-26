"""La música del menú (T21.3): dos piezas cortas, de día y de noche.

Se oyen muchas veces, así que dicen poco: el tema, a media voz, con sitio para respirar, sin
batería y sin nada que se repita en cada compás. No dan la vuelta: empiezan, acaban y dejan
silencio. Cuándo suenan lo decide el juego (`resources/js/ui/menuMusic.js`).
"""

import orchestra as o
from band import Piece, basses, cellos, flute, glock, harp, horns, kalimba, ocarina, pad, piano, violins
from mixer import made
from theme import CALL

# Aquí el Dino silba: es su voz más ligera, y la que menos cansa si se oye mucho.
whistle = made(o.dino, style='whistle')


def day(s):
    k = s.tracks
    s.ride((1, 6))
    k['kalimba'].play(kalimba, 'G4:1 C5:1 D5:1 G5:5', 1, 0.42, loose=0.015)
    k['ocarina'].play(ocarina, CALL + ' -:4', 3, 0.3, hold=0.98, release=0.7)
    # La primera frase, y la que vuelve a casa. Entre una y otra, aire.
    k['dino'].play(whistle, 'G4:2 C5:2 | D5:1 G5:3 | F5:1.5 D5:.5 C5:2 | D5:4', 5, 0.44, loose=0.01, soft=1.0, release=0.5)
    k['cellos'].play(cellos, 'E4:2 D4:2 | C4:4', 9, 0.34, beat=0, hold=1.03, swell=0.3, release=0.8)
    k['flute'].play(flute, 'G4:2 C5:2 | D5:1 G5:2 F5:1 | E5:2 D5:2 | C5:4', 11, 0.36, hold=1.0, swell=0.2, release=0.6)
    k['dino'].play(whistle, '-:4 | -:4 | C5:2 B4:2 | G4:4', 11, 0.3, loose=0.01, soft=1.0, release=0.6)
    # La cadencia de ganar, dicha de lejos.
    k['horns'].play(horns, 'Eb4:1 Ab4:1 Bb4:1 Eb5:1 | F4:1 Bb4:1 C5:1 F5:1 | G4:1 C5:1 D5:1 G5:5', 15, 0.24, up=-12, players=2, hold=1.02, release=1.0)
    k['kalimba'].play(kalimba, '-:4 | -:4 | G4:1 C5:1 D5:1 G5:5', 15, 0.34, loose=0.015)
    pads = ('G3+C4+E4:8 | G3+C4+E4:8 | G3+C4+E4:4 | G3+B3+D4:4 | A3+C4+F4:4 | G3+C4+D4:2 G3+B3+D4:2 | A3+C4+E4:4 | F3+A3+C4:4 | '
            'G3+C4+E4:4 | G3+B3+D4:4 | G3+C4+E4:2 G3+B3+F4:2 | G3+C4+E4:4 | Ab3+C4+Eb4:4 | F3+C4+D4:4 | G3+C4+E4:9')
    pad(s, pads, 1, 0.26, release=1.2, swell=0.35)
    k['basses'].play(basses, '-:8 | C2:8 | C2:4 | B1:4 | A1:4 | G1:4 | A1:4 | F1:4 | C2:4 | B1:4 | G1:4 | C2:4 | Ab1:4 | Bb1:4 | C2:9', 1, 0.26, swell=0.3, release=1.0)
    for bar, chord in ((3, 'C3 G3 C4 E4'), (5, 'C3 G3 C4 E4'), (6, 'B2 G3 B3 D4'), (7, 'A2 F3 A3 C4'), (8, 'G2 D3 G3 B3'), (9, 'A2 E3 A3 C4'),
                       (10, 'F2 C3 F3 A3'), (11, 'C3 G3 C4 E4'), (12, 'B2 G3 B3 D4'), (13, 'G2 E3 G3 B3'), (14, 'C3 G3 C4 E4'), (17, 'C3 G3 C4 E4')):
        k['harp'].play(harp, ' '.join(f'{n}:1' for n in chord.split()), bar, 0.34, loose=0.02)


def night(s):
    k = s.tracks
    s.ride((1, 10.5))
    # Un piano solo, y las mismas notas sobre acordes de madrugada.
    right = ('G4:2 C5:2 | D5:1 G5:3 | F5:1.5 D5:.5 C5:2 | D5:4 | -:4 | '
             'G4:2 C5:2 | D5:1 G5:2 F5:1 | E5:2 D5:2 | C5:4 | -:4 | -:1 G5:1 D5:1 C5:1 | G4:6')
    k['piano'].play(piano, right, 2, 0.4, loose=0.02, release=1.6)
    left = ('C3 G3 D4 E4', 'A2 E3 G3 B3', 'F2 C3 A3 E4', 'D3 A3 C4 F4', 'G2 D3 A3 B3', 'C3 G3 B3 D4', 'A2 E3 B3 E4', 'F2 C3 G3 A3',
            'G2 D3 F3 B3', 'A2 E3 G3 C4', 'F2 C3 E3 A3', 'C3 G3 B3 D4', 'C3 G3 C4 E4')
    for i, chord in enumerate(left):
        k['piano'].play(piano, ' '.join(f'{n}:1' for n in chord.split()), 1 + i, 0.27, loose=0.025, release=1.8)
    pads = 'G3+E4:4 | A3+E4:4 | A3+C4+E4:4 | A3+C4+F4:4 | A3+D4:4 | G3+E4:4 | A3+E4:4 | A3+C4:4 | G3+B3+F4:4 | G3+C4+E4:4 | A3+C4+E4:4 | G3+E4:9'
    pad(s, pads, 1, 0.2, release=1.4, swell=0.35)
    k['violins'].play(violins, '-:4 | -:4 | -:4 | -:4 | D5:2 E5:2 | -:4 | -:4 | -:4 | -:4 | E5:2 D5:2 | C5:4 | G5:8', 1, 0.16, swell=0.4, release=1.6)
    k['glock'].play(glock, 'G5:1 C6:1 D6:1 G6:3', 6, 0.2, beat=0.5, loose=0.02)
    k['ocarina'].play(ocarina, 'G4:1 C5:1 D5:1 G5:4', 10, 0.22, hold=0.98, release=0.8)


PIECES = {
    'menu-day': Piece(bpm=76, bars=18, takes=[(1, None, day, 3)], tail=5, drive=4),
    'menu-night': Piece(bpm=66, bars=14, takes=[(1, None, night, 2)], tail=5, drive=4),
}
