"""La pieza larga (T21): seis partes a un solo pulso, para que también sea un nivel.

    día       compases   1-19   el tema entero, menos su última nota
    caída             20-27   la llamada del revés, cada vez más deprisa
    a solas           28-43   el mismo tema, con el lamento debajo
    luces             44-63   el lamento del revés; se suma una voz cada cuatro compases
    todos             64-95   el tema con todo, las cuatro frases a la vez y la nota que faltaba
    alba              96-105  la llamada, y esta vez contestan; se apaga a una nota del final
"""

import orchestra as o
from band import (Piece, accents, basses, bells, cellos, cellos_s, chip, choir, drum, fifth, fill, flute, glock, groove, halved,
                  harp, heart, horns, kalimba, marimba, neon, ocarina, organ, pad, piano, pulse, roll, solo_violin, steps, sub, swell,
                  ticks, tremolo, trombones, trumpets, tubas, violas, violas_s, violins, violins_s)
from theme import ASK, CALL, CRY, HOME, REPLY, first_bars

PARTS = [('día', 1), ('caída', 20), ('a solas', 28), ('luces', 44), ('todos', 64), ('alba', 96)]

# ----- I. Día -----

WALK = 'G4:.5 C5:.5 D5:.5 G5:.5 E5:.5 D5:.5 C5:.5 D5:.5'  # La llamada, dando vueltas, con la nota de casa.


def day(s):
    k = s.tracks
    s.ride((1, 2), (13, 2), (19.5, 1))
    for b in range(1, 20):
        k['kalimba'].play(kalimba, WALK, b, 0.46 if b < 5 else 0.36, loose=0.005)
    # Los que juegan antes de que empiece el tema: uno llama, el otro contesta.
    k['ocarina'].play(ocarina, CALL, 3, 0.42, hold=0.95)
    k['dino'].play(chip, 'G4:1 C5:1 D5:1 G5:1', 4, 0.5, loose=0, soft=0.6)
    k['harp'].play(harp, 'C3+G3:2 C4:2 | C3+G3:2 C4:2 | C3+G3:2 E4:2 | G2+D3:2 G3+B3:2', 1, 0.4)

    # El tema, frase a frase.
    k['dino'].play(chip, ASK, 5, 0.6, loose=0, soft=0.55, hold=0.97)
    k['flute'].play(flute, ASK, 5, 0.22, hold=0.97, swell=0.2)
    k['ocarina'].play(ocarina, REPLY['major'], 9, 0.52, hold=0.97, swell=0.15)
    k['flute'].play(flute, REPLY['major'], 9, 0.26, hold=0.97, swell=0.2)
    k['dino'].play(chip, '-:2 C5:.5 D5:.5 G5:1', 12, 0.36, loose=0, soft=0.8)
    k['cellos'].play(cellos, CRY['major'], 13, 0.6, up=-12, hold=1.03, swell=0.2)
    k['horns'].play(horns, CRY['major'], 13, 0.34, up=-12, players=2, swell=0.2)
    k['violins'].play(violins, 'E5:4 | E5:2 G5:2 | A5:2 F5:2 | G5:2 G5:2', 13, 0.3, swell=0.3)
    k['dino'].play(chip, first_bars(HOME['major'], 3), 17, 0.64, loose=0, soft=0.45, hold=0.97)
    k['violins'].play(violins, first_bars(HOME['major'], 3), 17, 0.5, 0.62, swell=0.15)
    k['flute'].play(flute, first_bars(HOME['major'], 3), 17, 0.34, up=12, hold=0.97)
    k['horns'].play(horns, 'E4:4 | D4:2 B3:2 | C4:2 B3:2', 17, 0.36, 0.45, players=2, swell=0.2)

    # Debajo: el bajo baja a casa escalón a escalón.
    pad(s, 'G3+C4+E4:4 | G3+B3+D4:4 | A3+C4+F4:4 | G3+C4+D4:2 G3+B3+D4:2', 5, 0.3)
    pad(s, 'G3+C4+E4:2 A3+C4+F4:2 | G3+C4+E4:4 | G3+D4+F4:4 | G3+C4+E4:4', 9, 0.34)
    pad(s, 'A3+C4+E4:4 | A3+C4+E4:4 | A3+C4+F4:4 | G3+C4+D4:2 G3+B3+D4:2', 13, 0.36)
    pad(s, 'G3+C4+E4:4 | G3+B3+F4:4 | G3+C4+E4:2 G3+B3+F4:2', 17, 0.42, 0.5)
    bass = 'C2:4 | B1:4 | A1:4 | G1:4 | C2:4 | A1:4 | B1:4 | C2:4 | A1:4 | F1:4 | D2:4 | G1:4 | C2:4 | B1:4 | G1:4'
    k['basses'].play(basses, bass, 5, 0.42, 0.5, swell=0.2, release=0.3)
    harps = ('C3 G3 C4 E4', 'B2 G3 B3 D4', 'A2 F3 A3 C4', 'G2 D3 G3 B3', 'C3 G3 A3 F4', 'A2 E3 A3 C4', 'B2 F3 G3 D4',
             'C3 G3 C4 E4', 'A2 E3 A3 C4', 'F2 C3 A3 E4', 'D3 A3 C4 F4', 'G2 D3 G3 B3', 'C3 G3 C4 E4', 'B2 F3 G3 D4', 'G2 C3 G3 B3')
    for i, chord in enumerate(harps):
        k['harp'].play(harp, ' '.join(f'{n}:1' for n in chord.split()), 5 + i, 0.4, loose=0.008)
    # El paso: una marimba a contratiempo y un tambor de mano.
    off = {'C': 'C4+E4', 'G': 'B3+D4', 'F': 'A3+C4', 'A': 'C4+E4', 'D': 'A3+D4'}
    for i, c in enumerate('CGFGCAGCAFDGCGG'):
        n = off[c]
        k['marimba'].play(marimba, f'-:.5 {n}:.5 -:.5 {n}:.5 -:.5 {n}:.5 -:.5 {n}:.5', 5 + i, 0.32, loose=0.005)
    steps(s, 'hand', 'frame', 'HDrumL_Hit_v2', '7... ..5. 6... ....', 3, 0.5, bars=17)
    steps(s, 'hand', 'frame', 'HDrumS_Hit_v2', '.... 5... .... 5.3.', 3, 0.45, bars=17)
    ticks(s, '..5. ..5. ..5. ..6.', 5, 0.42, bars=12)
    ticks(s, '3.6. 3.6. 3.6. 3.6.', 17, 0.45, bars=3)
    roll(s, 43, 19, 2, 2, 0.12, 0.35)


