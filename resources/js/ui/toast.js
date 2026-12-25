// Aviso breve en pantalla, autodescartable. Compartido por toda la UI.
//
// `role="alert"` para errores (los lectores de pantalla los anuncian al
// momento) y `role="status"` para información (se anuncia sin interrumpir).
//
// Se muestra como popover (Ola 2): un `<dialog>` abierto con showModal() vive en
// la "top layer" del navegador, por encima de cualquier z-index, así que un
// toast normal quedaba TAPADO por el catálogo. Un popover abierto después entra
// en la misma capa, encima del diálogo. Sin soporte de popover se degrada al
// comportamiento anterior.
//
// Los que ya había se apartan hacia arriba: dos avisos seguidos se leen los dos.

import { button } from './kit.js';

/** Aire entre dos avisos apilados. */
const TOAST_GAP_PX = 8;

/**
 * @param {string} message
 * @param {'error' | 'info'} [severity]
 * @param {number} [durationMs]
 * @param {{ label: string, onClick: () => void } | null} [action]  Un botón: qué hacer con lo que se dice.
 */
export function showToast(message, severity = 'error', durationMs = 4000, action = null) {
    const el = document.createElement('div');
    el.className = 'daino-toast daino-cut';
    el.dataset.severity = severity;
    el.setAttribute('role', severity === 'error' ? 'alert' : 'status');
    el.textContent = message;
    if (action !== null) {
        const b = button(action.label, 'daino-btn daino-btn--sm');
        b.addEventListener('click', () => {
            el.remove();
            action.onClick();
        });
        el.append(' ', b);
    }
    const usePopover = typeof el.showPopover === 'function';
    if (usePopover) el.popover = 'manual';
    const previous = [...document.querySelectorAll('.daino-toast')];
    document.body.appendChild(el);
    if (usePopover) {
        try { el.showPopover(); } catch { /* sin top layer: queda como antes */ }
    }
    for (const old of previous) {
        if (!(old instanceof HTMLElement)) continue;
        const lift = Number(old.dataset.lift ?? 0) + el.offsetHeight + TOAST_GAP_PX;
        old.dataset.lift = String(lift);
        old.style.translate = `0 ${-lift}px`;
    }
    setTimeout(() => { el.remove(); }, durationMs);
}
