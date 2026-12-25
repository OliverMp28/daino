// Entrada de MP3 del usuario: drag & drop sobre la ventana y selector nativo.
//
// Ola 3: este módulo ya NO decodifica ni reproduce nada. Solo valida que el
// archivo parece un MP3 aceptable y pide la partida (`requestLocalPlay`).
// Decodificar, analizar (o reutilizar el análisis cacheado), generar el chart
// y arrancar la partida es trabajo de AppController + levelLoader.
//
// Antes este módulo decodificaba y EMPEZABA A REPRODUCIR la canción, y
// AppController la paraba dos líneas después para arrancarla sincronizada:
// trabajo tirado en cada partida.
//
// Validaciones (defensa de frontend; el backend revalida al publicar):
//   - MIME audio/mpeg, o nombre .mp3 (algunos sistemas no informan el tipo).
//   - Tamaño contra <meta name="daino:upload-max-mb">. Default 10 MB.

import { requestLocalPlay } from './playRequests.js';
import { unlockAudio } from '../game/audio/sharedEngine.js';
import { showToast } from './toast.js';

/** Un número que el servidor deja en la página (layouts/main.php). */
function pageNumber(name, fallback) {
    const n = Number.parseInt(document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? '', 10);
    return Number.isFinite(n) ? n : fallback;
}

/** Tamaño máximo de MP3 que admite el servidor, en MB. */
export function uploadMaxMb() {
    const mb = pageNumber('daino:upload-max-mb', 10);
    return mb > 0 ? mb : 10;
}

/** Minutos que puede durar una canción para publicarla. 0: lo que sea. */
export function publishMaxMinutes() {
    return Math.max(0, pageNumber('daino:publish-max-minutes', 0));
}

function isMp3(file) {
    if (file.type === 'audio/mpeg' || file.type === 'audio/mp3') return true;
    return /\.mp3$/i.test(file.name);
}

/**
 * @param {File} file
 * @returns {string | null}  Motivo del rechazo, o null si el archivo vale.
 */
export function validateMp3(file) {
    if (!isMp3(file)) return 'Solo MP3 por ahora — el archivo no parece audio/mpeg.';
    const maxMb = uploadMaxMb();
    if (file.size > maxMb * 1024 * 1024) return `Archivo demasiado grande — máximo ${maxMb} MB.`;
    return null;
}

/** Valida y, si procede, pide la partida. */
function handleFile(file, level = null) {
    const problem = validateMp3(file);
    if (problem !== null) {
        showToast(problem);
        return;
    }
    requestLocalPlay(file, { level });
}

function onDragOver(ev) {
    ev.preventDefault();
    document.body.dataset.drag = 'active';
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
}

function onDragLeave(ev) {
    // dragleave también salta al pasar entre hijos; solo limpiamos al salir
    // de la ventana (relatedTarget null).
    if (ev.relatedTarget === null || ev.relatedTarget === undefined) {
        delete document.body.dataset.drag;
    }
}

function onDrop(ev) {
    ev.preventDefault();
    delete document.body.dataset.drag;
    const file = ev.dataTransfer?.files?.[0];
    if (file) handleFile(file);
}

/**
 * ¿Puede abrirse ahora el selector de archivos? El navegador solo lo abre dentro
 * de un clic o un toque DE VERDAD. Uno hecho con un gesto (el control facial de
 * Vout crea el clic por código) no lo es: sin este aviso, el botón no haría nada.
 *
 * @returns {boolean}  false si no se puede; ya se ha avisado.
 */
export function canOpenFilePicker() {
    const activation = typeof navigator !== 'undefined' ? navigator.userActivation : undefined;
    if (activation === undefined || activation.isActive) return true;
    showToast('Elegir un archivo necesita un clic de ratón o un toque: el navegador no lo abre con un gesto.', 'info', 6000);
    return false;
}

/**
 * Abre el selector de archivos nativo y procesa el primer MP3 elegido.
 *
 * El audio se desbloquea AQUÍ, en el clic, antes de abrir el diálogo: el
 * evento `change` que llega al elegir el archivo no cuenta como gesto del
 * usuario en todos los navegadores, y sin gesto el AudioContext no arranca.
 *
 * @param {{ level?: object }} [opts]  Nivel privado propio que se va a jugar con
 *        ese archivo (Ola 2, D11); el cargador comprueba que es el mismo audio.
 */
export function pickFileViaInput(opts = {}) {
    if (!canOpenFilePicker()) return;
    unlockAudio();
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'audio/mpeg,.mp3';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', () => {
        const file = inp.files?.[0];
        if (file) handleFile(file, opts.level ?? null);
        inp.remove();
    }, { once: true });
    inp.addEventListener('cancel', () => inp.remove(), { once: true });
    inp.click();
}

export function setupUpload() {
    document.body.addEventListener('dragover', onDragOver);
    document.body.addEventListener('dragleave', onDragLeave);
    document.body.addEventListener('drop', onDrop);
}