# ----- II. La caída -----

def fall(s):
    k = s.tracks
    # La nota que tocaba no llega: se queda la de antes, sola, y se cae.
    k['dino'].play(chip, 'D5:3', 20, 0.5, loose=0, soft=0.6, release=0.6)
    # La llamada del revés, en lo más grave, y cada vez en la mitad de tiempo.
    down = 'C4:2 G3:2 | F3:2 C3:2 | C4:1 G3:1 F3:1 C3:1 | C4:.5 G3:.5 F3:.5 C3:.5 Db4:.5 Ab3:.5 Gb3:.5 Db3:.5'
    k['trombones'].play(trombones, down, 20, 0.55, 0.95, players=2)
    k['horns'].play(horns, down, 20, 0.45, 0.9, players=3)
    k['tubas'].play(tubas, down, 20, 0.6, 0.95, up=-12)
    k['basses'].play(basses, down, 20, 0.6, 0.95, up=-12)
    k['tremolo'].play(tremolo, 'C5+Db5:8 | C5+Db5+Gb5:4 | Db5+Gb5+C6:4', 20, 0.2, 0.85, attack=0.4)
    k['tremolo'].ride((20, -9), (24, 3))
    k['violas'].play(violas, 'C4+Gb4:8 | Db4+G4:4 | D4+Ab4:4', 20, 0.35, 0.7)
    k['choir'].play(choir, 'C4+Db4+Gb4:4 | C4+Db4+Gb4+C5:4', 22, 0.35, 0.8, attack=1.2, release=0.15)
    pulse(s, 'short-low', cellos_s, ['C3+C3+Db3+C3'] * 4, 20, 0.45, 0.95, shape='9 5 7 5 8 5 7 5')
    pulse(s, 'short-high', violas_s, ['C4+C4+Db4+C4'] * 2, 22, 0.4, 0.85, each=0.25, shape='9 5 6 5')
    steps(s, 'giant', 'giant', 'hit_(f|ff)_', '9... .... 8... ....', 20, 0.55, 0.8, bars=2, tune=-3)
    steps(s, 'giant', 'giant', 'hit_ff_', '9... 8... 9... 8...', 22, 0.8, 0.9, tune=-3)
    steps(s, 'giant', 'giant', 'hit_ff_', '9.8. 9.8. 9.8. 9.8.', 23, 0.85, 1.0, tune=-3)
    steps(s, 'taiko', 'tenor', '_(mf|f)_', '..5. 5.5. ..5. 5555', 21, 0.45, 0.9, bars=3)
    steps(s, 'snare', 'snare', '_sn_Main_vl[12]', '5555 5555 6666 7789', 23, 0.4, 0.95)
    s.tracks['air'].put(o.air(4 * 4 * s.beat, 0.95, start=180, end=5200, q=1.1, attack=5.5, release=0.05, curve=1.8), s.at(20))
    swell(s, 24, size='4s', vel=0.9)
    k['air'].count += 1

    # El golpe, y después nada.
    for name, pat, v, tune in (('bd', 'hit_ff', 1.0, -4), ('giant', 'hit_ff_1', 1.0, -7), ('giant', 'hit_ff_2', 0.95, -2)):
        k['giant'].put(o.hit(name, pat, v, tune=tune), s.at(24), 1.5)
    k['metal'].put(o.hit('gong', 'fff', 0.9, tune=-5), s.at(24), 2.2)
    k['metal'].put(o.hit('cym', 'hit_fff1', 0.8, tune=-3), s.at(24))
    k['sub'].play(sub, 'C2:7', 24, 1.0, drop=17, release=1.5, loose=0)
    k['piano'].play(piano, 'C1+Db1+G1:8', 24, 0.95, release=2.5)
    k['trombones'].play(trombones, 'C2+G2+Db3:1.5', 24, 1.0, players=2, release=0.7)
    k['tubas'].play(tubas, 'C2:1.5', 24, 1.0, release=0.8)
    drum(s, 36, 24, 0, 1.0)
    s.tracks['air'].put(o.air(16 * s.beat, 0.42, start=520, end=300, q=1.6, attack=2.0, release=3.0, seed=4), s.at(24, 2))


# ----- III. A solas -----

