"""El tema de Daino (T21), y las ideas de las que sale todo lo demás.

**La llamada** son cuatro notas, sol-do-re-sol, y no cambian nunca. No llevan la tercera del
acorde, que es la nota que dice si algo es triste o alegre: lo dice lo que suena debajo.

**El tema** son cuatro frases de cuatro compases. La primera pregunta, la segunda contesta, la
tercera duele y la cuarta vuelve a casa; solo ahí, en la penúltima nota, se oye por fin la tercera.

**El bajo** cuenta lo mismo. En casa baja do-si-la-sol. En la pérdida, do-sib-lab-sol, el lamento
de siempre. La esperanza son esas mismas cuatro notas del revés: sol-lab-sib-do. Y si el último
do es mayor, es la cadencia con la que los videojuegos dicen que se ha ganado.
"""

CALL = 'G4:1 C5:1 D5:1 G5:1'

ASK = 'G4:2 C5:2 | D5:1 G5:3 | F5:1.5 D5:.5 C5:2 | D5:4'
REPLY = {
    'major': 'C5:2 F5:2 | G5:1 C6:3 | B5:1.5 G5:.5 F5:2 | G5:4',
    'minor': 'C5:2 F5:2 | G5:1 C6:3 | Bb5:1.5 G5:.5 F5:2 | G5:4',
}
CRY = {
    'major': 'C6:1.5 B5:.5 G5:2 | A5:1.5 G5:.5 E5:2 | F5:1 E5:1 D5:1 C5:1 | D5:4',
    'minor': 'C6:1.5 Bb5:.5 G5:2 | Ab5:1.5 G5:.5 Eb5:2 | F5:1 Eb5:1 D5:1 C5:1 | D5:4',
}
HOME = {
    'major': 'G4:2 C5:2 | D5:1 G5:2 F5:1 | E5:2 D5:2 | C5:4',
    'minor': 'G4:2 C5:2 | D5:1 G5:2 F5:1 | Eb5:2 D5:2 | C5:4',
}


def first_bars(line, bars):
    """Los primeros compases de una frase."""
    return ' | '.join(line.split('|')[:bars])
