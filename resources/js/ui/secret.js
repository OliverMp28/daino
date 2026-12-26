// El nivel que no sale en el catálogo hasta que se ha contestado a los cuatro que llaman
// (T21.4): si ya se puede entrar, cuál es y cómo se llega a él desde cualquier panel.

import { getLevels, peekLevels } from '../api/levelsCache.js';
import { callFind } from '../game/finds.js';
import { ERAS } from '../game/scenes/eras.js';
import { myFinds } from './myDino.js';

/** Pide ir a él. Lo atiende AppController, esté donde esté quien juega. */
export const SECRET_EVENT = 'daino:secret';

/** A cuántos de los cuatro se ha contestado. */
export const callersMet = () => ERAS.filter((e) => myFinds.has(callFind(e.id))).length;
export const secretOpen = () => callersMet() === ERAS.length;

/** @returns {Promise<object | null>}  null: sin conexión, o aquí no lo hay. */
export async function secretLevel() {
    const res = await getLevels('secret');
    return (res.ok ? res.data : peekLevels('secret'))?.items[0] ?? null;
}

export const goToSecret = () => window.dispatchEvent(new CustomEvent(SECRET_EVENT));