def alone(s):
    k = s.tracks
    s.ride((26, 0), (28, 5), (35.8, 5), (37, 3), (39.5, 2.4), (40.2, 4.5), (44, 3.5))
    # Llama, como en el día. Nadie contesta.
    k['dino'].play(chip, 'G4:1 C5:1 D5:1 G5:3', 26, 0.36, loose=0, soft=1.0, width=0.125, release=0.5)
    heart(s, 26, 10, 0.5)
    heart(s, 36, 7, 0.55, 0.7)

    k['dino'].play(chip, ASK, 28, 0.46, loose=0, soft=0.95, width=0.125, hold=0.96, vibrato=1.4)
    left = ('C3 G3 Eb4 G3', 'Bb2 G3 D4 G3', 'Ab2 F3 C4 F3', 'G2 D3 C4 B3', 'C3 Ab3 F4 Ab3', 'Ab2 Eb3 C4 Eb3', 'Bb2 F3 D4 F3', 'G2 D3 C4 B3')
    for i, chord in enumerate(left):
        k['piano'].play(piano, ' '.join(f'{n}:1' for n in chord.split()), 28 + i, 0.4 if i % 4 == 0 else 0.34, loose=0.012)
    pad(s, 'G3+Eb4:4 | G3+D4:4 | F3+C4:4 | G3+C4:3 G3+B3:1', 28, 0.2, release=0.6)
    # La respuesta es un recuerdo: empieza, y se deshace.
    k['solo'].play(solo_violin, 'C5:2 F5:2 | G5:1 C6:3', 32, 0.42, 0.3, hold=1.0, swell=0.3, release=0.9)
    k['solo'].play(solo_violin, 'G5:2.5', 35, 0.2, beat=1, release=1.2, swell=0.4)
    k['basses'].play(basses, 'F1:4 | Ab1:4 | Bb1:4 | G1:4', 32, 0.24, 0.34, release=0.5, swell=0.3)
    pad(s, 'F3+C4:4 | Eb3+C4:4 | F3+D4:4 | G3+C4:3 G3+B3:1', 32, 0.2, 0.3)

    # Y entonces duele.
    k['cellos'].play(cellos, CRY['minor'], 36, 0.62, 0.85, up=-12, players=2, spread=0.1, hold=1.04, swell=0.18)
    k['violas'].play(violas, CRY['minor'], 36, 0.3, 0.6, up=-12, hold=1.02, swell=0.2)
    # Casi llega: los violines se suman a la melodía, todo crece, y a mitad de compás se corta.
    k['violins'].play(violins, 'Eb5:4 | C5:2 Eb5:2 | F5:1 Eb5:1 D5:1 C5:1 | D5:2', 36, 0.34, 0.86, swell=0.2)
    k['violins2'].play(violins, 'G4:4 | Ab4:4 | F4:2 Ab4:2 | G4+B4:2', 36, 0.3, 0.74, swell=0.2)
    k['choir'].play(choir, 'Ab4+C5:4 | G4+B4+D5:2', 38, 0.3, 0.5, vowel='o', attack=1.4, release=0.3)
    drum(s, 41, 38, 0, 0.5)
    drum(s, 43, 39, 0, 0.7)
    k['basses'].play(basses, 'C2:4 | Ab1:4 | F1:4 | G1:2', 36, 0.45, 0.8, swell=0.15)
    k['horns'].play(horns, 'G3:4 | Ab3:2 C4:2 | C4:2 Ab3:2 | D4:2', 36, 0.22, 0.66, players=2, swell=0.3)
    broken = ('C3 G3 C4 Eb4 G4 Eb4 C4 G3', 'Ab2 Eb3 Ab3 C4 Eb4 C4 Ab3 Eb3', 'F2 C3 F3 Ab3 C4 Ab3 F3 C3', 'G2 D3 G3 C4 D4 B3 G3 D3')
    for i, chord in enumerate(broken):
        k['piano'].play(piano, ' '.join(f'{n}:.5' for n in chord.split()), 36 + i, 0.4 + 0.04 * i, loose=0.01)
    roll(s, 41, 38, 0.5, 3.5, 0.1, 0.55)

    # Vuelve a buscar el camino a casa. Llega a la nota, pero el suelo es otro.
    k['dino'].play(chip, HOME['minor'], 40, 0.48, loose=0, soft=0.9, width=0.125, hold=0.97, vibrato=1.4, release=0.5)
    k['piano'].play(piano, first_bars(HOME['minor'], 3), 40, 0.3, up=12, loose=0.01)
    for i, chord in enumerate(('C3 G3 Eb4 G3', 'Bb2 G3 D4 G3', 'G2 C4 B3 G3')):
        k['piano'].play(piano, ' '.join(f'{n}:1' for n in chord.split()), 40 + i, 0.36, loose=0.012)
    pad(s, 'G3+Eb4:4 | G3+D4:4 | G3+C4:2 G3+B3:2 | G3+C4:4', 40, 0.26, 0.4, tracks=('violas',))
    k['basses'].play(basses, 'C2:4 | Bb1:4 | G1:4 | Ab1:4', 40, 0.34, 0.4, swell=0.2)
    k['piano'].play(piano, 'Ab1+Ab2+Eb3+C4+G4:4', 43, 0.42, release=1.5)
    # Alguien contesta, muy abajo.
    k['cellos'].play(cellos, 'G3:1 C4:1 D4:1 G4:1', 43, 0.4, 0.55, hold=1.02)
    swell(s, 44, size='2s', vel=0.3)


# ----- IV. Luces -----

CLIMB = ('G', 'Ab', 'Bb', 'C')  # El bajo del lamento, del revés.
CLIMB_PAD = 'G3+Bb3+Eb4:4 | G3+C4+Eb4:4 | F3+Bb3+D4:4 | G3+C4+Eb4:4'
OPEN_PAD = 'G3+Bb3+Eb4:4 | G3+C4:4 | F3+Bb3+D4:4 | G3+C4:4'  # Abierto: ni triste ni alegre todavía.
LOW_STEPS = ['G2+G2+G3+G2', 'Ab2+Ab2+G3+Ab2', 'Bb2+Bb2+F3+Bb2', 'C3+C3+G3+C3']
SPIN_ON = {  # La llamada, en la nota de cada bajo.
    'G': 'Bb4:.5 Eb5:.5 F5:.5 Bb5:.5 F5:.5 Eb5:.5 Bb4:.5 Eb5:.5', 'Ab': 'Eb4:.5 Ab4:.5 Bb4:.5 Eb5:.5 Bb4:.5 Ab4:.5 Eb4:.5 Ab4:.5',
    'Bb': 'F4:.5 Bb4:.5 C5:.5 F5:.5 C5:.5 Bb4:.5 F4:.5 Bb4:.5', 'C': 'G4:.5 C5:.5 D5:.5 G5:.5 D5:.5 C5:.5 G4:.5 C5:.5',
}
SPIN = 'G4:.5 C5:.5 D5:.5 G5:.5 D5:.5 C5:.5 G4:.5 C5:.5'  # La misma vuelta del día, sin su tercera.


