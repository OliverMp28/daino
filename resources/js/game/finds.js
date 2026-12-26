// Lo que se puede encontrar y no es de un nivel (T18, doc 14): se guarda por persona, en el
// navegador (storage/localFinds.js) y, con sesión, en el servidor (app/Models/Find.php, que
// lleva los mismos ids). Ni puntos ni ventaja.
//
// Puro.

import { ERAS } from './scenes/eras.js';

/** Haber contestado a la llamada de una era (systems/farCall.js). */
export const callFind = (eraId) => `call-${eraId}`;

/** Haber llegado al final de La primera canción (T21.4). */
export const TOGETHER_FIND = 'together';

export const FIND_IDS = Object.freeze([...ERAS.map((e) => callFind(e.id)), TOGETHER_FIND]);
