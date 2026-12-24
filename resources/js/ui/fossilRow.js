// Los tres fósiles de un nivel, en fila (T14.1): en el HUD, en el panel de resultados y en
// la ficha. Siempre los mismos dibujos en el mismo orden, y en silueta el que falta: se ve
// cuál es sin leer nada.

import { FOSSIL_NAMES } from '../game/assets/fossilArt.js';
import { silhouetteEl, spriteEl } from './pixel/sprite.js';

/** @typedef {{ id: number, state: 'missing' | 'had' | 'new' }} FossilSlot */

/** Los tres de un nivel según su máscara: los de antes y los de esta partida. @returns {FossilSlot[]} */
export function fossilSlots(had, found = 0) {
    return FOSSIL_NAMES.map((_, id) => ({ id, state: found & (1 << id) ? 'new' : had & (1 << id) ? 'had' : 'missing' }));
}

/** @param {FossilSlot[]} slots */
export function fossilRow(slots) {
    const row = document.createElement('span');
    row.className = 'daino-fossils';
    row.setAttribute('role', 'img');
    row.append(...slots.map(slotEl));
    label(row, slots);
    return row;
}

/** Cambia uno en una fila ya montada (en partida, al cogerlo). */
export function setFossilSlot(row, slots, id, state) {
    const i = slots.findIndex((s) => s.id === id);
    if (i < 0) return;
    slots[i] = { id, state };
    row.children[i].replaceWith(slotEl(slots[i]));
    label(row, slots);
}

function slotEl({ id, state }) {
    const el = state === 'missing' ? silhouetteEl(`fossil${id}`) : spriteEl(`fossil${id}`);
    el.dataset.state = state;
    return el;
}

function label(row, slots) {
    const got = slots.filter((s) => s.state !== 'missing').length;
    row.setAttribute('aria-label', `Fósiles: ${got} de ${slots.length}`);
}
