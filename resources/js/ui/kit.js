// Las piezas de la interfaz (T04, doc 12), en un sitio: botón, tecla, etiqueta,
// dificultad, opciones en fila. Su aspecto está en resources/css/ui/components.css;
// aquí se montan, siempre igual, para que cada pantalla no fabrique las suyas.
//
// Lo que dice el juego va en su letra de celdas (pixel/text.js): los rótulos de los
// botones, las etiquetas, las teclas. El contenido (títulos de canciones, nombres,
// explicaciones) sigue siendo texto normal.

import { METER_HEIGHT, meterPaths } from './pixel/difficultyMeter.js';
import { pixelText, setPixelText } from './pixel/text.js';

/**
 * @param {string} tagName
 * @param {string | null} [className]
 * @param {string} [text]
 */
export function el(tagName, className, text) {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

/** Texto en la letra del juego. */
export function px(text, className) {
    return pixelText(text, { className });
}

/**
 * Texto en la letra del juego que puede partirse en líneas: una pieza por palabra
 * (un `pixelText` es una sola línea y no encoge). Es lo que lleva todo rótulo dentro de
 * una caja que no crece con él: a 125-175 % de escala cada celda se redondea hacia
 * arriba y el mismo texto mide hasta un 70 % más.
 *
 * @param {string} text
 * @param {string} [className]
 * @param {string} [tag]
 */
export function pxWords(text, className, tag = 'span') {
    const box = el(tag, className ? `px-words ${className}` : 'px-words');
    setPxWords(box, text);
    return box;
}

/** Cambia el texto de un `pxWords`; solo se toca la palabra que cambia (un porcentaje que avanza). */
export function setPxWords(box, text) {
    const words = String(text).split(/\s+/).filter(Boolean);
    while (box.childElementCount > words.length) box.lastElementChild.remove();
    words.forEach((word, i) => {
        const node = box.children[i];
        if (node instanceof HTMLElement) setPixelText(node, word);
        else box.appendChild(pixelText(word));
    });
}

/**
 * Botón con su rótulo en la letra del juego.
 *
 * @param {string} label
 * @param {string} [className]  Clases, además de la base (`daino-btn` si no se pasa ninguna).
 * @param {{ key?: string, before?: string }} [opts]
 *        `key`: la tecla que lo pulsa, dibujada al final. `before`: un signo delante (▶).
 */
export function button(label, className = 'daino-btn', opts = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.dataset.interactive = 'true';
    if (opts.before) b.appendChild(pixelText(opts.before, { className: 'daino-btn__sign' }));
    b.appendChild(pixelText(label, { className: 'daino-btn__label' }));
    if (opts.key) b.appendChild(keycap(opts.key, { optional: true }));
    return b;
}

/** Cuánto espera armado un botón de dos pulsaciones a la segunda. */
export const CONFIRM_MS = 6000;

/**
 * Botón que se confirma con una segunda pulsación. No con `window.confirm()`: dentro
 * del portal de Vout el navegador no deja abrir diálogos del sistema (el iframe va
 * sin `allow-modals`) y el botón no haría nada.
 *
 * @param {{ label: string, confirm: string, className?: string, onConfirm: () => void,
 *           onArm?: () => void, onDisarm?: () => void }} cfg
 *        `confirm`: lo que dice ya armado. `onArm`: para explicar qué va a pasar.
 */
export function confirmButton({ label, confirm, className = 'daino-btn daino-btn--danger', onConfirm, onArm, onDisarm }) {
    const b = button(label, className);
    let timer = null;
    const disarm = () => {
        clearTimeout(timer);
        timer = null;
        delete b.dataset.armed;
        setLabel(b, label);
    };
    b.addEventListener('click', () => {
        if (timer === null) {
            b.dataset.armed = 'true';
            setLabel(b, confirm);
            onArm?.();
            timer = setTimeout(() => {
                disarm();
                onDisarm?.();
            }, CONFIRM_MS);
            return;
        }
        disarm();
        onConfirm();
    });
    return b;
}

/** Enlace con aspecto de botón (navega: iniciar sesión). */
export function linkButton(label, href, className = 'daino-btn') {
    const a = document.createElement('a');
    a.href = href;
    a.className = className;
    a.dataset.interactive = 'true';
    a.appendChild(pixelText(label, { className: 'daino-btn__label' }));
    return a;
}

/** Cambia el rótulo de un botón creado con `button` (p. ej. "Subiendo…"). */
export function setLabel(btn, label) {
    const node = btn.querySelector(':scope > .daino-btn__label');
    if (node instanceof HTMLElement) setPixelText(node, label);
    else btn.appendChild(pixelText(label, { className: 'daino-btn__label' }));
}

/** Lo que dice un botón creado con `button`. */
export function labelOf(btn) {
    return btn.querySelector(':scope > .daino-btn__label')?.dataset.t ?? btn.textContent ?? '';
}

/**
 * Una tecla. `optional`: sobra donde no hay teclado (táctil) y se oculta.
 *
 * @param {string} text
 * @param {{ optional?: boolean }} [opts]
 */
export function keycap(text, opts = {}) {
    const k = document.createElement('kbd');
    k.className = 'daino-key';
    if (opts.optional) k.dataset.optional = 'true';
    k.setAttribute('aria-hidden', 'true');
    k.appendChild(pixelText(text));
    return k;
}

/** Etiqueta corta ("Oficial", "Listo"). `state` la colorea desde el CSS. */
export function tag(text, state) {
    const t = el('span', 'daino-tag');
    if (state) t.dataset.state = state;
    t.appendChild(pixelText(text, { className: 'daino-tag__label' }));
    return t;
}

/** Cambia el texto de una etiqueta. */
export function setTag(node, text) {
    const label = node.querySelector(':scope > .daino-tag__label');
    if (label instanceof HTMLElement) setPixelText(label, text);
}

/** Botón cuadrado de cerrar. */
export function closeButton(onClick, label = 'Cerrar') {
    const b = button('×', 'daino-btn daino-btn--ghost daino-btn--icon');
    b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
}

/**
 * Los cactus de una dificultad (pixel/difficultyMeter.js), en su color.
 *
 * @param {number} level  1-5.
 */
export function difficultyMeter(level) {
    const { on, off, width } = meterPaths(level);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'daino-meter');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', `0 0 ${width} ${METER_HEIGHT}`);
    svg.dataset.level = String(level);
    svg.style.setProperty('--w', String(width));
    svg.style.setProperty('--h', String(METER_HEIGHT));
    for (const [d, className] of [[off, 'daino-meter__off'], [on, 'daino-meter__on']]) {
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('class', className);
        path.setAttribute('d', d);
        svg.appendChild(path);
    }
    return svg;
}