def spin(s, first, last, rounds):
    k = s.tracks
    for b in range(first, last + 1):
        # Quieta al principio; luego la vuelta entera sube con el bajo.
        shape = SPIN if b < 48 or b >= 56 else SPIN_ON[CLIMB[(b - 44) % 4]]
        k['kalimba'].play(kalimba, shape, b, 0.32 + 0.012 * (b - 44), loose=0.005)
    for r in rounds:
        b = 44 + 4 * r
        up = 0.05 * r
        pad(s, OPEN_PAD if r in (0, 3) else CLIMB_PAD, b, 0.32 + up, tracks=('violas',))
        k['basses'].play(basses, 'G1:4 | Ab1:4 | Bb1:4 | C2:4', b, 0.6 + up, swell=0.15, release=0.3)
        for i, n in enumerate(('G2 Eb3 G3 Bb3', 'Ab2 Eb3 G3 C4', 'Bb2 F3 Bb3 D4', 'C3 G3 C4 Eb4')):
            k['harp'].play(harp, ' '.join(f'{p}:1' for p in n.split()), b + i, 0.46 + up, loose=0.008)


def electric(s, bar, force):
    """La luz de neón: un arpegio que no para, y su bajo."""
    k = s.tracks
    arp = {'G': 'G4 Bb4 Eb5 G5', 'Ab': 'Ab4 C5 Eb5 G5', 'Bb': 'Bb4 D5 F5 Bb5', 'C': 'G4 C5 Eb5 G5'}
    for i, c in enumerate(CLIMB):
        a, b, d, e = arp[c].split()
        line = ' '.join(f'{n}:.25' for n in (a, d, b, e, d, a, e, b) * 2)
        k['neon-arp'].play(neon, line, bar + i, 0.4 * force, hold=0.6, attack=0.003, release=0.08, loose=0)
    pulse(s, 'neon-bass', neon, ['G1+G2', 'Ab1+Ab2', 'Bb1+Bb2', 'C2+C3'], bar, 0.45 * force, 0.52 * force, gate=0.55, attack=0.004, release=0.05, bright=0.6)
    pulse(s, 'short-low', cellos_s, LOW_STEPS, bar, 0.46 * force, 0.54 * force)
    pulse(s, 'short-high', violins_s, ['Eb5+Bb4+G4+Bb4', 'Eb5+C5+G4+C5', 'D5+Bb4+F4+Bb4', 'Eb5+C5+G4+C5'], bar, 0.4 * force, 0.48 * force)
    steps(s, 'taiko', 'giant_st', 'hit_(mp|mf)_', '8... ..6. 7... ....', bar, 0.55 * force, bars=4, tune=-2)
    steps(s, 'taiko', 'tenor', '_(mp|mf)_', '..4. 4... ..4. 4.44', bar, 0.4 * force, bars=4)
    ticks(s, '4.7. 4.7. 4.7. 4.74', bar, 0.42 * force, bars=4)


def lights(s):
    k = s.tracks
    spin(s, 44, 55, range(3))
    # Primera voz: abajo, de madera.
    k['cellos'].play(cellos, ASK, 44, 0.62, 0.66, up=-12, players=2, spread=0.1, hold=1.03, swell=0.15)
    steps(s, 'hand', 'frame', 'HDrumL_Hit_v2', '8... ..5. 6... ....', 44, 0.5, 0.6, bars=8, tune=-3)
    heart(s, 44, 4, 0.55)

    # Segunda: una trompa, como quien avisa en la niebla.
    k['horns'].play(horns, REPLY['minor'], 48, 0.6, 0.66, up=-12, players=3, spread=0.2, hold=1.02, swell=0.15)
    k['cellos'].play(cellos, 'Eb4:4 | Eb4:2 C4:2 | D4:4 | Eb4:2 G4:2', 48, 0.42, swell=0.2)
    k['bells'].play(bells, 'G3:4 | -:4 | F3:4 | -:4', 48, 0.4)
    k['choir'].play(choir, 'Eb4+G4:4 | Eb4+G4:4 | D4+F4:4 | Eb4+G4:4', 48, 0.3, 0.4, vowel='u')
    steps(s, 'hand', 'frame', 'HDrumS_Hit_v2', '.... 6... .... 6.4.', 48, 0.5, 0.6, bars=8)
    steps(s, 'taiko', 'giant_st', 'hit_(pp|p|mp)_', '7... .... 5.5. ....', 48, 0.4, 0.5, bars=4, tune=-2)
    pulse(s, 'short-low', cellos_s, ['G2+G2+G3+G2', 'Ab2+Ab2+G3+Ab2', 'Bb2+Bb2+F3+Bb2', 'C3+C3+G3+C3'], 48, 0.34, 0.44)

    # Tercera: luz eléctrica.
    k['neon'].play(neon, CRY['minor'], 52, 0.62, 0.7, hold=0.96, attack=0.015)
    k['glock'].play(glock, CRY['minor'], 52, 0.5, up=12)
    k['violins'].play(violins, 'Eb5:4 | Eb5:2 C5:2 | D5:2 F5:2 | G5:4', 52, 0.36, 0.46, swell=0.25)
    electric(s, 52, 1.0)


