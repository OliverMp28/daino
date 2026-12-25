// Ponerse un nombre para jugar retos sin cuenta (T20.9). Es la misma pieza en los tres sitios
// donde hace falta: al retar (dareDialog.js), en la pantalla de un reto (challengeView.js) y al
// acabar una carrera (runPanel.js), que es cuando más apetece: como en una recreativa.
//
// Nunca es un paso obligado: quien no se quiere complicar, juega igual.

import { NAME_MAX, cleanName } from './challengeModel.js';
import { button, el, px } from './kit.js';

/** Lo que se dice si lo escrito no sirve de nombre, o si no se ha escrito nada. */
const UNREADABLE = 'Usa letras o números.';
const EMPTY = 'Escribe aquí tu nombre.';

/**
 * @param {object} cfg
 * @param {string} cfg.label
 * @param {string} [cfg.value]
 * @param {string} [cfg.hint]                       Debajo: qué pasa si no se pone.
 * @param {(text: string) => void} [cfg.onSave]     Con «Guardar» y con Enter. Sin él no hay botón:
 *        lo recoge el botón que ya hay al lado (`read`).
 * @param {() => void} [cfg.onEnter]                Enter, cuando no hay «Guardar».
 * @param {() => void} [cfg.onCancel]               Esc.
 * @returns {{ node: HTMLElement, input: HTMLInputElement, read: () => string, say: (text: string) => void, complain: () => boolean }}
 *        `say`: lo dice debajo y vuelve al campo. `complain`: true si hay algo escrito y no
 *        sirve de nombre, y lo dice.
 */
export function guestNameField({ label, value = '', hint = '', onSave, onEnter, onCancel }) {
    const node = el('div', 'daino-name');
    const field = el('label', 'daino-name__field');
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'daino-input';
    input.value = value;
    input.maxLength = NAME_MAX;
    input.placeholder = 'Tu nombre';
    input.autocomplete = 'nickname';
    input.setAttribute('autocapitalize', 'words');
    input.spellcheck = false;
    input.enterKeyHint = 'done';
    input.dataset.interactive = 'true';
    input.dataset.id = 'name';
    field.append(px(label, 'daino-name__label'), input);
    const note = el('p', 'daino-name__hint', hint);
    note.setAttribute('aria-live', 'polite');

    const say = (text) => {
        note.textContent = text;
        input.focus();
    };
    const complain = () => {
        const bad = input.value.trim() !== '' && cleanName(input.value) === null;
        if (bad) say(UNREADABLE);
        return bad;
    };
    const save = () => {
        // Borrar el que ya se tenía sí es guardar algo.
        if (input.value.trim() === '' && value === '') say(EMPTY);
        else if (!complain()) onSave?.(input.value);
    };
    // Sin <form>: el iframe de Vout no deja enviarlos.
    input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
            // Que este Enter no pulse además lo que coja el foco al guardar.
            ev.preventDefault();
            ev.stopPropagation();
            if (onSave !== undefined) save();
            else onEnter?.();
        } else if (ev.key === 'Escape') {
            // Deja de escribir, y no cierra lo que hay detrás.
            ev.preventDefault();
            ev.stopPropagation();
            input.value = value;
            note.textContent = hint;
            input.blur();
            onCancel?.();
        }
    });

    const row = el('div', 'daino-name__row');
    row.appendChild(field);
    if (onSave !== undefined) {
        const b = button('Guardar', 'daino-btn daino-btn--sm');
        b.dataset.id = 'name-save';
        b.addEventListener('click', save);
        row.appendChild(b);
    }
    node.append(row, note);
    return { node, input, read: () => input.value, say, complain };
}
