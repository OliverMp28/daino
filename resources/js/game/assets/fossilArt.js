// Los fósiles (T14.1): lo que quedó de los que estuvieron aquí antes que Daino.
//
// Tres por nivel y siempre los mismos tres, para que se vea de un vistazo cuál falta: una
// concha, una huella y un trilobites. Son de piedra clara con el relieve en marrón y
// llevan su propio contorno: se leen sobre cualquier cielo y dentro de un muro, y ni el
// peligro (rosa) ni el orbe (naranja) ni ningún obstáculo tienen ese color.
// Ninguno es un huevo: los huevos de la Prehistoria se saltan.

const shell = [
    '....|||||.....',
    '..||AAAAA||...',
    '.|AAA8888AA|..',
    '.|A88%%%%8A8|.',
    '|AA8%AAA8%8A|.',
    '|A8%AA%%A%8A8|',
    '|A8%A%A%A%8A8|',
    '|A8%A8%%A%8A8|',
    '|AA8%8AA%88A8|',
    '.|A88%%%88A88|',
    '.|8AA8888AA8%|',
    '..||8AAAA88%%|',
    '....||||||||||',
];

const footprint = [
    '...||||||||...',
    '.||AAAAAAAA||.',
    '|AA8AA%%AA8AA|',
    '|A%%8A%%A8%%A|',
    '|A%%%A%%A%%%8|',
    '|AA%%8%%8%%A8|',
    '|AAA%%%%%%AA8|',
    '|AAAA%%%%AAA8|',
    '|AAAA%%%%AAA8|',
    '|AAAA8%%8AA88|',
    '|8AAAA%%AAA8%|',
    '.||88888888||.',
    '...||||||||...',
];

const trilobite = [
    '....||||||....',
    '..||AAAAAA||..',
    '.|AAA8AA8AAA|.',
    '|AA%%8AA8%%AA|',
    '|A8%%8AA8%%8A|',
    '|A8888AA8888A|',
    '|%%%%%8A%%%%%|',
    '.|AAA8AA8AAA|.',
    '.|%%%%8A%%%%|.',
    '..|AA8AA8AA|..',
    '..|%%%8A%%%|..',
    '...|A8AA8A|...',
    '....|8888|....',
    '.....||||.....',
];

/** El hueco oscuro del muro en el que está metido uno: sin él, se confunde con la piedra. */
const niche = [
    '......||||||......',
    '...||||||||||||...',
    '..||||||||||||||..',
    '.||||||||||||||||.',
    '.||||||||||||||||.',
    '||||||||||||||||||',
    '||||||||||||||||||',
    '||||||||||||||||||',
    '||||||||||||||||||',
    '||||||||||||||||||',
    '||||||||||||||||||',
    '||||||||||||||||||',
    '.||||||||||||||||.',
    '.||||||||||||||||.',
    '..||||||||||||||..',
    '...||||||||||||...',
    '......||||||......',
];

export const FOSSIL_SPRITES = Object.freeze({ fossil0: shell, fossil1: footprint, fossil2: trilobite, fossilNiche: niche });

/** Cómo se llama cada uno, por su número en el nivel. */
export const FOSSIL_NAMES = Object.freeze(['Concha', 'Huella', 'Trilobites']);