def more_lights(s):
    k = s.tracks
    spin(s, 56, 61, (3,))
    electric(s, 56, 1.22)
    # Cuarta: el aire de casa, y con ella la voz del principio, que ya no canta sola.
    k['ocarina'].play(ocarina, HOME['minor'], 56, 0.8, hold=0.98, swell=0.12)
    k['flute'].play(flute, HOME['minor'], 56, 0.42, up=12, hold=0.98)
    k['dino'].play(chip, HOME['minor'], 56, 0.62, 0.7, loose=0, soft=0.55, hold=0.97)
    k['horns'].play(horns, 'Bb3:4 | C4:2 Eb4:2 | F4:2 D4:2 | Eb4:4', 56, 0.42, 0.55, players=3, spread=0.2, swell=0.2)
    k['choir'].play(choir, 'G4+Bb4:4 | G4+C5:4 | F4+Bb4:4 | G4+C5:4', 56, 0.42, 0.52, vowel='o')
    k['violins'].play(violins, 'Bb5:4 | C6:4 | D6:4 | C6:4', 56, 0.28, 0.42, swell=0.2)
    steps(s, 'giant', 'giant', 'hit_(mf|f)_', '8... .... .... ....', 56, 0.55, 0.7, bars=4, tune=-3)
    steps(s, 'snare', 'snare', '_sn_Main_vl1', '.... 5... .... 5..3', 56, 0.35, 0.5, bars=4)

    # La cuesta: la llamada, cada vez un escalón más arriba.
    k['horns'].play(horns, 'G3:1 C4:1 D4:1 G4:1 | Bb3:1 Eb4:1 F4:1 Bb4:1 | C4:1 F4:1 G4:1 C5:1 | D5:2', 60, 0.62, 0.92, players=4, spread=0.3)
    k['trumpets'].play(trumpets, 'Bb4:1 Eb5:1 F5:1 Bb5:1 | C5:1 F5:1 G5:1 C6:1 | B5:2', 61, 0.6, 0.9, players=2, spread=0.2)
    k['violins'].play(violins, 'C5:2 Eb5:2 | F5:2 Bb5:2 | G5:2 F5:2 | G5:2', 60, 0.6, 0.95)
    k['violins2'].play(violins, 'G4:4 | Bb4:4 | C5:4 | B4:2', 60, 0.55, 0.9)
    pad(s, 'G3+C4:4 | F3+Bb3:4 | G3+C4+F4:4 | G3+B3+D4:2', 60, 0.5, 0.85, tracks=('violas',))
    k['choir'].play(choir, 'G4+C5:4 | F4+Bb4:4 | G4+C5+F5:4 | G4+B4+D5+G5:2', 60, 0.5, 0.85, vowel='a', release=0.2)
    k['trombones'].play(trombones, 'Ab2+Eb3:4 | Bb2+F3:4 | G2+D3:4 | G2+D3:2', 60, 0.45, 0.85, players=2)
    k['basses'].play(basses, 'Ab1:4 | Bb1:4 | G1:4 | G1:2', 60, 0.6, 0.9)
    pulse(s, 'neon-bass', neon, ['Ab1+Ab2', 'Bb1+Bb2', 'G1+G2'], 60, 0.6, 0.8, gate=0.55, attack=0.004, release=0.05, bright=0.8)
    pulse(s, 'short-low', cellos_s, ['Ab2+Ab2+Eb3+Ab2', 'Bb2+Bb2+F3+Bb2', 'G2+G2+D3+G2'], 60, 0.62, 0.85)
    pulse(s, 'short-high', violins_s, ['Eb5+C5+Ab4+C5', 'F5+D5+Bb4+D5', 'G5+F5+C5+F5'], 60, 0.55, 0.85, each=0.25, shape='9 5 6 5')
    k['dino'].play(chip, 'G5:4 | Bb5:4 | C6:4', 60, 0.42, 0.55, loose=0, soft=0.4)
    steps(s, 'giant', 'giant', 'hit_(f|ff)_', '9... .... 7... ....', 60, 0.7, 0.85, bars=3, tune=-3)
    steps(s, 'taiko', 'tenor', '_(mf|f|ff)_', '6.55 6.55 6.55 6555', 60, 0.5, 0.85, bars=3)
    steps(s, 'snare', 'snare', '_sn_Main_vl[123]', '5555 6555 5555 6656', 61, 0.3, 0.8, bars=2)
    steps(s, 'snare', 'snare', '_sn_Main_vl[123]', '7788 8899', 63, 0.8, 1.0)
    steps(s, 'giant', 'giant', 'hit_ff_', '9.8. 9.99', 63, 0.85, 1.0, tune=-3)
    roll(s, 43, 62, 0, 6, 0.3, 0.9)
    swell(s, 63, 2, size='4s', vel=0.8)
    s.tracks['air'].put(o.air(6 * s.beat, 0.8, start=300, end=6000, q=1.1, attack=2.6, release=0.03, curve=1.6), s.at(62))
    # Medio compás sin nadie más que quien llama.
    k['dino'].play(chip, 'G4:.5 C5:.5 D5:.5 G5:.5', 63, 0.72, beat=2, loose=0, soft=0.1)


# ----- V. Todos -----

