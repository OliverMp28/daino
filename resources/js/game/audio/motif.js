// La llamada (T15.5, doc 14): cuatro notas. Es lo primero que se oye en Daino.
//
// Dos saltos hacia arriba y un paso, sin tercera: no es alegre ni triste hasta que algo la
// contesta, y cabe sobre cualquier tonalidad.
//
// Puro.

import { midiToHz } from './tone.js';

/** Semitonos sobre la tónica. */
export const CALL = Object.freeze([-5, 0, 2, 7]);

/** El acorde que la contesta: mayor, abierto, con su novena. */
const ANSWER = Object.freeze([-24, -12, -5, 0, 4, 7, 14]);

/** Do5: donde suena cuando no hay canción que la afine. */
const HOME = 72;

export const callNote = (i, root = HOME) => midiToHz(root + CALL[i]);
/** La misma, en la tonalidad de una canción. */
export const callOver = (tonicHz) => CALL.map((s) => tonicHz * 2 ** (s / 12));
export const answerChord = (root = HOME) => ANSWER.map((s) => midiToHz(root + s));
