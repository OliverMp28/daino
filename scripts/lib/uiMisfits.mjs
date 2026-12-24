// Lo que está mal puesto en una pantalla: letras que se salen de su caja, que se pisan o
// que se cortan. Se ejecuta DENTRO de la página (viaja como texto): no puede usar nada de fuera.

/**
 * @param {string} rootSelector  Lo que se mira (el diálogo abierto, el HUD…).
 * @returns {string[]}  Una línea por defecto; la medida, en píxeles de CSS, al final.
 */
export function uiMisfits(rootSelector) {
    /** Se dibujan fuera de su caja a propósito: el nombre del banderín y los avisos centrados del HUD. */
    const LOOSE = '.daino-run__best, .daino-run__bar, .daino-hud__progress';
    /** Aire mínimo entre un rótulo y el marco de su botón. */
    const TIGHT_PX = 1.5;

    const out = new Set();
    const root = document.querySelector(rootSelector) ?? document.body;
    const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const nameOf = (el) => [el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''), ...[...el.classList].slice(0, 2)].join('.');

    /** Cada texto que se ve, con el rectángulo de su tinta. */
    const texts = [];
    for (const svg of root.querySelectorAll('.px > svg')) {
        const { left, right, top, bottom } = svg.getBoundingClientRect();
        if (shown(svg) && right > left) texts.push({ el: svg.parentElement, from: svg.parentElement.parentElement, text: svg.parentElement.dataset.t, left, right, top, bottom });
    }
    for (const el of root.querySelectorAll('*')) {
        if (!(el instanceof HTMLElement) || el.classList.contains('px__sr') || !shown(el)) continue;
        if (![...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim() !== '')) continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        const [first] = range.getClientRects();
        if (first === undefined) continue;
        const { left, right, top, bottom } = range.getBoundingClientRect();
        // De la línea, solo lo que ocupan las letras.
        const air = Math.max(0, (first.height - Number.parseFloat(getComputedStyle(el).fontSize) * 0.75) / 2);
        texts.push({ el, from: el, text: el.textContent.trim().slice(0, 40), left, right, top: top + air, bottom: bottom - air });
    }

    for (const t of texts) {
        for (let box = t.from; box && box !== document.documentElement; box = box.parentElement) {
            const css = getComputedStyle(box);
            if (css.display === 'contents' || css.display === 'inline') continue;
            const b = box.getBoundingClientRect();
            // Recortado con puntos suspensivos (o a unas líneas): lo que sobra no se ve.
            if (css.textOverflow === 'ellipsis' && css.overflowX === 'hidden') { t.right = Math.min(t.right, b.right); break; }
            if (!['none', ''].includes(css.webkitLineClamp)) { t.bottom = Math.min(t.bottom, b.bottom); break; }
            if (box.matches(LOOSE)) continue;
            const wide = Math.max(t.right - b.right, b.left - t.left);
            const tall = Math.max(t.bottom - b.bottom, b.top - t.top);
            const border = Number.parseFloat(css.borderLeftWidth);
            const scrolls = /auto|scroll/.test(css.overflowY) || (/auto|scroll/.test(css.overflowX) && box.scrollWidth > box.clientWidth + 1);
            if (wide > 1) { out.add(`SE SALE «${t.text}» de ${nameOf(box)} ${wide.toFixed(1)}`); break; }
            if (border > 0 && box.matches('button, kbd') && wide > -(border + TIGHT_PX)) { out.add(`TOCA EL MARCO «${t.text}» en ${nameOf(box)} ${(-wide - border).toFixed(1)}`); break; }
            if (border > 0 && !scrolls && tall > 3) { out.add(`SE SALE POR ALTO «${t.text}» de ${nameOf(box)} ${tall.toFixed(1)}`); break; }
            if (scrolls) { t.scroller = box; break; }
        }
    }

    // El botón de pausa no es texto, pero nada puede quedar debajo.
    for (const el of root.querySelectorAll('.daino-hud__pause')) {
        const { left, right, top, bottom } = el.getBoundingClientRect();
        if (shown(el)) texts.push({ el, from: el, text: 'botón de pausa', left, right, top, bottom });
    }
    texts.forEach((a, i) => {
        for (const b of texts.slice(i + 1)) {
            // Lo que se desplaza pasa por debajo de lo que no: ahí no hay choque.
            if (a.scroller !== b.scroller || a.el.contains(b.el) || b.el.contains(a.el)) continue;
            if (a.el.closest('.daino-run__actions') !== b.el.closest('.daino-run__actions')) continue;
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (w > 1 && h > 1) out.add(`SE PISAN «${a.text}» y «${b.text}» ${Math.min(w, h).toFixed(1)}`);
        }
    });

    for (const el of [root, ...root.querySelectorAll('*')]) {
        if (!(el instanceof HTMLElement) || el.classList.contains('px__sr') || !shown(el)) continue;
        const css = getComputedStyle(el);
        const hides = css.overflowX !== 'visible' && css.textOverflow !== 'ellipsis' && !el.matches('.px-cover, input');
        if (hides && el.scrollWidth > el.clientWidth + 1) out.add(`MÁS ANCHO QUE SU SITIO ${nameOf(el)} ${el.scrollWidth - el.clientWidth}`);
        const r = el.getBoundingClientRect();
        if (el.matches('button, a, input, p') && r.width > 0 && Math.max(r.right - innerWidth, -r.left) > 1) out.add(`FUERA DE LA PANTALLA ${nameOf(el)} «${el.textContent.trim().slice(0, 30)}» ${Math.max(r.right - innerWidth, -r.left).toFixed(0)}`);
    }

    // El panel de partida se lee de un vistazo: en un ordenador no se desplaza.
    const card = root.querySelector('.daino-run__card');
    if (card && innerWidth > 900 && card.scrollHeight > card.clientHeight + 1) out.add(`EL PANEL SE DESPLAZA ${card.scrollHeight - card.clientHeight}`);
    return [...out];
}