# Compás a compás: (bajo, acorde de violas, acorde de coro, dibujo de cuerda). «|» parte el compás en dos.
# Sobre el la bemol nadie más que el bajo toca su fundamental: arriba hay un sol, y rozan.
BIG = [
    ('C', 'G3+C4+Eb4', 'G4+C5+Eb5', 'C4 G4 Eb4 G4'), ('Ab', 'G3+C4', 'G4+C5', 'C4 G4 Eb4 G4'),
    ('Bb', 'F3+Bb3+D4', 'F4+Bb4+D5', 'Bb3 F4 D4 F4'), ('G', 'G3+Bb3+D4', 'G4+Bb4+D5', 'Bb3 G4 D4 G4'),
    ('F', 'Ab3+C4+F4', 'Ab4+C5+F5', 'C4 Ab4 F4 Ab4'), ('Ab', 'C4+Eb4', 'C5+Eb5', 'C4 G4 Eb4 G4'),
    ('Bb', 'F3+Bb3+D4', 'F4+Bb4+D5', 'Bb3 F4 D4 F4'), ('Eb', 'G3+Bb3+Eb4', 'G4+Bb4+Eb5', 'Bb3 G4 Eb4 G4'),
    ('Ab', 'C4+Eb4', 'C5+Eb5', 'C4 G4 Eb4 G4'), ('F', 'Ab3+C4+Eb4', 'Ab4+C5+Eb5', 'C4 Ab4 F4 Ab4'),
    ('Bb', 'F3+Bb3+D4', 'F4+Bb4+D5', 'Bb3 F4 D4 F4'), ('G', 'G3+B3+D4', 'G4+B4+D5', 'B3 G4 D4 G4'),
    ('C', 'G3+C4+Eb4', 'G4+C5+Eb5', 'C4 G4 Eb4 G4'), ('Ab', 'G3+C4', 'G4+C5', 'C4 G4 Eb4 G4'),
    ('Bb', 'F3+Bb3+Eb4 | F3+Bb3+D4', 'F4+Bb4+Eb5 | F4+Bb4+D5', 'Bb3 F4 Eb4 F4 | Bb3 F4 D4 F4'),
    ('Ab', 'G3+C4+Eb4', 'G4+C5+Eb5', 'C4 G4 Eb4 G4'),
    # Las cuatro frases a la vez.
    ('G', 'G3+Bb3+Eb4', 'G4+Bb4+Eb5', 'Bb3 G4 Eb4 G4'), ('Ab', 'G3+C4', 'G4+C5', 'C4 G4 C4 G4'),
    ('Bb', 'F3+Bb3', 'F4+Bb4', 'Bb3 F4 Bb3 F4'), ('C', 'G3+C4+E4', 'G4+C5+E5', 'C4 G4 E4 G4'),
    # A casa, al doble de despacio: que cueste llegar.
    ('C', 'G3+C4+E4', 'G4+C5+E5', 'C4 G4 E4 G4'), ('A', 'A3+C4+F4', 'A4+C5+F5', 'C4 A4 F4 A4'),
    ('B', 'G3+B3+D4', 'G4+B4+D5', 'B3 G4 D4 G4'), ('C', 'G3+C4+E4 | A3+C4+F4', 'G4+C5+E5 | A4+C5+F5', 'C4 G4 E4 G4 | C4 A4 F4 A4'),
    ('G', 'G3+C4+E4', 'G4+C5+E5', 'C4 G4 E4 G4'), ('G', 'G3+C4+D4 | G3+B3+D4', 'G4+C5+D5 | G4+B4+D5', 'C4 G4 D4 G4 | B3 G4 D4 G4'),
    ('C', 'G3+C4+E4', 'G4+C5+E5', 'C4 G4 E4 G4'), ('C', 'G3+C4+E4', 'G4+C5+E5', 'E4 C5 G4 C5'),
    # La cadencia de ganar.
    ('Ab', 'Ab3+C4+Eb4', 'Ab4+C5+Eb5', 'C4 Ab4 Eb4 Ab4'), ('Bb', 'Bb3+D4+F4', 'Bb4+D5+F5', 'D4 Bb4 F4 Bb4'),
    ('C', 'G3+C4+E4', 'G4+C5+E5', 'C4 G4 E4 G4'), ('C', 'G3+C4+E4', 'G4+C5+E5', 'C4 G4 E4 G4'),
]
LOW = {'C': ('C2', 'C3'), 'A': ('A1', 'A2'), 'Ab': ('Ab1', 'Ab2'), 'Bb': ('Bb1', 'Bb2'), 'G': ('G1', 'G2'), 'F': ('F1', 'F2'),
       'Eb': ('Eb2', 'Eb3'), 'B': ('B1', 'B2')}


def everyone(s):
    k = s.tracks
    brass = dict(players=4, spread=0.35, swell=0.1)
    high = dict(players=2, spread=0.2, swell=0.08)

    # El tema entero, con todo.
    for bar, line, v in ((64, ASK, 0.86), (68, REPLY['minor'], 0.88), (72, CRY['minor'], 0.92), (76, HOME['minor'], 0.92)):
        k['violins'].play(violins, line, bar, v, players=2, spread=0.15, hold=1.02, swell=0.08)
        k['violins2'].play(violins, line, bar, v * 0.8, up=0 if bar < 68 else -12, hold=1.02, swell=0.08)
        k['horns'].play(horns, line, bar, v, up=-12, **brass)
        k['dino'].play(chip, line, bar, 0.62, loose=0, soft=0.25, hold=0.95)
    k['cellos'].play(cellos, ASK, 64, 0.85, up=-12, players=2, spread=0.1, hold=1.02)
    k['trumpets'].play(trumpets, REPLY['minor'], 68, 0.84, **high)
    k['trumpets'].play(trumpets, HOME['minor'], 76, 0.88, **high)
    k['flute'].play(flute, REPLY['minor'], 68, 0.55, up=12)
    k['neon'].play(neon, CRY['minor'], 72, 0.7, hold=0.97)
    k['violas'].play(violas, CRY['minor'], 72, 0.75, up=-12, hold=1.02)
    # Las trompas, mientras la melodía llora arriba, empujan.
    k['trombones'].play(trombones, 'C3:2 Eb3:2 | Ab2:2 C3:2 | D3:2 F3:2 | G3:4', 72, 0.7, players=2)

    body(s, range(16))
    groove(s, 64, 7, 0.86)
    fill(s, 71)
    groove(s, 72, 7, 0.9)
    fill(s, 79)
    accents(s, ((64, 0.95), (68, 0.6), (72, 0.8), (76, 0.65)), (72,))
    s.ride((64, -3.2), (68, -2.8), (72, -2), (77, -1.6), (80, -0.8))


