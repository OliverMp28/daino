// Elegir qué se practica (T22.4, doc 14): los trozos de la canción, en su orden, y si se
// quiere pasar sin chocar. Un toque en un trozo y ya se está jugando.
//
// Lo abren la ficha de un nivel, la pausa y el panel de resultados: siempre el mismo, con
// el mismo nombre. Qué trozos hay lo dice `practiceModel.js`.

import { button, el } from './kit.js';
import { pixelText } from './pixel/text.js';

const hex = (color) => `#${color.toString(16).padStart(6, '0')}`;

/**
 * @param {object} cfg
 * @param {string} cfg.title  La canción.
 * @param {import('./practiceModel.js').PracticeSpot[]} cfg.spots
 * @param {{ checked: boolean, onChange: (on: boolean) => void }} cfg.safe  «Sin choques».
 * @returns {Promise<{ checkpoint: object, safe: boolean } | null>}  null: se ha vuelto atrás.
 */
export function openPracticePicker({ title, spots, safe }) {
    const root = document.getElementById('modal-root') ?? document.body;
    const dialog = document.createElement('dialog');
    dialog.className = 'daino-practice';
    dialog.setAttribute('aria-labelledby', 'daino-practice-title');

    const card = el('div', 'daino-panel daino-practice__card');
    const heading = pixelText('Practicar', { tag: 'h2', className: 'daino-practice__heading' });
    heading.id = 'daino-practice-title';
    card.append(el('p', 'daino-practice__song', title), heading, el('p', 'daino-practice__lead', 'Elige desde dónde. En práctica no se guarda la marca.'));

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'daino-check';
    check.checked = safe.checked;
    check.dataset.interactive = 'true';
    check.addEventListener('change', () => safe.onChange(check.checked));
    const row = el('label', 'daino-practice__safe');
    row.append(check, el('span', null, 'Sin choques: si te das, sigues corriendo'));

    const list = el('div', 'daino-practice__spots');
    const back = button('Volver', 'daino-btn daino-btn--ghost daino-practice__back', { key: 'Esc' });
    card.append(row, list, back);
    dialog.appendChild(card);
    root.appendChild(dialog);

    return new Promise((resolve) => {
        let done = false;
        const finish = (result) => {
            if (done) return;
            done = true;
            if (dialog.open) dialog.close();
            dialog.remove();
            resolve(result);
        };
        let first = null;
        for (const spot of spots) {
            const b = el('button', 'daino-practice__spot');
            b.type = 'button';
            b.dataset.interactive = 'true';
            if (spot.color !== null) b.style.setProperty('--tint', hex(spot.color));
            if (spot.here) {
                b.dataset.here = 'true';
                first = b;
            }
            b.setAttribute('aria-label', `Desde ${spot.time}${spot.label ? `, ${spot.label}` : ''}${spot.here && spot !== spots[0] ? ', donde ibas' : ''}`);
            b.append(pixelText(spot.time), el('span', null, spot.label || (spot.here ? 'Donde ibas' : ' ')));
            b.addEventListener('click', () => finish({ checkpoint: spot.checkpoint, safe: check.checked }));
            list.appendChild(b);
        }
        back.addEventListener('click', () => finish(null));
        dialog.addEventListener('cancel', (ev) => {
            ev.preventDefault();
            finish(null);
        });
        dialog.addEventListener('click', (ev) => { if (ev.target === dialog) finish(null); });
        // Cerrado desde fuera (se fue atrás mientras tanto): no se queda esperando.
        dialog.addEventListener('close', () => finish(null));
        dialog.showModal();
        first?.focus({ preventScroll: true });
        first?.scrollIntoView({ block: 'nearest' });
    });
}