/**
 * Una dificultad: sus cactus y, siempre, su nombre.
 *
 * @param {{ value: number, label: string, name: string }} view  `catalogModel.difficultyView`.
 */
export function difficulty(view) {
    const box = el('span', 'daino-difficulty-mark');
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', view.label);
    box.dataset.level = String(view.value);
    box.append(difficultyMeter(view.value), pixelText(view.name));
    return box;
}

/**
 * Deslizador de 0 a 1 (volumen). Lo recorrido se pinta en el color de lo tuyo: el
 * CSS lo saca de `--val`, que se mantiene aquí.
 *
 * @param {{ value: number, onInput: (value: number) => void, id?: string, label?: string }} cfg
 */
export function range({ value, onInput, id, label }) {
    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'daino-range';
    if (id) input.id = id;
    if (label) input.setAttribute('aria-label', label);
    input.min = '0';
    input.max = '1';
    input.step = '0.01';
    input.value = String(value);
    input.dataset.interactive = 'true';
    input.style.setProperty('--val', String(value));
    input.addEventListener('input', () => {
        const v = Number.parseFloat(input.value);
        input.style.setProperty('--val', String(v));
        onInput(v);
    });
    return input;
}

/**
 * Opciones en fila, una elegida (un grupo de radio): las flechas a izquierda y
 * derecha cambian de opción. Arriba y abajo no son del grupo: quien recorre la
 * interfaz con flechas (el control facial de Vout, iframe/remote.js) sale con ellas
 * hacia lo que haya encima o debajo, en vez de quedarse dando vueltas en la fila.
 *
 * @template T
 * @param {{ label: string, options: Array<{ value: T, label: string, className?: string, node?: Node, disabled?: boolean, title?: string }>, value: T, onChange: (value: T) => void }} cfg
 *        Cada opción puede traer un dibujo (`node`, encima de su nombre) y una clase propia. Una
 *        `disabled` se ve y no se puede elegir (`title` dice por qué).
 */
export function segmented({ label, options, value, onChange }) {
    const group = el('div', 'daino-seg');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', label);
    const buttons = options.map((option) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = option.className ? `daino-seg__option ${option.className}` : 'daino-seg__option';
        b.dataset.interactive = 'true';
        b.setAttribute('role', 'radio');
        if (option.node) b.appendChild(option.node);
        b.appendChild(pxWords(option.label));
        b.disabled = option.disabled === true;
        if (option.title) {
            b.title = option.title;
            b.setAttribute('aria-label', option.title);
        }
        b.addEventListener('click', () => choose(option.value));
        return b;
    });
    const paint = (current) => {
        buttons.forEach((b, i) => {
            const on = options[i].value === current;
            b.setAttribute('aria-checked', String(on));
            b.tabIndex = on ? 0 : -1;
        });
    };
    const choose = (next) => {
        if (next === value) return;
        value = next;
        paint(value);
        onChange(value);
    };
    group.addEventListener('keydown', (ev) => {
        const step = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
        if (step === 0) return;
        ev.preventDefault();
        let next = options.findIndex((o) => o.value === value);
        do next = (next + step + options.length) % options.length;
        while (options[next].disabled === true && options[next].value !== value);
        choose(options[next].value);
        buttons[next].focus();
    });
    paint(value);
    group.append(...buttons);
    return group;
}