def body(s, which):
    """Lo que sostiene el tema: bajo, metales, coro, cuerda que corre."""
    k = s.tracks
    for i in which:
        root, inner, sung, figure = BIG[i]
        b = 64 + i
        last = i >= 28
        rest = i == 19  # Medio compás en el aire antes de lo más grande.
        long = 2 if rest else 4
        lo, hi = LOW[root]
        v = 0.8 if i < 16 else 0.88
        k['basses'].play(basses, f'{lo}:{long}', b, v, players=2, spread=0.1)
        k['tubas'].play(tubas, f'{lo}:{long}', b, v * 0.85, hold=0.97, swell=0.1)
        k['sub'].play(sub, f'{lo}:{3.8 if last else 1.8}', b, 0.72, loose=0)
        if not 8 <= i < 12:
            k['trombones'].play(trombones, f'{hi}+{fifth(hi)}:{long}', b, v * 0.72, hold=0.95, swell=0.15)
        inner, sung = (f'{c}:2' if rest else halved(c) for c in (inner, sung))
        k['violas'].play(violas, inner, b, v * 0.62, swell=0.1)
        k['choir'].play(choir, sung, b, 0.3 if i < 8 else 0.46 if i < 16 else 0.54 if i < 20 else 0.62, attack=0.12, release=0.4, vowel='a')
        halves = [h.split() for h in figure.split('|')]
        notes = halves[0] * 2 + halves[-1] * 2
        if i < 31 and not rest:
            k['short-low'].play(cellos_s, ' '.join(f'{n}:.5' for n in (hi, hi, fifth(hi), hi) * 2), b, 0.78, hold=0.7, loose=0.004)
            line = ' '.join(f'{n}:.25{"^" if j % 4 == 0 else ""}' for j, n in enumerate(notes))
            k['short-high'].play(violins_s, line, b, 0.62 if i < 16 else 0.74, up=12, hold=0.7, loose=0.004)
            k['neon-bass'].play(neon, ' '.join(f'{n}:.5' for n in (lo, hi) * 4), b, 0.68, hold=0.55, attack=0.004, release=0.05, bright=0.9, loose=0)
        if 16 <= i < 31 and not rest:
            line = ' '.join(f'{n}:.25' for n in notes)
            k['arcade'].play(chip, line, b, 0.42, up=12, hold=0.6, soft=0, vibrato=0, loose=0)

        note = {'C': 48, 'Ab': 44, 'Bb': 46, 'G': 43, 'F': 41, 'Eb': 51, 'B': 47, 'A': 45}[root]
        drum(s, note, b, 0, 0.8)
        if i % 4 == 3 and i < 30 and not rest:
            for j in range(4):
                drum(s, note, b, 3 + j * 0.25, 0.5 + 0.1 * j)


def cut(line):
    """Una frase con su última nota a la mitad: deja medio compás en silencio."""
    assert line.endswith(':4')
    return line[:-1] + '2'


def home(s):
    k = s.tracks
    brass = dict(players=4, spread=0.35, swell=0.1)
    high = dict(players=2, spread=0.2, swell=0.08)
    body(s, range(16, 32))
    groove(s, 80, 3, 0.92, busy=True)
    groove(s, 84, 7, 1.0, busy=True)
    fill(s, 87)
    fill(s, 91)
    groove(s, 92, 2, 1.0, busy=True)
    accents(s, ((80, 0.9), (84, 1.0), (86, 0.7), (88, 0.95), (90, 1.0), (92, 0.85), (93, 0.85), (94, 1.0)), (80, 88, 90, 92, 94))
    s.ride((80, -0.8), (83.9, -0.8), (84, 0.9), (90, 1.7), (92, 1.9), (95.5, 1.9), (97, 0))

    # Las cuatro frases a la vez: siempre encajaron.
    k['violins'].play(violins, cut(ASK), 80, 0.86, players=2, spread=0.15, hold=1.02)
    k['cellos'].play(cellos, cut(ASK), 80, 0.9, up=-12, players=2, spread=0.1, hold=1.02)
    k['horns'].play(horns, cut(REPLY['minor']), 80, 0.95, up=-12, **brass)
    k['trumpets'].play(trumpets, cut(CRY['minor']), 80, 0.8, **high)
    k['neon'].play(neon, cut(CRY['minor']), 80, 0.66, hold=0.97)
    for name, voice, v in (('dino', chip, 0.62), ('ocarina', ocarina, 0.6), ('flute', flute, 0.7)):
        k[name].play(voice, cut(HOME['minor']), 80, v, up=12 if name != 'ocarina' else 0, hold=0.97, loose=0 if name == 'dino' else 0.006)
    k['glock'].play(glock, cut(HOME['minor']), 80, 0.6, up=12)

    # Se apaga todo menos quien llama, y un redoble que viene de lejos.
    k['dino'].play(chip, 'G4:.5 C5:.5 D5:.5 G5:.5', 83, 0.74, beat=2, loose=0, soft=0.2)
    roll(s, 48, 83, 2, 2, 0.35, 0.95)
    swell(s, 84, size='2s', vel=0.75)

    # A casa. La misma frase, el doble de larga: la nota que faltaba tarda en llegar.
    tune = 'G4:4 | C5:4 | D5:2 G5:4 F5:2 | E5:4 | D5:4 | C5:8'
    k['violins'].play(violins, tune, 84, 0.98, players=3, spread=0.2, hold=1.02, swell=0.06)
    k['violins2'].play(violins, tune, 84, 0.95, up=12, players=2, spread=0.2, hold=1.02, swell=0.06)
    k['cellos'].play(cellos, tune, 84, 0.92, up=-12, players=2, spread=0.1, hold=1.02, swell=0.06)
    k['trumpets'].play(trumpets, tune, 84, 0.96, players=3, spread=0.25, swell=0.06)
    k['dino'].play(chip, tune, 84, 0.72, loose=0, soft=0.1, hold=0.98)
    k['flute'].play(flute, tune, 84, 0.7, up=12, swell=0.1)
    k['glock'].play(glock, tune, 84, 0.6, up=12)
    k['choir'].play(choir, tune, 84, 0.46, attack=0.15, release=0.4)
    k['trombones'].play(trombones, tune, 84, 0.9, up=-12, players=3, spread=0.3, hold=1.02, swell=0.06)
    # Cada nota larga llega empujada por un redoble; la que faltaba, además, con un gong.
    for bar, note, force in ((85, 45, 0.8), (86, 47, 0.8), (88, 43, 0.85), (89, 43, 0.9), (90, 48, 1.0), (92, 44, 0.9), (94, 48, 1.0)):
        roll(s, note, bar - 1, 2, 2, 0.35, force)
    for bar, force in ((84, 0.9), (88, 0.8), (90, 1.0), (94, 1.0)):
        k['giant'].put(o.hit('bd', 'hit_ff', force, tune=-3), s.at(bar), 1.25)
        k['sub'].play(sub, 'C2:3', bar, 0.7 * force, drop=9, loose=0)
    k['metal'].put(o.hit('gong', 'fff', 0.7, tune=-2), s.at(90), 1.3)
    # Debajo de cada nota larga, la llamada, cada vez un escalón más arriba.
    climb = 'G3:1 C4:1 D4:1 G4:1 | C4:1 F4:1 G4:1 C5:1 | D4:1 G4:1 A4:1 D5:1 | G4:2 A4:2 | G4:4 | F4:2 D4:2 | -:4 | G3:1 C4:1 D4:1 G4:1'
    k['horns'].play(horns, climb, 84, 0.98, players=5, spread=0.4, swell=0.06)
    k['neon'].play(neon, climb, 84, 0.62, up=12, hold=0.95)
    # Y un órgano, que no ha sonado hasta ahora ni vuelve a sonar.
    k['organ'].play(organ, 'C2+G3+C4+E4:4 | A1+A3+C4+F4:4 | B1+G3+B3+D4:4 | C2+G3+C4+E4:2 C2+A3+C4+F4:2 | G1+G3+C4+E4:4 | '
                    'G1+G3+C4+D4:2 G1+G3+B3+D4:2 | C2+G3+C4+E4:8 | Ab1+Ab3+C4+Eb4:4 | Bb1+Bb3+D4+F4:4 | C2+G3+C4+E4:7', 84, 0.8, release=0.7)
    k['bells'].play(bells, 'C4:4 | F3:4 | G3:4 | C4:4 | G3:4 | G3:4 | C4:8', 84, 0.8)

    # La llamada tres veces, cada una un escalón más arriba, hasta casa.
    rise = 'Eb4:1 Ab4:1 Bb4:1 Eb5:1 | F4:1 Bb4:1 C5:1 F5:1 | G4:1 C5:1 D5:1 G5:5'
    k['horns'].play(horns, rise, 92, 0.98, up=-12, players=5, spread=0.4, swell=0.08)
    k['trumpets'].play(trumpets, rise, 92, 0.96, players=3, spread=0.25, swell=0.08)
    k['dino'].play(chip, rise, 92, 0.7, loose=0, soft=0.1, hold=0.96, release=0.4)
    k['violins'].play(violins, 'C6:4 | D6:4 | E6:8', 92, 0.98, players=3, spread=0.2, release=0.8)
    k['violins2'].play(violins, 'C5:4 | D5:4 | E5:8', 92, 0.92, players=2, release=0.8)
    k['cellos'].play(cellos, 'Eb4:4 | F4:4 | G4:8', 92, 0.88, players=2, release=0.8)
    k['flute'].play(flute, 'C6:4 | D6:4 | E6:8', 92, 0.6, release=0.8)
    k['glock'].play(glock, rise, 92, 0.6, up=12)
    k['bells'].play(bells, 'Eb4:4 | F4:4 | C4+G3:8', 92, 0.85)
    roll(s, 48, 95, 0, 3.5, 0.7, 0.3)
    for name in ('choir', 'violins', 'violins2', 'violas', 'cellos', 'basses', 'tubas', 'trombones', 'horns', 'trumpets', 'dino', 'organ'):
        k[name].ride((95.3, 0), (96, -9), (96.6, -9), (97, 0))


def dawn(s):
    """El suelo se queda y lo demás se va. Llama, le contestan, y la canción se apaga a una nota del final."""
    k = s.tracks
    s.ride((96, 2), (102, 2.5), (103, 1), (105, -7), (107.5, -18), (109.5, -45))
    # El bajo de casa, que baja do-si-la-sol. Falta el do.
    k['basses'].play(basses, 'C2:12 | Ab1:4 | Bb1:4 | C2:2 B1:2 | A1:2 G1:13', 96, 0.44, 0.36, swell=0.15, hold=1.02, release=1.4)
    k['violas'].play(violas, '-:8 | G3:4 | Eb3+C4:4 | F3+D4:4 | G3+C4:2 G3+D4:2 | E3+C4:2 G3+C4:13', 96, 0.26, 0.24, swell=0.2, hold=1.02, release=1.4)
    # Una quinta desnuda: nada que diga si esto es alegre.
    k['cellos'].play(cellos, 'C3+G3:12', 96, 0.34, 0.26, swell=0.2, release=0.9)
    # El paso, cada vez más lento, hasta que se para.
    for n, (bar, beat) in enumerate(((96, 2), (97, 0), (97, 2), (98, 0), (98, 2), (99, 0), (99, 2.5), (100, 1), (101, 0), (101, 3), (102, 2), (103, 2))):
        v = 0.62 - 0.03 * n
        k['sub'].play(sub, 'C2:.35', bar, v, beat=beat, drop=7, loose=0)
        k['hand'].put(o.hit('frame', 'HDrumL_HitMuted_v2', v * 0.8, seed=n, tune=-5), s.at(bar, beat))
    # Llama. Y ahora contestan, de uno en uno.
    k['dino'].play(chip, CALL, 98, 0.46, loose=0, soft=0.9, release=0.5)
    k['ocarina'].play(ocarina, CALL, 99, 0.44, hold=0.97, release=0.5)
    k['cellos'].play(cellos, CALL, 100, 0.56, up=-12, hold=1.02, release=0.6)
    k['horns'].play(horns, CALL, 101, 0.44, up=-12, players=2, hold=1.02, release=0.7)
    k['neon'].play(neon, CALL, 101, 0.3, beat=0.5, attack=0.03)
    # Las tres últimas notas del tema. Suenan dos.
    k['cellos'].play(cellos, 'E4:2 D4:12', 102, 0.6, 0.5, players=2, spread=0.1, hold=1.0, swell=0.12, release=2.2)
    k['dino'].play(chip, 'E4:2 D4:8', 102, 0.34, loose=0, soft=1.0, release=1.6)


PIECE = Piece(bpm=126, bars=105, tail=8, parts=PARTS, takes=[
    (1, 19, day, 4), (20, 27, fall, 2), (28, 43, alone, 2), (44, 55, lights, 4), (56, 63, more_lights, 4),
    (64, 79, everyone, 7), (80, 95, home, 9), (96, None, dawn, 2),
])
